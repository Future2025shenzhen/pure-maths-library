// Presentation helpers only. Existing page modules own selection, notes, and paging.
(() => {
  'use strict';
  const shell = document.querySelector('.past-shell, body:not(.course-home) > .app-shell');
  if (!shell) return;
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

  // Keep the same live filters when giving the current question the full width.
  const aside = shell.querySelector('.past-aside');
  const heading = shell.querySelector('.compact-heading');
  if (aside && heading) {
    const toggle = action('收起筛选', () => {
      const wide = shell.classList.toggle('pp-wide');
      toggle.setAttribute('aria-expanded', String(!wide));
      toggle.textContent = wide ? '显示筛选' : '收起筛选';
    });
    if (!aside.id) aside.id = 'pp-filters';
    toggle.className = 'pp-width';
    toggle.setAttribute('aria-controls', aside.id);
    toggle.setAttribute('aria-expanded', 'true');
    heading.append(toggle);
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
