'use strict';
// Was der Dorfplan und die kleine Karte zeigen, als reine Funktionen ohne DOM: alle offenen Aufträge mit ihren Zielen, die Lage der Marken, der Satz zum Ort. Wichtige Namen: planAuftraege, planMarken, himmelsrichtung, chronikZeile, CHRONIK.
// Läuft auch in Node (tests/unit/planziele.test.js).
import {NEBEN} from './reihen.js';
import {aufgabeVon,gilt,laufende,zieleVon} from './reihenlauf.js';
// Ziele mit demselben Namen (fünf Weiden am Bach) sind eine Zeile. x und z sind die Stelle, die von `von` aus am nächsten liegt.
function planBuendel(ziele,von){
 const nach=new Map(),weit=o=>Math.hypot(o.x-von.x,o.z-von.z);
 for(const z of ziele){
  const da=nach.get(z.name);
  if(!da){nach.set(z.name,{...z,anzahl:1});continue}
  da.anzahl++;da.frei&&=z.frei;
  if(weit(da)>weit(z)){da.x=z.x;da.z=z.z}
 }
 return [...nach.values()].sort((a,b)=>a.frei-b.frei||weit(a)-weit(b))
}
// kette: {titel, aufgabe, ziele:[{name,x,z}]} der alten Kette oder null nach ihrem Ende. ort(id,k,ziel) liefert {name,x,z} eines Ziels der Reihen oder null.
// Die Nummer folgt der Reihenfolge im Auftragsbuch und bleibt gleich, solange sich die Liste nicht ändert.
function planAuftraege(lauf,kette,ort,von){
 const alle=kette?[{id:null,titel:kette.titel,aufgabe:kette.aufgabe,ziele:kette.ziele.map(z=>({...z,frei:false}))}]:[];
 for(const id of laufende(lauf))alle.push({id,titel:NEBEN[id].titel,aufgabe:aufgabeVon(lauf,id),
  ziele:zieleVon(lauf,id).flatMap(({k,ziel})=>{const o=ort(id,k,ziel);return o?[{name:o.name,x:o.x,z:o.z,frei:!!ziel.frei}]:[]})});
 return alle.map((a,i)=>({...a,nr:i+1,verfolgt:a.id===lauf.verfolgt,ziele:planBuendel(a.ziele,von)}))
}
// Marken in CSS-Punkten auf einem Blatt der Größe breite x hoehe. ansicht: {k: Punkte je Meter, cx, cz: Weltpunkt in der Blattmitte}.
// Eine Marke ist SIEGEL hoch und je Nummer SIEGEL breit. Was sich überdeckt, wird eine Marke mit allen Nummern. Was außerhalb liegt, sitzt am Rand.
const SIEGEL=22;
function planMarken(auftraege,{k,cx,cz},breite,hoehe){
 const mx=breite/2,my=hoehe/2,innen=SIEGEL/2+6,marken=[];
 for(const {nr,verfolgt,ziele} of auftraege)for(const {x,z} of ziele){
  let u=(x-cx)*k,v=(z-cz)*k;
  const zuviel=Math.max(Math.abs(u)/(mx-innen),Math.abs(v)/(my-innen));
  if(zuviel>1){u/=zuviel;v/=zuviel}
  marken.push({x:mx+u,y:my+v,nummern:[nr],verfolgt,rand:zuviel>1,winkel:Math.atan2(u,-v),zahl:1})
 }
 const deckt=(a,b)=>(a.nummern.length+b.nummern.length)*SIEGEL/2+4>Math.abs(a.x-b.x)&&SIEGEL+4>Math.abs(a.y-b.y);
 const einpassen=m=>{const halb=m.nummern.length*SIEGEL/2+6;m.x=Math.min(breite-halb,Math.max(halb,m.x))};
 for(let weiter=true;weiter;){
  weiter=false;
  suche:for(let i=0;marken.length>i;i++)for(let j=i+1;marken.length>j;j++){
   const a=marken[i],b=marken[j];if(!deckt(a,b))continue;
   const n=a.zahl+b.zahl;
   a.x=(a.x*a.zahl+b.x*b.zahl)/n;a.y=(a.y*a.zahl+b.y*b.zahl)/n;a.zahl=n;
   a.nummern=[...new Set([...a.nummern,...b.nummern])].sort((p,q)=>p-q);a.verfolgt||=b.verfolgt;a.rand&&=b.rand;
   einpassen(a);marken.splice(j,1);weiter=true;break suche
  }
 }
 return marken
}
// x wächst nach Osten, z nach Süden.
const himmelsrichtung=(dx,dz)=>['nördlich','nordöstlich','östlich','südöstlich','südlich','südwestlich','westlich','nordwestlich'][(Math.round(Math.atan2(dx,-dz)/(Math.PI/4))+8)%8];
// Ein Satz zu jedem Ort der Karte. ort zählt wie landmarks in ort.js. Der erste passende Eintrag gilt, der letzte je Ort hat keine Bedingung.
// wenn wie in reihen.js, dazu ab: Stufe der alten Kette, die mindestens erreicht ist.
const CHRONIK=[
 {ort:0,wenn:{fertig:['burg'],schalter:['balken-ahn']},text:'Die Glocke hängt am Balken von Veits Großvater. Den hast du ausgesucht.'},
 {ort:0,wenn:{fertig:['burg']},text:'Ein glatter Eichenbalken trägt jetzt die Glocke. Im Turm knarrt nichts mehr.'},
 {ort:0,wenn:{fertig:['besuch'],schalter:['talg']},text:'Die Kirche ist geschmückt. Nach Hammel riecht sie trotzdem.'},
 {ort:0,wenn:{fertig:['besuch']},text:'Wachs, Leinen und Salbei: So festlich war St. Ulrich lange nicht.'},
 {ort:0,wenn:{fertig:['riemen']},text:'Die Glocke läutet wieder. Der neue Riemen hält.'},
 {ort:0,ab:3,text:'Konrad hat für dich geläutet, dreimal.'},
 {ort:0,text:'Unter dem Treppengiebel wartet Konrad auf sein Brot.'},
 {ort:1,text:'Hier kommt das Dorf zusammen, wenn es etwas zu bereden gibt.'},
 {ort:2,text:'Vor diesem Haus geht jeder vorbei, der zur Kirche will.'},
 {ort:3,text:'Hohe Giebel, dunkles Holz. Das Haus hat schon manchen Winter gesehen.'},
 {ort:4,text:'Von hier sind es nur ein paar Schritte zum Friedrichsplatz.'},
 {ort:5,wenn:{schalter:['veltin-still']},text:'Veltins neuer Stein trägt die Marke vom Amt. Nur ihr zwei wisst, warum.'},
 {ort:5,wenn:{schalter:['veltin-laut']},text:'Um Veltins Stand ist es still geworden. Jeder wiegt jetzt selber nach.'},
 {ort:5,wenn:{fertig:['sack']},text:'Veltins Säcke sind zu leicht. Agnes hat es in der Hand gespürt.'},
 {ort:5,text:'Veltin Kremer verkauft hier Nadeln, Salz, Wachs und Wolle.'},
 {ort:6,ab:3,text:'Hier hat alles angefangen, mit einem warmen Laib unter dem Arm.'},
 {ort:6,text:'Am Brunnen trifft sich das Dorf. Agnes hat einen Laib für dich.'},
 {ort:7,wenn:{fertig:['probe']},text:'In diesem Trog hat sich Veltins Stein verraten. Er war hohl.'},
 {ort:7,ab:9,text:'Hier hast du den Krug für den Ochsen gefüllt.'},
 {ort:7,text:'Das Wasser läuft Tag und Nacht in den Trog.'},
 {ort:8,wenn:{fertig:['reifen'],schalter:['ruten-sproede']},text:'Im Ochsen tropft ein Fass. Die grauen Ruten waren wohl doch zu spröde.'},
 {ort:8,wenn:{fertig:['reifen']},text:'Jakobs Fass ist dicht. Deine Weidenruten halten es zusammen.'},
 {ort:8,ab:10,text:'Am Wirtstisch ist ein Platz für dich frei.'},
 {ort:8,text:'Apollonia Renz führt die Wirtschaft und hört alles.'},
 {ort:9,wenn:{fertig:['reifen']},text:'Am Bach stehen geschnittene Weiden. Im Frühjahr treiben sie neu.'},
 {ort:9,ab:5,text:'Drei Zweige Minze fehlen am Ufer. Man riecht noch, wo sie standen.'},
 {ort:9,text:'Unten am Hollbach wachsen Minze und Weiden.'}
];
const chronikZeile=(lauf,stage,ort)=>CHRONIK.find(e=>e.ort===ort&&stage>=(e.ab||0)&&gilt(lauf,e.wenn)).text;
export {CHRONIK,SIEGEL,chronikZeile,himmelsrichtung,planAuftraege,planMarken};
