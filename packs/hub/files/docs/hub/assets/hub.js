/* Project hub — tabs for index.html (managed by dev-kit, hub pack). No dependencies.
 *
 * Markup contract:
 *   <nav class="tabs" role="tablist" aria-label="…">
 *     <a role="tab" id="tab-<id>" href="#<id>" aria-controls="<id>">Label</a> …
 *   </nav>
 *   <section class="tabpanel" role="tabpanel" id="<id>" aria-labelledby="tab-<id>"> … </section>
 *
 * - Hash routing: #<panel-id> selects a tab; #<anything-inside-a-panel> (e.g. a table row id)
 *   selects the panel that contains it and scrolls to it. Unknown or empty hash → first tab.
 *   Relative URLs only, so it works from file:// and from a sub-path (GitHub Pages, artifacts).
 * - Keyboard (WAI-ARIA tabs pattern, automatic activation): Left/Right move between tabs,
 *   Home/End jump to the first/last, Enter or Space activates. Only the selected tab is in the
 *   Tab order (roving tabindex); Tab moves on into the panel.
 * - Without JavaScript every panel is shown, one after another.
 */
(function () {
  'use strict';
  var list = document.querySelector('[role="tablist"]');
  if (!list) return;
  var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
  var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
  if (!tabs.length) return;
  document.documentElement.classList.add('js-tabs');

  function indexForHash(hash) {
    var id = decodeURIComponent((hash || '').replace(/^#/, ''));
    if (!id) return { index: 0, target: null };
    for (var i = 0; i < panels.length; i++) if (panels[i] && panels[i].id === id) return { index: i, target: null };
    var el = document.getElementById(id);
    if (el) for (var j = 0; j < panels.length; j++) if (panels[j] && panels[j].contains(el)) return { index: j, target: el };
    return { index: 0, target: null };
  }

  function select(i, opts) {
    opts = opts || {};
    tabs.forEach(function (t, k) {
      var on = k === i;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (panels[k]) panels[k].hidden = !on;
    });
    if (opts.focus) tabs[i].focus();
  }

  function route(scroll) {
    var r = indexForHash(location.hash);
    select(r.index);
    if (r.target) r.target.scrollIntoView({ block: 'center' });
    else if (scroll) list.scrollIntoView({ block: 'nearest' });
  }

  function activate(i) {
    var id = panels[i] && panels[i].id;
    if (!id) return;
    if (location.hash === '#' + id) select(i, { focus: true });
    else {
      // replaceState keeps Back usable for real navigation; fall back to a hash change.
      if (history.replaceState) { history.replaceState(null, '', '#' + id); select(i, { focus: true }); }
      else location.hash = id;
    }
  }

  tabs.forEach(function (t, i) {
    t.addEventListener('click', function (e) { e.preventDefault(); activate(i); });
    t.addEventListener('keydown', function (e) {
      var n = tabs.length, next = null;
      if (e.key === 'ArrowRight') next = (i + 1) % n;
      else if (e.key === 'ArrowLeft') next = (i - 1 + n) % n;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = n - 1;
      else if (e.key === ' ' || e.key === 'Spacebar') next = i;
      if (next === null) return;
      e.preventDefault();
      activate(next);
    });
  });

  window.addEventListener('hashchange', function () { route(true); });
  route(false);
})();
