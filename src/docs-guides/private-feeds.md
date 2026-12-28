---
title: Private Feeds
description: Publish an extension into your organization's private package feed, and read it from a project.
sidebar_position: 5.5
copy_markdown: true
---

# Private Feeds

A private feed is a package channel that belongs to one organization. You publish an extension into it with the Avocado CLI, and only projects that authenticate as that organization read it, unless Peridio [grants another organization access](#sharing-a-package-with-another-organization). The public feeds described in [Package Feeds](/developer-reference/package-feeds) are unchanged. To have Peridio build a whole distro feed from your layer repository, see [Onboard a Private Feed](/developer-reference/private-feed-onboarding).

This page needs avocado-cli 1.3.0-rc.1 or later. Older CLIs have no `--private-channel` flag, do not read `distro.org`, do not pin an `org:` feed, and do not read the feed's `-ext` repository.

## What a private feed is

A private feed is an organization channel. For release `2026` and a channel named `<branch>`, it lives at `2026/orgs/<org-id>/<branch>`, next to the public `edge`, `next` and `stable` channels. `<org-id>` is the organization's Connect ID in its lowercase, hyphenated UUID form.

A private feed has three parts you will meet:

- **The pointer.** The channel publishes `target/<machine>/snapshots-latest.json`, a per-machine file that names the channel's latest snapshot. A project reads it once to pin that snapshot.
- **The repositories.** A feed named `<name>` reads two repositories from the channel: `<name>` at `target/<machine>` and `<name>-ext` at `target/<machine>-ext`. Extensions you publish land in the `-ext` half.
- **The snapshots.** The channel serves snapshots under `snapshots/<id>`. A project reads its packages from a snapshot, not from the channel head.

The target half is optional: dnf skips it when the organization publishes only extensions. The `-ext` half is required.

If the channel publishes only the `-ext` half, every dnf run prints a 403 for the target half and `Ignoring repositories: <name>`. Both lines are expected and the command still succeeds: nothing is published at `target/<machine>`, and the feed CDN answers 403 for an object that does not exist. The CLI marks that half `skip_if_unavailable=1`, so dnf drops it and goes on. Treat a 403 for the `-ext` half as a real failure.

## Publishing an extension

A published version is permanent. There is no unpublish: the API has no route to evict, roll back or delete a version, publishing the same version again answers 409, and the package content and the channel persist. Check the extension name, version, release and channel before you publish, and bump the version to ship a change.

### Set the supported targets first

For a private channel, list explicit machines in the project's top-level `supported_targets` before you package:

```yaml
supported_targets:
  - jetson-agx-thor
```

`avocado ext package` writes each listed machine into the RPM as an `avocado-target(<machine>)` provide, and those provides decide where Connect distributes the package. A wildcard (`supported_targets: '*'`, or no key, which also means all targets) writes `avocado-target(*)` and sends an empty target list to the server instead of naming machines. To change the machines, edit the list and package again.

`--targets <machine>[,<machine>]` overrides the requested machines for one publish. It takes machine names only: an empty value or a wildcard is refused, and it cannot restrict distribution to fewer machines than the RPM provides. To publish for all targets, omit `--targets` and use `supported_targets: '*'`.

### Package and publish

Package the extension, then publish the RPM into the channel:

```text
avocado ext package my-ext --out-dir ./dist/
avocado connect ext publish --private-channel <branch> --wait --wait-for ingested ./dist/<rpm>
```

`--private-channel <branch>` publishes into `orgs/<org-id>/<branch>` instead of the distro channel. The organization comes from `--org`, else `connect.org` in `avocado.yaml`, and must be the organization's hyphenated UUID. The release comes from `AVOCADO_DISTRO_RELEASE` when it is set, else from `distro.release`. The flag exists only on the command line: no environment variable or `avocado.yaml` key sets it.

`--wait` polls the version's status after the upload is confirmed. `--wait-for` picks the status to wait for: `published` (the default) or `ingested`. `--wait-timeout` gives up after that many seconds (default 5400). The channel's pointer can lag the `ingested` status, so a reader that looks right after the command returns may not see the package yet. The publish prints an `avocado connect ext status <id>` command to follow the version.

The command is for super-admins, as its help says. Log in with a profile for the organization, or use a token in CI (see [CI login](#ci-login)).

### Keeping a publish out of the public feed

When a machine you publish resolves a `distro.org`, from the key, a `distro.target-<machine>` block or `AVOCADO_DISTRO_ORG`, `avocado connect ext publish` refuses unless you pass `--private-channel <branch>` (or the distro channel, from `distro.channel` or `AVOCADO_DISTRO_CHANNEL`, is already `orgs/<org-id>/<branch>` for that `distro.org`), so a script cannot reach the public feed by mistake. The publish organization, from `--org` or `connect.org`, must also match `distro.org`, and machines that resolve different `distro.org` values cannot go in one publish: package and publish them as separate RPMs. The check covers the machines you request and the RPM's `avocado-target(...)` provides, so a narrower `--targets` cannot hide a private machine. To publish publicly from such a project, run that one command with `AVOCADO_DISTRO_ORG=` set to an empty value, which clears the organization of every machine.

A project that reads its org feed through `repos:` and sets no `distro.org` has no such check, because an `org` under `repos:` describes a feed the project reads and does not affect publishing. Pass `--private-channel` on every private publish.

## Reading a private feed from a project

There are two models. Pick by what the channel carries.

### Model 1: an org feed next to the public distro

Keep the public distro as the base, and add the organization's feed under `repos:`. Enable it in `distro.feeds`:

```yaml
distro:
  release: 2026
  channel: edge
  feeds:
    - avocado
    - my-org-feed

repos:
  my-org-feed:
    org: <org-id>
    channel: <branch>
    targets: [jetson-agx-thor]
```

`org` is the lowercase hyphenated UUID of the organization; an uppercase one is refused. A feed with `org:` resolves to the two repositories described above, `my-org-feed` and `my-org-feed-ext`, both under the entry's release and channel, and both carrying its `stages`, `targets` and priority. The `repos:` entry cannot also define `my-org-feed-ext`, and an `org:` feed name cannot end in `-target`.

A project that builds more than one target must scope each `org:` feed with `targets:`. An unscoped feed applies to every target, and a channel only has `-ext` repositories and a pointer for the machines it was published for. Feed priority works as in [Additional Feeds](/developer-reference/package-feeds#additional-feeds).

Declare the package extension from the extension repository alone with `repo_name`:

```yaml
extensions:
  my-ext:
    version: '1.0.0'
    source:
      type: package
      version: '1.0.0'
      repo_name: my-org-feed-ext
```

### Model 2: the whole distro from the org

`distro.org` takes the whole distro, the SDK and target repositories, from the organization's feed instead of the public one:

```yaml
distro:
  release: 2026
  channel: <branch>
  org: <org-id>
```

Use it only when the channel carries a full distro build. An explicit `distro.repo.url` still wins over it. `AVOCADO_DISTRO_ORG` overrides the key, and an empty value clears it. Omit `org` for the public feed. With `distro.org` set, a `repos:` feed may not take a distro repository name (`avocado-sdk`, `<target>-*`), and an `org:` feed name cannot equal the target name.

Snapshot pinning works as on the public feed: the lock's `repo-snapshot` records the organization, and the lock stays at version 8 unless an `org:` feed is also pinned.

### The pin of an `org:` feed

The first command that uses an `org:` feed reads the feed's `snapshots-latest.json` with the feed token and records the snapshot in `avocado.lock` under `feed-snapshots.<name>`: the release, channel, snapshot id, feed URL, the snapshot's creation time and the organization. A feed scoped with `stages:` is pinned by the first command whose stage reads it. Every later run reads both repositories of the feed from `snapshots/<id>`, so a clean checkout and a rebuild install the same packages. One pin covers both repositories. The pin is separate from the distro's `repo-snapshot`, and each drifts on its own.

`avocado update` and `avocado unlock` drop the pin, and the next install pins the latest snapshot. A pinned project sees a newly published extension only after the channel's pointer moves and you run `avocado update`. `avocado ext fetch --locked` never records a pin: an `org:` feed that the command reads and that has no pin is an error there, and `avocado install` records one.

Things you may see:

- **A changed release or channel.** Changing a feed's `release:` or `channel:` pins that feed again from the new channel. The CLI prints `Re-pinned repos.<name>: ...` with the old and new snapshot on stderr, and says package versions stay locked until `avocado update`.
- **A pin that no longer matches.** If the pin's host or organization differs from the feed, the CLI stops with an error naming the field. Run `avocado update`, then `avocado install`.
- **No pointer.** A channel that serves no snapshot pointer stops the install with an error naming the feed, the channel and the pointer URL. There is no unpinned fallback: publish a snapshot to the channel, or remove the feed from `avocado.yaml`.
- **`tls_verify: false`.** The CLI will not read the pointer for a feed that sets it, because it sends the feed token with that request. Such a feed cannot be pinned.
- **Offline.** An `org:` feed that has no token yet fails under `--offline`. See [Working offline](/developer-reference/package-feeds#working-offline).

### Older CLIs

A project that holds an `org:` pin is written as lock version 9, which avocado-cli 1.2.0 refuses on the commands that load the lock, with `Lock file version 9 is newer than supported version 8`. 1.2.0's `sdk dnf` and `sdk run` print that error as an info line and carry on, reading the org feed from the head of the channel instead of the pin. A project that uses `distro.org` stays at lock version 8 unless it also pins an `org:` feed, and an older CLI does not read the key, so for `distro.org` alone the lock gives no protection. Set `cli_requirement` to a release that supports the feature, so older CLIs stop at load.

## Sharing a package with another organization

Another organization can install a package from your feed without you publishing it a second time. Peridio sets this up for you. There is no API or command for it that you run yourself.

Listing a package in another organization's feed is not switched on yet. Until it is, a grant gives that organization read access to your channel and nothing more.

To share a package, ask Peridio and give:

- the extension name, version, release and channel;
- the organization that should receive it;
- your confirmation that you have the right to share this content.

You are responsible for that right. The receiving organization is responsible for its own agreement with any vendor whose software the package contains.

**A grant opens the whole channel.** The receiving organization can read every package and all metadata in the channel you grant, not only the package you asked to share. Publish what you share into a channel that holds nothing else it should not see.

Once a share is active, the package appears in the receiving organization's own private feed. The file is stored once and stays in the owner's storage. It does not appear before the share is active.

While another organization's feed lists the package, the stored file is kept, even if the package is removed from your channel. A forced retraction is the exception: Peridio can make one when a package has to be withdrawn, and installs that still name the file then fail.

To end a share, ask Peridio to withdraw it and then to revoke the grant. Peridio carries out the withdrawal, and it shows as withdrawn after a short while, not instantly. A revoke does not withdraw the share by itself. After a revoke, a feed token that was already issued keeps working until it expires, up to 4 hours. After that, installs of the shared package from the other organization fail with 403.

## CI login

The CLI mints one Connect feed token per run, from your stored login or from the environment. In CI, set `AVOCADO_CONNECT_TOKEN` from the CI system's secret store, as a masked variable, and never write it into a committed file. No `credentials.json` is needed:

```text
AVOCADO_CONNECT_TOKEN=<token> avocado install
AVOCADO_CONNECT_TOKEN=<token> avocado connect ext publish --private-channel <branch> --org <org-id> ./dist/<rpm>
```

When `AVOCADO_CONNECT_TOKEN` is set, it replaces the stored profiles for feed access (`avocado install` and the other commands that read a feed) and for `connect` commands such as `ext publish`, and is never written to disk. `connect auth login`, `logout` and `status`, `connect init` and `deploy --connect-sign` still use the saved profiles. The token authenticates against `https://connect.peridio.com`, or against `AVOCADO_CONNECT_URL` when that is set. `AVOCADO_CONNECT_URL` alone selects only stored profiles for that server, and fails if none matches.

The token never reaches dnf's command line, logs or the SDK volume. On a workstation, log in with the profile that holds the organization:

```text
avocado connect auth login --profile <name> --org <org-id>
```

A profile of another organization does not work, even a super-admin one: the feed token request for the organization is refused.

CI that publishes with environment variables alone may leave `avocado.yaml` absent: pass `--org`, and set `AVOCADO_DISTRO_RELEASE`. A path passed with `-C` must exist.
