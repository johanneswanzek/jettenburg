'use strict';
// Spielzustand, Klang, Dialoge, Anzeige, Eingabe, Schleife, Aufbau der Welt, Sichern und Fortsetzen. Wichtige Namen: player, stage, use, line, stimmziel, hud, loop, sichern, setzeStand.
import './klang.js';
import {GRENZEN,verdeckt} from './kollision.js';
import {stimmungGenannt} from './lichtstimmung.js';
import {FESTE_STUNDE,UHR,fensterlicht,lichtZur,rueckeUhr} from './tageszeit.js';
import {festesWetter,wetterZur} from './wetter.js';
import {wetterwerte} from './luft.js';
import {$,H,T,V,animated,cam,clamp,cos,dist,file,flora,flush,frameAt,ground,himmelBereit,himmelslicht,intersects,jobs,ladeHimmel,loaded,market,mischeStimmung,mobile,onRoad,pi,rand,range,renderer,roads,scene,setzeKartenNaehe,setzeWelt,sin,sky,small,stelleSonne,sun,tickUniform,village} from './welt.js';
import {atmosphere,details,finishing,holeDaten,leuchteLaternen,objects} from './details.js';
import {duty,resident,villagers} from './leben.js';
import {paint} from './licht.js';
import {ritzFund} from './ritzbild.js';
import {landmarks,ritzTafel,streetscape} from './ort.js';
import {inHauswand,siedlung} from './siedlung.js';
import {alltag,auen,handwerk,plot,schwalben,schwalbenSchreck,setzeAlltag,waschtag,waterAt,wirtschaft} from './alltag.js';
import {anziehen} from './schritte.js';
import {ballAngebot,ballspielAus,belebeDorf,gaeste,grussAngebot,mehrLeben,passantenName} from './bewohner.js';
import {STUFEN,folgeErreicht,gespraechsSchritt} from './auftragsdaten.js';
import {chapter,errands,finale,interactSite,miniKarte,questGoal,questNotice,questObjects,questPeople,zeigeStation} from './auftrag.js';
import {begruenen} from './gruen.js';
import {wegweiser} from './wegweiser.js';
import {bereiteWege,trageLaib,wartezeit} from './tagwerk.js';
import {zeigeLaib} from './brotstand.js';
import {displayStage,endFilm,film,flatFov,fulfill,journal,laufWeite,questAt,setzeRegie,shoot,startFilm,still,walkStep} from './regie.js';
import {STAND_SCHLUESSEL,leseStand,packeStand} from './spielstand.js';
import {naehe,spaeter,starteNachladen} from './nachladen.js';
import {brichRedeAb,gansAngebot,gegenueber,haendlerstand,pruefeSperren,redeVor,redeWeiter,reihenRolle,reihenSatz,reihenStation,reihenZiel,reihenlauf,setzeReihen,sperreReihenOrte,sprecher,sprichReihe,stimmdatei,waehleTaste,zeilenFuer} from './reihenspiel.js';
import {NEBEN} from './reihen.js';
import {aufgabeVon,laufende,liesLauf} from './reihenlauf.js';
import {stelleDinge} from './dinge.js';
import {bewegeHaende,fundAnbieten,fundstellen,ladeAusruestung,ruheHaende} from './ausruestung.js';
import {oeffneTasche,setzeTasche,tasche,tempo} from './inventar.js';
import {baueHandlungen,bewegeHandlung,brichHandlungAb,handle,handlungLaeuft,klopfAngebot,waermeHandlungenVor,wurfAngebot} from './handlung.js';
import {blicktempo,druecke,gamepad,gehwunsch,greifeSteuerkreis,imGehfeld,joy,joystick,kameraRuhig,liesGamepad,loseSteuerkreis,pruefeVorgemerkt,vergissDruck,vibriere} from './eingabe.js';
import {GANG,beschleunige,federn,neueFeder,schrittlaenge,wippen,zieltempo} from './gang.js';
import {MUSIKSPUREN,dorfklang,klangAn,klangVorab,musikTakt,tracks} from './klang.js';
import {KLAENGE,RUFE,untergrund,wiesenpegel} from './klangplan.js';
import {zeigeMessung} from './messung.js';
const anfang={x:-36,z:-14,yaw:-.88,pitch:0},player={...anfang},keys={},vel=new T.Vector2(),pad=new T.Vector2();
let playing=false,started=false,t=0,sceneTime=0,stepClock=0,last=0,activeLine=-1,direct=false,until=0,near=null,stage=0,notice='',noticeEnd=0,ringAt=-1,ringCount=0,glockeNeu=false,nextTalk=0,tipEnd=0,silent=false;
// Solange der Spieler am Wirtstisch sitzt: weg von 0 (steht) bis 1 (sitzt), auf (steht gerade auf), gehoert (Bank hat geknarrt).
// impulsVerbraucht: Der Gehimpuls zum Aufstehen bewegt die Figur nicht. Erst nach dem Loslassen zählt der nächste.
let mausfund=false,sitz=null,bankToene=0,impulsVerbraucht=false;
// knapp: Die niedrigste Auflösung reicht nicht, cull() zeichnet dann auch weniger. Endet erst mit deutlichem Spielraum, damit nichts flackert.
let factor=1,knapp=false,fps=60,measure=0,frames=0,good=0,lastShadow=[999,999],suppressLock=false,lockRequested=false;
if(mobile)document.body.classList.add('finger');
const audio={};
function sound(n,loop=false){
 const el=new Audio(file(n+'.mp3'));el.preload='none';el.loop=loop;audio[n]=el;
 // Die langen Spuren stehen in der Schlange ganz hinten. Wer vorher startet, hört sie trotzdem: play() lädt von selbst.
 spaeter(()=>1e6,async()=>()=>{el.preload='auto'});return el
}
for(let n of ['Wiese','Wasser'])tracks[n]=sound(n,true);
let context,bus,samples={},cue=0,voiceNode=null,spatial=null,actorPan,voiceFilter,room,meter,jaw=0;
const pcm=new Float32Array(512),faders={},scenes={};
function anglePan(x,z){
 const dx=x-player.x,dz=z-player.z;
 return clamp((dx*cos(player.yaw)+dz*sin(player.yaw))/Math.max(dist(dx,dz),1.1),-.91,.91)
}
function smooth(p,v,s=.055){
 if(!p||Math.abs((p.goal??-1)-v)<.001)return;
 p.goal=v;p.setTargetAtTime(v,context.currentTime,s)
}
let ruf=null;
const stimmprobe=new Float32Array(512);
function stopRuf(){
 if(!ruf)return;
 const v=ruf;ruf=null;v.o.mund=0;
 if(notice===v.subtitle)tipEnd=t;
 if(v.node){
  v.gain.gain.cancelScheduledValues(context.currentTime);
  v.gain.gain.setTargetAtTime(0,context.currentTime,.017);
  v.node.stop(context.currentTime+.088)
 }
}
async function gruesse(o){
 if(!context||ruf||activeLine>=0||!playing||film||t<6||$('questScroll'))return;
 const id=o.ruf,v=ruf={o,id};
 const buf=await samples['ruf'+id];
 if(ruf!==v)return;
 if(activeLine>=0||!playing||dist(o.x-player.x,o.z-player.z)>4){ruf=null;return}
 v.subtitle=o.name+' · „'+RUFE[id]+'“';hint(v.subtitle,(buf?.duration||2.6)+.28);
 o.wieder=t+42;
 if(!buf){ruf=null;return}
 v.node=context.createBufferSource();v.node.buffer=buf;
 v.gain=context.createGain();v.gain.gain.value=0;
 v.pan=context.createStereoPanner?.();
 v.an=context.createAnalyser();v.an.fftSize=512;
 v.node.connect(v.an);v.an.connect(v.gain);
 if(v.pan){v.gain.connect(v.pan);v.pan.connect(bus)}else v.gain.connect(bus);
 v.node.onended=()=>{o.mund=0;if(ruf===v)ruf=null};v.node.start()
}
// Klang der laufenden Gesprächszeile: Pegel, Richtung und Grenzfrequenz. Hinter einer Hauswand klingt ein fremdes Zwiegespräch leise und dumpf.
function stimmziel(){
 const vol=$('voice').value/100;
 if(direct)return {pegel:vol,pan:0,frequenz:14700,gedaempft:false};
 const who=sprecher(D.lines[activeLine][0]),p=who.root.position,d=who.distance||0,gedaempft=verdeckt(player,p,inHauswand);
 return {pegel:vol*clamp(1.19-d/12,0,1)*(gedaempft?.45:1),pan:anglePan(p.x,p.z)*.84,frequenz:Math.min(gedaempft?1800:14900,clamp(14900-d*1060,2950,14900)),gedaempft}
}
function volume(){
 if(!context)return;
 const amb=$('ambient').value/100,vol=$('voice').value/100,mel=$('music').value/100;
 smooth(bus.gain,silent?0:1,.018);
 if(ruf?.node){
  const {o,gain,pan,an}=ruf,d=dist(o.x-player.x,o.z-player.z);
  smooth(gain.gain,vol*.94*clamp((8-d)/6.7,0,1),.027);
  smooth(pan?.pan,anglePan(o.x,o.z)*.81);
  an.getFloatTimeDomainData(stimmprobe);
  let p=0;for(let x of stimmprobe)p+=x*x;
  o.mund=.45*(o.mund||0)+.55*clamp(Math.sqrt(p/512)*6.8,0,1)
 }
 const speaking=activeLine>=0||!!ruf,source=waterAt(player.x,player.z),well=source[2];
 // waterAt nennt auch die beiden Brunnen. Bachmusik und Frösche gehören nur an den Hollbach.
 const bach=player.x<-80?well:Infinity;
 // Am Wirtstisch tritt die Musik zurück.
 musikTakt(mel*(sitz?.5:1)*(speaking?.406:.939),speaking?.084:.2,activeLine>=0||direct,bach);
 dorfklang(speaking?.55:1,bach);
 const {von,nach,anteil}=lichtZiel(),nacht=(von==='nacht'?1-anteil:0)+(nach==='nacht'?anteil:0);
 smooth(faders.Wiese.gain,amb*(speaking?.215:.412)*wiesenpegel(wetterwerte.z,nacht),.27);
 smooth(faders.Wasser.gain,amb*.43*clamp(1-well/13,0,1)**1.72,.126);
 smooth(scenes.Wasser?.pan,anglePan(source[0],source[1])*.77);
 if(spatial&&speaking){
  const {pegel,pan,frequenz}=stimmziel(),s=direct?.055:.12;
  smooth(spatial.gain,pegel,s);
  smooth(actorPan?.pan,pan);
  smooth(voiceFilter.frequency,frequenz,s)
 }
}
// Liefert einen Klang als Promise und lädt ihn beim ersten Aufruf. Ohne context bleibt der Zwischenspeicher leer, sonst stünde dort für immer null.
function hole(n){
 if(!context)return null;
 if(!samples[n]){
  const src=file(n+'.mp3');
  samples[n]=holeDaten(src).then(arr=>context.decodeAudioData(arr)).catch(()=>null)
 }
 return samples[n]
}
function ladeStimmenVor(zeilen){for(const i of zeilen)hole(stimmdatei(i))}
// Die Zeile, auf die der laufende Auftrag wartet.
function ladeAuftragsstimme(){const i=questPeople[stage];if(i!=null)ladeStimmenVor([gespraechsSchritt(stage,i).zeile])}
function unlock(){
 if(!context){
  // Ohne das schweigt das Spiel am iPhone, sobald der Stummschalter an ist.
  if(navigator.audioSession)navigator.audioSession.type='playback';
  context=new (window.AudioContext||window.webkitAudioContext)();
  const comp=context.createDynamicsCompressor();comp.threshold.value=-6;comp.ratio.value=5;comp.knee.value=6;
  bus=context.createGain();bus.connect(comp);comp.connect(context.destination);
  let ir=context.createBuffer(2,Math.floor(context.sampleRate*.414),context.sampleRate);
  for(let k=0;k<2;k++){
   let c=ir.getChannelData(k);
   for(let i=0;i<c.length;i++){
    let sec=i/context.sampleRate;
    if(sec>.028)c[i]=(Math.random()-.5)*Math.exp(-sec*15)
   }
   for(let sec of [.024,.038,.053,.077])c[Math.floor((sec+k*.0027)*context.sampleRate)]+=.94
  }
  room=context.createConvolver();room.buffer=ir;
  const wet=context.createGain();wet.gain.value=.164;room.connect(wet);wet.connect(bus);
  for(let [n,el] of Object.entries(tracks)){
   let src=context.createMediaElementSource(el),f=faders[n]=context.createGain();
   f.gain.value=0;src.connect(f);
   if(context.createStereoPanner&&n==='Wasser'){let p=scenes[n]=context.createStereoPanner();f.connect(p);p.connect(bus)}else f.connect(bus)
  }
  meter=context.createAnalyser();meter.fftSize=512;
  for(let n of [...Array.from({length:12},(_,i)=>'Schritt'+i),'Glocke','Holz',...RUFE.map((_,i)=>'ruf'+i),...klangVorab()])hole(n);
  ladeAuftragsstimme()
 }
 context.resume().catch(()=>{});volume();
 for(let [n,tr] of Object.entries(tracks))if(!MUSIKSPUREN.includes(n)||tr.dataset.stueck)tr.play().catch(()=>{});else{tr.play().catch(()=>{});tr.pause()}
}
// rein: unveränderte Tonhöhe, für Glocken und Vogelrufe. immer: spielt auch in der Pause, solange context noch läuft.
async function effect(n,g=.5,voice=false,pan=0,{rein=n==='Glocke',immer=false}={}){
 if(!context)return;let id=cue,buffer=await hole(n);if(!buffer||(!playing&&!voice&&!immer)||voice&&id!==cue)return;
 let node=context.createBufferSource(),gain=context.createGain();node.buffer=buffer;gain.gain.value=g;
 const p=context.createStereoPanner?.();
 if(p){p.pan.value=pan;gain.connect(p);p.connect(bus)}else gain.connect(bus);
 if(!voice&&(n==='Glocke'||n==='Holz'))(p||gain).connect(room);
 if(voice){
  voiceNode=node;spatial=gain;actorPan=p;
  voiceFilter=context.createBiquadFilter();voiceFilter.Q.value=-.8;
  // Eine neue Zeile beginnt gleich mit ihrem Klang, sonst wäre ihr Anfang hinter der Wand laut und klar.
  const z=stimmziel();gain.gain.value=z.pegel;voiceFilter.frequency.value=z.frequenz;if(p)p.pan.value=z.pan;
  node.connect(meter);node.connect(voiceFilter);voiceFilter.connect(gain);volume();
  until=t+buffer.duration+.127;
  node.onended=()=>{if(id===cue)until=Math.min(until,t+.116)};
 }else{
  node.connect(gain);node.playbackRate.value=rein?1:range(.93,1.055)
 }
 node.start()
}
// Lenes Webstuhl steht hinter der Hauswand und klingt deshalb gedämpft und immer vom selben Ort.
// Der eigene kleine Zufallsgenerator lässt die Folge von rand() unberührt.
let webstuhl=null,websaat=1520;
const webzufall=()=>((websaat=Math.imul(websaat,1664525)+1013904223>>>0)/4294967296);
function webklang(art,verzug=0){
 const x=-19.2,z=-31.6,laut=$('ambient').value*.0022*clamp(1-dist(player.x-x,player.z-z)/12,0,1)**1.4;
 if(!context||silent||!laut)return;
 if(!webstuhl){
  const wand=context.createBiquadFilter(),rauschen=context.createBuffer(1,Math.floor(context.sampleRate*.3),context.sampleRate),c=rauschen.getChannelData(0);
  wand.frequency.value=2600;wand.connect(bus);
  for(let k=0;k<c.length;k++)c[k]=2*webzufall()-1;
  webstuhl={wand,rauschen}
 }
 const ab=context.currentTime+verzug,hoehe=.96+.08*webzufall(),pegel=laut*(.85+.3*webzufall()),pan=context.createStereoPanner?.(),ziel=pan||webstuhl.wand;
 if(pan){pan.pan.value=anglePan(x,z);pan.connect(webstuhl.wand)}
 // Jede Quelle endet mit ihrer Hüllkurve, damit sich keine Knoten ansammeln. klang ist der Ausgang der Quelle, etwa hinter einem Filter.
 const spiele=(quelle,dauer,klang=quelle)=>{const h=context.createGain();klang.connect(h);h.connect(ziel);quelle.start(ab);quelle.stop(ab+dauer);return h.gain};
 const rausche=()=>{const q=context.createBufferSource();q.buffer=webstuhl.rauschen;q.playbackRate.value=hoehe;return q};
 const schwinge=(hz,g,dauer)=>{
  const o=context.createOscillator();o.frequency.value=hz*hoehe;
  const h=spiele(o,dauer);h.setValueAtTime(g,ab);h.exponentialRampToValueAtTime(g*.001,ab+dauer)
 };
 if(art==='faden'){
  const q=rausche(),band=context.createBiquadFilter();band.type='bandpass';band.frequency.value=1900*hoehe;q.connect(band);
  const h=spiele(q,.28,band);h.setValueAtTime(0,ab);h.linearRampToValueAtTime(pegel*.5,ab+.12);h.linearRampToValueAtTime(0,ab+.28)
 }else if(art==='klack'){
  schwinge(172,pegel*.6,.11);schwinge(318,pegel*.4,.11);
  const h=spiele(rausche(),.006);h.setValueAtTime(pegel*.5,ab);h.linearRampToValueAtTime(0,ab+.006)
 }else schwinge(910,pegel*.45,.035)
}
let roundSound=0;
function articulation(dt){
 let aim=0,lip=0;
 if(activeLine>=0&&voiceNode&&meter){
  meter.getFloatTimeDomainData(pcm);let power=0;
  // Estimate brightness from the short-time signal slope. Lip rounding is strongest for darker vowels.
  let diff=0,previous=pcm[0];
  for(let f of pcm){power+=f*f;diff+=(f-previous)**2;previous=f}
  const brightness=context.sampleRate*Math.sqrt(diff/(power+1e-8))/(2*pi);
  aim=clamp(2.07*Math.sqrt(Math.sqrt(power/pcm.length))-.111,0,.862);
  aim*=1-.38*clamp((brightness-2180)/1930,0,1);
  lip=clamp((1790-brightness)/1180,0,1)*aim
 }
 roundSound+=(lip-roundSound)*(1-Math.exp(-dt*21));
 jaw+=(aim-jaw)*(1-Math.exp(-dt*(aim>jaw?32:16)))
}
function footstep(){
 let left=Math.floor(stepClock)%2===0;
 const boden=untergrund(player.x,player.z,onRoad(player.x,player.z,0)),stone=boden==='stein';
 if(boden==='erde'){effect('K_Erde'+((left?3:0)+Math.floor(rand()*3)),$('ambient').value/100*KLAENGE.Erde.pegel,false,left?-.17:.17);return}
 let name='Schritt'+((stone?6:0)+(left?0:3)+Math.floor(rand()*3));
 effect(name,$('ambient').value*(stone?.00335:.00285),false,left?-.17:.17)
}

function schweig(){
 cue++;if(voiceNode){try{voiceNode.stop()}catch{}voiceNode=null}
 spatial=null;activeLine=-1;$('words').hidden=true
}
function hush(){
 if(direct){brichRedeAb();fulfill()}
 schweig();direct=false
}
function line(index,user=false){
 stopRuf();hush();sprich(index,user);
 if(user)startFilm(sprecher(D.lines[index][0]))
}
// Eine Zeile sprechen, ohne das laufende Gespräch zu beenden.
function sprich(index,user){
 activeLine=index;direct=user;until=t+D.durations[index]+.24;
 const [i,txt]=D.lines[index],v=sprecher(i);
 $('speaker').textContent=v.name+' · '+v.trade;$('sub').textContent=txt;$('words').hidden=false;$('tip').textContent='';
 effect(stimmdatei(index),1,true);volume()
}
function use(){
 if(playing&&redeVor())return;
 if(!playing||!near||direct||film)return;
 if(near.tue){const {tue}=near;near=null;tue();return}
 if(near.action){interactSite(near);near=null;return}
 if(sprichReihe(near))return;
 const {zeile:n,naechste:change}=gespraechsSchritt(stage,near.i);
 line(n,true);setzeRegie.afterLine(change);nextTalk=until+5.1
}
const inHoerweite=v=>Math.min(v.distance,villagers[v.i+1].distance)<=10;
// Sekunden seit Beginn der ersten Zeile eines Treffens. Agnes und Jakob warten beim ersten Mal, bis der Spieler angekommen ist.
const treffenSeit=v=>v.phase-32-(v.i===0&&v.round===0?5:0);
// Käme eine Stimme erst beim Sprechen, verlängerte sie ihre Zeile und die nächste fiele aus. Vor dem Treffen lädt deshalb die erste Zeile,
// mit seinem Beginn der Rest der Runde, auch wenn der Spieler die erste verpasst.
function ladeTreffenVor(){
 for(const v of villagers){
  if(v.i%2||v.phase<26||v.phase>=59||!inHoerweite(v))continue;
  const runde=D.talks[v.i>>1][v.round%2];
  ladeStimmenVor(treffenSeit(v)>=0?runde:runde.slice(0,1))
 }
}
function dialogue(){
 ladeTreffenVor();
 if(displayStage!==null&&!direct&&t>=questAt){questNotice(displayStage);setzeRegie.displayStage(null)}
 if(activeLine>=0&&(t>=until||!direct&&sprecher(D.lines[activeLine][0]).distance>14)){if(!redeWeiter())hush()}
 reihenRolle();
 if(ringCount&&t>=ringAt){effect('Glocke',$('ambient').value*.009*clamp(1.27-dist(player.x+3.7,player.z+6.6)/48,.14,1),false,anglePan(-3.7,-6.6)*.62);if(glockeNeu){glockeNeu=false;schwalbenSchreck()}ringAt=t+1.79;ringCount--}
 if(activeLine<0&&!ruf&&t>nextTalk&&!$('questScroll')&&!film){
  for(let v of villagers){
   if(v.i%2||!v.meeting||!inHoerweite(v))continue;
   let dt=treffenSeit(v);
   for(let id of D.talks[v.i>>1][v.round%2]){
    if(dt>=0&&dt<.4&&v.lastLine!==v.round+'-'+id){
     v.lastLine=v.round+'-'+id;line(id);nextTalk=until+.031;return
    }dt-=D.durations[id]+.459
   }
  }
 }
}
function target(){
 const reihe=reihenZiel();if(reihe)return reihe;
 if(stage===finale)return {root:{position:player}};
 if(!errands[stage])return villagers[questPeople[stage]];
 const distanceTo=o=>dist(o.root.position.x-player.x,o.root.position.z-player.z);
 return errands[stage].filter(o=>!o.done).reduce((a,b)=>distanceTo(a)<distanceTo(b)?a:b)
}
// Ob gerade kein Wegweiser gilt: alles aus der alten Kette erfüllt und kein Auftrag einer Reihe verfolgt.
function amZiel(){return stage===finale&&!reihenZiel()}
function direction(){
 let o=target(),x=o.root.position.x-player.x,z=o.root.position.z-player.z;
 return {angle:Math.atan2(x,-z)-player.yaw,d:dist(x,z)}
}
function waypoint(){
 let {x,z}=player;if(dist(x+41,z+21)<13)return 'Am Dorfbrunnen';if(dist(x-145,z-44)<17)return 'Zum Ochsen';if(waterAt(x,z)[2]<9&&x<-90)return 'Am Hollbach';if(dist(x+10,z+3)<15)return 'St. Ulrich';if(dist(x-20,z-25)<17)return 'Auf der Burg';
 let best=Infinity,area='Auf den Härten';
 for(let [n,w,p] of roads)if(n)for(let k=1;k<p.length;k++){
  let [u,v]=p[k-1],a=p[k][0]-u,b=p[k][1]-v,l=clamp(((x-u)*a+(z-v)*b)/(a*a+b*b||1),0,1),d=dist(x-u-l*a,z-v-l*b);
  if(d<best&&d<14){best=d;area=n}
 }return area
}
let hinweisText=null,nahVorher=false;
function hud(){
 const o=target(),{angle,d}=direction(),r=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/pi)%8+8)%8];
 if($('mission').dataset.stage!==String(stage)){
  $('mission').dataset.stage=stage;ladeAuftragsstimme();
 }
 const reihe=reihenlauf.verfolgt,kopf='✧  '+(reihe?NEBEN[reihe].titel:stage===finale?'Auftragsbuch':chapter(stage)[1])+' ';
 if($('log').firstChild.nodeValue!==kopf)$('log').firstChild.nodeValue=kopf;
 $('goal').textContent=reihe?aufgabeVon(reihenlauf,reihe).replace(/ · (?=\d)/,'\u00a0·\u00a0'):questGoal(stage);$('where').textContent=waypoint();$('pointer').textContent=amZiel()?'':r+'  '+o.name+'  ·  '+Math.round(d)+' m';
 const aimed=direct?'':passantenName();
 near=questObjects()||reihenStation()||[...villagers,...gaeste].filter(v=>v.distance<3.45&&Math.cos(Math.atan2(v.root.position.x-player.x,player.z-v.root.position.z)-player.yaw)>(aimed?.977:.26)).sort((a,b)=>{
  const score=v=>v.distance*.46-3.1*Math.cos(Math.atan2(v.root.position.x-player.x,player.z-v.root.position.z)-player.yaw)-(v===o&&!amZiel()?.43:0);
  return score(a)-score(b)
 })[0];
 // Wer den Ring der Gans genau ansieht, meint ihn, auch wenn Lene danebensteht.
 const ring=gansAngebot();
 if(ring?.blick>.97&&near&&!near.action&&Math.cos(Math.atan2(near.root.position.x-player.x,player.z-near.root.position.z)-player.yaw)<ring.blick)near=ring;
 if(sitz)near={action:'Aufstehen',tue:aufstehen};else if(!near)near=ring||platzAnbieten()||ritzungAnbieten()||fundAnbieten();
 // Der Ball am Fuß geht vor, wenn niemand sonst gemeint ist: Das Auftragsziel weicht ihm nur am Rand des Blicks, Stationen und Sitzplatz nie.
 if(!near?.action&&(near!==o||cos(angle)<cos(25*pi/180)))near=ballAngebot()||near;
 // Klopfen, grüßen und werfen gehen immer, deshalb stehen sie hinter allem anderen zurück.
 near||=klopfAngebot()||grussAngebot()||wurfAngebot();
 if(near&&!near.action)ladeStimmenVor(zeilenFuer(near.i));
 // Solange die Hand arbeitet, verdeckt der nächste Hinweis sie nicht. Taste und Gamepad gehen trotzdem. Am Handy ist der Hinweis der einzige Weg und kommt gleich nach dem Griff.
 $('use').hidden=!near||direct||handlungLaeuft(mobile);$('nameTag').textContent=near&&!near.gruss||direct?'':aimed;
 if(near){
  const taste=gamepad.aktiv?'A':mobile?'':'E',tat=near.action||near.name+(mobile?'':' ansprechen');
  if(hinweisText!==taste+tat){
   hinweisText=taste+tat;
   const [k,i,s]=$('use').children;k.textContent=taste;i.textContent=taste&&'   ·   ';s.textContent=tat
  }
 }
 // Etwas Brauchbares kommt in Reichweite: Der Zielpunkt wird zum Ring.
 const nah=!!near&&!direct;
 if(nah!==nahVorher){nahVorher=nah;$('reticle').classList.toggle('nah',nah);if(nah&&!near.gruss)klangAn('Nahe')}
 $('tip').textContent=activeLine<0&&t<tipEnd?notice:''
}
function hint(text,sec=4){notice=text;tipEnd=t+sec}
$('tagebuch').oncancel=e=>{e.preventDefault();closeDialog($('tagebuch'))};
$('atlas').oncancel=e=>{e.preventDefault();closeDialog($('atlas'))};
let cleanView=false;
function photograph(on){
 cleanView=on;document.body.classList.toggle('photo',on);
 if(on&&$('atlas').open)closeDialog($('atlas'))
}
$('photo').onclick=()=>photograph(true);
$('game').addEventListener('pointerup',e=>{if(cleanView&&mobile&&e.pointerType==='touch'&&Math.hypot(e.clientX-shotX,e.clientY-shotY)<8)photograph(false)});
let shotX=0,shotY=0;
$('game').addEventListener('pointerdown',e=>{shotX=e.clientX;shotY=e.clientY});
function visit(i){
 const [name,,,x,z,tx,tz,ty]=landmarks[i];stopRuf();hush();clearInput();sitz=null;brichHandlungAb();ballspielAus();
 Object.assign(player,{x,z,yaw:Math.atan2(tx-x,z-tz),pitch:Math.atan2(ty+H(tx,tz)-H(x,z)-1.65,dist(tx-x,tz-z))});
 for(let v of [...villagers,...gaeste])v.distance=dist(player.x-v.root.position.x,player.z-v.root.position.z);
 lightAt(x,z);hint(name,3);closeDialog($('atlas'))
}
landmarks.forEach(([name],i)=>{let b=document.createElement('button');b.textContent=name;b.onclick=()=>visit(i);$('visits').append(b)});
function lightAt(x,z){
 sun.target.position.set(x,0,z);sun.target.updateMatrixWorld();stelleSonne();lastShadow=[x,z]
}
function resize(){
 let quality=$('quality').value;
 let max=quality==="high";let base=Math.min(max?Math.max(devicePixelRatio,small?1.45:1.21):devicePixelRatio,small?1.85:1.68,Math.sqrt((small?(max?2300000:1520000):(max?5900000:3100000))/(innerWidth*innerHeight)));
 let r=base*(quality==='high'?1:quality==='low'?.62:factor);
 cam.aspect=innerWidth/innerHeight;cam.fov=flatFov();cam.updateProjectionMatrix();renderer.setPixelRatio(r);renderer.setSize(innerWidth,innerHeight,false);
 $('info').textContent=Math.round(fps)+' Bilder/s  ·  '+renderer.domElement.width+' × '+renderer.domElement.height+' Pixel';
}
function adapt(dt){
 if(dt>1)return;measure+=Math.min(.3,dt);frames++;
 if(measure<1.25)return;
 fps=frames/measure;let before=factor;
 if(fps<(small?28:41)){if(factor<=.46)knapp=true;factor=Math.max(.46,factor*.85);good=0}
 else if(fps>(small?45:56)){if(++good>=2){factor=Math.min(1,factor+.055);good=0}}
 else good=0;
 if(factor>.75)knapp=false;
 if($('quality').value==='auto'&&Math.abs(factor-before)>.001)resize();
 frames=0;measure=0
}
function home(){
 let portrait=innerWidth/innerHeight<.81;
 cam.position.set(portrait?-48:-53,portrait?2.45:2.24,portrait?-7.7:-10.93);
 cam.lookAt(-12,portrait?3.7:5,portrait?-3.8:-15);sky.position.copy(cam.position);lightAt(-33,-9)
}
// Der Platz am ersten Tisch vor dem Ochsen. Die Spielfigur bleibt am Zugang vor der Bank stehen, nur die Kamera setzt sich.
const tisch={x:146.09,z:53.01},bank=frameAt(tisch.x,0,tisch.z,.56);
const bankZugang=V(.92,0,-1.62).applyMatrix4(bank),sitzAuge=V(.92,0,-.88).applyMatrix4(bank).setY(H(tisch.x,tisch.z)+1.2);
const sanft=q=>{q=clamp(q,0,1);return q*q*(3-2*q)};
function platzAnbieten(){
 if(!folgeErreicht(stage,'wirtstisch')||direct||film||cleanView||dist(player.x-bankZugang.x,player.z-bankZugang.z)>1.1)return null;
 if(Math.cos(Math.atan2(tisch.x-player.x,player.z-tisch.z)-player.yaw)<=.3)return null;
 return {action:'Platz nehmen',tue:hinsetzen}
}
// Kamera im Raum der Wappentafel am Rathaus: x längs der Tafel, z von ihr weg.
function vorDerRitzung(){
 const p=cam.position.clone().applyMatrix4(ritzTafel.clone().invert()),zurTafel=V(0,0,0).applyMatrix4(ritzTafel).sub(cam.position).normalize();
 return !direct&&!film&&!cleanView&&!sitz&&ritzFund(p.x,p.z,zurTafel.dot(cam.getWorldDirection(V())),mausfund)
}
function ritzungAnbieten(){return vorDerRitzung()?{action:'Ritzung abzeichnen',tue:zeichneFund}:null}
function zeichneFund(){
 if(!vorDerRitzung())return;
 mausfund=true;handle('zeichnen',{ding:'kohle'});sichern();hint('Eine Zeichnung im Auftragsbuch',3)
}
// Wer im Gehen Platz nimmt, steht nicht gleich wieder auf: Der Stick des Gamepads zählt erst nach dem Loslassen.
function hinsetzen(){clearInput();impulsVerbraucht=true;handle('abstuetzen');sitz={weg:0,auf:false,gehoert:false}}
function aufstehen(){if(sitz&&!sitz.auf){sitz.auf=true;handle('abstuetzen')}}
function sitzen(dt){
 sitz.weg=clamp(sitz.weg+(still.matches?1:dt/(sitz.auf?.3:.45))*(sitz.auf?-1:1),0,1);
 if(sitz.weg===1&&!sitz.gehoert){sitz.gehoert=true;bankToene++;stosseKopf(-.12,-.05);vibriere(14);effect('Holz',$('ambient').value*.003);wirdAbend()}
 if(sitz.auf&&sitz.weg===0)sitz=null
}
// Nach dem letzten Auftrag wird es Abend, wenn auch in den Questreihen keiner mehr läuft und sobald der Platz am Wirtstisch eingenommen ist: kurz dunkel, dann steht die Sonne tief.
// Ist es ohnehin schon Abend oder Nacht, bleibt es dabei. Bei fester Lichtwahl springt nur die Uhr. q ist die Dunkelheit des Bildes, geduld die Wartezeit auf das Himmelsbild.
function wirdAbend(){
 if(stage!==finale||feierabend||laufende(reihenlauf).length)return;
 feierabend=true;
 if(uhr.stunde<=UHR.nachtBis||uhr.stunde>=ABENDSTUNDE)return;
 if(lichtWahl()!=='geschichte'){uhr.stunde=ABENDSTUNDE;return}
 ladeHimmel('abend');
 blende={q:0,auf:false,geduld:4}
}
function blendet(dt){
 if(!blende)return;
 if(!blende.auf){
  blende.q=Math.min(1,blende.q+dt/1.3);
  if(blende.q===1){uhr.stunde=ABENDSTUNDE;stelleLicht();blende.auf=true;hint('Es wird Abend im Dorf',5)}
 }else if(himmelBereit()||(blende.geduld-=dt)<0)blende.q=Math.max(0,blende.q-dt/2.4);
 $('abenddunkel').style.opacity=blende.q;
 if(blende.auf&&blende.q===0)blende=null
}
// Kamera beim Gehen: geglättete Bodenhöhe, Federn für Stöße und Neigung. gestossen sperrt den nächsten Anstoß für einen Augenblick.
const gangbild={boden:null,hoch:neueFeder(),nicken:neueFeder(),rollen:neueFeder(),gestossen:0,schwung:0};
function stosseKopf(hoch,nicken){if(!kameraRuhig()){gangbild.hoch.v+=hoch*3;gangbild.nicken.v+=nicken*3}}
function move(dt){
 const s=sin(player.yaw),c=cos(player.yaw),g=gangbild;
 let {quer,vor,lauf}=gehwunsch();
 const impuls=Math.hypot(quer,vor)>.3;
 if(!impuls)impulsVerbraucht=false;else if(sitz&&!impulsVerbraucht){impulsVerbraucht=true;aufstehen()}
 if(impulsVerbraucht)quer=vor=0;
 if(sitz){
  sitzen(dt)
 }else{
  const ziel=zieltempo(quer,vor,lauf),mal=tempo(),vorher=vel.length();
  const goal={x:(c*ziel.quer+s*ziel.vor)*mal,y:(s*ziel.quer-c*ziel.vor)*mal};
  if(film)vel.set(0,0);else{const v=beschleunige({x:vel.x,y:vel.y},goal,dt);vel.set(v.x,v.y)}
  // Wer aus dem Stand losgeht, hört den ersten Schritt sofort.
  if(vorher<.15&&ziel.tempo>.3&&dt)stepClock=Math.floor(stepClock)+.7;
  const wunsch=vel.length(),oldX=player.x,oldZ=player.z,wx=vel.x*dt/3,wz=vel.y*dt/3;
  for(let i=0;i<3;i++)walkStep(wx,wz);
  if(player.x<-223||player.x>227||player.z<-183||player.z>346)hint('Hier endet der Rundgang. Öffne die Karte für den Rückweg.',2);
  const moved=dist(oldX-player.x,oldZ-player.z),old=stepClock;
  if(dt&&wunsch>.01){
   // Das Tempo ist das wirklich gegangene: An einer Wand läuft niemand auf der Stelle weiter.
   const echt=moved/dt;
   if(echt<wunsch*.98)vel.set((player.x-oldX)/dt,(player.z-oldZ)/dt);
   if(wunsch>3&&echt<wunsch*.4&&g.gestossen<=0){
    g.gestossen=.7;klangAn('Anstoss');vibriere(24);stosseKopf(-.12,-.22)
   }
   // Aus vollem Lauf angehalten: Die Sohlen scharren, der Kopf nickt nach.
   if(g.schwung>3.6&&!ziel.tempo&&g.gestossen<=0){g.gestossen=.7;klangAn('Scharren');stosseKopf(-.07,-.12)}
  }
  g.gestossen-=dt;g.schwung=ziel.tempo?vel.length():0;
  stepClock+=moved/schrittlaenge(vel.length());
  if(Math.floor(stepClock)>Math.floor(old))footstep()
 }
 const v=vel.length(),ruhig=kameraRuhig(),boden=H(player.x,player.z);
 // Bodenwellen federn die Knie ab. Nach einem Sprung über die Karte gilt die neue Höhe sofort.
 g.boden=g.boden===null||!dt||ruhig||Math.abs(boden-g.boden)>.5?boden:g.boden+(boden-g.boden)*(1-Math.exp(-dt*13));
 const w=ruhig?{hoch:0,quer:0,rollen:0,nicken:0}:wippen(stepClock,v);
 if(ruhig)for(const f of [g.hoch,g.nicken,g.rollen])f.x=f.v=0;
 else if(dt){
  federn(g.hoch,dt);federn(g.nicken,dt);
  // In die Kurve und zur Seite legt sich der Blick ganz leicht.
  federn(g.rollen,dt,9,.9,-.0042*(vel.x*c+vel.y*s))
 }
 const weit=ruhig||sitz?0:4.5*clamp((v-GANG.gehen)/(GANG.laufen-GANG.gehen),0,1),alt=laufWeite;
 const neu=ruhig?0:alt+(weit-alt)*(1-Math.exp(-dt*5));setzeRegie.laufWeite(neu<.02?0:neu);
 if(laufWeite!==alt&&!film){cam.fov=flatFov();cam.updateProjectionMatrix()}
 cam.position.set(player.x+w.quer*c,g.boden+1.653+w.hoch+g.hoch.x,player.z+w.quer*s);
 cam.rotation.set(player.pitch+w.nicken+g.nicken.x,-player.yaw,w.rollen+g.rollen.x,'YXZ');
 if(sitz){
  // Erst über die Bank, dann absenken.
  const quer=sanft(sitz.weg*1.6),{x,y,z}=cam.position;
  cam.position.set(T.MathUtils.lerp(x,sitzAuge.x,quer),T.MathUtils.lerp(y,sitzAuge.y,sanft((sitz.weg-.35)/.65)),T.MathUtils.lerp(z,sitzAuge.z,quer))
 }
 sky.position.copy(cam.position);
 if(dist(lastShadow[0]-player.x,lastShadow[1]-player.z)>8)lightAt(player.x,player.z)
}
function play(){
 started=playing=true;$('hud').hidden=false;$('menu').hidden=true;
 unlock();suppressLock=false;ladeAusruestung();
 if(!mobile&&renderer.domElement.requestPointerLock&&!document.pointerLockElement){
  lockRequested=true;
  try{const req=renderer.domElement.requestPointerLock();req?.catch(()=>{lockRequested=false})}catch{lockRequested=false}
 }
 move(0);hud()
}
function clearInput(){vel.set(0,0);loseSteuerkreis();gamepad.gehen={x:0,y:0};vergissDruck();for(let k in keys)keys[k]=false}
// klang: Ein kurzer Klang darf noch ausklingen, bevor der Ton anhält.
function pause({klang}={}){
 if(!playing)return;photograph(false);playing=false;clearInput();brichHandlungAb();ruheHaende();suppressLock=true;
 if(document.pointerLockElement)document.exitPointerLock();
 for(let tr of Object.values(tracks))tr.pause();
 // Spricht gerade jemand, hält der Ton sofort an, sonst liefe die Zeile weiter.
 if(klang&&context&&activeLine<0&&!ruf){klangAn(klang,{immer:true});setTimeout(()=>{if(!playing)context.suspend()},900)}
 else context?.suspend();
 $('hud').hidden=true;$('menu').hidden=false;$('label').textContent='Weitergehen';$('fresh').hidden=false;zeigeKapitel();
 // Without a change of its own the game does not write and hence does not look. The menu tells of a newer record all the same.
 sichern();liesStand()
}
function openDialog(id){
 let d=$(id);if(d.open)return;
 if(id==='atlas'||id==='tagebuch'||id==='tasche'){if(direct)return;pause({klang:id==='atlas'?'Karte':'Blatt'});$('menu').hidden=true;if(id==='atlas')plot()}
 resize();d.showModal()
}
function closeDialog(d){d.close();if(d.id==='atlas'||d.id==='tagebuch'||d.id==='tasche'){play();klangAn('Blatt')}}
const tipps=()=>hint(mobile?'Links gehen · rechts umsehen':'W A S D  gehen   ·   Maus  umsehen   ·   M  Karte   ·   Esc  Pause',6);
$('start').onclick=()=>{
 const first=!started;
 // The title may have waited while another tab played on. Enter the village where that one left off.
 if(first&&standVeraltet()){ladeStand();resize()}
 if(first){liesStand();if(fremderStand)return frageNeustart()}
 if(first)tipps();
 // A resumed village announces nothing anew. The mission line already names the goal.
 play();if(first){if(!fortgesetzt)questNotice(0);nextTalk=t+4.5}
};
$('use').onclick=druecke;$('stop').onclick=pause;$('map').onclick=()=>openDialog('atlas');
$('help').onclick=()=>openDialog('settings');$('source').onclick=()=>openDialog('book');
for(let b of document.querySelectorAll('.close'))b.onclick=()=>closeDialog(b.parentElement);
$('mute').onclick=()=>{silent=!silent;$('mute').classList.toggle('silent',silent);volume();sichern()};
$('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{})};
if(!document.fullscreenEnabled)$('full').hidden=true;
for(let id of ['music','voice','ambient'])$(id).oninput=volume;
// Die neue Auflösung leert die Zeichenfläche. In der Pause malt sonst niemand mehr.
$('quality').onchange=()=>{resize();maleStandbild()};$('stueck').onchange=volume;
$('licht').onchange=()=>{
 // Wer mitten im Übergang zum Abend selbst wählt, beendet ihn.
 blende=null;$('abenddunkel').style.opacity=0;
 lichtAusAdresse=lichtFest=null;stelleLicht();
 maleStandbild()
};
$('wetter').onchange=()=>{wetterFest=null;stelleLicht();maleStandbild()};
// In der Pause steht das letzte Bild: einmal neu malen, samt Schatten in der sparsamen Fassung.
// Das Himmelsbild der anderen Stimmung lädt erst beim Wechsel und kommt deshalb später.
function maleStandbild(){if(started&&!playing){sun.shadow.needsUpdate=true;paint()}}
setzeWelt.himmelGeladen(maleStandbild);
$('settings').addEventListener('change',()=>sichern());
window.addEventListener('keydown',e=>{
 if(e.repeat)return;
 if(document.querySelector('dialog[open]')){if(e.code==='KeyM'&&$('atlas').open)closeDialog($('atlas'));if(e.code==='KeyJ'&&$('tagebuch').open)closeDialog($('tagebuch'));if(e.code==='KeyI'&&$('tasche').open)closeDialog($('tasche'));return}
 if(!playing){
  // Without preventDefault the same key press would also hit the button that a dialog opened by it has just focused.
  if(e.code==='Enter'&&document.activeElement===document.body){e.preventDefault();$('start').click()}
  return
 }
 if(waehleTaste(e))return;
 keys[e.code]=true;gamepad.aktiv=false;
 if(e.code==='KeyF')photograph(!cleanView);
 if(e.code==='KeyE')druecke();
 if(e.code==='KeyM')openDialog('atlas');if(e.code==='KeyJ'&&!direct)journal();if(e.code==='KeyI')oeffneTasche();
 if(e.code==='Escape'||e.code==='KeyP')pause();
 if(e.code==='KeyQ')$('mute').click()
});
window.addEventListener('keyup',e=>keys[e.code]=false);
document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement)lockRequested=false;else if(!suppressLock&&!lockRequested)pause()});
// Zurück im Tab oder nach dem Speichern in einem anderen: Das schon offene Pausenmenü erfährt sofort von einem neueren Stand.
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(!playing)liesStand()});
window.addEventListener('storage',()=>{if(!playing)liesStand()});
window.addEventListener('blur',clearInput);
function turn(x,y,k){if(direct||film)return;k*=blicktempo();player.yaw+=x*k;player.pitch=clamp(player.pitch-y*k,-1.34,1.33)}
document.addEventListener('mousemove',e=>{if(playing&&document.pointerLockElement)turn(e.movementX,e.movementY,.00225)});
let drag=null,px=0,py=0;
$('pad').onpointerdown=e=>greifeSteuerkreis(e,$('pad'),false);
$('game').onpointerdown=e=>{if(imGehfeld(e)){greifeSteuerkreis(e,$('game'),true);return}if(playing&&!document.pointerLockElement){drag=e.pointerId;px=e.clientX;py=e.clientY;$('game').setPointerCapture(drag)}};
window.addEventListener('pointermove',e=>{
 if(e.pointerId===joystick)joy(e);
 if(e.pointerId===drag&&playing&&!document.pointerLockElement){turn(e.clientX-px,e.clientY-py,mobile?.0051:.0034);px=e.clientX;py=e.clientY}
});
function release(e){
 if(e.pointerId===joystick)loseSteuerkreis();
 if(e.pointerId===drag)drag=null
}
for(let evt of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(evt,release);
// In der Pause ruht die Schleife. Ohne ein eigenes Bild bliebe die Zeichenfläche nach dem Drehen des Handys schwarz.
window.addEventListener('resize',()=>{resize();if(!started)home();else if(!playing){trageLaib(0);paint()}});
function loop(now){
 const raw=last?(now-last)*.001:.016,dt=Math.min(.072,raw);last=now;
 liesGamepad(dt);
 if(!started||playing){
  sceneTime+=dt;tickUniform.value=sceneTime;
  if(playing)t+=dt;if(sceneTime>1)adapt(raw)
  if(gegenueber()>=0&&gegenueber()<6)wartezeit[gegenueber()>>1]+=dt;
  articulation(dt);for(let o of villagers)duty(o,started?t:sceneTime,dt);belebeDorf(sceneTime,dt);
  for(let fn of animated)fn(sceneTime);
  if(playing){move(dt);tagesgang(dt);blendet(dt);dialogue();shoot();bewegeHaende(dt);bewegeHandlung(dt);hud();trageLaib(dt);pruefeVorgemerkt();miniKarte();volume();if(t>=merkenAb)sichern()}
  else if(!started){waermeHandlungenVor();cam.rotation.y+=sin(sceneTime*.43)*dt*.004}
  paint();zeigeMessung(raw,{renderer,factor,knapp,small})
 }
 if(loaded>=jobs.length&&$('start').disabled){himmelslicht();setzeKartenNaehe(naehe(scene,player.x,player.z));$('start').disabled=false;performance.mark('startknopf');starteNachladen();$('label').textContent=fortgesetzt?'Weitergehen':'Dorf betreten';$('load').hidden=true}
 requestAnimationFrame(loop)
}
objects();village();market();streetscape();siedlung();alltag();wirtschaft();wegweiser();waschtag();handwerk();schwalben();ground();flora();auen();begruenen();details();haendlerstand();finishing();atmosphere();fundstellen();stelleDinge();flush();sperreReihenOrte();D.people.forEach(resident);bereiteWege();villagers.forEach((v,i)=>anziehen(v,i,[1,2,4].includes(i),false));mehrLeben();baueHandlungen();
// Saved game. Read once after the world stands, written on stage changes, on pause and at calm intervals.
// Without localStorage (private window, policy) `speicher` stays empty and the game runs as before.
const standWelt={finale,stationen:Object.fromEntries(Object.entries(errands).map(([s,sites])=>[s,sites.length])),grenzen:GRENZEN,wahl:{stueck:[...$('stueck').options].map(o=>o.value),quality:[...$('quality').options].map(o=>o.value),licht:[...$('licht').options].map(o=>o.value),wetter:[...$('wetter').options].map(o=>o.value),bewegung:['an','aus'],vibration:['an','aus']}};
// `gemerkt` is the record as this tab last read or wrote it. `fremderStand`: it belongs to a newer version of the game
// and stays untouched until the player deliberately starts over. `gewarnt`: the very text the open question warned about.
// Nennt die Adresse eine Stimmung, gilt sie, bis der Spieler selbst wählt. Gespeichert bleibt bis dahin seine eigene Wahl.
// feierabend: Die Geschichte ist am Abend angekommen. blende: der laufende Übergang dorthin.
// uhr: Tag und Stunde im Dorf. uhrHaelt, lichtFest und wetterFest setzt nur die Testschnittstelle.
const ABENDSTUNDE=18.5;
let uhr={tag:1,stunde:UHR.start},uhrHaelt=false,lichtFest=null,wetterFest=null,tagesTakt=0;
let feierabend=false,blende=null,lichtAusAdresse=stimmungGenannt(location.search),lichtGespeichert;
let speicher=null,gemerkt=null,merkenAb=0,fortgesetzt=false,fremderStand=false,gewarnt=null;
try{speicher=window.localStorage}catch{}
// `ersetzbar` is the one text of a newer version that the player has just agreed to give up. Only neuBeginnen passes it.
function sichern(ersetzbar=null){
 merkenAb=t+12;
 if(!speicher)return;
 const einstellungen={silent};
 for(const id of ['music','voice','ambient','umsehen'])einstellungen[id]=+$(id).value;
 for(const id in standWelt.wahl)einstellungen[id]=$(id).value;
 if(lichtAusAdresse)einstellungen.licht=lichtGespeichert;
 // Progress is only worth a record once the village was entered. Sound settings count from the title screen on.
 const text=packeStand({fortschritt:started||fortgesetzt?{stage,done:(errands[stage]||[]).map(o=>o.done),player,mausfund,abend:feierabend,uhr,reihen:reihenSatz(),tasche}:null,einstellungen});
 if(text===gemerkt&&ersetzbar===null)return;
 // Another tab may have written at any time. Without a look at what is there now, nothing gets written.
 const vorhanden=liesStand();
 if(vorhanden===undefined)return;
 // A tab that only shows the title must not overwrite what another tab has played since.
 if(!started&&vorhanden!==gemerkt)return;
 if(fremderStand&&vorhanden!==ersetzbar){
  // This state gave way for good. Should a known record return, only what is played from here on may replace it.
  if(started)gemerkt=text;
  return
 }
 try{speicher.setItem(STAND_SCHLUESSEL,text);gemerkt=text;meldeFremd(false)}catch{}
}
// Looks at the record without taking anything over from it. `undefined` means it cannot be read, and what was known of it still holds.
function liesStand(){
 let text;
 try{text=speicher.getItem(STAND_SCHLUESSEL)}catch{return}
 meldeFremd(leseStand(text,standWelt).fremd);
 return text
}
function meldeFremd(fremd){fremderStand=fremd;$('fremdHinweis').hidden=!fremd;$('nichtGespeichert').hidden=!fremd||!started}
// Puts the game into a saved progress, or back to the very beginning without one.
function setzeStand(f){
 brichHandlungAb();sitz=null;ballspielAus(true);setzeAlltag.schwalbenBeginn(null);glockeNeu=false;
 stage=f?f.stage:0;feierabend=stage===finale&&(f.abend===true||!laufende(liesLauf(f.reihen)).length);blende=null;$('abenddunkel').style.opacity=0;lichtFest=null;uhr=f?.uhr?{...f.uhr}:{tag:1,stunde:feierabend?ABENDSTUNDE:UHR.start};stelleLicht();mausfund=f?.mausfund===true;
 for(const [s,sites] of Object.entries(errands))sites.forEach((site,k)=>{
  site.done=+s<stage||+s===stage&&!!f?.done[k];zeigeStation(site,+s)
 });
 zeigeLaib(stage,STUFEN);setzeTasche(f);setzeReihen(f?.reihen);
 // A spot that has since been built over would hold the player captive.
 const p=f?.player;if(p)pruefeSperren(p,true);
 Object.assign(player,p&&!intersects(p.x,p.z,.285)?p:anfang);
 zeigeKapitel()
}
// Title screen and pause menu name the chapter at hand. The text node sits between the two ornamental lines.
function zeigeKapitel(){document.querySelector('.chapter').childNodes[1].nodeValue=stage===finale?D.tasks[finale]:chapter(stage)[1]}
// Offered in the pause menu and, with a saved game, on the title screen before the village was entered.
function neuBeginnen(){
 const first=!started,vorhanden=liesStand();
 // Agreed was to give up the record named in the question. If a newer one turned up or changed since, ask again before anything is reset.
 if(vorhanden!==undefined&&vorhanden!==gewarnt&&(fremderStand||gewarnt!==null)){
  gewarnt=fremderStand?vorhanden:null;$('nochmals').hidden=false;$('neustart').querySelector('.close').focus();return
 }
 setzeRegie.afterLine(null);stopRuf();hush();endFilm(true);
 setzeRegie.displayStage(null);ringCount=0;near=null;tipEnd=0;fortgesetzt=false;
 setzeStand(null);$('neustart').close();
 if(first)tipps();
 play();questNotice(0);nextTalk=t+4.5;sichern(gewarnt);gewarnt=null
}
function frageNeustart(){
 // Another tab may have saved since. The question has to name what is really at stake.
 if(!started&&standVeraltet()){ladeStand();resize()}
 const vorhanden=liesStand();gewarnt=fremderStand&&vorhanden||null;$('nochmals').hidden=true;
 openDialog('neustart')
}
$('fresh').onclick=frageNeustart;
// Der zweite Klick eines Doppelklicks bestätigt nichts, was noch niemand gelesen haben kann.
$('reset').onclick=e=>{if(e.detail<2)neuBeginnen()};
window.addEventListener('pagehide',()=>sichern());
function standVeraltet(){try{return !!speicher&&speicher.getItem(STAND_SCHLUESSEL)!==gemerkt}catch{return false}}
// Der Name einer fest gewählten Lichtstimmung oder „geschichte“: Dann vergeht der Tag nach der Uhr.
function lichtWahl(){return lichtFest??$('licht').value}
function lichtZiel(){const wahl=lichtWahl();return wahl==='geschichte'?lichtZur(uhr.stunde):{von:wahl,nach:wahl,anteil:0}}
function wetterZiel(){const wahl=wetterFest??$('wetter').value;return wahl==='wechselhaft'?wetterZur(uhr.tag,uhr.stunde):festesWetter(wahl)}
// Überträgt Uhr, Wahl und Wetter auf Licht, Himmel und Fenster. Ohne dt gilt alles sofort, sonst gehen Himmel und Umgebungskarte weich mit.
function stelleLicht(dt){
 const {von,nach,anteil}=lichtZiel(),folgt=lichtWahl()==='geschichte';
 mischeStimmung(von,nach,anteil,wetterZiel(),dt);wetterwerte.y=fensterlicht(folgt?uhr.stunde:FESTE_STUNDE[von]);leuchteLaternen(wetterwerte.y);
 // Eine Stunde vor dem Übergang lädt schon das nächste Himmelsbild.
 if(folgt)ladeHimmel(lichtZur((uhr.stunde+1)%24).nach)
}
const uhrLaeuft=()=>playing&&!uhrHaelt&&!direct&&!film&&lichtWahl()==='geschichte';
// Der Tag vergeht. Das Licht folgt viermal je Sekunde.
function tagesgang(dt){
 if(!playing)return;
 if(uhrLaeuft())uhr=rueckeUhr(uhr,dt);
 if((tagesTakt+=dt)>=.25){stelleLicht(tagesTakt);tagesTakt=0}
}
function ladeStand(){
 try{gemerkt=speicher?.getItem(STAND_SCHLUESSEL)??null}catch{}
 const {fortschritt,einstellungen,fremd}=leseStand(gemerkt,standWelt);
 meldeFremd(fremd);
 if('silent' in einstellungen){silent=einstellungen.silent;$('mute').classList.toggle('silent',silent)}
 for(const id of ['music','voice','ambient','umsehen','stueck','quality','licht','wetter','bewegung','vibration'])if(id in einstellungen)$(id).value=einstellungen[id];
 lichtGespeichert=einstellungen.licht;
 if(lichtAusAdresse)$('licht').value=lichtAusAdresse;
 fortgesetzt=!!fortschritt;setzeStand(fortschritt);$('fresh').hidden=!fortgesetzt&&!fremd;
 if(!$('start').disabled)$('label').textContent=fortgesetzt?'Weitergehen':'Dorf betreten'
}
ladeStand();
resize();home();himmelslicht();requestAnimationFrame(loop);
// Andere Module ändern diese Werte nur hierüber, eine importierte Bindung lässt sich nicht beschreiben.
const setzeSpiel={glockeNeu:w=>glockeNeu=w,nextTalk:w=>nextTalk=w,ringAt:w=>ringAt=w,ringCount:w=>ringCount=w,sceneTime:w=>sceneTime=w,sitz:w=>sitz=w,stage:w=>stage=w,t:w=>t=w,tipEnd:w=>tipEnd=w,
 uhr:(w,haelt)=>{uhr=w;uhrHaelt=haelt;stelleLicht()},lichtFest:w=>{lichtFest=w;stelleLicht()},wetterFest:w=>{wetterFest=w;stelleLicht()}};
export {activeLine,adapt,amZiel,anfang,anglePan,aufstehen,bankToene,bus,cleanView,clearInput,closeDialog,context,direct,direction,effect,factor,faders,gangbild,gruesse,hint,hole,hush,jaw,keys,knapp,ladeStimmenVor,line,maleStandbild,mausfund,near,nextTalk,notice,openDialog,pad,pause,photograph,player,playing,roundSound,ruf,sanft,sceneTime,schweig,setzeSpiel,sichern,silent,sitz,smooth,sprich,stage,standWelt,started,stepClock,stimmziel,stosseKopf,t,tagesgang,target,tipEnd,turn,uhr,uhrLaeuft,until,use,vel,visit,webklang,wetterZiel};
