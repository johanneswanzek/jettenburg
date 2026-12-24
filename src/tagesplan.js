'use strict';
// Wer im Dorf wohnt, was er tut und wo, je Tageszeit, als reine Daten und Rechnung ohne DOM und three.js (auch im Unit-Test geladen). Wichtige Namen: ARBEITEN, ARBEITSPLAETZE, BEWOHNER, vorhaben, stellePlaetze.
// haltung: Bewegung bei der Arbeit. ding: was die Hände halten oder was am Platz steht. klang: Eintrag aus KLAENGE im Takt der Arbeit. dauer: Sekunden am Platz, kürzeste und längste.
// draussen: So weit weg vom Haus darf der Platz liegen, sonst sucht stellePlaetze nah am Haus. weg: Der Platz darf auf dem Weg liegen.
const ARBEITEN={
 holz:{name:'hackt Holz',haltung:'hacken',ding:'axt',klang:'Holzhacken',dauer:[40,80]},
 wasser:{name:'schöpft Wasser',haltung:'schoepfen',ding:'eimer',klang:'Eimer',dauer:[14,24],weg:true},
 fegen:{name:'fegt vor der Tür',haltung:'fegen',ding:'besen',klang:'Besen',dauer:[30,60],weg:true},
 harken:{name:'harkt das Beet',haltung:'harken',ding:'harke',dauer:[40,80]},
 waesche:{name:'hängt Wäsche auf',haltung:'aufhaengen',ding:'tuch',dauer:[25,50]},
 spinnen:{name:'spinnt Wolle',haltung:'spinnen',ding:'spindel',dauer:[60,120],weg:true},
 fuettern:{name:'streut Futter',haltung:'streuen',ding:'schuessel',dauer:[18,30]},
 flicken:{name:'flickt den Zaun',haltung:'klopfen',ding:'hammer',klang:'Holzhacken',dauer:[35,70]},
 laden:{name:'lädt Säcke um',haltung:'heben',ding:'sack',dauer:[30,50],weg:true},
 handeln:{name:'feilscht am Stand',haltung:'zeigen',ding:null,dauer:[25,45],weg:true},
 trinken:{name:'trinkt einen Krug',haltung:'trinken',ding:'krug',dauer:[60,140],weg:true},
 beten:{name:'betet vor der Kirche',haltung:'beten',ding:null,dauer:[18,35],weg:true}
};
const ZEITEN=['morgen','nachmittag','abend','nacht'];
// Ungefähre Orte, verteilt über alle Straßen: [Kennung, Arbeit, x, z]. Den genauen, freien Platz sucht stellePlaetze beim Aufbau, damit neue Dinge im Dorf nichts verstellen.
const ARBEITSPLAETZE=[
 ['brunnen','wasser',-41,-24],['markt','handeln',-31,-17],['kirche','beten',-13,-14],['linde','spinnen',-18,14],
 ['hirsch-holz','holz',-78,-10],['hirsch-tuer','fegen',-90,8],['hirsch-beet','harken',-108,14],['hirsch-zaun','flicken',-128,-2],['hirsch-hof','fuettern',-142,10],['feldweg','laden',-138,60],
 ['kusterding-tuer','fegen',-68,-30],['kusterding-holz','holz',-82,-62],['baumgarten','harken',-52,-92],['baumgarten-hof','fuettern',-38,-76],
 ['auchtert-tuer','spinnen',-8,-50],['auchtert-zaun','flicken',22,-62],['auchtert-wasch','waesche',45,-66],['auchtert-ost','laden',84,-90],['auchtert-holz','holz',118,-108],
 ['fauser','fegen',54,-32],['fauser-beet','harken',62,-62],['bainken','fuettern',146,-50],['bainken-holz','holz',172,-44],['brunnen-nord','waesche',122,-72],
 ['laufbrunnen','wasser',58,33],['brunnenstr','spinnen',80,20],['brunnenstr-ost','fegen',104,-16],['ochsengasse','laden',136,12],
 ['dorf-hof','harken',38,54],['dorf-tuer','fegen',74,84],['dorf-holz','holz',100,94],['ochsen','trinken',146,56],['ochsen-hof','laden',162,60],['ochsen-tisch','trinken',151,52],
 ['friedrich','spinnen',-24,54],['friedrich-wasch','waesche',-26,66],['friedrich-zaun','flicken',-14,86],
 ['maehringer','fegen',10,132],['maehringer-hof','fuettern',26,166],['maehringer-holz','holz',44,204],['maehringer-sued','laden',72,262],['maehringer-beet','harken',86,290],
 ['toracker','flicken',50,128],['toracker-hof','fuettern',78,112],['heine','waesche',116,112],['heine-sued','harken',132,164],['bubwiesen','laden',118,214],
 ['wilhelm','spinnen',166,92],['wilhelm-sued','flicken',184,152],['friedhof','beten',-40,130],['friedhof-west','flicken',-84,140],['bahnwasen','holz',-6,194],['bahnwasen-west','harken',-52,206]
].map(([id,art,x,z])=>({id,art,x,z}));
// [Haus x, z, Plätze am Tag, Plätze am Abend]. Reihenfolge und Zahl folgen `names` in bewohner.js: gerade Nummern sind Frauen, ungerade Männer.
// Am Tag gehen alle reihum ihre Plätze ab. Wer zwei Viertel nennt, läuft dazwischen durchs Dorf und belebt den Weg.
const HAUSHALTE=[
 [-46,-6,'brunnen kusterding-tuer markt','kirche brunnen'],[-20,18,'hirsch-holz markt linde','ochsen'],[-4,-54,'auchtert-tuer brunnen auchtert-wasch','auchtert-tuer'],[30,-66,'auchtert-zaun auchtert-ost markt','ochsen-tisch'],
 [48,-60,'auchtert-wasch fauser-beet laufbrunnen','fauser'],[64,-8,'fauser brunnenstr-ost laufbrunnen','brunnenstr'],[84,16,'brunnenstr laufbrunnen dorf-hof','brunnenstr'],[104,-10,'ochsengasse bainken-holz ochsen-hof','ochsen'],
 [128,-52,'brunnen-nord bainken brunnenstr-ost','bainken'],[176,-50,'bainken-holz auchtert-holz bainken','bainken-holz'],[150,-46,'bainken brunnen-nord brunnenstr','bainken'],[120,-112,'auchtert-holz auchtert-ost brunnen-nord','auchtert-ost'],
 [-60,-36,'kusterding-tuer baumgarten-hof brunnen','kusterding-tuer'],[-88,-58,'kusterding-holz baumgarten hirsch-zaun','ochsen-tisch'],[-44,-80,'baumgarten-hof baumgarten markt','baumgarten-hof'],[-84,10,'hirsch-tuer hirsch-zaun feldweg','hirsch-tuer'],
 [-104,18,'hirsch-beet hirsch-hof brunnen','hirsch-tuer'],[-136,-4,'hirsch-zaun feldweg hirsch-holz','hirsch-zaun'],[-146,14,'hirsch-hof hirsch-beet feldweg','hirsch-hof'],[-30,50,'friedrich-zaun dorf-hof markt','friedrich'],
 [-20,60,'friedrich friedrich-wasch linde','friedrich'],[-20,78,'friedrich-zaun maehringer-holz friedhof','ochsen'],[4,126,'maehringer friedhof toracker-hof','kirche maehringer'],[20,150,'maehringer-holz toracker maehringer-sued','maehringer'],
 [34,174,'maehringer-hof bahnwasen-west maehringer','maehringer-hof'],[60,236,'maehringer-sued bubwiesen maehringer-holz','maehringer-sued'],[90,282,'maehringer-beet maehringer-sued bubwiesen','maehringer-beet'],[40,126,'toracker dorf-holz maehringer','toracker'],
 [76,104,'toracker-hof heine dorf-tuer','toracker-hof'],[108,96,'dorf-holz ochsen-hof toracker','ochsen-tisch'],[78,88,'dorf-tuer laufbrunnen toracker-hof','dorf-tuer'],[132,150,'heine-sued bubwiesen wilhelm-sued','heine'],
 [120,120,'heine heine-sued wilhelm','heine'],[188,158,'wilhelm-sued ochsen-hof wilhelm','ochsen'],[168,98,'wilhelm ochsen heine','wilhelm'],[-10,200,'bahnwasen friedhof-west bahnwasen-west','bahnwasen'],
 [-56,210,'bahnwasen-west friedhof maehringer-hof','bahnwasen-west'],[-90,146,'friedhof-west feldweg bahnwasen','friedhof-west'],[-36,124,'friedhof friedrich-wasch friedhof-west','friedhof'],[156,26,'ochsengasse ochsen brunnenstr-ost','ochsen']
];
const BEWOHNER=HAUSHALTE.map(([x,z,tag,abend],i)=>({i,heim:{x,z},tag:tag.split(' '),abend:abend.split(' ')}));
// Der wievielte Gang ist es? Nachts bleibt jeder daheim (null). Morgens beginnt jeder an seinem ersten Platz, damit das Dorf nicht im Gleichschritt aufbricht, versetzt um seine Nummer.
function vorhaben(bewohner,zeit,gang){
 if(zeit==='nacht')return null;
 const liste=zeit==='abend'?bewohner.abend:bewohner.tag;
 return liste[(gang+(zeit==='morgen'?0:bewohner.i))%liste.length]
}
// Sucht zu jedem Platz die nächste freie Stelle. `frei(x,z,r)`, `aufWeg(x,z)`, `erreichbar(x,z)` fragt die Welt. Wer keinen Platz findet, fehlt im Ergebnis.
// Geblickt wird zum nächsten Weg, damit man den Leuten bei der Arbeit nicht nur auf den Rücken sieht: `zumWeg(x,z)` liefert den Punkt dort.
function stellePlaetze({frei,aufWeg,erreichbar,zumWeg}){
 const fertig=new Map(),belegt=[];
 for(const p of ARBEITSPLAETZE)for(let n=0;n<420;n++){
  const a=n*2.4,r=Math.sqrt(n)*.62,x=p.x+r*Math.sin(a),z=p.z+r*Math.cos(a);
  if(!frei(x,z,.75)||!ARBEITEN[p.art].weg&&aufWeg(x,z)||belegt.some(q=>Math.hypot(q.x-x,q.z-z)<2.4)||!erreichbar(x,z))continue;
  const q=zumWeg(x,z),platz={...p,x,z,blick:Math.atan2(q.x-x,q.z-z)};
  belegt.push(platz);fertig.set(p.id,platz);break
 }
 return fertig
}
export {ARBEITEN,BEWOHNER,ARBEITSPLAETZE,ZEITEN,stellePlaetze,vorhaben};
