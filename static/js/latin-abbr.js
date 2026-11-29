// Site-wide typographic rule: the Latin abbreviations i.e., e.g., cf. and
// ref. are always set in italics. This runs over rendered text on every
// page (home, blog listing, posts), so authors write the plain form in
// Markdown/HTML and never mark it up by hand. The RSS feed applies the same
// rule in blog/generate_rss.py (LATIN_ABBR_RE) — keep the two lists in sync.
(function () {
  var ABBR = "(?:i\\.e|e\\.g|cf|ref)\\.";
  // Not preceded by a word character or a dot ("pref.", "a.cf."), and not
  // followed by a word character ("cf.example.com").
  var ABBR_RE = new RegExp("(^|[^\\w.])(" + ABBR + ")(?!\\w)", "gi");
  var ABBR_TEST = new RegExp("(^|[^\\w.])" + ABBR + "(?!\\w)", "i");
  // Already italic, literal/code, form controls, or typeset math and figures.
  var SKIP =
    "em, i, cite, code, pre, kbd, samp, script, style, textarea, select, " +
    "option, svg, math, .katex, .katex-display, [data-no-latin-abbr]";

  function wrap(node) {
    var text = node.nodeValue;
    var frag = document.createDocumentFragment();
    var last = 0;
    var m;
    ABBR_RE.lastIndex = 0;
    while ((m = ABBR_RE.exec(text))) {
      var start = m.index + m[1].length;
      if (start > last) frag.appendChild(document.createTextNode(text.slice(last, start)));
      var em = document.createElement("em");
      em.className = "latin-abbr";
      em.textContent = m[2];
      frag.appendChild(em);
      last = start + m[2].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }

  function italicizeLatinAbbr(root) {
    root = root || document.body;
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!ABBR_TEST.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        var parent = node.parentElement;
        if (!parent || parent.closest(SKIP)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(wrap);
  }

  window.italicizeLatinAbbr = italicizeLatinAbbr;

  // Static markup and anything rendered synchronously by the page scripts.
  // Content rendered later (a fetched blog post) calls this again itself.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      italicizeLatinAbbr(document.body);
    });
  } else {
    italicizeLatinAbbr(document.body);
  }
})();
