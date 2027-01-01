{
const $=i=>document.getElementById(i),KEY='costume-draft-v1';
let S={t:'mascot',g:'kid',k:110,h:{},own:{},p:{},sa:1,paper:'A4',body:true,look:null,part:null,pp:{}};
try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
if(!get(S.t))S.t='mascot';if(!SIZES[S.g])S.g='kid';
const PAL=['#ffd97a','#ff9f8a','#9fd0ff','#ffffff','#f7b8d4','#b8e0d0','#d6c4f5','#ffc48c'];
let R=null,M=null,est={},sel=null,view=null;
const body=()=>{const x=sizeFrom(S.g,+S.k,S.g==='kid'?null:+S.h[S.g]||null);let m={...x.m};const o=S.own;
 // 自己填的主要尺寸要先帶入，再重新推估其餘欄位
 for(const k in o)m[k]=o[k];for(const k in x.est)if(o[k]==null)delete m[k];est=fill(m,S.g);return m};
const sizeName=()=>S.g==='kid'?`孩童 ${S.k} cm`:`${SIZES[S.g].label} ${S.k} 號（身高 ${M.height} cm）`;
// 目前打的是哪個「我的版型」（mypatterns.js）；沒有時是 null
const mn=()=>{const m=S.mine&&Mine.find(S.mine);return m&&m.pat&&m.pat.t===S.t&&!pt()?m:null};
// 換身材時，版型帶來的長度跟著換算；自己改過的選項不動
function refit(){const m=mn();if(!m)return;const n=Mine.params(m,body()),o=S.mb||{},p=S.p[S.t]=S.p[S.t]||{};for(const k in n)if(p[k]===undefined||p[k]===o[k])p[k]=n[k];S.mb=n}
function useMine(id){const m=Mine.find(id);if(!m||!m.pat||!get(m.pat.t))return;if(S.part){S.part=null;S.look=null}S.mine=id;S.mb={};S.t=m.pat.t;S.p[S.t]={};sel=null;say('');all();location.hash='make';route();scrollTo(0,0)}
const title=()=>mn()?`${mn().title}　${sizeName()}`:pt()?`${Looks.get(S.look).title}・${pt().name}　${sizeName()}`:get(S.t).plush?get(S.t).name:`${get(S.t).name}　${sizeName()}`;
// 目前打的是哪個 cosplay 角色的哪個部件；沒有選角色時是 undefined
const pt=()=>{const c=Looks.get(S.look);return c&&c.parts.find(p=>p.id===S.part&&p.pat&&p.pat.t===S.t)};
const say=s=>$('msg').textContent=s;
function calc(keep){M=body();const t=get(S.t);try{R=make(S.t,M,S.p[S.t]||{},+S.sa)}catch(e){console.error(e);say('這組尺寸算不出紙樣，請檢查有沒有填錯數字。');return}
 const ids=[...new Set(R.pieces.map(q=>q.id))],col=Object.fromEntries(ids.map((q,i)=>[q,PAL[i%PAL.length]]));
 if(t.id==='mascot')ids.forEach(q=>col[q]=/^0(foam|eye)/.test(q)?'#fff':/muz/.test(q)?'#fff1c9':/^0/.test(q)?(+q.slice(-1)%2?'#f9bd4e':'#ffcc66'):/^1/.test(q)?(/back/.test(q)?'#f2a93b':'#ffc659'):/^[23]/.test(q)?'#ff9f8a':'#f2a93b');
 if(R.tint)ids.forEach(q=>{const k=Object.keys(R.tint).find(k=>q.startsWith(k));if(k)col[q]=R.tint[k]});
 if(view){const b=S.body&&!R.noBody?mannequin(R.arm?{...M,_arm:R.arm}:M,{noHead:R.noHead}):[];view.set(R.solids,b,col,keep)}
 const L=nest(R.pieces,Math.max(...R.pieces.map(q=>q.bb.w),Math.sqrt(R.pieces.reduce((s,q)=>s+q.bb.w*q.bb.h,0)*1.55)));$('v2').innerHTML=`<svg viewBox="-1 -1 ${L.W+2} ${L.H+2}">${svgPieces(L.items,col,{tab:1,dim:1,fs:Math.max(2,L.H/22),f:Math.max(1,L.H/70)})}</svg>`;
 const n=S.paper==='big'?1:tiles(R.pieces,S.paper).T.length+1;$('sum').innerHTML=`${esc(title())}<small>${R.pieces.length} 種版片，共裁 ${R.pieces.reduce((s,q)=>s+q.cut,0)} 片。${S.paper==='big'?'一張大圖':n+' 頁 '+S.paper}。150 cm 幅寬的布約 ${Math.max(.3,Math.ceil(R.fabric/10)/10)} 公尺（粗估）</small>`;
 $('checks').innerHTML=R.checks.map(c=>`<li class="${c.ok?'':'no'}"><span>${c.ok?'✓':'✕'}</span><span>${esc(c.name)}${c.note?'<br>'+esc(c.note):''}</span><span>${c.b===0?c.a+' cm':c.a+(c.min?(c.ok?' ≥ ':' ＜ '):(c.ok?' ＝ ':' ≠ '))+c.b}</span></li>`).join('');
 $('notes').innerHTML=R.notes.map(s=>`<p>${esc(s)}</p>`).join('')+(mn()?`<p><b>我的版型</b><br><button data-see="${esc(S.mine)}">看原圖和說明</button></p>`:srcNote(get(S.t),1));Mine.badge(mn());pick(R.pieces.some(q=>q.id===sel)?sel:null);
 if(pt())S.pp[S.look+'/'+S.part]=S.p[S.t]||{};
 try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function pick(id){sel=id;const q=R&&R.pieces.find(q=>q.id===id);document.querySelectorAll('#v2 .pc').forEach(g=>g.classList.toggle('on',g.dataset.id===id));view&&view.hi(id);$('picked').textContent=q?`${q.no} ${q.name}：${cutText(q)}，${q.bb.w.toFixed(1)} × ${q.bb.h.toFixed(1)} cm`:'點一片版片，左邊的 3D 會標出它的位置'}
// 款式分類：新增版型時，把 id 加進對應的一行；沒列到的會自動歸在「其他」
const GROUPS=[['人穿布偶裝','mascot jumpsuit headgear barrel mitten footcover tail'],['上衣與長衫','tunic vest ac02 ac11 ac14'],['洋裝與裙子','skirt ac01 ac03 ac04 ac06 ac07 ac10'],['褲裝與套裝','pants ac05 ac08 ac09 ac12 ac13'],['長袍、斗篷、帽子','robe cape wizard'],['cosplay','haori uniform pleat legwear zori wig sword'],['布偶與自訂造型','plush flat ball free']].map(([n,l])=>[n,l.split(' ')]);
const groupOf=id=>(GROUPS.find(g=>g[1].includes(id))||['其他'])[0];const MY='我的版型';let grp='';
function drawPick(){const C=new Map(GROUPS.map(g=>[g[0],[]])),my=Mine.list().filter(m=>m.pat&&get(m.pat.t));if(my.length)C.set(MY,my);else if(grp===MY)grp=groupOf(S.t);T_.forEach(t=>{const g=groupOf(t.id);if(!C.has(g))C.set(g,[]);C.get(g).push(t)});$('cats').innerHTML=`<div class="grps" role="group" aria-label="款式分類">${[...C].map(([c,l])=>`<button data-g="${c}" aria-pressed="${c===grp}">${c}<small>${l.length}</small></button>`).join('')}</div>${grp===MY?`<div class="opts my" role="group" aria-label="我的版型">${my.map(m=>`<button data-n="${esc(m.id)}" aria-pressed="${m===mn()}">${Mine.src(m)?`<img loading="lazy" src="${esc(Mine.src(m))}" alt="">`:''}<span>${esc(m.title)}</span></button>`).join('')}</div>`:grp==='cosplay'?cosPick(C.get(grp)):`<div class="opts" role="group" aria-label="${grp}的款式">${C.get(grp).map(optBtn).join('')}</div>`}`;Photos.draw(S.t);Mine.badge(mn());$('phAdd').classList.toggle('off',grp==='cosplay'||grp===MY);Looks.draw(pt()?S.look:null)}
const optBtn=t=>`<button data-t="${t.id}" aria-pressed="${t.id===S.t&&!pt()&&!mn()}">${grp==='cosplay'?t.name.replace(/（.*）$/,''):t.name}</button>`;
// cosplay 分類：先選角色看一整套，或看全部款式；兩種都依衣服、假髮、鞋襪、道具分組
const COS=[['衣服','haori uniform pleat'],['假髮','wig'],['鞋襪','legwear zori'],['道具','sword']],cosRow=(n,h)=>h?`<div class="cosR"><b>${n}</b><div class="opts" role="group" aria-label="${n}">${h}</div></div>`:'';
function cosPick(all){const c=Looks.get(S.look),L=Looks.list(),top=L.length?`<div class="cosT"><label for="lookS">角色</label><select id="lookS"><option value="">全部款式</option>${L.map(x=>`<option value="${esc(x.id)}"${c===x?' selected':''}>${esc(x.title)}</option>`).join('')}</select>${c?`<a href="cosplay製作.html#c=${esc(c.id)}">看製作單</a>`:''}</div>`:'';
 if(c)return top+'<div class="cosG">'+Cosplay.KINDS.map(k=>cosRow(k,c.parts.filter(p=>p.kind===k&&p.pat&&get(p.pat.t)).map(p=>`<button data-i="${esc(p.id)}" aria-pressed="${p===pt()}">${esc(p.name)}</button>`).join(''))).join('')+'</div>'+(c.parts.some(p=>!p.pat||!get(p.pat.t))?`<p class="tip">不需要紙樣的部件：${c.parts.filter(p=>!p.pat||!get(p.pat.t)).map(p=>esc(p.name)).join('、')}，做法在製作單裡。</p>`:'');
 const used=new Set();return top+'<div class="cosG">'+COS.map(([n,l])=>{const t=l.split(' ').map(i=>all.find(t=>t.id===i)).filter(Boolean);t.forEach(x=>used.add(x));return cosRow(n,t.map(optBtn).join(''))}).join('')+cosRow('其他',all.filter(t=>!used.has(t)).map(optBtn).join(''))+'</div>'}
function choosePart(id){S.mine=null;const p=Looks.get(S.look).parts.find(p=>p.id===id);S.part=id;S.t=p.pat.t;S.p[S.t]=S.pp[S.look+'/'+id]||{...p.pat.p};sel=null;say('');all()}
function chooseLook(id){const c=Looks.get(id);S.look=c?id:'';S.part=null;if(!c){grp='cosplay';drawPick();calc(true);return}
 if(SIZES[c.g].rows.some(r=>r[0]===c.k)){if(c.g!==S.g||c.k!==+S.k)S.own={};S.g=c.g;S.k=c.k}const p=c.parts.find(p=>p.pat&&get(p.pat.t));if(p)choosePart(p.id);else{grp='cosplay';drawPick()}}
function drawWho(){const pl=get(S.t).plush;$('who').hidden=!!pl;$('plushTip').hidden=!pl;$('grp').innerHTML=Object.entries(SIZES).map(([k,v])=>`<button data-g="${k}" aria-pressed="${k===S.g}">${v.label}</button>`).join('');
 const Z=SIZES[S.g];$('size').innerHTML=Z.rows.map(r=>`<option value="${r[0]}">${S.g==='kid'?'身高 '+r[0]:'歐碼 '+r[0]+'（胸 '+r[1]+'）'}</option>`).join('');$('size').value=S.k;$('htL').hidden=S.g==='kid';$('ht').value=S.h[S.g]||Z.defH||'';drawMeas()}
function drawMeas(){M=body();$('meas').innerHTML=MEAS.filter(m=>S.g==='kid'||m[0]!=='height').map(([k,l,h])=>`<label class="${S.own[k]!=null?'own':est[k]?'est':''}" title="${h}"><span>${l}${est[k]?'<small>（推估）</small>':''}</span><input type="number" inputmode="decimal" step=".5" min="3" max="220" id="m-${k}" value="${M[k]}"></label>`).join('');$('estTip').textContent='虛線框是推估值。量了實際尺寸就直接改，紅框代表你填的數字。'}
// 款式來源與試穿照（匯入後由 photos.js 顯示；還沒匯入時連到使用者自己的 Dropbox）
const DBX='https://www.dropbox.com/home/'+encodeURIComponent('【道具服版型資料庫】')+'?preview=';
function srcNote(t,full){const s=t.src;if(!s)return'';const a=`<a href="${DBX+encodeURIComponent(s.file)}" data-photo="${t.id}" target="_blank" rel="noopener">看試穿照${Photos.has(t.id)?'':'（Dropbox）'}</a>　<a href="https://www.youtube.com/@Artsycraftdotcom/posts" target="_blank" rel="noopener">Artsy Craft 貼文</a>`;return full?`<p><b>款式來源</b><br>${a}<br>採用圖上的數字：${esc(s.read)}。<br>推算或看不清：${esc(s.guess)}。</p>`:`<small>${a}</small>`}
function drawParams(){refit();const t=get(S.t),D=defs(S.t,body()),P=S.p[S.t]||{};$('stT').textContent=(mn()?mn().title:t.name)+'的款式';$('params').innerHTML=t.params.map(q=>{const v=P[q.k]??D[q.k];return q.opts?`<label class="o"><span>${q.label}</span><select id="p-${q.k}">${q.opts.map(o=>`<option value="${o[0]}"${String(o[0])===String(v)?' selected':''}>${o[1]}</option>`).join('')}</select></label>`:`<label><span>${q.label}${/%|片數|褶數|辮子數|層數/.test(q.label)?'':/倍數/.test(q.label)?'（倍）':/彎度/.test(q.label)?'（度）':'（cm）'}</span><input type="number" id="p-${q.k}" min="${q.min}" max="${q.max}" step="${q.step}" value="${v}"><input type="range" aria-label="${q.label}" id="r-${q.k}" min="${q.min}" max="${q.max}" step="${q.step}" value="${v}"></label>`}).join('');
 $('steps').innerHTML=t.steps.map(s=>`<li>${s}</li>`).join('');$('prof').hidden=!t.free;if(t.free)drawProf()}
function drawProf(){const f=(S.p.free&&S.p.free.prof)||PROF,W=200,H=240,Y=i=>16+i*(H-32)/(f.length-1),X=v=>W/2+v*82,crv=s=>spline(f.map((v,i)=>[W/2+s*v*82,Y(i)]),false,8);
 $('prof').innerHTML=`<p class="tip">左右拖曳右側的點，捏出側面輪廓。</p><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="輪廓編輯">${`<path d="${pd([...crv(1),...crv(-1).reverse()],0,0,1)}" fill="#ffd97a" stroke="#16213a"/>`}<path d="M${W/2} 6V${H-6}" stroke="#16213a" stroke-dasharray="3 3"/>${f.map((v,i)=>`<circle tabindex="0" role="slider" aria-label="第 ${i+1} 點寬度" aria-valuenow="${Math.round(v*100)}" data-i="${i}" cx="${X(v)}" cy="${Y(i)}" r="8" fill="#d8281c" stroke="#fff" stroke-width="2"/>`).join('')}</svg>`}
function setProf(i,v){const f=((S.p.free&&S.p.free.prof)||PROF).slice();f[i]=Math.max(0,Math.min(1,v));if(i&&i<f.length-1)f[i]=Math.max(.05,f[i]);(S.p.free=S.p.free||{}).prof=f;drawProf();later()}
let drag=null;$('prof').addEventListener('pointerdown',e=>{const c=e.target.closest('circle');if(c){drag=+c.dataset.i;e.preventDefault()}});addEventListener('pointermove',e=>{if(drag==null)return;const s=$('prof').querySelector('svg'),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(s.getScreenCTM().inverse());setProf(drag,(p.x-100)/82)});addEventListener('pointerup',()=>drag=null);addEventListener('pointercancel',()=>drag=null);
$('prof').addEventListener('keydown',e=>{const d={ArrowRight:.03,ArrowLeft:-.03}[e.key],c=e.target.dataset.i;if(d&&c){e.preventDefault();const f=(S.p.free&&S.p.free.prof)||PROF;setProf(+c,f[c]+d);$('prof').querySelector(`[data-i="${c}"]`).focus()}});
let tm=0;const later=()=>{cancelAnimationFrame(tm);tm=requestAnimationFrame(()=>calc(true))};
function all(){grp=mn()?MY:pt()?'cosplay':groupOf(S.t);drawPick();drawWho();drawParams();calc()}
function choose(t){if(mn())delete S.p[S.t];S.mine=null;if(S.part){S.part=null;if(groupOf(t)!=='cosplay')S.look=null}S.t=t;sel=null;say('');all()}
$('cats').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.g?'g':b.dataset.i?'i':b.dataset.n?'n':'t',v=b.dataset[k];if(k==='g'){grp=v;if(v==='cosplay'&&S.look==null&&Looks.list()[0])S.look=Looks.list()[0].id;drawPick()}else if(k==='i')choosePart(v);else if(k==='n')useMine(v);else choose(v);$('cats').querySelector(`[data-${k}="${v}"]`).focus({preventScroll:true})});
$('cats').addEventListener('change',e=>{if(e.target.id==='lookS'){chooseLook(e.target.value);$('lookS').focus({preventScroll:true})}});
$('grp').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;S.g=b.dataset.g;S.k={kid:110,woman:38,man:50}[S.g];S.own={};drawWho();drawParams();calc()});
$('size').addEventListener('change',e=>{S.k=+e.target.value;S.own={};drawMeas();drawParams();calc()});
$('ht').addEventListener('change',e=>{const v=+e.target.value;if(v>=140&&v<=205){S.h[S.g]=v;drawMeas();drawParams();calc()}else{e.target.value=S.h[S.g]||SIZES[S.g].defH;say('成人身高請填 140 到 205。更矮的身材請選「孩童」。')}});
$('meas').addEventListener('change',e=>{const k=e.target.id.slice(2),v=+e.target.value,b=sizeFrom(S.g,+S.k,S.h[S.g]).m[k];if(!(v>b*.5&&v<b*1.9)){e.target.value=M[k];say(`${MEAS.find(m=>m[0]===k)[1]}填 ${v||'空白'} 和這個尺碼差太多，請確認單位是公分。`);return}say('');S.own[k]=v;drawMeas();drawParams();calc()});
$('reset').onclick=()=>{S.own={};drawMeas();drawParams();calc()};$('resetP').onclick=()=>{if(pt())S.p[S.t]={...pt().pat.p};else delete S.p[S.t];S.mb={};drawParams();calc()};
$('params').addEventListener('input',e=>{const[a,k]=[e.target.id[0],e.target.id.slice(2)],q=get(S.t).params.find(q=>q.k===k);if(!q)return;let v=e.target.value;if(!q.opts){if(v===''||a==='p'&&e.target.type==='number'&&(+v<q.min||+v>q.max))return;v=+v;const o=$((a==='p'?'r-':'p-')+k);o.value=v}(S.p[S.t]=S.p[S.t]||{})[k]=v;later()});
$('params').addEventListener('change',e=>{const k=e.target.id.slice(2),q=get(S.t).params.find(q=>q.k===k);if(q&&!q.opts&&e.target.type==='number'){let v=Math.max(q.min,Math.min(q.max,+e.target.value||q.min));if(/片數|褶數|辮子數|層數/.test(q.label))v=q.min+Math.round((v-q.min)/q.step)*q.step;e.target.value=v;$('r-'+k).value=v;(S.p[S.t]=S.p[S.t]||{})[k]=v;later()}});
$('v2').addEventListener('click',e=>{const g=e.target.closest('.pc');pick(g?g.dataset.id:null)});$('v2').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const g=e.target.closest('.pc');if(g){e.preventDefault();pick(g.dataset.id)}}});
document.querySelector('.tools').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!view)return;if(b.dataset.v)view.view(+b.dataset.v);else if(b.dataset.z)view.zoom(+b.dataset.z);else{S.body=!S.body;b.setAttribute('aria-pressed',S.body);calc(true)}});
$('sa').value=S.sa;$('paper').value=S.paper;$('sa').onchange=e=>{S.sa=+e.target.value;calc(true)};$('paper').onchange=e=>{S.paper=e.target.value;calc(true)};$('bodyBtn').setAttribute('aria-pressed',S.body);
// 下載
let dl;const use=n=>window.claude&&window.claude.use?window.claude.use(n):Promise.resolve(null);const dlP=use('downloads').then(d=>dl=d).catch(()=>null);
async function save(name,data){if(window.claude&&dl===undefined){say('正在準備下載…');await Promise.race([dlP,new Promise(r=>setTimeout(r,8000))])}
 if(dl){try{await dl.save({filename:name,data});return true}catch(e){say({declined:'已取消下載。',rate_limited:'前一個下載視窗還開著，請先處理它。',host_unavailable:'手機 App 無法存檔，請改用電腦瀏覽器開啟這一頁。'}[e.code]||'這裡無法下載，請改用電腦瀏覽器登入後開啟這一頁。');return false}}
 if(window.claude){say('這裡無法下載，請用電腦瀏覽器登入後開啟這一頁。');return false}
 const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));a.download=name;a.click();return true}
const fname=()=>title().replace(/[\\/:*?"<>|\s]+/g,'_');
const meta=()=>{const t=get(S.t),v={...defs(S.t,M),...S.p[S.t]};return{title:title(),size:t.plush?[]:[MEAS.slice(0,7),MEAS.slice(7)].map(a=>a.map(([k,l])=>l+' '+M[k]).join('　')+'　（cm）'),opts:t.params.map(q=>q.label+' '+(q.opts?q.opts.find(o=>String(o[0])===String(v[q.k]))[1]:v[q.k])).join('　')+`　縫份 ${S.sa} cm`}};
const warn=()=>{const b=R.checks.filter(c=>!c.ok);return b.length?`注意：「${b.map(c=>c.name).join('、')}」沒通過，裁布前請先看縫合檢查。`:''};
$('pdf').onclick=async()=>{const b=$('pdf');b.disabled=true;say('正在產生 PDF…');await new Promise(r=>setTimeout(r,30));try{await document.fonts.load('700 30px "Noto Sans TC"',title()).catch(()=>{});const{doc,n}=makePDF(R,meta(),S.paper);if(await save(fname()+'_'+S.paper+'.pdf',doc.output('blob')))say(`已產生 ${n} 頁。列印時選「實際大小／100%」，先量第一頁的 5 cm 方格。${warn()}`)}catch(e){console.error(e);say('PDF 產生失敗：'+e.message)}b.disabled=false};
$('svg').onclick=async()=>{if(await save(fname()+'.svg',svgFile(R,title())))say('SVG 是 1:1 尺寸，可用於雷射切割、割字機或 Illustrator。'+warn())};
// 紀錄：存在自己的帳號裡，其他人看不到
let col=null,recs=[];const LS=KEY+'-saved';const lget=()=>{try{return JSON.parse(localStorage.getItem(LS)||'[]')}catch(e){return[]}};
function drawSaved(){$('saved').innerHTML=recs.length?recs.map((r,i)=>`<li><button data-l="${i}">${esc(r.name)}</button><button data-d="${i}" aria-label="刪除 ${esc(r.name)}">刪除</button></li>`).join(''):'<li class="tip">還沒有紀錄。</li>'}
recs=lget();drawSaved();
Promise.all([use('db'),use('user')]).then(async([d,u])=>{if(!d||!u)return;const id=await u.id();if(!id)return;col=d.collection('data/users/'+id);col.onSnapshot(s=>{recs=s.docs.map(x=>({...x.data(),id:x.id})).filter(r=>r.kind==='draft').sort((a,b)=>b.at-a.at);drawSaved()},()=>{$('saveT').textContent='紀錄暫時讀不到，請重新整理。'})}).catch(()=>{});
$('saveF').onsubmit=async e=>{e.preventDefault();const r={kind:'draft',name:$('saveN').value.trim()||title(),at:Date.now(),s:JSON.stringify({t:S.t,g:S.g,k:S.k,h:S.h,own:S.own,p:{[S.t]:S.p[S.t]||{}},sa:S.sa,look:pt()?S.look:'',part:pt()?S.part:null,...(mn()?{mine:S.mine,mb:S.mb}:{})})},id='d'+r.at;try{if(col)await col.doc(id).set(r);else{recs=[{...r,id},...recs];localStorage.setItem(LS,JSON.stringify(recs));drawSaved()}$('saveN').value='';$('saveT').textContent=col?'已存到你的帳號。':'已存在這台裝置的瀏覽器。'}catch(x){$('saveT').textContent='沒有存成功，請再試一次。'}};
let arm=null;$('saved').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.l!=null){const x=JSON.parse(recs[b.dataset.l].s);S={...S,look:'',part:null,mine:null,mb:{},...x,p:{...S.p,...x.p}};$('sa').value=S.sa;all();scrollTo({top:0})}else{const r=recs[b.dataset.d];if(arm!==r.id){arm=r.id;b.textContent='確定刪除';return}arm=null;try{if(col)await col.doc(r.id).delete();else{recs=recs.filter(q=>q!==r);localStorage.setItem(LS,JSON.stringify(recs));drawSaved()}}catch(x){$('saveT').textContent='刪除失敗，請再試一次。'}}});
// 版型庫、尺寸表、說明
function drawLib(){const q=$('q').value.trim(),m=sizeFrom('kid',122).m,src=Object.fromEntries(SOURCES.map(s=>[s[0],s]));const l=T_.filter(t=>!q||(t.name+t.desc+t.cat).includes(q));$('lib').innerHTML=l.map(t=>{const r=make(t.id,m,{},1),L=nest(r.pieces,Math.max(...r.pieces.map(q=>q.bb.w),Math.sqrt(r.pieces.reduce((s,q)=>s+q.bb.w*q.bb.h,0)*2.2)));return`<article><div class="pic"><svg viewBox="0 0 ${L.W} ${L.H}">${L.items.map(({q,x,y},i)=>`<path d="${pd(q.cutp,x,y,1)}" fill="${PAL[i%8]}"/>`).join('')}</svg></div><h3>${t.name}</h3><p>${t.desc}</p><small>${t.cat}，${r.pieces.length} 種版片。可調：${t.params.map(p=>p.label.replace(' %','')).join('、')}</small>${srcNote(t)}<button data-u="${t.id}">用這個打版</button></article>`}).join('')||'<p>找不到，換個字試試，例如「帽」或「熊」。</p>';Photos.draw(S.t)}
$('q').oninput=()=>{drawLib();Mine.drawLib()};$('lib').addEventListener('click',e=>{const b=e.target.closest('[data-u]');if(b){choose(b.dataset.u);location.hash='make';route()}});
$('src').innerHTML=SOURCES.map(s=>`<li><a href="${s[2]}">${s[1]}</a><br>${s[3]}</li>`).join('');
const NM=Object.fromEntries(MEAS);NM.size='歐碼';NM.height='身高';$('tabs').innerHTML=Object.entries(SIZES).map(([g,Z])=>`<h2>${Z.label}${Z.chartH?`（原表身高 ${Z.chartH} cm）`:''}</h2><div class="tw"><table><thead><tr>${Z.cols.map(c=>`<th>${NM[c]}</th>`).join('')}<th></th></tr></thead><tbody>${Z.rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}<td class="use"><button data-g="${g}" data-k="${r[0]}">套用</button></td></tr>`).join('')}</tbody></table></div>`).join('');
$('tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b){S.g=b.dataset.g;S.k=+b.dataset.k;S.own={};all();location.hash='make';route()}});$('how').innerHTML=MEAS.map(m=>`<li><b>${m[1]}</b>：${m[2]}</li>`).join('');
let libDone=0;function route(){const h=(location.hash||'#make').slice(1),V=['make','shots','sculpt','library','sizes','guide'],v=V.includes(h)?h:'make';for(const x of V)$('v-'+x).hidden=x!==v;document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));if(v==='library'&&!libDone){libDone=1;drawLib()}if(v==='shots')Mine.openShots()}
// 從 cosplay 頁帶著款式和尺寸過來：#open={"t":款式,"g":尺寸表,"k":尺碼,"p":款式選項,"c":角色編號,"i":部件編號}
function incoming(){if(!location.hash.startsWith('#open='))return false;try{const x=JSON.parse(decodeURIComponent(location.hash.slice(6))),t=get(x.t);if(t){const g=SIZES[x.g]?x.g:S.g,Z=SIZES[g].rows,k=+x.k,p={};for(const q of t.params){const v=(x.p||{})[q.k];if(v==null)continue;if(q.opts){const o=q.opts.find(o=>String(o[0])===String(v));if(o)p[q.k]=o[0]}else if(isFinite(v))p[q.k]=Math.max(q.min,Math.min(q.max,+v))}
 if(g!==S.g||k!==+S.k)S.own={};S.g=g;S.k=Z.some(r=>r[0]===k)?k:Z.some(r=>r[0]===+S.k)?+S.k:Z[0][0];S.mine=null;S.p[t.id]=p;S.t=t.id;S.look=typeof x.c==='string'?x.c:'';S.part=typeof x.i==='string'?x.i:null;if(S.part)S.pp[S.look+'/'+S.part]=p}}catch(e){console.error(e)}history.replaceState(null,'','#make');return true}
addEventListener('hashchange',()=>{const n=incoming();route();scrollTo(0,0);if(n){sel=null;all()}});incoming();route();
try{view=makeView($('v3'),pick)}catch(e){$('v3').innerHTML='<p style="padding:20px;color:#16213a">這台裝置無法顯示 3D，紙樣和列印仍可使用。</p>'}
all();
// 角色讀進來後：還沒選過角色、但正在打的款式屬於某個角色，就直接接上，原圖才會出現
Looks.ready(()=>{if(S.look==null&&groupOf(S.t)==='cosplay')for(const c of Looks.list()){const p=c.parts.find(p=>p.pat&&p.pat.t===S.t);if(p){S.look=c.id;S.part=p.id;break}}if(pt())grp='cosplay';drawPick();calc(true)});
// 「我的版型」讀進來或有增減後重畫；不動正在調整的選項
const mineReady=()=>{if(mn()){all();return}drawPick();drawParams();calc(true)};
window._app={save,useMine,mineReady,get S(){return S},get R(){return R},choose,all,calc,meta};
}
