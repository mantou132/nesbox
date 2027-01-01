# NESBox

[![Discord](https://img.shields.io/discord/982679663677698079?label=discord&style=flat-square)](https://discord.com/channels/982679663677698079)
[![Twitter](https://img.shields.io/twitter/follow/nesbox_online?style=flat-square)](https://twitter.com/nesbox_online)<!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->
[![All Contributors](https://img.shields.io/badge/all_contributors-2-orange.svg?style=flat-square)](#contributors-)

<!-- ALL-CONTRIBUTORS-BADGE:END -->

NESBox is an open-source platform for playing retro games online with friends.

[Website](https://nesbox.xianqiao.wang/) · [Play in the browser](https://nesbox.xianqiao.wang/games) · [Games and player counts](https://nesbox.xianqiao.wang/platforms) · [Player guide](https://nesbox.xianqiao.wang/docs)

> if there is copyright infringement, please contact to delete

![](screenshots/homepage.png)

## Play with an AI agent (experimental)

Open a game in NESBox (or load a local ROM) in a browser that supports WebMCP. A browser agent can observe the visible game canvas, then call two tools provided by GemKit:

- `get-game-info`: current game, native frame dimensions and P1 input availability.
- `play-game`: hold joypad buttons together for exact numbers of emulation frames. Batch several actions in one call.

For example, move right and jump, then keep moving right:

```json
{"steps":[{"buttons":["right","a"],"frames":12},{"buttons":["right"],"frames":24},{"buttons":[],"frames":2}]}
```

Take a screenshot of the game canvas before and after each call (crop to the game when the agent supports it). Tool results contain only small JSON summaries, not base64 images. The game runs in real time between calls; start with slower games. Each call is limited to 120 frames, automatically releases the held buttons, and stops on manual P1 input, lost focus or navigation. Online rooms allow agent input only for the local P1 host without remote peers. Tools are experimental and unavailable in browsers without WebMCP.

## Project layout

- [Web app and public site](packages/webapp/) — TypeScript, Gem and Duoyun UI. The [netplay code](packages/webapp/src/netplay/) handles multiplayer sessions over WebRTC.
- [Server](packages/server/) — Rust, Actix, GraphQL and PostgreSQL. Manages accounts, rooms, friends, invitations and messages.
- [Desktop client](packages/tauriapp/) — built with Tauri.
- [TV client](packages/flutter_app/) — built with Flutter for Android TV.
- [Example games](games/) — games built against the NESBox APIs.

## Download

- [Desktop](https://nesbox.xianqiao.wang/download)
- [Android TV (testing)](https://github.com/mantou132/nesbox/issues/154#issuecomment-4111284271)

## Supported runtimes

- [NES(FC)](https://en.wikipedia.org/wiki/Nintendo_Entertainment_System)
- [Arcade](https://en.wikipedia.org/wiki/Arcade_video_game)
- [Flash](https://en.wikipedia.org/wiki/Adobe_Flash_Player)
- [Wasm4](https://wasm4.org/)
- Universal Wasm (implementing [NESBox API](https://github.com/mantou132/nesbox/blob/dev/packages/nes/utils_macro/src/lib.rs))
- Universal JavaScript (implementing [NESBox Sandbox API](https://github.com/mantou132/nesbox/blob/dev/packages/sandbox/types.d.ts))

## Publishing games

[Submit a game](https://github.com/mantou132/nesbox/issues/new?template=add_game.md) with a cover image, screenshots, a game description and a playable ZIP. See the [submission guide](./PUBLISH_GAME.md) (Chinese) for an example and packaging instructions.

## Contributing

See [the contributing guide](./CONTRIBUTING.md) (Chinese).

## Contributors ✨

Thanks goes to these wonderful people ([emoji key](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center"><a href="https://hehehai.cn"><img src="https://avatars.githubusercontent.com/u/12692552?v=4?s=100" width="100px;" alt=""/><br /><sub><b>一块木头</b></sub></a><br /><a href="https://github.com/mantou132/nesbox/commits?author=hehehai" title="Code">💻</a></td>
      <td align="center"><a href="https://github.com/six-ben"><img src="https://avatars.githubusercontent.com/u/43313308?v=4?s=100" width="100px;" alt=""/><br /><sub><b>sixben</b></sub></a><br /><a href="#financial-six-ben" title="Financial">💵</a> <a href="https://github.com/mantou132/nesbox/commits?author=six-ben" title="Tests">⚠️</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

This project follows the [all-contributors](https://github.com/all-contributors/all-contributors) specification. Contributions of any kind welcome!
