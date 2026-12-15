"""A short score for acoustic piano, Yamaha TX81Z samples, violins and drums.
All audio events are sampled performances, with edits in seconds relative to master."""
from pathlib import Path
import sys,math,functools,json,os
sys.path.insert(0,str(Path('../../video-code-studio/audio/.venv/Lib/site-packages').resolve()))
import numpy as np,scipy.signal as sg,soundfile as sf
import pyloudnorm as pyln
from scipy.ndimage import maximum_filter1d,uniform_filter1d
S=48000; N=942*1600; T=np.arange(N)/S
rng=np.random.default_rng(712)
B=60/130
mtr=pyln.Meter(S)
def bank():return np.zeros((N,2),np.float32)
def db(x):return 10**(x/20)
def rms(y):return np.sqrt(np.mean(y**2)+1e-14)
def lev(y,target):return y*db(target-mtr.integrated_loudness(y))
def flt(y,f,kind='low',n=2):
    return sg.sosfilt(sg.butter(n,f,btype=kind,fs=S,output='sos'),y,axis=0).astype('f')
@functools.lru_cache(256)
def get(name,pitch=0.,cut=0.,reverse=False):
    f=Path('assets/foley')/(name+'.wav')
    if not f.exists(): f=next(Path('assets/samples').glob(name+'.*'))
    y,s=sf.read(f,always_2d=True,dtype='float32',frames=48000*8)
    y=y[round(cut*s):].mean(axis=1)
    if reverse:y=y[::-1]
    k=2**(pitch/12)*s/S
    if k!=1:y=np.interp(np.arange(0,len(y)-1,k),np.arange(len(y)),y).astype('f')
    return y/(np.max(np.abs(y))+1.e-12)
def play(dst,snd,t,amp=1,pitch=0,dur=None,pan=0,attack=.0005,tail=.025,cut=0,reverse=False,align=False,lp=0,hp=0):
    raw=get(snd,pitch,cut,reverse)
    z=raw[:round(dur*S)] if dur else raw
    if hp:z=flt(z,hp,'high')
    if lp:z=flt(z,lp)
    z=z.copy()
    if align:t-=np.argmax(abs(z))/S
    k=min(len(z),int(S*attack))
    if k:z[:k]*=np.linspace(0,1,k)**1.25
    k=min(len(z),int(S*tail))
    if k:z[-k:]*=np.linspace(1,0,k)**1.35
    i=round(t*S)
    if i<0:z=z[-i:];i=0
    if i>=N:return
    z=z[:N-i];dest=dst[i:i+len(z)]
    dest[:,0]+=z*(amp*math.sqrt(1-pan))
    dest[:,1]+=z*(amp*math.sqrt(1+pan))
def echo(x,ds,g=.32):
    dest=x.copy()
    for i,d in enumerate(ds):
        n=int(d*S)
        dest[n:]+=x[:-n,::(-1 if i%2==0 else 1)]*g**(1+i*.56)
    return dest
def room(x,wet=.18):
    wetmix=bank()
    for i in range(2):
        n=int(S*.78)
        ir=rng.standard_normal(n)*np.exp(-np.arange(n)/(.13*S))
        ir[:1000]=0; ir=flt(flt(ir,3750),230,'high')
        ir/=np.sqrt(np.sum(ir*ir))
        wetmix[:,i]=sg.oaconvolve(x[:,i],ir)[:N]
    return x+wetmix*wet
def score():
    keys=bank(); strings=bank(); piano=bank(); bass=bank(); drums=bank(); top=bank(); lift=bank()
    vln={57:'A2',62:'D3',69:'A3',72:'C4',76:'E4'}
    def note(bus,inst,t,key,a,len_,p=0,att=.001,rel=.13,det=0):
        if inst=='v':
            index=vln;form='VlnEns_susVib_{}_v1'
        if inst=='p':
            index={24+i*12+j:l+str(i) for i in (2,3,4) for j,l in [(0,'C'),(2,'D'),(4,'E')]};form='GPiano_sus_{}_v3_rr1_Player'
        if inst=='k':
            index={12+i*12+j:l+str(i) for i in (1,2,3,4,5) for j,l in [(0,'C'),(4,'E')]};form='FMPiano_{}_vl2'
        nearest=min(index,key=lambda f:abs(f-key))
        play(bus,form.format(index[nearest]),t,a,key-nearest+det,len_,p,att,rel)
    # Dorian tint over four linked chords, with a two-beat break at the camera turn.
    harm={'g':(31,[55,62,66,69,71]),'a':(33,[57,61,64,69,71]),'b':(35,[54,59,62,66,73]),'d':(38,[54,57,62,64,69]),'e':(40,[55,59,64,66,71]),'f':(30,[54,61,64,69,73])}
    form='bgdagabdegabgadb'+'d'
    for bar,h in enumerate(form):
        t=bar*4*B+.038
        root,ch=harm[h]
        energy=[.86,.89,.92,.98,1,.98,1,.91,1,.62,.79,1,1,1,.84,1,.96][bar]
        end=bar==16
        for j,k in enumerate(ch[1:]):
            pan=[-.38,.21,-.22,.38][j]
            note(strings,'v',t-.097+j*.009,k,.18*energy,4.64*B,pan,.29,.52)
            note(strings,'v',t-.035+j*.008,k-12 if j>0 else k,.073*energy,4.46*B,-pan,.22,.54,-.12)
        for z in ([0,1.5,3] if bar%4 in [0,1] else [0,1.5,2.5]) if not end else [0]:
            for j,k in enumerate(ch[:4]):
                note(piano,'p',t+z*B+j*.007,k,(.235 if not z else .112)*energy,.62 if z else 1.55,(-.18+j*.135),.003,.34)
        seq=[0,2,3,1,4,2,3,1] if bar%2==0 else [1,2,3,4,1,3,2,4]
        for j,ix in enumerate(seq):
            if (bar==7 and j>=4) or (bar==9 and j>2) or (end and j>1):continue
            note(keys,'k',t+B*j/2+.004*(j%2),ch[ix]+(12 if ix<2 else 0),(.13 if j%3 else .205)*energy,.38,.52*math.sin(j*2.8),.002,.29)
        # Held bass, smaller delayed replies, octave pickup.
        for z,ng,vel,dur in [(0,0,.67,1.3),(1.5,0,.57,1.12),(2.88,0,.59,.7),(3.63,12,.27,.34)]:
            if end and z:break
            if bar in [7,9] and z>1.5:continue
            play(bass,'Sub Bass C',t+z*B,vel,root+(-12 if root>=40 else 0)-36,(1.78 if end else dur)*B,tail=.095,attack=.014)
            note(bass,'k',t+z*B,root+12,.36*vel,dur*B,0,.003,.16)
        if bar==9:continue
        for j in ([0,1.5,2,3.5] if bar%2==1 else [0,1.5,3]):
            if (bar==7 and j>1.5) or (end and j):break
            play(drums,'Kick Punchy',t+j*B,.85 if j==0 else .70,-.3,.42,tail=.15)
            play(drums,'Kick Electronic',t+j*B,.24,.35,.104,tail=.042)
        if end:continue
        for j in [1,3]:
            if bar==7 and j==3:break
            play(drums,'Snare Tight',t+j*B+.004,.315,1.15,.25,-.045,tail=.122)
            play(drums,'Clap Studio',t+j*B-.009,.24,1.6,.235,.18,tail=.09)
        for j in range(16):
            if bar==7 and j>8:break
            at=t+B*j/4+(.013 if j%2 else 0)+rng.normal(0,.002)
            if j%2==0:play(top,'Hat Closed Tight',at,.137 if j%4==2 else .071,rng.choice([-1,0,1]),.085,.14,tail=.055,hp=2800)
            if j%2:play(top,'Shaker',at-.023,.085 if j%4==3 else .07,1,.13,-.24,tail=.045,hp=1500)
            if j in [6,14] and bar>1:play(top,'Hat Open Analog',at,.074,.5,.26,-.23,tail=.13)
    for t in [0.02,2.84,6.85,10.02,14.40,19.13,20.72,24.21,26.5,29.56]:
        play(lift,'cym_reverse_1500ms',t,.19,6 if t<16 else 10,align=True,hp=520)
        play(lift,'timp_F_thump',t,.37,-1.9,align=True)
    swing=(T-.038)%B
    pump=(1-.37*np.exp(-swing/.086))[:,None]
    layers=[(room(echo(keys,[B*.75,1.5*B,2.25*B]),.19),-27.3),(room(piano,.22),-25.6),(room(strings,.31),-25.4),(bass,-24.4)]
    for bar in [0,2,4,5,6,8,10,11,12,13,14,15]:
        for beat in [1,2,3]:
            if beat==3 and bar%2==0 or beat==2 and bar%2: continue
            play(drums,'Kick Deep',.038+(bar*4+beat)*B,.54,1,.41,tail=.18)
    chord=sum(lev(x,l) for x,l in layers)*(1-.54*np.exp(-swing/.106))[:,None]
    beat=lev(drums,-22.5)+lev(flt(top,12000),-33)+lev(lift,-34)
    y=(chord+beat).astype('f')
    y-=flt(flt(y,4200),1150,'high')*.24
    y=flt(y,35,'high')
    y*=np.interp(T,[0,3.7,7,12,14.15,14.44,15.6,17.55,18.76,19.1,20.6,20.8,24,26.3,26.6,29.6,30.51,31.37],[.95,.96,1,1,.7,1.09,1,.62,.46,.92,.93,1.12,1,.79,.99,1.05,.93,0])[:,None]
    y=lev(y,-21.7)
    sf.write('audio/score.wav',y,S,subtype='PCM_24')
    return y
def foley():
    bus=bank();amb=bank();cues=[]
    for nm,t,d,a in [('bed_hum_network',0,9.2,.011),('bed_hum_network',9,11.5,.006),('bed_hum_network',20.6,10.8,.012)]:
        play(amb,nm,t,a,dur=d,attack=.2,tail=.3,hp=72)
    def on(t,nm,level,st=0,pan=0,**kwargs):
        if nm.startswith('Whoosh'):
            i=round(t*100)
            nm='air_dive' if i%3 else 'air_pull'
            kwargs['hp']=68
            level+=.5
            st+=3.5*math.sin(i)
            play(bus,'Cloth Rustle',t-.03,db(-24),st*.52,pan=-pan,align=True,hp=350,reverse=i%2==1)
            if i in [288,679,906,1446,1906,2421]: play(bus,'Whoosh Dark',t,db(-27),1.6,pan=.045,align=True,hp=58)
        if nm=='marker_stroke':level-=6
        cues.append({'t':t,'kind':nm})
        play(bus,nm,t,db(level),st,pan=pan,align=True,**kwargs)
    on(.127,'Whoosh',-18,12,-.05,hp=100)
    on(.23,'snap_lo',-24,2)
    on(.985,'shutter',-16,-4,-.17)
    on(1.486,'Page Turn',-16,6,.34)
    on(1.497,'card_1',-21,5,.2,hp=210)
    on(1.965,'shutter',-20,2,-.21)
    on(2.49,'Page Turn',-19,9,-.32)
    on(2.88,'Whoosh Dark',-17,15,.12,hp=84)
    on(3.08,'snap_hi',-20,-2,.08)
    on(3.96,'Whoosh',-16,12,.12,hp=100)
    on(4.46,'Cloth Rustle',-24,4,.08,hp=200)
    on(5.464,'Page Turn',-19,-3,-.27)
    on(5.466,'key_return',-19,-4,.25,dur=.143,hp=240)
    for j in range(5):on(5.87+j*.081,'key_return',-25+j%3,[-1,4,-3,2,0][j],.08*j-.17,dur=.14,hp=270)
    on(6.79,'Whoosh Dark',-15,12,hp=61)
    on(7.55,'Whoosh',-20,8,-.12,hp=120)
    on(8.95,'Page Turn',-17,3,-.16)
    on(9.27,'card_2',-19,0,-.22)
    on(9.51,'card_1',-19,1,.19)
    on(9.88,'card_3',-18,-1,-.13)
    on(10.19,'shutter',-22,1)
    on(11.05,'Whoosh',-17,10,.17,hp=80)
    on(11.99,'Page Turn',-20,6)
    on(12.72,'shutter',-16,-2,.05)
    on(13.89,'Whoosh',-19,14,hp=90)
    on(14.46,'sig3_padlock_shackle',-24,3,.03)
    on(15.17,'Cloth Rustle',-18,-3,-.24,hp=125)
    on(15.71,'shutter',-17,-5)
    on(16.43,'marker_stroke',-16,-5,.07)
    on(17.51,'Page Turn',-19,5,-.12)
    on(17.72,'card_1',-19,-1)
    on(18.11,'card_3',-20,2,.28)
    on(19.06,'Whoosh Dark',-17,18,.05,hp=71)
    on(19.081,'Book Close',-16,1,-.09,hp=105)
    on(19.1,'card_2',-21,6,.17,hp=430)
    on(19.57,'shutter',-20,3)
    on(20.64,'Whoosh',-16,10,hp=83)
    on(21.81,'Metal Latch',-23,-3,-.07)
    for t in [22.23,22.56,22.87,23.22,23.55,23.83]:
        on(t,'snap_lo',-25,rng.choice([0,-2,3,5]),.14*math.cos(t*22))
    on(24.21,'Whoosh Dark',-17,14,hp=73)
    on(24.76,'Metal Latch',-18,-4,.14)
    on(24.88,'sig3_padlock_shackle',-24,2,.15)
    for j in range(8):
        on(24.84+.054*j+.002*j*j,'snap_hi',-33-1.7*math.sin(j*1.6),4-j*.44,-.10+j*.02,dur=.051,hp=380)
    for j in range(3):
        on(25.49+j*.246,'snap_lo',-22+j*1.2,2-j*1.9,-.29+.29*j,hp=105)
        on(25.49+j*.246,'Metal Latch',-25+j,1.5-j*2.2,-.29+.29*j,hp=320)
    on(26.42,'Page Turn',-19,6)
    on(26.65,'Book Close',-23,-2)
    on(28.91,'Whoosh',-21,9,hp=110)
    on(29.64,'Metal Latch',-18,-2)
    on(30.16,'snap_lo',-20,3)
    y=room(flt(bus,53,'high'),.09)+amb
    y[-12000:]*=np.linspace(1,0,12000)[:,None];y[:700]*=np.linspace(0,1,700)[:,None]
    sf.write('audio/foley.wav',y,S,subtype='PCM_24')
    Path('audio/foley-cues.json').write_text(json.dumps(dict(fps=30,events=cues),indent=2))
    return y
def main():
    v=sf.read('audio/voice.wav',dtype='float32')[0]
    v=lev(np.column_stack((v,v)),-16.6)
    m=score() if 'score' in sys.argv else sf.read('audio/score.wav',dtype='float32')[0]
    fx=foley()
    side=uniform_filter1d(maximum_filter1d(np.abs(v[:,0]),int(.17*S)),int(.155*S))
    m*=1-np.minimum(.245,.66*side[:,None])
    fx=lev(fx,-26.9)
    for name,z in [('Voice',v),('Score',m),('FX',fx)]:print(name,round(mtr.integrated_loudness(z),1),np.max(abs(z)))
    # Open up the existing left and right arrangement above the bass.
    # Only the side component changes. The dry lead and mono fold remain centred.
    accompaniment=m+fx
    wide=(accompaniment[:,0]-accompaniment[:,1])*.5
    wide=sg.sosfiltfilt(sg.butter(2,130,'high',fs=S,output='sos'),wide)
    full=v+accompaniment+.81*np.column_stack([wide,-wide]).astype('f')
    for x in range(3):
        full=lev(full,-14.52)
        pk=maximum_filter1d(np.max(abs(full),axis=1),int(.035*S))
        envelope=uniform_filter1d(np.minimum(1,.815/np.maximum(pk,.001)),int(.027*S))
        full*=envelope[:,None]
    print('Mix',mtr.integrated_loudness(full),np.max(abs(full)),flush=True)
    sf.write('audio/mix.wav',full,S,subtype='PCM_24')
if __name__=='__main__':main()
