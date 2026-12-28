---
title: Runtime Lifecycle
sidebar_position: 2
description: 'How runtimes are staged, listed, inspected, activated, and removed on an Avocado Linux device.'
---

A runtime progresses through several states during its lifecycle on a device. This page describes each state and the operations that transition between them.

## Runtime States

- **Staged** -- A runtime manifest exists under `/var/lib/avocado/runtimes/{id}/` but is not the active runtime. All referenced extension images (and optional OS bundle image) are present in the shared image pool.
- **Active** -- The `/var/lib/avocado/active` symlink points to this runtime. Its extensions are merged into the running system.
- **Pending reboot** -- An OS update has been written to the inactive partition slot and a reboot is required to complete activation. The `pending-update.json` marker file is present in phase `activated`, and the marker is the only place this state is recorded, so it survives a daemon restart and ends at the reboot.

While a reboot is pending:

- `avocadoctl status` prints `Reboot pending: <name> <version> (<short id>)`.
- The runtime listing marks the entry "reboot pending", and the List and Inspect replies carry `pendingReboot: true` on it.
- With `reboot = "manual"`, the device keeps running until the operator reboots. With `reboot = "auto"`, the device reboots on its own when there is no terminal to ask. On a terminal with no `--reboot` or `--no-reboot` flag, the command asks `Reboot now? [y/N]` under either setting.
- Adding the pending runtime again from a URL, or activating it again, writes nothing and then follows the reboot setting: under `manual` or with `--no-reboot` it reports that a reboot is required, and under `auto` or with `--reboot` it reboots now. Adding it again from a manifest only reports in text that a reboot is required and never reboots.
- Adding a runtime from a TUF URL or a manifest, or activating any other runtime, the active runtime included, is refused with the `RebootPending` error, which names the pending runtime. With nothing pending, activating the active runtime is a no-op. The refusal includes an extension-only update, because the boot pass would otherwise promote the pending runtime over it.
- Removing the pending runtime, or the runtime it replaces (the one a rollback restores), is refused with `RebootPending`.
- An extension merge (`avocadoctl refresh`) or a restart of the daemon before the reboot does not touch the pending update. The marker records `applied_boot_id`, the boot that wrote it, and the merge-time boot pass skips an `activated` marker whose `applied_boot_id` is the running boot. The first boot after the update has a different id, so the pass decides it as usual. A marker without the field is decided as before.
- `avocadoctl status` prints the pending line even when no runtime is active.
- The trial and rejected phases keep their own refusals unchanged.

## Runtime Health Trial

A runtime that needs no OS change and whose manifest declares a `health` section is applied under a trial. This covers an add from a TUF URL, an add from a manifest and an activation of a staged runtime. A runtime without a `health` section is activated immediately, with no trial and no outcome record.

1. Before it switches the active runtime, avocadoctl writes a `pending-update.json` marker of kind `runtime` in phase `trial`. The marker names the new runtime and the previously active one.
2. It activates the runtime, which merges its extensions without a reboot.
3. When the extension refresh returns, whether it succeeded or failed, it asks systemd to start the health gate unit and does not wait for the result. The gate does not start earlier, because until then the services of the replaced runtime are still running. After a successful refresh, the gate (`avocadoctl update health-check`) evaluates the declared conditions with the same settle delay, deadline, units, commands and network checks it uses for an OS update. After a failed refresh, it fails the trial without checking any condition. If avocadoctl cannot store the refresh error in the marker, it does not start the gate and the trial stays open.

When the conditions pass, the marker is removed and the outcome `verified` is recorded with kind `runtime`. When the image has no enabled gate unit, or its state cannot be read, the runtime is activated without a trial and the outcome is `verified` with the note `gate unavailable`.

When a condition or the extension refresh fails, the previous runtime is re-activated and its extensions are refreshed. No reboot happens, because no OS change is involved. The outcome `rolled_back` records the reason, which is the failing condition or `extension refresh failed: <error>`. The failed runtime is added to the rejected record, and the marker is removed. Two cases end differently:

- The previous runtime's directory is gone: the failed runtime stays active and the outcome is `failed_no_rollback`.
- Re-activating the previous runtime or refreshing its extensions fails: the outcome is `rollback_failed`, with the reason `<why the trial failed>; rollback failed: <error>`.

Both also reject the failed runtime. A reboot during the trial does not decide it: the boot pass leaves the marker alone and the gate decides the trial after the boot, with its deadline counted from its own start.

While a runtime is in its trial:

- Every OS apply and every add or activation of another runtime is refused with an error that says a runtime is in its health trial and names it. Nothing is written.
- Adding or activating the trial runtime again refreshes its extensions again and then starts the health gate. This recovers a trial that was cut short before its gate started, and the result of the new refresh replaces the earlier one in the marker. While the refresh or the gate is still running, the request succeeds and changes nothing.
- `avocadoctl runtime remove` refuses the trial runtime and the previous runtime.
- Garbage collection keeps the trial runtime and the previous runtime, whatever the retention setting.

While an OS update is in its trial, a runtime update that needs no OS change and declares `health` is refused with the existing trial error. A runtime update without `health` proceeds as before.

## Rejected Runtimes

avocadoctl keeps a record of rejected runtimes in `/var/lib/avocado/rejected-runtimes.json`. Each entry holds the runtime id, the reason, the `update_id` when there is one, and the time. The record survives reboots, keeps the 32 most recent entries, and is written atomically. A record that cannot be read is treated as empty and a warning names the file, so a damaged record never blocks updates.

A runtime is rejected when its update is recorded as `rolled_back`, `rollback_failed` or `failed_no_rollback`, for an OS update or a runtime trial. The exception is a `rolled_back` with the note `commit failed`, where only a commit action failed. The rejection is written before the reboot or the return. A `verified`, `commit_failed` or `interrupted` outcome does not reject the runtime. An operator can also reject a runtime:

```bash
avocadoctl runtime reject <id> [--reason <text>]
```

The id is a full runtime id or a prefix that matches exactly one runtime on disk. The command records the outcome `rejected` with the reason (default `rejected by operator`, at most 1024 characters). It does not change the active runtime and prints a warning when the rejected runtime is the active one.

A rejected runtime is refused with the `RuntimeRejected` error, which names the runtime and its reason, when it is added from a TUF URL, added from a manifest or activated. An add is refused once the runtime manifest is verified and before any image or OS bundle is downloaded, and nothing is written. Other runtimes are applied as usual. `avocadoctl runtime list` marks each rejected runtime, and `avocadoctl update status --output json` includes the rejected entries.

To allow a runtime again, clear it:

```bash
avocadoctl runtime unreject <id>
```

The command only removes the entry. It does not apply or activate anything, and it exits 0 with a message when the runtime was not rejected. Adding and removing a rejection run under the same update lock as an apply, so a rejection is never half-written and an apply cannot pass the check while one is being recorded.

## Adding a Runtime

Runtimes can be added to the device through two methods.

### From a TUF Repository

Using `runtime add --url`:

1. Load the local TUF trust anchor (`metadata/root.json`).
2. Download and verify the TUF metadata chain: `timestamp.json` -> `snapshot.json` -> `targets.json`.
3. Walk TUF delegations for extension targets.
4. Download the manifest and all referenced `.raw` extension images to a staging area (`.update-staging/`).
5. Verify SHA-256 hashes of all downloaded files.
6. Install images from staging to the shared image pool (`/var/lib/avocado/images/`), skipping any that already exist (content-addressable deduplication).
7. Create the runtime directory and write `manifest.json`.

### From a Local Manifest

Using `runtime add --manifest`:

1. Read the manifest JSON file from the provided path.
2. Validate that all referenced extension images and optional OS bundle image already exist on disk.
3. Create the runtime directory and copy `manifest.json`.

## Listing Runtimes

Runtimes are listed with the active runtime first, then remaining runtimes sorted by build time (newest first). Each entry shows:

- Runtime name
- Version
- Short ID (first 8 characters)
- Whether it is active

## Inspecting a Runtime

Inspect shows full details for a specific runtime or the active runtime (when ID is omitted). Details include:

- Manifest version
- Full ID
- Build timestamp
- Runtime name and version
- All extensions with their image IDs
- OS bundle information if present

## Removing a Runtime

- The active runtime cannot be removed. Activate a different runtime first.
- Removing a runtime deletes the runtime directory (`/var/lib/avocado/runtimes/{id}/`).
- Shared images in `/var/lib/avocado/images/` are not removed, as they may be referenced by other runtimes.

## The Active Symlink

The active runtime is tracked by a symlink at `/var/lib/avocado/active` pointing to `runtimes/{active_runtime_id}`. This symlink is switched atomically during [activation](/developer-reference/avocadoctl/runtime-management/activation-process). Because it uses a single `rename` system call, there is no window where the symlink is missing or points to an invalid target.
