# MikroTik Control Center

## v1.0.2

- **Site access.** Site-limited accounts no longer see device names from other sites in RADIUS clients, package servers, PPP and Wi-Fi disconnection warnings, MLAG, Wi-Fi channel usage, dashboard insights or configuration health. RADIUS clients and PPP warnings now prefer a device in the same site when addresses overlap.
- **Live updates.** The upgrade to `ws` 8.23.4 fixes two issues that could exhaust server memory or crash the server.
- **Firmware.** For devices that download mirror packages into RAM, the console reserves 15% of total memory, with a minimum of 16 MB.
- **RouterOS security.** The console checks hourly for missing release notes on the device's release line and retrieves them to identify vulnerabilities already fixed.

No database migration is required. These fixes come from [MikroTik Manager 1.1.51–1.1.54](https://github.com/2GT-Media-Group-LLC/mikrotik-manager/compare/d75a47a7...a37f9a36).

## v1.0.1

- **Device writes remain serialized after a disconnect.** If the browser closes or times out, the server holds the device lock until the operation finishes. This prevents overlapping changes and avoids leaving the device busy for up to ten minutes after completion.
- **Changes have more time to finish.** Requests that modify a device now wait up to four minutes by default. Reads and sign-in still use 30 seconds. Explicit request timeouts take precedence.
- **Firewall monitoring warns about uncertain results.** If the console receives no response, wait a minute and refresh the page to check the rule before trying again.

No database migration is required. These fixes come from [MikroTik Manager 1.1.50](https://github.com/2GT-Media-Group-LLC/mikrotik-manager/releases/tag/v1.1.50).

## v1.0.0

Modified on 29 December 2026 by Alessandro Striano.

- Completed the legacy RouterOS API login when a challenge arrives in the first completion message.
- Published backend and Nginx images for Linux AMD64 and ARM64. The Nginx image includes the web interface.
- Started the 1.0.0 version series. Platform backups with higher version numbers are rejected during restore.

[Release and installation instructions](https://github.com/Alexmen97/mikrotik-control-center/releases/tag/v1.0.0)
