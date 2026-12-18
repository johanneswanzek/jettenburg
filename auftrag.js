'use strict';
function questNotice(stage){
 if(!D.tasks[stage])return;
 const done=stage===3, hud=$('hud');
 $('questScroll')?.remove();
 const panel=document.createElement('aside');
 panel.id='questScroll';
 panel.classList.toggle('fulfilled',done);
 panel.setAttribute('role','status');
 panel.innerHTML=`
  <svg aria-hidden="true" viewBox="0 0 64 72">
   <path fill="#611f18" stroke="#bc8844" d="M16 45 11 70l12-6 7 6 3-25 3 25 7-6 11 6-6-25Z"/>
   <path fill="currentColor" stroke="#ecc37c" d="M32 2 39 5 47 5 52 11 59 16 59 24 62 31 59 38 59 46 52 51 47 57 39 57 32 60 25 57 17 57 12 51 5 46 5 38 2 31 5 24 5 16 12 11 17 5 25 5Z"/>
   <g stroke="#ffda91">
    <circle cx="32" cy="31" r="24" stroke-width=".8"/>
    <circle cx="32" cy="31" r="21.5" stroke-dasharray=".4 3.35"/>
    <path d="M32 48V24 M32 26Q25 21 32 13Q39 21 32 26Z"/>
    <path fill="#dda95b" d="M31 32Q23 31 22 22Q30 24 31 32 M31 39Q22 38 20 29Q29 32 31 39 M31 46Q22 45 19 36Q28 39 31 46 M33 32Q41 31 42 22Q34 24 33 32 M33 39Q42 38 44 29Q35 32 33 39 M33 46Q42 45 45 36Q36 39 33 46"/>
   </g>
  </svg>
  <div><small></small><div class="questTitle"></div></div>`;
 panel.querySelector('small').textContent=done?'Auftrag erfüllt':stage?'Neues Ziel':'Neuer Auftrag';
 panel.querySelector('.questTitle').textContent=done?D.tasks[stage].split('·')[0].trim():D.tasks[stage];
 const reward=['Der erste Laib','Erhalten · Ein warmer Brotlaib','Überbracht · Ein warmer Brotlaib','Erhalten · Ein Stück Zwetschgenfladen'][stage];
 const note=document.createElement('div');note.className='reward';note.textContent=reward;
 panel.lastElementChild.append(note);
 const glint=document.createElement('i');glint.className='glint';panel.append(glint);
 hud.append(panel);
 panel.onanimationend=e=>{if(e.target===panel)panel.remove()};

 if(!context||!bus||silent||!playing||cleanView)return;
 const level=$('ambient').value/100;
 if(!level)return;
 const notes=done?[293.66,440,587.33,739.99]:[293.66,440];
 notes.forEach((hz,i)=>{
  const at=context.currentTime+.12*i;
  for(const partial of [1,2.01,3.98]){
   const tone=context.createOscillator(),env=context.createGain();
   tone.frequency.value=hz*partial;
   env.gain.setValueAtTime(0,at);
   env.gain.linearRampToValueAtTime(.054*level/(partial*partial),at+.013);
   env.gain.exponentialRampToValueAtTime(.00001,at+.94/Math.sqrt(partial));
   tone.connect(env).connect(bus);
   tone.start(at);tone.stop(at+1);
  }
 });
}
const miniKarte=(()=>{
 let button,g,last=-Infinity,x0=Infinity,z0=Infinity;
 const sheet=document.createElement('canvas'),ink=sheet.getContext('2d');
 sheet.width=sheet.height=512;
 const quiet=matchMedia('(prefers-reduced-motion: reduce)');
 function path(c,points){
  c.beginPath();
  for(const [x,z] of points)c.lineTo(x,z);
 }
 function disc(c,x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
 }
 // Keep a margin of mapped terrain so that only the crop moves on most frames.
 function redraw(){
  x0=player.x;z0=player.z;
  ink.setTransform(3,0,0,3,256-3*x0,256-3*z0);
  ink.fillStyle='#cec695';ink.fillRect(x0-86,z0-86,172,172);
  ink.lineJoin=ink.lineCap='round';
  for(const [x,z] of KAT.trees)if(Math.abs(x-x0)<89&&Math.abs(z-z0)<89){
   disc(ink,x,z,2.5,'#89884e');disc(ink,x-.4,z-.5,1.9,'#a4a565')
  }
  for(const pts of KAT.streams){path(ink,pts);ink.strokeStyle='#528494';ink.lineWidth=2.3;ink.stroke()}
  for(const edge of [1,0])for(const [name,w,pts] of roads){
   path(ink,pts);ink.lineWidth=w+edge*1.1;
   ink.strokeStyle=edge?'#a78354':name?'#fff5cf':'#f2dfb6';ink.stroke()
  }
  for(const [id,,adr,pts] of KAT.buildings){
   path(ink,pts);ink.closePath();ink.fillStyle=einzelbau.has(id)?'#9e5032':adr?'#af7952':'#bc9668';
   ink.fill();ink.strokeStyle='#70472c';ink.lineWidth=.55;ink.stroke()
  }
 }
 return function miniKarte(){
  if(!playing||cleanView)return;
  if(button&&button.hidden!==direct)button.hidden=direct;
  const now=performance.now();
  if(direct||now-last<99)return;
  last=now;
  if(!button){
   button=document.createElement('button');button.id='miniPlan';
   button.setAttribute('aria-label','Dorfkarte öffnen (M)');
   button.onclick=()=>openDialog('atlas');
   const a=document.createElement('canvas');a.width=a.height=300;
   button.append(a);$('hud').append(button);g=a.getContext('2d');
  }
  if(Math.abs(player.x-x0)>32||Math.abs(player.z-z0)>32)redraw();
  g.setTransform(1,0,0,1,150,150);
  g.drawImage(sheet,106+3*(player.x-x0),106+3*(player.z-z0),300,300,-150,-150,300,300);
  const shade=g.createRadialGradient(0,0,87,0,0,150);
  shade.addColorStop(0,'#281b0900');shade.addColorStop(1,'#291c0d80');
  g.fillStyle=shade;g.fillRect(-150,-150,300,300);
  g.save();g.rotate(player.yaw);
  g.beginPath();g.moveTo(0,0);g.arc(0,0,83,-2.14,-1);g.fillStyle='#16537444';g.fill();
  path(g,[[0,-23],[15,17],[0,10],[-15,17]]);g.closePath();
  g.lineJoin='round';g.lineWidth=5;g.strokeStyle='#fff9dc';g.stroke();g.fillStyle='#134461';g.fill();
  g.restore();
  if(stage===3)return;
  const p=target().root.position,dx=3*(p.x-player.x),dz=3*(p.z-player.z),r=Math.hypot(dx,dz);
  g.save();g.rotate(Math.atan2(dx,-dz));
  if(r<27){
   // A narrow pointer hugs the player when the quest giver stands within a few steps.
   g.beginPath();g.arc(0,0,28,-1.96,-1.18);g.strokeStyle='#ffed9f';g.lineWidth=11;g.stroke();
   g.strokeStyle='#a32812';g.lineWidth=6;g.stroke();g.restore();return
  }
  g.translate(0,-Math.min(122,r));
  if(r<48)g.scale(.73,.73);
  const pulse=quiet.matches?0:Math.sin(now*.005);
  disc(g,0,0,22+3*pulse,'#a52f1550');
  if(r>122)path(g,[[0,-24],[15,10],[0,6],[-15,10]]);
  else path(g,[[0,-17],[14,0],[0,17],[-14,0]]);
  g.closePath();g.lineWidth=5;g.strokeStyle='#fff2af';g.stroke();g.fillStyle='#a32812';g.fill();
  disc(g,0,r>122?-6:0,4,'#ffe398');g.restore()
 }
})();
