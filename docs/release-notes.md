# MikroTik Control Center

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
