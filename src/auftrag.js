'use strict';
// Auftragssystem, Stationen samt Gegenständen, Hinweisrolle, Minikarte. Wichtige Namen: chapters, questPeople, errands, GEGENSTAENDE, questGoal, interactSite.
import './bewohner.js';
import {$,H,T,cos,dist,pi,roads,scene,sin,small,tex} from './welt.js';
import {koerper} from './details.js';
import {einzelbau} from './siedlung.js';
import {AUFGABEN,KAPITEL,PERSONEN,STUFEN} from './auftragsdaten.js';
import {setzeRegie,still} from './regie.js';
import {amZiel,bus,cleanView,context,direct,hint,openDialog,player,playing,setzeSpiel,sichern,silent,stage,t,target} from './spiel.js';
import {angebotOrte,folgeWeiter,offeneAuftraege} from './reihenspiel.js';
import {stationErfuellt,stufeErfuellt} from './inventar.js';
import {handle} from './handlung.js';
import {klangAn} from './klang.js';
import {staune} from './tageslauf.js';
function questNotice(stage){
 if(!D.tasks[stage])return;
 const previous=stage===finale||chapter(stage)[0]===stage&&stage>0?chapter(stage-1):null;
 zeigeRolle(previous?previous[1]+' · erfüllt':stage?'Neues Ziel':'Neuer Auftrag',questGoal(stage),previous?'Erhalten · '+previous[2]:STUFEN[stage]?.hinweis||chapter(stage)[1],!!previous)
}
// Die Hinweisrolle: kleine Zeile, Ziel, darunter Lohn oder Hinweis. done siegelt grün und spielt den vollen Akkord.
function zeigeRolle(kopf,ziel,zeile,done){
 const hud=$('hud');
 $('questScroll')?.remove();
 const panel=document.createElement('aside');
 panel.id='questScroll';
 panel.classList.toggle('fulfilled',done);
 panel.setAttribute('role','status');
 panel.innerHTML=`
  <svg aria-hidden="true" viewBox="0 0 64 72">
   <path fill="#611f18" stroke="#bc8844" d="M16 45 11 70l12-6 7 6 3-25 3 25 7-6 11 6-6-25Z"/>
   <path fill="currentColor" stroke="#ecc37c" d="M32 2 39 5 47 5 52 11 59 16 59 24 62 31 59 38 59 46 52 51 47 57 39 57 32 60 25 57 17 57 12 51 5 46 5 38 2 31 5 24 5 16 12 11 17 5 25 5Z"/>
   <g stroke="#ffda91">
    <circle cx="32" cy="31" r="24" stroke-width=".8"/>
    <circle cx="32" cy="31" r="21.5" stroke-dasharray=".4 3.35"/>
    <path d="M32 48V24 M32 26Q25 21 32 13Q39 21 32 26Z"/>
    <path fill="#dda95b" d="M31 32Q23 31 22 22Q30 24 31 32 M31 39Q22 38 20 29Q29 32 31 39 M31 46Q22 45 19 36Q28 39 31 46 M33 32Q41 31 42 22Q34 24 33 32 M33 39Q42 38 44 29Q35 32 33 39 M33 46Q42 45 45 36Q36 39 33 46"/>
   </g>
  </svg>
  <div><small></small><div class="questTitle"></div></div>`;
 panel.querySelector('small').textContent=kopf;
 panel.querySelector('.questTitle').textContent=ziel;
 const note=document.createElement('div');note.className='reward';note.textContent=zeile;
 panel.lastElementChild.append(note);
 const glint=document.createElement('i');glint.className='glint';panel.append(glint);
 hud.append(panel);
 panel.onanimationend=e=>{if(e.target===panel)panel.remove()};

 if(!context||!bus||silent||!playing||cleanView)return;
 const level=$('ambient').value/100;
 if(!level)return;
 const notes=done?[293.66,440,587.33,739.99]:[293.66,440];
 notes.forEach((hz,i)=>{
  const at=context.currentTime+.12*i;
  for(const partial of [1,2.01,3.98]){
   const tone=context.createOscillator(),env=context.createGain();
   tone.frequency.value=hz*partial;
   env.gain.setValueAtTime(0,at);
   env.gain.linearRampToValueAtTime(.054*level/(partial*partial),at+.013);
   env.gain.exponentialRampToValueAtTime(.00001,at+.94/Math.sqrt(partial));
   tone.connect(env).connect(bus);
   tone.start(at);tone.stop(at+1);
  }
 });
}
// Was die kleine Karte zuletzt gezeichnet hat, relativ zu ihrer Mitte. Nur die Testschnittstelle liest es.
const miniStand={mini:[],gruen:[]};
const miniKarte=(()=>{
 let button,g,last=-Infinity,x0=Infinity,z0=Infinity;
 const sheet=document.createElement('canvas'),ink=sheet.getContext('2d');
 sheet.width=sheet.height=512;
 const quiet=matchMedia('(prefers-reduced-motion: reduce)');
 function path(c,points){
  c.beginPath();
  for(const [x,z] of points)c.lineTo(x,z);
 }
 function disc(c,x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
 }
 // Keep a margin of mapped terrain so that only the crop moves on most frames.
 function redraw(){
  x0=player.x;z0=player.z;
  ink.setTransform(3,0,0,3,256-3*x0,256-3*z0);
  ink.fillStyle='#cec695';ink.fillRect(x0-86,z0-86,172,172);
  ink.lineJoin=ink.lineCap='round';
  for(const [x,z] of KAT.trees)if(Math.abs(x-x0)<89&&Math.abs(z-z0)<89){
   disc(ink,x,z,2.5,'#89884e');disc(ink,x-.4,z-.5,1.9,'#a4a565')
  }
  for(const pts of KAT.streams){path(ink,pts);ink.strokeStyle='#528494';ink.lineWidth=2.3;ink.stroke()}
  for(const edge of [1,0])for(const [name,w,pts] of roads){
   path(ink,pts);ink.lineWidth=w+edge*1.1;
   ink.strokeStyle=edge?'#a78354':name?'#fff5cf':'#f2dfb6';ink.stroke()
  }
  for(const [id,,adr,pts] of KAT.buildings){
   path(ink,pts);ink.closePath();ink.fillStyle=einzelbau.has(id)?'#9e5032':adr?'#af7952':'#bc9668';
   ink.fill();ink.strokeStyle='#70472c';ink.lineWidth=.55;ink.stroke()
  }
 }
 return function miniKarte(){
  if(!playing||cleanView)return;
  if(button&&button.hidden!==direct)button.hidden=direct;
  const now=performance.now();
  if(direct||now-last<99)return;
  last=now;
  if(!button){
   button=document.createElement('button');button.id='miniPlan';
   button.setAttribute('aria-label','Dorfkarte öffnen (M)');
   button.onclick=()=>openDialog('atlas');
   const a=document.createElement('canvas');a.width=a.height=300;
   button.append(a);$('hud').append(button);g=a.getContext('2d');
  }
  if(Math.abs(player.x-x0)>32||Math.abs(player.z-z0)>32)redraw();
  g.setTransform(1,0,0,1,150,150);
  g.drawImage(sheet,106+3*(player.x-x0),106+3*(player.z-z0),300,300,-150,-150,300,300);
  const shade=g.createRadialGradient(0,0,87,0,0,150);
  shade.addColorStop(0,'#281b0900');shade.addColorStop(1,'#291c0d80');
  g.fillStyle=shade;g.fillRect(-150,-150,300,300);
  g.save();g.rotate(player.yaw);
  g.beginPath();g.moveTo(0,0);g.arc(0,0,83,-2.14,-1);g.fillStyle='#16537444';g.fill();
  path(g,[[0,-23],[15,17],[0,10],[-15,17]]);g.closePath();
  g.lineJoin='round';g.lineWidth=5;g.strokeStyle='#fff9dc';g.stroke();g.fillStyle='#134461';g.fill();
  g.restore();
  // Wer einen neuen Auftrag hat, steht als grüner Punkt auf der Karte. Die Karte ist genordet, gedreht wird nur der Pfeil des Spielers.
  miniStand.gruen=angebotOrte().map(({x,z})=>({x:3*(x-player.x),y:3*(z-player.z)})).filter(({x,y})=>x*x+y*y<16384);
  for(const {x,y} of miniStand.gruen){disc(g,x,y,8,'#fff2af');disc(g,x,y,5,'#2f6a4a')}
  // Die übrigen offenen Aufträge als Siegel mit der Nummer aus dem Dorfplan. Wer ein früheres überdeckte, rückt im Uhrzeigersinn weiter.
  miniStand.mini=[];
  // Auch der rote Zeiger zählt als belegt, sonst verschwände eine Nummer, die in derselben Richtung liegt.
  const p=target().root.position,dx=3*(p.x-player.x),dz=3*(p.z-player.z),r=Math.hypot(dx,dz),belegt=amZiel()||r<27?[]:[{x:dx*Math.min(1,122/r),y:dz*Math.min(1,122/r),weit:38}];
  g.font='600 24px Alegreya, serif';g.textAlign='center';g.textBaseline='middle';
  for(const {nr,verfolgt,ziele:[ziel]} of offeneAuftraege()){
   if(verfolgt||!ziel)continue;
   const u=ziel.x-player.x,v=ziel.z-player.z,q=Math.min(118,Math.max(40,3*Math.hypot(u,v)));
   let a=u||v?Math.atan2(u,-v):0,x,y;
   for(let k=0;k<=20;k++,a+=.3){
    x=q*sin(a);y=-q*cos(a);
    if(!belegt.some(o=>Math.hypot(o.x-x,o.y-y)<o.weit))break
   }
   miniStand.mini.push({nr,x,y});belegt.push({x,y,weit:30});
   disc(g,x,y,17,'#ead9ac');g.lineWidth=2.5;g.strokeStyle='#372c20';g.stroke();g.fillStyle='#372c20';g.fillText(nr,x,y+2)
  }
  if(amZiel())return;
  g.save();g.rotate(Math.atan2(dx,-dz));
  if(r<27){
   // A narrow pointer hugs the player when the quest giver stands within a few steps.
   g.beginPath();g.arc(0,0,28,-1.96,-1.18);g.strokeStyle='#ffed9f';g.lineWidth=11;g.stroke();
   g.strokeStyle='#a32812';g.lineWidth=6;g.stroke();g.restore();return
  }
  g.translate(0,-Math.min(122,r));
  if(r<48)g.scale(.73,.73);
  const pulse=quiet.matches?0:Math.sin(now*.005);
  disc(g,0,0,22+3*pulse,'#a52f1550');
  if(r>122)path(g,[[0,-24],[15,10],[0,6],[-15,10]]);
  else path(g,[[0,-17],[14,0],[0,17],[-14,0]]);
  g.closePath();g.lineWidth=5;g.strokeStyle='#fff2af';g.stroke();g.fillStyle='#a32812';g.fill();
  disc(g,0,r>122?-6:0,4,'#ffe398');g.restore()
 }
})();
// Aus der Tabelle in auftragsdaten.js. Ein Kapitel ist [erste Stufe, Titel, Lohn].
const chapters=KAPITEL,questPeople=PERSONEN,finale=STUFEN.length;
D.tasks.splice(0,D.tasks.length,...AUFGABEN);
function chapter(s){return chapters.findLast(([first])=>first<=s)}
function questSite(name,x,z,y,action){
 const root=new T.Group();
 root.position.set(x,H(x,z),z);
 scene.add(root);
 const marker=new T.Mesh(new T.OctahedronGeometry(.125),new T.MeshBasicMaterial({color:0xffc448,toneMapped:false,fog:false}));
 marker.scale.y=1.56;
 marker.position.y=y;
 marker.visible=false;
 root.add(marker);
 return {name,root,marker,y,action,done:false}
}
// Gegenstände, die eine Station zeigen kann. Der Name steht als gegenstand in auftragsdaten.js.
const leafShape=new T.SphereGeometry(1,8,5);
const GEGENSTAENDE={
 minze(site){
  const plant=site.prop=new T.Group();
  site.root.add(plant);
  // Bachminze: das Nesselmodell (sehr ähnliches Blatt) mit blassvioletten Blütenquirlen, fest im Boden.
  const kraut=new T.MeshLambertMaterial({map:tex('pfl_nessel'),side:T.DoubleSide,alphaTest:.45,color:0xe4f2dc}),bluete=new T.MeshStandardMaterial({color:0xb48ac0,roughness:.9});
  const formen=(small?PFLANZEN.nessel.slice(-1):PFLANZEN.nessel.slice(0,-1)).map(([,v,f])=>koerper(v,f));
  for(let j=0;j<5;j++){
   const h=.44+.09*(j%3),stiel=new T.Group();
   stiel.position.set(.17*sin(j*2.4),-.03,.17*cos(j*2.4));stiel.rotation.set(.1*cos(j*2.4),j*1.7,-.1*sin(j*2.4));
   const m=new T.Mesh(formen[j%formen.length],kraut);m.scale.setScalar(h);stiel.add(m);
   for(let i=0;i<3;i++){
    const q=new T.Mesh(leafShape,bluete);q.position.y=h*(1-.13*i);q.scale.set(.02+.006*i,.017,.02+.006*i);stiel.add(q)
   }
   stiel.traverse(o=>{if(o.isMesh)o.receiveShadow=true});plant.add(stiel)
  }
 },
 becher(site){
  const cup=site.prop=new T.Mesh(new T.CylinderGeometry(.1,.074,.21,16),new T.MeshStandardMaterial({color:0xb25b31}));
  cup.position.set(-.37,.974,.24);cup.visible=false;site.root.add(cup);
  const drink=new T.Mesh(new T.CircleGeometry(.084,16),new T.MeshStandardMaterial({color:0x79854c}));
  drink.rotation.x=-pi/2;drink.position.y=.106;cup.add(drink)
 }
};
// Schlüssel ist die Stufe. Nur Stufen mit Stationen haben einen Eintrag.
const errands={};
STUFEN.forEach((s,stufe)=>{
 if(s.art!=='stationen')return;
 errands[stufe]=s.orte.map(([x,z])=>questSite(s.ort,x,z,s.hoehe,s.aktion));
 for(const site of errands[stufe])GEGENSTAENDE[s.gegenstand]?.(site)
});
function zeigeStation(site,s){if(site.prop)site.prop.visible=site.done===(STUFEN[s].danach==='da')}
function questGoal(s){
 const sites=errands[s];
 return D.tasks[s]+(sites?.length>1?' · '+sites.filter(o=>o.done).length+'/'+sites.length:'')
}
function questObjects(){
 let nearby=null;
 for(const [s,sites] of Object.entries(errands))for(const site of sites){
  const {root,marker,y}=site,p=root.position;
  const d=dist(p.x-player.x,p.z-player.z);
  marker.visible=+s===stage&&!site.done&&!direct&&!cleanView&&d<36;
  if(!marker.visible)continue;
  if(!still.matches){marker.position.y=y+.06*sin(t*3);marker.rotation.y=t*1.7}
  if(d<3.1&&(!nearby||d<nearby.distance)){
   site.distance=d;nearby=site
  }
 }
 return nearby
}
// Die Laute sagt, dass mit der eben erledigten Stufe ein Auftrag angenommen oder erfüllt ist.
function klangzeichen(erledigt){
 const k=chapter(erledigt);
 if(stage===finale||chapter(stage)!==k){klangAn('Abschluss');staune(['lachen','nicken','herz'],12)}else if(k[0]===erledigt&&STUFEN[erledigt].art==='gespraech')klangAn('Auftrag')
}
function interactSite(site){
 if(site.done||!errands[stage]?.includes(site))return;
 site.done=true;
 const stufe=stage,{handlung:art='aufnehmen',jeStation,gibt,nimmt,klang}=STUFEN[stufe];
 stationErfuellt(STUFEN[stufe]);
 // Der Stand gilt sofort. Zu sehen ist die Änderung, wenn die Hand ankommt.
 handle(art,{ding:Object.keys(jeStation||gibt||nimmt||{})[0],ort:site.root.position,klang,ziel:site.prop,beiKontakt:()=>zeigeStation(site,stufe)});
 $('questScroll')?.remove();
 if(errands[stage].every(o=>o.done)){
  stufeErfuellt(STUFEN[stage]);setzeSpiel.stage(stage+1);folgeWeiter();setzeRegie.displayStage(stage);klangzeichen(stage-1);setzeRegie.questAt(t+.15);setzeSpiel.tipEnd(0)
 }else hint(questGoal(stage),2);
 sichern()
}
export {chapter,chapters,errands,finale,interactSite,klangzeichen,leafShape,miniKarte,miniStand,questGoal,questNotice,questObjects,questPeople,questSite,zeigeRolle,zeigeStation};
