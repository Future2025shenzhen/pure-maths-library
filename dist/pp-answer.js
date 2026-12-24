/* Optional tactile navigation. All transitions use the original page controls. */
(() => {
  'use strict';
  const desk = document.getElementById('desk');
  if (!desk && !document.getElementById('mcq-start')) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const current = root => root === desk
    ? document.querySelector('#rail .index[aria-current]')?.dataset.to
    : root.querySelector('#mcq-title')?.textContent;
  const after = (root, direction) => {
    if (reduced.matches || !root || !Element.prototype.animate) return;
    const before = current(root);
    requestAnimationFrame(() => {
      if (!root.isConnected || reduced.matches || before === current(root)) return;
      const elements = root === desk
        ? root.querySelectorAll('#sheets, #fields')
        : root.querySelectorAll('.mcq-content');
      for (const el of elements) {
        if (el.contains(document.activeElement)) continue;
        el.animate([
          { transform: 'translateX(' + direction * 18 + 'px)', opacity: .66 },
          { transform: 'translateX(0)', opacity: 1 }
        ], { duration: 205, easing: 'cubic-bezier(.22,.8,.28,1)' });
      }
    });
  };

  // Capture before the application replaces its question nodes.
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.matches('.mcq-controls .prev, .mcq-controls .next')) {
      after(button.closest('dialog.mcq'), button.matches('.prev') ? -1 : 1);
    } else if (desk && button.matches('#nav #prev, #nav #next, #rail [data-to], #popup [data-to]')) {
      const direction = button.hasAttribute('data-to')
        ? Math.sign(Number(button.dataset.to) - Number(current(desk)))
        : button.id === 'prev' ? -1 : 1;
      if (direction) after(desk, direction);
    }
  }, true);

  // Leave native document scrolling, links, zoom, drawing and text selection intact.
  const excluded = 'button, input, textarea, select, label, summary, details, table, .grid-scroll, [contenteditable], a:not(.exam-image-link)';
  const editing = 'input, textarea, select, [contenteditable]';
  const passive = {capture: true, passive: true};
  let drag = null;
  function unavailable(root, area) {
    if (document.hidden || !area.isConnected || document.activeElement?.matches(editing) ||
        window.visualViewport?.scale > 1.01 || window.getSelection()?.isCollapsed === false ||
        area.scrollWidth > area.clientWidth + 3) return true;
    if (root === desk) {
      return root.hidden || document.querySelector('dialog[open]') ||
        root.querySelector('#sheets.writing') || parseInt(root.querySelector('#scale')?.textContent, 10) > 100;
    }
    return !root.open || root.querySelector('.mcq-image.zoomed, .mcq-scheme[open]');
  }
  const cancel = () => { drag = null; };
  document.addEventListener('touchcancel', cancel, passive);
  document.addEventListener('touchstart', e => {
    cancel();
    if (e.touches.length !== 1 || e.defaultPrevented) return;
    const t = e.touches[0];
    if (t.touchType === 'stylus' || t.clientX < 38 || t.clientX > innerWidth - 38) return;
    const area = e.target.closest('#desk #paper-scroll, #desk #fields, dialog.mcq[open] .mcq-scroll');
    if (!area || e.target.closest(excluded)) return;
    const root = area.closest('dialog.mcq') || desk;
    if (!root || unavailable(root, area)) return;
    drag = {root, area, x:t.clientX, y:t.clientY, id:t.identifier, time:e.timeStamp,
      left:area.scrollLeft, top:area.scrollTop, step:current(root), maxX:0};
  }, passive);
  document.addEventListener('touchmove', e => {
    if (!drag) return;
    if (e.touches.length !== 1 || e.defaultPrevented) return cancel();
    const t = e.touches[0], dx = t.clientX - drag.x, dy = Math.abs(t.clientY - drag.y);
    if (dy > 32 || (dy > 12 && dy > Math.abs(dx)) || e.timeStamp - drag.time > 650 ||
        (Math.abs(drag.maxX) > 32 && Math.abs(dx) < Math.abs(drag.maxX) - 22)) return cancel();
    if (Math.abs(dx) > Math.abs(drag.maxX)) drag.maxX = dx;
  }, passive);
  document.addEventListener('touchend', e => {
    if (!drag) return;
    const d = drag;
    cancel();
    if (e.defaultPrevented || e.touches.length || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0], dx = t.clientX - d.x, dy = Math.abs(t.clientY - d.y);
    const elapsed = e.timeStamp - d.time;
    if (t.identifier !== d.id || elapsed < 55 || elapsed > 650 || Math.abs(dx) < Math.max(75, Math.min(115, d.area.clientWidth * .16)) ||
        dy > 32 || Math.abs(dx) < dy * 3 || dx * d.maxX <= 0 || Math.abs(d.area.scrollTop - d.top) > 3 ||
        Math.abs(d.area.scrollLeft - d.left) > 3 || unavailable(d.root, d.area) || current(d.root) !== d.step) return;
    const forward = dx < 0;
    const button = d.root === desk
      ? document.querySelector(forward ? '#nav #next' : '#nav #prev')
      : d.root.querySelector(forward ? '.mcq-controls .next' : '.mcq-controls .prev');
    // No modal, submission, or end-of-paper action can originate in a swipe.
    if (!button || button.hidden || button.disabled || !button.getClientRects().length ||
        (forward && d.root === desk && !/下一题|再抽/.test(button.textContent))) return;
    if (e.cancelable) e.preventDefault();
    button.click();
  }, {capture:true, passive:false});
})();
