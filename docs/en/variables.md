# Variables and logic

Click a supported field to insert a variable as one chip. Arrow keys move across a chip and Backspace removes it as one unit. A name is a plain identifier. A template mixes text and chips. An expression evaluates a value, so quote literal strings such as `"小花"`.

## Lifetime

| Scope | Use |
| --- | --- |
| Global | Persistent score, target or latest gift |
| Local | Intermediate result for one execution, also copied into appended rows |
| Event | Sender, message or count from this trigger |
| Row | Saved values for an individual list entry |
| Device | Current reading from a connected plugin |

Stored variables accept strings, numbers and booleans. 读取变量 returns zero for a missing global. Direct field access can yield an absent value. The engine allows 2,000 globals and 100 named lists. Row limits are independent. Give unrelated flows distinct names.

## Pick the calculation

Use 常量 / 表达式 for a computed value, 读取字段 for a field and 列表长度 for current size. 运算 / 比较 supports arithmetic, comparisons, logical operators, string matching and concatenation. 函数 applies a function. 选择值 returns one of two results. 随机分支 uses a percentage. 冷却限制 shares a cooldown by name. Include a nonempty viewer ID in the name for per-viewer cooldowns.

## Expressions

| Input | Effect |
| --- | --- |
| `contains(e.text, "排队")` | Test a keyword |
| `clamp(num(e.count) * 5, 0, 100)` | Scale and limit a contribution |
| `round(v.score / 10)` | Round the quotient |
| `len(lists.queue)` | Count rows |
| `e.count >= 5 ? "Large gift" : "Thanks"` | Choose a label |
| `split(e.text, " ")[0]` | Extract the first word |

This is a restricted expression grammar. Check divisors and numeric conversions. Expressions are limited to 1,024 characters. Capture values in local variables before a delay when other concurrent events could change global state.
