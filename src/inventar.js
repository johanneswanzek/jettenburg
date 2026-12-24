'use strict';
// Die Tasche im Spiel: Zustand, Geben und Nehmen für Aufträge, Aufheben, Anlegen, Essen, Fenster „Tasche“. Wichtige Namen: tasche, erhalte, gibAb, besitzt, hebeAuf, stufeErfuellt, stationErfuellt, oeffneTasche, setzeTasche.
import './ausruestung.js';
import {ARTEN,DINGE,FUNDORTE,PLAETZE,anzahl,dingName,gib,hat,legeAb,legeAn,liesTasche,neueTasche,nimm,tascheAusStufen,traegt,wendeStationAn,wendeStufeAn,wirkung} from './gegenstaende.js';
import {AUSRUESTUNG,zeigeAusruestung,zeigeFunde} from './ausruestung.js';
import {closeDialog,direct,hint,openDialog,sichern,t} from './spiel.js';
import {$,file,mobile} from './welt.js';
import {STUFEN} from './auftragsdaten.js';
import {handle} from './handlung.js';
let tasche=neueTasche(),gestaerktBis=-1,gewaehlt=null;
// Was seit dem letzten Blick in die Tasche dazukam.
const neuInTasche=new Set();
// Für Aufträge. Sie sichern und melden selbst, damit ein Schritt mit mehreren Dingen nur einmal speichert.
function erhalte(id,n=1){gib(tasche,id,n);neuInTasche.add(id);zeigeTaschenknopf()}
function gibAb(id,n=1){
 const da=nimm(tasche,id,n);
 if(da){if(!hat(tasche,id))neuInTasche.delete(id);zeigeAusruestung();zeigeTaschenknopf()}
 return da
}
const besitzt=(id,n=1)=>hat(tasche,id,n);
function uebernimm({genommen,erhalten}){
 for(const [id] of erhalten)neuInTasche.add(id);
 for(const [id] of genommen)if(!hat(tasche,id))neuInTasche.delete(id);
 zeigeAusruestung();zeigeTaschenknopf()
}
function stufeErfuellt(stufe){uebernimm(wendeStufeAn(tasche,stufe))}
function stationErfuellt(stufe){uebernimm(wendeStationAn(tasche,stufe))}
function hebeAuf(k){
 const {ding:id,menge=1}=FUNDORTE[k],{platz,beide}=DINGE[id];
 if(tasche.funde.includes(k))return;
 tasche.funde.push(k);erhalte(id,menge);
 // Ist der Platz frei, wandert das Fundstück gleich dorthin. Was man schon trägt, bleibt.
 const frei=platz&&!tasche.an[platz]&&!(beide&&tasche.an.links)&&!(platz==='links'&&DINGE[tasche.an.rechts]?.beide);
 if(frei)legeAn(tasche,id);
 handle('aufnehmen',{ding:id,ort:FUNDORTE[k],beiKontakt:zeigeFunde});zeigeAusruestung();
 hint((frei?'Angelegt':'Eingesteckt')+' · '+dingName(id,menge)+(mobile?'':'   ·   I  Tasche'),3.4);
 sichern()
}
const tempo=()=>wirkung(tasche,t<gestaerktBis).tempo;
// Lädt eine geprüfte Tasche oder leitet sie bei alten Spielständen aus dem Fortschritt ab.
function setzeTasche(fortschritt){
 tasche=!fortschritt?neueTasche():liesTasche(fortschritt.tasche)||tascheAusStufen(STUFEN,fortschritt.stage,fortschritt.done.filter(Boolean).length,fortschritt.reihen?.dinge);
 neuInTasche.clear();gestaerktBis=-1;gewaehlt=null;
 zeigeFunde();zeigeAusruestung();zeigeTaschenknopf()
}

// --- Fenster ---------------------------------------------------------------------------------
const tafelBild='url("'+file('ausruestung_tafel.webp')+'")';
function dingBild(id){
 const b=document.createElement('i');b.className='dingBild';b.setAttribute('aria-hidden','true');
 if(!AUSRUESTUNG)return b;
 const n=AUSRUESTUNG.bilder.indexOf(id),s=AUSRUESTUNG.spalten,z=Math.ceil(AUSRUESTUNG.bilder.length/s);
 b.style.backgroundImage=tafelBild;b.style.backgroundSize=s*100+'% '+z*100+'%';
 b.style.backgroundPosition=(n%s)/(s-1)*100+'% '+Math.floor(n/s)/(z-1)*100+'%';
 return b
}
function zeigeTaschenknopf(){$('beutel').classList.toggle('neu',neuInTasche.size>0)}
function fach(id,beschriftung,zahl){
 const b=document.createElement('button');b.type='button';b.className='fach';
 if(id){
  b.append(dingBild(id));b.dataset.ding=id;
  b.classList.toggle('neu',neuInTasche.has(id));
  b.setAttribute('aria-pressed',String(id===gewaehlt));
  if(zahl>1){const z=document.createElement('b');z.textContent=zahl;b.append(z)}
  b.onclick=()=>{gewaehlt=id;neuInTasche.delete(id);maleTasche(id)}
 }else b.disabled=true;
 b.setAttribute('aria-label',beschriftung);b.title=beschriftung;
 return b
}
// fokus: Dieses Fach bekommt nach dem Neuzeichnen den Fokus zurück, sonst verliert ihn die Tastatur.
function maleTasche(fokus=null){
 const am=$('amLeib'),drin=$('inTasche'),wahl=$('dingWahl');
 am.replaceChildren(...Object.entries(PLAETZE).map(([platz,name])=>{
  const id=tasche.an[platz]||null,li=document.createElement('li'),s=document.createElement('span');
  s.textContent=name;li.dataset.platz=platz;li.append(fach(id,name+': '+(id?dingName(id):'frei')),s);return li
 }));
 // Angelegtes steht links. In der Tasche liegt nur, was darüber hinaus da ist.
 const rest=Object.keys(DINGE).map(id=>[id,anzahl(tasche,id)-(traegt(tasche,id)?1:0)]).filter(([,n])=>n>0);
 const leer=Math.max(0,8-rest.length,(4-rest.length%4)%4);
 drin.replaceChildren(...rest.map(([id,n])=>fach(id,dingName(id,n),n)),...Array.from({length:leer},()=>fach(null,'Leeres Fach')));
 wahl.replaceChildren();
 if(gewaehlt&&!besitzt(gewaehlt))gewaehlt=null;
 if(gewaehlt){
  const d=DINGE[gewaehlt],kopf=document.createElement('div'),h=document.createElement('h3'),art=document.createElement('small'),p=document.createElement('p');
  h.textContent=dingName(gewaehlt,anzahl(tasche,gewaehlt));art.textContent=ARTEN[d.art]+(d.beide?' · Beide Hände':'');p.textContent=d.text;
  kopf.append(h,art,p);wahl.append(dingBild(gewaehlt),kopf);
  const tat=(name,fn)=>{const b=document.createElement('button');b.type='button';b.id='dingTat';b.textContent=name;b.onclick=fn;kopf.append(b)};
  if(d.platz)tat(traegt(tasche,gewaehlt)?'Ablegen':'Anlegen',()=>wechsleDing(gewaehlt));
  if(d.staerkt)tat('Essen',()=>isDing(gewaehlt))
 }else{
  const p=document.createElement('p'),orte=Object.keys(FUNDORTE).length;
  p.textContent=tasche.funde.length<orte?'Wähle ein Fach. Im Dorf liegt noch manches herum: '+tasche.funde.length+' von '+orte+' gefunden.':'Wähle ein Fach. Du hast alles gefunden, was im Dorf herumlag.';
  wahl.append(p)
 }
 zeigeTaschenknopf();
 // Bei voller Tasche läge die Beschreibung am Handy sonst unter dem Rand.
 if(gewaehlt&&$('tasche').open)wahl.scrollIntoView({block:'nearest'});
 if(fokus)(fokus==='tat'&&$('dingTat')||$('tasche').querySelector('[data-ding="'+gewaehlt+'"]'))?.focus({preventScroll:true})
}
function wechsleDing(id){
 if(traegt(tasche,id))legeAb(tasche,DINGE[id].platz);else legeAn(tasche,id);
 zeigeAusruestung();sichern();maleTasche('tat')
}
function isDing(id){
 if(!gibAb(id))return;
 gestaerktBis=Math.max(t,gestaerktBis)+DINGE[id].staerkt;
 hint('Gegessen · '+dingName(id)+'. Du gehst eine Weile leichter.',3.4);
 sichern();maleTasche('tat')
}
function oeffneTasche(){if(direct)return;gewaehlt=null;maleTasche();openDialog('tasche')}
$('beutel').onclick=oeffneTasche;
$('tasche').oncancel=e=>{e.preventDefault();closeDialog($('tasche'))};
export {besitzt,erhalte,gibAb,hebeAuf,maleTasche,oeffneTasche,setzeTasche,stationErfuellt,stufeErfuellt,tasche,tempo};
