---
sidebar_position: 4
title: 'Sideloading'
copy_markdown: true
description: 'Deploy updates from your desktop straight to a Raspberry Pi 4 with Avocado OS sideloading, for fast testing without cloud infrastructure.'
---

This guide provides a comprehensive step-by-step walkthrough for deploying firmware updates directly from your desktop to a Raspberry Pi 4 using Avocado OS's powerful sideloading capabilities. By leveraging Avocado OS sideloading, you can rapidly test and deploy firmware iterations to physical hardware without requiring a full cloud infrastructure setup, making it ideal for development environments, proof-of-concepts, and situations where direct device access is preferred. This approach streamlines the development workflow by allowing you to push updates directly from your workstation to your Raspberry Pi 4 while maintaining the security and reliability features built into the Avocado OS update system.

In this guide, you will use the Avocado CLI to build a custom Avocado OS image and provision it directly to your device. We'll walk through initializing a project, installing dependencies, building the image, flashing the system to an SD card, and then demonstrate how to use sideloading for rapid development iterations on your Raspberry Pi 4.

## Prerequisites

Before starting this guide, ensure you have:

- A Raspberry Pi 4 device
- A microSD card (16GB or larger recommended)
- A microSD card reader/writer or USB adapter for SD cards
- A Mac (macOS 10.12+) or Linux (Ubuntu 22.04+, Fedora 39+) development machine

:::info
This guide is intended to be run on a Mac (macOS 10.12+) or Linux (Ubuntu 22.04+, Fedora 39+) development machine. Running these commands on Windows is not currently supported.
:::

:::warning Linux Required for SD Card Writing
The SD card writing process **must** be performed on a Linux host machine. Docker does not allow USB passthrough, so if you're running on macOS or another non-Linux system, you'll need access to a Linux VM or physical Linux machine for the SD card flashing step. All other steps (project initialization, building, etc.) can be performed on your primary development machine.
:::

## Get the Avocado CLI

To get started with device provisioning, we will first need the [Avocado CLI](https://github.com/avocado-linux/avocado-cli). Grab the latest release for your development architecture from the [Github releases page](https://github.com/avocado-linux/avocado-cli/releases).

#### Command

```bash
avocado
```

#### Output

```text
Avocado CLI - A command line interface for Avocado

Usage: avocado [OPTIONS] <COMMAND>

Commands:
  sdk           SDK related commands
  ext           Extension related commands
  rootfs        Rootfs sysroot and image commands
  initramfs     Initramfs sysroot and image commands
  kernel        Kernel image commands
  sbom          Emit an SPDX 3.0 SBOM of the packages installed in this project
  init          Initialize a new avocado project
  runtime       Runtime management commands
  hitl          Hardware-in-the-loop testing commands

... snip ...

  build         Build all components (SDK compile, extensions, and runtime images)
  fetch         Fetch and refresh repository metadata for sysroots
  provision     Provision a runtime (shortcut for 'runtime provision')
  deploy        Deploy a runtime to a device (shortcut for 'runtime deploy')

... snip ...

  -h, --help                 Print help
  -V, --version              Print version

```

## Initialize a project

Create a new project for the Raspberry Pi 4. `avocado init` writes an `avocado.yaml` with `default_target: "raspberrypi4"`, so later commands need no `--target`:

#### Command

```bash
avocado init --target raspberrypi4 raspberrypi4
cd raspberrypi4
```

:::info
Run all subsequent commands in this guide from the project directory — the directory that contains `avocado.yaml`.
:::

## Pre-configured setup

The generated `avocado.yaml` is ready for development as-is. Its `dev` permissions profile gives root an empty password, and the `dev` runtime includes `avocado-ext-sshd-dev`, the SSH server that `avocado deploy` connects through, so no additional credential setup is required.

## Install dependencies

The `avocado install` command pulls the SDK container and installs dependencies for the SDK, all declared extensions, and your runtime(s). It never prompts; `--force` (`-f`) clears and re-seeds every extension's sysroot, discarding its built content, so leave it off for normal iteration.

#### Command

```bash
avocado install
```

#### Output

```text
[INFO] Using target: raspberrypi4 (from config file (default_target))
[INFO] Starting comprehensive install process...
[INFO] Step 1/3: Installing SDK dependencies
[INFO] Using target: raspberrypi4 (from config file (default_target))
[INFO] Installing SDK dependencies.
[INFO] Initializing Avocado SDK.
Avocado SDK                                                          1.9 kB/s | 1.9 kB     00:00
Dependencies resolved.
==============================================================================================================================
| Package                               Architecture                  Version                 Repository                  Size
==============================================================================================================================
Installing:
 avocado-sdk-raspberrypi4               all_avocadosdk                1.0-r0                  avocado-sdk                7.9 k

... snip ...

Installed:
  avocado-runtime-1.0-r0.avocado_raspberrypi4

Complete!
[SUCCESS] Successfully installed packages for runtime 'dev'
[SUCCESS] Successfully installed dependencies for 1 runtime(s)
[SUCCESS] All components installed successfully!
```

## Build all components

The `avocado build` command compiles any required SDK code for extensions, builds extension images, and produces the runtime image(s) as defined in your avocado config. This process creates the complete Avocado OS image optimized for the Raspberry Pi 4.

#### Command

```bash
avocado build
```

#### Output

```text
[INFO] Using target: raspberrypi4 (from config file (default_target))
[INFO] Starting comprehensive build process...
[INFO] Step 1/4: Analyzing dependencies and compiling SDK code
[INFO] No SDK compilation needed.
[INFO] Step 2/4: Building extensions
[INFO] Building sysext extension 'app'.

... snip ...

[SUCCESS] Created.
[SUCCESS] Successfully ran SDK lifecycle hook 'avocado-build' for target 'raspberrypi4'.
[SUCCESS] Successfully built runtime 'dev'
[SUCCESS] All components built successfully!
```

## Provision the Raspberry Pi 4

The `avocado provision` command prepares the specified runtime by transforming the build output and creating the final artifacts for deployment. For Raspberry Pi 4, this creates an SD card image that can be flashed to your microSD card.

#### Command

```bash
avocado provision dev
```

#### Output

```text
[INFO] Provisioning runtime 'dev'

... snip ...

[SUCCESS] Provision script completed successfully.
[SUCCESS] Provision completed.
[SUCCESS] Successfully ran SDK lifecycle hook 'avocado-provision' for target 'raspberrypi4'.
[SUCCESS] Successfully provisioned runtime 'dev'
```

The provisioning process creates the necessary artifacts for flashing to your Raspberry Pi 4's SD card. The generated image includes your configured user credentials, extensions, and all the components needed to boot Avocado OS on your device.

## SD card provisioning configuration

The Raspberry Pi 4 BSP ships an `sd` provisioning profile, and the `sdk.container_args` that `avocado init` writes (`--privileged`, `-v /dev:/dev`) give it the access it needs to write to SD cards. No additional configuration is required.

## Write to SD card

Now we're ready to write the Avocado OS image to your SD card. This process is interactive and requires you to insert the SD card at the right moment.

:::warning Important
Make sure your SD card is **NOT** inserted before running the provisioning command. The tool needs to detect the SD card insertion to identify the correct device.

**CLI UX Note**: If the command appears to be stuck or waiting, press **Enter** to proceed with SD card detection. If it seems to be waiting again after detection, press **"y"** to continue with the write operation.
:::

#### Command

```bash
avocado provision --profile sd dev
```

#### Interactive process

The provisioning process will guide you through the SD card writing:

1. **Initial Setup**: The tool prepares the image and waits for SD card detection
2. **Insert SD Card**: When prompted, insert your SD card - it will be automatically detected
3. **Confirmation**: You'll need to confirm the write operation by typing `y`. Answering no, or running without a terminal, fails the provision; `--force` does not skip this confirmation.

#### Output

```text
[INFO] Provisioning runtime 'dev'
[INFO] Running SDK lifecycle hook 'avocado-provision' for 'dev'.
[INFO] Running stone provision.
  Input directory:  /opt/_avocado/raspberrypi4/output/runtimes/dev/stone
[INFO] Provisioning storage device 'rootdisk'.
[INFO] Building image 'uboot_env' in device 'rootdisk'.
[INFO] Building image 'boot' in device 'rootdisk'.
[INFO] Building FAT image 'boot' -> 'boot.img'.
[SUCCESS] Built FAT image 'boot.img'.
[INFO] Building image 'rootfs' in device 'rootdisk'.
[INFO] Building image 'var' in device 'rootdisk'.
[INFO] Building storage device 'rootdisk' with fwup template 'rootdisk.conf'.
[SUCCESS] Created firmware package using configuration:
  package: '/opt/_avocado/raspberrypi4/output/runtimes/dev/stone/_build/avocado-raspberrypi4-rootdisk.zip'
  configuration: '/opt/_avocado/raspberrypi4/output/runtimes/dev/stone/rootdisk.conf'
[INFO] Executing provision script '/opt/_avocado/raspberrypi4/output/runtimes/dev/stone/stone-provision-sd.sh'.
==========================================
Avocado SD Card Provisioning Tool
==========================================

This tool will write the Avocado system image to an SD card.
Make sure you have an SD card ready for programming.

Recording existing block devices...
Existing devices: none

Waiting for new mass storage device to be detected...
.
Found new mass storage device: /dev/sdb
Waiting for block device to be ready for access...

Block device exists and is readable, proceeding...
SD card successfully detected:
  Device: /dev/sdb
  Size: 29 GiB (32010928128 bytes)
  Vendor: Mass
  Model: Storage Device

WARNING: This will completely overwrite the device /dev/sdb!
All existing data on this 29 GiB SD card will be lost.

Are you sure you want to continue? (y/N): y
User confirmed. Proceeding with firmware write...
Writing system image to SD card...
100% [====================================] 95.44 MB in / 286.33 MB out
Success!
Elapsed time: 1 min 16 s
System image successfully written to SD card!
You can now safely remove the SD card and use it to boot your device.
[SUCCESS] Provision script 'stone-provision-sd.sh' completed successfully.
[SUCCESS] Provision completed.
[SUCCESS] Successfully ran SDK lifecycle hook 'avocado-provision' for target 'raspberrypi4'.
[SUCCESS] Successfully provisioned runtime 'dev'
```

## Boot your Raspberry Pi 4

Once the SD card writing is complete:

1. **Safely remove** the SD card from your computer
2. **Insert the SD card** into your Raspberry Pi 4
3. **Connect power** to boot the device
4. **Log in** using the `root` account with an empty password (the `dev` permissions profile)

Your Raspberry Pi 4 is now running Avocado OS and ready for development and sideloading workflows!

## Sideloading: Network-Based Updates

Now that your Raspberry Pi 4 is running Avocado OS, you can use sideloading to deploy updates over the network without reflashing the SD card. This enables rapid development iterations by allowing you to modify your project, rebuild components, and deploy changes directly to your running device.

### Network connectivity requirements

Your Raspberry Pi 4 and development workstation must be connected to the same local area network (LAN) and able to communicate with each other.

#### Verify network connectivity

First, determine how to connect to your device. The device uses the hostname `avocado-raspberrypi4` by default, but depending on your network setup, you may need to use the IP address instead.

**Option 1: Using mDNS hostname (if supported by your network)**

```bash
ssh root@avocado-raspberrypi4
```

**Option 2: Using IP address**

If the hostname doesn't resolve, find your device's IP address by checking your router's admin panel or using network scanning tools, then connect using the IP:

```bash
ssh root@192.168.0.103
```

**Option 3: Adding to /etc/hosts**

Alternatively, you can add an entry to your `/etc/hosts` file to map the hostname to the IP address:

```bash
echo "192.168.0.103 avocado-raspberrypi4" | sudo tee -a /etc/hosts
```

#### SSH configuration for development

During development with frequent reflashing and updates, SSH host key checking may cause conflicts. Use this command to bypass host key verification:

```bash
ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null root@avocado-raspberrypi4
```

Or with an IP address:

```bash
ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null root@192.168.0.103
```

### Making project changes

Let's demonstrate sideloading by adding a new package to our system. We'll add the `tcpdump` network analysis tool to show how dependency changes can be deployed without reflashing.

#### Verify current state

First, SSH into your device and verify that `tcpdump` is not currently available:

```bash
ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null root@avocado-raspberrypi4
tcpdump --version
```

You should see an error indicating the command is not found.

#### Add new dependency

In your project directory on your development workstation, edit the `avocado.yaml` file to add `tcpdump` to the application dependencies.

Under `extensions.app`, uncomment `packages:` and add a `tcpdump` line:

```yaml title="avocado.yaml"
... snip ...

extensions:
  app:
    packages:
      # highlight-added-start
      tcpdump: '*'
      # highlight-added-end

... snip ...
```

#### Rebuild and provision

After making the dependency change, rebuild the components with the new package included:

##### Install dependencies

```bash
avocado install
```

##### Build components

```bash
avocado build
```

##### Provision runtime

```bash
avocado provision dev
```

### Deploy via sideloading

Now deploy the updated system to your device using the `avocado deploy` command:

```bash
avocado deploy dev -d 192.168.0.103
```

Replace `192.168.0.103` with your device's IP address or use the hostname if mDNS resolution is working:

```bash
avocado deploy dev -d avocado-raspberrypi4
```

##### Deployment process

The sideloading process will:

1. **Collect artifact hashes** from the build output and generate signed TUF metadata
2. **Start a local HTTP server** to serve the update repository
3. **SSH into the device** and run `avocadoctl runtime add` pointing at the hosted repository, causing the device to pull and apply the updated images

##### What the device checks

The device verifies the update the same way as any other `avocadoctl runtime add` from a URL:

- It checks the `timestamp`, `snapshot` and `targets` signatures against the trust anchor in `/var/lib/avocado/metadata/root.json` before it downloads anything, and refuses the update when that file is missing.
- It checks each downloaded file against the SHA-256 and length in the signed metadata. If `stream_os_to_partition` is enabled in the `avocadoctl` configuration (it is off by default), the OS bundle skips this check and is verified only against the hashes in its own unsigned `bundle.json`.
- It does not check metadata expiry and does not compare metadata versions with earlier ones, so a validly signed older runtime is accepted.

See [Atomic Update Architecture](/avocado-os/security/update-architecture#what-is-verified) for the full list.

### Verify the update

After the update completes, SSH back into the device and verify that `tcpdump` is now available:

```bash
ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null root@avocado-raspberrypi4
tcpdump --version
```

You should now see the `tcpdump` version information, confirming that the package was successfully added to your system through sideloading!

### Development workflow

This sideloading workflow enables rapid iteration during development:

1. **Make changes** to your `avocado.yaml` configuration
2. **Rebuild** with `avocado install && avocado build && avocado provision dev`
3. **Deploy** with `avocado deploy dev -d <device-address>`
4. **Test** your changes on the live device
5. **Repeat** as needed

This approach is significantly faster than reflashing SD cards and allows you to iterate quickly while developing and testing your embedded Linux applications.

## What a deploy changes {#what-deploy-changes}

This section describes avocado-cli 1.2.0. The table says what each way of getting a build onto a device writes, so you can tell whether a change needs a deploy, an OS update or a provision.

| Change delivered by      | Extension images and runtime manifest | Root filesystem                                                                    | Kernel                                                                | Kernel device tree (Jetson)                                                                                                                                  | QSPI bootloader (Jetson) | Runtime `var_files`  | Other `/var` data              |
| ------------------------ | ------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | -------------------- | ------------------------------ |
| `avocado deploy`         | Added                                 | Only when the runtime carries a changed OS bundle, as in the next row              | Only when the runtime carries a changed OS bundle, as in the next row | Only when the runtime carries a changed OS bundle that includes the `dtb` artifact, as in the next row                                                       | No                       | No, the copy is kept | Not touched                    |
| OS update (an OS bundle) | Delivered with the runtime            | Written to the inactive slot (`APP` or `APP_b` on AGX Orin), active after a reboot | Written to the inactive slot (`A_kernel` or `B_kernel` on AGX Orin)   | Orin Nano and AGX Orin builds with the `dtb` artifact: written to the inactive `A_kernel-dtb` or `B_kernel-dtb` slot (not yet verified on an AGX Orin board) | No                       | No                   | Not touched                    |
| `avocado provision`      | Written with the image                | Written                                                                            | Written                                                               | Written                                                                                                                                                      | Rewritten                | Written              | Erased when the profile writes |

The `avocado provision` row describes a provisioning profile that writes the device, such as the `sd` profile on Raspberry Pi 4 or the Jetson flashing profile. Profiles are target-specific. A profile that only produces an image, such as `avocado provision dev` on Raspberry Pi 4 (see [Provision the Raspberry Pi 4](#provision-the-raspberry-pi-4)), changes nothing on a device until you write that image. The existing `/var` is erased only when the profile writes the medium.

`avocado deploy` runs `avocadoctl runtime add` on the device against a TUF repository the CLI hosts. The runtime manifest names an OS bundle. When the build produced a new OS bundle, the device fetched it during the deploy. When the OS bundle was unchanged, the device fetched only the metadata, the manifest and the new extension images, and a new extension on a running qemux86-64 VM was added and merged without a reboot.

On Jetson Orin Nano and AGX Orin, the stone manifests on the `jetson-dtc-overlay-delivery-wrynose` branch of meta-avocado add a `dtb` entry to `update.os_artifacts`, which writes the `kernel_dtb_ota` image (`kernel-dtb-ota.dtb`) to `A_kernel-dtb` or `B_kernel-dtb`, the inactive slot. The AGX Orin `os_artifacts` are then `rootfs` (`APP`, `APP_b`), `boot` (`A_kernel`, `B_kernel`) and `dtb` (`A_kernel-dtb`, `B_kernel-dtb`). An OS update on such a build therefore delivers a kernel device tree change. This is not yet verified on an AGX Orin board: which slot the update selects, whether UEFI boots the active slot's `kernel-dtb`, and what happens after a bad tree are untested. These manifests do not support fused boards. The QSPI bootloader, the boot overlay lists and the `CARRIER_FV_*` knobs stay flash-time, and the Jetson provision asks for confirmation because it rewrites the QSPI firmware and erases the selected medium. See [Device tree overlays](/developer-reference/device-tree-overlays) for the overlay case.

Runtime `var_files` are copied into the `/var` image when you run `avocado build` and reach a device only through `avocado provision`. To check, a build was provisioned with `var_files` source `seed/seed.txt` holding `seed-v2`, and the device copy at `/var/lib/seed/seed.txt` had SHA-256 `74445933dd43`. After the source file was changed to `seed-v3` (SHA-256 `ca2490ff0fd3`), `avocado build` and `avocado deploy dev` both exited 0 and reported "Runtime added successfully". The device copy still had `74445933dd43`, and it still did after a reboot.

The reboot step of an OS update was not exercised for this guide. On the qemux86-64 test VM the deploy of a changed OS bundle stopped at slot activation because the image has no `efibootmgr`, and the device stayed on its first root filesystem slot.

### How a deploy is signed and verified {#deploy-signing-and-rollback}

This subsection comes from reading the avocado-cli 1.2.0 source. It was not run on a device. The checks the device makes are the ones listed under [What the device checks](#what-the-device-checks).

**Which key signs.** Without `--connect-sign`, `avocado deploy` signs the TUF metadata on your machine. The key is the one the runtime's `signing.key` names. When the runtime names none, the CLI uses `dev-signing-key`, which it creates in your signing key registry on first use. The runtime's delegated targets are signed with `signing.content_key`, or with the signing key when no content key is set. TUF signing accepts only file keys.

**How `root.json` reaches the device.** `avocado build` writes `root.json`, and a `1.root.json` copy, into the runtime's `/var` staging under `lib/avocado/metadata`. `avocado provision` builds the `/var` image from that staging, so the device gets its trust anchor at `/var/lib/avocado/metadata/root.json` when you provision it. The repository a deploy serves also carries a copy of the build's `root.json`, but the check under What the device checks uses the file in `/var`. What `avocado build` writes depends on the project:

| Project                                         | `root.json` written by `avocado build`                                                                                                                      |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No `connect.org`                                | The signing key, or a generated `dev-signing-key`, trusted for the root, targets, snapshot and timestamp roles.                                             |
| Connect project with a signing key              | The signing key for the root role and the Connect `server_key` for the targets, snapshot and timestamp roles. The build stops when `server_key` is missing. |
| Connect project without a signing key (Level 0) | None. The build removes one left by an earlier build, and the CLI says the device gets its `root.json` from Connect when it is claimed.                     |

When `server_key` is the signing key's own public key, one key holds every role and a local deploy verifies.

**`--connect-sign`.** The CLI sends the artifact hashes to Connect's `sign-for-deploy` endpoint and writes the metadata Connect returns instead of signing locally. It needs a saved Connect login (`avocado login`; `AVOCADO_CONNECT_TOKEN` alone is not read for signing), `connect.org`, and a local signing key, because a build without one has no `root.json` and the deploy stops during hash collection. The help text says to use it for a device that has received a Connect OTA update. For the Connect side, see [Signing and trust](/developer-reference/avocado-connect-api/signing-trust) and [Code signing](/avocado-connect/code-signing).

**A local deploy to a Connect device.** When `server_key` differs from the signing key, the CLI warns at build time that the device rejects a plain local deploy, and at deploy time that it may. That is the CLI's own statement. Whether a device rejects such a deploy was not tested.

**What the CLI checks.** Before it signs, the deploy stops when the build has no `root.json`, and when an extension has `image.verity: true`, because a deploy does not publish dm-verity hash trees. Provision instead. It then runs `avocadoctl runtime add --url http://<host>:<port>` over SSH with host key checking off. The CLI does not read the device's trust anchor, so signatures are verified only on the device.

For what happens when a new OS slot fails its post-boot check, see [Rollback](/avocado-os/security/update-architecture#rollback).
