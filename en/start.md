# Your first run

**Goal** — put a viewer named 示例观众 in a simulated queue without a room, a game or a device.

## Get the portable build

Download `LiveWeave-Windows-x64.zip` from [Releases](https://github.com/z2bguoguo/LiveWeave/releases/latest). Build 21 and earlier need a [one-time manual upgrade](./maintenance.md). “Source code” does not include the portable runtime. [Back up an existing installation](./maintenance.md) before moving it.

1. Extract the entire archive on Windows x64 into a writable folder such as `D:\LiveWeave`.
2. Launch `start.cmd` beside the bundled Node.js executable. Keep the terminal running.
3. Visit the [dashboard](http://127.0.0.1:17861/). Substitute the terminal's port in all local URLs if customized.
4. A fresh database starts with 弹幕排队. Existing installations restore saved work. Keep your database even if you no longer see the example.

## Test both branches

In 蓝图 (Blueprints), enable the starter flow, select 模拟运行 (Simulate), and use this input.

```json
{"type":"chat","platform":"bili","user":"示例观众","uid":"101","text":"我要排队","raw":{}}
```

1. Choose 运行测试. The last entry of `preview.lists.queue` should contain 示例观众. The count in `preview.v.total` should increase by one.
2. Click 预览展示页 to preview the overlay. Replace the message with 晚上好. The starter flow should now skip the append.
3. Exit the preview. Each run copies current state. All enabled matching flows participate, but the real queue stays unchanged.

::: tip Why is OBS unchanged?
The preview lives in the dashboard. To test a real write, connect a [manual button](./blueprints.md) to an append action, save and press it in 运行台, or connect a room.
:::

## Find your workspace

| Tab | Purpose |
| --- | --- |
| 蓝图 | Build and simulate flows |
| 展示设计 | Size the canvas and bind layers |
| 直播连接 | Choose a platform and room |
| 外设 | Connect optional services or capture |
| 运行台 | Inspect events, variables, queues and logs |

Ctrl+S saves changes, cancels running tasks and rebinds timers. Finish changes before going live.

## Add OBS

Create a Browser Source for `http://127.0.0.1:17861/overlay` at 1920 × 1080. Use a static text layer to distinguish a transparent empty scene from a loading failure. Then [connect a room](./live.md). Disconnect active integrations before stopping the terminal with Ctrl+C. Restart from the same folder.
