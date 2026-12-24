'use strict';
// Eingabe über Tasten, Steuerkreis und Gamepad als ein Gehwunsch, Empfindlichkeit beim Umsehen, Vibration, vorgemerkter Tastendruck. Wichtige Namen: gehwunsch, greifeSteuerkreis, joy, liesGamepad, druecke, pruefeVorgemerkt, vibriere, kameraRuhig.
import './reihenspiel.js';
import {film,journal,still} from './regie.js';
import {$,clamp,mobile} from './welt.js';
import {aufstehen,cleanView,direct,keys,near,openDialog,pad,pause,playing,sitz,t,turn,use} from './spiel.js';
import {stickGang,stickKurve,stickLauf} from './gang.js';
import {handlungLaeuft} from './handlung.js';
import {klangAn} from './klang.js';
import {oeffneTasche} from './inventar.js';
import {redeVor,waehleTaste} from './reihenspiel.js';
const kameraRuhig=()=>still.matches||$('bewegung').value==='aus';
// Empfindlichkeit beim Umsehen: Mitte 1, die Enden gut halb und gut doppelt so rasch.
const blicktempo=()=>2**((+$('umsehen').value-50)/50*1.2);
function vibriere(ms){
 if(!playing||$('vibration').value==='aus')return;
 if(gamepad.aktiv)gamepad.geraet?.vibrationActuator?.playEffect?.('dual-rumble',{duration:ms*5,weakMagnitude:.5,strongMagnitude:.25})?.catch(()=>{});
 else if(mobile)navigator.vibrate?.(ms)
}
// quer und vor von -1 bis 1, lauf von 0 bis 1. Am Steuerkreis geht Gehen stufenlos in Laufen über.
function gehwunsch(){
 const tq=+!!(keys.KeyD||keys.ArrowRight)-!!(keys.KeyA||keys.ArrowLeft),tv=+!!(keys.KeyW||keys.ArrowUp)-!!(keys.KeyS||keys.ArrowDown);
 if(tq||tv)return {quer:tq,vor:tv,lauf:+!!(keys.ShiftLeft||keys.ShiftRight)};
 const stick=pad.lengthSq()?pad:gamepad.gehen,l=Math.min(1,Math.hypot(stick.x,stick.y));
 if(l<.02)return {quer:0,vor:0,lauf:0};
 const k=stickGang(l)/l;
 return {quer:stick.x*k,vor:-stick.y*k,lauf:gamepad.rennt?1:stickLauf(l)}
}

// --- Steuerkreis am Handy ----------------------------------------------------------------------
// Der Daumen darf überall unten links aufsetzen: Der Kreis kommt zu ihm. Auf dem Kreis selbst gilt weiter dessen Mitte.
let joystick=null,kreisMitte=null;
function imGehfeld(e){return mobile&&playing&&joystick===null&&!cleanView&&!direct&&!film&&e.clientX<innerWidth*.45&&e.clientY>innerHeight*.45}
function greifeSteuerkreis(e,ziel,frei){
 // Nach dem Loslassen gleitet der Kreis zurück. Gemessen wird seine Ruhelage, nicht der Ort unterwegs.
 const el=$('pad'),unterwegs=el.getBoundingClientRect();
 el.style.transition='none';el.style.transform='';
 const kreis=el.getBoundingClientRect(),r=kreis.width/2;
 kreisMitte={x:kreis.x+r,y:kreis.y+r};
 // Wer ihn unterwegs fasst, bekommt ihn unter den Daumen wie beim freien Aufsetzen.
 if(frei||Math.hypot(unterwegs.x-kreis.x,unterwegs.y-kreis.y)>1){
  const x=clamp(e.clientX,r+6,innerWidth-r-6),y=clamp(e.clientY,r+6,innerHeight-r-6);
  el.style.transform='translate('+(x-kreisMitte.x)+'px,'+(y-kreisMitte.y)+'px)';kreisMitte={x,y}
 }
 joystick=e.pointerId;ziel.setPointerCapture(joystick);$('pad').classList.add('gefasst');joy(e)
}
function joy(e){
 pad.set((e.clientX-kreisMitte.x)/40,(e.clientY-kreisMitte.y)/40).clampLength(0,1);
 $('stick').style.transform='translate('+pad.x*35+'px,'+pad.y*35+'px)';
 $('pad').classList.toggle('rennt',pad.length()>.93)
}
function loseSteuerkreis(){
 joystick=null;pad.set(0,0);$('stick').style.transform='none';$('pad').style.transition=$('pad').style.transform='';$('pad').classList.remove('gefasst','rennt')
}

// --- Aktionstaste ------------------------------------------------------------------------------
// Wer eine Viertelsekunde zu früh drückt, bekommt die Handlung trotzdem, sobald sie möglich ist.
const VORMERKEN=.25;
let vorgemerkt=null;
function druecke(){
 // Im Gespräch blättert die Taste weiter.
 if(playing&&redeVor()||!playing||direct||film)return;
 if(!near){vorgemerkt=t+VORMERKEN;return}
 vorgemerkt=null;belebeKnopf('gedrueckt');use()
}
function vergissDruck(){vorgemerkt=null}
function pruefeVorgemerkt(){
 if(vorgemerkt===null)return;
 if(direct||film){vorgemerkt=null;return}
 if(near)druecke();
 else if(t>=vorgemerkt){
  vorgemerkt=null;
  // Ein zweiter Druck, während die Hand noch arbeitet, ist kein Fehlgriff.
  if(!handlungLaeuft()){belebeKnopf('nichts',$('reticle'));klangAn('Nein')}
 }
}
// Startet eine kurze CSS-Bewegung neu, auch wenn die letzte noch läuft. Danach geht die Klasse wieder weg: Sonst liefe die Bewegung bei jedem Einblenden.
const knopfuhr={};
function belebeKnopf(klasse,el=$('use')){
 clearTimeout(knopfuhr[klasse]);el.classList.remove(klasse);void el.offsetWidth;el.classList.add(klasse);
 knopfuhr[klasse]=setTimeout(()=>el.classList.remove(klasse),280)
}

// --- Gamepad -----------------------------------------------------------------------------------
const gamepad={aktiv:false,geraet:null,gehen:{x:0,y:0},rennt:false,tasten:[]};
const GAMEPADTASTE={0:druecke,3:()=>{if(!direct)journal()},2:()=>oeffneTasche(),8:()=>openDialog('atlas'),9:()=>pause(),1:()=>{if(sitz)aufstehen()}};
// Stehen Antworten zur Wahl, wandern Steuerkreuz und linker Stick, A bestätigt. Vorgewählt ist nichts, wie bei den Tasten.
function waehleMitGamepad(neu,hoch){
 const schritt=neu(12)?-1:neu(13)?1:Math.abs(hoch)>.5&&!gamepad.gewandert?Math.sign(hoch):0;
 gamepad.gewandert=Math.abs(hoch)>.3;
 const code=schritt?schritt<0?'ArrowUp':'ArrowDown':neu(0)?'KeyE':null;
 if(code)waehleTaste({code,preventDefault(){}});
 if(neu(9))pause()
}
function liesGamepad(dt){
 const g=[...navigator.getGamepads?.()||[]].find(p=>p?.connected&&p.mapping==='standard');
 gamepad.geraet=g||null;
 if(!g){gamepad.aktiv=gamepad.rennt=false;gamepad.gehen={x:0,y:0};gamepad.tasten=[];return}
 const an=g.buttons.map(b=>b.pressed),neu=i=>an[i]&&!gamepad.tasten[i],blick=stickKurve(g.axes[2]||0,g.axes[3]||0);
 const gehen=stickKurve(g.axes[0]||0,g.axes[1]||0),dialog=document.querySelector('dialog[open]');
 if(an.some(Boolean)||gehen.x||gehen.y||blick.x||blick.y)gamepad.aktiv=true;
 // Einmal gedrückt läuft die Figur, bis der Stick losgelassen wird. Die Schultertaste gilt, solange sie gehalten ist.
 if(neu(10))gamepad.dauerlauf=true;
 if(!gehen.x&&!gehen.y)gamepad.dauerlauf=false;
 gamepad.rennt=!!(an[4]||gamepad.dauerlauf);
 if(playing&&$('wahl'))waehleMitGamepad(neu,gehen.y);
 else if(playing){
  const l=Math.hypot(blick.x,blick.y);
  // Kleine Ausschläge zielen genau, volle drehen rasch.
  if(l)turn(blick.x*(.35+.65*l)*dt,blick.y*(.35+.65*l)*dt*.72,2.9);
  for(const i in GAMEPADTASTE)if(neu(i))GAMEPADTASTE[i]()
 }else if(dialog){if(neu(1)||neu(9))dialog.querySelector('.close')?.click()}
 else if((neu(0)||neu(9))&&!$('start').disabled)$('start').click();
 // Erst nach den Tasten: Hinsetzen leert die Eingabe, der Stick ist aber noch gedrückt.
 gamepad.gehen=playing?gehen:{x:0,y:0};gamepad.tasten=an
}
export {blicktempo,druecke,gamepad,gehwunsch,greifeSteuerkreis,imGehfeld,joy,joystick,kameraRuhig,liesGamepad,loseSteuerkreis,pruefeVorgemerkt,vergissDruck,vibriere};
