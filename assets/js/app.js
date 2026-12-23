/* Power Platform Path — site behaviour */
(function () {
  "use strict";
  var KEY = "ppp-progress";
  var body = document.body;
  var prefix = body.dataset.prefix || "";
  body.classList.add("page-enter");

  /* ---------- progress ---------- */
  function getDone() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function setDone(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  function paintProgress() {
    var done = getDone();
    document.querySelectorAll("[data-slug]").forEach(function (el) {
      var on = !!done[el.dataset.slug];
      if (el.classList.contains("done-btn")) {
        el.classList.toggle("is-on", on);
        var l = el.querySelector(".done-label");
        if (l) l.textContent = on ? "Completed ✓" : "Mark as complete";
      } else {
        el.classList.toggle("is-done", on);
      }
    });
    var all = window.ALL_SLUGS || [];
    var n = all.filter(function (s) { return done[s]; }).length;
    var pct = all.length ? Math.round((n / all.length) * 100) : 0;
    var hp = document.getElementById("homePct"); if (hp) hp.textContent = pct + "%";
    var tb = document.getElementById("totalBar"); if (tb) tb.style.width = pct + "%";
    var tt = document.getElementById("totalText"); if (tt) tt.textContent = n + " of " + all.length + " modules done (" + pct + "%)";
    document.querySelectorAll(".road-stage-pct").forEach(function (el) {
      var slugs = el.dataset.slugs.split(" ");
      var k = slugs.filter(function (s) { return done[s]; }).length;
      el.textContent = k + " / " + slugs.length + " done";
    });
    var start = document.getElementById("startBtn");
    if (start && n > 0) {
      var next = all.find(function (s) { return !done[s]; });
      if (next) { start.href = "learn/" + next + ".html"; start.textContent = "Continue learning"; }
    }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".done-btn");
    if (b) {
      var d = getDone(); var s = b.dataset.slug;
      if (d[s]) delete d[s]; else d[s] = Date.now();
      setDone(d); paintProgress();
    }
  });
  var reset = document.getElementById("resetBtn");
  if (reset) reset.addEventListener("click", function () {
    if (window.confirm("Clear all progress saved in this browser?")) { setDone({}); paintProgress(); }
  });
  paintProgress();

  /* ---------- theme ---------- */
  function applyHl() {
    var dark = document.documentElement.dataset.theme === "dark";
    var l = document.getElementById("hl-light"), d = document.getElementById("hl-dark");
    if (l) l.disabled = dark; if (d) d.disabled = !dark;
  }
  applyHl();
  document.getElementById("themeBtn").addEventListener("click", function () {
    var t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem("ppp-theme", t); } catch (e) {}
    applyHl(); renderMermaid(true);
  });

  /* ---------- mobile menu ---------- */
  var menu = document.getElementById("menuBtn");
  if (menu) menu.addEventListener("click", function () { body.classList.toggle("nav-open"); });
  var scrim = document.getElementById("scrim");
  if (scrim) scrim.addEventListener("click", function () { body.classList.remove("nav-open"); });
  var active = document.querySelector(".side-link.active");
  if (active && active.scrollIntoView) active.scrollIntoView({ block: "center" });

  /* ---------- search ---------- */
  var input = document.getElementById("searchInput");
  var results = document.getElementById("searchResults");
  var sel = -1;
  function norm(s) { return (s || "").toLowerCase(); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function search(q) {
    q = norm(q).trim();
    if (!q) { results.classList.remove("open"); return; }
    var terms = q.split(/\s+/);
    var scored = (window.SEARCH_INDEX || []).map(function (e) {
      var t = norm(e.t), s = norm(e.s), score = 0;
      for (var i = 0; i < terms.length; i++) {
        if (t.indexOf(terms[i]) === -1 && s.indexOf(terms[i]) === -1) return null;
        if (t.indexOf(terms[i]) === 0) score += 3; else if (t.indexOf(terms[i]) > -1) score += 2; else score += 1;
      }
      if (!e.h) score += 2;
      return { e: e, score: score };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, 12);
    sel = -1;
    results.innerHTML = scored.length ? scored.map(function (r) {
      return '<a href="' + prefix + r.e.u + '">' + esc(r.e.t) + "<small>" + esc(r.e.s) + "</small></a>";
    }).join("") : '<div class="empty">No matches</div>';
    results.classList.add("open");
  }
  if (input) {
    input.addEventListener("input", function () { search(input.value); });
    input.addEventListener("keydown", function (e) {
      var items = results.querySelectorAll("a");
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        sel = e.key === "ArrowDown" ? Math.min(sel + 1, items.length - 1) : Math.max(sel - 1, 0);
        items.forEach(function (a, i) { a.classList.toggle("sel", i === sel); });
      } else if (e.key === "Enter" && items.length) {
        window.location.href = items[Math.max(sel, 0)].href;
      } else if (e.key === "Escape") { results.classList.remove("open"); input.blur(); }
    });
    document.addEventListener("click", function (e) { if (!e.target.closest(".search")) results.classList.remove("open"); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") { e.preventDefault(); input.focus(); }
    });
  }

  /* ---------- code blocks ---------- */
  document.querySelectorAll(".prose pre > code").forEach(function (code) {
    var pre = code.parentElement;
    var m = (code.className || "").match(/language-(\w+)/);
    var label = code.dataset.lang || (m ? m[1] : "code");
    var bar = document.createElement("div");
    bar.className = "code-bar";
    bar.innerHTML = "<span>" + esc(label) + '</span><button class="copy-btn" type="button">Copy</button>';
    pre.insertBefore(bar, code);
    bar.querySelector("button").addEventListener("click", function (ev) {
      var btn = ev.currentTarget;
      navigator.clipboard.writeText(code.innerText).then(function () {
        btn.textContent = "Copied"; btn.classList.add("ok");
        setTimeout(function () { btn.textContent = "Copy"; btn.classList.remove("ok"); }, 1400);
      });
    });
  });
  if (window.hljs) {
    document.querySelectorAll(".prose pre > code").forEach(function (c) {
      if (/language-(plaintext|powerfx)/.test(c.className)) return;
      try { window.hljs.highlightElement(c); } catch (e) {}
    });
  }

  /* ---------- mermaid ---------- */
  var mermaidSrc = [];
  document.querySelectorAll(".mermaid").forEach(function (el, i) { mermaidSrc[i] = el.textContent; });
  var mermaidLib = null;
  function renderMermaid(rerender) {
    var els = document.querySelectorAll(".mermaid");
    if (!els.length) return;
    var go = function (m) {
      mermaidLib = m;
      var dark = document.documentElement.dataset.theme === "dark";
      m.initialize({ startOnLoad: false, theme: dark ? "dark" : "neutral", securityLevel: "strict", fontFamily: "Inter, sans-serif" });
      els.forEach(function (el, i) {
        if (rerender) { el.removeAttribute("data-processed"); el.innerHTML = ""; el.textContent = mermaidSrc[i]; }
      });
      m.run({ nodes: els }).catch(function () {});
    };
    if (mermaidLib) go(mermaidLib);
    else import("https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.esm.min.mjs").then(function (mod) { go(mod.default); }).catch(function () {
      els.forEach(function (el) { el.style.color = "inherit"; el.style.whiteSpace = "pre"; el.style.textAlign = "left"; });
    });
  }
  renderMermaid(false);

  /* ---------- interview filter ---------- */
  if (document.querySelectorAll("details.qa").length > 12) {
    var first = document.querySelector(".prose details.qa");
    var bar = document.createElement("div");
    bar.className = "qa-filter";
    var opts = [["all", "All"], ["b", "Basic"], ["i", "Intermediate"], ["a", "Advanced"], ["s", "Scenario"], ["open", "Expand all"]];
    bar.innerHTML = opts.map(function (o, i) { return '<button type="button" data-f="' + o[0] + '"' + (i === 0 ? ' class="on"' : "") + ">" + o[1] + "</button>"; }).join("");
    var host = first.closest("section");
    var h = host ? host.querySelector("h2") : null;
    if (h && h.nextSibling) h.parentNode.insertBefore(bar, h.nextSibling); else first.parentNode.insertBefore(bar, first);
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var f = b.dataset.f;
      if (f === "open") {
        var open = b.textContent === "Expand all";
        document.querySelectorAll("details.qa").forEach(function (d) { if (d.style.display !== "none") d.open = open; });
        b.textContent = open ? "Collapse all" : "Expand all";
        return;
      }
      bar.querySelectorAll("button").forEach(function (x) { if (x.dataset.f !== "open") x.classList.toggle("on", x === b); });
      document.querySelectorAll("details.qa").forEach(function (d) {
        var l = d.querySelector(".lvl");
        var show = f === "all" || (l && l.classList.contains(f));
        d.style.display = show ? "" : "none";
      });
    });
  }

  /* ---------- reveal on scroll ---------- */
  document.querySelectorAll(".prose > section > h2, .prose .lab, .prose .cards, .prose .callout").forEach(function (el) { el.classList.add("reveal"); });
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    document.querySelectorAll(".reveal").forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- toc scroll spy + reading progress ---------- */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
  var heads = tocLinks.map(function (a) { return document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1))); });
  var bar2 = document.getElementById("readProgress");
  var ticking = false;
  function onScroll() {
    var y = window.scrollY, h = document.documentElement.scrollHeight - window.innerHeight;
    if (bar2) bar2.style.width = (h > 0 ? (y / h) * 100 : 0) + "%";
    var cur = -1;
    for (var i = 0; i < heads.length; i++) { if (heads[i] && heads[i].getBoundingClientRect().top < 120) cur = i; }
    tocLinks.forEach(function (a, i) { a.classList.toggle("active", i === cur); });
    ticking = false;
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
})();
