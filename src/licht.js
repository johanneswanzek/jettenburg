'use strict';
// Bildausgabe mit Kontaktschatten und Hintergrundunschärfe im Gespräch. Wichtige Namen: paint, cull.
// Depth-based contact shadows. Full resolution for PC, bypassed in the power-saving profile.
import './markttuch.js';
import {zeigeKleinkram} from './kleinkram.js';
import {$,T,V,cam,himmel2,pi,renderer,scene,sky,small,sun} from './welt.js';
import {richteRauch} from './rauch.js';
import {villagers} from './leben.js';
import {bauteile} from './siedlung.js';
import {wiesenhalme,wiesenkarten} from './wiese.js';
import {cameraFocus,kameraAnteil,nahbildGewicht} from './regie.js';
import {factor,knapp} from './spiel.js';
import {fuehreRegen} from './regen.js';
const post=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
let framebuffer,screenScene,screenCam,ao,nachbearbeitet=false;
if(post){
 framebuffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:small?0:4,minFilter:small?T.LinearFilter:T.LinearMipmapLinearFilter});
 screenScene=new T.Scene();screenCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
 ao=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{depthFocus:{value:0},closeUp:{value:0},picture:{value:framebuffer.texture},depth:{value:framebuffer.depthTexture},size:{value:new T.Vector2()},lens:{value:new T.Vector2()}},
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`
 uniform sampler2D picture,depth;
 uniform vec2 size,lens;uniform float depthFocus,closeUp;
 varying vec2 v;
 float zAt(vec2 uv){return 27.9/(620.-texture2D(depth,uv).r*619.955);}
 vec3 pointAt(vec2 uv){float z=zAt(uv);return vec3((uv*2.-1.)*z*lens,-z);}
 float front=0.;
 vec2 texel(vec2 q){return (clamp(q,vec2(0.),size-1.)+.5)/size;}
 float horizon(vec3 p,vec3 norm,vec2 offset,float rad){
  vec3 q=pointAt(v+offset);front=min(front,-q.z);q-=p;float r=dot(q,q);
  return max(0.,dot(q,norm)*inversesqrt(r+.000001)-.115)*max(0.,1.-r/(rad*rad));
 }
 // Schritt auf derselben Fläche zum Nachbarn, je Achse zu der Seite, deren Tiefe sich geradlinig bis hierher fortsetzt.
 // dFdx und dFdy griffen an Kanten über die Kante hinweg: Die Normale kippte, und einzelne Bildpunkte wurden fast schwarz.
 vec3 flanke(vec3 p,vec2 d){
  float m=texture2D(depth,v).r;
  float a=abs(2.*texture2D(depth,v+d).r-texture2D(depth,v+2.*d).r-m),b=abs(2.*texture2D(depth,v-d).r-texture2D(depth,v-2.*d).r-m);
  return a < b?pointAt(v+d)-p:p-pointAt(v-d);
 }
 void main(){
  vec3 rgb=textureLod(picture,v,0.).rgb,raw=rgb;float contact=1.,soft=0.;
  vec3 p=pointAt(v);
  // Ganz nah sind Haare und Bart eine raue Fläche: Aus einem Bildpunkt Abstand kämen zufällige Normalen und schwarze Sprenkel. Dort zählt die grobe Form.
  float ganznah=1.-smoothstep(1.2,3.,-p.z),schritt=1.+6.*ganznah;
  vec3 norm=normalize(cross(flanke(p,vec2(schritt/size.x,0.)),flanke(p,vec2(0.,schritt/size.y))));
  p*=1.+.007*ganznah/p.z;
  if(p.z> -55.){
   float radius=clamp(-p.z*.074,.16,.9);
   float pix=clamp(radius*size.y/(-2.*lens.y*p.z),3.,55.);
   float sum=0.;front=-p.z;
   // Ganz nah zeigten feste Probenrichtungen Stufen je Probe, etwa am Hals über dem Kragen. Dort dreht jeder Bildpunkt den Stern etwas weiter.
   float dreh=6.2832*fract(52.9829*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))))*ganznah;
   vec2 spin=vec2(cos(dreh+.7854),sin(dreh+.7854));
   for(int i=0;i<10;i++){
    float q=(float(i)+1.)*.095;
    vec2 delta=spin*(1.+5.*ganznah+pix*q*q)/size;
    sum+=horizon(p,norm,delta,radius)+horizon(p,norm,-delta,radius);
    spin=mat2(-.737,.676,-.676,-.737)*spin;
   }
   contact=exp(-.30*sum*mix(1.,.7,ganznah)*(1.-smoothstep(28.,55.,-p.z)));rgb*=contact;
  }
  if(closeUp>0.){
   // Nahbild: zwölf feste Proben. Die scharfe Ebene gibt keine Farbe ab: An der Figur kommen Tiefe und Farbe vom selben Texel.
   soft=smoothstep(.35,1.85,-p.z-depthFocus)*closeUp;
   if(soft>0.){
    float reach=5.4*soft*size.y/720.,level=max(0.,log2(reach*.6)),total=1.,limit=depthFocus+.65,near=limit,k[12];vec2 way[12];
    vec2 here=floor(gl_FragCoord.xy);
    // Die Kantenglättung mischt die Figur in Texel, die schon die Tiefe dahinter melden. Nahe der Figur und ab 55 m, wo front fehlt, zählt deshalb auch die Tiefe weiter außen, so weit eine verkleinerte Stufe greift.
    for(int f=0;f<12;f++){
     float a=f<4?float(f)*1.5707963:float(f)*.7853982+.3926991;
     vec2 dir=vec2(cos(a),sin(a));way[f]=dir*(f<4?.43*reach:reach);
     float z=zAt(texel(here+floor(way[f]+.5)));
     if(front<limit)z=min(z,zAt(texel(here+floor(way[f]+dir*max(4.,reach*.85)+.5))));
     near=min(near,z);k[f]=smoothstep(.35,.65,z-depthFocus);
    }
    // Abseits der Figur liest jede Probe eine verkleinerte Stufe des Bildes. Zwölf einzelne Texel ließen schmale helle Dinge in Punkte und Striche zerfallen.
    vec3 acc=near<limit?raw:textureLod(picture,v,level).rgb;
    for(int f=0;f<12;f++){
     vec3 c=textureLod(picture,near<limit?texel(here+floor(way[f]+.5)):v+way[f]/size,near<limit?0.:level).rgb;
     // Neben der Figur: Ein Texel an ihrem Rand trägt durch die Kantenglättung schon ihre Farbe und zählt nicht mit, sonst stünde ihr Umriss zwölfmal schwach im Hintergrund.
     // Wo ringsum frei ist, liest die Probe eine verkleinerte Stufe. Einzelne Texel vervielfachten jede Dachkante.
     if(near<limit&&k[f]>0.){
      vec2 ort=here+floor(way[f]+.5);
      float rand=min(min(zAt(texel(ort+vec2(2.,0.))),zAt(texel(ort-vec2(2.,0.)))),min(zAt(texel(ort+vec2(0.,2.))),zAt(texel(ort-vec2(0.,2.))))),frei=smoothstep(.2,.5,rand-depthFocus);
      k[f]*=frei+.002;c=mix(c,textureLod(picture,v+way[f]/size,min(level,1.2)).rgb,frei);
     }
     acc+=c*k[f];total+=k[f];
    }
    // Die Kontaktabsenkung bleibt beim scharfen Anteil. Auf dem weichen Bild zöge sie harte dunkle Linien an jeder Kante nach.
    rgb=mix(rgb,acc/total,soft);
   }
  }else if(depthFocus>.03&&-p.z>depthFocus+.62){
   float blur=smoothstep(.62,4.,-p.z-depthFocus);
   vec2 px=vec2(0.,2.8*blur)*size.y/850.;
   vec3 acc=rgb;
   for(int f=0;f<11;f++){
    px=mat2(-.737,.676,-.676,-.737)*px;vec2 pt=v+px*(.29+float(f)*.092)/size;
    acc+=textureLod(picture,pt,0.).rgb;
   }
   rgb=mix(rgb,acc/12.,blur*.96);
  }
  if(closeUp>0.&&front<depthFocus+.65){
   // Umriss der Figur: Die Unschärfe ersetzt jeden Bildpunkt dahinter ganz, die Kantenglättung ginge verloren. Der Anteil der Figur in 3 mal 3 Punkten stellt sie wieder her.
   vec2 here=floor(gl_FragCoord.xy),raus=vec2(0.);vec3 figur=vec3(0.);float anteil=0.,eigen=1.-smoothstep(.35,.65,-p.z-depthFocus);
   for(int i=0;i<9;i++){
    vec2 o=vec2(float(i%3)-1.,float(i/3)-1.);float w=(2.-abs(o.x))*(2.-abs(o.y))/16.,da=1.-smoothstep(.35,.65,zAt(texel(here+o))-depthFocus);
    anteil+=w*da;figur+=w*da*textureLod(picture,texel(here+o),0.).rgb;raus+=o*(1.-da);
   }
   if(anteil>.01&&anteil<.99){
    vec3 hinten=eigen<.5?rgb:textureLod(picture,v+normalize(raus+.001)*3.5/size,1.2).rgb;
    rgb=mix(rgb,mix(hinten,eigen<.5?figur/anteil:rgb,anteil),closeUp);
   }
  }
  float l=dot(rgb,vec3(.2126,.7152,.0722));
  rgb=mix(vec3(l),rgb,.97);
  rgb*=mix(vec3(.96,.985,1.05),vec3(1.04,1.01,.95),smoothstep(.02,.8,l));
  if(soft<1.){
   vec3 detail=(textureLod(picture,v+vec2(1./size.x,0.),0.).rgb+textureLod(picture,v-vec2(1./size.x,0.),0.).rgb+
                textureLod(picture,v+vec2(0.,1./size.y),0.).rgb+textureLod(picture,v-vec2(0.,1./size.y),0.).rgb)*.25;
   rgb+=clamp(textureLod(picture,v,0.).rgb-detail,vec3(-.052),vec3(.092))*.10*(1.-soft);
  }
  rgb=max(rgb,vec3(0.))+.003;
  rgb*=1.-.07*smoothstep(.22,.74,length(v-.5));
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
 screenScene.add(new T.Mesh(new T.PlaneGeometry(2,2),ao))
}
let prevOrigin=V(800,0,800),prevFacing=V(0,0,0),lookVector=V(0,0,0),rangeObjects=[],qualityLevel=0;
function cull(){
 let low=$('quality').value==='low'||$('quality').value==='auto'&&(small||knapp||factor<.67),stufe=low?($('quality').value==='auto'&&knapp?2:1):0;
 cam.getWorldDirection(lookVector);
 if(cam.position.distanceToSquared(prevOrigin)>3.2||stufe!==qualityLevel||low&&lookVector.dot(prevFacing)<.95){
  prevFacing.copy(lookVector);
  const spread=Math.cos(Math.atan(Math.tan(cam.fov*pi/360)*Math.max(cam.aspect,1))+.48);
  const forward=Math.hypot(lookVector.x,lookVector.z);
  prevOrigin.copy(cam.position);qualityLevel=stufe;
  for(let m of rangeObjects){
   let count=0,b=m.userData;
   const teil=!low?1:stufe===2&&b.weit<70?.5:.643,radius=b.r*teil,ab=(b.ab*teil)**2;   // Bäume und Fachwerk springen auch knapp nicht auf. weit: Sichtweite samt Fernform, damit beide am selben Kreis wechseln.
   for(let block of b.blocks){
    if((block.x-cam.position.x)**2+(block.z-cam.position.z)**2>(radius+20)**2)continue;
    for(let [matrix,c] of block.items){
     let el=matrix.elements,dx=el[12]-cam.position.x,dz=el[14]-cam.position.z;
     let r2=dx*dx+dz*dz;
     if(r2>radius*radius||r2<ab)continue;
     // Keep a full circle of shadow casters around the player.
     if(low&&r2>144&&forward>.57&&(dx*lookVector.x+dz*lookVector.z)<Math.sqrt(r2)*spread*forward-3)continue;
     m.setMatrixAt(count,matrix);m.setColorAt(count,c);count++
    }
   }
   m.count=count;m.visible=count>0;m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true
  }
  zeigeKleinkram(cam.position.x,cam.position.z,low?(stufe===2?.5:.643):1);
  for(let f of scene.children)if(f.isSprite)f.visible=!low&&f.position.distanceToSquared(cam.position)<1500;
  for(let m of bauteile){
   const b=m.geometry.boundingSphere,d=cam.position.distanceTo(b.center)-b.radius;
   m.visible=d<(low?138:253);m.castShadow=d<79
  }
  // Die Karten in der Ferne dünnen sanfter aus, sonst wird die Wiese dort kahl.
  for(const [g,teil] of [[wiesenhalme,[1,.45,.2]],[wiesenkarten,[1,.7,.4]]])if(g)g.instanceCount=Math.round(g.attributes.zelle.count*teil[stufe]);
  sun.shadow.autoUpdate=!low;
 }
 for(let v of villagers)v.root.visible=v.root.position.distanceToSquared(cam.position)<(low?1600:4900);
 if(low&&renderer.info.render.frame%4===0)sun.shadow.needsUpdate=true
}
// Von Hand zurückgesetzt, damit renderer.info Schatten, Szene und Nachbearbeitung zusammenzählt.
renderer.info.autoReset=false;
function paint(){
 himmel2.position.copy(sky.position);
 cull();renderer.info.reset();fuehreRegen();richteRauch();
 const quality=$('quality').value;
 nachbearbeitet=post&&(quality==='high'||(!small&&quality==='auto'&&factor>.62));
 if(nachbearbeitet){
  const nah=small||quality==='auto'&&factor<.80?0:nahbildGewicht();
  let w=renderer.domElement.width,h=renderer.domElement.height;
  // Der Fokus bleibt nach dem Nahbild länger stehen. Ohne Gewicht gilt für den alten Filter weiter seine Schwelle.
  // Der weiche Schattenrand ist aus der Nähe ein Korn aus Einzelproben.
  sun.shadow.radius=2-1.2*nah;
  ao.uniforms.closeUp.value=nah;ao.uniforms.depthFocus.value=nah>0||kameraAnteil>.7?cameraFocus.value:0;
  framebuffer.setSize(w,h);ao.uniforms.size.value.set(w,h);
  ao.uniforms.lens.value.set(1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5]);
  // Beim Anlegen braucht die Textur alle Stufen, sonst bleibt das Bild schwarz. Neu gerechnet werden sie nur fürs Nahbild.
  framebuffer.texture.generateMipmaps=true;renderer.setRenderTarget(framebuffer);framebuffer.texture.generateMipmaps=nah>0;
  renderer.render(scene,cam);renderer.setRenderTarget(null);
  renderer.render(screenScene,screenCam)
 }else renderer.render(scene,cam)
}
export {ao,cull,framebuffer,nachbearbeitet,paint,post,prevOrigin,qualityLevel,rangeObjects,screenCam,screenScene};
