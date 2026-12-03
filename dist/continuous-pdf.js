let pdfModule;
const workers = new Map();

export function loadPdfJs() {
  pdfModule ??= import('./assets/pdfjs/pdf.mjs').then(module => {
    module.GlobalWorkerOptions.workerSrc = new URL('./assets/pdfjs/pdf.worker.mjs', import.meta.url).href;
    return module;
  }).catch(error => {
    pdfModule = null;
    throw error;
  });
  return pdfModule;
}

export function warmPdfControls(root) {
  const warm = event => {
    if (event.target.closest?.('button[data-doc]')) {
      loadPdfJs().then(pdfjs => getPdfWorker(pdfjs, 'reader').promise).catch(() => {});
    }
  };
  for (const event of ['pointerover', 'pointerdown', 'focusin']) {
    root.addEventListener(event, warm, {passive: true});
  }
}

function getPdfWorker(pdfjs, channel) {
  let worker = workers.get(channel);
  if (!worker || worker.destroyed) {
    worker = new pdfjs.PDFWorker();
    workers.set(channel, worker);
    worker.promise.catch(() => {
      if (workers.get(channel) === worker) workers.delete(channel);
    });
  }
  return worker;
}

export function openPdfDocument(pdfjs, url, channel = 'reader') {
  const options = {url, worker: getPdfWorker(pdfjs, channel), isEvalSupported: false};
  if (new URL(url, location.href).origin === location.origin) {
    Object.assign(options, {disableAutoFetch: true, disableStream: true, rangeChunkSize: 65536});
  }
  return pdfjs.getDocument(options);
}

export class ContinuousPdfViewer {
  constructor({container, pagesRoot = container, pageLabel, onPage, error, maxWidth = 1100}) {
    Object.assign(this, {container, pagesRoot, pageLabel, onPage, error, maxWidth});
    this.pdf = null;
    this.zoom = 1;
    this.current = 1;
    this.sections = [];
    this.pending = new Set();
    this.rendering = new Map();
    this.onScroll = () => {
      clearTimeout(this.scrollTimer);
      this.scrollTimer = setTimeout(() => this.track(), 65);
    };
    container.addEventListener('scroll', this.onScroll, {passive: true});
  }

  async open(pdf, {page = 1, zoom = 1} = {}) {
    this.destroyDocument();
    this.pdf = pdf;
    this.zoom = zoom;
    this.current = Math.max(1, Math.min(pdf.numPages, page));
    const first = await pdf.getPage(this.current);
    if (this.pdf !== pdf) return;
    const viewport = first.getViewport({scale: 1});
    this.ratio = viewport.width / viewport.height;
    const fragment = document.createDocumentFragment();
    this.sections = Array.from({length: pdf.numPages}, (_, index) => {
      const section = document.createElement('section');
      section.className = 'continuous-pdf-page';
      section.dataset.page = String(index + 1);
      section.setAttribute('aria-label', `第 ${index + 1} 页`);
      const badge = document.createElement('span');
      badge.className = 'continuous-page-number';
      badge.textContent = String(index + 1);
      const canvas = document.createElement('canvas');
      canvas.hidden = true;
      section.append(canvas, badge);
      fragment.append(section);
      return section;
    });
    this.pagesRoot.append(fragment);
    this.layout();
    this.go(this.current, false);
    this.observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const section = entry.target;
        section.dataset.visible = String(entry.isIntersecting);
        if (entry.isIntersecting) this.pending.add(section);
        else this.release(section);
      }
      this.drain();
    }, {root: this.container, rootMargin: '220px 0px'});
    this.sections.forEach(section => this.observer.observe(section));
  }

  width() {
    return Math.max(180, Math.min(this.maxWidth, this.container.clientWidth - 28)) * this.zoom;
  }

  layout() {
    const width = this.width();
    for (const section of this.sections) {
      section.style.width = width + 'px';
      section.style.height = width / this.ratio + 'px';
    }
  }

  drain() {
    if (!this.pdf || this.rendering.size >= 2) return;
    const tasks = [...this.pending].sort((a, b) => Math.abs(+a.dataset.page - this.current) - Math.abs(+b.dataset.page - this.current));
    for (const section of tasks) {
      if (this.rendering.size >= 2) break;
      const number = +section.dataset.page;
      if (this.rendering.has(number)) continue;
      this.pending.delete(section);
      const width = this.width();
      if (section.dataset.visible === 'false' || section.dataset.renderWidth === String(width)) continue;
      const job = {task: null};
      this.rendering.set(number, job);
      this.render(section, this.pdf, width, job);
    }
  }

  async render(section, pdf, width, job) {
    const number = +section.dataset.page;
    try {
      const page = await pdf.getPage(number);
      if (this.pdf !== pdf || section.dataset.visible === 'false') return;
      const natural = page.getViewport({scale: 1});
      const viewport = page.getViewport({scale: width / natural.width});
      const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(16000000 / (viewport.width * viewport.height)));
      const canvas = section.querySelector('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
      canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
      canvas.style.width = viewport.width + 'px';
      canvas.style.height = viewport.height + 'px';
      section.style.height = viewport.height + 'px';
      job.task = page.render({canvasContext: canvas.getContext('2d'), viewport, transform: dpr === 1 ? null : [dpr, 0, 0, dpr, 0, 0]});
      await job.task.promise;
      section.dataset.renderWidth = String(width);
      canvas.hidden = false;
    } catch (error) {
      if (this.pdf === pdf && error?.name !== 'RenderingCancelledException') {
        section.classList.add('render-error');
        this.error?.(error);
      }
    } finally {
      if (this.rendering.get(number) === job) {
        this.rendering.delete(number);
        if (section.dataset.visible === 'false') this.release(section);
        this.drain();
      }
    }
  }

  release(section) {
    this.pending.delete(section);
    const job = this.rendering.get(+section.dataset.page);
    if (job) {
      job.task?.cancel();
      return;
    }
    const canvas = section.querySelector('canvas');
    canvas.hidden = true;
    canvas.width = canvas.height = 1;
    delete section.dataset.renderWidth;
  }

  track() {
    if (!this.sections.length) return;
    const top = this.container.getBoundingClientRect().top + 12;
    let left = 0, right = this.sections.length - 1;
    while (left < right) {
      const middle = Math.floor((left + right) / 2);
      if (this.sections[middle].getBoundingClientRect().bottom <= top) left = middle + 1;
      else right = middle;
    }
    const next = left + 1;
    if (next !== this.current) {
      this.current = next;
      this.updateLabel();
      this.onPage?.(next);
    }
  }

  updateLabel() {
    if (this.pageLabel && this.pdf) this.pageLabel.textContent = `${this.current} / ${this.pdf.numPages}`;
  }

  go(number, smooth = false) {
    if (!this.pdf) return;
    clearTimeout(this.scrollTimer);
    this.current = Math.max(1, Math.min(this.pdf.numPages, number));
    const section = this.sections[this.current - 1];
    section?.scrollIntoView({block: 'start', behavior: smooth ? 'smooth' : 'instant'});
    if (section) {
      section.dataset.visible = 'true';
      this.pending.add(section);
      this.drain();
    }
    this.updateLabel();
    this.onPage?.(this.current);
  }

  setZoom(value) {
    this.zoom = value;
    this.resize();
  }

  resize() {
    if (!this.pdf) return;
    this.layout();
    for (const section of this.sections) {
      if (section.dataset.visible !== 'true') continue;
      this.rendering.get(+section.dataset.page)?.task?.cancel();
      this.pending.add(section);
    }
    this.go(this.current, false);
  }

  destroyDocument() {
    this.observer?.disconnect();
    this.observer = null;
    clearTimeout(this.scrollTimer);
    for (const job of this.rendering.values()) job.task?.cancel();
    this.pending.clear();
    this.rendering.clear();
    this.sections = [];
    this.pagesRoot.replaceChildren();
    this.pdf = null;
  }

  destroy() {
    this.destroyDocument();
    this.container.removeEventListener('scroll', this.onScroll);
  }
}
