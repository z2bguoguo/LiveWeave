# Canvas and OBS

Edit in the dashboard. Broadcast the overlay only. Keep account windows and private controls off stream.

## Place your first layer

1. In 展示设计, choose a resolution or enter integer dimensions from 1 to 8192 per side. Try 1920 × 1080 landscape or 1080 × 1920 portrait.
2. Set canvas background opacity to zero. Give a rectangle its own background opacity to make a translucent panel without fading the text. Overall layer opacity affects content too.
3. Right-click empty space. Place a 480 × 360 list at X=64, Y=120. Drag the lower-right corner to resize or enter exact values.
4. Assign unique names. Right-click to change stacking order. Check bindings after copying or renaming a target.
5. Save with Ctrl+S. Open the [overlay](http://127.0.0.1:17861/overlay) and inspect it before adding a browser source.

## Nine widgets

| Widget | Setup |
| --- | --- |
| 文本 / 富文本 | Insert variables. Select spans for size, color, bold, italics, highlight, underline or strike-through. |
| 图片 | Use a local image, avatar or gift image. Set fit and circular cropping. |
| 矩形 | Create a background panel with rounded corners. |
| 列表 | Bind a list and define a [row template](./lists.md). |
| 进度条 | Supply a numeric value and positive maximum. Show units in another text layer. |
| 时钟 | Try `HH:mm:ss` or `YYYY-MM-DD HH:mm`. MM is month, mm is minute. |
| 通知弹窗 | Target an [animated alert](./notifications.md) by name. |
| 手动按钮 | Bind a manual event. Drag in the editor and click in the overlay or OBS Interact. |

PNG, JPEG, GIF and WebP uploads are limited to 5 MiB each. Test with a local image before diagnosing a missing remote avatar.

## OBS source

```text
http://127.0.0.1:17861/overlay
```

Add a Browser Source with Local file disabled. Match the width and height to your canvas. Put a colored scene underneath to check transparency. If cropped, check the browser viewport, OBS transform and layer coordinates in that order.

Reuse one source where possible. Each open instance can play audio. Unloading a source between scenes can lose transient notifications.
