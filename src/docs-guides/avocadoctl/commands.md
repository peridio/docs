---
description: 'Complete reference of all avocadoctl commands on a single page.'
sidebar_label: 'Commands'
sidebar_position: 5
copy_markdown: true
---

# `commands`

A complete reference of every `avocadoctl` command and subcommand on a single page. Use your browser's find (Ctrl+F / Cmd+F) to search.

---

## Top-Level Commands

### `avocadoctl disable`

Disables extensions by removing symlinks from `/var/lib/avocado/os-releases/{version_id}/`.

```
avocadoctl disable [OPTIONS] [EXTENSION]...
```

#### Options

| Option                   | Description                                                 |
| ------------------------ | ----------------------------------------------------------- |
| `--os-release <VERSION>` | OS release version. Defaults to the current system version. |
| `--all`                  | Disable all extensions                                      |

#### Arguments

| Argument       | Description                                                              |
| -------------- | ------------------------------------------------------------------------ |
| `EXTENSION...` | One or more extension names to disable (required unless `--all` is used) |

#### Examples

```bash
# Disable a single extension
avocadoctl disable my-app

# Disable multiple extensions
avocadoctl disable my-app my-config

# Disable all extensions
avocadoctl disable --all
```

---

### `avocadoctl enable`

Enables extensions by creating symlinks in `/var/lib/avocado/os-releases/{version_id}/`. The OS release version defaults to the current system's `VERSION_ID` from `/etc/os-release`.

```
avocadoctl enable [OPTIONS] <EXTENSION>...
```

#### Options

| Option                   | Description                                                 |
| ------------------------ | ----------------------------------------------------------- |
| `--os-release <VERSION>` | OS release version. Defaults to the current system version. |

#### Arguments

| Argument       | Description                                      |
| -------------- | ------------------------------------------------ |
| `EXTENSION...` | One or more extension names to enable (required) |

#### Examples

```bash
# Enable a single extension
avocadoctl enable my-app

# Enable multiple extensions
avocadoctl enable my-app my-config

# Enable for a specific OS release version
avocadoctl enable --os-release 1.2.0 my-app
```

---

### `avocadoctl merge`

Top-level alias for [`avocadoctl ext merge`](#avocadoctl-ext-merge). Merges all enabled extensions into the running system using systemd-sysext and systemd-confext. Runs depmod after merge to update kernel module dependencies.

```
avocadoctl merge [OPTIONS]
```

#### Examples

```bash
avocadoctl merge
```

---

### `avocadoctl refresh`

Top-level alias for [`avocadoctl ext refresh`](#avocadoctl-ext-refresh). Atomically unmerges and then merges all extensions, picking up any changes to the set of enabled extensions or updated extension images.

```
avocadoctl refresh [OPTIONS]
```

#### Examples

```bash
avocadoctl refresh
```

---

### `avocadoctl root-authority`

Displays the TUF (The Update Framework) trust anchor for this device. Shows key IDs, key types, and the roles each key is authorized to sign (timestamp, snapshot, targets, delegations). The root authority is stored at `/var/lib/avocado/metadata/root.json`.

```
avocadoctl root-authority [OPTIONS]
```

#### Examples

```bash
avocadoctl root-authority
```

---

### `avocadoctl serve`

Starts the avocadoctl Varlink daemon, listening for connections from CLI commands and third-party applications. See the [Varlink API](/developer-reference/avocadoctl/varlink-api/overview) documentation for details on the exposed interfaces.

```
avocadoctl serve [OPTIONS]
```

#### Options

| Option                | Description                                                  |
| --------------------- | ------------------------------------------------------------ |
| `--address <ADDRESS>` | Listen address. Default: `unix:/run/avocado/avocadoctl.sock` |

#### Examples

```bash
# Start the daemon with default socket
avocadoctl serve

# Start the daemon on a custom address
avocadoctl serve --address unix:/tmp/avocadoctl.sock
```

---

### `avocadoctl status`

Displays the active runtime information including its name, version, short ID, rootfs build ID, and initramfs build ID. Also shows the status of all currently merged extensions. While an OS update waits for a reboot, it also prints `Reboot pending: <name> <version> (<short id>)`.

```
avocadoctl status [OPTIONS]
```

#### Global Options

| Option                    | Description                |
| ------------------------- | -------------------------- |
| `-c`, `--config <PATH>`   | Path to configuration file |
| `-v`, `--verbose`         | Enable verbose output      |
| `-o`, `--output <FORMAT>` | Output format              |
| `--socket <ADDRESS>`      | Varlink socket address     |

#### Examples

```bash
# Show system status
avocadoctl status

# Show status with verbose output
avocadoctl status --verbose
```

---

### `avocadoctl unmerge`

Top-level alias for [`avocadoctl ext unmerge`](#avocadoctl-ext-unmerge). Unmerges all extensions from the running system. Optionally unmounts persistent loop devices used by `.raw` extension images.

```
avocadoctl unmerge [OPTIONS]
```

#### Options

| Option      | Description                                             |
| ----------- | ------------------------------------------------------- |
| `--unmount` | Also unmount all persistent loops for `.raw` extensions |

#### Examples

```bash
# Unmerge all extensions
avocadoctl unmerge

# Unmerge and unmount .raw loop devices
avocadoctl unmerge --unmount
```

---

## `avocadoctl ext` {#ext-commands}

### `avocadoctl ext disable`

Marks one or more extensions of the active runtime as disabled. The override is written to `overrides.json` next to the runtime's manifest, which stays unchanged; it takes effect on the next merge, so run `avocadoctl ext refresh` to apply it.

```
avocadoctl ext disable <NAME>...
```

#### Examples

```bash
avocadoctl ext disable my-app
avocadoctl ext refresh
```

---

### `avocadoctl ext enable`

Marks one or more extensions of the active runtime as enabled, recording the override in `overrides.json` like `ext disable`. Run `avocadoctl ext refresh` to apply it.

```
avocadoctl ext enable <NAME>...
```

#### Examples

```bash
avocadoctl ext enable my-app
avocadoctl ext refresh
```

---

### `avocadoctl ext list`

Lists all extension images found in the configured extensions directory. Shows the name, version, path, and whether each extension is a sysext (overlays `/usr`, `/opt`) or confext (overlays `/etc`).

```
avocadoctl ext list [OPTIONS]
```

#### Examples

```bash
avocadoctl ext list
```

---

### `avocadoctl ext merge`

Merges all enabled extensions into the running system. System extensions (sysext) overlay `/usr` and `/opt` while configuration extensions (confext) overlay `/etc`. After merging, runs depmod to update kernel module dependencies. Supports streaming progress output.

```
avocadoctl ext merge [OPTIONS]
```

#### Examples

```bash
avocadoctl ext merge
```

---

### `avocadoctl ext refresh`

Performs an atomic refresh by first unmerging all extensions, then immediately merging them again. This picks up any changes to the set of enabled extensions or updated extension images.

```
avocadoctl ext refresh [OPTIONS]
```

#### Examples

```bash
avocadoctl ext refresh
```

---

### `avocadoctl ext status`

Shows detailed status of all extensions including name, version, type (sysext or confext), whether currently merged, origin, and image ID.

```
avocadoctl ext status [OPTIONS]
```

#### Examples

```bash
avocadoctl ext status
```

---

### `avocadoctl ext unmerge`

Unmerges all extensions from the running system. With `--unmount`, also unmounts persistent loop devices used by `.raw` extension images.

```
avocadoctl ext unmerge [OPTIONS]
```

#### Options

| Option      | Description                                             |
| ----------- | ------------------------------------------------------- |
| `--unmount` | Also unmount all persistent loops for `.raw` extensions |

#### Examples

```bash
# Unmerge all extensions
avocadoctl ext unmerge

# Unmerge and unmount .raw loop devices
avocadoctl ext unmerge --unmount
```

---

## `avocadoctl hitl` {#hitl-commands}

### `avocadoctl hitl mount`

Mounts extensions served by `avocado hitl start` on the development host over NFS and merges them into the running system, so the device runs the extension tree from the host instead of the installed image. The mount is NFSv4.1 with soft timeouts and caching enabled; after rebuilding on the host, `avocado hitl sync` (which runs `avocadoctl ext refresh` on the device) makes the device pick up the change. A watchdog started by `mount` unmounts the share and falls back to the installed extension if the server goes away, instead of leaving the merged overlay hanging on a dead mount.

:::danger Physical hardware
Live-mounting an extension that the running system already depends on has taken down a physical device's `/usr` until a power-cycle. Until the fix lands, use HITL against the QEMU target only. See [Hardware in the loop](/developer-reference/hardware-in-the-loop).
:::

```
avocadoctl hitl mount [OPTIONS] -s <IP> -e <NAME>...
```

#### Options

| Option                       | Description                                       |
| ---------------------------- | ------------------------------------------------- |
| `-s`, `--server-ip <IP>`     | HITL server IP address (required)                 |
| `-p`, `--server-port <PORT>` | HITL server NFS port (default: `12049`)           |
| `-e`, `--extension <NAME>`   | Extension to mount; repeat for several (required) |

#### Examples

```bash
# Mount a single extension from the development host
avocadoctl hitl mount -s 192.168.1.100 -e my-app

# Mount multiple extensions
avocadoctl hitl mount -s 192.168.1.100 -e my-app -e my-config

# Mount from a server on a non-default port
avocadoctl hitl mount -s 192.168.1.100 -p 2049 -e my-app
```

---

### `avocadoctl hitl unmount`

Unmounts previously mounted HITL extensions. Extensions are unmerged before unmounting to avoid dangling references, and the installed extension takes over again.

```
avocadoctl hitl unmount -e <NAME>...
```

#### Options

| Option                     | Description                                         |
| -------------------------- | --------------------------------------------------- |
| `-e`, `--extension <NAME>` | Extension to unmount; repeat for several (required) |

#### Examples

```bash
# Unmount a single extension
avocadoctl hitl unmount -e my-app

# Unmount multiple extensions
avocadoctl hitl unmount -e my-app -e my-config
```

---

## `avocadoctl var-key` {#var-key-commands}

Manages the operator's recovery keyslot on the encrypted `/var`. The device side of `avocado var-key` — the host CLI derives this unit's passphrase from a master you hold and pipes it in, so nothing but the resulting keyslot is ever on the device. See [Encrypted /var](/developer-reference/security/encrypted-var) for the whole workflow.

None of the passphrases that open `/var` (hardware-bound or SoC-UID-derived) are reachable from the running system. So these commands authorize keyslot changes with the volume key that `cryptsetup-var` links into root's user keyring at open time, via `cryptsetup luksAddKey --volume-key-keyring`. The backing partition is read from `cryptsetup status var`, so the machine's partition label does not matter.

### `avocadoctl var-key enroll`

Adds a recovery keyslot from a high-entropy passphrase on stdin. An existing recovery slot is replaced only after the new one exists, and a failed token import removes the slot it just added, so an interrupted enrollment never leaves `/var` with no way in.

```
avocadoctl var-key enroll [OPTIONS]
```

#### Options

| Option            | Description                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `--key-file FILE` | Read the passphrase from `FILE` instead of stdin                                                             |
| `--kind KIND`     | How the passphrase was derived, recorded in the token for the operator's benefit (default `hmac-sha256-uid`) |

The slot is recorded with an `avocado-recovery` LUKS2 token naming it. Key derivation is PBKDF2 rather than Argon2id: the input is already high-entropy, so the cost of a memory-hard KDF buys nothing here.

#### Examples

```bash
# Normally invoked for you by the host CLI, over SSH:
#   avocado var-key enroll <runtime> --device root@<host>

# By hand, from a passphrase derived on a bench:
avocado var-key derive prod --uid 0x0123456789abcdef --raw \
  | ssh root@device avocadoctl var-key enroll
```

---

### `avocadoctl var-key list`

Shows the `/var` keyslots and what unlocks each one — which slot is the hardware-bound token, which is the SoC-UID-derived key, and whether a recovery slot is enrolled.

```
avocadoctl var-key list
```

#### Examples

```bash
avocadoctl var-key list
avocadoctl -o json var-key list
```

---

### `avocadoctl var-key remove`

Removes the recovery keyslot. `--yes` is required; there is no interactive prompt.

```
avocadoctl var-key remove --yes
```

#### Options

| Option  | Description                                           |
| ------- | ----------------------------------------------------- |
| `--yes` | Required. Confirms the recovery slot is to be removed |

:::warning
Once a recovery token exists, the initrd retires the SoC-UID-derived keyslot — the one key anyone who can read the SoC UID could reproduce. Removing the recovery slot after that leaves only the hardware-bound keyslot, if the runtime has one, so a failed key store takes `/var` with it. With `var.hardware: none` there is no hardware-bound keyslot, and removing the recovery slot leaves `/var` with nothing to open it.
:::

---

## `avocadoctl runtime` {#runtime-commands}

### `avocadoctl runtime activate`

Activates a staged runtime, making it the current active runtime. The ID can be specified as a prefix as long as it is unambiguous.

The activation process:

1. Resolves the runtime by ID prefix.
2. If the runtime includes an OS bundle with a different `os_build_id` than the running system, an OS update is applied and a reboot is required. The reboot follows the `reboot` setting and the `--reboot` and `--no-reboot` flags. When a reboot is required, the command prints `OS update applied. A reboot is pending; reboot to activate the new OS.`, and with `--json` the result carries `"rebootRequired": true`.
   While another runtime waits for its reboot, activating any other runtime, the active one included, is refused with `RebootPending`. With nothing pending, activating the active runtime is a no-op. Activating the pending runtime again writes nothing and then follows the reboot gate. On `y` at the `Reboot now? [y/N]` prompt, the `avocadoctl` process itself runs `reboot`, so it needs the privilege to reboot.
3. If no OS change is needed, the `active` symlink is atomically switched and extensions are refreshed.

See [Activation Process](/developer-reference/avocadoctl/runtime-management/activation-process) for full details.

```
avocadoctl runtime activate [OPTIONS] <ID>
```

#### Arguments

| Argument | Description                      |
| -------- | -------------------------------- |
| `ID`     | Runtime ID or unambiguous prefix |

#### Options

| Option        | Description                                      |
| ------------- | ------------------------------------------------ |
| `--reboot`    | Reboot after an OS update, without asking        |
| `--no-reboot` | Do not reboot after an OS update, without asking |

`--reboot` and `--no-reboot` are mutually exclusive and override the `reboot` setting. See [Reboot Behavior](/developer-reference/avocadoctl/runtime-management/activation-process#reboot-behavior).

#### Examples

```bash
# Activate by full ID
avocadoctl runtime activate a1b2c3d4e5f6

# Activate by ID prefix
avocadoctl runtime activate a1b2
```

---

### `avocadoctl runtime add`

Stages a new runtime on the device. There are two mutually exclusive sources:

- `--url URL` downloads from a TUF-secured repository, verifying the trust chain (`root.json` -> timestamp -> snapshot -> targets). If the repository requires authentication, set the `AVOCADO_TUF_AUTH_TOKEN` environment variable.
- `--manifest PATH` reads a local `manifest.json` file. All extension images referenced in the manifest must already exist in the images directory.

Both paths create a new runtime directory under `/var/lib/avocado/runtimes/{id}/` and install any new extension images into the shared image pool.

```
avocadoctl runtime add [OPTIONS] (--url <URL> | --manifest <PATH>)
```

#### Options

| Option              | Description                                                     |
| ------------------- | --------------------------------------------------------------- |
| `--url <URL>`       | TUF repository URL                                              |
| `--manifest <PATH>` | Path to local `manifest.json` file                              |
| `--reboot`          | Reboot after an OS update, without asking (`--url` only)        |
| `--no-reboot`       | Do not reboot after an OS update, without asking (`--url` only) |

`--reboot` and `--no-reboot` apply to `--url` only; with `--manifest` they are a usage error. They are mutually exclusive and override the `reboot` setting. Without a flag, `avocadoctl` asks `Reboot now? [y/N]` when stdin and stdout are terminals and the output is not JSON, under either setting, and the `reboot` setting decides otherwise. On `y`, the `avocadoctl` process itself runs `reboot`, so it needs the privilege to reboot. For `--url`, the command prints `OS update applied. A reboot is pending; reboot to activate the new OS.` when a reboot is required. While a reboot is pending, `--manifest` of another runtime and `--url` of another runtime are refused with `RebootPending`. Adding the pending runtime again with `--manifest` only reports in text that a reboot is required, never reboots, and prints `{"status":"ok"}` with `--json`. See [Reboot Behavior](/developer-reference/avocadoctl/runtime-management/activation-process#reboot-behavior).

#### Examples

```bash
# Add from a TUF repository
avocadoctl runtime add --url https://tuf.example.com/repo

# Add from a TUF repository with authentication
AVOCADO_TUF_AUTH_TOKEN=mytoken avocadoctl runtime add --url https://tuf.example.com/repo

# Add from a local manifest
avocadoctl runtime add --manifest /path/to/manifest.json
```

---

### `avocadoctl runtime gc`

Removes old runtimes and extension images no runtime references. It keeps at most `runtime_retention` runtimes (see [Configuration](/developer-reference/avocadoctl/configuration)); the active runtime and one referenced by a pending OS update are always kept. It also runs after every `runtime add` unless `auto_gc` is `false`.

```
avocadoctl runtime gc
```

---

### `avocadoctl runtime inspect`

Shows detailed information about a runtime including manifest version, build time, runtime name and version, all extensions with their image IDs, and OS bundle information if present. Omit the ID to inspect the currently active runtime.

```
avocadoctl runtime inspect [OPTIONS] [ID]
```

#### Arguments

| Argument | Description                                                               |
| -------- | ------------------------------------------------------------------------- |
| `ID`     | Runtime ID or unambiguous prefix. Inspects the active runtime if omitted. |

#### Examples

```bash
# Inspect the active runtime
avocadoctl runtime inspect

# Inspect a specific runtime by ID prefix
avocadoctl runtime inspect a1b2
```

---

### `avocadoctl runtime list`

Lists all runtime manifests on the device. The active runtime is shown first, followed by other staged runtimes sorted by build time (newest first). Shows runtime name, version, short ID, and active status.

```
avocadoctl runtime list [OPTIONS]
```

#### Examples

```bash
avocadoctl runtime list
```

---

### `avocadoctl runtime metadata`

Reads and writes key-value metadata on a runtime. The ID can be an unambiguous prefix.

```
avocadoctl runtime metadata set <ID> <KEY> <VALUE>
avocadoctl runtime metadata get <ID> <KEY>
avocadoctl runtime metadata list <ID>
avocadoctl runtime metadata delete <ID> <KEY>
```

#### Examples

```bash
avocadoctl runtime metadata set a1b2 channel beta
avocadoctl runtime metadata list a1b2
```

---

### `avocadoctl runtime remove`

Removes a staged runtime directory. The runtime ID can be specified as a prefix as long as it is unambiguous. The currently active runtime cannot be removed — activate a different runtime first. Shared extension images in the image pool are not removed.

```
avocadoctl runtime remove [OPTIONS] <ID>
```

#### Arguments

| Argument | Description                      |
| -------- | -------------------------------- |
| `ID`     | Runtime ID or unambiguous prefix |

#### Examples

```bash
# Remove by full ID
avocadoctl runtime remove a1b2c3d4e5f6

# Remove by ID prefix
avocadoctl runtime remove a1b2
```

---

### `avocadoctl runtime reject`

Adds a runtime to the rejected record, so a later add or activation of it is refused with `RuntimeRejected`. Use it from a script that reverted away from a runtime that failed its own checks, so Connect re-sending the same runtime is not applied again. The ID can be a full runtime ID or a prefix that matches exactly one runtime on disk; an ambiguous prefix fails naming the matching runtimes and rejects nothing.

Rejecting does not change which runtime is active. When the rejected runtime is the active one, the command prints a warning that it is still active, and it stays active. The command also records the outcome `rejected` for that runtime, with kind `runtime` and the reason. It runs under the same update lock as an apply: while another update holds the lock, it fails with `another update is in progress; nothing was changed`.

```
avocadoctl runtime reject [OPTIONS] <ID>
```

#### Arguments

| Argument | Description                      |
| -------- | -------------------------------- |
| `ID`     | Runtime ID or unambiguous prefix |

#### Options

| Option            | Description                                                                          |
| ----------------- | ------------------------------------------------------------------------------------ |
| `--reason <TEXT>` | Why the runtime is rejected. Default `rejected by operator`; cut to 1024 characters. |

The rejected record keeps the 32 most recent entries and survives a reboot. An update that ends as `rolled_back`, `rollback_failed` or `failed_no_rollback` adds its runtime to the same record, except a `rolled_back` with the note `commit failed`. A `commit_failed` or `interrupted` update does not.

#### Examples

```bash
# Reject a runtime, with a reason
avocadoctl runtime reject a1b2 --reason "camera check failed"

# Reject with the default reason
avocadoctl runtime reject a1b2c3d4e5f6
```

---

### `avocadoctl runtime unreject`

Removes a runtime from the rejected record, so it can be added or activated again. The ID can be a full runtime ID or a prefix that matches exactly one rejected runtime. The command changes nothing else: it does not add, activate or record an outcome. When the runtime is not rejected, it exits 0 and prints that it was not rejected. It runs under the update lock, like `runtime reject`.

Clearing a rejection does not make Connect send the runtime again: the deployment that failed on this device keeps skipping it. To retry, activate the runtime on the device if it is still there, or create a new deployment.

```
avocadoctl runtime unreject <ID>
```

#### Arguments

| Argument | Description                               |
| -------- | ----------------------------------------- |
| `ID`     | Rejected runtime ID or unambiguous prefix |

#### Examples

```bash
# Clear the rejection, then retry the runtime on the device
avocadoctl runtime unreject a1b2
avocadoctl runtime activate a1b2
```

---

## `avocadoctl update` {#update-commands}

### `avocadoctl update status`

Shows the outcome of the last update, whether an OS update or a runtime update. With `--output json` it prints one JSON object.

```
avocadoctl update status [--output json]
```

The JSON object is the recorded outcome. `outcome` is one of `verified`, `commit_failed`, `rolled_back`, `rollback_failed`, `interrupted`, `failed_no_rollback` or `rejected`. With it come `reason`, `note`, `os_build_id`, `previous_slot`, `new_slot`, `recorded_at_unix` and `boot_id`, and, when the update has them, `update_id`, `deployment_id`, `runtime_id`, `previous_runtime_id` and `kind` (`os` or `runtime`). `deployment_id` names the Connect deployment that caused the update. It is present when the signed update metadata carries one, and absent for an activation or a rejection made on the device. When no outcome has been recorded, the object is `{"outcome":null}`. A record that cannot be read fails the command with a message naming the file.

Two keys are added when they apply:

- `trial`: present while an update is in its health trial. It holds `runtime_id`, `update_id` and `deployment_id` (each only when known) and `kind`. It shows beside the previous outcome, which stays until the trial ends.
- `rejected`: present when at least one runtime is rejected. It is an array, oldest first, of entries with `runtime_id`, `reason`, `rejected_at_unix` and, when there is one, `update_id`.

```json
{
  "outcome": "rolled_back",
  "reason": "health check failed",
  "runtime_id": "a1b2c3d4e5f6",
  "kind": "runtime",
  "recorded_at_unix": 1767225600,
  "trial": { "runtime_id": "f6e5d4c3b2a1", "kind": "os" },
  "rejected": [
    {
      "runtime_id": "a1b2c3d4e5f6",
      "reason": "health check failed",
      "rejected_at_unix": 1767225600
    }
  ]
}
```

In text mode the command prints `Outcome:` with the recorded fields, then a `Trial:` line during a trial and one `Rejected: <runtime id> - <reason>` line per rejected runtime. With no record it prints `no update outcome recorded`.

---

### `avocadoctl update health-check`

Evaluates the health gate of an update that is in its trial, then commits it or rolls it back. With nothing in a trial it does nothing and exits 0.

```
avocadoctl update health-check
```

Only one health check runs at a time; a second one exits 1 with `another health check is running`. The command prints one line naming the decision:

| Decision              | Line starts with      | Exit code |
| --------------------- | --------------------- | --------- |
| Committed             | `verified:`           | 0         |
| OS update rolled back | `rolled_back:`        | 0         |
| Runtime rolled back   | `rolled_back:`        | 0         |
| Failed, no rollback   | `failed_no_rollback:` | 1         |
| Rollback failed       | `rollback_failed:`    | 1         |

The line for an OS rollback ends with `rebooting`; a runtime rollback needs no reboot and ends with `the previous runtime is active again`. A rolled back or failed update adds its runtime to the rejected record. A failed reboot or a marker that cannot be cleared also exits 1. An unreadable marker is reported on stderr and exits 0.
