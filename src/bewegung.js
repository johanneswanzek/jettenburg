'use strict';
// Haltungen und Bewegungen der Menschen im Dorf als reine Rechnung, ohne DOM und deshalb auch im Unit-Test. Wichtige Namen: HALTUNGEN, haltung, waehleHaltung, schliesseSpur.
// Jede Haltung nennt für die Hände Ziele, die Gelenke rechnet setzeHaltung() in schritte.js. Maße in Metern für einen Mann von 1,75 m, kleinere Menschen bekommen sie verkleinert.
// an: Woran das Handgelenk hängt: 'huefte', 'brust', 'kopf' (Augenhöhe, macht jede Drehung mit) oder 'fuss' (Boden unter dem Knöchel).
// ort, ellbogen, finger, flaeche: x zeigt vom Körper weg nach außen, y nach oben, z nach vorn. ellbogen und finger sind Richtungen, flaeche ist die Richtung, in die die Handfläche schaut.
// rechts, links: die beiden Arme. Fehlt einer, bleibt er in der gewöhnlichen Haltung. rumpf und kopf: Beugen, Drehen, Neigen in Bogenmaß. tief: wie weit die Hüfte sinkt. huefte: wie weit sie sich über das linke Bein schiebt. fuesse: links, rechts je nach außen, nach vorn, Drehung.
// dauer: Sekunden. ding: was die linke Hand dabei trägt, das geht auch im Gehen. kind: nur für Kinder.
import {ARBEITSHALTUNGEN} from './arbeitshaltung.js';
const {abs,max,min}=Math;
const weich=(a,b,x)=>{const k=min(1,max(0,(x-a)/(b-a)));return k*k*(3-2*k)};
const arm=(an,ort,ellbogen,finger,flaeche)=>({an,ort,ellbogen,finger,flaeche});
const HALTUNGEN={
 ...ARBEITSHALTUNGEN,
 hueften:{dauer:6,pose:t=>{const a=arm('huefte',[.215,.115,.035],[1,.05,-.55],[-.5,-.45,.75],[-.75,.1,-.5]);return {rechts:a,links:a,huefte:.045,fuesse:[[.02,0,.1],[.075,.05,.3]],rumpf:[-.03,.05*Math.sin(t*.9),0]}}},
 verschraenkt:{dauer:7,pose:t=>({rechts:arm('brust',[-.055,.075,.275],[.75,-.65,.25],[-1,.12,-.25],[-.15,0,-1]),links:arm('brust',[-.045,.035,.235],[.75,-.65,.2],[-1,.05,-.1],[-.1,0,-1]),huefte:-.05,fuesse:[[.05,.09,.35],[0,0,0]],rumpf:[-.02,.04*Math.sin(t*.7),0],kopf:[.05,.12*Math.sin(t*.55),.04]})},
 stirn:{dauer:3.4,pose:t=>({rechts:arm('kopf',[.075-.115*weich(.8,1.9,t),.065,.135],[1,-.25,.25],[-1,.12,.02],[0,.1,1]),huefte:.04,rumpf:[-.05,0,0],kopf:[-.12,0,-.05]})},
 ausschau:{dauer:5,pose:t=>({rechts:arm('kopf',[.135,.035,.105],[1,-.35,.1],[-.95,.12,.28],[.05,-1,.2]),huefte:-.03,fuesse:[[0,.12,0],[.01,0,.1]],rumpf:[.05,.22*Math.sin(t*.8),0],kopf:[-.06,.34*Math.sin(t*.8),0]})},
 bart:{dauer:6,pose:t=>({rechts:arm('kopf',[.055,-.235+.012*Math.sin(t*5)*weich(.2,.8,Math.sin(t*.9)),.135],[.55,-.85,.1],[-.35,.9,-.05],[-.25,.1,-1]),links:arm('brust',[-.075,.01,.245],[.7,-.7,.1],[-1,.1,-.05],[0,.3,-1]),huefte:.05,fuesse:[[0,0,0],[.03,.07,.25]],rumpf:[.05,0,0],kopf:[.08,.08*Math.sin(t*.6),.07]})},
 strecken:{dauer:4,pose:t=>{const k=weich(.5,1.7,t)*(1-weich(2.6,3.6,t)),a=arm('kopf',[.17-.03*k,-.02+.27*k,.05-.06*k],[1,.15,-.1],[-.35,.9,-.1],[-.4,.1,.9]);return {rechts:a,links:a,fuesse:[[.04,0,.1],[.04,0,.1]],rumpf:[-.20*k,.05*Math.sin(t*2),0],kopf:[-.24*k,0,0]}}},
 nacken:{dauer:4,pose:t=>({rechts:arm('kopf',[.115,-.085+.014*Math.sin(t*7),-.035],[.9,.35,.45],[-.75,.1,-.55],[-.45,-.1,.85]),huefte:-.05,rumpf:[.04,0,.03],kopf:[.16,-.12,.12]})},
 gruss:{dauer:2.6,pose:t=>{const k=weich(.3,.9,t)*(1-weich(1.5,2.3,t));return {rechts:arm('brust',[-.015,.145,.215],[.85,-.6,.05],[-.95,.28,-.05],[-.05,0,-1]),rumpf:[.34*k,0,0],kopf:[.22*k,0,0]}}},
 schuh:{dauer:5.2,pose:t=>{const k=weich(0,.9,t)*(1-weich(4.2,5.2,t)),z=.012*Math.sin(t*9);return {rechts:arm('fuss',[-.03+z,.13+.62*(1-k),.115+.12*(1-k)],[1,.2,.1],[-.35,-.8,.4],[-.8,0,-.4]),links:arm('fuss',[-.32-z,.13+.62*(1-k),.115+.12*(1-k)],[.9,.3,.3],[-.5,-.75,.4],[-.8,0,-.4]),fuesse:[[.05,-.12,.15],[.02,.12,.05]],rumpf:[1.12*k,-.18*k,0],kopf:[.25*k,0,0],tief:.46*k}}},
 lachen:{dauer:3.6,pose:t=>{const k=weich(.1,.5,t)*(1-weich(2.6,3.4,t)),h=.035*Math.sin(t*17)*k;return {rechts:arm('brust',[-.02,-.115,.215],[.95,-.3,.1],[-1,0,.05],[0,0,-1]),huefte:.03,rumpf:[(.16*Math.sin(t*2.2)+h)*k,0,0],kopf:[-.2*k+h,.1*Math.sin(t*1.7),.05]}}},
 achseln:{dauer:2.8,pose:t=>{const k=weich(.2,.6,t)*(1-weich(1.7,2.4,t)),a=arm('brust',[.265+.05*k,-.045+.06*k,.25],[.55,-.8,-.35],[.62,.05,.75],[-.05,1,.12]);return {rechts:a,links:a,schulter:.32*k,rumpf:[-.03,0,0],kopf:[-.03,0,.17*k]}}},
 betonen:{dauer:4,pose:t=>{const s=max(0,Math.sin(t*4.4))**2;return {rechts:arm('brust',[.12,.05+.075*s,.315+.03*s],[.6,-.8,-.1],[-.22,.32-.35*s,.95],[-.9,.25,-.2]),huefte:.03,fuesse:[[0,0,0],[0,.08,0]],rumpf:[.05-.03*s,.05,0],kopf:[.07*(1-s),0,0]}}},
 zeigen:{dauer:3.2,pose:t=>({rechts:arm('brust',[.235,.185+.012*Math.sin(t*5),.42],[.7,-.7,-.1],[.35,.12,.93],[-.6,-.75,.1]),huefte:-.045,fuesse:[[0,0,.1],[.03,.09,.1]],rumpf:[.03,-.2,0],kopf:[-.03,-.3*weich(.3,.8,t)*(1-weich(1.6,2.2,t)),0]})},
 offen:{dauer:3.4,pose:t=>{const k=.5+.5*Math.sin(t*2.6),a=arm('brust',[.17+.05*k,-.02+.02*k,.3],[.6,-.8,-.2],[.15+.3*k,.12,.95],[-.35,.93,.1]);return {rechts:a,links:arm('brust',[.15+.03*k,-.05,.275],[.6,-.8,-.2],[.1+.2*k,.05,.98],[-.4,.9,.1]),rumpf:[.05,.05*Math.sin(t*1.3),0],kopf:[.05*Math.sin(t*2.6),0,.05]}}},
 herz:{dauer:3,pose:t=>({rechts:arm('brust',[-.02,.13,.21],[.85,-.65,.05],[-.93,.3,-.05],[-.05,0,-1]),huefte:.04,rumpf:[.05,0,0],kopf:[.08+.05*Math.sin(t*4),0,.07]})},
 nicken:{dauer:2.8,pose:t=>({huefte:-.04,rumpf:[.03,0,0],kopf:[.07+.10*Math.sin(t*6.5)*weich(.2,.6,t)*(1-weich(1.5,2.2,t)),.05*Math.sin(t*.8),.05]})},
 klatschen:{dauer:3,kind:true,pose:t=>{const a=arm('brust',[.035+.11*abs(Math.cos(t*9)),.09,.27],[.9,-.5,-.1],[-.1,.55,.8],[-1,0,.05]);return {rechts:a,links:a,rumpf:[.04,0,0],kopf:[-.08,0,.06*Math.sin(t*4)]}}},
 jubeln:{dauer:2.6,kind:true,pose:t=>{const h=abs(Math.sin(t*6.5)),a=arm('kopf',[.24,.16+.05*h,.05],[1,-.2,0],[.2,.95,.1],[-.2,.1,.95]);return {rechts:a,links:a,rumpf:[-.08,0,0],kopf:[-.16,0,0],tief:.075*(1-h),hoch:.09*h}}},
 korb:{dauer:Infinity,ding:'korb',pose:(t,geh)=>{const a=arm('brust',[.305,-.135+.008*geh,.215],[.8,-.6,-.45],[-.14,-.42,.9],[-1,.1,-.1]);return {rechts:a,links:a,fuesse:[[.02,0,0],[.02,0,0]],rumpf:[-.05,0,0]}}},
 eimer:{dauer:Infinity,ding:'eimer',pose:(t,geh)=>({links:arm('huefte',[.275,-.105+.008*geh,.035+.02*geh],[.5,0,-1],[-.05,-1,.05],[-1,0,.05]),huefte:-.045,rumpf:[.03,0,.085]})},
 sack:{dauer:Infinity,ding:'sack',pose:(t,geh)=>({links:arm('brust',[.10,.225+.008*geh,.185],[.75,-.75,.35],[-.15,.55,-.75],[-.25,-.7,-.6]),huefte:.03,fuesse:[[.03,0,.1],[.03,0,.1]],rumpf:[.2,0,-.05],kopf:[-.12,0,-.06]})}
};
// Haltung zur Zeit t seit ihrem Beginn. staerke läuft weich von 0 auf 1 und am Ende zurück.
function haltung(art,t,{geh=0}={}){
 const {dauer,pose}=HALTUNGEN[art];
 return {...pose(t,geh),staerke:weich(0,.55,t)*(dauer===Infinity?1:1-weich(dauer-.55,dauer,t))}
}
// Was jemand beim Warten, Zuhören oder Reden tut. Reihum nach Person und Zähler, ohne Zufall, damit die gemeinsame Zufallsfolge des Dorfs gleich bleibt.
const WARTEN={mann:['hueften','stirn','bart','ausschau','verschraenkt','strecken','nacken','schuh'],frau:['hueften','ausschau','stirn','verschraenkt','strecken','nacken']};
const REDEN=['offen','betonen','achseln','zeigen','herz','lachen'],HOEREN=['nicken','verschraenkt','hueften','nicken','bart','lachen'],SPIELEN=['klatschen','jubeln'];
// talar: In der Hocke stieße der steife Talar durch den Boden.
// nurRechts: Die linke Hand trägt etwas, es bleiben Haltungen für die rechte.
function waehleHaltung(anlass,person,zaehler,{bartlos=false,nurRechts=false,talar=false}={}){
 let liste=anlass==='warten'?WARTEN[person%2?'mann':'frau']:anlass==='reden'?REDEN:anlass==='hoeren'?HOEREN:SPIELEN;
 if(bartlos||nurRechts||talar)liste=liste.filter(a=>!(talar&&a==='schuh')&&!(bartlos&&a==='bart')&&!(nurRechts&&HALTUNGEN[a].pose(0,0).links));
 return liste[(person*7+zaehler*(liste.length%5?5:3))%liste.length]
}
// Schließt eine Gangspur zum Kreis: Letztes und erstes Bild sind derselbe Augenblick, in den Aufnahmen liegen sie bis zu 10 Grad auseinander. Der Rest verteilt sich auf den ganzen Schritt.
const mal=([a,b,c,d],[x,y,z,w])=>[d*x+a*w+b*z-c*y,d*y-a*z+b*w+c*x,d*z+a*y-b*x+c*w,d*w-a*x-b*y-c*z];
function schliesseSpur({r,off}){
 const n=r.length-1,rest=r[n].map(([x,y,z,w],j)=>{const q=mal([-x,-y,-z,w],r[0][j]);return q[3]<0?q.map(v=>-v):q}),weg=off[0].map((v,k)=>v-off[n][k]);
 return {r:r.map((bild,i)=>bild.map((q,j)=>{const s=i/n,[x,y,z,w]=rest[j],p=mal(q,[x*s,y*s,z*s,1+(w-1)*s]),l=Math.hypot(...p);return p.map(v=>v/l)})),off:off.map((o,i)=>o.map((v,k)=>v+weg[k]*i/n))}
}
export {HALTUNGEN,haltung,schliesseSpur,waehleHaltung};
