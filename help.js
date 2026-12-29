import {
  modules,
  portNames,
  events,
  eventGroups,
  hints,
} from "./public/schema.js";
const eventHelp = {
  chat: "收到一条普通弹幕时触发，可使用发言人、弹幕内容和勋章信息。",
  sc: "观众发送醒目留言时触发，可读取正文、价格和展示时长。",
  scDelete: "收到撤回通知时触发，按留言编号列表清理展示内容。",
  gift: "收到礼物时触发。一次事件可能包含多个礼物，请读取数量。",
  guard: "收到大航海购买通知时触发，可判断等级、数量与价格。",
  like: "收到点赞通知时触发。平台可能把多次点赞合并上报。",
  enter: "收到观众进入房间的通知时触发。",
  follow: "观众关注主播并且平台推送关注通知时触发。",
  share: "平台上报观众分享直播间时触发。",
  live: "收到开播通知时触发，可用于初始化计数。",
  end: "收到下播通知时触发，可用于结算或清空列表。",
  popularity: "收到平台人气更新时触发，人气值不等于在线人数。",
  feedback: "收到 DG-LAB 按键反馈时触发，可按编号分支。",
  strength: "收到 DG-LAB 通道状态变化时触发，反馈字段随协议而异。",
  device: "DG-LAB 配对、断开或更新设备列表时触发。",
  key: "按下录制的组合键后执行。通向急停时限定在管理页。",
  timer: "按设定间隔重复执行或只触发一次，最短间隔为 500 毫秒。",
  manual: "点击运行台或展示页中绑定的按钮执行，支持传入数字。",
  raw: "按平台原始命令名称匹配，留空接收全部直播命令。",
  any: "接收所有直播事件，不含外设、定时器与本地按钮。",
};
const opHelp = {
  "+": "两数相加。含文本时按顺序拼接。",
  "-": "从左值中减去右值。",
  "*": "左值乘以右值。",
  "/": "左值除以右值，除数不能为零。",
  "%": "左值除以右值后取余数，除数不能为零。",
  "**": "以左值为底、右值为指数计算乘方。",
  "==": "允许类型转换后判断两个值是否相等。",
  "!=": "允许类型转换后判断两个值是否不同。",
  ">": "左值严格大于右值时成立。",
  ">=": "左值大于或等于右值时成立。",
  "<": "左值严格小于右值时成立。",
  "<=": "左值小于或等于右值时成立。",
  "&&": "左值为真时取右值，否则保留左值。",
  "||": "左值为真时保留左值，否则取右值。",
  包含: "检查左侧文本中是否出现右侧文本。",
  开头: "检查左侧文本是否以右侧文本开头。",
  结尾: "检查左侧文本是否以右侧文本结尾。",
  min: "比较两个数字，输出其中较小的数。",
  max: "比较两个数字，输出其中较大的数。",
  拼接: "将左右值转为文本并依次连接，不自动添加空格。",
};
const fnHelp = {
  round: "返回最近的整数，正好居中时取较大的整数。",
  abs: "取到零的距离，负数会变为正数。",
  floor: "取不大于输入值的最大整数。",
  ceil: "取不小于输入值的最小整数。",
  sqrt: "输入非负数，返回它的算术平方根。",
  len: "返回字符串长度或列表的元素个数。",
  lower: "将文本中的大写字母转成小写。",
  upper: "将文本中的小写字母转成大写。",
  num: "把数字文本或布尔值转换为数字。",
  str: "把输入转换成文本，便于拼接。",
  not: "将真值变为假，假值变为真。",
  random: "生成大于等于零且小于一的随机数，无需输入。",
};
const actions = {
  波形: "向所选通道发送波形序列，不修改强度目标。",
  增加: "在当前软件目标上增加指定数值，不超过授权上限。",
  减少: "从当前软件目标扣除指定数值，最低为零。",
  设置: "将通道目标设为指定值，持续时间结束后归零。",
  临时: "限时设置目标，到期归零，不恢复旧值。",
  清除: "清除所选通道的波形，保留当前强度计时。",
  归零: "清除所选通道的波形并将其强度归零，保留授权。",
  急停: "锁定本地输出并请求当前外设停止，执行线到此结束。请在设备端确认。",
};
const methods = {
  移除首行: "删除最早入队的一行，后续行顺次前移。",
  移除尾行: "删除最后一行，其他行顺序不变。",
  清空: "删除指定列表的所有行，运行后无法撤回。",
  反转: "将整个列表的行顺序倒置。",
};
export function optionHelp(k, v, label) {
  if (k === "family" && v !== "dg")
    return modules.devices[v]?.description || modules.devices[v]?.label;
  if (k === "event" && !eventHelp[v])
    return modules.triggers[v]?.hint || events[v];
  if (k === "action" && !actions[v]) return "在当前设备上执行" + v;
  if (k === "wave")
    return (
      label.label +
      " · 每轮 " +
      label.frames +
      " 帧，约 " +
      label.frames * 100 +
      " 毫秒。按持续时间截取或循环。"
    );
  if (k === "group")
    return (
      "包含" +
      eventGroups[v].map((x) => events[x]).join("、") +
      "。切换后默认选中第一项。"
    );
  return {
    interpolation: {
      线性: "相邻点之间匀速变化。",
      平滑: "相邻点之间缓入缓出。",
      保持: "保持前一点的值，直到下个关键帧。",
    },
    destination: {
      顶部: "回到起点。",
      底部: "滚到列表末尾。",
      像素: "从顶部起算的像素偏移。",
      "列表项 ID": "按行编号定位，尽量与视口上方对齐。",
    },
    timerMode: { 重复: "按间隔持续触发。", 仅一次: "启用或保存后只触发一次。" },
    event: eventHelp,
    op: opHelp,
    func: fnHelp,
    action: actions,
    method: methods,
    scope: {
      page: "仅管理页面获得焦点时响应，编辑文字时暂停。",
      global: "在 Windows 注册系统快捷键，切换到其他程序后仍响应。",
    },
    channel: {
      A: "只操作当前授权设备的 A 通道。",
      B: "只操作当前授权设备的 B 通道。",
    },
    family: { dg: "使用外设页当前授权的 DG-LAB 设备，支持扫码与蓝牙。" },
  }[k]?.[v];
}
const fields = {
  group: "选择事件来源，具体事件列表将按类别过滤。",
  event: "选择启动条件。只显示该事件可以提供的数据。",
  scope: "决定键盘事件在哪些窗口响应。",
  key: "点击后按组合键或 F1 至 F12，保存后生效。",
  cmd: "填入原始命令名，例如 DANMU_MSG。留空匹配所有直播命令。",
  buttonName: "运行台与展示按钮默认使用此名称。重命名不影响已绑定的组件。",
  path: "选择本次事件的字段或变量。对应数据缺失时返回空值。",
  op: "选择如何组合左值与右值。",
  func: "选择应用于输入的函数。",
  percent: "输入 0 到 100，数值越大，走“是”分支的概率越高。",
  limit: "填 0 不限行数。填正整数保留最近的指定行数，超出时移除最早记录。",
  method: "选择对目标列表执行的操作，修改会保存在本机。",
  family: "先选择外设类别，再选择操作。",
  action: "可选操作和所需参数由当前设备决定。",
  channel: "只影响所选通道，急停不区分通道。",
  wave: "选择预设波形，实际发送长度由毫秒参数决定。",
  in: "执行入口。上一节点运行到这条线时启动本节点。",
  next: "执行出口。连接到下一个需要执行的节点。",
  out: "把本次计算结果传给数据输入端口，可同时连到多个节点。",
};
const outputs = {
  user: "触发本次事件的观众昵称，可能被平台脱敏。",
  uid: "用户标识，按文本处理。不同接入模式下标识可能不同。",
  avatar: "用户头像图片地址，可接入图片变量或列表。",
  giftImage: "礼物图标地址，平台未提供时为空。",
  text: "事件中的原始文字内容。",
  medal: "观众粉丝勋章的等级。",
  guardLevel: "本次事件对应的大航海等级编号。",
  gift: "本次上报的礼物名称。",
  giftId: "用于区分同名礼物的编号。",
  price: "平台上报的价格，单位随接入方式变化。",
  count: "此次上报数量，不是房间累计数量。",
  messageId: "本条醒目留言的唯一编号。",
  duration: "醒目留言的显示时长，单位为秒。",
  ids: "此次撤回的留言编号集合。",
  room: "本次直播状态通知对应的房间号。",
  time: "触发时间，定时器使用毫秒，直播通知取平台时间戳。",
  cmd: "平台命令名称或设备事件名称。",
  connected: "是否存在已连接的设备会话，不代表已授权。",
  deviceCount: "当前列出的设备槽位数量。",
  power: "设备上报的电量，部分型号不提供。",
  key: "实际触发本次执行的组合键。",
  interval: "本次定时触发使用的间隔，单位毫秒。",
  raw: "平台原始报文对象，可配合读取字段节点。",
  type: "工作台归一化之后的直播事件类型。",
  a: "设备反馈的 A 通道强度。",
  b: "设备反馈的 B 通道强度。",
  maxA: "设备上报的 A 通道强度上限。",
  maxB: "设备上报的 B 通道强度上限。",
};
export function fieldHelp(type, d, k, output = false) {
  const field =
    type === "event"
      ? modules.triggers[d.event]?.parameters?.[k]
      : (type === "device"
          ? modules.devices[d.family]
          : modules.outputs[type] || modules.logic[type]
        )?.fields?.[k];
  const port = (modules.logic[type] || modules.outputs[type])?.portNames?.[k];
  if (output && port) return port + " · " + hints[type];
  if (field && !output) return field.hint || field.label;
  if (output && type === "event" && k !== "next") {
    const desc =
      k === "value"
        ? {
            feedback: "设备反馈的按键编号，零也是有效值。",
            manual: "运行台或展示按钮传入的触发数值。",
            popularity: "平台上报的人气数值。",
          }[d.event]
        : outputs[k];
    return events[d.event] + " · " + (desc || portNames[k] || k);
  }
  if (k === "name")
    return {
      get: "读取现有全局变量。",
      set: "指定要新建或覆盖的全局变量。",
      add: "指定要累加的全局变量，初始值为零。",
      local: "本次执行中的临时名称，入队时保存到该行。",
      length: "选择需要统计行数的列表。",
      push: "选择要追加内容的队列，可输入新名称。",
      shift: "只有此列表会被修改。",
      gate: "同名蓝图冷却共享计时，可插入用户编号分开计时。",
      label: "填写展示设计中要更新内容的组件名称。",
      show: "填写展示设计中要显示或隐藏的组件名称。",
    }[type];
  if (k === "ms")
    return {
      device: "单次操作持续 100 至 10000 毫秒，与授权时长分开计算。",
      event: "重复触发间隔，最少 500 毫秒。",
      gate: "再次允许通过前需要等待的毫秒数。",
      delay: "暂停当前执行线，单位毫秒，最多 60000。",
    }[type];
  if (k === "condition")
    return {
      choose: "成立时返回左值，否则返回右值。",
      branch: "判断结果决定走“是”或“否”分支。",
      show: "成立时显示组件，否则隐藏。",
    }[type];
  if (k === "a" || k === "b")
    return type === "choose"
      ? k === "a"
        ? "条件成立时返回此值。"
        : "条件不成立时返回此值。"
      : (k === "a" ? "第一个操作数。" : "第二个操作数。") + opHelp[d.op];
  if (k === "yes" || k === "no")
    return (
      {
        gate: ["冷却结束", "仍在冷却"],
        chance: ["随机命中", "未命中"],
        branch: ["条件成立", "条件不成立"],
      }[type][k === "yes" ? 0 : 1] + "时沿此线继续。"
    );
  if (k === "template")
    return {
      push: "入队时计算并保存为本行内容。",
      label: "覆盖目标组件的文字或图片地址。",
      log: "写到运行日志的文本，请勿包含账号凭据。",
    }[type];
  if (k === "value")
    return {
      device: actions[d.action],
      set: "写入全局变量的数字、文字、图片地址或布尔值。",
      add: "本次累加量，负数表示扣减。",
      local: "仅在当前执行中可读取的值。",
      literal: "输入表达式、变量或带引号的文本常量。",
      fn: fnHelp[d.func],
    }[type];
  if (k === "out")
    return (
      fields.out +
      (type === "math"
        ? opHelp[d.op]
        : type === "fn"
          ? fnHelp[d.func]
          : hints[type])
    );
  return fields[k];
}
