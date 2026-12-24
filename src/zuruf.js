'use strict';
// Zurufe im Vorbeigehen abspielen: grüßen, angerempelt werden, bei der Arbeit, nach dem Läuten, zu einem Ereignis. Immer nur eine Stimme, nie in ein Gespräch hinein. Wichtige Namen: gruesse, rempleAn, zurufTakt, mischeRuf, stopRuf.
// Was jemand sagt, steht in ausrufe.js. Wer etwas zu melden hat, ruft gruesse(person, anlass, detail) auf. Ob es passt, entscheidet diese Datei.
import {$,clamp,cos,dist,intersects,sin} from './welt.js';
import {ausruf} from './ausrufe.js';
import {stufeVon} from './reihenlauf.js';
import {villagers} from './leben.js';
import {dorfleute} from './bewohner.js';
import {activeLine,anglePan,bus,context,direct,hint,hole,notice,player,playing,ringCount,samples,setzeSpiel,sitz,smooth,t,tipEnd,zwiegespraechNah} from './spiel.js';
import {film,laeute} from './regie.js';
import {gegenueber,reihenlauf,sprecher} from './reihenspiel.js';
// Bis zu welchem Abstand jemand ruft. vorbei ist der Gruß von selbst, gruss der auf die Taste.
const RUFWEITE={gruss:4,vorbei:4,stoss:2,arbeit:5,glocke:6.5,ereignis:6.5};
const VORRAT=24,GEDULD=1500; // GEDULD: So viele Millisekunden wartet ein Ruf auf seine Aufnahme, dann bleibt es beim Text.
let ruf=null,ruheBis=0,naechsterBlick=0,antwortBis=0,antwortAb=0,laeutenAb=0;
const stimmprobe=new Float32Array(512),vorrat=new Set();
const ort=o=>o.root.position,alle=()=>[...villagers,...dorfleute()];
const weitWeg=o=>dist(ort(o).x-player.x,ort(o).z-player.z);
function stopRuf(){
 if(!ruf)return;
 const v=ruf;ruf=null;v.o.mund=0;
 if(v.subtitle&&notice===v.subtitle)setzeSpiel.tipEnd(t);
 if(v.node){
  v.gain.gain.cancelScheduledValues(context.currentTime);
  v.gain.gain.setTargetAtTime(0,context.currentTime,.017);
  v.node.stop(context.currentTime+.088)
 }
}
const stumm=()=>!context||activeLine>=0||direct||!playing||film||t<6||!!$('questScroll');
// Ein Hinweis, der nicht von einem Zuruf stammt, bleibt stehen.
const hinweisSteht=()=>t<tipEnd&&!(ruf?.subtitle&&notice===ruf.subtitle);
// Was die Leute von selbst rufen, wartet auf Ruhe. Nur der Gruß auf die Taste kommt immer.
const passtVonSelbst=()=>!hinweisSteht()&&!zwiegespraechNah();
// Ausrufe laden erst, wenn jemand in die Nähe kommt. Entpackt bleiben höchstens VORRAT davon im Speicher.
function holeRuf(datei){
 vorrat.delete(datei);vorrat.add(datei);
 if(vorrat.size>VORRAT){const [alt]=vorrat;vorrat.delete(alt);delete samples[alt]}
 return hole(datei)
}
async function gruesse(o,anlass='gruss',detail){
 if(stumm()||ruf&&anlass!=='stoss'||anlass!=='gruss'&&!passtVonSelbst())return;
 if(anlass==='arbeit'&&t<Math.max(ruheBis,o.arbeitAb||0))return;
 const a=ausruf(o.name,anlass==='vorbei'?'gruss':anlass,{detail,lauf:reihenlauf,tatGesagt:o.tatGesagt});
 if(!a||weitWeg(o)>RUFWEITE[anlass])return;
 stopRuf();
 const v=ruf={o,...a},buf=await Promise.race([holeRuf(a.datei),new Promise(fertig=>setTimeout(fertig,GEDULD))]);
 if(ruf!==v)return;
 if(stumm()||weitWeg(o)>RUFWEITE[anlass]+1||anlass!=='gruss'&&hinweisSteht()){ruf=null;return}
 const sek=(buf?.duration||2.6)+.28;
 v.subtitle=o.name+' · „'+a.text+'“';hint(v.subtitle,sek);
 ruheBis=t+sek+6;
 if(anlass==='arbeit')o.arbeitAb=t+150;
 if(a.art==='gruss'||a.art==='tat'){o.wieder=t+(o.trade?180:42);o.tatGesagt=a.art==='tat'}
 // Ohne Ton bleibt der Text. Der Nächste kommt spätestens dann dran, auch wenn das Ende des Tons nie gemeldet wird.
 v.ende=t+sek+1;
 if(!buf)return;
 v.node=context.createBufferSource();v.node.buffer=buf;
 v.gain=context.createGain();v.gain.gain.value=0;
 v.pan=context.createStereoPanner?.();
 v.an=context.createAnalyser();v.an.fftSize=512;
 v.node.connect(v.an);v.an.connect(v.gain);
 if(v.pan){v.gain.connect(v.pan);v.pan.connect(bus)}else v.gain.connect(bus);
 v.node.onended=()=>{if(ruf===v){o.mund=0;ruf=null}};v.node.start()
}
// Lautstärke, Richtung und Mund des laufenden Rufs, je Bild aus volume().
function mischeRuf(pegel){
 if(!ruf?.node)return;
 const {o,gain,pan,an}=ruf;
 smooth(gain.gain,pegel*.94*clamp((8-weitWeg(o))/6.7,0,1),.027);
 smooth(pan?.pan,anglePan(ort(o).x,ort(o).z)*.81);
 an.getFloatTimeDomainData(stimmprobe);
 let p=0;for(let x of stimmprobe)p+=x*x;
 o.mund=.45*(o.mund||0)+.55*clamp(Math.sqrt(p/512)*6.8,0,1)
}
// Der Spieler läuft in Richtung vx, vz. Rennt er in jemanden hinein, beschwert der sich, höchstens alle 20 Sekunden. Liefert, ob es ein neuer Stoß war.
function rempleAn(vx,vz){
 const l=dist(vx,vz)||1,vorn=o=>((ort(o).x-player.x)*vx+(ort(o).z-player.z)*vz)/l/(weitWeg(o)||1);
 const o=alle().filter(o=>weitWeg(o)<.62&&vorn(o)>.5).sort((a,b)=>weitWeg(a)-weitWeg(b))[0];
 if(!o||stumm()||t<(o.gestossenAb||0))return false;
 o.gestossenAb=t+20;o.wieder=Math.max(o.wieder||0,t+42);gruesse(o,'stoss');return true
}
// Nach dem letzten Schlag darf einer in der Nähe etwas dazu sagen.
function glockeVerklungen(){antwortAb=t+1.2;antwortBis=t+9;laeutenAb=t+300}
function siehtMich(o,d){
 const dx=ort(o).x-player.x,dz=ort(o).z-player.z;
 if(dx*sin(player.yaw)-dz*cos(player.yaw)<.5*d)return false;
 for(let s=.2;s<d-.4;s+=.2)if(intersects(player.x+dx*s/d,player.z+dz*s/d,.04))return false;
 return true
}
function zurufTakt(){
 if(ruf?.ende&&t>=ruf.ende){ruf.o.mund=0;ruf=null}
 // Wer gerade mit einem gesprochen hat, begrüßt ihn nicht gleich danach.
 if(gegenueber()>=0)sprecher(gegenueber()).wieder=t+180;
 if(t<naechsterBlick)return;
 naechsterBlick=t+.4;
 // Seit der Riemen hält, läutet es von selbst alle fünf Minuten.
 if(stufeVon(reihenlauf,'riemen')!=='fertig')laeutenAb=0;
 else if(!laeutenAb)laeutenAb=t+240;
 else if(t>=laeutenAb&&!stumm()&&!ringCount){laeutenAb=t+300;laeute(3);setzeSpiel.glockeNeu(false)} // An das tägliche Läuten sind die Schwalben gewöhnt.
 if(stumm())return;
 const nah=alle().map(o=>[weitWeg(o),o]).filter(([d])=>d<9).sort((a,b)=>a[0]-b[0]);
 for(const [,o] of nah.slice(0,4))for(const anlass of ['gruss','stoss']){
  const a=ausruf(o.name,anlass,{lauf:reihenlauf,tatGesagt:o.tatGesagt});if(a)holeRuf(a.datei)
 }
 if(ruf||!passtVonSelbst())return;
 if(antwortBis&&t>=antwortAb){
  const wer=t<antwortBis&&nah.find(([d,o])=>d<RUFWEITE.glocke&&ausruf(o.name,'glocke',{lauf:reihenlauf}));
  if(t>=antwortBis||wer)antwortBis=0;
  if(wer){gruesse(wer[1],'glocke');return}
 }
 // Passanten und Kinder grüßen in bewohner.js, die Leute mit eigener Geschichte hier.
 if(sitz||t<ruheBis)return;
 const wer=nah.find(([d,o])=>o.trade&&!o.meeting&&d>1&&d<3.9&&t>=(o.wieder||0)&&siehtMich(o,d));
 if(wer)gruesse(wer[1],'vorbei')
}
export {glockeVerklungen,gruesse,mischeRuf,rempleAn,ruf,stopRuf,zurufTakt};
