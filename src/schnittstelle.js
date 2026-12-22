'use strict';
// Testschnittstelle: der einzige Weg, auf dem Browser-Tests und tools/schnappschuss.js ins Spiel greifen.
// Jede Funktion ist ein dünner Durchgriff. Die Namen des Spiels werden erst beim Aufruf gelesen, nie beim Laden.
// Rückgaben sind einfache Daten. Das Spiel selbst ruft nichts hiervon auf.
window.jettenburg={
  zustand:()=>({playing,started,stage,finale,direct,film:!!film,activeLine,silent,notice,
    kapitel:chapter(Math.min(stage,finale-1))[1],x:player.x,z:player.z,yaw:player.yaw,pitch:player.pitch,sceneTime,t,
    stationen:(errands[stage]||[]).map(o=>o.done),aufgabenText:D.tasks[finale]}),
  versetze:o=>{for(const k of ['x','z','yaw','pitch'])if(o[k]!==undefined)player[k]=o[k]},
  spule:s=>{t+=s},
  personen:()=>villagers.map(v=>({i:v.i,name:v.name,x:v.root.position.x,z:v.root.position.z})),
  nah:()=>near?{i:near.i,name:near.name,aktion:near.action||null,erledigt:!!near.done}:null,
  stelleVorPerson:i=>{
    // Die Bewohner gehen umher. Der Standpunkt liegt auf der Seite, die am weitesten von den übrigen entfernt ist.
    const p=villagers[i].root.position;let bester=null;
    for(let k=0;k<8;k++){
      const x=p.x+1.6*Math.cos(k*Math.PI/4),z=p.z+1.6*Math.sin(k*Math.PI/4);
      const frei=Math.min(...villagers.filter(v=>v.i!==i).map(v=>Math.hypot(v.root.position.x-x,v.root.position.z-z)));
      if(!bester||frei>bester.frei)bester={x,z,frei};
    }
    player.x=bester.x;player.z=bester.z;player.pitch=0;player.yaw=Math.atan2(p.x-player.x,player.z-p.z);
  },
  gegenueber:i=>near===villagers[i],
  stelleVorStation:()=>{const ziel=errands[stage].find(o=>!o.done).root.position;player.x=ziel.x+.6;player.z=ziel.z+.6},
  offeneStationen:()=>(errands[stage]||[]).filter(o=>!o.done).length,
  stationBereit:()=>!!(near&&near.action&&!near.done),
  benutze:()=>use(),
  ueberspringe:()=>{hush();endFilm(true)},
  gespraech:()=>({direct,zeile:activeLine}),
  auftraege:()=>({finale,aufgaben:D.tasks.slice(),personen:questPeople.slice(),
    kapitel:chapters.map(([erste,titel,lohn])=>({erste,titel,lohn})),
    stationen:Object.fromEntries(Object.entries(errands).map(([s,orte])=>[s,orte.map(o=>({name:o.name,aktion:o.action,x:o.root.position.x,z:o.root.position.z,done:!!o.done}))])),
    bewohner:villagers.length}),
  stationenSichtbar:()=>({minze:errands[4].map(o=>o.prop.visible),becher:errands[9].map(o=>o.prop.visible)}),
  orte:()=>landmarks.map(([name,,,x,z])=>({name,x,z,fest:intersects(x,z,.285)})),
  besuche:i=>visit(i),
  werkstuecke:()=>Object.keys(WERKSTUECKE).map(name=>({name,teile:(assets[name]||[]).length,
    karten:(assets[name]||[]).reduce((n,[,m])=>n+[m.map,m.normalMap,m.aoMap,m.roughnessMap].filter(Boolean).length,0)})),
  laufwasser:()=>{
    if(!laufwasser)return null;
    const {strahl,spiegel,mitte,wellen}=laufwasser,{x,y,z}=strahl.position;
    return {sceneTime,muendung:{x,y,z},auftreffpunkt:{x:mitte.x,y:spiegel.position.y,z:mitte.y},radius:wellen[0].x,staerke:wellen[0].y};
  },
  statistik:()=>!!dorfStatistik,
  foto:an=>photograph(an),
  licht:()=>({name:stimmungName,sonneFarbe:sun.color.getHex(),sonneStaerke:sun.intensity,sonne:sun.position.toArray().map((v,i)=>v-[sun.target.position.x,0,sun.target.position.z][i]),belichtung:renderer.toneMappingExposure,nebelDichte:scene.fog.density}),
  // Liest die gebaute Szene: Wie viele Laubkarten und Stämme es gibt und wie gut die Hochachse jeder Nah-Karte von der nächsten Kronenmitte nach außen zeigt.
  baeume:()=>{let nah=0,fern=0,amOchsen=0,staemme=0,summe=0;const m4=new T.Matrix4(),ort=V(0,0,0),hoch=V(0,0,0);
    scene.traverse(m=>{if(!m.isInstancedMesh)return;const n=m.instanceMatrix.count;
      if(m.geometry===assets.baum[0][0])staemme+=n;
      if(m.material!==leaf)return;
      if(!leaves.includes(m)){fern+=n;return}
      nah+=n;for(let i=0;i<n;i++){m.getMatrixAt(i,m4);ort.setFromMatrixPosition(m4);hoch.setFromMatrixColumn(m4,1).normalize();
        if(dist(ort.x-160.4,ort.z-57.5)<45)amOchsen++;
        let mitte=kronen[0];for(const k of kronen)if(k.distanceToSquared(ort)<mitte.distanceToSquared(ort))mitte=k;
        summe+=hoch.dot(ort.sub(mitte).normalize())}});
    return {nah,fern,amOchsen,staemme,kronen:kronen.length,auswaerts:nah?summe/nah:0}},
  setzeLicht:name=>setzeStimmung(name),
  standSchluessel:()=>STAND_SCHLUESSEL,
  standWelt:()=>standWelt,
  tonspuren:()=>Object.values(tracks)
};
