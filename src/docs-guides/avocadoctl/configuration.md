---
title: Configuration
sidebar_position: 2
description: 'Configuration reference for avocadoctl including config file format, extension mutability modes, and environment variable overrides.'
---

avocadoctl is configured via a TOML file at `/etc/avocado/avocadoctl.conf`. All settings have sensible defaults and the config file is optional. A file may hold only some tables: a file with only `[avocado.update]` loads, and every other setting keeps its default. This holds from the avocadoctl release after 0.15.0. An older avocadoctl refuses a file that has no `[avocado.ext]` table and exits at startup, so a confext for an image whose OS carries an older avocadoctl must also carry `[avocado.ext]`.

## Configuration File

```toml
[avocado.ext]
dir = "/var/lib/avocado/images"
sysext_mutable = "ephemeral"
confext_mutable = "ephemeral"

[avocado]
runtimes_dir = "/var/lib/avocado"
socket = "unix:/run/avocado/avocadoctl.sock"

[avocado.update]
stream_os_to_partition = false
reboot = "auto"

[avocado.gc]
runtime_retention = 3
auto_gc = true
```

## Extension Settings

The `[avocado.ext]` section controls how extensions are stored and merged.

| Key                | Type    | Default                   | Description                                                                                                    |
| ------------------ | ------- | ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `dir`              | string  | `/var/lib/avocado/images` | Directory where extension images are stored                                                                    |
| `sysext_mutable`   | string  | `ephemeral`               | Mutability mode for system extensions (sysext) overlaying `/usr` and `/opt`                                    |
| `confext_mutable`  | string  | `ephemeral`               | Mutability mode for configuration extensions (confext) overlaying `/etc`                                       |
| `mutable`          | string  | -                         | **Deprecated.** Legacy option that applies to both sysext and confext. Use the specific options above instead. |
| `spot_check_bytes` | integer | `4096`                    | Bytes read from the head and the tail of each extension image for spot-check hashing                           |

### Mutability Modes

These values control how systemd-sysext and systemd-confext handle writes to the overlaid directories.

| Value              | Description                                                            |
| ------------------ | ---------------------------------------------------------------------- |
| `no`               | Overlaid directories are read-only                                     |
| `auto`             | Let systemd decide based on the underlying filesystem                  |
| `yes`              | Overlaid directories are writable (persistent)                         |
| `import`           | Import the upper directory contents into the base on unmerge           |
| `ephemeral`        | Overlaid directories are writable but changes are discarded on unmerge |
| `ephemeral-import` | Like `ephemeral`, but imports upper contents on unmerge                |

### Runtime changes to /etc do not persist {#etc-changes-do-not-persist}

Without an `/etc/avocado/avocadoctl.conf`, `confext_mutable` is `ephemeral`, so `/etc` is an overlay whose writable layer lives in memory. A change made at runtime, such as editing a file under `/etc` or running `systemctl enable`, lasts until the extensions are merged again. On a qemux86-64 VM running the 2026 image, with no `avocadoctl.conf` on the device:

- `systemctl enable` on a disabled unit reported `enabled`. After `avocadoctl refresh` it reported `disabled`, and a file written under `/etc` was gone.
- The same unit and a new file under `/etc` were gone after `reboot` as well.

To keep a file or an enabled unit, put it in an extension. Ship the file in the overlay of an extension that has the `confext` type, ship the unit in the extension and list it under `enable_services`, then deliver it with `avocado deploy`. In the same VM an extension built that way, and deployed to the running device, still had its file and its enabled, active unit after a reboot. See [Extensions](/developer-reference/avocado-cli/configuration) for the fields.

## General Settings

The `[avocado]` section controls base paths and daemon communication.

| Key            | Type   | Default                             | Description                                                 |
| -------------- | ------ | ----------------------------------- | ----------------------------------------------------------- |
| `runtimes_dir` | string | `/var/lib/avocado`                  | Base directory for runtimes, images, and the active symlink |
| `socket`       | string | `unix:/run/avocado/avocadoctl.sock` | Varlink daemon socket address                               |

## Update Settings

The `[avocado.update]` section controls OS update behavior.

| Key                      | Type   | Default | Description                                                                                                                                                                       |
| ------------------------ | ------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stream_os_to_partition` | bool   | `false` | Stream OS bundle artifacts directly from HTTP to partitions without staging to disk. Reduces disk I/O and temporary storage but disables resumable downloads for the OS bundle.   |
| `reboot`                 | string | `auto`  | Reboot policy after an OS update. `auto` reboots the device by itself when there is no terminal to ask, and `manual` applies the OS update and leaves the reboot to the operator. |

avocadoctl reads `reboot` from the configuration file when an OS update or an activation decides about the reboot, not when the daemon starts. A confext that adds the file, changes the value or removes the key takes effect with no daemon restart, and a missing file or key means `auto`. A value other than `auto` or `manual` does not stop the configuration from loading. The update proceeds and is decided as `manual`, with an error that names `reboot` and the allowed values logged once in the daemon journal, and the health check, the daemon and the boot pass still run. On a terminal with no `--reboot` or `--no-reboot` flag, `runtime add --url` and `runtime activate` ask `Reboot now? [y/N]` under either value. See [Reboot Behavior](/developer-reference/avocadoctl/runtime-management/activation-process#reboot-behavior).

## Garbage Collection Settings

The `[avocado.gc]` section controls how many staged runtimes are kept.

| Key                 | Type    | Default | Description                                                                                                                                             |
| ------------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `runtime_retention` | integer | `3`     | Maximum number of runtimes to keep, including the active one (minimum 1). The active runtime and one referenced by a pending OS update are always kept. |
| `auto_gc`           | bool    | `true`  | Run garbage collection after each `runtime add`. When `false`, it runs only on `avocadoctl runtime gc`.                                                 |

## Environment Variable Overrides

Environment variables take precedence over config file values.

| Variable                  | Overrides              | Description                                      |
| ------------------------- | ---------------------- | ------------------------------------------------ |
| `AVOCADO_BASE_DIR`        | `avocado.runtimes_dir` | Override the base directory for all avocado data |
| `AVOCADO_EXTENSIONS_PATH` | `avocado.ext.dir`      | Override the extensions image directory          |

## Precedence Order

Settings are resolved in this order (highest priority first):

1. CLI flags (e.g., `--socket`, `--config`)
2. Environment variables
3. Config file (`/etc/avocado/avocadoctl.conf`)
4. Built-in defaults
