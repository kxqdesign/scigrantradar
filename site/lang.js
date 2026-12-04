// Which edition a visitor sees: Chinese at "/", English under "/en/".
//
// 1. A choice made with the language menu is remembered and always wins.
// 2. Without a stored choice, the browser's own language list decides. It follows the reader
//    rather than the network they happen to be on, so a Chinese-speaking researcher abroad
//    still gets the complete Chinese edition and a visitor in China with a non-Chinese
//    browser gets English. English is only assumed when the list has no Chinese at all,
//    because the English edition is a curated subset; Chinese is only assumed when it comes
//    first. A reader who lists both (English first, Chinese later) is left wherever they are.
// 3. Only a fresh arrival at the bare root address is redirected. Every other address was
//    asked for explicitly (a shared link, a search result, a click inside the site), so the
//    page stays as it is and a small dismissible notice offers the other language instead.
// 4. Crawlers and link-preview fetchers are never redirected, so both editions stay indexable.
var SiteLanguage = (function () {
  'use strict';

  var STORAGE_KEY = 'scigrantradar-lang';
  // "google" covers its fetchers whose names lack "bot" (the Search Console inspection tool,
  // GoogleOther, Mediapartners-Google); no ordinary browser's user agent contains the word.
  var CRAWLER = /bot|crawl|spider|slurp|google|preview|headless|lighthouse|externalhit|embedly|whatsapp|telegram/i;
  var TEXT = {
    zh: { message: '本页面提供中文版。', action: '切换到中文', dismiss: '关闭提示', region: '语言建议' },
    en: { message: 'This page is available in English.', action: 'View in English', dismiss: 'Dismiss', region: 'Language suggestion' },
  };

  function valid(lang) {
    return lang === 'zh' || lang === 'en' ? lang : null;
  }

  // 'zh' when Chinese is the browser's first language, 'en' when the list has no Chinese at
  // all, and null when it is unknown or lists both with another language first.
  function browserLanguage(languages) {
    var list = [];
    for (var i = 0; languages && i < languages.length; i++) if (languages[i]) list.push(String(languages[i]));
    if (!list.length) return null;
    if (/^zh\b/i.test(list[0])) return 'zh';
    for (var j = 1; j < list.length; j++) if (/^zh\b/i.test(list[j])) return null;
    return 'en';
  }

  // Returns { action: 'redirect', to } | { action: 'suggest', lang } | null.
  function decide(state) {
    if (CRAWLER.test(state.userAgent || '')) return null;
    var stored = valid(state.stored);
    var wanted = stored || browserLanguage(state.languages);
    if (!wanted || wanted === state.pageLang) return null;
    var atRoot = state.pathname === '/' || state.pathname === '/index.html';
    var fromThisSite = !!state.referrer && !!state.origin && String(state.referrer).indexOf(state.origin + '/') === 0;
    if (atRoot && wanted === 'en' && !state.search && !state.hash && !fromThisSite) return { action: 'redirect', to: '/en/' };
    // Someone who has already picked a language, or who followed a link inside the site to a
    // page in the other one, meant to be here: no notice.
    return stored || fromThisSite ? null : { action: 'suggest', lang: wanted };
  }

  function readStored() {
    try { return valid(localStorage.getItem(STORAGE_KEY)); } catch (error) { return null; }
  }

  function store(lang) {
    try { if (valid(lang)) localStorage.setItem(STORAGE_KEY, lang); } catch (error) { /* private mode: the choice lasts for this visit only */ }
  }

  if (typeof document === 'undefined' || typeof location === 'undefined') {
    return { browserLanguage: browserLanguage, decide: decide };
  }

  var root = document.documentElement;
  var pageLang = /^en\b/i.test((root && root.lang) || '') ? 'en' : 'zh';
  var nav = typeof navigator === 'undefined' ? {} : navigator;
  var decision = decide({
    pageLang: pageLang,
    pathname: location.pathname,
    search: location.search,
    hash: location.hash,
    origin: location.origin,
    referrer: document.referrer,
    stored: readStored(),
    languages: nav.languages && nav.languages.length ? nav.languages : [nav.language],
    userAgent: nav.userAgent,
  });

  if (decision && decision.action === 'redirect') {
    location.replace(decision.to);
    return { browserLanguage: browserLanguage, decide: decide };
  }

  function closeMenu(menu, returnFocus) {
    if (!menu.open) return;
    menu.open = false;
    var summary = menu.querySelector('summary');
    if (returnFocus && summary) summary.focus();
  }

  function wireMenus() {
    var menus = document.querySelectorAll('details[data-lang-menu]');
    for (var i = 0; i < menus.length; i++) (function (menu) {
      menu.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && menu.open) { event.stopPropagation(); event.preventDefault(); closeMenu(menu, true); }
      });
      menu.addEventListener('focusout', function (event) {
        if (event.relatedTarget && !menu.contains(event.relatedTarget)) closeMenu(menu, false);
      });
      document.addEventListener('click', function (event) {
        if (!menu.contains(event.target)) closeMenu(menu, false);
      });
    })(menus[i]);

    // Any link that changes language records the choice. A link to the same page in the other
    // language also carries the current #fragment, so an opened record or section stays open.
    document.addEventListener('click', function (event) {
      var link = event.target && event.target.closest ? event.target.closest('a[data-lang]') : null;
      if (!link) return;
      store(link.getAttribute('data-lang'));
      if (link.hasAttribute('data-lang-exact') && location.hash && link.getAttribute('href').indexOf('#') === -1) {
        link.setAttribute('href', link.getAttribute('href') + location.hash);
      }
    });
  }

  function suggest(lang) {
    var target = document.querySelector('a[data-lang="' + lang + '"][data-lang-exact]');
    if (!target || !document.body) return;
    var text = TEXT[lang];
    var bar = document.createElement('div');
    bar.className = 'lang-suggest';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', text.region);
    bar.setAttribute('lang', lang === 'zh' ? 'zh-CN' : 'en');

    var message = document.createElement('p');
    message.textContent = text.message;

    var go = document.createElement('a');
    go.className = 'lang-suggest-go';
    go.href = target.getAttribute('href');
    go.hreflang = lang === 'zh' ? 'zh-CN' : 'en';
    go.setAttribute('data-lang', lang);
    go.setAttribute('data-lang-exact', '');
    go.textContent = text.action;

    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'lang-suggest-close';
    close.setAttribute('aria-label', text.dismiss);
    close.textContent = '×';
    close.addEventListener('click', function () {
      // Closing the notice means "keep this language".
      store(pageLang);
      bar.remove();
    });

    bar.appendChild(message);
    bar.appendChild(go);
    bar.appendChild(close);
    document.body.appendChild(bar);
  }

  function start() {
    wireMenus();
    if (decision && decision.action === 'suggest') suggest(decision.lang);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else if (document.readyState) start();

  return { browserLanguage: browserLanguage, decide: decide };
})();
