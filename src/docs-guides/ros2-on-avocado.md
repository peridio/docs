---
title: ROS 2 on Avocado OS
description: Get ROS 2 packages onto an Avocado OS target, from the published add-on to a feed you build yourself.
sidebar_position: 5.5
copy_markdown: true
---

# ROS 2 on Avocado OS

ROS 2 reaches an Avocado OS target as RPM packages from a feed. Choose the first rung of this ladder that covers your target:

1. **The published add-on.** The distro feed publishes `ros2-jazzy` for some targets. You list it in `distro.feeds` to enable its repositories, then declare the ROS 2 packages you need in an extension and include that extension in your runtime. Start here.
2. **A shared hosted feed.** When the target has no published add-on, a team can host one feed on a web server and point every project at it. Peridio also plans to serve ROS 2 packages as private feeds that a project lists with an organization entry; ask the Avocado team whether one covers your target.
3. **Your own build from the factory template.** When neither exists for your target, you build the feed yourself. The factory template is private: ask the Avocado team for access.

A request to the Avocado team for a missing add-on runs in parallel with any of these. It never blocks a project: pick the rung that works today and move to the add-on if it later covers your target.

## Does my target publish ros2-jazzy?

The distro feed lists what it publishes per target in a `targets.json` index. This command prints a line when the target publishes the add-on and nothing when it does not:

```text
curl -fsS https://repo.avocadolinux.org/<release>/<channel>/targets.json | grep -oE '"(target|sdk)/<target>-ros2-jazzy"'
```

Substitute your release, channel and target, for example `2026`, `edge` and `raspberrypi5`.

An error message from `curl` means the check did not run. No output after a successful fetch means the target does not publish the add-on.

Results checked on 2026-12-02. They change as the distro publishes more targets, so run the command again before you plan around them.

| Channel | Target           | Publishes `ros2-jazzy`   |
| ------- | ---------------- | ------------------------ |
| edge    | raspberrypi5     | yes                      |
| edge    | jetson-orin-nano | no                       |
| edge    | jetson-orin-nx   | no                       |
| edge    | jetson-agx-orin  | no                       |
| edge    | jetson-agx-thor  | no                       |
| next    | raspberrypi5     | no                       |
| next    | jetson-orin-nano | no                       |
| next    | jetson-orin-nx   | no                       |
| next    | jetson-agx-orin  | no                       |
| next    | jetson-agx-thor  | no                       |
| stable  | raspberrypi5     | no (target not in index) |
| stable  | jetson-orin-nano | no (target not in index) |
| stable  | jetson-orin-nx   | no (target not in index) |
| stable  | jetson-agx-orin  | no (target not in index) |
| stable  | jetson-agx-thor  | no (target not in index) |

Only `raspberrypi5` on `2026/edge` publishes `ros2-jazzy`. No Jetson target does in any channel.

## Using the add-on

When your target publishes the add-on, name it in `distro.feeds` to enable its repositories. Do not add a `repos:` entry: a name that `repos:` does not define is an add-on feed that the distro feed publishes.

```yaml
distro:
  release: 2026
  channel: edge
  feeds:
    - ros2-jazzy
```

The CLI enables the add-on's target and SDK repositories from the distro feed. That does not select or install any ROS 2 package. Declare the packages you need in an extension and include the extension in your runtime, as the reference project does with `demo-nodes-cpp` and the Fast DDS RMW (`rmw-fastrtps-cpp`):

```yaml
runtimes:
  dev:
    extensions:
      - ros2-demo
    packages:
      avocado-runtime: '*'

extensions:
  ros2-demo:
    types:
      - sysext
      - confext
    version: '0.1.0'
    packages:
      demo-nodes-cpp: '*'
      rmw-fastrtps-cpp: '*'
```

[Additional Feeds](/developer-reference/package-feeds#additional-feeds) describes the grammar, the priority order and the other feed types.

For a target that does not publish the add-on, `avocado install` refuses it. This is the refusal for `jetson-orin-nano`, produced by avocado 1.2.0 on 2026-12-02:

```text
Error: Failed to install SDK dependencies

Caused by:
    distro.feeds: 'ros2-jazzy' is not defined in repos: and is not an add-on feed published for jetson-orin-nano
      jetson-orin-nano has no add-on feeds
      'ros2-jazzy' is published for: raspberrypi5
```

The refusal means the target needs the next rung of the ladder.

## A shared hosted feed

A team that builds the feed once can host it and let every project consume it. Declare it under `repos:` as a `url` feed and list it in `distro.feeds`.

With avocado 1.2.0, a `url` feed that requires HTTP basic authentication installed packages through `avocado install` when its username and password came from `{{ env.NAME }}` references. This was checked once, against a local server.

```yaml
distro:
  release: 2026
  channel: edge
  feeds:
    - ros2-jazzy-team

repos:
  ros2-jazzy-team:
    url: 'https://feeds.example.com/ros2-jazzy/<snapshot>/<ros-pin>/$target'
    username: '{{ env.ROS_FEED_USER }}'
    password: '{{ env.ROS_FEED_PASSWORD }}'
```

Rules for a hosted feed:

- **Credentials come from the environment.** Set `username` and `password` from `{{ env.NAME }}` references. Never put them in the address, because the address is part of the project file you commit.
- **One address per published feed.** Name the distro snapshot and the ROS pin the feed was built against in its address, as in the example above. Publish a rebuilt feed at a new address. Never rewrite a published feed in place, because projects that pinned it would resolve different packages from one day to the next.
- **The tested feed was unsigned.** The feed in the check above had no signed packages and configured no `gpgkey`, and its packages installed. If you need signatures checked, sign the packages and configure a `gpgkey` for the feed. This guide has not verified that setup. Without it, the feed's transport and access control are the only protection.
- **Private sources need access control.** A feed built from sources you do not publish must sit behind authentication, and its address must not be public.

## Building your own

Build your own feed when your target has no published add-on and no shared feed covers it, or when you need a ROS pin or a package set the add-on does not carry.

The factory template builds the feed from a ROS 2 package list and writes the result as a directory you can serve as a `url` feed or use as a `path:` feed.

:::note[The template is private]
The factory template is not a public repository. Ask the Avocado team for access, and use it only when neither the add-on nor a shared feed covers your target.
:::

One measurement for scale, from an earlier version of the template: its base set (ROS 2 core packages, 202 components in the runtime RPM) built in 4 minutes 28 seconds on a 32-CPU x86_64 host with Avocado CLI 1.2.0 and warm caches, one run. Build time depends on the host, the package list and what is already cached, so treat the figure as one data point, not a promise.
