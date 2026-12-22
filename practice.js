"use strict";
const $=id=>document.getElementById(id);
const snapshot=['./sheet.bin','./performance.bin'];
const vault="pipa-practice-cipher-1";
const responseFor=async file=>{
  let box=null, hit;
  try{box=await caches.open(vault);hit=await box.match(file)}catch{}
  if(hit)return hit;
  const response=await fetch(file,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('fetch');
  if(box)try{await box.put(file,response.clone())}catch{}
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
    show("正在加载演奏视频…","首轮加载约 12 MB，请保持页面打开。");
    const video=await fetchAsset(key,snapshot[1],value=>{$('notice').textContent="正在加载演奏视频  "+value});
    run(score,video);
    if('serviceWorker' in navigator){
      try{
        await navigator.serviceWorker.register('./worker.js',{scope:'./'});
        await navigator.serviceWorker.ready;
        if((await Promise.all(snapshot.map(s=>caches.match(s)))).every(Boolean)){
          $('available').textContent="已缓存，可离线打开完整书签";
        }
      }catch{}
    }
  }catch(e){
    if(e.name==='OperationError')show("无法解锁跟练内容。","请用原来的二维码重新扫描，勿删去网址末尾的字符。",true);
    else show("跟练页暂时无法加载。","请检查网络连接，再点下方按钮重试。",true);
  }
}
function run({seq,strips,tips,title},movie){
const v=$("film");
const rowNames=["第一遍","第二遍","快段"];

let idx=-1,focus=-1,beat=-1,sub=-1,repeat=false,loopIndex=0,jumpBtns=[];
const stills=strips.map(src=>{let im=new Image();im.src=src;return im});
function fmt(t){let n=Math.round(t*10);return Math.floor(n/600)+":"+String(Math.floor(n%600/10)).padStart(2,"0")+"."+n%10}
const from=i=>seq[i].t-.115, until=i=>i==23?106.16:seq[i+1].t-.092;
function select(i){
 const b=seq[i];idx=i;beat=-1;sub=-1;
 if(focus!==b.row){$("score").src=strips[b.row];focus=b.row}
 $("range").style.left=b.left+"%";$("range").style.width=(b.right-b.left)+"%";
 $("bar").textContent="第 "+b.m+" 小节";$("pass").textContent= i<4?"第一遍":i<8?"一房":i<12?"第二遍":i<16?"二房":"快段";
 $("lineinfo").textContent=tips[i];
 $("prev").disabled=i==0;$("next").disabled=i==23;
 jumpBtns.forEach((btn,j)=>{btn.classList.toggle("on",j==i);if(j==i)btn.setAttribute("aria-current","step");else btn.removeAttribute("aria-current")})
}
function lastHit(arr,t){let j=arr.length-1;while(j>=0&&arr[j].t>t)j--;return j}
function render(t,force){
 let i=force===undefined?lastHit(seq,t+.047):force;
 if(repeat && force===undefined)i=loopIndex;
 i=Math.max(i,0);if(idx!==i)select(i);
 let p=seq[i],j=Math.max(0,lastHit(p.beats,t+.045)),n=p.beats[j];
 let r=n.r.filter(a=>a<=t+.037).length;
 if(t<5.18){$("cursor").style.display="none";$("hand").textContent="准备";$("tone").textContent="";$("bass").textContent="";beat=-1}
 else if(j!==beat||r!==sub){beat=j;sub=r;
    $("cursor").style.display="block";$("cursor").style.left=n.x+"%";
    $("hand").textContent=n.hand+(n.r.length?' '+(r+1)+'/4':'');$("tone").textContent=n.s;
    $("bass").textContent=n.b?n.b.split('+').join(' · '):"单弦";
 }
 $("elapsed").textContent=fmt(t);$("slider").value=t;
}
function jump(i,ts){
 if(i<0||i>23||!v.readyState)return;
 loopIndex=i;
 const time=ts??from(i);v.currentTime=time;render(time,i);
}
function setLoop(active){
 repeat=active;loopIndex=Math.max(idx,0);$("loop").setAttribute('aria-pressed',String(active));
 if(active && (v.currentTime<from(loopIndex)||v.currentTime>=until(loopIndex)))jump(loopIndex);
}
function handle(){
 if(!v.seeking && idx>=0 && v.currentTime>=from(idx)-.002 && v.currentTime<seq[idx].t-.046){render(v.currentTime,idx);return}
 if(repeat&&!v.seeking&&!v.paused&&v.currentTime>=until(loopIndex)){jump(loopIndex);return}
 if(!v.seeking)render(v.currentTime);
}
let af=0;
function tick(){handle();if(!v.paused)af=requestAnimationFrame(tick)}
v.addEventListener("timeupdate",()=>{if(!v.paused&&document.hidden)handle()});
v.addEventListener("playing",()=>{cancelAnimationFrame(af);tick()});
v.addEventListener("play",()=>{$("play").textContent="Ⅱ　暂停"});
v.addEventListener("pause",()=>{cancelAnimationFrame(af);$("play").textContent="▶　播放"});
v.addEventListener("seeked",()=>{if(!v.seeking)render(v.currentTime,idx>=0&&v.currentTime>=from(idx)-.01&&v.currentTime<seq[idx].t?idx:undefined)});
v.addEventListener("fullscreenchange",()=>{v.controls=!!document.fullscreenElement;});
v.addEventListener("error",()=>{$("err").textContent="视频无法播放。请在系统 Safari 或 Chrome 中重新打开扫码链接。"});
v.addEventListener("loadedmetadata",()=>{let last=Math.min(106.87,v.duration);$("slider").max=last;$("total").textContent=fmt(last);jump(0);$("play").disabled=false;$("jumps").removeAttribute("inert")});
async function toggle(){
 if(!v.readyState)return;
 if(!v.paused){v.pause();return}
 if(v.ended||v.currentTime>=106.85)jump(repeat?loopIndex:0);
 try{await v.play()}catch(e){if(e.name!="AbortError")$("err").textContent="点画面重新播放。"}
}
$("play").onclick=toggle;$("stage").onclick=toggle;
$("full").onclick=e=>{e.stopPropagation();if(v.webkitEnterFullscreen)v.webkitEnterFullscreen();else if(v.requestFullscreen)v.requestFullscreen().catch(()=>{});else if(v.webkitRequestFullscreen)v.webkitRequestFullscreen()};
$("prev").onclick=()=>jump(idx-1);$("next").onclick=()=>jump(idx+1);
$("loop").onclick=()=>setLoop(!repeat);
$("slider").oninput=e=>{setLoop(false);let t=Number(e.target.value);v.currentTime=t;render(t)};
document.querySelectorAll("[data-rate]").forEach(btn=>btn.onclick=()=>{v.playbackRate=Number(btn.dataset.rate);document.querySelectorAll("[data-rate]").forEach(b=>b.classList.toggle("on",b===btn))});
for(let g=0;g<3;g++){
 let line=document.createElement('div');line.className="line";
 let title=document.createElement('span');title.textContent=rowNames[g];line.append(title);
 for(let j=0;j<8;j++){let i=g*8+j,b=seq[i],btn=document.createElement('button');btn.textContent=b.m;btn.title=rowNames[g]+" · "+fmt(b.t);btn.setAttribute("aria-label",rowNames[g]+"第"+b.m+"小节，"+fmt(b.t));btn.onclick=()=>jump(i);line.append(btn);jumpBtns.push(btn)}
 $("jumps").append(line);
}
$("sheet").onclick=e=>{
 let rect=$("sheet").getBoundingClientRect(),x=(e.clientX-rect.left)*100/rect.width;
 let candidates=seq.map((b,i)=>i).filter(i=>seq[i].row===focus && (focus!==0||(i<4)===(idx<4)));
 let target=candidates.find(i=>seq[i].left<=x&&x<seq[i].right);
 if(target===undefined)target=x<seq[candidates[0]].left?candidates[0]:candidates[candidates.length-1];
 let ns=seq[target].beats,at=ns.reduce((a,n)=>Math.abs(n.x-x)<Math.abs(a.x-x)?n:a);
 jump(target,at.t-(at===ns[0] ? .115 : .034));
};
document.addEventListener("keydown",e=>{
 if(!v.readyState||e.target.tagName==="INPUT"||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.code==="Space"){e.preventDefault();if(!e.repeat)toggle()}
 if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();jump(idx+(e.key==="ArrowLeft"?-1:1))}
});
render(from(0),0);

  const course=title;
  $("title").textContent=course;
  document.title=course+" · 琵琶跟练";
  $("span").textContent="第 "+seq[0].m+"—"+seq[seq.length-1].m+" 小节";
  $("entry").hidden=true;
  $("practice").hidden=false;
  v.src=URL.createObjectURL(new Blob([movie],{type:"video/mp4"}));
  v.load();
}
$("again").onclick=async()=>{await clearPayloads();location.reload()};
window.addEventListener("hashchange",()=>location.reload());
init();
