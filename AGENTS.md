# NESBox 开发指南

Yarn Classic 工作区（`packages/*`、`games/*`）和 [Cargo workspace](Cargo.toml)。按任务从下面的入口追踪调用方。目录和构建方式变化时同步更新这里，包内细节放在对应目录。

## 项目导航

- **WebApp 和官网**采用 TypeScript、Gem、Duoyun UI。以下路径相对 [packages/webapp/src](packages/webapp/src/)。
  - 路由从 `pages/(website)/`、`pages/(app)/` 进入。页面内容看 `views/`，路径和标题看 `routes.ts`，应用外壳看 `app-root.ts`。
  - 按标签找组件。`<m-game-item>` 对应 `modules/game-item.ts`，`<nesbox-canvas>` 对应 `elements/canvas.ts`。自动导入见 [rsbuild.config.mts](packages/webapp/rsbuild.config.mts)。
  - 登录与重定向看 `auth.ts`，账号和设置看 `configure.ts`，游戏、房间、好友数据看 `store.ts`。界面文案按功能查 `locales/`，同步 en、ja、zh-CN、zh-TW。
  - 联机从 `views/room.ts`、`modules/stage.ts` 进入。游戏加载看 `utils/game.ts`，键盘看 `utils/game-keyboard.ts`。房间与信令走 `services/api.ts`，WebRTC 输入和画面走 `netplay/{client,host,common}.ts`。
- **服务端**在 [packages/server/src](packages/server/src/)。Actix 路由看 `main.rs`、`handles.rs`，Juniper GraphQL 看 `schemas/`，Diesel 和 PostgreSQL 看 `db/`、`../migrations/`。
- **客户端与游戏**分别看 `packages/tauriapp`、`packages/flutter_app`、`packages/mtapp` 和 `games/`。模拟器和运行时在 `packages/{nes,fceux,arcade,wasm4,sandbox}`。发布游戏见 [PUBLISH_GAME.md](PUBLISH_GAME.md)。
- **《热血格斗传说》战斗锁定**用 [scripts/kakutou](scripts/kakutou/README.md) 离线生成和测试 ROM，仓库只保留源码。
- **Rust 游戏**使用 [NESBox ABI v1](packages/nes/utils/README.md#nesbox-abi-v1)，宿主在 `packages/webapp/src/utils/wasm-game.ts`。安装 `wasm32-wasip1` 后运行 `games/gomoku/build.sh` 构建五子棋，兼容性测试见 [五子棋说明](games/gomoku/README.md)。

## 开发约定

- 沿用相邻代码的写法，优先简单的 TypeScript、现代 Web API 和 ES 私有字段。测试尽量通过已有的用户操作和可观察结果验证行为。
- 编写或修改 Gem 元素前，先读 `node_modules/@mantou/gem/AGENTS.md`。
- 改 GraphQL 时核对 WebApp 的 `src/services/{guest,common,schema}.graphql` 和服务端 schema。[codegen.yml](packages/webapp/codegen.yml) 生成 `src/generated/`，避免手改生成文件。

## 本地开发

从仓库根目录执行。先看相关包的 `package.json` 和 README，尤其是当前分支的 [E2E 说明](packages/e2e/README.md)。

- 启动前端用 `yarn --cwd packages/webapp start`，默认端口 3003。**本地前端可能连接远程 API**。注册测试账号或修改数据前确认目标。联调本机用 `API_BASE=http://localhost:8080 yarn --cwd packages/webapp start`，地址末尾不加斜杠。
- 启动后端前按 [服务端说明](packages/server/README.md) 配置 PostgreSQL、`DATABASE_URL` 和 `SECRET`。在 `packages/server/` 下执行 `diesel migration run`、`cargo run`。游戏列表依赖已导入的游戏数据。
- WebApp 类型检查用 `yarn --cwd packages/webapp typecheck`，构建用 `yarn --cwd packages/webapp build`。本地 API 运行时用 `API_BASE=http://localhost:8080 yarn --cwd packages/webapp codegen` 监听 GraphQL 变更。
- 局部检查用 `yarn biome check <文件路径>` 或 `cargo check -p server`。根目录 `yarn lint` 会执行全仓 Biome **写入修复**、各包 prepare 和类型检查。
