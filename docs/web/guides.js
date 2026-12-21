const guides = [
    {
        id: "install",
        title: ["Build and link", "构建与链接"],
        summary: ["Install the library and link a C application on macOS.", "安装库并在 macOS 上链接 C 应用。"],
        sections: [
            {
                title: ["Install into a local prefix", "安装到本地目录"],
                text: [
                    "Run from the source tree with Xcode or Command Line Tools and CMake 3.20 or later. The default deployment target is macOS 11.0. Enable the CLI to discover the media path you will use in the examples.",
                    "在源码目录中运行。需要 Xcode 或 Command Line Tools，以及 CMake 3.20 或更新版本。默认部署目标为 macOS 11.0。启用 CLI 后可查询示例所需的介质路径。",
                ],
                language: "Shell",
                code: `cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DLIBXLDRIPPER_BUILD_CLI=ON
cmake --build build --parallel
cmake --install build --prefix "$PWD/_install"
_install/bin/xld-rip --version
_install/bin/xld-rip devices`,
            },
            {
                title: ["Import the CMake target", "导入 CMake 目标"],
                text: [
                    "Configure the consuming app with `CMAKE_PREFIX_PATH` set to the install prefix. The optional `libxldripper::ripper-static` target propagates the required macOS frameworks.",
                    "配置应用时令 `CMAKE_PREFIX_PATH` 指向安装前缀。可选静态目标 `libxldripper::ripper-static` 会传递所需的 macOS 框架。",
                ],
                language: "CMake",
                code: `find_package(libxldripper ${documentationVersion.release} CONFIG REQUIRED)
add_executable(my_ripper main.c)
target_link_libraries(my_ripper PRIVATE libxldripper::ripper)`,
            },
        ],
        related: ["abi", "xld_ripper_api_version", "inspect-disc"],
    },
    {
        id: "inspect-disc",
        title: ["Inspect a disc", "读取光盘 TOC"],
        summary: ["Enumerate CD drives, choose a media path, and print the track intervals.", "枚举光驱、选择介质路径，并输出每条轨的起止帧。"],
        language: "C",
        sections: [
            {
                title: ["Discover media and read the TOC", "枚举介质并读取 TOC"],
                text: [
                    "Run without arguments to see the device snapshot. Pass one current media path to open a session. Track numbers start at 1 and include data tracks, with exclusive end frames.",
                    "无参数运行可打印设备快照。传入当前介质路径可打开会话。TOC 轨号从 1 开始，含数据轨，轨道末帧为排他边界。",
                ],
                language: "C",
                filename: "inspect_disc.c",
                code: String.raw`#include <inttypes.h>
#include <stdio.h>
#include <xld/ripper.h>

static int fail(xld_ripper_status status, const xld_ripper_error *error)
{
    fprintf(stderr, "%s (errno=%" PRId32 ", LSN=%" PRId32 ")\n",
            xld_ripper_status_string(status), error->system_errno, error->sector_lsn);
    return 1;
}

int main(int argc, char **argv)
{
    xld_ripper_error error;
    if (argc == 1) {
        xld_ripper_device_list *list = NULL;
        xld_ripper_status status = xld_ripper_device_list_create(&list, &error);
        if (status != XLD_RIPPER_OK) return fail(status, &error);

        for (size_t i = 0; i < xld_ripper_device_list_count(list); ++i) {
            xld_ripper_device_info info;
            if (xld_ripper_device_list_get(list, i, &info) == XLD_RIPPER_OK)
                printf("%s\t%s %s\n", info.media_path, info.vendor, info.product);
        }
        xld_ripper_device_list_free(list);
        return 0;
    }
    if (argc != 2) return 2;

    xld_ripper_session *session = NULL;
    xld_ripper_status status = xld_ripper_session_open(argv[1], &session, &error);
    if (status != XLD_RIPPER_OK) return fail(status, &error);

    xld_ripper_disc_info disc;
    if (xld_ripper_disc_get_info(session, &disc) != XLD_RIPPER_OK) {
        xld_ripper_session_close(session);
        return 1;
    }
    printf("tracks=%" PRIu32 " htoa_frames=%" PRId64 "\n",
           disc.track_count, disc.htoa_frames);
    for (uint32_t n = 1; n <= disc.track_count; ++n) {
        xld_ripper_track_info track;
        if (xld_ripper_track_get_info(session, n, &track) != XLD_RIPPER_OK) {
            xld_ripper_session_close(session);
            return 1;
        }
        printf("%02" PRIu32 " %-5s [%" PRId64 ", %" PRId64 ")\n",
               n, track.is_audio ? "audio" : "data", track.index1_frame, track.end_frame);
    }
    return xld_ripper_session_close(session) == XLD_RIPPER_OK ? 0 : 1;
}`,
            },
            {
                title: ["Compile and run", "编译与运行"],
                language: "Shell",
                code: `prefix="$PWD/_install"
cc -std=c11 inspect_disc.c -I"$prefix/include" -L"$prefix/lib" \\
  -lxldripper -Wl,-rpath,"$prefix/lib" -o inspect_disc
./inspect_disc
./inspect_disc /dev/disk4`,
            },
        ],
        related: ["xld_ripper_device_list_create", "xld_ripper_session_open", "xld_ripper_disc_get_info", "xld_ripper_track_get_info"],
    },
    {
        id: "stream-pcm",
        title: ["Stream a track to PCM", "流式输出 PCM"],
        summary: ["Write CD audio to standard output and inspect the extraction result.", "将 CD 音频写到标准输出，并检查抓轨结果。"],
        language: "C",
        sections: [
            {
                title: ["Write complete PCM blocks", "写入完整的 PCM 块"],
                text: [
                    "This program reads track 1 in the default Secure mode. The consumer writes exactly four bytes per stereo frame. Execution can leave a partial output file on failure. A complete damaged rip still provides usable diagnostics and PCM, and this program returns a nonzero exit status.",
                    "此程序使用默认 Secure 模式提取轨 1，每个立体声帧恰好写四字节。失败时输出文件可能已有部分 PCM。受损但完整的结果仍提供 PCM 和诊断，此程序以非零状态退出。",
                ],
                language: "C",
                filename: "stream_pcm.c",
                code: String.raw`#include <inttypes.h>
#include <stdio.h>
#include <xld/ripper.h>

static int write_pcm(const int16_t *pcm, size_t frames, void *context)
{
    FILE *out = context;
    return fwrite(pcm, XLD_RIPPER_BYTES_PER_FRAME, frames, out) != frames;
}

int main(int argc, char **argv)
{
    if (argc != 2) return 2;
    xld_ripper_session *session = NULL;
    xld_ripper_error error;
    xld_ripper_status status = xld_ripper_session_open(argv[1], &session, &error);
    if (status != XLD_RIPPER_OK) {
        fprintf(stderr, "open: %s\n", xld_ripper_status_string(status));
        return 1;
    }

    xld_ripper_result result;
    status = xld_ripper_extract_track(session, 1, write_pcm, stdout, &result, &error);
    xld_ripper_status closed = xld_ripper_session_close(session);
    if (result.complete)
        fprintf(stderr, "CRC32=%08" PRIx32 "\n", result.crc32);
    if (status != XLD_RIPPER_OK)
        fprintf(stderr, "%s (LSN=%" PRId32 ")\n",
                xld_ripper_status_string(status), error.sector_lsn);
    if (fflush(stdout) == EOF) {
        perror("write PCM");
        return 1;
    }
    return status == XLD_RIPPER_OK && closed == XLD_RIPPER_OK ? 0 : 1;
}`,
            },
            {
                title: ["Compile and write track 1", "编译并输出第 1 轨"],
                language: "Shell",
                code: `prefix="$PWD/_install"
cc -std=c11 stream_pcm.c -I"$prefix/include" -L"$prefix/lib" \\
  -lxldripper -Wl,-rpath,"$prefix/lib" -o stream_pcm
./stream_pcm /dev/disk4 > track01.pcm`,
            },
            {
                title: ["Request a soft speed limit with the CLI", "用命令行请求软限速"],
                text: [
                    "Use the media path from `devices`. The drive may choose a speed above or below 4×. After extraction or cancellation the library tries to restore the previous setting. Omit `--speed` to leave the drive speed unchanged.",
                    "请使用 `devices` 列出的介质路径。光驱实际选择的档位可能高于或低于 4×。提取结束或取消后，库会尝试恢复原速度。省略 `--speed` 可保持光驱速度不变。",
                ],
                language: "Shell",
                code: `_install/bin/xld-rip rip --device /dev/disk4 --track 1 --speed 4 --output track01-4x.pcm`,
            },
        ],
        related: ["xld_ripper_extract_track", "xld_ripper_pcm_callback", "xld_ripper_result", "media"],
    },
    {
        id: "verify-local",
        title: ["Verify with a local dBAR", "用本地 dBAR 校验"],
        summary: ["Check a track against local AccurateRip records without outputting audio.", "用本地 AccurateRip 记录验证音轨，全程不写出音频。"],
        language: "CLI / C",
        sections: [
            {
                title: ["Verify from the command line", "通过命令行校验"],
                text: [
                    "Use a complete dBAR file for the disc. `verify` returns 0 on an AccurateRip match, 2 when an otherwise successful extraction has no match, and 1 on a runtime error or damaged extraction.",
                    "使用当前光盘的完整 dBAR 文件。`verify` 匹配时退出码为 0，成功提取但未匹配为 2，运行错误或受损为 1。",
                ],
                language: "Shell",
                code: `_install/bin/xld-rip verify --device /dev/disk4 --track 1 \\
  --accuraterip disc.dBAR.bin`,
            },
            {
                title: ["Verify from an application", "应用内校验"],
                text: [
                    "Pass dBAR bytes from a local file to this function on an idle session. A null PCM callback discards the audio. Read the verification result only after `complete` is set. The status still carries extraction or drive errors.",
                    "在空闲会话中调用，将本地文件的 dBAR 字节交给函数。空 PCM 回调丢弃音频。仅在 `complete` 为真时读取验证结果。提取或驱动器错误仍通过返回状态报告。",
                ],
                language: "C",
                filename: "verify_local.c",
                code: `#include <xld/ripper.h>

xld_ripper_status verify_local(xld_ripper_session *session, uint32_t track,
                               const void *dbar, size_t size, uint32_t *verification)
{
    if (!verification) return XLD_RIPPER_INVALID_ARGUMENT;
    *verification = XLD_RIPPER_AR_NOT_APPLICABLE;
    if (!dbar || !size) return XLD_RIPPER_INVALID_ARGUMENT;
    xld_ripper_status status = xld_ripper_session_set_accuraterip_data(session, dbar, size);
    if (status != XLD_RIPPER_OK) return status;

    xld_ripper_result result;
    status = xld_ripper_extract_track(session, track, NULL, NULL, &result, NULL);
    if (result.complete) *verification = result.accuraterip_status;
    return status;
}`,
            },
        ],
        related: ["xld_ripper_session_set_accuraterip_data", "xld_ripper_accuraterip_data_validate", "section-13-5"],
    },
    {
        id: "lookup-online",
        title: ["Look up AccurateRip records", "在线查询 AccurateRip"],
        summary: ["Start an asynchronous query and load the validated response into the session.", "异步请求 dBAR，并将通过验证的响应载入会话。"],
        language: "C",
        sections: [
            {
                title: ["Load dBAR in the completion callback", "在完成回调中载入 dBAR"],
                text: [
                    "The callback may run before start returns. Initialize its context first, and keep the session idle until the callback has finished using it. This program keeps callback state for the lifetime of the process. Its main thread waits on a semaphore. GUI applications can dispatch the result back to their main queue instead.",
                    "完成回调可能先于启动函数返回。应先初始化上下文，并让会话保持空闲，直到回调用完它。此程序使回调状态拥有进程生命周期，主线程通过信号量等待。GUI 应用可将结果派发回主队列。",
                ],
                note: [
                    "The service URL starts with HTTP. A host app with App Transport Security may need a domain exception for `www.accuraterip.com`.",
                    "服务初始 URL 使用 HTTP。启用 App Transport Security 的宿主应用可能需要为 `www.accuraterip.com` 设置域名例外。",
                ],
                language: "C",
                filename: "lookup_online.c",
                code: String.raw`#include <dispatch/dispatch.h>
#include <inttypes.h>
#include <stdio.h>
#include <xld/ripper.h>

struct lookup_state {
    xld_ripper_session *session;
    dispatch_semaphore_t done;
    xld_ripper_status status;
    int32_t http_status;
};

static struct lookup_state lookup;

static void receive_record(xld_ripper_status status, int32_t http_status,
                           const void *data, size_t size, void *context)
{
    struct lookup_state *state = context;
    if (status == XLD_RIPPER_OK)
        status = xld_ripper_session_set_accuraterip_data(state->session, data, size);
    state->status = status;
    state->http_status = http_status;
    dispatch_semaphore_signal(state->done);
}

int main(int argc, char **argv)
{
    if (argc != 2) return 2;
    xld_ripper_status status = xld_ripper_session_open(argv[1], &lookup.session, NULL);
    if (status != XLD_RIPPER_OK) {
        fprintf(stderr, "%s\n", xld_ripper_status_string(status));
        return 1;
    }

    xld_ripper_disc_info disc;
    status = xld_ripper_disc_get_info(lookup.session, &disc);
    lookup.done = dispatch_semaphore_create(0);
    xld_ripper_accuraterip_query *query = NULL;
    if (status == XLD_RIPPER_OK) {
        status = lookup.done
            ? xld_ripper_accuraterip_query_start(&disc, receive_record, &lookup, &query)
            : XLD_RIPPER_NO_MEMORY;
    }
    if (status == XLD_RIPPER_OK) {
        dispatch_semaphore_wait(lookup.done, DISPATCH_TIME_FOREVER);
        xld_ripper_accuraterip_query_free(query);
        status = lookup.status;
    }

    if (status == XLD_RIPPER_OK) {
        xld_ripper_result result;
        status = xld_ripper_extract_track(lookup.session, 1, NULL, NULL, &result, NULL);
        if (result.complete)
            printf("AccurateRip=%" PRIu32 "\n", result.accuraterip_status);
    }
    if (status != XLD_RIPPER_OK)
        fprintf(stderr, "%s (HTTP %" PRId32 ")\n",
                xld_ripper_status_string(status), lookup.http_status);
    xld_ripper_session_close(lookup.session);
    return status == XLD_RIPPER_OK ? 0 : 1;
}`,
            },
            {
                title: ["Build and query", "编译并查询"],
                language: "Shell",
                code: `prefix="$PWD/_install"
cc lookup_online.c -I"$prefix/include" -L"$prefix/lib" \\
  -lxldripper -Wl,-rpath,"$prefix/lib" -o lookup_online
./lookup_online /dev/disk4`,
            },
        ],
        related: ["xld_ripper_accuraterip_query_start", "xld_ripper_accuraterip_callback", "xld_ripper_accuraterip_query_free"],
    },
    {
        id: "cancel-rip",
        title: ["Monitor and cancel a rip", "查看进度并取消提取"],
        summary: ["Read progress in the PCM callback and request a cooperative stop.", "在 PCM 回调中读取进度，并请求协作式取消。"],
        language: "C",
        sections: [
            {
                title: ["Limit a preview to about one second", "限制预览长度至约一秒"],
                text: [
                    "The function below requests cancellation after it accepts at least one second of PCM. Progress queried inside the callback excludes the current block, so the comparison includes `frames`. The preview may extend to the block boundary. Wait for extraction to return before closing the session.",
                    "函数接收至少一秒 PCM 后请求取消。在回调中查询进度时当前块尚未计入，因此比较时加上 `frames`。预览可延长到块边界。应等待函数返回后再关闭会话。",
                ],
                note: [
                    "For a worker-thread extraction, a UI thread can poll `xld_ripper_get_progress` and call `xld_ripper_cancel`. Join the worker before destroying the session.",
                    "后台线程提取时，界面线程可轮询 `xld_ripper_get_progress` 并调用 `xld_ripper_cancel`。销毁会话之前等待工作线程结束。",
                ],
                language: "C",
                filename: "preview_pcm.c",
                code: `#include <stdio.h>
#include <xld/ripper.h>

struct preview {
    xld_ripper_session *session;
    FILE *out;
};

static int preview_block(const int16_t *pcm, size_t frames, void *context)
{
    struct preview *preview = context;
    if (fwrite(pcm, XLD_RIPPER_BYTES_PER_FRAME, frames, preview->out) != frames)
        return 1;

    xld_ripper_progress progress;
    if (xld_ripper_get_progress(preview->session, &progress) == XLD_RIPPER_OK &&
        progress.frames_done + frames >= XLD_RIPPER_SAMPLE_RATE)
        xld_ripper_cancel(preview->session);
    return 0;
}

xld_ripper_status preview_track(xld_ripper_session *session, FILE *out)
{
    struct preview preview = {session, out};
    return xld_ripper_extract_track(session, 1, preview_block, &preview, NULL, NULL);
}`,
            },
        ],
        related: ["xld_ripper_get_progress", "xld_ripper_cancel", "xld_ripper_session_close", "ownership"],
    },
];
