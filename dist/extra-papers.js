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
let practice = {}, saved = new Set(), page = 0, selections = new Set(), chapterTitles=[];
const scope = () => form.querySelector('[name=scope]:checked').value;
const chapterList = $('extra-chapters');

function setChapters(topics) {
  $('chapter-filter').hidden = false;
  chapterList.hidden=false;
  chapterTitles=topics.map(([name])=>name);
  for (const [id, [name]] of topics.entries()) {
    const label = document.createElement('div');
    label.className = 'chapter-row';
    const only=document.createElement('button');
    only.type='button';only.className='chapter-pick';only.textContent=`${id+1} · ${name}`;
    only.onclick=()=>{
      selections=new Set([id]);
      updateChapterControls();
      form.querySelector('[name=scope][value=targeted]').checked=true;
      form.dispatchEvent(new Event('change'));
    };
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = id;
    input.addEventListener('change', () => {
      if(input.checked) selections.add(id); else selections.delete(id);
      if(scope()==='all')form.querySelector('[name=scope][value=targeted]').checked=true;
    });
    const checkLabel=document.createElement('label');
    checkLabel.className='chapter-add';
    input.setAttribute('aria-label','多选 · '+name);checkLabel.append(input);
    label.append(only,checkLabel);
    chapterList.append(label);
  }
  for(const [selector, all] of [['extra-all',true],['extra-clear',false]]){
    $(selector).onclick=()=>{
      selections=new Set(all?topics.map((_,id)=>id):[]);
      form.querySelector('[name=scope][value=targeted]').checked=true;
      updateChapterControls();
      form.dispatchEvent(new Event('change'));
    };
  }
}

function updateChapterControls(){
 for(const item of chapterList.querySelectorAll('.chapter-row')){
   const input=item.querySelector('input'),button=item.querySelector('button');
   input.checked=selections.has(Number(input.value));
   button.classList.toggle('selected',input.checked);
 }
}

function matchesChapters(content) {
  if (scope() === 'all') return true;
  const topics = content.topics || [];
  if (!topics.length || !selections.size) return false;
  return scope() === 'cross' ? topics.some(id => selections.has(id)) : topics.every(id => selections.has(id));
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
      paper.add(new Option(`Paper ${component} · ${paperLabel(component, subject, group.startsWith('old') ? 2023 : 2025)}`, group));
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
    preview.href='assets/extra-practice/'+name+'?v=trim3';preview.target='_blank';preview.rel='noopener';preview.className='exam-image-link';
    const img = document.createElement('img');
    img.src = 'assets/extra-practice/' + name + '?v=trim3';
    img.width = width;
    img.height = height;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = `${label} · 原卷第 ${sourcePage} 页`;
    preview.append(img);container.append(preview);
  });
}

function showQuestions(filtered, key) {
  const rows = filtered.flatMap(entry => {
    const stem = paperKey(key, entry);
    return (practice[stem] || []).map(content => ({entry, content, id: `${stem}-${content.n}`}));
  }).filter(row => matchesChapters(row.content) && (mode !== 'saved' || saved.has(row.id)));
  $('paper-count').textContent = `${rows.length} 道题`;
  page = Math.min(page, Math.max(0, Math.ceil(rows.length/5)-1));
  items.replaceChildren();
  for (const {entry, content, id} of rows.slice(page*5, page*5+5)) {
    const card = document.createElement('article');
    card.className = 'exam-question';
    const head = document.createElement('header');
    const title = document.createElement('h3');
    title.textContent = `${entry.year} 年 · ${labels[entry.month]} · ${entry.paper && !math[key] ? 'Paper '+entry.paper+' · ' : ''}${key==='esl'?'Exercise':'Question'} ${content.n}`;
    head.append(title);
    const star = document.createElement('button');
    star.className = 'secondary';
    function updateStar(){
      star.textContent = saved.has(id) ? '已收藏' : '收藏';
      star.setAttribute('aria-pressed',String(saved.has(id)));
    }
    updateStar();
    star.onclick = () => {
      if (saved.has(id)) saved.delete(id); else saved.add(id);
      try { localStorage.setItem('pure-extra-saved-v1',JSON.stringify([...saved])); } catch {}
      if(mode==='saved')showQuestions(filtered,key);else updateStar();
    };
    head.append(star);
    card.append(head);
    addCrops(card, content.q, '题目');
    const answer = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = '查看官方答案';
    answer.append(summary);
    answer.addEventListener('toggle', () => {
      if (!answer.open || answer.children.length > 1) return;
      if(content.topics?.length){
        const title=document.createElement('p');
        title.className='archive-hint';
        title.textContent='考点：'+content.topics.map(id=>chapterTitles[id]).filter(Boolean).join('、');
        answer.append(title);
      }
      addCrops(answer, content.a, '官方评分标准');
      addLink(answer, entry.ms + '#page=' + content.aPage, content.a.length ? '查看完整评分标准' : '打开完整评分标准核对本题', true);
    });
    card.append(answer);
    const links = document.createElement('div');
    links.className = 'exam-question-links';
    addLink(links, entry.qp + '#page=' + content.qPage, '查看原卷对应页', true);
    card.append(links);
    items.append(card);
  }
  if (!rows.length) items.textContent = mode === 'saved' ? '当前筛选范围内暂无收藏。' : '当前范围内没有匹配题目。可调整章节或切回全部题目。';
  if (rows.length > 5) {
    const nav = document.createElement('nav');
    nav.className = 'exam-question-pagination';
    for (const [label, step] of [['上一页',-1],['下一页',1]]) {
      const button = document.createElement('button');
      button.className = 'secondary';button.textContent = label;
      button.disabled = page + step < 0 || (page+step)*5 >= rows.length;
      button.onclick = () => {page+=step;showQuestions(filtered,key);document.querySelector('.archive-results').scrollIntoView();};
      nav.append(button);
    }
    items.append(nav);
  }
}

function addPdf(target, url, label) {
  if (new URL(url, location.href).origin === location.origin) {
    addLink(target, url, '打开'+label, true);
    addLink(target, url, '下载'+label+' PDF').download = '';
  } else {
    addLink(target, url, '打开'+label+' PDF', true);
  }
}

function show(subject, unit, storageKey) {
  try { sessionStorage.setItem(storageKey, JSON.stringify([paper.value, from.value, to.value, season.value,scope(),[...selections]])); } catch {}
  const filtered = entries.filter(entry => {
    const group = subject === 'esl' && entry.year < 2024 ? 'old' + entry.paper[0] : entry.paper[0];
    return (!paper.value || group === paper.value) && entry.year >= +from.value && entry.year <= +to.value && (!season.value || entry.month === +season.value);
  });
  if (!archive) { updateChapterControls(); showQuestions(filtered,unit || subject); return; }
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
      addPdf(links, entry.qp, '题卷');
      if (entry.insert) addLink(links, entry.insert, '阅读材料 / 附页', true);
      addPdf(links, entry.ms, '评分标准');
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
  const response = await fetch(originals.includes(requestedUnit) ? 'data/paper-archive.json?v=18' : 'data/extra-papers.json?v=1');
  if (!response.ok) throw Error('真题档案暂时无法加载，请刷新重试。');
  const catalog = await response.json();
  entries = originals.includes(requestedUnit) ? catalog.papers.filter(row=>row.stage===requestedUnit)
    .map(row=>({...row,paper:row.variant,qp:row.pdf,ms:row.markScheme})) : catalog[requestedUnit || subject];
  if (!Array.isArray(entries)) throw Error('真题档案不可用。');
  const storageKey = configure(subject, requestedUnit, entries);
  if (!archive) {
    const [response, taxonomy] = await Promise.all([
      fetch(`data/extra-practice-${requestedUnit || subject}.json?v=2`),
      fetch('data/extra-topics.json?v=1').then(r => r.json())
    ]);
    setChapters(taxonomy[requestedUnit || subject]);
    if (!response.ok) throw Error('逐题资料正在准备，可先打开「整卷」。');
    practice = await response.json();
    try { saved = new Set(JSON.parse(localStorage.getItem('pure-extra-saved-v1')) || []); } catch {}
    const coverage = Object.keys(practice).length;
    $('syllabus-note').textContent += ` 逐题已收录 ${coverage} / ${entries.length} 套。章节按原题内容自动归类，未归类题目可在「全部题目」中练习。`;
  } else if (!originals.includes(requestedUnit)) {
    $('syllabus-note').textContent += ' 打开来源 PDF 后，可用浏览器的「下载」保存到手机，再用微信分享。';
  }
  try {
    const values = JSON.parse(sessionStorage.getItem(storageKey));
    if(!archive && Array.isArray(values)){
      for(const radio of form.querySelectorAll('[name=scope]'))if(radio.value===values[4])radio.checked=true;
      selections=new Set(Array.isArray(values[5])?values[5]:[]);
      for(const checkbox of chapterList.querySelectorAll('input'))checkbox.checked=selections.has(Number(checkbox.value));
    }
    [paper, from, to, season].forEach((control, index) => {
      if ([...control.options].some(option => option.value === values?.[index])) control.value = values[index];
    });
  } catch {}
  if (+from.value > +to.value) to.value = from.value;
  const render = () => show(subject, requestedUnit, storageKey);
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('change', event => {
    if (+from.value > +to.value) {
      if (event.target === from) to.value = from.value; else from.value = to.value;
    }
    page=0;render();
  });
  form.addEventListener('reset', () => { openedYears.clear(); selections.clear(); page=0; requestAnimationFrame(render); });
  if (matchMedia('(max-width: 720px)').matches) $('extra-filter-panel').open=false;
  render();
}
mountAccountLink().catch(console.error);
load().catch(error => { $('paper-count').textContent = error.message; });
