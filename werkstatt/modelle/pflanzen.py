"""Poly-Haven-Pflanzen -> data/pflanzen.js + WebP. Gleiches Eckenformat wie formen.js, aber Position in Metern*2000."""
import json,base64,sys
import numpy as np
from pathlib import Path
from PIL import Image
from formen import read_accessor
from fast_simplification import simplify
S=Path(sys.argv[1]);ziel=Path(__file__).resolve().parents[2]  # python3 pflanzen.py QUELLORDNER, je Asset ein Ordner mit m.gltf, .bin, textures/ und alpha.png
WAHL={'ampfer':('weed_plant_02',['a','c','e'],900),'nessel':('nettle_plant',['medium_a','small_a','tall_a'],1300),'loewenzahn':('dandelion_01',['c_','d_','e_'],1100),
 'immergruen':('periwinkle_plant',['04','05','06'],1200),'ringelblume':('flower_ursinia',['c_','d_','e_'],1100),'klee':('shrub_sorrel_01',['_d','_e','_f'],990),'farn':('fern_02',['_a','_d'],820)}
out={}
for key,(name,teile,ziel_n) in WAHL.items():
    p=S/name/'m.gltf';doc=json.loads(p.read_text());bufs=[(p.parent/b['uri']).read_bytes() for b in doc['buffers']]
    formen=[]
    # Zuletzt eine leichte Form für Handys: die mittlere noch einmal, stark vereinfacht.
    for t,ziel_n in [(t,ziel_n) for t in teile]+[(teile[len(teile)//2],420)]:
        n=next(n for n in doc['nodes'] if 'mesh' in n and t in n['name'].replace(name,'#')+'')
        q=doc['meshes'][n['mesh']]['primitives'][0];at=q['attributes']
        P=read_accessor(doc,bufs,at['POSITION']).astype(float);N=read_accessor(doc,bufs,at['NORMAL']);U=read_accessor(doc,bufs,at['TEXCOORD_0']);F=read_accessor(doc,bufs,q['indices']).reshape(-1,3).astype('int32')
        sc=np.array(n.get('scale',[1,1,1]));P=P*sc
        if len(F)>ziel_n:
            P2,F2=simplify(P,F,target_count=ziel_n,agg=5)
            # Normale und UV von der nächsten alten Ecke derselben Insel: Ecken an UV-Nähten sind schon getrennt.
            from scipy.spatial import cKDTree
            i=cKDTree(P).query(P2)[1];P,N,U,F=P2,N[i],U[i],F2
        lo,hi=P.min(0),P.max(0);c=(lo+hi)/2;c[1]=lo[1] if lo[1]>-.1 else 0
        h=hi[1]-c[1];V=np.column_stack(((P-c)/h*10000,N*10000,U*4096))
        assert abs(V).max()<32767,(key,t,abs(V).max())
        formen.append([round(float(h),3),base64.b64encode(np.rint(V).astype('<i2').tobytes()).decode(),base64.b64encode(F.astype('<u2').tobytes()).decode()])
        print(key,n['name'],len(F),'Dreiecke','h',round(h,2),'b',np.round((hi-lo)[[0,2]],2))
    out[key]=formen
    im=lambda s:next((S/name/'textures').glob('*'+s+'*'))
    d=Image.open(im('_diff_')).convert('RGB');a=Image.open(S/name/'alpha.png').convert('L').resize(d.size) if (S/name/'alpha.png').exists() else Image.new('L',d.size,255)
    d.putalpha(a);d.save(ziel/f'assets/textures/pfl_{key}.webp',quality=82,exact=True)
(ziel/'data/pflanzen.js').write_text('const PFLANZEN='+json.dumps(out,separators=(',',':'))+';\n')
for q,z in (('clay_roof_tiles_03','biber'),('grass_path_2','trampelpfad')):
    for m,s,r,g in (('Diffuse','',2048,80),('nor_gl','_n',1024,85),('arm','_arm',512,80)):
        if (z,s)==('trampelpfad','_arm'): continue  # der Boden im Spiel nutzt nur Farbe und Normalen
        Image.open(S/q/f'{m}.jpg').convert('RGB').resize((r,r),Image.LANCZOS).save(ziel/f'assets/textures/ph_{z}{s}.webp',quality=g)
