// Keep the existing answer-sheet keys. Quiz drafts have an independent namespace.
function accountId() {
  try { return JSON.parse(localStorage.getItem('pure-account-session-v1') || 'null')?.user_id || 'guest'; }
  catch { return null; }
}

export function practiceStore(subject, quiz = false) {
  const owner = accountId();
  const prefix = (quiz ? 'pure-quiz-v1:' : 'pure-sheets-v1:') + owner + ':' + subject + ':';
  const active = () => Boolean(owner) && owner === accountId();
  function list() {
    const rows = [];
    if (!active()) return rows;
    try {
      for (let i=0; i<localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(prefix)) continue;
        try {
          const row = JSON.parse(localStorage.getItem(key));
          if (row?.id && prefix + row.id === key && Array.isArray(row.ids) && row.ids.length) rows.push(row);
        } catch {}
      }
    } catch {}
    return rows.sort((a,b) => b.updated - a.updated);
  }
  // An old tab or a delayed autosave must not restore a deleted record or
  // overwrite changes made since this instance was opened.
  function change(row, remove) {
    if (!row?.id || !active()) throw Error('账号或浏览器存储不可用，请检查后重试。');
    const key = prefix + row.id;
    let current;
    try { current = JSON.parse(localStorage.getItem(key)); }
    catch { throw Error('无法读取这条记录，请检查浏览器存储。'); }
    if (remove && !current) return;
    if (current ? current.id !== row.id || current.updated !== row.updated : row.updated != null) {
      throw Error('这条记录已在其他页面更改或删除，请先核对作答记录。');
    }
    if (remove) {
      localStorage.removeItem(key);
      if (localStorage.getItem(key) !== null) throw Error('未能删除，请重试。');
      return;
    }
    const updated = Math.max(Date.now(), (Number(row.updated)||0)+1);
    try { localStorage.setItem(key, JSON.stringify({...row,updated})); }
    catch { throw Error('未能保存，请保留本页并检查浏览器存储空间。'); }
    row.updated = updated;
  }
  return {list, save:row=>change(row,false), remove:row=>change(row,true), active};
}

export const recordId = () => Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
export const recordDate = row => new Date(row.updated).toLocaleString('zh-CN',
  {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
export function isWholePaper(row) {
  // Older sheets predate the kind field. Single-question and retry titles
  // contain a suffix or start with a label instead of a paper year.
  return row.kind ? row.kind === 'paper' : !row.draw && /^\d{4} 年 .+ · Paper \d+$/.test(row.title);
}

// One native dialog on top of either practice view. Escape and the safe
// button cancel without unmounting the question, summary or list underneath.
function promptAction({title, detail, note, cancel, choices, onCancel}) {
  const panel = document.createElement('dialog');
  panel.className = 'practice-prompt';
  panel.setAttribute('aria-labelledby','practice-prompt-title');
  panel.setAttribute('aria-describedby','practice-prompt-detail practice-prompt-note');
  panel.innerHTML = '<h2 id="practice-prompt-title"></h2><p id="practice-prompt-detail"></p>'+
    '<p id="practice-prompt-note"></p><p role="alert" hidden></p><div class="prompt-actions"></div>';
  const find = selector => panel.querySelector(selector);
  find('h2').textContent = title;
  find('#practice-prompt-detail').textContent = detail;
  find('#practice-prompt-note').textContent = note;
  const close = () => {panel.close();panel.remove()};
  function back() { close(); onCancel?.(); }
  panel.oncancel = e => {e.preventDefault();back()};
  for (const [caption,style,callback] of [...choices,[cancel,'safe',back]]) {
    const b = document.createElement('button');
    b.type='button';
    b.className=style;
    b.textContent=caption;
    if (style==='safe') b.autofocus=true;
    b.onclick=()=>{
      try {
        if (callback() !== false && panel.isConnected) close();
      } catch (error) {
        const message=find('[role=alert]');
        message.hidden=false;
        message.textContent=error.message || '操作未完成，请重试。';
      }
    };
    find('.prompt-actions').append(b);
  }
  document.body.append(panel);
  panel.showModal();
}

export function confirmRemoval(detail, note, remove) {
  promptAction({title:'删除这条记录？', detail, note, cancel:'取消',
    choices:[['确认删除','destructive',remove]]});
}

export function exitPractice({destination, detail, hint, save, discard, resume, paused=false}) {
  function ask() {
    promptAction({
      title: (paused?'计时已暂停':'退出练习')+' · '+destination,
      detail, note:'退出后回到「'+destination+'」。'+hint, cancel:'继续答题', onCancel:resume,
      choices:[
        ['保存记录并退出','keep',save],
        ['作废本次练习','discard',()=>{
          promptAction({title:'确认作废本次练习？',detail,
            note:'本次答案和已保存的进度将被删除，无法恢复。作废后回到「'+destination+'」。',
            cancel:'取消', onCancel:ask, choices:[['确认作废并退出','destructive',discard]]});
        }]
      ]
    });
  }
  ask();
}

// Only the last unfinished sheet is promoted. All attempts remain accessible
// through the history link, including completed attempts and older drafts.
export function mountResume(subject, archive=false) {
  const host = document.createElement('div');
  host.className='practice-resume';
  const anchor=document.querySelector(archive?'.pa-tools':'.past-tools');
  anchor.after(host);
  const home='answer.html?subject='+subject;
  function refresh() {
    const rows=practiceStore(subject).list().filter(row=>!archive||isWholePaper(row));
    const draft=rows.find(row=>!row.finished);
    const from=archive?'archive':new URLSearchParams(location.search).get('record')==='saved'?'saved':'bank';
    const origin='&from='+from;
    host.replaceChildren();
    host.hidden=!archive&&!draft;
    if (draft) {
      const text=document.createElement('span');
      text.textContent=draft.title+' · 第 '+(draft.at+1)+' 题';
      const resume=document.createElement('a');
      resume.href=home+'&run='+encodeURIComponent(draft.id)+origin;
      resume.textContent='继续作答';
      host.append(text,resume);
    }
    const history=document.getElementById('answer-history');
    if (history) history.href=home+'&history=1'+origin;
    if (archive) {
      const link=document.createElement('a');
      link.href=home+'&history=1&whole=1'+origin;
      link.textContent='整卷记录'+(rows.length?' · '+rows.length:'');
      host.append(link);
    }
  }
  refresh();
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  window.addEventListener('storage',e=>{
    if (!e.key || e.key.startsWith('pure-sheets-v1:') || e.key==='pure-account-session-v1') refresh();
  });
  return refresh;
}
