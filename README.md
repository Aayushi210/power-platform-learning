# Power Platform Path

A complete, free, self-study course for Microsoft Power Platform, from beginner to advanced.

**25 modules in 3 stages + practice**, about 224,000 words of notes, with code samples, Mermaid diagrams, hands-on labs and interview questions on every page.

## What's inside

| Stage | Modules |
|---|---|
| 1 · Foundations (Beginner) | What is Power Platform · Environments & Admin Center · Dataverse Fundamentals · Canvas Apps & Power Fx · Model-Driven Apps · Power Automate · Power BI for Makers |
| 2 · Building (Intermediate) | **Customization Deep Dive** · **JavaScript & Client API** · **Dataverse End to End** · **Dataverse APIs, FetchXML & SDK** · **SharePoint End to End** · Connectors & Custom Connectors · Power Pages · Copilot Studio & AI Builder |
| 3 · Pro developer (Advanced) | **Plugins (C#) Deep Dive** · Custom APIs, Webhooks & Events · **PCF Controls Deep Dive** · Solutions & ALM · Integration & Azure · Security & Governance · Performance, Testing & Troubleshooting |
| Practice | Interview Question Bank (186 questions) · Hands-on Projects (6 capstones) · Cheat Sheets |

Features: a **course assistant** (RAG chatbot) on every page, progress tracking saved in the browser, site search (press `/`), dark mode, table of contents with scroll spy, copy buttons on code, level filters on interview questions, page-load and scroll animations.

## Course assistant (RAG chatbot)

The **Ask the course** button on every page opens a chat that searches all modules in the browser (BM25 over ~1,800 chunks built by `tools/build.py` into `assets/rag/chunks.json`) and links every answer to the section it came from.

- **Without a key:** it shows the best-matching passages from the notes, with links. Nothing leaves the browser.
- **With your own API key:** pick Anthropic (Claude), OpenAI or Google Gemini in the assistant's settings. The key is stored only in your browser (localStorage, or this tab only if you untick "Remember") and is sent only to the provider you picked, along with your question and the matching course passages. The provider may charge you for use. "Remove saved keys" deletes them.
- No key is in this repository, and none should be: the site is static and public.

Files: `assets/js/rag-core.js` (retrieval), `assets/js/rag-providers.js` (answer writers), `assets/js/rag-chat.js` (UI), `assets/vendor/anthropic-sdk-1.25.0.mjs` (official Anthropic TypeScript SDK, Apache-2.0, bundled for the browser).

## Project layout

```
src/pages/<slug>.html   module content (HTML fragments) — edit these
src/CONTENT_GUIDE.md    how module pages are written
tools/modules.json      syllabus: stages, order, hours
tools/build.py          builds index.html, roadmap.html, learn/*.html, assets/js/search-index.js
assets/                 CSS and JS
```

## Build

```bash
python3 tools/build.py
```

No dependencies beyond Python 3. Commit the generated files; GitHub Pages serves them as static HTML.

## Publish with GitHub Pages

1. Make the repository public (Settings → General → Danger Zone → Change visibility), or use a plan that allows Pages on private repos.
2. Settings → Pages → Build and deployment → Source: **Deploy from a branch**, Branch: **main**, folder **/ (root)**.
3. The site appears at `https://<owner>.github.io/power-platform-learning/`.

## Disclaimer

Independent study material, not affiliated with Microsoft. Product names, limits and licensing change often; always check [Microsoft Learn](https://learn.microsoft.com/power-platform/).
