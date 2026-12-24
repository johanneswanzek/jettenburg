'use strict';
// Dorfdinge aus Blender: Karren, Fässer, Körbe, Holzstapel, Obst und Geschirr, zu Szenen geordnet. Wichtige Namen: SZENEN, DINGPLAETZE, stelleDinge.
// Der Platz jedes Dings steht vor dem Start fest (Kollision, Bodenschatten, Wiese). Die Formen kommen erst nach dem Startknopf.
// Eine Zeile einer Szene: [Ding, u, v, Drehung, Inhalt]. u läuft an der Wand entlang, v ist der Abstand der Rückseite von der Wand.
// Der Inhalt steht in den Maßen des Dings auf seiner Platte: [Ding, x, z, Drehung, Höhe über der Platte].
import {H,T,V,batches,clamp,cos,dist,draw,file,flush,frame,frameAt,intersects,obstacles,pi,region,roads,scene,setzeWelt,sin,small,sun,tex,tuerPlaetze,up,wagenplaetze} from './welt.js';
import {assets,holeDaten,stempleBoden} from './details.js';
import {legeKleinkram} from './kleinkram.js';
import {errands} from './auftrag.js';
import {GAESTE} from './reihen.js';
import {footprints,landmarks} from './ort.js';
import {besuche} from './tagwerk.js';
import {anfang,maleStandbild,player,playing,started} from './spiel.js';
import {eingeschlossen,inDerWelt,trifft,trifftRechteck} from './kollision.js';
import {einzelbau,hausTest} from './siedlung.js';
import {waterAt} from './alltag.js';
import {haustuerWege,verdichte,wegSuche} from './dichte.js';
import {sperreWiese} from './wiese.js';
import {prevOrigin} from './licht.js';
import {FUNDORTE} from './gegenstaende.js';
import {spaeter} from './nachladen.js';
import {nimmFormen} from './geraete.js';
const PLATTE={holztisch:.757,vorratsbank:.513,sitzbank:.457,stammbank:.434,bienenstand:.498,trockengestell:1.71,truhe:.462,weinfass:.85,arbeitstisch:.795,melkschemel:.278,karren:.68,brettstapel:.425};
const MAHLZEIT=[['teller',-.45,.16],['loeffel',-.27,.17,.3],['brotlaib',-.5,-.14,.4],['bierkrug',-.12,.2,2.2],['steinkrug',.08,-.12,.8],['schale',.4,.12],['holzbecher',.62,.16],['apfel',.31,-.17,1],['apfel',.38,-.11,3],['kaese',.62,-.16,.5]];
const SZENEN={
 holz:[['holzstapel',0,0],['hackklotz',1.75,.45,.4],['scheite',1.7,1.35,.7],['streu',.7,.9]],
 holzklein:[['holzstapel_klein',0,0],['hackklotz',1.12,.35,-.3],['scheite',.35,1,2.1]],
 wasser:[['regenfass',0,0],['holzeimer',.6,.12,.5],['zuber',1.2,.08,.2],['wasserkrug',.62,.62,1.1]],
 waschen:[['waschbank',0,.25,.08],['zuber',1.05,.2,.4],['waeschekorb',-1.05,.25,-.2],['wassereimer',.62,1.0,.9]],
 geraete:[['geraete_acker',0,0],['schubkarre',1.6,.3,.15],['kiepe',-.95,.06,.3]],
 ernte:[['geraete_ernte',0,0],['garbe',1.05,.04,.4],['garbe',1.5,.1,1.9],['garbe',1.27,.5,3.3],['sack_offen',-1.0,.08,.2],['getreidesack',-1.55,.06,-.1],['sack_liegend',-1.3,.62,.3]],
 vorrat:[['weinfass',0,0,.7],['weinfass',.74,.03,2.1],['getreidesack',1.45,.05],['getreidesack',2.08,.1,.5],['holzeimer',.42,.8,1]],
 keller:[['fass_liegend',0,.05],['fass_liegend',1.05,.05,0],['weinfass',-.95,.06,1.4,[['bierkrug',.08,.02,.4],['holzbecher',-.12,.08]]],['melkschemel',-.8,.95,.4]],
 kueche:[['vorratsbank',0,0,0,[['wasserkrug',-.36,0,.6],['milchsatte',-.02,0],['steinkrug',.34,0,2]]],['kohlkiste',1.1,.06,.05],['zwiebelkorb',1.08,.75],['butterfass',-.9,.1],['melkschemel',-.95,.6,.7]],
 obst:[['obstkiste',0,.02],['obstkiste',.68,.05,.08],['birnenkorb',1.3,.06,.4],['weidenkorb',-.62,.08,.9],['apfel',-.25,.62,1],['birne',.12,.71,2],['apfel',.5,.6]],
 gemuese:[['kohlkiste',0,.02],['lattenkiste',.82,.04,-.06],['kohl',-.6,.12,.5],['kohl',-.72,.5,2],['kiepe',1.5,.05,.2],['rueben',-.2,.75,.4],['rueben',.32,.9,1.2]],
 sitz:[['sitzbank',0,.04,0,[['bierkrug',.55,0,.5],['schale',.28,.02]]],['weidenkorb',1.2,.06,.3],['besen',-1.15,.02]],
 stamm:[['stammbank',0,.06],['holzeimer',1.15,.08,.3],['flechtkorb',-1.45,.08,.1],['streu',.2,.5,1]],
 wolle:[['truhe',0,0],['wollkorb',.92,.05],['wollkorb',1.38,.12,1],['melkschemel',1.1,.62,.2]],
 brett:[['brettstapel',0,.05],['saegebock',.3,1.35,.1],['scheite',-1.42,1.5,1]],
 zimmer:[['arbeitstisch',0,.3,0],['balken',.4,1.65,.04],['holzeimer',1.15,.35],['streu',-.1,1,.6]],
 karren:[['karren',0,.15],['wagenrad',1.75,0],['seilrolle',1.75,.5,.6]],
 heukarren:[['heukarren',0,.2],['heuhaufen',2.45,.05,.4],['streu',1.6,1.6,.3]],
 pflug:[['pflug',0,.12],['egge',2.05,0],['joch',-2.3,.02]],
 mist:[['misthaufen',0,.5,.2],['schubkarre',2.35,.7,.5],['streu',1.4,1.6]],
 stall:[['futtertrog',0,.05],['heuhaufen',2.35,.1,1.2],['holzeimer',1.15,.12,.2],['streu',.3,.65,.8]],
 traenke:[['steintrog',0,.06],['wassereimer',.92,.1],['streu',-.3,.7,2]],
 huehner:[['huehnerstiege',0,.05],['huehnerkorb',1.35,.12,.5],['streu',.6,.9,1.4],['eierkorb',-.95,.1]],
 schleifen:[['schleifstein',0,.35,.3],['geraete_ernte',1.35,0],['holzeimer',-.6,.3]],
 schmied:[['amboss',0,.65,.3],['schleifstein',1.15,.4,-.2],['regenfass',-1.05,.05],['wagenrad',2.1,0],['seilrolle',-.82,.98]],
 steine:[['steinhaufen',0,.12,.4],['feldstein',1.05,.3,.6],['muehlstein',-1.35,.02],['geraete_acker',1.75,0]],
 trocknen:[['trockengestell',0,.1,0,Array.from({length:7},(_,i)=>[[2,5].includes(i)?'zwiebelzopf':'kraeuterbund',-.75+i*.25,0,i*1.1])],['weidenkorb',.45,.35,.3],['flechtkorb',-.5,.35,.1]],
 imker:[['bienenstand',0,.2,0,[0,1,2,3].map(i=>['bienenkorb',-.83+i*.55,0])],['wasserkrug',1.7,.5,.4]],
 feuer:[['kessel',0,.4],['stammbank',-.1,2.2,pi],['stammbank',1.75,.6,-pi/2],['holzstapel_klein',-1.9,.7,.5],['wassereimer',.9,1.55]],
 heuwiese:[['heuschober',0,0],['heuhaufen',2.6,.4,.7],['streu',1.7,2.3]],
 leiterwagen:[['leiterwagen',0,0,.05],['garbe',2.35,-.1,.6],['garbe',2.6,.5,2],['sack_liegend',-2.6,1.86,.3],['joch',2.2,1.35,.8]],
 ackerwagen:[['karren',0,0,.1,[['getreidesack',.35,-.25,.2],['getreidesack',.3,.3,1.3],['getreidesack',-.35,.05,2.5]]],['getreidesack',1.4,.5,.3]],
 garbenfeld:[[0,0],[1.5,.4],[3,-.1],[.7,1.7],[2.3,1.9],[3.8,1.5]].flatMap(([u,v],i)=>[['garbe',u-.17,v,i],['garbe',u+.2,v+.04,i*2+1],['garbe',u,v+.36,i*3+2]]),
 weide:[['flechtzaun',0,0],['flechtzaun',1.92,0],['gatter',4.16,0],['flechtzaun',6.4,0],['futtertrog',1.2,1,.1],['heuhaufen',4.7,1.2]],
 fischer:[['reuse',0,.1,.3],['reuse',.93,.3,-.6],['weidenkorb',1.55,.2],['seilrolle',.3,.85,1]],
 tafel:[['holztisch',0,.55,0,MAHLZEIT],['sitzbank',0,.02],['sitzbank',0,1.5,pi]],
 obstleiter:[['leiter',0,0],['weidenkorb',.75,.1,.4],['obstkiste',-.8,.08,.1],['apfel',.4,.95,1],['apfel',-.15,1.05,2]],
 holzdach:[['holzlege',0,0],['hackklotz',2.05,.4,.5],['scheite',.8,1.75,.6],['streu',-.6,1.7]],
 // Höfe: Was einen Raum bildet, steht frei auf dem Grund zwischen Haus und Weg.
 schuppenhof:[['schuppen',0,0],['weinfass',2.25,.2,.6],['holzeimer',2.2,1.05,.3],['wagenrad',-2.4,.1],['schubkarre',-2.85,1.1,.2],['streu',.4,3.1,.7]],
 wagenhof:[['unterstand',0,0],['karren',0,.55,.06],['getreidesack',2.4,.4,.3],['getreidesack',2.45,1.1,1.2],['heuhaufen',-3.35,.5,.7],['streu',.3,3.5]],
 koben:[['schweinekoben',0,0],['misthaufen',3.05,0,.3],['futtertrog',-2.32,.5],['wassereimer',-1.7,1.35,.4],['streu',.2,2.6,1]],
 backhof:[['backofen',0,0],['reisig',2.15,.1],['holzstapel_klein',3.62,.1],['arbeitstisch',-2.4,.3,.05],['sack_offen',-1.65,1.5,.4]],
 huehnerhof:[['huehnerhaus',0,0],['huehnerstiege',-1.7,.1],['huehnerkorb',1.35,.2,.5],['streu',-1.1,1.6],['futtertrog',1.8,1.3,.3]],
 taubenhof:[['taubenschlag',0,0],['stammbank',-.1,1.6,.05],['flechtkorb',1.2,1.55,.4],['streu',1.4,.4]],
 bleiche:[['waescheleine',0,0],['waeschekorb',.9,.75,.3],['waschbank',-.9,.95,.1],['zuber',-2.3,.5,.3],['wassereimer',-1.9,1.35,.9]],
 heutrocknen:[['heinze',0,0],['heinze',2.4,.7,.9],['heinze',-2.3,.9,2],['heuhaufen',.8,2.7,.4]],
 krautgarten:[['staketenzaun',-1.24,0],['staketenzaun_alt',1.24,0],['staketenzaun',-2.75,.25,pi/2],['staketenzaun_alt',2.75,.35,-pi/2],['krautbeet',-1.1,.55],['kraeuterbeet',1.35,.65],['krautbeet',-1.15,2.15],['erbsenbeet',1.33,2.2]],
 bauerngarten:[['flechtzaun_bewachsen',-.97,0],['flechtzaun_bewachsen',.97,0],['erbsenbeet',-.8,.45],['kraeuterbeet',-.8,1.75],['krautbeet',1.8,.6,pi/2],['saum_malve',-2.52,.1]],
 abort:[['abort',0,0],['trittsteine',0,1.82],['saum_malve',1.35,.05],['saum_nessel',-1.35,.05]],
 // Kleines für leere Flecken
 heuklein:[['heuhaufen',0,0],['streu',1.1,.6]],
 reisighaufen:[['reisig',0,0],['scheite',1.3,.4]],
 kohlreihe:[['krautbeet',0,0],['krautbeet',0,1.5],['holzeimer',1.7,.3]],
 erbsenreihe:[['erbsenbeet',0,0],['erbsenbeet',0,1.35]],
 kraeuter:[['kraeuterbeet',0,0],['wasserkrug',1.2,.3]],
 lesesteine:[['steinhaufen',0,0],['saum_gras',1.42,.1],['saum_klette',-1.5,.2]],
 wildwuchs:[['saum_nessel',0,0],['saum_klette',.9,.2,.3],['saum_gras',-.9,.15,2.8],['feldstein',.1,.78,.4]],
 bohlen:[['bohlenweg',0,0],['streu',.8,.5]],
 // Vor einem Zaun, höchstens einen Meter tief
 zaunkorb:[['flechtkorb',0,0],['weidenkorb',.62,.05,.6],['kohl',-.64,.2]],
 zaunfass:[['regenfass',0,0],['holzeimer',.6,.12,.4]],
 zaungeraet:[['geraete_acker',0,0],['feldstein',1.05,.05,.5]],
 zaunsack:[['getreidesack',0,0,.2],['getreidesack',.55,.05,1.4],['lattenkiste',-.75,0]],
 zaunrad:[['wagenrad',0,0],['saum_gras',1.2,0]],
 zaunklotz:[['hackklotz',0,0,.4],['holzstapel_klein',-1.15,0]]
};
// Was an welche Wand passt. Scheunen und Ställe bekommen anderes als Wohnhäuser.
const AM_HAUS=['wasser','holzklein','kueche','sitz','geraete','obst','holz','vorrat','gemuese','stamm','waschen','wolle','trocknen','huehner','traenke','tafel','schleifen','keller','obstleiter'];
const AM_STALL=['heukarren','holz','ernte','stall','karren','mist','brett','pflug','geraete','traenke','keller','zimmer','steine','schmied','huehner','leiterwagen','holzdach'];
// Abseits der Wände, verteilt von verdichte() (dichte.js): Höfe zwischen Haus und Weg, Kleines in Lücken, Gerät vor Zäunen.
const HOEFE=['krautgarten','schuppenhof','bleiche','wagenhof','holzdach','huehnerhof','bauerngarten','backhof','heutrocknen','koben','abort','taubenhof'];
const LUECKEN=['heuklein','kraeuter','wildwuchs','reisighaufen','kohlreihe','lesesteine','holzklein','erbsenreihe','stamm','wildwuchs','brett','gemuese','bohlen'];
// Rund um die Orte mit Namen: niedrig genug für den Blick auf das Haus und dem Platz angemessen, kein Heu, kein Mist.
const VOR_ORT=['wasser','tafel','obst','karren','vorrat','sitz','gemuese','ackerwagen','keller','waschen','kraeuter','kueche','traenke','stamm','geraete'];
const BODEN=['traufe','saum','wegkram'];
const VOR_ZAUN=['zaunkorb','zaunfass','zaungeraet','zaunsack','zaunrad','zaunklotz'];
const AN_DER_KIRCHE=['stamm','steine','wasser','gemuese','geraete','sitz'];
// Freie Szenen von Hand: [Szene, x, z, Drehung]. Ist der Fleck belegt, rückt die Szene bis zu drei Meter weiter.
const DINGPLAETZE=[
 // rund um den Dorfbrunnen und das Rathaus
 ['ackerwagen',-55.5,-29.5,.5],['wasser',-44.6,-31.8,-.2],['tafel',-42.3,-35.4,-.25],['obst',-52.8,-11.6,.15],['heuwiese',-61.5,-14.8,0],['imker',-30.8,-45.4,.2],['feuer',-52.5,-37,.4],
 ['holz',-39.5,-38.5,.1],['vorrat',-22.8,-38.5,.5],['keller',-56.3,-20.5,1.4],['gemuese',-32.6,-30,-1.5],['zimmer',-58.5,-26.5,1.3],['huehner',-46.5,-38,.3],
 // zwischen den Häusern an der Dorfstraße
 ['kueche',-31.2,-1,1.5],['stamm',-17.6,13.4,.54],['stamm',-4.4,22.4,1],['obst',-2.8,27.4,1.9],['vorrat',-26.4,3.4,.95],['gemuese',-9,7.4,2.6],['traenke',-40.4,5.6,-1.3],['heukarren',-55,12.5,1.3],['holz',-38.5,30.5,.2],
 ['leiterwagen',-50,-1,.4],['zimmer',-6.4,9.8,-.55],['trocknen',-33.5,22,1.5],['imker',-44.2,34.5,.3],['weide',-60,26,.2],['holz',-55.5,6,1.3],['garbenfeld',-61,38,.1],['karren',.8,4.9,-.5],
 // Friedrichsplatz
 ['tafel',-36.6,60.5,1.5],['wasser',-24.6,66,-1.5],
 // Brunnenstraße
 ['gemuese',61.2,34.6,-2.3],['heuwiese',40.5,58,0],['feuer',67.5,40.5,-.8],
 // Zum Ochsen
 ['keller',157.2,66,-.4],['tafel',147.8,44.5,.56],['leiterwagen',136.4,59.5,.55],['stall',150.6,63.6,3.6],['tafel',156.5,44.8,.5],
 // Hollbach und Wiesen
 ['waschen',-108.6,97.4,.35],['fischer',-116.6,99.4,.2],['trocknen',-102,90.6,.1],['heuwiese',-92,82,0],['heuwiese',-86,90,0],['heuwiese',-128,72,0],['garbenfeld',-76,60,.2],['garbenfeld',-84,40,.15],['heuwiese',-72,18,0],['imker',-100,66,.2],
 ['weide',-95,14,.1],['heuwiese',78,20,0],['garbenfeld',88,30,.6],['weide',12,60,.05],['garbenfeld',-30,-62,.3],['heuwiese',-46,-60,0]
];
// Ware auf Obst- und Tuchstand des Markts, Maße der Platte wie in stall(): Oberkante .895. Der Brotstand trägt einen Auftrag und behält seine Auslage.
const STAENDE=[
 [-27.26,-2.5,pi/2,[['obstkiste',-.9,-.18,.05],['obstkiste',-.24,-.18,-.04],['birnenkorb',.33,-.2,.7],['zwiebelkorb',.82,-.2],['kohl',-1,.28,.4],['kohl',-.6,.29,2],['kohl',-.8,.02,1,.17],['rueben',0,.27,1.57],['eierkorb',.57,.26],['kaese',.98,.27,.8]]],
 [-18.75,-31.6,-pi/2,[['tuchballen',-.9,0,.05],['tuchballen',-.32,.02,-.05],['wollkorb',.17,-.24],['wollkorb',.62,-.25,1],['tuchballen',.84,.2,1.5],['kerze',.08,.28],['kerze',.2,.36],['kerze',.31,.27]]]
];
// Die zwei Höfe der Hühner [x, z, Radius] und zwei Hauswände, an denen sie auf der Flucht entlanglaufen. hofraum() (bewohner.js) sucht freien Boden: Stünde hier etwas, zögen die Hühner um.
const HUEHNERHOEFE=[[-18.55,-6.4,6.2],[-41.58,-5.24,4.6],[-12.7,-6.8,1.3],[-43.1,.25,1.3]];
// Auf den drei Wirtshaustischen beim Ochsen stehen schon Krüge und ein Topf (wirtschaft()), hier kommt das Essen dazu.
const WIRTSTISCHE=[[146.09,53.01],[151.64,49.12],[141.95,54.32]];
const WIRTSMAHL=[['teller',-.85,.1],['loeffel',-.7,.04,-.2],['brotlaib',-.35,-.1,.6],['bierkrug',-.95,-.2,1],['teller',.86,-.08],['bierkrug',.98,.2,2.6],['kaese',.42,-.01,.4],['holzbecher',.8,.29]];

// Stellen vor den Haustüren und Wagenplätze stehen in welt.js: Sonst zöge der Import dieses Modul vor welt.js.
const dinge=[],dingHindernisse=[],dingeAusgelassen=[],WANDABSTAND=.13;
// Umriss eines gedrehten Dings im Rahmen der Szene.
function dingUmriss(name,a){
 const [x0,x1,z0,z1]=DORFDINGE[name].m,c=cos(a),s=sin(a),X=[],Z=[];
 for(const x of [x0,x1])for(const z of [z0,z1]){X.push(x*c+z*s);Z.push(-x*s+z*c)}
 return [Math.min(...X),Math.max(...X),Math.min(...Z),Math.max(...Z)]
}
// Mitte eines Dings in der gespiegelten Szene. Seine Form bleibt, wie sie ist, sein Umriss aber liegt genau auf der anderen Seite: Sonst ragt eine Deichsel ins Heu.
function spiegelLage(name,u,dreh){
 const vorher=dingUmriss(name,dreh),danach=dingUmriss(name,-dreh);
 return -u-(vorher[0]+vorher[1]+danach[0]+danach[1])/2
}
// Fläche eines Dings am Boden als Rechteck wie aus block().
function dingFlaeche(name,x,z,a){
 const [x0,x1,z0,z1]=DORFDINGE[name].m,c=cos(a),s=sin(a),mx=(x0+x1)/2,mz=(z0+z1)/2;
 return {x:x+mx*c+mz*s,z:z-mx*s+mz*c,r:(x1-x0)/2,t:(z1-z0)/2,s,c,a}
}
// Verteilt alle Szenen. Läuft vor flush(): Die Stapel verraten, was schon im Weg steht. Eigener Zufall, die gemeinsame Folge bleibt unberührt.
// `questOrte` sind Punkte [x, z], an denen eine Questreihe etwas zeigt oder verlangt. Sie bleiben frei, ein Pfad führt hin. Um `festes` (Schafe, Grenzsteine) bleibt nur der Platz frei.
function stelleDinge(questOrte=[],festes=[]){
 let saat=1520;
 const zufall=()=>{saat=(Math.imul(saat,1664525)+1013904223)>>>0;return saat/4294967296};
 // Halme und kleine Pflanzen weichen den Dingen, statt sie zu verdrängen.
 const halme=new Set(Object.entries(assets).filter(([k])=>k==='gras'||k.startsWith('pfl_')).flatMap(([,teile])=>teile.map(([g])=>g)));
 // Was am Boden steht, aber keine Kollision hat: Sträucher, Blumenkübel, Körbe, Werkbänke.
 const belegt=new Map(),fach=(x,z)=>Math.floor(x)*4096+Math.floor(z);
 for(const b of batches.values()){
  if(b.region==='meadow'||b.region==='horizon'||halme.has(b.geo))continue;
  for(const [m] of b.data){
   const e=m.elements,h=e[13]-H(e[12],e[14]),merke=(x,z)=>{const k=fach(x,z);if(!belegt.has(k))belegt.set(k,[]);belegt.get(k).push([x,z])};
   // Ein Strauch ist eine einzige Form mit dem Ursprung am Fuß. Er belegt seine ganze Fläche.
   if(b.geo.name==='strauch')for(let i=0;i<24;i++){const a=i*2.4,r=.6*Math.sqrt(i/23),u=r*cos(a),v=r*sin(a);merke(e[12]+e[0]*u+e[8]*v,e[14]+e[2]*u+e[10]*v)}
   if(h<.05||h>1.5)continue;
   merke(e[12],e[14])
  }
 }
 const ziele=[...Object.values(errands).flat().map(o=>[o.root.position.x,o.root.position.z]),...landmarks.map(l=>[l[3],l[4]]),...D.people.flatMap(p=>[p[3],p[5],p[7]]),...GAESTE.map(({x,z})=>[x,z]),...besuche.flat(),[anfang.x,anfang.z]];
 // Hindernisse und Straßenstücke in Feldern von 8 m: Jede Probe fragt nur ihre Nachbarn.
 const felder=(x,z,w)=>{const l=[];for(let i=Math.floor((x-w)/8);i<=(x+w)/8;i++)for(let j=Math.floor((z-w)/8);j<=(z+w)/8;j++)l.push(i*4096+j);return l};
 const lege=(raster,x,z,w,was)=>{for(const k of felder(x,z,w)){if(!raster.has(k))raster.set(k,[]);raster.get(k).push(was)}};
 const suche=(raster,x,z,w)=>[...new Set(felder(x,z,w).flatMap(k=>raster.get(k)||[]))];
 // Kreise [x, z, Radius] ohne Dinge: Türen, die Hecke an der Kirche (sie hat keine Kollision), Höfe der Hühner, Fundstücke, Orte der Questreihen und der Platz vor Lenes Fenster, wo man den Webstuhl hört.
 const kreise=new Map(),halteFrei=(x,z,r)=>lege(kreise,x,z,r*1.42,[x,z,r]);
 for(const [x,z,r] of [...tuerPlaetze,...scene.getObjectByName('kirchhecke').userData.stoecke,...HUEHNERHOEFE,...Object.values(FUNDORTE).map(({x,z})=>[x,z,1.2]),...questOrte.map(([x,z])=>[x,z,1.5]),...festes.map(({x,z})=>[x,z,1.5]),[-22.6,-31.6,1]])halteFrei(x,z,r);
 for(const [x,z] of ziele)halteFrei(x,z,1.15);
 const flaechen=[],hindernisse=new Map(),strassen=new Map(),raster=new Map();
 for(const o of obstacles)lege(hindernisse,o.x,o.z,Math.hypot(o.r,o.t),o);
 // Neben dem Weg bleibt so viel frei, wie die Bewohner auf ihren Wegen brauchen (bereiteWege in tagwerk.js).
 for(const [,breit,pts] of roads)for(let i=1;i<pts.length;i++){
  const [a,b]=pts[i-1],[u,v]=pts[i],n=Math.ceil(dist(u-a,v-b)/12)||1;
  for(let k=0;k<n;k++){const teil=[a+(u-a)*k/n,b+(v-b)*k/n,a+(u-a)*(k+1)/n,b+(v-b)*(k+1)/n,Math.max(breit*.5-.1,breit*.235+.82)];lege(strassen,(teil[0]+teil[2])/2,(teil[1]+teil[3])/2,6+breit/2,teil)}
 }
 const aufWeg=(teile,x,z)=>teile.some(([a,b,u,v,w])=>{
  const dx=u-a,dz=v-b,q=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);return (x-a-q*dx)**2+(z-b-q*dz)**2<w*w
 });
 const verstellt=(x,z,rad)=>trifft(x,z,rad,hausTest,suche(hindernisse,x,z,rad));
 const sperreStreifen=(a,b,u,v,w)=>lege(strassen,(a+u)/2,(b+v)/2,dist(u-a,v-b)/2+w,[a,b,u,v,w]);
 const zumWeg=wegSuche();
 haustuerWege({ziele:[...Object.values(FUNDORTE).map(({x,z})=>[x,z]),...questOrte],zumWeg,belegt:verstellt,sperreStreifen});
 function frei(f,rand){
  const R=f.r+rand,S=f.t+rand,w=Math.hypot(R,S),nu=Math.max(1,Math.ceil(2*R/.28)),nv=Math.max(1,Math.ceil(2*S/.28));
  for(const k of felder(f.x,f.z,Math.hypot(f.r,f.t)))for(const [x,z,r] of kreise.get(k)||[])if(trifftRechteck(f,x,z,r))return false;
  for(let x=Math.floor(f.x-w);x<=f.x+w;x++)for(let z=Math.floor(f.z-w);z<=f.z+w;z++)
   for(const [a,b] of belegt.get(x*4096+z)||[])if(trifftRechteck(f,a,b,.12))return false;
  const steht=suche(hindernisse,f.x,f.z,w),wege=suche(strassen,f.x,f.z,w),bach=f.x<-90&&f.z>70;
  for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
   const u=-R+2*R*i/nu,v=-S+2*S*j/nv,x=f.x+u*f.c+v*f.s,z=f.z-u*f.s+v*f.c;
   if(!inDerWelt(x,z)||trifft(x,z,.04,hausTest,steht)||aufWeg(wege,x,z)||bach&&waterAt(x,z)[2]<1.5)return false
  }
  return true
 }
 // Setzt eine Szene mit der Mitte ihrer Rückseite auf x, z. Fehlt der Platz für das erste Ding, fällt sie aus, sonst nur, was nicht passt.
 function szene(name,x,z,a,spiegel=1,streng=false,luft=0){
  const plan=[],c=cos(a),s=sin(a);
  for(const [ding,u,v,dreh=0,inhalt] of SZENEN[name]){
   const d=dreh*spiegel,uu=spiegel<0?spiegelLage(ding,u,dreh):u,vv=v+WANDABSTAND-dingUmriss(ding,d)[2],X=x+uu*c+vv*s,Z=z-uu*s+vv*c;
   const f=dingFlaeche(ding,X,Z,a+d);
   if(frei(f,DORFDINGE[ding].fest?.03+luft:-.05))plan.push([ding,X,Z,a+d,inhalt,f]);
   else if(streng||!plan.length)return false
  }
  for(const [ding,X,Z,w,inhalt,f] of plan)setze(ding,X,Z,w,inhalt,f,name);
  return true
 }
 function setze(ding,x,z,a,inhalt,f,name){
  // Lange Dinge folgen der Neigung des Bodens.
  const n=V(H(x-.5,z)-H(x+.5,z),1,H(x,z-.5)-H(x,z+.5)).normalize(),lage=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(up,n)).multiply(new T.Matrix4().makeRotationY(a)).setPosition(x,H(x,z)-.008,z);
  f.niedrig=DORFDINGE[ding].m[4]<1.05;
  dinge.push({ding,lage,szene:name});flaechen.push(f);
  // Unter dem offenen Dach kann man stehen, nur seine Pfosten sind fest. Andere Dinge bleiben draußen.
  const feste=ding==='unterstand'?[[-1.5,-1.05],[1.5,-1.05],[-1.5,1.05],[1.5,1.05]].map(([u,v])=>({...f,x:x+u*cos(a)+v*sin(a),z:z-u*sin(a)+v*cos(a),r:.1,t:.1})):DORFDINGE[ding].fest?[f]:[];
  if(ding==='unterstand')lege(hindernisse,f.x,f.z,Math.hypot(f.r,f.t),f);
  for(const o of feste){dingHindernisse.push(o);lege(hindernisse,o.x,o.z,Math.hypot(o.r,o.t),o)}
  for(const [was,u,v,d=0,hoch=0] of inhalt||[])dinge.push({ding:was,lage:lage.clone().multiply(frameAt(u,PLATTE[ding]+hoch,v,d)),szene:name,auf:ding})
 }
 for(const [x,z,a,oben] of STAENDE){
  const lage=frameAt(x,H(x,z),z,a);
  for(const [was,u,v,d=0,hoch=0] of oben)dinge.push({ding:was,lage:lage.clone().multiply(frameAt(u,.895+hoch,v,d)),szene:'stand',auf:'stand'});
 }
 wagenplaetze.forEach((o,i)=>{
  const [ding,inhalt]=[['karren',[['weinfass',.35,-.33,.4],['weinfass',.35,.36,1.6],['getreidesack',-.4,.1,.5]]],['heukarren'],['karren',[['obstkiste',.45,-.25,.05],['kohlkiste',.4,.25],['getreidesack',-.35,0,1]]]][i],a=o.a+pi/2;
  setze(ding,o.x+.55*cos(a),o.z-.55*sin(a),a,inhalt,dingFlaeche(ding,o.x+.55*cos(a),o.z-.55*sin(a),a),'marktwagen')
 });
 for(const [x,z] of WIRTSTISCHE){
  const lage=frameAt(x,H(x,z),z,.56);
  for(let i=0;i<5;i++)dinge.push({ding:'apfel',lage:lage.clone().multiply(frameAt(.113+.09*sin(i*1.26),1.03,.067+.065*cos(i*1.26),i*2)),szene:'wirtstisch',auf:'wirtstisch'});
  for(const [was,u,v,d=0] of WIRTSMAHL)dinge.push({ding:was,lage:lage.clone().multiply(frameAt(u,.858,v,d)),szene:'wirtstisch',auf:'wirtstisch'})
 }
 for(const [name,x,z,a] of DINGPLAETZE){
  let steht=false;
  for(let i=0;i<40&&!steht;i++){const r=3*Math.sqrt(i/40);steht=szene(name,x+r*cos(i*2.4),z+r*sin(i*2.4),a,1,i<25)}
  if(!steht)dingeAusgelassen.push(name+' '+x+' '+z)
 }
 // An den Hauswänden des ganzen Dorfs, im Kern dichter als draußen.
 const gebraucht={};
 for(const [x,z,a,w,d,name] of footprints){
  const waende=[0,1,2,3].map(k=>{const b=a+k*pi/2,tief=(k%2?w:d)/2+.09;return {x:x+tief*sin(b),z:z+tief*cos(b),a:b,l:k%2?d:w}});
  bestuecke([...waende,...waende],name==='St. Ulrich'?AN_DER_KIRCHE:AM_HAUS,6)
 }
 for(const [id,type,address,p] of KAT.buildings){
  let X=0,Z=0,flaeche=0;
  for(let i=0;i<p.length;i++){const [a,b]=p[i],[c,d]=p[(i+1)%p.length];X+=a/p.length;Z+=b/p.length;flaeche+=(a*d-b*c)/2}
  if(einzelbau.has(id))continue;
  saat=id>>>0;for(let i=0;i<4;i++)zufall();
  const stall=!address&&!['house','residential'].includes(type)||Math.abs(flaeche)<26,weit=dist(X+13,Z),anzahl=weit<170?4:3,waende=[];
  for(let i=0;i<p.length;i++){
   const [a,b]=p[i],[c,d]=p[(i+1)%p.length],l=dist(c-a,d-b);if(l<2.6)continue;
   const ax=(d-b)/l,az=-(c-a)/l,sinn=flaeche>0?1:-1;
   waende.push({x:(a+c)/2,z:(b+d)/2,a:Math.atan2(ax*sinn,az*sinn),l,reiz:zufall()*4+Math.min(l,12)*.3})
  }
  waende.sort((a,b)=>b.reiz-a.reiz);
  bestuecke([...waende,...waende],stall?AM_STALL:AM_HAUS,anzahl)
 }
 // Setzt bis zu `anzahl` verschiedene Szenen an die Wände, selten benutzte zuerst.
 function bestuecke(waende,auswahl,anzahl){
  const hier=new Set();let n=0;
  for(const w of waende){
   if(n>=anzahl)break;
   const a=w.a,liste=auswahl.filter(k=>!hier.has(k)).map(k=>[k,(gebraucht[k]||0)+zufall()*3]).sort((q,r)=>q[1]-r[1]);
   let steht=false;
   for(const [k] of liste.slice(0,5)){
    let lo=Infinity,hi=-Infinity;
    for(const [d,u,,q=0] of SZENEN[k]){const r=dingUmriss(d,q);lo=Math.min(lo,u+r[0]);hi=Math.max(hi,u+r[1])}
    if(hi-lo>w.l-.5)continue;
    for(const seite of zufall()<.5?[-1,1,0]:[1,-1,0]){
     const spiegel=seite||1,von=spiegel>0?lo:-hi,bis=spiegel>0?hi:-lo,u=seite<0?-w.l/2+.25-von:seite?w.l/2-.25-bis:-(von+bis)/2;
     if(szene(k,w.x+u*cos(a),w.z-u*sin(a),a,spiegel)){hier.add(k);gebraucht[k]=(gebraucht[k]||0)+1;steht=true;break}
    }
    if(steht)break
   }
   if(steht)n++
  }
 }
 verdichte({szene,setze,frei,belegt:verstellt,zumWeg,dingFlaeche,footprints,halteFrei});
 // Gras, Kiesel und Wiesenblumen unter den Dingen verschwinden, Wiese und Bodenschatten kennen sie.
 for(const f of flaechen)lege(raster,f.x,f.z,Math.hypot(f.r,f.t)+.1,f);
 for(const b of batches.values())if(b.region==='meadow'||halme.has(b.geo))
  b.data=b.data.filter(([m])=>{const e=m.elements;return !raster.get(Math.floor(e[12]/8)*4096+Math.floor(e[14]/8))?.some(f=>trifftRechteck(f,e[12],e[14],.03))});
 for(const [k,b] of batches)if(!b.data.length)batches.delete(k);
 for(const f of dingHindernisse){stempleBoden(f);sperreWiese(f)}
 obstacles.push(...dingHindernisse);
 meldeDingeAn()
}

// Eine Karte für alle Dinge: Farbe, Normalen, dazu Rauheit und Metall. Die Farbe der Ecken trägt Ton, Schatten in den Winkeln und Erde vom Boden, 128 heißt unverändert.
const dingStoff=new T.MeshStandardMaterial({color:new T.Color(2,2,2),vertexColors:true,roughness:1,metalness:1,side:T.DoubleSide,map:tex('dinge_farbe'),normalMap:tex('dinge_normal',true),roughnessMap:tex('dinge_orm',true),metalnessMap:tex('dinge_orm',true)});
// Liest dinge.bin (Aufbau in werkstatt/blender/dinge.py): je Ding die feine und die leichte Fassung. fassung wählt 0 oder 1.
function dingFormen(puffer,fassung){
 const kopf=new DataView(puffer);
 if(kopf.getUint32(0)!==0x44494e47)throw new Error('dinge.bin: falsche Kennung');
 const lang=kopf.getUint32(4,true),teile=JSON.parse(new TextDecoder().decode(new Uint8Array(puffer,8,lang))),formen={};
 for(const [name,fassungen] of Object.entries(teile)){
  const [ecken,n,index,m,mal]=fassungen[fassung],ab=8+lang,q=new T.InterleavedBuffer(new Int16Array(puffer,ab+ecken,n*8),8),g=new T.BufferGeometry();
  const ort=new Float32Array(n*3),uv=new T.InterleavedBuffer(new Uint16Array(puffer,ab+ecken,n*8),8),byte=new Int8Array(puffer,ab+ecken,n*16),farbe=new Uint8Array(puffer,ab+ecken,n*16),nor=new Int8Array(n*4),ton=new Uint8Array(n*4);
  for(let i=0;i<n;i++)for(let k=0;k<3;k++){ort[i*3+k]=q.array[i*8+k]*mal;nor[i*4+k]=byte[i*16+10+k];ton[i*4+k]=farbe[i*16+13+k]}
  g.setAttribute('position',new T.BufferAttribute(ort,3));
  g.setAttribute('normal',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(nor,4),3,0,true));
  g.setAttribute('uv',new T.InterleavedBufferAttribute(uv,2,3,true));
  g.setAttribute('color',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(ton,4),3,0,true));
  g.setIndex(new T.BufferAttribute(new Uint16Array(puffer,ab+index,m),1));
  g.name='ding_'+name;g.userData.range=DORFDINGE[name].sicht*(small?.8:1);formen[name]=g
 }
 return formen
}
// Schwere Dinge wechseln in der vollen Fassung ab einem Drittel ihrer Sichtweite zur leichten Form. Der Rest lohnt keinen eigenen Zeichenaufruf.
function fernFormen(formen,leicht){
 const ferne={};
 for(const [name,g] of Object.entries(formen)){
  if(g.index.count<4200||g.userData.range<40||leicht[name].index.count>g.index.count*.75)continue;
  const ab=clamp(g.userData.range*.34,16,34);
  leicht[name].userData={range:g.userData.range,ab};Object.assign(g.userData,{weit:g.userData.range,range:ab});ferne[name]=leicht[name]
 }
 return ferne
}
// Fässer, Kisten, Körbe, Krüge und Eimer aus formen.js stehen schon beim Start. Sie bekommen Form und Stoff ihres Gegenstücks aus Blender.
const GEGENSTUECK={fass:'weinfass',kiste:'truhe',korb:'obstkiste',krug:'steinkrug',eimer:'holzeimer'};
function ersetzeAlte(formen){
 for(const [alt,neu] of Object.entries(GEGENSTUECK)){
  const g=formen[neu].clone(),weit=DORFDINGE[neu].sicht*(small?.8:1),p=g.attributes.position,mal=1/DORFDINGE[neu].m[4];
  for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)*mal,p.getY(i)*mal,p.getZ(i)*mal);
  const teile=assets[alt].map(([f])=>f);
  for(const m of scene.children)if(m.isInstancedMesh&&teile.includes(m.geometry)){
   m.geometry=g;m.material=dingStoff;m.userData.r=Math.max(m.userData.r||0,weit)
  }
 }
}
let dingeStand='wartet';
// Holt die Formen nach dem Startknopf und stellt alles auf einmal auf. Fehlt das Netz, sperren die unsichtbaren Dinge auch nicht, bis ein späterer Versuch gelingt.
function meldeDingeAn(){
 let minuten=0;
 spaeter(()=>0,async()=>{
  try{
   // Hängt die Verbindung, gilt der Versuch als gescheitert: der erste nach einer Minute, jeder weitere eine Minute später.
   const puffer=await holeDaten(file('dinge.bin'),AbortSignal.timeout(6e4*(minuten=Math.min(5,minuten+1)))),formen=dingFormen(puffer,small?1:0),leicht=small?{}:dingFormen(puffer,1);
   return ()=>stelleFormenAuf(formen,leicht)
  }catch(fehler){
   if(dingeStand==='wartet'){for(const f of [...dingHindernisse,...wagenplaetze]){const i=obstacles.indexOf(f);if(i>=0)obstacles.splice(i,1)}dingeStand='fehlt'}
   throw fehler
  }
 })
}
function stelleFormenAuf(formen,leicht){
 const ferne=small?{}:fernFormen(formen,leicht);let boden=0;
 const alt=region,rahmen=frame;
 for(const {ding,lage,szene} of dinge){
  // Von Pflaster, Kraut und Kram am Boden zeigt die sparsame Fassung jedes zweite Stück.
  if(small&&BODEN.includes(szene)&&boden++%2)continue;
  // In der sparsamen Fassung wird alles je Feld verschmolzen (kleinkram.js).
  if(small){legeKleinkram(formen[ding],lage,dingStoff);continue}
  setzeWelt.region('dinge');setzeWelt.frame(lage);
  draw(formen[ding],dingStoff,0xffffff,0,0,0,1,1,1);if(ferne[ding])draw(ferne[ding],dingStoff,0xffffff,0,0,0,1,1,1)
 }
 setzeWelt.region(alt);setzeWelt.frame(rahmen);flush();ersetzeAlte(formen);nimmFormen(formen,dingStoff);
 // Nach einem Ausfall steht der Spieler vielleicht dort, wo eben noch nichts zu sehen war. Dieses eine Ding sperrt dann nicht, sonst säße er fest.
 if(dingeStand==='fehlt'){
  const fest=[...dingHindernisse,...wagenplaetze].filter(o=>!trifftRechteck(o,player.x,player.z,.3)),n=obstacles.length;
  obstacles.push(...fest);
  // Säße er nun zwischen Zäunen gefangen, sperrt rund um ihn nichts davon.
  if(eingeschlossen(player.x,player.z,(x,z)=>!intersects(x,z,.285))){obstacles.length=n;obstacles.push(...fest.filter(o=>dist(o.x-player.x,o.z-player.z)>15))}
 }
 prevOrigin.set(1e6,0,0);sun.shadow.needsUpdate=true;dingeStand='da';if(started&&!playing)maleStandbild()
}
export {GEGENSTUECK,HOEFE,HUEHNERHOEFE,LUECKEN,VOR_ORT,VOR_ZAUN,dingHindernisse,dinge,dingeAusgelassen,dingeStand,stelleDinge};
