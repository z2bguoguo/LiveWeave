# Alerts and audio

## Create a gift alert

1. Place 通知弹窗 on the canvas and name it `giftToast`. Insert the event username, gift and quantity. Add an avatar if available.
2. Start with fixed display for 4 seconds, zero delay and 350 ms transitions. Use 预览弹窗 to inspect the layout.
3. Wire 礼物 to the notification action and choose `giftToast`. Leave 替换文字 blank to keep the rich template. A nonempty value replaces the text for that invocation.
4. Save and open the overlay. Simulation shows the command. For an offline live test, connect a manual button to an alert with fixed replacement text.

## Motion and bursts

Directional movement crosses the canvas. Slide-in animations arrive at the widget position. Fade, scale, bounce and fixed display are also available. Duration and delay use seconds, transitions use milliseconds, and slide distance uses pixels.

Choose 依次排队 to queue up to 40 items including the current alert, 立即替换 for newest first, or 显示时忽略 to discard messages while busy.

## Play sound once

Upload WAV, MP3, OGG or M4A up to 16 MiB per file. Preview it, wire 播放音效 after the alert and start low on the 0–100 volume scale.

- 展示页 / OBS plays in each loaded overlay. Check the OBS mixer and close duplicate pages.
- 管理页 plays in the dashboard. Keep it open and interact with the page if autoplay is blocked.

Execution sends commands in order without waiting for audio or animation to finish. Insert a delay for a fixed offset. An alert queue does not automatically schedule its accompanying audio.
