# 参与贡献

欢迎改进翻译、配方、插件和测试。开始前阅读[完整贡献指南](https://github.com/z2bguoguo/LiveWeave/blob/main/CONTRIBUTING.md)。

## 从源码运行

准备 Node.js 24，在项目根目录运行以下命令。源码模式不包含便携版附带的 Windows 辅助程序和独立游戏采集插件。

```sh
npm ci
npm test
npm start
```

`npm start` 在启动前构建界面。建议使用单独的测试目录和端口，避免使用真实直播数据。测试新功能时先用模拟事件和输出日志。

## 在本地编辑文档

```sh
npm --prefix docs ci
npm --prefix docs run dev
npm --prefix docs run build
```

开发预览使用终端输出的 `/LiveWeave/` 地址。中英文页面保持同名。新增页面后更新导航，并确认站内搜索、语言切换、返回链接和代码示例可用。

## AI 阅读入口

[代码导航](https://github.com/z2bguoguo/LiveWeave/blob/main/llm.md) · [文档索引](https://z2bguoguo.github.io/LiveWeave/llms.txt) · [双语纯文本全文](https://z2bguoguo.github.io/LiveWeave/llms-full.txt)。这些文件仅包含公开资料，不需要上传数据库或登录数据。
