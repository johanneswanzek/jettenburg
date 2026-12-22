'use strict';
// Lenes Arbeitstakt am Webstuhl als reine Funktion ohne DOM (auch im Unit-Test geladen): Fällt zwischen zwei Bildern ein Schlag? Wichtige Namen: webtakt.
// Lenes Arbeitstakt am Webstuhl. Kein DOM und keine anderen Globalen: läuft auch in Node.
// vorher und jetzt sind die Phasen p=t*3.54+5 zweier Bilder. Der Anschlag fällt auf den oberen Umkehrpunkt von sin(p),
// das Streichen des Fadens .99 rad davor, das sind .28 Sekunden.
// Ab einer ganzen Periode zwischen zwei Bildern bleibt es still: Vergangene Schläge werden nie nachgespielt.
function webtakt(vorher,jetzt){
 const periode=2*Math.PI,oben=Math.PI/2,weite=jetzt-vorher;
 const ueber=p=>weite>0&&weite<periode&&Math.floor((jetzt-p)/periode)>Math.floor((vorher-p)/periode);
 return {streichen:ueber(oben-.99),anschlag:ueber(oben)}
}
if(typeof module==='object')module.exports={webtakt};
