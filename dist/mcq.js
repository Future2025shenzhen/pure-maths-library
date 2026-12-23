import {Session} from './mcq-session.js?v=1';

const preferences = 'pure-mcq-options-v1';
const options = ['A','B','C','D'];

export function openQuiz({pool, chapters=[], initialChapters=null, cross=true, initialPaper = '', tiers = false, renderQuestion, save, refresh}) {
  const codes = [...new Set(pool.map(q => q.paper))].sort();
  const groups = [...new Set(codes.map(code => code[0]))];
  const selected = new Set(codes.filter(code => code.startsWith(initialPaper)));
  let chosen = initialChapters===null ? null : new Set(initialChapters);
  function matches(q) {
    if (!selected.has(q.paper)) return false;
    if (chosen===null) return true;
    const topics=q.topics || [];
    return topics.length>0 && (cross ? topics.some(id=>chosen.has(id)) :
      q.complete && topics.every(id=>chosen.has(id)));
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'mcq';
  dialog.setAttribute('aria-labelledby','mcq-title');
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  let round, position, settings, zoom = false, changed = false, saveFailed = false;

  function close() {
    if (round && !round.finished && round.answered &&
        !confirm(round.instant ? '退出本轮练习？' : '退出后将丢弃未提交的答案，确定退出？')) return;
    dialog.close();
  }
  dialog.oncancel = event => {
    event.preventDefault();
    if (find('.mcq-sheet')) show(position);
    else close();
  };
  dialog.onclose = () => {
    dialog.remove();
    if (changed) refresh();
  };

  function screen(title, content) {
    dialog.innerHTML = `
      <div class="mcq-top"><h2 id="mcq-title" tabindex="-1">${title}</h2>
      <button class="mcq-close" aria-label="关闭刷题">×</button></div>
      ${content}`;
    find('.mcq-close').onclick = close;
    dialog.scrollTop = 0;
    find('h2').focus({preventScroll:true});
  }

  function setup() {
    round = null;
    let prefs;
    try { prefs = JSON.parse(localStorage.getItem(preferences)); } catch {}
    screen('选择题速刷', `
      <form class="mcq-setup">
        <fieldset class="mcq-papers"><legend>题库 · 可多选</legend>
          ${groups.map(group => `
            <div class="mcq-paper">
              <label><input type="checkbox" name="group" value="${group}">Paper ${group}${tiers ? `<span>${group === '1' ? 'Core' : 'Extended'}</span>` : ''}</label>
              <div>${codes.filter(code => code[0] === group).map(code => `
                <label><input type="checkbox" name="variant" value="${code}" aria-label="卷号 ${code}">${code}</label>
              `).join('')}</div>
            </div>`).join('')}
          <small class="mcq-total" role="status"></small>
        </fieldset>
        <fieldset class="quiz-chapters" ${chapters.length?'':'hidden'}>
          <legend>章节 · 可多选</legend>
          <div class="mcq-row"><button type="button" class="all-topics">全部章节</button>
            <button type="button" class="clear-topics">清空</button></div>
          <div class="chapter-list" style="display:grid;gap:6px;max-height:26dvh;overflow:auto"></div>
          <label><input type="checkbox" name="cross">允许跨章节<small>关闭后仅抽取考点已确认且全部在所选范围内的题目。</small></label>
        </fieldset>
        <fieldset><legend>批改方式</legend>
          <label><input type="radio" name="mode" value="instant" checked>逐题批改<small>选完立即显示对错，答案锁定</small></label>
          <label><input type="radio" name="mode" value="batch">统一批改<small>全部答完再交卷，提交前可改选</small></label>
        </fieldset>
        <div class="mcq-row">
          <label>题量 <input name="amount" type="number" inputmode="numeric" min="1" max="${pool.length}" required value="${Math.min(10,pool.length)}"> 道</label>
          <label><input name="endless" type="checkbox">不限题量</label>
        </div>
        <div class="mcq-presets" aria-label="常用题量">
          ${[5,10,20,30,40].filter(n => n <= pool.length).map(n =>
            `<button type="button" value="${n}">${n} 题</button>`).join('')}
        </div>
        <small class="mcq-hint"></small>
        <label><input name="saved" type="checkbox">答错自动收藏</label>
        <label><input name="done" type="checkbox">自动标记已做</label>
        <small>${save ? '批改时更新本机记录' : '物理题库需<a href="account.html">登录</a>后才能保存记录'}</small>
        <button class="main-action">开始刷题</button>
      </form>`);
    const form = find('form'), fields = form.elements;
    for (const key of ['saved','done']) {
      fields[key].disabled = !save;
      fields[key].checked = !!save && !!prefs?.[key];
    }
    const presets = [...dialog.querySelectorAll('.mcq-presets button')];
    for (const button of presets) {
      button.onclick = () => {
        fields.amount.value = button.value;
        sync();
      };
    }
    const variants = [...form.querySelectorAll('[name=variant]')];
    const parents = [...form.querySelectorAll('[name=group]')];
    const chapterBoxes=chapters.map(({name,ids})=>{
      const label=document.createElement('label'), box=document.createElement('input');
      box.type='checkbox';
      label.append(box,name);
      find('.chapter-list').append(label);
      box.onchange=()=>{
        if(chosen===null)chosen=new Set();
        for(const id of ids)if(box.checked)chosen.add(id);else chosen.delete(id);
        syncPapers();
      };
      return box;
    });
    find('.all-topics').onclick=()=>{chosen=null;syncPapers();};
    find('.clear-topics').onclick=()=>{chosen=new Set();syncPapers();};
    fields.cross.checked=cross;
    fields.cross.onchange=()=>{cross=fields.cross.checked;syncPapers();};
    function syncPapers(input) {
      if (input) {
        for (const code of codes) {
          if (!code.startsWith(input.value)) continue;
          if (input.checked) selected.add(code);
          else selected.delete(code);
        }
      }
      for (const box of variants) box.checked = selected.has(box.value);
      for (const box of parents) {
        const subset = variants.filter(v => v.value[0] === box.value);
        box.checked = subset.every(v => v.checked);
        box.indeterminate = !box.checked && subset.some(v => v.checked);
      }
      find('.all-topics').setAttribute('aria-pressed',String(chosen===null));
      fields.cross.disabled=chosen===null;
      chapterBoxes.forEach((box,i)=>{
        const ids=chapters[i].ids;
        box.checked=!!chosen && ids.every(id=>chosen.has(id));
        box.indeterminate=!!chosen && !box.checked && ids.some(id=>chosen.has(id));
      });
      const total=pool.filter(matches).length;
      find('.mcq-total').textContent = total ? `已选 ${total} 道 · 勾选整组或单独选择卷号` : !selected.size ? '请至少选择一个卷号' : chosen?.size===0 ? '请至少选择一个章节' : '当前范围没有符合条件的题目，请调整章节或卷号';
      find('.main-action').disabled = !total;
      fields.amount.max = total;
      if (total && fields.amount.valueAsNumber > total) fields.amount.value = total;
      sync();
    }
    function sync() {
      const total = Number(fields.amount.max);
      const instant = fields.mode.value === 'instant';
      fields.endless.parentElement.hidden = !instant;
      fields.amount.disabled = !total || (instant && fields.endless.checked);
      find('.mcq-presets').hidden = total < 5 || fields.amount.disabled;
      for (const button of presets) {
        button.hidden = Number(button.value) > total;
        button.setAttribute('aria-pressed', String(fields.amount.value === button.value));
      }
      find('.mcq-hint').hidden = !total;
      find('.mcq-hint').textContent = fields.amount.disabled
        ? '刷完当前题库会重新打乱，可随时结束。' : `可选 1–${total} 道，本轮不重复。`;
    }
    form.oninput = ({target}) => {
      if (target.closest('.mcq-papers')) syncPapers(target);
      else sync();
    };
    syncPapers();
    form.onsubmit = event => {
      event.preventDefault();
      if (!selected.size) return;
      settings = {saved:fields.saved.checked,done:fields.done.checked};
      if (save) {
        try { localStorage.setItem(preferences,JSON.stringify(settings)); } catch {}
      }
      const questions = pool.filter(matches);
      if (!questions.length) return;
      round = new Session(questions, fields.amount.disabled ? null : fields.amount.valueAsNumber,
        fields.mode.value === 'instant');
      show(0);
    };
  }

  function record(items) {
    if (!save) return;
    const saved = [], done = [];
    for (const {question,choice} of items) {
      if (settings.saved && choice !== question.answer) saved.push(question.id);
      if (settings.done) done.push(question.id);
    }
    if (!saved.length && !done.length) return;
    changed = true;
    try { save({saved,done}); } catch { saveFailed = true; }
  }

  function finish() {
    if (!round.finish()) return;
    if (!round.instant) record(round.items);
    summary();
  }

  function answerSheet() {
    const remaining = round.count - round.answered;
    screen('答题卡', `
      <div class="mcq-summary mcq-sheet">
        <p>${remaining ? `还有 ${remaining} 道未答，点击题号继续` : '已全部作答，点击题号可修改答案'}</p>
        <div class="mcq-row"><button class="resume">返回第 ${position+1} 题</button>
          <button class="submit-round main-action">${remaining ? '继续未答题' : '确认交卷'}</button></div>
        <div class="mcq-grid"></div>
      </div>`);
    find('.resume').onclick = () => show(position);
    find('.submit-round').onclick = remaining ? () => show(round.items.findIndex(item => !item.choice)) : finish;
    const grid = find('.mcq-grid');
    round.items.forEach(({choice},i) => {
      const button = document.createElement('button');
      button.textContent = `${i+1} · ${choice || '—'}`;
      button.setAttribute('aria-label', `第 ${i+1} 题，${choice || '未答'}`);
      if (choice) button.className = 'answered';
      if (i === position) button.setAttribute('aria-current','true');
      button.onclick = () => show(i);
      grid.append(button);
    });
  }

  function summary() {
    const total = round.answered, wrong = round.wrong.length, correct = total - wrong;
    const retryPool = [...new Map(round.wrong.map(({question}) => [question.id,question])).values()];
    screen('本轮成绩', `
      <div class="mcq-summary">
        <strong>${Math.round(correct * 100 / total)}%</strong>
        <p>答对 ${correct} / ${total} 道 · 错题 ${wrong} 道</p>
        <small>${saveFailed ? '本机保存失败，请检查浏览器存储空间。' :
          [settings.saved && wrong && '错题已收藏',settings.done && '已标记已做'].filter(Boolean).join(' · ')}</small>
        ${wrong ? `<button class="retry main-action">重练错题 · ${retryPool.length} 道</button>` : ''}
        <div class="mcq-row"><button class="again ${wrong ? '' : 'main-action'}">再来一轮</button><button class="back">返回题库</button></div>
        <h3>答题回顾</h3><small>点击题号查看原题和答案</small>
        <div class="mcq-grid"></div>
      </div>`);
    const grid = find('.mcq-grid');
    round.items.forEach(({question,choice},i) => {
      const button = document.createElement('button');
      const ok = choice === question.answer;
      button.className = ok ? 'correct' : 'wrong';
      button.textContent = `${i+1} ${ok ? '✓' : '×'}`;
      button.onclick = () => show(i);
      grid.append(button);
    });
    if (wrong) find('.retry').onclick = () => {
      round = new Session(retryPool, retryPool.length, true);
      show(0);
    };
    find('.back').onclick = close;
    find('.again').onclick = setup;
  }

  function choose(choice) {
    if (!round.choose(position,choice)) return;
    if (round.instant) record([round.items[position]]);
    update();
  }

  function update() {
    const {instant,finished,answered,count,items} = round;
    const {question,choice} = items[position];
    const graded = finished || (instant && !!choice);
    const correct = choice === question.answer;
    find('.mcq-status').textContent = graded
      ? (correct ? '答对了！' : `你选了 ${choice} · 正确答案 ${question.answer}`)
      : instant ? '选择后立即批改' : `已答 ${answered} / ${count} 道 · 提交前可改选`;
    find('.mcq-status').className = 'mcq-status' + (graded ? correct ? ' correct' : ' wrong' : '');
    for (const button of dialog.querySelectorAll('.mcq-options button')) {
      const letter = button.textContent;
      button.disabled = graded;
      button.setAttribute('aria-pressed',String(choice === letter));
      button.className = graded && letter === question.answer ? 'correct'
        : graded && letter === choice ? 'wrong' : '';
    }
    find('.mcq-error').hidden = !saveFailed;
    const next = find('.next'), end = find('.end');
    const last = position === items.length - 1;
    next.hidden = last && (finished || (instant && count !== null) || (!instant && answered === count));
    next.disabled = instant && !choice;
    next.textContent = last && !instant ? '跳到未答题' : '下一题';
    end.textContent = finished ? '返回成绩' : instant ? (answered === count ? '查看成绩' : '结束练习') : answered === count ? '检查并交卷' : '答题卡';
    end.disabled = instant && !answered;
    if (count && !finished) find('progress').value = answered;
    end.classList.toggle('main-action', next.hidden);
  }

  function show(i) {
    position = i;
    const {items,instant,count,finished} = round;
    const {question} = items[i];
    const total = finished ? items.length : count;
    screen(`${finished ? '答题回顾' : instant ? '逐题批改' : '统一批改'} · ${i+1} / ${total ?? '∞'}`, `
      ${count && !finished ? `<progress aria-label="已答题量" max="${count}"></progress>` : ''}
      <div class="mcq-content">
        <div class="mcq-row"><small></small><button class="mcq-zoom">放大题图</button></div>
        <div class="mcq-scroll"><div class="mcq-image"></div></div>
      </div>
      <div class="mcq-controls">
        <div class="mcq-status" role="status"></div>
        <small class="mcq-error" hidden>本机保存失败</small>
        <div class="mcq-options">${options.map(letter => `<button>${letter}</button>`).join('')}</div>
        <div class="mcq-row"><button class="end"></button>
          <button class="prev">上一题</button><button class="next main-action">下一题</button>
        </div>
      </div>`);
    find('.mcq-content small').textContent = question.label;
    function applyZoom() {
      find('.mcq-image').classList.toggle('zoomed', zoom);
      find('.mcq-zoom').textContent = zoom ? '适合宽度' : '放大题图';
    }
    find('.mcq-zoom').onclick = () => { zoom = !zoom; applyZoom(); };
    applyZoom();
    renderQuestion(find('.mcq-image'),question);
    for (const button of dialog.querySelectorAll('.mcq-options button')) {
      button.onclick = () => choose(button.textContent);
    }
    find('.prev').disabled = !i;
    find('.prev').onclick = () => show(i-1);
    find('.next').onclick = () => {
      if (i+1 < items.length) return show(i+1);
      if (!instant) return show(items.findIndex(item => !item.choice));
      round.append();
      show(i+1);
    };
    find('.end').onclick = finished ? summary : instant ? finish : answerSheet;
    update();
  }

  dialog.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !find('.mcq-controls')) return;
    const key = event.key.toUpperCase();
    if (options.includes(key)) choose(key);
    else if (key === 'ARROWLEFT') find('.prev').click();
    else if (key === 'ARROWRIGHT') find('.next:not([hidden])')?.click();
    else return;
    event.preventDefault();
  };
  setup();
  dialog.showModal();
}
