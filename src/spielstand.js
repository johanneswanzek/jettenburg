'use strict';
// Speicherform des Spielstands als reine Funktionen ohne DOM: packen, lesen, prüfen, migrieren. Wichtige Namen: STAND_SCHLUESSEL, packeStand, leseStand, migriereStand.
// Saved game as plain data: pack, read, check, migrate. No DOM and no renderer in this file,
// so that tests/unit/spielstand.test.js runs the very same code without a browser.
// The storage slot keeps its name. The format carries its own version `v` and is lifted by STAND_UMZUEGE.
const STAND_SCHLUESSEL='jettenburg.v1';
// STAND_UMZUEGE[n-1] turns a record of version n into version n+1. The current version is the length plus one.
const STAND_UMZUEGE=[];
const standZahl=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const standDing=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
function packeStand({fortschritt,einstellungen},version=STAND_UMZUEGE.length+1){
 const rund=(n,stellen)=>+n.toFixed(stellen);
 const satz={v:version,settings:einstellungen};
 if(fortschritt){
  const {stage,done,player:{x,z,yaw,pitch},mausfund,abend,uhr,reihen,tasche}=fortschritt;
  // Centimetres are plenty. Rounding also keeps an idle player from producing a new record every time.
  satz.progress={stage,done,player:{x:rund(x,2),z:rund(z,2),yaw:rund(yaw,3),pitch:rund(pitch,3)}};
  if(mausfund===true)satz.progress.mausfund=true;
  // Einmal Abend bleibt Abend, auch wenn danach noch ein Auftrag einer Reihe beginnt.
  if(abend===true)satz.progress.abend=true;
  if(uhr)satz.progress.uhr={tag:uhr.tag,stunde:Math.min(23.99,rund(uhr.stunde,2))};
  if(reihen)satz.progress.reihen=reihen;
  if(tasche)satz.progress.tasche=tasche
 }
 return JSON.stringify(satz)
}
function migriereStand(satz,umzuege=STAND_UMZUEGE){
 if(!standDing(satz)||!Number.isInteger(satz.v)||satz.v<1||satz.v>umzuege.length+1)return null;
 for(let v=satz.v;v<=umzuege.length&&satz;v++)satz=umzuege[v-1](satz);
 return standDing(satz)?satz:null
}
// `welt` describes what the running game knows: {finale, stationen:{stage:count}, grenzen:[x0,x1,z0,z1], wahl:{id:[values]}}.
// Always answers {fortschritt, einstellungen, fremd}. `fremd` marks a record of a newer version than this game knows.
// Its content is not interpreted, and the caller must not overwrite it unasked. Whatever cannot be trusted is left out and never throws:
// Die Tasche kommt zurück, wie sie gespeichert ist: liesTasche() in gegenstaende.js kennt die Gegenstände und prüft sie.
// an unusable stage drops the whole progress, a bad position or station list only falls back to its default.
function leseStand(text,welt,umzuege=STAND_UMZUEGE){
 const leer={fortschritt:null,einstellungen:{},fremd:false};
 if(typeof text!=='string')return leer;
 let satz;
 try{
  const roh=JSON.parse(text);
  if(standDing(roh)&&Number.isInteger(roh.v)&&roh.v>umzuege.length+1)return {...leer,fremd:true};
  satz=migriereStand(roh,umzuege)
 }catch{return leer}
 if(!satz)return leer;
 const einstellungen={},s=standDing(satz.settings)?satz.settings:{};
 if(typeof s.silent==='boolean')einstellungen.silent=s.silent;
 for(const id of ['music','voice','ambient','umsehen'])if(standZahl(s[id],0,100))einstellungen[id]=Math.round(s[id]);
 for(const [id,werte] of Object.entries(welt.wahl))if(werte.includes(s[id]))einstellungen[id]=s[id];
 const p=satz.progress;
 if(!standDing(p)||!Number.isInteger(p.stage)||p.stage<0||p.stage>welt.finale)return {fortschritt:null,einstellungen,fremd:false};
 const anzahl=welt.stationen[p.stage]||0;
 // All stations done cannot be a resting state: the stage would have moved on.
 const gueltig=Array.isArray(p.done)&&p.done.length===anzahl&&p.done.every(d=>typeof d==='boolean')&&p.done.includes(false);
 const done=gueltig?p.done.slice():Array(anzahl).fill(false);
 const [x0,x1,z0,z1]=welt.grenzen,o=p.player;
 const player=standDing(o)&&standZahl(o.x,x0,x1)&&standZahl(o.z,z0,z1)&&standZahl(o.yaw,-1e6,1e6)&&standZahl(o.pitch,-1.5,1.5)?{x:o.x,z:o.z,yaw:o.yaw,pitch:o.pitch}:null;
 const u=p.uhr,uhr=standDing(u)&&Number.isInteger(u.tag)&&u.tag>=1&&u.tag<=9999&&standZahl(u.stunde,0,24)&&u.stunde<24?{tag:u.tag,stunde:u.stunde}:null;
 return {fortschritt:{stage:p.stage,done,player,...(p.mausfund===true?{mausfund:true}:{}),...(p.abend===true?{abend:true}:{}),...(uhr?{uhr}:{}),...(standDing(p.reihen)?{reihen:p.reihen}:{}),...(standDing(p.tasche)?{tasche:p.tasche}:{})},einstellungen,fremd:false}
}
export {STAND_SCHLUESSEL,STAND_UMZUEGE,leseStand,migriereStand,packeStand};
