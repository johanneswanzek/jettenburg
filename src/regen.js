'use strict';
// Regen: Streifen rund um die Kamera in einem Zeichenaufruf und eine Höhenkarte von oben, damit unter Dächern keiner fällt. Wichtige Namen: fuehreRegen, unterDach.
import {LUFTWERT,wetterwerte} from './luft.js';
import {T,V,cam,renderer,scene,small,tickUniform} from './welt.js';
import {villagers} from './leben.js';
// Der Kasten um die Kamera in Metern und die Karte darüber. Sie deckt REGENWEITE Meter ab und entsteht neu, wenn der Spieler REGENRUECKEN Meter weiter ist.
const REGENKASTEN=V(16,12,16),REGENWEITE=128,REGENRUECKEN=16,REGENEBENE=3,REGENGRUND=-30,REGENHOEHE=100;
// Liegt über der Kamera ein Dach? Falsch, bis die Grafikkarte zum ersten Mal geantwortet hat.
let unterDach=false,regenHoehen=null,regenNetz=null,regenWarm=false,regenKarten=0,dachGefragt=-Infinity,dachWartet=false;
// Mitte der Höhenkarte (x, z). Fern jedes Orts, bis es eine gibt.
const regenMitte={value:new T.Vector2(1e6,1e6)},regenBild={value:null},regenStelle=new T.Vector2(),dachStelle=new T.Vector2();
function baueRegen(){
 const n=small?300:2200,ort=new Float32Array(n*4);
 let s=7127;const wurf=()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
 for(let i=0;i<n;i++)ort.set([wurf()*REGENKASTEN.x,wurf()*REGENKASTEN.y,wurf()*REGENKASTEN.z,(i+.5)/n],i*4);
 const form=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
 form.instanceCount=n;form.setAttribute('ort',new T.InstancedBufferAttribute(ort,4));
 regenNetz=new T.Mesh(form,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{...LUFTWERT,seconds:tickUniform,mitte:regenMitte,hoehenbild:regenBild,kasten:{value:REGENKASTEN}},
  vertexShader:`
  attribute vec4 ort;uniform vec4 wetterwerte;uniform float seconds;uniform vec2 mitte;uniform sampler2D hoehenbild;uniform vec3 kasten;
  varying vec2 lage;varying float deckung,breit;flat varying float eigen;
  void main(){
   // Jeder Schleier trägt acht Tropfen, fällt mit eigenem Tempo, leicht mit dem Wind, und kommt am anderen Rand des Kastens wieder herein.
   vec3 zug=vec3(1.9,-1.,-.5)*vec3(1.,8.5+2.5*fract(ort.w*37.7),1.)*seconds;
   vec3 ecke=cameraPosition-kasten*vec3(.5,.45,.5),p=mod(ort.xyz+zug-ecke,kasten)+ecke;
   vec2 k=(p.xz-mitte)/${REGENWEITE.toFixed(1)}+.5;vec2 h=texture2D(hoehenbild,k).rg;
   float dach=(h.r+h.g/255.)*${REGENHOEHE.toFixed(1)}+${REGENGRUND.toFixed(1)};
   bool frei=ort.w<wetterwerte.z&&(p.y-.6>dach||any(greaterThan(abs(k-.5),vec2(.5))));
   vec3 fall=normalize(vec3(.2,-1.,-.053)),blick=p-cameraPosition;float weit=length(blick);
   vec3 seite=normalize(cross(fall,blick));
   deckung=smoothstep(.7,2.,weit)*(1.-smoothstep(6.5,9.,weit));lage=position.xy+.5;breit=.03+.011*weit;eigen=ort.w;
   p+=seite*position.x*.7-fall*position.y*1.2;
   gl_Position=frei?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);
  }`,
  fragmentShader:`
  uniform vec3 luftKuehl;varying vec2 lage;varying float deckung,breit;flat varying float eigen;
  void main(){
   float s=lage.x*8.,spalte=floor(s),h=fract(sin(spalte*12.99+eigen*4378.5)*437.58),x=abs(fract(s)-.5);
   float y=(lage.y-h*.6)/.4;
   if(y<0.||y>1.)discard;
   gl_FragColor=vec4(luftKuehl*1.8,deckung*.24*(1.-smoothstep(breit*.2,breit,x))*4.*y*(1.-y));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`}));
 regenNetz.frustumCulled=false;regenNetz.renderOrder=3;regenNetz.name='regen';regenNetz.onAfterRender=()=>{regenWarm=true};scene.add(regenNetz)
}
// Die Karte hält die oberste Fläche fest, die Höhe steht in zwei Farbkanälen. Figuren und Laub halten keinen Regen ab.
function baueHoehen(){
 const punkte=small?256:512;
 if(!regenHoehen){
  const ziel=new T.WebGLRenderTarget(punkte,punkte,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false}),auge=new T.OrthographicCamera(REGENWEITE/2,-REGENWEITE/2,REGENWEITE/2,-REGENWEITE/2,1,200);
  // In der Karte wächst x nach rechts und z nach oben. Von oben gesehen wäre x gespiegelt, deshalb sind links und rechts vertauscht.
  auge.up.set(0,0,1);auge.layers.set(REGENEBENE);
  regenHoehen={ziel,auge,stoff:new T.ShaderMaterial({side:T.DoubleSide,
   vertexShader:'varying float oben;\nvoid main(){vec4 w=vec4(position,1.);\n#ifdef USE_INSTANCING\n w=instanceMatrix*w;\n#endif\n w=modelMatrix*w;oben=w.y;gl_Position=projectionMatrix*viewMatrix*w;}',
   fragmentShader:`varying float oben;void main(){float h=clamp((oben-(${REGENGRUND.toFixed(1)}))/${REGENHOEHE.toFixed(1)},0.,.999)*255.;gl_FragColor=vec4(floor(h)/255.,fract(h),0.,1.);}`})};
  regenBild.value=ziel.texture
 }
 const {ziel,auge,stoff}=regenHoehen,figuren=new Set(villagers.map(o=>o.root)),dabei=[];
 (function sammle(o){
  if(!o.visible||figuren.has(o))return;
  if(o.isMesh&&!o.isSkinnedMesh&&o.castShadow&&!o.customDepthMaterial&&o.instanceMatrix?.usage!==T.DynamicDrawUsage){o.layers.enable(REGENEBENE);dabei.push(o)}
  o.children.forEach(sammle)
 })(scene);
 regenMitte.value.set(cam.position.x,cam.position.z);
 auge.position.set(cam.position.x,cam.position.y+100,cam.position.z);auge.lookAt(cam.position.x,cam.position.y,cam.position.z);
 const farbe=renderer.getClearColor(new T.Color()),deckung=renderer.getClearAlpha(),schatten=renderer.shadowMap.autoUpdate,hintergrund=scene.background,gezogen=renderer.getRenderTarget();
 renderer.shadowMap.autoUpdate=false;scene.background=null;scene.overrideMaterial=stoff;renderer.setClearColor(0,1);renderer.setRenderTarget(ziel);
 renderer.clear();renderer.render(scene,auge);
 renderer.setRenderTarget(gezogen);renderer.setClearColor(farbe,deckung);scene.overrideMaterial=null;scene.background=hintergrund;renderer.shadowMap.autoUpdate=schatten;
 for(const o of dabei)o.layers.disable(REGENEBENE);
 regenKarten++;dachGefragt=-Infinity
}
// Fragt die Grafikkarte nach der Höhe über dem Spieler, ohne auf die Antwort zu warten. Scheitert das, gilt der letzte Wert weiter.
function frageDach(){
 if(dachWartet)return;
 const n=regenHoehen.ziel.width,punkt=v=>Math.min(n-1,Math.max(0,Math.floor((v/REGENWEITE+.5)*n))),wert=new Uint8Array(4),y=cam.position.y;
 dachWartet=true;
 renderer.readRenderTargetPixelsAsync(regenHoehen.ziel,punkt(cam.position.x-regenMitte.value.x),punkt(cam.position.z-regenMitte.value.y),1,1,wert)
  .then(()=>{unterDach=(wert[0]+wert[1]/255)/255*REGENHOEHE+REGENGRUND>y+.15}).catch(()=>{}).finally(()=>{dachWartet=false})
}
// Mit dem WebGL-Kontext geht der Inhalt der Karte verloren, das nächste Bild baut sie neu.
renderer.domElement.addEventListener('webglcontextrestored',()=>{regenMitte.value.set(1e6,1e6)});
// Einmal je Bild, vor dem Malen. Bis zum ersten Bild bleibt das Netz sichtbar, damit sein Shader mit den anderen übersetzt.
function fuehreRegen(){
 if(!regenNetz)baueRegen();
 const an=wetterwerte.z>0;
 regenNetz.visible=an||!regenWarm;
 if(!an){unterDach=false;return}
 regenStelle.set(cam.position.x,cam.position.z);
 if(regenStelle.distanceTo(regenMitte.value)>REGENRUECKEN)baueHoehen();
 if(!dachWartet&&(Math.abs(tickUniform.value-dachGefragt)>=.5||regenStelle.distanceTo(dachStelle)>.5)){dachGefragt=tickUniform.value;dachStelle.copy(regenStelle);frageDach()}
}
// Stand für Tests: Höhenkarten seit dem Laden und ob über dem Spieler ein Dach liegt.
const regenStand=()=>({unterDach,karten:regenKarten,sichtbar:!!regenNetz?.visible});
export {fuehreRegen,regenStand,unterDach};
