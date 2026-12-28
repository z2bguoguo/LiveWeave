# 插件开发与安装

把插件文件夹放到 **start.cmd 同级**的 `plugins` 目录下对应分类，重启工作台并刷新管理页和 OBS 浏览器源。每个插件独占一个文件夹。以 `plugins/logic/double/index.js` 为例，入口文件必须位于第二级目录，不能直接放在 logic 下。可以在同一文件夹放辅助模块。无需修改注册表或重新打包。

| 分类目录 | 加载位置 | 内置示例 |
| --- | --- | --- |
| devices | 外设页、设备节点、设备变量 | [Home Assistant](plugins/devices/ha/index.js)、[OpenRGB](plugins/devices/openrgb/index.js) |
| platforms | 直播连接 | [哔哩哔哩直播](plugins/platforms/bilibili/index.js) |
| triggers | 事件大类、具体事件及数据端口 | [定时器](plugins/triggers/timer/index.js)、[快捷键](plugins/triggers/key/index.js) |
| logic | 逻辑与运算 | [条件分支](plugins/logic/branch/index.js)、[运算](plugins/logic/math/index.js) |
| outputs | 执行输出，含电脑本地操作 | [播放音效](plugins/outputs/sound/index.js)、[通知弹窗](plugins/outputs/notify/index.js) |
| widgets | 展示设计与独立展示页 | [进度条](plugins/widgets/progress/index.js)、[通知弹窗](plugins/widgets/notice/index.js) |

**只安装可信代码。** 插件以当前用户的 Node.js 权限运行，能读写本机文件、访问网络和本地数据。不要将观众输入拼接成命令。控件入口还会发送给浏览器，请勿放入凭据。插件没有沙箱。安装前备份 data 和自定义插件。

入口使用 ES 模块默认导出。id 以英文字母起始，最多 48 位英文字母、数字和下划线。逻辑与输出共享节点编号。label 用于显示，hint 用于提示。控件名称也要唯一并保持稳定。启动时优先读取正在运行的版本，再读取启动目录中不同名的插件。避免与内置文件夹和编号重名。名称以点开头的目录不加载。卸载前移除相关蓝图节点与图层。入口加载失败可在外设页和终端查看。

## 添加一个运算节点

把以下内容保存到 `plugins/logic/double/index.js`。重启后在蓝图右键菜单搜索“翻倍”，将结果接入写入变量的数值端口。

```js
export default {
  id: "double", label: "翻倍", hint: "将输入值乘以二。",
  defaults: { amount: "1" },
  fields: { amount: { label: "输入值", type: "number", socket: true } },
  ports: ["out"],
  run({ get }) { return Number(get("amount")) * 2 }
}
```

纯运算使用 out，必须同步返回。流程节点用 next 或 yes、no，通过 branch(条件) 选择分支。defaults 的键决定输入字段。fields 支持 label、hint、socket、options，以及 number、expression、template、text 类型。get 用于表达式与连线，执行节点可用 readInput 读取声明的字段类型。d 是节点配置，e 是本次事件，c 包含 v、local、lists、devices 等上下文。

## 触发器与电脑本地输出

以下两个入口可组合验证。把新事件连接到本地输出，保存后每分钟响一次，实际声音取决于终端响铃设置。

`plugins/triggers/minute/index.js`

```js
export default {
  id: "minute", label: "每分钟", group: "本地控制",
  ports: ["stamp"], portNames: { stamp: "触发时间" },
  start({ emit }) {
    const timer = setInterval(() => emit({ stamp: Date.now() }), 60000)
    return () => clearInterval(timer)
  }
}
```

start 在服务器启动时调用。bind 在每个启用的对应事件节点上调用，返回的清理函数在重新绑定及退出时执行。来自平台或设备的事件通过 type 匹配触发器 id，可用 match({e,d,kind}) 进一步过滤。事件配置用 fields 数组列出输入名、parameters 提供标签和下拉选项、defaults 提供初始值。

`plugins/outputs/bell/index.js`

```js
export default {
  id: "bell", label: "终端响铃", defaults: {}, ports: ["next"],
  run({ signal }) {
    if (!signal.aborted) process.stdout.write("\u0007")
  }
}
```

输出支持异步 run，返回 false 可终止当前执行线。模拟默认跳过第三方本机输出。只有纯数据操作或通过宿主 output 发送模拟指令的插件才应声明 simulate 为 true。

## 直播平台与外设

平台声明 settings 与 create({emit,status,log})，返回 start(values)、stop()。可用 status("已连接") 更新状态，用 emit({type:"chat",user:"昵称",text:"消息"}) 发送标准事件。新事件应同时提供独立触发器。平台插件用 `liveEvents: ["chat", "gift", "raw", "any"]` 声明支持的事件，可用 `eventFields: { chat: ["user", "text"] }` 限定引出端口。省略 liveEvents 时可使用共享的直播事件。新直播触发器声明 `source: "live"`，专属事件另填 `platform` 为平台编号。平台编号和名称由宿主写入 e.platform 与 e.platformName，无须自行填入。每个事件节点绑定一个平台，按平台过滤普通事件与通配事件。不同平台可共用同一个触发器定义，各自的最近事件保存在 streams[平台编号]。

外设声明 actions 将中文动作名称映射到字段名数组。defaults、fields 定义动作参数，variables 定义可用于蓝图与展示页的状态字段。create({emit,log}) 返回 connect(values)、disconnect()、execute(op,signal)、status()。op 包括 family、action 以及当前动作的参数。status 同步返回可公开的状态对象。设备发送事件时自动携带 family。

通用连接面板读取 settings，每个键包含 label、type、default。type 为 password 的值不写入连接配置，插件应自行在断开时清除。专用面板 JSX 随源码构建，普通扩展用声明式字段即可。

### 独立设备面板

外设目录可附带 `panel.js`，参见[役次元面板](plugins/devices/yokonex/panel.js)。管理页启动时会加载该文件并调用默认导出的工厂函数，传入 React，返回的组件接收 api、info、live。面板应使用浏览器可直接加载的 JavaScript，避免 Node 依赖、JSX 和任何凭据。未提供面板时继续使用通用设置表单。服务端实例可通过 routes 对象注册本机 POST 接口，路径应带上设备编号以防重名。execute 的第三个参数是本条蓝图启动时的设备状态，可用来核对授权是否已变化。

## 添加控件

`plugins/widgets/badge/index.js`

```js
export default {
  id: "badge", label: "徽标",
  defaults: { text: "直播中", ink: "#64e3af" },
  properties: { ink: { label: "前景色", type: "color" } },
  render({ h, w, content }) {
    return h("strong", { style: { color: w.ink } }, content)
  }
}
```

控件入口同时在 Node 和浏览器加载，请使用自包含的原生 JavaScript，避免 JSX、Node 专用依赖及相对导入。h 是 React.createElement，w 为图层配置，data 为实时数据，content 为已替换变量的文字，rich() 可渲染富文本。properties 支持数字、文本、颜色与 options 下拉列表。位置、大小、旋转和透明度由画布统一管理。
