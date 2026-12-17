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
class IalGrade extends HTMLElement {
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
    const open=root.querySelector('details')?.open??this.hasAttribute('editor');
    const subject=row?.[3], code=this.data?.codes[unit]+'/01'+(v==='base'?'':v);
    const labels=row?.[0].length===6?['A*参考','A','B','C','D','E']:['A','B','C','D','E'];
    const pdf=this.data?.urls[y+'-'+m];
    root.innerHTML=`<style>
      :host{display:block;width:100%;min-width:0;font:14px/1.55 system-ui,sans-serif;color:#263e42;text-align:left}
      details{margin:5px 0} summary{cursor:pointer;color:#14655f;font-weight:600;padding:5px 0}
      section{background:#f3f8f7;border:1px solid #d5e6e3;border-radius:10px;padding:12px;max-width:620px}
      table{width:100%;text-align:center;border-collapse:collapse;margin:8px 0;font-size:14px;font-variant-numeric:tabular-nums}
      td,th{padding:5px 1px;border-bottom:1px solid #d4e4e2}th{font-size:12px} .hit{background:#16655b;color:white}
      a{color:#12645b;text-underline-offset:3px}small{display:block;color:#52676b;margin:5px 0;font-size:12px}
      input{font:inherit;width:65px;padding:5px;border:1px solid #8baaa5;border-radius:5px}output{display:block;font-weight:600}
    </style><details ${open?'open':''}><summary>官方等级线 <span></span></summary>
    <section>${!row?`<small>${this.data?'未核实该考季及卷别的官方分数线，暂不换算。':'暂时无法载入等级线，请联网刷新。'}</small><a href="${portal}grade-boundaries.html" target="_blank" rel="noopener">Pearson 等级线 ↗</a>`:`
    <strong>${y} 年 ${m} 月 · ${code}</strong>
    <table aria-label="原始分等级线"><thead><tr><th>等级</th>${labels.map(l=>'<th>'+l+'</th>').join('')}</tr></thead>
    <tbody><tr><th>原始分</th>${row[0].map(b=>'<td>'+b+'</td>').join('')}</tr></tbody></table>
    ${this.hasAttribute('calculator')?'<label>原始分 <input type="number" min="0" max="75" step="1" inputmode="numeric"> / 75</label>':''}
    <output></output>
    <small>${subject?'UMS 按 Pearson 换算器计算，满分 100。':'未核实完整 UMS 换算表，仅显示等级。'}${labels.length===6?'A* 为理论参考线。':''}单元等级最高为 A，不计入原始分统计。</small>
    <a href="${pdf}" target="_blank" rel="noopener">Pearson 官方 PDF ↗</a>
    ${subject?` · <a href="${portal}understanding-marks-and-grades/converting-marks-points-and-grades.html" target="_blank" rel="noopener">官方换算器 ↗</a><small>International A Level · ${subject} · ${code}</small>`:''}`}</section></details>`;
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
      if(footer&&root.querySelector('details').open)footer.textContent=label.replace('A（达 A* 参考线）','A');
    };
    input?.addEventListener('input',this.refresh);
    root.querySelector('details').ontoggle=this.refresh;
    this.refresh();
  }
}
customElements.define('ial-grade',IalGrade);
