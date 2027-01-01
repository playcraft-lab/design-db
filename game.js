// 遊戲設計資料庫的畫面。讀寫雲端都經過 store.js
{
// 填寫人和遊戲名稱存在雲端設定（app_settings），在「設定與備份」頁修改，不寫在程式裡
let people=['我'],games=[];
const GAME=()=>games,PEOPLE=()=>people,TESTER=()=>people.length>1?[...people,'一起玩']:people;
// 每一類是雲端的一張表（game_ 開頭），k 就是欄位名稱，不可改名
const T={
 characters:{name:'角色',one:'角色',pre:'c',title:'name',sub:'kind',filter:'kind',ph:'找角色、台詞、祕密',fields:[
  {k:'name',l:'名字',req:1,ph:'例如：沒有影子的郵差'},
  {k:'image',l:'圖片',type:'photo',h:'手繪圖拍照就可以，也可以選截圖'},
  {k:'kind',l:'是哪一種',type:'pick',o:['NPC','玩家角色','會動的東西']},
  {k:'look',l:'長什麼樣子',type:'long',ph:'衣服、表情，最怪的地方是什麼？'},
  {k:'personality',l:'個性',type:'long',ph:'愛做什麼？怕什麼？'},
  {k:'secret',l:'祕密',type:'long',ph:'玩家最後才會發現的事'},
  {k:'action',l:'動作',type:'long',ph:'玩家靠近時，他會做什麼？'},
  {k:'lines',l:'台詞',type:'long',ph:'一行寫一句',say:1},
  {k:'status',l:'進度',type:'pick',o:['點子','製作中','已在遊戲裡']},
  {k:'game',l:'哪一款遊戲',type:'pick',o:GAME}]},
 puzzles:{name:'謎題',one:'謎題',pre:'p',title:'name',sub:'topic',filter:'subject',ph:'找謎題、用到的知識',fields:[
  {k:'name',l:'謎題名稱',req:1,ph:'例如：倒著走的影子'},
  {k:'image',l:'圖片',type:'photo',h:'草圖拍照就可以，也可以選截圖'},
  {k:'place',l:'在哪裡',ph:'哪個房間、哪個角落'},
  {k:'play',l:'怎麼玩',type:'long',ph:'玩家看到什麼？要做什麼？'},
  {k:'hints',l:'提示',type:'long',ph:'一行一個，從最模糊寫到最清楚',spoil:'看提示'},
  {k:'answer',l:'答案',type:'long',ph:'正確的解法',spoil:'看答案'},
  {k:'subject',l:'哪一科',type:'pick',o:['數學','理化','其他']},
  {k:'topic',l:'用到什麼知識',ph:'例如：影子的長短和太陽的高度'},
  {k:'home',l:'在家可以試的實驗',type:'long',ph:'用家裡的東西就能做'},
  {k:'status',l:'進度',type:'pick',o:['點子','製作中','已在遊戲裡']},
  {k:'game',l:'哪一款遊戲',type:'pick',o:GAME}]},
 playtests:{name:'試玩紀錄',one:'試玩紀錄',pre:'t',title:'stuck',sub:'tester',filter:'status',ph:'找卡住的地方、想改的事',fields:[
  {k:'stuck',l:'發生什麼事',type:'long',req:1,ph:'卡在哪裡？哪裡好玩？哪裡怪怪的？'},
  {k:'wish',l:'想怎麼改',type:'long',ph:'沒想到也沒關係，可以先空著'},
  {k:'image',l:'畫面截圖',type:'photo',h:'沒有就跳過'},
  {k:'tester',l:'誰玩的',type:'pick',o:TESTER},
  {k:'device',l:'用什麼玩',type:'pick',o:['手機','平板','電腦']},
  {k:'feeling',l:'難不難',type:'pick',o:['太簡單','剛剛好','太難']},
  {k:'status',l:'改好了沒',type:'pick',o:['想改','正在改','改好了','不用改']},
  {k:'played_on',l:'哪一天玩的',type:'date'},
  {k:'game',l:'哪一款遊戲',type:'pick',o:GAME}]}
};
const IN='已在遊戲裡',J=Store.LINKS;
const opts=x=>typeof x.o==='function'?x.o():x.o;
const $=i=>document.getElementById(i),KEY='gamedb.v2';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// 遊戲的種類和系列：{遊戲名稱:{kind,series}}，存在雲端設定 gamecats。scope 是畫面上方選的範圍，四個分頁共用
let cats={},scope={kind:'',series:'',game:''};
const catOf=g=>cats[g]||{},SC=window.GameScripts,uniq=a=>[...new Set(a.filter(Boolean))];
const allGames=()=>uniq([...games,...Object.keys(T).flatMap(t=>D[t].map(r=>r.game)),...SC.games()]);
const gameOk=g=>(!scope.kind||catOf(g).kind===scope.kind)&&(!scope.series||catOf(g).series===scope.series)&&(!scope.game||g===scope.game);
const inScope=r=>gameOk(r.game||'');
const scoped=()=>!!(scope.kind||scope.series||scope.game);
const pickGame=()=>scoped()?allGames().find(gameOk)||'':games[0]||'';
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
const copyOf=o=>JSON.parse(JSON.stringify(o));
let D=Store.empty(),busy=false,who='',tab='characters',id=null,form=null,q='',f='',timer;
const find=i=>{for(const t in T){const r=D[t].find(x=>x.id===i);if(r)return[t,r]}return[]};
const linked=(i,from,to)=>{const j=J.find(j=>j.includes(from)&&j.includes(to)),a=j[1]===from?0:1;return D[j[0]].filter(r=>r[a]===i).map(r=>r[1-a])};
const setLinks=(i,from,to,ids)=>{const j=J.find(j=>j.includes(from)&&j.includes(to)),a=j[1]===from?0:1;D[j[0]]=D[j[0]].filter(r=>r[a]!==i).concat(ids.map(x=>a?[x,i]:[i,x]))};
const pic=(r,c='')=>Store.src(r.image)?`<img class="${c}" src="${esc(Store.src(r.image))}" alt="${esc(r.name||'畫面截圖')}">`:c?'':'<span class="blank">還沒有圖</span>';
const today=()=>{const d=new Date();return[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')};
const cls=s=>s==='想改'?'todo':s==='改好了'||s===IN?'done':'';
const tag=(s,c=cls(s))=>s?`<span class="tag ${c}">${esc(s)}</span>`:'';
function toast(t,label,fn){clearTimeout(timer);$('toast').innerHTML=`<span>${esc(t)}</span>${label?`<button>${label}</button>`:'<span></span>'}`;$('toast').hidden=false;if(label)$('toast').querySelector('button').onclick=()=>{$('toast').hidden=true;fn()};timer=setTimeout(()=>$('toast').hidden=true,label?8000:3500)}
// 先更新畫面用的 D，再把有變的部分寫到雲端；失敗就還原，不會假裝存好
async function save(back){
 if(busy)return false;busy=true;
 try{await Store.write(back,D);return true}
 catch(e){console.error(e);D=back;toast('沒有存進資料庫，請確認網路後再試一次');return false}
 finally{busy=false}
}
const card=(t,r,row)=>t==='playtests'
 ?`<a class="card" href="#${r.id}" ${r.id===id?'aria-current="true"':''}><div>${tag(r.status)}${r.example?tag('範例','eg'):''}<strong>${esc(r.stuck)}</strong><span>${esc([r.tester,r.device,r.feeling].filter(Boolean).join('，'))}</span></div></a>`
 :`<a class="card ${row?'row':''}" href="#${r.id}" ${r.id===id?'aria-current="true"':''}>${pic(r)}<div><strong>${esc(r.name)}</strong><span>${esc(r[T[t].sub])}</span>${r.status===IN?'':tag(r.status)}</div></a>`;
// 上方的遊戲分類。種類和系列有設定過才出現，避免一開始就太多格
function drawScope(){
 const g=allGames(),sel=(k,l,o)=>o.length||scope[k]?`<label>${l}<select data-scope="${k}"><option value="">全部</option>${uniq([...o,scope[k]]).map(x=>`<option${x===scope[k]?' selected':''}>${esc(x)}</option>`).join('')}</select></label>`:'';
 $('scope').innerHTML=sel('kind','種類',uniq(g.map(x=>catOf(x).kind)))+sel('series','系列',uniq(g.filter(x=>!scope.kind||catOf(x).kind===scope.kind).map(x=>catOf(x).series)))+sel('game','遊戲',g.filter(x=>gameOk(x)||(!scope.kind||catOf(x).kind===scope.kind)&&(!scope.series||catOf(x).series===scope.series)))+'<button id="setCats">設定分類</button>';
}
function drawNav(){
 $('nav').innerHTML=[...Object.entries(T).map(([k,v])=>[k,v.name,D[k]]),['script','劇本',SC.list()]].map(([k,n,l])=>`<a href="#${k}" ${k===(script===null?tab:'script')?'aria-current="page"':''}>${n}<b>${l.filter(inScope).length}</b></a>`).join('');
}
function list(){
 const c=T[tab],all=opts(c.fields.find(x=>x.k===c.filter));
 $('q').placeholder=c.ph;$('new').textContent='新增'+c.one;
 $('filters').innerHTML=['',...all].map(o=>`<button class="chip" data-f="${esc(o)}" aria-pressed="${f===o}">${esc(o)||'全部'}</button>`).join('');
 const w=q.trim().toLowerCase(),rows=D[tab].filter(r=>inScope(r)&&(!f||r[c.filter]===f)&&(!w||c.fields.some(x=>x.type!=='photo'&&String(r[x.k]||'').toLowerCase().includes(w))));
 $('list').className=tab==='playtests'?'log':'';
 $('list').innerHTML=rows.map(r=>card(tab,r)).join('')||`<p class="none">${w||f||scoped()&&D[tab].length?'沒有找到。換個字，或把分類改成「全部」看看。':'這裡還是空的，按「新增'+c.one+'」寫下第一筆。'}</p>`;
}
function detail(){
 const[t,r]=find(id);if(!r){$('side').innerHTML='';return}
 const c=T[t],rel=(to,h,btn)=>{const x=linked(id,t,to).map(i=>D[to].find(r=>r.id===i)).filter(Boolean);return`<section><h3>${h}</h3><div class="rel">${x.map(r=>card(to,r,1)).join('')||'<p class="none">還沒有連結。</p>'}</div>${btn?`<button data-log>${btn}</button>`:''}</section>`};
 $('side').innerHTML=`<div class="top"><button id="back">返回${c.name}</button><span></span><button id="edit">修改</button><button id="del">刪除</button></div>${pic(r,'hero')}
 <div class="head"><h2 tabindex="-1">${esc(r[c.title])}</h2>${r.example?tag('範例，不是真的試玩結果','eg'):''}${tag(r.kind)}${tag(r.subject)}${tag(r.status)}${tag(r.game)}</div>
 <dl>${c.fields.filter(x=>x.type!=='photo'&&x.k!==c.title&&!['kind','subject','status','game'].includes(x.k)).map(x=>`<dt>${x.l}</dt><dd>${!r[x.k]?`<button class="add" data-to="${x.k}">還沒寫，補上去</button>`:x.spoil?`<button data-spoil="${x.k}">${x.spoil}</button>`:x.say?`<span class="say">${esc(r[x.k])}</span>`:esc(r[x.k])}</dd>`).join('')}${r.by?`<dt>誰寫的</dt><dd>${esc(r.by)}</dd>`:''}</dl>
 ${t!=='characters'?rel('characters',t==='puzzles'?'出現的角色':'跟哪些角色有關'):''}${t!=='puzzles'?rel('puzzles',t==='characters'?'出現在哪些謎題':'跟哪些謎題有關'):''}${t!=='playtests'?rel('playtests','試玩時發現的事','記一筆試玩'):''}`;
}
const others=t=>Object.keys(T).filter(k=>k!==t&&!(k==='playtests'));
function openForm(t,r,links,focus){
 const isNew=!r;
 r=r?copyOf(r):{id:T[t].pre+'-'+Date.now().toString(36),by:who,game:pickGame(),status:opts(T[t].fields.find(x=>x.k==='status'))[0],...(t==='playtests'?{tester:who,played_on:today()}:{})};
 form={t,r,isNew,links:Object.fromEntries(others(t).map(k=>[k,links?.[k]||(isNew?[]:linked(r.id,t,k))]))};
 drawForm(focus);
}
function drawForm(focus){
 const{t,r,isNew,links}=form,c=T[t];
 const input=x=>x.type==='pick'?`<fieldset><legend>${x.l}</legend><div class="chips">${[...new Set([...opts(x),r[x.k]].filter(Boolean))].map(o=>`<button type="button" class="chip" data-k="${x.k}" data-v="${esc(o)}" aria-pressed="${r[x.k]===o}">${esc(o)}</button>`).join('')||'<span class="none">請先到「設定與備份」加入名稱</span>'}</div></fieldset>`
  :x.type==='photo'?`<div class="photo"><label for="f-image">${x.l}<small>${x.h}</small></label><div id="shot">${shot()}</div><input id="f-image" type="file" accept="image/*"></div>`
  :`<div><label for="f-${x.k}">${x.l}${x.req?'<small>只有這一格一定要填</small>':''}</label>${x.type==='long'?`<textarea id="f-${x.k}" data-i="${x.k}" placeholder="${x.ph}">${esc(r[x.k])}</textarea>`:`<input id="f-${x.k}" data-i="${x.k}" type="${x.type||'text'}" placeholder="${x.ph||''}" value="${esc(r[x.k])}">`}</div>`;
 $('side').innerHTML=`<form id="form" novalidate><h2 tabindex="-1" style="font-size:28px">${isNew?'新增':'修改'}${c.one}</h2>${c.fields.map(input).join('')}
 ${others(t).map(k=>`<fieldset><legend>跟哪些${T[k].name}有關<small>可以選好幾個</small></legend><div class="chips">${D[k].map(o=>`<button type="button" class="chip" data-l="${k}" data-v="${o.id}" aria-pressed="${links[k].includes(o.id)}">${esc(o.name)}</button>`).join('')||'<span class="none">還沒有資料</span>'}</div></fieldset>`).join('')}
 <p class="err" id="err" role="alert" hidden></p><div class="save"><button type="button" id="cancel">取消</button><button class="go">存起來</button></div></form>`;
 document.body.classList.add('open','editing');scrollTo(0,0);
 const el=focus&&$('f-'+focus);if(el){el.focus();el.scrollIntoView({block:'center'})}else $('side').querySelector('h2').focus({preventScroll:true});
}
const shot=()=>pic(form.r,'x')&&pic(form.r,'x')+'<button type="button" id="nopic" style="margin-top:10px">拿掉圖片</button>';
const draft=()=>form&&put(KEY+'.draft',form);
const endForm=()=>{form=null;try{localStorage.removeItem(KEY+'.draft')}catch{}document.body.classList.remove('editing')};
let script=null; // 劇本分頁：null 是不在劇本，'' 是劇本清單，其他是劇本編號
const X={games:allGames,inScope,pick:pickGame,data:()=>D,toast:t=>toast(t),count:()=>{drawScope();drawNav()}};
function route(){
 const h=location.hash.slice(1);if(form)endForm();
 const m=h.match(/^script(?:=([A-Za-z0-9-]+))?$/),was=script;script=m?m[1]||'':null;
 document.body.classList.toggle('scripting',!!m);$('sc').hidden=!m;
 if(m){document.body.classList.remove('open');drawScope();drawNav();SC.show(script,X);return}
 if(was!==null)SC.show(null,X);
 const[t]=find(h);
 if(t){if(t!==tab){q=$('q').value='';f=''}tab=t;id=h}else{if(T[h]&&h!==tab){q=$('q').value='';f='';tab=h}id=null}
 const wide=innerWidth>=900,opened=!!id;if(!id&&wide)id=D[tab].find(inScope)?.id||null;
 document.body.classList.toggle('open',opened);drawScope();drawNav();list();detail();
 if(opened){if(!wide)scrollTo(0,0);$('side').querySelector('h2')?.focus({preventScroll:true})}
}
const nav=h=>{if(location.hash==='#'+h)route();else location.hash=h};
function drawPeople(){
 $('people').innerHTML=people.map(p=>`<button data-p="${esc(p)}" aria-pressed="${p===who}">${esc(p)}</button>`).join('');
}
$('people').onclick=e=>{const b=e.target.closest('[data-p]');if(b){who=b.dataset.p;put(KEY+'.who',who);drawPeople()}};
$('scope').onchange=e=>{
 const k=e.target.dataset.scope;if(!k)return;scope[k]=e.target.value;
 // 換了種類或系列後，原本選的系列、遊戲不在範圍內就清掉
 if(k==='kind'&&scope.series&&!allGames().some(g=>catOf(g).kind===scope.kind&&catOf(g).series===scope.series))scope.series='';
 if(k!=='game'&&scope.game){const g=scope.game;scope.game='';if(gameOk(g))scope.game=g}
 if(script!==null&&script)nav('script');else if(script!==null)route();else nav(tab);
 $('scope').querySelector(`[data-scope=${k}]`)?.focus();
};
// 設定分類：每款遊戲的種類和系列，也可以新增遊戲
const catRow=g=>`<div class="cat" data-g="${esc(g)}">${g?`<strong>${esc(g)}</strong>`:'<label>新遊戲的名稱<input data-c="name" maxlength="100" autocomplete="off"></label>'}<label>種類<input data-c="kind" list="kindL" maxlength="40" autocomplete="off" placeholder="例如：解謎" value="${esc(catOf(g).kind)}"></label><label>系列<input data-c="series" list="seriesL" maxlength="40" autocomplete="off" placeholder="沒有就空著" value="${esc(catOf(g).series)}"></label></div>`;
$('scope').onclick=e=>{
 if(e.target.id!=='setCats')return;
 const dl=k=>uniq(allGames().map(g=>catOf(g)[k])).map(x=>`<option value="${esc(x)}">`).join('');
 $('kindL').innerHTML=dl('kind');$('seriesL').innerHTML=dl('series');$('catM').textContent='';
 $('cats').innerHTML=allGames().map(catRow).join('')+catRow('');$('catD').showModal();
};
$('catMore').onclick=()=>{$('cats').insertAdjacentHTML('beforeend',catRow(''));$('cats').lastElementChild.querySelector('input').focus()};
$('catF').onsubmit=async e=>{
 e.preventDefault();const b=$('catF').querySelector('.go'),add=[],set={};
 for(const r of $('cats').children){const v=k=>r.querySelector(`[data-c=${k}]`)?.value.trim()||'',g=r.dataset.g||v('name');if(!g){if(v('kind')||v('series')){$('catM').textContent='新遊戲還沒有寫名稱。';r.querySelector('input').focus();return}continue}if(!r.dataset.g)add.push(g);if(set[g]&&!r.dataset.g){$('catM').textContent='「'+g+'」已經有了，請換一個名稱。';return}set[g]={kind:v('kind'),series:v('series')}}
 b.disabled=true;
 // 先讀最新的設定再改，只動遊戲名稱和分類
 try{const s=await Store.settings(),g=uniq([...s.games,...add]),c={...s.cats,...set};await Store.saveSettings({games:g,gamecats:c});games=g;cats=c;$('catD').close();for(const k in scope)if(scope[k]&&!allGames().some(x=>k==='game'?x===scope.game:catOf(x)[k]===scope[k]))scope[k]='';route();toast('分類存好了')}
 catch(x){console.error(x);$('catM').textContent='沒有存成功，請確認網路後再試一次。'}
 b.disabled=false;
};
$('q').oninput=e=>{q=e.target.value;list()};
$('filters').onclick=e=>{const b=e.target.closest('[data-f]');if(b){f=b.dataset.f;list();$('filters').querySelector('[aria-pressed=true]').focus()}};
$('new').onclick=()=>openForm(tab);
$('side').onclick=async e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(b.id==='back')nav(tab);
 else if(b.id==='edit')openForm(...find(id));
 else if(d.to)openForm(...find(id),null,d.to);
 else if(d.spoil){b.parentNode.textContent=find(id)[1][d.spoil]}
 else if('log' in d){const[t]=find(id);openForm('playtests',null,{[t]:[id]})}
 else if(b.id==='del'){const old=D,[t]=find(id),gone=id;D=copyOf(D);D[t]=D[t].filter(r=>r.id!==gone);J.forEach(j=>D[j[0]]=D[j[0]].filter(r=>!r.includes(gone)));b.disabled=true;if(await save(old)){nav(t);const wipe=setTimeout(()=>Store.sweep(old,D),20000);toast('已刪除','復原',async()=>{clearTimeout(wipe);const cur=D;D=Store.revive(cur,old,gone);if(await save(cur))nav(gone)})}else b.disabled=false}
 else if(b.id==='cancel'){endForm();route()}
 else if(b.id==='nopic'){form.r.image='';$('shot').innerHTML='';$('f-image').value='';draft()}
 else if(d.k){const on=form.r[d.k]===d.v;form.r[d.k]=on?'':d.v;b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b&&!on));draft()}
 else if(d.l){const a=form.links[d.l],i=a.indexOf(d.v);i<0?a.push(d.v):a.splice(i,1);b.setAttribute('aria-pressed',i<0);draft()}
};
$('side').oninput=e=>{const k=e.target.dataset.i;if(k&&form){form.r[k]=e.target.value;draft()}};
$('side').onchange=async e=>{
 if(e.target.id!=='f-image'||!e.target.files[0])return;const mine=form;
 try{const url=URL.createObjectURL(e.target.files[0]),im=new Image();im.src=url;await im.decode();const s=Math.min(1,900/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=im.naturalWidth*s;c.height=im.naturalHeight*s;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);mine.r.image=c.toDataURL('image/jpeg',.78);if(form===mine){$('shot').innerHTML=shot();draft()}}
 catch{toast('這張圖打不開，請換 JPG 或 PNG')}
};
$('side').onsubmit=async e=>{
 e.preventDefault();if(busy)return;const{t,r,links}=form,k=T[t].title;
 if(!String(r[k]||'').trim()){$('err').textContent='請先填「'+T[t].fields.find(x=>x.k===k).l+'」。';$('err').hidden=false;$('f-'+k).focus();return}
 const go=$('side').querySelector('.save .go');go.disabled=true;go.textContent='儲存中…';
 const old=D;try{if(/^data:/.test(r.image||''))r.image=await Store.upload(r.id,r.image)}catch(x){console.error(x);go.disabled=false;go.textContent='存起來';toast('圖片沒有上傳成功，請再試一次');return}
 D=copyOf(D);const i=D[t].findIndex(x=>x.id===r.id);i<0?D[t].unshift(r):D[t][i]=r;
 for(const x in links)setLinks(r.id,t,x,links[x]);
 if(await save(old)){Store.sweep(old,D);endForm();q=$('q').value='';f='';nav(r.id);toast('存好了')}else{go.disabled=false;go.textContent='存起來'}
};
addEventListener('hashchange',route);
// 登入確認後才讀雲端；切回這個分頁時重新讀取，避免用到舊資料
async function load(){const[x]=await Promise.all([Store.load(),SC.load()]);D=x.data;people=x.people;games=x.games;cats=x.cats;if(!people.includes(who))who=people[0];drawPeople()}
DB.ready.then(async()=>{
 who=get(KEY+'.who','');
 try{await load()}catch(e){console.error(e);$('list').innerHTML='<p class="none">讀不到資料庫，請重新整理。</p>';return}
 const kept=get(KEY+'.draft',null);route();
 if(script===null&&kept&&T[kept.t]&&kept.r){form=kept;drawForm();toast('接著上次還沒存的內容')}
 document.addEventListener('visibilitychange',async()=>{if(document.hidden)return void SC.hide();if(form||busy||$('catD').open)return;const ok=()=>!form&&(script===null||SC.idle());if(!ok())return;try{await load();if(ok())route()}catch(e){console.error(e)}});
});
}
