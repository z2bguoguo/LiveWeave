# Events and fields

Pick a source first. Live triggers also expose `platform` and `platformName`. The rows below identify ports, not a guarantee that every upstream message contains every field. “Viewer” means `user`, `uid` and `avatar`. Preserve IDs as strings.

## Bilibili

| Event | type | Outputs |
| --- | --- | --- |
| Chat | chat | Viewer, text, medal, guardLevel |
| Gift | gift | Viewer, gift, giftImage, count, price, giftId |
| Membership | guard | Viewer, guardLevel, count, price |
| Paid message | sc | Viewer, text, price, messageId, duration |
| Retraction | scDelete | ids array |
| Entry, follow, share | enter / follow / share | Viewer |
| Like | like | Viewer, count |
| Popularity | popularity | value |
| Live start / end | live / end | room, time |
| Raw command | raw | cmd, raw |
| All live events | any | type, cmd, raw |

A blank raw-command filter matches multiple inputs from that platform. Inspect `cmd` first and then enter an exact name. Wildcard and specific triggers can both match the same message. Avoid counting it twice. Price units depend on the source and event.

## Local events

| Source | Outputs |
| --- | --- |
| Manual button, hotkey | value or key |
| Interval timer | time and interval in milliseconds |
| Daily timer | time on the host clock |
| Home Assistant | entityId, oldState, newState after the baseline read |
| OpenRGB | online, controllers |
| YOKONEX | yokonexOnline, yokonexState |
| DG-LAB | Separate triggers for connection, buttons and channel readings |
| Game capture | See [health and character events](./game.md) |

## Which value should I display?

Use the current event for its sender, even after a delay. A persistent display of the latest event can change when another event arrives. To retain the latest gift, write its name into a global variable only on gifts. In a list, select 本行 (current row) so each row keeps its own viewer.
