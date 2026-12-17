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
    const labels=star?['A*参考','A','B','C','D','E']:['A','B','C','D','E'];
    const raw=row[0][star?1:0]+2;
    const {grade,ums}=result(row,raw);
    const step=260/labels.length;
    const title=unit+' · 2025 年 6 月 · '+data.codes[unit]+'/01';
    const root=this.shadowRoot||this.attachShadow({mode:'open'});
    root.innerHTML=`<style>
    :host{display:block;margin:14px 0 20px;color:#193c3a;font:14px/1.6 system-ui,sans-serif}
    details{background:#f0f7f5;border:1px solid #cfe2dc;border-radius:14px}
    summary{cursor:pointer;font-size:16px;font-weight:700;padding:13px 16px}
    summary::marker{color:#187064}
    figure{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);align-items:center;gap:18px;margin:0;padding:0 16px 14px}
    svg{display:block;width:100%;max-width:430px;margin:auto}
    figcaption{display:grid;gap:9px}
    p{display:flex;align-items:baseline;gap:8px;margin:0}
    b{flex:none;background:#146459;color:white;border-radius:50%;font-size:12px;text-align:center;width:21px;line-height:21px}
    footer{border-top:1px solid #d0e2dd;padding:10px 16px;font-size:13px;color:#405e59}
    a{color:#146459;white-space:nowrap}
    @media(max-width:850px){figure{grid-template-columns:1fr;gap:12px;padding:0 10px 12px}summary{padding:12px;font-size:15px}}
    </style>
    <details open><summary>怎么看等级线和 UMS？</summary>
    <figure>
    <svg viewBox="0 0 336 184" role="img" aria-label="${title} 示例，原始分 ${raw} 分，对应 ${grade} 等级，${ums} UMS">
      <rect x="1" y="1" width="334" height="182" rx="12" fill="white" stroke="#cfe2dc"/>
      <g fill="#213e3c" font-size="13">
        <text x="15" y="23" font-weight="600">${title}</text>
        <text x="15" y="50" fill="#146459" font-weight="700">▼ 官方等级线</text>
        <rect x="135" y="31" width="135" height="27" rx="6" fill="#ffedbd"/>
        <text x="202" y="49" text-anchor="middle" font-weight="700">${grade} · ${ums} UMS</text>
        <path d="M15 69 H320 M15 122 H320" stroke="#d4e6e1"/>
        <text x="15" y="88">等级</text><text x="15" y="111">原始分</text>
        ${labels.map((l,i)=>`<g transform="translate(${66+step*(i+.5)} 0)" text-anchor="middle">${l==='A'?'<rect x="-19" y="72" width="38" height="47" rx="5" fill="#146459"/>':''}<g fill="${l==='A'?'white':'#213e3c'}"><text y="88" font-size="12">${l}</text><text y="111" font-weight="600">${row[0][i]}</text></g></g>`).join('')}
        <text x="15" y="157">原始分</text><rect x="65" y="136" width="62" height="31" rx="6" fill="#fff" stroke="#146459"/>
        <text x="96" y="157" text-anchor="middle" font-size="16" font-weight="700">${raw}</text><text x="137" y="157">/ 75</text>
      </g>
      ${[[119,45],[187,152],[291,45]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="10" fill="#146459"/><text x="${x}" y="${y+4}" fill="white" font-size="12" text-anchor="middle">${i+1}</text>`).join('')}
    </svg>
    <figcaption>
      <p><b>1</b><span>选好年份和卷别，点试卷下方的「官方等级线」。表中数字是达到各等级的最低原始分。</span></p>
      <p><b>2</b><span>在「原始分」输入卷面总分，例如 ${raw} 分。这里只试算，不保存成绩。</span></p>
      <p><b>3</b><span>看「官方等级线」右侧的结果。这张卷的 ${raw} 分对应 <strong>${grade} · ${ums} UMS</strong>。UMS 满分为 100。</span></p>
    </figcaption></figure>
    <footer>${star?'P3、P4 的 A* 是理论参考线，单元最高等级仍为 A。':'P1、P2、M1、S1 单元最高等级为 A，没有单独的 A* 等级线。'} 不同考季和卷别的换算可能不同。未核实官方换算表时不显示 UMS。 <a href="${data.urls['2025-6']}" target="_blank" rel="noopener">示例来源 ↗</a></footer>
    </details>`;
  }
}
customElements.define('ial-guide',IalGuide);
