# 参与 LiveWeave · Contributing

[简体中文](#贡献之前) · [English](#contributing-in-english) · [使用手册](https://z2bguoguo.github.io/LiveWeave/) · [插件接口](PLUGINS.md)

## 贡献之前

欢迎提交可复现的问题、蓝图配方、翻译和插件。先在 [Issues](https://github.com/z2bguoguo/LiveWeave/issues) 搜索相似报告。涉及持久化格式、插件接口或跨平台行为的改动，建议先用一个具体场景说明目标和兼容需求。

### 提交问题

- 写明版本号、Windows 版本、浏览器或 OBS 版本，相关插件及接入方式。
- 给出最小步骤，例如「手动按钮 → 列表入队 → 列表视图滚动」，分别说明期望和实际结果。
- 使用虚构用户名和模拟事件。只截取必要的脱敏日志。不要上传整个数据库、Cookie、令牌、二维码、账号、私信或控制凭据。
- 涉及敏感漏洞时，若仓库已提供私密报告入口，请先通过该入口联系维护者。不要在公开问题中附带可用凭据。

### 启动隔离的开发实例

准备 Node.js 24，进入仓库根目录。以下是 PowerShell 示例，测试目录在系统临时目录中，每次执行创建新的路径。

```powershell
npm ci
npm test
$env:PORT = '17862'
$env:DATA_DIR = Join-Path $env:TEMP ("liveweave-" + [guid]::NewGuid())
$env:LOG_DIR = Join-Path $env:DATA_DIR 'logs'
npm start
```

打开 [测试管理页](http://127.0.0.1:17862/) 和 [测试展示页](http://127.0.0.1:17862/overlay)。修改前端后重新运行 `npm run build` 并刷新。修改插件入口或服务端后重启。全局快捷键依赖 Windows 辅助程序，独立游戏插件在 [bilizzzplugin](https://github.com/z2bguoguo/bilizzzplugin) 维护。

### 检查改动

| 改动类型 | 请验证 |
| --- | --- |
| 触发器和平台 | 匹配与不匹配的事件、缺失字段、切换来源、重复保存后旧监听是否清理 |
| 逻辑和执行 | 手填与连线、模拟隔离、异常分支、中止、旧配置兼容 |
| 展示组件 | 管理页与独立展示页、透明画布、不同尺寸、空数据与连续事件 |
| 外设 | 模拟和替身驱动优先，覆盖未连接、取消和超时。明确哪些行为未经真机验证 |
| 数据和更新 | 在副本上验证迁移、重启与失败处理，保留签名、完整性与授权检查 |
| 文档 | 两种语言内容一致，示例能复现，导航、搜索和链接正常 |

应用代码修改后运行 `npm test` 和 `npm run build`。为行为变化补回归测试。插件默认一个文件夹一个入口，已有配置使用的 ID、名称和端口应保持兼容或提供迁移。

### 编辑文档

```sh
npm --prefix docs ci
npm --prefix docs run dev
npm --prefix docs run build
```

中文正文位于 `docs/*.md`，英文位于 `docs/en/*.md`。新增页面同步更新 `docs/.vitepress/nav.mjs`。文档构建生成供 AI 检索的纯文本和 Markdown 副本，不要直接修改构建产物。调整根目录介绍时同步核对两份 README。

### 提交合并请求

从最新 main 创建主题分支，每次聚焦一个问题。说明用户可观察到的变化、复现或验证步骤、兼容性与已知限制。涉及界面时附脱敏截图。不要提交运行数据、日志、依赖目录、生成的前端文件或打包产物。只提交有权分发的代码和素材。

## Contributing in English

1. Search existing [issues](https://github.com/z2bguoguo/LiveWeave/issues) first. Include the build, OS, browser or OBS, plugin versions, a minimal flow and expected versus actual behavior. Replace real user data with synthetic examples.
2. Use Node.js 24. Run `npm ci`, `npm test` and `npm start` at the root. The PowerShell example above sets a fresh data folder and port 17862. Keep live data and devices separate. Rebuild UI changes with `npm run build`. Restart after server or plugin entry changes.
3. Cover both matched and unmatched triggers, cancellation, repeated saves, simulation isolation and old configurations. Test a widget in both the editor and the standalone overlay. Use mock devices and identify any hardware you did not test.
4. For docs, run the three commands above. Pair `docs/name.md` with `docs/en/name.md` and update navigation. Document actual behavior and keep Chinese UI labels searchable.
5. Open a focused pull request against main. Explain the change, tests, compatibility and limits. Redact screenshots. Do not submit credentials, session data, databases, logs, generated bundles or unlicensed assets. Use private reporting for sensitive issues where available.
