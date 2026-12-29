# Game capture

The portable Windows build includes [bilizzzplugin](https://github.com/z2bguoguo/bilizzzplugin). A source checkout alone does not contain the native helper. Visual estimates can be affected by HUD effects. Start with logs or an alert.

## Select an input

Use Windows 10 2004 or later with the x64 Visual C++ 2015–2022 runtime. In 外设, select 血条检测, refresh windows and verify the game title and PID. Reselect after a restart. If the game is elevated, request administrator capture for the helper and approve the Windows prompt. Protected windows may still be blank.

Alternatively, route only the intended game image to the OBS virtual camera and select its DirectShow input. Check that it is not a physical camera. Cropping or scaling changes the calibration.

## Calibrate the bar

1. Connect, open 可视化调整 and pause on a stable frame. Pausing the preview does not stop detection.
2. At full health, mark the entire bar track. Exclude borders, glow, adjacent bars and portraits. Do not mark just the filled portion.
3. Apply and check frame size, region, percentage and measured FPS at full, half and low health.
4. For a constant offset, check the rectangle and direction first. For jitter, tune color, thresholds, confirmation frames and cooldown one at a time.
5. Close the editor to stop preview refresh. The first stable reading establishes a baseline.

## Numeric OCR

Select 数字 OCR and pick light-on-dark or dark-on-light. Crop a single line containing two integers and a separator. Exclude icons and units. For `25/100` select a trailing denominator. For `100:25` choose a colon and leading denominator. Both should read 25%.

Read `currentHp`, `maxHp` and `hp`. Zero denominators, unreadable text and current values above the maximum count as unknown. Never interpret a failed reading as zero health. A changed maximum resets the baseline.

## Zenless Zone Zero character changes

Enable large-portrait numbering. Mark only the active portrait in the upper left. Switch through three party members and allow each to stabilize. IDs follow first appearance, or supply three distinct positive integers before connecting. Reconnect to learn a new team. These are session labels.

绝区零 · 切换角色 supplies `characterId`, `previousId` and `time`. Initial recognition does not count as a switch. Reduce tolerance if two characters merge. Check the crop for animated elements if one character receives different IDs.

## Events

Damage, healing, any change, entering low health and reaching zero can overlap. Bind only the event you intend to count. A fall from 80% to 65% yields `hp` 65, `previousHp` 80, `deltaHp` −15 and `amountHp` 15.
