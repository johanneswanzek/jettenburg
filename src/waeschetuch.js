'use strict';
// Form der Wäsche auf der Leine als reine Funktionen ohne DOM und three.js (auch im Unit-Test geladen): Höhe der Leine, Falten, Wind. Wichtige Namen: TUCH, leinenhoehe, tuchanlage, tuchform.
// Punkte wie in THREE.PlaneGeometry: Reihe für Reihe von oben links. Durch die Spalten unter `klammern` laufen die Klammern.
const TUCH={spalten:14,reihen:9,klammern:[1,13]};
// Die Leine besteht aus geraden Abschnitten zwischen den Stützstellen [Ort, Höhe], nach dem Ort geordnet.
function leinenhoehe(q,stuetzen){
 let i=1;while(i<stuetzen.length-1&&q>stuetzen[i][0])i++;
 const [a,ya]=stuetzen[i-1],[b,yb]=stuetzen[i];
 return ya+(yb-ya)*(q-a)/(b-a)
}
// Alles, was am Tuch fest bleibt. `leine` ist je Spalte die Höhe der Leine über der Tuchmitte, `boe` versetzt die Böen je Leine.
// `oben` ist die Oberkante, `faden` die Länge eines Kettfadens zwischen zwei Reihen, `ruhe` je Punkt Ort und Tiefe ohne Wind.
function tuchanlage(init,{breite,hoehe,phase,boe,leine}){
 const {spalten,reihen,klammern:[links,rechts]}=TUCH,breit=spalten+1,sin=Math.sin,schritt=breite/spalten;
 const oben=new Float32Array(breit),faden=new Float32Array(breit),ruhe=new Float32Array(init.length/3*2);
 const falten=3.5+.4*sin(phase*2.3),schraeg=35*Math.PI/180;
 for(let c=0;c<breit;c++){
  // Außerhalb der Klammern kippt die Ecke weg, dazwischen hängt die Kante knapp unter der Leine.
  const aussen=c<links?links:c>rechts?rechts:-1,seite=aussen<0?0:Math.sign(c-aussen);
  oben[c]=aussen<0?leine[c]-.007*sin(Math.PI*(c-links)/(rechts-links))*(1+.3*sin(phase+c*1.9)):leine[aussen]-.025;
  // Schiefer Zug gleicht sich nach unten zu einem Drittel aus.
  faden[c]=(hoehe+.33*oben[c])/reihen;
  ruhe[c*2]=init[c*3]-seite*.006;ruhe[c*2+1]=seite*.009
 }
 for(let j=1;j<=reihen;j++){
  const f=j/reihen,tief=f*hoehe,z=j*breit;let mitte=0;
  for(let c=0;c<breit;c++){
   const k=z+c,s=c/spalten-.5,nah=Math.min(Math.abs(c-links),Math.abs(c-rechts))*schritt;
   // Senkrechte Falten: ungleiche Abstände, leicht schräg, oben vor allem unter den Klammern, nach unten tiefer.
   const winkel=2*Math.PI*falten*(s+.07*f*sin(phase*1.7))+.3*falten*sin(2*Math.PI*s+phase*5.3)+phase;
   let tiefe=Math.min(1.1,breite/.85)*(.009*(.5+Math.exp(-((nah/.14)**2)))+.025*f**.7)*sin(winkel)*(1+.35*sin(phase*7.1+s*9));
   // Zugfalten: von jeder Klammer schräg nach innen, nach gut 40 cm ausgelaufen.
   for(const [halt,innen] of [[links,1],[rechts,-1]]){
    const quer=(c-halt)*innen*schritt,lang=quer*sin(schraeg)+tief*Math.cos(schraeg),neben=quer*Math.cos(schraeg)-tief*sin(schraeg);
    tiefe+=.028*Math.exp(-((neben/.045)**2))*Math.max(0,1-lang/.42)
   }
   // Der Saum steht nie ganz gleichlaufend zur Leine.
   ruhe[k*2+1]=tiefe+.07*f*f*s*(sin(phase*3.1)<0?-1:1)
  }
  // Der Schussfaden behält seine Länge: Je tiefer die Falten, desto schmaler hängt das Tuch.
  ruhe[z*2]=0;
  for(let c=1;c<breit;c++){
   const k=z+c,dz=ruhe[k*2+1]-ruhe[k*2-1];
   ruhe[k*2]=ruhe[k*2-2]+Math.sqrt(Math.max(.3*schritt*schritt,schritt*schritt-dz*dz));mitte+=ruhe[k*2]/breit
  }
  for(let c=0;c<breit;c++)ruhe[(z+c)*2]-=mitte
 }
 return {phase,boe,schwung:Math.min(1,hoehe),oben,faden,ruhe}
}
// Schreibt alle Punkte des Tuchs zur Zeit `zeit` nach `ziel`. Jedes Bild rechnet neu aus `init`, nichts summiert sich auf.
function tuchform(init,ziel,tuch,zeit){
 const {phase,boe,schwung,oben,faden,ruhe}=tuch,{spalten,reihen}=TUCH,breit=spalten+1,sin=Math.sin;
 for(let c=0;c<breit;c++){
  ziel[c*3]=ruhe[c*2];ziel[c*3+1]=init[c*3+1]+oben[c];ziel[c*3+2]=ruhe[c*2+1]
 }
 for(let j=1;j<=reihen;j++){
  // Eine Böe erfasst zuerst den Saum. Nach unten trägt der Stoff weniger Gewicht und schwingt weiter aus.
  const f=j/reihen,wind=.68+.33*sin(zeit*.71+boe+.9*f),hub=schwung*wind*f*(.6+.4*f),frei=f*f*f;
  for(let c=0;c<breit;c++){
   const k=j*breit+c,i=k*3,o=i-breit*3,r=init[i],s=c/spalten-.5,ripple=sin(f*3.1+r*4-zeit*3+phase);
   const x=ruhe[k*2]*(1-.05*wind*f)+.03*f*ripple;
   const z=ruhe[k*2+1]+hub*(.291+.133*ripple)+.032*f*f*sin(zeit*4+r*8)+.12*wind*frei*s*s*sin(zeit*4.6+phase*1.7+s*4);
   // Der Kettfaden behält seine Länge: Was ausschlägt, hebt den Saum.
   const dx=x-ziel[o],dz=z-ziel[o+2],l=faden[c]*faden[c];
   ziel[i]=x;ziel[i+1]=ziel[o+1]-Math.sqrt(Math.max(.1*l,l-dx*dx-dz*dz));ziel[i+2]=z
  }
 }
}
if(typeof module==='object')module.exports={TUCH,leinenhoehe,tuchanlage,tuchform};
