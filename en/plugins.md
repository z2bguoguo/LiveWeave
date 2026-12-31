# Devices and plugins

Chat, queues and OBS work without hardware. Use authorized devices, test with simulated output and keep independent controls available. A remote command may not arrive after disconnection.

## Optional integrations

| Plugin | Setup | First check |
| --- | --- | --- |
| Home Assistant | Service root, long-lived token and optional entity | Read a test entity. Its first read is the baseline, then changes are checked about every three seconds. |
| OpenRGB | Enable SDK Server, typically `127.0.0.1:6742` | Inspect zero-based controller IDs. Disconnecting does not restore old effects. |
| Game capture | Game window or OBS input | [Calibrate](./game.md) and log events. |
| DG-LAB | Compatible app or Windows browser Bluetooth | Confirm the intended session on a trusted network or browser. |
| YOKONEX | Configured game and authorized app session | Confirm account and connection state. |

Choose the family before choosing an action on 设备. Available fields follow the action. See the [Chinese compatibility notes](https://github.com/z2bguoguo/LiveWeave/blob/main/PERIPHERALS.md).

### DG-LAB reports channel data but blocks output

Under 外设 → DG-LAB, select the target, set the limit and choose 授权本次扫码连接. Authorization lasts for the connection with no countdown. Saving clears outputs and pending work while retaining authorization. Authorize again after an emergency stop, disconnect, QR rotation or shutdown.

### The target changes but the app shows zero

The software target and last reported channel level are separate from physical output. A dash means no report. Intensity actions do not send pulse frames. Increases use the current software target, which returns to zero when its duration ends. Intensity commands less than 500 ms apart on one channel are rejected without replay.

To request both, explicitly select 设备 → DG-LAB → 强度与波形 and set the channel, target, waveform and duration. V4 reads the channel level and only adjusts the difference when needed. It checks the result before starting the waveform. Timed tasks clear and reset at the end. Simulate first, then check limits and connection with no body contact. Do not raise limits to troubleshoot the display.

### Delayed reports and manual retry

For V4 combined actions, LiveWeave waits 300, 400, 500 and 800 ms in sequence before up to four status reads after the adjustment acknowledgment. Only the reads are retried. Playback starts once the target is reported, without deducting the wait from its duration.

If the target remains unconfirmed, LiveWeave clears tasks and requests zero. After zero is confirmed, review the channel, target, waveform and duration under 外设 → DG-LAB and choose 重发一次 within 30 seconds to retry just that action once. Saving, switching targets, another command on that channel or emergency stop cancels the offer. If zero cannot be confirmed, output locks. Check the device directly.

### Holding a channel and migrating old graphs

Starting with Build 25, legacy DG-LAB intensity and waveform nodes are marked 已失效. Execution skips them and continues along the existing wire. Copies remain inactive. Create a new 设备 node, select DG-LAB, configure it and reconnect the wires. Existing clear, zero and emergency stop nodes remain active.

Enter 100–10000 milliseconds or `-1`. The latter holds the channel until its next accepted command, without blocking the graph or the other channel. A waveform alone does not set intensity. Use 强度与波形 for both. Rate-limited commands do not take over. The device panel shows held channels.

Clearing, zeroing, saving, stopping or disconnecting ends the affected hold. Reconnection never resumes it. V4 uses short tasks renewed locally. Keep an independent way to stop the device if a connection fails.

## Install or remove

1. Exit and back up `data` and your custom plugins. Review code, helper processes and dependencies. Extensions run unsandboxed with your user privileges.
2. Merge files beside `start.cmd`. The path is `plugins/category/folder/index.js`, for example `plugins/logic/double/index.js`. Avoid nested plugins directories.
3. Keep bundled folders intact. The active version loads before the launch directory. Avoid duplicate folder names or IDs.
4. Restart, refresh the dashboard and OBS source, then check the appropriate menu. Test without external side effects.
5. Remove dependent nodes and layers before uninstalling. Save, exit, move the custom folder aside and restart.

The six directories are `platforms` (connections), `triggers` (event sources), `logic` (calculations), `outputs` (actions), `devices` (integrations) and `widgets` (overlay layers). User-installed extensions are outside the package signature. Never embed credentials in a client module or example.
