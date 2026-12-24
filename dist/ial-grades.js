// Data from Pearson's IAL PDFs and public Grade Converter gradeList.
// Each paper stores descending boundaries, then optional N, Cap and converter subject.
const source = fetch('data/ial-grades.json?v=1').then(r=>r.json()).catch(()=>null);
const portal='https://qualifications.pearson.com/en/support/support-topics/results-certification/';
function result(row,score) {
  const [bounds,n,cap]=row;
  const letters=bounds.length===6?['A*参考','A','B','C','D','E']:['A','B','C','D','E'];
  const i=bounds.findIndex(b=>score>=b);
  const grade=i<0?'U':letters[i];
  let ums=null;
  if(cap!=null){
    // Match Pearson's slope/intercept calculation and Math.round at integer raw marks.
    const points=[[0,0],[n,30],...bounds.slice().reverse().map((b,j)=>[b,40+j*10]),[cap,100]];
    ums=100;
    for(let j=1;j<points.length;j++){
      const [x,y]=points[j], [a,b]=points[j-1];
      if(score<x){
        const slope=(y-b)/(x-a);
        ums=Math.round(slope*score+(y-slope*x));
        break;
      }
    }
  }
  const next=i<0?bounds.length-1:i-1;
  return {grade,ums,gap:next<0?'':'距 '+letters[next]+' 线还差 '+(bounds[next]-score)+' 分'};
}

// Shared, unboxed disclosures. Inherit the page palette across the shadow boundary.
// The host overrides also neutralize the old analysis-page white backdrop in dark mode.
const gradeStyles=`
  :host {
    display:block;box-sizing:border-box;width:100%;min-width:0;
    background:transparent!important;color-scheme:inherit!important;padding:0!important;
    --fg:var(--pp-ink,#1d1d1f);--muted:var(--pp-muted,#65656a);--link:var(--pp-blue,#06c);
    --line:var(--pp-line,#e4e4e8);--soft:var(--pp-soft,#f5f5f7);
    --paper:var(--pp-paper,#fff);--tint:var(--pp-tint,#eaf3ff);
    color:var(--fg);text-align:left;font:400 .875rem/1.55 var(--sans,-apple-system,BlinkMacSystemFont,"PingFang SC",system-ui,sans-serif);
    font-variant-numeric:tabular-nums;-webkit-text-size-adjust:100%;
  }
  *,*::before,*::after{box-sizing:border-box}
  details{margin:0;min-width:0}
  summary{cursor:pointer;display:flex;align-items:center;width:fit-content;max-width:100%;min-height:34px;
    padding:4px 2px 4px 0;list-style:none;color:var(--muted);font-weight:500;line-height:1.4;
    -webkit-tap-highlight-color:transparent;touch-action:manipulation}
  summary::-webkit-details-marker{display:none}
  summary::after{content:"";flex:none;width:7px;height:7px;margin:0 3px 0 10px;
    border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg)}
  details[open]>summary::after{transform:rotate(45deg) translate(-1px,-1px)}
  details[open]>summary,summary:active,summary span,a{color:var(--link)}
  summary span{font-weight:600;white-space:pre-wrap;overflow-wrap:anywhere}
  summary b{flex:none;font-weight:inherit}
  a{text-decoration:none;text-underline-offset:3px;touch-action:manipulation}
  :is(a,summary,input):focus-visible{outline:2px solid var(--link);outline-offset:3px;border-radius:5px}
  section{margin:2px 0 12px;min-width:0;overflow-wrap:anywhere}
  p,small{margin:0}
  small,.meta{display:block;font-size:.83rem;line-height:1.6;color:var(--muted)}
  strong{font-weight:600}
  .sources{display:flex;gap:0 18px;align-items:baseline;flex-wrap:wrap;margin-top:4px}
  .sources a{display:inline-flex;min-height:32px;align-items:center;white-space:nowrap}
  .sources small{font-size:.8rem}
  @media(hover:hover){a:hover{text-decoration:underline}summary:hover{color:var(--link)}}
  @media(pointer:coarse){summary,.sources a{min-height:42px}}
  @media(prefers-reduced-motion:no-preference){
    summary{transition:color .16s}summary::after{transition:transform .21s cubic-bezier(.2,.8,.25,1)}
    details[open]>section{animation:grade-reveal .19s ease-out}
    @keyframes grade-reveal{from{opacity:.35;transform:translateY(-4px)}to{opacity:1;transform:none}}
  }
`;

class IalGrade extends HTMLElement {
  static async converter(){
    const data=await source;
    return (paper,score)=>{
      const row=data?.papers?.[paper];
      return row && Number.isInteger(score) && score>=0 && score<=75 ? result(row,score).ums : null;
    };
  }
  static observedAttributes=['paper','score'];
  constructor(){super();this.attachShadow({mode:'open'});}
  connectedCallback(){source.then(data=>{this.data=data;this.draw();});}
  attributeChangedCallback(name){
    if(name==='paper')this.draw();
    else this.refresh?.();
  }
  draw(){
    const key=this.getAttribute('paper');
    if(!key||this.data===undefined)return;
    const [unit,y,m,v]=key.split('-');
    const row=this.data?.papers[key], root=this.shadowRoot;
    const open=root.querySelector('details')?.open ?? false;
    const subject=row?.[3], code=this.data?.codes[unit]+'/01'+(v==='base'?'':v);
    const labels=row?.[0].length===6?['A*参考','A','B','C','D','E']:['A','B','C','D','E'];
    const pdf=this.data?.urls[y+'-'+m];
    const calculator=this.hasAttribute('calculator');

    root.innerHTML=`<style>
      ${gradeStyles}
      .grade-body{container-type:inline-size;max-width:880px}
      .breakdown{display:grid;align-items:center;gap:12px 28px;margin:7px 0 10px}
      .trial{display:flex;align-items:center;flex-wrap:wrap;gap:5px 14px}
      .trial label{display:inline-flex;align-items:center;gap:8px;font-weight:500;cursor:text}
      .trial label i{color:var(--muted);font-style:normal;font-weight:400}
      input{font:600 1rem/1.4 var(--sans,system-ui,sans-serif);font-variant-numeric:tabular-nums;
        width:76px;min-height:42px;padding:7px 8px;text-align:center;background:var(--paper);
        color:var(--fg);caret-color:var(--link);border:1px solid var(--line);border-radius:10px}
      input:focus{border-color:var(--link);box-shadow:0 0 0 3px var(--tint);outline:0}
      output{font-size:.86rem;color:var(--muted)}
      output:empty,.trial:empty{display:none}
      table{width:100%;max-width:590px;table-layout:fixed;border-spacing:0;text-align:center;
        border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
      th,td{padding:5px 0;line-height:1.4}
      th{color:var(--muted);font-weight:500;font-size:.82rem}
      th:first-child{width:3.8em;text-align:left}
      td{color:var(--fg);font-weight:590;font-size:1rem}
      td.hit{background:var(--tint);color:var(--link);box-shadow:inset 0 -2px var(--link)}
      table .star{white-space:nowrap}
      @container(min-width:680px){
        .breakdown:has(label){grid-template-columns:minmax(0,1fr) minmax(190px,30%)}
        .breakdown:has(label) .trial{justify-self:stretch;flex-direction:column;align-items:flex-start}
      }
    </style><details ${open?'open':''}><summary><b>${calculator&&row?'官方等级线与试算':'官方等级线'}</b><span aria-live="polite" aria-atomic="true"></span></summary>
    <section class="grade-body">${!row?`<small>${this.data?'该考季及卷别的等级线暂未核实，暂不换算。':'等级线暂时无法载入，请联网后刷新。'}</small>
      <div class="sources"><a href="${portal}grade-boundaries.html" target="_blank" rel="noopener">查看 Pearson 等级线</a></div>`:`
      <p class="meta">${y} 年 ${m} 月 · ${code}</p>
      <div class="breakdown">
        <table aria-label="各等级的最低原始分"><thead><tr><th scope="col">等级</th>${labels.map(l=>l==='A*参考'?'<th scope="col" class="star" aria-label="A* 参考线">A*</th>':'<th scope="col">'+l+'</th>').join('')}</tr></thead>
        <tbody><tr><th scope="row">原始分</th>${row[0].map(b=>'<td>'+b+'</td>').join('')}</tr></tbody></table>
        <div class="trial">${calculator?'<label>原始分 <input type="number" min="0" max="75" step="1" inputmode="numeric" aria-describedby="trial-note" placeholder="0–75"> <i>/ 75</i></label>':''}<output></output></div>
      </div>
      <small id="trial-note">${calculator?'试算结果不会保存。':''}${subject?'UMS 按 Pearson 换算，满分 100。':'完整换算表尚未核实，仅显示等级。'}${labels.length===6?'A* 仅作参考，单元最高等级为 A。':'单元最高等级为 A。'}${calculator?'':'UMS 不计入原始分统计。'}</small>
      <div class="sources">
        <a href="${pdf||portal+'grade-boundaries.html'}" target="_blank" rel="noopener">${pdf?'官方等级线 PDF':'Pearson 等级线'}</a>
        ${subject?`<a href="${portal}understanding-marks-and-grades/converting-marks-points-and-grades.html" target="_blank" rel="noopener">官方换算器</a><small>International A Level · ${subject} · ${code}</small>`:''}
      </div>`}</section></details>`;
    const input=root.querySelector('input');
    this.refresh=()=>{
      const footer=this.hasAttribute('editor')?document.getElementById('grade-note'):null;
      if(footer)footer.textContent='';
      if(!row)return;
      const value=input?input.value:this.getAttribute('score');
      const valid=value!=null&&value!==''&&Number.isInteger(+value)&&+value>=0&&+value<=75;
      const r=valid?result(row,+value):null;
      const label=r?(r.grade==='A*参考'?'A（达 A* 参考线）':r.grade)+(r.ums==null?'':' · '+r.ums+' UMS'):'';
      root.querySelector('span').textContent=label?' · '+label:'';
      root.querySelector('output').textContent=r?r.gap:(input?'请输入 0–75 的整数':'填完全部题目后显示结果');
      root.querySelectorAll('td').forEach((td,i)=>td.classList.toggle('hit',labels[i]===r?.grade));
      if(footer)footer.textContent=label.replace('A（达 A* 参考线）','A');
    };
    input?.addEventListener('input',this.refresh);
    root.querySelector('details').ontoggle=this.refresh;
    this.refresh();
  }
}
customElements.define('ial-grade',IalGrade);

// A worked example uses the same verified row and conversion as the calculator.
class IalGuide extends HTMLElement {
  async connectedCallback(){
    const params=new URLSearchParams(location.search);
    const unit=params.get('unit')?.toUpperCase();
    if(params.get('view')!=='archive'||!['P1','P2','P3','P4','M1','S1'].includes(unit))return;
    const data=await source;
    const row=data?.papers[unit+'-2025-6-base'];
    if(!row||row.length<2)return;
    const star=row[0].length===6;
    const raw=row[0][star?1:0]+2;
    const {grade,ums}=result(row,raw);
    const title=unit+' · 2025 年 6 月 · '+data.codes[unit]+'/01';
    const root=this.shadowRoot||this.attachShadow({mode:'open'});
    root.innerHTML=`<style>
      ${gradeStyles}
      :host{margin:0 0 8px}
      summary{color:var(--link);min-height:40px}
      section{max-width:760px;line-height:1.7}
      p{margin-block:6px}
      .example{border-inline-start:2px solid var(--link);padding-inline-start:13px;margin:12px 0}
      .example strong{color:var(--link)}
    </style>
    <details><summary>怎么看等级线和 UMS？</summary>
      <section>
        <p>选好考季和卷别，展开「官方等级线与试算」。表中数字是各等级所需的最低原始分，输入卷面总分即可试算，结果不会保存。</p>
        <div class="example"><small>${title}</small>
          <p>这份试卷的 A 线为 ${row[0][star?1:0]} 分。原始分 ${raw} / 75 对应 <strong>${grade==='A*参考'?'A':grade} 等${ums==null?'':' · '+ums+' UMS'}</strong>。</p>
        </div>
        <small>${star?'A* 仅为参考线，单元最高等级为 A。':'单元最高等级为 A，没有单独的 A* 等级线。'}UMS 满分为 100，换算随考季和卷别变化。未核实完整换算表时只显示等级。</small>
        <div class="sources"><a href="${data.urls['2025-6']||portal+'grade-boundaries.html'}" target="_blank" rel="noopener">查看示例来源</a></div>
      </section>
    </details>`;
  }
}
customElements.define('ial-guide',IalGuide);
