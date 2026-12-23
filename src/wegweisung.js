'use strict';
// Agnes weist mit der freien Hand zur Kirche, während sie danach fragt. Reine Rechnung ohne DOM und three.js. Wichtige Namen: wegweisung.
// sek: Sekunden seit Beginn der Einstellung, dx und dz: Weg von Agnes zur Kirche in Metern, blick: ihre Drehung in Radiant.
// Ergibt die Stärke der Geste (0 bis 1) und die Richtung zur Kirche, gemessen an ihrer Blickrichtung (positiv nach ihrer linken Seite).
// In der Aufnahme fällt „Gehst du zur Kirche?“ auf 1,4 bis 2,4 s. Beim Schnitt auf ihr Gesicht (2,26 s) ist die Hand fast unten, sonst ragt der Arm ins Nahbild.
// Liegt die Kirche hinter ihr, weist sie nicht. Nach rechts endet die Geste viel früher: Dort müsste die linke Hand quer vor die Brust.
const WEIS_AUF=[.9,1.35],WEIS_AB=[1.85,2.3];
function wegweisung(sek,dx,dz,blick){
 if([sek,dx,dz,blick].some(v=>!Number.isFinite(v))||Math.hypot(dx,dz)<.1)return {staerke:0,richtung:0};
 const weich=(von,bis,wert)=>{const u=Math.min(1,Math.max(0,(wert-von)/(bis-von)));return u*u*(3-2*u)};
 const a=Math.atan2(dx,dz)-blick,richtung=Math.atan2(Math.sin(a),Math.cos(a));
 const staerke=weich(...WEIS_AUF,sek)*(1-weich(...WEIS_AB,sek))
  *(1-(richtung<0?weich(Math.PI/18,Math.PI*5/36,-richtung):weich(Math.PI/3,Math.PI*7/18,richtung)));
 return staerke?{staerke,richtung}:{staerke:0,richtung:0}
}
if(typeof module==='object')module.exports={wegweisung};
