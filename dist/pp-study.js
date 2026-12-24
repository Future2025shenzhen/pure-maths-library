// Presentation helpers only. Existing page modules own selection, notes, and paging.
(() => {
  'use strict';
  const shell = document.querySelector('.past-shell, body:not(.course-home) > .app-shell');
  if (!shell) return;
  if (new URLSearchParams(location.search).get('view') === 'archive') return;
  shell.classList.add('pp-study');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const reveal = el => {
    if (!el || !el.isConnected) return;
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
    el.focus({preventScroll: true});
    const far = Math.abs(el.getBoundingClientRect().top) > innerHeight * 1.25;
    el.scrollIntoView({block:'start', behavior: reduced.matches || far ? 'instant' : 'smooth'});
  };
  function action(label, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', handler);
    return button;
  }

  // Keep the bank's live filters, including pending changes, in the DOM.
  // Only the layout preference is stored. No question or account data is copied.
  const aside = shell.querySelector('.past-aside, #sidebar');
  const main = shell.querySelector('main');
  if (aside && main) setupReading();

  function setupReading() {
    const mock = aside.id === 'sidebar';
    const compact = matchMedia(mock ? '(max-width:760px)' : '(max-width:650px)');
    const preference = 'pp.practice.focus.v1';
    const details = aside.querySelector(':scope > details');
    const mockView = shell.querySelector('#main-view');
    if (!aside.id) aside.id = 'pp-filters';
    let desktop = false, mobile = false, wide = false, returnPoint;
    try { desktop = localStorage.getItem(preference) === '1'; } catch {}
    const available = () => !document.body.classList.contains('in-paper') &&
      (!mock || !!mockView?.querySelector('#results'));
    const visibleCard = () => {
      if (scrollY < 8) return null;
      const box = main.getBoundingClientRect();
      const x = box.left + box.width / 2;
      for (const ratio of [.41, .63, .85]) {
        const y = innerHeight * ratio;
        const el = document.elementFromPoint(x,y)?.closest('.past-images figure,.exam-text .part,.card-footer,.past-solution,.answer-panel,.question-card');
        if (!el || !main.contains(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.height) return {el, y, part:(y - r.top) / r.height};
      }
      return null;
    };
    function restore(point) {
      if (!point?.el.isConnected) return false;
      const r = point.el.getBoundingClientRect();
      // Preserve the same line of a scanned question when its width changes.
      window.scrollBy({top:r.top + r.height * point.part - point.y, behavior:'instant'});
      return true;
    }
    const backToQuestions = point => {
      if (restore(point)) return;
      reveal(main.querySelector('.question-card,.empty,#papers,#past-results,#cs-results,#physics-results,#results'));
    };
    const bar = document.createElement('div');
    bar.className = 'pp-readbar';
    const label = document.createElement('span');
    const fold = action('收起菜单', () => change(true));
    const restoreButton = action('展开菜单', () => change(!wide));
    const search = action('搜索', () => {
      if (wide) change(false);
      const field = main.querySelector('input[type=search]');
      if (field) reveal(field);
    });
    fold.className = 'pp-fold';
    restoreButton.className = 'pp-unfold';
    search.className = 'pp-find';
    const phoneFold = action('收起', () => change(true));
    phoneFold.className = 'pp-phone-fold';
    phoneFold.setAttribute('aria-label','收起菜单');
    for (const b of [fold,phoneFold,restoreButton]) b.setAttribute('aria-controls',aside.id);
    bar.append(restoreButton,label,search);
    main.before(bar);
    aside.prepend(fold);
    const phoneDone = action('回到题目', () => {
      if (details) details.open = false;
      const toggle = shell.querySelector('.mobile-years [aria-controls]');
      toggle?.focus({preventScroll:true});
      backToQuestions(returnPoint);
      returnPoint = null;
    });
    phoneDone.className = 'pp-phone-done';
    if (details) aside.append(phoneDone);

    function updateTitle() {
      const name = main.querySelector('.compact-heading h1')?.textContent || '';
      const unit = aside.querySelector('#past-stage,#physics-group,#cs-group,#paper')?.selectedOptions[0]?.textContent
        || aside.querySelector('.stage-switch .selected')?.textContent;
      label.textContent = [name,unit].filter(Boolean).join(' · ');
    }
    function sync() {
      const active = available();
      wide = active && (compact.matches ? mobile : desktop);
      document.body.classList.toggle('pp-reading',wide);
      shell.classList.toggle('pp-wide',wide);
      shell.classList.toggle('pp-focusable',active);
      bar.hidden = !active || (!wide && (!mock || !compact.matches));
      restoreButton.textContent = wide ? '展开菜单' : '收起菜单';
      for (const b of [fold,phoneFold,restoreButton]) b.setAttribute('aria-expanded',String(!wide));
      if (!bar.hidden) updateTitle();
    }
    function change(value) {
      const opened = compact.matches && details?.open;
      const point = opened ? returnPoint : visibleCard();
      if (opened) { details.open = false; returnPoint = null; }
      if (compact.matches) mobile = value;
      else {
        desktop = value;
        try { localStorage.setItem(preference, value ? '1' : '0'); } catch {}
      }
      sync();
      if (opened) backToQuestions(point);
      else restore(point);
      const focus = !bar.hidden ? restoreButton : compact.matches ? phoneFold : fold;
      focus.focus({preventScroll:true});
    }
    // A native button works by touch, Tab, Space and Enter. Escape never
    // consumes events from an editor, a drawing surface or a modal.
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing ||
          event.target.closest?.('input,select,textarea,canvas,[contenteditable],dialog') ||
          document.querySelector('dialog[open]')) return;
      if (wide) change(false);
      else if (compact.matches && details?.open && available()) phoneDone.click();
    });
    compact.addEventListener('change', () => { returnPoint = null; sync(); });
    if (mockView) new MutationObserver(sync).observe(mockView,{childList:true});
    if (shell.querySelector('#paper-strip')) {
      new MutationObserver(() => {
        if (shell.classList.contains('pp-focusable') !== available()) sync();
      }).observe(document.body,{attributes:true,attributeFilter:['class']});
    }

    // The mobile year picker is mounted asynchronously. Keep its own buttons
    // and handlers, and restore the question if the selection has not changed.
    function connectYears() {
      const years = shell.querySelector('.mobile-years');
      if (!years || years.contains(phoneFold)) return;
      years.append(phoneFold);
      const toggle = years.querySelector('button[aria-controls]');
      if (!toggle || !details) return;
      toggle.addEventListener('click', () => {
        if (!details.open) returnPoint = visibleCard();
        else {
          const point = returnPoint;
          returnPoint = null;
          requestAnimationFrame(() => {
            if (compact.matches && !details.open) backToQuestions(point);
          });
        }
      },true);
    }
    if (details) {
      new MutationObserver(connectYears).observe(shell,{childList:true});
      connectYears();
    }
    const title = main.querySelector('.compact-heading h1');
    if (title) new MutationObserver(updateTitle).observe(title,{childList:true,subtree:true});
    const results = main.querySelector('#past-results,#physics-results,#cs-results,#papers');
    if (results) new MutationObserver(() => {
      if (!bar.hidden) updateTitle();
    }).observe(results,{childList:true});
    aside.addEventListener('change',updateTitle);
    window.addEventListener('load',updateTitle,{once:true});
    sync();
  }

  // The subject modules rebuild all sections on selection. Restore the user's
  // disclosure state, avoiding a jump to a different chapter after each tap.
  const chapters = shell.querySelector('#cs-chapters, #physics-chapters');
  if (chapters) {
    const expanded = new Set();
    const refresh = () => {
      for (const section of chapters.children) {
        const id = section.querySelector('[data-chapter-toggle]')?.dataset.chapterToggle;
        const detail = section.querySelector('details');
        if (!id || !detail) continue;
        const inputs = detail.querySelectorAll('input[type="checkbox"]');
        const selected = [...inputs].filter(input => input.checked).length;
        const summary = detail.querySelector('summary');
        summary.textContent = '小节 · 已选 ' + selected + ' / ' + inputs.length;
        detail.open = expanded.has(id);
        detail.ontoggle = () => {
          if (detail.isConnected) detail.open ? expanded.add(id) : expanded.delete(id);
        };
      }
    };
    new MutationObserver(refresh).observe(chapters, {childList:true});
    refresh();
  }

  // A long marking scheme can otherwise leave the reader several screens
  // away from the question. Reuse native pagination at the page boundary.
  function nextTarget(card) {
    const next = card.nextElementSibling;
    if (next?.matches('.question-card,.physics-load-sentinel,.cs-load-sentinel,.extra-more')) return next;
    return next?.querySelector('[data-turn="1"]:enabled, [data-action="next"]:enabled');
  }
  shell.addEventListener('click', event => {
    const toggle = event.target.closest('.answer-toggle');
    if (!toggle) return;
    const card = toggle.closest('.question-card');
    if (!card) return;
    requestAnimationFrame(() => {
      if (!card.isConnected || toggle.getAttribute('aria-expanded') !== 'true') return;
      const panel = card.querySelector('.past-solution,.answer-panel');
      if (!panel || panel.hidden) return;
      if (!panel.querySelector('.pp-return')) {
        const row = document.createElement('div');
        row.className = 'pp-return';
        row.append(action('回到本题', () => reveal(card)));
        if (nextTarget(card)) row.append(action('下一题', () => {
          const next = nextTarget(card);
          if (!next) return;
          if (next.matches('[data-action="next"], [data-turn="1"]')) next.click();
          else if (next.matches('.extra-more')) { next.click(); reveal(card.nextElementSibling); }
          else reveal(next);
        }));
        panel.append(row);
      }
      const y = panel.getBoundingClientRect().top;
      if (y > innerHeight * .72) {
        toggle.closest('.card-footer')?.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
      }
    });
  });

  const reader = document.querySelector('#past-reader, #physics-reader, #cs-reader, #pdf-dialog');
  if (reader) {
    reader.classList.add('pp-reader');
    reader.querySelector('#reader-minus')?.setAttribute('aria-label', '缩小页面');
    reader.querySelector('#reader-plus')?.setAttribute('aria-label', '放大页面');
  }
})();
