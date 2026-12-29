# Data and verification

## Back up or move

Ctrl+S saves flows and layouts. Variables, queues, visibility and content overrides are batched into SQLite about every 500 ms. Connections, outstanding waits and temporary authorizations are not portable.

| Default path | What to do |
| --- | --- |
| `data/studio.sqlite` | Copy the entire data directory after exit. It holds configuration, runtime state and uploaded media. |
| `plugins/` | Copy only independently installed plugin folders. |
| `logs/` | Keep if needed. Redact before sharing. |
| `.updates/` | Configure mirrors again rather than mixing program versions. |

Save, disconnect and stop with Ctrl+C. Close every process using the data directory. Copy it outside the installation, honoring any `DATA_DIR` override. Extract a fresh release into an empty directory, verify it and restore the backup there. Keep the old folder until flows, images and queues open correctly. Reconnect accounts and integrations.

## Updates

Click the version label in a Windows portable session launched via `start.cmd`. Enable automatic checks or choose 检查更新 and download. Restart after 待重启. Development runs cannot install portable updates.

Configure up to five trusted HTTPS mirror prefixes, one per line. Each must accept a full GitHub URL after its prefix. Direct access is the fallback. Leave the list empty for direct downloads. Do not include credentials or query strings. Earlier versions can still refer to the prior repository name. Use [Releases](https://github.com/z2bguoguo/LiveWeave/releases/latest) if checking fails.

## Offline verification

From the folder containing `start.cmd` in a trusted, freshly extracted release, run in PowerShell:

```powershell
.\node.exe .\update.js --verify
```

Success prints a Sigstore verification message, build number and SHA-256. This verifies the current directory. The launcher may run a newer version from a different location. Client verification uses bundled trust material offline.

The aggregate digest covers the shipped files. Installed-mode checks exclude the signature itself, runtime data, logs, update directories and separately installed plugin directories. Changes to bundled plugins matter. This is distinct from Windows Authenticode. A bundled verifier cannot establish trust in itself if it has been replaced.

On failure keep the data, check for missing files or mixed versions and obtain a clean archive from a trusted source. Never disable verification to silence the error.
