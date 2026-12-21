# libxldripper

libxldripper is a macOS library for reading audio from physical CDs with
the XLD Secure Ripper. Its C interface exposes optical drive enumeration,
disc and track layout, synchronous PCM extraction, read diagnostics, and
local or online AccurateRip verification.

Documentation covers release **0.1.3** and C ABI **0.1.0**. Read the
English and Simplified Chinese API reference and examples in the
[online documentation](https://juhao73692.github.io/libxldripper/).
The [C interface specification](docs/api.md) defines the function
contracts, binary layout, and checksum rules.

## Build and install

Build with CMake 3.20 or later and the Xcode Command Line Tools or Xcode.
The default deployment target is macOS 11.0. Physical extraction
requires a macOS-compatible optical drive.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
cmake --install build --prefix "$PWD/_install"
```

| Build setting | Default | Effect |
| --- | --- | --- |
| `CMAKE_OSX_DEPLOYMENT_TARGET` | `11.0` | Minimum macOS version. |
| `CMAKE_OSX_ARCHITECTURES` | Toolchain default | Select `arm64`, `x86_64`, or `'arm64;x86_64'` for a universal build. |
| `LIBXLDRIPPER_BUILD_STATIC` | `ON` | Include the static library. |
| `LIBXLDRIPPER_BUILD_CLI` | `OFF` | Build and install `xld-rip`. |

| Installed path with default directory settings | Contents |
| --- | --- |
| `lib/libxldripper.dylib` | Link name for the shared library. It points through the ABI-versioned name to the release-versioned file. |
| `lib/libxldripper.a` | Static archive when enabled. |
| `include/xld/` | `ripper.h` and the generated `ripper_version.h`. |
| `lib/cmake/libxldripper/` | CMake package and imported targets. |
| `share/libxldripper/` | README, license, and `docs/api.md`. |
| `bin/xld-rip` | Command-line tool when enabled. |

## Link and call the library

Set `CMAKE_PREFIX_PATH` to the installation prefix when configuring the
consumer. The shared target is `libxldripper::ripper`. The optional static
target is `libxldripper::ripper-static`, which propagates the macOS framework
dependencies.

```cmake
find_package(libxldripper 0.1.3 CONFIG REQUIRED)
add_executable(rip_stdout rip_stdout.c)
target_link_libraries(rip_stdout PRIVATE libxldripper::ripper)
```

From the source tree, compile the C example and supply a current media
path from `xld-rip devices` or `xld_ripper_device_list_create`.

```sh
prefix="$PWD/_install"
cc examples/rip_stdout.c -I"$prefix/include" -L"$prefix/lib" \
  -lxldripper -Wl,-rpath,"$prefix/lib" -o build/rip_stdout
build/rip_stdout /dev/disk4 1 > track01.pcm
```

A typical caller opens the selected CD medium with
`xld_ripper_session_open`, reads the TOC with `xld_ripper_disc_get_info`
and `xld_ripper_track_get_info`, sets any extraction options, and calls
`xld_ripper_extract_track` for each desired track. The callback receives
signed 16-bit little-endian stereo PCM at 44,100 frames per second. A
null callback computes the checksums while discarding the PCM. Inspect
both the returned status and `result.complete` before using the result.
Close the session after all calls using it return.

### Drive speed

By default the library leaves the drive speed alone. With `speed_control = 1`,
`max_speed_x` (CLI `--speed X`) requests the drive maximum at 0 or a **soft
limit** of 1–52×. Firmware can select a higher or lower speed. For example,
a drive may choose 10× for a 4× request. The selected setting does not
predict extraction throughput.

When speed control is enabled, the library tries to restore the original
setting after extraction, cancellation, or failure. It skips the write if
two consecutive readings confirm the original setting. A zero `speed_errno` does not guarantee that
the drive honored either request.

### Online AccurateRip

Pass the TOC snapshot to `xld_ripper_accuraterip_query_start` for an
asynchronous query. On success, the completion callback receives
validated dBAR bytes. Load them into an idle session with
`xld_ripper_session_set_accuraterip_data`, or copy them before the
callback returns. See the [query and data contract](docs/api.md#12-accuraterip-data-and-query-functions)
for timing, cancellation, and ownership rules.

The initial service URL uses HTTP. If the host app enforces App
Transport Security, configure a domain exception for
`www.accuraterip.com` in its Info.plist under
`NSAppTransportSecurity.NSExceptionDomains` with
`NSExceptionAllowsInsecureHTTPLoads` enabled.

## Optional command-line tool

Configure with `-DLIBXLDRIPPER_BUILD_CLI=ON` and build and install as
above. `xld-rip --help` prints the command synopsis. `xld-rip --version`
reports the library release and ABI versions.

```text
xld-rip devices
xld-rip info [--device PATH] [--pregaps] [--probe-c2]
xld-rip rip --track N [--output FILE|-] [options]
xld-rip verify --track N [options]
```

`devices` prints the snapshot. `info` prints disc and track layout and
optionally probes C2 or each eligible pregap. For `info`, `rip`, and
`verify`, omitting `--device PATH` requires exactly one selectable CD
medium. The command exits with status 1 if it cannot select a medium
or open the requested path.

| Option for `rip` and `verify` | Constraint and effect |
| --- | --- |
| `--device PATH` | Select a current whole CD media path. |
| `--track N` | Required integer in `0..99`. Use a TOC audio track number or `0` for HTOA when present. |
| `--offset FRAMES` | Integer in `-8192..8192`, in stereo PCM frames. Default `0`. |
| `--retries N` | Secure retry limit in `0..100`. Default `20`. |
| `--burst` | Select Burst mode. Secure is the default. |
| `--c2` | Require C2 support. Requires Secure mode. |
| `--speed X` | Enable speed control. `0` requests drive maximum, and `1..52` requests a soft limit in multiples of 1×. |
| `--accuraterip FILE` | Load local dBAR records for this disc. |
| `--accuraterip-online` | Look up dBAR records for this disc. Use at most one AccurateRip option. |

`rip` writes raw PCM to standard output by default, or to a new file
selected by `--output FILE`. It uses a temporary file and publishes the
destination after a successful or complete damaged read, provided all
output operations succeed and the extraction was uninterrupted. An
existing destination causes a file publication error. Diagnostics go to
standard error. `verify` writes progress and checksums to standard
output without emitting PCM.

Both commands continue after an online lookup returns
`ACCURATERIP_NOT_FOUND` or `UNSUPPORTED`. Other online lookup errors
stop `verify`. `rip` reports them and proceeds to extraction. A local
dBAR load error stops either command.

| Exit status | Meaning |
| --- | --- |
| `0` | Command succeeded and any required verification found an AccurateRip match. |
| `1` | Runtime error or a damaged extraction. A damaged `rip` can still have published the complete PCM file. |
| `2` | Command syntax or option error, or `verify` with an AccurateRip option completed successfully without a match. |
| `128 + signal` | `rip` or `verify` recorded `SIGINT` or `SIGTERM` during extraction. |

```sh
_install/bin/xld-rip info --device /dev/disk4 --pregaps --probe-c2
_install/bin/xld-rip rip --device /dev/disk4 --track 1 --output track01.pcm
_install/bin/xld-rip verify --device /dev/disk4 --track 1 --accuraterip disc.dBAR.bin
_install/bin/xld-rip verify --device /dev/disk4 --track 1 --accuraterip-online
```

## Release and ABI versions

`project(... VERSION ...)` in `CMakeLists.txt` defines the library and CLI
release version, the installed CMake package version, and the shared
library's current version. `xldripper_abi_version` in the same file defines
its separate ABI version, shared library `SOVERSION`, and
`XLD_RIPPER_API_VERSION` in the generated header.

The release workflow runs on creation of a `vMAJOR.MINOR.PATCH` tag.
The tag shall match the release version in CMake. The tagged commit's
message body shall contain exactly one nonempty `## Changes` section.

```text
release: vMAJOR.MINOR.PATCH

## Changes

- Describe a user-visible change.
```

The workflow builds separate Intel and Apple Silicon `.pkg` installers
for `/opt/libxldripper` and publishes both with the changes from the
tagged commit. The installers are unsigned and have no notarization.

## License and attribution

Original contributions to this repository are licensed under the [Open
Software License 3.0](LICENSE) (`OSL-3.0`). The derived files retain
their upstream copyright and attribution notices. The upstream project
lists OSL-3.0 at the project level. [X Lossless Decoder](https://sourceforge.net/projects/xld/)

**Attribution Notice.** This project incorporates modified code from X Lossless
Decoder (XLD), copyright 2006–2025 tmkk. The CDDA backend, ripper, Secure Ripper
engine, track validator, AccurateRip lookup and record parser, and TOC identifier
algorithm were adapted for use as a standalone library. The 0.1.3 release
incorporates updates through XLD SVN revision 663.

```sh
svn checkout -r 663 https://svn.code.sf.net/p/xld/code/trunk/ xld-code
```

Access to the AccurateRip database is governed separately by the service's
[third-party access terms](https://www.accuraterip.com/3rdparty-access.htm).
