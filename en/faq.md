# Troubleshooting

Run the [starter simulation](./start.md) to test logic. Then use a saved manual button to write a log. Add the streaming connection, OBS and external services one at a time.

## The page is blank

Check the first error in the terminal and whether another instance occupies the port. Visit the exact local address printed there. The dashboard is at the root. An empty transparent `/overlay` may be working normally. Hard refresh the dashboard with Ctrl+F5. Check for mixed program versions. Keep the original database and isolate problems in a fresh directory.

## An event is missing

| Observation | Check |
| --- | --- |
| No runtime event | Session, room number, live status, access mode |
| Event but no state change | Enabled flag, save status, execution wires, conditions, cooldown and errors |
| State changes but widget does not | Scope, layer name, text overrides and visibility |
| Works in browser only | OBS URL, port, dimensions, scene visibility and source cache |
| Duplicate actions | Copied triggers, wildcard handlers, shared hotkeys and multiple audio pages |

## Timing and lists

- Confirm the list overflows. Try a 50-pixel command at zero speed. Repeated changes may keep restarting a delay.
- Check every append limit on a shared list. A positive limit at any writer can trim history.
- For identical rows, replace the latest event with row fields. Snapshot local values before append.
- Wire both the per-frame execution port and the curve value. Check slow downstream actions.
- For hotkeys leave text fields and check scope, conflicts and Windows registration logs.

## Capture, sound and extensions

Refresh stale window selections. Check privileges and input source for blank capture. Pause the preview to inspect the crop. Verify playback destination and mixer before replacing audio. If a plugin is missing, inspect the first terminal error and its `index.js` path.

## Report a reproducible problem

In 运行台 find the current log file. Enable 调试模式 for one reproduction, note the local time and switch it off again. Logs rotate by date and size, about 10 MiB per file with up to 14 files by default.

In [Issues](https://github.com/z2bguoguo/LiveWeave/issues) include build, Windows version, plugin, minimal flow, sample input, expected and actual results. Share only relevant lines. Remove cookies, tokens, QR codes, messages, user IDs, private addresses and local paths.
