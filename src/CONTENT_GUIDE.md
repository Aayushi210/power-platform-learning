# Content guide for module pages

Each module is ONE file: `src/pages/<slug>.html`. It is an HTML *fragment* (no `<html>`, `<head>`, `<body>`, no `<script>`, no inline styles). `tools/build.py` wraps it with the layout, sidebar, table of contents, progress button and prev/next links.

## First line: metadata comment (required)

```html
<!--meta {"title": "Plugins (C#) Deep Dive", "summary": "One or two sentences shown under the title and on the roadmap.", "level": "Advanced", "minutes": 120} -->
```

## Structure

- Top-level sections are `<section id="kebab-id"> <h2>Heading</h2> ... </section>`. Every `<h2>` must be inside a section with a unique `id`. Use `<h3>` (with an `id`) for sub-topics. The table of contents is built from `h2` and `h3` elements that have an `id`.
- Order of sections for every page:
  1. `overview` — what it is, why it matters, what you will learn (a short `<ul>`), prerequisites.
  2. The teaching sections, from basic to advanced. Explain *why* as well as *how*. Use real-world examples (e.g. a "Contoso Helpdesk" or "Project tracker" scenario carried through the page).
  3. `lab` — a hands-on exercise (see component below). Deep pages may have more than one lab (`lab-2` ...).
  4. `best-practices` — do / don't lists, common mistakes.
  5. `interview` — 10 to 20 interview questions with ideal answers, from basic to scenario based.
  6. `takeaways` — 5 to 8 bullet summary.
  7. `references` — links ONLY to pages you actually opened or that a search returned (prefer learn.microsoft.com). Format: `<ul class="refs"><li><a href="URL" target="_blank" rel="noopener">Title</a></li></ul>`.

## Components (use these class names exactly)

Callouts:
```html
<div class="callout tip"><strong>Tip</strong><p>...</p></div>
<div class="callout note"><strong>Note</strong><p>...</p></div>
<div class="callout warn"><strong>Watch out</strong><p>...</p></div>
```

Code (escape `<`, `>` and `&` inside code as `&lt;` `&gt;` `&amp;`). Languages: csharp, javascript, typescript, xml, json, powershell, bash, sql, plaintext, powerfx (use `language-plaintext` for Power Fx and add `data-lang="Power Fx"`):
```html
<pre><code class="language-csharp" data-lang="C#">public class MyPlugin : IPlugin { ... }</code></pre>
```

Diagrams (Mermaid, rendered on the client; keep them simple; no HTML inside node labels; quote labels that contain punctuation):
```html
<div class="mermaid">
flowchart LR
  A["Pre-validation (10)"] --&gt; B["Pre-operation (20)"] --&gt; C["Main operation (30)"] --&gt; D["Post-operation (40)"]
</div>
```
Inside `.mermaid` write `--&gt;` for arrows (the build un-escapes it).

Tables: plain `<table>` with `<thead>` and `<tbody>`; wrap in `<div class="table-wrap">`.

Key concept cards:
```html
<div class="cards">
  <div class="card"><h4>Title</h4><p>Short text</p></div>
</div>
```

Steps:
```html
<ol class="steps"><li><strong>Do this</strong> explanation...</li></ol>
```

Hands-on lab:
```html
<div class="lab">
  <div class="lab-head"><span class="badge">Lab</span><h4>Build a ...</h4><span class="time">45 min</span></div>
  <p><strong>Goal:</strong> ...</p>
  <ol class="steps">...</ol>
  <p><strong>Check your work:</strong> ...</p>
</div>
```

Interview questions (each one):
```html
<details class="qa"><summary><span class="lvl b">Basic</span> Question text?</summary><div><p>Ideal answer...</p></div></details>
```
Levels: `b` Basic, `i` Intermediate, `a` Advanced, `s` Scenario.

## Writing rules

- Accurate as of late 2026. Use current names: Microsoft Dataverse (not CDS), Power Platform admin center, Power Pages (not portals), Copilot Studio (not Power Virtual Agents), "tables/columns/rows" (not entities/fields/records, but mention old names once because SDK code still uses `Entity`), Microsoft Entra ID (not Azure AD), PAC CLI (`pac`), Power Platform Tools for VS Code. Mention when something is preview or deprecated.
- Check facts you are not sure of against Microsoft Learn with WebSearch / WebFetch. Never invent command flags, API names, limits or URLs.
- Detailed but readable: short paragraphs, lists, tables, many code samples. Explain like a senior engineer teaching a junior.
- Plain English. No emoji. No marketing fluff.
