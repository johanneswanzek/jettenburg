'use strict';
// Spielt, was klangplan.js vorsieht: Musik nach Ort und Tageszeit auf zwei Spuren, Klänge an ihren Quellen, Klänge auf Zuruf. Wichtige Namen: klangAn, musikTakt, dorfklang, musikAusblick.
import './schnittstelle.js';
import {KLAENGE,KLANGQUELLEN,MUSIK,MUSIKAUFTAKT,fuehreMusik,musikZuEnde,musikort,musikpegel,neueMusik,quellenPegel} from './klangplan.js';
import {$,clamp,dist,file,stimmungName} from './welt.js';
import {anglePan,bus,context,effect,faders,hole,player,playing,silent,smooth,t} from './spiel.js';
import {wetterwerte} from './luft.js';
import {unterDach} from './regen.js';
// Zwei Audioelemente genügen für jede Blende. Sie werden wiederverwendet, denn am iPhone darf nur ein Element spielen, das der Finger einmal gestartet hat.
const MUSIKSPUREN=['Musik0','Musik1'],tracks={};
for(const [n,titel] of Object.entries(MUSIK))$('stueck').add(new window.Option(titel,n));
const musik=neueMusik(MUSIKAUFTAKT),schleifen={},klangruhe=KLANGQUELLEN.map(()=>null);
let klangsaat=1521,ruecksicht=1;
// Eigener Zufall wie beim Webstuhl, damit die Folge von rand() unberührt bleibt.
const klangzufall=()=>((klangsaat=Math.imul(klangsaat,1664525)+1013904223>>>0)/4294967296);
for(const n of MUSIKSPUREN){
 const el=tracks[n]=new Audio();el.preload='auto';
 el.onended=el.onerror=()=>{if(el.dataset.stueck){musikZuEnde(musik,el.dataset.stueck);el.dataset.stueck=''}}
}
const spurVon=stueck=>MUSIKSPUREN.find(n=>tracks[n].dataset.stueck===stueck);
// laut: Regler und Rücksicht auf Gespräche. bach: Abstand zum Bachlauf. Ist die Musik auf null oder der Ton aus, beginnt kein Stück und wird keines geladen.
function musikTakt(laut,dauer,spricht,bach){
 fuehreMusik(musik,{t,ort:musikort(player.x,player.z,bach,musik.ort),zeit:stimmungName,wahl:$('stueck').value,spricht,stumm:silent||!+$('music').value});
 if(musik.stueck!==null&&!spurVon(musik.stueck)){
  const frei=MUSIKSPUREN.find(n=>!(tracks[n].dataset.stueck in musik.anteile)),el=tracks[frei];
  el.dataset.stueck=musik.stueck;el.src=file(musik.stueck+'.mp3');
  // Aus der Pause heraus gewählt, beginnt es mit dem Weitergehen, siehe unlock().
  if(playing)el.play().catch(()=>{})
 }
 for(const n of MUSIKSPUREN){
  const el=tracks[n],anteil=musik.anteile[el.dataset.stueck];
  if(anteil===undefined&&el.dataset.stueck){el.pause();el.dataset.stueck=''}
  smooth(faders[n].gain,laut*musikpegel(anteil||0),dauer)
 }
}
// Klang aus KLAENGE auf Zuruf, zum Beispiel klangAn('Aufheben') oder klangAn('Stein',{x,z}). Ohne Ort klingt er beim Spieler.
// umgebung: Der Klang gehört zum Hintergrund und tritt wie die Quellen des Dorfs zurück, solange jemand spricht.
// staerke 0 bis 1, fassung legt die Nummer fest, sonst wechselt sie. immer spielt auch, während sich gerade Karte oder Auftragsbuch öffnet.
function klangAn(name,{x,z,staerke=1,fassung,immer=false,umgebung=false}={}){
 const k=KLAENGE[name];
 if(!k)throw new Error('Unbekannter Klang: '+name);
 const nah=x===undefined?1:clamp(1.12-dist(x-player.x,z-player.z)/22,0,1),g=$('ambient').value/100*k.pegel*staerke*nah*(umgebung?ruecksicht:1);
 if(!context||silent||g<.002)return;
 effect('K_'+name+(fassung??Math.floor(klangzufall()*k.fassungen)),g,false,x===undefined?0:anglePan(x,z)*.8,{rein:k.rein,immer})
}
const klangVorab=()=>Object.entries(KLAENGE).filter(([,k])=>k.vorab).flatMap(([n,k])=>Array.from({length:k.fassungen},(_,i)=>'K_'+n+i));
// Quellen des Dorfs, einmal je Bild. leise: Faktor, solange jemand spricht.
function dorfklang(leise,bach){
 ruecksicht=leise;
 if(!context||!playing)return;
 const amb=$('ambient').value/100*(silent?0:1);
 KLANGQUELLEN.forEach((q,i)=>{
  const k=KLAENGE[q.klang],pegel=amb*k.pegel*quellenPegel(q,player.x,player.z,bach,stimmungName,wetterwerte.z);
  if(k.schleife){schleife(q,k,pegel*leise);return}
  if(!pegel){klangruhe[i]=null;return}
  // Wer gerade erst in Hörweite kommt, wartet nur einen Teil der Pause.
  const [a,b]=q.pause,warte=(a+(b-a)*klangzufall())*(klangruhe[i]===null?.35:1);
  if(klangruhe[i]===null)klangruhe[i]=t+warte;
  if(t<klangruhe[i])return;
  klangruhe[i]=t+warte;
  const pan=q.ueberall===undefined?anglePan(q.x,q.z)*.8:klangzufall()*1.5-.75;
  effect('K_'+q.klang+Math.floor(klangzufall()*k.fassungen),pegel*leise,false,pan,{rein:k.rein})
 })
}
// Eine kreisende Quelle lebt nur, solange man sie hört. Der Kreis liegt innerhalb des Überstands der Datei und hat deshalb keine Naht.
function schleife(q,k,pegel){
 let s=schleifen[q.klang];
 if(!s){
  if(pegel<=.001)return;
  s=schleifen[q.klang]={still:null};
  hole('K_'+q.klang+'0').then(buffer=>{
   if(!buffer)return;
   s.node=context.createBufferSource();s.gain=context.createGain();s.pan=context.createStereoPanner?.();
   s.node.buffer=buffer;s.node.loop=true;s.node.loopStart=.2;s.node.loopEnd=.2+k.schleife;s.gain.gain.value=0;
   // Unter einem Dach klingt der Regen dumpf von draußen.
   if(q.regen){s.tief=context.createBiquadFilter();s.tief.type='lowpass';s.tief.frequency.value=18000;s.node.connect(s.tief);s.tief.connect(s.gain)}else s.node.connect(s.gain);
   if(s.pan){s.gain.connect(s.pan);s.pan.connect(bus)}else s.gain.connect(bus);
   s.node.start(0,.2+klangzufall()*k.schleife*.9)
  })
 }
 if(!s.node)return;
 if(s.tief)smooth(s.tief.frequency,unterDach?900:18000,.3);
 smooth(s.gain.gain,pegel*(s.tief&&unterDach?.5:1),.4);
 if(q.x!==undefined)smooth(s.pan?.pan,anglePan(q.x,q.z)*.75*clamp(dist(q.x-player.x,q.z-player.z)/6,0,1),.15);
 s.still=pegel>.001?null:s.still??t;
 if(s.still!==null&&t-s.still>3){s.node.stop();s.node.disconnect();delete schleifen[q.klang]}
}
// Stand für Tests und Messung: laufendes Stück, Anteile, Ort und kreisende Quellen.
const musikAusblick=()=>({stueck:musik.stueck,ort:musik.ort,anteile:{...musik.anteile},schleifen:Object.keys(schleifen),
 spuren:MUSIKSPUREN.map(n=>({stueck:tracks[n].dataset.stueck||'',pegel:faders[n]?.gain.goal??0,laeuft:!tracks[n].paused}))});
export {MUSIKSPUREN,dorfklang,klangAn,klangVorab,klangzufall,musikAusblick,musikTakt,tracks};
