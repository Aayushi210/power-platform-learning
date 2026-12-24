/* Course assistant: chat panel (browser only).
   Retrieval runs in the page (RagCore). Answers are written either from the course notes alone,
   or by the provider the visitor picks with their own API key (RagProviders). */
(function () {
  "use strict";
  if (!window.RagCore) return;
  var body = document.body;
  var prefix = body.dataset.prefix || "";
  var currentPage = body.dataset.page || "";
  var SETTINGS_KEY = "ppp-assistant";
  var KEY_PREFIX = "ppp-assistant-key-";

  /* ---------- storage ---------- */
  function store(kind) { try { return kind === "session" ? window.sessionStorage : window.localStorage; } catch (e) { return null; } }
  function getSettings() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (e) {}
    return { provider: s.provider || "notes", model: s.model || {}, remember: s.remember !== false };
  }
  function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) {} }
  function getKey(p) {
    var l = store("local"), ss = store("session");
    return (ss && ss.getItem(KEY_PREFIX + p)) || (l && l.getItem(KEY_PREFIX + p)) || "";
  }
  function setKey(p, key, remember) {
    var l = store("local"), ss = store("session");
    if (l) l.removeItem(KEY_PREFIX + p);
    if (ss) ss.removeItem(KEY_PREFIX + p);
    if (!key) return;
    var t = remember ? l : ss;
    if (t) t.setItem(KEY_PREFIX + p, key);
  }
  function removeAllKeys() {
    ["anthropic", "openai", "gemini"].forEach(function (p) { setKey(p, "", false); });
  }

  /* ---------- DOM helpers ---------- */
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function sourceHref(c) { return prefix + "learn/" + c.p + ".html#" + c.a; }

  /* Safe renderer for model output: builds DOM nodes, never sets innerHTML from model text.
     Supports paragraphs, headings, bullet and numbered lists, fenced code, inline code, bold, italics,
     and citation markers [n] that link to the n-th source. */
  function renderMarkdown(text, sources) {
    var frag = document.createDocumentFragment();
    var lines = String(text).replace(/\r/g, "").split("\n");
    var i = 0, list = null, listType = null, para = [];
    function flushPara() {
      if (para.length) { var p = el("p"); inline(p, para.join(" ")); frag.appendChild(p); para = []; }
    }
    function closeList() { if (list) { frag.appendChild(list); list = null; listType = null; } }
    while (i < lines.length) {
      var line = lines[i];
      var fence = line.match(/^\s*```\s*([\w#+-]*)\s*$/);
      if (fence) {
        flushPara(); closeList();
        var code = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        var pre = el("pre", { class: "rag-code" });
        var bar = el("div", { class: "rag-code-bar" }, [el("span", { text: fence[1] || "code" })]);
        var c = el("code", { text: code.join("\n") });
        var copy = el("button", { class: "rag-copy", type: "button", text: "Copy" });
        copy.addEventListener("click", function (cc, btn) {
          return function () { navigator.clipboard.writeText(cc.textContent).then(function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy"; }, 1200); }); };
        }(c, copy));
        bar.appendChild(copy);
        pre.appendChild(bar); pre.appendChild(c);
        frag.appendChild(pre);
        continue;
      }
      var h = line.match(/^\s*#{1,4}\s+(.*)$/);
      var ul = line.match(/^\s*[-*•]\s+(.*)$/);
      var ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (h) { flushPara(); closeList(); var hh = el("p", { class: "rag-h" }); inline(hh, h[1]); frag.appendChild(hh); }
      else if (ul || ol) {
        flushPara();
        var type = ul ? "ul" : "ol";
        if (listType !== type) { closeList(); list = el(type); listType = type; }
        var li = el("li"); inline(li, (ul || ol)[1]); list.appendChild(li);
      } else if (!line.trim()) { flushPara(); closeList(); }
      else { closeList(); para.push(line.trim()); }
      i++;
    }
    flushPara(); closeList();
    return frag;

    function inline(node, s) {
      var re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[\d+\](?:\[\d+\])*)|(\*[^*\s][^*]*\*)/g, last = 0, m;
      while ((m = re.exec(s))) {
        if (m.index > last) node.appendChild(document.createTextNode(s.slice(last, m.index)));
        if (m[1]) node.appendChild(el("code", { text: m[1].slice(1, -1) }));
        else if (m[2]) node.appendChild(el("strong", { text: m[2].slice(2, -2) }));
        else if (m[3]) {
          (m[3].match(/\d+/g) || []).forEach(function (n) {
            var src = sources && sources[+n - 1];
            if (src) node.appendChild(el("a", { class: "rag-cite", href: sourceHref(src.chunk), title: src.chunk.pt + " · " + src.chunk.h, text: n }));
            else node.appendChild(document.createTextNode("[" + n + "]"));
          });
        } else if (m[4]) node.appendChild(el("em", { text: m[4].slice(1, -1) }));
        last = re.lastIndex;
      }
      if (last < s.length) node.appendChild(document.createTextNode(s.slice(last)));
    }
  }

  /* ---------- index loading ---------- */
  var indexPromise = null;
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch(prefix + "assets/rag/chunks.json").then(function (r) {
        if (!r.ok) throw new Error("Could not load the course index (" + r.status + ").");
        return r.json();
      }).then(function (j) { return new window.RagCore.Index(j.chunks); });
      indexPromise.catch(function () { indexPromise = null; });
    }
    return indexPromise;
  }

  /* ---------- UI ---------- */
  var settings = getSettings();
  var history = [];      // [{role, text}] for the model
  var lastUserQ = "";
  var busy = null;       // AbortController while streaming

  var fab = el("button", { class: "rag-fab", type: "button", "aria-label": "Ask the course assistant", "aria-expanded": "false" },
    [el("span", { class: "rag-fab-icon", "aria-hidden": "true" }), el("span", { class: "rag-fab-text", text: "Ask the course" })]);
  var panel = el("section", { class: "rag-panel", role: "dialog", "aria-label": "Course assistant", "aria-modal": "false", hidden: "" });
  var head = el("div", { class: "rag-head" });
  var title = el("div", { class: "rag-title" }, [el("b", { text: "Course assistant" }), el("small", { class: "rag-mode" })]);
  var btnSettings = el("button", { class: "rag-icon", type: "button", "aria-label": "Assistant settings", title: "Settings", text: "⚙" });
  var btnClear = el("button", { class: "rag-icon", type: "button", "aria-label": "Clear chat", title: "Clear chat", text: "↺" });
  var btnClose = el("button", { class: "rag-icon", type: "button", "aria-label": "Close assistant", title: "Close", text: "✕" });
  head.appendChild(title); head.appendChild(btnSettings); head.appendChild(btnClear); head.appendChild(btnClose);
  var log = el("div", { class: "rag-log", "aria-live": "polite" });
  var settingsView = el("div", { class: "rag-settings", hidden: "" });
  var form = el("form", { class: "rag-form" });
  var input = el("textarea", { class: "rag-input", rows: "1", placeholder: "Ask about plugins, PCF, Dataverse…", "aria-label": "Your question", maxlength: "2000" });
  var send = el("button", { class: "rag-send", type: "submit", "aria-label": "Send", text: "↑" });
  form.appendChild(input); form.appendChild(send);
  panel.appendChild(head); panel.appendChild(log); panel.appendChild(settingsView); panel.appendChild(form);
  body.appendChild(fab); body.appendChild(panel);

  function provider() { return settings.provider !== "notes" ? window.RagProviders && window.RagProviders.providers[settings.provider] : null; }
  function modelFor(p) { return (settings.model && settings.model[p.id]) || p.defaultModel; }
  function paintMode() {
    var p = provider();
    var m = title.querySelector(".rag-mode");
    if (p && getKey(p.id)) m.textContent = p.label + " · " + modelFor(p);
    else if (p) m.textContent = p.label + " · no key yet";
    else m.textContent = "Course notes only";
  }

  function open() {
    panel.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    body.classList.add("rag-open");
    paintMode();
    if (!log.childNodes.length) welcome();
    loadIndex().catch(function (e) { addNote(e.message); });
    setTimeout(function () { input.focus(); }, 50);
  }
  function close() {
    panel.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    body.classList.remove("rag-open");
    fab.focus();
  }
  fab.addEventListener("click", function () { panel.hidden ? open() : close(); });
  btnClose.addEventListener("click", close);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) close();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); panel.hidden ? open() : input.focus(); }
  });
  btnClear.addEventListener("click", function () {
    if (busy) busy.abort();
    history = []; lastUserQ = ""; log.textContent = ""; welcome();
  });

  function welcome() {
    var w = el("div", { class: "rag-msg rag-bot rag-welcome" });
    w.appendChild(el("p", { text: "Ask anything about the course. I search all 25 modules and link every answer to the section it came from." }));
    var p = provider();
    if (!p || !getKey(p.id)) {
      w.appendChild(el("p", { class: "rag-muted", text: "Right now I answer with the matching passages from the notes. For written answers, add your own API key in settings (⚙)." }));
    }
    var chips = el("div", { class: "rag-chips" });
    ["When are pre-images available in a plugin?", "How does notifyOutputChanged work in PCF?", "Explain Dataverse access levels", "How do I Patch a SharePoint person column?"]
      .forEach(function (q) { chips.appendChild(el("button", { type: "button", class: "rag-chip", text: q, onclick: function () { ask(q); } })); });
    w.appendChild(chips);
    log.appendChild(w);
  }
  function addNote(t) { log.appendChild(el("div", { class: "rag-note", text: t })); scroll(); }
  function scroll() { log.scrollTop = log.scrollHeight; }

  function sourcesBlock(results) {
    var seen = {}, list = el("ol", { class: "rag-sources" });
    results.forEach(function (r, i) {
      var c = r.chunk, key = c.p + "#" + c.a;
      var li = el("li", { value: String(i + 1) });
      li.appendChild(el("a", { href: sourceHref(c), text: c.pt }));
      li.appendChild(el("span", { text: " · " + c.h.replace(/^Interview questions: /, "Interview: ").slice(0, 110) }));
      if (seen[key]) li.className = "rag-dup";
      seen[key] = 1;
      list.appendChild(li);
    });
    var d = el("details", { class: "rag-src-wrap" }, [el("summary", { text: "Sources from the course (" + results.length + ")" }), list]);
    return d;
  }

  function askText(q) {
    // Short follow-ups ("and in PCF?") borrow the previous question for retrieval.
    var n = window.RagCore.tokenize(q).length;
    return n < 4 && lastUserQ ? lastUserQ + " " + q : q;
  }

  function ask(q) {
    q = String(q || "").trim();
    if (!q || busy) return;
    if (settingsView.hidden === false) toggleSettings(false);
    var w = log.querySelector(".rag-welcome .rag-chips"); if (w) w.remove();
    log.appendChild(el("div", { class: "rag-msg rag-user", text: q }));
    var bot = el("div", { class: "rag-msg rag-bot" });
    var bodyEl = el("div", { class: "rag-body" }, [el("span", { class: "rag-typing", "aria-label": "Thinking" }, [el("i"), el("i"), el("i")])]);
    bot.appendChild(bodyEl);
    log.appendChild(bot); scroll();
    input.value = ""; autosize();
    var ctrl = new AbortController(); busy = ctrl; setBusy(true);

    loadIndex().then(function (index) {
      var results = index.search(askText(q), { k: 6, page: currentPage });
      var covered = window.RagCore.covered(results);
      var p = provider(), key = p && getKey(p.id);
      lastUserQ = q;
      if (p && key) {
        var ctx = covered || results.length ? window.RagCore.buildContext(results, 12000) : "(no matching excerpts)";
        var acc = "", raf = null;
        function paint() { raf = null; bodyEl.textContent = ""; bodyEl.appendChild(renderMarkdown(acc, results)); scroll(); }
        return p.stream({
          key: key, model: modelFor(p), question: q, context: ctx, history: history, signal: ctrl.signal, prefix: prefix,
          onText: function (t) { acc += t; if (!raf) raf = requestAnimationFrame(paint); }
        }).then(function (res) {
          if (raf) cancelAnimationFrame(raf);
          paint();
          if (!acc.trim()) bodyEl.appendChild(el("p", { class: "rag-muted", text: "The model returned no text." }));
          history.push({ role: "user", text: q }, { role: "assistant", text: res.text || acc });
          if (results.length) bot.appendChild(sourcesBlock(results));
          bot.appendChild(el("div", { class: "rag-foot", text: "Written by " + p.label + " (" + modelFor(p) + ") from the course notes. Check important details." }));
        });
      }
      return window.RagCore.writers.notes.answer(q, results).then(function (res) {
        bodyEl.textContent = "";
        if (!res.covered) {
          bodyEl.appendChild(el("p", { text: "The course doesn't cover this directly." }));
          if (results.length) bodyEl.appendChild(el("p", { class: "rag-muted", text: "These sections are the closest matches:" }));
          else bodyEl.appendChild(el("p", { class: "rag-muted", text: "Try other words, or check Microsoft Learn." }));
        } else {
          bodyEl.appendChild(el("p", { class: "rag-muted", text: "From the course notes:" }));
          var ul = el("ul", { class: "rag-extract" });
          var order = results.map(function (r) { return r.chunk; });
          res.parts.forEach(function (pt) {
            var li = el("li", { text: pt.s + " " });
            var n = order.indexOf(pt.src) + 1;
            li.appendChild(el("a", { class: "rag-cite", href: sourceHref(pt.src), title: pt.src.pt + " · " + pt.src.h, text: String(n) }));
            ul.appendChild(li);
          });
          bodyEl.appendChild(ul);
        }
        if (results.length) { var sb = sourcesBlock(results); sb.open = true; bot.appendChild(sb); }
        var p2 = provider();
        if (!p2 || !getKey(p2.id)) {
          bot.appendChild(el("div", { class: "rag-foot" }, ["Want written answers? ", el("button", { type: "button", class: "rag-link", text: "Add your API key", onclick: function () { toggleSettings(true); } })]));
        }
      });
    }).catch(function (e) {
      bodyEl.textContent = "";
      if (e && e.aborted) { bodyEl.appendChild(el("p", { class: "rag-muted", text: "Stopped." })); return; }
      bodyEl.appendChild(el("p", { class: "rag-error", text: (e && e.message) || "Something went wrong." }));
      if (e && e.detail) bodyEl.appendChild(el("p", { class: "rag-muted", text: e.detail }));
    }).then(function () { busy = null; setBusy(false); scroll(); });
  }

  function setBusy(on) {
    send.textContent = on ? "■" : "↑";
    send.setAttribute("aria-label", on ? "Stop" : "Send");
    send.classList.toggle("is-stop", on);
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) { busy.abort(); return; }
    ask(input.value);
  });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit")); }
  });
  function autosize() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 140) + "px"; }
  input.addEventListener("input", autosize);

  /* ---------- settings ---------- */
  btnSettings.addEventListener("click", function () { toggleSettings(settingsView.hidden); });
  function toggleSettings(show) {
    if (show) { buildSettings(); settingsView.hidden = false; log.hidden = true; form.hidden = true; }
    else { settingsView.hidden = true; log.hidden = false; form.hidden = false; paintMode(); }
  }
  function buildSettings() {
    settingsView.textContent = "";
    var P = (window.RagProviders && window.RagProviders.providers) || {};
    var sel = el("select", { id: "ragProvider" }, [el("option", { value: "notes", text: "None: show course passages only (free)" })]);
    ["anthropic", "openai", "gemini"].forEach(function (id) { if (P[id]) sel.appendChild(el("option", { value: id, text: P[id].label })); });
    sel.value = settings.provider;
    var keyIn = el("input", { id: "ragKey", type: "password", autocomplete: "off", spellcheck: "false", placeholder: "Paste your API key" });
    var modelIn = el("input", { id: "ragModel", type: "text", autocomplete: "off", spellcheck: "false", list: "ragModels" });
    var dl = el("datalist", { id: "ragModels" });
    var remember = el("input", { id: "ragRemember", type: "checkbox" });
    remember.checked = settings.remember;
    var hint = el("p", { class: "rag-hint" });
    var where = el("p", { class: "rag-hint" });
    var status = el("p", { class: "rag-status", role: "status" });
    var loadBtn = el("button", { type: "button", class: "rag-btn", text: "Load my models" });
    var saveBtn = el("button", { type: "button", class: "rag-btn primary", text: "Save" });
    var removeBtn = el("button", { type: "button", class: "rag-btn danger", text: "Remove saved keys" });
    var keyRow = el("div", { class: "rag-field" }, [el("label", { for: "ragKey", text: "API key" }), keyIn, hint]);
    var modelRow = el("div", { class: "rag-field" }, [el("label", { for: "ragModel", text: "Model" }), el("div", { class: "rag-row" }, [modelIn, loadBtn]), dl]);
    var remRow = el("label", { class: "rag-check", for: "ragRemember" }, [remember, el("span", { text: "Remember the key on this device" })]);

    function sync() {
      var p = P[sel.value];
      var on = !!p;
      keyRow.hidden = modelRow.hidden = remRow.hidden = !on;
      status.textContent = "";
      if (!on) { where.textContent = "Answers are the closest passages from the course, with links. Nothing leaves your browser."; return; }
      keyIn.value = getKey(p.id);
      modelIn.value = modelFor(p);
      dl.textContent = "";
      p.models.forEach(function (m) { dl.appendChild(el("option", { value: m })); });
      hint.textContent = p.keyHint;
      where.textContent = "Your key is kept only in this browser (" + (remember.checked ? "saved until you remove it" : "for this tab only") +
        ") and is sent only to " + p.host + ", together with your question and the matching course passages. " +
        p.label.replace(/ \(.*\)/, "") + " may charge your account for each answer. Anyone who can use this browser profile could read a saved key, so remove it on a shared computer.";
    }
    sel.addEventListener("change", sync);
    remember.addEventListener("change", sync);
    loadBtn.addEventListener("click", function () {
      var p = P[sel.value]; if (!p) return;
      var k = keyIn.value.trim();
      if (!k) { status.textContent = "Paste your key first."; return; }
      status.textContent = "Loading models from " + p.host + "…";
      p.listModels(k, { prefix: prefix }).then(function (ids) {
        dl.textContent = "";
        ids.forEach(function (m) { dl.appendChild(el("option", { value: m })); });
        status.textContent = ids.length ? "Key works. " + ids.length + " models found; pick one in the Model box." : "Key works, but no chat models were listed.";
      }).catch(function (e) { status.textContent = (e && e.message) || "Could not load models."; });
    });
    saveBtn.addEventListener("click", function () {
      var id = sel.value;
      settings.provider = id;
      settings.remember = remember.checked;
      if (P[id]) {
        settings.model[id] = modelIn.value.trim() || P[id].defaultModel;
        setKey(id, keyIn.value.trim(), remember.checked);
      }
      saveSettings(settings);
      status.textContent = "Saved.";
      setTimeout(function () { toggleSettings(false); }, 300);
    });
    removeBtn.addEventListener("click", function () {
      removeAllKeys();
      keyIn.value = "";
      settings.provider = "notes";
      saveSettings(settings);
      sel.value = "notes"; sync();
      status.textContent = "All saved API keys were removed from this browser.";
    });

    settingsView.appendChild(el("h3", { text: "Who writes the answers?" }));
    settingsView.appendChild(el("div", { class: "rag-field" }, [el("label", { for: "ragProvider", text: "Provider" }), sel]));
    settingsView.appendChild(where);
    settingsView.appendChild(keyRow);
    settingsView.appendChild(modelRow);
    settingsView.appendChild(remRow);
    settingsView.appendChild(status);
    settingsView.appendChild(el("div", { class: "rag-actions" }, [removeBtn, el("span", { class: "rag-sp" }), el("button", { type: "button", class: "rag-btn", text: "Cancel", onclick: function () { toggleSettings(false); } }), saveBtn]));
    sync();
  }

  paintMode();
  if (location.hash === "#ask") open();
})();
