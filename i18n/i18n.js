/* Riad Mayo: hand-written translations (replaces Google Translate).

   The English text stays in each page's HTML. For any other language the
   matching /i18n/<lang>.json maps every English sentence on the site to its
   translation. A sentence with no translation simply stays in English.

   Visitors pick a language from the EN dropdown; the choice is remembered in
   localStorage under the same key the All Inclusive page uses, so the whole
   site stays in one language. ?lang=fr in the address also works.

   To change a translation: edit the sentence in i18n/<lang>.json (the left
   side is the exact English text, the right side is the translation). */
(function () {
  'use strict';

  var VERSION = '10';                      // bump when a .json file changes
  var STORE = 'rm-lang';
  var LANGS = { en: 'EN', ms: 'MS', fr: 'FR', de: 'DE', es: 'ES', it: 'IT', nl: 'NL', ja: 'JA' };
  var ATTRS = ['alt', 'title', 'placeholder', 'aria-label'];
  var INLINE = ' A ABBR B BDI BR CITE CODE EM I MARK SMALL SPAN STRONG SUB SUP U WBR ';
  var SKIP = ' SCRIPT STYLE NOSCRIPT SVG TEXTAREA CANVAS VIDEO IFRAME HEAD ';

  var units = [];
  var cache = {};
  var current = 'en';
  var collected = false;

  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
  function hasLetters(s) { return /[A-Za-z]/.test(s); }
  function htmlKey(html) { return norm(html.replace(/\s(?:href|target|rel)="[^"]*"/g, '')); }
  function isInline(el) { return INLINE.indexOf(' ' + el.tagName + ' ') > -1; }
  function skip(el) {
    return SKIP.indexOf(' ' + el.tagName + ' ') > -1 ||
      el.classList.contains('notranslate') ||
      el.getAttribute('translate') === 'no' ||
      el.id === 'langSelector';
  }
  function allInline(el) {
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (!isInline(c) || !allInline(c)) return false;
    }
    return true;
  }

  /* Find every piece of text that can be translated. A "unit" is the
     outermost element that holds only text plus inline tags (a paragraph,
     heading, button...), so a whole sentence is translated at once and the
     word order can change freely. */
  function walk(el) {
    if (skip(el)) return;
    if (el !== document.body && hasLetters(el.textContent) && allInline(el)) {
      var anchors = [].map.call(el.querySelectorAll('a'), function (a) {
        return { href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') };
      });
      units.push({ t: 'html', el: el, orig: el.innerHTML, key: htmlKey(el.innerHTML), anchors: anchors });
      return;
    }
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && hasLetters(n.nodeValue)) {
        var v = n.nodeValue;
        units.push({
          t: 'text', node: n, orig: v, key: norm(v),
          lead: v.match(/^\s*/)[0], trail: v.match(/\s*$/)[0]
        });
      } else if (n.nodeType === 1) {
        walk(n);
      }
    }
  }

  function collect() {
    if (collected) return;
    collected = true;
    walk(document.body);
    var sel = ATTRS.map(function (a) { return '[' + a + ']'; }).join(',');
    [].forEach.call(document.body.querySelectorAll(sel), function (el) {
      if (el.closest('#langSelector, .notranslate, [translate="no"], svg')) return;
      ATTRS.forEach(function (a) {
        var v = el.getAttribute(a);
        if (v && hasLetters(v)) units.push({ t: 'attr', el: el, attr: a, orig: v, key: norm(v) });
      });
    });
    var d = document.querySelector('meta[name="description"]');
    if (d && d.content) units.push({ t: 'attr', el: d, attr: 'content', orig: d.content, key: norm(d.content) });
    if (document.title) units.push({ t: 'title', orig: document.title, key: norm(document.title) });
  }

  function put(u, tr) {
    if (u.t === 'html') {
      if (tr == null) { u.el.innerHTML = u.orig; return; }
      u.el.innerHTML = tr;
      var as = u.el.querySelectorAll('a');
      for (var i = 0; i < as.length && i < u.anchors.length; i++) {
        for (var k in u.anchors[i]) {
          if (u.anchors[i][k] != null) as[i].setAttribute(k, u.anchors[i][k]);
        }
      }
    } else if (u.t === 'text') {
      u.node.nodeValue = tr == null ? u.orig : u.lead + tr + u.trail;
    } else if (u.t === 'attr') {
      u.el.setAttribute(u.attr, tr == null ? u.orig : tr);
    } else if (u.t === 'title') {
      document.title = tr == null ? u.orig : tr;
    }
  }

  function load(lang, cb) {
    if (cache[lang]) return cb(cache[lang]);
    fetch('/i18n/' + lang + '.json?v=' + VERSION)
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (d) { cache[lang] = d; cb(d); })
      .catch(function () { cb(null); });
  }

  function syncUi(lang) {
    document.documentElement.lang = lang;
    var label = document.getElementById('currentLang');
    if (label) label.textContent = LANGS[lang];
    [].forEach.call(document.querySelectorAll('#langDropdown button'), function (b) {
      var m = (b.getAttribute('onclick') || '').match(/setLanguage\('(\w+)'/);
      b.classList.toggle('active-lang', !!m && m[1] === lang);
    });
    var sel = document.getElementById('langSelector');
    if (sel) sel.classList.remove('open');
  }

  function apply(lang) {
    collect();
    var done = function (dict) {
      units.forEach(function (u) {
        var tr = dict && lang !== 'en' ? dict[u.key] : null;
        put(u, tr == null ? null : tr);
      });
      current = lang;
      syncUi(lang);
      document.dispatchEvent(new CustomEvent('rm-lang', { detail: lang }));
      document.documentElement.classList.remove('i18n-pending');
    };
    if (lang === 'en') return done(null);
    load(lang, done);
  }

  function stored() {
    var q = new URLSearchParams(location.search).get('lang');
    if (q && LANGS[q]) {
      try { localStorage.setItem(STORE, q); } catch (e) {}
      return q;
    }
    try { var s = localStorage.getItem(STORE); if (s && LANGS[s]) return s; } catch (e) {}
    return 'en';
  }

  /* The dropdown buttons on every page call setLanguage('fr', 'FR'). */
  window.setLanguage = function (code) {
    if (!LANGS[code]) code = 'en';
    try { localStorage.setItem(STORE, code); } catch (e) {}
    apply(code);
  };

  function start() {
    var lang = stored();
    if (lang === 'en') { syncUi('en'); document.documentElement.classList.remove('i18n-pending'); collect(); return; }
    apply(lang);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* Used when building the translation files (not needed by visitors). */
  window.RMI18N = { keys: function () { collect(); return units.map(function (u) { return u.key; }); } };
})();
