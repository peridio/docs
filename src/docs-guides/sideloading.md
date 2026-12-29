---
sidebar_position: 4
title: 'Sideloading'
copy_markdown: true
description: 'Deploy a new build from your machine to a running Avocado OS device over your local network, with or without Avocado Connect.'
---

Sideloading (a local deploy with `avocado deploy`) sends a new build from your machine to a running device over your local network. You do not write the storage media again, so you can test each change in seconds.

:::info This guide assumes a provisioned device
Your device must already run Avocado OS. If it does not, provision it first. See [Get Started](/learn/get-started) and [Provisioning](/developer-reference/provisioning).
:::

## Requirements

- You use the latest version of the Avocado CLI.
- Your machine and the device are on the same local network.
- The runtime that you deploy includes `avocado-ext-sshd-dev`. The `dev` runtime that `avocado init` creates includes it.
- You can log in to the device as `root` over SSH.

## Find the device

Get the IP address of the device. If you have a console on the device (serial or a screen and keyboard), run `ip addr` and find the `inet` address. You can also get it from the list of connected devices on your router. Then make sure that you can log in:

```bash
ssh root@<device-ip>
```

:::tip
After you provision a device again, its SSH host key changes and `ssh` refuses to connect. To remove the old key, run `ssh-keygen -R <device-ip>`.
:::

## Deploy to a device that Connect has not claimed {#deploy-unclaimed}

Use these steps if your project has no `connect` block and the device is not in Avocado Connect. If your device is claimed and shows in Connect, see [Deploy to a device that Connect has claimed](#connect-claimed-devices).

1. Change your project. For example, add `tcpdump` to the `app` extension in `avocado.yaml`:

   ```yaml title="avocado.yaml"
   extensions:
     app:
       packages:
         # highlight-added-start
         tcpdump: '*'
         # highlight-added-end
   ```

2. Install the dependencies and build:

   ```bash
   avocado install
   avocado build
   ```

3. Deploy the runtime to the device:

   ```bash
   avocado deploy dev -d <device-ip>
   ```

4. Log in to the device and make sure that the change is there:

   ```bash
   ssh root@<device-ip>
   tcpdump --version
   ```

To make more changes, do steps 1 to 4 again. You do not need to run `avocado provision` again.

:::note
If you ran `avocado connect init`, but the device is not claimed yet, a plain `avocado deploy` stops with `No root.json found`. Wait until the device is claimed and shows in Connect. If you provisioned the device before you ran `avocado connect init`, provision it again so that Connect can claim it. Then use [Deploy to a device that Connect has claimed](#connect-claimed-devices).
:::

## Deploy to a device that Connect has claimed {#connect-claimed-devices}

A device that Avocado Connect has claimed trusts the Connect server key. It rejects an update that is signed only with a key on your machine.

With `--connect-sign`, the CLI sends only the file hashes to Connect. Connect signs the metadata with the server key of your organization and sends it back. Then the deploy continues over your local network. The CLI does not upload a runtime to Connect, and it does not create a Connect deployment.

### Before you start

- The device is provisioned, it is claimed and shows in Connect, and it is on your local network.
- Your Connect account is a member of the organization that owns the device. The admin role is not necessary.

### Step 1: Log in to Connect

```bash
avocado login
```

### Step 2: Make sure that avocado.yaml has a `connect` block

`avocado connect init` writes this block. All three fields must be there:

```yaml title="avocado.yaml"
connect:
  org: <org-uuid>
  project: <project-uuid>
  server_key: <server-public-key-hex>
```

If `server_key` is missing, run `avocado connect server-key`. Copy the `Public key` value into the block.

### Step 3: Create a local signing key

```bash
avocado signing-keys create dev-deploy
avocado signing-keys list
```

The deploy stops if the build output has no trust file (`root.json`). The build writes this file only when the runtime has a signing key. Connect still signs the update. The device keeps the trust file that it got from Connect, so you do not provision it again.

### Step 4: Add the key to the runtime

No CLI command writes this field at this time. Edit `avocado.yaml`:

```yaml title="avocado.yaml"
runtimes:
  dev:
    # highlight-added-start
    signing:
      key: dev-deploy
    # highlight-added-end
```

### Step 5: Change your project and build

Make your change. For example, add `tcpdump` to the `app` extension, as in [step 1 of the unclaimed flow](#deploy-unclaimed). Step 7 uses this change to show that the device installed the new build. Then install the dependencies and build:

```bash
avocado install
avocado build
```

Look for this line in the output:

```text
Generating root.json with Connect server key trust (keyid: ...)
```

The build also shows a warning that a plain `avocado deploy` is rejected, and that you must use `--connect-sign`. This warning is expected.

### Step 6: Deploy with Connect signing

```bash
avocado deploy dev -d <device-ip> --connect-sign
```

The output shows this line:

```text
Phase 2: Signing TUF metadata via Connect...
```

### Step 7: Make sure that the change is there

```bash
ssh root@<device-ip>
tcpdump --version
```

:::caution Do not run `promote-root` for a deploy
In Avocado CLI 1.2.0 and earlier, some error messages and the `--connect-sign` help text tell you to run `avocado connect trust promote-root --key <KEY>`. A Connect-signed deploy does not need it, and `promote-root` does not write `connect.server_key`.

`promote-root` moves your organization to security Level 2. The root signing role then goes to a key on your machine. You cannot undo this change. Run it only if your organization decided to manage its own root key. See [Code Signing](/avocado-connect/code-signing#trust-levels).
:::

## How a deploy works

`avocado deploy` signs the update metadata (TUF) with a key on your machine, or gets the signatures from Connect with `--connect-sign`. Then the CLI starts an HTTP server on your machine and connects to the device over SSH. On the device, it runs `avocadoctl runtime add`. The device downloads the update from your machine and verifies the signatures before it installs it.

The device uses the same update code (`avocadoctl`) for a local deploy and for an update from Avocado Connect. Only the server and, without `--connect-sign`, the signing key are different.

If the runtime has no `signing.key`, the CLI creates `dev-signing-key` on your machine the first time and uses it. The device accepts only updates signed with the key from the build that provisioned it. Deploy from the machine that made that build, or provision the device again.

For the full list of device checks, see [Atomic Update Architecture](/avocado-os/security/update-architecture#what-is-verified).

### What a deploy changes {#what-deploy-changes}

A deploy, an OS update and a provision write different parts of the device:

| Change delivered by                                  | Extension images and runtime manifest | Root filesystem and kernel                                                          | Runtime `var_files` | Other `/var` data |
| ---------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------- | ------------------- | ----------------- |
| `avocado deploy`                                     | Added                                 | Only when the runtime includes a changed OS bundle                                  | Not changed         | Not touched       |
| OS update (an OS bundle)                             | Delivered with the runtime            | Written to the inactive slot, active after a reboot (you trigger it under `manual`) | Not changed         | Not touched       |
| `avocado provision` with a profile that writes media | Written                               | Written                                                                             | Written             | Erased            |

Runtime `var_files` get to a device only through `avocado provision`. See [Seeding the var partition](/developer-reference/seeding-var).

## Troubleshooting

| Error or symptom                                                                                           | Cause                                                                                                                   | Fix                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `the SSH connection to ... failed or was lost (ssh exit code 255)`                                         | The device is not reachable over SSH, or it changed its IP address during the update.                                   | Make sure that `ssh root@<device-ip>` works. If the update started, run `avocadoctl status` on the device.                                                   |
| `repo server did not become reachable on port ...`                                                         | The HTTP server of the deploy did not start in the SDK container.                                                       | Stop a deploy container that is left from an earlier run. Then deploy again with `--verbose`.                                                                |
| `Device update failed with exit code ...`                                                                  | The update command on the device failed. The output before this line tells you why.                                     | Read the device output before this line. For example, if the device cannot download the update, a firewall on your machine can block the port of the deploy. |
| `Could not determine host IP address`, or `could not determine a LAN IP the device can reach this host on` | The CLI cannot find the IP address of your machine that the device can reach.                                           | Set `AVOCADO_DEPLOY_REPO_HOST` to that IP address, then deploy again.                                                                                        |
| `No root.json found at .../metadata/root.json`                                                             | The project has a `connect` block, and the runtime has no `signing.key`, or you did not build again after you added it. | Do steps 3 to 5 of [Deploy to a device that Connect has claimed](#connect-claimed-devices).                                                                  |
| `Signing key is configured but connect.server_key is missing`                                              | `connect.server_key` is not in `avocado.yaml`.                                                                          | Do step 2. Do not run `promote-root`.                                                                                                                        |
| `--connect-sign requires an active Connect session`                                                        | No login profile is saved.                                                                                              | Run `avocado login`.                                                                                                                                         |
| `--connect-sign requires a Connect org`                                                                    | `avocado.yaml` has no `connect.org`, and the profile has no organization.                                               | Add `connect.org` to `avocado.yaml`.                                                                                                                         |
| `Failed to sign deploy metadata (HTTP 401/403/404)`                                                        | The token expired, or the profile is for a different organization than `connect.org`.                                   | Run `avocado login` again with an account in the organization that owns the device.                                                                          |
| The warning `This project has a Connect server key configured...`, then the device rejects the update      | The command did not include `--connect-sign`.                                                                           | Run the command again with `--connect-sign`.                                                                                                                 |
| The device rejects an update from a different machine                                                      | The update is signed with a different key than the build that provisioned the device.                                   | Deploy from the machine that made the provisioned build, or provision the device again.                                                                      |
| `extensions with image.verity: true; deploy does not publish their dm-verity hash trees`                   | A deploy does not support verity extensions at this time.                                                               | Provision the device, or build without verity for development.                                                                                               |
