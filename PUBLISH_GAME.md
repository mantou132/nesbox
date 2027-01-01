# Publish a game on NESBox

[简体中文](./PUBLISH_GAME.zh-CN.md)

Have a playable game of your own, or one you have permission to distribute? [Submit it to NESBox](https://github.com/mantou132/nesbox/issues/new?template=add_game.md). If you're building a new game, start with the [game development guide](./DEVELOP_GAME.md).

Search the [NESBox game library](https://nesbox.xianqiao.wang/games) and [GitHub Issues](https://github.com/mantou132/nesbox/issues?q=is%3Aissue) for its name first. If that version hasn't been submitted, open the submission form.

## Prepare your submission

- **Game title:** Use the title as the issue title. If there are multiple versions, identify the edition.
- **Cover and screenshots:** At least one cover and one gameplay screenshot.
- **Description:** Explain the idea, rules, player count, controls, or what makes the game fun.
- **Game file:** ZIP a single playable NESBox-compatible file (for example, `game.js`, `game.wasm`, or `game.wasm4.wasm`). NESBox reads the first supported file in the archive. For arcade games, submit the original emulator ZIP with its name unchanged; do not wrap it in another ZIP.
- **Optional promotional link:** Link to your homepage, other games or a donation page. It appears in the game room with an `AD` label.

NESBox displays game descriptions according to the interface language. To provide localized descriptions, submit a separate issue for each language with a distinct localized title and body.

## Fill out the issue

Drag your images and ZIP into the GitHub issue editor. Wait for the uploads, then arrange the body like this. You can also use public attachment URLs you already host.

```md
![Cover](https://example.org/cover.png)

Recover the cargo swept into the harbor by a storm.
Move your boat and push the crates back to the matching docks.

## How to play

Use the direction buttons to steer and A to push a crate.
In two-player mode, each player controls a boat.

![Two boats moving cargo](https://example.org/play.png)

[game.zip](https://example.org/game.zip)
```

Make sure the images and ZIP can be opened without signing in. NESBox uses the first Markdown image as the cover and the remaining images as screenshots. Convert HTML image tags to Markdown image syntax if necessary. The first link ending in lowercase `.zip` is used as the game file; don't add query parameters or fragments after the extension.

### Optional promotional link

Put this YAML front matter at the very beginning of the issue body, before the cover and any template comments. Keep both lines containing `---`. If there's already a front matter block, add the two fields to it.

```yaml
---
ad_link: "https://example.org/games"
ad_text: "Play my other games"
---
```

Use a complete URL for `ad_link`. If you omit `ad_text`, the URL itself is shown. NESBox adds `utm_source=nesbox` so you can track referrals.

### Submit with the command line

If you prefer GitHub CLI, save your Markdown body with public attachment links in `issue.md`, then run:

```sh
gh issue create -R mantou132/nesbox --title "Your game title" --body-file issue.md
```

The `--body-file` option reads the issue body; it does not upload local files.

## After submitting

**Leave the issue open.** When your submission is approved, the maintainer assigns the platform, genre and maximum player count labels and closes the issue to publish the game.

Edit the original issue if you need to add anything before approval. If your game is already published, leave a comment on its original issue explaining the update.

## Develop your own game

NESBox supports WASM-4, JavaScript and games that implement the NESBox WebAssembly ABI. Follow the [development guide](./DEVELOP_GAME.md) to create, test and package one.
