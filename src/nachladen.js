'use strict';
// Holt nach dem Startknopf alles, was vor dem ersten Bild nicht nötig ist, das Nächste zuerst. Wichtige Namen: spaeter, starteNachladen, nachladen, naehe.
const wartend=[],GLEICHZEITIG=12;
// offen: angemeldet und noch nicht fertig. versuche: wie oft etwas nach einem Fehlschlag neu geholt wurde.
const nachladen={offen:0,versuche:0};
let laeuft=0,frei=false,bildzeit=0;
const bereit=[];
// `lade` holt eine Datei und liefert die Funktion, die sie einsetzt. `rang()` ist die Entfernung zum Spieler in Metern.
function spaeter(rang,lade){
 nachladen.offen++;
 reiheEin({rang,lade,pause:2000})
}
function reiheEin(teil){wartend.push(teil);if(frei)ladeNaechstes()}
function starteNachladen(){frei=true;ladeNaechstes()}
function ladeNaechstes(){
 while(laeuft<GLEICHZEITIG&&wartend.length){
  wartend.sort((a,b)=>a.rang()-b.rang());
  ladeTeil(wartend.shift())
 }
}
// Einsetzen kostet Zeit auf der Grafikkarte: höchstens 60 Teile in der Sekunde, bei flüssigem Lauf also eines je Bild, damit nichts ruckelt.
function setzeBereiteEin(){
 const jetzt=performance.now();
 for(let n=Math.max(1,Math.min(12,Math.round((jetzt-bildzeit)/17)));n>0&&bereit.length;n--)bereit.shift()();
 bildzeit=jetzt;if(bereit.length)requestAnimationFrame(setzeBereiteEin)
}
async function ladeTeil(teil){
 laeuft++;
 try{
  const setzeEin=await teil.lade();
  await new Promise(dran=>{if(bereit.push(dran)===1){bildzeit=performance.now();requestAnimationFrame(setzeBereiteEin)}});
  setzeEin();nachladen.offen--
 }catch(fehler){
  // Kein Netz oder Abbruch: später noch einmal, mit wachsender Pause bis zu einer Minute. Das Spiel läuft solange mit der groben Fassung.
  nachladen.versuche++;setTimeout(reiheEin,teil.pause,teil);teil.pause=Math.min(60000,teil.pause*2)
 }
 laeuft--;ladeNaechstes()
}
// Kleinster Abstand jeder Karte in der Szene zu einem Ort. Karten, die nur ein Shader kennt (Boden, Putz), fehlen hier und gelten als ganz nah.
function naehe(szene,x,z){
 const weit=new Map();
 szene.updateMatrixWorld();
 szene.traverse(o=>{
  if(!o.isMesh)return;
  const m=o.matrixWorld.elements,b=o.isInstancedMesh?o.instanceMatrix.array:null,anzahl=b?o.count:1,schritt=16*Math.ceil(anzahl/200);
  let d=b?Infinity:Math.hypot(m[12]-x,m[14]-z);
  if(b)for(let i=0;i<anzahl*16;i+=schritt)d=Math.min(d,Math.hypot(m[12]+b[i+12]-x,m[14]+b[i+14]-z));
  for(const stoff of [].concat(o.material))for(const karte of Object.values(stoff))if(karte?.isTexture&&!(weit.get(karte)<=d))weit.set(karte,d)
 });
 return weit
}
export {nachladen,naehe,spaeter,starteNachladen};
