import {mountAccountLink} from './account-client.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const units = ['P1', 'P2', 'P3', 'P4', 'S1', 'M1'];
const math = {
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
  $('subject-tab').href = href;
  $('syllabus-note').hidden = false;
  $('syllabus-note').textContent = note;
  document.title = title + '真题 · Pure Practice';
  if (isMath) {
    const nav = $('math-units');
    nav.hidden = false;
    units.forEach(value => {
      const a = addLink(nav, math[value] ? `extra-papers.html?unit=${value}` : `past.html?stage=${value}`, value);
      if (value === unit) a.setAttribute('aria-current', 'page');
    });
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

function show(subject, unit, storageKey) {
  try { sessionStorage.setItem(storageKey, JSON.stringify([paper.value, from.value, to.value, season.value])); } catch {}
  const filtered = entries.filter(entry => {
    const group = subject === 'esl' && entry.year < 2024 ? 'old' + entry.paper[0] : entry.paper[0];
    return (!paper.value || group === paper.value) && entry.year >= +from.value && entry.year <= +to.value && (!season.value || entry.month === +season.value);
  });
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
      addLink(links, entry.qp, '打开题卷 PDF', true);
      if (entry.insert) addLink(links, entry.insert, '阅读材料 / 附页', true);
      addLink(links, entry.ms, '官方评分标准', true);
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
  const response = await fetch('data/extra-papers.json?v=1');
  if (!response.ok) throw Error('真题档案暂时无法加载，请刷新重试。');
  const catalog = await response.json();
  entries = catalog[requestedUnit || subject];
  if (!Array.isArray(entries)) throw Error('真题档案不可用。');
  const storageKey = configure(subject, requestedUnit, entries);
  try {
    const values = JSON.parse(sessionStorage.getItem(storageKey));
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
    render();
  });
  form.addEventListener('reset', () => { openedYears.clear(); requestAnimationFrame(render); });
  render();
}
mountAccountLink().catch(console.error);
load().catch(error => { $('paper-count').textContent = error.message; });
