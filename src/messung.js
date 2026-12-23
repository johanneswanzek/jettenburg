'use strict';
// Messanzeige mit ?messung=1: Bildrate und Zeichenlast zum Ablesen und Kopieren. Wichtige Namen: messungAus, messwerte, zeigeMessung.

function messungAus(suche){return new URLSearchParams(suche||'').get('messung')==='1'}

function messwerte(zeiten){
 const n=zeiten.length;if(!n)return {mittel:0,schlecht:0,zeit:0};
 const summe=zeiten.reduce((a,b)=>a+b,0),lang=[...zeiten].sort((a,b)=>b-a).slice(0,Math.max(1,Math.round(n/100)));
 return {mittel:n/summe,schlecht:lang.length/lang.reduce((a,b)=>a+b,0),zeit:summe/n*1000}
}

// messStand ist der neueste Text. Im Feld bleibt ein markierter Text bis zu 15 Sekunden stehen, zum Kopieren von Hand.
let messAn=null,messFeld=null,messStand='',messMarkiertSeit=null,messSeit=0,messSumme=0,messDreiecke=0,messAufrufe=0;
const messZeiten=[];

function messAnlegen(){
 const kasten=document.createElement('div');kasten.id='messung';
 kasten.style.cssText='position:fixed;left:env(safe-area-inset-left);top:env(safe-area-inset-top);z-index:50;background:rgba(0,0,0,.6);color:#fff;font:12px/1.4 monospace;padding:6px 8px;white-space:pre';
 const text=document.createElement('div'),knopf=document.createElement('button');
 // Am Textfeld selbst: spiel.css setzt user-select:none für jedes Element.
 text.style.cssText='user-select:text;-webkit-user-select:text';
 knopf.textContent='Kopieren';knopf.addEventListener('pointerdown',e=>e.stopPropagation());
 knopf.onclick=()=>{
  const markiere=()=>{text.textContent=messStand;messMarkiertSeit=null;document.getSelection().selectAllChildren(text)};
  if(!navigator.clipboard)return markiere();
  navigator.clipboard.writeText(messStand.replace(/\n/g,' · ')).catch(markiere)
 };
 kasten.append(text,knopf);document.body.append(kasten);return text
}

// Die Frist läuft nach der Uhr: Auf langsamen Rechnern zählt kein Bild in die Messung.
function messZeigen(){
 const auswahl=document.getSelection();
 if(auswahl.isCollapsed||!messFeld.contains(auswahl.anchorNode)){messMarkiertSeit=null;if(messFeld.textContent!==messStand)messFeld.textContent=messStand;return}
 messMarkiertSeit??=performance.now();
 if(performance.now()-messMarkiertSeit>=15000)messFeld.textContent=messStand
}

// spiel reicht den Stand herein, damit das Modul nichts importiert und im Unit-Test lädt.
// dt ist die ungekürzte Bildzeit. Über 1 Sekunde war der Tab im Hintergrund.
function zeigeMessung(dt,spiel){
 if(messAn===null)messAn=messungAus(location.search);
 if(!messAn)return;
 messFeld??=messAnlegen();
 if(dt<=1)messSammeln(dt,spiel);
 messZeigen()
}

function messSammeln(dt,{renderer,factor,knapp,small}){
 messZeiten.push(dt);messSumme+=dt;
 while(messSumme>10)messSumme-=messZeiten.shift();
 messDreiecke=Math.max(messDreiecke,renderer.info.render.triangles);messAufrufe=Math.max(messAufrufe,renderer.info.render.calls);
 messSeit+=dt;if(messSeit<1&&messStand)return;
 const w=messwerte(messZeiten),zahl=(x,stellen=0)=>x.toLocaleString('de-DE',{minimumFractionDigits:stellen,maximumFractionDigits:stellen});
 messStand=[
  `Bilder/s ${zahl(w.mittel)} · schlecht ${zahl(w.schlecht)}`,
  `Bildzeit ${zahl(w.zeit)} ms`,
  `Dreiecke ${zahl(messDreiecke)} · Aufrufe ${zahl(messAufrufe)}`,
  `Texturen ${zahl(renderer.info.memory.textures)}`,
  `Auflösung ${zahl(factor,2)} · knapp ${knapp?'ja':'nein'} · Fassung ${small?'sparsam':'voll'}`,
  `Bild ${innerWidth} × ${innerHeight} · DPR ${zahl(devicePixelRatio,Number.isInteger(devicePixelRatio)?0:2)}`
 ].join('\n');
 messSeit=0;messDreiecke=0;messAufrufe=0
}

export {messungAus,messwerte,zeigeMessung};
