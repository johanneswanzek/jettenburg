'use strict';
// Die genähte Gans an Lenes Tuchstand: Bühnentuch, drei Häuser, Schnabel an zwei Schnüren, Hüte. Zeitablauf und Zustand sind reine Funktionen (auch im Unit-Test geladen). Wichtige Namen: baueGans, gansBild, gansLage, gansProbe.
import {T,V,animated,cam,scene,small,tex} from './welt.js';
import {klangAn} from './klang.js';
import {still} from './regie.js';
const BISSE=[.55,1.2,1.85],GANS_RUHE=.4;
const gansWeich=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const gansDauer=klemmt=>klemmt?4.3:3.4;
// Was am Stand zu sehen ist. weg: erreichte Stufen je Auftrag, schalter: gesetzte Schalter des Laufs.
function gansBild({auftraege,schalter}){
 const weg=id=>auftraege[id]?.weg||[],hat=s=>schalter.includes(s),genaeht=weg('gansbild').includes('fertig');
 return {tuch:weg('gansbild').length>1||weg('gansmaul').length>1,haus:!genaeht?null:hat('gans-ochsen')?'ochsen':'backhaus',schnabel:weg('gansmaul').length>1,
  klotz:!hat('gans-klemmt'),hut:genaeht,huete:hat('gans-alle')&&hat('gans-gezeigt'),klemmt:hat('gans-klemmt')}
}
// Lage der Gans s Sekunden nach dem Zug am Ring. auf: Öffnung des Schnabels 0 bis 1. haeuser: 0 am Platz, 1 im Schnabel verschwunden. huete: Die Häuser tragen ihre Hüte erst, wenn die Gans sie wieder hergibt.
function gansLage(s,klemmt=false){
 const d=gansDauer(klemmt),spaet=klemmt?.9:0;
 if(!(s>=0&&s<d))return {auf:GANS_RUHE,haeuser:[0,0,0],huete:s>=d,fertig:s>=d};
 let auf=GANS_RUHE;
 for(const b of BISSE)if(s>b-.5&&s<=b)auf=Math.max(GANS_RUHE*(1-gansWeich(b-.12,b,s)),gansWeich(b-.45,b-.15,s)*(1-gansWeich(b-.12,b,s)));
 for(const [i,b] of BISSE.entries()){const ende=i<2?BISSE[i+1]-.5:2.5+spaet;if(s>b&&s<=ende)auf=i<2?GANS_RUHE*gansWeich(b,ende,s):0}
 if(s>2.5+spaet)auf=1-(1-GANS_RUHE)*gansWeich(3+spaet,3.35+spaet,s)-(1-gansWeich(2.5+spaet,2.62+spaet,s));
 const haeuser=BISSE.map((b,i)=>gansWeich(b-.4,b-.02,s)*(1-gansWeich(2.55+spaet+.12*i,2.9+spaet+.12*i,s)));
 return {auf:Math.min(1,Math.max(0,auf)),haeuser,huete:s>=2.5+spaet,fertig:false}
}
// Der Schnabel beim Zug an einer Schnur. rot: schnappt zu, der Klotz zieht ihn wieder auf. Sonst: geht weit auf und fällt zurück.
function gansProbe(s,rot){
 if(!(s>=0&&s<1.4))return GANS_RUHE;
 return rot?GANS_RUHE*(1-gansWeich(0,.18,s)+gansWeich(.5,1.2,s)):GANS_RUHE+(1-GANS_RUHE)*(gansWeich(0,.35,s)-gansWeich(.7,1.3,s))
}
// --- Nähen: Formen sammeln und je bewegter Gruppe zu einem Netz verbinden. Alles teilt sich einen Leinenstoff, die Farbe steht in den Ecken.
let leinen=null;
const garn=c=>new T.Color(c).lerp(new T.Color(0xf2e6c8),.6);
function verbinde(teile){
 const lage=[],uv=[],farben=[],index=[];
 for(const [geo,farbe] of teile){
  const p=geo.attributes.position,basis=lage.length/3,c=new T.Color(farbe);
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=1+.06*Math.sin(x*23+y*9)*Math.cos(y*31-x*7);
   lage.push(x,y,z);uv.push(x*5+z*3,y*5);farben.push(c.r*f,c.g*f,c.b*f)
  }
  for(const n of geo.index.array)index.push(basis+n)
 }
 const g=new T.BufferGeometry();
 for(const [name,werte,breit] of [['position',lage,3],['uv',uv,2],['color',farben,3]])g.setAttribute(name,new T.Float32BufferAttribute(werte,breit));
 g.setIndex(index);g.computeVertexNormals();return g
}
const netz=(ziel,teile)=>{const m=new T.Mesh(verbinde(teile),leinen);m.castShadow=m.receiveShadow=true;ziel.add(m);return m};
function form(punkte,ecken){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(punkte.flat(),3));g.setIndex(ecken);return g}
// Steppstiche auf einer geschlossenen oder offenen Linie: 12 mm lang, 6 mm Lücke, in der Mitte leicht erhaben, in der sparsamen Fassung flach.
function stiche(linie,zu=true){
 const p=[],e=[],w=.0016,strecken=linie.map((a,i)=>[a,linie[(i+1)%linie.length]]).slice(0,zu?undefined:-1);
 let rest=0;
 for(const [a,b] of strecken){
  const l=a.distanceTo(b),d=b.clone().sub(a).divideScalar(l||1),q=V(-d.y*w,d.x*w,0);
  let s=rest;
  for(;s+.006<l;s+=.018){
   const n=p.length,von=a.clone().addScaledVector(d,s),bis=a.clone().addScaledVector(d,Math.min(l,s+.012));
   if(small){for(const o of [von,bis])p.push([o.x-q.x,o.y-q.y,o.z+.001],[o.x+q.x,o.y+q.y,o.z+.001]);e.push(n,n+2,n+1,n+1,n+2,n+3);continue}
   for(const o of [von,bis])p.push([o.x-q.x,o.y-q.y,o.z],[o.x,o.y,o.z+.002],[o.x+q.x,o.y+q.y,o.z]);
   e.push(n,n+3,n+1,n+1,n+3,n+4,n+1,n+4,n+2,n+2,n+4,n+5)
  }
  rest=Math.max(0,s-l)
 }
 return form(p,e)
}
// Ein Flicken: Umriss aus Punkten, gestopft wie ein Kissen, mit Steppnaht 8 mm innerhalb des Randes. bauch: So weit innen liegt der höchste Ring.
function flicken(umriss,farbe,{z=0,x=0,y=0,rund=false,bauch=.01}={}){
 let v=umriss.map(p=>new T.Vector2(p[0]+x,p[1]+y));
 if(T.ShapeUtils.isClockWise(v))v.reverse();
 if(rund)v=new T.SplineCurve([...v,v[0]]).getSpacedPoints(small?22:44).slice(0,-1);
 else v=v.flatMap((a,i)=>{const b=v[(i+1)%v.length],n=Math.max(1,Math.ceil(a.distanceTo(b)/(small?.12:.05)));return Array.from({length:n},(_,k)=>a.clone().lerp(b,k/n))});
 const n=v.length,innen=v.map((p,i)=>{
  const a=p.clone().sub(v[(i+n-1)%n]).normalize(),b=v[(i+1)%n].clone().sub(p).normalize(),q=new T.Vector2(-a.y-b.y,a.x+b.x).normalize();
  return q.multiplyScalar(1/Math.max(.5,q.x*-b.y+q.y*b.x))
 });
 const ring=(tief,hoch)=>v.map((p,i)=>[p.x+innen[i].x*tief,p.y+innen[i].y*tief,z+hoch]);
 const ringe=[ring(0,0),ring(-.005,.007),ring(.001,.013),...small?[]:[ring(.005,.013),ring(.4*bauch+.006,.0175)],ring(bauch+.006,.02+bauch*.25)],ecken=[];
 for(let r=0;r+1<ringe.length;r++)for(let i=0;i<n;i++){const a=r*n+i,b=r*n+(i+1)%n;ecken.push(a,b,a+n,b,b+n,a+n)}
 const deckel=ringe.at(-1).map(p=>new T.Vector2(p[0],p[1]));
 for(const d of T.ShapeUtils.triangulateShape(deckel,[]))ecken.push(...d.map(i=>(ringe.length-1)*n+i));
 return [[form(ringe.flat(),ecken),farbe],[stiche(ring(.003,.0135).map(p=>V(...p))),garn(farbe)]]
}
const stab=(a,b,r,farbe,ecken=8)=>{const g=new T.CylinderGeometry(r,r,a.distanceTo(b),ecken);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize()));g.translate(...a.clone().lerp(b,.5).toArray());return [g,farbe]};
const TUCHBLAU=0x5a6f86,GANS=0xe4dcc6,SCHNABEL=0xc7702c,DACH=0x9b4a34,HUTFARBE=0x3a2a24;
// Wie viele Bisse zwischen zwei Zeitpunkten liegen. Je Biss ein Klang, auch wenn ein Bild lange braucht.
const gansBisse=(von,bis)=>BISSE.filter(b=>b>von&&b<=bis).length;
const X=[.12,.45,.78],HUT=[[-.1,0],[-.06,.018],[-.055,.075],[0,.095],[.05,.07],[.06,.018],[.12,.008],[.05,-.012],[-.05,-.012]];
// Das Bühnentuch wirft Falten und hängt mit sechs Schlaufen an einer Haselstange.
const BREIT=1.94,HOCH=.68,falte=(x,y)=>V(x,y-.034*Math.sin((x/BREIT+.5)*Math.PI*5)**2*Math.max(0,.5+y/HOCH),.016*Math.sin(x*9+y*3)*(.4-y));
function naeheTuch(){
 const bahn=(x0,x1,y0,y1,nx,ny,vor=0)=>{const g=new T.PlaneGeometry(1,1,nx,ny),p=g.attributes.position;for(let i=0;i<p.count;i++){const q=falte(x0+(x1-x0)*(p.getX(i)+.5),y0+(y1-y0)*(p.getY(i)+.5));p.setXYZ(i,q.x,q.y,q.z+vor)}return g};
 const fein=small?20:40,b=BREIT/2,h=HOCH/2,s=.025,saum=new T.Color(TUCHBLAU).multiplyScalar(.86),teile=[[bahn(-b,b,-h,h,fein,8),TUCHBLAU]];
 for(const y of [-h,h-s])teile.push([bahn(-b,b,y,y+s,fein,1,.004),saum]);
 for(const x of [-b,b-s])teile.push([bahn(x,x+s,-h,h,1,8,.005),saum]);
 const linie=(x0,y0,x1,y1)=>Array.from({length:fein+1},(_,i)=>falte(x0+(x1-x0)*i/fein,y0+(y1-y0)*i/fein).add(V(0,0,.006)));
 const i=s+.004;
 for(const l of [[-b,-h+i,b,-h+i],[-b,h-i,b,h-i],[-b+i,-h,-b+i,h],[b-i,-h,b-i,h]])teile.push([stiche(linie(...l),false),garn(TUCHBLAU)]);
 // Die Stange ist gewachsen, nicht gedrechselt. Zwei Schnüre halten sie am Dach.
 const stange=x=>V(x,h+.024+.006*Math.sin(x*3.1),.003*Math.sin(x*5));
 for(let k=0;k<8;k++)teile.push(stab(stange(-1+k*.25),stange(-.748+k*.25),.0125,0x7a5a3c));
 for(const x of [-.985,.985])teile.push(stab(stange(x),V(x,1.28,-.09),.004,0x8a7a5c,5));
 for(let k=0;k<6;k++){
  const x=-b+.02+k*(BREIT-.04)/5,o=stange(x),r=new T.CylinderGeometry(.0165,.0165,.04,small?8:12,1,true).rotateZ(Math.PI/2);r.translate(o.x,o.y,o.z);
  teile.push([r,saum],[new T.BoxGeometry(.04,.03,.01).translate(x,h-.004,.002),saum])
 }
 return teile
}
const bogen=(b,h,farbe)=>flicken([[-b,-.155],[b,-.155],[b,-.155+h*.6],[b*.7,-.155+h*.9],[0,-.155+h],[-b*.7,-.155+h*.9],[-b,-.155+h*.6]],farbe,{z:.022,bauch:.006});
function naeheHaus(i,extra=[]){
 const wand=i===0?.12:.16,teile=[];
 if(i===0){
  for(const s of [-1,1])teile.push(...flicken([[s*.1,-.12],[s*.1,.02],[s*.072,.02],[s*.072,-.12]],0x6b4c33,{bauch:.004}));
  teile.push(...flicken([[-.13,-.16],[.13,-.16],[.13,-.06],[-.13,-.06]],0xb9b0a0,{z:.004}))
 }else teile.push(...flicken([[-.13,-.16],[.13,-.16],[.13,wand-.14],[-.13,wand-.14]],0xd8c9a6));
 teile.push(...flicken([[-.17,wand-.14],[.17,wand-.14],[0,.15]],DACH,{z:.012}),...extra);return teile
}
// matrix: Standort und Drehung des Standes. Bewegt sich ein Teil oder schaltet es, ist es ein eigenes Netz.
function baueGans(matrix){
 leinen=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,normalMap:tex('rough_linen_n',true),normalScale:new T.Vector2(.8,.8),roughness:.93,side:T.DoubleSide});
 const g=new T.Group();g.matrixAutoUpdate=false;g.matrix.copy(matrix);g.visible=false;scene.add(g);
 const ort=V().setFromMatrixPosition(matrix);
 netz(g,naeheTuch()).position.set(0,1.74,-.93);
 const gans=new T.Group();gans.position.set(0,1.74,-.916);g.add(gans);
 netz(gans,[
  ...flicken([[-.92,-.3],[-.9,-.08],[-.78,.03],[-.62,-.06],[-.52,-.02],[-.47,.12],[-.4,.2],[-.31,.19],[-.27,.1],[-.33,.02],[-.36,-.1],[-.42,-.24],[-.55,-.31]],GANS,{rund:true,bauch:.024}),
  ...flicken([[-.83,-.19],[-.78,-.08],[-.64,-.11],[-.53,-.17],[-.57,-.23],[-.7,-.25]],0xc9bfa6,{z:.022,rund:true,bauch:.016}),
  [new T.SphereGeometry(.013,10,8).translate(-.36,.13,.03),0x1b1512]
 ]);
 const kiefer=s=>{const m=netz(gans,flicken([[0,s*-.005],[.02,s*.05],[.12,s*.045],[.23,s*.012],[.24,0],[.12,s*-.004]],SCHNABEL,{bauch:.008}));m.position.set(-.3,.1,.02);return m};
 const oben=kiefer(1),unten=kiefer(-1);
 const klotz=netz(unten,flicken([[-.1,-.05],[-.05,-.05],[-.05,-.01],[-.1,-.01]],0x8a6a45,{bauch:.004}));klotz.position.z=.03;klotz.scale.z=1.6;
 const hut=netz(gans,flicken(HUT,HUTFARBE,{rund:true}));hut.position.set(-.385,.2,.024);hut.rotation.z=.12;
 const horn=[-1,1].flatMap(s=>flicken([[s*.02,.1],[s*.09,.13],[s*.13,.22],[s*.1,.2],[s*.07,.165],[s*.02,.14]],0xeee3c4,{z:.03,bauch:.004}));
 const backhaus=new T.Group();gans.add(backhaus);
 const ofen=netz(backhaus,naeheHaus(2,bogen(.05,.11,0x18120e))),ochsen=netz(backhaus,naeheHaus(2,[...flicken([[-.05,.085],[.05,.085],[.032,.142],[-.032,.142]],0x6b4c33,{z:.024,bauch:.004}),...horn,...bogen(.035,.1,0x4a3222)]));
 const haeuser=[netz(gans,naeheHaus(0)),netz(gans,naeheHaus(1,bogen(.055,.14,0x4a3222))),backhaus];
 for(const h of haeuser)h.position.z=.004;
 const huete=new T.InstancedMesh(hut.geometry,leinen,3);huete.castShadow=huete.receiveShadow=true;huete.frustumCulled=false;gans.add(huete);
 // Schnüre laufen neben dem Bild über die Stoffrollen hinweg und hängen vor der Tischkante herab, unten ein Holzknopf. In der Mitte hängt der rote Ring an einem Haken.
 const schnuere=netz(g,[[-.97,0x9a2f22],[.97,0xd8c79a]].flatMap(([x,c])=>{const k=V(x,1.23,.53),b=V(x,.98,.53);return [stab(V(x,2.09,-.9),k,.005,c,6),stab(k,b,.005,c,6),[new T.SphereGeometry(.028,small?8:12,small?6:9).translate(...b.toArray()),c]]}));
 const ring=netz(g,[[new T.TorusGeometry(.055,.011,small?6:8,small?16:24),0x9a2f22],stab(V(0,.066,-.05),V(0,.066,.006),.005,0x3a332d,6),stab(V(0,.066,.006),V(0,.09,.012),.005,0x3a332d,6)]);ring.position.set(0,.86,.53);
 let bild=gansBild({auftraege:{},schalter:[]}),art=null,beginn=0,uhr=0,zuletzt=0,haelt=false;
 const lage=new T.Matrix4(),aufsatz=new T.Matrix4().makeTranslation(.02,.128,.034);
 const stelle=(auf,weg,mitHut=true)=>{
  oben.rotation.z=.5*auf;unten.rotation.z=-.45*auf;huete.visible=bild.huete&&!haelt&&mitHut;
  haeuser.forEach((h,i)=>{
   const w=weg[i];h.position.x=X[i]+(-.16-X[i])*w;h.position.y=-.1+(.2*w)+.12*Math.sin(Math.PI*w);h.scale.setScalar(Math.max(.001,1-w*.92));h.visible=!!bild.haus&&w<.99;
   h.updateMatrix();huete.setMatrixAt(i,lage.multiplyMatrices(h.matrix,aufsatz))
  });
  huete.instanceMatrix.needsUpdate=true
 };
 const ruhe=()=>{art=null;stelle(GANS_RUHE,[0,0,0])},zeige=()=>{g.visible=bild.tuch&&cam.position.distanceTo(ort)<45};
 const setze=lauf=>{
  bild=gansBild(lauf);oben.visible=unten.visible=schnuere.visible=bild.schnabel;klotz.visible=bild.klotz;hut.visible=bild.hut;
  ring.visible=['buehne','fertig'].some(s=>lauf.auftraege.gansspiel?.weg.includes(s));
  ofen.visible=bild.haus==='backhaus';ochsen.visible=bild.haus==='ochsen';zeige();
  if(!art)ruhe()
 };
 animated.push(zeit=>{
  uhr=zeit;zeige();if(!art)return;
  const s=zeit-beginn;
  if(still.matches)ruhe();
  else if(art==='spiel'){
   for(let n=gansBisse(zuletzt,s);n>0;n--)klangAn('Fass',{x:ort.x,z:ort.z,staerke:.6});
   zuletzt=s;
   const l=gansLage(s,bild.klemmt);if(l.fertig)ruhe();else stelle(l.auf,l.haeuser,l.huete)
  }else if(s<1.4)stelle(gansProbe(s,art==='rot'),[0,0,0]);
  else ruhe()
 });
 const messe=()=>{let netze=0,dreiecke=0;g.traverseVisible(m=>{if(m.isMesh){netze++;dreiecke+=m.geometry.index.count/3*(m.count??1)}});return {netze,dreiecke}};
 return {
  setze,laeuft:()=>art!==null,
  // Hält die Hüte der Häuser zurück, bis das Stück beginnt: Der Stand gilt schon vor dem Griff an den Ring. Mit false endet auch ein laufendes Stück.
  halte(an=true){haelt=an;if(!an)art=null},
  spiele(was){if(!bild.tuch||art==='spiel')return;haelt=false;if(still.matches){ruhe();return}art=was;beginn=uhr;zuletzt=0},
  lage:()=>({bild,auf:oben.rotation.z/.5,haeuser:haeuser.map(h=>h.visible),huete:haeuser.map(h=>huete.visible&&h.visible),sichtbar:g.visible,ring:ring.visible,...messe()})
 }
}
export {baueGans,gansBild,gansBisse,gansDauer,gansLage,gansProbe};
