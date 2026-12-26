# 引力台 · Bili DG-LAB

[![Windows](https://github.com/z2bguoguo/bilidglab/actions/workflows/build.yml/badge.svg)](https://github.com/z2bguoguo/bilidglab/actions/workflows/build.yml)
[![CodeQL](https://github.com/z2bguoguo/bilidglab/actions/workflows/codeql.yml/badge.svg)](https://github.com/z2bguoguo/bilidglab/actions/workflows/codeql.yml)

在本机用节点蓝图连接 B 站直播事件、快捷键、队列与 DG-LAB。Node.js 24 负责连接与执行，SQLite 保存蓝图、图层、列表和变量，浏览器负责编辑和预览。

## Windows 快速启动

1. 从 [Releases](https://github.com/z2bguoguo/bilidglab/releases/latest) 下载 BiliDG-Windows-x64.zip，完整解压到可写目录，双击 **start.cmd**。便携包包含 node.exe、依赖与全局快捷键程序。保持终端运行。
2. 管理地址为 [127.0.0.1:17861](http://127.0.0.1:17861)。默认蓝图处理包含“排队”的弹幕。在「模拟运行」点击运行测试和预览展示页，无需账号或设备。模拟会跳过延时并记录设备操作，数据仅用于预览。
3. 进入「连接」选择直播模式。回到蓝图，保存之后生效。点击「运行台」看日志、触发手动事件、修改变量或处理队列。
4. 在 OBS 加入浏览器源 [127.0.0.1:17861/overlay](http://127.0.0.1:17861/overlay)，宽高按画布设置，默认 1920 × 1080。只捕获展示页，避免泄露控制台、账号信息或配对码。
5. 退出前先急停并在设备端确认停止，断开直播后使用 Ctrl+C 关闭进程。升级时停服后保留 data 目录。工作流及画布可以通过顶栏导出和导入 JSON，运行数据不在导出文件中。

## 蓝图

从节点库拖入节点。白色三角决定执行顺序，条件的绿色、红色端口分别对应是、否。蓝色圆点传值，可扇出。每个执行出口和数据入口仅保留一条线。选中后 Delete 删除。单次执行遇到重复执行节点或循环数据依赖会报错。重复任务用定时事件，最短 500 毫秒。

| 类别 | 用途 |
| --- | --- |
| 事件触发器 | 弹幕、礼物、上舰、醒目留言及删除、点赞、进入、关注、分享、开播、下播、人气、原始命令、全部直播事件、设备变化、按键、通道反馈、定时、快捷键、手动 |
| 逻辑与运算 | 读字段、读变量、列表长度、常量、表达式、算术、比较、文本、函数、选择值、分支、冷却、概率、延时 |
| 执行输出 | 赋值、累加、本次局部变量、入队、移除、反转、清空、组件显隐、文字覆盖、日志、设备操作、急停 |

快捷键通过事件节点录制，保存后 Windows 注册全局热键。注册成功的键在「连接」可查，占用冲突见运行日志。全局服务不可用时网页在前台仍支持热键。可用 F1–F12，或 Ctrl、Alt、Shift 搭配字母、数字、功能键。**Ctrl+Alt+F9** 专用于急停。多条蓝图共用同一键将一起触发。

### 数据与表达式

- e 为当前事件，提供 user、uid、text、gift、count、price、cmd、value 和 raw。不同模式字段与价格单位按来源保留，积分计算前检查运行台原始数据。原始命令事件可指定完整命令名或留空。字段节点可填写 e.raw.data.fans_medal_level 等路径。
- v 为持久变量，local 仅在本次执行有效，lists 为列表，device 为设备快照，now 为毫秒时间。变量初始值可在运行台以 JSON 设置。支持数字、布尔值及文本。节点名称可使用模板，例如 user_{{e.uid}}。冷却按渲染后的名称共享。
- 数值输入支持表达式，例如 clamp(e.count * 2, 0, 5)、(v.score || 0) >= 10 && contains(e.text, "加入")。文本常量需加引号。支持 min、max、abs、round、floor、ceil、sqrt、random、len、num、str、upper、lower、starts、ends、split、not、三元条件与下标访问。表达式由白名单解释器求值。
- 模板输入直接填写文本，双花括号内求值。列表入队快照存储 text、user、uid、count、price、gift、time 和所有局部变量。每个列表最多 500 行。先将计算结果写入局部变量 points，再使用行模板 {{index}}. {{row.user}} · {{row.points}} 分。未快照的 v.score 等随全局值实时更新。
- 展示设计支持文本、列表、矩形、进度条、时钟。拖动移动，右下角缩放，右侧可精确输入位置尺寸、文字样式、透明度和旋转。进度条内容应输出数字。工作流用组件名称控制显隐及文字覆盖。底色不透明度 0 为透明，50 为半透明。
- 模拟事件示例为 {"type":"gift","user":"小雨","gift":"小花","count":2,"price":100,"raw":{}}。模拟使用当前草稿与运行状态副本，执行所有匹配的启用蓝图。

## 直播接入

- [直播开放平台](https://open-live.bilibili.com/document/bdb1a8e5-a675-5bfe-41a9-7a7163f75dbf) 使用项目 ID、主播身份码和访问密钥。实现项目启动、签名、项目与长连接心跳、重连及结束。事件范围取决于项目权限。
- 网页模式使用 [bilibili-live-danmaku](https://www.npmjs.com/package/bilibili-live-danmaku)，源自 [bilibili-live-ws](https://github.com/simon300000/bilibili-live-ws)。同时参考 [blivedm](https://github.com/xfgryujk/blivedm) 的双模式设计。无需开发者密钥。进入「连接 → 网页弹幕」，填写房间号，选择「B 站扫码登录」，用哔哩哔哩 App 扫码并在手机确认。Node 在本机接收登录会话并自动连接。未填房间号时可稍后填写再点击连接。二维码过期可刷新，请勿直播展示二维码。此方式使用 B 站网页端登录接口，可能受平台调整影响。
- 也可切换至「游客」自动获取访客标识，或手动填写本人 Cookie。「断开」保留本次扫码会话，「退出本地登录」断开并清除本机扫码会话，不影响其他设备。关闭进程后需重新扫码。网页接口可能变化、脱敏、拒绝访问，无法保证任意房间免登录。请遵守平台规定。
- 连接凭据只用于当前进程，不随蓝图保存在数据库。请勿把凭据填入节点、变量或展示模板。事件日志在内存中保留最近 80 条，入队的观众信息会保存在本机。

## 设备

仅在设备使用者知情同意并可随时物理停止时使用。先检查厂商说明和禁忌，设置设备端强度限制。软件上限不代表安全值。直播事件不可预测，先离线模拟，使用冷却与条件过滤。不得依赖网络、浏览器、快捷键或软件急停作为唯一停止方式。

- 手机连接采用 [DG-LAB WebSocket 协议](https://github.com/dungeonlab-open/dglab-websocket-server)。同一可信局域网选择电脑 IPv4，在 App 扫描 V4 或 V3 二维码。仅允许专用网络 TCP 17861 入站，不要映射公网。管理页仅限本机。切换二维码会断开现有配对。V4 可发现多个 App 和设备，每次只授权一个目标。
- [蓝牙直连](https://github.com/dungeonlab-open/dglab-bluetooth-protocol) 支持郊狼 2.0 和 3.0。用支持 Web Bluetooth 的 Windows Chrome 或 Edge 打开本机管理页，解除手机占用，点击对应型号并选择设备。保持页面打开，避免休眠。V3 使用 B0 双通道帧和 B1 通知，V2 使用三字节强度、波形及通知，波形按每帧首个周期与最低幅度近似转换。未覆盖其他蓝牙型号。
- 选择设备并限制强度后才可授权，授权最长五分钟，保存、断开目标、急停或重启需重新授权。强度与波形为独立输出节点，需分别设置。持续时间限制 100–10000 毫秒，强度调整间隔至少 500 毫秒。V4 采用归零后设置临时任务，增减相对软件目标值计算。V3、直连使用定时归零。波形来自 [dglab-kit](https://github.com/dungeonlab-open/dglab-kit) 的郊狼库。
- 断线可能使归零指令无法送达。发生异常请直接在设备上停止。未经真机验证前，请先在无人体连接状态检查配对、设备反馈、归零及断线行为。

## 开发及构建

Node.js 24，运行 npm ci、npm test、npm start。源码方式在 Windows 可用 .NET Framework 的 csc.exe 编译 Hotkeys.cs，命令见构建工作流。PORT 和 DATA_DIR 可调整端口和存储目录。默认数据文件为 data/studio.sqlite。运行数据每 500 毫秒批量写入。

主分支推送和 PR 执行测试、依赖审计、前端构建与 Windows 启动检查。CodeQL 独立进行安全和质量扫描。主分支构建通过后自动上传 Windows x64 Release。协议测试使用本地 WebSocket 和报文样例，不能代替真实直播间或硬件验收。

## 连接诊断和文件日志

程序自动创建 `logs` 目录，和 `start.cmd` 同级。进入「运行台 → 运行日志」可切换调试模式、查看文件名和复制目录。设置即时生效并保存在本地 SQLite，重启后保留。可用 `LOG_DIR` 更换目录，启动时可用 `DEBUG_LOG=1` 或 `DEBUG_LOG=0` 覆盖默认级别。

- 操作模式记录启动退出、接口操作、连接变化、事件、蓝图执行、设备授权、控制、归零和错误。断开事件 `dg.close` 包含协议、连接编号、关闭码、对端原因、本机主动关闭原因、持续毫秒、收发计数和最近活动时间。1006 表示未收到正常关闭帧，仅凭这个码无法判断故障发生在哪一端。
- 调试模式追加 HTTP 调用与耗时、数据库写入、热键注册、蓝图节点输入摘要和分支、B 站请求路径、WebSocket 收发摘要、V4 RPC 编号及往返耗时、设备状态与心跳。V4 支持应用层 ping/pong，并每 2 秒发送 heartbeat。心跳不触发蓝图。设备槽位存在时仍应核实 App 中的实际硬件连接，尤其注意 hasDevice 字段。
- 日志为 UTF-8 JSON Lines，每行一个事件。time 为 UTC，local 为电脑本地时间，精确到毫秒。可按 session、request、eventId、run、fields.peer 或 fields.reqId 追踪调用。按天及约 10 MiB 分卷，保留最近 14 个文件。写入失败时请检查运行台提示和目录写权限。
- 不直接记录请求正文、认证头、登录 Cookie、配对地址或完整报文。自定义日志节点可能写入观众信息或自定义文本，分享文件前请检查。排障时先开启调试，再扫码重现，断开后保留对应时间段并关闭调试。
