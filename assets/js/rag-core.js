/* Course assistant: retrieval core (no DOM). Works in the browser and in Node for tests.
   - BM25 over chunks built by tools/build.py (assets/rag/chunks.json)
   - Light stemming and Power Platform synonyms
   - Answer writers are pluggable: see RagCore.writers */
(function (root) {
  "use strict";

  var STOP = ("a an and are as at be but by can do does for from how i if in into is it its me my of on or " +
    "so than that the their them then there these they this to was we were what when where which who why " +
    "will with you your should would could about vs versus between use using used get make one also any all " +
    "explain tell show give please difference different work works way ways best").split(" ");
  var STOPSET = {};
  STOP.forEach(function (w) { STOPSET[w] = 1; });

  // Phrases first: map to canonical single tokens so they match each other.
  var PHRASES = [
    [/\bplug-?ins?\b/g, " plugin "],
    [/\bpower apps component framework\b|\bcode components?\b|\bpcf\b/g, " pcf "],
    [/\bcommon data service\b|\bcds\b|\bcommon data model\b/g, " dataverse "],
    [/\bpower virtual agents?\b|\bpva\b/g, " copilotstudio "],
    [/\bcopilot studio\b/g, " copilotstudio "],
    [/\bmodel[- ]driven\b/g, " modeldriven "],
    [/\bcanvas apps?\b/g, " canvas app "],
    [/\bpower automate\b|\bms flow\b|\bmicrosoft flow\b/g, " powerautomate flow "],
    [/\bcloud flows?\b/g, " powerautomate flow "],
    [/\bpower fx\b/g, " powerfx "],
    [/\bpower pages\b|\bpower apps portals?\b|\bportals?\b/g, " powerpages "],
    [/\bpower bi\b/g, " powerbi "],
    [/\bsharepoint\b|\bsp lists?\b/g, " sharepoint "],
    [/\bjavascript\b|\bjs\b|\bclient api\b|\bclient scripting\b/g, " javascript clientapi "],
    [/\bweb ?api\b/g, " webapi "],
    [/\bfetch ?xml\b/g, " fetchxml "],
    [/\bpre[- ]?images?\b|\bpre[- ]entity images?\b/g, " preimage image "],
    [/\bpost[- ]?images?\b|\bpost[- ]entity images?\b/g, " postimage image "],
    [/\bpre[- ]?validation\b/g, " prevalidation "],
    [/\bpre[- ]?operation\b/g, " preoperation "],
    [/\bpost[- ]?operation\b/g, " postoperation "],
    [/\bsecurity roles?\b/g, " securityrole "],
    [/\bbusiness units?\b|\bbu\b/g, " businessunit "],
    [/\bbusiness rules?\b/g, " businessrule "],
    [/\bbusiness process flows?\b|\bbpf\b/g, " bpf "],
    [/\bcustom apis?\b/g, " customapi "],
    [/\bplugin registration tool\b|\bprt\b/g, " pluginregistration "],
    [/\bpower platform cli\b|\bpac cli\b|\bpac\b/g, " pac "],
    [/\bapplication lifecycle management\b|\balm\b/g, " alm "],
    [/\bdata loss prevention\b|\bdlp\b|\bdata policies\b/g, " dlp "],
    [/\bcenter of excellence\b|\bcoe\b/g, " coe "],
    [/\bcommand bar\b|\bribbon\b/g, " commandbar ribbon "],
    [/\bweb resources?\b/g, " webresource "],
    [/\benvironment variables?\b/g, " environmentvariable "],
    [/\bconnection references?\b/g, " connectionreference "],
    [/\bmanaged solutions?\b/g, " managed solution "],
    [/\bunmanaged solutions?\b/g, " unmanaged solution "],
    [/\bentra id\b|\bazure ad\b|\baad\b|\bazure active directory\b/g, " entra "],
    [/\bservice bus\b/g, " servicebus "],
    [/\bazure functions?\b/g, " azurefunction "],
    [/\bdocument management\b/g, " documentmanagement "],
    [/\bpower platform\b/g, " powerplatform "],
    [/\bai builder\b/g, " aibuilder "],
    [/\bdelegable\b|\bdelegated\b|\bdelegate\b/g, " delegation "]
  ];
  // Single-word synonyms (old names, abbreviations). Added to the query only.
  var SYN = {
    entity: ["table"], entities: ["table"], field: ["column"], fields: ["column"], record: ["row"], records: ["row"],
    attribute: ["column"], optionset: ["choice"], picklist: ["choice"], crm: ["dataverse", "dynamics"],
    workflow: ["flow", "workflow"], ts: ["typescript"], csharp: ["c#"], cascade: ["cascading"],
    xrm: ["clientapi", "formcontext"], formcontext: ["formcontext", "clientapi"], debug: ["debugging", "trace"],
    error: ["exception", "error"], slow: ["performance"], fast: ["performance"], deploy: ["deployment", "import"],
    test: ["testing"], permission: ["privilege", "securityrole"], permissions: ["privilege", "securityrole"],
    access: ["privilege"], limit: ["limits", "throttling"], throttling: ["limits", "429"], async: ["asynchronous"],
    sync: ["synchronous"], lookup: ["lookup", "relationship"], gallery: ["gallery"], patch: ["patch"]
  };

  function stem(w) {
    if (w.length <= 3 || /\d/.test(w)) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + "y";
    if (/(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
    if (/ing$/.test(w) && w.length > 5) return w.slice(0, -3);
    if (/ed$/.test(w) && w.length > 4) return w.slice(0, -2);
    if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function normalize(text) {
    var t = " " + String(text || "").toLowerCase().replace(/[’']/g, "") + " ";
    for (var i = 0; i < PHRASES.length; i++) t = t.replace(PHRASES[i][0], PHRASES[i][1]);
    return t;
  }

  function tokenize(text, keepStop) {
    var raw = normalize(text).match(/[a-z0-9#][a-z0-9#._-]*[a-z0-9#]|[a-z0-9]/g) || [];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var w = raw[i].replace(/^[._-]+|[._-]+$/g, "");
      if (!w || (!keepStop && STOPSET[w])) continue;
      out.push(stem(w));
      if (w.indexOf(".") > 0 || w.indexOf("_") > 0) {
        w.split(/[._]/).forEach(function (p) { if (p.length > 2 && !STOPSET[p]) out.push(stem(p)); });
      }
    }
    return out;
  }

  function Index(chunks) {
    this.chunks = chunks;
    this.df = {};
    this.docs = [];
    var total = 0;
    for (var i = 0; i < chunks.length; i++) {
      var c = chunks[i];
      var body = tokenize(c.x);
      var head = tokenize(c.pt + " " + c.h);
      var tf = {};
      body.forEach(function (t) { tf[t] = (tf[t] || 0) + 1; });
      var hf = {};
      head.forEach(function (t) { hf[t] = 1; });
      var seen = {};
      for (var t in tf) seen[t] = 1;
      for (var h in hf) seen[h] = 1;
      for (var s in seen) this.df[s] = (this.df[s] || 0) + 1;
      this.docs.push({ tf: tf, hf: hf, len: body.length });
      total += body.length;
    }
    this.avg = total / Math.max(1, chunks.length);
    this.N = chunks.length;
  }

  Index.prototype.idf = function (t) {
    var df = this.df[t] || 0;
    return Math.log(1 + (this.N - df + 0.5) / (df + 0.5));
  };

  Index.prototype.queryTerms = function (q) {
    var base = tokenize(q);
    var terms = {}, order = [];
    function add(t, w) { if (!(t in terms)) { order.push(t); terms[t] = w; } else terms[t] = Math.max(terms[t], w); }
    base.forEach(function (t) { add(t, 1); });
    base.forEach(function (t) { (SYN[t] || []).forEach(function (s) { tokenize(s).forEach(function (x) { add(x, 0.6); }); }); });
    return { terms: terms, order: order, base: base };
  };

  /* Returns [{chunk, score, matched}] best first. opts.page boosts the current page. */
  Index.prototype.search = function (q, opts) {
    opts = opts || {};
    var k1 = 1.4, b = 0.72;
    var qt = this.queryTerms(q);
    var keys = qt.order;
    if (!keys.length) return [];
    var self = this;
    var idfs = {};
    keys.forEach(function (t) { idfs[t] = self.idf(t); });
    var maxPossible = keys.reduce(function (a, t) { return a + idfs[t] * qt.terms[t]; }, 0) || 1;
    var res = [];
    for (var i = 0; i < this.N; i++) {
      var d = this.docs[i], score = 0, matched = 0, matchedW = 0;
      for (var j = 0; j < keys.length; j++) {
        var t = keys[j], f = d.tf[t] || 0, inHead = d.hf[t] ? 1 : 0;
        if (!f && !inHead) continue;
        matched++;
        matchedW += idfs[t] * qt.terms[t];
        var norm = f * (k1 + 1) / (f + k1 * (1 - b + b * d.len / this.avg));
        score += idfs[t] * qt.terms[t] * (norm + inHead * 1.6);
      }
      if (!score) continue;
      var coverage = matchedW / maxPossible;
      score *= 0.45 + coverage;
      var c = this.chunks[i];
      if (c.k === "qa" && /^(what|why|how|when|which|explain|difference|can|is|does)\b/i.test(q.trim())) score *= 1.12;
      if (opts.page && c.p === opts.page) score *= 1.15;
      res.push({ chunk: c, score: score, coverage: coverage, matched: matched });
    }
    res.sort(function (a, b2) { return b2.score - a.score; });
    // Diversify: at most 2 chunks from the same section.
    var out = [], per = {};
    for (var r = 0; r < res.length && out.length < (opts.k || 6); r++) {
      var key = res[r].chunk.p + "#" + res[r].chunk.a;
      per[key] = (per[key] || 0) + 1;
      if (per[key] <= 2) out.push(res[r]);
    }
    return out;
  };

  /* Is the course likely to cover this question? */
  function covered(results) {
    if (!results.length) return false;
    var top = results[0];
    return top.coverage >= 0.5 && top.score > 4;
  }

  function sentences(text) {
    return String(text).split(/\n+/).reduce(function (acc, line) {
      var parts = line.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [line];
      return acc.concat(parts.map(function (s) { return s.trim(); }));
    }, []).filter(function (s) { return s.length > 25 && s.split(" ").length < 70; });
  }

  /* Pick sentences for a notes-only answer: a few from the best passage, in reading order,
     then one or two from the next passages. Skips a Q&A chunk's own question line. */
  function extract(question, results, max) {
    var qt = tokenize(question), qset = {};
    qt.forEach(function (t) { qset[t] = 1; });
    var qn = Object.keys(qset).length || 1;
    function scored(r, ri) {
      var text = r.chunk.x;
      if (r.chunk.k === "qa") text = text.slice(text.indexOf("\n") + 1);
      return sentences(text).map(function (s, si) {
        var toks = tokenize(s), hit = {}, n = 0;
        toks.forEach(function (t) { if (qset[t] && !hit[t]) { hit[t] = 1; n++; } });
        var score = n / Math.sqrt(qn) - si * 0.02;
        if (/^(it|this|that|they|these|those|also)\b/i.test(s)) score -= 0.25;
        return { s: s, score: score, src: r.chunk, ri: ri, si: si, n: n };
      });
    }
    var out = [], seen = {};
    function push(c) { var k = c.s.slice(0, 60).toLowerCase(); if (seen[k]) return; seen[k] = 1; out.push(c); }
    if (!results.length) return out;
    var first = scored(results[0], 0);
    // From the best passage: the opening sentence if it matches, plus the best-matching others, in order.
    var picks = first.filter(function (c) { return c.n > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
    if (first[0] && first[0].n > 0 && picks.indexOf(first[0]) < 0) picks.unshift(first[0]);
    if (!picks.length) picks = first.slice(0, 2);
    picks.sort(function (a, b) { return a.si - b.si; }).slice(0, 3).forEach(push);
    results.slice(1, 4).forEach(function (r, i) {
      var best = scored(r, i + 1).sort(function (a, b) { return b.score - a.score; })[0];
      if (best && best.n > 0 && out.length < (max || 5)) push(best);
    });
    return out;
  }

  var writers = {
    /* Default writer: answers only from the course text, no model, no key. */
    notes: {
      id: "notes",
      label: "Course notes",
      answer: function (question, results) {
        if (!covered(results)) {
          return Promise.resolve({ covered: false, parts: [], results: results });
        }
        var picks = extract(question, results, 5);
        return Promise.resolve({ covered: true, parts: picks, results: results });
      }
    }
  };

  function buildContext(results, maxChars) {
    var out = [], used = 0;
    for (var i = 0; i < results.length; i++) {
      var c = results[i].chunk;
      var block = "[" + (i + 1) + "] " + c.pt + " — " + c.h + "\n" + c.x;
      if (used + block.length > (maxChars || 9000)) break;
      out.push(block);
      used += block.length;
    }
    return out.join("\n\n");
  }

  var api = { Index: Index, tokenize: tokenize, covered: covered, extract: extract, writers: writers, buildContext: buildContext };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RagCore = api;
})(this);
