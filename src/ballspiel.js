'use strict';
// Rechnung für das Ballspiel der Kinder am Dorfbrunnen als reine Funktionen ohne DOM und three.js (auch im Unit-Test geladen): Bahn des Balls, Wahl des Kindes, freie Strecke. Wichtige Namen: BALL_AM_FUSS, ballbahn, punktAuf, waehleKind, streckeFrei, abstandZurStrecke, schussplatz.
// Der Lederball liegt so weit vor dem Kind, das ihn hat. So weit bleibt eine Bahn an beiden Enden von ihren Punkten weg.
const BALL_AM_FUSS=.29;
// Bahn des Balls zwischen zwei Punkten zum Anteil f (0 bis 1) der Flugzeit `dauer`: Lage x, z, Höhe h über dem Rollen und Strecke s ab `von`.
function ballbahn(von,nach,f,dauer){
 const d=Math.max(.01,Math.hypot(nach.x-von.x,nach.z-von.z)),s=BALL_AM_FUSS+(d-2*BALL_AM_FUSS)*(f*(1.17-.17*f));
 // Zwei parabelförmige Sprünge, anschließend rollt der Lederball aus.
 const h=4.905*dauer**2*(f<.56?f*(.56-f):f<.84?(f-.56)*(.84-f):0);
 return {x:von.x+(nach.x-von.x)/d*s,z:von.z+(nach.z-von.z)/d*s,h,s}
}
// Der Punkt im Abstand `weite` von p in Richtung q.
function punktAuf(p,q,weite){
 const d=Math.hypot(q.x-p.x,q.z-p.z)||1;
 return {x:p.x+(q.x-p.x)/d*weite,z:p.z+(q.z-p.z)/d*weite}
}
// Welches der beiden Kinder meint der Spieler? Der kleinere waagerechte Winkel zur Blickrichtung zählt, bei fast gleichen bleibt `bisher`.
function waehleKind(spieler,kinder,bisher){
 const [a,b]=kinder.map(k=>{
  const w=Math.atan2(k.x-spieler.x,spieler.z-k.z)-spieler.yaw;
  return Math.abs(Math.atan2(Math.sin(w),Math.cos(w)))
 });
 if(bisher!=null&&Math.abs(a-b)<Math.PI/30)return bisher;
 return a<=b?0:1
}
// Prüft die Strecke alle .2 m samt beiden Enden. `frei(x,z)` antwortet für einen Punkt.
function streckeFrei(von,nach,frei){
 const n=Math.max(1,Math.ceil(Math.hypot(nach.x-von.x,nach.z-von.z)/.2-1e-9));
 for(let i=0;i<=n;i++)if(!frei(von.x+(nach.x-von.x)*i/n,von.z+(nach.z-von.z)*i/n))return false;
 return true
}
// Abstand von p zur Strecke und der Fußpunkt darauf.
function abstandZurStrecke(p,von,nach){
 const dx=nach.x-von.x,dz=nach.z-von.z,f=Math.max(0,Math.min(1,((p.x-von.x)*dx+(p.z-von.z)*dz)/(dx*dx+dz*dz||1)));
 const x=von.x+f*dx,z=von.z+f*dz;
 return {x,z,d:Math.hypot(p.x-x,p.z-z)}
}
// Wo ein Kind .35 m vor dem Ball steht, um ihn zu `ziel` zu schießen: auf seiner Seite, aber nie in der Schussbahn.
function schussplatz(ball,kind,ziel){
 const q=punktAuf({x:0,z:0},{x:ziel.x-ball.x,z:ziel.z-ball.z},1),x=kind.x-ball.x,z=kind.z-ball.z;
 if(x*q.x+z*q.z<=0)return punktAuf(ball,kind,.35);
 const seite=x*q.z-z*q.x<0?-1:1;
 return {x:ball.x+.35*seite*q.z,z:ball.z-.35*seite*q.x}
}
if(typeof module==='object')module.exports={BALL_AM_FUSS,ballbahn,punktAuf,waehleKind,streckeFrei,abstandZurStrecke,schussplatz};
