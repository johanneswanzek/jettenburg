'use strict';
// Testschnittstelle: der einzige Weg, auf dem Browser-Tests und tools/schnappschuss.js ins Spiel greifen.
// Jede Funktion ist ein dünner Durchgriff. Die Namen des Spiels werden erst beim Aufruf gelesen, nie beim Laden.
// Rückgaben sind einfache Daten. Das Spiel selbst ruft nichts hiervon auf.
import './reihenspiel.js';
import {cameraFocus,endFilm,film,laufWeite,walkStep} from './regie.js';
import {GRENZEN,hindernisRaster,inDerWelt,trifft,trifftRechteck} from './kollision.js';
import {$,H,T,V,cam,cos,dist,gableGeo,himmelBereit,intersects,karten,kartenFormat,laubSchatten,leaf,leaves,obstacles,onRoad,pi,renderer,scene,sin,sky,small,sonneRichtung,stimmungName,strahlenKraft,sun,tau,tuerPlaetze,umgebungMitHimmel,umgebungskarten} from './welt.js';
import './eingabe.js';
import {rauch} from './rauch.js';
import {assets,kronen} from './details.js';
import {standflecken} from './figurstoff.js';
import {anschlaege,duty,nachschlaege,villagers} from './leben.js';
import {ao,cull,framebuffer,nachbearbeitet,paint,post,qualityLevel,rangeObjects,screenCam,screenScene} from './licht.js';
import {landmarks} from './ort.js';
import {bachsteine,kiesel,laufwasser,schwalbenBeginn,schwalbenSchrecks,wasserGlanz} from './alltag.js';
import {planStand} from './dorfplan.js';
import {belebt,puppen} from './schritte.js';
import {HALTUNGEN} from './bewegung.js';
import {belebeDorf,belebteFigur,dorfStatistik,dorfleute,gaeste,kinderInfo,passantImWeg,passanten,stelleHuhn} from './bewohner.js';
import {STUFEN,folgeErreicht} from './auftragsdaten.js';
import {chapter,chapters,errands,finale,miniStand,questPeople} from './auftrag.js';
import {wiesenhalme,wiesenkarten} from './wiese.js';
import {brotLage} from './brotstand.js';
import {STAND_SCHLUESSEL} from './spielstand.js';
import {activeLine,adapt,anfang,bankToene,direct,factor,gangbild,hush,knapp,mausfund,near,notice,photograph,player,playing,sceneTime,setzeSpiel,silent,sitz,stage,standWelt,started,stimmziel,t,tagesgang,uhr,uhrLaeuft,use,vel,visit,wetterZiel} from './spiel.js';
import {bauteile,hausTest,inHauswand} from './siedlung.js';
import {nachladen} from './nachladen.js';
import {REIHEN_AB,gans,heimlamm,redeWeiter,reihenFestes,reihenOrte,reihenPlaetze,reihenZiel,reihenlauf,sichtbareZeichen,sprecher,waehle} from './reihenspiel.js';
import {angebote,aufgabeVon,laufende,stufeVon} from './reihenlauf.js';
import {tragelaib} from './tagwerk.js';
import {firste} from './dach.js';
import {MIM} from './mimik.js';
import {FACH,FERN,teilnetz,trachtFuer} from './gewand.js';
import {FUNDORTE} from './gegenstaende.js';
import {AUSRUESTUNG,UNTERLAGE,fundNetze,haende,kerze} from './ausruestung.js';
import {erhalte,gibAb,tasche,tempo} from './inventar.js';
import {GEGENSTUECK,dingHindernisse,dinge,dingeAusgelassen,dingeStand} from './dinge.js';
import {bewegeHandlung,buehne,handle,handlung,handlungsReihe} from './handlung.js';
import {zeigeMessung} from './messung.js';
import {klangAn,musikAusblick,tracks} from './klang.js';
import {STIMMUNGEN} from './lichtstimmung.js';
import {WETTERARTEN} from './wetter.js';
import {regenStand} from './regen.js';
import {fensterwert} from './tageszeit.js';
import {wetterwerte} from './luft.js';
import {belebeRegie,regieStand,starteEreignis} from './dorfregie.js';
import {gruesse,ruf} from './zuruf.js';
window.jettenburg={
  // Die Antworten, die gerade zur Wahl stehen, oder null.
  antworten:()=>$('wahl')?[...$('wahl').children].map(b=>b.textContent.replace(/^\d+\s+·\s+/,'')):null,
  // Aufgestellte Stücke eines Werkstücks, je Zeichenaufruf eine Liste mit Drehung und Weltmaßen.
  aufstellung:name=>{const aufrufe=[];scene.traverse(m=>{
    if(!m.isInstancedMesh||!assets[name].some(([g])=>g===m.geometry))return;
    m.geometry.computeBoundingBox();
    aufrufe.push(Array.from({length:m.count},(_,i)=>{const m4=new T.Matrix4();m.getMatrixAt(i,m4);
      const {min,max}=m.geometry.boundingBox.clone().applyMatrix4(m4);
      return {matrix:m4.toArray(),min:min.toArray(),max:max.toArray()}}))});return aufrufe},
  // Aufgabentexte, Personen, Kapitel und Stationen je Stufe.
  auftraege:()=>({finale,aufgaben:D.tasks.slice(),personen:questPeople.slice(),
    kapitel:chapters.map(([erste,titel,lohn])=>({erste,titel,lohn})),
    stationen:Object.fromEntries(Object.entries(errands).map(([s,orte])=>[s,orte.map(o=>({name:o.name,aktion:o.action,x:o.root.position.x,z:o.root.position.z,done:!!o.done,gegenstand:!!o.prop}))])),
    bewohner:villagers.length}),
  // Lichtsaum in den Augen der Person, wie er zuletzt gezeichnet wurde. Ohne Person null.
  augenlicht:i=>{
    const m=villagers[i]?.eyes[0].userData.augenlicht;
    return m?{x:m.reflex.x,y:m.reflex.y,gewicht:m.reflex.z,blick:m.gaze.toArray(),abstand:m.abstand}:null;
  },
  // Je Steinform Dreiecke, Längen der Normalen, Radien und Sichtweite.
  bachsteine:()=>[...bachsteine,...kiesel].map(g=>{
    const laengen=k=>{const a=g.attributes[k];return Array.from({length:a.count},(_,i)=>dist(a.getX(i),a.getY(i),a.getZ(i)))};
    const n=laengen('normal'),r=laengen('position');
    return {dreiecke:n.length/3,normaleMin:Math.min(...n),normaleMax:Math.max(...n),radiusMin:Math.min(...r),radiusMax:Math.max(...r),sicht:g.userData.range};
  }),
  // Liest die gebaute Szene: Wie viele Laubkarten und Stämme es gibt und wie gut die Hochachse jeder Nah-Karte von der nächsten Kronenmitte nach außen zeigt.
  baeume:()=>{let nah=0,fern=0,amOchsen=0,staemme=0,fernkrone=0,summe=0,schattenPasst=true,kartenTiefe=0;const m4=new T.Matrix4(),ort=V(0,0,0),hoch=V(0,0,0);
    scene.traverse(m=>{if(!m.isInstancedMesh)return;const n=m.instanceMatrix.count;
      if(m.geometry===assets.baum[0][0])staemme+=n;
      if(m.material.userData.laub&&m.customDepthMaterial!==laubSchatten)schattenPasst=false;
      if(m.material!==leaf)return;
      for(let i=0;i<n;i++){m.getMatrixAt(i,m4);const e=m4.elements;kartenTiefe=Math.max(kartenTiefe,Math.abs(Math.hypot(e[4],e[5],e[6])-Math.hypot(e[8],e[9],e[10])))}
      if(m.userData.ab&&!m.geometry.userData.ab)fernkrone+=n;
      if(!leaves.includes(m)){fern+=n;return}
      nah+=n;for(let i=0;i<n;i++){m.getMatrixAt(i,m4);ort.setFromMatrixPosition(m4);hoch.setFromMatrixColumn(m4,1).normalize();
        if(dist(ort.x-160.4,ort.z-57.5)<45)amOchsen++;
        let mitte=kronen[0];for(const k of kronen)if(k.distanceToSquared(ort)<mitte.distanceToSquared(ort))mitte=k;
        summe+=hoch.dot(ort.sub(mitte).normalize())}});
    return {nah,fern,fernkrone,amOchsen,staemme,kronen:kronen.length,auswaerts:nah?summe/nah:0,schattenPasst,kartenTiefe}},
  // Wie oft die Bank geknarrt hat.
  bankTon:()=>bankToene,
  // Rechnet das Treiben der Statisten um `s` Sekunden weiter, in kleinen Schritten, ohne Bilder und ohne Warten.
  belebe:s=>{for(let k=0;k<s*20;k++){setzeSpiel.sceneTime(sceneTime+(.05));belebeDorf(sceneTime,.05)}},
  // Wie die Aktionstaste.
  benutze:()=>use(),
  // Springt zur Sehenswürdigkeit `i`.
  besuche:i=>visit(i),
  // Spielt der Automatik sekundenlang eine Bildrate vor. faktor: Auflösung, stufe: 0 volle Sichtweite, 1 sparsam, 2 knapp.
  bildrate:(rate,sekunden)=>{for(let i=0;i<rate*sekunden;i++)adapt(1/rate);cull();return {faktor:factor,stufe:qualityLevel}},
  // Beendet die laufende Zeile wie nach dem Ende der Aufnahme: nächste Zeile, Antworten oder Ende des Gesprächs.
  blaettere:()=>{if(!redeWeiter())hush()},
  // Brotstand: ob der besondere Laib oder sein Abdruck im Mehl zu sehen ist, die belegten Plätze, der tiefste Punkt der Brote über der Tischplatte und die Zahl der Dreiecke.
  brotstand:()=>brotLage(),
  // Dorfdinge: Ladestand (wartet, da, fehlt), Zahl der Dinge und Hindernisse, je Art die Zahl, Lage jedes Dings, was eine Tür versperrt, Stapel mit alter Form, was keinen Platz fand, Zeichenaufrufe und Dreiecke im Blick.
  dinge:()=>{
    const arten={},netze=scene.children.filter(m=>m.isInstancedMesh&&m.geometry.name.startsWith('ding_')||m.geometry?.name==='kleinkram');
    for(const {ding} of dinge)arten[ding]=(arten[ding]||0)+1;
    return {stand:dingeStand,anzahl:dinge.length,hindernisse:dingHindernisse.length,feste:obstacles.filter(o=>dingHindernisse.includes(o)).length,arten,szenen:dinge.map(({ding,szene,auf,lage})=>{const [x,y,z]=lage.elements.slice(12,15);return {ding,szene,auf,x,y,z,boden:H(x,z),imHaus:inHauswand(x,z),aufWeg:onRoad(x,z,-.2)}}),
      vorTuer:dingHindernisse.filter(f=>tuerPlaetze.some(([x,z])=>trifftRechteck(f,x,z,.3))).map(f=>f.x.toFixed(1)+' '+f.z.toFixed(1)),
      alte:scene.children.filter(m=>m.isInstancedMesh&&Object.keys(GEGENSTUECK).some(k=>assets[k].some(([g])=>g===m.geometry))).length,
      ausgelassen:dingeAusgelassen.slice(),verschmolzen:netze.filter(m=>m.visible&&!m.isInstancedMesh).reduce((s,m)=>s+m.geometry.index.count/3,0),aufrufe:netze.filter(m=>m.visible).length,dreiecke:netze.reduce((s,m)=>s+(m.visible?(m.count??1)*m.geometry.index.count/3:0),0)}
  },
  // Jedes Dorfding, das die volle Fassung gerade zeichnet, nah oder in der leichten Fernform: [Art, x, z].
  dingeGezeichnet:()=>scene.children.filter(m=>m.isInstancedMesh&&m.visible&&m.geometry.name.startsWith('ding_')).flatMap(m=>Array.from({length:m.count},(_,i)=>[m.geometry.name.slice(5),m.instanceMatrix.array[i*16+12],m.instanceMatrix.array[i*16+14]])),
  // Der Dorfplan, wie er zuletzt gezeichnet wurde: Aufträge, Marken und Größe in CSS-Punkten, Holzschnitt und Satz. Dazu die Siegel (mini) und grünen Punkte der kleinen Karte, relativ zu ihrer Mitte, und die Zeichen über den Leuten.
  dorfplan:()=>({...planStand,...miniStand,zeichen:sichtbareZeichen()}),
  // Beginnt ein Ereignis sofort. Falsch, wenn es hier gerade nicht geht.
  ereignis:id=>starteEreignis(id),
  // Je Ziel (Station, Person, Sehenswürdigkeit) der Abstand zur nächsten zu Fuß erreichten Stelle, je Figur, ob sie in einem Hindernis steht. Rechnet ein bis zwei Sekunden.
  // Flutfüllung über ein Raster von 0,75 m vom Startpunkt aus, vier Nachbarn je Zelle. `abstand` ist der Weg in Luftlinie
  // von einem Ziel zur nächsten erreichten Zelle, ohne jede erreichte Zelle Infinity.
  // `fest` prüft Figuren mit 0,19 m, dem kleinsten Abstand, den das Spiel ihnen zu Wänden lässt (Hühner).
  erreichbar:(ohneDinge=false)=>{
    const h=.75,[west,ost,nord,sued]=GRENZEN,start=[Math.ceil((anfang.x-west)/h),Math.ceil((anfang.z-nord)/h)];
    const x0=anfang.x-start[0]*h,z0=anfang.z-start[1]*h,breite=Math.floor((ost-x0)/h)+2,tiefe=Math.floor((sued-z0)/h)+2;
    // Die Randzellen liegen außerhalb der Welt und sperren. Die Füllung verlässt das Feld deshalb nie. 1 heißt erreicht, 2 gesperrt.
    const feld=new Uint8Array(breite*tiefe),offen=[];
    const nur=ohneDinge&&new Set(dingHindernisse),raster=nur&&hindernisRaster(obstacles.filter(o=>!nur.has(o)));
    const frei=(x,z)=>inDerWelt(x,z)&&!(raster?trifft(x,z,.285,hausTest,raster(x,z,.285)):intersects(x,z,.285));
    // `d` ist der Schritt, der zur Zelle führt. Auch seine Mitte muss frei sein, sonst übersprünge die Füllung einen dünnen Zaun zwischen zwei Zellen.
    const betritt=(k,d)=>{
      if(feld[k])return;
      const x=x0+k%breite*h,z=z0+Math.floor(k/breite)*h;
      if(!frei(x,z)){feld[k]=2;return}
      const quer=Math.abs(d)===1;
      if(d&&!frei(x-(quer?d*h/2:0),z-(quer?0:Math.sign(d)*h/2)))return;
      feld[k]=1;offen.push(k)
    };
    betritt(start[1]*breite+start[0],0);
    while(offen.length){const k=offen.pop();for(const d of [1,-1,breite,-breite])betritt(k+d,d)}
    const ziel=(art,name,x,z)=>({art,name,x,z,abstand:Infinity}),personen=jettenburg.personen();
    const ziele=[...tuerPlaetze.map(([x,z])=>ziel('tuer','Tür',x,z)),...Object.values(errands).flat().map(o=>ziel('station',o.name,o.root.position.x,o.root.position.z)),
      ...Object.entries(FUNDORTE).map(([k,o])=>ziel('fund',k,o.x,o.z)),...reihenPlaetze.map(o=>ziel('reihenort',o.name,o.root.position.x,o.root.position.z)),...[...personen,...gaeste].map(o=>ziel('person',o.name,o.x,o.z)),...landmarks.map(([name,,,x,z])=>ziel('ort',name,x,z))];
    let erreicht=0;
    for(let k=0;k<feld.length;k++)if(feld[k]===1){
      erreicht++;
      const x=x0+k%breite*h,z=z0+Math.floor(k/breite)*h;
      for(const o of ziele)o.abstand=Math.min(o.abstand,Math.hypot(x-o.x,z-o.z));
    }
    const figuren=[...personen,...dorfStatistik().map(([name,x,z])=>({name,x,z})),...kinderInfo().flatMap(g=>g.kinder)].map(({name,x,z})=>({name,x,z,fest:intersects(x,z,.19)}));
    return {erreicht,ziele:ziele.filter(o=>o.art!=='tuer'),tueren:ziele.filter(o=>o.art==='tuer'),figuren};
  },
  // Ob das Spiel die sparsame Fassung gebaut hat, ob die Zeichenfläche Kanten glättet, und die Größe der Schattenkarte.
  fassung:()=>({sparsam:small,kantenglaettung:renderer.getContext().getContextAttributes().antialias,schattenkarte:sun.shadow.mapSize.x}),
  // Fenster des Dorfs ohne Kirchenfenster: Zahl und wie viele davon gerade leuchten, gerechnet wie im Shader.
  fensterlichter(){
    let zahl=0,hell=0;
    scene.traverse(m=>{
      if(!m.isInstancedMesh||m.material.customProgramCacheKey()!=='fensterfalse')return;
      const lagen=m.userData.blocks?m.userData.blocks.flatMap(b=>b.items.map(([matrix])=>matrix.elements)):Array.from({length:m.count},(_,i)=>m.instanceMatrix.array.subarray(i*16,i*16+16));
      for(const e of lagen){zahl++;if(fensterwert(...[12,13,14].map(k=>Math.fround(e[k])))<wetterwerte.y*.6)hell++}
    });
    return {zahl,hell};
  },
  // Je Hauptfigur in dieser Entfernung: Dreiecke ohne Schatten, Zeichenaufrufe, Netze mit Schatten und sichtbare Teile an Werkzeug und Päckchen.
  figurenlast:abstand=>villagers.map(o=>{belebt(o,1,.016,abstand,1,.25);let dreiecke=0,aufrufe=0,schatten=0,dinge=0;
    for(const ding of [o.tool,o.gift])ding.traverseVisible(m=>{dinge+=Number(!!m.isMesh)});
    o.root.traverseVisible(m=>{if(m.isMesh){dreiecke+=(m.geometry.index??m.geometry.attributes.position).count/3;aufrufe++;schatten+=Number(m.castShadow)}});return {name:o.name,dreiecke,aufrufe,schatten,dinge}}),
  // Zahl der Firstziegel auf den Häusern am Markt und der Stellen, die ohne Haus darunter frei blieben.
  firstziegel:()=>({...firste}),
  // Schaltet den Fotomodus.
  foto:an=>photograph(an),
  // Fundstücke im Dorf: Schlüssel, Gegenstand, Ort, ob sie noch daliegen (sichtbar, `null`: noch nicht geladen), ob sie nah genug sind, um gezeichnet zu werden, und der Abstand des tiefsten Punkts zur Unterlage.
  funde:()=>Object.entries(FUNDORTE).map(([schluessel,{ding,x,z,auf='boden',menge=1}])=>{const m=fundNetze[schluessel];if(!m?.parent?.parent?.parent)return {schluessel,ding,menge,x,z,sichtbar:null};m.updateMatrixWorld(true);
    return {schluessel,ding,menge,x,z,sichtbar:m.visible,gezeichnet:m.visible&&m.parent.visible,tiefe:new T.Box3().setFromObject(m,true).min.y-H(x,z)-UNTERLAGE[auf]}}),
  // Name, Nummer und Ort der Auftraggeber aus den Questreihen.
  gaeste:()=>gaeste.map(({i,name,x,z})=>({i,name,x,z})),
  // Tempo in Metern je Sekunde, Federn der Kamera, Weitung des Bilds beim Laufen und Neigung des Kopfs zur Seite.
  gang:()=>({tempo:vel.length(),federn:[gangbild.hoch.x,gangbild.nicken.x,gangbild.rollen.x],weite:laufWeite,rollen:cam.rotation.z,nicken:cam.rotation.x-player.pitch}),
  // Lenes Gans am Tuchstand: Zustand aus dem Lauf, Öffnung des Schnabels, sichtbare Häuser und Hüte.
  gans:()=>gans.lage(),
  // Ob Person `i` das Gegenüber ist. Ab 6 zählen die Auftraggeber der Questreihen.
  gegenueber:i=>near===sprecher(i),
  // Gesprächsstand.
  gespraech:()=>({direct,zeile:activeLine}),
  // Zahl der bisherigen Zeichenaufrufe (`render`). Steigt sie, wurde neu gezeichnet.
  gezeichnet:()=>renderer.info.render.frame,
  // Gibt einen Gegenstand wie ein Auftrag.
  gibDing:(id,n)=>erhalte(id,n),
  // Lässt einen Passanten grüßen und liefert die Höhe seiner rechten Hand über dem Boden vorher und mitten im Gruß, in Metern.
  grussHand:name=>{const o=belebteFigur(name),blick=cam.position.clone(),hoehe=()=>{belebeDorf(sceneTime,.02);o.root.updateMatrixWorld(true);return o.puppe.by.RightHand.getWorldPosition(V()).y-o.root.position.y};
    cam.position.copy(o.root.position).x+=3;o.arbeit=o.staunt=null;o.wave=o.wait=0;o.tut=null;const ruhig=hoehe();o.wave=1.2;const gruss=hoehe();o.wave=0;cam.position.copy(blick);return {ruhig,gruss}},
  // Die eigenen Hände, wie sie zuletzt gezeichnet wurden: was sie halten, ob sie zu sehen sind, die Lage der rechten Faust im Bild (-1 bis 1) und wie weit das Ding darin höchstens vor das Auge ragt (Meter).
  haende:()=>haende?{sichtbar:haende.gruppe.visible,rechts:haende.rechts.wurzel.visible?haende.rechts.ding:null,links:haende.links.wurzel.visible?haende.links.ding:null,hut:haende.hut.visible,gehoben:haende.rechts.hoch===1,
    faust:haende.rechts.wurzel.getWorldPosition(V()).project(cam).toArray().slice(0,2),licht:!!kerze?.licht.visible,hell:kerze?.licht.intensity??0,
    vor:haende.rechts.netz?-new T.Box3().setFromObject(haende.rechts.netz,true).applyMatrix4(cam.matrixWorldInverse).min.z:0}:null,
  // Jede Haltung an einer Korbträgerin, einem Mann und einem Sackträger: Höhe der rechten Hand und ihr Abstand von der Körperachse, dazu die größte Abweichung der Füße von ihrem Platz und ihr weitester Weg in einem Dreißigstel einer Sekunde, alles in Metern der Figur.
  haltungen:()=>['Greta Haug','Jörg Karrer','Hans Binder'].flatMap(name=>{const o=belebteFigur(name),{puppet,by,data}=o.puppe,vorher=o.tut;
    const ort=knochen=>{const v=V();for(let b=by[knochen];b!==puppet;b=b.parent)v.applyQuaternion(b.quaternion).add(b.position);return v};
    const liste=Object.entries(HALTUNGEN).map(([art,{dauer}])=>{const t=Math.min(dauer,4)*.45;
      o.head.rotation.set(0,0,0);o.tut={art,seit:0,anteil:1};belebt(o,t,0,1,0,0);
      const hand=ort('RightHand'),links=ort('LeftHand');
      return {name,art,hoehe:hand.y,seite:Math.hypot(hand.x,hand.z),linksHoehe:links.y,auge:data.auge[1],
        fuss:Math.max(...['Left','Right'].map((s,k)=>{return ort(s+'Foot').distanceTo(o.puppe.fussziel[k])}))}});
    for(const eintrag of liste){const {dauer}=HALTUNGEN[eintrag.art],bilder=Math.min(dauer,8)*30;let alt=null;eintrag.sprung=0;
      for(let n=0;n<=bilder+2;n++){const t=n/30;o.tut=t>dauer?null:{art:eintrag.art,seit:0,anteil:1};belebt(o,t,0,1,0,0);
        const jetzt=['LeftFoot','RightFoot'].map(ort);if(alt)eintrag.sprung=Math.max(eintrag.sprung,...jetzt.map((p,k)=>Math.hypot(p.x-alt[k].x,p.z-alt[k].z)));alt=jetzt}}
    o.tut=vorher;return liste}),
  // Kennungen aller Dinge, für die es eine Form in der Hand gibt. Ausrüstung kommt beim ersten Griff dazu.
  handformen:()=>[...new Set([...Object.keys(buehne.dinge),...Object.keys(AUSRUESTUNG?.netze||{})])],
  // Die laufende Handlung der Hand: Art, Zeit, ob der Kontakt geschehen ist, das sichtbare Ding, die Oberkante von Hand und Ding im Bild (-1 unterer Rand, 1 oberer), ob ein Stein fliegt, wie viele noch folgen, wie weit die Hand vor das Auge ragt (Meter) und wie weit der Strahl aus dem Krug den Becher im Bild verfehlt (halbe Bildhöhen, ohne Strahl null).
  handlung:()=>{const b=buehne,sichtbar=b.gruppe.visible,teil=b.schuh.visible?b.schuh:b.hand.griff.children[0];b.gruppe.updateMatrixWorld(true);
    return {art:handlung?.art||null,zeit:handlung?.zeit??0,kontakt:!!handlung?.schlag,sichtbar,ding:sichtbar&&Object.keys(b.dinge).find(id=>b.dinge[id].visible)||null,
      oben:sichtbar?Math.max(...[teil,...Object.values(b.dinge).filter(o=>o.visible&&teil!==b.schuh)].map(o=>{const k=new T.Box3().setFromObject(o,true);return k.getCenter(V()).setY(k.max.y).project(cam).y})):null,stein:b.stein.visible,folgt:handlungsReihe.length,
      vor:sichtbar?-new T.Box3().setFromObject(teil,true).applyMatrix4(cam.matrixWorldInverse).min.z:0,
      daneben:sichtbar&&b.strahl.visible&&handlung?.ziel?(([p,q])=>Math.hypot((p.x-q.x)*cam.aspect,p.y-q.y))([b.strahl.localToWorld(V(0,-1,0)),handlung.ziel.localToWorld(V(0,.1,0))].map(v=>v.project(cam))):null}},
  // Dreiecke des Kopftuchs je Hauptfigur, 0 ohne Tuch. Maße des Tuchs von Agnes in Metern: Breite und `schutz`, der tiefste Punkt über der Stirn, von der Augenhöhe gemessen.
  haube:()=>{
    const tuch=i=>{const g=villagers[i].puppe.nah,s=g.attributes.stoff,fach=FACH.indexOf('kopftuch');return [...new Set(g.index.array)].filter(k=>s.getX(k)===fach)};
    const dreiecke=villagers.map((v,i)=>{const drin=new Set(tuch(i)),e=v.puppe.nah.index.array;let n=0;for(let k=0;k<e.length;k+=3)if(drin.has(e[k]))n++;return n});
    const {nah,data}=villagers[0].puppe,p=nah.attributes.position,punkte=tuch(0),x=punkte.map(k=>p.getX(k));
    const stirn=punkte.filter(k=>Math.abs(p.getX(k))<=.048&&p.getZ(k)>data.auge[2]-.02).map(k=>p.getY(k)-data.auge[1]);
    return {dreiecke,breite:Math.max(...x)-Math.min(...x),schutz:Math.min(...stirn)};
  },
  // Falsch, solange nach einem Sprung der Uhr das Himmelsbild noch lädt.
  himmelBereit,
  // Je Huhn Ort, Hof, ob es flattert und ob an seiner Stelle ein Mensch den Weg sperrt.
  huehner:()=>dorfStatistik().filter(o=>o[0]==='Huhn').map(([,x,z,,,hof,flattert])=>({x,z,hof:{x:hof[0],z:hof[1]},flattert,imWeg:passantImWeg(x,z)})),
  // Kamera und Bildweg des letzten Bildes. `schaerfe` und `gewicht` sind die Werte, mit denen die Nachbearbeitung lief, ohne sie 0.
  kamerabild:()=>({ort:cam.position.toArray(),blick:cam.quaternion.toArray(),winkel:cam.fov,fokus:cameraFocus.value,
    pfad:nachbearbeitet?'nachbearbeitung':'direkt',puffer:[renderer.domElement.width,renderer.domElement.height],
    schaerfe:nachbearbeitet?ao.uniforms.depthFocus.value:0,gewicht:nachbearbeitet?ao.uniforms.closeUp.value:0}),
  // Grafikspeicher aller Karten aus tex() in Bytes, je Bildpunkt gerechnet samt Verkleinerungsstufen, und wie viele davon komprimiert sind.
  kartenspeicher:()=>{const alle=[...karten.values()];return {format:kartenFormat,karten:alle.length,komprimiert:alle.filter(k=>k.isCompressedTexture).length,
    bytes:alle.reduce((s,k)=>s+(k.isCompressedTexture?k.mipmaps.reduce((b,m)=>b+m.data.byteLength,0):k.image?k.image.width*k.image.height*16/3:0),0)}},
  // Die beiden Kinderspiele: Ort, Runden, Lage der Kinder und des Balls, Bodenhöhe unter dem Ball, `mit` (Abschnitt des Spiels mit dem Spieler) und `zusammen` (seine Pässe).
  kinder:()=>kinderInfo(),
  // Hecke an St. Ulrich: Gruppen, Netze, Dreiecke, Abstand zum Sockel, Überstand, Füße, Nachbarstrauch und Hindernisse an ihren Standorten.
  kirchhecke:()=>{
    const gruppen=scene.children.filter(o=>o.name==='kirchhecke'),netze=gruppen.flatMap(g=>g.children),{fuesse,stoecke}=gruppen[0].userData;
    let naechstesV=-Infinity,imSockel=0,ueberstand=-Infinity;
    for(const m of netze){const p=m.geometry.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),dx=x+10.9,dz=z+2.36,u=cos(.54)*dx-sin(.54)*dz,v=sin(.54)*dx+cos(.54)*dz;
        naechstesV=Math.max(naechstesV,v);if(Math.abs(u)<5.49&&Math.abs(v)<3.715)imSockel++;
        ueberstand=Math.max(ueberstand,Math.min(...stoecke.map(([a,b,r])=>dist(x-a,z-b)-r)))}}
    const holz=gruppen[0].getObjectByName('holz').geometry.attributes.position;
    const nachbar=rangeObjects.filter(m=>m.geometry.name==='strauch').flatMap(m=>m.userData.blocks.flatMap(b=>b.items.map(([q])=>q.elements))).filter(e=>dist(e[12]+10.22,e[14]-8.29)<.01).map(e=>(Math.atan2(e[8],e[10])+tau)%tau);
    return {gruppen:gruppen.length,netze:netze.length,schatten:netze.every(m=>m.castShadow&&m.receiveShadow),
      dreiecke:Object.fromEntries(netze.map(m=>[m.name,m.geometry.index.count/3])),naechstesV,imSockel,ueberstand,
      fuesse:fuesse.map(i=>holz.getY(i)-H(holz.getX(i),holz.getZ(i))),nachbar,hindernisse:obstacles.filter(o=>stoecke.some(([a,b,r])=>dist(o.x-a,o.z-b)<r)).length}},
  // Spielt einen Klang aus KLAENGE beim Spieler. Ein unbekannter Name wirft.
  klang:(name,wie)=>klangAn(name,wie),
  // Je Mann und Frau die Punkte der Netze, die von nahem und von fern zu sehen sind (Summe über alle), dazu wie viele Menschen es sind und wie viele davon schon das feine Netz tragen.
  kleidernetze:()=>['frau','mann'].map(art=>{const p=puppen.filter(p=>p.art===art),summe=(teile,stufe)=>teile.reduce((s,t)=>s+teilnetz(art,t,stufe).ao.length,0);
    return {art,nah:p.reduce((s,k)=>s+k.nah.attributes.position.count,0),fern:p.reduce((s,k)=>s+summe(k.teile,FERN),0),puppen:p.length,passend:p.filter(k=>k.fein).length}}),
  // Rechnet den Kontaktschatten auf einer Probe: zwei weiße Wände hintereinander, die vordere endet an einer schrägen Kante.
  // Liefert die Helligkeit aller Bildpunkte, die ganz auf der vorderen Wand liegen. Ohne Nachbearbeitung null.
  kontaktprobe:()=>{
    // Zwei Meter entfernt: Dort wirkt die Absenkung schon, aber noch nicht voll.
    if(!post)return null;
    const n=64,probe=new T.Scene(),auge=new T.PerspectiveCamera(50,1,cam.near,cam.far),ziel=new T.WebGLRenderTarget(n,n);
    const weiss=new T.MeshBasicMaterial({color:0xffffff}),halb=2*Math.tan(25*pi/180),form=new T.Shape();
    // Kante in Bildpunkten von links: 20 am unteren, 44 am oberen Rand.
    const x=k=>(k/n*2-1)*halb;
    form.moveTo(-9*halb,-halb);form.lineTo(x(20),-halb);form.lineTo(x(44),halb);form.lineTo(-9*halb,halb);
    const vorn=new T.Mesh(new T.ShapeGeometry(form),weiss),hinten=new T.Mesh(new T.PlaneGeometry(20,20),weiss);
    vorn.position.z=-2;hinten.position.z=-2.1;probe.add(vorn,hinten);
    const u=ao.uniforms;u.closeUp.value=0;u.depthFocus.value=0;u.size.value.set(n,n);
    u.lens.value.set(1/auge.projectionMatrix.elements[0],1/auge.projectionMatrix.elements[5]);
    // Wie in paint(): Beim Anlegen braucht die Textur alle Stufen, sonst bleibt das Bild schwarz.
    framebuffer.setSize(n,n);framebuffer.texture.generateMipmaps=true;renderer.setRenderTarget(framebuffer);framebuffer.texture.generateMipmaps=false;renderer.render(probe,auge);
    renderer.setRenderTarget(ziel);renderer.render(screenScene,screenCam);
    const roh=new Uint8Array(n*n*4),werte=[];renderer.readRenderTargetPixels(ziel,0,0,n,n,roh);renderer.setRenderTarget(null);
    for(let j=2;j < n-2;j++)for(let i=2;i+1 <= 20+24*j/n;i++)werte.push(roh[4*(j*n+i)+1]);
    for(const o of [ziel,weiss,vorn.geometry,hinten.geometry])o.dispose();
    return werte;
  },
  // Ecken aller verputzten Wände, davon solche mit einer Oberkante unter der Wand oder mehr als 15 m darüber. `giebel`: Die Giebelform ist als schräge Oberkante gekennzeichnet.
  laufspuren:()=>{let waende=0,tiefer=0;
    for(const m of bauteile)if(m.material.customProgramCacheKey()==='siedlung_putz'){
      const p=m.geometry.attributes.position,o=m.geometry.attributes.oben;
      for(let i=0;i<p.count;i++){waende++;if(o.getX(i)<p.getY(i)-.001||o.getX(i)>p.getY(i)+15)tiefer++}
    }
    return {waende,tiefer,giebel:[...gableGeo.attributes.giebelform.array].every(w=>w===1)}},
  // Mündung, Auftreffpunkt sowie Außenradius und Stärke der ersten Welle am Laufbrunnen, in Metern des Brunnens.
  laufwasser:()=>{
    if(!laufwasser)return null;
    const {strahl,spiegel,mitte,wellen}=laufwasser,{x,y,z}=strahl.position;
    return {sceneTime,muendung:{x,y,z},auftreffpunkt:{x:mitte.x,y:spiegel.position.y,z:mitte.y},radius:wellen[0].x,staerke:wellen[0].y};
  },
  // Name und Ort aller Leute: Bewohner, Auftraggeber, Passanten und Kinder.
  leute:()=>[...villagers,...dorfleute()].map(o=>({name:o.name,x:o.root.position.x,z:o.root.position.z})),
  // Name und Werte der geltenden Lichtstimmung.
  licht:()=>({name:stimmungName,sonneFarbe:sun.color.getHex(),sonneStaerke:sun.intensity,sonne:sun.position.toArray().map((v,i)=>v-[sun.target.position.x,0,sun.target.position.z][i]),belichtung:renderer.toneMappingExposure,nebelDichte:scene.fog.density,umgebung:!!scene.environment&&umgebungMitHimmel,sonneRichtung:sonneRichtung.value.toArray()}),
  // Luft und Himmel, wie der Himmel sie zuletzt gelesen hat, dazu die Lichtstrahlen.
  luft:()=>{const p=renderer.properties.get(sky.material),netz=scene.children.find(o=>o.name==='strahlen');
    return {sonne:{...p.uniforms.luftSonne.value},warm:{...p.uniforms.luftWarm.value},liest:'luftSonne' in p.currentProgram.getUniforms().map,
      bild:sky.material.map.image&&sky.material.map.name,strahlen:netz?netz.geometry.instanceCount:0,
      staubGlimmt:'sonneRichtung' in renderer.properties.get(scene.children.find(o=>o.isPoints).material).currentProgram.getUniforms().map,kraft:strahlenKraft.value}},
  // Zahl der bewegten Tücher, Dreiecke, die zwei Bindepunkte und die Mitte des Saums.
  // Gelesen aus dem gezeichneten Netz: die beiden Bindepunkte am Saum und die Mitte des Saums in Weltmetern.
  markttuch:()=>{const tuecher=scene.children.filter(m=>m.geometry?.userData.markttuch);if(!tuecher.length)return null;
    const {geometry:g,matrixWorld}=tuecher[0],{spalten,zeilen}=g.userData.markttuch,x=g.attributes.position;
    const saum=quer=>{let k=(zeilen-1)*spalten;for(let i=k;i<x.count;i++)if(Math.abs(x.getX(i)-quer)<Math.abs(x.getX(k)-quer))k=i;return V(0,0,0).fromBufferAttribute(x,k).applyMatrix4(matrixWorld).toArray()};
    return {tuecher:tuecher.length,dreiecke:g.index.count/3,bindungen:[saum(-1.66),saum(1.66)],saum:saum(0)}},
  // Meldet der Messanzeige Bilder mit vorgegebener Bildzeit, damit Tests nicht am Tempo des Rechners hängen.
  messbilder:(dt,anzahl)=>{for(let i=0;i<anzahl;i++)zeigeMessung(dt,{renderer,factor,knapp,small})},
  // Mimik eines Bewohners als Gewichte von 0 bis 1 (auf, laecheln, lid, rund, breit, presse, brauen, zorn).
  mimik:i=>villagers[i]?Object.fromEntries(Object.entries(MIM).map(([name,k])=>[name,villagers[i].face.morphTargetInfluences[k]])):null,
  // Laufendes Stück, Ort der Musik, Anteile während einer Blende und kreisende Klangquellen.
  musik:()=>musikAusblick(),
  // Wie viele Dateien nach dem Startknopf noch fehlen (src/nachladen.js), und wie oft eine neu geholt werden musste.
  nachladen:()=>({...nachladen}),
  // Das aktuelle Gegenüber oder null.
  nah:()=>near?{i:near.i,name:near.name,aktion:near.action||null,erledigt:!!near.done}:null,
  // Nimmt einen Gegenstand wie ein Auftrag. Liefert, ob genug da war.
  nimmDing:(id,n)=>gibAb(id,n),
  // Zahl der offenen Stationen dieser Stufe.
  offeneStationen:()=>(errands[stage]||[]).filter(o=>!o.done).length,
  // Sehenswürdigkeiten mit Ort und Hindernis-Prüfung.
  orte:()=>landmarks.map(([name,,,x,z])=>({name,x,z,fest:intersects(x,z,.285)})),
  // Passanten und Kinder mit Frisur und der Angabe, ob ein Kopftuch darüber liegt.
  passanten:()=>passanten(),
  // Name und Ort der Bewohner, dazu der Anlass ihrer Haltung: pause, reden oder keiner.
  personen:()=>villagers.map(v=>({i:v.i,name:v.name,anlass:v.tut?.anlass??null,x:v.root.position.x,z:v.root.position.z})),
  // Mündungen, Zahl der gezeichneten Partikel und Werte des hintersten und vordersten, so wie das letzte Bild sie zeigt.
  rauchbild:()=>{const {quellen,anzahl,reihe}=rauch;
    return {quellen:quellen.map(({id,x,y,z})=>({id,x,y,z})),partikel:anzahl,
      proben:anzahl?[reihe[0],reihe[anzahl-1]].map(({quelle,alter,x,y,z,radius,alpha,abstand})=>({id:quelle.id,alter,x,y,z,radius,alpha,abstand})):[]}},
  // Wie `belebe`, samt Spieluhr und Bewohnern: `s` Sekunden ganze Spielzeit in Schritten von .05 s, ohne Bilder.
  rechne:s=>{for(let k=0;k<s*20;k++){setzeSpiel.t(t+(.05));setzeSpiel.sceneTime(sceneTime+(.05));for(const o of villagers)duty(o,t,.05);belebeDorf(sceneTime,.05);belebeRegie(.05);tagesgang(.05)}},
  // Regen: unterDach (liegt über dem Spieler ein Dach), gebaute Höhenkarten, sichtbar.
  regen:regenStand,
  // Tiere mit Ort und wie oft jedes Ereignis schon lief.
  regie:()=>regieStand(),
  // Stand der Questreihen: der gespeicherte Lauf, offene Angebote, laufende Aufträge mit Buchtext und die offenen Orte.
  reihen:()=>({lauf:structuredClone(reihenlauf),angebote:stage<REIHEN_AB?[]:angebote(reihenlauf),laufende:laufende(reihenlauf).map(id=>({id,stufe:stufeVon(reihenlauf,id),aufgabe:aufgabeVon(reihenlauf,id)})),
    ziel:reihenZiel()?.name??null,orte:reihenOrte().map(({id,k,name,action,root:{position:p},prop})=>({id,k,name,aktion:action,x:p.x,z:p.z,sichtbar:prop?prop.visible:null})),
    gegenstaende:reihenPlaetze.filter(o=>o.prop).map(({id,stufe,k,prop})=>({id,stufe,k,sichtbar:prop.visible})),
    // Was das heimgebrachte Lamm am Hals trägt, null solange es nicht bei der Herde steht.
    lamm:!heimlamm.prop.visible?null:heimlamm.riemen.visible?'riemen':'strick'}),
  // Orte der Schafe, Grenzsteine und anderer fester Dinge der Questreihen.
  reihenFestes:()=>reihenFestes().map(({x,z})=>({x,z})),
  // Zeichnet das obere Drittel des Grasmodells allein vor Magenta und zählt die Bildpunkte: `gras` alle des Modells, `schwarz` davon die fast schwarzen.
  rispen:()=>{
    const n=128,ziel=new T.WebGLRenderTarget(n,n),buehne=new T.Scene(),auge=new T.OrthographicCamera(-.25,.25,1.02,.62,0,4),bild=new Uint8Array(4*n*n);
    buehne.background=new T.Color(0xff00ff);buehne.add(new T.AmbientLight(0xffffff,3));auge.position.z=2;
    for(const [g,m] of assets.gras){const o=new T.InstancedMesh(g,m,1);o.setMatrixAt(0,new T.Matrix4());o.setColorAt(0,new T.Color(1,1,1));buehne.add(o)}
    renderer.setRenderTarget(ziel);renderer.render(buehne,auge);renderer.readRenderTargetPixels(ziel,0,0,n,n,bild);renderer.setRenderTarget(null);ziel.dispose();
    let gras=0,schwarz=0;
    for(let i=0;i<bild.length;i+=4){if(bild[i]>200&&bild[i+1]<40&&bild[i+2]>200)continue;gras++;if(Math.max(bild[i],bild[i+1],bild[i+2])<6)schwarz++}
    return {gras,schwarz};
  },
  // Wie weit die Strümpfe von Agnes, Elsbeth und Lene im Gang höchstens durch den Rock stechen, in Metern, über acht Phasen und beide Netze. `proben` zählt die geprüften Punkte.
  rockdurchstoss:()=>{const v=V(),strahl=new T.Raycaster(),lage=(m,i)=>m.getVertexPosition(i,V()),fach=FACH.indexOf('beine');let tief=0,proben=0;
    for(const o of villagers.filter(o=>o.puppe.rock))for(const abstand of [1,40])for(let k=0;k<8;k++){
      const {mesh,rock,fern}=o.puppe;belebt(o,1,.016,abstand,1,k/8);if(abstand>1)mesh.geometry=fern;o.root.updateMatrixWorld(true);mesh.skeleton.update();
      const {position:p,stoff}=mesh.geometry.attributes,achse=mesh.skeleton.bones[0].position;
      const huelle=new T.Mesh(new T.BufferGeometry().setFromPoints(Array.from({length:rock.geometry.attributes.position.count},(_,i)=>lage(rock,i))).setIndex(rock.geometry.index),new T.MeshBasicMaterial({side:T.DoubleSide}));
      for(const i of new Set(mesh.geometry.index.array)){
        if(stoff.getX(i)!==fach||p.getY(i)<.2)continue;   // Tiefer schaut der Strumpf im Schritt unter dem Saum hervor.
        const q=lage(mesh,i),weit=q.distanceTo(v.set(achse.x,q.y,achse.z));
        strahl.set(v,q.sub(v).normalize());const stoffe=strahl.intersectObject(huelle).at(-1);
        if(stoffe){proben++;tief=Math.max(tief,weit-stoffe.distance)}
      }
    }
    return {tief,proben}},
  // Je Frau und Mädchen: wie weit der Saum in der Mitte vorn nach vorn und hinten nach hinten rückt, wenn sie ausschreitet (Meter, gegen den Stand), ob Rock und Schürze sich in der Farbe unterscheiden.
  roecke:()=>[...villagers,...passanten().map(o=>belebteFigur(o.name))].filter(o=>o.gewand==='frau').map(o=>{
    const netz=o.puppe.rock||o.puppe.mesh,rock=FACH.indexOf('rock'),lage=geht=>{belebt(o,1,.016,1,geht,.25);o.root.updateMatrixWorld(true);netz.skeleton.update();
      const {position:p,stoff}=netz.geometry.attributes,z={vorn:[],hinten:[]};
      for(let i=0;i<p.count;i++)if(stoff.getX(i)===rock&&p.getY(i)<.2&&Math.abs(p.getX(i))<.04)z[p.getZ(i)>0?'vorn':'hinten'].push(netz.getVertexPosition(i,V()).z);
      return Object.values(z).map(l=>l.reduce((s,w)=>s+w,0)/l.length)},steht=lage(0),geht=lage(1);
    const {farben,teile}=trachtFuer(o,o.puppe.id,false,o.puppe.extra);
    return {name:o.name,vorn:geht[0]-steht[0],hinten:steht[1]-geht[1],einfarbig:teile.includes('schuerze')&&[farben.rock,farben.schuerze].every(f=>new T.Color(f).getHSL({}).l>.25)}}),
  // Lässt `name` etwas rufen, Anlass und Einzelheit wie bei gruesse() in src/zuruf.js.
  rufe:(name,anlass,detail)=>{gruesse([...villagers,...dorfleute()].find(o=>o.name===name),anlass,detail)},
  // Nachlauf des Rocksaums von Person i: Gewichte der beiden Formziele, Offenheit der Naht, Richtung, Ort und Abstand. Ohne eigenen Rock null.
  saum:i=>{
    const o=villagers[i],rock=o?.puppe.rock;if(!rock)return null;
    const {x,y,z}=o.root.position;
    // Länge der offenen Kanten des Rocks zwischen Bund und Saum: Dort sähe man hindurch. Die Schürze ist an den Seiten offen.
    const g=rock.geometry,p=g.attributes.position,kanten=new Map(),wort=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(q=>Math.round(q*12000)).join();
    for(let k=0;k<g.index.count;k++){const a=g.index.getX(k),b=g.index.getX(k%3<2?k+1:k-2),w=[wort(a),wort(b)].sort().join('|');kanten.set(w,kanten.has(w)?0:V().fromBufferAttribute(p,a).distanceTo(V().fromBufferAttribute(p,b))*Number(p.getY(a)>.2&&p.getY(a)<.9&&g.attributes.stoff.getX(a)===FACH.indexOf('rock')))}
    const naht=[...kanten.values()].reduce((s,l)=>s+l,0);
    return {naht,gewichte:[...rock.morphTargetInfluences],richtung:o.root.rotation.y,x,y,z,abstand:dist(player.x-x,player.z-z)};
  },
  // Wie weit Hose und Wams von Konrad im Stehen und Gehen höchstens durch seine Schaube stechen, wie `rockdurchstoss`, vom Knie bis zur Hüfte. Die Innenseiten der Beine zählen nicht, zwischen ihnen klafft die Schaube beim Gehen.
  schaubendurchstoss:()=>{const v=V(),strahl=new T.Raycaster(),o=villagers[2],mantel=FACH.indexOf('schaube'),darunter=[FACH.indexOf('beine'),FACH.indexOf('wams')];let tief=0,proben=0;
    for(const abstand of [1,40])for(const [geht,k] of [[0,0],...Array.from({length:8},(_,k)=>[1,k/8])]){
      const {mesh,fern}=o.puppe;belebt(o,1,.016,abstand,geht,k);if(abstand>1)mesh.geometry=fern;o.root.updateMatrixWorld(true);mesh.skeleton.update();
      const {position:p,stoff}=mesh.geometry.attributes,idx=[...mesh.geometry.index.array],achse=mesh.skeleton.bones[0].position,orte=Array.from({length:p.count},(_,i)=>mesh.getVertexPosition(i,V()));
      const huelle=new T.Mesh(new T.BufferGeometry().setFromPoints(orte).setIndex(idx.filter((_,n)=>stoff.getX(idx[n-n%3])===mantel)),new T.MeshBasicMaterial({side:T.DoubleSide}));
      for(const i of new Set(idx)){
        if(!darunter.includes(stoff.getX(i))||p.getY(i)<.5||p.getY(i)>.9||Math.abs(p.getX(i))>.3||Math.abs(p.getX(i))<.08&&p.getZ(i)>0)continue;
        const q=orte[i],weit=q.distanceTo(v.set(achse.x,q.y,achse.z));
        strahl.set(v,q.clone().sub(v).normalize());const stoffe=strahl.intersectObject(huelle).at(-1);
        if(stoffe){proben++;tief=Math.max(tief,weit-stoffe.distance)}
      }
    }
    return {tief,proben}},
  // Anteil der Blicke von oben auf den Oberkopf einer Person, die auf geschlossenes Haar treffen. Lücken zwischen Strähnen zählen nicht als Haar.
  scheitel:i=>{const {head}=villagers[i],haar=head.children.find(m=>m.geometry?.attributes.strich),strahl=new T.Raycaster();strahl.camera=cam;let zu=0,alle=0;
    head.updateWorldMatrix(true,true);
    for(let x=-4;x<=4;x++)for(let z=-6;z<=3;z++){
      strahl.set(head.localToWorld(V(x*.01,.4,z*.01)),V(0,-1,0));alle++;if(strahl.intersectObject(haar,false).some(o=>o.uv.x>=.75))zu++
    }
    return zu/alle},
  // Ein Schritt des Spielers mit allen Hindernissen, wie beim Gehen. Antwortet mit dem neuen Ort.
  schritt:(dx,dz)=>{walkStep(dx,dz);return {x:player.x,z:player.z}},
  // Zahl der Schrecken durch die Glocke und Beginn des letzten.
  schwalben:()=>({schrecks:schwalbenSchrecks,beginn:schwalbenBeginn}),
  // Stellt Huhn `i` ruhig an eine Stelle.
  setzeHuhn:(i,x,z)=>stelleHuhn(i,x,z),
  // Wechselt die Lichtstimmung.
  // Hält diese Stimmung, bis im Menü gewählt oder ein Stand geladen wird. Ein unbekannter Name ändert nichts und liefert false.
  setzeLicht:name=>{if(typeof name!=='string'||!Object.hasOwn(STIMMUNGEN,name))return false;setzeSpiel.lichtFest(name);return true},
  // Hält das Wetter fest: klar, bedeckt, regen oder nebel in voller Stärke. null gibt es wieder frei.
  setzeWetter:art=>{if(art!==null&&!Object.hasOwn(WETTERARTEN,art))throw new Error('Unbekanntes Wetter: '+art);setzeSpiel.wetterFest(art)},
  // Tiefster Punkt der Schuhe über dem Boden in Metern, je Hauptfigur im Stand und in acht Phasen des Gangs. Dazu die Zahl der Standflecken.
  sohlen:()=>{const v=V();
    return {flecken:standflecken.anzahl(),figuren:villagers.map(o=>{const {mesh}=o.puppe,{x,z}=o.root.position;
      const hoehe=(gang,phase)=>{belebt(o,1,.016,3,gang,phase);o.root.updateMatrixWorld(true);mesh.skeleton.update();
        let tief=Infinity;for(const i of new Set(mesh.geometry.index.array))if(mesh.geometry.attributes.position.getY(i)<.3)tief=Math.min(tief,mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).y-H(x,z));return tief};
      return {name:o.name,stand:hoehe(0,0),gang:Array.from({length:8},(_,k)=>hoehe(1,k/8))}})}},
  // Beginnt eine Handlung, rechnet sie bis `zeit` vor und zeichnet ein Bild. Für Aufnahmen und Prüfungen an einer festen Stelle der Bewegung.
  spieleHandlung:(art,ding,zeit)=>{handle(art,{ding});for(let k=0;k<Math.round(zeit*50);k++)bewegeHandlung(.02);paint()},
  // Lässt `s` Sekunden Spielzeit verstreichen.
  spule:s=>{setzeSpiel.t(t+(s))},
  // Schlüssel des Spielstands im Speicher.
  standSchluessel:()=>STAND_SCHLUESSEL,
  // Weltangaben zum Prüfen des Spielstands. Ein Verweis für Aufrufe in der Seite, keine einfachen Daten.
  standWelt:()=>standWelt,
  // Ob das Gegenüber eine offene Station des Auftrags ist. Klopfen, Steinwurf und Sitzplatz zählen nicht.
  stationBereit:()=>!!errands[stage]?.includes(near)&&!near.done,
  // Sichtbarkeit der Werkstücke an den Stationen.
  stationenSichtbar:()=>Object.fromEntries(['minze','becher'].map(g=>[g,errands[STUFEN.findIndex(s=>s.gegenstand===g)].map(o=>o.prop.visible)])),
  // Zahl der Hühner, der Passanten und der spielenden Kinder.
  statistik:()=>{const alle=dorfStatistik();return {huehner:alle.filter(o=>o[0]==='Huhn').length,passanten:alle.filter(o=>o[0]!=='Huhn').length,kinder:kinderInfo().flatMap(g=>g.kinder).length}},
  // Ob die Spielfigur in einem Hindernis steht.
  steheFest:()=>intersects(player.x,player.z,.285),
  // Stellt die Uhr des Dorfs. Licht und Wetter gelten sofort. Ohne `laeuft` bleibt sie stehen.
  stelleUhr:(stunde,tag=1,laeuft=false)=>setzeSpiel.uhr({tag,stunde},!laeuft),
  // Stellt die Figur vor eine Person.
  stelleVorPerson:i=>{
    // Die Bewohner gehen umher. Der Standpunkt liegt auf der Seite, die am weitesten von den übrigen entfernt ist.
    const p=sprecher(i).root.position;let bester=null;
    for(let k=0;k<8;k++){
      const x=p.x+1.6*Math.cos(k*Math.PI/4),z=p.z+1.6*Math.sin(k*Math.PI/4);
      const frei=Math.min(...villagers.filter(v=>v.i!==i).map(v=>Math.hypot(v.root.position.x-x,v.root.position.z-z)));
      if(!bester||frei>bester.frei)bester={x,z,frei};
    }
    player.x=bester.x;player.z=bester.z;player.pitch=0;player.yaw=Math.atan2(p.x-player.x,player.z-p.z);
  },
  // Stellt die Figur vor den offenen Ort `k` des Auftrags `id`, auf freien Boden und mit Blick darauf.
  stelleVorReihenort:(id,k)=>{
    const p=reihenOrte().find(o=>o.id===id&&o.k===k).root.position;
    for(const r of [1.3,1.8,2.4])for(let n=0;n<12;n++){
      const x=p.x+r*Math.cos(n*pi/6),z=p.z+r*Math.sin(n*pi/6);if(intersects(x,z,.285))continue;
      player.x=x;player.z=z;player.pitch=-.2;player.yaw=Math.atan2(p.x-x,z-p.z);return
    }
  },
  // Stellt die Figur vor die nächste offene Station.
  stelleVorStation:()=>{const ziel=errands[stage].find(o=>!o.done).root.position;player.x=ziel.x+.6;player.z=ziel.z+.6},
  // Zielwerte der laufenden Gesprächszeile, ohne laufende Zeile null.
  stimme:()=>activeLine < 0?null:{zeile:activeLine,...stimmziel()},
  // Jede Form eines Strauchs: Karten, wie sehr sie vom Fuß nach außen zeigen (1 ganz, um 0 zufällig gedreht), Abstand der Triebe vom Fuß, dazu alle Standorte mit Höhe über dem Boden.
  strauch:()=>{
    const netze=rangeObjects.filter(m=>m.geometry.name==='strauch'),formen=[...new Set(netze.map(m=>m.geometry))].map(g=>{
      const {glieder,falten}=g.userData,p=g.attributes.position,reihe=falten+1,karte=reihe*(glieder+1),a=V(0,0,0),b=V(0,0,0),mitte=(n,o)=>o.fromBufferAttribute(p,n).add(V(0,0,0).fromBufferAttribute(p,n+falten)).multiplyScalar(.5);
      let aussen=0,trieb=0;const karten=p.count/karte;
      for(let k=0;k<karten;k++){mitte(k*karte,a);mitte((k+1)*karte-reihe,b);if(k%4===0)trieb=Math.max(trieb,Math.hypot(a.x,a.y,a.z));aussen+=b.clone().sub(a).normalize().dot(b.normalize())}
      return {karten,dreiecke:g.index.count/3,auswaerts:aussen/karten,trieb}});
    return {formen,orte:netze.flatMap(m=>m.userData.blocks.flatMap(b=>b.items.map(([q])=>[q.elements[12],q.elements[14],q.elements[13]-H(q.elements[12],q.elements[14])])))}},
  // Eine Kopie der Tasche und der Faktor auf die Gehgeschwindigkeit.
  tasche:()=>({...JSON.parse(JSON.stringify(tasche)),tempo:tempo()}),
  // Die Audioelemente. Verweise für Aufrufe in der Seite, keine einfachen Daten.
  tonspuren:()=>Object.values(tracks),
  // Der Laib in der Armbeuge, wie er zuletzt gezeichnet wurde: Lage nach der Hebebewegung (`.9` ist gehoben), je Teil die Grenzen in CSS-Pixeln,
  // die kleinste Tiefe vor der Kamera und der größte Abstand vom Auge in Metern.
  tragelaib:()=>{
    if(!tragelaib)return null;
    const messe=m=>{
      const g={links:Infinity,rechts:-Infinity,oben:Infinity,unten:-Infinity,nah:Infinity,fern:0},p=V(0,0,0),ort=m.geometry.attributes.position;
      for(let k=0;k<ort.count;k++){
        p.fromBufferAttribute(ort,k).applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
        g.nah=Math.min(g.nah,-p.z);g.fern=Math.max(g.fern,p.length());p.applyMatrix4(cam.projectionMatrix);
        const x=(p.x+1)*innerWidth/2,y=(1-p.y)*innerHeight/2;
        g.links=Math.min(g.links,x);g.rechts=Math.max(g.rechts,x);g.oben=Math.min(g.oben,y);g.unten=Math.max(g.unten,y);
      }
      return g;
    };
    const {root,brot,tuch,q}=tragelaib;
    return {sichtbar:root.visible,lage:q,brot:messe(brot),tuch:messe(tuch)};
  },
  // Beendet Vertonung und Kamerafahrt.
  ueberspringe:()=>{hush();endFilm(true)},
  // Uhr des Dorfs: {tag, stunde, laeuft, wetter, karten}. karten zählt die gebauten Umgebungskarten.
  uhr:()=>({...uhr,laeuft:uhrLaeuft(),wetter:wetterZiel(),karten:umgebungskarten}),
  // Setzt die übergebenen Felder der Spielfigur.
  versetze:o=>{for(const k of ['x','z','yaw','pitch'])if(o[k]!==undefined)player[k]=o[k]},
  // Wählt im Gespräch die Antwort mit der Nummer `n`, ab 0.
  waehle:n=>waehle(n),
  // Lage aller Wasserstücke mit Sonnenglanz. `liest`: Der übersetzte Shader benutzt die Richtung der Sonne.
  // Eine Uniform, die er nicht benutzt, wirft der Übersetzer weg.
  wasserglanz:()=>{
    const orte=[],m4=new T.Matrix4();
    scene.traverse(m=>{
      if(!m.isInstancedMesh||m.material!==wasserGlanz)return;
      for(let i=0;i<m.count;i++){m.getMatrixAt(i,m4);orte.push([m4.elements[12],m4.elements[14]])}
    });
    renderer.compile(scene,cam);
    return {orte,liest:'sonneRichtung' in renderer.properties.get(wasserGlanz).currentProgram.getUniforms().map};
  },
  // Ob der Keil sitzt, dazu die gezählten Anschläge und Nachschläge an Lenes Webstuhl.
  webstuhl:()=>({fest:folgeErreicht(stage,'webstuhl-fest'),anschlaege,nachschlaege}),
  // Lässt die laufende Einstellung bis `sek` weiterlaufen und liest die freie Hand der ersten Person am gezeichneten Skelett:
  // `grad` neben der Richtung zur Kirche, `hoch` in Metern über der Schulter.
  weisendeHand:sek=>{const teil={},p=villagers[0].root;while(film&&t-film.began<sek)jettenburg.rechne(.05);
    p.traverse(n=>{if(n.isBone)teil[n.name]=n});p.updateMatrixWorld(true);
    const s=teil.LeftArm.getWorldPosition(V()),h=teil.LeftHand.getWorldPosition(V());
    const w=Math.atan2(h.x-s.x,h.z-s.z)-Math.atan2(landmarks[0][1]-p.position.x,landmarks[0][2]-p.position.z);
    return {grad:Math.atan2(sin(w),cos(w))*180/pi,hoch:h.y-s.y}},
  // Je Werkstück aus Blender die Zahl der gebauten Teile und ihrer Karten.
  werkstuecke:()=>Object.keys(WERKSTUECKE).map(name=>({name,teile:(assets[name]||[]).length,
    karten:(assets[name]||[]).reduce((n,[,m])=>n+[m.map,m.normalMap,m.aoMap,m.roughnessMap].filter(Boolean).length,0)})),
  // Gezeichnete Grasbüschel und Büschel des ganzen Felds.
  wiese:()=>({bueschel:wiesenhalme.instanceCount,gesamt:wiesenhalme.attributes.zelle.count,karten:wiesenkarten.instanceCount/wiesenkarten.attributes.zelle.count}),
  // Liest die gebaute Szene: Zahl der Wiesenblumen je Art, Dreiecke je Blume, größter Abstand eines Stielfußes vom Boden, Höhen der Köpfe, tiefster Punkt je Art.
  wiesenblumen:()=>{
    const arten=[];let fuss=0,tief=Infinity,hoch=0;
    scene.traverse(m=>{
      if(!m.isInstancedMesh||!m.geometry.userData.blume)return;
      const items=m.userData.blocks.flatMap(b=>b.items);
      for(const [matrix] of items){const e=matrix.elements,h=Math.hypot(e[4],e[5],e[6]);fuss=Math.max(fuss,Math.abs(e[13]-H(e[12],e[14])));tief=Math.min(tief,h);hoch=Math.max(hoch,h)}
      arten.push({name:m.geometry.userData.blume,zahl:items.length,dreiecke:m.geometry.attributes.position.count/3,unten:Math.min(...Array.from({length:m.geometry.attributes.position.count},(_,i)=>m.geometry.attributes.position.getY(i)))});
    });
    return {arten:arten.sort((a,b)=>a.name<b.name?-1:1),fuss,tief,hoch};
  },
  // Zuletzt gezeichnete Dreiecke und Aufrufe aller Durchgänge, geladene Texturen und Stand der Qualitätsregelung.
  zeichenlast:()=>({dreiecke:renderer.info.render.triangles,aufrufe:renderer.info.render.calls,texturen:renderer.info.memory.textures,faktor:factor,knapp,sparsam:small}),
  // Der laufende Ruf oder null. `ton`: Die Aufnahme spielt.
  zuruf:()=>ruf&&{person:ruf.o.name,art:ruf.art,text:ruf.text,datei:ruf.datei,ton:!!ruf.node},
  // Flacher Überblick: Stufe, Gespräch, Kamerafahrt, Kapitel, Ort und Blick, Spielzeit, stumm, Hinweis, Stationen, Schlusstext, Platz am Wirtstisch, Höhe der Kamera über dem Boden.
  zustand:()=>({playing,started,stage,finale,direct,film:!!film,activeLine,silent,notice,mausfund,
    kapitel:chapter(Math.min(stage,finale-1))[1],x:player.x,z:player.z,yaw:player.yaw,pitch:player.pitch,sceneTime,t,
    sitzt:!!sitz&&sitz.weg===1,kameraHoehe:cam.position.y-H(player.x,player.z),
    stationen:(errands[stage]||[]).map(o=>o.done),aufgabenText:D.tasks[finale]}),
};
