# Contributing to NESBox

Thank you for helping improve NESBox! Contributions of all kinds are welcome.

## Contribute without writing code

- Improve the [translations](https://github.com/mantou132/nesbox/tree/master/packages/webapp/src/locales).
- Help improve the user interface or experience ([web design prototype](https://www.figma.com/file/N6DxApZl41524ey9fVL6LF/NESBox?node-id=0%3A1), [TV design prototype](https://www.figma.com/file/XSQ8Pc5s1SBpbyqDUFzdZe/NESBox-Flutter?node-id=0%3A1)).
- Correct game screenshots, descriptions, or other information using the edit button on the game's detail page.
- [Publish a game](./PUBLISH_GAME.md), or [develop your own](./DEVELOP_GAME.md).

## Contribute code

### Technology stack

- Frontend: [Gem](https://github.com/mantou132/gem), a Web Components framework using TypeScript decorators and JavaScript classes. See the [Gem documentation](https://gemjs.org/en/guide/basic/reactive-element#life-cycle).
- Backend: Rust and [Juniper](https://docs.rs/juniper/latest/juniper/index.html) for GraphQL, with [Diesel](https://diesel.rs/) for PostgreSQL access.

### Repository structure

```text
games/                     Example games
packages/
├── arcade                 Arcade emulator adapter
├── config                 Shared configuration
├── e2e                    End-to-end tests
├── ecs                    JavaScript ECS game helpers
├── fceux                  NES emulator adapter
├── flutter_app            Android TV client
├── mtapp                  Flutter/web client bridge
├── nes/
│   ├── src                NESBox game interface and NES emulator
│   ├── utils              Rust SDK for NESBox-compatible WASM games
│   └── utils_macro        SDK macros
├── sandbox                JavaScript game runtime
├── server/                GraphQL API
│   ├── migrations         Database migrations
│   └── src/
│       ├── auth.rs        Authentication
│       ├── db/            Database connections and models
│       ├── error.rs       Application errors
│       ├── github.rs      GitHub issue-based game catalog
│       ├── handles.rs     Actix Web routes
│       ├── schemas/       GraphQL schema and data operations
│       └── voice/         Voice chat
├── tauriapp               Desktop client
├── toolbox                Game asset preparation tools
├── wasm4                  WASM-4 runtime adapter
├── webapp/                Shared web client and public website
│   └── src/
│       ├── elements/      General-purpose custom elements
│       ├── generated/     Generated GraphQL code
│       ├── i18n/          Internationalization modules
│       ├── locales/       Translations
│       ├── modules/       Application-specific elements
│       ├── netplay/       WebRTC multiplayer
│       ├── pages/         Application and website routes
│       ├── services/      GraphQL client operations
│       ├── shaders/       Video filters
│       └── utils/         Shared utilities
└── zombie                 Game metadata and image collection scripts
```

### Local development

Install the tools needed for the area you are working on: Node.js and Yarn Classic for the web client, Rust for the backend/emulators or Tauri, and Flutter for the TV client.

```sh
git clone --recurse-submodules https://github.com/mantou132/nesbox.git
cd nesbox
yarn
```

#### Web client

```sh
yarn --cwd packages/webapp start
```

See the [WebApp README](./packages/webapp/README.md) for configuration and commands.

#### API server

Follow the [server README](./packages/server/README.md) to set up PostgreSQL, run migrations and start the API.

#### Desktop and TV

Follow the [Tauri README](./packages/tauriapp/README.md) or the [Flutter README](./packages/flutter_app/README.md).

#### NES emulator

Install [wasm-pack](https://rustwasm.github.io/wasm-pack/installer/) to rebuild the WASM package when changing the emulator.

```sh
yarn build:nes
```

To rebuild automatically as you edit, install `cargo-watch` and run:

```sh
cargo watch -w packages/nes -w deps/tetanes -s "yarn run build:nes"
```

For more build options, see the [NES package README](./packages/nes/README.md).

### Submit your changes

Run the project's checks from the repository root:

```sh
yarn lint
```

For browser and multiplayer regressions, follow the [Playwright test guide](./packages/e2e/README.md). Open a pull request against the `dev` branch with a description of your change and how you tested it.
