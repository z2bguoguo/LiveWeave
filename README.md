[![LiveWeave · 直播互动与自动化工作台](docs/public/banner.svg)](https://z2bguoguo.github.io/LiveWeave/)

<div align="center">

**简体中文** · [English](README.en.md)

[![最新版本](https://img.shields.io/github/v/release/z2bguoguo/LiveWeave?label=Release&color=635bd6)](https://github.com/z2bguoguo/LiveWeave/releases/latest)
[![Windows x64](https://img.shields.io/badge/Windows-x64-2469ad)](https://github.com/z2bguoguo/LiveWeave/releases/latest/download/LiveWeave-Windows-x64.zip)
[![使用文档](https://img.shields.io/badge/Docs-简体中文_%2F_EN-087b71)](https://z2bguoguo.github.io/LiveWeave/)

[下载便携版](https://github.com/z2bguoguo/LiveWeave/releases/latest/download/LiveWeave-Windows-x64.zip)　·　[使用手册](https://z2bguoguo.github.io/LiveWeave/)　·　[蓝图配方](docs/recipes.md)　·　[反馈问题](https://github.com/z2bguoguo/LiveWeave/issues)

</div>

## LiveWeave

**在本机用可视化蓝图编排直播互动，让 OBS 画面跟着事件变化。** 观众发出「我要排队」，蓝图判断关键词、添加昵称、累计人数，展示页同步更新队列。你也可以用一个快捷键叫号，或让游戏中的血量变化触发提示。

| 从哪里开始 | 可以做什么 |
| --- | --- |
| [直播连接](docs/live.md) | 接入哔哩哔哩直播开放平台或网页弹幕，按弹幕、礼物、醒目留言等事件分别编排 |
| [蓝图](docs/blueprints.md) | 连接事件、条件、变量和动作。用定时器、循环与可编辑曲线控制节奏 |
| [展示设计](docs/overlay.md) | 自定义分辨率和透明背景，组合富文本、头像、列表、进度条、时钟及动画弹窗 |
| [互动输出](docs/notifications.md) | 播放本地音效、滚动至指定行、切换组件显隐，或通过插件联动外设 |
| [本地运行](docs/maintenance.md) | SQLite 保存蓝图、画布、素材和队列。便携版支持更新检查、镜像下载与离线验签 |

## 第一次运行

1. 下载并完整解压 **[Windows x64 便携版](https://github.com/z2bguoguo/LiveWeave/releases/latest)**，双击 `start.cmd`。包内已含 Node.js 24，使用期间保持终端开启。
2. 打开[管理页](http://127.0.0.1:17861/)，在初始「弹幕排队」蓝图中选择「模拟运行」，用默认弹幕点击「运行测试」和「预览展示页」。模拟结果独立于真实队列。
3. 在 OBS 新建**浏览器源**，填入下方地址。宽高默认 **1920 × 1080**，修改画布后请同步调整。只采集展示页。
4. 在「直播连接」选择接入方式。保存并启用蓝图后，发送一条包含「排队」的弹幕，在「运行台」核对结果。

```text
http://127.0.0.1:17861/overlay
```

> 首次试用无需连接直播间或外设。工作台运行在本机，直播接入、在线图片与部分插件仍需要网络。当前内置直播平台为哔哩哔哩。

## 按场景搭建

- **观众点单** · [设置列表行、唯一编号和自动翻阅](docs/lists.md)，让长队列在有限画面内循环展示。
- **礼物目标** · [按礼物数量累加进度](docs/recipes.md)，配合弹窗和音效提示。
- **游戏互动** · [校准血条和数字识别](docs/game.md)，用受伤、恢复或低血量事件驱动画面。Windows 便携版包含采集插件。
- **扩展工作台** · [安装插件](docs/plugins.md)或[编写自己的节点](docs/develop.md)。第三方插件以本机用户权限运行，请先核对来源。

[排查连接与显示问题](docs/faq.md) · [备份与签名验证](docs/maintenance.md) · [贡献指南](CONTRIBUTING.md) · [AI 阅读入口](llm.md)
