"use strict";

const dictionary = {
    overview: ["Overview", "概览"],
    reference: ["API Reference", "API 参考"],
    examples: ["Examples", "用例"],
    gettingStarted: ["Getting started", "快速入门"],
    apiGroups: ["API reference", "API 参考"],
    fundamentals: ["Technical reference", "技术参考"],
    onThisPage: ["On this page", "本页目录"],
    docs: ["Documentation", "文档"],
    search: ["Search docs", "搜索文档"],
    searchTitle: ["Search documentation", "搜索文档"],
    searchPlaceholder: ["Search for symbols, topics, and examples…", "搜索符号、主题或用例…"],
    noResults: ["No matching documents.", "没有匹配的文档。"],
    copy: ["Copy", "复制"],
    copied: ["Copied", "已复制"],
    copyFailed: ["Copy failed", "复制失败"],
    related: ["Related API and guides", "相关接口与指南"],
    availableExamples: ["Related examples", "相关用例"],
    moreExamples: ["All examples", "全部用例"],
    viewReference: ["Open API reference", "查看 API 参考"],
    shell: ["Shell", "命令行"],
    text: ["Text", "文本"],
    language: ["Documentation language", "文档语言"],
    openNav: ["Open navigation", "打开导航"],
    closeNav: ["Close navigation", "关闭导航"],
    closeSearch: ["Close search", "关闭搜索"],
    skip: ["Skip to content", "跳到正文"],
    source: ["Source on GitHub", "GitHub 源码"],
};

const identifiers = ["identity", "devices", "session", "options", "extraction", "accuraterip"];
const fundamentals = ["scope", "abi", "status", "media", "ownership", "types", "checksums"];
const referenceDescriptions = {
    identity: ["Release version, ABI version, and status descriptions.", "发行版本、ABI 版本和状态描述。"],
    devices: ["Enumerate optical drives and choose a media path.", "枚举光驱并选择介质路径。"],
    session: ["Open a disc session and read track boundaries and pregaps.", "打开会话，获取轨道范围和 pregap。"],
    options: ["Configure reading, offset correction, speed, and C2.", "配置读取模式、偏移、调速与 C2。"],
    extraction: ["Stream PCM and control synchronous extraction.", "流式接收 PCM，查询进度或取消提取。"],
    accuraterip: ["Validate dBAR data and query the online database.", "验证 dBAR 数据并查询在线数据库。"],
};

const docTitles = {
    overview: dictionary.overview,
    reference: dictionary.reference,
    examples: dictionary.examples,
};
const releaseTag = `v${documentationVersion.release}`;
const abiVersion = `ABI ${documentationVersion.abi}`;
const releaseUrl = `https://github.com/Juhao73692/libxldripper/releases/tag/${releaseTag}`;

const routes = new Map();
const clauses = new Map();
for (const [page, entry] of Object.entries(reference)) {
    for (const section of [entry, ...entry.sections]) {
        routes.set(section.id, {page, title: section.title, contents: section.body});
        clauses.set(section.number, section.id);
    }
}
for (const guide of guides)
    routes.set(guide.id, {page: guide.id, title: guide.title, contents: guide.summary});
for (const [id, title] of Object.entries(docTitles))
    routes.set(id, {page: id, title});

const searchItems = Array.from(routes, ([id, item]) => ({id, ...item}));
const constants = new Set();
for (const [id, entry] of routes) {
    if (!entry.contents) continue;
    const prefixed = [...entry.contents[0].matchAll(/`(XLD_RIPPER_[A-Z0-9_]+)`/g)];
    const namespace = id === "section-3-1" ? "XLD_RIPPER_"
        : id === "section-13-5" ? "XLD_RIPPER_AR_" : "";
    const suffixes = namespace
        ? [...entry.contents[0].matchAll(/^\| `([A-Z0-9_]+)` \| \d+ \|/gm)]
        : [];
    const names = [...suffixes.map(match => namespace + match[1]), ...prefixed.map(match => match[1])];
    const keywords = id.startsWith("section-") || id === "media" || id === "abi" || id === "xld_ripper_options";
    if (!keywords) continue;
    for (const name of names) {
        if (constants.has(name)) continue;
        constants.add(name);
        searchItems.push({id, page: entry.page, title: [name, name], contents: entry.contents});
    }
}

const get = id => document.getElementById(id);
const main = get("main");
const menu = get("menu-toggle");
const dialog = get("search-dialog");
const input = get("search-input");
let language = new URLSearchParams(location.search).get("lang") === "zh" ? 1 : 0;
let activeId;
let activePage;

const localize = values => values[language];
const t = key => localize(dictionary[key]);
const escaped = value => String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const plainTitle = value => value.replace(/^`|`$/g, "");
const label = id => plainTitle(localize(routes.get(id).title));
const shortTitle = id => label(id).replace(/^xld_ripper_/, "");

function inline(text) {
    const token = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|§(\d+(?:\.\d+)?)/g;
    let html = "";
    let end = 0;
    for (const match of text.matchAll(token)) {
        html += escaped(text.slice(end, match.index));
        if (match[1]) {
            const code = `<code>${escaped(match[1])}</code>`;
            const symbol = match[1];
            html += symbol.startsWith("xld_ripper_") && routes.has(symbol)
                ? `<a href="#${symbol}">${code}</a>` : code;
        } else if (match[2]) {
            html += `<strong>${escaped(match[2])}</strong>`;
        } else if (match[3]) {
            html += `<em>${escaped(match[3])}</em>`;
        } else {
            const id = clauses.get(match[4]);
            html += id ? `<a href="#${id}">${match[0]}</a>` : match[0];
        }
        end = match.index + match[0].length;
    }
    return html + escaped(text.slice(end));
}

function highlight(code, languageName) {
    const pattern = /\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:const|if|else|return|for|void|static|typedef|unsigned|int|char|struct|include|NULL|uint32_t|int16_t|size_t)\b|\b(?:XLD_RIPPER_[A-Z0-9_]+|0x[\da-fA-F]+|\d+)\b/g;
    if (languageName !== "C") return escaped(code);
    let html = "";
    let end = 0;
    for (const match of code.matchAll(pattern)) {
        const value = match[0];
        const kind = value.startsWith("//") ? "comment" : /^["']/.test(value) ? "string"
            : /^[0-9X]/.test(value) ? "constant" : "keyword";
        html += escaped(code.slice(end, match.index));
        html += `<span class="syntax-${kind}">${escaped(value)}</span>`;
        end = match.index + value.length;
    }
    return html + escaped(code.slice(end));
}

function codeBlock(code, languageName, filename) {
    const codeLabel = filename || languageName;
    return `<figure class="code-block">
        <figcaption class="code-header">
            <span>${escaped(codeLabel)}</span>
            <button class="copy-button" type="button"><span class="copy-icon" aria-hidden="true"></span>${t("copy")}</button>
        </figcaption>
        <pre tabindex="0"><code>${highlight(code, languageName)}</code></pre>
    </figure>`;
}

function markdown(text) {
    const lines = text.split("\n");
    const output = [];
    let paragraph = [];
    function flush() {
        if (paragraph.length) output.push(`<p>${inline(paragraph.join(" "))}</p>`);
        paragraph = [];
    }
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) {
            flush();
        } else if (line.startsWith("```")) {
            flush();
            const code = [];
            const languageName = {c: "C", sh: t("shell")}[line.slice(3)] || t("text");
            while (++i < lines.length && !lines[i].startsWith("```")) code.push(lines[i]);
            output.push(codeBlock(code.join("\n"), languageName));
        } else if (line.startsWith("| ")) {
            flush();
            const rows = [];
            while (i < lines.length && lines[i].startsWith("| ")) {
                rows.push(lines[i].slice(1, -1).split("|").map(cell => cell.trim()));
                i++;
            }
            i--;
            const header = rows[0].map(cell => `<th scope="col">${inline(cell)}</th>`).join("");
            const tableBody = rows.slice(2).map(row =>
                `<tr>${row.map(cell => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("");
            output.push(`<div class="table-wrap" tabindex="0"><table><thead><tr>${header}</tr></thead>
                <tbody>${tableBody}</tbody></table></div>`);
        } else if (line.startsWith("- ")) {
            flush();
            const items = [];
            while (i < lines.length && lines[i].startsWith("- "))
                items.push(`<li>${inline(lines[i++].slice(2))}</li>`);
            i--;
            output.push(`<ul>${items.join("")}</ul>`);
        } else {
            paragraph.push(line);
        }
    }
    flush();
    return output.join("");
}

function navLink(id, {short = false, top = false} = {}) {
    const text = short ? shortTitle(id) : label(id);
    const referencePage = id === "reference" && Boolean(reference[activePage]);
    const examplePage = id === "examples" && guides.some(guide => guide.id === activePage && guide.id !== "install");
    const current = id === activeId || id === activePage || (top && (referencePage || examplePage));
    return `<a href="#${id}" ${current ? 'aria-current="page"' : ""}>${escaped(text)}</a>`;
}

function navigation() {
    const navSection = (title, ids) => `<section class="nav-section"><h2>${t(title)}</h2>
        ${ids.map(id => navLink(id)).join("")}</section>`;
    get("top-nav").innerHTML = ["overview", "reference", "examples"].map(id => navLink(id, {top: true})).join("");
    get("sidebar-nav").innerHTML = [
        navSection("gettingStarted", ["overview", "install", "examples"]),
        navSection("apiGroups", identifiers),
        navSection("fundamentals", ["abi", "types", "status", "media", "ownership", "checksums", "scope"]),
    ].join("") + `<div class="sidebar-version"><a href="${releaseUrl}">${releaseTag}</a><code>${abiVersion}</code></div>`;
}

function action(id, text, primary = false) {
    return `<a class="action${primary ? " primary" : ""}" href="#${id}">${escaped(text)} <span aria-hidden="true">→</span></a>`;
}

function card(id, description, marker = "") {
    return `<a class="card" href="#${id}">
        ${marker ? `<span class="card-mark" aria-hidden="true">${escaped(marker)}</span>` : ""}
        <span class="card-heading">${escaped(label(id))}<span class="card-arrow" aria-hidden="true">↗</span></span>
        <span class="card-text">${escaped(localize(description))}</span>
    </a>`;
}

function home() {
    const start = guides.find(guide => guide.id === "install");
    const inspect = guides.find(guide => guide.id === "inspect-disc");
    const stream = guides.find(guide => guide.id === "stream-pcm");
    const verify = guides.find(guide => guide.id === "verify-local");
    return `<div class="homepage">
        <section class="hero">
            <div class="hero-copy">
                <p class="kicker">${localize(["C API FOR MACOS", "MACOS · C 接口"])}</p>
                <h1>${localize(["CD audio,<br>frame by frame.", "读取 CD 音频<br>从每一帧开始。"])}</h1>
                <p>${localize([
                    "Use libxldripper to read physical CDs, stream PCM, and verify tracks with AccurateRip.",
                    "用 libxldripper 读取实体光盘、流式提取 PCM，并用 AccurateRip 校验音轨。",
                ])}</p>
                <div class="hero-actions">${action("reference", t("viewReference"), true)}${action("examples", label("examples"))}</div>
            </div>
        </section>
        <dl class="spec-strip">
            <div><dt>${localize(["Release", "发行版"])}</dt><dd><a href="${releaseUrl}">${releaseTag}</a></dd></div>
            <div><dt>${localize(["Binary interface", "二进制接口"])}</dt><dd>${abiVersion}</dd></div>
            <div><dt>${localize(["Audio format", "音频格式"])}</dt><dd>${localize(["44.1 kHz · 16-bit stereo", "44.1 kHz · 16 位立体声"])}</dd></div>
            <div><dt>${localize(["Platform", "平台"])}</dt><dd>macOS 11+</dd></div>
        </dl>
        <section class="home-section">
            <div class="section-heading">
                <div><h2>${t("gettingStarted")}</h2><p>${escaped(localize([
                    "From your first build to a verified extraction.",
                    "从第一次构建到完成抓轨校验。",
                ]))}</p></div>
                <a class="text-link" href="#examples">${t("moreExamples")} <span aria-hidden="true">→</span></a>
            </div>
            <div class="cards home-cards">
                ${card("install", start.summary, ">_")}
                ${card("inspect-disc", inspect.summary, "◉")}
                ${card("stream-pcm", stream.summary, "≈")}
            </div>
        </section>
        <section class="home-section top-task">
            <div><h2>${escaped(label(verify.id))}</h2><p>${escaped(localize(verify.summary))}</p>
                <a class="text-link" href="#verify-local">${localize(["Read the example", "查看用例"])} →</a></div>
            ${codeBlock(verify.sections[0].code, t("shell"))}
        </section>
    </div>`;
}

function breadcrumb(parent, title) {
    const first = `<a href="#overview">${t("docs")}</a>`;
    const middle = parent ? `<span aria-hidden="true">/</span><a href="#${parent}">${escaped(label(parent))}</a>` : "";
    return `<div class="breadcrumb">${first}${middle}<span aria-hidden="true">/</span><span>${escaped(title)}</span></div>`;
}

function heading(title, {parent = null, summary = "", detail = ""} = {}) {
    return `<header class="article-head">${breadcrumb(parent, title)}
        <h1>${escaped(title)}</h1>${summary ? `<p>${escaped(summary)}</p>` : ""}
        ${detail ? `<span class="article-detail">${escaped(detail)}</span>` : ""}
    </header>`;
}

function indexPage(id) {
    if (id === "examples") {
        const summary = localize([
            "Practical examples for physical CD extraction and verification. Start with the build guide and substitute the current media path for /dev/disk4.",
            "实体 CD 抓轨和校验的实用示例。请先完成构建，并用当前介质路径替换 /dev/disk4。",
        ]);
        return `${heading(label(id), {summary})}<div class="cards">
            ${guides.filter(guide => guide.id !== "install").map(guide => card(guide.id, guide.summary, guide.language)).join("")}
        </div>`;
    }
    const summary = localize([
        `All 24 public C functions, both callback types, and the ${abiVersion} contract for macOS.`,
        `覆盖全部 24 个公开 C 函数、两类回调，以及 macOS 上 ${abiVersion} 的接口契约。`,
    ]);
    return `${heading(label(id), {summary})}<div class="cards">
        ${identifiers.map(id => card(id, referenceDescriptions[id])).join("")}</div>
        <section class="home-section"><div class="section-heading"><h2>${t("fundamentals")}</h2></div>
        <div class="link-grid">${fundamentals.map(id => `<a href="#${id}">${escaped(label(id))} <span aria-hidden="true">↗</span></a>`).join("")}</div>
        </section>`;
}

function relatedLinks(title, ids) {
    return `<section class="related-links"><h2>${title}</h2>
        <div class="link-grid">${ids.map(id => `<a href="#${id}">${escaped(label(id))} <span aria-hidden="true">↗</span></a>`).join("")}</div>
    </section>`;
}

function referencePage(id) {
    const entry = reference[id];
    const articles = entry.sections.map(section => `<section id="${section.id}" class="reference-section">
        <h2>${section.id.startsWith("xld_ripper_") ? `<code>${escaped(label(section.id))}</code>` : escaped(label(section.id))}
            <a class="permalink" href="#${section.id}" aria-label="${escaped(label(section.id))}">#</a></h2>
        ${markdown(localize(section.body))}
        </section>`).join("");
    const groupIds = [id, ...entry.sections.map(section => section.id)];
    const related = guides.filter(guide => guide.related.some(id => groupIds.includes(id))).map(guide => guide.id);
    const aside = entry.sections.map(section => navLink(section.id, {short: true})).join("");
    const summary = referenceDescriptions[id] ? localize(referenceDescriptions[id]) : "";
    return `<div class="article-grid"><article>
        ${heading(label(id), {parent: "reference", summary, detail: identifiers.includes(id) ? "<xld/ripper.h>" : ""})}
        ${markdown(localize(entry.body))}${articles}${related.length ? relatedLinks(t("availableExamples"), related) : ""}
        </article>${aside ? pageOutline(aside) : ""}</div>`;
}

function pageOutline(links) {
    return `<aside class="page-outline"><nav aria-label="${t("onThisPage")}"><h2>${t("onThisPage")}</h2>${links}</nav></aside>`;
}

function guidePage(guide) {
    const parts = guide.sections.map((section, index) => {
        const id = `${guide.id}-step-${index + 1}`;
        const title = escaped(localize(section.title));
        const note = section.note ? `<aside class="callout">${inline(localize(section.note))}</aside>` : "";
        return {
            link: `<a href="#${id}">${title}</a>`,
            html: `<section class="guide-step" id="${id}"><h2>${title}</h2>
                ${section.text ? `<p>${inline(localize(section.text))}</p>` : ""}
                ${note}${codeBlock(section.code, section.language === "Shell" ? t("shell") : section.language, section.filename)}
                </section>`,
        };
    });
    return `<div class="article-grid"><article>
        ${heading(localize(guide.title), {parent: "examples", summary: localize(guide.summary)})}
        ${parts.map(part => part.html).join("")}
        ${relatedLinks(t("related"), guide.related)}
        </article>${pageOutline(parts.map(part => part.link).join(""))}</div>`;
}

function footer() {
    return `<footer class="footer"><span>libxldripper <a class="footer-version" href="${releaseUrl}">${releaseTag}</a> · ${abiVersion}</span>
        <a class="text-link" href="https://github.com/Juhao73692/libxldripper">${t("source")} <span aria-hidden="true">↗</span></a></footer>`;
}

function updateLabels() {
    document.documentElement.lang = language ? "zh-Hans" : "en";
    get("lang-en").setAttribute("aria-pressed", String(!language));
    get("lang-zh").setAttribute("aria-pressed", String(Boolean(language)));
    get("language-switch").setAttribute("aria-label", t("language"));
    get("search-label").textContent = t("search");
    get("open-search").setAttribute("aria-label", t("searchTitle"));
    get("search-dialog-title").textContent = t("searchTitle");
    get("close-search").setAttribute("aria-label", t("closeSearch"));
    input.placeholder = t("searchPlaceholder");
    input.setAttribute("aria-label", t("searchTitle"));
    get("top-nav").setAttribute("aria-label", t("docs"));
    get("sidebar-nav").setAttribute("aria-label", t("docs"));
    document.querySelector(".skip-link").textContent = t("skip");
}

function render() {
    const hash = location.hash.slice(1);
    const step = hash.match(/^(.+)-step-(\d+)$/);
    const id = routes.has(hash) ? hash : step && routes.has(step[1]) ? step[1] : "overview";
    activeId = id;
    activePage = routes.get(id).page;
    document.title = `${label(id)} · libxldripper`;
    updateLabels();
    navigation();
    const guide = guides.find(guide => guide.id === activePage);
    const content = activePage === "overview" ? home()
        : guide ? guidePage(guide)
        : reference[activePage] ? referencePage(activePage)
        : indexPage(activePage);
    main.innerHTML = content + footer();
    setDrawer(false);
    requestAnimationFrame(() => {
        const target = hash && get(hash);
        if (target && main.contains(target)) target.scrollIntoView({block: "start"});
        else window.scrollTo(0, 0);
    });
}

function switchLanguage(nextLanguage) {
    if (nextLanguage === language) return;
    const url = new URL(location.href);
    url.searchParams.set("lang", nextLanguage ? "zh" : "en");
    history.replaceState(null, "", url);
    language = nextLanguage;
    render();
}

function setDrawer(open) {
    document.body.classList.toggle("drawer-open", open);
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", t(open ? "closeNav" : "openNav"));
}

function matches(query) {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return ["xld_ripper_session_open", "xld_ripper_extract_track", "stream-pcm", "abi"]
        .map(id => searchItems.find(item => item.id === id));
    return searchItems.map(item => {
        const title = item.title.join(" ").toLowerCase();
        const contents = (item.contents || []).join(" ").toLowerCase();
        if (!terms.every(term => title.includes(term) || contents.includes(term))) return null;
        const rank = terms.reduce((score, term) => score + (title.includes(term) ? 8 : 0)
            + (item.id.toLowerCase() === term || item.id.toLowerCase() === `xld_ripper_${term}` ? 20 : 0), 0);
        return {item, rank};
    }).filter(Boolean).sort((a, b) => b.rank - a.rank).slice(0, 16).map(match => match.item);
}

function populateSearch() {
    const results = matches(input.value);
    const list = get("search-results");
    list.innerHTML = results.length ? results.map(result => `<li><a href="#${result.id}">
        <span>${escaped(plainTitle(localize(result.title)))}</span><small>${escaped(label(result.page))}</small>
        </a></li>`).join("") : `<li class="empty-search">${t("noResults")}</li>`;
    get("search-count").textContent = localize([`${results.length} results`, `显示 ${results.length} 条结果`]);
}

function openSearch() {
    if (dialog.open) return;
    setDrawer(false);
    input.value = "";
    populateSearch();
    dialog.showModal();
    input.focus();
}

async function copyCode(button) {
    const snippet = button.closest("figure").querySelector("pre").textContent;
    const original = button.innerHTML;
    let successful = false;
    try {
        await navigator.clipboard.writeText(snippet);
        successful = true;
    } catch {
        const field = document.createElement("textarea");
        field.className = "sr-only";
        field.value = snippet;
        document.body.append(field);
        field.select();
        successful = document.execCommand("copy");
        field.remove();
        button.focus({preventScroll: true});
    }
    const message = t(successful ? "copied" : "copyFailed");
    button.textContent = message;
    button.disabled = true;
    get("copy-status").textContent = message;
    setTimeout(() => {
        button.innerHTML = original;
        button.disabled = false;
    }, 1800);
}

get("lang-en").addEventListener("click", () => switchLanguage(0));
get("lang-zh").addEventListener("click", () => switchLanguage(1));
menu.addEventListener("click", () => setDrawer(!document.body.classList.contains("drawer-open")));
get("open-search").addEventListener("click", openSearch);
get("close-search").addEventListener("click", () => dialog.close());
input.addEventListener("input", populateSearch);
dialog.addEventListener("click", event => {
    if (event.target.closest("a") || event.target === dialog) dialog.close();
});
dialog.addEventListener("keydown", event => {
    const links = Array.from(get("search-results").querySelectorAll("a"));
    if (!links.length) return;
    if (event.key === "Enter" && event.target === input) {
        event.preventDefault();
        links[0].click();
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const current = links.indexOf(document.activeElement);
        const next = current < 0 ? (event.key === "ArrowDown" ? 0 : links.length - 1)
            : current + (event.key === "ArrowDown" ? 1 : -1);
        (links[next] || input).focus();
    }
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !dialog.open) setDrawer(false);
    if (event.defaultPrevented) return;
    const shortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
    const slash = event.key === "/" && !event.target.closest("input, textarea, [contenteditable]");
    if (shortcut || slash) {
        event.preventDefault();
        openSearch();
    }
});
main.addEventListener("click", event => {
    const button = event.target.closest(".copy-button");
    if (button) copyCode(button);
});
document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault();
    main.focus();
    main.scrollIntoView({block: "start"});
});
get("sidebar").addEventListener("click", event => {
    if (event.target.closest("a")) setDrawer(false);
});
window.addEventListener("hashchange", render);
render();
