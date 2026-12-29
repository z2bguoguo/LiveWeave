# Wiring and shortcuts

Start with execution order. Then connect data to the inputs of each action.

| Marker | Meaning |
| --- | --- |
| White triangle | Execution. Each output leads to one next action. |
| 是 / 否 | True / false. Exactly one branch runs. |
| Blue circle | Data. One output can supply many inputs. Each input keeps one connection. |
| 已连接 | The upstream value overrides the editable field. Disconnect to edit it again. |

选择值 selects a value. 条件分支 selects a path. Pure calculations run when read. A data wire alone cannot start an action.

## Edit the canvas

1. Right-click empty space or search the node library. Pick source, group and event.
2. Drag between handles or click both ends. Changing an event, function or device action may remove incompatible ports. Review the warning first.
3. Box-select both ends of a wire to copy a connected group. Right-click a node to duplicate, disconnect or delete it.
4. Hold and drag the right button to pan. A short click opens the menu. Space also pans the blueprint. Hover over fields for hints.

| Shortcut | Action |
| --- | --- |
| Ctrl+S | Save workspace |
| Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z | Undo, redo |
| Ctrl+A, C, X or V with Ctrl held | Select all, copy, cut, paste |
| Ctrl+D, Delete | Duplicate, delete selection |

Leave text fields before using canvas commands. Undo cannot reverse an external action that already ran.

## Manual buttons and hotkeys

Under 本地与外设 → 本地控制, name a 手动按钮 trigger, connect it to 输出日志 with a fixed message, save and click it in 运行台. Check for one log entry. Right-click the trigger to place a button in the designer, or bind an existing button and supply its numeric value.

For 快捷键, focus the key field and press F1–F12 or a letter, digit or function key with Ctrl, Alt or Shift. The default scope is the focused dashboard. Save Windows global bindings and inspect registration logs for conflicts. Restricted stop paths remain dashboard-only. Multiple matching triggers may run for the same input.
