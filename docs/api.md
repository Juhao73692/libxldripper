# libxldripper C interface specification

This specification describes libxldripper release **0.1.3** and its public
C ABI **0.1.0** on macOS. The declarations are in `<xld/ripper.h>`. Build and
installation instructions are in the [README](../README.md).

- [1 Scope and conformance](#1-scope-and-conformance)
- [2 Binary interface](#2-binary-interface)
- [3 Return status and diagnostics](#3-return-status-and-diagnostics)
- [4 Media and sample coordinates](#4-media-and-sample-coordinates)
- [5 Ownership and concurrency](#5-ownership-and-concurrency)
- [6 Public data types](#6-public-data-types)
- [7 Library identity functions](#7-library-identity-functions)
- [8 Device list functions](#8-device-list-functions)
- [9 Session and TOC functions](#9-session-and-toc-functions)
- [10 Configuration and C2 functions](#10-configuration-and-c2-functions)
- [11 Extraction functions](#11-extraction-functions)
- [12 AccurateRip data and query functions](#12-accuraterip-data-and-query-functions)
- [13 Checksum and verification rules](#13-checksum-and-verification-rules)

## 1 Scope and conformance

The interface enumerates macOS optical drives, opens physical CD media, reads
a disc table of contents (TOC), streams CD digital audio (CDDA), and computes
checksums and AccurateRip results. The application manages mounting, ejection,
audio file encoding, de-emphasis, and exclusive use of each physical drive.
The library contacts the AccurateRip service only when the application starts
an online query.

**Shall** describes a requirement on the library or caller. **May** describes
permitted behavior. For an *unspecified* value or choice the caller shall
accept any outcome allowed by the applicable clause. *Undefined behavior*
places no requirements on the library. Notes marked informative illustrate
the contract.

A pointer argument shall designate live, suitably aligned storage of the
declared type and extent for its access, or be null where the function
specifies null handling. A valid non-null output pointer shall designate
writable storage. Inputs shall remain stable during the call unless the
function explicitly supports a concurrent change. Distinct input and
output objects shall occupy non-overlapping storage. An opaque handle shall
be a live handle created by its corresponding function. Use of a dangling,
fabricated or wrongly typed pointer, data races on caller-owned storage, and
violations of callback or handle lifetime constraints have undefined
behavior. The error cases for null and invalid scalar values are specified
per function.

## 2 Binary interface

The supported binary targets are macOS `arm64` and `x86_64`. Both use the
native Darwin C calling convention for the target, including calls through
function pointers. The header declares the entry points with C linkage when
compiled as C++. The byte is 8 bits, `int` and `xld_ripper_status` are signed
32-bit types, and `size_t` is unsigned and 64 bits. Data and function
pointers are 64 bits. The native byte order is little-endian.

The ABI defines the 24 C function symbols declared in §7–§12. Mach-O symbol
names have the leading underscore used by Darwin. There are no exported data
objects in the C interface. The Objective-C classes and implementation
symbols in the archive are outside this interface. The types
`xld_ripper_device_list`, `xld_ripper_session`, and
`xld_ripper_accuraterip_query` are incomplete. Use them through pointers and
the corresponding library functions.

| Public structure | Size in bytes | Alignment in bytes | Member types and offsets |
| --- | ---: | ---: | --- |
| `xld_ripper_error` | 12 | 4 | §3.2 |
| `xld_ripper_device_info` | 392 | 8 | §6.1 |
| `xld_ripper_disc_info` | 40 | 8 | §6.2 |
| `xld_ripper_track_info` | 48 | 8 | §6.3 |
| `xld_ripper_options` | 24 | 4 | §6.4 |
| `xld_ripper_progress` | 64 | 8 | §6.5 |
| `xld_ripper_result` | 128 | 8 | §6.6 |

All structure offsets in this specification are in bytes from the start of
the structure. Use native alignment when declaring the structures in an FFI.
The values of padding bytes are unspecified. The anonymous enumerations
provide integer constants. Parameters, return values, and fields use the
declared integer types. Boolean fields produced by the library have values
`0` and `1`. The ABI provides full-size structure reads and writes. A caller
shall provide the full object, even if it only uses some members.

The installed shared library has install name
`@rpath/libxldripper.0.1.0.dylib`, Mach-O compatibility version `0.1.0`, and
current version `0.1.3`. The file `libxldripper.0.1.3.dylib` is reachable
through `libxldripper.0.1.0.dylib` and `libxldripper.dylib`. The optional
static archive is `libxldripper.a`. Its CMake target propagates the
Foundation, IOKit, and CoreFoundation link dependencies.

The compile-time macro `XLD_RIPPER_API_VERSION` in `<xld/ripper_version.h>`
and the run-time value from `xld_ripper_api_version` encode the ABI as
`(major << 16) | (minor << 8) | patch`, with an unsigned byte per
component and bits 31–24 zero. The value for this ABI is `0x000100u`.
`xld_ripper_version` reports the independent release version. The release
version governs CMake package selection. `SameMinorVersion` requires the
same major and minor release numbers and an installed version at least as
new as the requested version. Use the ABI value to check a binding's
expected binary interface.

## 3 Return status and diagnostics

### 3.1 Status values

Each `xld_ripper_status` value below has the prefix `XLD_RIPPER_` in C.

| Suffix | Value | Meaning |
| --- | ---: | --- |
| `OK` | 0 | The operation succeeded. |
| `INVALID_ARGUMENT` | 1 | A checked argument violates the function's constraints. |
| `NO_MEMORY` | 2 | An allocation or resource creation failed with a memory-related status. |
| `NO_DEVICE` | 3 | The selected device or medium is unavailable. |
| `PERMISSION` | 4 | The system denied access. |
| `UNSUPPORTED` | 5 | The requested operation, media layout, or device capability is unsupported. |
| `INVALID_TOC` | 6 | The selected CD medium lacks a usable TOC. |
| `IO` | 7 | An I/O operation failed, including some malformed or short responses from the drive. |
| `BUSY` | 8 | The session is extracting or the system reported a busy device or resource. |
| `CANCELLED` | 9 | An extraction or query was cancelled. |
| `OUTPUT_ERROR` | 10 | A PCM callback returned a nonzero value. |
| `DAMAGED` | 11 | Extraction completed with one or more unconfirmed sector visits. |
| `INVALID_ACCURATERIP` | 12 | The dBAR response violates the length, format, or TOC requirements. |
| `ACCURATERIP_NOT_FOUND` | 13 | The online query received HTTP 404. |
| `ACCURATERIP_NETWORK_ERROR` | 14 | The online query failed in transport or received an unacceptable response. |

Where a function maps a native error, it uses this table. A short CD read
uses `EIO`. `xld_ripper_session_open` maps a missing or rejected TOC to
`INVALID_TOC` with `EBADMSG`.

| Native error | Status suffix |
| --- | --- |
| `ENOMEM` | `NO_MEMORY` |
| `EACCES`, `EPERM` | `PERMISSION` |
| `ENODEV`, `ENXIO`, `ENOENT` | `NO_DEVICE` |
| `EBUSY` | `BUSY` |
| `ENOTSUP`, `ENOTTY`, `ENOSYS` | `UNSUPPORTED` |
| `ECANCELED` | `CANCELLED` |
| Other values | `IO` |

### 3.2 `xld_ripper_error`

An `error` argument is optional. When provided, its fields are assigned
on every normal return, including success. Portable caller logic shall use
the returned status or these diagnostics. The value of the ambient `errno`
after a library call is unspecified.

| Member | Type | Offset | Meaning |
| --- | --- | ---: | --- |
| `status` | `xld_ripper_status` | 0 | The returned status. |
| `system_errno` | `int32_t` | 4 | The associated native error code, or `0` when unavailable or inapplicable. |
| `sector_lsn` | `int32_t` | 8 | The associated logical sector number, or `-1` when unavailable or inapplicable. For an exhausted read request this is its starting LSN. |

## 4 Media and sample coordinates

| Macro | Value | Unit |
| --- | ---: | --- |
| `XLD_RIPPER_SAMPLE_RATE` | 44100 | Stereo PCM frames per second. |
| `XLD_RIPPER_CHANNELS` | 2 | Channel samples per frame. |
| `XLD_RIPPER_FRAMES_PER_SECTOR` | 588 | PCM frames per CDDA sector. |
| `XLD_RIPPER_BYTES_PER_FRAME` | 4 | Bytes per PCM frame. |
| `XLD_RIPPER_ACCURATERIP_MAX_BYTES` | 16777216 | Maximum dBAR response bytes (16 MiB). |

A PCM frame consists of a signed 16-bit little-endian left sample followed by
a signed 16-bit little-endian right sample. A CDDA sector holds 2352 PCM
bytes. There are 75 sectors per second. LSN is zero-based and disc-relative.
The TOC's absolute minute/second/sector address `m:s:f` maps to
`((60*m + s)*75 + f - 150) * 588` PCM frames. TOC time values used as
positions shall have `s < 60`, `f < 75`, and a nonnegative result.

The TOC accepted by this release describes 1–99 tracks numbered consecutively
starting at 1, and reports a last session number in 1–99 with first session 1.
Track starts shall be strictly increasing and precede the final lead-out.
Track session numbers shall be nondecreasing and within the reported range.
All track intervals shall have positive length. Track starts come from TOC
INDEX 01 positions. Let the provisional end of a track be the next track's
start, or the final lead-out for the last track. At a session transition,
subtract 11,400 sectors from the provisional end if the track belongs to
session 1, and 6,900 sectors otherwise. The interval is
`[index1_frame, end_frame)`. This release reads the final lead-out from the
last session's ADR 1 `A2` descriptor. It uses that session's ADR 1 `A1`
descriptor for the track count when nonzero, and otherwise counts ADR 1
track descriptors with track points 1 through 99.

The reported TOC length, including its length field, shall fit the
returned IOKit data and contain a whole number of descriptors after the
TOC header. A descriptor with ADR 1 and a track point in range supplies
that track's start and session. If multiple such descriptors designate
the same track, the last one supplies the track properties. Each track
number shall have a usable descriptor.

The continuous audio interval for offset correction is the maximal run of
adjacent audio tracks containing the requested track within one session.
Its exclusive end is the end of the run's last track. Its start is the
first track's INDEX 01, or disc frame 0 when the run starts at track 1.
HTOA, when present, uses the run containing track 1. The application may
extract `[0, htoa_frames)` by requesting track 0.

For an extraction of `[start, start + length)`, output frame `i` comes
from disc frame `start + i + read_offset_frames` if that physical frame
lies inside the continuous audio interval. Otherwise both output samples
for frame `i` are zero. Output length remains `length`. Valid offsets can
read into an adjacent audio track within the same interval.

## 5 Ownership and concurrency

The caller owns a successfully created list, session, or query handle.
Releasing a handle invalidates it. Info structures written into caller
storage are copies and may outlive their originating handles. Callback
buffers are borrowed for the duration of the callback. The library passes
the `context` pointer value unchanged, including null. The caller shall
keep any storage used through it alive until the callback returns. Callbacks
shall return normally to the library.

A live device snapshot is immutable and may be read concurrently. An owner
shall wait for all uses to finish and prevent new calls before freeing it.
Enumeration order and registry identifiers across snapshots are unspecified.
The snapshot does not reserve the drive or keep its media inserted. After a
media change, enumerate and open a new session. BSD device names can be
reused. No synchronization in a session protects other sessions or processes
using the same drive.

Each session admits at most one extraction at a time. It retains existing
TOC information, options, and the loaded database between extractions.
The disc, track, option, and progress getters and the cancel function are
available during extraction, including from the PCM callback. For requests
that pass their initial argument checks, mutating operations and further
extractions that observe the session extracting return `BUSY`. Calls may
block while an idle-session operation holds the session lock, including a
hardware probe. Call the API from ordinary thread context, outside
asynchronous signal handlers.

The owner shall prevent other threads from using a session while it is
being destroyed. Before closing a session for destruction, wait for the
extraction call and all other session calls to return, and prevent new ones.
Observing `progress.running == 0` alone is insufficient because the
extractor still has to return its outputs. A close call inside the session's
PCM callback observes the active extraction and returns `BUSY`.

Query handles have a separate lifetime from sessions. Freeing a query
handle can precede completion. The caller shall order free after all uses
of the handle by other calls, including cancel, and shall keep the callback
and its context valid through completion. When a callback uses a session,
the application shall coordinate that session's lifetime and detect stale
results after media changes.

## 6 Public data types

### 6.1 `xld_ripper_device_info`

The character arrays contain null-terminated UTF-8 strings. Unavailable
values, including properties that cannot be represented in their arrays,
may be empty. Bytes after the first null character are unspecified.

| Member | Type | Offset | Meaning |
| --- | --- | ---: | --- |
| `registry_id` | `uint64_t` | 0 | IOKit registry entry ID from enumeration, or `0` when unavailable. |
| `media_path` | `char[64]` | 8 | Current `/dev/` media path captured by enumeration. An empty string denotes no selectable CD media. |
| `vendor` | `char[128]` | 72 | Vendor property. |
| `product` | `char[128]` | 200 | Product property. |
| `firmware` | `char[64]` | 328 | Firmware revision property. |

### 6.2 `xld_ripper_disc_info`

| Member | Type | Offset | Meaning |
| --- | --- | ---: | --- |
| `track_count` | `uint32_t` | 0 | Number of TOC tracks, including data tracks and excluding HTOA. |
| `session_count` | `uint32_t` | 4 | Final TOC session number. |
| `leadout_frame` | `int64_t` | 8 | Exclusive disc-relative frame position of the final lead-out. |
| `htoa_frames` | `int64_t` | 16 | Track 1 INDEX 01 position if track 1 is audio. `0` means no HTOA interval. |
| `accuraterip_tracks` | `uint32_t` | 24 | Number of tracks in the AccurateRip layout, or `0` when unsupported. |
| `accuraterip_id1` | `uint32_t` | 28 | First AccurateRip TOC identifier. |
| `accuraterip_id2` | `uint32_t` | 32 | Second AccurateRip TOC identifier. |
| `accuraterip_cddb_id` | `uint32_t` | 36 | CDDB TOC identifier used by AccurateRip. |

When `accuraterip_tracks` is `0`, the three ID fields returned by
`xld_ripper_disc_get_info` are `0`. See §13.1 for eligible layouts and
identifier calculations.

### 6.3 `xld_ripper_track_info`

| Member | Type | Offset | Meaning |
| --- | --- | ---: | --- |
| `number` | `uint32_t` | 0 | TOC track number in `1..track_count`. |
| `session` | `uint32_t` | 4 | Session number assigned by the TOC. |
| `is_audio` | `uint32_t` | 8 | `1` for audio, `0` for data. |
| `pre_emphasis` | `uint32_t` | 12 | `1` if the audio track has the original TOC pre-emphasis flag. Always `0` for data tracks. |
| `digital_copy_permitted` | `uint32_t` | 16 | Value of the TOC digital-copy-permitted flag. |
| `index1_frame` | `int64_t` | 24 | Inclusive start of the track's TOC interval. |
| `end_frame` | `int64_t` | 32 | Exclusive end of the track's TOC interval. Within a session it includes any INDEX 00 pregap of the next track. |
| `pregap_frames` | `int64_t` | 40 | `-1` if unknown, `0` if known absent, positive for the detected or TOC-derived length. |

Track 1's initial `pregap_frames` is its `index1_frame`, even if it is a
data track. All other tracks start with `-1`. Where the length is known, the
pregap covers `[index1_frame - pregap_frames, index1_frame)`. Probing a
pregap updates this information and leaves the TOC interval as defined in §4.

### 6.4 `xld_ripper_options`

All ranges in this table are inclusive.

| Member | Type | Offset | Default | Allowed values and effects |
| --- | --- | ---: | ---: | --- |
| `mode` | `uint32_t` | 0 | 0 | `XLD_RIPPER_SECURE` (`0`) uses XLD sector verification and rereads. `XLD_RIPPER_BURST` (`1`) bypasses Secure verification. |
| `c2_policy` | `uint32_t` | 4 | 0 | `XLD_RIPPER_C2_OFF` (`0`) disables C2. `XLD_RIPPER_C2_REQUIRED` (`1`) requires a supported C2 read and is valid only in Secure mode. |
| `read_offset_frames` | `int32_t` | 8 | 0 | `-8192..8192`. Added to the physical read position as in §4. |
| `max_retries` | `uint32_t` | 12 | 20 | `0..100`. Configures the XLD Secure engine retry limit. The engine ignores it in Burst mode. |
| `speed_control` | `uint32_t` | 16 | 0 | `0` keeps the current drive speed. `1` requests an initial speed and permits Secure adaptive speed changes. |
| `max_speed_x` | `uint32_t` | 20 | 0 | `0` requests the drive maximum when enabled. `1..52` requests a soft limit in multiples of 1×. This field shall be `0` when `speed_control` is `0`. |

The Secure retry limit is an engine parameter and may apply to multiple
engine loops per sector. The native read wrapper in both modes has a
separate budget of 20 failed requests per invocation. It stops on
`ECANCELED`, `ENXIO`, or `ENODEV` without exhausting that budget.

With speed control enabled, extraction first obtains the original speed
and requests the configured speed. The drive may select a higher or lower
setting. For example, a 4× request can select 10×. The reported setting
does not measure extraction throughput. Session options retain the request.

The library attempts to restore the previous setting on exit, including
cancellation and errors, if it obtained the original speed. Failure to
obtain or set the initial speed prevents streaming. A later speed-control
failure can accompany complete PCM. A difference between requested and
reported speed alone does not set `speed_errno` or fail extraction.

During restoration, two consecutive readings at the original setting
allow the library to skip the write. For rounded whole-speed reports
such as 2822 or 2823 kB/s (16×), it requests the corresponding drive
step first. It retries with the higher raw value only if all three
subsequent readings fall below the original. A failed readback during
restoration does not itself set `speed_errno`.

### 6.5 `xld_ripper_progress`

| Member | Type | Offset | Meaning |
| --- | --- | ---: | --- |
| `frames_done` | `uint64_t` | 0 | Frames accepted by a callback that returned `0`, or discarded when the callback is null. |
| `frames_total` | `uint64_t` | 8 | Requested output length in PCM frames. |
| `read_attempts` | `uint64_t` | 16 | Native CD read requests in this extraction, including read-ahead, cache, required C2 probes, and AccurateRip context reads. |
| `failed_attempts` | `uint64_t` | 24 | Native read errors and short reads, including recovered failures. A cancellation check that skips the request counts in neither native counter. |
| `retried_sectors` | `uint32_t` | 32 | Sector visits flagged by XLD as retried or damaged. A visit with both flags contributes one. |
| `jitter_events` | `uint32_t` | 36 | Sector visits flagged by XLD as jitter events. |
| `damaged_sectors` | `uint32_t` | 40 | Sector visits for which XLD selected an unconfirmed candidate. |
| `last_problem_lsn` | `int32_t` | 44 | Most recently recorded failed read start, damaged sector, or jitter LSN. `-1` means no such location. |
| `last_damaged_lsn` | `int32_t` | 48 | Most recent unconfirmed sector candidate's LSN, or `-1`. |
| `last_system_errno` | `int32_t` | 52 | Most recent native read failure's error code, including recovered failures. `0` if none. |
| `track` | `uint32_t` | 56 | Requested track number, with `0` denoting HTOA during or after an admitted HTOA extraction. Also `0` in the initial snapshot. |
| `running` | `uint32_t` | 60 | `1` from admission to final progress publication. `0` otherwise. |

Counters describe the extraction, including auxiliary reads, and can count
separate visits to the same physical sector. Each new extraction starts
with counters at zero. Before the first extraction all fields are zero
except the two LSN fields, which are `-1`. Progress is published at
admission, after each accepted or discarded PCM block, and once more at
completion. In a PCM callback, the current block has yet to contribute to
`frames_done`. `frames_done == frames_total` can precede validation and
cleanup. Use the returned result's `complete` field to determine whether
the checksums are available.

### 6.6 `xld_ripper_result`

| Member | Type | Offset | Meaning |
| --- | --- | ---: | --- |
| `complete` | `uint32_t` | 0 | `1` when all requested PCM and the applicable checksums are available. |
| `crc32` | `uint32_t` | 4 | CRC-32 of the PCM byte stream. |
| `crc32_skip_zero` | `uint32_t` | 8 | XLD/EAC CRC-32 omitting individual zero channel samples. |
| `accuraterip_status` | `uint32_t` | 12 | Verification classification from §13.5. |
| `ar_v1` | `uint32_t` | 16 | Unshifted AccurateRip v1 checksum if applicable. |
| `ar_v2` | `uint32_t` | 20 | Unshifted AccurateRip v2 checksum if applicable. |
| `ar_v1_confidence` | `uint32_t` | 24 | Confidence of the direct v1 match if present, otherwise of the selected shifted v1 match, or `0`. |
| `ar_v2_confidence` | `uint32_t` | 28 | Confidence of the direct v2 match if present, otherwise of the selected shifted v2 match, or `0`. |
| `ar_total_submissions` | `uint32_t` | 32 | Sum of this track's confidence bytes over the loaded dBAR records. |
| `ar_v1_pressing_offset` | `int32_t` | 36 | Selected nonzero v1 pressing shift in PCM frames, or `0` if absent. |
| `ar_v2_pressing_offset` | `int32_t` | 40 | Selected nonzero v2 pressing shift in PCM frames, or `0` if absent. |
| `ar_v1_pressing_crc` | `uint32_t` | 44 | Shifted v1 checksum for the selected v1 offset, or `0` if absent. |
| `ar_v2_pressing_crc` | `uint32_t` | 48 | Shifted v2 checksum for the selected v2 offset, or `0` if absent. |
| `speed_errno` | `int32_t` | 52 | Speed setup, adaptive change, or restore error, or `0`. A restore error takes precedence over earlier speed errors. |
| `padding_frames` | `uint64_t` | 56 | Number of emitted frames zero-filled by the bounds rule in §4. |
| `progress` | `xld_ripper_progress` | 64 | Final progress for this invocation, or the initial empty progress shape if admission failed. |

When `complete == 0`, the checksum, AccurateRip and padding fields are
zero and shall be treated as unavailable. The progress and speed diagnostics
remain available. Decoded PCM delivered before an error can remain in the
caller's output. When a complete result has no applicable AccurateRip
layout or is for HTOA, its AccurateRip fields are zero. A complete result
with `NO_DATA` supplies `ar_v1` and `ar_v2`, with all database match fields
zero. A nonzero pressing offset is the presence indicator for its shifted
checksum. A direct match for the same version can take precedence while
that shifted checksum and offset remain populated.

## 7 Library identity functions

### 7.1 `xld_ripper_api_version`

```c
uint32_t xld_ripper_api_version(void);
```

**Returns.** The ABI value compiled into the loaded library, encoded as in
§2. A program built and run against the same ABI obtains
`XLD_RIPPER_API_VERSION`.

### 7.2 `xld_ripper_version`

```c
const char *xld_ripper_version(void);
```

**Returns.** A non-null pointer to the library's null-terminated release
string in `major.minor.patch` form, `"0.1.3"` for this release. The storage
belongs to the library. It shall be treated as read-only and is valid while
the library is loaded.

### 7.3 `xld_ripper_status_string`

```c
const char *xld_ripper_status_string(xld_ripper_status status);
```

**Returns.** A non-null pointer to a null-terminated English diagnostic
for each defined status in §3.1. Every other value, including negative
values, returns `"unknown status"`. The storage belongs to the library
and shall be treated as read-only while the library is loaded. Applications
shall use the numeric status for control flow.

## 8 Device list functions

### 8.1 `xld_ripper_device_list_create`

```c
xld_ripper_status xld_ripper_device_list_create(
    xld_ripper_device_list **list, xld_ripper_error *error);
```

**Constraints.** `list` shall point to writable handle storage. `error`
may be null. The prior value of `*list` is ignored.

**Description.** Creates an immutable snapshot of IOKit CD drives and
selectable CD media. An entry may represent a drive without media or
selectable media unmatched to an enumerated drive. A successful empty
enumeration produces a live list of length zero.

**Returns.** `OK` transfers ownership of the list through `*list`. A null
`list` yields `INVALID_ARGUMENT`. Failure to allocate the list or
enumeration storage yields `NO_MEMORY`. Failure of an IOKit enumeration
yields `IO`. On failure `*list` is null if `list` is non-null.
If supplied, `error` has `system_errno = 0` and `sector_lsn = -1`.

### 8.2 `xld_ripper_device_list_count`

```c
size_t xld_ripper_device_list_count(const xld_ripper_device_list *list);
```

**Returns.** The number of entries in the snapshot, or zero for a null
`list`.

### 8.3 `xld_ripper_device_list_get`

```c
xld_ripper_status xld_ripper_device_list_get(
    const xld_ripper_device_list *list, size_t index,
    xld_ripper_device_info *info);
```

**Constraints.** `list` and `info` are required. `index` is zero-based and
shall be less than `xld_ripper_device_list_count(list)`.

**Returns.** `OK` and a copy of the selected entry in `*info` on success.
`INVALID_ARGUMENT` on a null argument or an out-of-range index, with no
write to `*info`.

### 8.4 `xld_ripper_device_list_free`

```c
void xld_ripper_device_list_free(xld_ripper_device_list *list);
```

**Description.** Releases the snapshot. A null `list` is a no-op. The
caller shall have ended all concurrent reads before releasing it.

## 9 Session and TOC functions

### 9.1 `xld_ripper_session_open`

```c
xld_ripper_status xld_ripper_session_open(
    const char *media_path, xld_ripper_session **session,
    xld_ripper_error *error);
```

**Constraints.** `media_path` shall point to a null-terminated
`/dev/diskN` or `/dev/rdiskN` string in which `N` consists of one to ten
ASCII decimal digits. Partitions and additional suffixes are invalid.
`session` is required and may contain any prior value. `error` may be null.

**Description.** Matches the BSD name to a current `IOCDMedia` registry
entry, opens the medium read-only, and parses a TOC as described in §4.
After a failed ordinary open the library tries a nonblocking open. If that
open returns `EBUSY` for a block-device path, it tries the corresponding
raw-device path. A change to the registry entry during open prevents
success. A new session starts with the default options from §6.4, C2
capability `XLD_RIPPER_C2_UNKNOWN`, an empty database, and initial progress
from §6.5.

**Returns.** `OK` transfers ownership through `*session`.
`INVALID_ARGUMENT` indicates a null required pointer or malformed path.
`NO_DEVICE` indicates a missing or replaced medium. `UNSUPPORTED`
indicates an IOKit service that does not conform to `IOCDMedia`.
`INVALID_TOC` indicates a missing, incorrectly typed, or rejected TOC.
Native open and setup failures are mapped by §3.1, including
`NO_MEMORY` for track table or session allocation failure. On failure,
`*session` is null if `session` is non-null. `error.sector_lsn` is `-1`.
`error.system_errno` carries the backend error when open or TOC parsing
fails, and is `0` for argument errors and failures creating the session
after the backend opens.

### 9.2 `xld_ripper_session_close`

```c
xld_ripper_status xld_ripper_session_close(xld_ripper_session *session);
```

**Constraints.** The caller shall follow the destruction rules in §5.

**Returns.** `INVALID_ARGUMENT` for a null handle. `BUSY` if the session
is extracting, with the handle still live. Otherwise the function
releases the backend descriptor, loaded database, and session storage,
invalidates the handle, and returns `OK`. No separate descriptor-close
diagnostic is returned.

### 9.3 `xld_ripper_disc_get_info`

```c
xld_ripper_status xld_ripper_disc_get_info(
    xld_ripper_session *session, xld_ripper_disc_info *info);
```

**Returns.** `INVALID_ARGUMENT` if either argument is null, with no write
to `*info`. Otherwise writes a copy of the TOC summary from session open
and returns `OK`. The copy is available while an extraction is running.

### 9.4 `xld_ripper_track_get_info`

```c
xld_ripper_status xld_ripper_track_get_info(
    xld_ripper_session *session, uint32_t track, xld_ripper_track_info *info);
```

**Constraints.** `track` shall be in `1..track_count`. This includes data
tracks.

**Returns.** `OK` and a copy of the specified track's information,
including the latest known pregap. A null pointer or out-of-range track,
including `0`, yields `INVALID_ARGUMENT` with no write to `*info`. The
copy is available while an extraction is running.

### 9.5 `xld_ripper_track_probe_pregap`

```c
xld_ripper_status xld_ripper_track_probe_pregap(
    xld_ripper_session *session, uint32_t track, xld_ripper_error *error);
```

**Constraints.** `session` is required, `track` shall be in
`1..track_count`, and `error` may be null. Tracks after track 1 require
an audio predecessor in the same session.

**Description.** For audio track 1, confirms the existing TOC-derived
value without a device read. For a later eligible audio track, examines
Sub-Q near the track boundary and stores the detected length in PCM
frames. The implementation checks the Q CRC and can recognize a drive
that supplies binary rather than BCD time fields. Obtain the stored
length via `xld_ripper_track_get_info`. A failed probe preserves the
prior length.

**Returns.** `INVALID_ARGUMENT` for a null session or bad track number.
`BUSY` if a valid request observes an active extraction, before the track
type and Q layout are checked. `UNSUPPORTED` with `ENOTSUP` for a data
track or an ineligible predecessor. `OK` if the pregap is already known
from the track 1 TOC entry or the scan succeeds. Allocation or read
failures use the mapping in §3.1. A scan that fails to determine a length
from the returned Q data can yield `IO` with `EIO`. The error LSN is
the failed request start when available, and `-1` otherwise.

## 10 Configuration and C2 functions

### 10.1 `xld_ripper_options_init`

```c
void xld_ripper_options_init(xld_ripper_options *options);
```

**Description.** Writes all fields to their defaults from §6.4. A null
`options` is a no-op.

### 10.2 `xld_ripper_session_set_options`

```c
xld_ripper_status xld_ripper_session_set_options(
    xld_ripper_session *session, const xld_ripper_options *options);
```

**Constraints.** Both pointers are required. All field values and
combinations shall satisfy §6.4.

**Returns.** `INVALID_ARGUMENT` for a null pointer or invalid option set,
even during extraction. Valid input yields `BUSY` if the session is
extracting. Otherwise copies the whole structure and returns `OK`. On
failure the previous settings remain in effect. Device capability and
speed are checked when used.

### 10.3 `xld_ripper_session_get_options`

```c
xld_ripper_status xld_ripper_session_get_options(
    xld_ripper_session *session, xld_ripper_options *options);
```

**Returns.** `INVALID_ARGUMENT` if either argument is null, with no write
to `*options`. Otherwise copies the session's current options and returns
`OK`. The copy is available while an extraction is running.

### 10.4 `xld_ripper_session_probe_c2`

```c
xld_ripper_status xld_ripper_session_probe_c2(
    xld_ripper_session *session, uint32_t *capability,
    xld_ripper_error *error);
```

**Constraints.** `session` and `capability` are required. `error` may be
null.

**Description.** In the absence of a cached conclusion, requests one
sector starting at the first audio track's INDEX 01, including the
294-byte C2 error flag area. A full response establishes C2 support for
this session regardless of the flag values. The result describes the
device interface's ability to return the flag area. `OK` is insufficient
to establish the accuracy of the flags. The capability values are
`XLD_RIPPER_C2_UNKNOWN` (`0`), `XLD_RIPPER_C2_SUPPORTED` (`1`), and
`XLD_RIPPER_C2_UNSUPPORTED` (`2`).

| Condition | Status suffix | `*capability` | Error detail besides status |
| --- | --- | --- | --- |
| Null required pointer | `INVALID_ARGUMENT` | No write | `0`, `-1` |
| Active extraction | `BUSY` | `UNKNOWN` | `0`, `-1` |
| Full C2 response or cached support | `OK` | `SUPPORTED` | `0`, `-1` |
| Native error mapped to `UNSUPPORTED` | `UNSUPPORTED` | `UNSUPPORTED`, cached | Native error and probed LSN |
| Cached lack of C2 support | `UNSUPPORTED` | `UNSUPPORTED` | `ENOTSUP`, `-1` |
| No audio tracks | `UNSUPPORTED` | `UNKNOWN` | `0`, `-1` |
| Other native failure | §3.1 mapping | `UNKNOWN` | Native error and probed LSN |

The last column gives `system_errno` followed by `sector_lsn`.
The explicit probe is independent of the configured C2 policy.

## 11 Extraction functions

### 11.1 `xld_ripper_pcm_callback`

```c
typedef int (*xld_ripper_pcm_callback)(
    const int16_t *pcm, size_t frames, void *context);
```

**Invocation.** Called synchronously on the thread executing
`xld_ripper_extract_track`. `pcm` addresses `2 * frames` read-only samples
in the order defined in §4. It is valid until the callback returns. The
callback shall copy `frames * XLD_RIPPER_BYTES_PER_FRAME` bytes to retain
the block. `frames` is positive. This release emits blocks of 4096 frames,
with a shorter final block when needed. The application shall accept
arbitrary positive block lengths.

**Returns.** `0` accepts the whole block. Any nonzero value terminates
extraction with `OUTPUT_ERROR`. The failed block contributes zero frames
to `frames_done`. A callback that writes part of a block shall handle any
cleanup of its own output. A callback may call the getters and request
cancellation as described in §5.

### 11.2 `xld_ripper_extract_track`

```c
xld_ripper_status xld_ripper_extract_track(
    xld_ripper_session *session, uint32_t track,
    xld_ripper_pcm_callback callback, void *context,
    xld_ripper_result *result, xld_ripper_error *error);
```

**Constraints.** A live `session` is required. `track` ranges from `0`
through `track_count`. `0` requests HTOA. `callback`, `context`, `result`,
and `error` may be null. A null callback discards the PCM and computes
the same checksums and diagnostics. In that case `context` is unused.

**Description.** Performs a synchronous extraction as defined in §4.
If admission succeeds, it clears a previous cancellation request, resets
progress, and uses the session's current options and dBAR data. With
`XLD_RIPPER_C2_REQUIRED`, a failed C2 probe ends the operation with the
probe status. The library reads and delivers ordered PCM blocks after
initialization succeeds. It may read additional context for AccurateRip
before emitting PCM or after emitting the final block. Additional read
errors may terminate the extraction. The library publishes final progress
after any speed restoration attempt. Already delivered PCM belongs to
the caller.

**Returns before admission.** A null session or track above
`track_count` yields `INVALID_ARGUMENT`. A data track, an empty HTOA
interval, or another zero-length track yields `UNSUPPORTED`. These checks
precede the `BUSY` check for an active extraction. On any such return,
the supplied result fields are zero except
`result.progress.last_problem_lsn` and `last_damaged_lsn`, which are `-1`.
Session progress is unaffected.

**Returns after admission.** `OK` is a complete extraction without any
recorded unconfirmed sector or higher-priority error. `DAMAGED` is a
complete extraction with unconfirmed sectors. For `DAMAGED`,
`error.sector_lsn` records the last damaged LSN and `error.system_errno`
is `0`. `OUTPUT_ERROR` indicates callback rejection and has error detail
`0`, `-1`. Other failures include the required C2 probe status,
`NO_MEMORY`, `CANCELLED`, and native failures mapped as in §3.1. A
non-null `result` always contains the final progress for this extraction.

If an error already occurred during setup or streaming, that status
takes precedence. Otherwise a speed failure takes precedence over final
cancellation and damage reporting. If the operation still qualifies for
`OK`, a pending cancellation takes precedence over `DAMAGED` and
clears the complete result. `speed_errno` is reported independently of
status. Both `OK` and `DAMAGED` imply `complete == 1`. An error reported
only by adaptive speed control or restoration may also have
`complete == 1`. `frames_done == frames_total` may still accompany
`complete == 0`, for example on a failed auxiliary read or cancellation
observed after the last block. The application shall wait for return
and consult `complete` before consuming checksums.

### 11.3 `xld_ripper_cancel`

```c
void xld_ripper_cancel(xld_ripper_session *session);
```

**Description.** Requests cooperative cancellation of the extraction
active when the request is recorded. If `session` is null or idle the
call is a no-op. The request is checked before device reads, before
emitting PCM and at normal completion. Any in-flight kernel operation or
callback may run to completion. A request made before the next extraction
is admitted has no effect on that next extraction. The cancellation flag
set by an active request persists until a new extraction is admitted.
In this release an idle pregap or C2 probe that needs a device read may
therefore return `CANCELLED` with `ECANCELED` after an earlier
cancellation. A probe answered from the TOC or a cached C2 conclusion
can still return that result. The caller shall wait for the extraction
function to return before destroying its session or context.

### 11.4 `xld_ripper_get_progress`

```c
xld_ripper_status xld_ripper_get_progress(
    xld_ripper_session *session, xld_ripper_progress *progress);
```

**Returns.** `INVALID_ARGUMENT` if either argument is null, with no write
to `*progress`. Otherwise returns `OK` and writes the most recently
published progress snapshot, including the initial values before the first
extraction. See §6.5 for publication points and field meanings.

## 12 AccurateRip data and query functions

### 12.1 dBAR records

A dBAR payload is one or more complete consecutive records for the same
TOC, up to `XLD_RIPPER_ACCURATERIP_MAX_BYTES` bytes. For
`N = accuraterip_tracks` in `1..99`, each record is `13 + 9*N` bytes.
All multi-byte integers in the records are unsigned little-endian values
and may be unaligned.

| Offset in record | Bytes | Field |
| --- | ---: | --- |
| `0` | 1 | Track count `N`. |
| `1` | 4 | `accuraterip_id1`. |
| `5` | 4 | `accuraterip_id2`. |
| `9` | 4 | `accuraterip_cddb_id`. |
| `13 + 9*(t-1)` | 1 | Confidence for track `t` in `1..N`. |
| `14 + 9*(t-1)` | 4 | AccurateRip checksum for track `t`. |
| `18 + 9*(t-1)` | 4 | Offset-detection checksum for track `t`. |

Validation checks the length limit, nonempty whole record count, and
equality of the track count and three TOC IDs in every record. Zero
confidence or zero checksum values are valid encodings. Validation
establishes structural compatibility with the supplied identifiers.
Audio matching occurs during extraction.

### 12.2 `xld_ripper_accuraterip_data_validate`

```c
xld_ripper_status xld_ripper_accuraterip_data_validate(
    const xld_ripper_disc_info *disc, const void *data, size_t size);
```

**Constraints.** `disc` shall point to a `xld_ripper_disc_info`.
`data` shall address `size` readable bytes and `size` shall be nonzero.

**Returns.** `INVALID_ARGUMENT` for a null input pointer or zero size.
Otherwise `UNSUPPORTED` if `disc->accuraterip_tracks` is zero.
An out-of-range positive track count or a failure of the checks in §12.1
yields `INVALID_ACCURATERIP`. A valid payload yields `OK`. This function
reads only the four AccurateRip fields of `disc` to identify the payload
and can be called without a session.

### 12.3 `xld_ripper_session_set_accuraterip_data`

```c
xld_ripper_status xld_ripper_session_set_accuraterip_data(
    xld_ripper_session *session, const void *data, size_t size);
```

**Constraints.** `session` is required. `data == NULL` with `size == 0`
requests removal of existing data. Otherwise `data` shall address `size`
readable bytes and `size` shall be nonzero.

**Returns.** `INVALID_ARGUMENT` for a null session or when exactly one of
`data` and `size` is zero. Otherwise `BUSY` if an extraction is active.
An idle clear request always yields `OK`. Loading data into an idle
session without an eligible layout yields `UNSUPPORTED`. Failure to
allocate the database object yields `NO_MEMORY`. Data that fails
validation yields `INVALID_ACCURATERIP`. On `OK` the library replaces the
database with its own parsed representation or clears it. The caller may
release the source bytes after return. On failure the previous database
remains in effect.

### 12.4 `xld_ripper_accuraterip_callback`

```c
typedef void (*xld_ripper_accuraterip_callback)(
    xld_ripper_status status, int32_t http_status,
    const void *data, size_t size, void *context);
```

**Invocation.** Called once per successfully started query, on a background
Foundation delegate queue. The call may occur before start returns. On
`OK`, `data` is the validated dBAR response of positive length `size`.
The bytes are read-only and valid until this callback returns. Copy or
load them into a suitably synchronized idle session during the callback
if needed afterwards. On other statuses the callback receives
`data == NULL` and `size == 0`. `http_status` is the recorded HTTP response
code, or `0` before any HTTP response has been recorded. This includes
the redirect response code when a redirect is refused.

| Status suffix | Completion condition |
| --- | --- |
| `OK` | HTTP 200 with a valid nonempty dBAR response. |
| `ACCURATERIP_NOT_FOUND` | HTTP 404. |
| `ACCURATERIP_NETWORK_ERROR` | Failed transport, timeout, blocked redirect, absent HTTP 200 response, or other unacceptable HTTP status. |
| `INVALID_ACCURATERIP` | Excessive length, empty HTTP 200 body, or dBAR validation failure. |
| `CANCELLED` | Foundation reports cancellation before another error classification is recorded. |

An already classified HTTP, redirect, or size error takes precedence
over a later transport cancellation event. `http_status` can be nonzero
on failure, including cancellation after receipt of response headers.

### 12.5 `xld_ripper_accuraterip_query_start`

```c
xld_ripper_status xld_ripper_accuraterip_query_start(
    const xld_ripper_disc_info *disc,
    xld_ripper_accuraterip_callback callback, void *context,
    xld_ripper_accuraterip_query **query);
```

**Constraints.** `disc`, `callback`, and `query` are required.
`disc->accuraterip_tracks` shall be in `1..99` for a supported lookup.
`context` may be null. The caller shall arrange for the callback and its
context to be usable before entry, even if completion precedes return.

**Description.** Copies the supplied TOC snapshot. Starts a Foundation
request with 15-second request and resource timeout settings. The
initial URL is computed with this format, using unsigned decimal track
count and lower-case hexadecimal IDs.

```text
http://www.accuraterip.com/accuraterip/%x/%x/%x/dBAR-%03u-%08x-%08x-%08x.bin
```

The three directory digits are from bits 3–0, 7–4, and 11–8 of
`accuraterip_id1`, in that order. The remaining arguments are
`accuraterip_tracks`, `accuraterip_id1`, `accuraterip_id2`, and
`accuraterip_cddb_id`. The host application's transport policy applies
to requests to this endpoint. The session is ephemeral, with cookie and
credential storage disabled. Redirects are accepted only to
`www.accuraterip.com` with no user or password and either the default
port or the corresponding explicit port (HTTP 80 or HTTPS 443). An
HTTP response may redirect to HTTP or HTTPS. An HTTPS response may
redirect to HTTPS. An advertised or received body exceeding the dBAR
limit for an HTTP 200 response ends the query with `INVALID_ACCURATERIP`.

**Returns.** `INVALID_ARGUMENT` for a null required argument or a track
count greater than 99. Otherwise a track count of zero yields
`UNSUPPORTED`. Failure to create the query or its task yields
`NO_MEMORY`. On failure, `*query` is null if `query` is non-null, and no
callback is scheduled. `OK` transfers ownership of a handle through
`*query` and has no implication for the eventual lookup result. Complete
or discard the result in the callback, and release the handle with
`xld_ripper_accuraterip_query_free`.

### 12.6 `xld_ripper_accuraterip_query_cancel`

```c
void xld_ripper_accuraterip_query_cancel(xld_ripper_accuraterip_query *query);
```

**Description.** Requests cancellation of the associated asynchronous
task. A null handle is a no-op. Cancellation is best-effort and can race
with completion, including successful completion. The one completion
callback still occurs for a started query. The caller retains ownership
of the handle and shall preserve the callback's context through return
from the callback.

### 12.7 `xld_ripper_accuraterip_query_free`

```c
void xld_ripper_accuraterip_query_free(xld_ripper_accuraterip_query *query);
```

**Description.** Releases the caller's ownership of the handle. A null
handle is a no-op. An outstanding query proceeds to its callback
independently of this release. To request cancellation, call the cancel
function while the handle is still live. See §5 for synchronization
requirements.

## 13 Checksum and verification rules

### 13.1 TOC eligibility and identifiers

The supported AccurateRip layouts are a single session of audio, and a
two-session CD Extra with all audio tracks in the first session and one
trailing data track in the second. Let `T` be the total track count, `N`
the number of eligible audio tracks, `s_i` the INDEX 01 LSN of track `i`
for `i` in `1..T`, and `L` the final lead-out LSN of the whole disc.
All positions in these formulas are the uncorrected TOC positions.
Use integer division and unsigned 32-bit arithmetic.

```text
accuraterip_tracks  = N
accuraterip_id1     = L + sum(s_i, i = 1..N)
accuraterip_id2     = L*(N+1) + sum(max(s_i, 1)*i, i = 1..N)
digit_sum          = sum(decimal_digit_sum(floor(s_i/75) + 2), i = 1..T)
duration           = floor(L/75) - floor(s_1/75)
accuraterip_cddb_id = ((digit_sum % 255) << 24) | (duration << 8) | T
```

### 13.2 PCM CRC-32

Both CRC-32 accumulators start at `0xffffffff`, use the reflected
polynomial `0xedb88320`, and XOR `0xffffffff` after the last byte.
For each byte, XOR it into the low eight bits of the accumulator and
apply eight iterations of a right shift, XORing the polynomial when
the prior low bit was one. `crc32` includes every byte of the emitted
PCM. For `crc32_skip_zero`, process the same stream in order, omitting
both bytes of each zero-valued 16-bit channel sample. A nonzero channel
sample contributes both bytes, including any zero byte within it.
Offset padding contributes to the ordinary CRC and is skipped in the
zero-excluding CRC. The CRCs cover the same logical stream when a null
PCM callback discards it.

### 13.3 Direct AccurateRip checksums

Compute direct v1 and v2 checksums for an eligible track even when no
dBAR data is loaded. With `n` output frames, let `i` be an output frame
index from zero, and let `word_i` have the unsigned 16-bit left sample's
bit pattern in its low half and the right sample's bit pattern in its high
half. Use the following inclusive bounds.

```text
first = 2939             if the track is track 1, otherwise 0
last  = n - 1 - 2940     if the track is track N, otherwise n - 1
p_i   = uint64(word_i) * (i + 1)
AR v1 = sum(low32(p_i),             first <= i <= last) mod 2^32
AR v2 = sum(low32(p_i) + high32(p_i), first <= i <= last) mod 2^32
```

When both exclusions apply, apply both bounds. An empty sum is zero.
The multiplier retains the original track index even when leading
frames are excluded. These checksums include any zero padding in the
output at its logical position.

### 13.4 Database matching and different pressings

The per-track lookup uses each record's confidence byte. A zero
confidence contributes no eligible entry. For duplicate checksum keys
with positive confidence, the last occurrence supplies the confidence
for that key. The offset-detection table also excludes checksum key
zero. The total submissions field sums every record's confidence
byte, including records whose keys repeat.

For an eligible track of at least `455 * 588` frames with a positive
confidence record, the library also checks for a different pressing.
It scans shifts `d` in ascending order from `-2352` through `2351`
and collects up to 20 nonzero shifts. For each shift the offset-detection
checksum is the sum modulo `2^32` of
`word_(450*588+d+j) * (j+1)` for `j` in `0..587` within the track
stream. A nonzero checksum present in the offset-detection table
selects that nonzero shift as a candidate.

For each candidate, v1 and v2 use the same bounds and weights as the
direct checksums, taking the sample for logical index `i` from index
`i+d` in the offset-corrected stream. Before the first emitted frame,
the library can use up to four sectors of preceding context for tracks
after track 1. After the final emitted frame it can use up to four
sectors of following context for tracks before the last eligible track.
The continuous audio bounds in §4 apply to those reads. An attempted
context read can fail the extraction. Pressing shifts change only the
verification calculation.

For each version with shifted matches, the reported offset and shifted
checksum come from the candidate with the highest available confidence.
Equal confidence selects the earlier candidate in scan order. When a
direct match also exists for that version, its confidence takes
precedence over the shifted match's confidence. The shifted checksum
and offset can still be present.

### 13.5 AccurateRip result classification

These constants have the prefix `XLD_RIPPER_AR_`. They are values of
`result.accuraterip_status` when `result.complete == 1`.

| Suffix | Value | Condition |
| --- | ---: | --- |
| `NOT_APPLICABLE` | 0 | HTOA or a layout without an eligible AccurateRip track. |
| `NO_DATA` | 1 | Eligible track with no dBAR data loaded. |
| `TRACK_NOT_FOUND` | 2 | Data loaded, with no positive confidence for the track. |
| `MISMATCH` | 3 | Positive confidence for the track, with no matching direct or shifted checksum. |
| `MATCH_V1` | 4 | Direct v1 match only among the direct checksums. |
| `MATCH_V2` | 5 | Direct v2 match only among the direct checksums. |
| `MATCH_BOTH` | 6 | Both direct checksums match. |
| `PRESSING_V1` | 7 | No direct match. A shifted v1 match exists and a shifted v2 match is absent. |
| `PRESSING_V2` | 8 | No direct match. A shifted v2 match exists and the selected v1 shift is absent or differs. |
| `PRESSING_BOTH` | 9 | No direct match. Both versions have the same selected nonzero shift. |

Direct matches take precedence over shifted matches in the classification.
`MISMATCH`, `TRACK_NOT_FOUND`, `NO_DATA`, and `NOT_APPLICABLE` are
verification outcomes on otherwise complete extraction. Inspect the
separate extraction status for drive, output, speed, or damage reporting.
