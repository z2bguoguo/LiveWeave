# Timers, loops and curves

| Need | Node | Unit |
| --- | --- | --- |
| Pause this path | 延时 | ms, up to 60000 |
| Run once or repeat | 定时触发器 | ms, minimum 500 |
| Run daily | 每天定时触发 | Local 24-hour time |
| Repeat while a condition holds | 条件循环 | Iterations |
| Sample a changing value | 时间曲线 | ms and frames per second |

One-shot timers wait one interval after binding. Saving or restarting binds them again. Enter `20:30` or `20:30:05` for daily triggers. Keep the process running. A new timer tick may overlap a previous task.

## Trace a loop

Use counter `i`, start 1, increment 2, maximum 10 and condition `local.i <= 5`. Connect the body to a log of the counter and the completion port to a separate log.

The condition is checked before each pass. The body sees 1, 3 and 5. Each pass waits for its path, then computes the increment. At 7 the condition fails. Completion sees a final value of 7 and three iterations. Iterations start at 1.

Never draw a return wire. Negative steps and nested loops work. Use separate names for nested counters. Each level permits up to 10,000 iterations. A total execution budget also applies, with a smaller simulation budget.

## Edit a curve

1. Use a manual trigger. Click blank graph space to add a point. Drag a dot or enter time and value below the graph, then press Enter.
2. Start at 0 ms. Times must increase strictly. The last time sets duration. Use 2–256 points up to one hour.
3. Choose 线性 for linear, 平滑 for eased segments or 保持 for a step function. Select 1–120 FPS.
4. Connect 每帧执行 to an action. Connect 触发值, elapsed milliseconds and frame index as data, or read 曲线值, 曲线时间 and 曲线帧 in local variables. Frame indices start at zero.
5. 完成 runs after the final sample. Slow paths skip stale intermediate frames. Avoid estimating elapsed time by counting actions.

Simulation uses virtual time. Try the [progress bar recipe](./recipes.md) to observe real timing. Target services and browser rendering may update more slowly than the curve.
