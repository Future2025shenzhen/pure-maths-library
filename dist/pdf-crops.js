import {loadPdfJs, openPdfDocument} from './continuous-pdf.js?v=5';

export function cropMarkup(crop, label) {
  if (crop.image) {
    const [name, width, height] = crop.image;
    return `<img class="source-pdf-crop" src="assets/extra-practice/${name}" width="${width}" height="${height}" loading="lazy" decoding="async" alt="${label}">`;
  }
  const source = encodeURIComponent(JSON.stringify(crop));
  if (crop.preview) {
    const [name, width, height] = crop.preview;
    return `<img class="source-pdf-crop" src="assets/practice-previews/${name}.webp" width="${width}" height="${height}" loading="lazy" decoding="async" data-pdf-crop="${source}" alt="${label}">`;
  }
  return `<canvas class="source-pdf-crop" data-pdf-crop="${source}" aria-label="${label}"></canvas>`;
}

// Keep PDF work close to the viewport and reuse previews across list renders.
export function createCropLoader() {
  const maxCachedPixels = 8_000_000;
  const maxCropPixels = 3_000_000;
  const documents = new Map();
  const previews = new Map();
  const pending = new Set();
  let cachedPixels = 0;

  function copy(target, source) {
    target.width = source.width;
    target.height = source.height;
    target.getContext('2d').drawImage(source, 0, 0);
    target.dataset.ready = 'true';
    retentionObserver?.observe(target);
  }

  async function draw(canvas) {
    const source = canvas.dataset.pdfCrop;
    const {pdf: url, page: number, crop: [x, y, width, height]} = JSON.parse(decodeURIComponent(source));
    const displayWidth = canvas.getBoundingClientRect().width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetWidth = Math.max(720, Math.min(1920, Math.ceil(displayWidth * dpr / 160) * 160));
    const key = `${source}:${targetWidth}`;
    if (previews.has(key)) {
      const preview = previews.get(key);
      previews.delete(key);
      previews.set(key, preview);
      copy(canvas, preview);
      return;
    }
    const pdfjs = await loadPdfJs();
    if (!canvas.isConnected) return;

    let entry = documents.get(url);
    if (!entry) {
      const task = openPdfDocument(pdfjs, url, 'preview');
      entry = {task, users: 0};
    }
    documents.delete(url);
    documents.set(url, entry);
    entry.users++;
    try {
      const page = await (await entry.task.promise).getPage(number);
      if (!canvas.isConnected) return;
      const natural = page.getViewport({scale: 1});
      const cropWidth = natural.width * width;
      const cropHeight = natural.height * height;
      const scale = Math.min(targetWidth / cropWidth, Math.sqrt(maxCropPixels / (cropWidth * cropHeight)));
      const viewport = page.getViewport({scale});
      const preview = document.createElement('canvas');
      preview.width = Math.max(1, Math.round(viewport.width * width));
      preview.height = Math.max(1, Math.round(viewport.height * height));
      const context = preview.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, preview.width, preview.height);
      await page.render({canvasContext: context, viewport, transform: [1, 0, 0, 1, -viewport.width * x, -viewport.height * y]}).promise;
      const previous = previews.get(key);
      if (previous) cachedPixels -= previous.width * previous.height;
      previews.set(key, preview);
      cachedPixels += preview.width * preview.height;
      while (cachedPixels > maxCachedPixels) {
        const [oldKey, oldest] = previews.entries().next().value;
        previews.delete(oldKey);
        cachedPixels -= oldest.width * oldest.height;
      }
      if (canvas.isConnected) copy(canvas, preview);
    } catch (error) {
      if (documents.get(url) === entry) documents.delete(url);
      throw error;
    } finally {
      entry.users--;
      if (!entry.users && documents.get(url) !== entry) entry.task.destroy().catch(() => {});
      for (const [oldUrl, old] of documents) {
        if (documents.size <= 6) break;
        if (old.users) continue;
        documents.delete(oldUrl);
        old.task.destroy().catch(() => {});
      }
    }
  }

  let running = 0;
  function drain() {
    while (running < 2 && pending.size) {
      const canvas = pending.values().next().value;
      pending.delete(canvas);
      if (!canvas.isConnected || canvas.closest('[hidden]')) {
        delete canvas.dataset.ready;
        continue;
      }
      running++;
      draw(canvas).catch(error => {
        canvas.dataset.ready = 'error';
        const fallback = canvas.nextElementSibling;
        if (fallback?.hasAttribute('data-crop-fallback')) {
          fallback.hidden = false;
          canvas.hidden = true;
        }
        console.error(error);
      }).finally(() => {
        running--;
        drain();
      });
    }
  }

  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting || target.closest('[hidden]')) continue;
      observer.unobserve(target);
      pending.add(target);
    }
    drain();
  }, {rootMargin: '180px 0px'}) : null;

  // Let long practice lists release off-screen backing stores and redraw on return.
  const retentionObserver = observer && new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting) continue;
      retentionObserver.unobserve(target);
      if (!target.isConnected || target.dataset.ready !== 'true') continue;
      target.height = Math.max(1, Math.round(300 * target.height / target.width));
      target.width = 300;
      target.dataset.ready = 'loading';
      observer.observe(target);
    }
  }, {rootMargin: '900px 0px'});

  function observe(canvas) {
      if (canvas.closest('[hidden]')) return;
      if (canvas.tagName === 'IMG') {
        canvas.dataset.ready = 'preview';
        const recover = () => {
          if (!canvas.isConnected) return;
          const replacement = document.createElement('canvas');
          replacement.className = canvas.className;
          replacement.dataset.pdfCrop = canvas.dataset.pdfCrop;
          replacement.setAttribute('aria-label', canvas.alt);
          canvas.replaceWith(replacement);
          observe(replacement);
        };
        if (canvas.complete && !canvas.naturalWidth) recover();
        else canvas.addEventListener('error', recover, {once:true});
        return;
      }
      const {crop: [, , width, height], width: pageWidth = 595, height: pageHeight = 842} =
        JSON.parse(decodeURIComponent(canvas.dataset.pdfCrop));
      canvas.height = Math.max(1, Math.round(canvas.width * pageHeight * height / (pageWidth * width)));
      canvas.dataset.ready = 'loading';
      if (observer) observer.observe(canvas);
      else {
        pending.add(canvas);
        drain();
      }
  }

  return {
    observe,
    disconnect() {
      observer?.disconnect();
      retentionObserver?.disconnect();
      pending.clear();
    }
  };
}
