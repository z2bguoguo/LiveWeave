# Four recipes

Use a new flow for each experiment. White execution wires determine order. Blue data wires supply values. Chain multiple actions in sequence.

## 1 · Join by chat, advance by key

1. Place a list named `waiting` and bind its list variable to `queue`. Insert row index, row username and row content with spaces in between.
2. Add 弹幕 (chat) and 运算 / 比较 (comparison). Choose 包含 (contains). Wire message text to the left input and type `"排队"` on the right.
3. Connect execution to 条件分支 (branch) and comparison output to its condition. Wire 是 (yes) to 列表入队 (append). Use `queue`, message text and limit 0. Disable the original example if it would append twice.
4. Wire a separate Ctrl+Alt+J 快捷键 trigger to 列表操作 → 移除首行 for `queue`. Save and focus the dashboard outside text fields.
5. Add two viewers and press the key. Viewer two should move to the top. Count total joins separately from current length.

## 2 · A gift goal with one completion alert

Bind a progress bar to global variable `flowers` with maximum 100. Add a notification named `goal`.

- Compare the incoming gift name against `"小花"`. Route matching gifts through 是.
- Store the old value in a local variable `before` using 读取变量 for `flowers`. Then add the event count to `flowers`.
- Branch on `local.before < 100 && v.flowers >= 100` and trigger the `goal` notification on yes. A jump from 99 to 101 fires once. Reaching 102 later does not.
- Simulate this message starting from zero. Expect two units of progress. Change the count to 100 to inspect the notification command.

```json
{"platform":"bili","type":"gift","user":"示例观众","gift":"小花","count":2,"price":100,"raw":{}}
```

## 3 · Rotate two notices

Create text layers `a` and `b`. Wire a repeating timer at 10000 ms to increment `turn` by one, then chain two visibility actions. Use `v.turn % 2 == 1` for a and `v.turn % 2 == 0` for b. Only a remains visible after the first tick, then only b. A manual button can set the starting visibility before the first tick.

## 4 · Animate progress

Bind a bar with maximum 100 to `pulse`. Connect a manual trigger to 时间曲线. Set (0,0), (1500,100), (3000,0), 20 FPS and smooth interpolation. Wire 每帧执行 to 写入变量 for `pulse` and 触发值 to its value. Connect 完成 to a log action. Save and press once. Progress rises and falls, then exactly one completion is logged. Rendering can refresh less often than the curve.
