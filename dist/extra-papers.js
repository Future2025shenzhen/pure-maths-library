import {mountResume} from './practice-records.js?v=1';
import {rangeBar} from './practice-range.js?v=1';
let quickRange;
import {offerSpeedQuiz} from './mcq.js?v=5';
import {validAnswer} from './mcq-session.js?v=3';
import {yearPicker} from './year-picker.js?v=2';
let picker;
import {igcseArchive} from './igcse-archive.js?v=1';
import {chapterMatches, shuffle} from './core.js?v=15';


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
const advancedSubjects = {
  'cambridge-maths': {
    provider: 'Cambridge International AS & A Level',
    source: 'https://www.cambridgeinternational.org/Images/697427-2026-2027-syllabus.pdf'
  },
  'edexcel-further': {
    provider: 'Pearson Edexcel IAL',
    source: 'https://qualifications.pearson.com/content/dam/pdf/International%20Advanced%20Level/Mathematics/2018/Specification-and-Sample-Assessment/international-a-level-maths-spec.pdf'
  }
};
const schoolSubjects = {
  physics: {title: '物理', code: '0625', bank: 'physics-bank.html',
    descriptions: {2:'选择题',4:'理论题',6:'替代实验'}},
  cs: {title: '计算机科学', code: '0478', bank: 'cs-bank.html',
    descriptions: {1:'计算机系统',2:'算法、编程与逻辑'}}
};
const subjects = {
  'cambridge-maths': ['剑桥 A Level 数学', '9709', '', '2019 年的 Paper 5–7 按当年卷别单列。'],
  'edexcel-further': ['爱德思 A Level 进阶数学', 'YFM01', '', '按 FP1–FP3 和 IAL 选修单元筛选。'],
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
let entries = [], supplementaryMaterials = [];
const openedYears = new Set();
const originals = ['P1','P2','P3'];
// Whole papers only. Independent solutions never enter the official MS or
// question practice pipelines. A verified pair supersedes the same sitting.
const provisionalPapers = {
  P1: [
    {year: 2026, month: 10, paper: '', code: 'WMA11/01',
      qp: 'https://eliteigcse.com/downloads/IAL/WMA11/Papers/WMA11_2026_Oct_QP.pdf?v=20261212',
      worked: 'https://eliteigcse.com/downloads/IAL/WMA11/Papers/WMA11_2026_Oct_Solutions.pdf?v=20261215edition2'},
    {year: 2026, month: 10, paper: 'A', code: 'WMA11/01A',
      qp: 'https://eliteigcse.com/downloads/IAL/WMA11/Papers/WMA11_2026_OctA_QP.pdf',
      worked: 'https://eliteigcse.com/downloads/IAL/WMA11/Papers/WMA11_2026_OctA_Solutions.pdf?v=20261215edition2'}
  ],
  P2: [
    {year: 2026, month: 10, paper: '', code: 'WMA12/01',
      qp: 'https://eliteigcse.com/downloads/IAL/WMA12/Papers/WMA12_2026_Oct_QP.pdf',
      worked: 'https://eliteigcse.com/downloads/IAL/WMA12/Papers/WMA12_2026_Oct_Solutions.pdf?v=20261215edition2'},
    {year: 2026, month: 10, paper: 'A', code: 'WMA12/01A',
      qp: 'https://eliteigcse.com/downloads/IAL/WMA12/Papers/WMA12_2026_OctA_QP.pdf',
      worked: 'https://eliteigcse.com/downloads/IAL/WMA12/Papers/WMA12_2026_OctA_Solutions.pdf?v=20261215edition2'}
  ],
  P3: [
    {year: 2026, month: 10, paper: '', code: 'WMA13/01',
      qp: 'https://eliteigcse.com/downloads/IAL/WMA13/Papers/WMA13_2026_Oct_QP.pdf',
      worked: 'https://eliteigcse.com/downloads/IAL/WMA13/Papers/WMA13_2026_Oct_Solutions.pdf?v=books2027'},
    {year: 2026, month: 10, paper: 'A', code: 'WMA13/01A',
      qp: 'https://eliteigcse.com/downloads/IAL/WMA13/Papers/WMA13_2026_OctA_QP.pdf',
      worked: 'https://eliteigcse.com/downloads/IAL/WMA13/Papers/WMA13_2026_OctA_Solutions.pdf?v=20261215edition2'}
  ]
};
const mode = ['saved','archive'].includes(params.get('view')) ? params.get('view') : 'practice';
const archive = mode === 'archive';
let practice = {}, saved = new Set(), done = new Set(), selections = new Set(), chapterTitles = [];
let chapterGroups = {};
let record = mode === 'saved' ? 'saved' : 'all', query = '';
const batchSize = 8;
let orderedQuestions = [], sentinel;
const scopeControls = Array.from(form.querySelectorAll('[name="extra-scope"]'));
const scopeMode = () => scopeControls.find(control => control.checked).value;
function setScope(value) {
  scopeControls.find(control => control.value === value).checked = true;
}
const chapterList = $('extra-chapters');

function setChapters(topics, ids = topics.map((_, index) => index + 1)) {
  $('chapter-filter').hidden = false;
  chapterTitles = Object.fromEntries(topics.map(([zh, title], index) => [ids[index], {zh, title}]));
  selections = new Set(ids);
  if(!Object.keys(chapterGroups).length && topics.length>1 && params.get('subject')!=='esl'){
    const range=document.createElement('div');
    $('chapter-filter').querySelector('.past-scope-modes').before(range);
    quickRange=rangeBar(range,topics.map(([name],i)=>({name,ids:[ids[i]]})),set=>{
      selections=set;
      if(scopeMode()==='all')setScope('targeted');
      form.dispatchEvent(new Event('change'));
    },{compact:true});
  }
  for (const [index, [name, english]] of topics.entries()) {
    const id = ids[index];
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
    title.textContent = `${index + 1} · ${name}`;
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
      selections = new Set(all ? [...chapterList.querySelectorAll('.physics-section:not([hidden]) input')]
        .map(checkbox => Number(checkbox.value)) : []);
      if (scopeMode() === 'all') setScope('targeted');
      form.dispatchEvent(new Event('change'));
    };
  }
}

function updateChapterControls() {
  quickRange?.sync(scopeMode()==='all'?null:selections);
  const group = {old5: '5旧', old6: '5', old7: '6'}[paper.value] || paper.value;
  for (const section of chapterList.children) {
    const checkbox = section.querySelector('input');
    const id = Number(checkbox.value);
    checkbox.checked = selections.has(id);
    section.hidden = Boolean(group && chapterGroups[id] && !chapterGroups[id].includes(group));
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
    return (practice[stem] || []).map(content => ({entry, content, id: `${stem}-${content.n}`}));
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

function paperGroup(entry, subject) {
  if (subject === 'edexcel-further') return entry.paper.replace(/[AR]$/, '');
  if ((subject === 'esl' && entry.year < 2024) ||
      (subject === 'cambridge-maths' && entry.year === 2019 && '567'.includes(entry.paper[0]))) {
    return 'old' + entry.paper[0];
  }
  return entry.paper[0];
}

function paperName(value, subject) {
  return subject === 'edexcel-further' ? value : 'Paper ' + value;
}

function paperLabel(value, subject, year) {
  if (Object.hasOwn(schoolSubjects, subject)) return schoolSubjects[subject].descriptions[value];
  if (subject === 'cambridge-maths') {
    if (year === 2019 && '567'.includes(value)) return {5:'力学 2 · 旧考纲',6:'概率与统计 1 · 旧卷号',7:'概率与统计 2 · 旧卷号'}[value];
    return ['纯数 1','纯数 2','纯数 3','力学','概率与统计 1','概率与统计 2'][Number(value) - 1];
  }
  if (subject === 'edexcel-further') {
    const unit = value.replace(/[AR]$/, '');
    return {FP:'进阶纯数', M:'力学', S:'统计', D:'决策数学'}[unit.slice(0,-1)] + ' ' + unit.at(-1);
  }
  if (subject === 'addmaths') return year >= 2025 ? (value === '1' ? '非计算器卷' : '计算器卷') : '旧考季卷';
  if (subject === 'economics') return value === '1' ? '选择题' : '结构题';
  if (subject === 'esl') return year < 2024 ? (value === '1' ? '旧版读写 · Core' : '旧版读写 · Extended') : '新版读写';
  return science[Number(value) - 1];
}

function configureNavigation(subject, unit) {
  const isMath = Boolean(unit);
  const school = schoolSubjects[subject];
  const href = isMath ? `extra-papers.html?unit=${unit}` : `extra-papers.html?subject=${subject}`;
  const tabs = {
    'subject-tab': isMath ? `past.html?stage=${unit}` : school?.bank || href,
    'saved-tab': isMath ? `past.html?stage=${unit}&record=saved` : school ? school.bank + '?record=saved' : href + '&view=saved',
    'archive-tab': href + '&view=archive'
  };
  for (const [id, target] of Object.entries(tabs)) $(id).href = target;
  if (isMath) {
    $('analysis-tab').hidden = false;
    $('analysis-tab').href = `analysis.html?unit=${unit}`;
    $('books-tab').hidden = false;
    $('books-tab').href = `books.html?unit=${unit}`;
  }
  const selected = $(archive ? 'archive-tab' : mode === 'saved' ? 'saved-tab' : 'subject-tab');
  selected.classList.add('active');
  selected.setAttribute('aria-current','page');
}

function configure(subject, unit, records) {
  const isMath = Boolean(unit);
  const school = schoolSubjects[subject];
  const [title, code, official, note] = isMath
    ? [unit + ' · ' + math[unit][0], math[unit][1], '', (unit === 'P4' ? 'P4 档案从 2020 年 10 月开始，考试代码为 WMA14。' : '按 Pearson Edexcel IAL 独立单元考试代码收录。')]
    : school ? [school.title, school.code, '', ''] : subjects[subject];
  $('subject-title').textContent = archive ? unit ? unit + ' 整卷' : title + '整卷' : title + '真题';
  const advanced = advancedSubjects[subject];
  const years = [...new Set(records.map(entry => entry.year))].sort((a, b) => a - b);
  const latest = records.reduce((last, entry) =>
    !last || entry.year*12+entry.month > last.year*12+last.month ? entry : last, null);
  const range = latest ? `${years[0]}–${latest.year} 年 ${latest.month} 月`
    : '';
  $('subject-details').textContent = `${isMath ? 'Pearson Edexcel IAL' : advanced?.provider || 'Cambridge IGCSE'} · ${code} · ${range}`;
  $('results-title').textContent = archive ? '题卷与评分标准' : mode === 'saved' ? '真题收藏' : '逐题练习';
  $('syllabus-note').hidden = !note;
  $('syllabus-note').textContent = note;
  if (archive && unit) $('subject-details').textContent = 'Edexcel IAL · ' + math[unit][0] + ' · ' + code;
  document.title = $('subject-title').textContent + ' · Pure Practice';
  if (isMath) {
    $('archive-unit-control').hidden=false;
    const control=$('archive-unit');
    for(const value of units)control.add(new Option(value,value,value===unit,value===unit));
    control.addEventListener('change',()=>location.assign(`extra-papers.html?unit=${control.value}&view=archive`));
    addLink($('archive-sources'), 'https://qualifications.pearson.com/en/qualifications/edexcel-international-advanced-levels/mathematics-2018.html', 'Pearson IAL 数学大纲', true);
  } else if (school) {
    addLink($('archive-sources'), `igcse-audit.html?subject=${subject}`, '原卷核验报告');
  } else if (advanced) {
    addLink($('archive-sources'), advanced.source, '官方考试大纲', true);
  } else {
    addLink($('archive-sources'), syllabus + official, 'Cambridge 2027 考试大纲', true);
    if (subject === 'economics') addLink($('archive-sources'), 'https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-economics-0455/past-papers/', 'Cambridge 真题与样卷', true);
  }
  $('paper-control').hidden = isMath;
  paper.add(new Option('全部卷别', ''));
  if (!isMath) {
    const groups = [...new Set(records.map(entry => paperGroup(entry, subject)))].sort();
    groups.forEach(group => {
      const old = group.startsWith('old');
      const component = old ? group.at(-1) : group;
      const description = subject === 'addmaths' ? '' : ' · ' + paperLabel(component, subject, old ? 2019 : 2025);
      paper.add(new Option(paperName(component, subject) + description, group));
    });
  }
  const availableYears = years;
  for (const year of availableYears) {
    from.add(new Option(String(year), year));
    const last = year === availableYears.at(-1);
    to.add(new Option(String(year), year, last, last));
  }
  [...new Set(records.map(entry => entry.month))].sort((a,b) => a-b).forEach(month => {
    season.add(new Option((isMath || subject === 'edexcel-further' ? mathsLabels : labels)[month], month));
  });
  return (archive ? 'pure-whole-paper-filters:' : 'pure-extra-archive:') + (isMath ? unit : subject);
}

function paperKey(key, entry) {
  return `${key}-${entry.year}-${entry.month}-${entry.paper || 'base'}`;
}

function addCrops(container, files, label) {
  files.forEach(([name, width, height, sourcePage]) => {
    const preview=document.createElement('a');
    preview.href='assets/extra-practice/'+name+'?v=clear1&rev=2';preview.target='_blank';preview.rel='noopener';preview.className='exam-image-link';
    const img = document.createElement('img');
    img.src = 'assets/extra-practice/' + name + '?v=clear1&rev=2';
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
  source.textContent = `${entry.year} 年 · ${(key === 'edexcel-further' ? mathsLabels : labels)[entry.month]} · ${paperName(entry.paper, key)}`;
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

function offerQuiz(rows, key) {
  if (!['biology','chemistry','economics'].includes(key)) return;
  const isEligible = ({entry,content}) =>
    (key === 'economics' ? entry.paper.startsWith('1') : /^[12]/.test(entry.paper)) &&
    validAnswer(content.answer) && content.q?.length;
  const start = $('mcq-start');
  const project=({entry,content,id}) => ({
      qp:entry.downloadQp||entry.qp,ms:entry.downloadMs||entry.ms,qPage:content.qPage,aPage:content.aPage,scheme:content.a,
      topics:(content.topics||[]).map(String), complete:content.scopeComplete===true, id, answer: content.answer, pages: content.q, paper: entry.paper,
      label: `${entry.year} 年 · ${labels[entry.month]} · Paper ${entry.paper} · Question ${content.n}`
    });
  const eligible=rows.filter(isEligible);
  const available=eligible.some(({entry})=>!paper.value||entry.paper[0]===paper.value);
  offerSpeedQuiz(start,key,available,()=>({
    destination:record==='saved'?'真题收藏':subjects[key][0]+'题库',
    catalogue:()=>orderedQuestions.filter(isEligible).map(project),
    initialPaper: paper.value,
    chapters: Object.entries(chapterTitles).map(([id,t])=>({name:id+' · '+t.zh, ids:[id]})),
    initialChapters: scopeMode()==='all' ? null : [...selections].map(String),
    cross: scopeMode()==='cross',
    tiers: key !== 'economics',
    pool:eligible.map(project),
    renderQuestion(target, question) {
      addCrops(target, question.pages, question.label);
    },
    renderScheme(target, question) {
      addCrops(target,question.scheme,'官方评分标准');
    },
    save(updates) {
      for (const [name, set] of [['saved',saved], ['done',done]]) {
        if (!updates[name].length) continue;
        for (const id of updates[name]) set.add(id);
        localStorage.setItem(`pure-extra-${name}-v1`, JSON.stringify([...set]));
      }
    },
    refresh: () => form.dispatchEvent(new Event('change'))
  }));
}

function showQuestions(filtered, key) {
  const term = query.trim().toLowerCase(), scope = scopeMode(), selected = [...selections];
  const eligiblePapers = new Set(filtered);
  const candidates = orderedQuestions.filter(item => {
    const {entry, content, id} = item;
    if (!eligiblePapers.has(entry)) return false;
    if (record === 'saved' && !saved.has(id) || record === 'done' && !done.has(id) || record === 'undone' && done.has(id)) return false;
    if (!term) return true;
    item.search ??= [entry.year, labels[entry.month], paperName(entry.paper, key), 'Question ' + content.n,
      'Exercise ' + content.n, 'Q' + content.n, '第' + content.n + '题',
      ...(content.topics || []).flatMap(id => [chapterTitles[id]?.zh, chapterTitles[id]?.title])].join(' ').toLowerCase();
    return item.search.includes(term);
  });
  // The sidebar supplies the initial paper. Keep other matching papers
  // available in the quiz without changing the list underneath it.
  offerQuiz(candidates, key);
  const matches=candidates.filter(({content})=>matchesChapters(content, scope, selected));
  const rows = paper.value ? matches.filter(({entry}) => paperGroup(entry, key) === paper.value) : matches;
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
    if(!displayed){
      const first=items.querySelector('.past-images img');
      if(first){first.fetchPriority='high';first.loading='eager';}
    }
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

// Shared actions use the original paper URLs and the existing archive filter state.
function element(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
}

function archiveSheet(title, done = '完成') {
  const sheet = element('dialog','pa-sheet');
  const head = element('header');
  const label = element('h2', '', title);
  const close = element('button','',done);
  close.onclick = () => sheet.close();
  head.append(label,close);
  sheet.append(head);
  sheet.setAttribute('aria-label',title);
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return;
    const rect = sheet.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right ||
        e.clientY < rect.top || e.clientY > rect.bottom) sheet.close();
  });
  document.body.append(sheet);
  return sheet;
}

function setupArchive(unit) {
  const main = items.parentElement;
  const heading = $('subject-title').parentElement;
  const reset = form.querySelector('[type=reset]');
  const meta = element('div');
  meta.append($('subject-title'), $('subject-details'));
  heading.className = 'pa-title';
  heading.append(meta);
  main.className = 'pa-library';
  heading.after(form);
  form.className = 'pa-tools';
  form.querySelector('h2').hidden = true;
  $('archive-unit-control').hidden = true;
  $('results-title').hidden = true;
  if (unit) {
    const tabs = element('div','pp-tabs');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label','切换数学单元');
    for (const name of units) {
      const link = addLink(tabs, 'extra-papers.html?unit=' + name + '&view=archive', name);
      link.dataset.tab = name;
      if (unit === name) link.setAttribute('aria-current','page');
    }
    heading.append(tabs);
    const start = () => {
      const fit = window.ppUI?.segmented(tabs, units.indexOf(unit), (i, link) => {
        if (i !== units.indexOf(unit)) location.assign(link.href);
      });
      if (fit) window.addEventListener('pageshow', () => fit(units.indexOf(unit),false));
    };
    if (window.ppUI) start();
    else document.addEventListener('DOMContentLoaded', start, {once:true});
  }
  const summary = element('button','pa-choice','全部年份');
  summary.id = 'pa-years';
  summary.setAttribute('aria-haspopup','dialog');
  const sheet = archiveSheet('选择年份');
  sheet.append(from.parentElement,to.parentElement);
  form.prepend(summary);
  summary.onclick = () => sheet.showModal();
  for (const [select, label] of [[season,'考季'],[paper,'卷别']]) {
    const wrap = select.parentElement;
    wrap.className = 'pa-choice';
    wrap.replaceChildren(element('span'),select);
    select.setAttribute('aria-label',label);
  }
  reset.className = 'pa-clear';
  reset.textContent = '重置';
  form.append($('paper-count'));
  const footer = $('archive-sources');
  if (unit) items.after(main.querySelector('ial-guide'));
  footer.before($('syllabus-note'));
}

function archiveCount(filtered) {
  const chosen = picker.years;
  const summary = $('pa-years');
  summary.textContent = !chosen.length ? '全部年份' : chosen.length === 1 ? chosen[0] + ' 年' : chosen.length + ' 个年份';
  summary.classList.toggle('pa-on',!!chosen.length);
  for (const control of [season,paper]) {
    control.previousElementSibling.textContent = control.selectedOptions[0]?.textContent || '';
    control.parentElement.classList.toggle('pa-on',!!control.value);
  }
  form.querySelector('[type=reset]').hidden = !(chosen.length || season.value || paper.value);
  $('paper-count').textContent = '共 ' + filtered.length + ' 套';
}

function archiveActions(entry, unit, subject, description) {
  const actions = element('div','pa-actions');
  const files = [];
  function pdf(url, name) {
    if (!url) return;
    addLink(actions, url, name, true);
    files.push([url, '下载' + name + ' PDF']);
  }
  pdf(entry.downloadQp || entry.qp,'试卷');
  pdf(entry.downloadMs || entry.ms,'评分标准');
  pdf(entry.worked,'第三方解答');
  if (entry.printPdf) files.unshift([entry.printPdf,'下载省纸版 PDF']);
  if (unit && !entry.worked) addLink(actions, 'analysis.html?paper=' + paperKey(unit,entry), '录入成绩');
  if (Object.hasOwn(schoolSubjects,subject) && entry.qp && entry.ms) {
    const id = [entry.year, {3:'m',6:'s',10:'w'}[entry.month], entry.paper].join('-');
    addLink(actions, 'answer.html?subject=' + subject + '&paper=' + id + '&from=archive', '整卷作答');
  }
  if (entry.qp) {
    actions.firstElementChild.className = 'pa-open';
    const open = actions.firstElementChild;
    open.textContent = '打开试卷';
    if (entry.printPdf) {
      open.dataset.original = open.href;
      open.href = entry.printPdf;
      open.title = '打开省纸版';
    }
  }
  const download = element('button','pa-download');
  download.setAttribute('aria-label','下载 ' + description);
  download.title = '下载';
  download.setAttribute('aria-haspopup','dialog');
  download.textContent = '下载';
  const icon = element('span');
  icon.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>';
  download.onclick = () => {
    const panel = archiveSheet(description,'关闭');
    panel.onclose = () => panel.remove();
    let remote = false;
    for (const [path, label] of files) {
      const external = new URL(path,location.href).origin !== location.origin;
      const a = addLink(panel,path,label,external);
      a.download = '';
      a.append(icon.firstElementChild.cloneNode(true));
      remote ||= external;
    }
    if (entry.worked) panel.append(element('p','','解答由 Elite Mathematics 提供，仅供参考。'));
    if (entry.printPdf) panel.append(element('p','','省纸版保留画图页和需要较多书写空间的答题页。'));
    if (remote) panel.append(element('p','','若外站文件在新窗口打开，请用 PDF 工具栏下载。'));
    const entryLink = actions.querySelector('a[hidden][href*="analysis.html?paper="]');
    if (entryLink) addLink(panel,entryLink.href,entryLink.textContent).className='ba-quick';
    panel.showModal();
    return panel;
  };
  if (files.length) actions.downloadButton = download;
  return actions;
}

function archiveRow(entry, unit, subject) {
  const row = element('article','pa-paper');
  const month = (unit || subject === 'edexcel-further' ? mathsLabels : labels)[entry.month];
  const variant = unit ? entry.paper ? entry.paper + ' 卷' : '标准卷' : paperName(entry.paper,subject);
  const description = [unit,entry.year+' 年',month,variant].filter(Boolean).join(' ');
  row.setAttribute('aria-label',description);
  const name = element('h3','',month);
  name.append(element('span','',variant));
  if (!unit) name.append(element('small','',paperLabel(subject === 'edexcel-further' ? entry.paper : entry.paper[0],subject,entry.year)));
  row.append(name, archiveActions(entry,unit,subject,description));
  if (entry.worked) {
    const note = element('small','pa-note','暂无该考季的官方评分标准。');
    note.title = entry.code + ' · Elite Mathematics 提供的第三方解答仅供参考。';
    name.append(element('span','pa-code',entry.code));
    row.append(note);
  }
  if (unit && !entry.worked) {
    const grade = element('ial-grade');
    grade.setAttribute('calculator','');
    grade.setAttribute('paper',paperKey(unit,entry));
    row.append(grade);
  }
  if (entry.insert || entry.attachments?.length) {
    const resources = element('div','pa-resources');
    if (entry.insert) addLink(resources,entry.insert,'阅读材料 / 附页',true);
    for (const file of entry.attachments || []) addLink(resources,file.path,file.label,true);
    row.append(resources);
  }
  return row;
}

function archiveGroup(title, count, open, populate, year) {
  const section = element('details','pa-year');
  const label = element('summary','',title);
  label.append(element('span','',count));
  const body = element('div','pa-list');
  section.append(label,body);
  const sync = () => {
    if (section.open && !body.childElementCount) populate(body);
    if (year != null) {
      if (section.open) openedYears.add(year);
      else openedYears.delete(year);
    }
  };
  section.open = open;
  sync();
  section.addEventListener('toggle', () => {
    if (!section.isConnected) return;
    sync();
    if (section.open) window.ppUI?.play(body,[{opacity:.3,transform:'translateY(-5px)'},{opacity:1,transform:'none'}],240);
  });
  return section;
}

function show(subject, unit, storageKey) {
  try {
    const values = [paper.value, from.value, to.value, season.value];
    if (archive) values.push(...(JSON.parse(sessionStorage.getItem(storageKey)) || []).slice(4));
    else values.push(scopeMode(), [...selections], query, 2);
    values[8]=picker.years;
    sessionStorage.setItem(storageKey, JSON.stringify(values));
  } catch {}
  const filtered = entries.filter(entry => {
    return (!archive || !paper.value || paperGroup(entry, subject) === paper.value) && picker.includes(entry.year) && (!season.value || entry.month === +season.value);
  });
  if (!archive) { updateChapterControls(); updateScopeHelp(); showQuestions(filtered,unit || subject); return; }
  archiveCount(filtered);
  const years = new Map();
  for (const entry of filtered) {
    if (!years.has(entry.year)) years.set(entry.year, []);
    years.get(entry.year).push(entry);
  }
  const hasOpen = [...years.keys()].some(year => openedYears.has(year));
  const sections = [];
  for (const [year, records] of years) {
    const open = hasOpen ? openedYears.has(year) : !sections.length;
    sections.push(archiveGroup(year + ' 年',records.length + ' 套',open, body => {
      for (const entry of records) body.append(archiveRow(entry,unit,subject));
    },year));
  }
  items.replaceChildren(...sections);
  if (!filtered.length) items.append(element('p','pa-empty','这个范围暂无试卷。请调整年份或考季。'));
  const materials = supplementaryMaterials.filter(file =>
    picker.includes(file.year) && (!season.value || file.month === +season.value));
  if (materials.length) {
    items.append(archiveGroup('考官报告与分数线',materials.length + ' 份',false, body => {
      for (const file of materials) {
        addLink(body, file.path, `${file.year} 年 · ${labels[file.month]} · ${file.label}`, true);
      }
    }));
  }
}

async function load() {
  const requestedUnit = params.get('unit')?.toUpperCase();
  if (requestedUnit && !Object.hasOwn(math, requestedUnit)) throw Error('未知数学单元。');
  const subject = requestedUnit ? 'maths' : params.get('subject');
  const school = Object.hasOwn(schoolSubjects, subject);
  if (school && !archive) {
    location.replace(schoolSubjects[subject].bank + (mode === 'saved' ? '?record=saved' : ''));
    return;
  }
  if (!requestedUnit && !school && !Object.hasOwn(subjects, subject)) throw Error('请从首页选择学科。');
  if (requestedUnit && !archive) {
    location.replace(`past.html?stage=${requestedUnit}${mode==='saved'?'&record=saved':''}`);
    return;
  }
  configureNavigation(subject, requestedUnit);
  const key = requestedUnit || subject;
  const builtInArchive = originals.includes(requestedUnit);
  const json = async path => {
    const response = await fetch(path);
    if (!response.ok) throw Error('真题资料暂时无法加载，请刷新重试。');
    return response.json();
  };
  const advanced = Object.hasOwn(advancedSubjects, subject);
  const archiveUrl = school ? 'data/igcse-online-files.json?v=2' : builtInArchive ? 'data/paper-archive.json?v=18' :
    advanced ? 'data/ial-papers.json?v=3' : 'data/extra-papers.json?v=2';
  const fast=archive?null:await window.practicePack?.(key);
  const embedded=archive && requestedUnit && $('math-archive');
  const compact=embedded ? JSON.parse(embedded.textContent) : null;
  const localFiles = !compact && !fast && (archive && !school && !advanced || subject === 'addmaths')
    ? json('data/extra-downloads.json?v=5').catch(() => ({})) : {};
  const [response, files, taxonomy, practiceData, archiveSupplement] = compact
    ? [{ok:true,json:()=>builtInArchive?compact.original:compact.extra},compact.files,null,null,compact.recent]
    : fast ? [{ok:true,json:()=>fast.catalog},fast.files,fast.taxonomy,fast.practice,fast.supplement] : await Promise.all([
    fetch(archiveUrl), localFiles,
    archive ? null : json(advanced ? 'data/ial-topics.json?v=2' : 'data/extra-topics.json?v=3'),
    archive ? null : json(`data/extra-practice-${key}.json?v=9`),
    json('data/archive-supplement.json?v=1')
  ]);
  if (!response.ok) throw Error('真题档案暂时无法加载，请刷新重试。');
  const catalog = await response.json();
  if (school) {
    const archive = igcseArchive(catalog, subject);
    entries = archive.papers;
    supplementaryMaterials = archive.materials;
  } else entries = originals.includes(requestedUnit) ? catalog.papers.filter(row=>row.stage===requestedUnit)
    .map(row=>({...row,paper:row.variant,qp:row.pdf,ms:row.markScheme})) : catalog[requestedUnit || subject];
  if (!Array.isArray(entries)) throw Error('真题档案不可用。');
  {
    const identity = row => `${row.year}-${row.month}-${row.paper}`;
    const known = new Set(entries.map(identity));
    const pending = archive ? provisionalPapers[requestedUnit] || [] : [];
    const additions = [...(archiveSupplement[key] || []), ...pending];
    entries = [...entries];
    for (const row of additions) {
      if (known.has(identity(row))) continue;
      known.add(identity(row));
      entries.push(row);
    }
    entries.sort((a,b) => b.year-a.year || b.month-a.month || a.paper.localeCompare(b.paper));
  }
  const storageKey = configure(subject, requestedUnit, entries);
  entries = entries.map(entry => ({...entry, ...files[paperKey(key, entry)]}));
  if (archive && entries.some(entry =>
      [entry.downloadQp || entry.qp, entry.downloadMs || entry.ms]
        .some(url => url && new URL(url, location.href).origin !== location.origin))) {
    const note = $('syllabus-note');
    note.hidden = false;
    note.textContent = [note.textContent, '外站 PDF 若在浏览器打开，可用 PDF 工具栏下载。'].filter(Boolean).join(' ');
  }
  let previousChapters = [];
  if (!archive) {
    const ids = taxonomy.chapterIds?.[subject];
    if (advanced) {
      chapterGroups = Object.fromEntries(taxonomy.rules[subject].map(([groups], index) =>
        [ids?.[index] ?? index + 1, groups.split(',')]));
    }
    setChapters(taxonomy[subject], ids);
    previousChapters = taxonomy.legacy[subject];
    if (subject === 'esl') $('extra-chapter-title').textContent = '读写题型';
    addLink($('archive-sources'), taxonomy.sources[subject], subject === 'esl' ? '题型来源' : (subject === 'cambridge-maths' ? '考纲目录来源' : '教材目录来源'), true);
    practice = practiceData;
    if (advanced && entries.some(entry => !Object.hasOwn(practice, paperKey(key, entry)))) {
      $('syllabus-note').textContent += ' 少量暂未完成逐题核对的试卷可在整卷中查看。';
    }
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
          if (subject === 'edexcel-further' && ids.length > 0 && selections.size === 0) {
            selections = new Set(Object.keys(chapterTitles).map(Number));
            setScope('all');
          } else setScope(mode);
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
  const years=entries.map(p=>p.year);
  let prior;
  try{prior=JSON.parse(sessionStorage.getItem(storageKey))?.[8];}catch{}
  if (archive) {
    setupArchive(requestedUnit);
    if(school)mountResume(subject,true);
    if(requestedUnit){
      const records=addLink(form,'analysis.html?unit='+requestedUnit+'#history','整卷记录');
      records.className='math-records';
    }
  }
  picker=yearPicker(from.parentElement,years,prior||years.filter(y=>y>=+from.value&&y<=+to.value),render);
  from.parentElement.hidden=to.parentElement.hidden=true;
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
    picker.set([]);openedYears.clear();
    selections = new Set(Object.keys(chapterTitles).map(Number));
    query = '';
    setScope('all');
    if (!archive) shufflePractice();
    $('extra-search').value = '';
    requestAnimationFrame(() => archive ? render() : switchRecord('all'));
  });
  render();
}
import('./account-client.js').then(m=>m.mountAccountLink()).catch(console.error);
load().catch(error => {
  const retry=document.createElement('button');
  retry.textContent='重新加载';retry.onclick=()=>location.reload();
  $('paper-count').replaceChildren(error.message+' ',retry);
});

