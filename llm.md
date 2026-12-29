# LiveWeave · AI 阅读入口 / AI project guide

> 本机运行的直播互动工作台。可视化蓝图将哔哩哔哩事件、本地输入和游戏采集连接到 OBS 展示层、音效及外设。  
> A local visual workflow editor for Bilibili live events, game capture, OBS browser overlays, audio and optional devices.

## Choose the right source

- Start with [README](README.md), [English README](README.en.md) and [the handbook index](llms.txt). The UI uses Chinese labels. English documentation does not imply an English runtime locale.
- [Chinese guide](docs/start.md) · [English guide](docs/en/start.md) · [site index](https://z2bguoguo.github.io/LiveWeave/llms.txt) · [flat bilingual corpus](https://z2bguoguo.github.io/LiveWeave/llms-full.txt).
- Check the target branch or release. The repository is now `z2bguoguo/LiveWeave`. Historical archive names, protocol constants and signed identities can contain older names. Never infer an asset name from the repository name alone.
- The bundled platform is Bilibili. Web chat and Open Live are two modes. Other platform interfaces are extension points. The Windows package also consumes [bilizzzplugin](https://github.com/z2bguoguo/bilizzzplugin), which is maintained separately.

## Code map

| Question | Read first | Check against |
| --- | --- | --- |
| 如何启动、保存、推送状态 / Local service | [server.js](server.js), [start.cmd](start.cmd) | [startup tests](test/startup.test.js) |
| 事件、端口和旧配置 / Schema | [public/schema.js](public/schema.js), [extensions.js](extensions.js) | [plugin tests](test/extensions.test.js) |
| 表达式、执行线与模拟 / Execution | [engine.js](engine.js), [logic](plugins/logic), [outputs](plugins/outputs) | [core](test/core.test.js), [timelines](test/timeline.test.js) |
| 画布、变量块、撤销 / Editing | [ui.jsx](ui.jsx), [editor.js](editor.js), [picker.jsx](picker.jsx), [variables.js](variables.js), [curve.jsx](curve.jsx) | [editor](test/editor.test.js), [variables](test/variables.test.js) |
| 展示、通知和列表 / Overlay | [widgets](plugins/widgets), [rich.jsx](rich.jsx), [studio.jsx](studio.jsx) | [studio](test/studio.test.js) |
| 直播与外设 / Integrations | [platforms](plugins/platforms), [triggers](plugins/triggers), [devices](plugins/devices), [region.jsx](region.jsx) | [platforms](test/platforms.test.js), [device notes](PERIPHERALS.md) |
| 更新与签名 / Updates | [update.js](update.js), [delivery.js](delivery.js), [integrity.js](integrity.js) | [integrity tests](test/integrity.test.js) |
| 用户文档 / Documentation | [navigation](docs/.vitepress/nav.mjs), [exporter](docs/.vitepress/export.mjs) | [contribution guide](CONTRIBUTING.md) |

## Runtime invariants

- The local dashboard is at `http://127.0.0.1:17861/`. Broadcast only `/overlay`. The documentation site is static and cannot control the local service.
- Each plugin has a category, folder and `index.js` default export. Descriptors reach the browser. Keep secrets out of public metadata, browser code and logs. Plugin installation runs trusted code without a sandbox.
- White execution edges sequence side effects. Blue input edges override literal fields. Cyclic wires are invalid. Loop and curve bodies use explicit execution ports. Keep event sources and device families separate.
- Simulation evaluates enabled matching flows on copied state. Preview data is not the saved queue. Test integrations with mocks. A successful command submission does not prove external delivery.
- List names select data, widget names select views and row IDs select records. Use row fields for historical values. See [scroll behavior](docs/en/lists.md).
- Default persistence is `data/studio.sqlite`. Do not use production data as a fixture. Avoid collecting real messages, cookies, account credentials, local paths or private device state.
- Use Node.js 24. Run `npm ci`, `npm test`, `npm run build` for the app. Docs use a separate lockfile and `npm --prefix docs ci`, `npm --prefix docs run build`. Distinguish unit, browser and physical-device verification in reports.
