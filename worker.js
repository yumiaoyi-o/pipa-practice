"use strict";
const shell='pipa-practice-shell-5';
const base=self.registration.scope;
const urls=['./','./index.html','./layout-v5.css','./practice-v5.js','./icon.svg'].map(a=>new URL(a,base).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(shell);
 await cache.addAll(urls.map(url=>new Request(url,{cache:'reload',credentials:'omit',referrerPolicy:'no-referrer'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim();
 await caches.delete('pipa-practice-shell-1');
 await caches.delete('pipa-practice-shell-2full');
 await caches.delete('pipa-practice-shell-3');
 await caches.delete('pipa-practice-shell-4');
})()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);url.hash='';
 if(url.origin!==self.location.origin||!url.href.startsWith(base))return;
 if(e.request.mode==='navigate')url.search='';
 if(!urls.includes(url.href))return;
 e.respondWith((async()=>{
   const store=await caches.open(shell);
   if(e.request.mode==='navigate'){
    try{
     const controller=new AbortController();
     const timer=setTimeout(()=>controller.abort(),3500);
     const r=await fetch(e.request,{cache:'no-cache',signal:controller.signal});
     clearTimeout(timer);
     if(r.ok)return r;
    }catch{}
   }
   return (await store.match(url.href))||fetch(e.request);
 })());
});
