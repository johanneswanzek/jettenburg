'use strict';
// Was die eigenen Hände kurz tun: Bewegungen als Schlüsselbilder (Daten und reine Rechnung, auch im Unit-Test geladen), Dinge in der Hand, Spritzer und Krümel, dazu Anklopfen und Steinwurf. Wichtige Namen: HANDLUNGEN, handpose, handle, reiheHandlung, bewegeHandlung, brichHandlungAb, streue, klopfAngebot, wurfAngebot.
// Lage der Faust vor dem Auge in Metern: rechts, oben, vorn (negativ). dreh: Heben, Wenden, Rollen in Bogenmaß. Ohne Drehung zeigen die Finger
// nach vorn und der Daumen nach oben, rollen um +1.57 legt die Handfläche nach unten, um -1.57 nach oben. griff: 0 offene Hand, 1 Faust.
// kontakt ist der Augenblick, in dem die Hand das Ding berührt: Dann ändert sich die Welt, dann klingt es.
// ding: 'nimmt' erscheint beim Kontakt, 'gibt' verschwindet beim Kontakt, 'hält' ist die ganze Zeit zu sehen.
// streut: Was beim Kontakt fliegt. kopf: Stoß auf die Kamera beim Kontakt als [hoch, nicken]. klang und ruck gehören ebenfalls zum Kontakt.
// UNTEN liegt knapp unter dem Bildrand, damit die Hand im nächsten Bild zu sehen ist. Mit einem Ding in der Hand beginnt sie tiefer.
const UNTEN=[.21,-.37,-.47],TIEFER=[.23,-.55,-.44];
const HANDLUNGEN={
 pfluecken:{dauer:1.15,streut:'blatt',kontakt:.34,ding:'nimmt',klang:'Rute',ruck:14,kopf:[-.10,-.10],bilder:[
  [0,UNTEN,[-.2,0,.5],.1],[.14,[.17,-.27,-.58],[-.4,.25,.9],.05],[.34,[.09,-.25,-.68],[-.55,.3,.75],.55],[.44,[.09,-.23,-.67],[-.45,.3,.6],.8],
  [.66,[.13,-.17,-.50],[.2,.25,.2],.8],[.86,[.15,-.18,-.47],[.25,.2,.15],.8],[1.15,TIEFER,[-.1,0,.3],.8]]},
 aufnehmen:{dauer:1.05,kontakt:.34,ding:'nimmt',klang:'Aufheben',ruck:14,kopf:[-.12,-.12],bilder:[
  [0,UNTEN,[-.2,0,.8],.1],[.14,[.16,-.28,-.57],[-.5,.2,1.3],.08],[.34,[.08,-.27,-.66],[-.5,.2,1.35],.6],[.6,[.13,-.18,-.48],[.1,.2,-.6],.7],[.78,[.14,-.19,-.46],[.1,.2,-.7],.7],[1.05,UNTEN,[0,0,-.4],.7]]},
 schoepfen:{dauer:1.75,streut:'tropfen',kontakt:.55,ding:'hält',klang:'Eimer',ruck:22,kopf:[-.13,-.12],bilder:[
  [0,TIEFER,[0,0,0],.9],[.2,[.14,-.18,-.56],[-.15,.1,.1],.9],[.55,[.06,-.27,-.70],[-.62,.1,.25],.9],[.78,[.06,-.26,-.68],[-.4,.1,.1],.9],
  [1.12,[.14,-.17,-.52],[.05,.1,0],.9],[1.4,[.15,-.18,-.50],[.05,.1,0],.9],[1.75,TIEFER,[0,0,0],.9]]},
 ausschenken:{dauer:1.7,streut:'tropfen',kontakt:.62,ding:'hält',klang:'Ablegen',ruck:14,kopf:[-.04,-.04],bilder:[
  [0,TIEFER,[0,0,0],.9],[.22,[.20,-.12,-.55],[0,.1,.05],.9],[.5,[.16,-.10,-.58],[-.2,.15,1.05],.9],[.95,[.15,-.09,-.58],[-.2,.15,1.25],.9],
  [1.2,[.19,-.13,-.54],[0,.1,.05],.9],[1.7,TIEFER,[0,0,0],.9]]},
 geben:{dauer:1.0,kontakt:.46,ding:'gibt',klang:'Ablegen',ruck:12,kopf:[-.03,-.03],bilder:[
  [0,TIEFER,[0,0,-1.3],.35],[.2,[.13,-.20,-.52],[.1,.2,-1.45],.35],[.46,[.05,-.17,-.70],[.12,.2,-1.5],.3],[.6,[.05,-.18,-.69],[.1,.2,-1.45],.06],[1,UNTEN,[0,0,-1],.1]]},
 nehmen:{dauer:1.15,kontakt:.34,ding:'nimmt',klang:'Aufheben',ruck:12,kopf:[-.03,-.03],bilder:[
  [0,UNTEN,[0,0,-1.3],.05],[.16,[.12,-.21,-.58],[.1,.2,-1.45],.05],[.34,[.06,-.18,-.68],[.1,.2,-1.5],.2],[.46,[.07,-.20,-.66],[.1,.2,-1.5],.4],
  [.74,[.12,-.18,-.47],[.15,.2,-1.35],.4],[.88,[.13,-.19,-.46],[.15,.2,-1.3],.4],[1.15,TIEFER,[0,0,-1],.4]]},
 gruessen:{dauer:.8,kontakt:.12,klang:'Ja',ruck:8,kopf:[-.05,-.09],bilder:[
  [0,UNTEN,[.9,0,.3],.15],[.2,[.27,-.10,-.52],[1.35,.15,1.45],.06],[.34,[.25,-.07,-.52],[1.4,.15,1.25],.04],[.46,[.28,-.08,-.52],[1.35,.15,1.6],.06],[.8,UNTEN,[.6,0,.6],.15]]},
 klopfen:{dauer:1.2,streut:'staub',kontakt:.26,klang:'Balken',ruck:18,kopf:[0,-.05],schlaege:[.26,.45,.64],bilder:[
  [0,UNTEN,[.6,0,1.4],.9],[.16,[.10,-.04,-.44],[1.0,.1,1.5],1],[.26,[.07,-.03,-.62],[.45,.1,1.5],1],[.36,[.09,-.03,-.49],[.95,.1,1.5],1],[.45,[.07,-.03,-.62],[.45,.1,1.5],1],
  [.55,[.09,-.03,-.49],[.95,.1,1.5],1],[.64,[.07,-.03,-.62],[.45,.1,1.5],1],[.8,[.12,-.08,-.48],[.8,.1,1.5],.9],[1.2,UNTEN,[.4,0,1.2],.6]]},
 werfen:{dauer:1.0,kontakt:.46,ding:'gibt',klang:'Rute',ruck:10,kopf:[.05,-.14],bilder:[
  [0,UNTEN,[.4,0,.2],.8],[.2,[.31,-.10,-.42],[.8,-.2,.3],.8],[.33,[.36,-.01,-.30],[1.5,-.3,.3],.8],[.46,[.17,.03,-.66],[.35,.2,.6],.45],[.6,[.06,-.13,-.72],[-.2,.35,1.1],.05],[1,UNTEN,[-.2,0,.8],.2]]},
 zeichnen:{dauer:1.7,kontakt:.3,klang:'Scharren',ruck:8,ding:'hält',kopf:[0,-.02],bilder:[
  [0,UNTEN,[.2,0,.6],.75],[.3,[.10,-.09,-.55],[.5,.35,.7],.75],[.5,[.05,-.05,-.56],[.55,.3,.65],.75],[.7,[.11,-.10,-.55],[.5,.38,.7],.75],[.9,[.05,-.08,-.56],[.5,.3,.7],.75],
  [1.1,[.10,-.13,-.55],[.45,.38,.7],.75],[1.3,[.12,-.10,-.52],[.5,.3,.6],.75],[1.7,TIEFER,[.2,0,.5],.75]]},
 abstuetzen:{dauer:1.0,kontakt:.3,klang:null,ruck:10,kopf:[0,0],bilder:[
  [0,UNTEN,[-.1,0,1.3],.1],[.12,[.22,-.31,-.55],[-.12,.15,1.42],.08],[.3,[.22,-.27,-.58],[-.15,.25,1.5],.08],[.62,[.23,-.24,-.54],[-.2,.25,1.5],.08],[1,UNTEN,[-.1,0,1.3],.1]]},
 schiessen:{dauer:.55,streut:'staub',kontakt:.13,fuss:true,klang:'Anstoss',ruck:20,kopf:[.05,-.12],bilder:[
  [0,[.09,-.55,-.72],[-.2,0,0],0],[.13,[.06,-.47,-.86],[.35,0,0],0],[.24,[.05,-.42,-.92],[.5,0,0],0],[.55,[.12,-.98,-.35],[-.2,0,0],0]]}
};
// Weiche Kurve durch alle Schlüsselbilder: An jedem stimmt neben dem Ort auch das Tempo, deshalb hält die Hand unterwegs nirgends an.
function handpose(art,zeit){
 const b=HANDLUNGEN[art].bilder,ende=b.length-1,s=Math.max(b[0][0],Math.min(b[ende][0],zeit));
 let i=0;while(i<ende-1&&s>b[i+1][0])i++;
 const [t0]=b[i],[t1]=b[i+1],d=t1-t0,f=(s-t0)/d,f2=f*f,f3=f2*f;
 const mische=lies=>{
  const p=lies(b[i]),q=lies(b[i+1]);
  // Am Rand ruht die Hand. Dazwischen gilt die Steigung zwischen den Nachbarn.
  const m0=i?(q-lies(b[i-1]))/(t1-b[i-1][0]):0,m1=i<ende-1?(lies(b[i+2])-p)/(b[i+2][0]-t0):0;
  return (2*f3-3*f2+1)*p+(f3-2*f2+f)*d*m0+(-2*f3+3*f2)*q+(f3-f2)*d*m1
 };
 return {ort:[0,1,2].map(k=>mische(x=>x[1][k])),dreh:[0,1,2].map(k=>mische(x=>x[2][k])),griff:Math.max(0,Math.min(1,mische(x=>x[3])))}
}


// --- Im Spiel --------------------------------------------------------------------------------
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
 gewichtsstein:{form:()=>{const g=new T.Group();gewicht(g,0,-.03,0,.036);return g},lage:[-.018,0,-.055],dreh:[0,0,1.571]},
 kiesel:{form:()=>{const m=new T.Mesh(kiesel[0],new T.MeshStandardMaterial({color:0x8d8674,roughness:.9}));m.scale.setScalar(.023);return m},lage:[-.03,-.008,-.062],dreh:[0,0,0]},
 kohle:{form:()=>new T.Mesh(new T.CylinderGeometry(.005,.004,.12,7),new T.MeshStandardMaterial({color:0x211d19,roughness:.95})),lage:[-.03,.02,-.09],dreh:[-1.25,0,.25]}
};
// Ein Gegenstand aus assets als einzelnes Netz, in Metern oder mit Maßstab.
function dingAus(name,mass){
 if(!assets[name])return null;
 const g=new T.Group();for(const [form,stoff] of assets[name]){const m=new T.Mesh(form,stoff);m.scale.setScalar(mass);g.add(m)}
 return g
}
// Klang der Handlungen. Bis alle Klänge aus klang.js auf main liegen, springen die vorhandenen Töne ein.
const ERSATZKLANG={Rute:['Schritt1',.0032],Aufheben:['Holz',.002],Ablegen:['Holz',.0026],Eimer:['Schritt8',.0042],Balken:['Holz',.0046],Anstoss:['Schritt4',.006],Scharren:['Schritt2',.0042],Stein:['Schritt3',.005],Steinwasser:['Schritt9',.0055],Antwort:['Holz',.0014],Ja:['Schritt0',.0012]};
function klinge(name,ort){
 if(typeof klangAn==='function'){klangAn(name,ort);return}
 const [ton,pegel]=ERSATZKLANG[name]||[];
 if(ton)effect(ton,$('ambient').value*pegel)
}
// buehne: Gruppe an der Kamera mit Hand und Schuh. handlung: was gerade läuft. handlungsReihe: was nach dem Gespräch folgt.
// Die Bühne ist um das Auge verkleinert. Im Bild ändert das nichts, aber die Hand steckt nicht in der Tür, an die sie klopft.
const BUEHNENMASS=.33;
let buehne=null,handlung=null,steinflug=null,tuerantwort=null;
const handlungsReihe=[],krumen=[],tueren=[];
function baueSchuh(){
 const g=new T.Group(),leder=new T.MeshStandardMaterial({map:hide.map||hide,color:0x8a6647,roughness:.82});
 // Bundschuh: über dem Spann hoch, zur Spitze flach, die Sohle eben.
 const form=new T.SphereGeometry(1,28,18),p=form.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),vorn=clamp((1-z)/2,0,1);
  p.setXYZ(i,x*(.046+.008*sin(vorn*pi)),Math.max(y,-.55)*(.062-.026*vorn),z*.135)
 }
 form.computeVertexNormals();
 const bein=new T.Mesh(new T.CylinderGeometry(.068,.046,.62,20).translate(0,.31,0),new T.MeshStandardMaterial({map:wool,normalMap:woolN,color:0x8c7c63,roughness:.98}));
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
 const ringe=[0,1,2].map(()=>{const m=new T.Mesh(new T.RingGeometry(.86,1,40).rotateX(-pi/2),new T.MeshBasicMaterial({color:0xdce8e2,transparent:true,opacity:0,depthWrite:false}));m.visible=false;scene.add(m);return m});
 const stein=DINGFORM.kiesel.form();stein.visible=false;
 gruppe.name='handlung';gruppe.scale.setScalar(BUEHNENMASS);hand.wurzel.visible=true;
 gruppe.add(hand.wurzel,schuh,strahl);scene.add(gruppe,splitter,stein);
 gruppe.traverse(o=>{o.frustumCulled=false;if(o.isMesh)o.receiveShadow=true});splitter.frustumCulled=false;
 // Vor dem ersten Griff zeichnet das Spiel alles einmal unter der Kamera, damit die Stoffe übersetzt sind und nichts stockt.
 buehne={gruppe,hand,schuh,dinge,strahl,splitter,ringe,ringzeit:9,stein,vorlauf:3}
}
// Beginnt eine Handlung. ding ist eine Kennung aus DINGFORM oder AUSRUESTUNG. beiKontakt ändert die sichtbare Welt, wenn die Hand ankommt:
// Was der Spielstand braucht, muss vorher geschehen sein. ort ist die Stelle in der Welt, von der der Klang kommt, klang ersetzt den üblichen.
function handle(art,{ding=null,ort=null,klang=HANDLUNGEN[art].klang,beiKontakt=null}={}){
 brichHandlungAb();
 if(!buehne){beiKontakt?.();return}
 if(ding&&!buehne.dinge[ding]&&AUSRUESTUNG?.netze[ding]){
  const netz=buehne.dinge[ding]=ausruestungsNetz(ding);
  netz.rotation.set(-.5,pi,.4);netz.traverse(o=>{o.frustumCulled=false});buehne.hand.griff.add(netz)
 }
 handlung={art,zeit:0,ding,ort,klang,beiKontakt,schlag:0}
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
const handlungLaeuft=()=>!!handlung&&!film&&!cleanView;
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
 if(h.klang)klinge(h.klang,h.ort?{x:h.ort.x,z:h.ort.z}:undefined);
 if(d.ruck)vibriere(d.ruck);
 stosseKopf(...d.kopf);
 if(d.streut&&!still.matches){
  const p=(d.fuss?buehne.schuh:buehne.hand.griff).getWorldPosition(V()).sub(cam.position).divideScalar(BUEHNENMASS).add(cam.position);
  streue(d.streut,p.add(V(-.05,.02,-.1).applyQuaternion(cam.quaternion)),d.schlaege?.4:1)
 }
}
function legeHand(){
 const {art,zeit,ding,schlag}=handlung,d=HANDLUNGEN[art],b=buehne,hoehe=Math.tan(cam.fov*pi/360),mal=hoehe/.637;
 // Bei verringerter Bewegung steht die Hand in ihrer Haltung, statt zu fliegen.
 const {ort:[x,y,z],dreh,griff}=handpose(art,still.matches?d.kontakt+.02:zeit);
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
 h.arm.quaternion.setFromUnitVectors(up,hand.multiplyScalar(.5).add(V(.3,-.72,.42)).normalize());
 if(art==='ausschenken'&&zeit>.5&&zeit<1.02&&!still.matches){
  const muendung=b.dinge.minzkrug.localToWorld(V(-.02,.235,.045));
  b.strahl.visible=true;b.strahl.position.copy(b.gruppe.worldToLocal(muendung));b.strahl.quaternion.copy(cam.quaternion).invert();
  b.strahl.scale.set(1,.34*clamp((zeit-.5)*8,0,1),1)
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
  klinge('Antwort',{x:tuer.x,z:tuer.z});hint(text,3)
 }
 if(steinflug){
  const f=steinflug,q=f.zeit+=dt/f.dauer;
  b.stein.visible=q<1;b.stein.position.lerpVectors(f.von,f.nach,Math.min(q,1));b.stein.position.y+=f.bogen*4*q*(1-q);b.stein.rotation.set(q*9,q*5,0);
  if(q>=1){steinflug=null;streue('tropfen',f.nach,1.6);b.ringzeit=0;for(const r of b.ringe)r.position.copy(f.nach);klinge('Steinwasser',{x:f.nach.x,z:f.nach.z})}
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
if(typeof module==='object')module.exports={HANDLUNGEN,handpose};
