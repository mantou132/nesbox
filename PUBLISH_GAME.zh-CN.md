# 发布游戏到 NESBox

[English](./PUBLISH_GAME.md)

先在 [NESBox 游戏库](https://nesbox.xianqiao.wang/games) 和 [GitHub Issues](https://github.com/mantou132/nesbox/issues?q=is%3Aissue) 搜一下游戏名。如果还没有人提交过这个版本，就可以[填写游戏投稿模板](https://github.com/mantou132/nesbox/issues/new?template=add_game.md)。

## 准备投稿

- **游戏名**会直接显示在游戏库里。用游戏名作为 Issue 标题，有多个版本时注明区别，例如「坦克大战（4 人版）」。
- **封面和截图**各准备至少一张。截图尽量选能看出玩法的场景。
- **游戏介绍**可以讲讲游戏背景、角色和故事，也可以介绍特色玩法、基本操作或上手技巧。挑最能体现游戏特色的内容来写就好。
- **广告链接（可选）**可以指向你的个人主页、其他作品或赞助页面。链接会显示在游戏房间里，并带有 `AD` 标记。
- **游戏文件**请打包成 ZIP。一般只放一个可运行的游戏文件，NESBox 会读取包中第一个支持的文件。街机游戏请直接上传模拟器使用的原始 ZIP，保留文件名，无需再次压缩。

NESBox 会根据界面语言展示游戏。如果想提供多种语言的介绍，请为每种语言分别提交一个 Issue，使用对应语言的游戏名和正文，确保各个标题可以区分。

## 填写 Issue

把封面、截图和 ZIP 拖进 GitHub 的正文编辑框，等上传完成后，按下面的示例整理正文。也可以使用已有的公开附件链接。

```md
![游戏封面](https://example.org/cover.png)

昨夜的风暴把港口的货箱全卷进了海湾。天刚亮，灯塔守夜人就叫醒了你和搭档。趁退潮前，赶紧开船把货箱找回来！

## 怎么玩

用方向键驾驶小船，按 A 把货箱推到同色码头。潮水每隔一轮换向，顺着水流推箱能省不少力气。

单人时按 B 切换小船，双人时各控制一艘船。
推最后一箱前，记得给搭档留出回程的水道。

![两艘船协作运送货箱](https://example.org/play.png)

[game.zip](https://example.org/game.zip)
```

提交前，确认图片和 ZIP 无需登录就能打开。NESBox 会把第一张 Markdown 图片当作封面，其余图片当作截图。如果编辑器生成了 HTML 图片标签，请改成示例中的 `![说明](网址)` 格式。游戏文件取自第一个以小写 `.zip` 结尾的链接，网址末尾不能带参数或锚点。

### 添加广告链接（可选）

把下面这段放在 Issue 正文最开头，排在封面和所有模板注释之前。第一行和最后一行的 `---` 都要保留。如果正文开头已有这样的配置区，把这两个字段加进去即可。

```yaml
---
ad_link: "https://example.org/games"
ad_text: "看看我的其他游戏"
---
```

`ad_link` 填完整网址。`ad_text` 是玩家看到的推广文案，省略时会显示网址。NESBox 会在链接中追加 `utm_source=nesbox`，方便你统计访问来源。

### 用命令行提交

如果习惯用 GitHub CLI，可以把带有公开附件链接的正文保存为 `issue.md`，再运行以下命令。`--body-file` 只读取正文，不会上传本地文件。

```sh
gh issue create -R mantou132/nesbox --title "你的游戏名" --body-file issue.md
```

## 提交之后

**请保持 Issue 打开。** 审核通过后，仓库所有者会设置平台、类型和最大玩家人数等标签，再关闭 Issue，游戏随即上架。

需要补充材料时，直接编辑原来的 Issue 即可。如果游戏已经上架，请在原 Issue 下留言说明改动，方便仓库所有者同步更新。

## 开发自己的游戏

参阅 [游戏开发入门（英文）](./DEVELOP_GAME.md)，包含 WASM-4、JavaScript 和 Rust/WASM 的从零开发步骤。

实现 NESBox API 的 JavaScript 和 Rust 游戏也可以投稿。JavaScript 开发可以参考[俄罗斯方块 - MT](./games/tetris/) 和 [@mantou/ecs](https://www.npmjs.com/package/@mantou/ecs)，Rust 开发可以参考[五子棋 - MT](./games/gomoku/) 和 [nesbox_utils](https://crates.io/crates/nesbox_utils)。需要压缩资源时可以使用 [NESBox Toolbox](https://nesbox-toolbox.vercel.app)。

可以直接在电脑浏览器打开 [NESBox 模拟器](https://nesbox.xianqiao.wang/emulator)，拖入游戏文件试玩。WASM-4 cartridge 的文件名需以 `.wasm4.wasm` 结尾。

需要自动加载时，启动 [NESBox WebApp](./packages/webapp/README.md)，在 `http://localhost:8000` 提供 `index.js`、`index_bg.wasm` 或 `index.wasm4.wasm`，并允许跨域读取。投稿前，将游戏构建成单个 `.js` 或 `.wasm` 文件，再打包成 ZIP。
