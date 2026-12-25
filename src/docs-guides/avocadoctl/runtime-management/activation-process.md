---
title: Activation Process
sidebar_position: 3
description: 'Detailed walkthrough of what happens when a runtime is activated, including OS update detection, symlink switching, and extension refresh.'
---

This page describes the full sequence of steps that occur when `avocadoctl runtime activate <ID>` is called.

## Activation Flow

### Step 1: Resolve Runtime

The provided ID (or prefix) is matched against staged runtimes. If the prefix matches multiple runtimes, an `AmbiguousRuntimeId` error is returned with the list of candidates.

### Step 2: Check for OS Change

If the target runtime includes an `os_bundle` with an `os_build_id`, it is compared against the running system's `AVOCADO_OS_BUILD_ID` (read from `/etc/os-release`). If they differ, an OS update is required.

### Step 3a: OS Update Path

When an OS change is needed:

1. The OS bundle `.raw` image is extracted and its `bundle.json` parsed.
2. The current boot slot is detected (using uboot-env, command, or sdboot-efi strategy).
3. Artifacts are written to the inactive slot's partitions with SHA-256 verification.
4. Boot activation actions are executed to mark the new slot as bootable.
5. A `pending-update.json` marker is written containing the runtime ID.
6. The new OS takes effect on a reboot. Who reboots depends on the `[avocado.update] reboot` setting (see below).
7. On next boot, the pending update is verified and the runtime is activated.

#### Reboot Behavior

The `reboot` setting in `[avocado.update]` accepts `auto` (the default) or `manual`.

- With `auto`, the device reboots by itself after an OS update when there is no terminal to ask, as on the daemon path.
- With `manual`, the update is applied and the device keeps running until the operator reboots.
- Under either setting, on the command line with no flag, `avocadoctl` asks `Reboot now? [y/N]` when both stdin and stdout are terminals. An empty answer means no. On `y`, the `avocadoctl` process itself runs `reboot`, so it needs the privilege to reboot.

The setting is read from the configuration file when the update or activation decides about the reboot, not when the daemon starts. A confext that adds the file, changes the value or removes the key takes effect with no daemon restart, and a missing file or key means `auto`. A value other than `auto` or `manual` is decided as `manual`, with an error that names `reboot` and the allowed values logged once in the daemon journal. The health check, the daemon and the boot pass still run.

When the reply carries `rebootRequired`, the command prints `OS update applied. A reboot is pending; reboot to activate the new OS.` With `--json` stdout holds exactly one JSON document, `{"status":"ok","rebootRequired":true}`, and the `rebootRequired` key is absent when no reboot is needed; unprefixed streamed messages go to stderr. The field reflects what that call did. The command prints that line whenever it did not ask the question itself, so under `auto`, and with `--reboot`, it appears although the daemon has already requested the reboot and the device goes down shortly after. If you answer yes at the prompt, it prints `OS update applied. Rebooting to activate the new OS.` and reboots.

`avocadoctl runtime add --url` and `avocadoctl runtime activate` accept `--reboot` and `--no-reboot`; `runtime add --manifest` rejects both as a usage error. The flags override both the prompt and the setting. Passing both is a usage error reported before anything is applied. Without a terminal, `avocadoctl` never reads stdin and the setting decides. The prompt is also skipped under `--json`.

The command reaches the daemon over varlink, so it sends the choice as the optional `reboot` input of `AddFromUrl` and `Activate`: `true` for `--reboot`, `false` for `--no-reboot`, `false` when it will ask you itself, and nothing when no flag was given and it cannot ask. An absent value follows the `reboot` setting.

The daemon never prompts. Its `AddFromUrl` and `Activate` replies carry `rebootRequired: true` whenever the update needs a reboot, whichever setting is in force.

Until the reboot, an extension merge (`avocadoctl refresh`, an add from a manifest or a daemon start) or a restart of `avocadoctl.service` leaves the update alone and logs one line, to the journal and the varlink stream, that names the update id and the boot that applied it. Adding a runtime from a URL or a manifest, activating another runtime (the active one included), and removing the pending runtime or the one it replaces are refused with `RebootPending`. Applying the pending runtime again from a URL, or with `activate`, writes nothing and then follows the reboot setting: under `manual` or with `--no-reboot` it reports that a reboot is required, and under `auto` or with `--reboot` it reboots now. Adding it again from a manifest only reports in text that a reboot is required and never reboots. The runtime is in the [Pending reboot](/developer-reference/avocadoctl/runtime-management/runtime-lifecycle) state.

See [OS Bundle Update Process](/developer-reference/avocadoctl/os-bundles/update-process) for full details.

### Step 3b: Extension-Only Path

When no OS change is needed:

1. The `/var/lib/avocado/active` symlink is atomically switched to point to the target runtime.
2. Extensions are refreshed: all existing extensions are unmerged, then the new runtime's extensions are merged.
3. During merge, extensions are ordered deterministically based on their position in the [manifest](/developer-reference/avocadoctl/runtime-management/manifest-spec).
4. `depmod` is run to update kernel module dependencies.

## Extension Refresh During Activation

The extension refresh process during activation:

1. Scan enabled extensions for the current OS release version.
2. Detect sysext vs confext types from extension metadata.
3. Apply deterministic ordering (extensions listed in manifest get merge index prefixes).
4. Execute `systemd-sysext merge` for system extensions.
5. Execute `systemd-confext merge` for configuration extensions.
6. Run `depmod` to rebuild kernel module dependency information.

## Atomicity

The symlink switch from the old runtime to the new runtime is atomic on Linux (a single `rename` system call). If the process crashes between the symlink switch and extension refresh, the active runtime is correct but extensions may need a manual refresh with `avocadoctl refresh`.
