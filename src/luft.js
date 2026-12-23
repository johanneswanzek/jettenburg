'use strict';
// Dunst nach Blickrichtung und Tonwertkurve: ersetzt Shader-Bausteine von three.js, muss vor dem ersten Material laufen. Wichtige Namen: LUFTFARBE.
// Gemeinsame Luft: Dunst nach Blickrichtung für alle Stoffe und die Tonwertkurve. Muss vor dem ersten Material geladen sein.
// Sonne und Farben liegen in Werten, die sich alle Stoffe teilen: setzeLuft() stellt sie zur Laufzeit auf eine andere Stimmung um.
import {LUFTWERTE,STIMMUNGEN,stimmungAus} from './lichtstimmung.js';
let setzeLuft,LUFTWERT,LUFTFARBE;
{
 // Keine THREE.Vector3: three.js klont Vektoren beim Bau eines Materials, dann käme ein Wechsel nicht an.
 const leer=()=>({x:0,y:0,z:0}),luft={luftSonne:leer(),luftKuehl:leer(),luftWarm:leer(),luftGlut:leer(),luftStufen:leer()};
 const setze=(o,[x,y,z])=>{o.x=x;o.y=y;o.z=z};
 setzeLuft=name=>{
  const w=LUFTWERTE[name],s=STIMMUNGEN[name].sonneVersatz,l=Math.hypot(...s);
  setze(luft.luftSonne,s.map(n=>n/l));setze(luft.luftKuehl,w.kuehl);setze(luft.luftWarm,w.warm);
  setze(luft.luftGlut,w.glut.map(n=>n*w.glutStaerke));setze(luft.luftStufen,[w.dunst,w.himmelKontrast,w.himmelHelle])
 };
 setzeLuft(stimmungAus(location.search));
 LUFTWERT=Object.fromEntries(Object.entries(luft).map(([k,value])=>[k,{value}]));
 for(const lib of Object.values(THREE.ShaderLib))Object.assign(lib.uniforms,LUFTWERT);
 // r = Blickrichtung in Weltachsen. Kühl von der Sonne weg, warm und hell zur Sonne hin, rund um die Sonne ein Schein.
 // luftStufen: Dichte des Dunstes, Kontrast und Helligkeit des Himmelsbilds.
 LUFTFARBE=`
 uniform vec3 luftSonne,luftKuehl,luftWarm,luftGlut,luftStufen;
 vec3 luftfarbe(vec3 r){
  float zurSonne=max(dot(normalize(vec3(r.x,.0001,r.z)),normalize(vec3(luftSonne.x,0.,luftSonne.z))),0.);
  float schein=max(dot(normalize(r),luftSonne),0.);schein*=schein;schein*=schein;
  return mix(luftKuehl,luftWarm,.16+.84*zurSonne*zurSonne*zurSonne)*.92+luftGlut*schein*schein;
 }`;
 const c=THREE.ShaderChunk;
 c.fog_pars_vertex='#ifdef USE_FOG\n varying vec3 vLuft;\n#endif';
 c.fog_vertex='#ifdef USE_FOG\n vLuft=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
 c.fog_pars_fragment='#ifdef USE_FOG\n uniform vec3 fogColor;uniform float fogDensity;varying vec3 vLuft;'+LUFTFARBE+'\n#endif';
 c.fog_fragment=`#ifdef USE_FOG
  float weit=max(length(vLuft)-14.,0.);
  // Der Dunst liegt am Boden: Ein Blick nach oben verlässt ihn, ein Blick hinab taucht tiefer ein.
  float steigt=clamp(vLuft.y*.04,-1.,8.);
  float dicht=abs(steigt)<.01?1.:(1.-exp(-steigt))/steigt;
  float dunst=1.-exp(-weit*fogDensity*luftStufen.x*dicht);
  vec3 ferne=luftfarbe(vLuft);
  // Dieser Baustein läuft nach Tonwertkurve und Farbraum. Ohne Nachbearbeitung (Handy) muss der Dunst beides selbst durchlaufen.
  #ifdef TONE_MAPPING
   ferne=toneMapping(ferne);
  #else
   dunst*=.62; // Mit Nachbearbeitung mischt sich der Dunst vor der Tonwertkurve und deckt dadurch stärker.
  #endif
  gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(ferne,1.)).rgb,dunst*.93);
 #endif`;
 // Lambert benutzt nur das Grün: Licht scheint durch Blätter, Schattenseiten bleiben weich.
 c.lights_lambert_pars_fragment=c.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;',`
  float seite=dot(geometryNormal,directLight.direction);
  float durch=pow(saturate(dot(-geometryViewDir,directLight.direction)),3.);
  vec3 irradiance=(saturate(seite*.72+.28)+vec3(.55,.62,.16)*(.16+durch*.9))*directLight.color;`);
 // Eine Tonwertkurve für beide Wege (mit und ohne Nachbearbeitung), also auch auf dem Handy.
 c.tonemapping_pars_fragment=c.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`vec3 CustomToneMapping(vec3 color){
  vec3 k=AgXToneMapping(color); // kann bei sattem, dunklem Grün leicht negativ werden, pow() wäre dann undefiniert
  k=pow(max(k,vec3(0.)),vec3(1.22));float l=dot(k,vec3(.2126,.7152,.0722));
  return clamp(mix(vec3(l),k,1.12)*1.07,0.,1.);}`);
 const lambert=THREE.ShaderLib.lambert;
 lambert.fragmentShader=lambert.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  {float gruenheit=smoothstep(.0,.12,diffuseColor.g-max(diffuseColor.b,diffuseColor.r*.86));
   // Blasse Blüten sind kein Laub: Unter .45 Sättigung bleibt die Farbe, wie sie ist. Blätter und Halme liegen über .62.
   float kraft=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
   gruenheit*=smoothstep(.45,.62,1.-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b))/max(kraft,.0001));
   float hell=dot(diffuseColor.rgb,vec3(.3,.59,.11));
   diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(hell),diffuseColor.rgb,.62)*vec3(.80,.72,.62),gruenheit);}`);
}
export {LUFTFARBE,LUFTWERT,setzeLuft};
