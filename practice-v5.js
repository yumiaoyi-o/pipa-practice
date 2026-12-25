"use strict";
const $=id=>document.getElementById(id);
const snapshot=['./sheet-v4.bin','./performance-v2.bin'];
const vault="pipa-practice-cipher-2";
const saveJobs=[];
const responseFor=async file=>{
  let box=null, hit;
  try{box=await caches.open(vault);hit=await box.match(file)}catch{}
  if(hit)return hit;
  const response=await fetch(file,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('fetch');
  if(box){const copy=response.clone();saveJobs.push(box.put(file,copy).catch(()=>{}))}
  return response;
};
const clearPayloads=async()=>{
  try{await caches.delete(vault)}catch{}
};
function show(title,info,again=false){
  $('notice').textContent=title;
  $('details').textContent=info;
  $('again').hidden=!again;
}
async function fetchAsset(key,path,progress){
  const source=await responseFor(path);
  let bytes;
  if(source.body && source.body.getReader && progress){
    const reader=source.body.getReader(),chunks=[];
    let loaded=0, total=Number(source.headers.get('content-length'));
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      chunks.push(value);loaded+=value.byteLength;
      progress(total?Math.min(99,Math.floor(100*loaded/total))+"%":(loaded/1048576).toFixed(1)+" MB");
    }
    bytes=new Uint8Array(loaded);let pos=0;
    for(const part of chunks){bytes.set(part,pos);pos+=part.length}
  }else bytes=new Uint8Array(await source.arrayBuffer());
  return crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.subarray(0,12),additionalData:new TextEncoder().encode(path.slice(2))},key,bytes.subarray(12));
}
async function init(){
  const code=location.hash.slice(1);
  if(!code)return;
  if(!/^[a-zA-Z0-9_-]{43}$/.test(code)){
    show("跟练链接不完整。","请重新扫描专属二维码，用浏览器打开。");return;
  }
  if(!globalThis.crypto || !crypto.subtle){
    show("这个浏览器无法打开练习。","请用系统浏览器打开二维码中的 HTTPS 网址。");return;
  }
  show("正在打开谱面…","请稍候。");
  try{
    const raw=Uint8Array.from(atob(code.replace(/-/g,"+").replace(/_/g,"/")+"="),a=>a.charCodeAt(0));
    const key=await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["decrypt"]);
    const bytes=await fetchAsset(key,snapshot[0]);
    const score=JSON.parse(new TextDecoder().decode(bytes));
    show("正在加载演奏视频…","首轮加载约 32 MB，请保持页面打开。");
    const video=await fetchAsset(key,snapshot[1],value=>{$('notice').textContent="正在加载演奏视频  "+value});
    run(score,video);
    if('serviceWorker' in navigator){
      try{
        await navigator.serviceWorker.register('./worker.js',{scope:'./'});
        await navigator.serviceWorker.ready;
        await Promise.all(saveJobs);
        if(!navigator.serviceWorker.controller)await Promise.race([new Promise(done=>navigator.serviceWorker.addEventListener("controllerchange",done,{once:true})),new Promise(done=>setTimeout(done,1800))]);
        if(navigator.serviceWorker.controller&&(await Promise.all(snapshot.map(s=>caches.match(s)))).every(Boolean)){
          $('available').textContent="已缓存，可离线打开完整书签";
        }
      }catch{}
    }
  }catch(e){
    if(e.name==='OperationError')show("无法解锁跟练内容。","请用原来的二维码重新扫描，勿删去网址末尾的字符。",true);
    else show("跟练页暂时无法加载。","请检查网络连接，再点下方按钮重试。",true);
  }
}
function run({seq,strips,sections,title,pdf},movie){
 const v=$('film'),last=seq.length-1;
 let idx=-1,row=-1,sub='',raf=0,mode='',lo=0,hi=last,activeGroup=-1;
 const nav=[],route=[],stack=strips.map(src=>{const im=new Image;im.src=src;return im});
 const fmt=t=>{let n=Math.max(0,Math.round(t*10));return Math.floor(n/600)+':'+String(Math.floor(n%600/10)).padStart(2,'0')+'.'+(n%10)};
 const before=i=>Math.max(0,seq[i].t-(i===0 ? .66 : i===last ? .25 : .091));
 const stopTime=i=>i===last?Math.min(269.79,v.duration-.13):seq[i+1].t-.079;
 const seekIndex=(time,list=seq)=>{
   let l=0,r=list.length;
   while(l<r){const m=(l+r)>>1;if(list[m].t<=time)l=m+1;else r=m}
   return Math.max(0,l-1);
 };
 const endGroup=g=>(sections[g+1]?.i??seq.length)-1;
 const label=b=>b.m==='16续'?'第 16 小节 · 续':'第 '+b.m+' 小节';
 const sectionLabel=g=>sections[g].span+'　'+sections[g].title;
 const active=(el,yes)=>{el.classList.toggle('on',yes);if(yes)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current')};
 const closeList=()=>{if($('catalog').open)$('catalog').close();$('all').setAttribute('aria-expanded','false')};
 function markButton(i,modal=false){
  const b=seq[i],g=b.group,part=sections[g];
  const btn=document.createElement('button');btn.textContent=b.m;
  if(b.take===2)btn.classList.add('later');
  if(g>=7&&g<10){
   const sup=document.createElement('small');sup.textContent=b.take===2?'Ⅱ':'Ⅰ';btn.append(sup);
   if(i===part.i+4)btn.classList.add('split');
  }
  const desc=label(b)+'，'+b.passname+'，'+fmt(b.t);
  btn.title=desc;btn.setAttribute('aria-label',desc);btn.dataset.idx=i;
  btn.onclick=()=>{if(modal)closeList();jump(i)};
  return btn;
 }
 sections.forEach((part,g)=>{
   const opt=document.createElement('option');opt.value=g;opt.textContent=sectionLabel(g);$('choose').append(opt);
   const line=document.createElement('div');line.className='line';
   const start=document.createElement('button');start.className='group';start.textContent=part.title;
   const timing=document.createElement('small');timing.textContent=fmt(seq[part.i].t);start.append(timing);
   start.onclick=()=>{closeList();jump(part.i)};
   const steps=document.createElement('div');
   for(let i=part.i;i<=endGroup(g);i++){const btn=markButton(i,true);route[i]=btn;steps.append(btn)}
   line.append(start,steps);$('route').append(line)
 });
 function select(i){
   if(idx!==-1){active(route[idx],false);if(nav[idx])active(nav[idx],false)}
   const b=seq[i];idx=i;sub='';
   if(row!==b.row){row=b.row;$('score').src=strips[row]}
   if(activeGroup!==b.group){
     activeGroup=b.group;
     $('backGroup').disabled=activeGroup===0;
     $('nextGroup').disabled=activeGroup===sections.length-1;
     $('choose').value=String(activeGroup);
     $('jumps').replaceChildren();nav.length=0;
     for(let j=sections[activeGroup].i;j<=endGroup(activeGroup);j++){
       nav[j]=markButton(j);$('jumps').append(nav[j])
     }
   }
   $('bar').textContent=label(b);$('pass').textContent=b.passname;
   $('prev').disabled=i===0;$('next').disabled=i===last;
   $('lineinfo').textContent=b.tip;
   $('range').style.left=b.left+'%';$('range').style.width=(b.right-b.left)+'%';
   active(nav[i],true);active(route[i],true)
 }
 function render(now,force){
  let i=force??seekIndex(now+.048);
  if(mode)i=Math.max(lo,Math.min(hi,i));
  if(i!==idx)select(i);
  const b=seq[i],j=seekIndex(now+.037,b.beats),n=b.beats[j],nr=n.r.filter(z=>z<=now+.03).length;
  let hand=n.hand+(n.r.length?' '+(nr+1)+'/4':'');
  if(n.fu)hand=now+.03<n.fu?'半轮':'拂';
  const intro=now<seq[0].t-.155;
  if(intro)hand='准备';
  if((i===16&&now>61.56)||(i===last&&now>267.17))hand='余音';
  if(b.m===38&&now>=172.94)hand='换把';
  let key=j+'|'+hand;
  if(sub!==key){
    sub=key;$('cursor').hidden=intro;$('cursor').style.left=n.x+'%';
    $('hand').textContent=hand;
    $('tone').textContent=intro?'':n.s;
    $('bass').textContent=intro?'':n.b||'单音';
  }
  $('slider').value=now;$('elapsed').textContent=fmt(now)
 }
 function bounds(i){
   lo=mode==='one'?i:mode==='group'?sections[seq[i].group].i:0;
   hi=mode==='one'?i:mode==='group'?endGroup(seq[i].group):last
 }
 function jump(i,time){
  if(i<0||i>last||v.readyState<1)return;
  bounds(i);const target=time??before(i);v.currentTime=target;render(target,i);
 }
 function setMode(m){
   mode=mode===m?'':m;bounds(Math.max(idx,0));
   $('loop').setAttribute('aria-pressed',String(mode==='one'));
   $('phraseLoop').setAttribute('aria-pressed',String(mode==='group'));
   if(mode&&(v.currentTime>=stopTime(hi)||v.currentTime<before(lo)))jump(lo)
 }
 function handle(){
   const t=v.currentTime;
   if(v.seeking)return;
   if(mode&&!v.paused&&t>=stopTime(hi)){jump(lo);return}
   if(idx>=0&&t>=before(idx)-.008&&t+.048<seq[idx].t){render(t,idx);return}
   render(t)
 }
 function tick(){handle();if(!v.paused)raf=requestAnimationFrame(tick)}
 async function toggle(){
   if(v.readyState<1)return;
   if(!v.paused){v.pause();return}
   if(v.ended||v.currentTime>=v.duration-.07)jump(lo);
   try{await v.play()}catch(e){if(e.name!=='AbortError')$('err').textContent='请再点一下画面播放。'}
 }
 v.addEventListener('loadedmetadata',()=>{
   $('slider').max=v.duration;$('total').textContent=fmt(v.duration);
   $('play').disabled=false;v.currentTime=before(0);render(before(0),0)
 });
 v.addEventListener('playing',()=>{cancelAnimationFrame(raf);tick()});
 v.addEventListener('play',()=>{$('play').textContent='Ⅱ　暂停';$('err').textContent=''});
 v.addEventListener('pause',()=>{cancelAnimationFrame(raf);$('play').textContent='▶　播放'});
 v.addEventListener('timeupdate',()=>{if(!v.paused&&document.hidden)handle()});
 v.addEventListener('seeked',handle);
 v.addEventListener('ended',()=>{if(mode){jump(lo);toggle()}});
 v.addEventListener('fullscreenchange',()=>{v.controls=!!document.fullscreenElement});
 v.addEventListener('error',()=>{$('err').textContent='视频无法播放，请用系统浏览器重新打开跟练页。'});
 $('play').onclick=toggle;$('stage').onclick=toggle;
 $('full').onclick=e=>{e.stopPropagation();if(v.webkitEnterFullscreen)v.webkitEnterFullscreen();else if(v.requestFullscreen)v.requestFullscreen().catch(()=>{});else if(v.webkitRequestFullscreen)v.webkitRequestFullscreen()};
 $('prev').onclick=()=>jump(idx-1);$('next').onclick=()=>jump(idx+1);
 $('loop').onclick=()=>setMode('one');$('phraseLoop').onclick=()=>setMode('group');
 $('choose').onchange=e=>jump(sections[Number(e.target.value)].i);
 $('slider').oninput=e=>{setMode('');const t=Number(e.target.value);v.currentTime=t;render(t)};
 $('all').onclick=()=>{const d=$('catalog');d.showModal();$('all').setAttribute('aria-expanded','true');route[idx].scrollIntoView({block:'center'});route[idx].focus({preventScroll:true})};
 $('close').onclick=closeList;
 $('catalog').onclose=()=>$('all').setAttribute('aria-expanded','false');
 $('catalog').addEventListener('click',e=>{if(e.target===$('catalog')){const r=$('catalog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeList()}});
 const rates=[...document.querySelectorAll('[data-rate]')];
 rates.forEach(btn=>{btn.setAttribute('aria-pressed',String(btn.classList.contains('on')));btn.onclick=()=>{
  v.playbackRate=Number(btn.dataset.rate);
  rates.forEach(a=>{a.classList.toggle('on',a===btn);a.setAttribute('aria-pressed',String(a===btn))})
 }});
 $('sheet').onclick=e=>{
   const rect=$('sheet').getBoundingClientRect(),x=(e.clientX-rect.left)*100/rect.width;
   const alternatives=seq.map((b,i)=>i).filter(i=>seq[i].row===row);
   const col=alternatives.find(i=>seq[i].left<=x&&x<seq[i].right)??(x<seq[alternatives[0]].left?alternatives[0]:alternatives.at(-1));
   const same=alternatives.filter(i=>seq[i].m===seq[col].m);
   const target=same.find(i=>seq[i].take===seq[idx].take)??same[0];
   const notes=seq[target].beats;
   const at=notes.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b);
   jump(target,at===notes[0]?before(target):at.t-.024)
 };
 document.addEventListener('keydown',e=>{
   if(!v.readyState||$('catalog').open||['INPUT','SELECT'].includes(e.target.tagName)||e.ctrlKey||e.altKey||e.metaKey)return;
   if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle()}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const delta=e.key==='ArrowLeft'?-1:1;if(e.shiftKey)stepGroup(delta);else jump(idx+delta)}
 });
 function stepGroup(delta){
   const target=sections[activeGroup+delta];
   if(target)jump(target.i)
 }
 $('backGroup').onclick=()=>stepGroup(-1);
 $('nextGroup').onclick=()=>stepGroup(1);
 // Each bar in this 2/4 score contains two pulses. Leave fermatas unfilled.
 const beats=seq.flatMap(b=>{
   const points=[{t:b.t,strong:true}];
   if(b.beats.length>1)points.push({t:b.beats[b.m===38?4:b.beats.length/2].t,strong:false});
   return points
 });
 const follow=()=>$('sync').value==='video';
 const bpm=$('bpm'),met=$('met'),lamp=$('pulse');
 let ac,enabled=false,clock=0,next=0,strong=true,k=0,flash=0;
 const queued=new Set();
 function clickAt(t,accent){
   const tone=ac.createOscillator(),gain=ac.createGain();
   tone.frequency.value=accent?1320:880;
   gain.gain.setValueAtTime(accent?.25:.16,t);
   gain.gain.exponentialRampToValueAtTime(.0001,t+.043);
   tone.connect(gain).connect(ac.destination);
   const job={tone,light:setTimeout(()=>{
     lamp.dataset.beat=accent?'1':'2';
     clearTimeout(flash);flash=setTimeout(()=>delete lamp.dataset.beat,125)
   },Math.max(0,(t-ac.currentTime)*1000))};
   queued.add(job);
   tone.onended=()=>{queued.delete(job);tone.disconnect();gain.disconnect()};
   tone.start(t);tone.stop(t+.05)
 }
 function schedule(){
   if(ac.state!=='running')return;
   const now=ac.currentTime;
   if(!follow()){
     const interval=60/Number(bpm.value);
     if(next<now-.05)next=now;
     if(next<=now+.09){clickAt(Math.max(now,next),strong);next+=interval;strong=!strong}
     return
   }
   if(v.paused||v.seeking||v.readyState<2)return;
   const pos=v.currentTime;
   while(k<beats.length){
     const b=beats[k],dt=(b.t-pos)/v.playbackRate;
     if(dt>.075)break;
     if(dt>=-.045&&(!mode||b.t<stopTime(hi)))clickAt(now+Math.max(0,dt),b.strong);
     k++
   }
 }
 function restart(){
   clearInterval(clock);clearTimeout(flash);delete lamp.dataset.beat;
   for(const j of queued){clearTimeout(j.light);j.tone.stop()}
   queued.clear();
   if(!enabled||document.hidden)return;
   if(follow()){
     if(v.seeking||v.paused||v.readyState<2)return;
     k=seekIndex(v.currentTime,beats);
     if(beats[k].t<v.currentTime-.04*v.playbackRate)k++;
   }else{next=ac.currentTime+.015;strong=true}
   schedule();clock=setInterval(schedule,20)
 }
 function displayTempo(){
   $('tempo').hidden=follow();$('tip').hidden=!follow();
   $('speedText').textContent=bpm.value+' BPM';
   $('slower').disabled=bpm.value===bpm.min;$('faster').disabled=bpm.value===bpm.max;
   met.textContent=enabled?'关闭节拍器':'节拍器';met.setAttribute('aria-pressed',String(enabled))
 }
 met.onclick=async()=>{
   enabled=!enabled;displayTempo();
   if(!enabled){restart();return}
   try{
     ac??=new (window.AudioContext||window.webkitAudioContext)();
     await ac.resume();restart()
   }catch{enabled=false;displayTempo();$('err').textContent='无法播放节拍，请检查浏览器音频权限。'}
 };
 $('sync').onchange=()=>{displayTempo();restart()};
 bpm.oninput=()=>{displayTempo();if(enabled&&!follow())next=Math.min(next,ac.currentTime+60/Number(bpm.value))};
 $('slower').onclick=()=>{bpm.stepDown();bpm.oninput()};
 $('faster').onclick=()=>{bpm.stepUp();bpm.oninput()};
 for(const event of ['playing','pause','seeking','seeked','ratechange','waiting','ended']){
   v.addEventListener(event,()=>{if(follow())restart()})
 }
 document.addEventListener('visibilitychange',restart);
 displayTempo();
 const rawPdf=Uint8Array.from(atob(pdf),c=>c.charCodeAt(0));
 $('pdf').href=URL.createObjectURL(new Blob([rawPdf],{type:'application/pdf'}));
 $('title').textContent=title;document.title=title+' · 琵琶跟练';
 $('span').textContent='全曲　1—54 小节';
 $('entry').hidden=true;$('practice').hidden=false;
 render(before(0),0);v.src=URL.createObjectURL(new Blob([movie],{type:'video/mp4'}));v.load()
}

$("again").onclick=async()=>{await clearPayloads();location.reload()};
window.addEventListener("hashchange",()=>location.reload());
init();
