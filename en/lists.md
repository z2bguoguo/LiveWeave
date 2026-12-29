# Queues and scrolling

Several widgets can show the same list with separate templates and scroll positions.

| Identifier | Example | Meaning |
| --- | --- | --- |
| List name | `queue` | Data used by append, remove, length and list binding |
| Widget name | `waiting` | Target of a scroll action |
| Row ID | `request-42` | Stable across reordering and deletions of other rows |
| Index | 1, 2, 3 | Display order, recalculated after edits |

## Store and display

1. In 列表入队, enter a name and a template. Store only the message if the row template already prints the username.
2. A limit of 0 keeps every row. A limit of 50 retains only the latest 50 after that append. Check every writer to a shared list, especially older flows.
3. A blank ID generates a unique value. Custom IDs must be unique in the list and at most 128 characters. A viewer ID alone prevents a second simultaneous entry.
4. Bind the widget to `queue`. Insert index, row username and row content. Save a local score before append to display that historical value per row.
5. Inspect IDs and remove individual rows in 运行台. 列表操作 removes the first or last row, reverses order or clears the list.

## Automatic behavior

Set 自动滚到底 (follow bottom) and 上下翻阅 (browse) independently. Add enough rows to overflow the view first.

| Mode | Behavior |
| --- | --- |
| 关闭 | Off |
| 固定间隔 | Repeat in milliseconds, minimum 100 |
| 列表变化时 | Trigger on a change in row data, size or order |
| 变化后延迟 | Restart the delay after each change |

Try following after 800 ms of quiet at speed 0. Browse every 45000 ms at 80 pixels per second with a 2000 ms pause at the top. For 1200 pixels of travel a round trip takes about 32 seconds.

Simultaneous requests follow the bottom first, then move up, pause and return. Repeated pending requests of the same kind coalesce.

## Target a specific row

Connect append execution to 列表视图滚动. Pick widget `waiting`, choose 列表项 ID and connect the new row ID from append. Other targets include top, bottom and an absolute pixel offset from the top.

Zero speed jumps immediately. Offsets clamp to the available range. Missing IDs leave the current position unchanged. An explicit command interrupts current automatic motion and clears pending requests. Future automatic triggers still run.

Unlimited rows consume database space, memory and rendering time. Keep a separate cumulative counter when only recent rows need to be displayed.
