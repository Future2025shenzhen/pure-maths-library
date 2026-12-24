import {practiceStore,recordId,recordDate,confirmRemoval,exitPractice} from './practice-records.js?v=1';
import {Session} from './mcq-session.js?v=3';
import {chapterPicker,amountPicker,matchesTopics} from './practice-range.js?v=1';

const preferences = 'pure-mcq-options-v1';
const options = ['A','B','C','D'];

// Drafts must stay accessible even after the bank filters change.
export function offerSpeedQuiz(start,subject,available,build){
  function update(){
    const count=practiceStore(subject,true).list().length;
    start.hidden=!available&&!count;
    start.textContent=count?'选择题速刷 · 待继续 '+count:'选择题速刷';
  }
  update();
  start.onclick=()=>openQuiz({...build(),subject,update});
  start.onDraftChange=update;
  if(!start.dataset.watchDrafts){
    start.dataset.watchDrafts='1';
    window.addEventListener('pageshow',e=>{if(e.persisted)start.onDraftChange()});
    window.addEventListener('storage',e=>{
      if(!e.key||e.key.startsWith('pure-quiz-v1:')||e.key==='pure-account-session-v1')start.onDraftChange();
    });
  }
}

export function openQuiz({pool,subject,catalogue,update:refreshStart,destination='题库', chapters=[], initialChapters=null, cross=true, initialPaper = '', tiers = false, renderQuestion, renderScheme, save, refresh}) {
  const codes = [...new Set(pool.map(q => q.paper))].sort();
  const groups = [...new Set(codes.map(code => code[0]))];
  const selected = new Set(codes.filter(code => code.startsWith(initialPaper)));
  let chosen = initialChapters===null ? null : new Set(initialChapters);
  function matches(q) {
    if (!selected.has(q.paper)) return false;
    if (chosen===null) return true;
    return matchesTopics(q.topics,q.complete,chosen,cross);
  }
  if (chosen===null) cross=false;
  const dialog = document.createElement('dialog');
  dialog.className = 'mcq';
  dialog.setAttribute('aria-labelledby','mcq-title');
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  let round, position, settings, zoom = false, changed = false, saveFailed = false;

  const store=practiceStore(subject,true);
  let draft=null;
  function persist(){
    if(!draft||!round||round.finished)return;
    Object.assign(draft,round.snapshot(position,settings));
    store.save(draft);
  }
  function saveOnHide(){
    if(!dialog.open||!draft||!round||round.finished||(!draft.updated&&!round.answered&&!position))return;
    try{persist()}catch{saveFailed=true}
  }
  const visibility=()=>{if(document.hidden)saveOnHide()};
  window.addEventListener('pagehide',saveOnHide);
  document.addEventListener('visibilitychange',visibility);
  function close() {
    if(!round||round.finished)return dialog.close();
    exitPractice({
      destination, detail:'选择题速刷 · 第 '+(position+1)+' 题 · 已答 '+round.answered+' 题',
      hint:'保存后可在「选择题速刷」继续。',
      save(){persist();draft=null;dialog.close()},
      discard(){if(draft.updated)store.remove(draft);draft=null;dialog.close()},
      resume(){if(find('.mcq-sheet'))show(position)}
    });
  }
  dialog.oncancel = event => {
    event.preventDefault();
    if (find('.mcq-sheet')) show(position);
    else if (round?.finished && find('.mcq-content')) summary();
    else close();
  };
  dialog.onclose = () => {
    window.removeEventListener('pagehide',saveOnHide);
    document.removeEventListener('visibilitychange',visibility);
    dialog.remove();
    refreshStart?.();
    if (changed) refresh();
  };

  function screen(title, content) {
    dialog.innerHTML = `
      <div class="mcq-top"><h2 id="mcq-title" tabindex="-1">${title}</h2>
      <button class="mcq-close">${round&&!round.finished?'退出到':'返回'}${destination}</button></div>
      ${content}`;
    find('.mcq-close').onclick = close;
    dialog.scrollTop = 0;
    find('h2').focus({preventScroll:true});
  }

  function mountDrafts(){
    const host=find('.quiz-drafts');
    const drafts=store.list();
    host.hidden=!drafts.length;
    host.innerHTML='<h3>继续上次练习</h3><p role="alert" hidden></p>';
    for(const d of drafts){
      const item=document.createElement('div');
      item.innerHTML='<span><b></b><small></small></span><button class="continue-round">继续答题</button><button class="delete-round">删除</button>';
      const title=(d.instant?'逐题批改':'统一批改')+' · 第 '+(d.at+1)+' / '+(d.count??'∞')+' 题';
      const date=recordDate(d);
      item.querySelector('b').textContent=title;
      item.querySelector('small').textContent=date+' · 已答 '+(d.choices||[]).filter(Boolean).length+' 题';
      item.querySelector('.continue-round').onclick=()=>{
        try{
          const restored=Session.restore(d,catalogue());
          draft=d;round=restored;settings=d.settings||{};saveFailed=false;
          show(d.at);
        }catch(error){
          const msg=host.querySelector('p');
          msg.hidden=false;msg.textContent=error.message;
        }
      };
      item.querySelector('.delete-round').onclick=()=>confirmRemoval(title+' · '+date,
        '这一次的速刷答案和进度将被删除，无法恢复。',()=>{
          store.remove(d);mountDrafts();refreshStart?.();
          if(!pool.length&&!store.list().length)dialog.close();
        });
      host.append(item);
    }
    find('form').hidden=!pool.length;
  }

  function setup() {
    round = null; draft=null; saveFailed=false;
    let prefs;
    try { prefs = JSON.parse(localStorage.getItem(preferences)); } catch {}
    screen('选择题速刷', `
      <section class="quiz-drafts" hidden></section>
      <form class="mcq-setup">
        <fieldset class="mcq-papers"><legend>题库 · 可多选</legend>
          ${groups.map(group => `
            <div class="mcq-paper">
              <label><input type="checkbox" name="group" value="${group}">Paper ${group}${tiers ? `<span>${group === '1' ? 'Core' : 'Extended'}</span>` : ''}</label>
              <div>${codes.filter(code => code[0] === group).map(code => `
                <label><input type="checkbox" name="variant" value="${code}" aria-label="卷号 ${code}">${code}</label>
              `).join('')}</div>
            </div>`).join('')}

        </fieldset>
        <div class="mcq-scope" ${chapters.length?'':'hidden'}>
          <div class="chapter-editor"></div>
          <label class="cross" hidden><input type="checkbox" name="cross">允许跨章节</label>
        </div>
        <div class="quiz-amount"></div>
        <fieldset class="mcq-method"><legend>批改方式</legend>
          <label><input type="radio" name="mode" value="instant" checked>逐题批改<small>选完即看对错</small></label>
          <label><input type="radio" name="mode" value="batch">统一批改<small>交卷前可改选</small></label>
        </fieldset>
        <details class="mcq-storage"><summary>记录设置</summary>
        <label><input name="saved" type="checkbox">答错自动收藏</label>
        <label><input name="done" type="checkbox">自动标记已做</label>
        <small>${save ? '交卷后才更新收藏和已做，作废不影响题库' : '可在本机保存进度，<a href="account.html">登录</a>后可标记收藏和已做'}</small></details>
        <div class="mcq-go"><span class="mcq-total" role="status"></span><button class="main-action">开始刷题</button></div>
      </form>`);
    mountDrafts();
    const form = find('form'), fields = form.elements;
    form.noValidate=true;
    for (const key of ['saved','done']) {
      fields[key].disabled = !save;
      fields[key].checked = !!save && !!prefs?.[key];
    }
    const amount=amountPicker(find('.quiz-amount'),(count,label)=>{
      find('.mcq-total').textContent=count?label:!selected.size?'请先选卷号':chosen?.size===0?'请先选章节':'暂无匹配题目';
    });
    const variants = [...form.querySelectorAll('[name=variant]')];
    const parents = [...form.querySelectorAll('[name=group]')];
    const topics=chapterPicker(find('.chapter-editor'),chapters,chosen,set=>{
      chosen=set;
      syncPapers();
    });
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
      fields.cross.parentElement.hidden=chosen===null;
      const n=pool.filter(matches).length;
      find('.main-action').disabled=!n;
      amount.sync(n);
    }
    for(const el of [...parents,...variants])el.onchange=()=>syncPapers(el);
    syncPapers();
    form.onsubmit = event => {
      event.preventDefault();
      if (!topics.apply() || !selected.size || !amount.validate()) return;
      settings = {saved:fields.saved.checked,done:fields.done.checked};
      if (save) {
        try { localStorage.setItem(preferences,JSON.stringify(settings)); } catch {}
      }
      const questions = pool.filter(matches);
      if (!questions.length) return;
      draft={id:recordId()};
      round = new Session(questions, amount.value,
        fields.mode.value === 'instant');
      show(0);
    };
  }

  function record(items) {
    if (!save) return;
    const saved = [], done = [];
    for (const {question,choice} of items) {
      if (!choice)continue;
      if (settings.saved && choice !== question.answer) saved.push(question.id);
      if (settings.done) done.push(question.id);
    }
    if (!saved.length && !done.length) return;
    changed = true;
    try { save({saved,done}); } catch { saveFailed = true; }
  }

  function finish() {
    if(round.finished)return;
    try{
      if(draft?.updated)store.remove(draft);
    }catch(error){alert(error.message);return}
    if (!round.finish(true)) return;
    draft=null;
    if(store.active())record(round.items);
    else saveFailed=true;
    summary();
  }

  function answerSheet() {
    const remaining = round.skipped.length;
    screen('答题卡', `
      <div class="mcq-summary mcq-sheet">
        <p>${remaining ? '还有 '+remaining+' 道未答，交卷后可查看答案。' : '已全部作答'}</p>
        <small>跳过的题单独列出，不计入正确率，也不会标为已做。</small>
        <div class="mcq-row"><button class="resume">继续练习</button>
          ${remaining?'<button class="pending">去未答题</button>':''}
          <button class="submit-round main-action">确认交卷</button></div>
        <div class="mcq-grid"></div>
      </div>`);
    find('.resume').onclick = () => show(position);
    if(remaining)find('.pending').onclick=()=>show(round.items.findIndex(item=>!item.choice));
    find('.submit-round').onclick = finish;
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
    const total=round.answered,wrong=round.wrong.length,correct=total-wrong,skipped=round.skipped.length;
    const unique=items=>[...new Map(items.map(({question})=>[question.id,question])).values()];
    const retryPool=unique(round.wrong),todo=unique(round.skipped);
    screen('本轮成绩', `
      <div class="mcq-summary">
        <strong>${total ? Math.round(correct * 100 / total)+'%' : '未作答'}</strong>
        <p>答对 ${correct} · 答错 ${wrong} · 跳过 ${skipped}</p>
        <small>正确率按已答的 ${total} 题计算</small>
        <small>${saveFailed ? '本机保存失败，请检查浏览器存储空间。' :
          [settings.saved && wrong && '错题已收藏',settings.done && total && '已标记已做'].filter(v=>typeof v==='string').join(' · ')}</small>
        <div class="mcq-row">
          ${wrong ? `<button class="retry main-action">重练错题 · ${retryPool.length}</button>` : ''}
          ${skipped ? `<button class="todo">补做跳过题 · ${todo.length}</button>` : ''}
        </div>
        <div class="mcq-row"><button class="again">重新选题</button><button class="back">返回${destination}</button></div>
        <h3>原题与我的作答</h3><small>点击题号核对原题、你的选项和官方答案</small>
        <div class="mcq-grid"></div>
      </div>`);
    const grid = find('.mcq-grid');
    round.items.forEach(({question,choice},i)=>{
      const b=document.createElement('button'),ok=choice===question.answer;
      b.className=!choice?'skipped':ok?'correct':'wrong';
      b.textContent=(i+1)+' · '+(choice||'未答')+(choice?(ok?' ✓':' ×'):'');
      b.setAttribute('aria-label','回顾第 '+(i+1)+' 题，我的答案 '+(choice||'未答')+'，正确答案 '+question.answer);
      b.onclick=()=>show(i);
      grid.append(b);
    });
    const again=pool=>{draft={id:recordId()};saveFailed=false;round=new Session(pool,pool.length,round.instant);show(0)};
    if(wrong)find('.retry').onclick=()=>again(retryPool);
    if(skipped)find('.todo').onclick=()=>again(todo);
    find('.back').onclick = close;
    find('.again').onclick = setup;
  }

  function choose(choice) {
    if (!round.choose(position,choice)) return;
    update();
  }

  function update() {
    const {instant,finished,answered,count,items} = round;
    const {question,choice} = items[position];
    const graded = finished || (instant && !!choice);
    const correct = choice === question.answer;
    find('.mcq-status').textContent = graded
      ? `我的答案  ${choice || '未答'}　·　正确答案  ${question.answer}${correct?'　✓':''}`
      : `已答 ${answered} 道 · ${instant ? '选完即批，可先跳过' : '交卷前可改选'}`;
    find('.mcq-status').className = 'mcq-status' + (graded && choice ? correct ? ' correct' : ' wrong' : '');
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
    next.hidden=last && (finished || count!==null);
    next.disabled=false;
    next.textContent=finished||choice?'下一题':'跳过 · 下一题';
    end.textContent=finished?'返回成绩':'答题卡 / 交卷';
    end.disabled=false;
    if (count && !finished) find('progress').value = answered;
    end.classList.toggle('main-action',next.hidden);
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
        <div class="mcq-scroll"><div class="mcq-image"></div>
        ${finished?'<details class="mcq-scheme"><summary>查看官方评分表</summary><div class="mcq-image"></div></details>':''}</div>
        <div class="source-links"></div>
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
    const sources=find('.source-links');
    const link=(label,url,page)=>{
      if(!url)return;
      const a=document.createElement('a');
      a.href=url.split('#')[0]+'#page='+(page||1);
      a.target='_blank';a.rel='noopener';a.textContent=label;
      sources.append(a);
    };
    if(finished){
      link('原卷 PDF ↗',question.qp,question.qPage);
      link('评分标准 PDF ↗',question.ms,question.aPage);
      const panel=find('.mcq-scheme');
      panel.hidden=!renderScheme||!question.scheme?.length;
      panel.ontoggle=()=>{
        const target=panel.querySelector('.mcq-image');
        if(panel.open&&!target.hasChildNodes())renderScheme(target,question);
      };
    }
    for (const button of dialog.querySelectorAll('.mcq-options button')) {
      button.onclick = () => choose(button.textContent);
    }
    find('.prev').disabled = !i;
    find('.prev').onclick = () => show(i-1);
    find('.next').onclick = () => {
      if (i+1 < items.length) return show(i+1);
      if (finished || count!==null) return;
      round.append();
      show(i+1);
    };
    find('.end').onclick = finished ? summary : answerSheet;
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
