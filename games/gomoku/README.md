# 五子棋 - MT

从仓库根目录构建 NESBox ABI v1 游戏，需要 Rust、zip 和工作区依赖。

```sh
rustup target add wasm32-wasip1
games/gomoku/build.sh
node --experimental-strip-types --test games/gomoku/tests/abi.test.mjs
```

用 Node.js 22.6+ 运行测试。测试同时加载固定的首版样本 `tests/abi-v1.zip` 和本次构建的 ZIP。升级 SDK 或工具链时保留首版样本。

- 将 `games/gomoku/dist/index_bg.wasm` 拖入本地 WebApp 的 `/emulator` 页面即可试玩。
- 也可以运行 `yarn esbuild --servedir=games/gomoku/dist --serve=localhost:8000`，让开发服务器自动加载游戏。
- 投稿使用 `games/gomoku/dist/index_bg.wasm.zip`。先确认目标 WebApp 支持 [NESBox ABI v1](../../packages/nes/utils/README.md#nesbox-abi-v1)。

开发时可运行 `cargo watch -w games/gomoku/src -w games/gomoku/assets -w packages/nes/utils -s games/gomoku/build.sh` 自动重建。
