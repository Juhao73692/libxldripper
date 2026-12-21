# libxldripper

`libxldripper` is a macOS library for extracting audio from physical CDs. It
adapts the XLD Secure Ripper from X Lossless Decoder into a C API that streams
CD audio as PCM and reports read diagnostics and checksums.

- Enumerate optical drives and read the disc table of contents (TOC), track
  boundaries, pregaps, and hidden track-one audio (HTOA).
- Extract tracks in Secure or Burst mode. Secure mode supports optional C2
  error pointers. Set a drive read offset or opt into drive speed control.
- Calculate CRC32 with and without zero samples and AccurateRip v1 and v2
  signatures. Check signatures against local dBAR records or query the official
  AccurateRip database using XLD's lookup endpoint.
- Monitor progress and request cancellation while a track is being read.

## Build and install

Use macOS with the Xcode Command Line Tools or Xcode and CMake 3.20 or later.
The default deployment target is macOS 11.0. Reading discs requires a macOS
compatible optical drive.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
cmake --install build --prefix "$PWD/_install"
```

The default layout is relative to the installation prefix:

| Path | Contents |
| --- | --- |
| `lib/` | Versioned dylib, `libxldripper.dylib` symlink, and `libxldripper.a` |
| `include/xld/` | Public C header and generated ABI version header |
| `lib/cmake/libxldripper/` | CMake package |
| `share/libxldripper/` | README and license |
| `bin/xld-rip` | Optional command-line tool |

Configure with `-DLIBXLDRIPPER_BUILD_STATIC=OFF` for a shared-only build or
`-DCMAKE_OSX_ARCHITECTURES='arm64;x86_64'` for universal binaries.

## Link the library

Set `CMAKE_PREFIX_PATH` to the installation prefix when configuring your
application. Link `libxldripper::ripper` for the shared library or
`libxldripper::ripper-static` for the static library. The static target also
links the required macOS frameworks.

```cmake
find_package(libxldripper 0.1.0 CONFIG REQUIRED)
add_executable(rip_stdout rip_stdout.c)
target_link_libraries(rip_stdout PRIVATE libxldripper::ripper)
```

You can also compile the [C example](examples/rip_stdout.c) directly. Use a
media path from the device list in place of `/dev/disk4`.

```sh
prefix="$PWD/_install"
cc examples/rip_stdout.c -I"$prefix/include" -L"$prefix/lib" \
  -lxldripper -Wl,-rpath,"$prefix/lib" -o build/rip_stdout
build/rip_stdout /dev/disk4 1 > track01.pcm
```

## Use the C API

See [`<xld/ripper.h>`](include/xld/ripper.h) for public types, status codes, and
ownership rules. Open a session using the current media path from
`xld_ripper_device_list_create`, then use `xld_ripper_disc_get_info` and
`xld_ripper_track_get_info` to inspect the TOC. The caller manages disc mounting,
ejection, and exclusive access to each physical drive.

`xld_ripper_api_version` returns the ABI as a packed integer with one byte per
version component. `xld_ripper_version` returns the library release as a string.

- `xld_ripper_options_init` defaults to Secure mode, C2 off, a read offset of
  zero, a retry limit of 20, and the drive's current speed. Offsets are in
  stereo PCM frames. Positive values read later on the disc. Samples shifted
  outside the contiguous audio range are filled with zero.
- `xld_ripper_extract_track` reads one track synchronously. Track numbers
  start at 1, with 0 reserved for HTOA. The callback receives interleaved
  signed 16-bit little-endian stereo PCM at 44.1 kHz. The buffer is valid for
  the duration of the callback. Pass a null callback to compute checksums
  without consuming PCM.
- `xld_ripper_get_progress` and `xld_ripper_cancel` can run during extraction.
  Cancellation takes effect between device reads. Use checksums when
  `result.complete` is set. `XLD_RIPPER_DAMAGED` can accompany complete PCM
  when the engine had to choose an unconfirmed sector.
- `xld_ripper_session_set_accuraterip_data` copies and validates supplied dBAR
  records against the disc TOC. The calling application manages metadata lookup
  and audio file encoding.

### Drive speed

By default the library leaves the drive speed alone. With `speed_control = 1`,
`max_speed_x` (CLI `--speed X`) requests the drive maximum at 0 or a **soft
limit** of 1–52×. Firmware can select a higher or lower speed. For example,
a drive may choose 10× for a 4× request. The selected setting does not
predict extraction throughput.

After each extraction, including cancellation, the library tries to restore
the previous drive setting. A zero `speed_errno` does not guarantee that
the drive honored either request.

### Online AccurateRip lookup

To look up the disc after reading its TOC, pass a copy of its
`xld_ripper_disc_info` to `xld_ripper_accuraterip_query_start`. The lookup runs
asynchronously with a 15-second timeout and uses the official HTTP endpoint
and dBAR path from XLD. The request uses TOC-derived identifiers. Opening a
session and extracting tracks work offline unless the caller starts a lookup.

Apps that enforce App Transport Security need a domain exception for
`www.accuraterip.com` to use XLD's HTTP endpoint. Configure it in the host
app's Info.plist under
`NSAppTransportSecurity.NSExceptionDomains.www.accuraterip.com` with
`NSExceptionAllowsInsecureHTTPLoads` enabled.

On success, the background callback receives validated dBAR bytes. Load them
into the session with `xld_ripper_session_set_accuraterip_data` before extraction,
or copy them during the callback and load them later. If the disc changes, cancel
the query and discard its result. Keep the callback context alive until
completion, and free the query handle with `xld_ripper_accuraterip_query_free`.
The callback distinguishes a missing disc (HTTP 404), network failure, invalid
records, and cancellation.

## Optional command-line tool

To build and install `xld-rip`, add `-DLIBXLDRIPPER_BUILD_CLI=ON` to the configure
command above, then rebuild and install.

```sh
_install/bin/xld-rip devices
_install/bin/xld-rip info --device /dev/disk4 --pregaps --probe-c2
_install/bin/xld-rip rip --device /dev/disk4 --track 1 --output track01.pcm
_install/bin/xld-rip verify --device /dev/disk4 --track 1 --accuraterip disc.dBAR.bin
_install/bin/xld-rip verify --device /dev/disk4 --track 1 --accuraterip-online
```

`rip` writes raw PCM. `verify` reads the track and prints its checksums and
verification status. With an AccurateRip option, `verify` exits with status 2
if the read succeeds without a match, including when the disc is missing from
the database. A lookup error such as a timeout or invalid dBAR returns 1.
`rip --accuraterip-online` reports lookup failures and still attempts to read
the track. Run `xld-rip --help` for the full set of options.

## Release and ABI versions

Set the release version with `project(... VERSION ...)` in `CMakeLists.txt`.
It supplies the version reported by the library, the CLI, and the installed
CMake package. Tag a release with its matching `v<version>` Git tag.

Set `xldripper_abi_version` in the same file when the ABI version changes.
CMake uses it for the dylib's `SOVERSION` and generates `XLD_RIPPER_API_VERSION`
for public headers and runtime ABI reporting.

The release workflow runs on GitHub when a new `vMAJOR.MINOR.PATCH` tag is
pushed. The tag must match the release version in CMake. Put a `## Changes`
section in the tagged commit's message body:

```text
release: v0.1.1

## Changes

- Describe a user-visible change.
```

The workflow stops if the section is missing or empty. It builds an Intel and
an Apple Silicon `.pkg` for `/opt/libxldripper`, then publishes both installers
with the changes from the commit. The installers are unsigned and not notarized.

## License and attribution

Original contributions to this repository are licensed under the [Open
Software License 3.0](LICENSE) (`OSL-3.0`). The [upstream XLD project](https://sourceforge.net/projects/xld/)
lists OSL-3.0 at the project level. The derived files retain their upstream
copyright and attribution notices.

**Attribution Notice.** This project incorporates modified code from X Lossless
Decoder (XLD), copyright 2006–2025 tmkk. The CDDA backend, ripper, Secure Ripper
engine, track validator, AccurateRip lookup and record parser, and TOC identifier
algorithm were adapted from XLD SVN revision 663 for use as a standalone library.

```sh
svn checkout -r 663 https://svn.code.sf.net/p/xld/code/trunk/ xld-code
```

The [AccurateRip third-party access terms](https://www.accuraterip.com/3rdparty-access.htm)
apply separately to access to the AccurateRip database.
