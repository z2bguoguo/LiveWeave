[![LiveWeave — livestream automation](docs/public/banner.svg)](https://z2bguoguo.github.io/LiveWeave/en/)

<div align="center">

[简体中文](README.md) · **English**

[![Latest release](https://img.shields.io/github/v/release/z2bguoguo/LiveWeave?label=Release&color=635bd6)](https://github.com/z2bguoguo/LiveWeave/releases/latest)
[![Windows x64](https://img.shields.io/badge/Windows-x64-2469ad)](https://github.com/z2bguoguo/LiveWeave/releases/latest/download/LiveWeave-Windows-x64.zip)
[![Documentation](https://img.shields.io/badge/Docs-EN-087b71)](https://z2bguoguo.github.io/LiveWeave/en/)

[Download](https://github.com/z2bguoguo/LiveWeave/releases/latest/download/LiveWeave-Windows-x64.zip) · [Handbook](https://z2bguoguo.github.io/LiveWeave/en/) · [Recipes](docs/en/recipes.md) · [Issues](https://github.com/z2bguoguo/LiveWeave/issues)

</div>

## LiveWeave

**Build livestream interactions with visual blueprints and display the results in OBS.** When a viewer types “我要排队”, the starter blueprint checks the message, adds a row and increments a counter. Assign a hotkey to advance the queue or turn game health changes into alerts.

| Workspace | What you can do |
| --- | --- |
| [Live connection](docs/en/live.md) | Connect through Bilibili Open Live or web chat. Handle messages, gifts and paid messages separately. |
| [Blueprints](docs/en/blueprints.md) | Wire events to conditions, variables and actions. Control timing with timers, loops and editable curves. |
| [Overlay designer](docs/en/overlay.md) | Place rich text, avatars, lists, progress bars, clocks and animated alerts on a transparent canvas. |
| [Outputs](docs/en/notifications.md) | Play local audio, scroll to a row, toggle visibility and control connected peripherals. |
| [Local storage](docs/en/maintenance.md) | Keep blueprints, layouts, media and queues in SQLite. The portable build supports update checks, mirrors and offline signature verification. |

## Try the starter queue

1. Extract the complete [Windows x64 portable release](https://github.com/z2bguoguo/LiveWeave/releases/latest) to a writable folder. Run `start.cmd` and keep the terminal open. Node.js 24 is included.
2. Open the [dashboard](http://127.0.0.1:17861/). In 蓝图 (Blueprints), select 模拟运行, run the sample with 运行测试 and click 预览展示页. The preview uses a copy of your queue.
3. Add an **OBS Browser Source** with the URL below. Match the canvas size, initially **1920 × 1080**. Keep the dashboard off stream.
4. Connect a room in 直播连接, enable and save the flow, then send a message containing 排队. Check the live queue in 运行台.

```text
http://127.0.0.1:17861/overlay
```

> Simulation works without a room or hardware. Live connections, remote images and some plugins need network access. Bilibili is the bundled streaming platform. The dashboard uses Chinese labels.

## Build a scene

- [A request queue](docs/en/lists.md) with stable row IDs, variable templates and timed scrolling.
- [A gift goal](docs/en/recipes.md) with a progress bar, sound and an animated alert.
- [A game overlay](docs/en/game.md) driven by bar detection or numeric OCR. The Windows package includes the capture plugin.
- [Install an extension](docs/en/plugins.md) or [write a node](docs/en/develop.md). Only load trusted code. Plugins run with your account's permissions.

[Troubleshooting](docs/en/faq.md) · [Backup and verification](docs/en/maintenance.md) · [Contributing](CONTRIBUTING.md) · [AI reading guide](llm.md)
