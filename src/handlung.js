'use strict';
// Was die eigenen Hände kurz tun (Bewegungen: handpose.js): Dinge in der Hand, Spritzer und Krümel, dazu Anklopfen und Steinwurf. Wichtige Namen: handle, reiheHandlung, bewegeHandlung, brichHandlungAb, streue, klopfAngebot, wurfAngebot.
import './auftrag.js';
import {C,H,T,V,cam,clamp,cos,dist,ohneLicht,pi,scene,sin,tau,tex,up,wood} from './welt.js';
import {assets,koerper} from './details.js';
import {leafShape} from './auftrag.js';
import {handstueck} from './tagwerk.js';
import {hide,wool,woolN} from './leben.js';
import {blumen,gewicht,grenzstein,lammTier,wollballen} from './reihenspiel.js';
import {kiesel,waterAt} from './alltag.js';
import {cleanView,direct,hint,player,playing,sitz,stosseKopf} from './spiel.js';
import {ARMLAENGE,AUSRUESTUNG,ausruestungsNetz,baueHand} from './ausruestung.js';
import {HANDLUNGEN,handpose} from './handpose.js';
import {film,still} from './regie.js';
import {vibriere} from './eingabe.js';
import {DINGE} from './gegenstaende.js';
import {tasche} from './inventar.js';
import {klangAn} from './klang.js';
import {trocken} from './luft.js';
// Form eines Dings in der Hand. lage und dreh gelten im Griff: Finger nach vorn (-z), Daumen nach oben (+y), Handfläche nach links (-x).
const DINGFORM={
 bachminze:{form:()=>{
  const strauss=new T.Group(),stoff=new T.MeshLambertMaterial({map:tex('pfl_nessel'),side:T.DoubleSide,alphaTest:.45,color:0xe4f2dc}),bluete=new T.MeshStandardMaterial({color:0xb48ac0,roughness:.9});
  const [,v,f]=PFLANZEN.nessel.at(-1),netz=koerper(v,f);
  for(let i=0;i<3;i++){
   const zweig=new T.Group(),kraut=new T.Mesh(netz,stoff);kraut.scale.setScalar(.25);zweig.add(kraut);
   for(let k=0;k<2;k++){const q=new T.Mesh(leafShape,bluete);q.position.y=.25-.03*k;q.scale.set(.008,.007,.008);zweig.add(q)}
   zweig.rotation.set(.16*(i-1),i*2.1,.13*(i%2?1:-1));strauss.add(zweig)
  }
  return strauss
 },lage:[-.03,-.05,-.05],dreh:[-.35,0,.15]},
 minzkrug:{form:()=>dingAus('krug',.24),lage:[-.085,-.12,-.06],dreh:[0,-1.2,0]},
 brotlaib:{form:()=>{const m=dingAus('brot_laib',1);return m||handstueck(0)},lage:[-.034,0,-.10],dreh:[-1.571,-1.571,0]},
 fladen:{form:()=>{
  const g=new T.Group();
  g.add(new T.Mesh(new T.CylinderGeometry(.075,.07,.022,22),new T.MeshStandardMaterial({color:0xc98d4c,roughness:.85})),new T.Mesh(new T.CylinderGeometry(.062,.066,.012,22),new T.MeshStandardMaterial({color:0x5a1f33,roughness:.42})));
  g.children[1].position.y=.012;return g
 },lage:[-.026,0,-.10],dreh:[0,0,1.571]},
 leinen:{form:()=>handstueck(2),lage:[-.045,0,-.09],dreh:[-1.571,0,1.571]},
 eichenkeil:{form:()=>{
  const g=new T.CylinderGeometry(.5,.5,1,4,1).rotateY(pi/4),p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)*(p.getY(i)>0?1:.25));
  g.computeVertexNormals();g.scale(.055,.15,.055);
  return new T.Mesh(g,new T.MeshStandardMaterial({map:wood.map,color:0xc79a63,roughness:.8}))
 },lage:[-.025,.01,-.085],dreh:[.35,0,0]},
 weidenruten:{form:()=>{
  const bund=new T.Group(),rute=new T.CylinderGeometry(.0022,.0045,.52,6),rinde=new T.MeshStandardMaterial({color:0x8f9440,roughness:.85});
  for(let i=0;i<9;i++){const m=new T.Mesh(rute,rinde),r=.0065*Math.sqrt(i);m.position.set(r*sin(i*2.4),.09,r*cos(i*2.4));m.rotation.set(.05*sin(i*3.1),0,.05*cos(i*2.3));bund.add(m)}
  return bund
 },lage:[.004,-.03,-.055],dreh:[-.35,0,.1]},
 daubenbecher:{form:()=>{
  const g=new T.Group(),holz=new T.MeshStandardMaterial({map:wood.map,color:0xb98a57,roughness:.8,side:T.DoubleSide}),reif=new T.MeshStandardMaterial({color:0x7a6a3c,roughness:.9});
  g.add(new T.Mesh(new T.CylinderGeometry(.036,.042,.1,12,1,true),holz));
  const boden=new T.Mesh(new T.CircleGeometry(.04,12).rotateX(-pi/2),holz);boden.position.y=-.038;g.add(boden);
  for(const [y,r] of [[-.03,.0418],[.03,.0382]]){const m=new T.Mesh(new T.TorusGeometry(r,.0028,6,24).rotateX(pi/2),reif);m.position.y=y;g.add(m)}
  return g
 },lage:[-.03,0,-.05],dreh:[0,0,1.571]},
 mehlprobe:{form:()=>{
  const sack=new T.LatheGeometry([[0,-.045],[.03,-.043],[.041,-.02],[.036,.012],[.014,.032],[.012,.038],[.024,.056],[.02,.058],[0,.045]].map(a=>new T.Vector2(...a)),18);
  return new T.Mesh(sack,new T.MeshStandardMaterial({map:wool,normalMap:woolN,color:0xd8cba8,roughness:.97,side:T.DoubleSide}))
 },lage:[-.024,0,-.05],dreh:[0,0,1.571]},
 kerzen:{form:()=>{
  const g=new T.Group(),wachs=new T.MeshStandardMaterial({color:0xe6d3a0,roughness:.5}),docht=new T.MeshStandardMaterial({color:0x2b241d,roughness:1});
  for(const i of [-1,1]){const k=new T.Mesh(new T.CylinderGeometry(.0105,.012,.24,14),wachs),d=new T.Mesh(new T.CylinderGeometry(.0012,.0012,.014,5),docht);d.position.y=.126;k.add(d);k.position.x=i*.0125;k.rotation.z=-i*.03;g.add(k)}
  return g
 },lage:[.006,.02,-.05],dreh:[-.35,1.2,.1]},
 altartuch:{form:()=>{
  // Zusammengelegt: vier Lagen mit runder Bugkante, quer darüber der rote Streifen.
  const g=new T.Group(),leinen=new T.MeshStandardMaterial({normalMap:tex('rough_linen_n',true),color:0xf0e8d6,roughness:.95}),rot=new T.MeshStandardMaterial({color:0x8e2b26,roughness:.95});
  for(let i=0;i<4;i++){
   const b=.15-.004*i,l=new T.Mesh(new T.CapsuleGeometry(.0052,b,4,10).rotateZ(pi/2).scale(1,1,17),leinen),r=new T.Mesh(new T.BoxGeometry(.018,.0112,.181),rot);
   l.position.y=r.position.y=.0098*i;r.position.x=.045;g.add(l,r)
  }
  return g
 },lage:[-.004,.01,-.06],dreh:[0,0,1.571]},
 kraeuterstrauss:{form:()=>{
  const g=new T.Group(),blatt=new T.SphereGeometry(1,8,6),stiel=new T.CylinderGeometry(.0013,.0018,.15,5),farben=[0x6d7d58,0x8a9a72,0x4f6640].map(c=>new T.MeshStandardMaterial({color:c,roughness:.9})),bluete=new T.MeshStandardMaterial({color:0x7464a0,roughness:.9});
  for(let i=0;i<13;i++){
   const zweig=new T.Group(),halm=new T.Mesh(stiel,farben[2]);halm.position.y=.03;zweig.add(halm);
   for(let k=0;k<12;k++){const b=new T.Mesh(blatt,farben[(i+k)%3]),w=k*2.4;b.scale.set(.0045,.0125,.002);b.position.set(.008*sin(w),.05+.0085*k,.008*cos(w));b.rotation.set(.7*cos(w),w,-.7*sin(w));zweig.add(b)}
   if(i%3===0){const b=new T.Mesh(blatt,bluete);b.scale.set(.004,.011,.004);b.position.y=.162;zweig.add(b)}
   const w=i*2.4,weit=.055*Math.sqrt(i);zweig.rotation.set(weit*2.1*cos(w),w,-weit*2.1*sin(w));g.add(zweig)
  }
  const band=new T.Mesh(new T.TorusGeometry(.0085,.003,6,16).rotateX(pi/2),new T.MeshStandardMaterial({color:0xb59a5e,roughness:1}));band.position.y=.02;g.add(band);return g
 },lage:[.004,0,-.05],dreh:[-.4,0,.1]},
 // Zu lang für das Bild: Hinten liegt der Balken auf der Schulter, die Hand trägt ihn vorn.
 balken:{form:()=>{
  const g=new T.BoxGeometry(.13,.13,1.2,4,4,10),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const z=p.getZ(i),kante=Math.abs(p.getX(i))>.06&&Math.abs(p.getY(i))>.06?.9:1,w=kante*(1+.03*sin(z*9+p.getY(i)*20));p.setX(i,p.getX(i)*w);p.setY(i,p.getY(i)*w)}
  g.computeVertexNormals();return new T.Mesh(g,new T.MeshStandardMaterial({map:wood.map,normalMap:wood.normalMap||null,color:0x9c8263,roughness:.9}))
 },lage:[-.052,.02,.3],dreh:[0,0,0]},
 kreisel:{form:()=>{
  const holz=new T.MeshStandardMaterial({map:wood.map,color:0xb98a57,roughness:.6});
  return new T.Mesh(new T.LatheGeometry([[0,-.036],[.003,-.034],[.008,-.026],[.03,.002],[.031,.01],[.026,.015],[.006,.018],[.0045,.04],[.006,.043],[0,.045]].map(a=>new T.Vector2(...a)),24),holz)
 },lage:[.004,0,-.055],dreh:[.5,0,1.1]},
 riemen:{form:()=>{
  // Aufgerollter Lederstreifen, zwei Finger breit, das Ende steht ab.
  const n=120,p=[],ix=[];
  for(let i=0;i<=n;i++){const q=i/n,w=q*tau*3.4,r=.014+.0052*w/tau+(q>.9?(q-.9)*.28:0);for(const [y,d] of [[-.016,0],[.016,0],[.016,.003],[-.016,.003]])p.push((r+d)*cos(w),y,(r+d)*sin(w))}
  for(let i=0;i<n;i++)for(let k=0;k<4;k++){const a=i*4+k,b=i*4+(k+1)%4;ix.push(a,b,a+4,b,b+4,a+4)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
  return new T.Mesh(g,new T.MeshStandardMaterial({color:0x6b4227,roughness:.62,side:T.DoubleSide}))
 },lage:[.004,0,-.055],dreh:[0,0,1.571]},
 rosenkranz:{form:()=>{
  const g=new T.Group(),perle=new T.SphereGeometry(.0048,12,9),holz=new T.MeshStandardMaterial({color:0x7a4a2b,roughness:.42}),kugeln=new T.InstancedMesh(perle,holz,45),m=new T.Matrix4();
  // Lose auf der Hand liegend: ein eingedrückter Ring, das Kreuz hängt über den Rand.
  for(let i=0;i<40;i++){const w=i/40*tau,r=.034+.007*sin(3*w+.6);kugeln.setMatrixAt(i,m.makeTranslation(r*cos(w),.0025*sin(5*w),r*1.25*sin(w)))}
  for(let i=0;i<5;i++)kugeln.setMatrixAt(40+i,m.makeTranslation(.045+.0098*i,-.0006*i*i,.004*i));
  const kreuz=new T.Group();kreuz.add(new T.Mesh(new T.BoxGeometry(.032,.004,.006),holz),new T.Mesh(new T.BoxGeometry(.006,.004,.02),holz));kreuz.children[1].position.x=-.005;kreuz.position.set(.109,-.013,.02);
  g.add(kugeln,kreuz);return g
 },lage:[.012,-.01,-.055],dreh:[0,0,1.571]},
 schwalbenfeder:{form:()=>{
  // Schmale Fahne zu beiden Seiten des Kiels, leicht gebogen.
  const g=new T.PlaneGeometry(1,1,6,24),p=g.attributes.position,q=g.attributes.uv;
  for(let i=0;i<p.count;i++){const u=q.getX(i)*2-1,v=q.getY(i),b=.0095*Math.sqrt(Math.max(0,sin(pi*Math.min(1,v*.93+.06))))*(u<0?.6:1);p.setXYZ(i,u*b+.012*v*v,-.03+.135*v,-.0025*u*u+.012*v*v)}
  g.computeVertexNormals();
  const feder=new T.Mesh(g,new T.MeshStandardMaterial({color:0x1d2638,roughness:.38,metalness:.15,side:T.DoubleSide})),kiel=new T.Mesh(new T.CylinderGeometry(.0006,.0013,.07,6),new T.MeshStandardMaterial({color:0xd8cfbb,roughness:.5}));
  kiel.position.y=-.045;const s=new T.Group();s.add(feder,kiel);return s
 },lage:[.008,.03,-.06],dreh:[-.5,1.3,.1]},
 gaensefeder:{form:()=>{const f=DINGFORM.schwalbenfeder.form();f.children[0].material.color.set(0xe9e2d0);f.children[0].material.metalness=0;f.scale.setScalar(1.4);return f},lage:[.008,.03,-.06],dreh:[-.5,1.3,.1]},
 gewichtsstein:{form:()=>{const g=new T.Group();gewicht(g,0,-.03,0,.036);return g},lage:[-.018,0,-.055],dreh:[0,0,1.571]},
 kiesel:{form:()=>{const m=new T.Mesh(kiesel[0],new T.MeshStandardMaterial({color:0x8d8674,roughness:.9}));m.scale.setScalar(.023);return m},lage:[-.03,-.008,-.062],dreh:[0,0,0]},
 // Das Lamm liegt quer über Hand und Arm, die Beine angezogen.
 lamm:{form:()=>{const g=new T.Group(),{tier,strick}=lammTier(g),beine=tier.children[0].children[0];strick.visible=false;tier.rotation.y=-1.36;beine.scale.y=.4;beine.position.y=.25;g.scale.setScalar(.6);return g},lage:[.11,-.004,-.06],dreh:[0,0,1.42]},
 floete:{form:()=>{
  const g=new T.Group(),holz=new T.MeshStandardMaterial({map:wood.map,color:0xc9a06a,roughness:.6}),dunkel=new T.MeshStandardMaterial({color:0x23180f,roughness:1});
  g.add(new T.Mesh(new T.LatheGeometry([[0,-.15],[.008,-.15],[.0095,-.145],[.0085,-.13],[.0085,.11],[.01,.115],[.01,.125],[.0085,.13],[.007,.15],[0,.15]].map(a=>new T.Vector2(...a)),14),holz));
  for(const y of [-.09,-.065,-.04,-.015,.01,.09]){const l=new T.Mesh(new T.CylinderGeometry(.0028,.0028,.001,9).rotateZ(pi/2),dunkel);l.position.set(-.0085,y,0);g.add(l)}
  return g
 },lage:[.004,.02,-.055],dreh:[-.4,0,.2]},
 hirschriemen:{form:()=>{const m=DINGFORM.riemen.form();m.material.color.set(0xa8794a);m.scale.set(1,1.5,1);return m},lage:[.004,0,-.055],dreh:[0,0,1.571]},
 schafgarbe:{form:()=>blumenstrauss(0xf1ece0,true),lage:[0,-.06,-.05],dreh:[-.35,0,.1]},
 hahnenfuss:{form:()=>blumenstrauss(0xf2c21c,false),lage:[0,-.06,-.05],dreh:[-.35,0,.1]},
 eichenrinde:{form:()=>rinde(),lage:[-.004,0,-.06],dreh:[-.3,0,.2]},
 kraut:{form:()=>{const g=blumenstrauss(0xf1ece0,true),r=rinde();r.position.set(.03,.05,.02);r.rotation.z=-.15;g.add(r);return g},lage:[0,-.06,-.05],dreh:[-.35,0,.1]},
 sud:{form:()=>{
  // Bauchiger Topf aus grauer Irdenware, randvoll mit braunem Sud.
  const g=new T.Group(),topf=new T.Mesh(new T.LatheGeometry([[0,-.075],[.045,-.075],[.068,-.045],[.075,-.01],[.066,.03],[.055,.048],[.062,.062],[.057,.064],[.049,.048],[.049,.03]].map(a=>new T.Vector2(...a)),28),new T.MeshStandardMaterial({color:0x8d7a66,roughness:.75,side:T.DoubleSide}));
  const sud=new T.Mesh(new T.CircleGeometry(.05,24).rotateX(-pi/2),new T.MeshStandardMaterial({color:0x3f2a14,roughness:.12}));sud.position.y=.04;
  const henkel=new T.Mesh(new T.TorusGeometry(.028,.007,8,16,pi).rotateZ(-pi/2),topf.material);henkel.position.set(.066,.012,0);g.add(topf,sud,henkel);return g
 },lage:[-.085,.01,-.06],dreh:[0,0,0]},
 wolle:{form:()=>{
  const g=new T.Group(),sack=DINGFORM.mehlprobe.form(),flocke=wollflocke();sack.scale.setScalar(1.25);flocke.position.y=.076;flocke.scale.setScalar(.75);g.add(sack,flocke);return g
 },lage:[-.03,0,-.055],dreh:[0,0,1.571]},
 wollflocke:{form:()=>wollflocke(),lage:[-.012,.01,-.06],dreh:[0,0,0]},
 // Zu schwer für eine Hand: Sie fasst die obere Kante, die andere hält unter dem Bildrand dagegen.
 grenzstein:{form:()=>{const o={root:new T.Group()};grenzstein(o,false);o.root.scale.setScalar(.5);return o.root},lage:[.075,-.18,-.1],dreh:[0,.25,.65]},
 heller:{form:()=>{
  const g=new T.Group(),silber=new T.MeshStandardMaterial({color:0xaaa498,metalness:.75,roughness:.42}),muenze=new T.CylinderGeometry(.0095,.0095,.0012,20);
  for(const [x,y,z,w] of [[0,0,0,0],[.013,.0016,.006,.12],[-.01,.0016,.013,-.1],[.004,.003,.017,.08],[-.012,.0018,-.009,.1]]){const m=new T.Mesh(muenze,silber);m.position.set(x,y,z);m.rotation.set(w,0,w);g.add(m)}
  return g
 },lage:[.004,-.004,-.03],dreh:[0,0,1.571]},
 kohle:{form:()=>new T.Mesh(new T.CylinderGeometry(.005,.004,.12,7),new T.MeshStandardMaterial({color:0x211d19,roughness:.95})),lage:[-.03,.02,-.09],dreh:[-1.25,0,.25]}
};
// Die Wiesenblumen aus der Questreihe als Strauß: unten in der Faust eng, oben locker.
function blumenstrauss(farbe,dolde){
 const o={root:new T.Group()};blumen(o,farbe,dolde);
 o.root.traverse(m=>{
  const p=m.geometry?.attributes.position;if(!p)return;
  for(let i=0;i<p.count;i++){const h=p.getY(i),weit=.05+.62*Math.max(0,h-.1);p.setXYZ(i,p.getX(i)*weit,h*.42,p.getZ(i)*weit)}
  m.geometry.computeVertexNormals()
 });
 return o.root
}
// Zwei gewölbte Streifen Eichenrinde, außen rissig, innen hell.
function rinde(){
 const g=new T.Group(),aussen=new T.MeshStandardMaterial({map:tex('bark_brown_02'),color:0xe6d6bc,roughness:.95}),innen=new T.MeshStandardMaterial({color:0xb98456,roughness:.8,side:T.BackSide});
 for(const i of [0,1]){const f=new T.CylinderGeometry(.03,.024,.2-.04*i,10,3,true,-.7,1.4);for(const stoff of [aussen,innen]){const m=new T.Mesh(f,stoff);m.position.set(.012*i,.03*i,-.03-.006*i);m.rotation.z=.12*i;g.add(m)}}
 return g
}
// Lockere Schurwolle, dasselbe Vlies wie an der Herde.
function wollflocke(){
 const g=new T.Group();
 for(const [x,y,z,a,m] of [[0,0,0,0,1],[.018,.005,.014,1.3,.75],[-.017,-.003,.012,2.6,.7],[.004,.007,-.02,4,.65]])wollballen(g,x,y,z,.027*m,.017*m,.031*m).rotation.set(.3*a,a,.2*a);
 return g
}
// Ein Gegenstand aus assets als einzelnes Netz, in Metern oder mit Maßstab.
function dingAus(name,mass){
 if(!assets[name])return null;
 const g=new T.Group();for(const [form,stoff] of assets[name]){const m=new T.Mesh(form,stoff);m.scale.setScalar(mass);g.add(m)}
 return g
}
// buehne: Gruppe an der Kamera mit Hand und Schuh. handlung: was gerade läuft. handlungsReihe: was nach dem Gespräch folgt.
// Die Bühne ist um das Auge verkleinert. Im Bild ändert das nichts, aber die Hand steckt nicht in der Tür, an die sie klopft.
const BUEHNENMASS=.33;
let buehne=null,handlung=null,steinflug=null,tuerantwort=null;
const handlungsReihe=[],krumen=[],tueren=[];
function baueSchuh(){
 const g=new T.Group(),leder=trocken(new T.MeshStandardMaterial({map:hide.map||hide,color:0x8a6647,roughness:.82}));
 // Bundschuh: über dem Spann hoch, zur Spitze flach, die Sohle eben.
 const form=new T.SphereGeometry(1,28,18),p=form.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),vorn=clamp((1-z)/2,0,1);
  p.setXYZ(i,x*(.046+.008*sin(vorn*pi)),Math.max(y,-.55)*(.062-.026*vorn),z*.135)
 }
 form.computeVertexNormals();
 const bein=new T.Mesh(new T.CylinderGeometry(.068,.046,.62,20).translate(0,.31,0),trocken(new T.MeshStandardMaterial({map:wool,normalMap:woolN,color:0x8c7c63,roughness:.98})));
 bein.position.set(0,.02,.085);bein.rotation.x=1.12;
 g.add(new T.Mesh(form,leder),bein);return g
}
function baueHandlungen(){
 const gruppe=new T.Group(),hand=baueHand(1),schuh=baueSchuh(),dinge={};
 for(const [id,{form,lage,dreh}] of Object.entries(DINGFORM)){
  const halter=dinge[id]=new T.Group(),netz=form();
  halter.add(netz);halter.position.set(...lage);halter.rotation.set(...dreh);hand.griff.add(halter)
 }
 const strahl=new T.Mesh(new T.CylinderGeometry(.0045,.0028,1,8).translate(0,-.5,0),new T.MeshStandardMaterial({color:0xc3dcd6,roughness:.08,transparent:true,opacity:.5}));
 const splitter=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshLambertMaterial({side:T.DoubleSide}),48);splitter.count=0;splitter.setColorAt(0,C(0xffffff));
 const ringe=[0,1,2].map(()=>{const m=new T.Mesh(new T.RingGeometry(.86,1,40).rotateX(-pi/2),ohneLicht(new T.MeshBasicMaterial({color:0xdce8e2,transparent:true,opacity:0,depthWrite:false})));m.visible=false;scene.add(m);return m});
 const stein=DINGFORM.kiesel.form();stein.visible=false;
 gruppe.name='handlung';gruppe.scale.setScalar(BUEHNENMASS);hand.wurzel.visible=true;
 gruppe.add(hand.wurzel,schuh,strahl);scene.add(gruppe,splitter,stein);
 gruppe.traverse(o=>{o.frustumCulled=false;if(o.isMesh)o.receiveShadow=true});splitter.frustumCulled=false;
 // Vor dem ersten Griff zeichnet das Spiel alles einmal unter der Kamera, damit die Stoffe übersetzt sind und nichts stockt.
 buehne={gruppe,hand,schuh,dinge,strahl,splitter,ringe,ringzeit:9,stein,vorlauf:3}
}
// Beginnt eine Handlung. ding ist eine Kennung aus DINGFORM oder AUSRUESTUNG. beiKontakt ändert die sichtbare Welt, wenn die Hand ankommt:
// Was der Spielstand braucht, muss vorher geschehen sein. ort ist die Stelle in der Welt, von der der Klang kommt, klang ersetzt den üblichen, ziel ist das Gefäß, in das der Krug gießt.
function handle(art,{ding=null,ort=null,klang=HANDLUNGEN[art].klang,beiKontakt=null,ziel=null}={}){
 brichHandlungAb();
 if(!buehne){beiKontakt?.();return}
 if(ding&&!buehne.dinge[ding]&&AUSRUESTUNG?.netze[ding]){
  const netz=buehne.dinge[ding]=ausruestungsNetz(ding);
  netz.rotation.set(-.5,pi,.4);netz.traverse(o=>{o.frustumCulled=false});buehne.hand.griff.add(netz)
 }
 handlung={art,zeit:0,ding,ort,klang,beiKontakt,ziel,schlag:0}
}
// Für Gesprächsenden: Die Hand kommt erst ins Bild, wenn die Gesprächskamera zurück ist.
function reiheHandlung(art,was){handlungsReihe.push([art,was])}
// Beendet, was läuft. Die Welt bekommt ihren Zustand, die Hand ist sofort leer.
function brichHandlungAb(){
 handlungsReihe.length=0;tuerantwort=null;
 const alt=handlung;handlung=null;
 if(alt&&!alt.schlag)alt.beiKontakt?.();
 if(steinflug){steinflug=null;buehne.stein.visible=false}
 if(buehne)buehne.gruppe.visible=false
}
// bisKontakt: Nach dem Griff gilt die Handlung schon als vorbei.
const handlungLaeuft=bisKontakt=>!!handlung&&!film&&!cleanView&&!(bisKontakt&&handlung.schlag);
const STREU={blatt:{farben:[0x6f8f45,0x86a657,0x56752f],mass:[.012,.028],zahl:9,tempo:.55,fall:1.6},tropfen:{farben:[0xcfe3e0,0xb2d0cf,0xe9f4f0],mass:[.005,.011],zahl:14,tempo:1.25,fall:8},staub:{farben:[0xb3a184,0x9b8a6e],mass:[.006,.016],zahl:10,tempo:.5,fall:.9}};
function streue(was,{x,y,z},mal=1){
 const s=STREU[was],r=()=>Math.random();
 for(let i=0;i<s.zahl*mal;i++){
  if(krumen.length>=48)krumen.shift();
  const w=r()*tau,q=s.tempo*(.3+.7*r());
  krumen.push({x,y,z,vx:q*cos(w)*.6,vy:q*(.5+.8*r()),vz:q*sin(w)*.6,mass:s.mass[0]+(s.mass[1]-s.mass[0])*r(),farbe:C(s.farben[Math.floor(r()*s.farben.length)]),dreh:r()*tau,eile:(r()-.5)*9,fall:s.fall,rest:.5+.7*r()})
 }
}
function trifftHand(h){
 const d=HANDLUNGEN[h.art];
 if(!h.schlag++)h.beiKontakt?.();
 if(h.klang)klangAn(h.klang,h.ort?{x:h.ort.x,z:h.ort.z,fassung:h.ort.fassung}:undefined);
 if(d.ruck)vibriere(d.ruck);
 stosseKopf(...d.kopf);
 if(d.streut&&!still.matches){
  const p=(d.fuss?buehne.schuh:buehne.hand.griff).getWorldPosition(V()).sub(cam.position).divideScalar(BUEHNENMASS).add(cam.position);
  streue(d.streut,p.add(V(-.05,.02,-.1).applyQuaternion(cam.quaternion)),d.schlaege?.4:1)
 }
}
function legeHand(){
 const {art,zeit,ding,schlag,ziel}=handlung,d=HANDLUNGEN[art],b=buehne,hoehe=Math.tan(cam.fov*pi/360),mal=hoehe/.637;
 // Bei verringerter Bewegung steht die Hand in ihrer Haltung, statt zu fliegen.
 const uhr=still.matches?d.kontakt+.02:zeit,{ort:[x,y,z],dreh,griff}=handpose(art,uhr);
 const teil=d.fuss?b.schuh:b.hand.wurzel;
 b.schuh.visible=!!d.fuss;b.hand.wurzel.visible=!d.fuss;
 // Am Handy im Hochformat rückt die Hand nach innen und so weit hinunter, wie das Bild höher ist.
 teil.position.set(Math.min(x,hoehe*cam.aspect*-z*.62),y*(d.fuss?1:mal),z);
 for(const id in b.dinge)b.dinge[id].visible=id===ding&&(d.ding==='hält'||d.ding==='nimmt'&&schlag>0||d.ding==='gibt'&&!schlag);
 b.strahl.visible=false;
 if(d.fuss){teil.rotation.set(...dreh);return}
 const h=b.hand;
 h.griff.rotation.set(dreh[0],dreh[1],dreh[2],'YXZ');
 h.griff.children[0].children[0].morphTargetInfluences[1]=griff;
 h.stoff.color.set(DINGE[tasche.an.leib]?.aermel??0xcabfa4).multiplyScalar(1.7);
 h.griff.updateMatrixWorld(true);
 h.arm.position.copy(h.wurzel.worldToLocal(h.gelenk.getWorldPosition(V())));
 // Der Unterarm folgt der Hand halb: Er kommt immer von unten rechts, knickt am Handgelenk aber nie scharf ab.
 const hand=V(0,0,1).applyEuler(h.griff.rotation);
 h.arm.quaternion.setFromUnitVectors(up,hand.multiplyScalar(.5).add(V(.3,-.72,.42)).normalize());h.arm.scale.y=1;
 if(art==='ausschenken'){
  const muendung=b.gruppe.worldToLocal(b.dinge.minzkrug.localToWorld(V(-.02,.235,.045)));let laenge=.19;
  if(ziel){
   // Der Krug rückt über den Becher: Dessen Rand, auf die Tiefe der Hand gerechnet, ist das Ende des Strahls. Wandert er aus dem Blick, kehrt die Hand in ihre übliche Haltung zurück.
   const rand=b.gruppe.worldToLocal(ziel.localToWorld(V(0,.1,0))),anteil=clamp(uhr/.45,0,1)*clamp((1.45-uhr)/.4,0,1)*clamp((-rand.z/rand.length()-.3)/.3,0,1),nah=anteil*anteil*(3-2*anteil);
   if(nah)rand.multiplyScalar(muendung.z/rand.z);
   const rueck=V(clamp(rand.x-muendung.x,-.3,.15)*nah,clamp(rand.y+.11-muendung.y,-.15,.2)*nah,0);
   h.wurzel.position.add(rueck);muendung.add(rueck);if(nah)laenge=clamp(muendung.y-rand.y,.05,.25);
   // Der gestreckte Arm bleibt am Ellbogen unter dem Bildrand, so hoch die Hand auch kommt.
   const arm=V(.46,-.62*mal,-.34).sub(h.wurzel.position).sub(h.arm.position),lang=arm.length();
   h.arm.quaternion.slerp(new T.Quaternion().setFromUnitVectors(up,arm.normalize()),nah);h.arm.scale.y=1+(Math.max(1,lang/ARMLAENGE)-1)*nah
  }
  b.strahl.visible=zeit>.5&&zeit<1.02&&!still.matches;b.strahl.position.copy(muendung);b.strahl.quaternion.copy(cam.quaternion).invert();
  b.strahl.scale.set(1,laenge*clamp((zeit-.5)*8,0,1),1)
 }
}
// Je Bild nach der Kamera.
function bewegeHandlung(dt){
 const b=buehne;if(!b)return;
 if(!handlung&&handlungsReihe.length&&!film&&!direct){const [art,was]=handlungsReihe.shift(),rest=handlungsReihe.splice(0);handle(art,was);handlungsReihe.push(...rest)}
 b.gruppe.position.copy(cam.position);b.gruppe.quaternion.copy(cam.quaternion);
 if(handlung){
  const h=handlung,d=HANDLUNGEN[h.art],zeiten=d.schlaege||[d.kontakt];
  h.zeit+=dt;legeHand();b.gruppe.updateMatrixWorld(true);
  while(handlung===h&&h.schlag<zeiten.length&&(still.matches?h.schlag?h.zeit>=zeiten[h.schlag]:true:h.zeit>=zeiten[h.schlag]))trifftHand(h);
  // Im selben Bild, in dem das Ding aus der Welt verschwindet, liegt es in der Hand.
  if(handlung===h&&h.schlag)legeHand();
  if(handlung===h&&h.zeit>=(still.matches?Math.max(d.kontakt+.35,...zeiten):d.dauer))handlung=null
 }
 b.gruppe.visible=handlungLaeuft();
 if(tuerantwort&&(tuerantwort.rest-=dt)<=0){
  const {tuer,text}=tuerantwort;tuerantwort=null;
  klangAn('Antwort',{x:tuer.x,z:tuer.z});hint(text,3)
 }
 if(steinflug){
  const f=steinflug,q=f.zeit+=dt/f.dauer;
  b.stein.visible=q<1;b.stein.position.lerpVectors(f.von,f.nach,Math.min(q,1));b.stein.position.y+=f.bogen*4*q*(1-q);b.stein.rotation.set(q*9,q*5,0);
  if(q>=1){steinflug=null;streue('tropfen',f.nach,1.6);b.ringzeit=0;for(const r of b.ringe)r.position.copy(f.nach);klangAn('Steinwasser',{x:f.nach.x,z:f.nach.z})}
 }
 b.ringzeit+=dt;
 b.ringe.forEach((r,i)=>{const q=(b.ringzeit-i*.22)/1.5;r.visible=q>0&&q<1;r.scale.setScalar(.06+.62*q);r.material.opacity=.5*(1-q)**1.5});
 const m=new T.Matrix4(),lage=new T.Quaternion(),achse=V(0,0,1);
 for(let i=krumen.length-1;i>=0;i--){
  const k=krumen[i];k.rest-=dt;k.vy-=k.fall*dt;k.x+=k.vx*dt;k.y+=k.vy*dt;k.z+=k.vz*dt;k.dreh+=k.eile*dt;
  if(k.rest<=0||k.y<H(k.x,k.z))krumen.splice(i,1)
 }
 krumen.forEach((k,i)=>{
  lage.setFromAxisAngle(achse,k.dreh).premultiply(cam.quaternion);const g=k.mass*Math.min(1,k.rest*5);
  b.splitter.setMatrixAt(i,m.compose(V(k.x,k.y,k.z),lage,V(g,g*.72,g)));b.splitter.setColorAt(i,k.farbe)
 });
 b.splitter.count=krumen.length;b.splitter.instanceMatrix.needsUpdate=true;b.splitter.instanceColor.needsUpdate=true
}
// Solange das Titelbild steht: ein paar Bilder lang alles unterhalb der Kamera mitzeichnen.
function waermeHandlungenVor(){
 const b=buehne;if(!b||!b.vorlauf)return;
 const an=--b.vorlauf>0;
 b.gruppe.position.copy(cam.position).y-=4;b.gruppe.visible=b.stein.visible=an;b.stein.position.copy(b.gruppe.position);
 for(const id in b.dinge)b.dinge[id].visible=an
}
// --- Anklopfen und Steine werfen ---------------------------------------------------------------
const haendeFrei=()=>!direct&&!film&&!cleanView&&!sitz;
// Was nach dem Klopfen zu hören ist. Niemand spricht, deshalb braucht es keine Stimme.
const TUERANTWORT=['Niemand öffnet.','Drinnen rückt ein Schemel. Es bleibt zu.','Hinter der Tür ist es still.','Drinnen knarrt eine Diele. Niemand kommt.'];
function klopfAngebot(){
 if(!haendeFrei()||tuerantwort)return null;
 let beste=null,naechste=1.35;
 for(const o of tueren){
  const dx=o.x-player.x,dz=o.z-player.z,d=dist(dx,dz);
  if(d>=naechste||Math.abs(o.y-H(player.x,player.z))>.6||sin(player.yaw)*o.nx-cos(player.yaw)*o.nz>-.75||(dx*sin(player.yaw)-dz*cos(player.yaw))/Math.max(d,.01)<.6)continue;
  naechste=d;beste=o
 }
 return beste&&{action:'Anklopfen',tue(){
  handle('klopfen',{ort:beste});
  tuerantwort={tuer:beste,text:TUERANTWORT[(Math.floor(Math.abs(beste.x*7+beste.z*3))+(beste.mal=(beste.mal||0)+1))%4],rest:1.7}
 }}
}
// Das nächste Angebot wartet, bis die Ringe verlaufen sind: Der Hinweis läge sonst darüber.
function wurfAngebot(){
 if(!haendeFrei()||steinflug||buehne.ringzeit<1.6||player.x>-80||player.pitch>.3||waterAt(player.x,player.z)[2]>8)return null;
 // Die erste Stelle in Blickrichtung, an der Wasser ist.
 for(let d=1.4;d<9;d+=.4){
  const x=player.x+sin(player.yaw)*d,z=player.z-cos(player.yaw)*d,[a,b,weit]=waterAt(x,z);
  if(weit<.5)return {action:'Stein werfen',tue(){
   const nach=V(a,H(a,b)+.07,b);
   handle('werfen',{ding:'kiesel',beiKontakt(){
    const von=V(.12,-.02,-.75).applyQuaternion(cam.quaternion).add(cam.position),weg=von.distanceTo(nach);
    if(playing)steinflug={von,nach,zeit:0,dauer:.28+weg*.075,bogen:.12+weg*.07}
   }})
  }}
 }
 return null
}
export {baueHandlungen,bewegeHandlung,brichHandlungAb,buehne,handle,handlung,handlungLaeuft,handlungsReihe,klopfAngebot,reiheHandlung,tuerantwort,tueren,waermeHandlungenVor,wurfAngebot};
