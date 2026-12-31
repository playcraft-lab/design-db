// 打版引擎：純函式，不碰畫面。單位 cm，紙樣座標 y 向下；立體座標 y 向上、z 向前。
const PI=Math.PI,hyp=Math.hypot,lerp=(a,b,t)=>a+(b-a)*t,r1=v=>Math.round(v*10)/10;
const plen=p=>{let s=0;for(let i=1;i<p.length;i++)s+=hyp(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return s};
function bez(a,b,c,d,n=24){const o=[];for(let i=0;i<=n;i++){const t=i/n,u=1-t;o.push([0,1].map(k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k]))}return o}
function arc(cx,cy,r,a0,a1,n=48){const o=[];for(let i=0;i<=n;i++){const a=lerp(a0,a1,i/n);o.push([cx+r*Math.cos(a),cy+r*Math.sin(a)])}return o}
function spline(P,closed,n=10){const o=[],N=P.length,g=i=>closed?P[(i+N)%N]:P[Math.max(0,Math.min(N-1,i))];for(let i=0;i<(closed?N:N-1);i++){const[a,b,c,d]=[g(i-1),g(i),g(i+1),g(i+2)];for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;o.push([0,1].map(k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(3*b[k]-a[k]-3*c[k]+d[k])*t3)))}}o.push(closed?o[0].slice():P[N-1].slice());return o}
function solve(f,lo,hi){let fl=f(lo),fh=f(hi);if(fl*fh>0)return Math.abs(fl)<Math.abs(fh)?lo:hi;for(let i=0;i<60;i++){const m=(lo+hi)/2,v=f(m);if(v*fl>0){lo=m;fl=v}else hi=m}return(lo+hi)/2}
const at=(p,t)=>{let L=plen(p)*t;for(let i=1;i<p.length;i++){const d=hyp(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);if(d>=L&&d>0){const k=L/d;return{x:lerp(p[i-1][0],p[i][0],k),y:lerp(p[i-1][1],p[i][1],k),dx:(p[i][0]-p[i-1][0])/d,dy:(p[i][1]-p[i-1][1])/d}}L-=d}const q=p[p.length-1];return{x:q[0],y:q[1],dx:0,dy:1}};
const E=(tag,pts,o={})=>({tag,pts,...o});                    // 一條邊；fold=對摺、sa=縫份倍數、n=對合記號位置
const outline=pc=>{const o=[];for(const e of pc.edges)for(const p of e.pts){const q=o[o.length-1];if(!q||hyp(q[0]-p[0],q[1]-p[1])>1e-4)o.push(p)}const a=o[0],z=o[o.length-1];if(hyp(a[0]-z[0],a[1]-z[1])<1e-4)o.pop();return o};
const area=p=>{let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1]}return s/2};
const edge=(pc,t)=>pc.edges.find(e=>e.tag===t),elen=(pc,t)=>plen(edge(pc,t).pts);
// 縫份：每條邊各自外推再求交點
function cutline(pc,sa){
 const V=[],D=[],F=[];for(const e of pc.edges){const d=e.fold?0:(e.abs!=null?e.abs:sa*(e.sa??1));for(let i=1;i<e.pts.length;i++){const a=e.pts[i-1],b=e.pts[i];if(hyp(b[0]-a[0],b[1]-a[1])>1e-4){V.push([a,b]);D.push(d);F.push(!!e.fold)}}}
 const s=area(outline(pc))>0?1:-1,N=V.length,off=V.map(([a,b],i)=>{const l=hyp(b[0]-a[0],b[1]-a[1]),nx=(b[1]-a[1])/l*s*D[i],ny=-(b[0]-a[0])/l*s*D[i];return[[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny]]}),o=[];
 for(let i=0;i<N;i++){const[a,b]=off[i],[c,d]=off[(i+1)%N],rx=b[0]-a[0],ry=b[1]-a[1],sx=d[0]-c[0],sy=d[1]-c[1],k=rx*sy-ry*sx,L=hyp(rx,ry)*hyp(sx,sy);
  if(Math.abs(k)<1e-3*L){o.push(b);if(hyp(b[0]-c[0],b[1]-c[1])>1e-3)o.push(c);continue}
  const t=((c[0]-a[0])*sy-(c[1]-a[1])*sx)/k,p=[a[0]+rx*t,a[1]+ry*t],v=V[i][1],m=Math.max(D[i],D[(i+1)%N]);
  if(hyp(p[0]-v[0],p[1]-v[1])>m*(F[i]!==F[(i+1)%N]?9:2.2)+.01){o.push(b,c)}else o.push(p)}
 const u=unloop(o);if(!F.some(Boolean))return u;
 // 對摺版片都在 x≥0，超出對摺線的部分切掉
 const c=[];u.forEach((a,i)=>{const b=u[(i+1)%u.length],A=a[0]>=-1e-6,B=b[0]>=-1e-6;if(A)c.push(a);if(A!==B){const t=a[0]/(a[0]-b[0]);c.push([0,a[1]+(b[1]-a[1])*t])}});return c}
// 縫份在凹角會打結，把小圈剪掉
function unloop(p){const f=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(let g=0;g<60;g++){const N=p.length;let hit=null;for(let i=0;i<N&&!hit;i++)for(let j=i+2;j<N;j++){if(!i&&j===N-1)continue;const a=p[i],b=p[i+1],c=p[j],d=p[(j+1)%N],u=f(a,b,c),v=f(a,b,d);if(u*v<-1e-12&&f(c,d,a)*f(c,d,b)<-1e-12){const t=u/(u-v),q=[c[0]+(d[0]-c[0])*t,c[1]+(d[1]-c[1])*t];hit=j-i<N/2?[...p.slice(0,i+1),q,...p.slice(j+1)]:[q,...p.slice(i+1,j+1)];break}}if(!hit)break;p=hit}
 return p}
const bbox=p=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const[x,y]of p){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)}return{x:a,y:b,w:c-a,h:d-b}};
const ell=(C,a=1.35)=>{const b=1/a,k=PI*(3*(1+b)-Math.sqrt((3+b)*(1+3*b)));return[C/k,C/k*b]};
const per=(a,b)=>PI*(3*(a+b)-Math.sqrt((3*a+b)*(a+3*b)));

// ── 立體曲面攤平成瓜瓣 ── rings:[{y,rx,rz}]，邊長以 3D 實長保留，所以相鄰兩片必定等長
function densify(R,n=44){const P=R.map((r,i)=>[r.rx,r.y]),Q=R.map(r=>[r.rz,r.y]),k=Math.max(3,Math.ceil(n/(R.length-1))),a=spline(P,false,k),b=spline(Q,false,k);return a.map((p,i)=>({y:p[1],rx:Math.max(0,p[0]),rz:Math.max(0,b[i][0])}))}
function gores(R,n,off=0){
 const pt=(r,a)=>[r.rx*Math.cos(a),r.y,r.rz*Math.sin(a)],d3=(a,b)=>hyp(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
 const G=[];
 for(let k=0;k<n;k++){const a0=off+2*PI*k/n,a1=a0+2*PI/n;
  let w=R.map(r=>{let s=0,p=pt(r,a0);for(let j=1;j<=24;j++){const q=pt(r,lerp(a0,a1,j/24));s+=d3(p,q);p=q}return s});
  let eL=R.map((r,i)=>i?d3(pt(R[i-1],a0),pt(r,a0)):0),eR=R.map((r,i)=>i?d3(pt(R[i-1],a1),pt(r,a1)):0);
  // 尖端：合併太窄的列，直到左右實長能組成三角形，兩邊長度才會精確
  const tip=()=>{if(w[0]>1e-6)return;let i=1,a=eL[1],b=eR[1];while(i<w.length-2&&(Math.abs(a-b)>.8*w[i]||a+b<1.02*w[i])){i++;a+=eL[i];b+=eR[i]}w=[0,...w.slice(i)];eL=[0,a,...eL.slice(i+1)];eR=[0,b,...eR.slice(i+1)]},flip=()=>{w.reverse();eL=[0,...eL.slice(1).reverse()];eR=[0,...eR.slice(1).reverse()]};
  tip();flip();tip();flip();
  const L=[],Q=[];let l=[-w[0]/2,0],q=[w[0]/2,0];L.push(l);Q.push(q);let nx=0,ny=1;
  for(let i=1;i<w.length;i++){const e1=eL[i],e2=eR[i],W=w[i],B=hyp(q[0]-l[0],q[1]-l[1]);let l2,q2;
   if(B<1e-6){const c=Math.max(-1,Math.min(1,(e1*e1+e2*e2-W*W)/(2*e1*e2))),h=Math.acos(c)/2,b=Math.atan2(ny,nx);l2=[l[0]+e1*Math.cos(b+h),l[1]+e1*Math.sin(b+h)];q2=[l[0]+e2*Math.cos(b-h),l[1]+e2*Math.sin(b-h)]}
   else{const d0=Math.sqrt(e1*e2+B*W),cl=e=>Math.max(Math.abs(B-e)*1.0001,Math.min((B+e)*.9999,d0)),dg=cl(e1),dh=cl(e2),ux=(q[0]-l[0])/B,uy=(q[1]-l[1])/B;
    const tri=(p,b,ux,uy,a,c)=>{const x=(a*a-c*c+b*b)/(2*b),y=Math.sqrt(Math.max(0,a*a-x*x));return[p[0]+ux*x-uy*y,p[1]+uy*x+ux*y]};
    l2=tri(l,B,ux,uy,e1,dg);
    if(W<1e-6)l2=q2=tri(l,B,ux,uy,e1,e2);else q2=tri(l,B,ux,uy,dh,e2)}
   l=l2;q=q2;L.push(l);Q.push(q);const g=hyp(q[0]-l[0],q[1]-l[1]);if(g>1e-6){nx=-(q[1]-l[1])/g;ny=(q[0]-l[0])/g}}
  const top=[(L[0][0]+Q[0][0])/2,(L[0][1]+Q[0][1])/2],m=L.length-1,bot=[(L[m][0]+Q[m][0])/2,(L[m][1]+Q[m][1])/2],an=PI/2-Math.atan2(bot[1]-top[1],bot[0]-top[0]),c=Math.cos(an),s=Math.sin(an),rot=p=>[(p[0]-top[0])*c-(p[1]-top[1])*s,(p[0]-top[0])*s+(p[1]-top[1])*c];
  G.push({L:L.map(rot),R:Q.map(rot),w,k,top:w[0]>.05,bot:w[m]>.05})}
 return G}
// 瓜瓣 → 紙樣（同形的合併，標示片數）
function gorePieces(R,n,off,name,o={}){
 const G=gores(R,n,off),C=[];
 for(const g of G){const a=plen(g.L),b=plen(g.R),mid=g.w[g.w.length>>1],f=C.find(c=>Math.abs(c.mid-mid)<.02&&((Math.abs(c.a-a)<.02&&Math.abs(c.b-b)<.02)||(Math.abs(c.a-b)<.02&&Math.abs(c.b-a)<.02)));if(f){f.n++;if(Math.abs(f.a-a)>=.02)f.flip++;f.ks.push(g.k)}else C.push({g,a,b,mid,n:1,flip:0,ks:[g.k]})}
 const map=[];const P=C.map((c,i)=>{const g=c.g,e=[];
  if(g.top)e.push(E('top',[g.L[0],g.R[0]],o.top||{}));e.push(E('sideR',g.R,{n:[.5]}));if(g.bot)e.push(E('bot',[g.R[g.R.length-1],g.L[g.L.length-1]],o.bot||{}));e.push(E('sideL',g.L.slice().reverse(),{n:[.5]}));
  const q=(o.qty||1);c.ks.forEach(k=>map[k]=(o.id||name)+i);
  return{id:(o.id||name)+i,name:name+(C.length>1?' '+'ABCDEFGH'[i]:''),mat:o.mat,cut:c.n*q,flip:c.flip*q,edges:e}});
 // 每條接縫：第 k 片右邊 vs 第 k+1 片左邊
 let bad=0;G.forEach((g,k)=>{bad=Math.max(bad,Math.abs(plen(g.R)-plen(G[(k+1)%n].L)))});
 return{pieces:P,map,seam:plen(G[0].R),bad,G}}
const sphere=(rx,ry,rz,o={})=>{const p=o.p||1,cut=o.open?Math.asin(Math.min(1,Math.pow(Math.min(.98,o.open/((rx+rz)/2)),1/p))):0,t0=o.topOpen?Math.asin(Math.min(.98,o.topOpen/((rx+rz)/2))):0,R=[];for(let i=0;i<=44;i++){const f=lerp(t0,PI-cut,i/44),s=Math.pow(Math.max(0,Math.sin(f)),p);R.push({y:ry*Math.cos(f),rx:i==0&&!t0||i==44&&!cut?0:rx*s,rz:i==0&&!t0||i==44&&!cut?0:rz*s})}return R};

// ── 人體定位 ──
function fig(M){const napeY=M.outleg+M.backWaist,tipX=M.neck/(2*PI)*1.05+M.shoulder*.94,tipY=napeY-M.shoulder*.34,a=M._arm??.62,d=[Math.sin(a),-Math.cos(a)];
 return{napeY,waistY:M.outleg,crotchY:M.outleg-M.rise,hipY:M.outleg-M.rise*.68,uaY:napeY-(M.bust/6+5),tipX,tipY,d,headY:napeY+ (M.height-napeY)*.56,headR:M.head/(2*PI)}}
function mannequin(M,o={}){const f=fig(M),S=[],c='skin',ring=(y,C,a=1.35)=>{const[x,z]=ell(C,a);return{p:[0,y,0],rx:x,rz:z}};
 S.push({rings:[ring(f.crotchY-1,M.hip*.86),ring(f.hipY,M.hip),ring(f.waistY,M.waist),ring(f.uaY,M.bust),{p:[0,lerp(f.uaY,f.tipY,.55),0],rx:f.tipX*.98,rz:ell(M.bust)[1]*.92},{p:[0,f.tipY,0],rx:f.tipX*.95,rz:M.bust*.09},{p:[0,f.napeY,0],rx:M.neck/6.1,rz:M.neck/6.5},{p:[0,f.napeY+(M.height-f.napeY)*.2,0],rx:M.neck/6.6,rz:M.neck/6.6}],cols:[c]});
 if(!o.noHead)S.push({rings:sphere(f.headR*.92,(M.height-f.napeY)*.47,f.headR*1.06).map(r=>({p:[0,f.headY+r.y,0],rx:r.rx,rz:r.rz})),cols:[c]});
 for(const s of[-1,1]){const A=t=>[s*(f.tipX-1.5+f.d[0]*t),f.tipY-1.5+f.d[1]*t,0],u=M.upperArm/(2*PI);
  S.push({rings:[[0,.7],[3,1.05],[M.arm*.3,1],[M.arm*.55,.85],[M.arm,.58],[M.arm+M.hand*.35,.78],[M.arm+M.hand*.7,.62],[M.arm+M.hand,.1]].map(([t,k])=>({p:A(t),rx:u*k,rz:u*k*(t>M.arm?.5:1)})),cols:[c]});
  const x=ell(M.hip)[0]*.5,sp=y=>x+(M._leg||0)*(f.crotchY-Math.min(y,f.crotchY)),h=M.hip/(2*PI);S.push({rings:[[f.crotchY+2,.56],[f.crotchY*.75,.5],[f.crotchY*.52,.38],[f.crotchY*.35,.38],[M.foot*.35,.24],[0,.24]].map(([y,k])=>({p:[s*sp(y),y,0],rx:h*k,rz:h*k})),cols:[c]});
  S.push({rings:sphere(M.foot*.19,M.foot*.16,M.foot*.52).map(r=>({p:[s*sp(0),M.foot*.1+r.y*.6,M.foot*.25],rx:r.rx,rz:r.rz})),cols:[c]})}
 return S}

// ── 上身共用 ──
function topBlock(M,o){ // o:ease,len,flare,neckEase,drop,front(0/1)
 const W=(M.bust+o.ease)/4,nw=M.neck/5-.2+(o.neck||0),AD=M.bust/6+6.5+o.ease/12,sl=M.shoulder+(o.drop||0),th=.32,sx=Math.min(nw+sl*Math.cos(th),W-1.5),sy=(sx-nw)*Math.tan(th),mk=front=>{const nd=front?M.neck/5+.8+(o.neck||0)*1.2+(o.deep||0):1.8+(o.neck||0)*.25,neckPts=bez([0,nd],[nw*.55,nd],[nw,front?nd*.55:nd*.9],[nw,0]);
  const h=AD-sy,ins=front?1.2:.3;return{nd,neck:neckPts,sh:[[nw,0],[sx,sy]],arm:bez([sx,sy],[sx-.33*h*.5,sy+h*.52],[sx-ins,AD],[W,AD])}};
 return{W,nw,AD,sx,sy,F:mk(1),B:mk(0),neckLen:0}}
function neckTotal(T){return 2*(plen(T.F.neck)+plen(T.B.neck))}
function bodice(M,o){
 const T=topBlock(M,o);o.len=Math.max(o.len,T.AD+8);const hipAt=M.backWaist+M.rise*.68,need=o.len>M.backWaist+4?(M.hip+Math.max(6,o.ease*.6))/4:0;let hw=T.W+o.flare;
 if(need&&o.len>=hipAt)hw=Math.max(hw,T.W+(need-T.W)*(o.len-T.AD)/(hipAt-T.AD));else if(need)hw=Math.max(hw,need-1);
 const up=(hw-T.W)*(hw-T.W)/(2*(o.len-T.AD))+.3,P=[];
 for(const f of[1,0]){const b=f?T.F:T.B,open=o.open===(f?'front':'back'),e=[E('neck',b.neck,{sa:1}),E('shoulder',b.sh,{n:[.5]}),E('armhole',b.arm,{n:[.5]}),E('side',[[T.W,T.AD],[hw,o.len-up]],{n:[.5]}),E('hem',bez([hw,o.len-up],[hw*.66,o.len],[hw*.33,o.len],[0,o.len]),{abs:o.hem??3})];
  e.push(E('center',[[0,o.len],[0,b.nd]],open?{abs:o.openSa??3}:{fold:1}));
  P.push({id:f?'front':'back',name:f?'前片':'後片',cut:open?2:1,pair:open,edges:e})}
 return{T,P,hw,up}}
function sleeve(M,T,o){ // 兩半分別對前後袖窿求解
 const af=plen(T.F.arm),ab=plen(T.B.arm);let cap=(af+ab)*(o.cap||.22);
 const half=(L,c)=>{const g=w=>bez([0,0],[w*.42,0],[w*.55,c],[w,c]);const w=solve(w=>plen(g(w))-L,1,L*1.2);return{w,p:g(w)}};
 let F,B;for(let i=0;i<20;i++){F=half(af,cap);B=half(ab,cap);if(F.w+B.w>=M.upperArm+(o.min||5))break;cap*=.92}
 const len=Math.max(cap+3,o.len),hf=o.hem/2,k=(len-cap);const fr=[F.p.map(p=>[-p[0],p[1]]).reverse(),B.p];
 return{cap,bicep:F.w+B.w,pc:{id:'sleeve',name:'袖子',cut:2,pair:1,edges:[E('capF',fr[0],{n:[.5]}),E('capB',fr[1],{n:[.5]}),E('under1',[[B.w,cap],[hf,len]],{n:[.5]}),E('cuff',[[hf,len],[-hf,len]],{abs:o.cuff??3}),E('under2',[[-hf,len],[-F.w,cap]],{n:[.5]})],lines:[{pts:[[0,1],[0,len-1]],k:'grain'}],marks:[{x:-F.w*.5,y:cap+2,t:'前'},{x:B.w*.5,y:cap+2,t:'後'}]}}}
const rect=(id,name,w,h,cut,o={})=>({id,name,cut,edges:[E('a',[[0,0],[w,0]],o.a||{}),E('b',[[w,0],[w,h]],o.b||{}),E('c',[[w,h],[0,h]],o.c||{}),E('d',[[0,h],[0,0]],o.d||{})],...o.x});
const chk=(name,a,b,o={})=>({name,a:r1(a),b:r1(b),ok:o.min?a>=b-.05:Math.abs(a-b)<=(o.tol??.15),min:!!o.min,note:o.note||''});
function seamChecks(T,sl){const c=[chk('前後肩線',plen(T.F.sh),plen(T.B.sh))];if(sl)c.push(chk('袖山 對 袖窿',elen(sl.pc,'capF')+elen(sl.pc,'capB'),plen(T.F.arm)+plen(T.B.arm)),chk('袖寬 容得下上臂',sl.bicep,0,{min:1}));return c}
function hood(M,half,o={}){ // half=半領圍
 const H=M.head*.575+4+(o.extra||0),W=Math.max(M.head*.42+2,half*.92),g=k=>bez([0,H],[W*.35,H],[W*.7,H-1-k*.4],[W-1.5,H-k]);
 let k=2.5,x=W-1.5;const nk=x=>bez([0,H],[x*.35,H+.6],[x*.7,H-.5],[x,H-2.5]);x=solve(v=>plen(nk(v))-half,4,half*1.1);
 const bk=[x,H-2.5];
 return{id:'hood',name:'兜帽',cut:2,pair:1,H,W,edges:[E('neckH',nk(x),{n:[.5]}),E('crown',[...bez(bk,[x+(W-x)*.4,H*.78],[W+.5,H*.62],[W,H*.4]),...bez([W,H*.4],[W-.3,H*.08],[W*.72,0],[W*.42,0]).slice(1),[0,1.2]],{n:[.5]}),E('face',[[0,1.2],[0,H]],{abs:o.face??3})]}}
const hood3=(M,f,c)=>{const r=f.headR*1.25,cy=f.headY,h=(M.height-f.napeY)*.6;return{rings:sphere(r,h,r*1.12,{open:M.neck/5.6}).map(q=>({p:[0,cy+q.y,-1],rx:q.rx,rz:q.rz})),cols:[c],arc:[PI*.66,PI*2.34]}};
// 上衣 3D：圍度直接取自紙樣寬度
function top3(M,B,o){const f=fig(M),T=B.T,y=v=>f.napeY-v,S=[],R=[],n=6;for(let i=0;i<=n;i++){const v=lerp(o.len,T.AD,i/n),C=4*lerp(B.hw,T.W,i/n),[a,b]=ell(C,lerp(1.2,1.35,i/n));R.push({p:[0,y(v),0],rx:a,rz:b})}
 const w=ell(4*T.W)[1];R.push({p:[0,lerp(y(T.AD),f.tipY,.6),0],rx:Math.min(T.sx+1,ell(4*T.W)[0]),rz:w*.92},{p:[0,f.tipY+.8,0],rx:T.sx,rz:w*.62},{p:[0,f.napeY+.5,0],rx:T.nw+.5,rz:T.nw+.5});
 if(o.close){const c=R[0];R.unshift({p:[0,c.p[1]-2.5,0],rx:c.rx*.9,rz:c.rz*.8},{p:[0,c.p[1]-4,0],rx:c.rx*.6,rz:c.rz*.4})}
 S.push({rings:R,cols:['front','back'],...(o.gap?{arc:[PI/2+o.gap,PI*2.5-o.gap],cols:['front','back','back','front']}:{})});
 return S}
function sleeve3(M,T,sl,len,hem,c='sleeve'){const f=fig(M);return[-1,1].map(s=>{const A=t=>[s*(T.sx-1.2+f.d[0]*t),f.tipY-T.AD*.18+f.d[1]*t,0],r=sl.bicep/(2*PI);return{rings:[{p:A(-1),rx:r*1.05,rz:r*.95},{p:A(sl.cap),rx:r,rz:r},{p:A(len*.7),rx:lerp(r,hem/(2*PI),.65),rz:lerp(r,hem/(2*PI),.65)},{p:A(len),rx:hem/(2*PI),rz:hem/(2*PI)}],cols:[c]}})}

// ── 褲腿共用：前後內側縫等長 ──
function legs(M,o){ // W,cy,hemY,hem,top(f)->{pre:[edges to side top], side:[x,y]}, cTop(f)
 const W=o.W,fF=M.hip/20+1.2,fB=M.hip/10+1.5,cx=(W-fF)/2+.5,out=Math.min(W+2,cx+o.hem/4),iF=out-(o.hem/2-1),iB=out-(o.hem/2+1),L=o.hemY-o.cy;
 const ins=(fk,ix,dy)=>bez([-fk,o.cy+dy],[lerp(-fk,ix,.55),o.cy+dy+L*.12],[ix,o.cy+L*.45],[ix,o.hemY]);
 const LF=plen(ins(fF,iF,0)),dB=solve(d=>plen(ins(fB,iB,d))-LF,-L*.3,L*.6);
 return[1,0].map(f=>{const fk=f?fF:fB,ix=f?iF:iB,dy=f?0:dB,I=ins(fk,ix,dy),t=o.top(f),h=Math.max(4,fk*1.15+1.5),c0=[0,o.cy-h];
  return{fk,W,inseam:plen(I),edges:[...t.pre,E('outseam',[...(t.sideTop?[t.sideTop]:[]),...bez([W,Math.min(t.y0,o.cy-1)],[W,o.cy+L*.05],[out,o.cy+L*.45],[out,o.hemY])],{n:[.5]}),E('hem',[[out,o.hemY],[ix,o.hemY]],{abs:o.hemSa??3}),E('inseam',I.slice().reverse(),{n:[.5]}),E('crotch',[...bez([-fk,o.cy+dy],[-fk*.45,o.cy+dy*.6],[0,o.cy-h*.25],c0),t.cTop],{n:[.5]})]}})}
function leg3(M,o){const f=fig(M),x=ell(o.hipC,1.35)[0]*.5,S=[];const a=ell(o.hipC,1.35);
 for(const s of[-1,1]){const r0=o.thigh/(2*PI),r1=o.hem/(2*PI),y0=o.cy,y1=o.hemY;S.push({rings:[{p:[s*x*.98,y0+M.rise*.22,0],rx:r0*.86,rz:r0},{p:[s*x,y0-3,0],rx:r0*.92,rz:r0*.98},{p:[s*x,lerp(y0,y1,.45),0],rx:lerp(r0,r1,.55),rz:lerp(r0,r1,.55)},{p:[s*x,y1,0],rx:r1,rz:r1}],cols:['front','back']})}
 return S}

const earShape=(t,w,h)=>t==='cat'?[...bez([-w/2,0],[-w*.46,-h*.45],[-w*.2,-h*.9],[0,-h],14),...bez([0,-h],[w*.2,-h*.9],[w*.46,-h*.45],[w/2,0],14).slice(1)]:t==='rabbit'?[...bez([-w*.32,0],[-w*.75,-h*.45],[-w*.45,-h],[0,-h],16),...bez([0,-h],[w*.45,-h],[w*.75,-h*.45],[w*.32,0],16).slice(1)]:[...bez([-w*.42,0],[-w*.72,-h*.6],[-w*.42,-h],[0,-h],16),...bez([0,-h],[w*.42,-h],[w*.72,-h*.6],[w*.42,0],16).slice(1)];
const EAR={bear:['圓耳（熊）',1,.85],cat:['尖耳（貓、狐）',.95,1.1],rabbit:['長耳（兔）',.8,2.3],none:['不要耳朵',0,0]};
const earOpts=Object.entries(EAR).map(([k,v])=>[k,v[0]]);
function ear(type,base,id='ear',qty=4){if(type==='none')return null;const w=base*EAR[type][1],h=base*EAR[type][2],p=earShape(type,w,h);return{w,h,p,pc:{id,name:'耳朵',cut:qty,pair:1,edges:[E('curve',p,{n:[.5]}),E('base',[p[p.length-1],p[0]])]}}}
const ear3=(e,x,y,z,tilt,th,id='ear')=>[-1,1].map(s=>({shape:e.p.map(p=>[p[0],-p[1]]),th,pos:[s*x,y,z],rz:-s*tilt,cols:[id]}));

// ── 版型資料庫 ──
const N=(k,label,min,max,step,def)=>({k,label,min,max,step,def}),O=(k,label,opts,def)=>({k,label,opts,def});
const T_=[];const add=t=>T_.push(t);

add({id:'mascot',cat:'道具服',name:'整套動物布偶裝',by:['wf','fc','ft','mh','ws'],desc:'人穿的布偶裝：頭套、連身衣、手套、鞋套、尾巴一次產生。',
 params:[O('ear','耳型',earOpts,'bear'),N('ease','身體鬆份',16,60,2,28),N('scale','頭套大小 %',85,140,5,100),N('n','頭套片數',6,10,2,8),N('tail','尾巴長',0,90,5,M=>Math.round(M.height*.18/5)*5)],
 steps:['先用便宜布或無紡布把連身衣試縫一次，確認蹲、坐、抬手都不緊。','頭套先縫泡棉層，再套毛布層；網布眼睛從內側黏，嘴巴留透氣孔。','連身衣前中裝拉鍊，再接袖子、縫側縫與內側縫。','手套、鞋套、尾巴最後做，尾巴用寬帶繫在腰上，不要只縫在布上。'],
 build(M,p){const a=get('headgear').build(M,{...defs('headgear',M),ear:p.ear,scale:p.scale,n:p.n}),b=get('jumpsuit').build(M,{...defs('jumpsuit',M),ease:p.ease,hood:'no'}),c=get('mitten').build(M,defs('mitten',M)),d=get('footcover').build(M,defs('footcover',M)),L=[a,b,c,d];if(p.tail>0)L.push(get('tail').build(M,{...defs('tail',M),len:p.tail}));
  const tag=['頭','身','手','腳','尾'];return{pieces:L.flatMap((x,i)=>x.pieces.map(q=>({...q,id:i+q.id,name:tag[i]+'・'+q.name}))),checks:L.flatMap((x,i)=>x.checks.map(q=>({...q,name:tag[i]+'・'+q.name}))),solids:L.flatMap((x,i)=>x.solids.map(s=>({...s,cols:s.cols.map(k=>k==='ink'?k:i+k)}))),noHead:1,notes:L.flatMap(x=>x.notes||[])}}});

add({id:'jumpsuit',cat:'道具服',name:'連身布偶裝',by:['fc','ft','ms','mh'],desc:'寬鬆連身衣，可加兜帽和耳朵，前中拉鍊。動物裝、恐龍裝的基底。',
 params:[N('ease','身體鬆份',12,60,2,24),N('drop','襠部下降',2,20,1,M=>Math.round(M.height*.04)),O('hood','兜帽',[['yes','加兜帽'],['no','圓領']],'yes'),O('ear','耳型',earOpts,'bear'),N('cuff','袖口寬',14,50,1,M=>Math.round(M.hand*1.5)),N('hem','褲口寬',20,70,1,M=>Math.round(M.foot*1.65))],
 steps:['肩線縫合，袖子攤平車上袖窿，再一次車袖下與側縫。','左右各自縫內側縫，兩邊正面相對車後中與襠。','前中裝拉鍊：標示的拉鍊止點以上不車。','兜帽兩片車帽頂弧線（耳朵夾在中間），帽底對領圍縫合。','袖口、褲口摺 3 cm 穿鬆緊帶。'],
 build(M,p){const T=topBlock(M,{ease:Math.max(p.ease,M.hip+p.ease*.7-M.bust),neck:.8,drop:1}),W=T.W,cy=M.backWaist+M.rise+p.drop,hemY=M.backWaist+M.outleg-3;
  const LG=legs(M,{W,cy,hemY,hem:p.hem,top:f=>{const b=f?T.F:T.B;return{pre:[E('neck',b.neck),E('shoulder',b.sh,{n:[.5]}),E('armhole',b.arm,{n:[.5]})],y0:T.AD,cTop:[0,b.nd]}}});
  const zip=Math.round(cy-T.F.nd-LG[0].fk-8),P=[{id:'front',name:'前片',cut:2,pair:1,edges:LG[0].edges,marks:[{x:.3,y:T.F.nd+zip,t:'拉鍊止點',a:1}]},{id:'back',name:'後片',cut:2,pair:1,edges:LG[1].edges}];
  const sl=sleeve(M,T,{len:M.arm-1,hem:p.cuff,cap:.2,min:6});P.push(sl.pc);
  const nk=neckTotal(T),S=[],f=fig(M),B={T,hw:W},c=[...seamChecks(T,sl),chk('前後內側縫',LG[0].inseam,LG[1].inseam),chk('前後外側縫',plen(LG[0].edges[3].pts),plen(LG[1].edges[3].pts))];c.find(x=>x.name.startsWith('袖寬')).b=r1(M.upperArm+4);
  S.push(...top3(M,B,{len:cy-M.rise*.18,close:1}),...sleeve3(M,T,sl,M.arm-1,p.cuff),...leg3(M,{hipC:4*W,thigh:2*W+LG[0].fk+LG[1].fk-6,hem:p.hem,cy:f.napeY-cy,hemY:3}));
  c.push(chk('臀部鬆份足夠',4*W,M.hip+8,{min:1}));
  if(p.hood==='yes'){const h=hood(M,nk/2);P.push(h);c.push(chk('帽底 對 半領圍',elen(h,'neckH'),nk/2));S.push(hood3(M,f,'hood'));const e=ear(p.ear,M.head*.16);if(e){P.push(e.pc);S.push(...ear3(e,f.headR*.85,f.headY+(M.height-f.napeY)*.5,-1,.35,1.5))}}
  return{pieces:P,checks:c,solids:S,notes:[`前中拉鍊長約 ${zip} cm`]}}});

add({id:'headgear',cat:'道具服',name:'布偶裝頭套',by:['wf','ws'],desc:'泡棉底加毛布外層的立體頭套，附口鼻、耳朵、眼睛網布形。',
 params:[N('scale','整體大小 %',85,140,5,100),N('wide','寬度 %',80,130,5,105),N('tall','高度 %',80,130,5,100),N('foam','泡棉厚',0,5,.5,2),N('n','片數',6,10,2,8),O('ear','耳型',earOpts,'bear'),N('muz','口鼻突出',0,20,1,M=>Math.round(M.head*.14))],
 steps:['泡棉片不留縫份，邊對邊用強力膠黏成圓頭。','試戴後在眼睛位置開孔，孔要比眼睛形小 1 cm，內側貼黑色網布。','毛布片留縫份車合，套在泡棉外，頸口往內摺黏。','口鼻填棉後手縫，嘴下開透氣孔，頭頂內側加軟墊或安全帽內襯。'],
 build(M,p){const D=M.head/PI,k=p.scale/100,rx=D*.98*k*p.wide/100,rz=D*.95*k,ry=D*.98*k*p.tall/100,op=(M.head+7)/(2*PI),f=fig(M),S0=t=>sphere(rx+t,ry+t,rz+t,{open:op+t*.4,p:.88}),off=PI/2-PI/p.n;
  const A=gorePieces(S0(0),p.n,off,'泡棉頭殼',{id:'foam',mat:'泡棉',top:{abs:0},bot:{abs:0}}),B=gorePieces(S0(p.foam),p.n,off,'毛布外層',{id:'fur',bot:{abs:4}});A.pieces.forEach(q=>q.edges.forEach(e=>{e.abs=0;delete e.n}));
  const P=[...(p.foam>0?A.pieces:[]),...B.pieces],R=S0(p.foam),cy=f.headY+ry*.12,S=[{rings:R.map(r=>({p:[0,cy+r.y,0],rx:r.rx,rz:r.rz})),cols:B.map,off,seams:1}],c=[chk('相鄰片接縫最大誤差',B.bad,0),chk('頸口 套得進頭',per(R[44].rx-p.foam*.4,R[44].rz-p.foam*.4),M.head+4,{min:1}),chk('內部寬度',2*rx,D+4,{min:1}),chk('內部深度',2*rz,D*1.12+3,{min:1})];
  if(p.muz>0){const mr=rx*.46,my=-ry*.22,mz=(rz+p.foam)*.86,R2=[];for(let i=0;i<=20;i++){const t=PI/2*i/20;R2.push({y:p.muz*Math.cos(t),rx:i?mr*Math.sin(t):0,rz:i?mr*.8*Math.sin(t):0})}const m=gorePieces(R2,4,PI/4,'口鼻',{id:'muz'});P.push(...m.pieces);c.push(chk('口鼻接縫最大誤差',m.bad,0));S.push({rings:R2.map(r=>({p:[0,cy+my,mz+r.y*1.0-1],rx:r.rx,rz:r.rz})),ref:[0,1,0],cols:m.map,off:PI/4,seams:1},{rings:sphere(mr*.3,mr*.22,mr*.2).map(r=>({p:[0,cy+my+mr*.42+r.y,mz+p.muz-1.5],rx:r.rx,rz:r.rz})),cols:['ink']})}
  const ew=rx*.2,eh=ry*.26,ep=arc(0,0,1,0,2*PI,40).map(q=>[q[0]*ew,q[1]*eh]);P.push({id:'eye',name:'眼睛網布',mat:'黑色網布',cut:2,edges:[E('rim',ep)]});
  for(const s of[-1,1]){const ex=rx*.36,ey=ry*.2,ez=(rz+p.foam)*Math.sqrt(Math.max(.1,1-.36**2-.2**2))+.2;S.push({rings:sphere(ew,eh,1.6).map(r=>({p:[s*ex,cy+ey+r.y,ez],rx:r.rx,rz:r.rz})),cols:['ink']})}
  const e=ear(p.ear,rx*.72);if(e){P.push(e.pc);S.push(...ear3(e,rx*.62,cy+ry*.74+p.foam,0,.45,2.5))}
  return{pieces:P,checks:c,solids:S,noHead:1,notes:['戴頭套視野和散熱都差：每 15–20 分鐘脫下休息，小孩穿戴全程要有大人在旁。']}}});

add({id:'barrel',cat:'道具服',name:'圓滾滾身體',by:['wf','ws'],desc:'南瓜、草莓、雞蛋這類圓鼓鼓的外身，瓜瓣拼接，上下穿鬆緊帶。',
 params:[N('puff','肚子加大',20,120,5,M=>Math.round(M.waist*.8/5)*5),N('len','身長',30,110,1,M=>Math.round(M.backWaist+M.rise*.7)),N('low','最胖位置 %',35,75,5,55),N('n','片數',6,12,2,8)],
 steps:['瓜瓣依序車合，左右側縫在標示處留袖洞。','想要硬挺就在每條接縫內側車魚骨或泡棉條。','頸口與下襬摺邊穿鬆緊帶，肚子裡塞輕量鋪棉或泡泡紙。'],
 build(M,p){const f=fig(M),C=Math.max(M.waist,M.hip)+p.puff,[rx,rz]=ell(C,1.12),op=(M.head+8)/(2*PI),lo=(M.hip+12)/(2*PI),L=p.len,q=p.low/100,sw=Math.max(f.tipX*.92,op+2),R=densify([{y:0,rx:op,rz:op},{y:-L*.1,rx:lerp(op,rx,.5),rz:lerp(op,rz,.5)},{y:-L*q*.55,rx:rx*.9,rz:rz*.9},{y:-L*q,rx,rz},{y:-L*(q+1)/2,rx:lerp(rx,lo,.28),rz:lerp(rz,lo,.28)},{y:-L,rx:lo,rz:lo}],50),off=0,G=gorePieces(R,p.n,off,'瓜瓣',{id:'g',top:{abs:3},bot:{abs:3}});
  const ah=M.bust/6+6;G.pieces.forEach(pc=>{if(/A$|瓜瓣$/.test(pc.name)){const e=edge(pc,'sideL').pts.slice().reverse(),l=plen(e),a=at(e,Math.min(.4,M.shoulder*.55/l)),b=at(e,Math.min(.8,(M.shoulder*.55+ah)/l));pc.marks=[{x:a.x,y:a.y,t:'袖洞起',a:1},{x:b.x,y:b.y,t:'袖洞止',a:1}]}});
  const hem=per(lo,lo);return{pieces:[...G.pieces],checks:[chk('相鄰片接縫最大誤差',G.bad,0),chk('頸口 套得進頭',per(op,op),M.head+4,{min:1}),chk('下襬 容得下臀圍',hem,M.hip+6,{min:1})],solids:[{rings:R.map(r=>({p:[0,f.napeY+1+r.y,0],rx:r.rx,rz:r.rz})),cols:G.map,off,seams:1}],notes:['袖洞只開在左右兩側的側縫，其他接縫全車。']}}});

add({id:'mitten',cat:'道具服',name:'卡通手套',by:['wf'],desc:'比真手大一號的卡通手掌，可選連指或三指加拇指。',
 params:[O('style','手型',[['four','四指卡通手'],['mit','連指手套']],'four'),N('puff','放大 %',110,180,5,135),N('wrist','袖口深',3,16,1,6)],
 steps:['手掌手背正面相對，沿縫線車合，指縫處剪牙口到線前 2 mm。','翻面，手指尖塞少量棉花。','袖口摺邊穿鬆緊帶。'],
 build(M,p){const H=M.hand*(p.puff/100)*.98,w=M.hand*(p.puff/100)*.8,wr=Math.max(M.hand*.5+1.2,w*.62),y=v=>-v*H,x=v=>v*w;
  const pts=p.style==='mit'?[[-.42,.12],[-.52,.4],[-.5,.72],[-.3,.96],[0,1.02],[.3,.95],[.46,.72],[.46,.52],[.6,.62],[.8,.68],[.92,.58],[.84,.42],[.6,.22],[.42,.08]]:[[-.42,.12],[-.54,.38],[-.62,.66],[-.58,.88],[-.42,.93],[-.27,.84],[-.2,.62],[-.17,.7],[-.17,.93],[-.0,1.04],[.16,.93],[.17,.7],[.2,.62],[.28,.82],[.42,.92],[.58,.86],[.58,.66],[.5,.46],[.6,.5],[.78,.56],[.9,.47],[.84,.33],[.62,.18],[.42,.06]];
  const q=pts.map(a=>[x(a[0]),y(a[1])]),c0=[-wr/2,p.wrist],c1=[wr/2,p.wrist],o=spline([[-wr/2,1],...q,[wr/2,1]],false,8);
  const f=fig(M),pc={id:'hand',name:'手掌／手背',cut:4,pair:1,edges:[E('curve',[c0,...o,c1]),E('cuff',[c1,c0],{abs:3})]};
  const S=[-1,1].map(s=>{const L=M.arm+1;return{shape:[c0,...o,c1].map(a=>[s*a[0],-a[1]]),th:M.hand*.28,pos:[s*(f.tipX-1.5+f.d[0]*L),f.tipY-1.5+f.d[1]*L,0],rz:PI-s*-.62*1,flat:1,cols:['hand']}});
  return{pieces:[pc],checks:[chk('掌寬 容得下手',w*(p.style==='mit'?.96:1.1),M.hand*.5+3,{min:1}),chk('袖口 套得進手',wr*2,M.hand*1.0+2,{min:1})],solids:S}}});

add({id:'footcover',cat:'道具服',name:'卡通大腳鞋套',by:['wf'],desc:'套在鞋子外面的圓頭大腳，鞋底用防滑布。',
 params:[N('puff','加大',2,14,1,M=>Math.round(M.foot*.2)),N('high','腳背高',8,30,1,M=>Math.round(M.foot*.52)),N('top','筒高',4,30,1,8)],
 steps:['左右側片車腳背中線與後跟。','側片下緣對準鞋底一圈車合（前後中心記號對齊）。','鞋頭塞泡棉，鞋底貼防滑片，腳踝穿鬆緊帶。'],
 build(M,p){const L=M.foot+2.5+p.puff,w=M.foot*.42+p.puff*.8,sole=[];for(let i=0;i<=72;i++){const t=PI/2+2*PI*i/72,s=Math.sin(t),wd=w/2*(.98+.08*s);sole.push([wd*Math.cos(t),-L/2*s])}
  const hp=plen(sole)/2,an=M.foot*.95+4,H=p.high,a=an/2,T=H+p.top;
  const pc={id:'side',name:'鞋側片',cut:4,pair:1,edges:[E('soleEdge',[[0,0],[hp,0]],{n:[.5]}),E('heel',bez([hp,0],[hp+1,-H*.4],[hp-.5,-H*.8],[hp-.5,-T]),{n:[.5]}),E('ankle',[[hp-.5,-T],[hp-.5-a,-T]],{abs:3}),E('toe',[[hp-.5-a,-T],...bez([hp-.5-a,-H],[hp*.42,-H*1.0],[-1.5,-H*.95],[0,0])],{n:[.5]})]};
  const f=fig(M),x=ell(M.hip)[0]*.5+1,S=[];for(const s of[-1,1])S.push({rings:sphere(w*.52,H*.92,L*.5).filter(r=>r.y>=-H*.15).map(r=>({p:[s*x*1.12,H*.12+r.y*.85,L*.18],rx:r.rx,rz:r.rz})),cols:['side']},{rings:[{p:[s*x*1.06,H*.4,0],rx:an/5.6,rz:an/5.6},{p:[s*x*1.03,T,0],rx:an/6.28,rz:an/6.28}],cols:['side']});
  return{pieces:[{id:'sole',name:'鞋底',mat:'防滑布',cut:2,edges:[E('sole1',sole.slice(0,37),{n:[.5]}),E('sole2',sole.slice(36),{n:[.5]})]},pc],checks:[chk('側片下緣 對 半圈鞋底',hp,elen(pc,'soleEdge')),chk('鞋底 比腳長',L,M.foot+3,{min:1}),chk('腳踝口 套得進腳',an,M.foot*.95+2,{min:1})],solids:S}}});

add({id:'tail',cat:'道具服',name:'尾巴',by:['wf'],desc:'可調彎度和粗細的填充尾巴，根部有腰帶環。',
 params:[N('len','長度',10,140,5,M=>Math.round(M.height*.35/5)*5),N('thick','最粗處圓周',12,90,2,M=>Math.round(M.height*.2/2)*2),N('bend','彎度',-60,90,5,35),N('fat','最粗位置 %',10,80,5,45)],
 steps:['兩片正面相對車合弧線，根部留口。','翻面塞棉，長尾巴中間放一條軟骨架。','根部車底片，縫上兩條腰帶環。'],
 build(M,p){const n=30,C=[],q=p.fat/100,wf=t=>p.thick/2*(t<q?lerp(.6,1,Math.sin(t/q*PI/2)):Math.pow(Math.cos((t-q)/(1-q)*PI/2),.75)),L=p.len/n;let x=0,y=0,a=0;const U=[],D=[];
  for(let i=0;i<=n;i++){const t=i/n;a=p.bend/180*PI*Math.sin(t*PI*.9)*1.1;C.push([x,y]);const w=wf(t)/2;U.push([x+Math.sin(a)*w,y-Math.cos(a)*w]);D.push([x-Math.sin(a)*w,y+Math.cos(a)*w]);x+=Math.cos(a)*L;y-=Math.sin(a)*L*-1}
  U[n]=D[n]=C[n];const b=wf(0),cr=b*2/(2*PI),f=fig(M);
  const pc={id:'tail',name:'尾巴側片',cut:2,pair:1,edges:[E('up',U,{n:[.5]}),E('low',D.slice().reverse(),{n:[.5]}),E('root',[D[0],U[0]])]};
  return{pieces:[pc,{id:'base',name:'尾根底片',cut:1,edges:[E('rim',arc(0,0,cr,0,2*PI,40))]},rect('loop','腰帶環',6,14,2)],checks:[chk('尾根一圈 對 底片圓周',b*2,2*PI*cr,{tol:.3})],solids:[{rings:C.map((c,i)=>({p:[0,f.waistY-M.rise*.35-c[0]*.75+c[1]*.25,-ell(M.hip)[1]-2-c[0]*.6-c[1]*.35],rx:Math.max(.05,wf(i/n)*2/(2*PI)),rz:Math.max(.05,wf(i/n)*2/(2*PI))})),ref:[1,0,0],cols:['tail']}]}}});

add({id:'tunic',cat:'衣服',name:'寬鬆上衣',by:['fc','ms'],desc:'最基本的無褶上衣，戲服、制服、精靈裝都能從它改。',
 params:[N('ease','胸圍鬆份',6,40,1,14),N('len','衣長',25,110,1,M=>Math.round(M.backWaist+M.rise*.75)),N('flare','下襬加寬',0,20,.5,2),N('neck','領口加大',0,5,.5,1),N('sl','袖長',8,75,1,M=>Math.round(M.arm)),N('cuff','袖口寬',14,60,1,M=>Math.round(M.upperArm+3))],
 steps:['肩線縫合，領口滾邊。','袖子攤平對準袖窿車合（中央記號對肩線）。','一次車完袖下到側縫，最後摺下襬和袖口。'],
 build(M,p){const B=bodice(M,{...p,drop:.5}),sl=sleeve(M,B.T,{len:p.sl,hem:p.cuff}),nk=neckTotal(B.T),need=M.head+3,slit=nk<need?Math.ceil((need-nk)/2+1):0,c=[...seamChecks(B.T,sl),chk('前後側縫',elen(B.P[0],'side'),elen(B.P[1],'side')),chk('胸圍鬆份足夠',4*B.T.W,M.bust+6,{min:1}),chk('領圍＋開衩 套得進頭',nk+2*slit,M.head+2,{min:1})];c.find(x=>x.name.startsWith('袖寬')).b=r1(M.upperArm+4);
  if(slit)B.P[1].marks=[{x:.3,y:B.T.B.nd+slit,t:'後開衩止點',a:1}];
  return{pieces:[...B.P,sl.pc],checks:c,solids:[...top3(M,B,p),...sleeve3(M,B.T,sl,p.sl,p.cuff)],notes:slit?[`領口比頭圍小，後中要開衩 ${slit} cm，或把「領口加大」調高。`]:[]}}});

add({id:'robe',cat:'衣服',name:'長袍（巫師、僧侶、古裝）',by:['fc','ms','mh'],desc:'大袖長袍，前開襟，可加兜帽。',
 params:[N('ease','胸圍鬆份',14,50,1,22),N('len','衣長',50,160,1,M=>Math.round(M.outleg+M.backWaist-8)),N('flare','下襬加寬',2,30,1,10),N('cuff','袖口寬',30,120,2,M=>Math.round(M.upperArm*2)),O('hood','兜帽',[['yes','加兜帽'],['no','圓領']],'yes')],
 steps:['肩線縫合，接袖子，再車袖下與側縫。','前襟兩側各摺 3 cm，裝暗釦或綁帶。','兜帽車好後對領圍縫合，最後摺下襬。'],
 build(M,p){const B=bodice(M,{...p,open:'front',drop:1,neck:.6}),L=M.arm+2,sl=sleeve(M,B.T,{len:L,hem:p.cuff,cap:.2,min:8}),nk=neckTotal(B.T),f=fig(M),c=[...seamChecks(B.T,sl),chk('前後側縫',elen(B.P[0],'side'),elen(B.P[1],'side')),chk('下襬 走得開',4*B.hw,M.height*.62,{min:1}),chk('衣長不拖地',M.outleg+M.backWaist-2,p.len,{min:1})],P=[...B.P,sl.pc],S=[...top3(M,B,{...p,gap:.1}),...sleeve3(M,B.T,sl,L,p.cuff)];c.find(x=>x.name.startsWith('袖寬')).b=r1(M.upperArm+4);
  if(p.hood==='yes'){const h=hood(M,nk/2,{extra:2});P.push(h);c.push(chk('帽底 對 半領圍',elen(h,'neckH'),nk/2));S.push(hood3(M,f,'hood'))}
  return{pieces:P,checks:c,solids:S}}});

add({id:'vest',cat:'衣服',name:'背心',by:['fc'],desc:'前開背心，海盜、獵人、管家都用得到。',
 params:[N('ease','胸圍鬆份',6,30,1,10),N('len','衣長',25,90,1,M=>Math.round(M.backWaist+6)),N('deep','前領加深',0,25,1,M=>Math.round(M.backWaist*.3)),N('flare','下襬加寬',0,15,.5,.5)],
 steps:['表布與裡布各自縫肩線。','表裡正面相對車前襟、領圍、袖窿，從肩部翻出。','車側縫與下襬，前襟釘釦。'],
 build(M,p){const B=bodice(M,{...p,open:'front',openSa:3,neck:.5,hem:2.5}),c=[...seamChecks(B.T),chk('前後側縫',elen(B.P[0],'side'),elen(B.P[1],'side')),chk('胸圍鬆份足夠',4*B.T.W,M.bust+6,{min:1})];return{pieces:B.P,checks:c,solids:top3(M,B,{...p,gap:.16})}}});

add({id:'pants',cat:'衣服',name:'鬆緊帶長褲',by:['ft'],desc:'無拉鍊的寬鬆褲，調短就是燈籠褲或短褲。',
 params:[N('ease','臀圍鬆份',6,50,1,14),N('len','褲長',20,115,1,M=>Math.round(M.outleg-3)),N('hem','褲口寬',18,90,1,M=>Math.round(M.foot*1.6)),N('drop','襠部下降',0,20,1,2),N('band','腰頭摺份',2,8,.5,4)],
 steps:['每條腿先車外側縫，再車內側縫。','兩條腿套在一起，車前襠到後襠一整圈。','腰頭往內摺，穿鬆緊帶（長度約腰圍減 5 cm）。'],
 build(M,p){const W=(M.hip+p.ease)/4,cy=M.rise+p.drop,hemY=Math.max(cy+12,p.len),LG=legs(M,{W,cy,hemY,hem:Math.min(p.hem,(4*W)*.9),top:f=>({pre:[E('waist',[[f?0:1.5,f?.6:-2.2],[W,0]],{abs:p.band})],sideTop:[W,0],y0:M.rise*.6,cTop:[f?0:1.5,f?.6:-2.2]})}),f=fig(M);
  const P=[{id:'front',name:'前褲片',cut:2,pair:1,edges:LG[0].edges},{id:'back',name:'後褲片',cut:2,pair:1,edges:LG[1].edges}],[a,b]=ell(4*W),[wa,wb]=ell(M.waist+4);
  return{pieces:P,checks:[chk('前後內側縫',LG[0].inseam,LG[1].inseam),chk('前後外側縫',elen(P[0],'outseam'),elen(P[1],'outseam')),chk('褲腰 拉得過臀部',4*W-3,M.hip+2,{min:1}),chk('大腿 容得下',2*W+LG[0].fk+LG[1].fk,M.hip*.6+6,{min:1})],solids:[{rings:[{p:[0,f.crotchY-p.drop+1,0],rx:a*.94,rz:b*.9},{p:[0,f.hipY,0],rx:a,rz:b},{p:[0,f.waistY,0],rx:wa,rz:wb}],cols:['front','back']},...leg3(M,{hipC:4*W,thigh:2*W+LG[0].fk+LG[1].fk-5,hem:Math.min(p.hem,4*W*.9),cy:f.crotchY-p.drop,hemY:M.outleg-hemY})]}}});

add({id:'skirt',cat:'衣服',name:'圓裙',by:['fc'],desc:'全圓、半圓、四分之三圓裙。公主裙、舞衣都從這裡開始。',
 params:[O('frac','圓的比例',[[1,'全圓（最蓬）'],[.75,'四分之三圓'],[.5,'半圓']],1),N('len','裙長',15,110,1,M=>Math.round(M.outleg*.5)),N('band','腰頭寬',2,8,.5,3)],
 steps:['裙片接合側縫，留一邊裝拉鍊；要穿鬆緊帶就把腰圍加到臀圍。','掛一晚讓斜布紋垂下，再修齊下襬。','接腰頭。'],
 build(M,p){const fr=+p.frac,w=M.waist+2,r=w/(2*PI*fr),two=fr>.5,half=fr*PI*(two?.5:1),a=[],q=[[0,0]];const A=half,pc={id:'skirt',name:'裙片',cut:two?2:1,edges:[E('waist',arc(0,0,r,PI/2,PI/2-A,40).map(v=>v),{n:[.5]}),E('seam',[[r*Math.cos(PI/2-A),r*Math.sin(PI/2-A)],[(r+p.len)*Math.cos(PI/2-A),(r+p.len)*Math.sin(PI/2-A)]],{n:[.5]}),E('hem',arc(0,0,r+p.len,PI/2-A,PI/2,60),{abs:1.5}),E('fold',[[0,r+p.len],[0,r]],{fold:1})]},b=rect('band','腰頭',w/2+1.5,p.band*2,1,{d:{fold:1},x:{lines:[{pts:[[0,p.band],[w/2+1.5,p.band]],k:'dash'}]}}),f=fig(M),R=[],[x,z]=ell(w),h=(r+p.len);
  for(let i=0;i<=10;i++){const t=i/10,o=p.len*(.18+.3*fr)*Math.pow(t,.8);R.push({p:[0,f.waistY-p.len*t*(1-.12*fr*t),0],rx:x+o,rz:z+o,wave:[Math.round(8+fr*6),t*p.len*.045*fr]})}
  return{pieces:[pc,b],checks:[chk('裙片腰線 對 腰頭',elen(pc,'waist')*2*pc.cut,w),chk('裙長不拖地',M.outleg-2,p.len,{min:1})],solids:[{rings:R,cols:['skirt']},{rings:[{p:[0,f.waistY-.5,0],rx:x+.3,rz:z+.3},{p:[0,f.waistY+p.band,0],rx:x+.3,rz:z+.3}],cols:['band']}]}}});

add({id:'cape',cat:'衣服',name:'斗篷',by:['mh','fc'],desc:'圓形斗篷，可加兜帽。小紅帽、吸血鬼、超人。',
 params:[N('len','長度',30,150,1,M=>Math.round((M.outleg+M.backWaist)*.7)),O('frac','下襬寬度',[[.5,'半圓'],[.75,'四分之三圓'],[1,'全圓']],.75),O('hood','兜帽',[['yes','加兜帽'],['no','不加']],'yes')],
 steps:['後中若布寬不夠就加縫份拼接。','兜帽車帽頂弧線後對領圍縫合。','前緣摺邊，領口裝釦。孩童款用魔鬼氈或按釦，不要用長綁帶。'],
 build(M,p){const fr=+p.frac,nk=M.neck+4,r=nk/(2*PI*fr),A=fr*PI,R0=r+p.len,seg=A>PI/2+.01?2:1,a=A/seg,mk=(i)=>({id:'cape'+(i||''),name:seg>1?(i?'斗篷前側片':'斗篷後片'):'斗篷後片',cut:i?2:1,pair:!!i,edges:[E('neck',arc(0,0,r,PI/2,PI/2-a,36),{n:[.5]}),E(i||seg<2?'front':'seam',[[r*Math.cos(PI/2-a),r*Math.sin(PI/2-a)],[R0*Math.cos(PI/2-a),R0*Math.sin(PI/2-a)]],i||seg<2?{abs:2}:{n:[.5]}),E('hem',arc(0,0,R0,PI/2-a,PI/2,54),{abs:1.5}),E(i?'seam':'fold',[[0,R0],[0,r]],i?{n:[.5]}:{fold:1})]}),P=seg>1?[mk(0),mk(1)]:[mk(0)],f=fig(M),S=[],n=12,cols=seg>1?['cape1','cape','cape','cape1']:['cape'];
  const sh=f.tipX+2,R=[{p:[0,f.napeY+1.5,0],rx:M.neck/5.6,rz:M.neck/5.6},{p:[0,f.tipY+1.5,0],rx:sh*.93,rz:M.bust*.13}];for(let i=1;i<=n;i++){const t=i/n;R.push({p:[0,f.tipY-(p.len-M.shoulder)*t,0],rx:sh*1.12+p.len*.22*fr*t,rz:M.bust*.17+p.len*.24*fr*t,wave:[9,t*p.len*.03]})}S.push({rings:R,cols,arc:[PI/2+.32,PI*2.5-.32]});
  const c=[chk('領口弧線 對 領圍',P.reduce((s,q)=>s+elen(q,'neck')*2,0),nk)];if(p.hood==='yes'){const h=hood(M,nk/2,{extra:3});P.push(h);c.push(chk('帽底 對 半領圍',elen(h,'neckH'),nk/2));S.push(hood3(M,f,'hood'))}c.push(chk('長度不拖地',M.outleg+M.backWaist-4,p.len,{min:1}));
  return{pieces:P,checks:c,solids:S}}});

add({id:'wizard',cat:'衣服',name:'尖帽',by:['fc'],desc:'圓錐帽身加圓帽簷，巫師、女巫、精靈。',
 params:[N('high','帽高',12,70,1,M=>Math.round(M.head*.6)),N('brim','帽簷寬',0,25,1,M=>Math.round(M.head*.16))],
 steps:['帽身燙硬襯，車後中成圓錐。','兩片帽簷夾硬襯，車外圈翻面。','帽身下緣對帽簷內圈縫合。'],
 build(M,p){const C=M.head+1.5,r=C/(2*PI),s=hyp(p.high,r),A=C/s,h=A/2,pc={id:'cone',name:'帽身',mat:'布＋硬襯',cut:1,edges:[E('back1',[[0,0],[s*Math.sin(h),s*Math.cos(h)]],{n:[.5]}),E('rim',arc(0,0,s,PI/2-h,PI/2+h,50),{n:[.5]}),E('back2',[[-s*Math.sin(h),s*Math.cos(h)],[0,0]],{n:[.5]})]},P=[pc],f=fig(M),y=f.headY+(M.height-f.napeY)*.2,S=[{rings:[{p:[0,y,0],rx:r*.95,rz:r*1.05},{p:[0,y+p.high*.5,0],rx:r*.48,rz:r*.52},{p:[0,y+p.high,0],rx:.1,rz:.1}],cols:['cone']}],c=[chk('帽身下緣 對 頭圍',elen(pc,'rim'),C),chk('後中兩邊',elen(pc,'back1'),elen(pc,'back2'))];
  if(p.brim>0){const R=r+p.brim;P.push({id:'brim',name:'帽簷',mat:'布＋硬襯',cut:2,edges:[E('in',arc(0,0,r,PI/2,-PI/2,40),{n:[.5]}),E('fold2',[[0,-r],[0,-R]],{fold:1}),E('out',arc(0,0,R,-PI/2,PI/2,60),{}),E('fold',[[0,R],[0,r]],{fold:1})]});c.push(chk('帽簷內圈 對 帽身',2*plen(P[1].edges[0].pts),elen(pc,'rim'),{tol:.3}));S.push({rings:[{p:[0,y+.2,0],rx:r*.95,rz:r*1.05},{p:[0,y-1.5,0],rx:R*.97,rz:R*1.02}],cols:['brim']})}
  return{pieces:P,checks:c,solids:S}}});

add({id:'plush',cat:'布偶',name:'坐姿布偶（熊、貓、兔）',by:['ws','tb'],desc:'立體頭、梨形身體、四肢、耳朵的填充布偶，輸入完成高度即可。',plush:1,
 params:[N('h','完成高度',12,150,1,30),N('headp','頭的比例 %',35,60,1,48),N('fat','胖瘦 %',70,140,5,100),O('ear','耳型',earOpts,'bear'),N('n','片數',4,8,2,6)],
 steps:['先縫耳朵、手、腳並翻面塞棉。','頭的瓜瓣車成球，耳朵夾在接縫裡，留 5 cm 返口。','身體瓜瓣車合，手腳夾進左右側縫。','塞棉後用藏針縫接頭與身體，縫合返口。眼睛用刺繡最安全。'],
 build(M,p){const H=p.h,hh=H*p.headp/100,k=p.fat/100,bh=H-hh*.93,hr=hh*.54,off=PI/2-PI/p.n,hR=sphere(hr*1.06,hh/2,hr*.94),A=gorePieces(hR,p.n,off,'頭',{id:'h'}),bw=hh*.4*k,op=bw*.5,bR=densify([{y:bh,rx:op,rz:op},{y:bh*.72,rx:bw*.78,rz:bw*.74},{y:bh*.35,rx:bw,rz:bw*.94},{y:bh*.08,rx:bw*.72,rz:bw*.7},{y:0,rx:0,rz:0}],44),B=gorePieces(bR,p.n,off,'身體',{id:'b'});
  const limb=(id,name,L,w0,w1,c)=>{const pts=[...bez([-w0/2,0],[-w0/2,L*.4],[-w1/2-w1*.06,L*.6],[-w1/2,L-w1*.45],14),...bez([-w1/2,L-w1*.45],[-w1*.5,L+w1*.08],[w1*.5,L+w1*.08],[w1/2,L-w1*.45],18).slice(1),...bez([w1/2,L-w1*.45],[w1/2+w1*.06,L*.6],[w0/2,L*.4],[w0/2,0],14).slice(1)];return{id,name,cut:c,pair:1,edges:[E('curve',pts,{n:[.5]}),E('open',[[w0/2,0],[-w0/2,0]])]}};
  const aL=bh*.72,aw=bw*.62,lL=bh*.72,lw=bw*.78,P=[...A.pieces,...B.pieces,limb('arm','手',aL,aw*.8,aw,4),limb('leg','腳',lL,lw*.8,lw,4)],e=ear(p.ear,hr*.62),S=[];if(e)P.push(e.pc);
  const hy=bh+hh/2-hh*.07;S.push({rings:hR.map(r=>({p:[0,hy+r.y,0],rx:r.rx,rz:r.rz})),cols:A.map,off,seams:1},{rings:bR.map(r=>({p:[0,r.y,0],rx:r.rx,rz:r.rz})),cols:B.map,off,seams:1});
  for(const s of[-1,1]){const tube=(o,d,L,r0,r1,c,ref)=>S.push({rings:[[0,.7*r0],[.15,r0],[.65,r1],[.8,r1],[.9,r1*.8],[.97,r1*.45],[1,.02]].map(([t,r])=>({p:o.map((v,i)=>v+d[i]*L*t),rx:r,rz:r})),cols:[c],ref});tube([s*bw*.72,bh*.8,bw*.1],[s*.62,-.7,.35],aL,aw*.26,aw*.32,'arm');tube([s*bw*.5,lw*.32,bw*.35],[s*.42,0,.9],lL,lw*.27,lw*.33,'leg',[0,1,0]);
   S.push({rings:sphere(hr*.085,hr*.1,hr*.06).map(r=>({p:[s*hr*.38,hy+hh*.03+r.y,hr*.87],rx:r.rx,rz:r.rz})),cols:['ink']})}
  S.push({rings:sphere(hr*.13,hr*.09,hr*.08).map(r=>({p:[0,hy-hh*.1+r.y,hr*.93],rx:r.rx,rz:r.rz})),cols:['ink']});
  if(e)S.push(...ear3(e,hr*.66,hy+hh*.36,0,.42,hr*.12));
  return{pieces:P,checks:[chk('頭部接縫最大誤差',A.bad,0),chk('身體接縫最大誤差',B.bad,0)],solids:S,noBody:1,notes:['給三歲以下孩子的布偶不要用釦子或塑膠眼珠，改用刺繡。','塞棉後會鼓起來，實際寬度會和 3D 圖略有差異。']}}});

add({id:'flat',cat:'布偶',name:'扁平抱枕娃娃',by:['ws'],desc:'前後兩片的人形娃娃，最適合新手和小孩一起做。',plush:1,
 params:[N('h','完成高度',12,120,1,32),N('fat','胖瘦 %',70,140,5,100),O('ear','耳型',earOpts,'cat')],
 steps:['臉部五官先繡或貼在前片。','前後片正面相對車一圈，側邊留 6 cm 返口。','弧線剪牙口，翻面塞棉，藏針縫收口。'],
 build(M,p){const H=p.h,w=H*.5*p.fat/100,half=[[0,0],[.42,.03],[.62,.16],[.6,.3],[.36,.4],[.42,.45],[.75,.47],[.95,.54],[.88,.62],[.52,.61],[.5,.72],[.6,.86],[.55,.97],[.3,1],[.1,.93],[0,.84]],R=half.map(a=>[a[0]*w,a[1]*H]),o=spline(R,false,9);const pc={id:'body',name:'娃娃身體',cut:2,edges:[E('curve',o,{n:[.5]}),E('fold',[[0,.84*H],[0,0]],{fold:1})]},e=ear(p.ear,w*.42),P=[pc],full=[...o,...o.slice(1,-1).reverse().map(a=>[-a[0],a[1]])],S=[{shape:full.map(a=>[a[0],H-a[1]]),th:w*.34,pos:[0,0,0],rz:0,cols:['body']}];if(e){P.push(e.pc);S.push(...ear3(e,w*.4,H*.95,0,.4,w*.08))}
  for(const s of[-1,1])S.push({rings:sphere(w*.045,w*.055,w*.03).map(r=>({p:[s*w*.22,H*.8+r.y,w*.245],rx:r.rx,rz:r.rz})),cols:['ink']});
  return{pieces:P,checks:[chk('紙樣高度 對 完成高度',bbox(o).h,H,{tol:.6})],solids:S,noBody:1,notes:['留返口 6 cm。塞棉後寬度大約會縮一成。']}}});

add({id:'ball',cat:'布偶',name:'球形布偶',by:['tb','ws'],desc:'球、蛋、水滴。角色頭、抱枕、道具水果都能用。',plush:1,
 params:[N('d','寬',5,120,1,25),N('high','高',5,140,1,25),N('n','片數',4,12,1,6)],
 steps:['每三片先車成半球，再把兩半合起來。','留 5 cm 返口，翻面塞棉後藏針縫。'],
 build(M,p){const R=sphere(p.d/2,p.high/2,p.d/2),off=PI/2-PI/p.n,G=gorePieces(R,p.n,off,'瓜瓣',{id:'g'});return{pieces:G.pieces,checks:[chk('接縫最大誤差',G.bad,0),chk('各片最寬處加總 對 圓周',G.G.reduce((s,g)=>s+Math.max(...g.w),0),PI*p.d,{tol:.4})],solids:[{rings:R.map(r=>({p:[0,p.high/2+r.y,0],rx:r.rx,rz:r.rz})),cols:G.map,off,seams:1}],noBody:1}}});

add({id:'free',cat:'3D 自訂',name:'自己捏 3D 造型',by:['tb','ws'],desc:'拖曳輪廓點捏出任何圓轉造型，自動攤平成紙樣。',plush:1,free:1,
 params:[N('high','高',8,200,1,40),N('d','最寬處',6,200,1,36),N('deep','前後厚度 %',50,130,5,100),N('n','片數',4,12,1,8)],
 steps:['依序車合各片。上下端寬度不是零的地方會留開口，可以穿鬆緊帶或補底片。','大型道具用泡棉做時，縫份設 0，邊對邊黏合。'],
 build(M,p){const f=p.prof||PROF,L=f.length-1,mx=Math.max(...f,.05),R=densify(f.map((v,i)=>({y:p.high*(1-i/L),rx:v/mx*p.d/2,rz:v/mx*p.d/2*p.deep/100})),48);const off=PI/2-PI/p.n,G=gorePieces(R,p.n,off,'立體片',{id:'g'});const P=G.pieces,z=R.length-1,cap=(r,n)=>{if(per(r.rx,r.rz)>1){P.push({id:n==='上'?'capT':'capB',name:n+'蓋片（要封口時用）',cut:1,edges:[E('rim',arc(0,0,1,0,2*PI,48).map(q=>[q[0]*r.rx,q[1]*r.rz]))]})}};cap(R[0],'上');cap(R[z],'下');return{pieces:P,checks:[chk('相鄰片接縫最大誤差',G.bad,0)],solids:[{rings:R.map(r=>({p:[0,r.y,0],rx:r.rx,rz:r.rz})),cols:G.map,off,seams:1}],noBody:1}}});
const PROF=[0,.62,.9,1,.94,.74,.5,.42,.6,.55];
// 編號、裁切線、每條邊的尺寸標示
function finish(ps,sa){ps.forEach((q,i)=>{q.no=i+1;q.out=outline(q);q.cutp=cutline(q,q.mat==='泡棉'?0:sa);q.bb=bbox(q.cutp);const s=area(q.out)>0?1:-1;
 q.dims=q.edges.map(e=>{const l=plen(e.pts);if(l<3)return null;const a=at(e.pts,.3);return{x:a.x-a.dy*s*.75,y:a.y+a.dx*s*.75,t:(e.seam?e.seam+' ':'')+l.toFixed(1),dx:a.dx,dy:a.dy}}).filter(Boolean)})}
const get=id=>T_.find(t=>t.id===id),defs=(id,M)=>Object.fromEntries(get(id).params.map(q=>[q.k,typeof q.def==='function'?Math.max(q.min,Math.min(q.max,q.def(M))):q.def]));
function make(id,M,p,sa=1){const t=get(id),r=t.build(M,{...defs(id,M),...p});r.notes=r.notes||[];
 finish(r.pieces,sa);
 // 同一人的基本布料估算：展開面積 × 1.3 損耗
 r.fabric=r.pieces.reduce((s,q)=>s+(q.mat==='泡棉'||q.mat==='黑色網布'?0:Math.abs(area(q.cutp))*q.cut*(q.edges.filter(e=>e.fold).length?2:1)),0)*1.3/150;
 return r}
if(typeof module!=='undefined')module.exports={T_,make,defs,elen,plen,area,outline,cutline,gores,sphere,fig,mannequin,edge};
