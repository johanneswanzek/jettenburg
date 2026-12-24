'use strict';
// Passanten, Kinder und Hühner ohne Sprechrolle, Ballspiel mit dem Spieler. Wichtige Namen: mehrLeben, belebeDorf, passantImWeg, ballAngebot, ballspielAus.
// Separate Statisten. Die Gelenke bleiben außerhalb der Szene.
import {anziehen,belebt,gelenkOrt,macheFaust} from './schritte.js';
import {trifftRechteck} from './kollision.js';
import {$,C,H,T,V,cam,clamp,cos,dist,intersects,obstacles,onRoad,pi,scene,sin,small,tau,tex} from './welt.js';
import {BARETT,KREMPE,kopfputz,standflecken} from './figurstoff.js';
import {IRIS,MIM,augenstoff,hautstoff,koepfe} from './mimik.js';
import {villagers,wool,woolN} from './leben.js';
import {qualityLevel} from './licht.js';
import {landmarks} from './ort.js';
import {hausTest} from './siedlung.js';
import {waterAt} from './alltag.js';
import {BALL_AM_FUSS,abstandZurStrecke,ballbahn,punktAuf,schussplatz,streckeFrei,waehleKind} from './ballspiel.js';
import {film} from './regie.js';
import {activeLine,anglePan,bus,cleanView,context,direct,effect,jaw,player,playing,silent,sitz,t,tipEnd,vel} from './spiel.js';
import {GAESTE} from './reihen.js';
import {gegenueber} from './reihenspiel.js';
import {klangAn,klangzufall} from './klang.js';
import {gruesse,ruf} from './zuruf.js';
import {HALTUNGEN,waehleHaltung} from './bewegung.js';
import {assets} from './details.js';
import {handle} from './handlung.js';
import {gangSchritt,gesellt,weicheAus,werkelt} from './tageslauf.js';
import {ARBEITEN} from './tagesplan.js';
import {beginneGeraete,haltGeraet} from './geraete.js';
import {schlaegt} from './arbeitshaltung.js';
import {FRISUREN,frisur,gesichtshaar,haarstoff,stirnband} from './haare.js';
import {trocken,wetterwerte} from './luft.js';
const {belebteFigur,blockiert,dorfleute,gaeste,mehrLeben,belebeDorf,passantenName,passantImWeg,dorfStatistik,stelleHuhn,kinderInfo,ballAngebot,ballspielAus,passanten,grussAngebot}=(()=>{
 const names=['Ursula Schmid','Jörg Karrer','Greta Haug','Lienhart Renz','Anna Sauter','Michel Beck','Barbara Küfer','Hans Binder','Ottilie Reiff','Ulrich Schütz','Margreth Kurz','Balthasar Maier','Katharina Bühler','Klaus Gerber','Verena Braun','Endres Dietrich','Dorothea Schlayer','Martin Weiß','Agatha Lutz','Dietrich Schmid','Klara Bader','Heinz Seiler','Ursula Bühler','Hans Vischer','Elsa Kraus','Wendel Braun','Regina Wolf','Caspar Koch','Lisbeth Lutz','Peter Haug','Gertrud Roth','Heinrich Wagner','Walpurga Ott','Matthias Kern','Christina Epple','Bastian Hauser','Magdalena Fritz','Jerg Rein','Sibylla Hahn','Blasius Knapp'];
 const folk=[],palette=[0x693936,0x405450,0x865126,0x414868,0x657040,0x653f2d,0x315965];
 const linen=0xe0d3b5,hide=0x42291e,straw=0xb4894c;
 let seed=1520;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const batches=new Map();
 const ball=new T.SphereGeometry(1,small?7:10,small?5:7),tube=new T.CylinderGeometry(1,1,1,small?8:12);
 const taper=new T.CylinderGeometry(.72,1,1,small?8:12);
 // Gesichter der Passanten: Mischungen aus je zwei Köpfen, damit keiner einem Bewohner gleicht. [Haut und Form, zweite Form, Anteil, unbedeckte Frisur]
 const GESICHTER={
  frau:[['agnes','elsbeth',.55,'knoten'],['lene','apollonia',.4,'krone'],['apollonia','lene',.45,'knoten'],['elsbeth','agnes',.35,'knoten']],
  mann:[['jakob','veit',.45],['veltin','konrad',.4],['caspar','jakob',.45],['veit','jodok',.35],['utz','caspar',.4],['jodok','veltin',.3]],
  maedchen:[['maedchen','lene',.12],['maedchen','bub',.45]],bub:[['bub','maedchen',.3],['bub','veit',.15]]
 };
 // Welches Gesicht seiner Reihe jeder Bewohner trägt. So passt das Alter zu seiner Stimme (Zurufe).
 const KOPF_VON=[0,0,1,1,1,0,2,0,3,3,0,5,1,2,1,1,2,0,3,3,0,2,2,3,1,0,2,4,0,2,3,4,3,1,0,2,1,5,2,4];
 const saetze=new Map();
 // Vier Netze je Gesicht: Haut, Augen, Haar und feines Haar. `art` überschreibt die Frisur.
 function kopfsatz([name,zweiter=name,teil=0,art=FRISUREN[name].art],bedeckt){
  const schluessel=[name,zweiter,teil,art,bedeckt].join();
  if(saetze.has(schluessel))return saetze.get(schluessel);
  const grund=[name,zweiter,teil].join(),form=koepfe.form(name,zweiter,teil),stil={...FRISUREN[name],art,hut:bedeckt};
  let satz=[...saetze.values()].find(q=>q.grund===grund);
  if(!satz){
   const haut=koepfe.statist(form),augen=koepfe.augen(form),fein=gesichtshaar(form,stil,form.mimik);
   haut.userData.stoff=()=>sprechend(hautstoff(name));augen.userData.stoff=()=>augenstoff({});
   fein.setAttribute('mundweg',fein.morphAttributes.position[MIM.auf]);fein.setAttribute('lidweg',fein.morphAttributes.position[MIM.lid]);
   const ferne=koepfe.fern(haut);ferne.userData.stoff=()=>trocken(new T.MeshStandardMaterial({map:tex('kopf_'+name+'_farbe'),roughness:.7}));
   fein.morphAttributes={};fein.userData.stoff=()=>sprechend(haarstoff());
   const band=stirnband(form,.056,.066,.012);band.userData.fabric=2;
   satz={grund,band,ferne,haut,augen,fein,iris:IRIS[name],ton:C().setRGB(...stil.farbe).multiplyScalar(1.25).getHex()}
  }
  const haar=frisur(form,stil);haar.userData.stoff=()=>haarstoff();
  saetze.set(schluessel,satz={...satz,haar,art});return satz
 }
 // Mund und Lider aus dem Instanzwert `lips`: x öffnet den Mund, y schließt die Lider.
 function sprechend(m){
  const vorher=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'spricht';
  m.onBeforeCompile=s=>{
   vorher(s);
   s.vertexShader='attribute vec2 lips;attribute vec3 mundweg,lidweg;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed+=mundweg*lips.x+lidweg*lips.y;')
  };
  return m
 }
 const cap=kopfputz(BARETT),brimHat=kopfputz(KREMPE),band=kopfputz([[.103,.061],[.11,.061],[.11,.069],[.106,.071]],2);
 function joint(parent,x=0,y=0,z=0){
  const node=new T.Object3D();node.position.set(x,y,z);if(parent)parent.add(node);return node
 }
 function shape(o,node,geo,color,x,y,z,w,h,d,level=0){
  const part=joint(node,x,y,z);part.scale.set(w,h,d);
  if(!batches.has(geo))batches.set(geo,{geo,max:0});
  let batch=batches.get(geo);batch.max++;
  o.parts.push({part,batch,color:C(color),level});return part
 }
 function person(o,i){
  const dress=i%2===0,coat=palette[i%palette.length],hood=palette[(i+2)%palette.length],wide=1;
  const pack=!o.child&&(i%6===1||i%6===4);
  const b=o.body=joint(o.root,0,.88),h=o.head=joint(b,0,.739,.018);
  const piece=(...args)=>shape(o,...args);
  const hooded=dress&&!o.child&&i%8!==2,hat=!dress&&!o.child&&i%8!==5||o.child&&!dress&&i===3;
  const reihe=GESICHTER[o.child?dress?'maedchen':'bub':dress?'frau':'mann'],eigen=o.gast&&o.name.split(' ')[0].toLowerCase();
  // Personen der Questreihen tragen ihr eigenes Gesicht, sofern es eines gibt.
  const [name,zweiter,teil,frei]=FRISUREN[eigen]?[eigen]:reihe[o.child?Number(i>3):o.gast?(i>>1)%reihe.length:KOPF_VON[i]],k=kopfsatz([name,zweiter,teil,hooded?'zurück':frei],hat);
  o.tuch=hooded;o.frisur=k.art;o.gesicht=name;
  piece(h,k.haut,[0xffffff,0xfff6ee,0xf3e2d6,0xfff0e6,0xf8ece0][i%5],0,0,0,1,1,1,1);
  o.eye=piece(h,k.augen,[k.iris,0x6f4a30,0x6f8a98,k.iris][i%4],0,0,0,1,1,1,1);
  const haarton=[0xffffff,0xe6d2c4,0xfff1da,0xd8ccc4][(i>>2)%4];
  piece(h,k.haar,haarton,0,0,0,1,1,1,1);piece(h,k.fein,haarton,0,0,0,1,1,1,1);
  piece(h,k.ferne,0xffffff,0,0,0,1,1,1,2);
  piece(h,ball,k.ton,0,.029,-.021,.091,.102,.093,2);
  if(dress&&!hooded)piece(h,k.band,hood,0,0,0,1,1,1,1);
  if(hat){
   const large=!o.child&&i%6===3;
   piece(h,large?brimHat:cap,large?straw:coat,0,0,0,wide,1,1).rotation.z=large?-.041:.073;
   piece(h,band,large?hide:hood,0,0,0,wide,1,1,1).rotation.z=large?-.041:.073
  }
  if(o.child)b.scale.set(.95,1,.95);
  for(let j of [-1,1]){
   const leg=joint(o.root,.091*j,.874),knee=joint(leg,0,-.412),foot=joint(knee,0,-.399);
   const arm=joint(b,.202*j,.468),elbow=joint(arm,0,-.303);
   arm.rotation.z=j*.166;
   const loaf=false;
   o.limbs.push({leg,knee,foot,arm,elbow,j,loaf})
  }
  const last=!o.child&&!o.gast&&TRAEGER[i];o.faust=last==='eimer';
  anziehen(o,i,!dress,true);o.nummer=i;if(last)gibLast(o,last)
 }
 // Wer etwas trägt, mit der Nummer aus `names`. Korb und Eimer hängen senkrecht, der Sack liegt auf der linken Schulter.
 const TRAEGER={2:'korb',6:'eimer',7:'sack',11:'eimer',16:'korb',22:'korb',25:'sack',27:'sack'};
 const henkelform=new T.TorusGeometry(.166,.009,6,small?12:18,pi).scale(1,1.15,1);
 const sackform=new T.SphereGeometry(1,small?9:16,small?7:12),dinge={};
 {
  const p=sackform.attributes.position;
  // Ein halb voller Sack, der über der Schulter einknickt und in einem Zipfel endet.
  for(let k=0;k<p.count;k++){
   let x=p.getX(k),y=p.getY(k),z=p.getZ(k);const zipfel=T.MathUtils.smoothstep(z,.72,1),falte=1+.05*sin(5*Math.atan2(y,x)+3*z);
   x*=.15*falte*(1-.55*zipfel);y=(y>0?.135:.10)*y*falte*(1-.5*zipfel)-.16*z*z+.02*sin(7*x);z*=.31;p.setXYZ(k,x,y,z)
  }
  sackform.computeVertexNormals();sackform.userData.stoff=()=>trocken(new T.MeshStandardMaterial({map:wool,normalMap:woolN,color:C(0x8d7350).multiplyScalar(3.6),roughness:.97}))
 }
 function gibLast(o,ding){
  const node=o.lastKnoten=joint(o.root);o.last={art:ding,seit:-9};
  if(ding==='sack'){shape(o,node,sackform,0xffffff,0,0,0,1,1,1);return}
  const teile=dinge[ding]||(dinge[ding]=assets[ding].map(([g,m])=>{const form=g.clone();form.computeBoundingBox();form.userData={stoff:()=>m};return form}));
  const hoch=ding==='korb'?.165:.33;
  const unten=ding==='eimer'?-.175:0;
  for(const form of teile)shape(o,node,form,0xffffff,0,unten-hoch*form.boundingBox.max.y,0,hoch,hoch,hoch);
  if(ding==='eimer')shape(o,node,henkelform,0x6f5a3c,0,unten-.025,0,1,1,1);
  if(ding==='korb')for(let k=0;k<7;k++)shape(o,node,ball,[0xa8452a,0xb7862f,0x8f9a3c][(k+o.nummer)%3],.10*sin(k*2.4),-hoch*.32,.055*cos(k*2.4),.036,.034,.036)
 }
 const lastOrt=V();
 function haengeLast(o){
  const {art}=o.last,knoten=o.lastKnoten,schwung=sin(2*o.step)*o.walk;
  // Bei der Arbeit steht die Last neben den Füßen.
  if(o.arbeit){knoten.position.set(.62,art==='sack'?.10:art==='eimer'?.51:.17,-.12);knoten.rotation.set(0,.6,0);return}
  if(art==='sack'){gelenkOrt(o,'LeftArm',lastOrt);knoten.position.copy(lastOrt).add(lagePlus.set(-.035,.137,-.06));knoten.rotation.set(-.1+.02*schwung,-.12,.1);return}
  gelenkOrt(o,'LeftHand',lastOrt);
  if(art==='korb'){lastOrt.x=0;lastOrt.y+=.015;lastOrt.z+=.075}else lastOrt.y-=.075;
  knoten.position.copy(lastOrt);knoten.rotation.set(.05*schwung,0,.03*sin(o.step)*o.walk)
 }
 const lagePlus=V(),GREIFT=new Set(['holz','wasser','fegen','harken','flicken','trinken','spinnen']);
 // Haltungen aus bewegung.js: Was jemand beim Warten, im Gespräch oder beim Spiel tut. Der Zähler ersetzt den Zufall.
 function regeHaltung(o,t,dt){
  const redet=o.redet||o.partner&&sin(o.talk*1.35+(o.speaks||0))>0;
  const plausch=o.arbeit&&!werkelt(o)?gesellt(o):null;
  const anlass=werkelt(o)&&o.walk<.3?'arbeit':o.staunt&&o.walk<.3?'staunen':plausch&&!o.wave?plausch.spricht===o?'reden':'hoeren':o.arbeit&&!o.wave?'warten':o.wave||o.kick||o.walk>.3?null:o.child?t<o.freude?'spielen':null:redet?'reden':o.partner?'hoeren':o.gast?gegenueber()===o.i?'hoeren':o.distance<3.6?null:'warten':o.wait>0&&!o.wich?'warten':null;
  if(o.tut){
   const lief=t-o.tut.seit,passt=o.tut.anlass===anlass||o.tut.anlass==='gruss'&&o.partner;
   o.tut.anteil+=(Number(!!passt)-o.tut.anteil)*(1-Math.exp(-dt*6));
   if(lief<0||lief>HALTUNGEN[o.tut.art].dauer||!passt&&o.tut.anteil<.02){o.ruht=t+(anlass==='reden'?.2:anlass==='hoeren'?1.4:o.gast?5+o.zaehler%3*2:.6);o.tut=null}
   return
  }
  if(!anlass||t<o.ruht&&o.ruht-t<20||o.last&&!o.arbeit&&(anlass==='warten'||o.last.art==='korb'))return;
  if(anlass==='arbeit'||anlass==='staunen'){o.tut={art:anlass==='arbeit'?ARBEITEN[o.arbeit.art].haltung:o.staunt.art,anlass,seit:t,anteil:1,links:false};return}
  o.zaehler=(o.zaehler||0)+1;
  const gruss=o.partner&&o.gruesst;o.gruesst=false;
  const art=gruss?'gruss':waehleHaltung(anlass,o.nummer,o.zaehler,{bartlos:o.nummer%2===0,nurRechts:!!o.last&&!o.arbeit,talar:!!o.talar});
  if(!art)return;
  o.tut={art,anlass:gruss?'gruss':anlass,seit:t,anteil:1,links:(!o.last||!!o.arbeit)&&!gruss&&(o.nummer+o.zaehler)%3===0};
  if(anlass==='warten'&&!o.gast&&!o.arbeit)o.wait=Math.max(o.wait,HALTUNGEN[art].dauer)
 }
 function hen(o,i){
  const b=o.body=joint(o.root,0,.219),h=o.head=joint(b,0,.03,.118);
  const plumage=[0xa45329,0x362d2b,0xefe1c5][i%3];
  const piece=(...args)=>shape(o,...args);
  piece(b,ball,plumage,0,0,0,.126,.115,.188);
  piece(b,ball,0x42342c,0,.084,-.174,.075,.061,.136).rotation.x=.74;
  piece(h,ball,plumage,0,.079,.04,.06,.113,.063).rotation.x=.48;
  piece(h,ball,plumage,0,.16,.09,.063,.065,.066);
  piece(h,ball,0xb02718,0,.221,.088,.016,.033,.055);
  piece(h,ball,0xe7a542,0,.151,.16,.028,.018,.05);
  for(let j of [-1,1]){
   piece(h,ball,0x191713,j*.05,.175,.119,.012,.012,.012);
   // Der Flügel hängt an der Schulter, damit er beim Flattern dort dreht.
   const wing=joint(b,j*.07,.06,-.023);
   piece(wing,ball,plumage,j*.022,-.051,0,.049,.081,.139);
   o.fluegel.push({wing,j});
   const leg=joint(o.root,j*.047,.152);
   piece(leg,tube,straw,0,-.07,0,.012,.14,.012);
   piece(leg,ball,straw,0,-.14,.017,.018,.011,.041);
   o.limbs.push({leg,j})
  }
 }
 function blocked(x,z,r,self,ohne){
  if(dist(player.x-x,player.z-z)<r+.49)return true;
  for(let v of villagers){
   let p=v.root.position;if(dist(p.x-x,p.z-z)<r+.44)return true
  }
  // Voneinander weg darf man immer. Wer im Gedränge feststeckt, schiebt sich Schulter an Schulter vorbei.
  const geht=self?.strecke&&!self.child,eng=geht&&self.draengt>t;
  return folk.some(o=>{const d=dist(o.x-x,o.z-z);return o!==self&&o!==ohne&&d<(eng&&!o.bird?.42:r+o.r+.08)&&!(geht&&d>dist(o.x-self.x,o.z-self.z))})
 }
 function init(){
  for(let i=0;i<names.length;i++){
   // Wo jeder den Tag beginnt, bestimmt beginneTag() in tageslauf.js, sobald das Wegenetz steht.
   const o={x:1e4,z:1e4,goal:{x:0,z:0},strecke:[],r:.4,partner:null,talk:0,cool:rand()*8,hand:i%2,name:names[i],root:joint(),limbs:[],parts:[],speed:.95+rand()*.32,step:rand()*tau,wait:0,walk:0};
   o.root.scale.setScalar(.91+.14*rand());person(o,i);folk.push(o)
  }
  playground('Dorfbrunnen',-39,-16.5,false);
  playground('Friedrichsplatz',-26,58,true);
  GAESTE.forEach(stelleGast);
  // Sieben Hühner auf zwei Höfen. Die Dorfdinge (dinge.js, HUEHNERHOEFE) lassen dort Platz.
  for(let i=0;i<7;i++){
   const [x,z]=[[-18.55,-6.4],[-41.58,-5.24]][i%2];
   const o={x,z,r:.19,bird:true,root:joint(),limbs:[],parts:[],fluegel:[],speed:.32+rand()*.22,step:rand()*tau,wait:0,walk:0};
   o.root.scale.setScalar(.91+.14*rand());hen(o,i);folk.push(o)
  }
  hoefe(folk.filter(o=>o.bird));
  for(let batch of batches.values()){

   const geo=batch.geo;
   const mat=geo.userData.stoff?geo.userData.stoff():
    geo.userData.fabric?trocken(new T.MeshStandardMaterial({map:geo.userData.fabric===2?tex('brown_leather'):wool,normalMap:woolN,color:C(0xffffff).multiplyScalar(3.9),side:T.DoubleSide,roughness:.91})):
    trocken(new T.MeshStandardMaterial({roughness:.78}));
   if(geo.attributes.mundweg)geo.setAttribute('lips',new T.InstancedBufferAttribute(new Float32Array(batch.max*2),2));
   const m=batch.mesh=new T.InstancedMesh(geo,mat,batch.max);
   m.frustumCulled=false;m.castShadow=m.receiveShadow=true;m.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(m)
  }
  animate(0,0)
 }
 // Auftraggeber der Questreihen: feste Plätze, eigener Blick, kein Zufall aus der gemeinsamen Folge.
 const gaeste=[];
 function stelleGast({name,trade,x,z,blick,figur,stoff,talar},n){
  const o={x,z,stoff,talar,r:.4,gast:true,i:D.people.length+n,name,trade,ruhe:blick*pi/180,distance:Infinity,root:joint(),limbs:[],parts:[],speed:.8+.13*n,step:0,walk:0,talk:n*1.7,wait:0,wave:0,cool:Infinity};
  o.root.scale.setScalar(.97+.03*(figur%3));o.root.rotation.y=o.ruhe;person(o,figur);
  o.root.position.set(x,H(x,z),z);
  gaeste.push(o);folk.push(o)
 }
 // Der Gast bleibt stehen und wendet sich dem Spieler zu, sobald der nah ist oder mit ihm spricht.
 function wendeGast(o,dt){
  o.distance=dist(o.x-player.x,o.z-player.z);
  o.redet=activeLine>=0&&D.lines[activeLine][0]===o.i;
  o.mund=o.redet?jaw:ruf?.o===o?o.mund:0;if(o.redet)o.talk+=dt;
  const a=o.ruhe+.25*sin(t*.21+o.i);
  turnTo(o,o.distance<3.6||gegenueber()===o.i?player:{x:o.x+sin(a),z:o.z+cos(a)},dt*.55)
 }
 // Die Hühner bleiben im Umkreis ihres Hofs. Eine Flucht darf etwas weiter führen.
 const UMKREIS=6,FLUCHTGRENZE=7.8,SCHEU=2.2;
 // Nächster Platz neben einem Haus, abseits der Wege, mit freiem Boden ringsum.
 function hofraum(x,z){
  const bauten=obstacles.filter(o=>Math.min(o.r,o.t)>2);
  for(let n=0;n<3200;n++){
   const a=n*2.4,r=Math.sqrt(n)*.35,u=x+r*sin(a),v=z+r*cos(a);
   if(!hausTest(u,v,6)&&!bauten.some(o=>trifftRechteck(o,u,v,6)))continue;
   let frei=waterAt(u,v)[2]>4;
   for(let k=0;k<24&&frei;k++){
    const s=k%2?2.2:1.1,p=u+s*sin(k*tau/24),q=v+s*cos(k*tau/24);
    frei=!intersects(p,q,.25)&&!onRoad(p,q,.1)
   }
   if(frei)return {x:u,z:v}
  }
  return {x,z}
 }
 // Liegen die Höfe zweier Hühner nah beieinander, teilen sie sich einen.
 function hoefe(hens){
  const scharen=[];
  for(const o of hens){
   const hof=hofraum(o.x,o.z);
   let schar=scharen.find(s=>closeTo(hof,s[0].hof)<14);
   if(!schar)scharen.push(schar=[]);
   o.hof=schar.length?schar[0].hof:hof;
   o.schar=schar;schar.push(o);
   o.x=o.hof.x;o.z=o.hof.z;
   Object.assign(o,hofziel(o));
   o.goal=hofziel(o);o.wait=rand()*3;o.flucht=o.flattern=0;
   o.root.rotation.y=rand()*tau
  }
 }
 // Ein freies Ziel am Hof, zu dem ein gerader Weg führt. Ohne ein solches ein kleiner Schritt in der Nähe, der nicht vom Hof wegführt.
 function hofziel(o){
  for(let n=0;n<24;n++){
   const nah=n>15,a=rand()*tau,r=nah?.5+rand()*2:UMKREIS*Math.sqrt(rand()),von=nah?o:o.hof;
   const x=von.x+r*sin(a),z=von.z+r*cos(a),weit=dist(x-o.hof.x,z-o.hof.z);
   if(weit>UMKREIS&&weit>closeTo(o,o.hof)||dist(x-player.x,z-player.z)<SCHEU+.4)continue;
   if(!nah&&onRoad(x,z,0)||waterAt(x,z)[2]<1.5||intersects(x,z,o.r)||blocked(x,z,o.r,o))continue;
   const d=dist(x-o.x,z-o.z);
   let frei=true;
   for(let s=.2;s<d&&frei;s+=.2)frei=!intersects(o.x+(x-o.x)*s/d,o.z+(z-o.z)*s/d,o.r);
   if(frei)return {x,z}
  }
  return {x:o.x,z:o.z}
 }
 // Wände sperren immer, die eigene Schar nur, solange ein Schritt ihr näher kommt.
 function hennenfrei(o,x,z){
  return !intersects(x,z,o.r)&&!o.schar.some(q=>q!==o&&dist(x-q.x,z-q.z)<Math.min(.42,closeTo(o,q)))
 }
 // Ein Platz, an den ein Huhn fliehen darf: nicht zu weit vom Hof, frei, mit etwas Luft vor dem Schnabel und nicht dicht am Spieler vorbei. Über die eigene Schar flattert es hinweg, sonst hält ein zweites Huhn die Flucht auf.
 function fluchtfrei(o,x,z,u,v){
  const weit=dist(x-o.hof.x,z-o.hof.z);
  return !(weit>FLUCHTGRENZE&&weit>closeTo(o,o.hof))&&!intersects(x,z,o.r)&&!intersects(x+.3*u,z+.3*v,o.r)&&
   dist(x-player.x,z-player.z)>=Math.min(.5,closeTo(o,player))
 }
 // Die gerade Strecke, an deren Ende der Spieler am weitesten weg ist. s ist der nächste Schritt, er muss selbst frei sein. Bringt keine Strecke etwas, bleibt das Huhn stehen (null).
 function fluchtweg(o,s){
  const weg=Math.atan2(o.x-player.x,o.z-player.z);
  let best=null,beste=closeTo(o,player)+.1;
  for(let k=0;k<16;k++){
   const a=weg+k*tau/16,u=sin(a),v=cos(a);
   let d=0;
   if(!fluchtfrei(o,o.x+s*u,o.z+s*v,u,v))continue;
   while(d<2.4&&fluchtfrei(o,o.x+(d+.15)*u,o.z+(d+.15)*v,u,v))d+=.15;
   const fern=dist(o.x+d*u-player.x,o.z+d*v-player.z);
   if(fern>beste){beste=fern;best={u,v}}
  }
  return best
 }
 function huhn(o,t,dt){
  let stride=0;
  if(o.flucht<=0&&closeTo(o,player)<SCHEU){
   o.flucht=1.2;o.weg=null;
   if(t>=(o.schar.schreck||0)){o.schar.schreck=t+4;klangAn('Huhn',{x:o.x,z:o.z,umgebung:true,fassung:klangzufall()<.5?2:3})}
  }
  // Eine Schar gackert reihum und nicht jedes Huhn für sich, sonst wäre es an der Kirche nie still.
  o.schar.gackern??=t+klangzufall()*14;
  if(t>=o.schar.gackern){o.schar.gackern=t+8+klangzufall()*14;const q=o.schar[Math.floor(klangzufall()*o.schar.length)];if(!(q.flucht>0))klangAn('Huhn',{x:q.x,z:q.z,umgebung:true,staerke:.5,fassung:klangzufall()<.5?0:1})}
  if(o.flucht>0){
   const s=3*o.speed*dt;
   // Die einmal gewählte Richtung bleibt, bis sie versperrt ist. Sonst zittert das Huhn an einer Wand hin und her.
   for(let n=0;n<2&&!stride;n++){
    if(n||!o.weg)o.weg=fluchtweg(o,s);
    if(!o.weg)break;
    const {u,v}=o.weg,x=o.x+s*u,z=o.z+s*v;
    if(fluchtfrei(o,x,z,u,v)){o.x=x;o.z=z;stride=s;turnTo(o,{x:x+u,z:z+v},dt*2)}
   }
   o.flucht-=dt;
   if(o.flucht<=0){o.wait=1+rand()*4;o.goal=null}
  }else if(o.wait>0)o.wait-=dt;
  else{
   if(!o.goal)o.goal=hofziel(o);
   const dx=o.goal.x-o.x,dz=o.goal.z-o.z,d=dist(dx,dz);
   if(d<.08){o.goal=null;o.wait=1+rand()*4}
   else{
    turnTo(o,o.goal,dt*.6);
    const a=Math.atan2(dx,dz)-o.root.rotation.y;
    if(cos(a)>.86){
     const s=Math.min(d,o.speed*dt),x=o.x+s*dx/d,z=o.z+s*dz/d;
     if(hennenfrei(o,x,z)){o.x=x;o.z=z;stride=s}
     else{o.goal=null;o.wait=1+rand()*4}
    }
   }
  }
  o.walk+=(Number(stride>0)-o.walk)*(1-Math.exp(-dt*12));
  o.flattern+=(Number(o.flucht>0)-o.flattern)*(1-Math.exp(-dt*14));
  o.step+=stride*30/o.root.scale.x;
  o.root.position.set(o.x,H(o.x,o.z)+o.flattern*(.05+.015*sin(t*36)),o.z)
 }
 // Stellt ein Huhn ruhig an einen Ort, nur für die Browser-Tests.
 function stelleHuhn(i,x,z){Object.assign(folk.filter(o=>o.bird)[i],{x,z,flucht:0,wait:0,goal:null})}
 function closeTo(o,q){return dist(o.x-q.x,o.z-q.z)}
 const games=[];
 let quietUntil=0;
 // Freie Bahn in der Nähe des jeweiligen Kartenziels, auch nach Kartenänderungen.
 function playground(place,cx,cz,chase){
  let lane;
  for(let n=0;n<360&&!lane;n++){
   let a=n*2.4,r=Math.sqrt(n)*.54,x=cx+r*sin(a),z=cz+r*cos(a);
   let angle=n*1.17+.77,u=sin(angle),v=cos(angle),half=(chase?3.9:2.4)*(n<130?1:.76);
   if(!onRoad(x,z,1.3)||intersects(x,z,.6))continue;
   let clear=true;
   for(let j=0;j<=32;j++){
    let s=half*(j/16-1),px=x+s*u,pz=z+s*v;
    if(intersects(px,pz,.54)||blocked(px,pz,.35)||landmarks.some(([,,,a,b])=>dist(px-a,pz-b)<1.02)||
       villagers.some(q=>q.path.some(([a,b])=>dist(px-a,pz-b)<1.05))){clear=false;break}
   }
   if(clear)lane={start:{x:x-half*u,z:z-half*v},end:{x:x+half*u,z:z+half*v}}
  }
  if(!lane)return;
  const game={place,chase,kids:[],timer:.85,turn:0,rounds:0,mit:null,zusammen:0,steht:0,pause:0};
  games.push(game);
  for(let k=0;k<2;k++){
   const i=(chase?2:0)+k,spot=k?lane.end:lane.start,goal=k?lane.start:lane.end;
   const o={...spot,path:lane,goal,platz:spot,child:true,r:.27,game,name:['Trine Haug','Hänschen Beck','Elslin Schmid','Fritz Karrer'][i],
    root:joint(),parts:[],limbs:[],speed:1.88+.23*k,walk:0,step:k*pi,wait:0,wave:0,kick:0,cool:0};
   o.root.scale.setScalar([.738,.668,.708,.77][i]);person(o,[4,1,6,3][i]);
   o.root.rotation.y=Math.atan2(goal.x-o.x,goal.z-o.z);
   game.kids.push(o);folk.push(o)
  }
  if(chase){
   // Der Läufer kehrt zuerst um, der Fänger folgt bis zur Berührung.
   game.kids[0].goal=lane.end;
   game.kids[1].goal=lane.end
  }else{
   const prop=game.ball={root:joint(),parts:[]};
   shape(prop,prop.root,ball,0x96432b,0,0,0,.122,.122,.122);
   shape(prop,prop.root,tube,0xe3bd80,0,0,0,.124,.021,.124);
   shape(prop,prop.root,tube,hide,0,0,0,.124,.012,.124).rotation.z=pi/2
  }
 }
 function turnTo(o,target,dt){
  const a=Math.atan2(target.x-o.x,target.z-o.z)-o.root.rotation.y;
  o.root.rotation.y+=clamp(Math.atan2(sin(a),cos(a)),-5*dt,5*dt)
 }
 // Short leather impacts, attenuated with distance. No recorded voices or streaming needed.
 function impact(x,z,strength){
  if(!playing||!context||silent||direct)return;
  const gain=$('ambient').value*.00185*strength*clamp(1-dist(player.x-x,player.z-z)/8,0,1)**1.7;
  if(gain<.002)return;
  const now=context.currentTime,thump=context.createOscillator(),env=context.createGain(),pan=context.createStereoPanner?.();
  thump.frequency.setValueAtTime(158+46*strength,now);thump.frequency.exponentialRampToValueAtTime(74,now+.054);
  env.gain.setValueAtTime(.0001,now);env.gain.exponentialRampToValueAtTime(gain,now+.004);env.gain.exponentialRampToValueAtTime(.0001,now+.123);
  thump.connect(env);
  if(pan){pan.pan.value=anglePan(x,z);env.connect(pan);pan.connect(bus)}else env.connect(bus);
  thump.start(now);thump.stop(now+.125)
 }
 function playGame(game,dt){
  let a=game.kids[game.turn],b=game.kids[1-game.turn];
  // Die beiden Fänger sind gerade für ein Ereignis unterwegs.
  if(game.kids.some(o=>o.dienst))return;
  if(game.chase){
   // Der Fänger wird zum Läufer und flitzt zum anderen Ende zurück.
   if(closeTo(a,b)<.83&&game.timer<=0&&(closeTo(b,b.goal)<1.1||game.timer< -5)){
    game.turn=1-game.turn;game.rounds++;game.timer=1;
    a.goal=b.goal=a.goal===a.path.start?a.path.end:a.path.start;
    b.wait=1.13;a.wait=0;a.freude=t+1.1
   }
   game.timer-=dt;
   return
  }
  if(!game.mit)laedtEin(game,dt);
  if(game.mit){spielMit(game,dt);return}
  if(!game.flight){
   if(!a.wave&&!b.wave&&closeTo(player,a)>1&&closeTo(player,b)>1)game.timer-=dt;
   if(game.timer<=0){schiesse(game,a,b);a.kick=.48}
  }else game.timer=Math.max(0,game.timer-dt);
  if(fliege(game,a,b)){if(game.rounds%3===2)a.freude=t+1.6;game.turn=1-game.turn;game.rounds++;game.flight=0;game.timer=.63+rand()*.84}
 }
 function schiesse(game,von,nach){
  game.flight=clamp(closeTo(von,nach)/4,.72,1.5);game.timer=game.flight;game.prev=-1
 }
 // Lage und Klang des Balls zwischen zwei Punkten. Wahr, sobald er ausgerollt ist.
 function fliege(game,von,nach){
  const f=game.flight?1-game.timer/game.flight:0,{x,z,h}=ballbahn(von,nach,f,game.flight||0);
  if(game.flight){
   for(let [moment,level] of [[0,1],[.56,.54],[.84,.26],[1,.29]])if(game.prev<moment&&f>=moment)impact(x,z,level);
   game.prev=f
  }
  legeBall(game,x,z,h);
  return f===1
 }
 // Gerollt wird um den Weg seit dem letzten Bild. So springt die Naht auch beim Wechsel der Richtung nicht.
 const rollAchse=V(),rollung=new T.Quaternion();
 function legeBall(game,x,z,h=0){
  const {position,quaternion}=game.ball.root,dx=x-position.x,dz=z-position.z,weg=dist(dx,dz);
  if(weg>1e-6)quaternion.premultiply(rollung.setFromAxisAngle(rollAchse.set(dz/weg,0,-dx/weg),weg/.122));
  position.set(x,H(x,z)+.122+h,z)
 }
 // Das Kind nimmt den Ball am Fuß herum, bis er in Richtung `ziel` liegt. Wahr, sobald er dort ist.
 function fuehre(game,o,ziel,dt){
  const p=game.ball.root.position,w=Math.atan2(p.x-o.x,p.z-o.z),a=Math.atan2(ziel.x-o.x,ziel.z-o.z)-w;
  const rest=Math.atan2(sin(a),cos(a)),neu=w+clamp(rest,-5*dt,5*dt);
  legeBall(game,o.x+BALL_AM_FUSS*sin(neu),o.z+BALL_AM_FUSS*cos(neu));
  return Math.abs(rest)<=5*dt
 }
 function imBlick(p){
  const x=p.x-player.x,z=p.z-player.z;
  return x*sin(player.yaw)-z*cos(player.yaw)>.35*dist(x,z)
 }
 // Ein laufendes Ballkind hält Abstand zum anderen, aber nur so weit, dass sein Ziel erreichbar bleibt.
 function nebenKind(o,x,z){
  const q=o.game.kids.find(k=>k!==o);
  return dist(x-q.x,z-q.z)>=Math.min(.62,closeTo(o,q),Math.max(.4,closeTo(o.lauf,q)))
 }
 // Richtung zum Ziel, um das andere Kind herum. Sonst stünden sich beide auf dem Heimweg im Weg.
 function umKind(o,dx,dz,dt){
  const d=dist(dx,dz)||1,s=Math.min(d,o.speed*dt)/d;
  for(const k of [0,.5,-.5,1,-1,1.6,-1.6,2.2,-2.2]){
   const u=dx*cos(k)+dz*sin(k),v=dz*cos(k)-dx*sin(k);
   if(nebenKind(o,o.x+s*u,o.z+s*v)&&!intersects(o.x+s*u,o.z+s*v,.15))return [u,v]
  }
  return [dx,dz]
 }
 function schicke(o,ziel){o.lauf=ziel;o.stuck=0;o.wait=0}
 // Bleibt der Spieler am Rand stehen, spielt ihm Hänschen den Ball zu, nach zwei gemeinsamen Pässen Trine.
 // Ist eine der Strecken versperrt, geschieht nichts.
 function laedtEin(game,dt){
  const i=game.zusammen>1?0:1,o=game.kids[i],anderes=game.kids[1-i],d=closeTo(o,player);
  game.steht=playing&&!direct&&!film&&vel.length()<.3&&d>=1.2&&d<=3.6?game.steht+dt:0;
  if(game.steht<.6||game.flight||game.turn!==i||t<game.pause||!imBlick(o))return;
  game.pause=t+.5;
  const ziel=punktAuf(player,o,.8);
  const frei=(x,z)=>!intersects(x,z,.15)&&!villagers.some(({root:{position:p}})=>dist(p.x-x,p.z-z)<.5)&&!folk.some(q=>q.game!==game&&dist(q.x-x,q.z-z)<.5);
  if(!streckeFrei(o,ziel,frei)||!streckeFrei(ziel,anderes,frei)||abstandZurStrecke(player,ziel,anderes).d<(i?.35:.77))return;
  // Steht das Kind selbst zwischen Ziel und dem anderen Kind, macht es nach seinem Schuss einen Schritt zur Seite.
  let seite=null;
  const fuss=abstandZurStrecke(o,ziel,anderes);
  if(fuss.d<.45&&closeTo(fuss,ziel)>.01){
   const q=punktAuf({x:0,z:0},{x:anderes.x-ziel.x,z:anderes.z-ziel.z},.5),k=(o.x-fuss.x)*q.z-(o.z-fuss.z)*q.x<0?-1:1;
   seite=[k,-k].map(j=>({x:fuss.x+j*q.z,z:fuss.z-j*q.x})).find(p=>!intersects(p.x,p.z,o.r)&&!blocked(p.x,p.z,o.r,o));
   if(!seite)return
  }
  Object.assign(game,{mit:'zumSpieler',lader:o,ziel,seite,wahl:null,heimweg:false,pause:t+12});
  for(const q of game.kids)q.blick=game.ball.root.position;
  o.wave=o.wave||2.35
 }
 // Ein Bild des Spiels mit dem Spieler. game.mit: 'zumSpieler' (winken, schießen), 'amFuss', 'zurueck' oder 'holen'.
 // Zu zweit geht es erst weiter, wenn beide Kinder auf ihren Plätzen stehen und der Ball zwischen ihnen liegt.
 function spielMit(game,dt){
  const {kids,lader,ziel}=game,[trine,hans]=kids,ort=game.ball.root.position,weg=closeTo(player,hans);
  if(weg>12||kids.some(o=>o.lauf&&o.stuck>4)&&(weg>8||![ort,...kids,trine.platz,hans.platz].some(imBlick))&&!kids.some((o,i)=>blocked(o.platz.x,o.platz.z,o.r,o,kids[1-i]))){ballspielAus();return}
  let da=false;
  if(game.flight){
   game.timer=Math.max(0,game.timer-dt);da=fliege(game,game.von,game.nach);
   if(da)game.flight=0
  }
  if(game.mit==='zumSpieler'){
   if(da){game.mit='amFuss';game.bis=t+6}
   else if(!game.flight&&fuehre(game,lader,ziel,dt)&&!lader.wave){
    game.von={x:lader.x,z:lader.z};game.nach=punktAuf(ziel,lader,-BALL_AM_FUSS);
    schiesse(game,game.von,game.nach);lader.kick=.48
   }
  }else if(game.mit==='amFuss'){
   if(t>=game.bis||closeTo(player,ort)>3){game.mit='holen';schicke(hans,schussplatz(ort,hans,trine))}
  }else if(da){
   if(game.mit==='zurueck')game.zusammen++;
   game.turn=kids.indexOf(game.nach);game.rounds++;game.heimweg=true;hans.blick=ort;
   for(const o of kids)schicke(o,o.platz)
  }else if(game.heimweg){
   const liegt=fuehre(game,kids[game.turn],kids[1-game.turn],dt);
   if(liegt&&kids.every(o=>closeTo(o,o.platz)<.12)){beende(game);game.timer=.63+rand()*.84}
  }else if(!game.flight&&closeTo(hans,hans.lauf)<.12){
   hans.blick=trine;
   if(cos(Math.atan2(trine.x-hans.x,trine.z-hans.z)-hans.root.rotation.y)>.97){spieleZu(game,trine);hans.kick=.48}
  }
  if(game.seite&&!lader.kick&&(game.flight||game.mit==='amFuss')){schicke(lader,game.seite);game.seite=null}
 }
 // Vom Fleck, an dem der Ball liegt, bis vor die Füße des Kindes.
 function spieleZu(game,kind){
  game.von=punktAuf(game.ball.root.position,kind,-BALL_AM_FUSS);game.nach=kind;schiesse(game,game.von,kind)
 }
 function beende(game){
  game.mit=null;game.flight=0;
  for(const o of game.kids){o.lauf=o.blick=null;o.stuck=0}
 }
 // Bricht das Spiel mit dem Spieler ab: Die Kinder stehen wieder auf ihren Plätzen, Hänschen hat den Ball.
 function ballspielAus(neu){
  for(const game of games){
   if(neu)game.zusammen=0;
   if(!game.mit)continue;
   beende(game);game.turn=1;game.timer=1;
   for(const o of game.kids){Object.assign(o,o.platz);o.wave=o.kick=0}
   fliege(game,game.kids[1],game.kids[0])
  }
 }
 // Liegt der Ball am Fuß des Spielers, bietet die Aktionstaste den Pass zu dem Kind an, das er ansieht.
 function ballAngebot(){
  const game=games.find(g=>g.mit==='amFuss');
  if(!game||direct||film||closeTo(player,game.ball.root.position)>1.4)return null;
  const kind=game.kids[game.wahl=waehleKind(player,game.kids,game.wahl)];
  return {action:'Zu '+kind.name.split(' ')[0]+' spielen',tue(){
   if(game.mit!=='amFuss')return;
   game.mit='zurueck';handle('schiessen');spieleZu(game,kind)
  }}
 }
 function acknowledge(o,dt){
  o.wave=Math.max(0,(o.wave||0)-dt);
  if(!playing||ruf||t<6||t<quietUntil||t<(o.wieder||0)||t<tipEnd||activeLine>=0||o.partner||o.wave||o.kick||o.game?.flight||o.game?.mit)return;
  let d=closeTo(o,player);
  if(d>(o.child?3.45:2.6)||d<.4)return;
  if((o.x-player.x)*sin(player.yaw)-(o.z-player.z)*cos(player.yaw)<.35*d)return;
  for(let s=.2;s<d;s+=.2)if(intersects(player.x+(o.x-player.x)*s/d,player.z+(o.z-player.z)*s/d,.04))return;
  o.wave=2.35;quietUntil=t+(o.child?14:7);
  gruesse(o,'vorbei')
 }
 function kinderInfo(){
  return games.map(g=>({ort:g.place,spiel:g.chase?'Fangen':'Ball',runden:g.rounds,mit:g.mit,zusammen:g.zusammen,
   ball:g.ball?.root.position.toArray(),boden:g.ball&&H(g.ball.root.position.x,g.ball.root.position.z),kinder:g.kids.map(o=>({name:o.name,x:o.x,z:o.z,dienst:!!o.dienst,winkt:o.wave>0,läuft:o.walk>.25}))}))
 }
 function greeting(o,dt){
  o.cool-=dt;
  if(o.partner){
   o.talk-=dt;
   if(o.talk<=0){o.cool=14+rand()*11;o.partner=null}
  }else if(o.cool<0&&o.walk>.4&&!o.wave&&!o.dienst){
   let other=folk.find(q=>q!==o&&!q.gast&&!q.bird&&!q.child&&!q.wave&&q.cool<0&&!q.partner&&!q.dienst&&!q.arbeit&&closeTo(o,q)<2.33&&closeTo(o,q)>1.24&&
    !intersects((o.x+q.x)/2,(o.z+q.z)/2,.32));
   if(other){
    o.partner=other;other.partner=o;
    o.gruesst=other.gruesst=true;o.talk=other.talk=8.6+rand()*4;o.speaks=0;other.speaks=pi
   }
  }
 }
 function advance(o,dt){
  if(!o.child)greeting(o,dt);
  if(o.child)o.kick=Math.max(0,o.kick-dt);
  if(o.staunt&&t>o.staunt.bis)o.staunt=null;
  const amWerk=!o.child&&werkelt(o),steht=o.child&&!o.dienst||o.partner||o.wave&&!amWerk||o.staunt&&!amWerk||o.wait>0&&!o.arbeit?null:gangSchritt(o,dt);
  const zu=o.lauf||o.goal;
  let dx=zu.x-o.x,dz=zu.z-o.z,d=dist(dx,dz),a=o.root.rotation.y;
  if(o.lauf)[dx,dz]=umKind(o,dx,dz,dt);
  let turn=Math.atan2(sin(Math.atan2(dx,dz)-a),cos(Math.atan2(dx,dz)-a));
  let stride=0;
  if(steht)turnTo(o,steht,dt*.6);
  else if(o.wave||o.staunt)turnTo(o,player,dt);
  else if(o.partner)turnTo(o,o.partner,dt*.63);
  else if(o.child&&!o.game.chase&&!o.lauf&&!o.dienst)turnTo(o,o.blick||o.game.kids.find(q=>q!==o),dt);
  else if(o.wait>0){
   o.wait-=dt
  }
  else if(o.child&&!o.dienst&&d<.12)turnTo(o,o.blick||o.game.kids.find(q=>q!==o),dt);
  else if(d>.01){
   o.root.rotation.y+=clamp(turn,-dt*3,dt*3);
   if(Math.abs(turn)<.54){
    // Im Regen eilen alle, außer im Zug eines Ereignisses, dort geben Tiere und Wagen das Tempo vor.
    let s=Math.min(d,(o.tempo||o.speed)*(wetterwerte.z>.3&&!o.dienst?1.35:1)*dt),x=o.x+s*dx/d,z=o.z+s*dz/d;
    if(o.lauf?!blocked(x,z,o.r,o,o.game.kids.find(q=>q!==o))&&nebenKind(o,x,z)&&!intersects(x,z,.15):!blocked(x,z,o.r,o)&&!intersects(x,z,o.draengt>t?.3:o.r)){
     o.x=x;o.z=z;stride=s;o.stuck=0
    }else if((o.stuck=(o.stuck||0)+dt)>(o.child?2.3:.65)&&!o.lauf){
     o.stuck=0;
     if(o.child&&!o.dienst){
      o.goal=o.goal===o.path.start?o.path.end:o.path.start;o.wait=rand();
      for(let q of o.game.kids)q.goal=o.goal;
      o.game.timer=1
     }else weicheAus(o)
    }
   }
  }
  o.walk+=(Number(stride>0)-o.walk)*(1-Math.exp(-dt*12));
  // Yield the walking line to an approaching player, then return to the next waypoint.
  const X=o.x-player.x,Z=o.z-player.z,D=dist(X,Z),v=vel.length();
  if(!amWerk&&v>.12&&D>0&&D<1.46&&X*vel.x+Z*vel.y>0){
   const mx=vel.x/v,mz=vel.y/v;
   let side=(mx*Z-mz*X)>=0?1:-1;
   let r=Math.min(1.33,v)*dt;
   for(let j of [side,-side,0]){
    let x=o.x+r*(mx*.37-j*mz),z=o.z+r*(mz*.37+j*mx);
    if(dist(x-player.x,z-player.z)<D||intersects(x,z,o.r+.035))continue;
    if(folk.some(q=>q!==o&&dist(x-q.x,z-q.z)<o.r+q.r+.04))continue;
    if(villagers.some(q=>dist(x-q.root.position.x,z-q.root.position.z)<o.r+.32))continue;
    o.x=x;o.z=z;stride+=r;o.wait=.84;o.wich=true;o.talk=0;break
   }
  }
  const oldStep=o.step;
  o.step+=stride*5.54/o.root.scale.x;
  if(playing&&Math.floor(o.step/pi)!==Math.floor(oldStep/pi)){
   let d=dist(o.x-player.x,o.z-player.z);
   if(d<6)effect('Schritt'+Math.floor(rand()*6),$('ambient').value*.00119*(1-d/6)**1.4,false,anglePan(o.x,o.z))
  }
  o.root.position.set(o.x,H(o.x,o.z),o.z)
 }
 function animate(t,dt){
  standflecken.beginne();beginneGeraete();
  for(const v of villagers)if(v.root.visible){const p=v.root.position;standflecken.setze(p.x,p.z,.92*v.root.scale.x,v.root.rotation.y)}
  for(let b of batches.values())b.mesh.count=0;
  for(let game of games){
   playGame(game,dt);
   for(let o of game.kids)acknowledge(o,dt);
   if(game.ball)draw(game.ball,game.ball.root.position.distanceTo(cam.position))
  }
  for(let o of folk){
   if(!o.child&&!o.bird&&!o.gast)acknowledge(o,dt);
   if(o.gast)wendeGast(o,dt);else if(o.bird)huhn(o,t,dt);else advance(o,dt);
   let d=dist(cam.position.x-o.x,cam.position.z-o.z);
   if(!o.bird)o.root.visible=d<(qualityLevel?44:72);
   if(d>(o.bird?34:qualityLevel?44:73))continue;
   standflecken.setze(o.x,o.z,(o.bird?.5:.92)*o.root.scale.x*(1-.6*(o.flattern||0)),o.root.rotation.y);
   let w=o.walk,s=o.step,p=t+o.speed*43;
   const gruesst=o.wave?clamp(Math.min(o.wave,2.35-o.wave)*3,0,1):0,wave=o.last?.art==='korb'||o.arbeit&&werkelt(o)?0:gruesst,kick=o.kick?sin(pi*o.kick/.48):0;
   if(!o.bird){o.winkt=wave;regeHaltung(o,t,dt)}
   o.body.position.y=(o.bird?.219:o.child?.78:.88)+.004*sin(p*2)+w*(o.child?.042:.025)*cos(s*2);
   const g=Number(!!(o.partner||o.redet)),gesture=g?Math.max(0,sin(o.talk*1.35+(o.speaks||0))):0;
   o.body.rotation.y=.105*w*sin(s)+.05*sin(p*1.5);
   o.body.rotation.z=.024*w*sin(s+.66)+.014*sin(p*.8);
   o.body.rotation.x=(o.child?.14:.066)*w+.043*g+.018*sin(p*2.7)-.14*kick;
   if(o.bird)for(const {wing,j} of o.fluegel){wing.rotation.z=j*o.flattern*(1.05+.75*sin(t*36));wing.scale.y=1+.7*o.flattern}
   if(o.eye){
    o.blink=Math.pow(Math.max(0,cos(p*1.65+.55*sin(.97*p)+.33*cos(.521*p))),390);
    o.head.rotation.z=.027*sin(p*1.4)+wave*.094
   }
   let look=dist(o.x-player.x,o.z-player.z),da=Math.atan2(player.x-o.x,player.z-o.z)-o.root.rotation.y;
   let attention=clamp(1.42-look*.251,0,1)*clamp(1.3+cos(da),0,1)*(1-g);
   o.head.rotation.y=(.147-.087*g)*sin(p*1.12)+.043*sin(p*2.25)+attention*clamp(Math.atan2(sin(da),cos(da)),-.84,.84);
   o.head.rotation.x=o.bird?(1-w)*(1-o.flattern)*1.99*Math.pow(Math.max(0,sin(p*4)),3)+w*.17*sin(2*s):.05*sin(p*1.7)+g*(.064+.079*sin(p*5.3));
   if(o.child)o.head.rotation.x+=(o.game.chase?0:.32)*(1-wave)-wave*.3;
   else if(!o.bird)o.head.rotation.x+=.14*gruesst*sin(6*o.wave);
   for(let l of o.limbs){
    let swing=l.j*sin(s)*w;
    l.leg.rotation.x=-swing*(o.bird?.47:o.child?.55:.345)-(l.j===1?.83*kick:0);
    if(o.bird)continue;
    l.knee.rotation.x=.39*w*Math.max(0,l.j*cos(s));
    l.leg.rotation.x-=.55*l.knee.rotation.x;
    l.foot.rotation.x=-l.leg.rotation.x-l.knee.rotation.x;
    let talk=gesture*(l.j===(o.hand?1:-1)?1:.32),v=1-w;
    l.arm.rotation.z=l.j*(.133+talk*.32+.046*sin(p*2.3)+v*.081);
    l.arm.rotation.x=l.loaf?-.39:.36*swing-.137+.09*v+.047*sin(p)-.42*talk;
    l.elbow.rotation.x=l.loaf?-1.24:-.27-.19*swing-.11*v*(1+sin(p*.78+l.j))-.65*talk;
    l.elbow.rotation.z=l.j*(-.18*v+.079*sin(p*2));
    if(l.j===-1){
     l.arm.rotation.z-=wave*1.24;l.arm.rotation.x*=1-wave;
     l.elbow.rotation.x*=1-wave;l.elbow.rotation.z-=wave*(1.18+.31*sin(10*o.wave+.34*sin(4*o.wave)))
    }
   }
   if(!o.bird)belebt(o,t,dt,d,w,s/tau,!!o.child||!!o.rennt);
   if(o.last)haengeLast(o);
   if(!o.bird&&!o.child&&!o.gast){
    // Das Gerät liegt in der Hand, solange die Haltung der Arbeit gilt.
    const schafft=o.tut?.anlass==='arbeit'&&o.tut.anteil>.5&&o.arbeit;
    if(d<14)macheFaust(o,o.last?.art==='eimer'&&!o.arbeit||!!schafft&&GREIFT.has(o.arbeit.art));
    if(schafft&&d<56){
     o.root.updateMatrixWorld(true);haltGeraet(o,o.arbeit.art,t-o.tut.seit);
     const {klang}=ARBEITEN[o.arbeit.art];
     if(klang&&playing&&d<20&&schlaegt(o.tut.art,t-o.tut.seit,dt))klangAn(klang,{x:o.x,z:o.z,umgebung:true,staerke:.6})
    }
   }
   draw(o,d)
  }
  standflecken.fertig();
  for(let {mesh:m} of batches.values()){
   m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true
  }
 }
 function draw(o,d){
  if(d>73)return;
  o.root.updateMatrixWorld(true);
  for(let {part,batch,color,level} of o.parts){
   const lim=qualityLevel?16:22;if(level===1&&d>lim||level===2&&d<=lim)continue;
   let m=batch.mesh;
   if(batch.geo.attributes.lips){
    const lips=batch.geo.attributes.lips;lips.setXY(m.count,o.mund||0,o.blink||0);lips.needsUpdate=true
   }
   m.setMatrixAt(m.count,part.matrixWorld);m.setColorAt(m.count++,color)
  }
 }
 const gaze=V();
 // Die Person unter dem Zielpunkt oder null.
 function gemeint(){
  cam.getWorldDirection(gaze);
  let nearest=4,result=null;
  for(let o of folk){
   if(o.bird||o.gast)continue;
   const dx=o.x-cam.position.x,dz=o.z-cam.position.z,d=dist(dx,dz);
   if(d>=nearest||dx*gaze.x+dz*gaze.z<=0)continue;
   let offset=Math.abs(dx*gaze.z-dz*gaze.x)/dist(gaze.x,gaze.z);
   let y=cam.position.y+gaze.y*d/dist(gaze.x,gaze.z)-o.root.position.y;
   if(offset>.255||y<.12||y>1.82*o.root.scale.x)continue;
   let hidden=false;
   for(let s=.16;s<d;s+=.16)if(intersects(cam.position.x+s*dx/d,cam.position.z+s*dz/d,.04)){hidden=true;break}
   if(!hidden){result=o;nearest=d}
  }
  return result
 }
 // Wer unter dem Zielpunkt steht und gerade nichts anderes tut, lässt sich grüßen und winkt zurück.
 function grussAngebot(){
  const o=direct||film||cleanView||sitz?null:gemeint();
  if(!o||o.wave||o.kick||o.partner||o.game?.mit)return null;
  return {action:'Grüßen',gruss:true,tue(){handle('gruessen');o.wave=2.35;gruesse(o)}}
 }
 return {gaeste,dorfleute:()=>folk.filter(o=>!o.bird),blockiert:blocked,grussAngebot,ballAngebot,ballspielAus,kinderInfo,passanten:()=>folk.filter(o=>!o.bird).map(({name,frisur,tuch,gesicht,tut,last,arbeit,child,x,z,wait})=>({name,frisur,tuch,gesicht,haltung:tut?.art??null,last:last?.art??null,arbeit:arbeit?.art??null,kind:!!child,x,z,wait})),dorfStatistik:()=>folk.filter(o=>!o.child&&!o.gast).map(o=>[o.name||'Huhn',o.x,o.z,o.walk,!!o.partner,o.hof?[o.hof.x,o.hof.z]:null,o.flattern>.5]),stelleHuhn,mehrLeben:init,belebeDorf:animate,belebteFigur:name=>folk.find(o=>o.name===name),passantenName:()=>gemeint()?.name||'',passantImWeg:(x,z,ohne)=>folk.some(o=>!o.bird&&o!==ohne&&dist(o.x-x,o.z-z)<o.r+.23)}
})();

export {ballAngebot,ballspielAus,belebeDorf,belebteFigur,blockiert,dorfStatistik,dorfleute,gaeste,grussAngebot,kinderInfo,mehrLeben,passantImWeg,passanten,passantenName,stelleHuhn};
