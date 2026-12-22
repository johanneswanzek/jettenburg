'use strict';
// Die Maus am Schild des Rathauses: Zeichnung und Fundbedingung, auch im Unit-Test geladen. Wichtige Namen: mausPfad, ritzFund.
// Die Maus mit der dritten Ähre am Schild des Rathauses. mausPfad zeichnet sie in einer Vorlage von 384 × 512 Punkten,
// für die Ritzung im Lack (ort.js) und für das Auftragsbuch (regie.js). ritzFund ist reine Rechnung und läuft auch im Unit-Test.
function mausPfad(g){
 g.lineWidth=6;g.lineCap=g.lineJoin='round';
 g.beginPath();g.moveTo(152,364);g.bezierCurveTo(154,336,186,326,208,344);g.lineTo(240,366);g.quadraticCurveTo(222,380,200,380);g.lineTo(166,380);g.quadraticCurveTo(150,378,152,364);g.stroke();
 for(const [x,y,r] of [[199,335,10],[215,340,8]]){g.beginPath();g.arc(x,y,r,0,7);g.fill()}
 g.beginPath();g.arc(221,360,3.5,0,7);g.fill();
 g.beginPath();g.moveTo(153,370);g.bezierCurveTo(130,372,128,398,146,396);g.bezierCurveTo(158,394,150,384,144,388);g.stroke();
 for(const x of [172,204]){g.beginPath();g.moveTo(x,380);g.lineTo(x+7,389);g.stroke()}
 g.beginPath();g.moveTo(236,368);g.bezierCurveTo(250,330,222,300,176,292);g.stroke();
 for(const [x,y,a] of [[218,309,.65],[204,301,.5],[190,296,.35]])for(const b of [-1,1]){
  g.beginPath();g.ellipse(x-b*8*Math.sin(a),y+b*8*Math.cos(a),9,4.5,a+b*.5,0,7);g.fill()
 }
}
// seitlich, vorne: Meter der Kamera im Raum der Tafel. blick: Kosinus zwischen Blick und Richtung zur Schildmitte.
function ritzFund(seitlich,vorne,blick,gefunden){
 if(gefunden||!Number.isFinite(seitlich+vorne+blick)||vorne<=0||blick<.97)return false;
 const weit=Math.hypot(seitlich,vorne),winkel=Math.atan2(Math.abs(seitlich),vorne)*180/Math.PI;
 return weit>=1.4&&weit<=3.6&&winkel>=36&&winkel<=56
}
if(typeof module==='object')module.exports={mausPfad,ritzFund};
