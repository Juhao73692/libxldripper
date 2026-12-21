# libxldripper web documentation

Open [index.html](index.html) in a browser, or serve this directory from any
static HTTP server. The site uses no package manager or runtime services.
CMake installs the [formal interface specification](../api.md) separately.
The online edition is published by the `Publish documentation` workflow.
[GitHub Pages](https://juhao73692.github.io/libxldripper/)

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory docs/web
```

Use **EN** and **中文** to switch languages. Direct links retain their section
in either language. Use `/` or `⌘K` / `Ctrl+K` to search.

## 维护网页

直接在浏览器打开 [index.html](index.html)，也可从源码根目录运行上面的预览命令。
GitHub Pages 工作流从 `main` 部署 HTML、样式、脚本和素材。安装包通过独立的
CMake 规则分发正式的 Markdown 规范。

更新英语规范时修改 [`docs/api.md`](../api.md)，同步中文内容到
[`reference.zh.md`](reference.zh.md)，然后从源码根目录运行以下命令。
脚本复用英文规范中的 C 声明，并检查两种语言的条款编号及公开符号标题。
网页的发行版本和 ABI 取自 `CMakeLists.txt`。`--check` 检查 README 和中英文
规范的版本标注，以及生成文件是否已同步。

```sh
python3 docs/web/sync-reference.py
python3 docs/web/sync-reference.py --check
```

[`guides.js`](guides.js) 管理中英用例及共用代码。导航和内容结构参考
[libcurl 的独立示例索引](https://curl.se/libcurl/c/example.html)和
[libuv 的分类 API 参考](https://docs.libuv.org/en/stable/api.html)。

## Hero asset

[`assets/compact-disc.webp`](assets/compact-disc.webp) was produced with the
built-in ImageGen tool and optimized as a WebP. Generation prompt follows.

> Product photography for the right half of a high-end audio developer documentation website. One unbranded real compact disc viewed from the reflective underside, flat on deep muted pine-green studio backdrop, broad top-down frame with a single slightly angled disc center toward the right. A clean silver center hole, subtle realistic concentric grooves, iridescent light in celadon, amber and soft violet traveling diagonally across the real compact disc, restrained directional light. Dark forest green behind the left edge blending into #101f1b. Horizontal 3:2 composition, CD is large, nearly whole with a minor crop at right. Quiet, precise, photographic. No text, people, printed artwork, packaging, watermark or other objects.
