'use strict';
// Gegenstände als Daten und die Regeln der Tasche als reine Funktionen ohne DOM. Wichtige Namen: DINGE, PLAETZE, FUNDORTE, neueTasche, hat, gib, nimm, legeAn, legeAb, wirkung, liesTasche, wendeStufeAn, wendeStationAn, tascheAusStufen.
// Kein DOM und keine anderen Globalen: läuft auch in Node (tests/unit/gegenstaende.test.js).
//
// Ein Gegenstand: name, art, text (ein Satz für die Tasche). Dazu nach Bedarf
//  mehrzahl  Name ab zwei Stück
//  platz     Platz am Körper aus PLAETZE, macht den Gegenstand anlegbar
//  beide     braucht beide Hände: Anlegen räumt die linke, eine neue linke räumt ihn
//  tempo     Faktor auf die Gehgeschwindigkeit, solange er angelegt ist
//  licht     leuchtet in der Hand
//  aermel    Farbe des Ärmels an der eigenen Hand
//  staerkt   Sekunden, die eine Speise den Schritt beflügelt. Sie wird dabei verbraucht
// Art 'auftrag' lässt sich weder anlegen noch essen und geht nur durch den Auftrag verloren.
const ARTEN={waffe:'Waffe',werkzeug:'Werkzeug',kleidung:'Kleidung',speise:'Speise',auftrag:'Für einen Auftrag',habe:'Habe'};
const PLAETZE={kopf:'Kopf',leib:'Leib',rechts:'Rechte Hand',links:'Linke Hand',fuss:'Füße'};
const DINGE={
 kittel:{name:'Leinenkittel',art:'kleidung',platz:'leib',aermel:0xb9aa88,text:'Ungebleicht, an den Ellenbogen geflickt. So geht hier jeder zur Arbeit.'},
 umhang:{name:'Lodenumhang',art:'kleidung',platz:'leib',aermel:0x4b5340,text:'Schwerer gewalkter Loden. Hält den Wind auf den Härten ab.'},
 strohhut:{name:'Strohhut',art:'kleidung',platz:'kopf',text:'Breite Krempe, von der Ernte ausgeblichen.'},
 bundschuhe:{name:'Bundschuhe',art:'kleidung',platz:'fuss',text:'Rindsleder mit langem Riemen, wie es der gemeine Mann trägt.'},
 wanderstab:{name:'Wanderstab',art:'werkzeug',platz:'rechts',tempo:1.12,text:'Zähe Esche mit Eisenspitze. Mit ihm geht es rascher voran.'},
 bauernwehr:{name:'Bauernwehr',art:'waffe',platz:'rechts',text:'Langes Messer mit Nagel am Griff. Jeder Hausvater trägt eines am Gürtel.'},
 beil:{name:'Handbeil',art:'waffe',platz:'rechts',text:'Für Reisig gemacht. In der Not auch für anderes.'},
 spiess:{name:'Spieß',art:'waffe',platz:'rechts',beide:true,text:'Für die Landfolge, wenn die Herrschaft ruft. Braucht beide Hände.'},
 laterne:{name:'Hornlaterne',art:'werkzeug',platz:'links',licht:true,text:'Dünn geschabtes Horn schützt die Kerze vor dem Wind.'},
 brotlaib:{name:'Warmer Brotlaib',mehrzahl:'Warme Brotlaibe',art:'auftrag',text:'Von Agnes gebacken. Er ist für Konrad an der Kirche.'},
 bachminze:{name:'Zweig Bachminze',mehrzahl:'Zweige Bachminze',art:'auftrag',text:'Frisch vom Hollbach. Die Finger riechen noch danach.'},
 eichenkeil:{name:'Keil aus Eiche',mehrzahl:'Keile aus Eiche',art:'auftrag',text:'Veit hat ihn für Lenes Webstuhl zugeschnitten.'},
 minzkrug:{name:'Krug mit Minzwasser',mehrzahl:'Krüge mit Minzwasser',art:'auftrag',text:'Kühles Wasser aus der Brunnenstraße, für die Tische am Ochsen.'},
 // Für die Questreihen in src/reihen.js.
 weidenruten:{name:'Weidenrute',mehrzahl:'Weidenruten',art:'auftrag',text:'Biegsam und geschält, zum Binden von Reifen.'},
 mehlprobe:{name:'Säckchen Mehl',mehrzahl:'Säckchen Mehl',art:'auftrag',text:'Eine Handvoll aus der Mühle, fest zugebunden.'},
 gewichtsstein:{name:'Gewichtsstein',mehrzahl:'Gewichtssteine',art:'auftrag',text:'Ein Stein mit eingeschlagener Marke, zum Wiegen.'},
 riemen:{name:'Glockenriemen',art:'auftrag',text:'Zwei Finger breites Leder. Daran hängt der Klöppel der Glocke.'},
 kerzen:{name:'Altarkerze',mehrzahl:'Altarkerzen',art:'auftrag',text:'Für die Messe in St. Ulrich. Hell brennt sie auf jeden Fall.'},
 altartuch:{name:'Altartuch',art:'auftrag',text:'Gebleichtes Leinen mit rotem Streifen, aus Lenes Webstube.'},
 kraeuterstrauss:{name:'Kräuterstrauß',art:'auftrag',text:'Salbei und Rosmarin aus Elsbeths Garten. Der Duft hängt schon im Ärmel.'},
 balken:{name:'Eichenbalken',art:'auftrag',text:'Altes Holz von der Burg, hart wie Stein. Er soll die Glocke tragen.'},
 burgnagel:{name:'Alter Nagel',mehrzahl:'Alte Nägel',art:'auftrag',text:'Handgeschmiedet und rostig, vom Platz der alten Burg.'},
 beinwell:{name:'Beinwellwurzel',mehrzahl:'Beinwellwurzeln',art:'auftrag',text:'Außen schwarz, innen weiß. Hilft bei Brüchen und Prellungen.'},
 lammglocke:{name:'Lammglocke',art:'auftrag',text:'Kleine Schelle aus Blech an einem Lederband.'},
 daubenbecher:{name:'Daubenbecher',art:'habe',text:'Aus kleinen Dauben gebunden wie ein Fass. Hält dicht.'},
 wirtsmesser:{name:'Messer des Wirts',art:'waffe',platz:'rechts',text:'Schmale Klinge, Griff aus Hirschhorn. Liegt gut in der Hand.'},
 schwalbenfeder:{name:'Schwalbenfeder',art:'habe',text:'Vom Kirchturm, blauschwarz und leicht wie nichts.'},
 rosenkranz:{name:'Rosenkranz',art:'habe',text:'Perlen aus Birnholz, von vielen Fingern glatt gebetet.'},
 kreisel:{name:'Kreisel',art:'habe',text:'Aus dem letzten guten Stück eines morschen Eichenbalkens gedreht.'},
 hirtenstab:{name:'Hirtenstab',art:'werkzeug',platz:'rechts',tempo:1.12,text:'Mit eiserner Schaufel am Ende und einem Haken für Lämmerbeine.'},
 leinen:{name:'Blaues Leinen',art:'habe',text:'Mit Waid gefärbt, von Lene gewebt. Zu schade zum Zerschneiden.'},
 fladen:{name:'Zwetschgenfladen',art:'speise',staerkt:90,text:'Noch warm. Wer ihn isst, geht eine Weile leichter.'},
 apfel:{name:'Apfel',mehrzahl:'Äpfel',art:'speise',staerkt:30,text:'Klein, fest und sauer. Vom letzten Herbst.'},
 lamm:{name:'Lamm',mehrzahl:'Lämmer',art:'auftrag',text:'Ein müdes Tier mit schwarzem Ohr. Es zappelt auf dem Arm.'},
 floete:{name:'Geschnitzte Flöte',art:'habe',text:'Holunder, im Winter geschnitzt. Leise blasen, sonst laufen dir die Schafe nach.'},
 hirschriemen:{name:'Riemen aus Hirschleder',art:'auftrag',text:'Breit und weich. Er hielt einmal den Klöppel von St. Ulrich.'},
 kraut:{name:'Handvoll Kräuter',mehrzahl:'Handvoll Kräuter',art:'auftrag',text:'Eichenrinde und Blüten vom Hollbach, für Elsbeths Sud.'},
 sud:{name:'Topf mit Sud',mehrzahl:'Töpfe mit Sud',art:'auftrag',text:'Noch warm und bitter. Für die Klauen der Schafe.'},
 wolle:{name:'Säckchen Wolle',mehrzahl:'Säckchen Wolle',art:'habe',text:'Die feinste, vom Hals. Für ein Kissen reicht es.'},
 grenzstein:{name:'Grenzstein',mehrzahl:'Grenzsteine',art:'auftrag',text:'Schwer, mit eingehauenem Kreuz. Er gehört auf seine drei Scherben.'},
 gaensefeder:{name:'Gänsefeder',mehrzahl:'Gänsefedern',art:'habe',text:'Weiß und breit, aus dem Flügel der Gans, die Jettenburg gefressen hat.'},
 heller:{name:'Heller',mehrzahl:'Heller',art:'habe',text:'Kleine Münze mit einer Hand darauf, geprägt in Schwäbisch Hall.'}
};
// Was im Dorf liegt und sich aufheben lässt, je Schlüssel ein Fund. auf: Unterlage (boden, fass, kiste, klotz). neben: Fass, an dem etwas lehnt, als Abstand in Blickrichtung des Funds.
// hoehe hebt den Griffpunkt des Netzes über die Unterlage. dreh, kipp, roll drehen um Hochachse, Quer- und Längsachse. Der Schlüssel steht im Spielstand und bleibt deshalb.
const FUNDORTE={
 stab:{ding:'wanderstab',x:-37.5,z:-3.5,dreh:.6,kipp:.3,hoehe:1.09,neben:.3},
 beil:{ding:'beil',x:2,z:13,auf:'klotz',dreh:.9,kipp:1.92,hoehe:.135},
 umhang:{ding:'umhang',x:-3,z:-13,auf:'kiste',dreh:.5},
 spiess:{ding:'spiess',x:20.5,z:25,dreh:.4,kipp:.3,hoehe:1.06,neben:.3},
 hut:{ding:'strohhut',x:-37.5,z:55.5,auf:'fass',dreh:.3,hoehe:.03},
 messer:{ding:'bauernwehr',x:-104,z:89,auf:'kiste',dreh:-.4,roll:Math.PI/2,hoehe:.012},
 laterne:{ding:'laterne',x:149,z:67,auf:'kiste',dreh:.7,hoehe:.307},
 aepfelWest:{ding:'apfel',menge:3,x:-70,z:16.5,auf:'kiste'},
 aepfelSued:{ding:'apfel',menge:2,x:-3.5,z:46,auf:'kiste'},
 aepfelOst:{ding:'apfel',menge:3,x:51,z:31,auf:'kiste'}
};
// Womit jeder Rundgang beginnt.
const ANFANGSHABE=['kittel','bundschuhe'],STAPEL=99,SCHRITT_GESTAERKT=1.1;
const kennt=id=>typeof id==='string'&&Object.hasOwn(DINGE,id);
const stueckzahl=n=>Number.isInteger(n)&&n>=1;
// Eine Tasche: dinge {id: Anzahl}, an {platz: id}, funde [Schlüssel aus FUNDORTE]. Angelegtes zählt weiter in dinge.
const leereTasche=()=>({dinge:{},an:{},funde:[]});
function neueTasche(){
 const tasche=leereTasche();
 for(const id of ANFANGSHABE){gib(tasche,id);legeAn(tasche,id)}
 return tasche
}
const anzahl=(tasche,id)=>Object.hasOwn(tasche.dinge,id)?tasche.dinge[id]:0;
const hat=(tasche,id,n=1)=>anzahl(tasche,id)>=n;
const dingName=(id,n=1)=>n>1?n+' '+(DINGE[id].mehrzahl||DINGE[id].name):DINGE[id].name;
// Ein unbekannter Name ist ein Fehler im Auftrag und soll im Test auffallen, nicht still verschwinden.
function pruefeDing(id,n){if(!kennt(id)||!stueckzahl(n))throw new Error('Kein Gegenstand: '+n+' × '+id)}
function gib(tasche,id,n=1){pruefeDing(id,n);tasche.dinge[id]=Math.min(STAPEL,anzahl(tasche,id)+n)}
// Ganz oder gar nicht. Das letzte Stück verlässt auch seinen Platz am Körper.
function nimm(tasche,id,n=1){
 pruefeDing(id,n);
 if(!hat(tasche,id,n))return false;
 if(tasche.dinge[id]>n){tasche.dinge[id]-=n;return true}
 delete tasche.dinge[id];
 for(const platz in tasche.an)if(tasche.an[platz]===id)delete tasche.an[platz];
 return true
}
function legeAn(tasche,id){
 const ding=kennt(id)?DINGE[id]:null;
 if(!ding?.platz||!hat(tasche,id))return false;
 if(ding.beide)delete tasche.an.links;
 if(ding.platz==='links'&&DINGE[tasche.an.rechts]?.beide)delete tasche.an.rechts;
 tasche.an[ding.platz]=id;
 return true
}
function legeAb(tasche,platz){
 if(!Object.hasOwn(tasche.an,platz))return false;
 delete tasche.an[platz];return true
}
const traegt=(tasche,id)=>Object.values(tasche.an).includes(id);
// Was die Ausrüstung bewirkt. gestaerkt: Eine Speise wirkt noch.
function wirkung(tasche,gestaerkt=false){
 let tempo=gestaerkt?SCHRITT_GESTAERKT:1,licht=false;
 for(const id of Object.values(tasche.an)){tempo*=DINGE[id].tempo||1;licht=licht||!!DINGE[id].licht}
 return {tempo,licht}
}
// Prüft eine gespeicherte Tasche. Was dieses Spiel nicht kennt, fällt einzeln weg. Ohne brauchbare Tasche null.
function liesTasche(roh){
 const ding=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
 if(!ding(roh)||!ding(roh.dinge))return null;
 const tasche=leereTasche();
 for(const [id,n] of Object.entries(roh.dinge))if(kennt(id)&&stueckzahl(n))gib(tasche,id,n);
 if(ding(roh.an))for(const platz in PLAETZE){const id=roh.an[platz];if(kennt(id)&&DINGE[id].platz===platz)legeAn(tasche,id)}
 if(Array.isArray(roh.funde))tasche.funde=[...new Set(roh.funde)].filter(k=>Object.hasOwn(FUNDORTE,k));
 return tasche
}
// Eine Stufe eines Auftrags nennt in nimmt und gibt je {id: Anzahl}. Beides geschieht, wenn sie abgeschlossen ist.
// Fehlt etwas in der Tasche, geht der Auftrag trotzdem weiter: Ein alter Spielstand darf niemanden festhalten.
// Liefert, was sich geändert hat, für den Hinweis.
function wendeStufeAn(tasche,stufe){
 const genommen=Object.entries(stufe?.nimmt||{}).filter(([id,n])=>nimm(tasche,id,Math.min(n,anzahl(tasche,id)||n)));
 const erhalten=Object.entries(stufe?.gibt||{});
 for(const [id,n] of erhalten)gib(tasche,id,n);
 return {genommen,erhalten}
}
// Eine einzelne Station der Stufe ist erledigt.
function wendeStationAn(tasche,stufe){return wendeStufeAn(tasche,{gibt:stufe?.jeStation})}
// Spielstände aus der Zeit vor der Tasche: Was die abgeschlossenen Stufen und die ersten Stationen der laufenden gegeben und genommen haben.
// gezaehlt: Die ersten Questreihen führten ihre Gegenstände in progress.reihen.dinge selbst.
function tascheAusStufen(stufen,stage,stationen=0,gezaehlt={}){
 const tasche=neueTasche();
 stufen.slice(0,stage).forEach(stufe=>{for(let k=0;k<(stufe.orte?.length||0);k++)wendeStationAn(tasche,stufe);wendeStufeAn(tasche,stufe)});
 for(let k=0;k<stationen;k++)wendeStationAn(tasche,stufen[stage]);
 if(gezaehlt!==null&&typeof gezaehlt==='object')for(const [id,n] of Object.entries(gezaehlt))if(Object.hasOwn(DINGE,id)&&Number.isInteger(n)&&n>0&&n<100)gib(tasche,id,n);
 return tasche
}
export {ARTEN,DINGE,FUNDORTE,PLAETZE,STAPEL,anzahl,dingName,gib,hat,leereTasche,legeAb,legeAn,liesTasche,neueTasche,nimm,tascheAusStufen,traegt,wendeStationAn,wendeStufeAn,wirkung};
