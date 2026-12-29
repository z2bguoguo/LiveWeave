# 编写插件

从一个无副作用的计算节点开始，验证加载、参数编辑和端口传值，再接外部服务。示例采用 ES 模块，不需要额外依赖。

## 一个可以运行的翻倍节点

新建 `plugins/logic/double/index.js`。

```js
export default {
  id: 'double',
  label: '翻倍',
  hint: '输入数字并返回两倍的值。',
  defaults: { amount: '3' },
  fields: {
    amount: { label: '输入值', type: 'number', socket: true, hint: '可以接数量端口。' }
  },
  ports: ['out'],
  run({ get, check }) {
    return check(Number(get('amount')) * 2)
  }
}
```

1. 重启，在蓝图右键搜索「翻倍」。将结果接到「写入变量」的数值输入，变量名填 `testDouble`。
2. 手动按钮的执行线接「写入变量」。计算节点没有执行入口。
3. 保存后点按钮。运行台中 `testDouble` 应为 6。再接一个常量 5 到输入值，结果应为 10。

## 入口约定

- `id` 以英文字母开头，最多 48 个字母、数字或下划线。逻辑与输出共用节点编号。图层名称也应保持唯一。
- `defaults` 决定初始参数。`fields` 给参数设置显示名、提示、类型、选项和是否接线。不要在默认值中放令牌。
- 纯计算使用 `out`。有执行路径的节点使用 `next`，条件节点可返回 `yes` 或 `no`。通过 `get` 读取上游值，使用 `check` 检查无效数字。
- 输出节点支持异步 `run`。尊重 `signal` 的取消状态。返回 `false` 可结束执行路径。第三方输出默认在模拟时跳过，只有没有真实副作用的实现才应声明支持模拟。

## 选择生命周期

| 类型 | 实现重点 |
| --- | --- |
| 触发器 | `group`、`ports`、`fields`、`parameters`。`bind` 按启用节点绑定，返回清理函数；`start` 用于服务级监听 |
| 平台 | `create` 返回 `start` 和 `stop`。通过 `emit` 发送标准事件，`liveEvents` 限定种类，`eventFields` 限定字段 |
| 外设 | `settings` 连接表单、`actions` 动作字段、`variables` 状态。实现连接、断开、执行和同步状态读取 |
| 画布 | `render` 返回元素。入口直接发送浏览器，使用传入的 `h`，不要引入 Node 专用模块 |

平台专用触发器声明 `source: "live"` 和平台 ID，避免不同平台的同名事件混用。浏览器可读的状态、字段描述和面板中不要放凭据。重复保存后如果一次事件触发多次，优先检查旧定时器与监听器是否清理。

继续阅读[插件接口与示例](https://github.com/z2bguoguo/LiveWeave/blob/main/PLUGINS.md)、[加载器](https://github.com/z2bguoguo/LiveWeave/blob/main/extensions.js)和[执行引擎](https://github.com/z2bguoguo/LiveWeave/blob/main/engine.js)。
