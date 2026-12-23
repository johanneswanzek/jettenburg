'use strict';
// Wildrosenhecke vor dem Sockel von St. Ulrich: Ruten als Röhren, Laub aus gebogenen Karten, Hagebutten. Steht still und in Weltkoordinaten. Wichtige Namen: kirchhecke.
import './ort.js';
import {C,H,T,V,canvas,clamp,cos,dist,pi,scene,sin,small,tau,up} from './welt.js';
function kirchhecke(){
 let folge=1264;
 const wurf=()=>(folge=Math.imul(folge,1664525)+1013904223>>>0)/4294967296,zw=(a,b)=>a+(b-a)*wurf(),wahl=l=>l[Math.floor(wurf()*l.length)];
 // Standorte der vier früheren Sträucher: Ort, Radius, Höhe.
 const stoecke=[[-17.02,-4.081,1.42,1.22],[-18.158,-4.173,.96,.78],[-14,-8,1.022,1.21],[-16.4,-5.444,.76,.597]];
 const ueber=(x,z,h)=>V(x,H(x,z)+h,z),amOrt=p=>stoecke.map(([x,z,r,h])=>({d:dist(p.x-x,p.z-z),x,z,r,h})).sort((a,b)=>a.d/a.r-b.d/b.r)[0];
 // Haupttriebe: Stock, Dicke am Boden, Leitpunkte (x, z, Höhe über Boden). Der erste endet frei mit den Früchten, der zweite ist der Gegenbogen.
 const triebe=[
  [1,.026,[-18.64,-3.96,.94],[-18.36,-3.8,1.16],[-17.95,-3.64,1.22],[-17.51,-3.45,1.03]],
  [0,.03,[-17.52,-4.4,.98],[-18.2,-4.65,1.04],[-18.72,-4.8,.7]],
  [0,.028,[-16.8,-4.62,1.22],[-16.36,-5.02,1.2],[-15.98,-5.3,.86]],
  [0,.024,[-17.14,-4.44,1.14],[-17.2,-4.92,1.42],[-17.3,-5.4,1.06]],
  [0,.022,[-16.62,-4.5,.7],[-16.1,-4.86,.74],[-15.75,-5.05,.42]],
  [1,.021,[-18.26,-4.5,.8],[-18.4,-4.82,.8],[-18.52,-5.08,.42]],
  [1,.018,[-18.02,-4.3,.6],[-17.86,-4.42,.86],[-17.74,-4.72,.8]],
  [2,.03,[-14.2,-8.3,.86],[-14.5,-8.56,1.18],[-14.8,-8.66,.94]],
  [2,.028,[-13.8,-8.24,.92],[-13.5,-8.5,1.08],[-13.24,-8.66,.7]],
  [2,.026,[-14.14,-7.8,.9],[-14.46,-7.64,1.24],[-14.84,-7.56,1]],
  [2,.024,[-13.9,-7.8,.8],[-13.7,-7.56,1.12],[-13.46,-7.36,.98]],
  [2,.02,[-14.4,-8,.5],[-14.76,-8.12,.52],[-14.98,-8.22,.24]],
  [3,.021,[-16.4,-5.444,.597],[-16.14,-5.72,.6],[-15.9,-5.96,.34]],
  [3,.019,[-16.64,-5.56,.46],[-16.9,-5.7,.44],[-17.1,-5.82,.16]],
  [3,.018,[-16.5,-5.7,.36],[-16.56,-5.94,.38],[-16.62,-6.12,.2]]
 ];
 const [B,spitze]=[ueber(-17.95,-3.64,1.22),ueber(-17.51,-3.45,1.03)];
 // Durchblick unter B, gesehen vom Brotweg. Alles Laub auf dieser Sichtlinie fehlt, sonst stünde dahinter wieder Grün statt Stein.
 const auge=ueber(-24,-5,1.62),mitte=B.clone().add(V(0,-.23,.13)),achse=mitte.clone().sub(auge).normalize(),quer=up.clone().cross(achse).normalize(),hoch=achse.clone().cross(quer);
 function offen(p){const q=p.clone().sub(auge);return Math.abs(q.dot(quer))<.14&&Math.abs(q.dot(hoch))<.1||[.55,1].some(f=>p.distanceTo(B.clone().lerp(spitze,f))<.16)}
 // Grenzen: 26 cm vor der Längsseite des Kirchenschiffs (Drehung .54), höchstens 7 cm über die früheren Radien hinaus, über dem Boden.
 const erlaubt=p=>sin(.54)*(p.x+10.9)+cos(.54)*(p.z+2.36)<-3.94&&stoecke.some(([x,z,r])=>dist(p.x-x,p.z-z)<r+.07)&&p.y>H(p.x,p.z)+.015;
 // Innen und unten kommt weniger Himmel an.
 const verdeckung=p=>{const s=amOrt(p);return clamp(.2+.42*Math.min(1,s.d/s.r)+.5*(p.y-H(p.x,p.z))/s.h,.24,1)};

 const netz=()=>({ort:[],farbe:[],uv:[],index:[],aussen:[]});
 function punkt(n,p,c,u,v){n.ort.push(p.x,p.y,p.z);n.farbe.push(c.r,c.g,c.b);n.uv.push(u,v);return n.ort.length/3-1}
 function gitter(n,start,breit,lang,rund){
  for(let j=0;j<lang;j++)for(let i=0;i<breit;i++){
   const a=start+j*(breit+!rund)+i,b=rund?start+j*breit+(i+1)%breit:a+1,o=breit+!rund;
   n.index.push(a,b,a+o,b,b+o,a+o)
  }
 }
 const holz=netz(),laub=netz(),fuesse=[],alt=C(0x82796c),jung=C(0x80452f),beere=C(0xa5301a),kelch=C(0x2b1d14);
 function rute(punkte,dick,duenn,ringe,seiten,reife){
  const kurve=new T.CatmullRomCurve3(punkte,false,'centripetal'),{normals,binormals}=kurve.computeFrenetFrames(ringe),start=holz.ort.length/3;
  for(let j=0;j<=ringe;j++){
   const f=j/ringe,m=kurve.getPointAt(f),r=(dick+(duenn-dick)*Math.pow(f,.8))/2,c=alt.clone().lerp(jung,clamp(reife+f*1.1,0,1)).multiplyScalar(.45+.55*verdeckung(m));
   for(let i=0;i<seiten;i++){const a=tau*i/seiten;punkt(holz,m.clone().addScaledVector(normals[j],cos(a)*r).addScaledVector(binormals[j],sin(a)*r),c,.25,.5)}
  }
  gitter(holz,start,seiten,ringe,true);return {kurve,start}
 }
 function hagebutte(p,gross){
  const l=zw(.012,.042),unten=p.clone().add(V(zw(-.024,.024),-l,zw(-.024,.024)));
  rute([p,p.clone().lerp(unten,.5).add(V(zw(-.004,.004),.004,0)),unten],.0024,.002,2,3,.9);
  const n=small?5:6,lagen=[[0,.25],[.2,.82],[.52,1],[.82,.66],[1,.24]],start=holz.ort.length/3,c=beere.clone().multiplyScalar(zw(.8,1.2)),neig=zw(-.2,.2);
  for(const [h,w] of lagen)for(let i=0;i<n;i++)punkt(holz,unten.clone().add(V(cos(tau*i/n)*w*gross*.36+neig*h*gross,-h*gross,sin(tau*i/n)*w*gross*.36)),h===1?kelch:c,.75,.5);
  // Von oben nach unten gewickelt, damit die Haut nach außen zeigt.
  gitter(holz,start,n,lagen.length-1,true);
  const ende=unten.clone().add(V(neig*gross,-gross*.97,0));
  for(let i=0;i<5;i++){
   const a=tau*i/5+l*90,z=k=>V(cos(a+k)*.0035,0,sin(a+k)*.0035).add(ende);
   holz.index.push(punkt(holz,z(-.7),kelch,.25,.5),punkt(holz,z(.7),kelch,.25,.5),punkt(holz,V(cos(a)*.0075,-.0075,sin(a)*.0075).add(ende),kelch,.25,.5))
  }
 }
 // Eine Karte aus dem Blattbogen: an der Mittelrippe gefaltet, zur Spitze hin gebogen. Was die Grenze verletzt oder den Durchblick verdeckt, entfällt.
 function karte(p,richtung,oben,lang,breit,[u,v,du,dv],spalten,teile,falte,biegung,ton){
  const y=richtung.clone().normalize(),x=y.clone().cross(oben).normalize(),n=x.clone().cross(y),punkte=[];
  for(let j=0;j<=teile;j++)for(let k=0;k<=spalten;k++){
   const f=j/teile,i=k*2/spalten-1;
   punkte.push([p.clone().addScaledVector(y,f*lang).addScaledVector(x,i*breit/2).addScaledVector(n,(spalten>1?Math.abs(i)*falte*breit:0)-biegung*f*f*lang),u+(i+1)/2*du,v+f*dv])
  }
  if(punkte.some(([q])=>!erlaubt(q)||offen(q)))return false;
  const start=laub.ort.length/3;
  for(const [q,s,t] of punkte){
   punkt(laub,q,ton.clone().multiplyScalar(verdeckung(q)),s,t);
   const m=amOrt(q);laub.aussen.push(V(q.x-m.x,q.y-H(m.x,m.z)-m.h*.3,q.z-m.z).normalize())
  }
  gitter(laub,start,spalten,teile,false);return true
 }
 const FIEDER=[0,1,2,3].map(i=>[i/4,.5,.25,.5]),ZWEIG=[[0,0,.5,.5],[.5,0,.5,.5]];
 function belaube(kurve,von,bis,innen){
  const l=kurve.getLength(),schritt=small?.07:.048;let seite=wahl([-1,1]);
  for(let s=von*l;s<bis*l;s+=schritt*zw(.7,1.3)){
   const p=kurve.getPointAt(s/l),t=kurve.getTangentAt(s/l),m=amOrt(p),aus=V(p.x-m.x,.25,p.z-m.z).normalize(),q=t.clone().cross(up).normalize();
   seite*=-1;
   // Passt ein Blatt nicht an seine Stelle, wächst es in eine andere Richtung.
   for(let versuch=0;versuch<4;versuch++){
    const blick=aus.clone().multiplyScalar(.75).addScaledVector(up,.8).add(V(zw(-.35,.35),zw(-.2,.2),zw(-.35,.35))),lang=zw(.105,.155)*(small?1.18:1);
    const richtung=q.clone().multiplyScalar(seite*zw(.6,1)).addScaledVector(t,zw(.35,.8)).addScaledVector(up,zw(-.35,.3)+versuch*.35).addScaledVector(aus,.25);
    const ton=C(wurf()<.07?0xffd59a:0xffffff).multiplyScalar(zw(.8,1.12));
    if(karte(p,richtung,blick,lang,lang*zw(.6,.72),wahl(FIEDER),2,small?1:2,zw(.08,.24),zw(.1,.42),ton))break
   }
  }
  // Zwei dunklere Lagen im Inneren, dicht an der Rute und etwas weiter weg.
  for(let s=innen*l;s<bis*.93*l;s+=small?.2:.138)for(const lage of [0,1]){
   const p=kurve.getPointAt(s/l),t=kurve.getTangentAt(s/l),a=zw(0,tau),ab=V(cos(a),zw(-.6,.35),sin(a));
   karte(p.addScaledVector(ab,lage*.07),ab.addScaledVector(t,.6),V(zw(-1,1),zw(.2,1),zw(-1,1)),zw(.2,.3),zw(.2,.28),wahl(ZWEIG),1,2,0,zw(.1,.4),C(0xffffff).multiplyScalar(lage?.62:.46))
  }
 }
 const zweige=[];
 triebe.forEach(([stock,dick,...leit],nr)=>{
  const [x,z]=stoecke[stock],a=Math.atan2(leit[0][1]-z,leit[0][0]-x)+zw(-.5,.5),fx=x+cos(a)*zw(.03,.09),fz=z+sin(a)*zw(.03,.09);
  const steil=nr?.55:1.02,{kurve,start}=rute([ueber(fx,fz,-.045),ueber(fx+(leit[0][0]-fx)*steil,fz+(leit[0][1]-fz)*steil,leit[0][2]*.48),...leit.map(p=>ueber(...p))],dick,.004,small?7:nr?10:16,small?4:5,stock===2?-.5:-.15);
  fuesse.push(start);belaube(kurve,.36,nr?.98:.72,.3);
  const l=kurve.getLength(),zahl=Math.round(l*(small?1.35:2.35));
  for(let k=0;k<zahl;k++){
   const f=.18+.56*(k+zw(.1,.9))/zahl,p=kurve.getPointAt(f),m=amOrt(p),lang=zw(.22,.46)*(1.15-f*.4),w=Math.atan2(p.z-m.z,p.x-m.x)+zw(-1.5,1.5),r=V(cos(w),0,sin(w));
   const ende=p.clone().addScaledVector(r,lang*.85).addScaledVector(up,lang*zw(-.15,.4)),knick=p.clone().addScaledVector(r,lang*.42).addScaledVector(up,lang*zw(.2,.34));
   if([knick,ende].some(q=>!erlaubt(q)||offen(q)))continue;
   zweige.push([rute([p,knick,ende],.0075*(1.2-f*.5),.003,small?2:4,3,.35).kurve,f])
  }
  if(!nr)for(const [s,g] of [[0,.023],[.012,.021],[.047,.023],[.064,.02],[.118,.022]])hagebutte(kurve.getPointAt(1-s/l),g)
 });
 // Jeder vierte untere Zweig bleibt kahl.
 let tief=0;for(const [k,f] of zweige)if(f>.45||++tief%4)belaube(k,.12,.99,.35);
 [[14,3],[30,2],[42,3]].forEach(([i,n])=>{const k=zweige[i%zweige.length][0];for(let j=0;j<n;j++)hagebutte(k.getPointAt(1-j*zw(.05,.09)),zw(.015,.019))});

 // Blattbogen 512²: oben vier Fiederblätter, unten zwei Zweige. Farbe, Höhe, Rauheit und Maske entstehen aus derselben Zeichnung.
 function bogen(art){
  folge=77;
  const grund={farbe:'#506d25',hoehe:'#808080',rauh:'#cccccc',maske:'#000'}[art],grau=v=>`rgb(${v},${v},${v})`;
  return canvas(512,512,g=>{
   g.fillStyle=grund;g.fillRect(0,0,512,512);g.lineCap=g.lineJoin='round';
   function strich(c,w,...p){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(p[0],p[1]);g.quadraticCurveTo(...p.slice(2));g.stroke()}
   const stiel={farbe:'#7f6a45',hoehe:'#c0c0c0',rauh:grau(232),maske:'#fff'}[art];
   function blaettchen(x,y,w,l){
    const ton=wahl(['#4f6d22','#5b7a2a','#486426','#668434','#536f26']),warm=wurf()<.06,rauh=Math.round(warm?124:zw(165,205));
    g.save();g.translate(x,y);g.rotate(w);g.beginPath();g.moveTo(0,0);
    // Gesägter Rand: jeder Zahn springt nach außen und fällt zur Spitze hin zurück.
    const rand=(s,f,aus)=>g.lineTo(s*l*.33*Math.pow(sin(pi*Math.pow(f,.78)),.8)*aus,-l*f);
    for(let k=1;k<9;k++){rand(1,k/9,1.06);rand(1,k/9+.025,.92)}g.lineTo(0,-l);for(let k=8;k>0;k--){rand(-1,k/9+.025,.92);rand(-1,k/9,1.06)}g.closePath();
    const c={farbe:warm?'#86703a':ton,hoehe:'#a0a0a0',rauh:grau(rauh),maske:'#fff'}[art];
    g.fillStyle=g.strokeStyle=c;g.lineWidth=2.5;if(art==='farbe')g.stroke();g.fill();
    if(art!=='maske'){
     const ader={farbe:'rgba(140,158,72,.5)',hoehe:'#585858',rauh:grau(218)}[art];
     g.clip();strich(ader,l*.035+.6,0,0,0,-l*.5,0,-l);
     for(let k=1;k<6;k++)for(const s of [-1,1])strich(ader,l*.014+.5,0,-l*k*.145,s*l*.18,-l*(k*.145+.08),s*l*.33,-l*(k*.145+.23))
    }
    g.restore()
   }
   function fieder(x,y,w,l,paare){
    g.save();g.translate(x,y);g.rotate(w);strich(stiel,l*.018+1,0,0,l*.02,-l*.3,0,-l*.6);
    for(let k=0;k<paare;k++)for(const s of [-1,1])blaettchen(0,-l*(.2+k*.36/paare+zw(-.01,.01)),s*zw(1.02,1.24),l*zw(.27,.31)*(1-.06*Math.abs(k-1)));
    blaettchen(0,-l*.58,zw(-.08,.08),l*.36);g.restore()
   }
   for(let i=0;i<4;i++)fieder(64+128*i,253,0,248,i%2?2:3);
   for(let i=0;i<2;i++){
    const x=128+256*i;strich(stiel,4,x,509,x+(i?-22:22),400,x,300);
    for(let k=0;k<7;k++)fieder(x+(i?-1:1)*8*sin(k/6*pi),490-k*29,(k%2?1:-1)*zw(.6,1.15),zw(98,118),k%3?2:3);
    fieder(x,312,zw(-.1,.1),52,2)
   }
  })
 }
 const farbe=bogen('farbe'),rauh=bogen('rauh'),maske=bogen('maske'),relief=bogen('hoehe');
 farbe.colorSpace=T.SRGBColorSpace;
 {const g=relief.image.getContext('2d'),bild=g.getImageData(0,0,512,512),h=bild.data.filter((_,i)=>i%4===0),n=V(0,0,0);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const k=y*512+x,an=(a,b)=>h[(y+b&511)*512+(x+a&511)]/255;
   n.set((an(-1,0)-an(1,0))*2,(an(0,1)-an(0,-1))*2,1).normalize();
   for(let i=0;i<3;i++)bild.data[k*4+i]=127.5+127.5*n.getComponent(i)
  }
  g.putImageData(bild,0,0)}
 for(const t of [farbe,rauh,maske,relief])t.anisotropy=small?2:6;

 // Ein harter Schnitt an der Maske flimmert vor der hellen Wand. Die volle Fassung glättet mehrfach: Der Blattrand deckt dort nur einen Teil der Proben.
 function weicherRand(m){
  m.alphaToCoverage=true;
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader
   .replace('#include <alphatest_fragment>','diffuseColor.a=clamp((diffuseColor.a-alphaTest)/max(fwidth(diffuseColor.a),.0001)+.5,0.,1.);if(diffuseColor.a<.01)discard;')
   .replace('#include <opaque_fragment>',T.ShaderChunk.opaque_fragment.replace('diffuseColor.a = 1.0;',''))};
  m.customProgramCacheKey=()=>'heckenlaub'
 }
 const gruppe=new T.Group();gruppe.name='kirchhecke';Object.assign(gruppe.userData,{fuesse,stoecke});
 const zweifeld=canvas(8,4,g=>{g.fillStyle='rgb(230,230,230)';g.fillRect(0,0,4,4);g.fillStyle='rgb(115,115,115)';g.fillRect(4,0,4,4)});
 for(const [name,n,stoff] of [['holz',holz,{roughnessMap:zweifeld}],['laub',laub,{map:farbe,alphaMap:maske,alphaTest:.45,normalMap:relief,roughnessMap:rauh,normalScale:new T.Vector2(.6,.6),side:T.DoubleSide,envMapIntensity:.6}]]){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(n.ort,3));g.setAttribute('color',new T.Float32BufferAttribute(n.farbe,3));g.setAttribute('uv',new T.Float32BufferAttribute(n.uv,2));g.setIndex(n.index);g.computeVertexNormals();
  // Das Laub folgt im Licht zur Hälfte der Form des Strauchs, sonst funkelt jede Karte für sich.
  const a=g.attributes.normal,q=V(0,0,0);n.aussen.forEach((o,i)=>{q.fromBufferAttribute(a,i);q.addScaledVector(o,q.dot(o)<0?-.9:.9).normalize();a.setXYZ(i,q.x,q.y,q.z)});
  const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:1,...stoff}));m.name=name;if(name==='laub'&&!small)weicherRand(m.material);m.castShadow=m.receiveShadow=true;gruppe.add(m)
 }
 scene.add(gruppe)
}
export {kirchhecke};
