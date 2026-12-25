'use strict';
// Der Wetterplan als reine Rechnung, ohne DOM und three.js (auch im Unit-Test geladen). Wichtige Namen: WETTERARTEN, wetterZur, festesWetter.
// Jeder Tag hat seine eigene Zufallsfolge mit dem Tag als Startwert. Gleicher Tag, gleiches Wetter, nichts davon wird gespeichert.
const WETTERARTEN={
 klar:{bedeckt:0,regen:0,nebel:0},
 bedeckt:{bedeckt:1,regen:0,nebel:0},
 regen:{bedeckt:1,regen:1,nebel:0},
 nebel:{bedeckt:0,regen:0,nebel:1}
};
// Ein Übergang dauert 20 Spielminuten und gehört zum neuen Abschnitt.
const WECHSEL=1/3,WETTERSAAT=11;
function folge(tag){
 let s=Math.imul(tag,2654435761)^WETTERSAAT;
 return ()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
}
// Die Abschnitte eines Tages: [{art, ab}], ab in Stunden. Ein Abschnitt dauert 2 bis 5 Stunden, um den Regen liegen Wolken.
const plaene=new Map();
function planeTag(tag){
 if(plaene.has(tag))return plaene.get(tag);
 const wurf=folge(tag),plan=[];
 const fuelle=(ab,bis)=>{
  const lang=bis-ab;if(lang<=0)return;
  const n=Math.max(Math.ceil(lang/5),Math.round(lang/3.5));
  for(let i=0;i<n;i++)plan.push({ab:ab+lang*i/n,art:tag>1&&wurf()<.075?'bedeckt':'klar'})
 };
 if(tag<1)fuelle(0,24);
 else{
  let frei=0;
  if(tag===1){fuelle(0,16);frei=16}
  else if(wurf()<.7){
   const ab=5+wurf()*.6,bis=ab+2+wurf()*1;
   fuelle(0,ab);plan.push({ab,art:'nebel'});frei=bis
  }
  if(wurf()<.82){
   const vor=2+wurf(),regen=2+wurf()*3,nach=2+wurf(),lang=Math.min(24-frei,vor+regen+nach);
   let ab=frei+wurf()*(24-frei-lang);
   // Eine Lücke unter zwei Stunden wäre kein ganzer Abschnitt.
   if(ab-frei<2)ab=frei;
   if(24-ab-lang<2)ab=24-lang;
   if(ab-frei<2)ab=frei;
   fuelle(frei,ab);
   const ende=ab+lang;
   plan.push({ab,art:'bedeckt'},{ab:ab+vor,art:'regen'},{ab:ende-nach,art:'bedeckt'});
   fuelle(ende,24)
  }else fuelle(frei,24)
 }
 if(plaene.size>8)plaene.clear();
 plaene.set(tag,plan);return plan
}
// Der Plan von gestern, heute und morgen am Stück, gezählt ab heute 0 Uhr.
const abschnitte=tag=>[-1,0].flatMap(d=>planeTag(tag+d).map(({art,ab})=>({art,ab:ab+24*d})));
// Wetter zu Tag und Stunde: {art, bedeckt, regen, nebel, naesse}, alle Zahlen 0 bis 1.
function wetterZur(tag,stunde){
 const plan=abschnitte(tag),i=plan.findLastIndex(a=>a.ab<=stunde),{art,ab}=plan[i];
 const neu=WETTERARTEN[art],alt=WETTERARTEN[plan[i-1].art],q=Math.min(1,(stunde-ab)/WECHSEL),wert=k=>alt[k]+(neu[k]-alt[k])*q;
 // Im Regen steigt die Nässe in einer Stunde auf 1, danach trocknet es drei Stunden lang.
 const nass=plan.findLastIndex((a,k)=>k<=i&&a.art==='regen');
 const naesse=nass<0?0:nass===i?Math.min(1,stunde-ab):Math.max(0,1-(stunde-plan[nass+1].ab)/3);
 return {art,bedeckt:wert('bedeckt'),regen:wert('regen'),nebel:wert('nebel'),naesse}
}
// Fest gewähltes Wetter in voller Stärke.
const festesWetter=art=>({art,...WETTERARTEN[art],naesse:art==='regen'?1:0});
export {WETTERARTEN,festesWetter,wetterZur};
