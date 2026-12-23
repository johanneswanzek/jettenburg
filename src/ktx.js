'use strict';
// Volle Karten im Format der Grafikkarte (KTX2 aus assets/ktx/), mit einem Viertel bis Achtel des Speichers. Wichtige Namen: ktxFormat, ladeKtx, setzeKtxEin.
// Der Umwandler ist Basis Universal aus vendor/basis, er läuft in einem eigenen Faden.
// Je Erweiterung: Nummer im Umwandler und Name in three.js, zuerst ohne, dann mit Deckkraft. Beide müssen dieselbe Blockgröße haben (tests/unit/ktx.test.js). BC7 am Rechner ist schärfer, ETC2 am Handy halb so groß.
const FORMATE={
 bptc:['EXT_texture_compression_bptc',[7,'RGBA_BPTC_Format'],[7,'RGBA_BPTC_Format']],
 etc:['WEBGL_compressed_texture_etc',[0,'RGB_ETC2_Format'],[1,'RGBA_ETC2_EAC_Format']],
 s3tc:['WEBGL_compressed_texture_s3tc',[2,'RGB_S3TC_DXT1_Format'],[3,'RGBA_S3TC_DXT5_Format']]
};
// Fein gespeicherte Karten (UASTC, Gesichter) bleiben am Handy als ASTC scharf, wenn die Grafikkarte es kennt.
const ASTC=['WEBGL_compressed_texture_astc',[10,'RGBA_ASTC_4x4_Format']];
// Das beste Format, das die Grafikkarte kennt, sonst null. Dann bleibt es bei WebP.
const ktxFormat=(kennt,handy)=>(handy?['etc','bptc','s3tc']:['bptc','etc','s3tc']).find(f=>kennt(FORMATE[f][0]))??null;

// Läuft im eigenen Faden. Liefert je Verkleinerungsstufe die fertigen Bytes, auf Wunsch ohne die Stufen über `kante` Punkten.
function werker(){
 let bereit;
 self.onmessage=async({data:{id,wasm,datei,arten,kante}})=>{
  if(wasm){bereit=new Promise((fertig,fehler)=>{const m={wasmBinary:wasm,onRuntimeInitialized:()=>{m.initializeBasis();fertig(m)},onAbort:fehler};BASIS(m).catch(fehler)});bereit.catch(()=>{});return}
  try{
   const m=await bereit,k=new m.KTX2File(new Uint8Array(datei));
   try{
    if(!k.isValid()||!k.startTranscoding())throw Error('KTX2 nicht lesbar');
    const deckkraft=k.getHasAlpha(),fein=!!arten[2]&&k.isUASTC(),art=arten[fein?2:+!!deckkraft],stufen=[];
    for(let s=0;s<k.getLevels();s++){
     const {origWidth:width,origHeight:height}=k.getImageLevelInfo(s,0,0);
     if(Math.max(width,height)>kante)continue;
     const data=new Uint8Array(k.getImageTranscodedSizeInBytes(s,0,0,art));
     if(!k.transcodeImage(data,s,0,0,art,0,-1,-1))throw Error('KTX2-Stufe '+s+' nicht lesbar');
     stufen.push({data,width,height})
    }
    self.postMessage({id,deckkraft,fein,stufen},stufen.map(s=>s.data.buffer))
   }finally{k.close();k.delete()}
  }catch(fehler){self.postMessage({id,fehler:String(fehler.message||fehler)})}
 }
}
// Liegt es am Umwandler und nicht am Netz, hilft kein neuer Versuch. tex() nimmt dann das WebP.
const defekt=text=>Object.assign(Error(text),{umwandler:true});
let faden=null,nummer=0;
const offen=new Map();
async function starteFaden(){
 const [js,wasm]=await Promise.all(['js','wasm'].map(async e=>{const a=await fetch('vendor/basis/basis_transcoder.'+e);if(!a.ok)throw Error(a.url+': '+a.status);return e==='js'?a.text():a.arrayBuffer()}));
 const adresse=URL.createObjectURL(new Blob([js,'\n('+werker+')()'],{type:'text/javascript'}));
 let w;try{w=new Worker(adresse)}catch(f){throw defekt(f.message)}
 w.onmessage=({data})=>{const [gut,schlecht]=offen.get(data.id);offen.delete(data.id);data.fehler?schlecht(defekt(data.fehler)):gut(data)};
 w.onerror=e=>{w.tot=e.message||'Faden beendet';for(const [,schlecht] of offen.values())schlecht(defekt(e.message));offen.clear();faden=null};
 w.postMessage({wasm},[wasm]);return w
}
async function ladeKtx(adresse,format,{kante=Infinity,astc=false}={}){
 const [antwort,w]=await Promise.all([fetch(adresse),faden??=starteFaden().catch(f=>{faden=null;throw f})]);
 if(!antwort.ok)throw Error(adresse+': '+antwort.status);
 const datei=await antwort.arrayBuffer(),[,ohne,mit]=FORMATE[format],id=++nummer;
 if(w.tot)throw defekt(w.tot);
 const {deckkraft,fein,stufen}=await new Promise((gut,schlecht)=>{offen.set(id,[gut,schlecht]);w.postMessage({id,datei,arten:[ohne[0],mit[0],astc?ASTC[1][0]:0],kante},[datei])});
 return {format:THREE[(fein?ASTC[1]:deckkraft?mit:ohne)[1]],stufen}
}
// Macht aus einer geladenen Karte eine komprimierte. Alle Stoffe behalten dasselbe Objekt.
function setzeKtxEin(karte,{format,stufen}){
 karte.dispose();
 Object.assign(karte,{isCompressedTexture:true,format,mipmaps:stufen,generateMipmaps:false,image:{width:stufen[0].width,height:stufen[0].height},needsUpdate:true})
}
// Nur neben ETC2: Am Rechner ist BC7 gleich gut und überall da.
const feinAlsAstc=(kennt,format)=>format==='etc'&&kennt(ASTC[0]);
export {ASTC,FORMATE,feinAlsAstc,ktxFormat,ladeKtx,setzeKtxEin};
