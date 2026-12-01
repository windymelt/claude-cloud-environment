import {
  CreateStartUpPageContainer,
  StartUpPageCreateResult,
  TextContainerProperty,
  waitForEvenAppBridge,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';

// ---- 検査用の最小 wasm モジュール（Node 22 で validate 済み） ----
const HEADER = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];

// (func (export "add") (param i32 i32) (result i32) local.get 0 local.get 1 i32.add)
const ADD = [
  ...HEADER,
  0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f, // type
  0x03, 0x02, 0x01, 0x00, // func
  0x07, 0x07, 0x01, 0x03, 0x61, 0x64, 0x64, 0x00, 0x00, // export "add"
  0x0a, 0x09, 0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b, // code
];

// WasmGC: (type (struct))
const GC = [...HEADER, 0x01, 0x03, 0x01, 0x5f, 0x00];

// 例外処理（旧仕様）: try ... catch_all end
const EH_LEGACY = [
  ...HEADER,
  0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x08, 0x01, 0x06, 0x00, 0x06, 0x40, 0x19, 0x0b, 0x0b,
];

// 例外処理（exnref / 最終仕様）: try_table end
const EH_EXNREF = [
  ...HEADER,
  0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x08, 0x01, 0x06, 0x00, 0x1f, 0x40, 0x00, 0x0b, 0x0b,
];

type Line = string;

const errMsg = (e: unknown): string =>
  e instanceof Error ? `${e.name}: ${e.message}` : String(e);

async function runChecks(): Promise<Line[]> {
  const lines: Line[] = [];
  const ok = (name: string, v: boolean | string) =>
    lines.push(`${v === true ? 'OK ' : v === false ? 'NG ' : '-- '}${name}${typeof v === 'string' ? ` ${v}` : ''}`);

  // 1. WebAssembly オブジェクトの有無
  if (typeof WebAssembly !== 'object') {
    ok('WebAssembly', 'undefined');
    return lines;
  }
  ok('WebAssembly exists', true);

  // 2. 埋め込みバイト列から instantiate（MIME に依存しない経路）
  try {
    const { instance } = await WebAssembly.instantiate(new Uint8Array(ADD));
    const add = instance.exports.add as (a: number, b: number) => number;
    ok(`instantiate(bytes) 1+2=${add(1, 2)}`, add(1, 2) === 3);
  } catch (e) {
    ok('instantiate(bytes)', `NG ${errMsg(e)}`);
  }

  // 3. パッケージ内 .wasm を fetch → arrayBuffer → instantiate
  const wasmUrl = new URL('./add.wasm', document.baseURI).href;
  let contentType = '(none)';
  try {
    const res = await fetch(wasmUrl);
    contentType = res.headers.get('content-type') ?? '(none)';
    const buf = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(buf);
    ok('fetch+instantiate', (instance.exports.add as Function)(2, 3) === 5);
  } catch (e) {
    ok('fetch+instantiate', `NG ${errMsg(e)}`);
  }
  lines.push(`   content-type: ${contentType}`);

  // 4. instantiateStreaming（application/wasm が必要）
  try {
    const { instance } = await WebAssembly.instantiateStreaming(fetch(wasmUrl));
    ok('instantiateStreaming', (instance.exports.add as Function)(3, 4) === 7);
  } catch (e) {
    ok('instantiateStreaming', `NG ${errMsg(e)}`);
  }

  // 5. Scala.js の Wasm 出力が必要とする拡張機能
  ok('WasmGC', WebAssembly.validate(new Uint8Array(GC)));
  ok('EH legacy', WebAssembly.validate(new Uint8Array(EH_LEGACY)));
  ok('EH exnref', WebAssembly.validate(new Uint8Array(EH_EXNREF)));

  // 6. 実行環境の情報
  lines.push(`origin: ${location.origin}`);
  lines.push(`UA: ${navigator.userAgent.slice(0, 120)}`);
  return lines;
}

// ブラウザ単体で開いたときにブリッジ待ちで固まらないようにする
async function bridgeOrNull(timeoutMs: number): Promise<EvenAppBridge | null> {
  return Promise.race([
    waitForEvenAppBridge(),
    new Promise<null>((r) => setTimeout(() => r(null), timeoutMs)),
  ]);
}

async function showOnGlasses(bridge: EvenAppBridge, text: string) {
  const page = new CreateStartUpPageContainer({
    containerTotalNum: 1,
    textObject: [
      new TextContainerProperty({
        xPosition: 0,
        yPosition: 0,
        width: 576,
        height: 288,
        containerID: 1,
        containerName: 'result',
        content: text.slice(0, 1000), // 起動時は 1000 文字まで
        isEventCapture: 1, // はみ出したらスワイプでスクロール
      }),
    ],
  });
  const result = await bridge.createStartUpPageContainer(page);
  if (result !== StartUpPageCreateResult.success) {
    console.warn('createStartUpPageContainer failed:', result);
  }
}

async function main() {
  const out = document.getElementById('out')!;
  const lines = await runChecks();
  const text = lines.join('\n');
  out.textContent = text;
  console.log(text);

  // SDK は Even App 外でもブリッジを返すので、ホスト側ハンドラの有無で判定する
  const inEvenApp = 'flutter_inappwebview' in window;
  const bridge = inEvenApp ? await bridgeOrNull(3000) : null;
  if (bridge) {
    await showOnGlasses(bridge, text);
  } else {
    out.textContent += '\n\n(Even App bridge not found: browser only)';
  }
}

main().catch((e) => {
  document.getElementById('out')!.textContent = `fatal: ${errMsg(e)}`;
});
