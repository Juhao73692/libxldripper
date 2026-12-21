# libxldripper C 接口规范

适用于 macOS 上的发行版 **0.1.3** 和公开 C ABI **0.1.0**。声明见 `<xld/ripper.h>`。

## 1 范围与约定

本接口枚举光驱、打开物理 CD 介质、读取光盘内容表（TOC）、输出 CD 数字音频（CDDA），并计算校验值和 AccurateRip 结果。应用负责挂载、弹出、音频文件编码、去加重和物理光驱的排他访问。只有应用显式启动在线查询才会访问 AccurateRip 服务。

**应**表示调用者或库必须满足的要求。**可**表示允许的行为。对于**未规定**的值，调用者应接受条款允许的任何结果。**未定义行为**不对库提出要求。

指针应指向声明类型所需大小、对齐和生命周期的有效存储。空指针的处理见各函数条款。非空输出指针应指向可写存储。输入在调用期间应保持稳定，显式允许的并发变更除外。不同输入与输出对象所占存储不得重叠。不透明句柄应来自对应的创建函数且仍处于有效期内。悬空、伪造或类型错误的指针、调用者存储上的数据竞争，以及违反句柄或回调生命周期约束，均属于未定义行为。

## 2 二进制接口

支持 macOS `arm64` 和 `x86_64`，包括函数指针调用在内均使用对应架构的 Darwin C 调用约定。C++ 编译时公开入口采用 C 链接。字节为 8 位，`int` 和 `xld_ripper_status` 为有符号 32 位类型，`size_t` 为无符号 64 位。数据指针和函数指针为 64 位。原生字节序为小端。

ABI 包含 §7 至 §12 定义的 24 个 C 函数符号。Mach-O 符号名按 Darwin 约定以 `_` 开头。公开 C 接口只导出函数。静态归档内部的 Objective-C 类与实现符号不属于公开接口。`xld_ripper_device_list`、`xld_ripper_session` 和 `xld_ripper_accuraterip_query` 是不完整类型，只能通过指针与相应函数使用。

| 公开结构体 | 大小（字节） | 对齐（字节） | 字段布局 |
| --- | ---: | ---: | --- |
| `xld_ripper_error` | 12 | 4 | §3.2 |
| `xld_ripper_device_info` | 392 | 8 | §6.1 |
| `xld_ripper_disc_info` | 40 | 8 | §6.2 |
| `xld_ripper_track_info` | 48 | 8 | §6.3 |
| `xld_ripper_options` | 24 | 4 | §6.4 |
| `xld_ripper_progress` | 64 | 8 | §6.5 |
| `xld_ripper_result` | 128 | 8 | §6.6 |

字段偏移从结构体起点以字节计。FFI 声明应采用原生对齐，提供完整结构体大小。填充字节的值未规定。匿名枚举用作整数常量。参数、返回值和字段以声明中的整数类型传递。库写入的布尔字段取 `0` 或 `1`。

动态库的安装名为 `@rpath/libxldripper.0.1.0.dylib`，Mach-O 兼容版本为 `0.1.0`，当前版本为 `0.1.3`。`libxldripper.dylib` 经 ABI 版本名链接至 `libxldripper.0.1.3.dylib`。可选静态归档为 `libxldripper.a`，其 CMake 导入目标传递 Foundation、IOKit 和 CoreFoundation 链接依赖。

`<xld/ripper_version.h>` 中的 `XLD_RIPPER_API_VERSION` 和 `xld_ripper_api_version` 的返回值按 `(major << 16) | (minor << 8) | patch` 编码 ABI。每个分量占 8 位，最高字节为零。本 ABI 的值是 `0x000100u`。`xld_ripper_version` 报告独立的发行版本。CMake 包按 `SameMinorVersion` 匹配发行版本，主版本和次版本应一致，安装版本应至少达到请求版本。

## 3 返回状态与诊断

### 3.1 状态值

下表状态常量均有 `XLD_RIPPER_` 前缀。

| 后缀 | 值 | 含义 |
| --- | ---: | --- |
| `OK` | 0 | 操作成功。 |
| `INVALID_ARGUMENT` | 1 | 参数违反已检查的约束。 |
| `NO_MEMORY` | 2 | 分配或资源创建发生内存相关错误。 |
| `NO_DEVICE` | 3 | 所选设备或介质不可用。 |
| `PERMISSION` | 4 | 系统拒绝访问。 |
| `UNSUPPORTED` | 5 | 操作、介质布局或设备能力不受支持。 |
| `INVALID_TOC` | 6 | CD 介质缺少可用的 TOC。 |
| `IO` | 7 | I/O 失败，包括光驱返回短读或某些无效响应。 |
| `BUSY` | 8 | 会话正在提取，或系统报告设备或资源忙。 |
| `CANCELLED` | 9 | 提取或查询已取消。 |
| `OUTPUT_ERROR` | 10 | PCM 回调返回非零。 |
| `DAMAGED` | 11 | 提取完成，但包含未确认的扇区访问。 |
| `INVALID_ACCURATERIP` | 12 | dBAR 长度、格式或 TOC 识别信息无效。 |
| `ACCURATERIP_NOT_FOUND` | 13 | 在线查询收到 HTTP 404。 |
| `ACCURATERIP_NETWORK_ERROR` | 14 | 传输失败或响应不符合查询要求。 |

短读按 `EIO` 处理。`xld_ripper_session_open` 将缺失或无效的 TOC 映射为 `INVALID_TOC`，诊断为 `EBADMSG`。原生错误映射如下。

| 原生错误 | 状态后缀 |
| --- | --- |
| `ENOMEM` | `NO_MEMORY` |
| `EACCES`、`EPERM` | `PERMISSION` |
| `ENODEV`、`ENXIO`、`ENOENT` | `NO_DEVICE` |
| `EBUSY` | `BUSY` |
| `ENOTSUP`、`ENOTTY`、`ENOSYS` | `UNSUPPORTED` |
| `ECANCELED` | `CANCELLED` |
| 其他值 | `IO` |

### 3.2 `xld_ripper_error`

`error` 可为空。若提供，库在每次正常返回时写入其字段，包括成功返回。调用者应使用返回状态及结构体中的诊断。调用结束时环境 `errno` 的值未规定。

| 字段 | 类型 | 偏移 | 含义 |
| --- | --- | ---: | --- |
| `status` | `xld_ripper_status` | 0 | 函数返回状态。 |
| `system_errno` | `int32_t` | 4 | 原生错误码，不适用或不可用时为 `0`。 |
| `sector_lsn` | `int32_t` | 8 | 相关逻辑扇区号，不适用或不可用时为 `-1`。读请求重试耗尽时记录其起始 LSN。 |

## 4 介质与采样坐标

| 宏 | 值 | 单位 |
| --- | ---: | --- |
| `XLD_RIPPER_SAMPLE_RATE` | 44100 | 每秒立体声 PCM 帧数。 |
| `XLD_RIPPER_CHANNELS` | 2 | 每帧声道样本数。 |
| `XLD_RIPPER_FRAMES_PER_SECTOR` | 588 | 每个 CDDA 扇区的 PCM 帧数。 |
| `XLD_RIPPER_BYTES_PER_FRAME` | 4 | 每帧字节数。 |
| `XLD_RIPPER_ACCURATERIP_MAX_BYTES` | 16777216 | dBAR 最大字节数（16 MiB）。 |

一帧先存左声道、再存右声道，两个样本均为有符号 16 位小端整数。每个 CDDA 扇区含 2352 字节 PCM，每秒 75 扇区。LSN 从光盘起点的零号扇区开始。TOC 绝对位置 `m:s:f` 转换为 `((60*m + s)*75 + f - 150) * 588` 帧。须满足 `s < 60`、`f < 75` 且结果非负。

TOC 允许 1 至 99 条轨，从轨 1 连续编号。首 session 应为 1，末 session 范围为 1 至 99。音轨开始位置应严格递增，且早于最终 lead-out。各轨的 session 编号应在范围内并按轨号非递减。每条轨须有正长度。轨道从 INDEX 01 起始，临时结束位置为下一轨的 INDEX 01，末轨为最终 lead-out。若下一轨属于其他 session，当前轨的临时结束位置应减去固定间隔，在 session 1 后减 11,400 扇区，在其他 session 后减 6,900 扇区。轨区间为 `[index1_frame, end_frame)`。本版从末 session 的 ADR 1 `A2` 描述符读取最终 lead-out。末 session 的 ADR 1 `A1` 提供非零轨数时使用该值，否则统计轨号点值为 1 至 99 的 ADR 1 轨描述符。

TOC 声明长度（含长度字段本身）须在 IOKit 返回的数据内，且 TOC 头后应由完整描述符组成。轨号在范围内的 ADR 1 描述符提供起始位置和 session。同一轨号出现多个此类描述符时使用最后一个。每个轨号须有可用描述符。

偏移校正的连续音频区间是同一 session 内包含目标轨的最大连续音轨组。结束边界为末轨的 `end_frame`。起点为首轨的 INDEX 01，若该组包含轨 1 则起点为光盘第 0 帧。存在 HTOA 时，使用轨 1 所在的连续音频区间。提取轨号 `0` 可读取 `[0, htoa_frames)`。

对于 `[start, start + length)`，输出帧 `i` 来自物理帧 `start + i + read_offset_frames`。若该物理帧超出连续音频区间，两声道均补零。输出长度始终为 `length`。合法偏移可以读入同一连续区间的相邻音轨。

## 5 所有权与并发

创建成功后，调用者拥有设备列表、会话或查询句柄。释放后该句柄失效。信息结构体写入调用者存储，可在源句柄销毁后继续使用。回调缓冲区仅在回调执行期间借用。库原样传递 `context`，包括空指针。调用者应保持该指针引用的存储有效，直到回调返回。回调应正常返回库。

有效的设备快照不可变，可并发读取。释放前应等待所有读者退出并禁止新调用。跨快照的列表顺序和 registry ID 未规定。应用应自行保证介质仍在驱动器内。换碟后重新枚举并打开新会话，BSD 设备名可能被重用。应用应协调共享物理光驱的不同会话和进程。

每个会话同一时刻最多允许一次提取。TOC、选项和已载入的数据库可用于下一次提取。提取过程中可调用光盘、音轨、选项和进度读取函数以及取消函数，包括从 PCM 回调调用。通过初始参数检查后，改变会话状态或再次提取的调用若观察到会话正在运行，返回 `BUSY`。空闲会话的操作（例如硬件探测）持锁时，其他调用可能等待。应在普通线程上下文调用，避免从异步信号处理器调用。

关闭并销毁会话前，应等待提取和所有其他会话调用返回，并阻止新调用。仅看到 `progress.running == 0` 不足以销毁会话，提取调用可能仍在返回输出。从该会话的 PCM 回调调用关闭会看到活动提取并返回 `BUSY`。

查询与会话的生命周期独立。可在查询完成前释放查询句柄。应在其他调用结束后释放，包括取消调用，并保持回调函数和上下文有效直到回调结束。若回调访问会话，应用应协调会话的生命周期，并在换碟后识别过期结果。

## 6 公开数据类型

### 6.1 `xld_ripper_device_info`

定长字符数组保存以空字符结尾的 UTF-8 字符串。缺失或无法放入数组的值可为空。首个空字符后的字节未规定。

| 字段 | 类型 | 偏移 | 含义 |
| --- | --- | ---: | --- |
| `registry_id` | `uint64_t` | 0 | IOKit 快照中的 registry ID，不可用时为 `0`。 |
| `media_path` | `char[64]` | 8 | 枚举时的 `/dev/` 介质路径，空串表示无可选 CD 介质。 |
| `vendor` | `char[128]` | 72 | 厂商属性。 |
| `product` | `char[128]` | 200 | 产品属性。 |
| `firmware` | `char[64]` | 328 | 固件版本属性。 |

### 6.2 `xld_ripper_disc_info`

| 字段 | 类型 | 偏移 | 含义 |
| --- | --- | ---: | --- |
| `track_count` | `uint32_t` | 0 | TOC 轨数，含数据轨，HTOA 单独计。 |
| `session_count` | `uint32_t` | 4 | TOC 的最终 session 编号。 |
| `leadout_frame` | `int64_t` | 8 | 最终 lead-out 的光盘相对帧位置（排他）。 |
| `htoa_frames` | `int64_t` | 16 | 轨 1 为音轨时等于其 INDEX 01。`0` 表示无 HTOA。 |
| `accuraterip_tracks` | `uint32_t` | 24 | AccurateRip 布局中的轨数。不支持时为 `0`。 |
| `accuraterip_id1` | `uint32_t` | 28 | 第一个 AccurateRip TOC 标识。 |
| `accuraterip_id2` | `uint32_t` | 32 | 第二个 AccurateRip TOC 标识。 |
| `accuraterip_cddb_id` | `uint32_t` | 36 | AccurateRip 使用的 CDDB TOC 标识。 |

`accuraterip_tracks` 为 `0` 时，库输出的三个 ID 均为 `0`。布局和计算规则见 §13.1。

### 6.3 `xld_ripper_track_info`

| 字段 | 类型 | 偏移 | 含义 |
| --- | --- | ---: | --- |
| `number` | `uint32_t` | 0 | `1..track_count` 内的 TOC 轨号。 |
| `session` | `uint32_t` | 4 | TOC 中的 session 编号。 |
| `is_audio` | `uint32_t` | 8 | 音轨为 `1`，数据轨为 `0`。 |
| `pre_emphasis` | `uint32_t` | 12 | 音轨的原始预加重标志。数据轨固定为 `0`。 |
| `digital_copy_permitted` | `uint32_t` | 16 | TOC 的数字复制许可标志。 |
| `index1_frame` | `int64_t` | 24 | TOC 区间的包含起点。 |
| `end_frame` | `int64_t` | 32 | TOC 区间的排他终点。同 session 的后一轨有 INDEX 00 时，该 pregap 包括在内。 |
| `pregap_frames` | `int64_t` | 40 | `-1` 表示未知，`0` 表示确认没有。正值是探测或 TOC 推得的长度。 |

轨 1 的初始 `pregap_frames` 为 `index1_frame`，包括轨 1 是数据轨的情况。其余轨初始为 `-1`。已知时范围为 `[index1_frame - pregap_frames, index1_frame)`。探测更新 pregap 信息，TOC 区间仍按 §4 定义。

### 6.4 `xld_ripper_options`

下列取值范围均含端点。

| 字段 | 类型 | 偏移 | 默认 | 允许值及影响 |
| --- | --- | ---: | ---: | --- |
| `mode` | `uint32_t` | 0 | 0 | `XLD_RIPPER_SECURE`（`0`）使用扇区验证与重读，`XLD_RIPPER_BURST`（`1`）跳过 Secure 验证。 |
| `c2_policy` | `uint32_t` | 4 | 0 | `XLD_RIPPER_C2_OFF`（`0`）关闭 C2。`XLD_RIPPER_C2_REQUIRED`（`1`）要求 C2 支持，仅可用于 Secure。 |
| `read_offset_frames` | `int32_t` | 8 | 0 | `-8192..8192`，按 §4 加到物理读取位置。 |
| `max_retries` | `uint32_t` | 12 | 20 | `0..100`，Secure 重试上限参数。Burst 模式忽略该字段。 |
| `speed_control` | `uint32_t` | 16 | 0 | `0` 保持驱动器当前速度。`1` 请求初始速度并允许 Secure 自适应调速。 |
| `max_speed_x` | `uint32_t` | 20 | 0 | 启用调速时，`0` 请求驱动器最大速度，`1..52` 以 1× 为单位请求一个软上限。关闭调速时须为 `0`。 |

Secure 的重试参数可应用在每个扇区的多个引擎循环。两种模式的原生读取包装另有独立预算，每次调用最多记录 20 次失败请求。遇到 `ECANCELED`、`ENXIO` 或 `ENODEV` 时提前终止。

启用调速时，库先读取原速度，再请求配置的速度。驱动器可能选择更高或更低的档位。例如，请求 4× 时，驱动器可能选择 10×。设备回报的档位不能代表抓轨吞吐量。会话选项保留调用方的请求值。

若已取得原速度，库会在提取结束、取消或出错时尝试恢复。读取或设置初始速度失败会阻止 PCM 输出。后续调速失败可以与完整 PCM 同时出现。仅回报速度与请求值不一致不会设置 `speed_errno`，也不会导致提取失败。

恢复时，若连续两次读数均为原速度，库会跳过写入。若原读数是整倍速取整后的值，例如 16× 对应的 2822 或 2823 kB/s，库先请求相应的倍速档位。仅当随后三次读数均低于原速度时，库才会用较高的原始值重试。恢复期间的回读失败本身不会设置 `speed_errno`。

### 6.5 `xld_ripper_progress`

| 字段 | 类型 | 偏移 | 含义 |
| --- | --- | ---: | --- |
| `frames_done` | `uint64_t` | 0 | 由返回 `0` 的回调接收的帧数，或空回调时丢弃的帧数。 |
| `frames_total` | `uint64_t` | 8 | 请求输出的 PCM 总帧数。 |
| `read_attempts` | `uint64_t` | 16 | 本次提取的原生 CD 读请求，含预读、缓存、必要的 C2 探测和 AccurateRip 辅助读取。 |
| `failed_attempts` | `uint64_t` | 24 | 原生读失败和短读次数，含之后恢复的失败。取消检查跳过的请求不计入任何原生计数。 |
| `retried_sectors` | `uint32_t` | 32 | 被 XLD 标记为重试或受损的扇区访问次数，一次访问有两个标记时只计一次。 |
| `jitter_events` | `uint32_t` | 36 | 被标记为 jitter 的扇区访问次数。 |
| `damaged_sectors` | `uint32_t` | 40 | XLD 选用未确认候选的扇区访问次数。 |
| `last_problem_lsn` | `int32_t` | 44 | 最后记录的失败请求起点、受损或 jitter 扇区 LSN。`-1` 表示无记录。 |
| `last_damaged_lsn` | `int32_t` | 48 | 最近未确认候选的 LSN，无记录时为 `-1`。 |
| `last_system_errno` | `int32_t` | 52 | 最近一次原生读失败的错误码，包含随后恢复的错误。没有时为 `0`。 |
| `track` | `uint32_t` | 56 | 提取的轨号，已进入的 HTOA 提取为 `0`。初始快照也为 `0`。 |
| `running` | `uint32_t` | 60 | 从进入提取至发布最终快照期间为 `1`，其他时候为 `0`。 |

同一物理扇区的多次访问可分别计数，辅助读取也在统计范围内。每次开始提取时重置计数。首次提取前，两个 LSN 字段为 `-1`，其他字段为 `0`。在开始、每个成功接收或丢弃的 PCM 块之后，以及结束时发布快照。当前块在 PCM 回调内尚未计入 `frames_done`。`frames_done == frames_total` 仍可能早于验证或清理完成。应检查返回的 `result.complete`。

### 6.6 `xld_ripper_result`

| 字段 | 类型 | 偏移 | 含义 |
| --- | --- | ---: | --- |
| `complete` | `uint32_t` | 0 | 所请求的 PCM 和适用校验均可用时为 `1`。 |
| `crc32` | `uint32_t` | 4 | PCM 字节流的 CRC-32。 |
| `crc32_skip_zero` | `uint32_t` | 8 | 跳过零值声道样本的 XLD/EAC CRC-32。 |
| `accuraterip_status` | `uint32_t` | 12 | §13.5 定义的验证分类。 |
| `ar_v1` | `uint32_t` | 16 | 适用时为 AccurateRip v1 直接校验值。 |
| `ar_v2` | `uint32_t` | 20 | 适用时为 AccurateRip v2 直接校验值。 |
| `ar_v1_confidence` | `uint32_t` | 24 | v1 直接匹配的 confidence，其次取所选异版匹配值。无匹配为 `0`。 |
| `ar_v2_confidence` | `uint32_t` | 28 | v2 直接匹配的 confidence，其次取所选异版匹配值。无匹配为 `0`。 |
| `ar_total_submissions` | `uint32_t` | 32 | 载入的全部 dBAR 记录中本轨 confidence 字节之和。 |
| `ar_v1_pressing_offset` | `int32_t` | 36 | 所选 v1 非零异版偏移，单位为 PCM 帧。无异版时为 `0`。 |
| `ar_v2_pressing_offset` | `int32_t` | 40 | 所选 v2 非零异版偏移，单位为 PCM 帧。无异版时为 `0`。 |
| `ar_v1_pressing_crc` | `uint32_t` | 44 | 所选 v1 异版校验值，无异版时为 `0`。 |
| `ar_v2_pressing_crc` | `uint32_t` | 48 | 所选 v2 异版校验值，无异版时为 `0`。 |
| `speed_errno` | `int32_t` | 52 | 设置、自适应调速或恢复原速的错误码，无错误为 `0`。恢复错误优先。 |
| `padding_frames` | `uint64_t` | 56 | 按 §4 规则填充的输出零帧数。 |
| `progress` | `xld_ripper_progress` | 64 | 本次调用的最终快照。未进入提取时为初始空快照。 |

`complete == 0` 时，校验、AccurateRip 和补零字段为零且应视为不可用。进度和调速诊断仍可读取，调用者可能已收到部分 PCM。完整的 HTOA 或不支持 AccurateRip 的布局将 AccurateRip 字段置零。`NO_DATA` 时，完整结果仍提供 `ar_v1` 与 `ar_v2`，数据库匹配字段为零。非零异版偏移表示对应异版校验值有效，同版本的直接匹配可优先，同时保留异版字段。

## 7 库版本与状态文本

### 7.1 `xld_ripper_api_version`

{{synopsis}}

**返回。** 当前载入库按 §2 编码的 ABI 版本。用同一 ABI 构建和运行时与 `XLD_RIPPER_API_VERSION` 相等。

### 7.2 `xld_ripper_version`

{{synopsis}}

**返回。** 非空、以空字符结尾的 `major.minor.patch` 格式发行版本字符串。本版为 `"0.1.3"`。内存由库持有，在库载入期间有效，调用者应按只读处理。

### 7.3 `xld_ripper_status_string`

{{synopsis}}

**返回。** §3.1 中已定义状态的以空字符结尾的英文诊断。其他值（含负数）返回 `"unknown status"`。非空字符串由库持有，在库载入期间有效。控制流应比较状态的数值。

## 8 设备列表

### 8.1 `xld_ripper_device_list_create`

{{synopsis}}

**约束。** `list` 指向可写句柄存储，忽略 `*list` 的先前值。`error` 可空。

**行为。** 创建不可变的光驱和 CD 介质快照。允许无介质光驱和未匹配到光驱的介质条目。空枚举也可成功，返回长度为零的有效列表。

**返回。** `OK` 通过 `*list` 转移所有权。`list` 为空返回 `INVALID_ARGUMENT`，分配失败返回 `NO_MEMORY`，IOKit 枚举失败返回 `IO`。失败时将有效的 `*list` 置空。若提供 `error`，`system_errno` 为 `0`，`sector_lsn` 为 `-1`。

### 8.2 `xld_ripper_device_list_count`

{{synopsis}}

**返回。** 快照条目数。`list` 为空时返回零。

### 8.3 `xld_ripper_device_list_get`

{{synopsis}}

**约束。** `list` 和 `info` 必需。`index` 从零开始，须小于 `xld_ripper_device_list_count(list)`。

**返回。** 成功将条目复制到 `*info`，返回 `OK`。必需指针为空或下标越界返回 `INVALID_ARGUMENT`，不写输出。

### 8.4 `xld_ripper_device_list_free`

{{synopsis}}

**行为。** 释放快照。`list` 为空时无操作。调用者应先结束所有读者的调用。

## 9 会话与 TOC

### 9.1 `xld_ripper_session_open`

{{synopsis}}

**约束。** `media_path` 指向以空字符结尾的 `/dev/diskN` 或 `/dev/rdiskN` 字符串，`N` 由 1 至 10 位 ASCII 数字组成。分区或带其他后缀的路径非法。`session` 必需，`error` 可空。

**行为。** 查找当前 BSD 名称对应的 `IOCDMedia`，以只读方式打开并按 §4 解析 TOC。普通打开失败时尝试非阻塞打开。块设备在非阻塞打开时报 `EBUSY` 则尝试对应 raw 设备。打开期间 registry 条目改变会导致失败。新会话使用 §6.4 的默认选项、`XLD_RIPPER_C2_UNKNOWN`、空数据库和 §6.5 的初始进度。

**返回。** `OK` 通过 `*session` 转移所有权。空必需指针或路径非法返回 `INVALID_ARGUMENT`。介质缺失或被换掉返回 `NO_DEVICE`，IOKit 服务不是 `IOCDMedia` 时返回 `UNSUPPORTED`，TOC 缺失、类型错误或被拒绝返回 `INVALID_TOC`。按 §3.1 映射原生打开及设置错误，轨表或会话分配失败可返回 `NO_MEMORY`。失败时将有效的 `*session` 置空。诊断的 `sector_lsn` 固定为 `-1`。后端打开或解析 TOC 失败时提供其错误码，参数错误或后端打开后的会话创建失败时 `system_errno` 为 `0`。

### 9.2 `xld_ripper_session_close`

{{synopsis}}

**约束。** 调用者应遵守 §5 的销毁规则。

**返回。** `session` 为空时返回 `INVALID_ARGUMENT`。正在提取时返回 `BUSY`，句柄仍有效。否则释放描述符、数据库和会话存储，句柄失效，返回 `OK`。描述符关闭错误无独立诊断。

### 9.3 `xld_ripper_disc_get_info`

{{synopsis}}

**返回。** 任意指针为空时返回 `INVALID_ARGUMENT`，不写输出。否则将打开时的 TOC 摘要复制到 `*info`，返回 `OK`。可在提取期间调用。

### 9.4 `xld_ripper_track_get_info`

{{synopsis}}

**约束。** 轨号为 `1..track_count`，包括数据轨。

**返回。** 成功复制轨道信息和最近已知的 pregap，返回 `OK`。指针为空或轨号越界（含 `0`）返回 `INVALID_ARGUMENT`，不写 `*info`。可在提取期间调用。

### 9.5 `xld_ripper_track_probe_pregap`

{{synopsis}}

**约束。** `session` 必需，轨号为 `1..track_count`，`error` 可空。轨 1 之后的音轨要求上一轨也是音轨且属于同一 session。

**行为。** 对音频轨 1 使用 TOC 推得的已有值，无需读取设备。其他符合条件的音轨在轨边界附近读取 Sub-Q，检查 Q CRC，并可识别以二进制替代 BCD 时间字段的驱动器。成功时存储以 PCM 帧计的长度，通过 `xld_ripper_track_get_info` 读取。探测失败保留原值。

**返回。** 空会话或轨号非法返回 `INVALID_ARGUMENT`。随后检查并发提取，活动会话返回 `BUSY`。数据轨或前驱不符合要求时返回 `UNSUPPORTED` 和 `ENOTSUP`。TOC 已提供首轨长度或扫描成功时返回 `OK`。内存或读取失败按 §3.1 映射。无法从 Q 数据确定长度可能返回 `IO` 和 `EIO`。有失败请求位置时记录其起始 LSN，否则为 `-1`。

## 10 读取选项与 C2

### 10.1 `xld_ripper_options_init`

{{synopsis}}

**行为。** 将所有字段写为 §6.4 的默认值。空指针时无操作。

### 10.2 `xld_ripper_session_set_options`

{{synopsis}}

**约束。** 两个指针均必需。字段及其组合须符合 §6.4。

**返回。** 空指针或非法选项返回 `INVALID_ARGUMENT`，包括提取期间。参数有效但正在提取则返回 `BUSY`。否则复制完整选项并返回 `OK`。失败时原选项继续生效。使用设备能力与调速时才检查其可用性。

### 10.3 `xld_ripper_session_get_options`

{{synopsis}}

**返回。** 任意指针为空时返回 `INVALID_ARGUMENT`，不写输出。否则复制会话当前选项并返回 `OK`。可在提取期间调用。

### 10.4 `xld_ripper_session_probe_c2`

{{synopsis}}

**约束。** `session` 和 `capability` 必需。`error` 可空。

**行为。** 无缓存结论时，从第一条音轨的 INDEX 01 读取一个含 294 字节 C2 错误标记区的扇区。收到完整响应即确认本会话可取得 C2 标记区，标记值本身的准确性未由此确定。能力常量为 `XLD_RIPPER_C2_UNKNOWN`（`0`）、`XLD_RIPPER_C2_SUPPORTED`（`1`）和 `XLD_RIPPER_C2_UNSUPPORTED`（`2`）。

| 条件 | 状态后缀 | `*capability` | `system_errno` 与 `sector_lsn` |
| --- | --- | --- | --- |
| 必需指针为空 | `INVALID_ARGUMENT` | 不写入 | `0`、`-1` |
| 正在提取 | `BUSY` | `UNKNOWN` | `0`、`-1` |
| 完整响应或已缓存支持 | `OK` | `SUPPORTED` | `0`、`-1` |
| 原生错误映射为 `UNSUPPORTED` | `UNSUPPORTED` | `UNSUPPORTED`，缓存结论 | 原生错误与探测 LSN |
| 已缓存不支持 | `UNSUPPORTED` | `UNSUPPORTED` | `ENOTSUP`、`-1` |
| 无音轨 | `UNSUPPORTED` | `UNKNOWN` | `0`、`-1` |
| 其他原生错误 | §3.1 映射 | `UNKNOWN` | 原生错误与探测 LSN |

显式探测独立于当前配置的 C2 策略。

## 11 抓轨、进度与取消

### 11.1 `xld_ripper_pcm_callback`

{{synopsis}}

**调用。** 在执行 `xld_ripper_extract_track` 的线程上同步调用。`pcm` 指向 §4 定义的 `2 * frames` 个只读样本，缓冲区在回调返回时失效。须复制 `frames * XLD_RIPPER_BYTES_PER_FRAME` 字节才能继续持有。`frames` 为正。本版通常每块 4096 帧，末块可更短。应用应接受任意正长度的块。

**返回。** `0` 表示整块接收成功。任意非零值令提取以 `OUTPUT_ERROR` 结束，当前块不计入 `frames_done`，即使应用已写出部分内容。回调可按 §5 查询会话信息或请求取消。

### 11.2 `xld_ripper_extract_track`

{{synopsis}}

**约束。** `session` 需有效，轨号为 `0..track_count`，其中 `0` 请求 HTOA。`callback`、`context`、`result` 和 `error` 均可空。空回调丢弃 PCM，校验和诊断照常计算，`context` 此时不使用。

**行为。** 同步执行 §4 所定义的提取。成功进入后清除先前取消标志，重置进度，并使用会话当前选项和 dBAR 数据。若启用 `XLD_RIPPER_C2_REQUIRED` 且探测失败，以探测状态结束。初始化成功后按顺序交付 PCM。AccurateRip 在输出前或最后一块之后可能读取额外的上下文，读取错误可终止提取。调速恢复尝试后发布最终进度。已交付的 PCM 由调用者管理。

**进入提取前的返回。** 会话为空或轨号超过 `track_count` 时返回 `INVALID_ARGUMENT`。数据轨、空 HTOA 区间或零长度轨返回 `UNSUPPORTED`。这些检查先于活动会话的 `BUSY` 检查。提取未启动时，提供的结果字段写为零，两个诊断 LSN（`result.progress.last_problem_lsn` 和 `last_damaged_lsn`）写为 `-1`。会话仍保留先前的快照。

**进入提取后的返回。** `OK` 表示完整提取且无未确认扇区或更高优先级错误。`DAMAGED` 表示含未确认扇区的完整提取，`error.sector_lsn` 为最近的受损位置，`system_errno` 为 `0`。回调拒绝时返回 `OUTPUT_ERROR`，详细错误为 `0`、`-1`。其他错误包括必需 C2 探测结果、`NO_MEMORY`、`CANCELLED` 及 §3.1 的原生错误映射。非空 `result` 总是含本次提取的最终进度。

设置或流式读取已报告的错误优先。否则调速错误优先于结束阶段的取消及损坏报告。若此前仍为 `OK`，最终发现取消时返回 `CANCELLED` 并清除完整结果，优先于 `DAMAGED`。`speed_errno` 独立报告。`OK` 和 `DAMAGED` 均意味着 `complete == 1`。仅自适应调速或速度恢复错误也可与 `complete == 1` 并存。辅助读取失败或末块后的取消可令 `frames_done == frames_total` 与 `complete == 0` 同时成立。使用校验值之前，应等待返回并检查 `complete`。

### 11.3 `xld_ripper_cancel`

{{synopsis}}

**行为。** 请求协作式取消记录时活动的提取。会话为空或空闲时无操作。库在设备读取前、发送 PCM 块前和正常结束阶段检查请求。正在运行的内核操作或回调仍可完成。下次提取开始时清除取消标记。此前，需要实际读盘的空闲 pregap 或 C2 探测可能返回 `CANCELLED` 与 `ECANCELED`，由 TOC 或已缓存 C2 结论回答的探测仍可返回对应结果。销毁会话或上下文前应等待提取函数返回。

### 11.4 `xld_ripper_get_progress`

{{synopsis}}

**返回。** 任意指针为空时返回 `INVALID_ARGUMENT`，不写输出。否则写入最近发布的进度并返回 `OK`，首次提取前返回初始快照。字段与发布时点见 §6.5。

## 12 AccurateRip 数据与查询

### 12.1 dBAR 记录

载荷由一个或多个连续的完整记录组成，均应匹配同一 TOC，总长度不超过 `XLD_RIPPER_ACCURATERIP_MAX_BYTES`。若 `N = accuraterip_tracks` 在 `1..99` 范围内，每条记录为 `13 + 9*N` 字节。所有多字节整数均为无符号小端，可无对齐。

| 记录内偏移 | 字节数 | 字段 |
| --- | ---: | --- |
| `0` | 1 | 轨数 `N`。 |
| `1` | 4 | `accuraterip_id1`。 |
| `5` | 4 | `accuraterip_id2`。 |
| `9` | 4 | `accuraterip_cddb_id`。 |
| `13 + 9*(t-1)` | 1 | 轨 `t` 的 confidence，`t` 为 `1..N`。 |
| `14 + 9*(t-1)` | 4 | 轨 `t` 的 AccurateRip 校验值。 |
| `18 + 9*(t-1)` | 4 | 轨 `t` 的偏移探测校验值。 |

验证检查长度上限、至少一条完整记录及每条记录的轨数和三个标识。零 confidence 和零校验值是合法编码。格式有效仅表示标识匹配且结构完整，音频匹配在提取时判断。

### 12.2 `xld_ripper_accuraterip_data_validate`

{{synopsis}}

**约束。** `disc` 指向 `xld_ripper_disc_info`。`data` 指向 `size` 字节可读数据，长度应非零。

**返回。** 指针为空或长度为零返回 `INVALID_ARGUMENT`。随后 `disc->accuraterip_tracks` 为零时返回 `UNSUPPORTED`。其他越界轨数或不符 §12.1 时返回 `INVALID_ACCURATERIP`，有效返回 `OK`。仅使用 `disc` 的四个 AccurateRip 字段，无需会话。

### 12.3 `xld_ripper_session_set_accuraterip_data`

{{synopsis}}

**约束。** `session` 必需。`data == NULL` 且 `size == 0` 表示清空数据库。否则 `data` 指向 `size` 字节可读数据，长度应非零。

**返回。** 会话为空，或 `data` 与 `size` 只有一个为零，返回 `INVALID_ARGUMENT`。提取中的会话随后返回 `BUSY`。空闲会话的清空请求返回 `OK`。载入数据但布局不支持时返回 `UNSUPPORTED`。数据库对象分配失败返回 `NO_MEMORY`。验证失败返回 `INVALID_ACCURATERIP`。`OK` 表示库已替换为自有解析数据或已清空，调用者可释放输入。失败时原数据库继续生效。

### 12.4 `xld_ripper_accuraterip_callback`

{{synopsis}}

**调用。** 每个成功启动的查询在后台 Foundation delegate 队列调用一次，可能早于启动函数返回。`OK` 时，`data` 指向 `size` 字节只读有效 dBAR，长度为正。需要保留时应在返回前复制，或装入生命周期及并发已协调的空闲会话。其他状态下 `data == NULL`、`size == 0`。`http_status` 为记录的 HTTP 响应码，无记录为 `0`。拒绝重定向时记录对应的重定向响应码。

| 状态后缀 | 完成条件 |
| --- | --- |
| `OK` | HTTP 200 和有效非空 dBAR 响应。 |
| `ACCURATERIP_NOT_FOUND` | HTTP 404。 |
| `ACCURATERIP_NETWORK_ERROR` | 传输失败、超时、重定向被阻止、未收到 HTTP 200 或其他不可接受的状态。 |
| `INVALID_ACCURATERIP` | 长度超限、HTTP 200 正文为空或 dBAR 验证失败。 |
| `CANCELLED` | Foundation 报告取消，且此前没有记录其他错误分类。 |

已分类的 HTTP、重定向或大小错误优先于后来收到的取消。失败也可能有非零 `http_status`，例如收到响应头后取消。

### 12.5 `xld_ripper_accuraterip_query_start`

{{synopsis}}

**约束。** `disc`、`callback` 和 `query` 必需。支持查询所需的 `disc->accuraterip_tracks` 为 `1..99`。`context` 可空。进入前应使回调和上下文可用，回调可能先于启动函数返回。

**行为。** 复制 TOC 快照。Foundation 请求和资源超时配置均为 15 秒。初始 URL 用无符号十进制轨数和小写十六进制 ID 生成。

```text
http://www.accuraterip.com/accuraterip/%x/%x/%x/dBAR-%03u-%08x-%08x-%08x.bin
```

三个目录数字依次来自 `accuraterip_id1` 的 3–0 位、7–4 位和 11–8 位。其余参数依次是 `accuraterip_tracks`、`accuraterip_id1`、`accuraterip_id2` 和 `accuraterip_cddb_id`。宿主应用的网络传输策略继续适用。会话为临时会话，关闭 Cookie 与凭据存储。重定向要求主机仍为 `www.accuraterip.com`，无用户名或密码，采用默认端口或显式 HTTP 80、HTTPS 443。HTTP 可重定向至 HTTP 或 HTTPS，HTTPS 只能重定向至 HTTPS。HTTP 200 声明或实际收到的正文超出 dBAR 上限时以 `INVALID_ACCURATERIP` 完成。

**返回。** 必需指针为空或轨数大于 99 返回 `INVALID_ARGUMENT`，随后轨数为零返回 `UNSUPPORTED`，查询或任务创建失败返回 `NO_MEMORY`。失败时将有效的 `*query` 置空，且不会调度回调。`OK` 经 `*query` 转移查询句柄所有权，查询结果由回调报告。使用 `xld_ripper_accuraterip_query_free` 释放句柄。

### 12.6 `xld_ripper_accuraterip_query_cancel`

{{synopsis}}

**行为。** 尽力取消异步任务。空句柄时无操作。若与完成竞争，结果仍可能成功。已启动的查询仍调用一次完成回调。调用者继续持有句柄，应保持上下文直到回调返回。

### 12.7 `xld_ripper_accuraterip_query_free`

{{synopsis}}

**行为。** 释放调用者持有的句柄。空指针时无操作。待完成的查询独立运行到回调结束。需要取消时应在句柄有效期间调用取消函数。同步要求见 §5。

## 13 校验与验证规则

### 13.1 TOC 布局与标识

支持单 session 纯音频光盘，以及第一 session 全为音轨、第二 session 仅有一条末尾数据轨的 CD Extra。令 `T` 为总轨数，`N` 为符合要求的音轨数，`s_i` 是 `i` 在 `1..T` 时对应轨的 INDEX 01 LSN，`L` 为整盘最终 lead-out LSN。位置取未经校正的 TOC 值，使用整数除法与无符号 32 位运算。`decimal_digit_sum` 表示十进制各位数字之和。

```text
accuraterip_tracks  = N
accuraterip_id1     = L + sum(s_i, i = 1..N)
accuraterip_id2     = L*(N+1) + sum(max(s_i, 1)*i, i = 1..N)
digit_sum          = sum(decimal_digit_sum(floor(s_i/75) + 2), i = 1..T)
duration           = floor(L/75) - floor(s_1/75)
accuraterip_cddb_id = ((digit_sum % 255) << 24) | (duration << 8) | T
```

### 13.2 PCM CRC-32

两个 CRC-32 累加器以 `0xffffffff` 初始化，使用反射多项式 `0xedb88320`，末字节后异或 `0xffffffff`。每字节先异或到累加器低 8 位，再做八次右移。每次右移前最低位为 1 时，右移后异或多项式。`crc32` 包括输出 PCM 的每个字节。`crc32_skip_zero` 处理相同顺序的流，跳过每个零值 16 位声道样本的两个字节。非零声道样本的两个字节都计入，包括其值为零的单个字节。补零帧计入普通 CRC，在排零 CRC 中跳过。空回调丢弃 PCM 时仍按相同逻辑流计算。

### 13.3 直接 AccurateRip 校验

符合布局的音轨即使未载入 dBAR 也计算直接 v1 和 v2 校验。设有 `n` 个输出帧，`i` 为从零开始的输出帧索引。`word_i` 的低 16 位为左声道位模式，高 16 位为右声道位模式。求和范围包含两端。

```text
first = 2939             （轨 1），否则为 0
last  = n - 1 - 2940     （轨 N），否则为 n - 1
p_i   = uint64(word_i) * (i + 1)
AR v1 = sum(low32(p_i),             first <= i <= last) mod 2^32
AR v2 = sum(low32(p_i) + high32(p_i), first <= i <= last) mod 2^32
```

同时是首轨和末轨时应用两个边界。空和为零。即使忽略开头的帧，权重也按原始索引计算。补零按其逻辑位置参与计算。

### 13.4 数据库匹配与异版校验

每轨用记录的 confidence 字节查表。零 confidence 不建立匹配条目。校验键重复且 confidence 为正时，后出现的记录为该键提供 confidence。偏移校验表也排除校验键零。提交总数按全部记录累加本轨的 confidence，包括重复键。

对至少 `455 * 588` 帧、且有正 confidence 记录的符合条件音轨，还会探测异版偏移。按 `-2352` 到 `2351` 的顺序扫描偏移 `d`，最多取 20 个非零候选。偏移探测校验是轨道流中 `word_(450*588+d+j) * (j+1)` 对 `j` 在 `0..587` 下的和，按 `2^32` 取模。偏移和校验值均非零且校验命中偏移表时，加入相应偏移候选。

每个候选使用与直接校验相同的权重和边界，逻辑位置 `i` 的样本来自偏移校正后的流位置 `i+d`。轨 1 之后可读取输出前最多四个扇区的上下文，最后一条符合条件的轨之前可读取输出后最多四个扇区。辅助读取受 §4 连续音频区间约束，失败可终止提取。异版偏移用于验证计算。

每个版本选择 confidence 最高的异版匹配。同 confidence 选择较早扫描的候选。同版本也有直接匹配时，直接匹配的 confidence 优先，异版校验及偏移仍可保留。

### 13.5 AccurateRip 验证分类

下列常量均带 `XLD_RIPPER_AR_` 前缀，作为 `result.complete == 1` 时的 `result.accuraterip_status` 值。

| 后缀 | 值 | 条件 |
| --- | ---: | --- |
| `NOT_APPLICABLE` | 0 | HTOA 或布局中无适用音轨。 |
| `NO_DATA` | 1 | 轨道适用但未载入 dBAR。 |
| `TRACK_NOT_FOUND` | 2 | 已载入 dBAR，但本轨无正 confidence。 |
| `MISMATCH` | 3 | 本轨有正 confidence，直接及异版校验均不匹配。 |
| `MATCH_V1` | 4 | 两种直接校验中仅 v1 匹配。 |
| `MATCH_V2` | 5 | 两种直接校验中仅 v2 匹配。 |
| `MATCH_BOTH` | 6 | 直接 v1 和 v2 均匹配。 |
| `PRESSING_V1` | 7 | 无直接匹配。有 v1 异版匹配，无 v2 异版匹配。 |
| `PRESSING_V2` | 8 | 无直接匹配。有 v2 异版匹配，所选 v1 偏移缺失或不同。 |
| `PRESSING_BOTH` | 9 | 无直接匹配，两版本所选的非零偏移相同。 |

分类时直接匹配优先。`MISMATCH`、`TRACK_NOT_FOUND`、`NO_DATA` 和 `NOT_APPLICABLE` 都可以是完整提取的验证结果。设备、输出、调速及损坏信息由独立提取状态报告。
