// Self-contained first paint. Public artwork needs neither a session nor a fetch.
(() => {
 const signal = new AbortController().signal;
 let enabled = true;
 try {
   const id = JSON.parse(localStorage.getItem('pure-account-session-v1'))?.user_id || 'guest';
   enabled = JSON.parse(localStorage.getItem('pp.interface.r1:'+id))?.motion !== false;
 } catch {}
 const doc=document,html=doc.documentElement;
 let root=doc.querySelector('#cover'), target=root?.querySelector('nav'), panel=null;
 if(!target || signal.aborted || root.querySelector('.nb-lines'))return false;
 const make=(tag,cls)=>{const e=doc.createElement(tag);e.className=cls;return e};
 const canvas=make('canvas','nb-stream'),ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});
 if(!ctx)return false;
 const field=make('div','nb-lines'),motion=make('button','nb-wave-toggle');
 canvas.setAttribute('role','img');
 canvas.setAttribute('aria-label','钻石银曲线，轻触或移动鼠标牵动光带，松开后会自然回弹');
 motion.type='button';
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function listen(node,name,fn,opts={}){node?.addEventListener(name,fn,{...opts,signal})}
 const glintInterval=11;
 let visible=true,practice=true,hiddenPage=false,frame=0,seen=0,time=0,age=8,dir=-1;
 let dark=html.dataset.ppTheme==='dark',late=0,fast=0,ratio=0;
 let quality=1,w=0,h=0,portrait=false,station=56,styles=52,unit=1,paused=!enabled||reduce.matches,touchID=null,awake=0;
 let pressure=0,focus=.5;
const {PI,sin,cos,exp,min,max,abs,pow,round}=Math, tau=2*PI, limit=(x,a,b)=>max(a,min(x,b));
const count=72;
const row=()=>new Float32Array(count+1);

const dis=row(),velocity=row(),force=row(),low=row(),mid=row(),high=row(),loose=row(),fold=row(),veil=row(),along=row(),wave=row(),offset=row(),sideway=row();
const bell=x=>exp(-x*x);
const layers=[];
for(let j=0;j<52;j++){
  const v=j/51-.5;
  // A second, narrower fold unfurls from one side of the same glass surface.
  const rim=.5+.5*Math.tanh(14*(v-.224));
  layers.push({v,rim,a:cos(v*4.78),b:sin(v*4.78),
    r:sin(v*10.5+.75)*.022+sin(18*v+.4)*.009,
    edge:(v<0?-1:1)*pow(abs(2*v),6),
    shine:.48+.25*cos(11*v-.36)+.18*pow(cos(29*v+.54),2)});
}
const friction=row();
for(let i=0;i<=count;i++)friction[i]=4.9+13*pow(abs(2*i/count-1),12);
// The optional motion sensor drives its own wave. A touch never enters it.
function advance(dt){
 const steps=max(1,Math.ceil(dt*135)),step=dt/steps,stiffness=pow(.76*count,2);
 for(let n=0;n<steps;n++){
   for(let i=0;i<=count;i++){
     const curvature=dis[max(0,i-1)]+dis[min(count,i+1)]-2*dis[i];
     force[i]=curvature*stiffness-19*dis[i]-velocity[i]*friction[i];
   }
   for(let i=0;i<=count;i++){
     velocity[i]+=force[i]*step;
     dis[i]=limit(dis[i]+velocity[i]*step,-.24,.24);
   }
 }
}
// A moving open strand on two circles plus a fifth harmonic. Independent
// rotations in XW, YV, ZW, XV and YZ change which arcs project onto one another.
const depth=row(),heightX=row(),heightY=row(),fade=row();
const arcX=row(),arcY=row(),arcZ=row();
const smooth=x=>{x=limit(x,0,1);return x*x*(3-2*x)};
function figure(t){
 const N=station,L=portrait?h:w,H=portrait?w:h;
 const p=.33*t+.45*sin(t*.47)+.21*lean, q=-.39*t+.56*cos(.27*t)-.23*rise;
 const r=.49*t+.51*sin(.38*t),s=.51*sin(.43*t+.7)+.34*cos(t*.18)+.10*lean;
 const o=.37*t+.64*sin(t*.22-.3);
 // A small change of viewing angle also responds to sweeps through empty space.
 const yaw=.00086*(wake?(portrait?wake.dy:wake.dx):0);
 const elevation=.00116*(wake?(portrait?wake.dx:wake.dy):0);
 const a1=cos(p),a2=sin(p),b1=cos(q),b2=sin(q),c1=cos(r),c2=sin(r);
 const d1=cos(s+yaw),d2=sin(s+yaw),e1=cos(o+elevation),e2=sin(o+elevation);
 const tilt=.53*sin(.28*t+.43)+.29*cos(.51*t-.45)+.17*lean;
 const cs=cos(tilt),sn=sin(tilt);
 const orbit=.62+.38*cos(.38*t+1.14);
 const extent=.184+.041*sin(.43*t-.68)+.042*orbit;
 const pitch=1.04+.22*sin(.21*t);
 for(let i=0;i<=N;i++){
   const a=i/N, k=round(a*count), u=1.96*(a-.5), v=u*tau;
   const g=smooth(min(a,1-a)/.245);
   const A=pitch*v-.43*t+.54*sin(.57*v+.37*t+.32);
   const B=(1.66+.17*cos(.32*t))*v+.41*t+.45*cos(.84*v-.39*t);
   const C=.74*v-.30*t+.79*sin(.58*t+.4*v);
   const radial=.87+.19*cos(C+B*.62);
   const x=radial*cos(A),y=radial*sin(A),z=.95*cos(B),w4=.95*sin(B);
   const w5=.79*sin(C+1.57)+.29*cos(2.21*v+.29*t+.43);
   const X=x*a1-w4*a2,W=x*a2+w4*a1,Y=y*b1-w5*b2,V=y*b2+w5*b1;
   const Z=z*c1-W*c2,D=z*c2+W*c1;
   const along5=X*d1-V*d2, deep5=X*d2+V*d1;
   const across5=Y*e1-Z*e2,deep3=Y*e2+Z*e1;
   const projector=1/(1-.12*deep5-.078*D);
   const zn=limit((.188*deep3+.067*D)*projector,-.37,.36);
   const scale=projector/(1-zn);
   const lens=limit(.43+.57*scale,.68,1.43);
   const p0=extent*along5*lens+.036*sin(C+.63*t)+.033*lean;
   const q0=(.285*across5+.055*sin(B+.52*deep5)+.04*cos(C))*lens+.067*rise;
   // Project a second phase of the orbit. Depth trades places with the
   // visible axes so two arcs can converge, pass through and separate.
   const phi=.71*v-.46*t+.66*sin(C+.31*t)+.54*deep5;
   const twist=.76*B+.47*t+.58*D;
   const orbitSize=g*H*(.188+.084*cos(phi+.53*t))*(.81+.19*lens);
   arcX[i]=orbitSize*(.94*cos(phi)+.54*sin(twist));
   arcY[i]=orbitSize*(sin(phi)*cos(twist)+.61*sin(C+.51*t)+.39*deep3);
   arcZ[i]=.17*sin(twist)*sin(phi)-.12*deep3;
   const dx=u+g*p0,dy=g*(q0+dis[k]);
   const roll=1.06*v+.47*sin(B+.42*t)-.68*t+.77*D+.47*deep5+.6*lean;
   const width=H*g*(.107+.033*sin(B*.61-.59*t)+.025*sin(C-.47*t+.46))*(.40+.60*scale);
   const fan=H*g*(.084+.03*cos(.3*t))*(.52+.48*scale);
   depth[i]=zn+.04*deep5;
   fade[i]=g;
   mid[i]=L*(.5+cs*dx-.58*sn*dy)-.24*arcX[i];
   sideway[i]=H*(.5+sn*dx+cs*dy)-.24*arcY[i];
   low[i]=width*(.91*sin(roll)+.21*D);
   high[i]=width*(1.09*cos(roll)+.28*deep3);
   fold[i]=fan*(.42*cos(A+.54*t)+.19*deep3);
   veil[i]=fan*(.57*sin(B+.34*t)+.18*deep5);
   along[i]=fan*(.83*sin(1.14*v+.81*t)+.48*cos(C-t));
   offset[i]=fan*(.63*cos(B-.69*t)+.28*sin(C));
   wave[i]=fan*(4.8*sin(C+1.39*v-.42*t)+3.7*cos(2.3*v+.27*t));
   loose[i]=fan*(.54*sin(B-.84*t)+.35*cos(C-.59*t));
   heightX[i]=fan*(.72+.48*cos(.3*t))*sin(C+.29*t+deep3);
   heightY[i]=fan*(.91+.73*sin(.37*t))*cos(B+.19*t+deep5);
 }

}
function bandX(b,i){return mid[i]+arcX[i]*b.rim+low[i]*b.b+fold[i]*b.a+offset[i]*b.v+heightX[i]*b.edge}
function bandY(b,i){return sideway[i]+arcY[i]*b.rim+high[i]*b.b+veil[i]*b.a+along[i]*b.v+wave[i]*b.r+loose[i]*b.edge+heightY[i]*b.edge}
function excite(x,amp,dir){
  for(let i=0;i<=count;i++){
    const z=(i/count-x)/.082;
    velocity[i]+=amp*bell(z)*(1-1.2*z*z+dir*z);
    velocity[i]=limit(velocity[i],-2.25,2.25);
  }
}
const interp=(a,k,f)=>.5*(1-f)*(1-f)*a[k-1]+(.5+f-f*f)*a[k]+.5*f*f*a[k+1];
function findPoint(x,y){
 let best=Infinity,id=25,j=2,progress=0,hitX=0,hitY=0;
 for(let m=0;m<styles;m++){
   const i=round(51*m/(styles-1)),b=bands[i],X=b.x,Y=b.y;
   let ax=line(X,0),ay=line(Y,0);
   for(let k=1;k<station;k++){
     const bx=line(X,k),by=line(Y,k),dx=bx-ax,dy=by-ay;
     const f=limit(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+.00001),0,1);
     const px=interp(X,k,f),py=interp(Y,k,f);
     const score=(px-x)**2+(py-y)**2-9*depth[k];
     if(score<best){best=score;id=i;j=k;progress=f;hitX=px;hitY=py}
     ax=bx;ay=by;
   }
 }
 return {id,j,f:progress,at:(j+progress-.5)/station,x:hitX/w,y:hitY/h};
}
// Mouse motion refracts the projected surface. Read only the newest pointer
// position per frame. A damped spring carries the wake through direction changes.
let ripple=null,wake=null,spark=36;
function sweep(e){
 const x=e.clientX,y=e.clientY;
 if(!wake){
   const box=canvas.getBoundingClientRect();
   wake={left:box.left,top:box.top,px:x,py:y,x,y,cx:x,cy:y,
     dx:0,dy:0,vx:0,vy:0,life:0,entry:1,quiet:0};
 }
 wake.x=x;wake.y=y;
}
function stepWake(dt){
 const m=wake;
 if(!m)return;
 const x=m.x-m.px,y=m.y-m.py,speed=Math.hypot(x,y)/dt;
 m.px=m.x;m.py=m.y;
 m.quiet=speed>1?0:m.quiet+dt;
 if(m.quiet>1){wake=null;pressure=0;return}
 const reach=limit(.062*min(w,h),26,62);
 const gain=reach*Math.tanh(speed/730)/max(.01,speed*dt);
 const n=Math.ceil(dt*120),s=dt/n;
 for(let k=0;k<n;k++){
   m.vx+=s*(425*(x*gain-m.dx)-21*m.vx);
   m.vy+=s*(425*(y*gain-m.dy)-21*m.vy);
   m.dx+=s*m.vx;m.dy+=s*m.vy;
 }
 m.cx+=(m.x-m.cx)*(1-exp(-dt*18));m.cy+=(m.y-m.cy)*(1-exp(-dt*18));
 m.entry*=exp(-dt*6);
 m.life+=(max(m.entry,.28*Math.tanh(speed/90),min(1,Math.hypot(m.dx,m.dy)/reach)) - m.life)*(1-exp(-dt*19));
}
function refract(){
 const m=wake;
 if(!m)return;
 const radius=limit(.31*min(w,h),124,296),cx=m.cx-m.left,cy=m.cy-m.top;
 let best=0,rank=0,near=focus,strand=spark;
 for(let k=0;k<bands.length;k++){
   const b=bands[k],X=b.x,Y=b.y;
   // Each sheet is dragged by a different amount and twists around the cursor.
   const spin=(.24-.49*b.rim+.14*b.b)*m.life;
   for(let i=1;i<station;i++){
     const x=X[i]-cx,y=Y[i]-cy,d2=(x*x+y*y)/(radius*radius);
     if(d2>=1)continue;
     const weight=(1-d2)**2*fade[i];
     const pull=limit(.91+.26*b.a+.34*depth[i]-.27*b.rim,.48,1.23);
     X[i]+=weight*(m.dx*pull-y*spin-x*m.life*.18);
     Y[i]+=weight*(m.dy*pull+x*spin-y*m.life*.18);
     // Keep light on the same fold until the other one is clearly nearer.
     const score=weight*(abs(i/station-focus)<.052&&abs(k-spark)<10?1.12:1);
     if(score>rank){rank=score;best=weight;near=i/station;strand=k}
   }
 }
 focus=near;spark=strand;pressure=best*m.life;
}
// Touch acts on the part of the moving surface currently under the fingertip.
// Keep inertia on the strands themselves so crossing another fold cannot snap
// the old fold back into place. Mouse hover and mouse grab keep their own feel.
let finger=null,mesh=null;
function beginFinger(e){
 const box=canvas.getBoundingClientRect();
 const x=e.clientX-box.left,y=e.clientY-box.top;
 if(!mesh)mesh=bands.map(()=>({dx:row(),dy:row(),vx:row(),vy:row()}));
 finger={left:box.left,top:box.top,x,y,px:x,py:y,age:0,tail:0,held:true,
   fresh:true,shine:0,speed:0};
 wake=ripple=null;pressure=0;
}
function trackFinger(e){
 const p=finger;
 p.x=e.clientX-p.left;p.y=e.clientY-p.top;
}
function liftFinger(cancelled){
 const p=finger;
 p.held=false;p.tail=0;
 if(cancelled){p.px=p.x;p.py=p.y;p.fresh=false}
 touchID=null;
}
function resetFinger(){
 finger=null;
 if(mesh)for(const b of mesh){b.dx.fill(0);b.dy.fill(0);b.vx.fill(0);b.vy.fill(0)}
}
function stepFinger(dt){
 const p=finger;
 if(!p.held){
   p.tail+=dt;
   if(p.tail>.78){resetFinger();return}
 }
 // Resample the entire motion segment, including fast swipes between paints.
 const dx=p.x-p.px,dy=p.y-p.py,dist=Math.hypot(dx,dy);
 const size=limit(min(w,h)*.29,100,172),r2=size*size;
 const speed=dist/dt,limitSpeed=limit(size*7,680,1080);
 const rate=limitSpeed*Math.tanh(speed/limitSpeed)/max(.001,dist);
 const ux=dx*rate,uy=dy*rate;
 const n=Math.ceil(dt*150),s=dt/n;
 const inContact=p.held||p.fresh||dist>.01;
 const softness=.36*size;
 p.speed+=(min(speed/540,1)-p.speed)*(1-exp(-dt*22));
 let near=0;
 for(let step=1;step<=n;step++){
   const x=p.px+dx*step/n,y=p.py+dy*step/n;
   const tap=p.fresh&&dist<5;
   for(let b=0;b<bands.length;b++){
     const band=bands[b],X=band.x,Y=band.y;
     const {dx:ox,dy:oy,vx,vy}=mesh[b];
     const drag=54+6*band.a-8*band.rim;
     for(let i=1;i<station;i++){
       const u=ox[i],v=oy[i];
       const rx=X[i]+u-x,ry=Y[i]+v-y;
       const d2=(rx*rx+ry*ry)/r2;
       const weight=d2<1?(1-d2)**3*fade[i]:0;
       near=max(near,weight);
       if(!weight&&!u&&!v&&!vx[i]&&!vy[i])continue;
       // A light tap parts the filaments. No arbitrary sideways kick.
       if(tap&&weight){
         vx[i]+=rx*weight*5.6;vy[i]+=ry*weight*5.6;
       }
       // Friction matches the hand locally. Increasing tension lets a long
       // stroke slip onto new strands rather than hitting a hard travel limit.
       const grip=inContact?drag*weight:0;
       const strain=(u*u+v*v)/(softness*softness);
       const tension=141+35*weight+(inContact?260:52)*strain;
       const resistance=17+grip+3*strain;
       const spread=inContact?weight*41:0;
       const bendX=ox[i-1]+ox[i+1]-2*u,bendY=oy[i-1]+oy[i+1]-2*v;
       vx[i]+=s*(grip*ux+spread*rx+105*bendX-tension*u-resistance*vx[i]);
       vy[i]+=s*(grip*uy+spread*ry+105*bendY-tension*v-resistance*vy[i]);
     }
     for(let i=1;i<station;i++){
       ox[i]+=s*vx[i];oy[i]+=s*vy[i];
     }
   }
   p.fresh=false;
 }
 p.px=p.x;p.py=p.y;p.age+=dt;
 const intensity=near*(.16+.31*p.speed+.36*exp(-p.age*9))*exp(-p.tail*12);
 p.shine+=(intensity-p.shine)*(1-exp(-dt*19));
}
function applyFinger(){
 for(let b=0;b<bands.length;b++){
   const {x,y}=bands[b],{dx,dy}=mesh[b];
   for(let i=1;i<station;i++){x[i]+=dx[i];y[i]+=dy[i]}
 }
}
// A soft reflection follows contact in screen space, even at crossings.
function touchLight(){
 const p=finger;
 if(p.shine<.008)return;
 const r=limit(min(w,h)*.17,55,105);
 const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
 g.addColorStop(0,'#ffffff00');g.addColorStop(.28,'#cbcdfd');
 g.addColorStop(.59,'#72c9ee90');g.addColorStop(1,'#9faefa00');
 ctx.globalAlpha=p.shine;ctx.strokeStyle=g;ctx.lineWidth=unit*1.65;
 for(let b=1;b<bands.length;b+=3){
   ctx.beginPath();trace(bands[b],0,station-1);ctx.stroke();
 }
 ctx.globalAlpha=1;
}

function cancelTouch(){
 if(finger)resetFinger();
 const id=touchID;
 ripple=null;wake=null;touchID=null;pressure=0;
 if(id!==null&&canvas.hasPointerCapture?.(id))canvas.releasePointerCapture(id);
}
function localHit(e){
 const box=canvas.getBoundingClientRect();
 const x=e.clientX-box.left,y=e.clientY-box.top;
 const hit=findPoint(x,y);
 if(Math.hypot(hit.x*w-x,hit.y*h-y)>(e.pointerType==='mouse'?44:34))return null;
 return hit;
}
function startRipple(hit,x,y){
 const b=bands[hit.id],j=hit.j;
 const tx=b.x[j+1]-b.x[j-1],ty=b.y[j+1]-b.y[j-1];
 const l=max(.001,Math.hypot(tx,ty));
 return {hit,x,y,dx:0,dy:0,ox:0,oy:0,vx:0,vy:0,nx:-ty/l,ny:tx/l,
    held:true,age:0,tail:0,shine:0};
}
function moveTouch(e){
 if(!ripple||e.pointerId!==touchID)return;
 ripple.dx=e.clientX-ripple.x;ripple.dy=e.clientY-ripple.y;
}
function finishTouch(e){
 if(!ripple||e.pointerId!==touchID)return;
 moveTouch(e);
 ripple.held=false;
 ripple.tail=0;
 touchID=null;
}
const dragReach=()=>min(79,min(w,h)*.105);
function stepRipple(dt){
 const r=ripple;
 if(!r)return;
 r.age+=dt;
 if(!r.held)r.tail+=dt;
 if(r.tail>.72){cancelTouch();return}
 const reach=dragReach();
 const d=Math.hypot(r.dx,r.dy);
 const gain=reach*Math.tanh(.92*d/reach)/max(1,d);
 const target=r.held?1:exp(-26*r.tail);
 const tap=.28*reach*sin(min(PI,22*r.age))*exp(-5*r.age-d/25);
 const tx=r.dx*gain*target+tap*r.nx,ty=r.dy*gain*target+tap*r.ny;
 const n=Math.ceil(dt*150),s=dt/n;
 for(let k=0;k<n;k++){
   r.vx+=(620*(tx-r.ox)-25*r.vx)*s;
   r.vy+=(620*(ty-r.oy)-25*r.vy)*s;
   r.ox+=s*r.vx;r.oy+=s*r.vy;
 }
 r.shine+=((r.held?.83:.59*exp(-7*r.tail))-r.shine)*(1-exp(-dt*19));
}
function disturb(){
 const r=ripple;
 if(!r)return;
 const {id,j,f,at}=r.hit,b=bands[id];
 const x=interp(b.x,j,f),y=interp(b.y,j,f);
 const radius=limit(min(w,h)*.35,106,285);
 const reach=dragReach();
 const separation=Math.hypot(x-r.hit.x*w,y-r.hit.y*h);
 const tail=1-smooth((r.tail-.39)/.30);
 const gate=tail*(1-smooth((separation-radius*.35)/(radius*1.27)));
 const mag=Math.hypot(r.ox,r.oy);
 const amount=gate*min(1,reach/max(.001,mag));
 pressure=r.shine*gate;focus=at;
 if(amount<=0)return;
 const start=max(1,j-12),stop=min(station-1,j+12);
 for(const band of bands){
   const X=band.x,Y=band.y;
   for(let i=start;i<=stop;i++){
     const du=(i/station-at)/.112;
     const ds=((X[i]-x)**2+(Y[i]-y)**2)/(radius*radius);
     if(ds>=1||abs(du)>=1)continue;
     const weight=amount*fade[i]*(1-ds)**2*(1-du*du)**2;
     X[i]+=r.ox*weight;Y[i]+=r.oy*weight;
   }
 }
}
listen(canvas,'pointerdown',e=>{
 if(paused||practice||signal.aborted||!w||!h)return;
 if(e.pointerType==='touch'&&e.isPrimary===false&&finger?.held){
   // Yield to native pinch zoom and allow the first contact to settle.
   const id=touchID;
   liftFinger(true);
   if(canvas.hasPointerCapture?.(id))canvas.releasePointerCapture(id);
   return;
 }
 if(touchID!==null||e.button!==0||e.isPrimary===false)return;
 if(e.pointerType==='touch'){
   beginFinger(e);
   touchID=e.pointerId;
   try{canvas.setPointerCapture?.(touchID)}catch{}
   return;
 }
 const hit=localHit(e);
 if(!hit)return;
 wake=null;
 touchID=e.pointerId;
 ripple=startRipple(hit,e.clientX,e.clientY);
 try{canvas.setPointerCapture?.(touchID)}catch{}
},{passive:true});
listen(canvas,'pointermove',e=>{
 if(paused||practice||signal.aborted||!w||!h)return;
 if(touchID!==null){
   if(finger?.held&&touchID===e.pointerId)trackFinger(e);
   else moveTouch(e);
   return;
 }
 if(e.pointerType!=='mouse'||e.buttons||e.isPrimary===false)return;
 if(ripple&&ripple.tail<.16)return;
 ripple=null;
 sweep(e);
},{passive:true});
listen(canvas,'pointerup',e=>{
 if(finger?.held&&touchID===e.pointerId){trackFinger(e);liftFinger(false)}
 else finishTouch(e);
},{passive:true});
for(const type of ['pointercancel','lostpointercapture'])listen(canvas,type,e=>{
 if(e.pointerId!==touchID)return;
 if(finger?.held)liftFinger(true);else cancelTouch();
},{passive:true});
// Pointer leave supplies no more samples, so the spring settles on its own.
listen(window,'blur',cancelTouch);
// The opt-in is deliberately page-local. A sensor sample updates only the
// target of the spring; no event handler paints or synchronously measures.
let lean=0,rise=0,leanV=0,riseV=0,goal=0,lift=0,foam=0;
let sensor=null,active=false,started=false,attached=false,waiting=false;
let anchorX=0,anchorY=0,lastX=0,lastY=0,lastHit=-1e4,timer=0,first=true;
const motionAPI=window.DeviceMotionEvent,orientAPI=window.DeviceOrientationEvent;
const kind=motionAPI?'devicemotion':'deviceorientation';
const device=motionAPI||orientAPI;
function status(text){
  if(!sensor)return;
  sensor.textContent=text;
  sensor.setAttribute('aria-pressed',String(active));
  sensor.disabled=waiting||paused;
  sensor.title=active?'关闭体感互动':'开启体感互动，轻轻倾斜或晃动设备';
}
function resetMotion(){
  lean=rise=leanV=riseV=goal=lift=foam=0;
}
function sample(e){
  if(!attached||paused||!visible||practice||doc.hidden||signal.aborted)return;
  const grav=e.accelerationIncludingGravity,acc=e.acceleration;
  const numeric=Number.isFinite;
  let x,y;
  if(grav&&numeric(grav.x)&&numeric(grav.y)){
    x=grav.x;y=grav.y;
  }else if(numeric(e.gamma)&&numeric(e.beta)){
    x=sin(e.gamma*PI/180)*9.8;y=sin(e.beta*PI/180)*9.8;
  }else if(numeric(acc?.x)&&numeric(acc?.y)){
    x=acc.x;y=acc.y;
  }else return;
  if(first){
    first=false;anchorX=lastX=x;anchorY=lastY=y;clearTimeout(timer);
    if(!started){started=true;status('体感已开')}
  }
  const dx=numeric(acc?.x)?acc.x:(x-lastX)*2,dy=numeric(acc?.y)?acc.y:(y-lastY)*2;
  lastX=x;lastY=y;
  const angle=(window.screen?.orientation?.angle||window.orientation||0)*PI/180;
  const a=cos(angle),b=sin(angle);
  const tx=(x-anchorX)*a-(y-anchorY)*b,ty=(y-anchorY)*a+(x-anchorX)*b;
  goal=limit(tx*.24,-1,1);lift=limit(ty*.24,-1,1);
  const strength=max(abs(dx),abs(dy),numeric(acc?.z)?abs(acc.z)*.78:0);
  if(strength<2.1)return;
  const now=performance.now();
  if(now-lastHit<115)return;
  const power=min(1,(strength-1.7)*.15),dir=dx*a-dy*b<0?-1:1;
  // A rolling pair of counter-waves gives the fabric a short twisting wake.
  const center=.5-.28*dir+.09*sin(time*3.3);
  excite(center,dir*1.95*power,dir);
  excite(1-center,-dir*1.31*power,-dir);
  foam=min(1,foam+.69*power);leanV+=dir*power*3.5;
  riseV+=limit(dy*.34,-3,3);lastHit=now;awake=now+1250;
}
function detach(){
  if(attached)window.removeEventListener(kind,sample);
  clearTimeout(timer);attached=false;first=true;goal=lift=0;
}
function syncMotion(){
  if(!active||doc.hidden||practice||paused||!visible||signal.aborted){detach();return}
  if(attached)return;
  attached=true;
  window.addEventListener(kind,sample,{passive:true});
  if(!started)timer=setTimeout(()=>{
    if(first&&attached){active=false;detach();status('体感不可用')}
  },3400);
}
if(device&&(device.requestPermission||window.navigator?.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches)){
  sensor=make('button','nb-wave-sensor');sensor.type='button';
  sensor.setAttribute('aria-live','polite');
  status('开启体感');
  listen(sensor,'click',async()=>{
    if(paused||waiting||signal.aborted)return;
    if(active){active=false;started=false;detach();status('开启体感');return}
    waiting=true;status('申请中');
    let granted=false;
    try{
      granted=!device.requestPermission||(await device.requestPermission())==='granted';
    }catch{}
    waiting=false;
    if(signal.aborted)return;
    active=granted&&!paused;
    status(!granted?'体感未授权':active?'轻晃设备':'开启体感');
    syncMotion();
  });
  listen(window,'orientationchange',()=>{first=true;goal=lift=0});
}
function inertia(dt){
  // Stable second-order response at both 60 Hz and variable refresh rates.
  const steps=Math.ceil(dt*80),d=dt/steps;
  for(let i=0;i<steps;i++){
    leanV+=((goal-lean)*79-leanV*12)*d;
    riseV+=((lift-rise)*68-riseV*11)*d;
    lean+=leanV*d;rise+=riseV*d;
  }
  foam*=exp(-2.12*dt);
}

const gems=[[31,192,180],[53,172,238],[59,115,238],[111,94,233],[167,104,231],[237,128,188],[245,153,104],[245,207,109],[120,216,171]];
const bands=layers.map(L=>({...L,x:row(),y:row()}));
const line=(A,i)=>.5*(A[i]+A[i+1]);

let clock=0,front=0,sign=1,intensity=1,gleam=0,duration=3.15;
function place(b){
 const X=b.x,Y=b.y;
 for(let i=0;i<=station;i++){
   const x=bandX(b,i),y=bandY(b,i);
   X[i]=portrait?y:x;Y[i]=portrait?x:y;
 }
}
// Each strand is one continuous path, with shared gradients across the fold.
function trace(b,i,j){
 const X=b.x,Y=b.y;
 ctx.moveTo(line(X,i),line(Y,i));
 for(let m=i+1;m<=j;m++)ctx.quadraticCurveTo(X[m],Y[m],line(X,m),line(Y,m));
}
function closeBand(lo,hi,i,j){
 const b=bands[hi];
 const X=b.x,Y=b.y;
 for(let k=lo+1;k<=hi;k++)ctx.lineTo(line(bands[k].x,j),line(bands[k].y,j));
 for(let m=j;m>i;m--)ctx.quadraticCurveTo(X[m],Y[m],line(X,m-1),line(Y,m-1));
 for(let k=hi-1;k>lo;k--)ctx.lineTo(line(bands[k].x,i),line(bands[k].y,i));
 ctx.closePath();
}
function mist(x,y,r,fill){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,fill+'2c');g.addColorStop(.32,fill+'14');g.addColorStop(.68,fill+'04');g.addColorStop(1,fill+'00');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}
function drawRibbon(t){
 const end=station-1;
 // Rotate a broad silver reflection independently of the ribbon. Gradients
 // are shared across the frame, so crossings do not multiply draw calls.
 const tilt=.42*sin(.37*t)+.32;
 const glass=ctx.createLinearGradient(0,h*tilt,w*(1-tilt*.55),h*(1-tilt*.63));
 const bright=dark?'#f0f7ff':'#ffffff';
 const ramp=dark?['#8797ae','#d2dfed','#8294ab','#ffffff','#8a9eb9']:
                   ['#b1c0d1','#ecf4fa','#9fafc3','#ffffff','#bccbdd'];
 for(let i=0;i<=12;i++)glass.addColorStop(i/12,ramp[i%ramp.length]);
 function facet(lo,hi,ink,amount){
   ctx.beginPath();trace(bands[lo],0,end);closeBand(lo,hi,0,end);
   ctx.fillStyle=ink;ctx.globalAlpha=amount;ctx.fill();
 }
 facet(3,48,dark?'#405269':'#e0e9f1',dark?.24:.37);
 facet(5,19,glass,.43);facet(14,21,bright,dark?.16:.66);
 facet(24,41,glass,.5);facet(29,32,bright,dark?.24:.78);
 facet(37,47,glass,.24);facet(44,46,bright,dark?.25:.82);
 const count=quality===2?16:quality===1?24:34;
 const glint=dark?'#c3d3e9':'#91a6bf';
 for(let j=0;j<count;j++){
   const band=bands[round(j*51/(count-1))];
   const edge=j===0||j===count-1;
   const pearl=j%4===1;
   ctx.strokeStyle=pearl?bright:j%5===2?glint:glass;
   ctx.lineWidth=unit*(pearl?1.16:edge?.9:.75);
   ctx.globalAlpha=(pearl?.96:edge?.60:.49+.23*band.shine+.06*sin(t+band.v*17))*(dark?.72:1);
   ctx.beginPath();trace(band,0,end);ctx.stroke();
 }
 // Only a short section disperses into colour. Parameter-space sampling
 // prevents a reflection from jumping to an unrelated overlapping fold.
 if(gleam>.001){
  const left=max(0,Math.floor((front-.085)*station));
  const right=min(end,Math.ceil((front+.085)*station));
  if(right>left){
   const guide=bands[35],x=guide.x,y=guide.y;
   const fire=ctx.createLinearGradient(x[left],y[left],x[right],y[right]);
   fire.addColorStop(0,'rgba(225,244,255,0)');
   for(let i=0;i<9;i++){
     const rgb=gems[dir>0?i:8-i];
     fire.addColorStop(.1+.1*i,'rgb('+rgb.map(c=>round(93+.635*c)).join(',')+')');
   }
   fire.addColorStop(1,'rgba(255,247,224,0)');
   ctx.strokeStyle=fire;ctx.lineWidth=unit*1.5;
   for(let j=3;j<51;j+=2){
     ctx.globalAlpha=gleam*(.42+.28*cos(j*.4+t));
     ctx.beginPath();trace(bands[j],left,right);ctx.stroke();
   }
  }
 }
}
function spec(band,phase,size,strength,sub){
 const b=bands[band],N=station;
 const i=limit(phase,1/N,1-1/N)*N,j=Math.floor(i),f=i-j;
 const X=b.x,Y=b.y;
 const a=.5*(1-f)*(1-f),c=.5*f*f;
 const x=a*X[j-1]+(1-a-c)*X[j]+c*X[j+1],y=a*Y[j-1]+(1-a-c)*Y[j]+c*Y[j+1];
 const dx=(1-f)*(X[j]-X[j-1])+f*(X[j+1]-X[j]);
 const dy=(1-f)*(Y[j]-Y[j-1])+f*(Y[j+1]-Y[j]);
 if(!Number.isFinite(x)||!Number.isFinite(y))return;
 let r=size*min(w,h);
 ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
 function fleck(rx,ry,amt,col){
  ctx.save();ctx.scale(rx,ry);
  let g=ctx.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,col+'ff');g.addColorStop(.21,col+'bf');g.addColorStop(.52,col+'3b');g.addColorStop(1,col+'00');
  ctx.fillStyle=g;ctx.globalAlpha=limit(amt*strength,0,1);ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
 fleck(2.4*r,1.7*r,.42,sub?'#b2daff':'#dec4ff');
 fleck(1.8*r,1.05*r,.86,'#ffffff');
 fleck(1.22*r,.24*r,1,'#ffffff');
 fleck(1.74*r,.03*r,1,'#ffffff');
 if(!sub)fleck(.026*r,.36*r,.71,'#ffffff');
 ctx.restore();
}
function highlights(){
 if(pressure>.03)spec(ripple?.hit.id??spark,focus,.057,pressure*.92,true);
 if(gleam<.001||intensity<.01)return;
 const fire=gleam*limit(intensity,0,1);
 const osc=sin(clock*3.25);
 spec(36,front+sign*.002,.056,fire*(.85+.15*osc),false);
 spec(9,front-sign*.025,.049,fire*(.78-.21*osc),true);
 if(quality>0)return;
 spec(30,front-sign*.038,.036,fire*.75,true);
 spec(16,front+sign*.032,.023,fire*.73,true);
}

function paint(t,age,dir=1,power=1,dt=0){
 clock=t;sign=dir;intensity=power;
 const raw=age/duration;
 const p=raw+.029*sin(tau*raw);
 front=dir>0?-.088+1.176*min(p,1):1.088-1.176*min(p,1);
 gleam=limit(min(raw,1-raw)*5,0,1);
 figure(t);
 ctx.fillStyle=dark?'#151518':'#ffffff';ctx.globalAlpha=1;ctx.fillRect(0,0,w,h);
 ctx.lineCap='round';ctx.lineJoin='round';
 for(const b of bands)place(b);
 if(wake)refract();
 if(finger&&dt>0)stepFinger(dt);
 if(finger)applyFinger();
 if(ripple)disturb();
 const radius=min(w,h);
 if(quality<2&&gleam>.001){
   ctx.globalAlpha=min(1,gleam*power*.26);
   for(let z=-1;z<=1;z++){
     const u=limit((front+sign*z*.025)*station,0,station-.01),i=u|0,a=u-i;
     const x=mid[i]*(1-a)+mid[i+1]*a,y=sideway[i]*(1-a)+sideway[i+1]*a;
     mist(portrait?y:x,portrait?x:y,radius*(.073+.008*z),['#719bff','#bf92ff','#6fe7f3'][z+1]);
   }
 }
 drawRibbon(t);
 if(finger)touchLight();
 highlights();
 ctx.globalAlpha=1;
}
function draw(dt=0){
  const q=age%glintInterval;
  paint(12.14+time*.68,q,dir,1,dt);
  if(!canvas.hasAttribute('data-painted'))canvas.setAttribute('data-painted','');
}
function resize(width,height,dpr){
  if(width!==w||height!==h)cancelTouch();
  w=width;h=height;portrait=h>w*1.13;
  styles=w>620?36:26;
  station=count;
  const budget=[1450000,950000,620000][quality];
  const maxScale=(w<640?[2.35,1.95,1.54]:[1.65,1.25,1])[quality];
  ratio=dpr;
  const scale=min(dpr,maxScale,Math.sqrt(budget/(w*h)));
  unit=limit(min(w,h)/680,.78,1.24);
  canvas.width=max(1,round(w*scale));canvas.height=max(1,round(h*scale));
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
}
function fit(){
  if(practice||signal.aborted||!visible||doc.hidden)return;
  const box=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  if(!box.width||!box.height||(box.width===w&&box.height===h&&ratio===dpr))return;
  resize(box.width,box.height,dpr);draw();
}
function run(){
  if(!signal.aborted&&!frame&&visible&&!doc.hidden&&!practice&&!paused)frame=requestAnimationFrame(tick);
}
function tick(now){
  frame=0;
  if(signal.aborted||!visible||doc.hidden||practice||paused||!root.isConnected)return;
  const gap=now-seen;
  if(seen&&gap<250){
    if(gap>(quality===0?20:23)){late+=gap>50?2:1;fast=0}
    else{late=max(0,late-1);fast=gap<16.9?fast+1:0}
    if(late>=5&&quality<2){quality++;late=fast=0;resize(w,h,ratio)}
    if(fast>720&&quality>0&&!finger&&!ripple){quality--;late=fast=0;resize(w,h,ratio)}
  }
  const dt=seen?min(.066,max(.0001,gap*.001)):1/60;
  time+=dt;seen=now;inertia(dt);age+=dt;
  if(age>=glintInterval){age-=glintInterval;dir=-dir}
  if(awake&&now<awake+1900)advance(dt);
  if(wake)stepWake(dt);
  if(ripple)stepRipple(dt);
  draw(dt);run();
}
function clear(){
  cancelTouch();
  if(frame)cancelAnimationFrame(frame);
  frame=0;seen=0;awake=0;pressure=0;resetMotion();
  for(const a of [dis,velocity,force])a.fill(0);
}
function playState(value){
  const redraw=!!(finger||ripple||wake)&&value;
  paused=value;motion.textContent=paused?'▶':'Ⅱ';
  motion.title=paused?'开始流动':'暂停流动';
  motion.setAttribute('aria-label',motion.title);
  if(sensor)sensor.disabled=paused||waiting;
  eligibility();
  if(redraw&&w&&h&&!practice&&visible&&!doc.hidden)draw();
}
function eligibility(){
  practice=hiddenPage||!!panel?.open||root.hidden||html.classList.contains('nb-directory')||(root.id==='cover'&&location.hash==='#subjects');
  syncMotion();
  if(doc.hidden||practice||!visible||paused)clear();
  fit();run();
}
const solo=make('button','pp-solo');
solo.type='button';
function immerse(on){
 html.toggleAttribute('data-art-only',on);
 solo.setAttribute('aria-pressed',String(on));
 solo.setAttribute('aria-label',on?'退出沉浸':'只看曲线');
 solo.title=on?'退出沉浸':'只看曲线';
 solo.innerHTML='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+
  (on?'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5':'M9 4H4v5m16 0V4h-5M4 15v5h5m6 0h5v-5')+'"/></svg>';
}
immerse(false);
listen(solo,'click',()=>immerse(!html.hasAttribute('data-art-only')));
listen(doc,'keydown',e=>{if(e.key==='Escape'&&html.hasAttribute('data-art-only'))immerse(false)});
field.append(canvas);root.classList.add('nb-silver');root.prepend(field);target.prepend(motion,solo);
if(sensor)motion.after(sensor);
listen(motion,'click',()=>playState(!paused));
listen(reduce,'change',()=>playState(!enabled||reduce.matches));
listen(doc,'visibilitychange',eligibility);
listen(window,'pagehide',()=>{hiddenPage=true;eligibility()});
listen(window,'pageshow',()=>{hiddenPage=false;eligibility()});
const observer=new MutationObserver(()=>{
  if(html.hasAttribute('data-art-only')&&html.classList.contains('nb-directory'))immerse(false);
  const changed=dark!==(html.dataset.ppTheme==='dark');
  if(changed){dark=!dark;ratio=0}
  eligibility();
});
observer.observe(html,{attributes:true,attributeFilter:['data-pp-theme','class']});
observer.observe(root,{attributes:true,attributeFilter:['hidden']});
listen(window,'hashchange',eligibility);
const size=window.ResizeObserver&&new ResizeObserver(fit);
if(size)size.observe(field);else listen(window,'resize',fit);
let view;
if(window.IntersectionObserver){
 view=new IntersectionObserver(entries=>{
  if(signal.aborted)return;
  visible=entries[0].isIntersecting;eligibility();
 });
 view.observe(field);
}
// Retain the very same canvas, pointer state and animation clock once
// the richer navigation has parsed. There is no second renderer.
window.ppAttachDiamond=()=>{
 const hero=doc.querySelector('.pp-hero'), controls=hero?.querySelector('.pp-next');
 if(!controls || root===hero)return;
 root=hero;target=controls;panel=doc.querySelector('#pp-panel');
 root.classList.add('nb-silver');root.prepend(field);target.prepend(motion,solo);
 if(sensor)motion.after(sensor);
 target.hidden=false;
 observer.observe(root,{attributes:true,attributeFilter:['hidden']});
 if(panel)observer.observe(panel,{attributes:true,attributeFilter:['open']});
 eligibility();
};
playState(paused);
})();
