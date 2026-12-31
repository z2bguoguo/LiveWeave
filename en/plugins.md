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

Pairing allows status updates. Under 外设 → DG-LAB, select the target, set the software limit and choose 授权 5 分钟. Saving clears outputs and cancels pending tasks. The saved blueprint can control the same target under the original limit until the original deadline. Authorize again after expiry, an emergency stop, a disconnect or QR rotation. Expiry alone does not require a new QR code.

## Install or remove

1. Exit and back up `data` and your custom plugins. Review code, helper processes and dependencies. Extensions run unsandboxed with your user privileges.
2. Merge files beside `start.cmd`. The path is `plugins/category/folder/index.js`, for example `plugins/logic/double/index.js`. Avoid nested plugins directories.
3. Keep bundled folders intact. The active version loads before the launch directory. Avoid duplicate folder names or IDs.
4. Restart, refresh the dashboard and OBS source, then check the appropriate menu. Test without external side effects.
5. Remove dependent nodes and layers before uninstalling. Save, exit, move the custom folder aside and restart.

The six directories are `platforms` (connections), `triggers` (event sources), `logic` (calculations), `outputs` (actions), `devices` (integrations) and `widgets` (overlay layers). User-installed extensions are outside the package signature. Never embed credentials in a client module or example.
