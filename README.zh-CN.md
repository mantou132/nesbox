# NESBox

[English](./README.md)

NESBox 是一个开源的复古游戏联机平台。你可以和朋友一起玩经典游戏，也可以开发自己的小游戏并投稿到游戏库。

[官网](https://nesbox.xianqiao.wang/) · [浏览器试玩](https://nesbox.xianqiao.wang/games) · [支持的平台与玩家人数](https://nesbox.xianqiao.wang/platforms) · [玩家指南](https://nesbox.xianqiao.wang/docs)

> 如果有版权侵权问题，请联系删除。

![](screenshots/homepage.png)

## 下载

- [桌面版](https://nesbox.xianqiao.wang/download)
- [Android TV（测试版）](https://github.com/mantou132/nesbox/issues/154#issuecomment-4111284271)

## 支持的游戏运行时

- [NES（FC）](https://en.wikipedia.org/wiki/Nintendo_Entertainment_System)
- [街机](https://en.wikipedia.org/wiki/Arcade_video_game)
- [Flash](https://en.wikipedia.org/wiki/Adobe_Flash_Player)
- [WASM-4](https://wasm4.org/)
- 通用 WebAssembly（实现 [NESBox ABI](./packages/nes/utils/README.md#nesbox-abi-v1)）
- 通用 JavaScript（实现 [NESBox Sandbox API](./packages/sandbox/types.d.ts)）

## 开发与发布游戏

使用 WASM-4、JavaScript/TypeScript 或 Rust/WebAssembly 开发小游戏。不需要自行实现联机代码，即可在 NESBox 的游戏房间内支持游戏已有的本地多人玩法。

- [游戏开发指南](./DEVELOP_GAME.md)：从入门示例开始，构建并在 NESBox 模拟器中试玩。
- [游戏投稿指南](./PUBLISH_GAME.md)：准备封面、截图、游戏说明，以及可运行的 ZIP 文件。开发者也可以附上自己的推广链接。
- [提交游戏](https://github.com/mantou132/nesbox/issues/new?template=add_game.md)

## 项目结构

- [Web 应用与官网](packages/webapp/)：TypeScript、Gem、Duoyun UI；[联机模块](packages/webapp/src/netplay/) 使用 WebRTC。
- [服务器](packages/server/)：Rust、Actix、GraphQL、PostgreSQL，管理账号、房间、好友、邀请和消息。
- [桌面客户端](packages/tauriapp/)：Tauri。
- [电视客户端](packages/flutter_app/)：Flutter，支持 Android TV。
- [示例游戏](games/)：使用 NESBox API 开发的游戏。

## 参与贡献

参阅[贡献指南](./CONTRIBUTING.md)。欢迎贡献代码、翻译、设计和原创游戏。

感谢所有[贡献者](./README.md#contributors-)！
