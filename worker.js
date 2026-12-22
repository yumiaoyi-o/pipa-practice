"use strict";
const cacheName='pipa-practice-shell-1';
const urls=['./','./index.html','./layout.css','./practice.js','./icon.svg'].map(a=>new URL(a,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const store=await caches.open(cacheName);
 await store.addAll(urls.map(url=>new Request(url,{cache:'reload',credentials:'omit',referrerPolicy:'no-referrer'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);url.hash='';
 if(!urls.includes(url.href))return;
 e.respondWith((async()=>{
   const store=await caches.open(cacheName);
   return (await store.match(url.href))||fetch(e.request);
 })());
});
