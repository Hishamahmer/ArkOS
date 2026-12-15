import numpy as np, skia as sk,math
from pathlib import Path
from functools import lru_cache
from cut import *
F=Path('assets/fonts')
faces={k:sk.Typeface.MakeFromFile(str(F/(v+'.ttf'))) for k,v in dict(g='SpaceGroteskHeavy',b='BricolageHeavy',m='IBMPlexMono-Medium',c='BarlowCondensed-ExtraBold',s='ManropeHeavy').items()}
lime='baff38';red='ff705a';white='f9faf5';ink='10121b';gray='c5c7db';dark='373b4a'
def color(h,a=1):return sk.Color(int(h[:2],16),int(h[2:4],16),int(h[4:],16),max(0,min(255,int(255*a+.5))))
def smooth(x):
    x=min(max(0,x),1)
    return x*x*(3-2*x)
def ease(x):return 1-(1-min(max(0,x),1))**4
def paint(h,a=1):return sk.Paint(Color=color(h,a),AntiAlias=True)
def surface(w,h):
    buf=np.zeros((h,w,4),'uint8')
    s=sk.Surface.MakeRasterDirect(sk.ImageInfo.Make(w,h,sk.kRGBA_8888_ColorType,sk.kPremul_AlphaType),buf,4*w)
    return buf,s,s.getCanvas()
@lru_cache(None)
def shape(txt,face,track):
    ft=sk.Font(faces[face],256);ft.setSubpixel(True);ft.setLinearMetrics(True);ft.setHinting(sk.FontHinting.kNone)
    glyphs=ft.textToGlyphs(txt);widths=ft.getWidths(glyphs);paths=ft.getPaths(glyphs);x=0;letters=[];full=sk.Path()
    for ch,p,w in zip(txt,paths,widths):
        if p is not None:
            full.addPath(p,x,0);letters.append((p,x))
        x+=w+256*track
    box=full.computeTightBounds()
    return full,letters,box
audit=None
def txt(c,line,x,y,width,h=white,face='b',track=-.035,a=1,align=0,anim=1,axis=1,stretch=1):
    if a<.005 or anim<-.005:return
    track+=.054 if face=='b' else .024 if face=='g' else .014 if face=='s' else 0
    full,ls,b=shape(line,face,track)
    sc=width/b.width()
    if audit is not None and a>.10 and anim>.08:
        hgt=b.height()*sc*stretch
        left=x-align*width/2-width/2
        down=max(0.,1-ease((anim-.34)/.66))*.32*hgt
        up=max(0.,1-ease(anim/.66))*.32*hgt
        audit.append((line,left,y-hgt/2+up,left+width,y+hgt/2+down,a,anim))
    c.save();c.translate(x-align*width/2,y);c.scale(sc,sc*stretch)
    c.translate(-b.centerX(),-b.centerY())
    if anim>=1:c.drawPath(full,paint(h,a))
    else:
        for j,(p,ox) in enumerate(ls):
            u=(anim-.34*j/max(1,len(ls)-1))/.66
            if u<=0:continue
            c.save();c.translate(ox,axis*(1-ease(u))*b.height()*.32);c.drawPath(p,paint(h,a*smooth(u*1.8)));c.restore()
    c.restore()
def icon(c,which,x,y,width,h,a=1):
    raw=Path('assets/'+which+'.svg').read_text().replace('<path d=',f'<path fill="#{h}" d=').encode()
    svg=sk.SVGDOM.MakeFromStream(sk.MemoryStream(raw))
    svg.setContainerSize(sk.Size(24,24))
    c.save();c.translate(x-width*.5,y-width*.5);c.scale(width/24,width/24);svg.render(c);c.restore()
def atlas():
    # 16 signed masks for embossed hardware graphics, keycaps and the metal coin.
    ar,s,c=surface(3072,3072);sz=768
    for k in range(16):
        c.save();c.translate((k%4)*sz,(k//4)*sz);c.scale(.75,.75)
        if k==0:
            txt(c,'$',512,510,486,white,'s')
            for i in range(76):
                c.save();c.translate(512,512);c.rotate(i*360/76)
                c.drawRoundRect(sk.Rect.MakeXYWH(-4,-430,8,25 if i%4==0 else 13),3,3,paint(white));c.restore()
        if k==1:
            icon(c,'nvidia',512,417,540,white)
            txt(c,'NVIDIA',512,714,553,white,'g',-.015)
        if k==2:
            icon(c,'claude',512,512,730,white)
        if k==3:
            c.drawRoundRect(sk.Rect.MakeXYWH(482,260,60,560),23,23,paint(white))
            p=sk.Path();p.moveTo(286,474);p.lineTo(512,250);p.lineTo(738,474)
            c.drawPath(p,sk.Paint(AntiAlias=True,Color=sk.ColorWHITE,Style=sk.Paint.kStroke_Style,StrokeWidth=60,StrokeCap=sk.Paint.kRound_Cap,StrokeJoin=sk.Paint.kRound_Join))
        if k==4:txt(c,'FREE',512,512,697,white,'g',-.04,stretch=1.35)
        if k in range(5,15):txt(c,'RTYFGHCVBN'[k-5],500,510,300,white,'g')
        if k==15:txt(c,'HBM',512,512,630,white,'m',.03)
        c.restore()
    return ar
if __name__=='__main__':
    from PIL import Image
    Image.fromarray(atlas()).resize((640,640)).save('qa/glyphs.png')
