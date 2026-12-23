---
title: SBOM
sidebar_position: 6
description: 'What avocado sbom covers, how an extension reports non-RPM components with an SBOM fragment, and example producer scripts for ROS, Cargo and pip.'
---

# SBOM

`avocado sbom` writes an SPDX 3.0 SBOM of what a project installed. It has two sources:

- The RPM databases of the root filesystem, the runtimes and the extensions. Every RPM package installed there is reported.
- SBOM fragments that an extension ships. A fragment is a small JSON file that lists components an RPM database cannot know about, such as the packages of a ROS workspace, the crates of a Rust application or the wheels of a Python environment built in an install step.

Anything that is neither an RPM package nor declared in a fragment is not in the SBOM. The command reads what the build left in the sysroots, so it cannot find out on its own what an install script copied in.

## SBOM fragments

An extension reports extra components by writing JSON files into `usr/share/avocado/sbom.d/` in its own sysroot, typically from an install step where `$AVOCADO_BUILD_EXT_SYSROOT` points at that sysroot. Only extension trees are read for fragments, not the root filesystem or the runtime roots. Files must end in `.json`, and symbolic links (the files or any directory on the way to them) are not followed.

### Format 1

```json
{
  "format": 1,
  "components": [
    {
      "name": "zlib",
      "version": "1.3",
      "purl": "pkg:generic/zlib@1.3",
      "license": "Zlib",
      "supplier": "Example Supplier",
      "homepage": "https://zlib.net"
    }
  ]
}
```

| Member       | Where     | Required | Meaning                                     |
| ------------ | --------- | -------- | ------------------------------------------- |
| `format`     | fragment  | yes      | The number `1`.                             |
| `components` | fragment  | yes      | An array of components. It may be empty.    |
| `name`       | component | yes      | Non-empty string.                           |
| `version`    | component | yes      | Non-empty string.                           |
| `purl`       | component | yes      | A package URL of the form `pkg:<type>/...`. |
| `license`    | component | no       | A string.                                   |
| `supplier`   | component | no       | A string.                                   |
| `homepage`   | component | no       | A string.                                   |

Rules:

- The package URL type must not be `rpm`. RPM packages are reported from the RPM databases, so a fragment cannot claim that type. A fragment that does is skipped as a whole.
- Members that format 1 does not define are ignored without a warning, so a later format can add members without breaking this one.
- Components of one extension that share a package URL are reported once, taking the first by file name and then by position in the array.
- A fragment file larger than 512 KiB is ignored.
- At most 16 fragment files are read per extension, in file name order. The first file that was not read is named in a warning.
- A file name may contain only letters, digits, dot, dash and underscore. A file with another character in its name is not read, and its warning names its position (`entry-3`) instead of the name.
- At most 1,000 components are read per extension. A file whose components would take the extension past that is ignored whole, and the files after it are still read. A package URL that an earlier file already reported does not count again.

### Warnings

`avocado sbom` still completes when a fragment is wrong. It skips the whole file and prints a warning that names the extension and the file. A file is skipped when it is not valid JSON, has a `format` other than `1`, has a component with a missing or invalid member, has an `rpm` package URL, or would take the extension past 1,000 components. One bad component skips all the components of that file. Files over the size limit, files past the 16 file limit and symbolic links are also reported as warnings. None of these changes the exit status or the rest of the document.

An extension that has compile or install content but reports no RPM package and no fragment component also gets a warning that it builds content but reports no components. If the extension really has nothing to report, ship a fragment with an empty `components` array. The warning is then not emitted:

```json
{ "format": 1, "components": [] }
```

### In Connect

Components that come from fragments have no RPM package key, so Connect lists them as unkeyed packages.

## Example producer scripts

The three scripts below are examples. They were run against small hand-made inputs, not against a real extension build. Check the output on your own project before you rely on it.

Run each one in an install step of the extension, with `$AVOCADO_BUILD_EXT_SYSROOT` set. Each writes one file under `usr/share/avocado/sbom.d/`, so the three can live side by side. They need `python3` in the environment that runs the step.

### ROS workspace

Walks the `src` tree of a workspace for `package.xml` files and reports each package as `pkg:generic/<name>@<version>`. Set `workspace` in the script to your workspace directory, relative to the source directory the install script runs in. The script fails when it finds no package, so a wrong path stops the build instead of writing an empty fragment.

```bash
set -eu
workspace=.
out="$AVOCADO_BUILD_EXT_SYSROOT/usr/share/avocado/sbom.d/ros-workspace.json"
mkdir -p "$(dirname "$out")"
python3 - "$workspace" "$out" <<'PY'
import json, os, sys
import xml.etree.ElementTree as ET

workspace, out = sys.argv[1], sys.argv[2]
components = []
for root, _dirs, files in os.walk(os.path.join(workspace, "src")):
    if "package.xml" not in files:
        continue
    tree = ET.parse(os.path.join(root, "package.xml"))
    name = tree.findtext("name", "").strip()
    version = tree.findtext("version", "").strip()
    if name and version:
        components.append({
            "name": name,
            "version": version,
            "purl": f"pkg:generic/{name}@{version}",
        })
if not components:
    sys.exit("no ROS package found under " + os.path.join(workspace, "src"))
components.sort(key=lambda c: c["name"])
with open(out, "w") as f:
    json.dump({"format": 1, "components": components}, f, indent=2)
PY
```

### Cargo

Reports the crates that come from a registry. Crates from a git repository or a local path, including the project's own, are skipped. The package URL does not name the registry, so a crate from a private registry reads as the crates.io crate of the same name. The crate license is added when `cargo metadata` has one. It lists every registry crate in the lock file, including build and development dependencies and crates for other platforms, so it can list more than the binary contains. It fails when it finds no registry crate, because an empty list would switch off the warning about content with no components; if your extension really has nothing to report, ship the empty fragment yourself.

```bash
set -eu
out="$AVOCADO_BUILD_EXT_SYSROOT/usr/share/avocado/sbom.d/cargo.json"
mkdir -p "$(dirname "$out")"
cargo metadata --format-version 1 --locked | python3 -c '
import json, sys

metadata = json.load(sys.stdin)
components = []
for pkg in metadata["packages"]:
    if not (pkg.get("source") or "").startswith(("registry+", "sparse+")):
        continue
    component = {
        "name": pkg["name"],
        "version": pkg["version"],
        "purl": "pkg:cargo/%s@%s" % (pkg["name"], pkg["version"]),
    }
    if pkg.get("license"):
        component["license"] = pkg["license"]
    components.append(component)
if not components:
    sys.exit("cargo metadata lists no registry crate")
components.sort(key=lambda c: c["purl"])
with open(sys.argv[1], "w") as f:
    json.dump({"format": 1, "components": components}, f, indent=2)
' "$out"
```

### pip

Reports the packages installed in the extension's own `site-packages` directories (the `--path` option), with the name normalized the way PyPI does it: lowercase, and each run of dots, underscores and dashes becomes one dash. A plain `pip list` would report the Python environment of the build container instead of what you installed into the extension. The script assumes your install step put the packages under `$AVOCADO_BUILD_EXT_SYSROOT/usr/lib/python3*/site-packages`; change the path if you install them elsewhere. It fails when it finds no such directory or no package in them. It runs `pip list` once per directory, because one run over several directories lists each package name only once.

```bash
set -eu
out="$AVOCADO_BUILD_EXT_SYSROOT/usr/share/avocado/sbom.d/pip.json"
mkdir -p "$(dirname "$out")"
sites=()
for dir in "$AVOCADO_BUILD_EXT_SYSROOT"/usr/lib/python3*/site-packages; do
    if [ -d "$dir" ]; then sites+=("$dir"); fi
done
if [ "${#sites[@]}" -eq 0 ]; then
    echo "no site-packages under $AVOCADO_BUILD_EXT_SYSROOT/usr/lib/python3*" >&2
    exit 1
fi
python3 - "$out" "${sites[@]}" <<'PY'
import json, re, subprocess, sys

out, sites = sys.argv[1], sys.argv[2:]
components = {}
for site in sites:
    command = [sys.executable, "-m", "pip", "list", "--path", site, "--format=json"]
    for pkg in json.loads(subprocess.check_output(command)):
        name = re.sub(r"[-_.]+", "-", pkg["name"]).lower()
        purl = "pkg:pypi/%s@%s" % (name, pkg["version"])
        components[purl] = {"name": name, "version": pkg["version"], "purl": purl}
if not components:
    sys.exit("pip found no package in " + ", ".join(sites))
with open(out, "w") as f:
    json.dump({"format": 1, "components": [components[p] for p in sorted(components)]}, f, indent=2)
PY
```
