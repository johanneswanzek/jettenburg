'use strict';
// Gesprächskamera, Weiterschalten der Aufträge, Auftragsbuch, Schritt der Spielfigur. Wichtige Namen: startFilm, fulfill, journal, walkStep.
import {zeigeLaib} from './brotstand.js';
import {inDerWelt,schritt,trifft} from './kollision.js';
import {$,H,T,V,cam,clamp,cos,dist,intersects,obstacles,sin,sky,up} from './welt.js';
import {villagers} from './leben.js';
import {mausPfad} from './ritzbild.js';
import {passantImWeg} from './bewohner.js';
import {ABSCHLUSS_KURZ,STUFEN,folgeErreicht} from './auftragsdaten.js';
import {chapter,finale,klangzeichen,questGoal} from './auftrag.js';
import {activeLine,amZiel,clearInput,direction,mausfund,openDialog,player,setzeSpiel,sichern,stage,t,target} from './spiel.js';
import {hausTest} from './siedlung.js';
import {reihenBuch,reihenlauf} from './reihenspiel.js';
import {stufeErfuellt} from './inventar.js';
import {brichHandlungAb,reiheHandlung} from './handlung.js';
import {gespannImWeg} from './dorfregie.js';
let film=null,shots=0,afterLine=null,questAt=Infinity,displayStage=null;
const still=matchMedia('(prefers-reduced-motion: reduce)');
// Beim Laufen weitet sich das Bild um ein paar Grad, siehe move().
let laufWeite=0;
const flatFov=()=>(cam.aspect<.88?84:65)+laufWeite;
const cameraFocus={value:0};
// Anteil der Gesprächskamera am laufenden Bild, geglättet: 0 freier Gang, 1 ganz im Gespräch.
let kameraAnteil=0;
// Gewicht der Hintergrundunschärfe im Nahbild. Der Ersatz mit 48° und die Halbtotale bekommen keine.
function nahbildGewicht(){
 return film&&film.last===film.close&&film.last.fov===33&&!still.matches&&cameraFocus.value>0?kameraAnteil:0
}
function startFilm(v){
 clearInput();setzeSpiel.sitz(null);brichHandlungAb();
 $('questScroll')?.remove();
 document.body.classList.add('cinema');
 const p=v.root.position;
 let bearing=Math.atan2(player.x-p.x,player.z-p.z),side=(shots++%2?-1:1);
 let start=V(player.x,H(player.x,player.z)+1.653,player.z);
 const hoch=obstacles.filter(o=>!o.niedrig&&dist(o.x-p.x,o.z-p.z)<5+dist(o.r,o.t));
 let frame=(detail)=>{
  let best=-Infinity,ans;
  for(let offset of (detail?[-side*.47,-side*.27,.17*side,0,.62*side]:[side*.35,side*.56,-side*.34,0,side*.71])){
   const elev=detail?1.575:1.415;
   const a=bearing+offset,focus=V(p.x,p.y+(detail?1.557:1.325)*v.root.scale.x,p.z);
   let want=detail?1.31:clamp(v.distance+.685,2.52,3.98);
   let d=.18;
   for(;d<want;d+=.075){
    let x=p.x+sin(a)*d,z=p.z+cos(a)*d;
    if(trifft(x,z,.13,hausTest,hoch)||villagers.some(q=>q!==v&&dist(q.root.position.x-x,q.root.position.z-z)<.455)||passantImWeg(x,z,v))break
   }
   d-=.116;
   let score=d/want-.18*Math.abs(offset-(detail?-.47:.35)*side);
   if(d<.58||score<=best)continue;
   const pos=V(p.x+sin(a)*d,p.y+elev*v.root.scale.x+(detail?.028:-.041)*side,p.z+cos(a)*d);
   focus.x-=.09*side*cos(a)*(cam.aspect<1?.18:1);
   focus.z+=.09*side*sin(a)*(cam.aspect<1?.18:1);
   ans={pos,focus,dist:d,fov:detail?33:42};best=score
  }
  return ans||{pos:start.clone(),focus:V(p.x,p.y+1.49,p.z),dist:Math.max(v.distance,.5),fov:48}
 };
 film={v,began:t,cut:clamp(D.durations[activeLine]*.43,1.05,2.26),wide:frame(false),close:frame(true),end:null};
}
function endFilm(immediate=false){
 if(!film)return;
 document.body.classList.remove('cinema');
 film.end=t;
 if(immediate){film=null;cameraFocus.value=kameraAnteil=0;cam.fov=flatFov();cam.updateProjectionMatrix()}
}
function shoot(){
 if(!film)return;
 const elapsed=t-film.began,exit=film.end!==null;
 let pct=exit?1-clamp((t-film.end)/.42,0,1):clamp(elapsed/.43,0,1);
 if(still.matches)pct=exit?0:1;
 if(exit&&pct<=0){endFilm(true);return}
 const close=elapsed>film.cut&&!still.matches&&!exit;
 if(!exit)film.last=close?film.close:film.wide;
 const shot=film.last||film.wide;
 const w=kameraAnteil=pct*pct*(3-2*pct);
 const pos=shot.pos.clone(),aim=shot.focus.clone();
 if(!still.matches){
  pos.lerp(aim,.025*sin(elapsed*.89));aim.y+=.007*sin(elapsed*.95)
 }
 const facing=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(pos,aim,up));
 cam.position.lerp(pos,w);cam.quaternion.slerp(facing,w);
 cam.fov=T.MathUtils.lerp(flatFov(),shot.fov+(cam.aspect<.87?13:0),w);cam.updateProjectionMatrix();sky.position.copy(cam.position);
 cameraFocus.value=w>.7||exit&&film.last===film.close?cam.position.distanceTo(aim):0
}
function fulfill(){
 const completed=afterLine;afterLine=null;
 if(completed!==null){
  const warFest=folgeErreicht(stage,'webstuhl-fest'),vorher=stage;
  stufeErfuellt(STUFEN[stage]);uebergib(STUFEN[stage]);
  setzeSpiel.stage(completed);displayStage=completed;questAt=t+.49;
  zeigeLaib(stage,STUFEN);
  // Lene hält kurz inne, bevor der erste Schlag ohne Nachklappern kommt.
  if(!warFest&&folgeErreicht(stage,'webstuhl-fest'))villagers[5].innehalten=t+2.6;
  const schlaege=STUFEN[stage]?.glocke;
  if(schlaege)laeute(schlaege);
  else klangzeichen(vorher); // Die Glocke steht für sich.
  sichern()
 }
 endFilm()
}
// Was im Gespräch den Besitzer wechselt, geht danach sichtbar von Hand zu Hand.
function uebergib({nimmt,gibt}){
 for(const [art,was] of [['geben',nimmt],['nehmen',gibt]])for(const ding in was||{}){reiheHandlung(art,{ding});break}
}
function laeute(schlaege){setzeSpiel.ringAt(t+.35);setzeSpiel.ringCount(schlaege);setzeSpiel.glockeNeu(true)}
function fuelleBuch(){
 const log=$('eintraege');log.replaceChildren();
 $('tagebuch').querySelector('h2').textContent=stage===finale?ABSCHLUSS_KURZ:chapter(stage)[1];
 for(let i=0;i<=Math.min(stage,finale-1);i++){
  const [first,title,reward]=chapter(i);
  if(first===i){
   const heading=document.createElement('li');heading.className='chapterEntry';
   heading.textContent=title+(stage===finale||chapter(stage)!==chapter(i)?' · '+reward:'');log.append(heading)
  }
  const entry=document.createElement('li');entry.className=i===stage?'current':'done';
  entry.textContent=(i<stage?'✓  ':'◆  ')+questGoal(i);log.append(entry)
 }
 reihenBuch(log);
 if(mausfund){
  const fund=document.createElement('li'),bild=document.createElement('canvas');fund.className='fund';
  bild.width=260;bild.height=240;bild.setAttribute('aria-hidden','true');
  const g=bild.getContext('2d');g.scale(2,2);g.translate(-121,-282);g.strokeStyle=g.fillStyle='#e8d3a4';mausPfad(g);
  fund.append(bild,'Am Rathaus: Zwei Ähren trägt das Schild. Mit der dritten läuft die Maus davon.');log.append(fund)
 }
 $('journalOrt').textContent=amZiel()?'Alle Aufträge erfüllt · Erkunde das Dorf':target().name+' · '+Math.round(direction().d)+' m';
}
function journal(){
 fuelleBuch();
 openDialog('tagebuch');
 $('tagebuch').scrollTop=stage===finale||reihenlauf.verfolgt?0:$('tagebuch').scrollHeight
}
$('log').onclick=journal;
// Hard geometry remains solid. A resident may sidestep or pass without turning the player into a captive.
function walkStep(dx,dz){
 // Das Gespann ist von außen fest. Wer schon darin steht, kommt heraus.
 const drin=gespannImWeg(player.x,player.z),open=(x,z)=>inDerWelt(x,z)&&!intersects(x,z,.285)&&(drin||!gespannImWeg(x,z));
 const free=(x,z)=>open(x,z)&&!passantImWeg(x,z)&&!villagers.some(v=>dist(x-v.root.position.x,z-v.root.position.z)<.468);
 [player.x,player.z]=schritt(player.x,player.z,dx,dz,open,free)
}
// Andere Module ändern diese Werte nur hierüber, eine importierte Bindung lässt sich nicht beschreiben.
const setzeRegie={afterLine:w=>afterLine=w,displayStage:w=>displayStage=w,laufWeite:w=>laufWeite=w,questAt:w=>questAt=w};
export {cameraFocus,displayStage,endFilm,film,flatFov,fuelleBuch,fulfill,journal,kameraAnteil,laeute,laufWeite,nahbildGewicht,questAt,setzeRegie,shoot,startFilm,still,uebergib,walkStep};
