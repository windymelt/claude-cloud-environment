# g2-wasm-check

Even G2 プラグインの WebView で WebAssembly が動くかを調べる最小アプリです。

## 調べる項目

| 表示 | 内容 |
|---|---|
| `WebAssembly exists` | `WebAssembly` オブジェクトがあるか |
| `instantiate(bytes)` | JS に埋め込んだバイト列から実行できるか（MIME に依存しない経路） |
| `fetch+instantiate` | パッケージ内の `add.wasm` を fetch して実行できるか |
| `content-type` | `add.wasm` がどの MIME で配信されているか |
| `instantiateStreaming` | `application/wasm` 前提の API が通るか |
| `WasmGC` / `EH legacy` / `EH exnref` | Scala.js の Wasm 出力が必要とする拡張に対応しているか |
| `origin` / `UA` | WebView のオリジンとエンジン |

## 手順

```bash
npm install

# 1. PC のブラウザで確認（ブリッジなしで結果だけ出る）
npm run dev

# 2. シミュレーター
npx evenhub-simulator http://localhost:5173

# 3. 実機（開発モード）: 同じ Wi-Fi で QR を読む
npx evenhub qr --url http://<PCのLAN IP>:5173

# 4. パッケージ版: .ehpk を作ってベータで入れる
npm run pack
```

開発モード（Vite 配信）とパッケージ版（.ehpk）では配信のされ方が違う可能性があるので、両方で試してください。
