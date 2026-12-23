'use strict';
// Nachlauf des Rocksaums hinter der Körperdrehung als reine Funktion ohne DOM (auch im Unit-Test geladen). Wichtige Namen: SAUM_GRENZE, saumSchritt.
// Kein DOM und keine anderen Globalen: läuft auch in Node.
// Winkel in rad, Tempo in rad/s, dt in Sekunden. `lage` ist die Drehung des Saums gegenüber dem Körper:
// Eine positive Körperdrehung lässt ihn zuerst negativ zurückbleiben.
const SAUM_GRENZE=.16;
function saumSchritt(zustand,winkel,dt){
 const vorher=zustand?.vorher,delta=Math.atan2(Math.sin(winkel-vorher),Math.cos(winkel-vorher));
 // Gilt auch, wenn der vorige oder der neue Winkel fehlt oder unendlich ist: Dann ist `delta` NaN.
 if(!(dt>0&&dt<=.1&&Math.abs(delta)<=.9))return {vorher:winkel,lage:0,tempo:0};
 let {lage,tempo}=zustand;
 const omega=delta/dt,schritte=Math.ceil(dt*120),h=dt/schritte;
 for(let k=0;k<schritte;k++){
  tempo+=h*(-196*lage-18*tempo-8*omega);
  lage+=h*tempo;
  if(Math.abs(lage)>=SAUM_GRENZE){
   lage=Math.sign(lage)*SAUM_GRENZE;
   if(lage*tempo>0)tempo=0
  }
 }
 // Unter .01 rad/s bliebe der Saum weniger als .0005 rad zurück: Das gilt als Ruhe.
 if(Math.abs(omega)<.01&&Math.abs(lage)<.0005&&Math.abs(tempo)<.005)lage=tempo=0;
 return {vorher:winkel,lage,tempo}
}
if(typeof module==='object')module.exports={SAUM_GRENZE,saumSchritt};
