'use strict';
// Welche Musik und welche Klänge wo und wann zu hören sind, als Daten und reine Rechnung ohne DOM (auch im Unit-Test geladen). Wichtige Namen: MUSIK, MUSIKPLAN, musikort, fuehreMusik, KLAENGE, KLANGQUELLEN, quellenPegel.
// Die Klänge erzeugt werkstatt/klang. Ein neues Stück braucht drei Dinge: die Datei in assets/audio, einen Eintrag in MUSIK
// (daraus entsteht auch die Auswahl in „Steuerung & Klang“) und eine Stelle: in MUSIKPLAN, als MUSIKAUFTAKT oder in MUSIKWAHL.
// Bis auf die beiden letzten tragen alle Stücke dasselbe Thema, den „Ruf von den Härten“ (werkstatt/klang/musik.py).
const MUSIK={Ruf:'Ruf von den Härten',Markt:'Markttag',Feld:'Über die Felder',Kirche:'Sankt Ulrich',Ochsen:'Im Ochsen',Bach:'Am Hollbach',Burg:'Auf der Burgstelle',
 Morgen:'Morgen auf den Härten',Abend:'Feierabend',Nacht:'Unter Sternen',Haerten:'Auf den Härten',Laute:'Am Brunnen'};
// Der Auftakt erklingt einmal beim Betreten des Dorfs, ganz gleich wo. MUSIKWAHL steht nur in der Auswahl, nicht im Plan.
const MUSIKAUFTAKT='Ruf',MUSIKWAHL=['Haerten','Laute'];
// Je Ort und Tageszeit die Stücke, die dort reihum spielen. Die Tageszeiten heißen wie die Lichtstimmungen in lichtstimmung.js.
// Fehlt eine Tageszeit, gilt der Nachmittag. So stört eine neue Lichtstimmung die Musik nie.
const MUSIKPLAN={
 feld:{morgen:['Morgen'],nachmittag:['Feld'],abend:['Abend'],nacht:['Nacht']},
 markt:{morgen:['Morgen'],nachmittag:['Markt'],abend:['Abend'],nacht:['Nacht']},kirche:{nachmittag:['Kirche'],nacht:['Nacht']},
 ochsen:{nachmittag:['Ochsen']},bach:{nachmittag:['Bach'],nacht:['Nacht']},burg:{nachmittag:['Burg'],nacht:['Nacht']}
};
// Kreise auf der Karte. Wer drin ist, verlässt den Ort erst hinter dem weiteren Rand, damit an der Grenze nichts hin und her springt.
const MUSIKORTE=[
 {ort:'kirche',x:-10.9,z:-2.4,rein:13,raus:19},
 {ort:'ochsen',x:145,z:45,rein:20,raus:29},
 {ort:'burg',x:20,z:25,rein:15,raus:21},
 {ort:'markt',x:-41,z:-21,rein:17,raus:24}
];
// bach: Abstand zum Bachlauf in Metern, Brunnen zählen nicht. Der Hollbach ist kein Kreis, deshalb zählt für ihn dieser Wert.
function musikort(x,z,bach,vorher){
 const d=o=>Math.hypot(x-o.x,z-o.z);
 const alt=MUSIKORTE.find(o=>o.ort===vorher);
 if(alt&&d(alt)<alt.raus)return vorher;
 if(vorher==='bach'&&bach<20)return vorher;
 return MUSIKORTE.find(o=>d(o)<o.rein)?.ort||(bach<13?'bach':'feld')
}
const musikliste=(ort,zeit)=>MUSIKPLAN[ort][zeit]||MUSIKPLAN[ort].nachmittag;

// Die Musikregie. Ein Stück gibt an das nächste ab, indem beide gleichzeitig laufen: Der Anteil des neuen steigt genau so, wie der des alten fällt.
const MUSIKZEITEN={blende:5,mindest:14,bleiben:2.5,ruhe:[9,20]};
// auftakt: Stück, das vor allen anderen einmal ganz erklingt.
const neueMusik=(auftakt=null)=>({auftakt,gast:null,t:null,ort:null,kandidat:null,kandidatSeit:0,wahl:null,stueck:null,seit:-Infinity,pauseBis:0,liste:'',sprachBis:-Infinity,anteile:{},zaehler:{},pausen:0});
// Lautstärke eines Stücks zu seinem Anteil. Die Viertelwelle hält die Summe der Leistungen beim Wechsel gleich.
const musikpegel=anteil=>Math.sin(Math.min(1,Math.max(0,anteil))*Math.PI/2);
// Rückt die Regie m auf die Spielzeit t vor. lage: {t, ort, zeit, wahl, spricht, stumm}. wahl ist 'auto' oder ein festes Stück aus MUSIK.
// Solange stumm gilt, läuft die Zeit weiter, aber kein neues Stück beginnt.
function fuehreMusik(m,{t,ort,zeit,wahl='auto',spricht=false,stumm=false}){
 const dt=m.t===null?0:Math.max(0,t-m.t);m.t=t;
 // Zwischen zwei Zeilen eines Gesprächs liegt ein Atemzug. Er zählt noch zum Gespräch.
 if(spricht)m.sprachBis=t+1;else spricht=t<m.sprachBis;
 if(ort!==m.kandidat){m.kandidat=ort;m.kandidatSeit=t}
 if(m.ort===null||t-m.kandidatSeit>=MUSIKZEITEN.bleiben)m.ort=m.kandidat;
 const liste=wahl==='auto'?musikliste(m.ort,zeit):[wahl],schluessel=liste.join();
 const gewaehlt=wahl!==m.wahl&&m.wahl!==null;m.wahl=wahl;
 // Höchstens zwei Stücke klingen zugleich. Ein dritter Wechsel wartet, bis das alte ganz verklungen ist.
 const frei=Object.keys(m.anteile).every(n=>n===m.stueck);
 // Der Auftakt gehört an jeden Ort, bis er verklungen ist oder im Menü etwas anderes gewählt wird.
 if(wahl!=='auto')m.gast=null;
 const passt=liste.includes(m.stueck)||wahl==='auto'&&m.stueck!==null&&m.stueck===m.gast;
 let naechstes=false;
 if(frei&&!stumm&&!passt)naechstes=gewaehlt||m.wechselt||!spricht&&(m.stueck===null?t>=m.pauseBis||schluessel!==m.liste:t-m.seit>=MUSIKZEITEN.mindest);
 // Die Wahl im Menü gilt auch dann sofort, wenn gerade noch eine Blende läuft.
 m.wechselt=(gewaehlt||m.wechselt)&&!naechstes&&!passt;
 if(naechstes){
  if(m.auftakt&&wahl==='auto')m.stueck=m.gast=m.auftakt;
  else{const n=m.zaehler[schluessel]=(m.zaehler[schluessel]??-1)+1;m.stueck=liste[n%liste.length]}
  m.auftakt=null;m.seit=t;m.anteile[m.stueck]??=0
 }
 m.liste=schluessel;
 for(const n in m.anteile){
  m.anteile[n]+=(n===m.stueck?1:-1)*dt/MUSIKZEITEN.blende;
  if(m.anteile[n]>1)m.anteile[n]=1;
  if(m.anteile[n]<=0&&n!==m.stueck)delete m.anteile[n]
 }
 return m
}
// Ein Stück ist zu Ende. Danach gehört die Bühne eine Weile dem Dorf, dann folgt das nächste.
function musikZuEnde(m,stueck){
 delete m.anteile[stueck];
 if(m.stueck!==stueck)return;
 const [a,b]=MUSIKZEITEN.ruhe;
 m.stueck=null;m.pauseBis=m.t+a+(b-a)*(m.pausen++*.618%1)
}

// Klänge aus werkstatt/klang. Datei: K_<Name><Nummer>.mp3, fassungen ist die Zahl der Nummern. pegel gilt bei vollem Regler „Dorfklänge“.
// schleife: Länge des kreisenden Teils in Sekunden, davor und dahinter liegen in der Datei je .2 s Überstand.
// rein: Die Tonhöhe schwankt nicht. vorab: lädt beim Betreten, damit schon der erste Schritt klingt. Alles andere lädt beim ersten Mal.
const KLAENGE={
 Feuer:{fassungen:1,pegel:.75,schleife:11},Grillen:{fassungen:1,pegel:.7,schleife:12},Laub:{fassungen:1,pegel:.8,schleife:13},
 Regen:{fassungen:1,pegel:.9,schleife:14},Bienen:{fassungen:1,pegel:.6,schleife:9},Gemurmel:{fassungen:1,pegel:.8,schleife:16},
 Amboss:{fassungen:3,pegel:.7},Fass:{fassungen:4,pegel:.55},Saege:{fassungen:3,pegel:.7},Holzhacken:{fassungen:3,pegel:.8},Besen:{fassungen:3,pegel:.8},
 Kuckuck:{fassungen:2,pegel:.7,rein:true},Eule:{fassungen:2,pegel:.7,rein:true},Specht:{fassungen:2,pegel:.7},Frosch:{fassungen:3,pegel:.7},
 Wankheim:{fassungen:1,pegel:.8,rein:true},Kuhglocke:{fassungen:3,pegel:.6,rein:true},Lammglocke:{fassungen:2,pegel:.7},
 Schaf:{fassungen:2,pegel:.6},Lamm:{fassungen:2,pegel:.8},Huhn:{fassungen:4,pegel:.7}, // Huhn 0 und 1 gackern ruhig, 2 und 3 aufgeschreckt
 Eimer:{fassungen:2,pegel:.8},Aufheben:{fassungen:3,pegel:.9},Ablegen:{fassungen:3,pegel:.8},Blatt:{fassungen:3,pegel:.9,vorab:true},Karte:{fassungen:2,pegel:.9,vorab:true},
 Antwort:{fassungen:2,pegel:.9},Rute:{fassungen:3,pegel:.9},Stein:{fassungen:2,pegel:.9},Steinwasser:{fassungen:1,pegel:.9},Schnalle:{fassungen:2,pegel:.8},
 Kerze:{fassungen:1,pegel:.9},Balken:{fassungen:3,pegel:.9},Graben:{fassungen:3,pegel:.9},Muenzen:{fassungen:2,pegel:.8},
 // Boden und Bedienung. Bei Erde sind die Nummern 0 bis 2 der rechte, 3 bis 5 der linke Fuß.
 Erde:{fassungen:6,pegel:.45,vorab:true},Scharren:{fassungen:2,pegel:.7},Anstoss:{fassungen:2,pegel:.8},Nahe:{fassungen:1,pegel:.8},Ja:{fassungen:2,pegel:.8},Nein:{fassungen:1,pegel:.8},
 // Klangzeichen der Laute: Auftrag angenommen, Auftrag erfüllt.
 Auftrag:{fassungen:1,pegel:.9,rein:true,vorab:true},Abschluss:{fassungen:1,pegel:.9,rein:true,vorab:true}
};
// Was im Dorf und auf den Feldern von selbst klingt. weit: bis hierhin zu hören, ab: näher als das schweigt die Quelle (man sähe sonst, dass dort niemand
// arbeitet). pause: Sekunden zwischen zwei Klängen. zeiten: Tageszeiten, ohne Angabe immer. ueberall: Meter Abstand zum Hörer in wechselnder Richtung,
// feld: nur so weit vom Kirchplatz entfernt, bach: nur so nah am Wasser. regen: klingt so stark, wie es regnet. trocken: schweigt im Regen.
const HELL=['morgen','nachmittag'],DUNKEL=['abend','nacht'];
const KLANGQUELLEN=[
 {klang:'Amboss',x:42.7,z:6,ab:16,weit:75,pause:[7,19],zeiten:HELL},
 {klang:'Holzhacken',x:-72.8,z:12,ab:13,weit:55,pause:[4,11],zeiten:['morgen','nachmittag','abend'],trocken:true},
 {klang:'Saege',x:-6.2,z:55.2,ab:13,weit:52,pause:[5,16],zeiten:HELL},
 {klang:'Besen',x:-20,z:9,ab:8,weit:26,pause:[6,17],zeiten:['morgen','abend']},
 {klang:'Bienen',x:-27.5,z:-6,ab:0,weit:9,zeiten:HELL,trocken:true},
 {klang:'Gemurmel',x:145,z:44,ab:0,weit:27},
 {klang:'Feuer',x:145,z:44,ab:0,weit:15,zeiten:['morgen',...DUNKEL]},
 {klang:'Laub',x:20,z:25,ab:0,weit:46},
 {klang:'Regen',ueberall:0,laut:1,regen:true},
 {klang:'Grillen',ueberall:0,laut:1,zeiten:DUNKEL,trocken:true},
 {klang:'Wankheim',ueberall:60,laut:.55,pause:[150,320],zeiten:['nachmittag','abend']},
 {klang:'Kuckuck',ueberall:45,laut:.55,pause:[35,90],zeiten:HELL,feld:55,trocken:true},
 {klang:'Specht',ueberall:40,laut:.5,pause:[28,80],zeiten:HELL,feld:55,trocken:true},
 {klang:'Kuhglocke',ueberall:50,laut:.45,pause:[9,30],zeiten:['morgen','nachmittag','abend'],feld:60},
 {klang:'Schaf',ueberall:55,laut:.4,pause:[22,70],zeiten:['morgen','nachmittag','abend'],feld:60},
 {klang:'Schaf',x:-88,z:75,ab:0,weit:48,pause:[6,18],zeiten:['morgen','nachmittag','abend']}, // Utz' Herde
 {klang:'Eule',ueberall:45,laut:.6,pause:[25,70],zeiten:['nacht']},
 {klang:'Frosch',ueberall:8,laut:.7,pause:[3,9],zeiten:DUNKEL,bach:14}
];
// Lautstärke einer Quelle von 0 bis 1 für jemanden bei x, z. bach ist wieder der Abstand zum Bachlauf, regen seine Stärke von 0 bis 1.
function quellenPegel(q,x,z,bach,zeit,regen=0){
 if(q.regen)return q.laut*regen;
 if(q.trocken&&regen>=.3)return 0;
 if(q.zeiten&&!q.zeiten.includes(zeit))return 0;
 if(q.feld!==undefined&&Math.hypot(x+10,z+3)<q.feld)return 0;
 if(q.bach!==undefined&&bach>q.bach)return 0;
 if(q.ueberall!==undefined)return q.laut;
 const d=Math.hypot(x-q.x,z-q.z);
 return d<q.ab||d>=q.weit?0:(1-d/q.weit)**1.6
}
// Anteil der Vogelstimmen (Tonspur Wiese), wenn es regnet oder Nacht ist, je 0 bis 1.
const wiesenpegel=(regen,nacht)=>1-.8*Math.max(regen,nacht);
// Klang eines Schritts: Stein auf den gepflasterten Plätzen, Erde auf den Wegen, sonst Gras.
const PFLASTER=[[-41,-21,8.6],[-11,-3,8],[-20,26,10]];
const untergrund=(x,z,weg)=>PFLASTER.some(([a,b,r])=>Math.hypot(x-a,z-b)<r)?'stein':weg?'erde':'gras';
// Rufe im Vorbeigehen, Dateien ruf0 bis ruf9: 0 bis 3 die Kinder, danach die Passanten.
const RUFE=["Obacht, gleich kommt der Ball!","Spielst du mit uns?","Psst, verrat mich nicht!","So schnell fängst du mich nie!","Grüß dich! Bist du auch auf dem Weg zum Markt?","Grüß Gott! Na, was treibt dich auf die Härten?","Hörst du's? Die Schwalben sind wieder da.","Guten Tag! Heut gibt's frisches Brot bei der Agnes.","Schönen guten Morgen! Hast du schon vom Most probiert?","Gott zum Gruße. Komm gut heim, gell?"];
export {KLAENGE,KLANGQUELLEN,MUSIK,MUSIKAUFTAKT,MUSIKORTE,MUSIKPLAN,MUSIKWAHL,MUSIKZEITEN,RUFE,fuehreMusik,musikZuEnde,musikliste,musikort,musikpegel,neueMusik,quellenPegel,untergrund,wiesenpegel};
