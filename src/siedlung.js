'use strict';
// Übrige Häuser aus Kataster-Umrissen samt Kollision. Wichtige Namen: siedlung, hausTest, inHauswand, einzelbau.
// X nach Osten, Z nach Süden, Y Höhe. Die fünf fotografisch modellierten Häuser haben eigene Kollisionen.
import './hecke.js';
import {baueHausTest,trifft} from './kollision.js';
import {C,H,T,V,beam,boards,box,clamp,cos,dist,frame,here,houses,pick,pole,rand,range,roads,scene,seed,setzeWelt,sin,small,smoke} from './welt.js';
import {obj} from './details.js';
import {FASSADE} from './fassade.js';
import {fenster,sohlspur} from './fenster.js';
import {PUTZ,ashlar,brace,clay,footprints,holz,lime,mossRoof,oak,pane,plank,quarry,rail,rubble,simpleDoor,stud,terra} from './ort.js';
import {gaststube} from './alltag.js';
import {dachStoff,firstziegel,stirnNormalen,ziegelflaeche} from './dach.js';
const einzelbau=new Set([35404726,35404730,35404731,35538707,76765563]);
const bauteile=[],hausTest=baueHausTest(KAT.buildings,einzelbau);
// Nur Hauswände, für den Schall: Kataster und die fünf Einzelbauten. Bänke und Zäune in `obstacles` schlucken keine Stimme.
let hauswaende=null;
function inHauswand(x,z){
 hauswaende??=footprints.map(([x,z,a,w,d])=>({x,z,r:w/2,t:d/2,s:sin(a),c:cos(a)}));
 return trifft(x,z,.04,hausTest,hauswaende)
}
function siedlung(){
 const saved=seed,tiles=new Map(),materials=new Map();
 function put(mat,tint,a,b,c){
  const key=mat.id+'_'+Math.floor((a[0]+b[0]+c[0])/345)+'_'+Math.floor((a[2]+b[2]+c[2])/345);
  if(!tiles.has(key))tiles.set(key,{mat,pos:[],uv:[],rgb:[],oben:[]});
  let t=tiles.get(key);
  for(let [x,y,z,u,v,f=1,oben=y+99] of [a,b,c]){t.oben.push(oben);t.pos.push(x,y,z);t.uv.push(u,v);t.rgb.push(tint.r*f,tint.g*f,tint.b*f)}
 }
 function crossing(a,b,sa,sb){
  const f=sa/(sa-sb);
  return [a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])]
 }
 // The longest dimension of the minimum-area bounding rectangle supplies the ridge direction.
 for(const [id,type,address,p] of KAT.buildings){
  if(einzelbau.has(id))continue;
  setzeWelt.seed(id);
  let min=Infinity,ux,uz,x,z,width,length;
  for(let i=0;i<p.length;i++){
   let [a,b]=p[i],[c,d]=p[(i+1)%p.length],L=dist(a-c,b-d);if(L<.56)continue;
   let dx=(c-a)/L,dz=(d-b)/L,X=p.map(([m,n])=>m*dx+n*dz),Z=p.map(([m,n])=>n*dx-m*dz);
   let lo=Math.min(...X),hi=Math.max(...X),bot=Math.min(...Z),top=Math.max(...Z);
   let w=hi-lo,h=top-bot;
   if(w*h>=min-.005)continue;
   min=w*h;length=Math.max(w,h);width=Math.min(w,h);
   x=((hi+lo)*dx-(top+bot)*dz)*.5;z=((hi+lo)*dz+(top+bot)*dx)*.5;
   ux=w>=h?dx:-dz;uz=w>=h?dz:dx
  }
  if(!width)continue;
  const inn=id===79293715,y=H(x,z),central=dist(x+13,z)<87||inn,
   barn=(!address&&(!['house','residential'].includes(type)))||width<3.6||min<26,
   tall=inn||!barn&&min>65&&rand()>.21,
   e=barn?range(2.42,3.8):tall?range(5.15,6.12):range(3.13,3.91),
   lift=Math.min(width*range(.34,.567),6.39),ridge=e+lift,
   span=([a,b])=>(b-z)*ux-(a-x)*uz,along=([a,b])=>(a-x)*ux+(b-z)*uz,
   // Der First hängt durch, Traufe und Giebel bleiben auf der Wand.
   senke=(a,s)=>sack*Math.max(0,1-(2*a/length)**2)*Math.max(0,1-2*s/width),
   ry=q=>ridge-Math.abs(span(q))*lift*2/width-senke(along(q),Math.abs(span(q))),
   plaster=pick([0xffedd5,0xe6d2b4,0xfffbdf,0xe9d9c3,0xead0ab,0xebe0cb,0xfaeeda]),
   post=pick(inn?[0x784c35,0x643e34,0x74503a,0x824437,0x4c3b2e,0x69402d]:[0x80654b,0x67533f,0x8a7052,0x6e4d3c,0x574839,0x725c46]),paint=pick([0x446353,0x6a362d,0x39504a,0x695030,0x763e36]),
   fach=!barn&&rand()>.18,
   baseMat=barn?boards:lime,col=C(barn?pick([0xa18d76,0xb3a28c,0x8b7a66]):plaster),
   rm=pick([clay,clay,terra,mossRoof]),tint=C(pick([0xd2bfae,0xcfa892,0xe2ccb6,0xaa9a8a,0xc6b2a6])),
   nah=!small&&dist(x+33,z+12)<78,sack=nah?Math.min(.11,length*.0075):0,scale=1+.48/Math.max(3,width);
  const hang=Math.hypot(1,2*lift/width),neig=2*lift/width;
  // Cut each triangle on the ridge, even on L-shaped and concave plans.
  function roofPt(q){
   return [x+(q[0]-x)*scale,y+ry(q)+.025,z+(q[1]-z)*scale,along(q),Math.abs(span(q))*hang]
  }
  for(const tri of T.ShapeUtils.triangulateShape(p.map(([a,b])=>new T.Vector2(a,b)),[])){
   for(let side of [-1,1]){
    let poly=[];
    for(let i=0;i<3;i++){
     let a=p[tri[i]],b=p[tri[(i+1)%3]],sa=side*span(a),sb=side*span(b);
     if(sa>=0)poly.push(roofPt(a));
     if((sa>0&&sb<0)||(sa<0&&sb>0))poly.push(roofPt(crossing(a,b,sa,sb)))
    }
    // roofPt() trägt die Senke der Ecken schon in sich. ziegelflaeche() zieht sie dazwischen ab, dort also ohne Ecken rechnen.
    if(poly.length>2){
     for(const q of poly)q[1]+=senke(q[3],q[4]/hang);
     ziegelflaeche(poly,[-uz*side*neig/hang,1/hang,ux*side*neig/hang],(...e)=>put(rm,tint,...e),(a,s)=>senke(a,s/hang),nah)
    }
   }
  }
  if(nah)here(x,y+.03,z,Math.atan2(ux,uz),()=>{
   setzeWelt.region('stud');
   const eigen=baueHausTest([[id,type,address,p]],new Set());
   // Bei winkligen Grundrissen liegt nur dort First, wo auch Haus darunter ist.
   // Das Dach steht um `scale` über, `scale` zurückgerechnet liegt die Prüfung auf dem Grundriss.
   firstziegel(rm,tint,length*scale,s=>eigen(x+ux*s/scale*.995,z+uz*s/scale*.995,.01)?ridge-senke(s/scale,0):null)
  });
  let frontSide=-1,best=Infinity,walls=[];
  for(let i=0;i<p.length;i++){
   let a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1],l=dist(dx,dz);if(l<.012)continue;
   let X=(a[0]+b[0])/2,Z=(a[1]+b[1])/2,ax=dz/l,az=-dx/l,angle=Math.atan2(ax,az);
   let s=span(a),t=span(b),parts=[a,b];if(s*t<-.00001)parts.splice(1,0,crossing(a,b,s,t));
   for(let j=1;j<parts.length;j++){
    let A=parts[j-1],B=parts[j],u=dist(a[0]-A[0],a[1]-A[1]),v=dist(a[0]-B[0],a[1]-B[1]);
    let pt=(q,k,h,f)=>[q[0],y+h,q[1],k/2.45,h/2.45,f,y+ry(q)];
    let row=(h1,h2,h3,h4,m,c,f1,f2)=>{
     let a=pt(A,u,h1,f1),b=pt(A,u,h2,f2),c1=pt(B,v,h3,f2),d=pt(B,v,h4,f1);
     put(m,c,a,b,c1);put(m,c,a,c1,d)
    };
    row(-1.26,.42,.42,-1.26,rubble,C(0xb9ac9a),.26,.82);
    row(.42,1.3,1.3,.42,baseMat,col,.53,1);
    row(1.3,ry(A),ry(B),1.3,baseMat,col,1,.78);
    setzeWelt.region('stud');
    let r=roofPt(A),q=roofPt(B);r[1]-=.072;q[1]-=.072;
    if(v-u>.075)beam(r.slice(0,3),q.slice(0,3),.172,oak,post,.151)
   }
   if(l<1.38||hausTest(X+ax*.66,Z+az*.66,.2,p))continue;
   walls.push({X,Z,angle,l,ax,az});
   if(l<2.1)continue;
   let cost=30-Math.min(11,l)*.48;
   for(let [,w,line] of roads){
    for(let k=1;k<line.length;k++){
     let [m,n]=line[k-1],u=line[k][0]-m,v=line[k][1]-n,f=clamp(((X-m)*u+(Z-n)*v)/(u*u+v*v||1),0,1);
     let da=m+f*u-X,db=n+f*v-Z;
     if(da*ax+db*az>0)cost=Math.min(cost,dist(da,db)-w*.76+Math.abs(da*az-db*ax)*.53)
    }
   }
   if(cost<best){best=cost;frontSide=walls.length-1}
  }
  for(let [k,{X,Z,angle,l,ax,az}] of walls.entries()){
   let door=inn?l>14.8&&az>.81&&ax>.42:k===frontSide,count=inn&&door?5:Math.max(1,Math.floor(l/(barn?3.7:2.38))),step=l/count,gable=ry([X,Z])-e;
   // Die Balken stehen nur 3 bis 5 cm vor dem Gefach. Tür und Stufe bleiben, wo sie waren.
   const bund=.068;
   here(X-ax*bund,y,Z-az*bund,angle,()=>{
    setzeWelt.region('stud');rail(post,e-.078,l,.18);
    if(tall)rail(post,2.77,l,.192);
    if(nah&&Math.abs(az*ux-ax*uz)>.9){
     // Sparrenköpfe unter der Traufe.
     const traufe=ry([X,Z]),k=Math.max(2,Math.round(l/.82));
     for(let j=0;j<k;j++)box(oak,post,l*((j+.5)/k-.5),traufe-.10-.1*neig,.1,.105,.135,.42,Math.atan(neig))
    }
    if(fach||barn){
     for(let j=0;j<=count;j++)stud(post,-l/2+step*j,.32,e,.156);
     if(!barn)rail(post,.49,l,.122);
     if(gable>1.3){
      stud(post,0,e-.048,e+gable,.134);
      let h=ry([X+az*l*.31,Z-ax*l*.31])-e;
      if(h>.35)brace(post,-l*.31,e,0,e+Math.min(gable,.22*l));
      h=ry([X-az*l*.31,Z+ax*l*.31])-e;
      if(h>.35)brace(post,l*.31,e,0,e+Math.min(gable,.22*l))
     }
    }
    if(gable>2.25&&l>4.7&&!barn){
     setzeWelt.region('trim');
     for(let j of [-1,1])pane(j*.734,e+.92,.54,.81,0,0,post,2,bund);
     rail(post,e+.362,Math.min(l*.77,4.2),.114)
    }
    const floor=H(X,Z)-y;
    for(let i=0;i<count;i++){
     let u=step*(i+.5)-l/2;
     let enter=door&&i===Math.floor(count/2);
     if(enter)here(0,0,bund,0,()=>{
      setzeWelt.region('stud');
      const w=barn?Math.min(step-.3,2.55):1.24;
      simpleDoor(u,floor,w,Math.min(e-.15,2.28),paint);
      box(quarry,ashlar,u,floor-.088,.185,w+.27,.35,.61);
      if(!barn){
       setzeWelt.region('detail');
       for(let j of [-1,1])beam([u+j*.82,1.96,.14],[u+j*.82,2.42,.84],.074,oak,post);
       box(boards,0x956452,u,2.53,.61,2.18,.128,1.19,.281);
       box(clay,0xc0ad98,u,2.615,.61,2.23,.093,1.24,.281);
       if(central)obj('licht',u+.899,1.78,.292,.41);
       if(inn)gaststube(u,step)
      }
     });
     if(barn){
      if(!enter&&step>2.42)brace(post,u-step*.465,.43,u+step*.465,e-.21,.16);
      continue
     }
     for(let j=enter?1:0;j<(tall?2:1);j++){
      let m=j?2.77:0,v=m+(j?1.35:1.55),w=Math.min(.91,step*.41),h=j?1.21:1.09;
      setzeWelt.region('trim');
      // Ohne Fachwerk sitzt das Fenster in der Wand statt bündig mit den Balken.
      if(central&&step>1.89){const laden=step>2.48&&rand()<.52?paint:0;here(0,0,fach?0:bund-.1,0,()=>pane(u,v,w,h,laden,0,post,2,fach?bund:.1))}
      else{
       here(0,0,fach?0:bund-.1,0,()=>{fenster(u,v,w,h,0,post,2);sohlspur(u,v,w,h,fach?bund:.1)});
       if(step>2.4&&rand()<.34)for(let f of [-1,1])plank(paint,u+f*(w*.75+.1),v,w*.46,h+.12)
      }
      if(fach&&step>1.94){
       // Das Fenster sitzt zwischen Brust- und Sturzriegel. Streben enden auf Holz: unten am Pfosten, oben auf dem Brustriegel.
       const brust=v-h*.5-.155,sturz=v+h*.5+.165,seite=i<count*.5?-1:1,fuss=m?2.86:.55;
       holz(post,u,brust,.052,step,.115,.13);
       if(sturz<(j||!tall?e-.2:2.62))holz(post,u,sturz,.052,step,.115,.13);
       for(const k of j?[-1,1]:[seite])brace(post,u+k*(step*.5-.05),fuss,u+k*w*.32,brust-.04,.10)
      }
     }
    }
    if(!inn&&!barn&&door&&central&&l>5){
     // Reuse authored porch and planting details in a wall-aligned local frame.
     houses.push([X-ax*1.5,Z-az*1.5,angle,l,3])
    }
   })
  }
  if(!barn&&min>49){
   setzeWelt.region('stud');
   let b=V(x+ux*length*.17,y+ridge,z+uz*length*.17);
   if(!hausTest(b.x,b.z,.01))continue;
   here(b.x,b.y,b.z,Math.atan2(-uz,ux),()=>{
    box(rubble,0xc4a389,0,-.31,0,.63,2.89,.59);
    box(quarry,0xc4ad8b,0,1.11,0,.781,.199,.71);
    for(let j of [-.141,.141])pole(clay,0xa4765d,j,1.32,0,.122,.31);
    // `ort` entscheidet wie bisher, welche Häuser rauchen. Der Rauch selbst kommt aus einem der beiden Rohre, `auslass` ist dessen Oberkante.
    if(central&&rand()<.32)smoke.push({id,ort:b.clone().add(V(0,1.4,0)),auslass:V(id%2?-.141:.141,1.32+.31/2,0).applyMatrix4(frame)})
   })
  }
 }
 for(let {mat,pos,uv,rgb,oben} of tiles.values()){
  let g=new T.BufferGeometry();
  for(let [n,a,s] of [['position',pos,3],['uv',uv,2],['color',rgb,3],['oben',oben,1]])g.setAttribute(n,new T.Float32BufferAttribute(a,s));
  g.computeVertexNormals();g.computeBoundingSphere();
  if([clay,terra,mossRoof].includes(mat)){materials.set(mat,dachStoff(mat));stirnNormalen(uv,g.attributes.normal.array)}
  if(!materials.has(mat)){
   let m=mat.clone();m.vertexColors=true;m.side=T.DoubleSide;
   // Putz verwittert, Scheunen sind verbrettert. Beides braucht den Ort in der Welt.
   const alter=mat===lime?'verwittert':mat===boards?'verbrettert':'';
   m.onBeforeCompile=s=>{s.fragmentShader=(alter?'varying float traufe;varying vec3 localPoint,wandNormale;\n'+FASSADE:'')+s.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n '+(mat===lime?PUTZ:'')+'\n '+(m.roughnessMap?'diffuseColor.rgb*=mix(.45,1.0,texture2D(roughnessMap,vMapUv).r);':'')+(alter?'\n diffuseColor.rgb='+alter+'(diffuseColor.rgb,localPoint,wandNormale'+(mat===lime?',traufe-localPoint.y':'')+');':''));
    if(alter)s.vertexShader='attribute float oben;varying float traufe;varying vec3 localPoint,wandNormale;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localPoint=position;wandNormale=normal;traufe=oben;')};
   m.customProgramCacheKey=()=>'siedlung_'+(mat===lime?'putz':mat===boards?'bretter':m.roughnessMap?'rest':'glatt');
   materials.set(mat,m)
  }
  let m=new T.Mesh(g,materials.get(mat));m.receiveShadow=m.castShadow=true;scene.add(m);bauteile.push(m)
 }
 setzeWelt.region('core');setzeWelt.seed(saved)
}
export {bauteile,einzelbau,hausTest,inHauswand,siedlung};
