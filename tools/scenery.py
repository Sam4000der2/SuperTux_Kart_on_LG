"""Small static track additions. Pack all surfaces into one material per course."""
from math import cos, sin, pi
from random import Random
import numpy as np
from PIL import Image, ImageDraw, ImageFont

WHITE = (24, 152, 40, 168)
GATE = (8, 8, 1016, 132)
ARROW = (64, 144, 312, 268)
FLAG = (328, 144, 456, 400)
PINE = (472, 144, 720, 464)
PALM = (728, 144, 1016, 464)
CACTUS = (8, 472, 248, 728)
CRYSTAL = (264, 472, 508, 728)
BALLOON = (520, 472, 760, 792)
STAR = (784, 480, 1008, 704)
CLOUD = (8, 808, 760, 1008)
STRIP = (8, 288, 312, 368)


def atlas(font):
    img = Image.new('RGBA', (1024, 1024))
    g = ImageDraw.Draw(img)
    g.rectangle((12, 144, 52, 180), 'white')
    ink, gold, snow = '#102347', '#ffcf2b', '#fffcef'
    g.rounded_rectangle(GATE, 22, ink)
    g.rounded_rectangle((14, 14, 1010, 126), 17, '#1571a6')
    g.rounded_rectangle((20, 20, 1004, 120), 12, '#103865')
    for start in [32, 860]:
        for x in range(5):
            for y in range(4):
                xx, yy = start+25*x, 20+25*y
                g.rectangle((xx, yy, xx+25, yy+25), snow if (x+y)%2 else ink)
    for y, col in [(73, '#fe5315'), (66, gold)]:
        g.text((512, y), 'SuperTuxKart', font=ImageFont.truetype(str(font), 76),
               anchor='mm', fill=col, stroke_width=3, stroke_fill=ink if y==73 else col)
    g.rounded_rectangle(ARROW, 16, ink, 'white', 6)
    for x in [80,154,228]:
        g.polygon([(x,159),(x+34,159),(x+69,206),(x+34,253),(x,253),(x+34,206)],gold)
    g.rectangle(STRIP, '#ee3247')
    for i in range(4):
        g.rectangle((8+76*i,288,46+76*i,368),snow)
    g.polygon([(329,400),(329,171),(359,145),(455,145),(455,341)],snow)
    g.polygon([(336,389),(336,176),(360,153),(449,153),(449,334)],'#f33544')
    for j in range(3):
        y=177+j*50
        g.polygon([(347,y),(394,y+24),(438,y),(438,y+22),(394,y+46),(347,y+22)],snow)
    g.rectangle((580,325,610,464),'#674737')
    for y,w in [(302,124),(224,98),(145,68)]:
        g.polygon([(596,y),(596-w,y+124),(596,y+148),(596+w,y+124)],'#075647')
        g.polygon([(596,y),(596-w,y+124),(574,y+113),(596,y+130),(626,y+103),(596+w,y+124)],'#1ca15f')
        g.polygon([(596,y),(596-w,y+124),(574,y+113)],'#72cd47')
    g.polygon([(876,464),(838,464),(856,338),(886,242),(898,242),(878,337)],'#704332')
    for y in range(260,451,21):
        x=884-int((y-260)*.18)
        g.line((x-5,y,x+12,y+4),'#d68b3d',7)
    for dx,dy in [(-156,66),(123,85),(-111,-59),(121,-56),(-74,124),(49,146)]:
        g.polygon([(891,253),(889+dx*.5,210+dy*.5),(891+dx,253+dy),(881+dx*.5,258+dy*.5)],'#087746')
        g.polygon([(891,253),(889+dx*.5,210+dy*.5),(891+dx,253+dy),(889+dx*.5,228+dy*.5)],'#98de37')
    for x,y,z in [(130,500,728),(53,557,645),(206,533,604)]:
        g.rounded_rectangle((x-23,y,x+23,z),20,'#237158')
        g.rounded_rectangle((x-15,y+5,x+6,z-2),10,'#86cc49')
        g.line((x,z-20,130,z-20),'#519537',32)
    for x,y,w in [(391,475,48),(454,567,42),(320,587,47)]:
        g.polygon([(x-w,728),(x-w,y+64),(x,y),(x+w,y+64),(x+w,728)],'#ae2259')
        g.polygon([(x-w,y+64),(x,y),(x+w,y+64),(x+12,y+84)],'#ffde65')
        g.polygon([(x-w,728),(x-w,y+64),(x+12,y+84),(x,728)],'#ff662e')
    g.rectangle((618,748,662,789),'#834529')
    for x in (616,664):
        g.line((x,703,x,759),ink,4)
    for w,col in [(117,'#b02445'),(95,'#ff5535'),(68,snow),(38,'#ffb620')]:
        g.ellipse((640-w,475,640+w,678),col)
        g.polygon([(640-w,578),(640-w*.32,730),(640+w*.32,730),(640+w,578)],col)
    g.polygon([(896+sin(i*pi/5)*(109 if i%2==0 else 51),595-cos(i*pi/5)*(109 if i%2==0 else 51))
               for i in range(10)],gold,snow,6)
    for y,col in [(18,'#c9eeff'),(0,'#fffef3')]:
        for x,r in [(119,81),(231,104),(355,121),(487,93),(602,70),(695,41)]:
            g.ellipse((x-r,977-1.37*r+y,x+r,978+y),col)
    return img


def decorate(key, path, vertices):
    rng = Random(key)
    n = len(path)
    tangent = np.roll(path[:,:2],-4,axis=0)-np.roll(path[:,:2],4,axis=0)
    tangent /= np.maximum(.001,np.linalg.norm(tangent,axis=1)[:,None])
    up=np.array([0.,0.,1.])
    def quad(base, right, vertical, rect=WHITE, tint=(1,1,1)):
        a,b,c,d=rect
        pts=[(*base,a/1024,1-d/1024,*tint),(*(base+right),c/1024,1-d/1024,*tint),
             (*(base+right+vertical),c/1024,1-b/1024,*tint),(*(base+vertical),a/1024,1-b/1024,*tint)]
        vertices.extend(pts[i] for i in (0,1,2,0,2,3))
    def frame(i):
        x,y=tangent[i%n]
        return path[i%n,:3],np.array([y,-x,0.]),np.array([x,y,0.]),path[i%n,3]
    tint={'startrack':(.51,.32,1),'gownsbow':(.95,.24,.68),'islandtrack':(.08,.84,.83),
          'beach':(.1,.77,1),'volcano':(1,.34,.06),'littlevolcano':(1,.34,.06),
          'subseatrack':(.35,.9,1),'sandtrack':(.96,.54,.08)}.get(key,(1,.15,.23))
    # A two-sided start gantry and banded posts.
    p,r,f,w=frame(0)
    span=w+1.25
    high=3.45 if key=='subseatrack' else 4.65
    for side in (-1,1):
        a=p+r*span*side
        for axis,normal in [(r,f),(f,r),(-r,-f),(-f,-r)]:
            edge=a-axis*.26+normal*.26
            quad(edge-up*1.25,axis*.52,up*1.6,WHITE,(.08,.16,.3))
            quad(edge+up*.35,axis*.52,up*1.5,WHITE,tint)
            quad(edge+up*1.85,axis*.52,up*(high-.7),WHITE,(.08,.16,.3))
        quad(p+f*.24*side+r*span*side+up*high,-2*r*span*side,up*(span*.26),GATE)
    # Position markers on the OUTSIDE of turns. Reject props on other lanes
    # at hairpins and crossings, before the mesh is packed.
    for i in range(17,n-12,9):
        p,r,f,w=frame(i)
        curve=float(tangent[(i+7)%n]@r[:2]-tangent[i-7]@r[:2])
        side=-1 if curve>0 else 1
        sharp=abs(curve)>.32
        if not sharp and i%3: continue
        a=p+r*side*(w+.98)
        if np.any(np.linalg.norm(path[:,:3]-a,axis=1)<path[:,3]+.28): continue
        quad(a-r*.055-up*1.1,r*.11,up*(1.93 if sharp else 2.45),WHITE,(.16,.22,.33))
        if sharp:
            quad(a+r*side+up*.82,-2*r*side,up,ARROW)
        else:
            quad(a+up*1.18,r*side*.94,up*1.95,FLAG)
    # Give open courses a readable edge even where there is no painted road.
    if key in ['olivermath','sandtrack','geekopeak','bsodcastle']:
        for i in range(0,n,5):
            p,r,f,w=frame(i)
            q,s,_,v=frame(min(n,i+5))
            for side in (-1,1):
                a=p+side*w*r+up*(.08+side*w*path[i,4])
                b=q+side*v*s+up*(.08+side*v*path[(i+5)%n,4])
                quad(a,b-a,r*side*.36,STRIP)
    props={'lighthouse':PINE,'race':PINE,'tuxtrack':PINE,'beach':PALM,'islandtrack':PALM,
           'sandtrack':CACTUS,'volcano':CRYSTAL,'littlevolcano':CRYSTAL,'geekopeak':CRYSTAL,
           'bsodcastle':CRYSTAL,'startrack':STAR,'gownsbow':STAR}
    prop=props.get(key)
    if prop:
        for i in range(6,n,13):
            p,r,f,w=frame(i)
            side=rng.choice([-1,1])
            a=p+r*side*(w+rng.uniform(3.2,7.5))
            if np.any(np.linalg.norm(path[:,:3]-a,axis=1)<path[:,3]+2.7): continue
            if prop==STAR:
                quad(a+up*rng.uniform(2,7),r*2,up*2,STAR)
            else:
                h=rng.uniform(5,9) if prop in (PALM,PINE) else rng.uniform(3.4,6.2)
                for axis in [(r+f*.42)*.92,(f-r*.42)*.92]:
                    quad(a-axis*h*.4-up*1.7,axis*h*.8,up*h,prop)
    if key in ['race','tuxtrack','beach','lighthouse','sandtrack','islandtrack','gownsbow']:
        center=path[:,:3].mean(axis=0)
        for i in range(18):
            angle=2*pi*i/18
            r=np.array([cos(angle),-sin(angle),0])
            f=np.array([sin(angle),cos(angle),0])
            if key not in ('lighthouse','islandtrack','gownsbow') and i%2:
                quad(center+f*165-r*36+up*rng.uniform(4,23),r*72,up*20,CLOUD)
            if i%4==0:
                quad(center+f*96-r*5+up*rng.uniform(10,26),r*10,up*14,BALLOON)
    if key in ['startrack','gownsbow']:
        center=path[:,:3].mean(axis=0)
        for i in range(180):
            angle=rng.random()*pi*2
            r=np.array([cos(angle),-sin(angle),0])
            f=np.array([sin(angle),cos(angle),0])
            size=rng.uniform(.25,1.8)
            quad(center+f*170+up*rng.uniform(-15,65),r*size,up*size,STAR)


def particles(icons):
    """Precompute soft edges, highlights and glow instead of per-pixel shader work."""
    img=Image.new('RGBA',(512,512))
    y,x=np.mgrid[-1:1:128j,-1:1:128j]
    r=np.hypot(x,y)
    def tile(slot,color,alpha):
        pixels=np.empty((128,128,4),float)
        pixels[:,:,:3]=color
        pixels[:,:,3]=alpha*np.clip((.985-r)*50,0,1)
        img.paste(Image.fromarray((np.clip(pixels,0,1)*255).astype('uint8')),((slot%4)*128,slot//4*128))
    def ring(radius,width):
        return np.exp(-((r-radius)/width)**2)
    def glow(a,b,size):
        return np.exp(-((x-a)**2+(y-b)**2)/size**2)
    tile(0,1,(1-r)**2)
    # Shield dome with a double rim, reflected light and a faint interior.
    edge=ring(.91,.022)+ring(.83,.013)*.34
    shine=glow(-.47,-.54,.18)+glow(-.16,-.75,.065)
    tile(1,np.stack((.09+edge+shine,.75+shine,1+0*r),axis=2),
         .07+.32*r**4+.54*edge+.7*shine+.18*ring(.88,.09))
    tile(2,1,np.clip((1-np.sqrt(abs(x))-np.sqrt(abs(y)))*6,0,1)+glow(0,0,.25)*.8)
    tile(3,1,ring(.84,.056)+ring(.63,.13)*.32)
    light=glow(-.27,-.32,.37)
    spec=glow(-.36,-.45,.115)+glow(-.1,-.38,.05)
    tile(4,np.stack((.16+.5*light+ring(.82,.05),.04+.18*light+ring(.84,.08),
                     .28+.67*light+ring(.75,.16)),axis=2)+spec[:,:,None],np.clip((.88-r)*45,0,1))
    # A tapered jet with a white-hot core. The first row is the nozzle.
    jet=np.clip(1-abs(x)/np.maximum(.025,(1-y)*.34),0,1)
    tile(5,1,jet*np.clip((y+.97)*5,0,1))
    tile(6,1,np.clip((.94-r)*28,0,1))
    g=ImageDraw.Draw(img)
    g.polygon([(448+sin(i*pi/5)*(56 if not i%2 else 26),194-cos(i*pi/5)*(56 if not i%2 else 26))
               for i in range(10)],'#ffda31','#fffef2',5)
    # Keep all item effects in the same texture and draw call.
    for slot, name in enumerate(icons, 8):
        icon = Image.open(name).convert('RGBA')
        icon.thumbnail((120, 120), Image.Resampling.LANCZOS)
        img.paste(icon, (slot%4*128+(128-icon.width)//2, slot//4*128+(128-icon.height)//2))
    return img
