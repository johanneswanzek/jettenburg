'use strict';
// Bringt die Questreihen ins Spiel: Gespräche mit mehreren Zeilen und Antworten, Orte mit Gegenständen, Verfolgen im Auftragsbuch, Veltins Stand. Wichtige Namen: reihenlauf, sprecher, gegenueber, sprichReihe, redeWeiter, reihenStation, reihenZiel, reihenBuch, offeneAuftraege, folgeAuftrag, setzeReihen, haendlerstand, herde.
// Die Regeln stehen in reihenlauf.js, die Inhalte in reihen.js. Ab dieser Stufe der alten Kette bieten die Leute Neues an: Der erste Laib führt durch das Dorf und bleibt ungestört.
import './regie.js';
import {angebote,antwortenVon,aufgabeVon,erledige,geplauder,gespraechFuer,gilt,laufende,liesLauf,neuerLauf,redeVon,stufeVon,zieleVon} from './reihenlauf.js';
import {joinTrim,piece,villagers} from './leben.js';
import {gaeste} from './bewohner.js';
import {GAESTE,NEBEN,REDE_NR,REIHEN} from './reihen.js';
import {activeLine,cleanView,direct,hint,hush,ladeStimmenVor,line,photograph,player,schweig,setzeSpiel,sichern,sprich,stage,t,until} from './spiel.js';
import {displayStage,film,fuelleBuch,laeute,startFilm,still,uebergib} from './regie.js';
import {$,H,T,V,bark,beam,beamCol,block,boards,box,clamp,cos,dist,draw,here,iron,metal,mobile,obstacles,pi,plain,pole,round,scene,sin,small,tex,wood} from './welt.js';
import {gespraechsSchritt} from './auftragsdaten.js';
import {chapter,errands,finale,questGoal,questPeople,questSite,zeigeRolle} from './auftrag.js';
import {obj} from './details.js';
import {stufeErfuellt} from './inventar.js';
import {handle} from './handlung.js';
import {klangAn} from './klang.js';
import {baueGans} from './gans.js';
import {trifftRechteck} from './kollision.js';
import {planAuftraege} from './planziele.js';
import {staune} from './tageslauf.js';
const REIHEN_AB=3;
let reihenlauf=neuerLauf();
const sprecher=i=>villagers[i]||gaeste[i-D.people.length];
const redeSchluessel=Object.fromEntries(Object.entries(REDE_NR).map(([k,n])=>[n,k]));
const stimmdatei=n=>redeSchluessel[n]?'r-'+redeSchluessel[n]:'v'+n;

// Ein Gespräch aus mehreren Zeilen: person, zeilen (Nummern in D.lines), k (die laufende), wahl (Antworten nach der letzten Zeile), ende(antwort).
// Erst ende() ändert den Auftrag. Wer das Gespräch vorher abbricht, kann es neu beginnen.
let rede=null;
// Mit wem der Spieler gerade spricht, auch solange er eine Antwort wählt. Sonst -1.
function gegenueber(){return !direct?-1:rede?rede.person:activeLine>=0?D.lines[activeLine][0]:-1}
function beginneRede(person,schluessel,wahl,ende){
 const zeilen=schluessel.map(s=>REDE_NR[s]);
 line(zeilen[0],true);ladeStimmenVor(zeilen);
 rede={person,zeilen,k:0,wahl,ende};
}
// Die laufende Zeile ist zu Ende. Wahr, solange das Gespräch weitergeht.
function redeWeiter(){
 if(!rede||!direct)return false;
 if(++rede.k<rede.zeilen.length){
  schweig();sprich(rede.zeilen[rede.k],true);
  // Neue Einstellung ohne Rückweg zur Spielfigur: Die Fahrt gilt als schon angekommen.
  startFilm(sprecher(D.lines[rede.zeilen[rede.k]][0]));film.began-=.44;film.cut+=.44;
  return true
 }
 if(rede.wahl&&rede.antwort===undefined){schweig();$('words').hidden=false;zeigeWahl();return true}
 const {ende,antwort}=rede;rede=null;ende(antwort??null);
 return false
}
// Die Aktionstaste blättert in einem mehrzeiligen Gespräch weiter.
function redeVor(){
 if(!rede||!direct||activeLine<0||D.durations[activeLine]+.24+t-until<.35)return false;
 if(!redeWeiter())hush();
 return true
}
// Am Handy blättert ein Tipp auf den Untertitel weiter.
$('words').onclick=()=>redeVor();
function brichRedeAb(){rede=null;$('wahl')?.remove()}
function zeigeWahl(){
 photograph(false);
 const feld=document.createElement('div');feld.id='wahl';feld.setAttribute('role','group');feld.setAttribute('aria-label','Antworten');
 rede.wahl.forEach(({text},n)=>{
  const b=document.createElement('button');b.textContent=(mobile?'':n+1+'   ·   ')+text;b.onclick=()=>waehle(n);feld.append(b)
 });
 $('hud').append(feld)
}
function waehle(n){
 const antwort=rede?.wahl?.[n];
 if(!antwort||!$('wahl'))return;
 $('wahl').remove();
 rede.antwort=n;rede.zeilen=redeVon(reihenlauf,antwort.rede).map(s=>REDE_NR[s]);rede.k=-1;
 if(!redeWeiter())hush()
}
// Mit gesperrtem Mauszeiger sind Knöpfe nicht zu treffen: Ziffern wählen, Pfeile wandern, E bestätigt. Vorgewählt ist nichts, sonst entscheidet, wer mit E schnell weiterblättert.
function waehleTaste(e){
 const feld=$('wahl');if(!feld)return false;
 const knoepfe=[...feld.children],da=knoepfe.indexOf(document.activeElement),ziffer=/^(?:Digit|Numpad)([1-9])$/.exec(e.code);
 if(ziffer)waehle(ziffer[1]-1);
 else if(e.code==='KeyE'){if(da>=0)waehle(da)}
 else if(['ArrowDown','KeyS','ArrowUp','KeyW'].includes(e.code)){e.preventDefault();knoepfe[e.code==='ArrowDown'||e.code==='KeyS'?(da+1)%knoepfe.length:(da<1?knoepfe.length:da)-1].focus()}
 else return e.code!=='Escape'&&e.code!=='KeyP';
 return true
}

// Was jemand jetzt sagen würde: ein Schritt einer Reihe, sonst Geplauder. null, wenn die alte Kette dran ist.
function reihenRede(i){
 const schritt=stage>=REIHEN_AB?gespraechFuer(reihenlauf,i):null;
 // Das Ziel der alten Kette geht vor, solange der Spieler keinen anderen Auftrag verfolgt. Ein neues Angebot wartet immer, bis es erledigt ist.
 if(i<6&&gespraechsSchritt(stage,i).naechste!==null&&(!schritt||schritt.angebot||!reihenlauf.verfolgt))return null;
 if(schritt)return schritt;
 const zeilen=geplauder(reihenlauf,i);
 return zeilen&&{zeilen:[zeilen[(sprecher(i).plausch||0)%zeilen.length]]}
}
function zeilenFuer(i){const r=reihenRede(i);return r?r.zeilen.map(s=>REDE_NR[s]):[gespraechsSchritt(stage,i).zeile]}
function sprichReihe({i}){
 const r=reihenRede(i);if(!r)return false;
 const wahl=r.id&&antwortenVon(reihenlauf,r.ziel);
 if(r.id)beginneRede(i,r.zeilen,wahl,antwort=>uebergib(schliesseAb(r.id,r.k,wahl?.[antwort]?.nr??null)));
 else{sprecher(i).plausch=(sprecher(i).plausch||0)+1;beginneRede(i,r.zeilen,null,()=>{})}
 setzeSpiel.nextTalk(until+5.1);
 return true
}
// Rollen, die noch zu zeigen sind. Immer nur eine zur Zeit, nie über einem Gespräch.
let rollen=[],rolleAb=0;
// Ist die alte Kette zu Ende, zeigt der Wegweiser auf einen laufenden Auftrag statt ins Leere.
function folgeWeiter(){if(stage===finale)reihenlauf.verfolgt??=laufende(reihenlauf)[0]??null}
function schliesseAb(id,k,antwort=null){
 const {laeutet}=NEBEN[id].stufen[stufeVon(reihenlauf,id)??'angebot'].ziele[k],verfolgt=reihenlauf.verfolgt===id,{angenommen,stufe,fertig,gibt,nimmt}=erledige(reihenlauf,id,k,antwort),{titel,lohn,stufen}=NEBEN[id];
 stufeErfuellt({gibt,nimmt});
 stelleReihenOrte();if(laeutet)laeute(laeutet);
 if(!laeutet&&(fertig||angenommen))klangAn(fertig?'Abschluss':'Auftrag'); // Die Glocke steht für sich.
 if(fertig){
  staune(['lachen','nicken','herz'],12);
  if(verfolgt)reihenlauf.verfolgt=laufende(reihenlauf)[0]??null;
  folgeWeiter();
  rollen.push([titel+' · erfüllt',reihenlauf.verfolgt?aufgabeVon(reihenlauf,reihenlauf.verfolgt):stage===finale?'Hör dich weiter im Dorf um':questGoal(stage),'Erhalten · '+lohn,true]);
 }else if(stufe)rollen.push([angenommen?'Neuer Auftrag':titel,aufgabeVon(reihenlauf,id),stufen[stufe].hinweis||titel,false]);
 rolleAb=t+.49;setzeSpiel.nextTalk(t+5.1);
 sichern();
 return {gibt,nimmt}
}
function reihenRolle(){if(rollen.length&&!direct&&!film&&t>=rolleAb&&displayStage===null&&!$('questScroll'))zeigeRolle(...rollen.shift())}

const STAND_HOEHE=.9;
// Gegenstände an den Orten. site.prop verschwindet oder erscheint mit der Aktion, alles andere bleibt stehen.
const stoffe=new Map(),stoffFarbe=c=>stoffe.get(c)||stoffe.set(c,new T.MeshStandardMaterial({color:c,roughness:.9})).get(c);
// Gewichtsstein mit eisernem Ring, Fuß auf y=0.
function gewicht(parent,x,y,z,r,farbe=0x5f594e){
 piece(parent,new T.LatheGeometry([[0,0],[.92,0],[1,.12],[.96,.7],[.8,.95],[.3,1.02],[0,1.02]].map(([a,b])=>new T.Vector2(a*r,b*r*1.25)),20),stoffFarbe(farbe),x,y,z);
 const ring=piece(parent,new T.TorusGeometry(r*.34,r*.075,6,18),stoffFarbe(0x3b342e),x,y+r*1.55,z);ring.rotation.y=x*9
}
// Kopfweide: ein kurzer Stamm bleibt, die Ruten sind geschnitten, sobald der Spieler sie genommen hat.
function weide(site,rinde,laub){
 const stamm=new T.Group(),ruten=site.prop=new T.Group();site.root.add(stamm,ruten);
 // Aus einem Stück: unten breiter Wurzelfuß, oben der knollige Kopf, aus dem jedes Jahr neue Ruten treiben.
 const form=new T.CylinderGeometry(1,1,1,small?12:20,small?10:18).translate(0,.5,0),p=form.attributes.position;
 for(let j=0;j<p.count;j++){
  const y=p.getY(j),a=Math.atan2(p.getX(j),p.getZ(j)),mitte=Math.hypot(p.getX(j),p.getZ(j)),kopf=Math.exp(-(((y-.86)/.14)**2));
  const r=mitte*(.13+.09*Math.exp(-y*9)+.09*kopf)*(1+.09*sin(a*5+y*4)+(.05+.13*kopf)*sin(a*3-y*21)*sin(a*2+y*13));
  p.setXYZ(j,r*sin(a)+.05*sin(y*3),y*.88-.03+.03*kopf*sin(a*4),r*Math.cos(a))
 }
 form.computeVertexNormals();
 piece(stamm,form,bark,0,0,0);
 const rute=new T.CylinderGeometry(.004,.011,1,5).translate(0,.5,0),blatt=new T.SphereGeometry(1,5,4),hoch=V(0,1,0),n=small?16:30;
 for(let j=0;j<n;j++){
  const a=j*2.4,weit=.12+.42*Math.sqrt(j/n),lang=1.05+.35*sin(j*5.1)**2,r=V(weit*sin(a),1,weit*cos(a)).normalize(),fuss=V(-.03+.11*sin(a),.8,.11*cos(a));
  const m=piece(ruten,rute,stoffFarbe(rinde),fuss.x,fuss.y,fuss.z,1,lang,1);m.quaternion.setFromUnitVectors(hoch,r);
  for(let k=0;k<(small?3:6);k++){
   const p=fuss.clone().addScaledVector(r,lang*(.42+.1*k)),b=piece(ruten,blatt,stoffFarbe(laub),p.x+.03*sin(k*2.4+j),p.y,p.z+.03*cos(k*2.4+j),.008,.045,.004);
   b.rotation.set(.7*cos(k*2.4+j),k*2.4+j,-.7*sin(k*2.4+j))
  }
 }
 joinTrim(ruten)
}
// Behauener Eichenbalken, gut zwei Schritte lang, längs auf x. art: glatt, zeichen (Beil mit drei Kerben auf der Seite, Moos) oder morsch (Löcher, Schwämme).
let balkenholz=null;
function balken(site,art){
 const g=site.prop=new T.Group(),lang=2.1,dick=.25,form=new T.BoxGeometry(lang,dick,dick,14,3,3),p=form.attributes.position,uv=form.attributes.uv,rand=art.length;
 site.root.add(g);g.position.y=dick/2-.035;g.rotation.y=site.ziel.dreh||0;
 // Mit dem Beil behauen: Kanten gebrochen, Flächen leicht wellig. Die Maserung läuft der Länge nach.
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ecke=Math.abs(y)>.12&&Math.abs(z)>.12?.9:1,welle=1+.035*sin(x*9+y*20+rand)+.02*sin(x*23+z*31);
  p.setXYZ(i,x+(Math.abs(x)>1?.02*sin(y*30+z*22+rand):0),y*ecke*welle,z*ecke*welle);
  uv.setXY(i,Math.abs(x)>1.049&&Math.abs(y)<.13&&Math.abs(z)<.13?z*2:x*.9,(y+z)*2)
 }
 form.computeVertexNormals();
 balkenholz??=new T.MeshStandardMaterial({map:tex('ph_rough_wood'),normalMap:tex('ph_rough_wood_n',true),roughness:.93});
 const holz=balkenholz.clone();holz.color.set({glatt:0xd9c2a0,zeichen:0xc4b08f,morsch:0x8a7f6c}[art]);
 const stamm=new T.Mesh(form,holz);stamm.castShadow=stamm.receiveShadow=true;g.add(stamm);
 const klein=new T.SphereGeometry(1,8,6),brett=new T.BoxGeometry(1,1,1),dunkel=stoffFarbe(0x1d1610),moos=stoffFarbe(0x3d4722),schwamm=stoffFarbe(0xb59b72);
 if(art==='zeichen'){
  // Stiel, Blatt und drei Kerben, fingertief eingeschnitten und nachgedunkelt.
  const schnitt=(x,y,w,h,dreh=0)=>{const m=piece(g,brett,dunkel,x,y,.127,w,h,.012);m.rotation.z=dreh};
  schnitt(.05,-.005,.24,.014,.12);schnitt(.135,.045,.014,.085,.12);schnitt(.165,.075,.075,.013,-.32);schnitt(.17,.02,.075,.013,.55);schnitt(.2,.05,.013,.075,.12);
  for(const k of [0,1,2])schnitt(-.2+.045*k,0,.013,.09,.06)
 }
 if(art!=='glatt')for(let k=0;k<90;k++){
  // Drei Polster aus vielen kleinen Kissen, zum Rand hin lichter.
  const a=k*2.4,r=Math.sqrt((k%30+1)/30),x=[-.72,.02,.68][k/30|0]+.3*r*sin(a),z=clamp(.12*r*cos(a)+.02,-.115,.118);
  piece(g,klein,moos,x,.119+.004*sin(k*3),z,.02+.022*(1-r)+.008*sin(k*5),.009+.008*(1-r),.017+.016*(1-r))
 }
 if(art==='morsch'){
  for(let k=0;k<9;k++)piece(g,klein,dunkel,-.8+.19*k,.04*sin(k*4),.122,.03+.02*sin(k*3)**2,.018+.012*cos(k*5)**2,.012);
  for(let k=0;k<5;k++)piece(g,klein,schwamm,.35+.09*k,-.03+.05*(k%2),.135,.05,.014,.04)
 }
 joinTrim(g);
 const a=site.root.rotation.y+g.rotation.y;
 site.sperre={x:site.root.position.x,z:site.root.position.z,r:lang/2,breit:lang/2,t:dick/2,s:sin(a),c:cos(a),a,niedrig:true}
}
// Vlies: Kugel mit Locken als echten Buckeln. Zwischen den Locken liegt die Wolle dunkler.
// Der Leib ist fein geteilt, die kleinen Ballen an Kopf und Keulen grob: Ein Tier bleibt so unter 12 000 Dreiecken.
const vlies=(breit,hoehe,n)=>{
 const g=new T.SphereGeometry(1,breit,hoehe),p=g.attributes.position,locken=[],farbe=new Float32Array(p.count*3);
 for(let i=0;i<n;i++){const y=1-2*(i+.5)/n,r=Math.sqrt(1-y*y),a=i*2.39996+.35*sin(i*7.1);locken.push([r*cos(a),y,r*sin(a)])}
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);let d=9;
  for(const l of locken)d=Math.min(d,(x-l[0])**2+(y-l[1])**2+(z-l[2])**2);
  const hoch=1-Math.min(1,d*n/9),q=.93+.1*hoch+.025*sin(x*5+z*3)*sin(y*6),ton=.5+.5*hoch;
  // Rücken flacher und heller, Bauch staubig.
  p.setXYZ(i,x*q,y*q*(y>0?.9:1),z*q);farbe.set([ton*(.93+.07*y),ton*(.9+.1*y),ton*(.84+.12*y)],i*3)
 }
 g.setAttribute('color',new T.BufferAttribute(farbe,3));g.computeVertexNormals();return g
},lockenBild=(()=>{
 // Feine Locken als Bild: hell auf der Kuppe, dunkel dazwischen. Dient als Relief und als Farbe und läuft an den Rändern nahtlos um.
 const c=document.createElement('canvas'),g=c.getContext('2d'),n=256;c.width=c.height=n;g.fillStyle='#8a8a8a';g.fillRect(0,0,n,n);
 for(let i=0;i<420;i++){
  const x=(i*.61803*n)%n,y=(i*.41421*n+9*sin(i))%n,r=11+4*sin(i*3.7);
  for(const i of [-n,0,n])for(const j of [-n,0,n]){
   if(x+i<-r||x+i>n+r||y+j<-r||y+j>n+r)continue;
   const v=g.createRadialGradient(x+i,y+j,0,x+i,y+j,r);v.addColorStop(0,'rgba(255,255,255,1)');v.addColorStop(.6,'rgba(214,214,214,.9)');v.addColorStop(1,'rgba(120,120,120,0)');g.fillStyle=v;g.fillRect(x+i-r,y+j-r,2*r,2*r)
  }
 }
 const b=new T.CanvasTexture(c);b.wrapS=b.wrapT=T.RepeatWrapping;b.repeat.set(2,1);b.anisotropy=4;return b
})(),leibVlies=small?vlies(36,26,130):vlies(58,38,240),ballenVlies=small?vlies(14,10,18):vlies(24,16,34),wolle=new T.MeshStandardMaterial({color:0xd6c8aa,vertexColors:true,roughness:1,map:lockenBild,bumpMap:lockenBild,bumpScale:3}),reineWolle=new T.MeshStandardMaterial({color:0xf6eddb,vertexColors:true,roughness:1,map:lockenBild,bumpMap:lockenBild,bumpScale:3});
// Fügt gleich aufgebaute Netze eines Stoffs zu einem zusammen: ein Zeichenaufruf statt vieler.
function buendle(parent,stoff){
 const teile=parent.children.filter(m=>m.isMesh&&m.material===stoff),g=new T.BufferGeometry(),lage=[],index=[],felder={position:3,normal:3,color:3,uv:2};
 let basis=0;
 for(const m of teile){
  m.updateMatrix();const q=m.geometry.clone().applyMatrix4(m.matrix);lage.push(q);
  for(const n of q.index.array)index.push(basis+n);
  basis+=q.attributes.position.count;parent.remove(m)
 }
 for(const [name,breit] of Object.entries(felder)){
  const alle=new Float32Array(basis*breit);let ab=0;
  for(const q of lage){alle.set(q.attributes[name].array,ab);ab+=q.attributes[name].array.length}
  g.setAttribute(name,new T.BufferAttribute(alle,breit))
 }
 g.setIndex(index);return piece(parent,g,stoff,0,0,0)
}
// Ein Schaf aus Vlies, Beinen und beweglichem Kopf. Blick nach +z, gross in Teilen eines ausgewachsenen Tiers.
function schaf(parent,gross=1,ohr=0xb79c7c,fell=wolle){
 const leib=new T.Group(),kopf=new T.Group(),k=new T.SphereGeometry(1,small?8:12,small?6:8),haut=0x9b8468,horn=0x2c241c;
 const lauf=new T.LatheGeometry([[.021,0],[.024,.03],[.018,.06],[.019,.15],[.029,.19],[.026,.23],[.05,.42]].map(q=>new T.Vector2(...q)),10);
 // Beine und Gesicht zu wenigen Zügen verbinden, das Vlies bleibt ein geteiltes Netz.
 const beine=new T.Group(),gesicht=new T.Group();
 for(const i of [-1,1])for(const j of [-1,1]){piece(beine,lauf,haut,i*.12,.02,j*.27);piece(beine,k,horn,i*.12,.025,j*.27+.01,.028,.03,.04)}
 piece(gesicht,k,haut,0,.13,.24,.072,.085,.12);piece(gesicht,k,haut,0,.09,.33,.047,.052,.09);piece(gesicht,k,0x6e5848,0,.082,.405,.03,.026,.02);
 for(const i of [-1,1]){
  const o=piece(gesicht,k,i>0?ohr:haut,i*.125,.165,.17,.075,.017,.034);o.rotation.set(0,i*.35,-i*.4);
  piece(gesicht,k,0x15110d,i*.06,.155,.29,.012,.015,.015);piece(gesicht,k,horn,i*.014,.085,.42,.006,.004,.006)
 }
 joinTrim(beine);joinTrim(gesicht);leib.add(beine);
 const locke=(ziel,...lage)=>piece(ziel,ballenVlies,fell,...lage);
 piece(leib,leibVlies,fell,0,.61,0,.255,.27,.47);locke(leib,0,.55,-.49,.045,.12,.045);
 for(const i of [-1,1]){locke(leib,i*.13,.52,-.27,.115,.19,.16);locke(leib,i*.13,.52,.26,.1,.17,.13)}
 kopf.position.set(0,.76,.36);
 locke(kopf,0,.01,.02,.125,.155,.19);locke(kopf,0,.2,.16,.07,.045,.075);kopf.add(gesicht);buendle(leib,fell);buendle(kopf,fell);
 const tier=new T.Group();tier.add(leib,kopf);tier.scale.setScalar(gross);parent.add(tier);
 return {tier,kopf}
}
const wollballen=(ziel,...lage)=>piece(ziel,ballenVlies,reineWolle,...lage);
// Hindernisse, die sperreReihenOrte nach dem Boden einträgt, damit Gras und Zufallsfolge des Dorfs gleich bleiben.
const festes=[];
// Utz' Tiere: [x, z, Blick]. Die ersten drei hinken und stehen da, wo reihen.js die Klauen waschen lässt.
let verirrt=null;
const herde=[[-88,71.4,.7],[-84.6,74,2.4],[-89.4,80,-.6],[-86,68.6,1.5],[-82.4,70.8,-1.9],[-84.8,78.4,3.9],[-93.4,73.2,.1]].map(([x,z,a],k)=>{
 const root=new T.Group(),o=schaf(root,.93+.05*(k%3));root.position.set(x,H(x,z),z);root.rotation.y=a;scene.add(root);
 festes.push({x,z,r:.26,t:.5,s:sin(a),c:cos(a),a,niedrig:true});
 return {...o,root,k}
});
// Das Lamm mit schwarzem Ohr und Glöckchen, am breiten Riemen oder am Strick.
function lammTier(parent){
 const o=schaf(parent,.52,0x1d1814,reineWolle),{kopf}=o;
 const ring=(farbe,dick,breit)=>{const m=piece(kopf,new T.TorusGeometry(.14,dick,4,16),stoffFarbe(farbe),0,.0,.03,1,1,breit);m.rotation.x=.5;return m};
 piece(kopf,new T.LatheGeometry([[0,.09],[.03,.085],[.04,.05],[.055,0]].map(q=>new T.Vector2(...q)),12),new T.MeshStandardMaterial({color:0xb08a3c,metalness:.7,roughness:.4,side:T.DoubleSide}),0,-.2,.09);
 return {...o,riemen:ring(0x5a3a22,.02,2),strick:ring(0xb59a66,.015,1)}
}
// Ist es heimgebracht, steht das Lamm bei der Herde und trägt, was der Spieler ihm gelassen hat.
const heimlamm=(()=>{
 const x=-91,z=73.7,a=-.8,prop=new T.Group(),o=lammTier(prop);prop.position.set(x,H(x,z),z);prop.rotation.y=a;prop.visible=false;scene.add(prop);
 return {...o,prop,k:7,sperre:{x,z,r:-9,breit:.15,t:.28,s:sin(a),c:cos(a),a,niedrig:true}}
})();
function stelleHeimlamm(){
 const {weg=[]}=reihenlauf.auftraege.lamm||{},verschwiegen=reihenlauf.schalter.includes('riemen-verschwiegen');
 heimlamm.prop.visible=weg.includes('riemen')||weg.includes('fertig');heimlamm.riemen.visible=verschwiegen;heimlamm.strick.visible=!verschwiegen
}
// Grasen: Kopf unten und kauend, zwischendurch ein Blick auf. Kranke Tiere lassen den Kopf nur hängen.
function belebeHerde(){
 // Aus der Ferne ist ein Tier nur wenige Bildpunkte groß und kostet sonst Zeichenlast samt Schatten.
 const fern=dist(player.x+87,player.z-74),da=fern<95;
 for(const {tier} of [...herde,heimlamm])tier.visible=da;
 verirrt.visible=dist(player.x-77,player.z-25.5)<60;
 if(fern>70)return;
 const heil=reihenlauf.auftraege.klauen?.weg.includes('zurueck');
 for(const {kopf,k} of [...herde,heimlamm]){
  const uhr=still.matches?k*2:t+k*7.3,auf=k<3&&!heil?.45:clamp(sin(uhr*.23)*4-2.6,0,1);
  kopf.rotation.x=1.25*(1-auf)+.03*sin(uhr*5)*(1-auf);kopf.rotation.y=auf*.5*sin(uhr*.4)
 }
}
// Grenzstein aus Sandstein: unten breiter, oben gerundet, verwittert, mit eingehauenem Kreuz.
function grenzstein(site,schief){
 const g=site.prop=new T.Group(),form=new T.BoxGeometry(1,1,1,14,26,10),p=form.attributes.position,farbe=new Float32Array(p.count*3);site.root.add(g);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),h=y+.5;
  // Kanten rund: das Viereck geht zum Teil in einen Kreis über.
  const r=Math.hypot(x,z)||1,e=Math.max(Math.abs(x),Math.abs(z))/r,m=1-.55*(1-e),w=1.12-.22*h;
  const rau=1+.025*sin(h*11+z*9)*sin(x*7+z*8)+.022*sin(h*51+x*31)*sin(z*37),kuppe=h>.5?(h-.5)*2*(x*x*.62+z*z*.4):0;
  p.setXYZ(i,x*m*w*rau*.36,(h-kuppe-.17+.012*sin(x*19)*sin(z*15)*h)*.82,z*m*w*rau*.27);
  const moos=clamp(sin(x*9+h*4)*sin(z*8+h*7)*2-.7,0,1)*(h>.35?1:.4),ton=.6+.4*clamp(h*2-.2,0,1);
  farbe.set([ton*(1-.5*moos),ton*(1-.28*moos),ton*(1-.62*moos)],i*3)
 }
 form.setAttribute('color',new T.BufferAttribute(farbe,3));form.computeVertexNormals();
 const m=new T.Mesh(form,new T.MeshStandardMaterial({color:0xbdb4a0,vertexColors:true,map:tex('ph_sandstone_blocks_04'),normalMap:tex('ph_sandstone_blocks_04_n',true),roughness:.95}));m.castShadow=m.receiveShadow=true;g.add(m);
 for(const r of [0,1]){const kerbe=piece(g,new T.BoxGeometry(r?.018:.12,r?.16:.018,.02),stoffFarbe(0x3d3529),0,.4,.127);kerbe.rotation.x=-.05}
 if(schief){
  g.rotation.set(.16,.5,-.2);
  // Aufgeworfene Erde rings um den Fuß: flache, kantige Schollen.
  const erde=new T.Group(),scholle=new T.SphereGeometry(1,5,3);site.root.add(erde);
  for(let k=0;k<70;k++){
   const a=k*2.4,r=.2+.3*Math.sqrt(k/70),m=piece(erde,scholle,stoffFarbe([0x4a3828,0x55412e,0x3f3022][k%3]),r*sin(a),.012,r*cos(a),.05+.025*sin(k*3),.02+.012*cos(k*5),.045+.02*sin(k*7));m.rotation.set(.4*sin(k),a,.4*cos(k*2))
  }
  joinTrim(erde)
 }
}
// Ein Büschel Wiesenblumen. farbe der Blüten, dolde: flache Schirme statt einzelner Schalen.
function blumen(site,farbe,dolde){
 const g=site.prop=new T.Group(),k=new T.SphereGeometry(1,7,5),stiel=new T.CylinderGeometry(.0035,.005,1,5).translate(0,.5,0),n=small?9:15;site.root.add(g);
 for(let j=0;j<n;j++){
  const a=j*2.4,r=.3*Math.sqrt(j/n),x=r*sin(a),z=r*cos(a),h=(dolde?.46:.38)+.1*sin(j*3);
  piece(g,stiel,stoffFarbe(0x55702f),x,0,z,1,h,1);
  for(let i=0;i<4;i++)piece(g,k,stoffFarbe(0x5f7d36),x+.025*sin(i*2.1+j),h*(.2+.17*i),z+.025*cos(i*2.1+j),.03,.005,.012);
  if(dolde)for(let i=0;i<9;i++){const b=i*2.4,q=.05*Math.sqrt(i/9);piece(g,k,stoffFarbe(farbe),x+q*sin(b),h+.004*sin(i*4),z+q*cos(b),.014,.008,.014)}
  else for(let i=0;i<3;i++){const b=i*2.1+j,q=i?.045:0,y=h-.05*i;for(let e=0;e<5;e++)piece(g,k,stoffFarbe(farbe),x+q*sin(b)+.012*sin(e*1.257),y,z+q*cos(b)+.012*cos(e*1.257),.011,.006,.011)}
 }
 joinTrim(g)
}
const REQUISITEN={
 schafgarbe:site=>blumen(site,0xf1ece0,true),
 hahnenfuss:site=>blumen(site,0xf2c21c,false),
 grenzstein:site=>grenzstein(site,false),
 grenzsteinSchief:site=>grenzstein(site,true),
 scherben(site){
  const g=site.root,k=new T.SphereGeometry(1,10,6),scherbe=new T.BoxGeometry(.13,.02,.09);
  piece(g,k,stoffFarbe(0x3c2e21),0,-.02,0,.26,.05,.22);
  for(let j=0;j<16;j++)piece(g,k,stoffFarbe([0x4a3828,0x5b4632][j%2]),.27*sin(j*2.4),0,.23*cos(j*2.4),.06,.035,.05);
  for(let j=0;j<3;j++){const m=piece(g,scherbe,stoffFarbe(0x9a4a2e),.08*sin(j*2.1),.04+.008*j,.07*cos(j*2.1));m.rotation.set(.1*j,j*1.3,.12)}
 },
 // Ein gefällter Eichenstamm. Die losen Rindenstücke verschwinden, der Stamm bleibt.
 eichenrinde(site){
  const g=site.prop=new T.Group(),stamm=piece(site.root,new T.CylinderGeometry(.2,.23,2.2,18,4),bark,0,.18,0),platte=new T.CylinderGeometry(.245,.245,.34,8,1,true,0,.9);
  stamm.rotation.z=pi/2;site.root.rotation.y=.4;site.root.add(g);
  for(const i of [-1,1]){const m=piece(site.root,new T.CylinderGeometry(i<0?.2:.225,i<0?.2:.225,.01,18),stoffFarbe(0xb08a5a),i*1.1,.18,0);m.rotation.z=pi/2}
  for(let j=0;j<4;j++){const m=piece(g,platte,bark,-.6+.38*j,.2,0);m.rotation.set(-.5+.35*(j%2),0,pi/2);m.material=bark.clone();m.material.side=T.DoubleSide}
  festes.push({x:site.root.position.x,z:site.root.position.z,r:1.1,t:.2,s:sin(.4),c:cos(.4),a:.4,niedrig:true})
 },
 // Zwei Pfosten, zwei Latten, daran hängen geblieben: weiße Wolle.
 wollfang(site){
  const g=site.root,pfosten=new T.CylinderGeometry(.045,.055,1.15,8),a=site.ziel.dreh;
  g.rotation.y=a;
  for(const i of [-1,1])piece(g,pfosten,bark,i*.85,.55,0);
  for(const y of [.45,.85]){const m=piece(g,new T.BoxGeometry(1.95,.09,.035),bark,0,y,.05);m.rotation.z=.03*(y>.5?1:-1)}
  // Drei zerrupfte Flocken an der unteren Latte, aus einzelnen gekräuselten Fasern.
  const faser=new T.TorusGeometry(1,.06,3,8,pi*1.15),flocken=new T.Group();
  for(const [x,y,n] of [[-.26,.44,80],[.04,.45,40],[.3,.44,60]])for(let j=0;j<n;j++){
   const a=j*2.4,q=.042*Math.sqrt(j/n),m=piece(flocken,faser,stoffFarbe([0xe8e0cf,0xd9cfba][j%2]),x+1.5*q*sin(a),y-.03*(j/n)+q*cos(a),.018+.012*sin(j*5),.03+.014*sin(j*3),.03+.02*sin(j*7)**2,.03);
   m.rotation.set(.8*sin(j*1.3),1.1*sin(j*2.9),a)
  }
  joinTrim(flocken);g.add(flocken);
  festes.push({x:site.root.position.x,z:site.root.position.z,r:.95,t:.08,s:sin(a),c:cos(a),a,niedrig:true})
 },
 lamm(site){
  const g=site.prop=new T.Group(),{tier,kopf,strick}=lammTier(g);verirrt=tier;site.root.add(g);g.rotation.y=2.2;kopf.rotation.x=.1;strick.visible=false
 },
 balkenGlatt:site=>balken(site,'glatt'),
 balkenZeichen:site=>balken(site,'zeichen'),
 balkenMorsch:site=>balken(site,'morsch'),
 // Fettfleck und Flusen blauer Wolle auf der Kirchenstufe.
 fussel(site){
  const g=site.prop=new T.Group(),rund=new T.SphereGeometry(1,10,6),faden=new T.TorusGeometry(.03,.0035,4,12,4.4);site.root.add(g);g.position.y=.304;
  piece(g,rund,new T.MeshStandardMaterial({color:0x4d3c26,roughness:.28,transparent:true,opacity:.75}),.1,-.004,0,.14,.007,.09);
  for(let k=0;k<7;k++){const m=piece(g,faden,stoffFarbe([0x2f4a78,0x3c5a8c][k%2]),-.16+.05*k,.008,.07*sin(k*2.3),1,1,1);m.rotation.set(pi/2+.3*sin(k),.2*k,k*1.7)}
 },
 // Kräuterstrauß an der Tür, zwei Lichter auf der Stufe.
 kirchenschmuck(site){
  const g=site.prop=new T.Group(),rund=new T.SphereGeometry(1,7,5),stab=new T.CylinderGeometry(1,1,1,10);site.root.add(g);
  for(let k=0;k<54;k++){
   const a=k*2.4,r=.15*Math.sqrt(k/54),y=1.72-.3*(1-k/80)*((k*7%10)/10)-.05,m=piece(g,rund,stoffFarbe([0x6d7d58,0x8a9a72,0x4f6640][k%3]),r*sin(a),y,-.33+.5*r*cos(a)+.05,.014,.05,.007);m.rotation.set(.5*cos(a),a,-.6*sin(a))
  }
  for(let k=0;k<9;k++)piece(g,rund,stoffFarbe(0x7464a0),.12*sin(k*2.4),1.42+.03*(k%4),-.25+.04*cos(k*2.4),.012,.022,.012);
  piece(g,stab,stoffFarbe(0xb59a5e),0,1.7,-.3,.035,.03,.035);
  for(const i of [-1,1]){
   piece(g,stab,stoffFarbe(0x3b342e),i*.8,.305,.12,.07,.016,.07);piece(g,stab,stoffFarbe(0xe6d9b4),i*.8,.42,.12,.021,.22,.021);
   piece(g,rund,new T.MeshBasicMaterial({color:0xffc765,toneMapped:false}),i*.8,.555,.12,.009,.026,.009).castShadow=false
  }
 },
 weideGlatt:site=>weide(site,0x8f9440,0x6f8a3c),
 weideGrau:site=>weide(site,0x8b8478,0x8c8f62),
 pfundstein(site){const g=site.prop=new T.Group();site.root.add(g);gewicht(g,0,STAND_HOEHE,0,.088);joinTrim(g)}
};

// Alle Orte aller Aufträge, einmal gebaut. Sichtbar und wählbar sind nur die offenen.
const reihenPlaetze=Object.entries(NEBEN).flatMap(([id,{stufen}])=>Object.entries(stufen).flatMap(([stufe,{ziele}])=>ziele.flatMap((ziel,k)=>{
 if(!ziel.ort)return [];
 const site=Object.assign(questSite(ziel.ort,ziel.x,ziel.z,ziel.hoehe,ziel.aktion),{id,stufe,k,ziel});
 if(ziel.richtung)site.root.rotation.y=ziel.richtung;
 REQUISITEN[ziel.ding]?.(site);
 if(ziel.ding?.startsWith('weide'))obstacles.push({x:ziel.x,z:ziel.z,r:.16,t:.16,s:0,c:1,a:0});
 site.tue=()=>{
  const war=site.prop?.visible;
  if(ziel.spielt==='spiel')gans.halte();
  schliesseAb(id,k);if(ziel.fund)hint(ziel.fund,5);
  // Der Stand gilt sofort. Zu sehen ist die Änderung, wenn die Hand ankommt.
  if(site.prop)site.prop.visible=war;
  handle(ziel.handlung,{ding:ziel.greift||Object.keys(ziel.gibt||ziel.nimmt||{})[0],ort:ziel,klang:ziel.klang,beiKontakt(){if(site.prop)site.prop.visible=ziel.danach!=='weg';if(ziel.spielt)gans.spiele(ziel.spielt)}})
 };
 return [site]
})));
// Erst wenn Boden, Gras und Schatten fertig sind: Was auftaucht und verschwindet, darf dort keinen Abdruck hinterlassen.
// Schafe, Grenzsteine und was sonst fest steht. stelleDinge() hält den Platz schon vorher frei.
const reihenFestes=()=>[...festes,heimlamm.sperre];
const sperreReihenOrte=()=>obstacles.push(...reihenFestes(),...reihenPlaetze.flatMap(o=>o.sperre??[]));
// Was nicht zu sehen ist, steht nicht im Weg. Was gerade erst erscheint, sperrt erst, wenn der Spieler nicht mehr darin steht.
// Beim Laden gilt das mit `neu` auch für alles, was am gespeicherten `ort` schon liegt.
function pruefeSperren(ort=player,neu=false){
 for(const {sperre,prop} of [...reihenPlaetze,heimlamm]){
  if(!sperre||!neu&&(sperre.r>0)===prop.visible)continue;
  sperre.r=prop.visible?sperre.breit:-9;
  if(sperre.r>0&&trifftRechteck(sperre,ort.x,ort.z,.3))sperre.r=-9
 }
}
// Lenes Gans hängt am Tuchstand aus market() in welt.js.
const gans=baueGans(new T.Matrix4().makeRotationY(-pi/2).setPosition(-18.75,H(-18.75,-31.6),-31.6));
function stelleReihenOrte(){
 gans.setze(reihenlauf);
 for(const site of reihenPlaetze){
  const {id,stufe,k,ziel}=site,{weg=[],erledigt,frueher}=reihenlauf.auftraege[id]||{};
  const vorbei=weg.includes(stufe)&&(weg.at(-1)===stufe?erledigt.includes(k):!ziel.bleibt||!frueher?.[stufe]||frueher[stufe].includes(k));
  site.done=vorbei;site.offen=!vorbei&&weg.at(-1)===stufe&&gilt(reihenlauf,ziel.wenn);
  if(site.prop)site.prop.visible=ziel.danach==='da'?vorbei:ziel.danach!=='weg'||!vorbei;
  if(!site.offen)site.marker.visible=false
 }
 stelleHeimlamm();pruefeSperren()
}
const reihenOrte=()=>reihenPlaetze.filter(o=>o.offen);
function reihenStation(){
 pruefeSperren();
 let naechste=null;
 for(const site of reihenPlaetze){
  const p=site.root.position,d=dist(p.x-player.x,p.z-player.z);
  // Kleine Dinge sieht aus der Ferne niemand, sie kosten aber je Teil einen Zeichenaufruf. Weiden sind groß und bleiben.
  site.root.visible=d<70||!!site.ziel.ding?.startsWith('weide');
  if(!site.offen)continue;
  site.marker.visible=!direct&&!cleanView&&d<36;
  if(!still.matches){site.marker.position.y=site.y+.06*sin(t*3);site.marker.rotation.y=t*1.7}
  if(!site.marker.visible||d>=3.1)continue;
  // Liegen zwei Orte beieinander, gilt der, den der Spieler ansieht.
  const blick=Math.cos(Math.atan2(p.x-player.x,player.z-p.z)-player.yaw);
  if(blick<.2&&d>.9)continue;
  site.rang=d-2.4*blick;
  if(!naechste||site.rang<naechste.rang)naechste=Object.assign(site,{blick})
 }
 zeigeAngebote();belebeHerde();
 // Steht jemand am selben Fleck und der Spieler sieht ihn genauer an, ist der Mensch gemeint.
 return naechste&&[...villagers,...gaeste].some(({distance,root:{position:p}})=>distance<3.45&&Math.cos(Math.atan2(p.x-player.x,player.z-p.z)-player.yaw)>naechste.blick)?null:naechste
}
// Über Leuten mit einem neuen Auftrag schwebt ein grünes Zeichen, über Zielen des verfolgten ein goldenes, über denen der übrigen offenen ein cremefarbenes.
const zeichen=new Map(),zeichenFarbe={neu:new T.MeshBasicMaterial({color:0x5fc08a,toneMapped:false,fog:false}),ziel:new T.MeshBasicMaterial({color:0xffc448,toneMapped:false,fog:false}),offen:new T.MeshBasicMaterial({color:0xf3e6c4,toneMapped:false,fog:false})},zeichenForm=new T.OctahedronGeometry(.1);
const anbieter=()=>stage<REIHEN_AB?[]:[...new Set(angebote(reihenlauf).flatMap(id=>zieleVon(reihenlauf,id).map(z=>z.ziel.person)))];
const angebotOrte=()=>anbieter().map(i=>sprecher(i).root.position);
function zeigeAngebote(){
 const neu=anbieter(),v=reihenlauf.verfolgt,personen=id=>zieleVon(reihenlauf,id).map(z=>z.ziel.person),ziele=v?personen(v):[],offen=laufende(reihenlauf).flatMap(personen);
 if(v!==null&&stage!==finale)offen.push(questPeople[stage]);
 for(let i=0;i<D.people.length+gaeste.length;i++){
  const art=ziele.includes(i)?'ziel':offen.includes(i)?'offen':neu.includes(i)?'neu':null,o=sprecher(i);
  let m=zeichen.get(i);
  if(!m&&art){m=new T.Mesh(zeichenForm,zeichenFarbe.neu);m.scale.y=1.56;scene.add(m);zeichen.set(i,m)}
  if(!m)continue;
  m.visible=!!art&&!direct&&!film&&!cleanView&&o.distance<40;
  if(!m.visible)continue;
  m.material=zeichenFarbe[art];
  const p=o.root.position;m.position.set(p.x,p.y+2.02*o.root.scale.x+(still.matches?0:.04*sin(t*3+i)),p.z);m.rotation.y=still.matches?0:t*1.7
 }
}
const sichtbareZeichen=()=>[...zeichen].filter(([,m])=>m.visible).map(([person,m])=>({person,art:Object.keys(zeichenFarbe).find(k=>zeichenFarbe[k]===m.material)}));
const zielVon=(id,k,ziel)=>ziel.ort?reihenPlaetze.find(o=>o.id===id&&o.k===k&&o.stufe===stufeVon(reihenlauf,id)):sprecher(ziel.person);
// Alle offenen Aufträge mit ihren Zielen, für Dorfplan und kleine Karte.
function offeneAuftraege(){
 const stelle=o=>o?{name:o.name,x:o.root.position.x,z:o.root.position.z}:null;
 const kette=stage===finale?null:{titel:chapter(stage)[1],aufgabe:questGoal(stage),ziele:(errands[stage]?errands[stage].filter(o=>!o.done):[villagers[questPeople[stage]]]).map(stelle)};
 return planAuftraege(reihenlauf,kette,(id,k,ziel)=>stelle(zielVon(id,k,ziel)),player)
}
// Wechselt den verfolgten Auftrag. null ist die alte Kette, solange sie läuft.
function folgeAuftrag(id){
 if(id===null?stage===finale:!laufende(reihenlauf).includes(id))return false;
 reihenlauf.verfolgt=id;sichern();return true
}
// Das nächste nötige Ziel des verfolgten Auftrags, Mensch oder Ort. null, wenn die alte Kette gilt.
function reihenZiel(){
 const id=reihenlauf.verfolgt;if(!id)return null;
 const alle=zieleVon(reihenlauf,id),noetige=alle.filter(z=>!z.ziel.frei);
 const orte=(noetige.length?noetige:alle).map(({k,ziel})=>zielVon(id,k,ziel));
 const weit=o=>dist(o.root.position.x-player.x,o.root.position.z-player.z);
 return orte.length?orte.reduce((a,b)=>weit(a)<=weit(b)?a:b):null
}
// Im Auftragsbuch: laufende Aufträge oben zum Verfolgen, erledigte unten.
function reihenBuch(log){
 const eintrag=(text,art)=>{const li=document.createElement('li');li.className=art;li.textContent=text;return li};
 const offen=laufende(reihenlauf),oben=[];
 const waehlbar=(text,id)=>{
  const li=document.createElement('li'),b=document.createElement('button');li.className='reihe';
  b.textContent=(reihenlauf.verfolgt===id?'◆  ':'◇  ')+text;b.setAttribute('aria-pressed',reihenlauf.verfolgt===id);
  b.onclick=()=>{folgeAuftrag(id);const ort=$('tagebuch').scrollTop;fuelleBuch();$('tagebuch').scrollTop=ort;$('eintraege').querySelector('[aria-pressed=true]')?.focus()};
  li.append(b);return li
 };
 if(offen.length){
  oben.push(eintrag('Welchem Ziel folgst du?','reihenTitel'));
  if(stage!==finale)oben.push(waehlbar(chapter(stage)[1]+' · '+questGoal(stage),null));
  for(const id of offen)oben.push(waehlbar(NEBEN[id].titel+' · '+aufgabeVon(reihenlauf,id),id))
 }
 log.prepend(...oben);
 for(const {titel,auftraege} of REIHEN){
  const begonnen=auftraege.filter(id=>stufeVon(reihenlauf,id)!==null);
  if(!begonnen.length)continue;
  log.append(eintrag(titel,'reihenTitel'));
  for(const id of begonnen){
   const fertig=stufeVon(reihenlauf,id)==='fertig';
   log.append(eintrag(NEBEN[id].titel+(fertig?' · '+NEBEN[id].lohn:''),'reihenKopf'));
   for(const stufe of reihenlauf.auftraege[id].weg)if(stufe!=='fertig')log.append(eintrag((stufe===stufeVon(reihenlauf,id)?'◆  ':'✓  ')+aufgabeVon(reihenlauf,id,stufe),'reihenStufe'))
  }
 }
}
function reihenSatz(){return Object.keys(reihenlauf.auftraege).length?structuredClone(reihenlauf):null}
function setzeReihen(roh){
 brichRedeAb();rollen=[];reihenlauf=liesLauf(roh);
 for(const o of [...villagers,...gaeste])o.plausch=0;
 gans.halte(false);folgeWeiter();stelleReihenOrte()
}
// Veltins Stand am Friedrichsplatz: Bock und Brett, Waage, Säcke, Kisten und ein Sonnentuch. Feste Zahlen statt rand(), sonst sähe das ganze Dorf anders aus.
function haendlerstand(){
 const {x,z}=GAESTE[1],tuch=new T.PlaneGeometry(3.3,2.5,16,10).rotateX(-pi/2),p=tuch.attributes.position;
 for(let i=0;i<p.count;i++){const u=p.getX(i)/1.65,v=p.getZ(i)/1.25;p.setY(i,-.17*(1-u*u)*(1-v*v)-.3*v+.012*sin(u*19+v*3)*(1-v*v))}
 tuch.computeVertexNormals();
 const sack=new T.LatheGeometry([[0,0],[.2,.01],[.27,.1],[.28,.26],[.24,.43],[.17,.52],[.2,.57],[.22,.6],[.17,.56],[0,.54]].map(a=>new T.Vector2(...a)),18),q=sack.attributes.position;
 for(let i=0;i<q.count;i++){const a=Math.atan2(q.getX(i),q.getZ(i)),y=q.getY(i),f=1+.05*sin(3*a+y*9)+.03*sin(7*a-y*14);q.setXYZ(i,q.getX(i)*f,y,q.getZ(i)*f)}
 sack.computeVertexNormals();
 const ballen=new T.CylinderGeometry(1,1,1,16);
 for(const [g,u,v] of [[tuch,14,10],[sack,9,5],[ballen,3,4]]){const a=g.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*u,a.getY(i)*v)}
 const zweiseitig=new T.MeshStandardMaterial({normalMap:tex('rough_linen_n',true),normalScale:new T.Vector2(.8,.8),roughness:.97,side:T.DoubleSide});
 here(x-.15,H(x,z),z,pi/2,()=>{
  // Über Tisch und Fass hinweg sieht die Kamera im Gespräch.
  block(0,1.17,2.7,.66);obstacles.at(-1).niedrig=true;
  for(const j of [-1,0,1])box(boards,0xb08a5c,0,STAND_HOEHE-.035,1.17+.24*j,2.7,.07,.232,.006*j);
  for(const i of [-1,1])for(const j of [-1,1])beam([i*1.02+.13*j,0,1.17+.27*j],[i*1.02,STAND_HOEHE-.07,1.17+.05*j],.075);
  for(const i of [-1,1])for(const [d,h] of [[-.95,2.62],[1.5,2.22]])pole(wood,beamCol,i*1.55,h/2,d,.045,h);
  for(const [d,h] of [[-.95,2.6],[1.5,2.2]])beam([-1.62,h,d],[1.62,h,d],.06);
  draw(tuch,zweiseitig,0x8a6a45,0,2.46,.28,1,1,1);
  for(const i of [-1,1])block(i*1.55,1.5,.12,.12);
  // Waage mit zwei Schalen.
  pole(metal,iron,-.02,STAND_HOEHE+.24,1.2,.014,.48);box(metal,iron,-.02,STAND_HOEHE+.47,1.2,.56,.018,.022,0,0,.09);pole(metal,iron,-.02,STAND_HOEHE+.012,1.2,.075,.024);
  for(const i of [-1,1]){
   const u=-.02+i*.27,h=STAND_HOEHE+.47+.024*i;
   for(let k=0;k<3;k++)beam([u,h,1.2],[u+.08*sin(k*2.09),h-.31,1.2+.08*cos(k*2.09)],.005,metal,iron,.005);
   pole(metal,0x8a6a3c,u,h-.315,1.2,.095,.014)
  }
  // Der echte Stein. Den hohlen setzt der Auftrag daneben.
  pole(plain,0x5f594e,-.6,STAND_HOEHE+.05,1.17,.062,.1);pole(metal,iron,-.6,STAND_HOEHE+.11,1.17,.02,.03);
  // Ware: Tuchballen, Wachskerzen, Schmalztopf, Schalen und ein Korb Zwiebeln.
  for(const [k,c] of [[0,0x5e2f27],[1,0x34475c],[2,0x6b6a36],[3,0x8a6b45],[4,0x4a2f45]])
   draw(ballen,zweiseitig,c,-1.08+.012*k,STAND_HOEHE+.066+.108*(k>2),1.03+.135*(k%3)+.068*(k>2),.066,.4,.066,pi/2-.02*k,0,pi/2+.03*(k-2));
  for(let k=0;k<15;k++)pole(plain,0xc9b27a,.42+.026*(k%5),STAND_HOEHE+.012+.022*Math.floor(k/5),1.03+.006*(k%3),.0105,.24,pi/2);
  obj('topf',.98,STAND_HOEHE,1.33,.2,.4);
  for(let k=0;k<4;k++)pole(wood,0xb98a57,.68,STAND_HOEHE+.018+.026*k,1.34,.075-.006*k,.024);
  for(const [a,b,s,w,c] of [[-1.15,-.35,1.02,.3,0x9d8a62],[-1.18,.28,.92,1.9,0x8f7c58],[-.72,-.62,.84,.9,0xa89468],[1.22,-.3,1,2.4,0x96835c]]){
   draw(sack,zweiseitig,c,a,0,b,s,s,s,0,w);block(a,b,.5*s,.5*s);
   draw(ballen,plain,[0xc9bfa8,0xb9a988,0x8c6f3a,0xc9bfa8][Math.round(w)%4],a,.555*s,b,.165*s,.02,.165*s)
  }
  obj('kiste',.66,0,-.72,.5,.12);block(.66,-.72,.95,.6);obj('korb',.62,.49,-.7,.24,.6);
  for(let k=0;k<11;k++)draw(round,plain,[0xa8682f,0xb9773a,0x8f5227][k%3],.62+.13*sin(k*2.4)*Math.sqrt(k/11)*1.1,.66+.02*(k%3),-.7+.13*cos(k*2.4)*Math.sqrt(k/11)*1.1,.055,.05,.055);
  obj('fass',1.3,-.018,.42,.72,.4);block(1.3,.42,.52,.52);obstacles.at(-1).niedrig=true
 })
}
// Ist die Reihe zu Ende, lässt sich die Gans am roten Ring jederzeit noch einmal spielen. blick: 1 in der Bildmitte.
function gansAngebot(){
 if(stufeVon(reihenlauf,'gansspiel')!=='fertig'||gans.laeuft())return null;
 const x=-19.24-player.x,z=-31.6-player.z,blick=Math.cos(Math.atan2(x,-z)-player.yaw);
 return x>0&&dist(x,z)<3.1&&blick>.9?{blick,action:'Die Gans spielen',tue:()=>handle('klopfen',{klang:'Fass',beiKontakt(){gans.spiele('spiel')}})}:null
}
export {REIHEN_AB,angebotOrte,blumen,brichRedeAb,folgeAuftrag,folgeWeiter,gans,gansAngebot,gegenueber,gewicht,grenzstein,haendlerstand,heimlamm,lammTier,offeneAuftraege,pruefeSperren,redeVor,redeWeiter,reihenBuch,reihenFestes,reihenOrte,reihenPlaetze,reihenRolle,reihenSatz,reihenStation,reihenZiel,reihenlauf,setzeReihen,sichtbareZeichen,sperreReihenOrte,sprecher,sprichReihe,stimmdatei,waehle,waehleTaste,wollballen,zeilenFuer};
