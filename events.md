# 触发器与字段参考

先选来源再选事件。直播事件另有平台编号 `platform` 和平台名称 `platformName`。下表列的是可连接的业务字段，端口是否有值取决于当前消息。代码名用于核对模拟数据，平时可直接选中文变量块。

## 哔哩哔哩

下表的「用户」代表 `user`、`uid`、`avatar`。把用户编号当文本保存，避免长编号精度丢失。

| 事件 | type | 主要输出 |
| --- | --- | --- |
| 弹幕 | chat | 用户、text、medal、guardLevel |
| 礼物 | gift | 用户、gift、giftImage、count、price、giftId |
| 上舰 | guard | 用户、guardLevel、count、price |
| 醒目留言 | sc | 用户、text、price、messageId、duration |
| 撤回留言 | scDelete | ids，留言编号数组 |
| 进入房间、关注、分享 | enter / follow / share | 用户 |
| 点赞 | like | 用户、count |
| 人气 | popularity | value |
| 开播、下播 | live / end | room、time |
| 原始命令 | raw | cmd、raw |
| 全部直播事件 | any | type、cmd、raw |

「原始命令」的命令名留空时会匹配该平台的多种输入。例：需要确认弹幕原始结构，可先观察 `cmd`，再填入实际命令名。通配和具体事件可能同时匹配，不要给两者配置相同的累加动作。`price` 取决于消息来源与类型，不能直接当作统一人民币金额。

## 本地与外设

| 来源 | 输出及用途 |
| --- | --- |
| 手动按钮 | value，按钮传入的数值 |
| 快捷键 | key，命中的组合键 |
| 定时触发器 | time、interval，本次触发时间和间隔，单位毫秒 |
| 每天定时触发 | time，本机触发时刻 |
| Home Assistant | entityId、oldState、newState，初次读取建立基线 |
| OpenRGB | online、controllers，连接状态和控制器信息 |
| 役次元 | yokonexOnline、yokonexState |
| DG-LAB | 设备变化、按键、通道状态分别提供连接信息、按键编号和通道读数 |
| 游戏采集插件 | 血量变化与角色切换字段见[游戏采集](./game.md) |

## 选择取值来源

- 当前这条消息的昵称用「事件 → 用户名」。更新慢的流程也应使用本次事件字段。
- 长期挂在画布上的信息可以取最近事件，但后续事件可能覆盖它。只想保留最后一次礼物名称时，用礼物触发器写入全局变量。
- 一条列表记录的昵称用「本行 → 用户名」。不要用最近事件替代，否则整列会同时变成最新观众的名字。
