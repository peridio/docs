---
title: Onboard a Private Feed
description: Get Peridio to build a private package feed from your layer repository, and read it from your projects.
sidebar_position: 5.6
copy_markdown: true
---

# Onboard a Private Feed

A private feed that Peridio builds from your own layer repository gives your organization a whole distro, the SDK and the target packages, that only projects authenticating as your organization can read. This page covers the setup. To publish a single extension into a private feed instead, or to see how a project reads one, use [Private Feeds](/developer-reference/private-feeds).

This page needs avocado-cli 1.3.0-rc.1 or later on the consuming side.

## Who does what

Some steps are yours and some need a Peridio admin, because they change what the Peridio build service may read and write for your organization.

| Step                                   | Who                                  |
| -------------------------------------- | ------------------------------------ |
| Enable private feeds for your org      | Peridio                              |
| Install the GitHub App on your repos   | You, as the GitHub account owner     |
| Prepare the layer repository           | You                                  |
| Link the installation to your org      | Peridio                              |
| Declare the feed, build it, promote it | Peridio                              |
| Read the feed from a project           | You, as a member of your Peridio org |

## 1. Ask Peridio to enable private feeds

Private feeds are off for an organization until Peridio turns them on. Until then, asking for a feed token for your organization answers 404.

## 2. Install the GitHub App

Peridio reads your layer repository through the Avocado Connect Source GitHub App. The App is read-only: it asks for repository contents and metadata, and it has no webhook.

1. Ask Peridio for the App's installation link, then install the App on your GitHub account or organization.
2. Choose **Only select repositories**, and select the layer repository and every other private repository its build fetches.
3. Send Peridio the installation ID that GitHub shows on the installation's settings page.

Peridio links that installation to your organization, and only the account owner who can see the installation's settings page can say which installation is yours. A feed cannot be declared on a repository that no installation linked to your organization covers: the request is refused with `source_not_bound`.

The repository URL must have the form `https://github.com/<owner>/<repo>`. The build fetches other private repositories from `https://github.com/...` URLs only.

## 3. Prepare the layer repository

The feed builds from one branch of the layer repository. The branch name becomes the feed's channel name, so your feed lives at `<release>/orgs/<org-id>/<branch>`.

The repository must contain:

- **`kas/machine/<machine>.yml` for every machine you want built.** The file names are the machine catalog. Peridio checks the machines you ask for against them when the feed is declared and refuses a name the branch does not carry.
- **`kas/ci/feed.yml`**, the list of kas fragments a feed build stacks. The build uses the file from your checkout. If it is absent and your kas file pulls in `meta-avocado` under `repos:`, the build uses a wrapper that includes meta-avocado's own `kas/ci/feed.yml`. If neither exists, the build prints a warning and stacks the `complete` and `sbom` fragments one by one, as branches from before `feed.yml` did.
- **`kas/feature/cve-check-feed.yml`**, if you want CVE scans. Without it the build records no scan inputs and the scan is skipped. A `kas/feature/cve-check.yml` that still inherits `cve-check` is skipped with a stated reason.

Send Peridio the list of any other private repositories the build fetches, either as kas `repos:` entries or as `SRC_URI` sources. Peridio records that list per feed, and the build reads nothing outside it. Every listed repository must have the same GitHub owner as the layer repository and be covered by the same App installation, or the build fails before it starts.

### Pending: the layer contract is changing

Two open changes to meta-avocado, [#738](https://github.com/avocado-linux/meta-avocado/pull/738) for wrynose and [#739](https://github.com/avocado-linux/meta-avocado/pull/739) for scarthgap, pin the vendored layers to upstream and carry Avocado's changes as kas patches. Both are open with changes requested. If they merge, what a layer repository must contain for a full private build will change, and this section will say how. Do not restructure a layer repository around them yet.

## 4. Peridio declares, builds and promotes

Give Peridio the repository, the branch, the machines and whether you want CVE scans. Peridio then:

1. Declares the feed. Declaring starts the feed's build services, so the first build can be refused for a few minutes while they come up.
2. Builds the feed. Your build writes only to a cache zone that belongs to your organization, so what it builds is not served to anyone else.
3. Promotes the build into the channel when it is good. A build is not visible in the feed until it is promoted.

## 5. Check access

Every request to a private feed carries a feed token as the password of HTTP Basic authentication. The CLI mints one for each run, and any member of your organization can get one. What the feed answers:

| Request                               | Answer |
| ------------------------------------- | ------ |
| No credential                         | 401    |
| A valid token for your organization   | 200    |
| A token for another organization      | 403    |
| An invalid, expired or non-feed token | 403    |

A 403 for the `-ext` half of a feed is a real failure. A 403 for the target half of a feed that only publishes extensions is expected, as [Private Feeds](/developer-reference/private-feeds#what-a-private-feed-is) describes.

## 6. Read the feed from a project

Point the project at the whole distro with `distro.org`:

```yaml
distro:
  release: 2026
  channel: <branch>
  org: <org-id>
```

Log in with a profile for your organization first:

```text
avocado connect auth login --profile <name> --org <org-id>
```

[Private Feeds](/developer-reference/private-feeds#model-2-the-whole-distro-from-the-org) covers `distro.org`, the snapshot pin in `avocado.lock`, CI login and older CLIs, so this page does not repeat them. To add your organization's feed beside the public distro instead, use the `repos:` form in Model 1 of the same page.
