"""Zweigkarten für die Baumkronen: assets/textures/laub_zweige.webp, vier Zweige in einem Bild (2 x 2).

Aufruf: python3 zweige.py QUELLORDNER, darin tree_small_02/alpha.png und tree_small_02/textures/tree_small_02_leaves_diff_2k.jpg
(Poly Haven, Tree Small 02, CC0). Jedes Blatt ist ein fotografiertes Blatt aus dieser Karte, einzeln gedreht, verkürzt und getönt.
"""
import math,random,sys
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
S=Path(sys.argv[1])/'tree_small_02';ZIEL=Path(__file__).resolve().parents[2]/'assets/textures/laub_zweige.webp'
KACHEL=512;UE=2;N=KACHEL*UE  # UE: Überabtastung

def blaetter():
    """Schneidet die Blätter frei und legt sie waagerecht, Stiel links, 256 x 128."""
    bild=Image.open(S/'textures/tree_small_02_leaves_diff_2k.jpg').convert('RGB')
    a=np.array(Image.open(S/'alpha.png').convert('L').resize(bild.size))>128
    a[:,1160:]=False;a[1340:,900:]=False  # rechts liegen Rinde und Stiele
    kern=nd.distance_transform_edt(a)>34
    voll=(nd.distance_transform_edt(~kern)<32)&a
    marken,_=nd.label(voll);aus=[]
    for i,s in enumerate(nd.find_objects(marken),1):
        y,x=np.nonzero(marken==i)
        if not 9000<len(x)<45000:continue
        m=np.array([x.mean(),y.mean()]);w,v=np.linalg.eigh(np.cov(x-m[0],y-m[1]))
        l,b=4.1*math.sqrt(w[1]),4.0*math.sqrt(w[0])
        if not 1.4<l/b<2.6:continue
        e=v[:,1]*(1 if v[0,1]<0 else -1);q=np.array([-e[1],e[0]])  # Stiel liegt in der Vorlage rechts
        if np.asarray(bild)[y,x].mean()<65:continue  # Stielreste auf Schwarz
        # Eigener Umriss mit Spitze. So fallen die ausgefransten Ränder der Vorlage weg.
        t=(np.arange(256)+.5)/256;halb=np.sin(math.pi*t**.86)**.8*(1-.28*t)*1.06
        yy=((np.arange(128)+.5)/64-1)[:,None];xx=(t*2-1)[None,:]
        X=m[0]+xx*e[0]*l*.44+yy*q[0]*b*.40;Y=m[1]+xx*e[1]*l*.44+yy*q[1]*b*.40
        rgb=np.stack([nd.map_coordinates(np.asarray(bild)[...,k].astype(np.float32),[Y,X],order=1) for k in range(3)],-1)
        zahn=1+.035*np.sin(t*2*math.pi*17)
        alpha=np.clip((halb*zahn-np.abs(yy))*64+.5,0,1)*255
        aus.append(Image.fromarray(np.dstack([rgb,alpha]).clip(0,255).astype('uint8'),'RGBA'))
    return aus

def zweig(r,blatt):
    bild=Image.new('RGBA',(N,N),(0,0,0,0));stiele=[];laub=[]
    def trieb(x,y,w,l,d,tiefe):
        n=max(3,int(l/(27*UE)));seite=r.choice((-1,1))
        for i in range(n):
            x2=x+math.cos(w)*l/n;y2=y-math.sin(w)*l/n;stiele.append((x,y,x2,y2,d*(1-.6*i/n)))
            x,y=x2,y2;w+=r.uniform(-.13,.13);seite=-seite;f=(i+1)/n
            if tiefe<2 and i>=(1 if tiefe==0 else 0) and i<n-1 and (tiefe==0 or r.random()<.5):
                trieb(x,y,w+seite*r.uniform(.55,.95),l*(.60-.30*f if tiefe==0 else .5)*r.uniform(.85,1.15),d*.55,tiefe+1)
            if tiefe or f>.45:laub.append((x,y,w-seite*r.uniform(.5,1.15),r.uniform(42,60)*UE*(1-.2*f)))
        for k in (-.5,.05,.55):laub.append((x,y,w+k+r.uniform(-.15,.15),r.uniform(36,54)*UE))
    trieb(N*.5,N*.985,math.pi/2+r.uniform(-.06,.06),N*.68,4.6*UE,0)
    z=ImageDraw.Draw(bild)
    for x,y,u,v,d in stiele:z.line((x,y,u,v),fill=(96,82,58,255),width=max(2,round(d)))
    r.shuffle(laub)
    rand=14*UE;laub=[(x,y,w,l) for x,y,w,l in laub if all(rand<p<N-rand for p in (x,y,x+math.cos(w)*l,y-math.sin(w)*l))]
    for i,(x,y,w,l) in enumerate(laub):
        hinten=1-i/len(laub);b=l*.5*r.choice((1,.95,.85,.7,.5,.35))  # viele Blätter stehen schräg zum Betrachter
        c=r.choice(blatt).resize((round(l),max(5,round(b))),Image.LANCZOS)
        t=np.asarray(c).astype(np.float32);hell=r.uniform(.8,1.2)*(1-.42*hinten);gelb=r.random()**3
        t[...,:3]*=np.array([1.72+.34*gelb,1.68+.06*gelb,1.06-.2*gelb])*hell
        c=Image.fromarray(t.clip(0,255).astype('uint8'),'RGBA')
        flach=Image.new('RGBA',(2*c.width,2*c.width),(0,0,0,0));flach.paste(c,(c.width,c.width-c.height//2))
        flach=flach.rotate(math.degrees(w),Image.BICUBIC);o=(round(x)-c.width,round(y)-c.width)
        # Schatten des Blatts auf dem, was darunter liegt
        schatten=flach.getchannel('A').filter(ImageFilter.GaussianBlur(3*UE)).point(lambda p:p*.5)
        unten=bild.getchannel('A');dunkel=Image.new('L',(N,N),0);dunkel.paste(schatten,(o[0]+2*UE,o[1]+5*UE))
        rgb=Image.composite(Image.new('RGB',(N,N),(18,24,8)),bild.convert('RGB'),dunkel);rgb.putalpha(unten);bild=rgb
        ebene=Image.new('RGBA',(N,N),(0,0,0,0));ebene.paste(flach,o);bild=Image.alpha_composite(bild,ebene)
    return bild.resize((KACHEL,KACHEL),Image.LANCZOS)

if __name__=='__main__':
    blatt=blaetter();print(len(blatt),'Blätter');r=random.Random(1520);ganz=np.zeros((2*KACHEL,2*KACHEL,4),'uint8')
    for i in range(4):
        k=np.asarray(zweig(r,blatt)).copy();k[:3]=k[-3:]=0;k[:,:3]=k[:,-3:]=0
        # Farbe über den Rand hinaus fortsetzen, sonst säumt Schwarz die Blätter in den kleineren Stufen.
        idx=nd.distance_transform_edt(k[...,3]<100,return_distances=False,return_indices=True);k[...,:3]=k[idx[0],idx[1],:3]
        print('Kachel',i,'deckt',round(float((k[...,3]>128).mean()),2),'Farbe',k[k[...,3]>128][:,:3].mean(0).round())
        ganz[i//2*KACHEL:(i//2+1)*KACHEL,i%2*KACHEL:(i%2+1)*KACHEL]=k
    Image.fromarray(ganz).save(ZIEL,quality=84,exact=True,alpha_quality=90);print(ZIEL.stat().st_size)
