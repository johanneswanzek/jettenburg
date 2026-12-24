'use strict';
// Bewegungen bei der Arbeit als reine Rechnung ohne Importe, im Format von HALTUNGEN (bewegung.js nimmt sie auf). Wichtige Namen: ARBEITSHALTUNGEN, takt.
// Alle laufen endlos und wiederholen sich ohne Sprung. Der Takt steht in `takt`, damit Klang und Gerät (geraete.js) zum selben Augenblick passen.
const TAU=2*Math.PI;
const stufe=(a,b,x)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3-2*k)};
const greife=(ort,ellbogen,finger,flaeche,an='brust')=>({an,ort,ellbogen,finger,flaeche});
// Sekunden je Durchgang und der Augenblick, in dem es klingt.
const takt={hacken:[2.8,1.68],schoepfen:[5.2,1.5],fegen:[1.7,.3],harken:[2.2,.6],aufhaengen:[6.4,0],spinnen:[3.2,0],streuen:[2.6,0],klopfen:[1.05,.62],heben:[7,0],trinken:[7.5,0],beten:[9,0]};
const zeitIm=(art,t)=>((t%takt[art][0])+takt[art][0])%takt[art][0];
const BREITBEINIG=[[.05,.10,.2],[.05,-.08,.25]];
const ARBEITSHALTUNGEN={
 // Beide Hände am Stiel: hinter den Kopf, kurz halten, zuschlagen.
 hacken:{pose:t=>{const s=zeitIm('hacken',t),k=stufe(.1,.95,s)*(1-stufe(1.2,1.76,s));return {rechts:greife([-.03,-.38+.84*k,.51-.34*k],[.9,-.35,0],[-.75,.35,.45],[-.45,-.2,-.85]),links:greife([.00,-.26+.56*k,.29+.02*k],[.95,-.3,0],[-.75,.3,.5],[-.45,-.2,-.85]),fuesse:BREITBEINIG,rumpf:[.38-.5*k,0,0],kopf:[.12*(1-k),0,0],tief:.06*(1-k)}}},
 schoepfen:{pose:t=>{const s=zeitIm('schoepfen',t),k=stufe(.3,1.5,s)*(1-stufe(2.1,3.4,s)),a=greife([.13,-.20-.34*k,.32+.14*k],[.9,-.5,-.2],[-.25,-.75,.5],[-1,0,-.1]);return {rechts:a,links:a,fuesse:BREITBEINIG,rumpf:[.12+.85*k,.12*Math.sin(TAU*s/5.2),0],kopf:[.1,0,0],tief:.1*k}}},
 fegen:{pose:t=>{const w=Math.sin(TAU*t/takt.fegen[0]);return {rechts:greife([.05+.05*w,.02,.26],[1,-.35,-.2],[-.75,-.1,.6],[-.5,.1,-.85]),links:greife([.05+.13*w,-.27,.40],[.85,-.6,0],[-.75,-.3,.55],[-.4,-.1,-.9]),fuesse:BREITBEINIG,rumpf:[.2,-.16*w,.03*w],kopf:[.16,.1*w,0]}}},
 harken:{pose:t=>{const w=Math.sin(TAU*t/takt.harken[0]);return {rechts:greife([.10,-.02+.02*w,.24+.10*w],[1,-.35,-.3],[-.6,-.2,.75],[-.6,.1,-.8]),links:greife([.02,-.27,.46+.13*w],[.8,-.6,0],[-.7,-.3,.6],[-.5,.2,-.85]),fuesse:[[.04,.16,.1],[.05,-.12,.3]],rumpf:[.26+.12*w,-.08,0],kopf:[.1,0,0],tief:.03+.02*w}}},
 // Ein Tuch aus dem Korb heben, hoch über die Leine, dort glatt streichen.
 aufhaengen:{pose:t=>{const s=zeitIm('aufhaengen',t),k=stufe(.8,2.2,s)*(1-stufe(4.9,6.2,s)),z=.05*Math.sin(TAU*s/1.6)*stufe(2.2,2.8,s)*(1-stufe(4.3,4.9,s)),a=greife([.20+z,-.28+.74*k,.40-.05*k],[.9,-.45,-.1],[-.1,-.35+.95*k,.7],[-.35,-.1,-.9]);return {rechts:a,links:a,fuesse:[[.03,.04,.1],[.03,.04,.1]],rumpf:[.52*(1-k)-.06*k,0,0],kopf:[-.2*k,.1*Math.sin(TAU*s/6.4),0],tief:.1*(1-k)}}},
 // Die linke Hand hält den Rocken hoch, die rechte zieht den Faden zur Spindel.
 spinnen:{pose:t=>{const s=zeitIm('spinnen',t),k=stufe(0,1.9,s)*(1-stufe(2.1,3.1,s));return {rechts:greife([.05+.04*k,.10-.17*k,.34],[.9,-.55,-.1],[-.45,-.25,.8],[-.6,-.3,-.7]),links:greife([.12,.13,.30],[.9,-.6,-.1],[-.3,.45,.8],[-1,.1,-.2]),huefte:.03,fuesse:[[.02,.05,.2],[.02,0,.15]],rumpf:[.05,.04*Math.sin(TAU*s/3.2),0],kopf:[.16-.05*k,-.1,.05]}}},
 // Mit der rechten Hand aus der Schüssel greifen und in weitem Bogen streuen.
 streuen:{pose:t=>{const s=zeitIm('streuen',t),k=stufe(.5,1.15,s)*(1-stufe(1.5,2.4,s));return {rechts:greife([-.10+.42*k,-.10+.06*Math.sin(Math.PI*k),.30+.17*k],[.9,-.5,-.1],[-.4+.8*k,-.45+.3*k,.7],[-.2,-.8+.2*k,-.4]),links:greife([-.02,-.17,.25],[.85,-.6,-.2],[-.85,.05,.5],[-.3,.9,-.2]),fuesse:[[.03,.12,.1],[.03,-.05,.3]],rumpf:[.14,-.22*k,0],kopf:[.14,-.15*k,0]}}},
 klopfen:{pose:t=>{const s=zeitIm('klopfen',t),k=stufe(0,.42,s)*(1-stufe(.44,.62,s));return {rechts:greife([.10,-.10+.15*k,.40-.08*k],[.9,-.5,-.1],[-.25,.25+.5*k,.8],[-1,0,.1]),links:greife([.02,-.18,.44],[.8,-.6,0],[-.6,.2,.75],[-.3,-.1,-.95]),fuesse:BREITBEINIG,rumpf:[.3,.06,0],kopf:[.14,0,0],tief:.08}}},
 // Einen Sack links aufnehmen und rechts absetzen. Auf dem Rückweg sind die Hände leer.
 heben:{pose:t=>{const s=zeitIm('heben',t),unten=1-stufe(.7,1.9,s)*(1-stufe(3,4.2,s)),seite=1-2*stufe(1.6,3.2,s)*(1-stufe(4.9,6.6,s)),b=s>4.2?.25*Math.max(0,1-Math.abs(s-5.6)/1.4):0,u=unten*(1-b),a=greife([.17,-.16-.30*u,.33+.06*u],[1,-.35,-.1],[-.35,-.45,.7],[-.95,.25,-.1]);return {rechts:a,links:a,fuesse:[[.09,.04,.25],[.09,.04,.25]],rumpf:[.12+.75*u,.42*seite,0],kopf:[.05,.1*seite,0],tief:.05+.13*u}}},
 trinken:{pose:t=>{const s=zeitIm('trinken',t),k=stufe(3.4,4.3,s)*(1-stufe(5.7,6.6,s));return {rechts:greife([.13-.09*k,-.10+.39*k,.33-.05*k],[.9,-.6+.3*k,.05],[-.55-.2*k,.25,.75],[-.75,0,-.55]),huefte:.05,fuesse:[[.03,.06,.3],[.05,0,.2]],rumpf:[-.05*k,.05*Math.sin(TAU*s/7.5),0],kopf:[-.22*k,.12*Math.sin(TAU*s/7.5)*(1-k),0]}}},
 beten:{pose:t=>{const a=greife([.025,.03,.22],[.8,-.75,-.1],[-.12,.92,.35],[-1,-.05,.02]);return {rechts:a,links:a,rumpf:[.10+.02*Math.sin(TAU*t/9),0,0],kopf:[.30+.05*Math.sin(TAU*t/4.5),0,0]}}}
};
for(const h of Object.values(ARBEITSHALTUNGEN)){h.dauer=Infinity;h.arbeit=true}
// Liegt der klingende Augenblick eines Durchgangs zwischen t-dt und t?
function schlaegt(art,t,dt){const [lang,bei]=takt[art]||[];return !!bei&&Math.floor((t-bei)/lang)>Math.floor((t-dt-bei)/lang)}
export {ARBEITSHALTUNGEN,schlaegt,takt,zeitIm};
