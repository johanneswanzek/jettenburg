'use strict';
// Regie für das Umfeld des Spielers als reine Rechnung (auch im Unit-Test geladen): hält Straßen belebt, ohne dass jemand sichtbar auftaucht, und wählt kleine Ereignisse. Wichtige Namen: UMFELD, wenigLos, versetze, durchzug, EREIGNISSE, waehleEreignis.
// soll: So viele Leute soll der Spieler im Umkreis `nah` sehen können, wer auf dem Weg zu ihm ist, zählt mit. Darüber hinaus kommt niemand dazu, an der Kirche ist das Handy ohnehin ausgelastet.
// fern: Nur wer weiter weg ist, darf versetzt werden. weit: Ab hier zeichnet das Spiel niemanden mehr, näher muss etwas die Sicht verdecken.
const UMFELD={soll:4,nah:40,fern:80,weit:76,ab:16,bis:92};
const abstand=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// `leute` sind {x, z, ziel}, `verdeckt` wie bei versetze().
function wenigLos(spieler,leute,verdeckt=()=>false){return leute.filter(o=>{const d=abstand(o,spieler);return d<UMFELD.nah&&!verdeckt(o)||o.ziel&&d<UMFELD.weit&&abstand(o.ziel,spieler)<26&&d>abstand(o.ziel,spieler)+4}).length<UMFELD.soll}
// Holt den Entferntesten auf einen Weg in der Nähe: {wer, start, ziel} oder null. `leute` sind {x, z, frei}, frei heißt: nicht in einem Ereignis und nicht im Gespräch.
// `verdeckt(p)` sagt, ob der Spieler den Punkt nicht sehen kann. Das gilt auch, wenn er sich umdreht: Der Blick zählt nicht, nur Wände.
function versetze({spieler,leute,knoten,imNetz,verdeckt,zufall}){
 const wer=leute.filter(o=>o.frei&&abstand(o,spieler)>UMFELD.fern).sort((a,b)=>abstand(b,spieler)-abstand(a,spieler))[0];
 if(!wer)return null;
 const ringe=[[],[]];
 for(let i=0;i<knoten.length;i++){
  if(!imNetz(i))continue;
  const d=abstand(knoten[i],spieler);
  if(d>4&&d<26)ringe[0].push(knoten[i]);else if(d>UMFELD.ab&&d<UMFELD.bis)ringe[1].push(knoten[i])
 }
 if(!ringe[0].length)return null;
 // Höchstens 24 Stichproben, damit die Sichtprüfung kein Bild kostet. Zuerst zählt der nächste Punkt, der passt.
 let start=null;
 for(let n=0;n<24&&ringe[1].length;n++){
  const p=ringe[1][Math.floor(zufall()*ringe[1].length)],d=abstand(p,spieler);
  if(start&&d>=abstand(start,spieler)||leute.some(o=>abstand(o,p)<1.2)||d<UMFELD.weit&&!verdeckt(p))continue;
  start=p
 }
 return start&&{wer,start,ziel:ringe[0][Math.floor(zufall()*ringe[0].length)]}
}
// Ein Weg, der am Spieler vorbeiführt: Anfang und Ende verdeckt oder außer Sichtweite, dazwischen ein Punkt in 5 bis 15 m Abstand. {start, mitte, ende} oder null.
function durchzug({spieler,knoten,imNetz,verdeckt,zufall}){
 const nah=[],aussen=[];
 for(let i=0;i<knoten.length;i++){
  if(!imNetz(i))continue;
  const d=abstand(knoten[i],spieler);
  if(d>5&&d<15)nah.push(knoten[i]);else if(d>UMFELD.ab&&d<UMFELD.bis)aussen.push(knoten[i])
 }
 if(!nah.length)return null;
 const mitte=nah[Math.floor(zufall()*nah.length)],enden=[];
 for(let n=0;n<40&&aussen.length&&enden.length<2;n++){
  const p=aussen[Math.floor(zufall()*aussen.length)];
  if(abstand(p,spieler)<UMFELD.weit&&!verdeckt(p)||enden.length&&abstand(p,enden[0])<45)continue;
  enden.push(p)
 }
 return enden.length<2?null:{start:enden[0],mitte,ende:enden[1]}
}
// Kleine Ereignisse, die am Spieler vorbeiziehen. pause: Sekunden, bis es wieder vorkommen darf. zeiten: ohne Angabe immer außer nachts.
// weg: Es zieht auf einem Weg vorbei. ort: Es geschieht nur im Umkreis von `radius` um diesen Punkt.
const EREIGNISSE=[
 {id:'ochsenkarren',pause:420,weg:true,zeiten:['morgen','nachmittag'],text:'Ein Ochsenkarren rumpelt durchs Dorf.'},
 {id:'gaensezug',pause:300,weg:true,text:'Eine Magd treibt ihre Gänse heim.'},
 {id:'hundkatze',pause:240,weg:true,text:'Ein Hund jagt eine Katze.'},
 {id:'wettlauf',pause:260,weg:true,text:'Kinder rennen um die Wette.'},
 {id:'bote',pause:360,weg:true,text:'Ein Bote hat es eilig.'},
 {id:'schwein',pause:380,weg:true,zeiten:['morgen','nachmittag'],text:'Ein Schwein ist ausgebüxt.'},
 {id:'plausch',pause:200,text:'Nachbarn stecken die Köpfe zusammen.'},
 {id:'kirchgang',pause:600,ort:{x:-13,z:-14},radius:90,text:'Die Leute gehen zur Kirche.'}
];
// `zuletzt` nennt je Kennung, wann das Ereignis zuletzt begann. Es gewinnt das, dessen Pause am längsten vorbei ist, bei Gleichstand der Zufall.
function waehleEreignis({t,zeit,spieler,zuletzt,zufall,moeglich=()=>true}){
 const offen=EREIGNISSE.filter(e=>moeglich(e.id)&&zeit!=='nacht'&&(!e.zeiten||e.zeiten.includes(zeit))&&(!e.ort||abstand(e.ort,spieler)<e.radius)&&t-(zuletzt[e.id]??-Infinity)>=e.pause);
 let beste=null,wert=-1;
 for(const e of offen){const w=(zuletzt[e.id]===undefined?1e6:t-zuletzt[e.id]-e.pause)+zufall()*60;if(w>wert){beste=e;wert=w}}
 return beste
}
export {EREIGNISSE,UMFELD,durchzug,versetze,waehleEreignis,wenigLos};
