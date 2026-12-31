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

Starting with Build 24, automatic and manual in-app downloads use file differences even across skipped builds. Older updaters download a full package once. The updater reads the ZIP directory and changed entries with HTTP Range, reuses unchanged files and verifies the complete tree and Sigstore signature offline. Allow space for a full staged copy. Sources without range support are skipped. If none work, the current build stays active and a manual download is available on the releases page.

Configure up to five trusted HTTPS mirror prefixes, one per line. Each must accept a full GitHub URL after its prefix. Direct access is the fallback. Leave the list empty for direct downloads. Do not include credentials or query strings.

## One-time migration from Build 21 or earlier

The old launcher pins the pre-rename GitHub Actions certificate identity. A redirect cannot change that trust decision. Upgrade manually once.

1. Save, exit with Ctrl+C and back up the entire data folder and custom plugins.
2. Download [LiveWeave-Windows-x64.zip](https://github.com/z2bguoguo/LiveWeave/releases/latest/download/LiveWeave-Windows-x64.zip) and extract to an empty folder. Verify the new package as described below.
3. Copy the old data folder and only independently installed plugin folders. Keep the new launcher, runtime and bundled plugins. Do not copy the old .updates folder. Re-enter any mirror prefixes.
4. Launch the new start.cmd. Confirm flows, queues and media, then check for updates from the version panel. Retain the backup until everything works.

New packages require the LiveWeave main branch workflow, its GitHub repository ID and the GitHub Actions issuer. The client verifies one signed aggregate offline.

## Offline verification

From the folder containing `start.cmd` in a trusted, freshly extracted release, run in PowerShell:

```powershell
.\node.exe .\update.js --verify
```

Success prints a Sigstore verification message, build number and SHA-256. This verifies the current directory. The launcher may run a newer version from a different location. Client verification uses bundled trust material offline.

The aggregate digest covers the shipped files. Installed-mode checks exclude the signature itself, runtime data, logs, update directories and separately installed plugin directories. Changes to bundled plugins matter. This is distinct from Windows Authenticode. A bundled verifier cannot establish trust in itself if it has been replaced.

On failure keep the data, check for missing files or mixed versions and obtain a clean archive from a trusted source. Never disable verification to silence the error.
