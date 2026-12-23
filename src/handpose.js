'use strict';
// Bewegungen der eigenen Hand als Schlüsselbilder und die reine Rechnung dazu, ohne Importe und deshalb auch im Unit-Test. Wichtige Namen: HANDLUNGEN, handpose.
// Lage der Faust vor dem Auge in Metern: rechts, oben, vorn (negativ). dreh: Heben, Wenden, Rollen in Bogenmaß. Ohne Drehung zeigen die Finger
// nach vorn und der Daumen nach oben, rollen um +1.57 legt die Handfläche nach unten, um -1.57 nach oben. griff: 0 offene Hand, 1 Faust.
// kontakt ist der Augenblick, in dem die Hand das Ding berührt: Dann ändert sich die Welt, dann klingt es.
// ding: 'nimmt' erscheint beim Kontakt, 'gibt' verschwindet beim Kontakt, 'hält' ist die ganze Zeit zu sehen.
// streut: Was beim Kontakt fliegt. kopf: Stoß auf die Kamera beim Kontakt als [hoch, nicken]. klang und ruck gehören ebenfalls zum Kontakt.
// UNTEN liegt knapp unter dem Bildrand, damit die Hand im nächsten Bild zu sehen ist. Mit einem Ding in der Hand beginnt sie tiefer.
const UNTEN=[.21,-.37,-.47],TIEFER=[.23,-.55,-.44];
const HANDLUNGEN={
 pfluecken:{dauer:1.15,streut:'blatt',kontakt:.34,ding:'nimmt',klang:'Rute',ruck:14,kopf:[-.10,-.10],bilder:[
  [0,UNTEN,[-.2,0,.5],.1],[.14,[.17,-.27,-.58],[-.4,.25,.9],.05],[.34,[.09,-.25,-.68],[-.55,.3,.75],.55],[.44,[.09,-.23,-.67],[-.45,.3,.6],.8],
  [.66,[.13,-.17,-.50],[.2,.25,.2],.8],[.86,[.15,-.18,-.47],[.25,.2,.15],.8],[1.15,TIEFER,[-.1,0,.3],.8]]},
 aufnehmen:{dauer:1.05,kontakt:.34,ding:'nimmt',klang:'Aufheben',ruck:14,kopf:[-.12,-.12],bilder:[
  [0,UNTEN,[-.2,0,.8],.1],[.14,[.16,-.28,-.57],[-.5,.2,1.3],.08],[.34,[.08,-.27,-.66],[-.5,.2,1.35],.6],[.6,[.13,-.18,-.48],[.1,.2,-.6],.7],[.78,[.14,-.19,-.46],[.1,.2,-.7],.7],[1.05,UNTEN,[0,0,-.4],.7]]},
 schoepfen:{dauer:1.75,streut:'tropfen',kontakt:.55,ding:'hält',klang:'Eimer',ruck:22,kopf:[-.13,-.12],bilder:[
  [0,TIEFER,[0,0,0],.9],[.2,[.14,-.18,-.56],[-.15,.1,.1],.9],[.55,[.06,-.27,-.70],[-.62,.1,.25],.9],[.78,[.06,-.26,-.68],[-.4,.1,.1],.9],
  [1.12,[.14,-.17,-.52],[.05,.1,0],.9],[1.4,[.15,-.18,-.50],[.05,.1,0],.9],[1.75,TIEFER,[0,0,0],.9]]},
 ausschenken:{dauer:1.7,streut:'tropfen',kontakt:.62,ding:'hält',klang:'Ablegen',ruck:14,kopf:[-.04,-.04],bilder:[
  [0,TIEFER,[0,0,0],.9],[.22,[.20,-.12,-.55],[0,.1,.05],.9],[.5,[.16,-.10,-.58],[-.2,.15,1.05],.9],[.95,[.15,-.09,-.58],[-.2,.15,1.25],.9],
  [1.2,[.19,-.13,-.54],[0,.1,.05],.9],[1.7,TIEFER,[0,0,0],.9]]},
 geben:{dauer:1.0,kontakt:.46,ding:'gibt',klang:'Ablegen',ruck:12,kopf:[-.03,-.03],bilder:[
  [0,TIEFER,[0,0,-1.3],.35],[.2,[.13,-.20,-.52],[.1,.2,-1.45],.35],[.46,[.05,-.17,-.70],[.12,.2,-1.5],.3],[.6,[.05,-.18,-.69],[.1,.2,-1.45],.06],[1,UNTEN,[0,0,-1],.1]]},
 nehmen:{dauer:1.15,kontakt:.34,ding:'nimmt',klang:'Aufheben',ruck:12,kopf:[-.03,-.03],bilder:[
  [0,UNTEN,[0,0,-1.3],.05],[.16,[.12,-.21,-.58],[.1,.2,-1.45],.05],[.34,[.06,-.18,-.68],[.1,.2,-1.5],.2],[.46,[.07,-.20,-.66],[.1,.2,-1.5],.4],
  [.74,[.12,-.18,-.47],[.15,.2,-1.35],.4],[.88,[.13,-.19,-.46],[.15,.2,-1.3],.4],[1.15,TIEFER,[0,0,-1],.4]]},
 gruessen:{dauer:.8,kontakt:.12,klang:'Ja',ruck:8,kopf:[-.05,-.09],bilder:[
  [0,UNTEN,[.9,0,.3],.15],[.2,[.27,-.10,-.52],[1.35,.15,1.45],.06],[.34,[.25,-.07,-.52],[1.4,.15,1.25],.04],[.46,[.28,-.08,-.52],[1.35,.15,1.6],.06],[.8,UNTEN,[.6,0,.6],.15]]},
 klopfen:{dauer:1.2,streut:'staub',kontakt:.26,klang:'Balken',ruck:18,kopf:[0,-.05],schlaege:[.26,.45,.64],bilder:[
  [0,UNTEN,[.6,0,1.4],.9],[.16,[.10,-.04,-.44],[1.0,.1,1.5],1],[.26,[.07,-.03,-.62],[.45,.1,1.5],1],[.36,[.09,-.03,-.49],[.95,.1,1.5],1],[.45,[.07,-.03,-.62],[.45,.1,1.5],1],
  [.55,[.09,-.03,-.49],[.95,.1,1.5],1],[.64,[.07,-.03,-.62],[.45,.1,1.5],1],[.8,[.12,-.08,-.48],[.8,.1,1.5],.9],[1.2,UNTEN,[.4,0,1.2],.6]]},
 werfen:{dauer:1.0,kontakt:.46,ding:'gibt',klang:'Rute',ruck:10,kopf:[.05,-.14],bilder:[
  [0,UNTEN,[.4,0,.2],.8],[.2,[.31,-.10,-.42],[.8,-.2,.3],.8],[.33,[.36,-.01,-.30],[1.5,-.3,.3],.8],[.46,[.17,.03,-.66],[.35,.2,.6],.45],[.6,[.06,-.13,-.72],[-.2,.35,1.1],.05],[1,UNTEN,[-.2,0,.8],.2]]},
 zeichnen:{dauer:1.7,kontakt:.3,klang:'Scharren',ruck:8,ding:'hält',kopf:[0,-.02],bilder:[
  [0,UNTEN,[.2,0,.6],.75],[.3,[.10,-.09,-.55],[.5,.35,.7],.75],[.5,[.05,-.05,-.56],[.55,.3,.65],.75],[.7,[.11,-.10,-.55],[.5,.38,.7],.75],[.9,[.05,-.08,-.56],[.5,.3,.7],.75],
  [1.1,[.10,-.13,-.55],[.45,.38,.7],.75],[1.3,[.12,-.10,-.52],[.5,.3,.6],.75],[1.7,TIEFER,[.2,0,.5],.75]]},
 abstuetzen:{dauer:1.0,kontakt:.3,klang:null,ruck:10,kopf:[0,0],bilder:[
  [0,UNTEN,[-.1,0,1.3],.1],[.12,[.22,-.31,-.55],[-.12,.15,1.42],.08],[.3,[.22,-.27,-.58],[-.15,.25,1.5],.08],[.62,[.23,-.24,-.54],[-.2,.25,1.5],.08],[1,UNTEN,[-.1,0,1.3],.1]]},
 schiessen:{dauer:.55,streut:'staub',kontakt:.13,fuss:true,klang:'Anstoss',ruck:20,kopf:[.05,-.12],bilder:[
  [0,[.09,-.55,-.72],[-.2,0,0],0],[.13,[.06,-.47,-.86],[.35,0,0],0],[.24,[.05,-.42,-.92],[.5,0,0],0],[.55,[.12,-.98,-.35],[-.2,0,0],0]]}
};
// Weiche Kurve durch alle Schlüsselbilder: An jedem stimmt neben dem Ort auch das Tempo, deshalb hält die Hand unterwegs nirgends an.
function handpose(art,zeit){
 const b=HANDLUNGEN[art].bilder,ende=b.length-1,s=Math.max(b[0][0],Math.min(b[ende][0],zeit));
 let i=0;while(i<ende-1&&s>b[i+1][0])i++;
 const [t0]=b[i],[t1]=b[i+1],d=t1-t0,f=(s-t0)/d,f2=f*f,f3=f2*f;
 const mische=lies=>{
  const p=lies(b[i]),q=lies(b[i+1]);
  // Am Rand ruht die Hand. Dazwischen gilt die Steigung zwischen den Nachbarn.
  const m0=i?(q-lies(b[i-1]))/(t1-b[i-1][0]):0,m1=i<ende-1?(lies(b[i+2])-p)/(b[i+2][0]-t0):0;
  return (2*f3-3*f2+1)*p+(f3-2*f2+f)*d*m0+(-2*f3+3*f2)*q+(f3-f2)*d*m1
 };
 return {ort:[0,1,2].map(k=>mische(x=>x[1][k])),dreh:[0,1,2].map(k=>mische(x=>x[2][k])),griff:Math.max(0,Math.min(1,mische(x=>x[3])))}
}

export {HANDLUNGEN,handpose};
