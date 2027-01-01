# MikroTik Control Center

## v1.0.4

From v1.0.4 you can keep the standard v1.0.2 `docker-compose.ghcr.yml`. With `MTM_TAG=latest` or no version pinned, just run `pull` and `up -d`. If you pinned an older image, first set `MTM_TAG=1.0.4` in `.env`. The backend renames the database to `mikrotik_control_center` on the same volume. Workers also use the new name after restarts.

Download a **Configuration + database** backup and save your keys first. Close SQL clients and stop any additional workers. Update external backup scripts that use the old name. [Upgrade and rollback guide](configuration.md#postgres-upgrade).

## v1.0.3

The new Compose files use `mikrotik_control_center`. On first startup the backend renames the existing PostgreSQL database on the same volume. Updating only the images leaves the old Compose configuration and database name in use.

Before upgrading, download a **Configuration + database** backup and save your `.env`, keys and current Compose file. Allow a short outage and stop the workers too. [Upgrade and rollback instructions](configuration.md#postgres-upgrade).

## v1.0.2

- **Site access.** Site-limited accounts no longer see device names from other sites in RADIUS clients, package servers, PPP and Wi-Fi disconnection warnings, MLAG, Wi-Fi channel usage, dashboard insights or configuration health. RADIUS clients and PPP warnings now prefer a device in the same site when addresses overlap.
- **Live updates.** The upgrade to `ws` 8.23.4 fixes two issues that could exhaust server memory or crash the server.
- **Firmware.** For devices that download mirror packages into RAM, the console reserves 15% of total memory, with a minimum of 16 MB.
- **RouterOS security.** The console checks hourly for missing release notes on the device's release line and retrieves them to identify vulnerabilities already fixed.

No database migration is required.

## v1.0.1

- **Device writes remain serialized after a disconnect.** If the browser closes or times out, the server holds the device lock until the operation finishes. This prevents overlapping changes and avoids leaving the device busy for up to ten minutes after completion.
- **Changes have more time to finish.** Requests that modify a device now wait up to four minutes by default. Reads and sign-in still use 30 seconds. Explicit request timeouts take precedence.
- **Firewall monitoring warns about uncertain results.** If the console receives no response, wait a minute and refresh the page to check the rule before trying again.

No database migration is required.

## v1.0.0

Modified on 29 December 2026 by Alessandro Striano.

- Completed the legacy RouterOS API login when a challenge arrives in the first completion message.
- Published backend and Nginx images for Linux AMD64 and ARM64. The Nginx image includes the web interface.
- Started the 1.0.0 version series. Platform backups with higher version numbers are rejected during restore.

[Release and installation instructions](https://github.com/Alexmen97/mikrotik-control-center/releases/tag/v1.0.0)
