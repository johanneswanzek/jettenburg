'use strict';
// Depth-based contact shadows. Full resolution for PC, bypassed in the power-saving profile.
const post=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
let framebuffer,screenScene,screenCam,ao,nachbearbeitet=false;
if(post){
 framebuffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:small?0:4});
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
 float horizon(vec3 p,vec3 norm,vec2 offset,float rad){
  vec3 q=pointAt(v+offset);front=min(front,-q.z);q-=p;float r=dot(q,q);
  return max(0.,dot(q,norm)*inversesqrt(r+.000001)-.115)*max(0.,1.-r/(rad*rad));
 }
 void main(){
  vec3 rgb=texture2D(picture,v).rgb,raw=rgb;float contact=1.,soft=0.;
  vec3 p=pointAt(v);
  vec3 norm=normalize(cross(dFdx(p),dFdy(p)));
  if(p.z> -55.){
   float radius=clamp(-p.z*.074,.16,.9);
   float pix=clamp(radius*size.y/(-2.*lens.y*p.z),3.,55.);
   float sum=0.;front=-p.z;
   vec2 spin=vec2(.707,.707);
   for(int i=0;i<10;i++){
    float q=(float(i)+1.)*.095;
    vec2 delta=spin*(1.+pix*q*q)/size;
    sum+=horizon(p,norm,delta,radius)+horizon(p,norm,-delta,radius);
    spin=mat2(-.737,.676,-.676,-.737)*spin;
   }
   contact=exp(-.18*sum*(1.-smoothstep(28.,55.,-p.z)));rgb*=contact;
  }
  if(closeUp>0.){
   // Nahbild: zwölf feste Proben auf Texelmitten. Tiefe und Farbe kommen von derselben Adresse, die scharfe Ebene gibt keine Farbe ab.
   soft=smoothstep(.35,1.85,-p.z-depthFocus)*closeUp;
   if(soft>0.){
    float reach=5.4*soft*size.y/720.,total=1.;
    vec3 acc=raw;
    for(int f=0;f<12;f++){
     float a=f<4?float(f)*1.5707963:float(f)*.7853982+.3926991;
     vec2 way=vec2(cos(a),sin(a)),at=v*size+way*(f<4?.43*reach:reach);
     vec2 pt=(clamp(floor(at),vec2(0.),size-1.)+.5)/size;
     float k=smoothstep(.35,.65,zAt(pt)-depthFocus);
     // Die Kantenglättung mischt die Figur in Texel, die schon die Tiefe dahinter melden. Nahe der Figur zählt deshalb auch der nächste Schritt nach außen.
     if(k>0.&&front<depthFocus+.65)k*=smoothstep(.35,.65,zAt((clamp(floor(at+way*1.5),vec2(0.),size-1.)+.5)/size)-depthFocus);
     acc+=texture2D(picture,pt).rgb*k;total+=k;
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
    acc+=texture2D(picture,pt).rgb;
   }
   rgb=mix(rgb,acc/12.,blur*.96);
  }
  float l=dot(rgb,vec3(.2126,.7152,.0722));
  rgb=mix(vec3(l),rgb,.97);
  rgb*=mix(vec3(.96,.985,1.05),vec3(1.04,1.01,.95),smoothstep(.02,.8,l));
  if(soft<1.){
   vec3 detail=(texture2D(picture,v+vec2(1./size.x,0.)).rgb+texture2D(picture,v-vec2(1./size.x,0.)).rgb+
                texture2D(picture,v+vec2(0.,1./size.y)).rgb+texture2D(picture,v-vec2(0.,1./size.y)).rgb)*.25;
   rgb+=clamp(texture2D(picture,v).rgb-detail,vec3(-.052),vec3(.092))*.10*(1.-soft);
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
 let low=$('quality').value==='low'||$('quality').value==='auto'&&(small||factor<.67);
 cam.getWorldDirection(lookVector);
 if(cam.position.distanceToSquared(prevOrigin)>3.2||low!==qualityLevel||low&&lookVector.dot(prevFacing)<.95){
  prevFacing.copy(lookVector);
  const spread=Math.cos(Math.atan(Math.tan(cam.fov*pi/360)*Math.max(cam.aspect,1))+.48);
  const forward=Math.hypot(lookVector.x,lookVector.z);
  prevOrigin.copy(cam.position);qualityLevel=low;
  for(let m of rangeObjects){
   let count=0,b=m.userData;
   const radius=low?b.r*.643:b.r;
   for(let block of b.blocks){
    if((block.x-cam.position.x)**2+(block.z-cam.position.z)**2>(radius+20)**2)continue;
    for(let [matrix,c] of block.items){
     let el=matrix.elements,dx=el[12]-cam.position.x,dz=el[14]-cam.position.z;
     let r2=dx*dx+dz*dz;
     if(r2>radius*radius)continue;
     // Keep a full circle of shadow casters around the player.
     if(low&&r2>144&&forward>.57&&(dx*lookVector.x+dz*lookVector.z)<Math.sqrt(r2)*spread*forward-3)continue;
     m.setMatrixAt(count,matrix);m.setColorAt(count,c);count++
    }
   }
   m.count=count;m.visible=count>0;m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true
  }
  for(let f of scene.children)if(f.isSprite)f.visible=!low&&f.position.distanceToSquared(cam.position)<1500;
  for(let m of bauteile){
   const b=m.geometry.boundingSphere,d=cam.position.distanceTo(b.center)-b.radius;
   m.visible=d<(low?138:253);m.castShadow=d<79
  }
  sun.shadow.autoUpdate=!low;
 }
 for(let v of villagers)v.root.visible=v.root.position.distanceToSquared(cam.position)<(low?1600:4900);
 if(low&&renderer.info.render.frame%4===0)sun.shadow.needsUpdate=true
}
function paint(){
 cull();
 const quality=$('quality').value;
 nachbearbeitet=post&&(quality==='high'||(!small&&quality==='auto'&&factor>.62));
 if(nachbearbeitet){
  const nah=small||quality==='auto'&&factor<.80?0:nahbildGewicht();
  let w=renderer.domElement.width,h=renderer.domElement.height;
  // Der Fokus bleibt nach dem Nahbild länger stehen. Ohne Gewicht gilt für den alten Filter weiter seine Schwelle.
  ao.uniforms.closeUp.value=nah;ao.uniforms.depthFocus.value=nah>0||kameraAnteil>.7?cameraFocus.value:0;
  framebuffer.setSize(w,h);ao.uniforms.size.value.set(w,h);
  ao.uniforms.lens.value.set(1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5]);
  renderer.setRenderTarget(framebuffer);renderer.render(scene,cam);renderer.setRenderTarget(null);
  renderer.render(screenScene,screenCam)
 }else renderer.render(scene,cam)
}
