import {chapterMatches, shuffle} from './core.js?v=15';
import {mountAccountLink} from './account-client.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const units = ['P1', 'P2', 'P3', 'P4', 'S1', 'M1'];
const math = {
  P1: ['纯数 1', 'WMA11'], P2: ['纯数 2', 'WMA12'], P3: ['纯数 3', 'WMA13'],
  P4: ['纯数 4', 'WMA14'],
  S1: ['统计 1', 'WST01'],
  M1: ['力学 1', 'WME01']
};
const syllabus = 'https://www.cambridgeinternational.org/Images/';
const subjects = {
  addmaths: ['附加数学', '0606', '662470-2025-2027-syllabus.pdf', '2025 年起 Paper 1 不允许使用计算器，Paper 2 可使用计算器。早年试卷请参照当年原卷说明。'],
  chemistry: ['化学', '0620', '697205-2026-2028-syllabus.pdf', '按学校报考的 Core 或 Extended 选卷，并以 2027 大纲核对内容。'],
  biology: ['生物', '0610', '697203-2026-2028-syllabus.pdf', '按学校报考的 Core 或 Extended 选卷，并以 2027 大纲核对内容。'],
  economics: ['经济', '0455', '718148-2027-2029-syllabus.pdf', '2027 年起两卷的时长和分值有变化。历年题适合练题，整卷计时请参照 2027 大纲。'],
  esl: ['英语第二语言', '0510', '721337-2027-2029-syllabus.pdf', '2024 年起 Paper 1 为新版阅读与写作。2019–2023 年的读写卷单独标出，供题型练习。']
};
const science = ['Core 选择题', 'Extended 选择题', 'Core 理论题', 'Extended 理论题', '实验操作', '替代实验'];
const labels = {1:'1 月',3:'2–3 月',6:'5–6 月',10:'10–11 月'};
const mathsLabels = {1:'1 月',6:'6 月',10:'10 月'};
const [from, to, paper, season] = ['from', 'to', 'paper', 'season'].map($);
const form = document.querySelector('.archive-controls');
const items = $('papers');
let entries = [];
const openedYears = new Set();
const originals = ['P1','P2','P3'];
const mode = ['saved','archive'].includes(params.get('view')) ? params.get('view') : 'practice';
const archive = mode === 'archive';
let practice = {}, saved = new Set(), done = new Set(), selections = new Set(), chapterTitles = [];
let record = mode === 'saved' ? 'saved' : 'all', query = '';
const batchSize = 8;
let orderedQuestions = [], sentinel;
const scopeControls = Array.from(form.querySelectorAll('[name="extra-scope"]'));
const scopeMode = () => scopeControls.find(control => control.checked).value;
function setScope(value) {
  scopeControls.find(control => control.value === value).checked = true;
}
const chapterList = $('extra-chapters');

function setChapters(topics) {
  $('chapter-filter').hidden = false;
  chapterTitles = Object.fromEntries(topics.map(([zh, title], index) => [index + 1, {zh, title}]));
  selections = new Set(topics.map((_, index) => index + 1));
  for (const [index, [name, english]] of topics.entries()) {
    const id = index + 1;
    const section = document.createElement('section');
    section.className = 'physics-section';
    const head = document.createElement('div');
    head.className = 'physics-chapter-head';
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = id;
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selections.add(id); else selections.delete(id);
      if (scopeMode() === 'all') setScope('targeted');
    });
    const title = document.createElement('span');
    title.textContent = `${id} · ${name}`;
    const translation = document.createElement('small');
    translation.className = 'chapter-english';
    translation.lang = 'en';
    translation.textContent = english;
    title.append(translation);
    label.append(checkbox, title);
    const only = document.createElement('button');
    only.type = 'button';
    only.className = 'text-button';
    only.textContent = '只看本章';
    only.onclick = () => {
      selections = new Set([id]);
      if (scopeMode() === 'all') setScope('targeted');
      form.dispatchEvent(new Event('change'));
    };
    head.append(label, only);
    section.append(head);
    chapterList.append(section);
  }
  for (const [id, all] of [['extra-all', true], ['extra-clear', false]]) {
    $(id).onclick = () => {
      selections = new Set(all ? topics.map((_, index) => index + 1) : []);
      if (scopeMode() === 'all') setScope('targeted');
      form.dispatchEvent(new Event('change'));
    };
  }
}

function updateChapterControls() {
  for (const checkbox of chapterList.querySelectorAll('input')) {
    checkbox.checked = selections.has(Number(checkbox.value));
  }
}

function matchesChapters(content, mode, selected) {
  if (mode === 'all') return true;
  if (mode === 'targeted' && content.scopeComplete !== true) return false;
  return chapterMatches({requiredChapters: content.topics}, selected, mode === 'cross');
}

function updateScopeHelp() {
  $('extra-scope-help').textContent = {
    all: '显示所有题目，包括尚未确认章节的题目。',
    targeted: '整道题的必需考点都须在勾选范围内。',
    cross: '至少涉及一个勾选章节，也可能用到其他章节。'
  }[scopeMode()];
}

function shufflePractice() {
  orderedQuestions = shuffle(orderedQuestions);
}

function indexPractice(key) {
  orderedQuestions = entries.flatMap(entry => {
    const stem = paperKey(key, entry);
    return (practice[stem] || []).map(content => ({
      entry, content, id: `${stem}-${content.n}`,
      search: [entry.year, labels[entry.month], 'Paper ' + entry.paper, 'Question ' + content.n,
        'Exercise ' + content.n, 'Q' + content.n, '第' + content.n + '题',
        ...(content.topics || []).flatMap(id => [chapterTitles[id]?.zh, chapterTitles[id]?.title])].join(' ').toLowerCase()
    }));
  });
  shufflePractice();
}

function switchRecord(value) {
  record = value;
  $('extra-record').value = value;
  const selected = value === 'saved' ? $('saved-tab') : $('subject-tab');
  for (const link of [$('subject-tab'), $('saved-tab')]) {
    link.classList.toggle('active', link === selected);
    link.removeAttribute('aria-current');
  }
  selected.setAttribute('aria-current', 'page');
  const url = new URL(location.href);
  if (value === 'saved') url.searchParams.set('view', 'saved');
  else url.searchParams.delete('view');
  history.replaceState(null, '', url);
  $('results-title').textContent = value === 'saved' ? '真题收藏' : '逐题练习';
  form.dispatchEvent(new Event('change'));
}

function addLink(target, href, label, external = false) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = label;
  if (external) { a.target = '_blank'; a.rel = 'noopener'; }
  target.append(a);
  return a;
}

function paperLabel(value, subject, year) {
  if (subject === 'addmaths') return year >= 2025 ? (value === '1' ? '非计算器卷' : '计算器卷') : '旧考季卷';
  if (subject === 'economics') return value === '1' ? '选择题' : '结构题';
  if (subject === 'esl') return year < 2024 ? (value === '1' ? '旧版读写 · Core' : '旧版读写 · Extended') : '新版读写';
  return science[Number(value) - 1];
}

function configure(subject, unit, records) {
  const isMath = Boolean(unit);
  const [title, code, official, note] = isMath
    ? [unit + ' · ' + math[unit][0], math[unit][1], '', (unit === 'P4' ? 'P4 档案从 2020 年 10 月开始，考试代码为 WMA14。' : '按 Pearson Edexcel IAL 独立单元考试代码收录。')]
    : subjects[subject];
  const href = isMath ? `extra-papers.html?unit=${unit}` : `extra-papers.html?subject=${subject}`;
  $('subject-title').textContent = title + '真题';
  $('subject-details').textContent = `${isMath ? 'Pearson Edexcel IAL' : 'Cambridge IGCSE'} · ${code} · 2019–2025 年 6 月`;
  const tabs = {
    'subject-tab': isMath ? `past.html?stage=${unit}` : href,
    'saved-tab': isMath ? `past.html?stage=${unit}&record=saved` : href + '&view=saved',
    'archive-tab': href + '&view=archive'
  };
  for (const [id, target] of Object.entries(tabs)) $(id).href = target;
  const selected = $(archive ? 'archive-tab' : mode === 'saved' ? 'saved-tab' : 'subject-tab');
  selected.classList.add('active');
  selected.setAttribute('aria-current','page');
  $('results-title').textContent = archive ? '题卷与评分标准' : mode === 'saved' ? '真题收藏' : '逐题练习';
  $('syllabus-note').hidden = false;
  $('syllabus-note').textContent = note;
  document.title = title + '真题 · Pure Practice';
  if (isMath) {
    $('archive-unit-control').hidden=false;
    const control=$('archive-unit');
    for(const value of units)control.add(new Option(value,value,value===unit,value===unit));
    control.addEventListener('change',()=>location.assign(`extra-papers.html?unit=${control.value}&view=archive`));
    addLink($('archive-sources'), 'https://qualifications.pearson.com/en/qualifications/edexcel-international-advanced-levels/mathematics-2018.html', 'Pearson IAL 数学大纲', true);
  } else {
    addLink($('archive-sources'), syllabus + official, 'Cambridge 2027 考试大纲', true);
    if (subject === 'economics') addLink($('archive-sources'), 'https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-economics-0455/past-papers/', 'Cambridge 真题与样卷', true);
  }
  $('paper-control').hidden = isMath;
  paper.add(new Option('全部卷别', ''));
  if (!isMath) {
    const groups = [...new Set(records.map(entry => subject === 'esl' && entry.year < 2024 ? 'old' + entry.paper[0] : entry.paper[0]))].sort();
    groups.forEach(group => {
      const component = group.at(-1);
      const description = subject === 'addmaths' ? '' : ' · ' + paperLabel(component, subject, group.startsWith('old') ? 2023 : 2025);
      paper.add(new Option(`Paper ${component}${description}`, group));
    });
  }
  for (let year = 2019; year <= 2025; year++) {
    from.add(new Option(String(year), year));
    to.add(new Option(String(year), year, year === 2025, year === 2025));
  }
  [...new Set(records.map(entry => entry.month))].sort((a,b) => a-b).forEach(month => {
    season.add(new Option((isMath ? mathsLabels : labels)[month], month));
  });
  return 'pure-extra-archive:' + (isMath ? unit : subject);
}

function paperKey(key, entry) {
  return `${key}-${entry.year}-${entry.month}-${entry.paper || 'base'}`;
}

function addCrops(container, files, label) {
  files.forEach(([name, width, height, sourcePage]) => {
    const preview=document.createElement('a');
    preview.href='assets/extra-practice/'+name+'?v=trim5';preview.target='_blank';preview.rel='noopener';preview.className='exam-image-link';
    const img = document.createElement('img');
    img.src = 'assets/extra-practice/' + name + '?v=trim5';
    img.width = width;
    img.height = height;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = `${label} · 原卷第 ${sourcePage} 页`;
    preview.append(img);container.append(preview);
  });
}

function questionCard({entry, content, id}, key) {
  const card = document.createElement('article');
  card.className = 'question-card past-card';
  const head = document.createElement('header');
  head.className = 'card-head';
  const title = document.createElement('div');
  title.className = 'card-meta';
  const number = document.createElement('span');
  number.className = 'q-number';
  number.textContent = `${key === 'esl' ? 'Exercise' : 'Question'} ${content.n}`;
  const source = document.createElement('span');
  source.className = 'q-id';
  source.textContent = `${entry.year} 年 · ${labels[entry.month]} · Paper ${entry.paper}`;
  title.append(number, source);
  const actions = document.createElement('div');
  actions.className = 'card-actions';
  for (const [state, storage, on, off, filter] of [
    [saved, 'saved', '已收藏', '收藏', ['saved']],
    [done, 'done', '已做', '未做', ['done', 'undone']]
  ]) {
    const button = document.createElement('button');
    button.className = 'small-action';
    const update = () => {
      button.textContent = state.has(id) ? on : off;
      button.setAttribute('aria-pressed', String(state.has(id)));
    };
    update();
    button.onclick = () => {
      if (state.has(id)) state.delete(id); else state.add(id);
      try { localStorage.setItem(`pure-extra-${storage}-v1`, JSON.stringify([...state])); } catch {}
      if (filter.includes(record)) form.dispatchEvent(new Event('change'));
      else update();
    };
    actions.append(button);
  }
  head.append(title, actions);
  const images = document.createElement('div');
  images.className = 'past-images';
  addCrops(images, content.q, '题目');
  const answer = document.createElement('section');
  answer.className = 'past-solution';
  answer.hidden = true;
  const footer = document.createElement('div');
  footer.className = 'card-footer';
  const toggle = document.createElement('button');
  toggle.className = 'answer-toggle';
  toggle.textContent = '查看官方答案';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.onclick = () => {
    answer.hidden = !answer.hidden;
    toggle.textContent = answer.hidden ? '查看官方答案' : '收起答案';
    toggle.setAttribute('aria-expanded', String(!answer.hidden));
    if (answer.hidden || answer.hasChildNodes()) return;
    if (content.topics?.length) {
      const heading = document.createElement('h3');
      heading.textContent = (content.scopeComplete ? '考点：' : '已识别的考点：') + content.topics.map(id => chapterTitles[id]?.zh).filter(Boolean).join('、');
      answer.append(heading);
    }
    const crops = document.createElement('div');
    crops.className = 'official-scheme-images';
    addCrops(crops, content.a, '官方评分标准');
    answer.append(crops);
    addLink(answer, (entry.downloadMs || entry.ms) + '#page=' + content.aPage, '查看完整评分标准', true);
  };
  footer.append(toggle);
  addLink(footer, (entry.downloadQp || entry.qp) + '#page=' + content.qPage, '查看完整版题目', true).className = 'text-button';
  card.append(head, images, footer, answer);
  return card;
}

function showQuestions(filtered, key) {
  const term = query.trim().toLowerCase(), scope = scopeMode(), selected = [...selections];
  const eligiblePapers = new Set(filtered);
  const rows = orderedQuestions.filter(({entry, content, id, search}) => {
    if (!eligiblePapers.has(entry) || !matchesChapters(content, scope, selected)) return false;
    if (record === 'saved' && !saved.has(id) || record === 'done' && !done.has(id) || record === 'undone' && done.has(id)) return false;
    return !term || search.includes(term);
  });
  $('paper-count').textContent = `${rows.length} 道题`;
  sentinel?.disconnect();
  items.replaceChildren();
  if (!rows.length) {
    items.textContent = record === 'saved' ? '当前筛选范围内暂无收藏。' : '当前筛选范围内暂无匹配题目。';
    return;
  }
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'secondary extra-more';
  more.textContent = '加载更多';
  let displayed = 0;
  const append = () => {
    const batch = rows.slice(displayed, displayed + batchSize);
    more.before(...batch.map(row => questionCard(row, key)));
    displayed += batch.length;
    if (displayed >= rows.length) {
      sentinel?.disconnect();
      more.remove();
    }
  };
  more.onclick = append;
  items.append(more);
  append();
  if (more.isConnected && 'IntersectionObserver' in window) {
    sentinel = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) append();
    }, {rootMargin: '240px'});
    sentinel.observe(more);
  }
}

function addPdf(target, url, label, localPath) {
  const source = localPath || url;
  const sameOrigin = new URL(source, location.href).origin === location.origin;
  addLink(target, source, '打开' + label, true);
  const download = addLink(target, source, '下载' + label + ' PDF', !sameOrigin);
  download.className = 'pdf-download';
  download.download = '';
  if (!sameOrigin) download.title = '来源 PDF 若在浏览器打开，请点击阅读器里的下载按钮';
}

function show(subject, unit, storageKey) {
  try {
    const values = [paper.value, from.value, to.value, season.value];
    if (archive) values.push(...(JSON.parse(sessionStorage.getItem(storageKey)) || []).slice(4));
    else values.push(scopeMode(), [...selections], query, 2);
    sessionStorage.setItem(storageKey, JSON.stringify(values));
  } catch {}
  const filtered = entries.filter(entry => {
    const group = subject === 'esl' && entry.year < 2024 ? 'old' + entry.paper[0] : entry.paper[0];
    return (!paper.value || group === paper.value) && entry.year >= +from.value && entry.year <= +to.value && (!season.value || entry.month === +season.value);
  });
  if (!archive) { updateChapterControls(); updateScopeHelp(); showQuestions(filtered,unit || subject); return; }
  $('paper-count').textContent = `${filtered.length} 套，均附评分标准`;
  const years = new Map();
  for (const entry of filtered) {
    if (!years.has(entry.year)) years.set(entry.year, []);
    years.get(entry.year).push(entry);
  }
  let first = true;
  const sections = [];
  for (const [year, records] of years) {
    const section = document.createElement('details');
    section.className = 'exam-year';
    section.open = openedYears.size ? openedYears.has(year) : first;
    first = false;
    section.addEventListener('toggle', () => {
      if (section.open) openedYears.add(year); else openedYears.delete(year);
    });
    const summary = document.createElement('summary');
    summary.textContent = `${year} 年`;
    const count = document.createElement('span');
    count.textContent = `${records.length} 套`;
    summary.append(count);
    section.append(summary);
    for (const entry of records) {
      const row = document.createElement('article');
      row.className = 'exam-row';
      const name = document.createElement('span');
      name.textContent = unit ? mathsLabels[entry.month] + (entry.paper ? ' · ' + entry.paper + ' 卷' : '') : `${labels[entry.month]} · Paper ${entry.paper}`;
      if (!unit) {
        const format = document.createElement('span');
        format.className = 'exam-format';
        format.textContent = paperLabel(entry.paper[0], subject, entry.year);
        name.append(format);
      }
      const links = document.createElement('div');
      addPdf(links, entry.qp, '题卷', entry.downloadQp);
      if (entry.insert) addLink(links, entry.insert, '阅读材料 / 附页', true);
      addPdf(links, entry.ms, '评分标准', entry.downloadMs);
      row.append(name, links);
      section.append(row);
    }
    sections.push(section);
  }
  items.replaceChildren(...sections);
  if (!filtered.length) items.textContent = '这个范围暂无已配对的试卷。';
}

async function load() {
  const requestedUnit = params.get('unit')?.toUpperCase();
  if (requestedUnit && !Object.hasOwn(math, requestedUnit)) throw Error('未知数学单元。');
  const subject = requestedUnit ? 'maths' : params.get('subject');
  if (!requestedUnit && !Object.hasOwn(subjects, subject)) throw Error('请从首页选择学科。');
  if (requestedUnit && !archive) {
    location.replace(`past.html?stage=${requestedUnit}${mode==='saved'?'&record=saved':''}`);
    return;
  }
  const key = requestedUnit || subject;
  const builtInArchive = originals.includes(requestedUnit);
  const json = async path => {
    const response = await fetch(path);
    if (!response.ok) throw Error('真题资料暂时无法加载，请刷新重试。');
    return response.json();
  };
  const archiveUrl = builtInArchive ? 'data/paper-archive.json?v=18' : 'data/extra-papers.json?v=2';
  const localFiles = (archive && !builtInArchive || subject === 'addmaths')
    ? json('data/extra-downloads.json?v=2').catch(() => ({})) : {};
  const [response, files, taxonomy, practiceData] = await Promise.all([
    fetch(archiveUrl), localFiles,
    archive ? null : json('data/extra-topics.json?v=3'),
    archive ? null : json(`data/extra-practice-${key}.json?v=6`)
  ]);
  if (!response.ok) throw Error('真题档案暂时无法加载，请刷新重试。');
  const catalog = await response.json();
  entries = originals.includes(requestedUnit) ? catalog.papers.filter(row=>row.stage===requestedUnit)
    .map(row=>({...row,paper:row.variant,qp:row.pdf,ms:row.markScheme})) : catalog[requestedUnit || subject];
  if (!Array.isArray(entries)) throw Error('真题档案不可用。');
  const storageKey = configure(subject, requestedUnit, entries);
  entries = entries.map(entry => ({...entry, ...files[paperKey(key, entry)]}));
  if (archive && !builtInArchive && entries.some(entry => !entry.downloadQp || !entry.downloadMs)) {
    $('syllabus-note').textContent += ' 外站 PDF 若在浏览器打开，可用 PDF 工具栏下载。';
  }
  let previousChapters = [];
  if (!archive) {
    setChapters(taxonomy[subject]);
    previousChapters = taxonomy.legacy[subject];
    if (subject === 'esl') $('extra-chapter-title').textContent = '读写题型';
    addLink($('archive-sources'), taxonomy.sources[subject], subject === 'esl' ? '题型来源' : '教材目录来源', true);
    practice = practiceData;
    indexPractice(key);
    try { saved = new Set(JSON.parse(localStorage.getItem('pure-extra-saved-v1')) || []); } catch {}
    try { done = new Set(JSON.parse(localStorage.getItem('pure-extra-done-v1')) || []); } catch {}
    $('record-control').hidden = false;
    $('extra-tools').hidden = false;
    $('extra-record').value = record;
  }
  try {
    const values = JSON.parse(sessionStorage.getItem(storageKey));
    if (!archive && Array.isArray(values)) {
      if (Array.isArray(values[5])) {
        const old = values[7] !== 2;
        if (!(old && values[4] === 'all')) {
          const ids = old ? values[5].flatMap(id => previousChapters[id] || []) : values[5];
          selections = new Set(ids.filter(id => Object.hasOwn(chapterTitles, id)));
          const mode = old && values[5].length === previousChapters.length ? 'all'
            : values[4] === true || values[4] === 'cross' ? 'cross'
            : values[4] === 'all' ? 'all' : 'targeted';
          setScope(mode);
        }
      }
      $('extra-search').value = query = values[6] || '';
    }
    [paper, from, to, season].forEach((control, index) => {
      if ([...control.options].some(option => option.value === values?.[index])) control.value = values[index];
    });
  } catch {}
  if (+from.value > +to.value) to.value = from.value;
  const render = () => show(subject, requestedUnit, storageKey);
  if (!archive) {
    for (const [id, value] of [['subject-tab', 'all'], ['saved-tab', 'saved']]) {
      $(id).addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        switchRecord(value);
      });
    }
    $('extra-record').onchange = event => switchRecord(event.target.value);
    $('extra-search').oninput = event => { query = event.target.value; render(); };
    $('extra-shuffle').onclick = () => {
      shufflePractice();
      render();
      $('results-title').scrollIntoView({block: 'nearest'});
    };
  }
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('change', event => {
    if (+from.value > +to.value) {
      if (event.target === from) to.value = from.value; else from.value = to.value;
    }
    render();
  });
  form.addEventListener('reset', () => {
    openedYears.clear();
    selections = new Set(Object.keys(chapterTitles).map(Number));
    query = '';
    setScope('all');
    if (!archive) shufflePractice();
    $('extra-search').value = '';
    requestAnimationFrame(() => archive ? render() : switchRecord('all'));
  });
  if (matchMedia('(max-width: 720px)').matches) $('extra-filter-panel').open=false;
  render();
}
mountAccountLink().catch(console.error);
load().catch(error => { $('paper-count').textContent = error.message; });
