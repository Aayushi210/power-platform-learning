#!/usr/bin/env python3
"""Build the Power Platform learning site.

Reads tools/modules.json and src/pages/<slug>.html fragments and writes:
  index.html, roadmap.html, learn/<slug>.html, assets/js/search-index.js
Run from anywhere:  python3 tools/build.py
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "pages"
OUT_LEARN = ROOT / "learn"
SITE_NAME = "Power Platform Path"
VERSION = "2026.12"

META_RE = re.compile(r"^\s*<!--meta\s+(\{.*?\})\s*-->", re.S)
HEAD_RE = re.compile(r"<(h[23])([^>]*)>(.*?)</\1>", re.S | re.I)
ID_RE = re.compile(r'\sid="([^"]+)"')
TAG_RE = re.compile(r"<[^>]+>")
MERMAID_RE = re.compile(r'(<div class="mermaid">)(.*?)(</div>)', re.S)


def slugify(text):
    text = TAG_RE.sub("", html.unescape(text)).lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or "section"


def plain(text):
    return re.sub(r"\s+", " ", TAG_RE.sub(" ", html.unescape(text))).strip()


def load_modules():
    data = json.loads((ROOT / "tools" / "modules.json").read_text())
    flat = []
    for stage in data["stages"]:
        for m in stage["modules"]:
            m["stage"] = stage
            flat.append(m)
    return data["stages"], flat


def process_fragment(raw, slug):
    meta = {}
    m = META_RE.match(raw)
    if m:
        meta = json.loads(m.group(1))
        raw = raw[m.end():]
    raw = MERMAID_RE.sub(
        lambda mm: mm.group(1) + mm.group(2).replace("&gt;", ">").replace("&lt;", "<").replace("&amp;", "&") + mm.group(3),
        raw,
    )
    # An h2 that opens a section and has no id links to the section itself.
    raw = re.sub(r'(<section id="([^"]+)"[^>]*>\s*)<h2(?![^>]*\sid=)([^>]*)>',
                 lambda mm: f'{mm.group(1)}<h2 data-sec="{mm.group(2)}"{mm.group(3)}>', raw)
    existing = set(ID_RE.findall(raw))
    toc, seen = [], set()

    def fix(match):
        tag, attrs, inner = match.group(1), match.group(2), match.group(3)
        sec = re.search(r'\sdata-sec="([^"]+)"', attrs)
        if sec:
            hid = sec.group(1)
            attrs = attrs.replace(sec.group(0), "")
            toc.append((tag.lower(), hid, plain(inner)))
            return f"<{tag}{attrs}>{inner}</{tag}>"
        idm = ID_RE.search(attrs)
        hid = idm.group(1) if idm else slugify(inner)
        base, n = hid, 2
        while not idm and (hid in seen or hid in existing):
            hid = f"{base}-{n}"
            n += 1
        seen.add(hid)
        if not idm:
            attrs = f' id="{hid}"' + attrs
        toc.append((tag.lower(), hid, plain(inner)))
        return f"<{tag}{attrs}>{inner}</{tag}>"

    body = HEAD_RE.sub(fix, raw)
    words = len(plain(body).split())
    return meta, body, toc, words


def sidebar(stages, current, prefix):
    parts = ['<nav class="sidebar" id="sidebar" aria-label="Course modules">',
             f'<a class="side-link side-top{" active" if current == "roadmap" else ""}" href="{prefix}roadmap.html">Roadmap &amp; progress</a>']
    for st in stages:
        parts.append(f'<div class="side-stage"><div class="side-stage-title">{html.escape(st["title"])}</div>')
        for m in st["modules"]:
            cls = "side-link" + (" active" if m["slug"] == current else "")
            deep = '<span class="deep-dot" title="Deep dive"></span>' if m.get("deep") else ""
            parts.append(
                f'<a class="{cls}" data-slug="{m["slug"]}" href="{prefix}learn/{m["slug"]}.html">'
                f'<span class="tick" aria-hidden="true"></span><span class="side-text">{html.escape(m["title"])}</span>{deep}</a>')
        parts.append("</div>")
    parts.append("</nav>")
    return "\n".join(parts)


def page(title, description, body, prefix, stages, current, extra_class=""):
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)} · {SITE_NAME}</title>
<meta name="description" content="{html.escape(description)}">
<script>(function(){{try{{var t=localStorage.getItem('ppp-theme');if(!t){{t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}}document.documentElement.dataset.theme=t}}catch(e){{}}}})();</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github.min.css" id="hl-light">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github-dark.min.css" id="hl-dark" disabled>
<link rel="stylesheet" href="{prefix}assets/css/style.css">
</head>
<body class="{extra_class}" data-prefix="{prefix}" data-page="{current}">
<div class="read-progress" id="readProgress"></div>
<header class="topbar">
  <button class="icon-btn menu-btn" id="menuBtn" aria-label="Open menu"><span></span><span></span><span></span></button>
  <a class="brand" href="{prefix}index.html"><span class="logo" aria-hidden="true"><i></i><i></i><i></i><i></i></span>{SITE_NAME}</a>
  <div class="search">
    <input id="searchInput" type="search" placeholder="Search topics… ( / )" autocomplete="off" aria-label="Search">
    <div class="search-results" id="searchResults" role="listbox"></div>
  </div>
  <a class="top-link" href="{prefix}roadmap.html">Roadmap</a>
  <a class="top-link" href="{prefix}learn/interview.html">Interview</a>
  <button class="icon-btn" id="themeBtn" aria-label="Toggle dark mode"><span class="sun">☀</span><span class="moon">☾</span></button>
</header>
<div class="shell">
{sidebar(stages, current, prefix)}
<div class="scrim" id="scrim"></div>
{body}
</div>
<script src="{prefix}assets/js/search-index.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/powershell.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/csharp.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/languages/typescript.min.js"></script>
<script src="{prefix}assets/js/app.js"></script>
<script src="{prefix}assets/js/rag-core.js"></script>
<script src="{prefix}assets/js/rag-providers.js"></script>
<script src="{prefix}assets/js/rag-chat.js"></script>
</body>
</html>
"""


def build_module(m, idx, flat, stages):
    path = SRC / f"{m['slug']}.html"
    if not path.exists():
        meta, body, toc, words = {"summary": "This module is being written."}, "<section id=\"soon\"><h2>Coming soon</h2><p>This module is being written.</p></section>", [("h2", "soon", "Coming soon")], 0
    else:
        meta, body, toc, words = process_fragment(path.read_text(encoding="utf-8"), m["slug"])
    title = meta.get("title", m["title"])
    summary = meta.get("summary", "")
    minutes = meta.get("minutes") or max(10, round(words / 200))
    prev_m = flat[idx - 1] if idx > 0 else None
    next_m = flat[idx + 1] if idx + 1 < len(flat) else None
    toc_html = "".join(
        f'<a class="toc-{lvl}" href="#{hid}">{html.escape(text)}</a>' for lvl, hid, text in toc)
    nav = '<div class="pager">'
    nav += (f'<a class="pager-prev" href="{prev_m["slug"]}.html"><small>Previous</small><span>{html.escape(prev_m["title"])}</span></a>'
            if prev_m else '<span></span>')
    nav += (f'<a class="pager-next" href="{next_m["slug"]}.html"><small>Next</small><span>{html.escape(next_m["title"])}</span></a>'
            if next_m else '<span></span>')
    nav += "</div>"
    deep = '<span class="pill deep">Deep dive</span>' if m.get("deep") else ""
    main = f"""<main class="content" id="content">
<article class="article">
<div class="crumbs"><a href="../roadmap.html">{html.escape(m['stage']['title'])}</a></div>
<header class="article-head reveal">
  <div class="pills"><span class="pill lvl-{m['stage']['level'].split()[0].lower()}">{html.escape(m['stage']['level'])}</span>{deep}<span class="pill">{minutes} min read</span><span class="pill">~{m['hours']} h with labs</span></div>
  <h1>{html.escape(title)}</h1>
  <p class="lead">{html.escape(summary)}</p>
  <div class="head-actions"><button class="btn done-btn" data-slug="{m['slug']}"><span class="done-label">Mark as complete</span></button></div>
</header>
<div class="prose">
{body}
</div>
<div class="finish reveal"><p>Finished this module?</p><button class="btn primary done-btn" data-slug="{m['slug']}"><span class="done-label">Mark as complete</span></button></div>
{nav}
</article>
<aside class="toc" aria-label="On this page"><div class="toc-inner"><div class="toc-title">On this page</div>{toc_html}</div></aside>
</main>"""
    out = page(title, summary, main, "../", stages, m["slug"])
    (OUT_LEARN / f"{m['slug']}.html").write_text(out, encoding="utf-8")
    index_entries = [{"t": title, "u": f"learn/{m['slug']}.html", "s": m["stage"]["level"], "h": ""}]
    for lvl, hid, text in toc:
        index_entries.append({"t": text, "u": f"learn/{m['slug']}.html#{hid}", "s": title, "h": lvl})
    chunks = chunk_module(m["slug"], title, body) if path.exists() else []
    return {"slug": m["slug"], "title": title, "summary": summary, "minutes": minutes, "words": words, "chunks": chunks}, index_entries


def build_home(stages, info):
    total_hours = sum(m["hours"] for st in stages for m in st["modules"])
    total_modules = sum(len(st["modules"]) for st in stages)
    total_words = sum(i["words"] for i in info.values())
    deep_cards = [
        ("plugins", "Plugins", "Event pipeline, stages, images, registration, debugging and unit tests in C#."),
        ("pcf", "PCF controls", "Field and dataset controls, the lifecycle, React virtual controls, packaging and deployment."),
        ("customization", "Customization", "Forms, views, business rules, BPFs, command bar and the modern app designer."),
        ("dataverse-deep-dive", "Dataverse", "Data modeling, relationships, the full security model, auditing and limits."),
        ("sharepoint-integration", "SharePoint", "Lists as data, Power Automate, list forms, and document management with Dataverse."),
        ("javascript-client-api", "Client API", "formContext, Xrm.WebApi, events and TypeScript web resources."),
    ]
    deep_html = "".join(
        f'<a class="feature reveal" href="learn/{s}.html"><h3>{t}</h3><p>{d}</p><span class="arrow">Explore →</span></a>'
        for s, t, d in deep_cards)
    stage_html = ""
    for i, st in enumerate(stages):
        items = "".join(
            f'<li><a href="learn/{m["slug"]}.html" data-slug="{m["slug"]}"><span class="tick"></span>{html.escape(m["title"])}</a></li>'
            for m in st["modules"])
        stage_html += f"""<div class="stage-card reveal" style="--d:{i*80}ms">
<div class="stage-num">{i+1 if st['id'] != 'practice' else '+'}</div>
<span class="pill lvl-{st['level'].split()[0].lower()}">{st['level']}</span>
<h3>{html.escape(st['title'].split('·')[-1].strip())}</h3>
<p>{html.escape(st['blurb'])}</p>
<ul>{items}</ul></div>"""
    body = f"""<main class="content home" id="content">
<section class="hero">
  <div class="hero-glow" aria-hidden="true"></div>
  <p class="eyebrow reveal">Beginner to advanced · Free · Updated {VERSION}</p>
  <h1 class="reveal">Power Platform,<br><span class="grad">from first app to pro developer.</span></h1>
  <p class="hero-sub reveal">A complete, hands-on path through Power Apps, Power Automate, Dataverse, SharePoint, Power Pages and Copilot Studio, with deep dives on plugins, customization and PCF controls.</p>
  <div class="hero-cta reveal"><a class="btn primary big" href="learn/intro.html" id="startBtn">Start learning</a><a class="btn big" href="roadmap.html">See the roadmap</a></div>
  <div class="stats reveal">
    <div><b>{total_modules}</b><span>modules</span></div>
    <div><b>{total_hours}+</b><span>hours of learning</span></div>
    <div><b>{round(total_words/1000)}k</b><span>words of notes</span></div>
    <div><b id="homePct">0%</b><span>your progress</span></div>
  </div>
</section>
<section class="home-section">
  <h2 class="reveal">The deep dives</h2>
  <p class="section-sub reveal">The topics that separate makers from Power Platform developers, explained end to end with code.</p>
  <div class="features">{deep_html}</div>
</section>
<section class="home-section">
  <h2 class="reveal">Your path</h2>
  <p class="section-sub reveal">Follow the stages in order, or jump to what you need. Progress is saved in this browser.</p>
  <div class="stages">{stage_html}</div>
</section>
<section class="home-section how">
  <h2 class="reveal">How each module works</h2>
  <div class="how-grid">
    <div class="reveal"><h4>Concepts</h4><p>Why it exists and how it works, with diagrams.</p></div>
    <div class="reveal"><h4>Code</h4><p>Real C#, JavaScript, TypeScript, Power Fx and PAC CLI samples.</p></div>
    <div class="reveal"><h4>Labs</h4><p>Step-by-step exercises you can do in a free Developer environment.</p></div>
    <div class="reveal"><h4>Interview prep</h4><p>Questions with model answers, from basic to scenario based.</p></div>
  </div>
</section>
<footer class="footer">Built for self-study. Not affiliated with Microsoft. Always check <a href="https://learn.microsoft.com/power-platform/" target="_blank" rel="noopener">Microsoft Learn</a> for the latest changes.</footer>
</main>"""
    (ROOT / "index.html").write_text(
        page("Learn Power Platform", "A complete Power Platform course from beginner to advanced.", body, "", stages, "home", "is-home"),
        encoding="utf-8")


def build_roadmap(stages, info):
    blocks = ""
    for st in stages:
        rows = ""
        for m in st["modules"]:
            i = info.get(m["slug"], {})
            deep = '<span class="pill deep">Deep dive</span>' if m.get("deep") else ""
            rows += f"""<a class="road-item reveal" href="learn/{m['slug']}.html" data-slug="{m['slug']}">
<span class="tick big"></span>
<span class="road-text"><b>{html.escape(m['title'])}</b>{deep}<small>{html.escape(i.get('summary',''))}</small></span>
<span class="road-time">~{m['hours']} h</span></a>"""
        blocks += f"""<section class="road-stage" id="{st['id']}">
<div class="road-head reveal"><h2>{html.escape(st['title'])}</h2><span class="pill lvl-{st['level'].split()[0].lower()}">{st['level']}</span><span class="road-stage-pct" data-stage="{st['id']}" data-slugs="{' '.join(m['slug'] for m in st['modules'])}"></span></div>
<p class="section-sub">{html.escape(st['blurb'])}</p>
<div class="road-list">{rows}</div></section>"""
    body = f"""<main class="content" id="content"><article class="article wide">
<header class="article-head reveal"><h1>Roadmap &amp; progress</h1>
<p class="lead">Work through the stages in order. Tick a module when you finish it; your progress is saved in this browser.</p>
<div class="progress-card"><div class="progress-bar"><i id="totalBar"></i></div><span id="totalText">0 of 0 modules done</span>
<button class="btn small" id="resetBtn">Reset progress</button></div></header>
<div class="road-tips reveal callout tip"><strong>Suggested pace</strong><p>About 8 to 10 hours a week gets you through Stage 1 in 3 weeks, Stage 2 in 5 weeks and Stage 3 in 5 weeks. Do every lab in a free Power Apps Developer Plan environment.</p></div>
{blocks}
</article></main>"""
    (ROOT / "roadmap.html").write_text(
        page("Roadmap", "Your Power Platform learning roadmap and progress.", body, "", stages, "roadmap"), encoding="utf-8")


BLOCK_TAGS_RE = re.compile(r"</?(p|li|ul|ol|tr|td|th|pre|h4|div|summary|table|thead|tbody|br|blockquote)[^>]*>", re.I)


def to_text(fragment):
    """HTML fragment to plain text, keeping line breaks at block boundaries."""
    fragment = re.sub(r'<div class="mermaid">.*?</div>', " ", fragment, flags=re.S)
    fragment = re.sub(r'<span class="lvl[^"]*">.*?</span>', " ", fragment, flags=re.S)
    fragment = BLOCK_TAGS_RE.sub("\n", fragment)
    text = html.unescape(TAG_RE.sub("", fragment))
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n", text)
    return text.strip()


def split_words(text, size=230, overlap=40):
    words = text.split(" ")
    if len(words) <= size + 60:
        return [text]
    out, i = [], 0
    while i < len(words):
        out.append(" ".join(words[i:i + size]))
        if i + size >= len(words):
            break
        i += size - overlap
    return out


def chunk_module(slug, title, body):
    """Split a processed module body into retrieval chunks (sections, sub-sections, Q&As)."""
    chunks = []
    qa_re = re.compile(r'<details class="qa"><summary>(.*?)</summary>(.*?)</details>', re.S)

    def add(anchor, heading, text, kind="text"):
        text = text.strip()
        if len(text.split()) < 8:
            return
        for part in split_words(text):
            chunks.append({"p": slug, "pt": title, "a": anchor, "h": heading, "k": kind, "x": part})

    for sm in re.finditer(r'<section id="([^"]+)"[^>]*>(.*?)</section>', body, re.S):
        sid, sec = sm.group(1), sm.group(2)
        h2m = re.search(r"<h2[^>]*>(.*?)</h2>", sec, re.S)
        h2 = plain(h2m.group(1)) if h2m else sid
        if sid == "references":
            continue
        for qm in qa_re.finditer(sec):
            q = plain(re.sub(r'<span class="lvl[^"]*">.*?</span>', "", qm.group(1), flags=re.S))
            add(sid, f"{h2}: {q}", q + "\n" + to_text(qm.group(2)), "qa")
        sec = qa_re.sub(" ", sec)
        if h2m:
            sec = sec.replace(h2m.group(0), " ")
        parts = re.split(r'(<h3[^>]*>.*?</h3>)', sec, flags=re.S)
        anchor, heading = sid, h2
        buf = parts[0]
        add(anchor, heading, to_text(buf))
        for j in range(1, len(parts), 2):
            h3 = parts[j]
            idm = ID_RE.search(h3)
            anchor = idm.group(1) if idm else sid
            heading = f"{h2} › {plain(h3)}"
            add(anchor, heading, to_text(parts[j + 1] if j + 1 < len(parts) else ""))
    return chunks


def main():
    stages, flat = load_modules()
    OUT_LEARN.mkdir(exist_ok=True)
    info, index = {}, []
    for idx, m in enumerate(flat):
        i, entries = build_module(m, idx, flat, stages)
        info[m["slug"]] = i
        index.extend(entries)
    build_home(stages, info)
    build_roadmap(stages, info)
    all_slugs = [m["slug"] for m in flat]
    (ROOT / "assets" / "js" / "search-index.js").write_text(
        "window.SEARCH_INDEX=" + json.dumps(index, ensure_ascii=False) + ";\nwindow.ALL_SLUGS=" + json.dumps(all_slugs) + ";\n",
        encoding="utf-8")
    all_chunks = [c for i in info.values() for c in i.pop("chunks")]
    for n, c in enumerate(all_chunks):
        c["i"] = n
    rag_dir = ROOT / "assets" / "rag"
    rag_dir.mkdir(parents=True, exist_ok=True)
    (rag_dir / "chunks.json").write_text(json.dumps({"v": VERSION, "chunks": all_chunks}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"RAG: {len(all_chunks)} chunks")
    total = sum(i["words"] for i in info.values())
    for s, i in info.items():
        print(f"{s:30} {i['words']:6} words")
    print(f"TOTAL {total} words, {len(index)} search entries")


if __name__ == "__main__":
    main()
