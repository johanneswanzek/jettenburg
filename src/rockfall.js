'use strict';
// Fall des Rocks über den Beinen als reine Rechnung ohne DOM (auch im Unit-Test geladen). Wichtige Namen: BAHNEN, bahnRichtung, bahnGewichte, rockfall.
// Der Rock hängt nicht an einem Bein, sondern liegt als Glocke um beide. Zwölf Bahnen teilen ihn rundum, 0 ist vorn, 3 links.
// Jede Bahn folgt dem Bein, das in ihre Richtung am weitesten ausgreift. Drückt keines gegen den Stoff, hängt sie lose herab.
const BAHNEN=12,KNIESPIEL=.001,SAUMSPIEL=.02,WEICH=.05,MITFALL=.9,BREITER=.23,BEINABSTAND=.14,SEITE=.4,HEBT=.4,ANLAGE=.11,SCHUH=.5;
const bahnRichtung=k=>[Math.sin(k*2*Math.PI/BAHNEN),Math.cos(k*2*Math.PI/BAHNEN)];
// Zwischen welchen Bahnen ein Punkt des Rocks liegt, `teil` ist der Anteil von b. Oben gehört er zur Hüfte, unterhalb des Knies zum unteren Teil der Bahn.
function bahnGewichte(x,y,z,taille){
 const klemme=w=>Math.max(0,Math.min(1,w)),frei=klemme((taille-.03-y)/.33),unten=klemme((.56-y)*4.2);
 const lage=(Math.atan2(x,z)/(2*Math.PI)*BAHNEN+BAHNEN)%BAHNEN,a=Math.floor(lage)%BAHNEN;
 return {a,b:(a+1)%BAHNEN,teil:lage-Math.floor(lage),frei,unten}
}
// Das Bein, das in Richtung einer Bahn am weitesten hinausragt, und der Weg [x,y,z], den es den Stoff mitnimmt. Ragen beide gleich weit, zählt die Mitte, so springt nichts beim Wechsel.
function mitnahme(links,rechts,rx,rz,spiel){
 const w=1/(1+Math.exp(-((links[0]-rechts[0]+2*BEINABSTAND)*rx+(links[2]-rechts[2])*rz)/WEICH)),weg=links.map((l,k)=>l*w+rechts[k]*(1-w));
 // Hebt sich die Ferse, rutscht der Saum an ihr herab und steigt nur zum Teil mit. An der Seite gleitet der Stoff am Bein entlang und geht nur halb mit.
 const druck=weg[0]*rx+weg[2]*rz,f=Math.max(druck>spiel?1-spiel/druck:0,SEITE*rx*rx);
 return [weg[0]*f+rx*BREITER*Math.hypot(weg[0],weg[2]),weg[1]*f*HEBT,weg[2]*f]
}
// Je höher die Ferse schwingt, desto weiter oben liegt die Wade am Stoff. Liefert den Weg des Beins auf Kniehöhe des Rocks.
const wade=(knie,fuss)=>{const s=Math.max(0,Math.min(1,ANLAGE/Math.max(.01,.38+knie[1]-fuss[1])));return knie.map((w,n)=>w+(fuss[n]-w)*s)};
// Eingaben sind die Wege von Knien und Füßen gegenüber der Ruhelage, [x,y,z] in Metern. Liefert für Bahn k, wohin der Stoff auf Knie- und Saumhöhe rückt: `knie` und `saum` je [x,y,z].
function rockfall(k,knieLinks,knieRechts,fussLinks,fussRechts){
 const [rx,rz]=bahnRichtung(k),am=mitnahme(knieLinks,knieRechts,rx,rz,KNIESPIEL),an=mitnahme(wade(knieLinks,fussLinks),wade(knieRechts,fussRechts),rx,rz,KNIESPIEL);
 // Vorn liegt meist das Knie am Stoff, hinten die Wade.
 const vor=1/(1+Math.exp(((an[0]-am[0])*rx+(an[2]-am[2])*rz)/.008)),knie=am.map((w,n)=>w*vor+an[n]*(1-vor)),fuss=mitnahme(fussLinks,fussRechts,rx,rz,SAUMSPIEL);
 // Eine angehobene Ferse stellt den Schuh auf, er drückt den Saum noch weiter hinaus.
 const hub=Math.max(0,fuss[1])/HEBT*SCHUH*Math.max(0,Math.min(1,(fuss[0]*rx+fuss[2]*rz)/.06));fuss[0]+=rx*hub;fuss[2]+=rz*hub;
 // Unter dem Knie fällt der Stoff fast senkrecht, bis Wade oder Ferse ihn hinausdrücken.
 const mehr=Math.max(0,(fuss[0]-knie[0]*MITFALL)*rx+(fuss[2]-knie[2]*MITFALL)*rz),anteil=mehr/(mehr+.008);
 return {knie,saum:knie.map((w,n)=>(n===1?w:w*MITFALL)*(1-anteil)+fuss[n]*anteil)}
}
export {BAHNEN,bahnGewichte,bahnRichtung,rockfall};
