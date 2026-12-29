# Connect Bilibili

The bundled platform ID is `bili`. A trigger listens to one platform. Web chat and Open Live are connection methods for that same source. Event and field availability varies by session.

## Choose a method

| Option in 直播连接 | Requirements |
| --- | --- |
| B 站官方网页登录 | Numeric room ID, your account and Edge or Chrome. No developer credentials required. |
| 游客 | Room ID. Some rooms restrict guest access or mask names. |
| 手动填写 Cookie | Your own current session on a trusted computer. Keep it out of logs and blueprints. |
| 直播开放平台 | Project ID, streamer identity code, Access Key ID and Secret for an authorized project. |

## Web chat

1. Choose 网页弹幕, enter a numeric room ID in 直播间号 and select B 站官方网页登录.
2. Click 打开 B 站官方登录页. Complete login and any verification in the separate window. Keep the dashboard open.
3. The window closes on success. A prefilled room starts a connection attempt. Check the connection status separately from 已登录.
4. Send a new message and compare the text and sender in 运行台. Use 退出本地登录 before switching accounts.

Guest mode obtains a visitor identifier automatically. If data is incomplete, compare with an authenticated session. Browser login lasts for the current process. Keep the login window and desktop notifications off stream.

## Open Live

Select 直播开放平台. Enter credentials for the same application and the streamer's identity code. A room number cannot replace the identity code. Never put keys in a simulation payload.

Test chat first and then the specific [events](./events.md) you need. Chat delivery does not establish that every gift, avatar or room entry field is present.

## Connected but silent

If new messages appear in 运行台, check the enabled flag, platform, condition and saved blueprint. If they do not, verify the room and session, then inspect [logs](./faq.md). Use fresh events after reconnecting.
