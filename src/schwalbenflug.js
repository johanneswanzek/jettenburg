'use strict';
// Flugbahn der Schwalben samt Ausweichen beim Glockenschlag, reine Funktion ohne DOM und three.js (auch im Unit-Test geladen). Wichtige Namen: flugpose, turmNummer, schwarmGroesse.
// Flugbahn der Schwalben als reine Funktion der Zeit, ohne DOM und three.js. Ein Teil des Schwarms kreist um den Turm
// von St. Ulrich und bricht beim ersten Glockenschlag aus. `richtung` ist der Winkel mit Blick nach (cos, -sin),
// `neigung` die Drehung um die Längsachse (positiv bei wachsender `richtung`: der innere Flügel sinkt), `schlag` der Flügelausschlag.
const FLUG_TURM={x:-3.7,z:-6.6};
const FLUG_SCHRECK={erster:.1,abstand:.065,auf:1.6,halt:.4,ab:4.6};
const FLUG_SCHLAG={dauer:.9,takt:.3,staerke:1.3,gleiten:1.5,uebergang:.4};
// Verstärkt die Schräglage gegenüber der echten Fliehkraft, damit die Kurve auch aus der Ferne zu lesen ist.
const FLUG_KURVENLAGE=2.5;

// Größe des Schwarms je Fassung. Die ersten `alt` Vögel teilen sich auf Turm und Dorf auf, alle weiteren gehören zum Turm.
const FLUG_SCHWARM={voll:{alt:15,alle:23,turm:5},klein:{alt:7,alle:11,turm:4}};
const schwarmGroesse=klein=>(klein?FLUG_SCHWARM.klein:FLUG_SCHWARM.voll).alle;

// Nummer des Vogels in der Turmgruppe, sonst -1. Die kleine Fassung hat weniger Vögel und schickt alle passenden an den Turm.
function turmNummer(i,klein){
 const {alt,turm}=klein?FLUG_SCHWARM.klein:FLUG_SCHWARM.voll;
 if(i>=alt)return turm+i-alt;
 if(i%3===0||!klein&&i%2===0)return -1;
 let n=0;
 for(let k=0;k<i;k++)if(k%3!==0&&(klein||k%2===1))n++;
 return n
}
const flugStufe=q=>{q=Math.max(0,Math.min(1,q));return q*q*q*(q*(q*6-15)+10)};
// Stärke des Ausweichens: 0 vor dem Schreck, 1 auf dem Höhepunkt, danach wieder ganz 0. Beide Enden laufen weich aus.
function schreckHuelle(tau){
 const {auf,halt,ab}=FLUG_SCHRECK;
 return tau<auf+halt?flugStufe(tau/auf):1-flugStufe((tau-auf-halt)/ab)
}
function flugOrt(i,n,zeit,tau,ruhig,klein){
 const tempo=.22+.049*(i%4),f=zeit*tempo+i*1.37;
 if(n<0){
  const u=21+4*(i%5),cx=i%3===0?9:-28,cz=i%3===0?32:-14;
  return {x:cx+u*Math.sin(f),y:14+(i%4)*2+3.1*Math.sin(1.7*f),z:cz+.77*u*Math.cos(f),f}
 }
 let x=FLUG_TURM.x+(9+.45*(i*7%9))*Math.sin(f),z=FLUG_TURM.z+(9+.6*(i*5%7))*Math.cos(f);
 // Jedem Vogel seine eigene Höhe. In der kleinen Fassung trennt `i%5` die vier besser als die Gruppennummer.
 let y=16+(klein?i%5:n>4?n*2.3%5:n)+Math.sin(1.7*f);
 const e=tau===null?0:schreckHuelle(tau);
 if(e){
  const dx=x-FLUG_TURM.x,dz=z-FLUG_TURM.z,weg=e*(ruhig?1.5:5)/Math.hypot(dx,dz);
  x+=dx*weg;z+=dz*weg;if(!ruhig)y+=2*e
 }
 return {x,y,z,f}
}
function flugSchlag(i,zeit,tau){
 const normal=Math.sin(29*zeit+i)*Math.max(.04,Math.min(1,1.2+1.4*Math.cos(2*zeit+i)));
 const {dauer,takt,staerke,gleiten,uebergang}=FLUG_SCHLAG;
 if(tau===null||tau<0)return normal;
 if(tau<dauer)return staerke*Math.sin(2*Math.PI*tau/takt);
 return normal*flugStufe((tau-dauer-gleiten)/uebergang)
}
function flugpose(i,zeit,beginn,{klein=false,ruhig=false}={}){
 const n=turmNummer(i,klein);
 const tau=n<0||beginn===null?null:zeit-(beginn+FLUG_SCHRECK.erster+FLUG_SCHRECK.abstand*n);
 const p=flugOrt(i,n,zeit,tau,ruhig,klein),schlag=flugSchlag(i,zeit,tau);
 if(n<0)return {x:p.x,y:p.y,z:p.z,richtung:p.f,neigung:0,schlag};
 // Blick und Schräglage folgen der wirklich geflogenen Bahn, samt Ausweichen.
 const h=.02,a=flugOrt(i,n,zeit-h,tau===null?null:tau-h,ruhig,klein),b=flugOrt(i,n,zeit+h,tau===null?null:tau+h,ruhig,klein);
 const richtung=Math.atan2(a.z-b.z,b.x-a.x);
 let kurs=Math.atan2(p.z-b.z,b.x-p.x)-Math.atan2(a.z-p.z,p.x-a.x);
 kurs-=2*Math.PI*Math.round(kurs/(2*Math.PI));
 const tempo=Math.hypot(b.x-a.x,b.z-a.z)/(2*h),neigung=FLUG_KURVENLAGE*Math.atan(tempo*(kurs/h)/9.81);
 return {x:p.x,y:p.y,z:p.z,richtung,neigung:Math.max(-Math.PI/3,Math.min(Math.PI/3,neigung)),schlag}
}
if(typeof module==='object')module.exports={FLUG_TURM,schwarmGroesse,turmNummer,flugpose};
