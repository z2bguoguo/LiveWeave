# Write a plugin

## A working calculation

Create `plugins/logic/double/index.js`. No additional dependency is needed.

```js
export default {
  id: 'double',
  label: 'Double',
  hint: 'Multiply an input by two.',
  defaults: { amount: '3' },
  fields: {
    amount: { label: 'Amount', type: 'number', socket: true, hint: 'Accepts a numeric port.' }
  },
  ports: ['out'],
  run({ get, check }) {
    return check(Number(get('amount')) * 2)
  }
}
```

Restart and search for Double. Connect its output to the value of 写入变量 named `testDouble`. Wire a manual trigger directly to that write action. Save and press the button. Expect 6. Connect a constant 5 to Amount and expect 10.

## Contract

- Export an ES module default object. IDs start with a letter and contain up to 48 ASCII letters, digits or underscores. Logic and output IDs share a namespace. Keep widget labels unique.
- Define initial inputs in `defaults` and labels, hints, types, options and sockets in `fields`. Never put secrets in defaults.
- Pure calculations use `out`. Executable nodes use `next` or branch to `yes` and `no`. Read dependencies via `get`. Use `check` to reject invalid numbers.
- Asynchronous outputs should honor `signal`. Returning `false` stops a path. Third-party outputs are skipped by default in simulation. Only opt in when side effects are isolated.

## Lifecycle

| Category | Entry points |
| --- | --- |
| Trigger | Specify group, ports, fields and parameters. Return cleanup from each enabled node's `bind`. Use `start` for service-level listeners. |
| Platform | `create` returns `start` and `stop`. Call `emit`, define `liveEvents` and narrow ports with `eventFields`. |
| Device | Declare settings, actions and variables. Implement connection, disconnection, execution and synchronous status. |
| Widget | Return elements from `render` using the provided `h`. The entry runs in a browser, so avoid Node-only imports. |

For platform-specific events specify `source: "live"` and the platform ID. Keep credentials out of browser-visible descriptors, panels and status. If repeated saves multiply events, check listener cleanup.

See [plugin examples](https://github.com/z2bguoguo/LiveWeave/blob/main/PLUGINS.md), [the loader](https://github.com/z2bguoguo/LiveWeave/blob/main/extensions.js) and [the engine](https://github.com/z2bguoguo/LiveWeave/blob/main/engine.js).
