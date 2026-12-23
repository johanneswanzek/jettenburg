'use strict';
// Der Ablauf der Questreihen als reine Funktionen ohne DOM: Bedingungen, offene Ziele, Gespräche, Folgen, Prüfen des Spielstands. Wichtige Namen: neuerLauf, stufeVon, zieleVon, laufende, gespraechFuer, antwortenVon, erledige, geplauder, liesLauf.
// Läuft auch in Node (tests/unit/reihenlauf.test.js). Mehrere Aufträge laufen gleichzeitig, jeder merkt sich seinen eigenen Weg durch die Stufen.
// auftraege {id: {weg: [Stufen], erledigt: [Nummern der Ziele der letzten Stufe], frueher: {Stufe: [ihre Nummern], nur wo Ziele offen blieben}}}, schalter [Namen], dinge {id: Anzahl}, verfolgt: id oder null (die alte Kette).
import {GEPLAUDER,NEBEN} from './reihen.js';
const neuerLauf=()=>({auftraege:{},schalter:[],dinge:{},verfolgt:null});
const stufeVon=(lauf,id)=>lauf.auftraege[id]?.weg.at(-1)??null;
function gilt(lauf,wenn={}){
 return (wenn.fertig||[]).every(id=>stufeVon(lauf,id)==='fertig')&&(wenn.schalter||[]).every(s=>lauf.schalter.includes(s))&&!(wenn.ohne||[]).some(s=>lauf.schalter.includes(s))
}
const istAngebot=(lauf,id)=>stufeVon(lauf,id)===null&&gilt(lauf,NEBEN[id].wenn);
const laufende=lauf=>Object.keys(NEBEN).filter(id=>![null,'fertig'].includes(stufeVon(lauf,id)));
const angebote=lauf=>Object.keys(NEBEN).filter(id=>istAngebot(lauf,id));
// Die offenen Ziele der laufenden Stufe, bei einem Angebot das erste Gespräch: [{id, k, ziel}]. k ist der Platz in stufe.ziele.
function zieleVon(lauf,id){
 const name=stufeVon(lauf,id)??(istAngebot(lauf,id)?'angebot':'fertig'),stufe=NEBEN[id].stufen[name];
 if(!stufe)return [];
 const erledigt=lauf.auftraege[id]?.erledigt||[];
 return stufe.ziele.map((ziel,k)=>({id,k,ziel})).filter(({k,ziel})=>!erledigt.includes(k)&&gilt(lauf,ziel.wenn))
}
const noetig=stufe=>stufe.brauche??stufe.ziele.filter(z=>!z.frei).length;
const geschafft=(stufe,erledigt)=>erledigt.filter(k=>!stufe.ziele[k].frei).length;
// Buchtext einer Stufe, bei mehreren nötigen Zielen mit Zähler.
function aufgabeVon(lauf,id,name=stufeVon(lauf,id)){
 const stufe=NEBEN[id].stufen[name];
 if(!stufe)return '';
 const n=noetig(stufe),da=name===stufeVon(lauf,id)?geschafft(stufe,lauf.auftraege[id].erledigt):n;
 return stufe.aufgabe+(n>1?' · '+da+'/'+n:'')
}
const redeVon=(lauf,rede=[])=>rede.filter(r=>typeof r==='string'||gilt(lauf,r.wenn)).map(r=>r.zeile||r);
// Was person zu sagen hat: zuerst zum verfolgten Auftrag, dann zu den laufenden, zuletzt ein neues Angebot. Nötige Gespräche gehen freien vor.
// Liefert {id, k, ziel, zeilen, angebot} oder null.
function gespraechFuer(lauf,person,neues=true){
 const folge=[...new Set([lauf.verfolgt,...laufende(lauf)])].filter(id=>laufende(lauf).includes(id));
 for(const id of [...folge,...(neues?angebote(lauf):[])]){
  const treffer=zieleVon(lauf,id).filter(z=>z.ziel.person===person).sort((a,b)=>!!a.ziel.frei-!!b.ziel.frei)[0];
  if(treffer)return {...treffer,zeilen:redeVon(lauf,treffer.ziel.rede),angebot:stufeVon(lauf,id)===null}
 }
 return null
}
// Die Antworten, die gerade zur Wahl stehen, mit ihrer Nummer nr in ziel.wahl.
const antwortenVon=(lauf,ziel)=>ziel.wahl?.map((w,nr)=>({...w,nr})).filter(w=>gilt(lauf,w.wenn));
function geplauder(lauf,person){return GEPLAUDER.find(e=>e.person===person&&gilt(lauf,e.wenn))?.zeilen||null}
// Schließt Ziel k ab, bei einem Gespräch mit Wahl samt der gewählten Antwort. Ändert lauf und liefert, was geschehen ist:
// {id, angenommen, stufe (neu begonnen oder null), fertig, gibt, nimmt}.
function erledige(lauf,id,k,antwort=null){
 const angenommen=stufeVon(lauf,id)===null,a=lauf.auftraege[id]??={weg:['angebot'],erledigt:[]};
 const stufe=NEBEN[id].stufen[a.weg.at(-1)],ziel=stufe.ziele[k],wahl=ziel.wahl?.[antwort]||{};
 a.erledigt.push(k);
 for(const s of [...(ziel.setzt||[]),...(wahl.setzt||[])])if(!lauf.schalter.includes(s))lauf.schalter.push(s);
 const gibt={...ziel.gibt,...wahl.gibt},nimmt={...ziel.nimmt,...wahl.nimmt};
 for(const [d,n] of Object.entries(nimmt)){const rest=(lauf.dinge[d]||0)-n;if(rest>0)lauf.dinge[d]=rest;else delete lauf.dinge[d]}
 for(const [d,n] of Object.entries(gibt))lauf.dinge[d]=(lauf.dinge[d]||0)+n;
 const naechste=wahl.nach||ziel.nach||(noetig(stufe)>0&&geschafft(stufe,a.erledigt)>=noetig(stufe)?stufe.nach:null);
 if(naechste){
  if(a.erledigt.length<stufe.ziele.length)(a.frueher??={})[a.weg.at(-1)]=a.erledigt;
  a.weg.push(naechste);a.erledigt=[]
 }
 const fertig=naechste==='fertig';
 if(angenommen)lauf.verfolgt=id;
 if(fertig&&lauf.verfolgt===id)lauf.verfolgt=null;
 return {id,angenommen,stufe:naechste||null,fertig,gibt,nimmt}
}
// Prüft einen gespeicherten Lauf. Ein Auftrag, der nicht mehr zu den Daten passt, fällt einzeln weg.
function liesLauf(roh){
 const lauf=neuerLauf(),ding=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
 if(!ding(roh))return lauf;
 if(Array.isArray(roh.schalter))lauf.schalter=[...new Set(roh.schalter.filter(s=>typeof s==='string'&&s.length<60))];
 if(ding(roh.dinge))for(const [d,n] of Object.entries(roh.dinge))if(Number.isInteger(n)&&n>0&&n<100)lauf.dinge[d]=n;
 if(ding(roh.auftraege))for(const [id,a] of Object.entries(roh.auftraege)){
  if(!Object.hasOwn(NEBEN,id)||!ding(a)||!Array.isArray(a.weg)||a.weg[0]!=='angebot'||a.weg.length<2||a.weg.length>40)continue;
  const stufen=NEBEN[id].stufen,letzte=a.weg.at(-1);
  if(!a.weg.every((s,i)=>typeof s==='string'&&Object.hasOwn(stufen,s)||s==='fertig'&&i===a.weg.length-1))continue;
  const nummern=(liste,stufe)=>Array.isArray(liste)?[...new Set(liste)].filter(k=>Number.isInteger(k)&&k>=0&&k<stufen[stufe].ziele.length):[];
  const frueher=Object.fromEntries(Object.entries(ding(a.frueher)?a.frueher:{}).filter(([s])=>a.weg.includes(s)&&s!=='fertig').map(([s,l])=>[s,nummern(l,s)]));
  lauf.auftraege[id]={weg:a.weg.slice(),erledigt:letzte==='fertig'?[]:nummern(a.erledigt,letzte),...(Object.keys(frueher).length?{frueher}:{})}
 }
 if(laufende(lauf).includes(roh.verfolgt))lauf.verfolgt=roh.verfolgt;
 return lauf
}
export {angebote,antwortenVon,aufgabeVon,erledige,geplauder,gespraechFuer,gilt,laufende,liesLauf,neuerLauf,noetig,redeVon,stufeVon,zieleVon};
