---
sidebar_position: 6.5
title: 'Device-tree overlays'
copy_markdown: true
draft: false
description: 'Declare a device-tree overlay in an extension and avocado build compiles it and delivers it to the boot medium. No manual dtc, no BSP fork.'
---

:::info Jetson only

**NVIDIA Jetson (Tegra) is the one target this page documents, and the only one proven on hardware.** Other targets are not covered here: their delivery paths have not been confirmed on a board, and this page does not describe a mechanism nobody has watched work.

The Jetson delivery hook ships in the `2024` release's BSP. The hook package `avocado-dtc-overlay-deliver` is not published in the `2026` Jetson feed as of edge snapshots 227 (AGX Orin) and 226 (Orin Nano) and `next` snapshots 740 (AGX Orin) and 714 (Orin Nano), so a Jetson project on `release: 2026` (the `avocado init` default) that declares an overlay fails: `avocado install` cannot find the hook package `avocado-dtc-overlay-deliver`. Set `distro.release: 2024` for the Jetson flow on this page, except for [overlays on a carrier that supplies its own device tree](#jetson-carrier-merge), which needs release 2026 builds that include the delivery hook.

:::

A device-tree overlay is a small patch to your board's hardware description: enable a SPI bus, wire up a GPIO, add a sensor the base device tree does not know about. Traditionally that means compiling a `.dtbo` by hand with `dtc` and finding somewhere on the boot partition to put it - a per-board manual step that has to be repeated on every image.

Avocado makes the overlay a declared part of the image. An extension names the overlays it ships, and `avocado build` compiles each one in the SDK and hands it to a per-board delivery step that knows where the blob belongs on that board's boot medium.

This guide covers:

- Declaring overlays in `avocado.yaml`
- Writing an overlay source the compiler will accept
- Building and flashing on a Jetson, the worked example throughout
- Confirming on a booted board that the overlay actually applied

## Target support

The declaration is portable; the delivery mechanism is not. Each BSP layer installs its own delivery hook, so what happens to the compiled blob differs by board - including how you ship a _change_ to an overlay later.

| Target                                      | Status                             | Delivery mechanism                                       | Updating an overlay                                                                                                                  |
| ------------------------------------------- | ---------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `jetson-orin-nano-devkit` (and other Tegra) | **Working** - verified on hardware | Merged into the base DTB at build time with `fdtoverlay` | **Reflash**, or an OS update on builds with the `dtb` artifact (not yet verified on an AGX Orin board) - see [Jetson](#jetson-tegra) |
| `qemux86-64`                                | Not applicable                     | None - x86 boots via ACPI and has no device tree         | n/a                                                                                                                                  |
| Any other target                            | Not documented yet                 | Varies by BSP                                            | Build fails by design - see [below](#unsupported-targets)                                                                            |

The Jetson row has been confirmed by reading the device tree of a running kernel on the board. Other boards will be documented as each one is verified the same way - see [Confirming the overlay applied](#confirming-the-overlay-applied) for why a green build is not evidence that an overlay reached a kernel.

:::info the declaration is the portable part
The same `device_tree_overlays` block and the same `.dtso` move between boards unchanged. Only the hook underneath differs, which is the point of the hook being per-BSP.
:::

## Declaring an overlay

Overlays are declared on the **extension** that ships them, not on the runtime and not on a package:

```yaml
runtimes:
  dev:
    target: jetson-orin-nano-devkit
    extensions:
      - my-board
    packages:
      avocado-runtime: '*' # required - see the note below

extensions:
  my-board:
    types:
      - sysext
    device_tree_overlays:
      - name: hello-overlay
        src: overlays/hello-overlay.dtso
```

| Key      | Required | Meaning                                                                                                                                                                                                                                                                                                      |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`   | yes      | Authoritative. It is the compiled blob's basename (`<name>.dtbo`) and, on the targets that select overlays at boot, the selection argument. Must be a safe basename: no `/`, no whitespace, not `.` or `..`. Names must be unique across the whole runtime - a duplicate is a hard error, not last-one-wins. |
| `src`    | no       | Path to the overlay source, relative to the project root (or, for an extension with a `source:`, to that extension's own directory). Omit it to name a stock overlay the BSP already ships: nothing is compiled, and the hook delivers and selects it by `name`.                                             |
| `params` | no       | A mapping of per-overlay parameters. Accepted by the schema, but no hook on a documented target consumes it - the Jetson hook ignores it silently. Encode the values in the `.dtso` instead.                                                                                                                 |

:::warning declare `avocado-runtime`
The runtime must pull `avocado-runtime`, which is what installs `avocado-img-bootfiles` - the package shipping `u-boot.bin` and the `bootfiles/*` entries the bundler needs to build a boot image. A project that omits it fails late, at bundling, with `File 'u-boot.bin' not found in any input directory for FAT image`, which reads like a broken BSP rather than a missing declaration. It cost us two weeks of chasing a product bug that was a project-config omission.
:::

The feature is inert unless an overlay or a `boot_config` line is declared. A project with neither builds exactly as before.

Both keys follow an extension's `target-<name>:` overrides, so a declaration under `target-jetson-orin-nano-devkit:` reaches only that board. As with every override, a target's list replaces the base list.

### `boot_config`

For a setting an overlay source cannot express, such as a base `dtparam` or a firmware option, an extension can list `boot_config` lines, one `key=value` each:

```yaml
extensions:
  my-board:
    boot_config:
      - dtparam=i2c_arm=on
      - usb_max_current_enable=1
```

The lines go to the BSP's delivery hook verbatim; what they mean, and whether the board can apply them, is the hook's decision. The key must be an identifier, so `[gpio4=1]` filters and `#x=y` comments are refused, and `dtoverlay=` is refused in favor of a `device_tree_overlays` entry. A key set to conflicting values draws a warning. A hook that does not claim `boot_config` fails the build rather than ignoring the lines. The Jetson hook documented here delivers overlays only.

## Writing the overlay source

The source must be a real overlay, not a full device tree. Two rules the compiler enforces:

**It must declare `/plugin/;`.** Without it, `dtc` happily compiles a complete device tree instead and you get a blob nothing will apply. The build rejects this up front.

**It must materialize at least one fragment** - a top-level node with an `__overlay__` child. Both the `&label { }` shorthand and the explicit `fragment@N` form produce this.

A path-targeted overlay, which works on any board:

```dts
/dts-v1/;
/plugin/;

/ {
    fragment@0 {
        target-path = "/";
        __overlay__ {
            hello-overlay {
                compatible = "acme,widget";
                status = "okay";
            };
        };
    };
};
```

A label-targeted overlay, which is what you usually want on real hardware:

```dts
/dts-v1/;
/plugin/;

&spi0 {
    status = "okay";

    sensor@0 {
        compatible = "acme,sensor";
        reg = <0>;
        spi-max-frequency = <12000000>;
    };
};
```

:::caution label targets need `__symbols__` in the base tree
`&spi0` resolves through the base device tree's `__symbols__` node, which only exists if the BSP compiled its DTB with `dtc -@`. Most vendor BSPs do. If the label cannot resolve, a Jetson **fails the build** - `fdtoverlay` errors and the hook treats that as fatal rather than flashing an unmerged tree. On a board whose overlays are selected at boot instead, the same unresolved label is silent, and you get a board that boots without the overlay. Use `target-path` when you are unsure.
:::

### Using `dt-bindings` macros

If your source `#include`s kernel headers, the wrapper preprocesses it with `cpp` exactly as the kernel build does (`-nostdinc -undef -x assembler-with-cpp -D__DTS__`) against the kernel's `dt-bindings` tree:

```dts
#include <dt-bindings/gpio/gpio.h>

/dts-v1/;
/plugin/;

&gpio {
    my-pin {
        gpios = <&gpio 17 GPIO_ACTIVE_HIGH>;
    };
};
```

This requires `kernel-devsrc` in the target sysroot. It is installed automatically when the SDK is provisioned for a project declaring overlays. An overlay with no `#include` skips the preprocessor entirely and needs no kernel sources.

A `/include/ "shared.dtsi"` (the native DTS include, not a cpp one) resolves relative to your source file and does **not** pull in the preprocessor.

## Building

```bash
avocado install
avocado build --target jetson-orin-nano-devkit
```

The build logs three ordered markers. All three must appear:

```text
avocado-dtc-overlay: built .../device-tree-overlays/hello-overlay.dtbo from hello-overlay
device-tree-overlay-deliver: delivered 1 overlay(s) merged into tegra234-p3768-0000+p3767-0005-nv-super.dtb for avocado-jetson-orin-nano-devkit: hello-overlay
[SUCCESS] OS bundle created: .../os-bundle.aos
```

The middle line is the one that differs per target: on Jetson it names the base DTB the overlays were merged into, and on the loose-`.dtbo` targets it names the boot directory they were copied to instead.

To inspect what was produced, `avocado save` exports the build state - the archive holds both the compiled `device-tree-overlays/<name>.dtbo` and the finalized `os-bundle.aos`:

```bash
avocado save -o build-state.tar.zst
```

Then flash the board. Provisioning is not specific to overlays, so follow [Getting started: Jetson](/learn/get-started/jetson) for the procedure - put the board in recovery mode and run `avocado provision dev --profile tegraflash`.

:::note how these results were produced
Every result on this page came from running the board's `stone-provision-tegraflash.sh` directly on the host, driving it with `AVOCADO_STONE_MANIFEST`, `AVOCADO_STONE_DATA_DIR` and `AVOCADO_PROVISION_PROFILE`, rather than through `avocado provision`. Both paths flash the same artifacts, and the overlay is merged into the DTB at build time either way, so nothing on this page depends on which one you use. It is recorded because it is the difference between what was verified and what is documented.
:::

## Confirming the overlay applied

**A green build is not evidence that an overlay is applied.** This is the single most important thing on this page. Every build-path marker above can pass - the source compiles, the right blob is delivered, the bundle finalizes, the flash reports success - while the running kernel uses a device tree your overlay never touched. That exact failure happened on Jetson and went undetected for two full build rounds.

The only evidence that counts is the tree the kernel is actually running. On the booted board:

```console
# ls /proc/device-tree/
# tr -d '\0' < /proc/device-tree/hello-overlay/compatible
acme,widget
```

`/proc/device-tree` is the live tree after every stage the bootloader applied, so a node present there is a node in effect.

:::caution you need a shell first
A raw image leaves root's password field in `/etc/shadow` as `*`, which no password can match, and this check is only readable from a shell on the board.

`avocado init` already solves it. The project it generates carries a `permissions` profile that gives root an empty password, and points the rootfs at it:

```yaml
rootfs:
  permissions: dev

permissions:
  dev:
    users:
      root:
        password: ''
```

That is enough to log in on the serial console. If you started from `avocado init` you have it already; if you hand-wrote your `avocado.yaml`, this is the piece to add. **Verified on a Jetson Orin Nano**: with this profile the flashed rootfs carries `root::` and the console gives a root prompt.

For a shell over the network instead, add the SSH extension and your own public key. The root filesystem is read-only, so `~/.ssh/authorized_keys` can't be written for root; the SSH extensions (`avocado-ext-sshd`, `avocado-ext-sshd-dev`, 0.1.1 and later) also read `/var/lib/ssh/authorized_keys.d/<user>`, on the writable `/var`. `var_files` is what puts a key there, and neither half is useful alone. Name the key file for the user it logs in, here `files/root`:

```yaml
runtimes:
  dev:
    extensions:
      - avocado-ext-sshd-dev
      - avocado-bsp-{{ avocado.target.board }} # NIC driver lives here
    var_files:
      - source: 'files/root'
        dest: 'lib/ssh/authorized_keys.d/'
```

Do not drop the BSP extension to slim a test project. On a Jetson Orin Nano it carries `kernel-module-realtek`, and without it the board boots with no ethernet interface at all - so there is nothing to SSH to, and the cause looks nothing like a missing extension.

The key file must be owned by root (or the user) and not group- or world-writable, which is what `StrictModes` requires. Per-user files mean one account's keys never open another.

**Verified on a Jetson AGX Orin (2026 feed)**: with `avocado-ext-sshd-dev` 0.1.1, which the `next` channel carries (snapshot 740) and the `edge` channel does not (snapshot 227 has only 0.1.0), `sshd -T` reports `authorizedkeysfile .ssh/authorized_keys /var/lib/ssh/authorized_keys.d/%u`, and a key in `/var/lib/ssh/authorized_keys.d/root` logs in on an sshd with password and empty-password authentication off (`Accepted publickey`), while a client without the key is refused. Don't take a successful `ssh` against `avocado-ext-sshd-dev` alone as proof the key works: that extension permits empty passwords, so the login succeeds before the key is even tried. Check sshd's log for `Accepted publickey`.

Expect the host key to change on every reflash. Host keys are generated on first boot rather than shipped, so the entry your client recorded for that address is stale the moment you reflash, and SSH reports it as a possible man-in-the-middle rather than as a new board. Replace the recorded entry instead of adding to it - an append leaves the old key in place and the failure persists.

The permissions profile, the SSH extension and the key are all **dev-only and must never ship**. That means the image you verify is not byte-for-byte the image you ship. Acceptable here, because none of them touches the device tree - but it is the reason to keep the difference to exactly these declarations and rebuild without them before shipping.
:::

### Run the negative control

One positive reading is not enough on its own: a node that was in the base tree all along looks identical to one an overlay added. Build the same project a second time with the `device_tree_overlays` block removed and nothing else changed, boot it on the same board, and confirm the node is **absent**:

```console
# tr -d '\0' < /proc/device-tree/hello-overlay/compatible
sh: can't open /proc/device-tree/hello-overlay/compatible: no such file
```

With both halves, the declaration is the only variable that can explain the difference. Do this once per platform you ship on - the delivery mechanism differs per board, so a pass on one proves nothing about another.

## Per-target details

### Jetson (Tegra)

Tegra has nowhere to put a loose `.dtbo`. The flashed partition set has no DTBO partition and the ESP carries only the bootloader.

The Tegra flash variables do carry overlay lists (`BOOTCONTROL_OVERLAYS`, `PLUGIN_MANAGER_OVERLAYS`). They are not inert: when `initrd-flash` signs at flash time, the flash helper passes them to tegraflash as `--overlay_dtb`, bootcontrol list first, and on the AGX Orin dev kit UEFI applies them to the kernel device tree on every boot. See [Overlays UEFI applies at every boot](#jetson-boot-time-overlays). The hook does not add to them.

The hook delivers your declared overlays another way: it merges the declared overlays into the board's base DTB at build time with `fdtoverlay` and publishes the merged tree as the stone manifest's `storage_devices.rootdisk.images.dtb`. That merged DTB is what gets flashed.

Two consequences:

**Changing an overlay requires a reflash, unless the build declares the `dtb` OS artifact.** The overlay is baked into a signed DTB living in a flash partition, so it moves through the provisioning path. On Orin Nano and AGX Orin builds that declare the `dtb` artifact, an OS update also writes the merged tree to the inactive `kernel-dtb` slot; this is not yet verified on an AGX Orin board, and the boot overlay lists in the QSPI bootloader still need a reflash. This is the one place the platforms genuinely diverge for a user, and it belongs in your own deployment planning.

**Declaration order is load-bearing.** `fdtoverlay` applies overlays in the order declared, so an overlay targeting a node that an earlier overlay created must come after it.

The base DTB is selected by the `DTBFILE` the BSP records, because a real Tegra BSP ships one base DTB per module SKU - five on an Orin Nano dev kit. You do not choose it; the board's own flash configuration does.

### Overlays UEFI applies at every boot {#jetson-boot-time-overlays}

The device tree in the `kernel-dtb` partition is the tree you flashed, not necessarily the tree the kernel boots with. On the AGX Orin dev kit, UEFI's plugin manager applies the overlays named in `BOOTCONTROL_OVERLAYS` and then those in `PLUGIN_MANAGER_OVERLAYS` to the tree it loads from that partition, on every boot. In the offline replay a later overlay won on a node that both touched, and no build or flash step reports it when an overlay changes a property you set.

The default `PLUGIN_MANAGER_OVERLAYS` list for the AGX Orin begins with NVIDIA's devkit `tegra234-p3737-0000+p3701-0000-dynamic.dtbo`. Its six `fragment-camera*` fragments carry no `ids` list, so nothing restricts them to a particular board. The four board-revision fragments in the same file do carry one. A project that replaces the kernel device tree for a carrier board can therefore find camera properties it set changed at boot, with no error.

On an AGX Orin dev kit (module `p3701-0005`) running the Avocado OS 2026.79 BSP (L4T 39.2.1), a flashed device tree with a camera carrier merged in by the project's own build step, not by the overlay hook above, read back differently from the live tree:

| Property                                 | DTB read from `kernel-dtb`    | Live (`/sys/firmware/fdt`)                       |
| ---------------------------------------- | ----------------------------- | ------------------------------------------------ |
| `/tegra-capture-vi` `num-channels`       | `52`                          | `2`                                              |
| `/bus@0/i2c@3180000/tca9546@70` `status` | `okay`                        | `disabled`                                       |
| Nodes under `/bus@0/i2c@3180000`         | `tca9546@70`, `prod-settings` | also `tca9548@70`, `tca9548@77` and `tca6408@21` |

The count of `bus-width = <4>` properties also differed (3 in the flashed tree, 9 live). Replaying `BOOTCONTROL_OVERLAYS` and the first three entries of `PLUGIN_MANAGER_OVERLAYS` (the dynamic, carveouts and OP-TEE overlays) onto the flashed device tree with `fdtoverlay` reproduces each of these changes.

Leave the four `tegra234-p3737-camera-*` overlays at the end of the list out of such a replay. Each carries a `board_config` `ids` list that did not match the board's `/chosen/ids`, and the live tree shows none of their changes: `num-channels` stays `2` and the mux stays disabled. `fdtoverlay` ignores `ids` and applies them anyway, which ends at `num-channels` `1` with the mux enabled.

#### See the lists

The two lists are the `BOOTCONTROL_OVERLAYS=` and `PLUGIN_MANAGER_OVERLAYS=` lines in the `flashvars` file of the BSP's `tegraflash-bsp` directory in the provisioning bundle. Overlays apply in that order, bootcontrol list first.

#### Control the list

Two controls exist today, and the BSP's `stone-provision-tegraflash.sh` honours both:

- `CARRIER_FV_PLUGIN_MANAGER_OVERLAYS="a.dtbo,b.dtbo"` in the carrier's `carrier.env` rewrites the `PLUGIN_MANAGER_OVERLAYS=` line in `flashvars`. Use the comma-separated form the existing line uses. The script prints a warning and skips the rewrite when the line does not exist.
- A `.dtbo` with the same name in the carrier slot replaces that overlay in the build directory, the same filename shadowing that replaces the base DTB.

When you build the BSP yourself, `TEGRA_PLUGIN_MANAGER_OVERLAYS` in a machine configuration sets the same list. meta-avocado's `avocado-icam-540.conf` sets it to `tegra234-carveouts.dtbo tegra-optee.dtbo` to drop the dynamic overlay while keeping the non-camera overlays.

#### Confirm on the board

Copy the live tree off the board and read it next to the DTB you staged:

```bash
# on the board
cp /sys/firmware/fdt /tmp/live-fdt.dtb
# on the host, once for each file
fdtget -t u live-fdt.dtb /tegra-capture-vi num-channels
fdtget -t u staged.dtb /tegra-capture-vi num-channels
```

A property that differs between the two was changed after you flashed.

:::note What is established

This behaviour was measured on one AGX Orin dev kit with one BSP release, by reading the device tree back from the `kernel-dtb` partition and from `/sys/firmware/fdt` and by replaying the lists offline. UEFI's source was not read, and other boards and BSP releases were not checked.

:::

### Overlays on a carrier that supplies its own device tree {#jetson-carrier-merge}

**This section applies to release 2026 builds that include the delivery hook.** On `release: 2024` the hook refuses both carrier shapes below (`refuse_carrier_dtb_override` in the `scarthgap` hook), so a 2024 project with a carrier device tree gets a build error and no merge. The 2026 feeds listed at the top of this page do not carry the hook yet, so this workflow is not available from them until a feed that includes it is published.

A carrier extension can ship its own device tree in the carrier slot (the `carrier-bsp/` directory the extension contributes). The flash then writes the carrier's tree, not the stock BSP's, so the hook merges your overlays into the tree the carrier selects. There are two shapes:

- **Shape A:** the carrier slot ships a file named like the base DTB and does not redirect. The hook merges into the carrier's copy and publishes the result under the base name.
- **Shape B:** `carrier.env` in the carrier slot sets `CARRIER_ENV_DTBFILE` to another tree. The hook merges into that tree and publishes the result under that name. The tree is looked up in the carrier slot first and in the stock BSP second.

A carrier slot with only unrelated files, or no carrier at all, merges into the stock base tree as described above.

The hook refuses three carrier setups rather than guess, because a wrong guess merges into a tree the flash never writes. Each fails the build with the prefix `[ERROR] device-tree-overlay-deliver (tegra):` and nothing is merged:

- The slot ships the base DTB and also sets `CARRIER_ENV_DTBFILE` to a different tree. The message ends `two different trees are selected, so there is no safe tree to merge into. Keep either the file or the redirect`. Keep one of the two.
- `CARRIER_ENV_DTBFILE` names a tree that exists neither in the carrier slot nor in the stock BSP. The message ends `the tree the flash writes cannot be found, so nothing is merged`.
- `CARRIER_ENV_DTBFILE` is not a plain file name: empty, containing `/`, or `.` or `..`. The message ends `the tree the flash writes cannot be identified, so nothing is merged`.

When a carrier slot decided the tree, the build log line names it:

```text
device-tree-overlay-deliver: delivered 2 overlay(s) merged into <name> from carrier slot <dir> for <platform>: <overlay names>
```

Without a carrier slot the line has no `from carrier slot` part. The directory in that line is the carrier slot that selected the tree, not necessarily the directory the hook read it from. In shape B the hook falls back to the stock BSP when the redirected tree is absent from the slot, and the line still names the slot. When a merged overlay does not show up on the board, check the slot directory for the file the carrier selected, and if it is not there, look for it in the stock BSP.

## Unsupported targets

Declaring an overlay on a target whose BSP ships no delivery hook is a **hard error**, not a silent skip:

```text
[ERROR] this target provides no delivery hook for the boot settings this project declares (dt_overlay).
        Expected an executable at .../usr/libexec/avocado/device-tree-overlay-deliver (installed by the BSP layer).
```

The kinds in parentheses are what the project declares: `dt_overlay` (an overlay with a `src`), `dt_overlay_stock` (an overlay without one) and `boot_config`. A BSP that ships a hook may also ship `usr/libexec/avocado/boot-settings.json` listing the kinds it delivers; when it does, a project declaring a kind the board does not list fails at the start of the build with `this target cannot deliver: <kinds>`, naming the kinds it supports.

The same applies one level deeper: if the hook runs but does not claim an overlay, or leaves `boot_config` lines unclaimed, the build fails naming them. A declared overlay either reaches the boot medium or fails the build - it never quietly disappears into an image that looks fine.

## Troubleshooting

| Symptom                                                              | Cause                                                                    | Fix                                                                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `source is not a device-tree overlay (missing '/plugin/;')`          | Source is a full device tree                                             | Add `/plugin/;` after `/dts-v1/;`                                                                        |
| `device-tree overlay name '<n>' is not a valid basename`             | `name` has a `/`, whitespace, or is `.`/`..`                             | Use a plain basename; it becomes a filename and a boot-loader argument                                   |
| `device-tree overlay name '<n>' is declared by both '<a>' and '<b>'` | Two extensions on one runtime used the same name                         | Rename one; names are runtime-global                                                                     |
| `this target provides no delivery hook`                              | Target's BSP has no hook (see the support matrix)                        | Remove the declaration for that target, or add a hook to the BSP layer                                   |
| `this target cannot deliver: <kinds>`                                | The board's `boot-settings.json` does not list a kind the project uses   | Remove that setting for this target (a `target-<name>:` override), or use a board that delivers it       |
| `boot_config lines staged but not delivered by the BSP hook`         | The hook does not support `boot_config`                                  | Keep `boot_config` off this target with a `target-<name>:` override                                      |
| `device-tree overlays staged but not delivered by the BSP hook`      | Hook ran but did not claim the overlay                                   | A BSP bug - report it with the build log; the build correctly refused to ship a silently-dropped overlay |
| `no dt-bindings under <dir>`                                         | Source `#include`s kernel headers, `kernel-devsrc` missing or incomplete | Confirm the SDK was provisioned for a project declaring overlays; a no-`#include` overlay needs neither  |
| `fdtoverlay failed to merge` (Jetson)                                | Overlay targets a label or path absent from the base DTB                 | Check the target resolves in that board's base tree; prefer `target-path` when unsure                    |
| `File 'u-boot.bin' not found in any input directory for FAT image`   | Runtime does not declare `avocado-runtime`                               | Add `packages: avocado-runtime: '*'` to the runtime                                                      |
| Build fully green, node absent from `/proc/device-tree`              | Overlay was delivered but not applied at boot                            | Run the negative control and report it                                                                   |

## What's next

- [Custom kernel](/developer-reference/custom-kernel) - bring your own kernel tree, including the vendor trees that ship board device trees
- [Provisioning](/developer-reference/provisioning) - writing a built image to a board
- [Hardware-in-the-loop development](/developer-reference/hardware-in-the-loop) - iterating against a live device
