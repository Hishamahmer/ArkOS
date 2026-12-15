"""48 kHz stereo bus. Per line gain, dynamic sibilance control, vocal key and lookahead true-peak headroom."""
from score import *
from scipy.ndimage import maximum_filter1d,uniform_filter1d
import pyloudnorm as py
import sys
meter=py.Meter(R)
db=lambda g:10**(g/20.)
to_db=lambda x:20*np.log10(np.maximum(1.e-11,x))
def loud(x):return float(meter.integrated_loudness(x))
def stereo(y):return np.repeat(y[:,None],2,axis=1)
def norm(y,lv):return y*db(lv-loud(y))
def peak(y):return np.max(np.abs(y))
def softlim(y,lv=-2.,lk=.008,rl=.044):
    p=np.max(abs(y),axis=1)
    win=maximum_filter1d(p,int((lk+rl)*R),origin=int((rl-lk)*R/2)-1)
    diff=to_db(win)-lv
    comp=np.where(diff>1,diff,np.where(diff>-1,(diff+1)**2*.25,0.))
    gain=uniform_filter1d(db(-comp),int(lk*R*1.8))
    return y*gain[:,None]
def source(f):
    a,sr=sf.read(f,always_2d=True)
    if sr!=R:
        from math import gcd
        z=gcd(R,sr)
        a=sig.resample_poly(a,R//z,sr//z,axis=0)
    return a
def save(path,y):
    sf.write('mix/'+path+'.wav',y,R,'PCM_24')
    print(path, 'LUFS %.2f peak %.2f dBFS'%(loud(y),to_db(peak(y))),flush=True)
VO=np.zeros((N,2))
for i,tm,line in speech:
    y=source('assets/audio/v%02d.wav'%i).ravel()
    y=filt(y,76,'highpass',3)
    y=y-.14*filt(y,[223,465],'bandpass')+.078*filt(y,[1600,3730],'bandpass')
    top=filt(y,[5560,11400],'bandpass')
    rms=np.sqrt(abs(uniform_filter1d(top*top,940)))
    y-=.28*top*np.clip((rms-.013)/.05,0,1)
    rms=np.sqrt(abs(uniform_filter1d(y*y,2360)))
    comp=db(-.47*np.maximum(0,to_db(rms)+19.5))
    y*=np.clip(comp,.54,1.)
    v=norm(stereo(y),-16.95+(.45 if i in (0,1,8,16,18) else 0))
    mixin(VO,starts[i],v)
VO=softlim(VO,-3.7)
VO=norm(VO,-17.3)
save("Voice",VO)
# Actual recordings only on the effects busses. No decorative punctuation on title changes.
FX=np.zeros((N,2));air=np.zeros_like(FX)
sources={};foley=[]
def sound(name,event,pos,seek,window,target,rate=1.,pan=0.,high=90,low=12500,fi=.018,fo=.075,atm=False):
    if name not in sources:sources[name]=source('assets/audio/'+name+'.mp3')
    a=sources[name]
    data=a[int(seek*R):int((seek+window)*R)]
    if rate!=1.:data=sig.resample_poly(data,100,round(rate*100),axis=0)
    data=filt(data,[high,low],'bandpass')
    if data.shape[1]==1:data=stereo(data[:,0])
    x=np.arange(len(data))/R
    data*= (attack(x,fi)*release(x,fo))[:,None]
    data*=db(target)/peak(data)
    mixin(air if atm else FX,pos,data,1.,pan)
    loudest=pos+np.argmax(np.max(abs(data),axis=1))/R
    foley.append(dict(sound=name,event=event,start=pos,end=round(pos+len(data)/R,4),peak=round(loudest,4),gain=target,speed=rate,pan=pan,source_in=seek,source_duration=window))
sound('room','Hardware room under the floating chip',0,.4,3.3,-37,.90,-.22,110,4900,.034,.73,True)
sound('coin','First pair of spinning coins',.015,.04,1.11,-21.2,.81,-.24,350,10700,.007,.28)
sound('fall','Second group passes the package',1.284,1.44,1.19,-24,.88,.31,360,9700,.012,.16)
sound('keys','Keys depress under the prompt',2.795,.96,.858,-23.4,1.,-.18,115,7900,.008,.051)
sound('press','Send key bottoms out',3.736,0,.423,-16,.85,.03,64,9600,.001,.073)
sound('press','Keycap sinks and changes legend',4.368,.0,.293,-23.5,1.09,.079,70,7600,.002,.06)
sound('room','Cooling behind the socket',5.819,.3,1.64,-34,.85,.16,165,5100,.33,.32,True)
sound('coin','Coin touches socket ring',6.553,2.182,.571,-16.5,.76,.11,185,8670,.009,.17)
sound('fan','Machine room tracking shot',6.97,19.2,5.01,-29,.88,-.12,65,7350,.29,.51,True)
sound('room','Air rush along racks',7.127,2.,3.81,-31.5,1.11,.34,140,8230,.76,.63,True)
sound('coins','First run of coins on rails',10.137,.03,1.01,-23.1,.82,.36,340,8600,.018,.211)
sound('coins','Second run crosses the rails',11.31,1.236,.96,-24,.79,-.31,320,9270,.022,.087)
sound('fan','Inside the processor rack',12.46,34.,5.1,-35,.85,.19,80,4370,.42,.53,True)
sound('ram','Lift the die off its carrier',15.099,9.62,.817,-23.4,.8,.16,80,5408,.067,.14)
sound('ram','Lower the die',16.353,7.21,.466,-25.2,.72,-.11,88,4630,.03,.09)
sound('ram','Seat the press',16.776,1.46,.372,-15.7,.73,0,64,7400,.015,.16)
sound('coin','Claude token turns on its edge',18.29,3.68,1.424,-23,.81,-.22,230,7630,.009,.28)
sound('room','Ventilation under the metal plate',20.5,.8,7.8,-36,.70,.22,86,4810,.36,.88,True)
sound('ram','Plungers descend',20.81,10.01,2.303,-33,.69,.12,92,4322,.45,.58)
sound('coins','Back row empties',21.28,2.28,1.16,-25.5,.77,-.37,427,8200,.05,.245)
sound('fall','Front row settles',23.496,3.76,1.25,-25.5,.91,.21,385,8620,.014,.28)
sound('ram','Return stroke as stacks rise',25.414,15.64,3.588,-33.2,.78,-.11,90,3590,.46,.37)
sound('coins','First row rises',25.396,3.18,1.38,-25.7,.89,.25,320,8435,.067,.287)
sound('coins','Stack compresses',27.386,6.23,1.55,-24.7,.81,-.31,325,8600,.031,.27)
sound('fall','Last stack tops out',29.293,5.04,1.68,-27,.78,.23,289,9270,.15,.232)
sound('coin','Turning the token',31.738,.04,1.08,-20.8,1.075,-.19,302,9190,.017,.23)
sound('room','Machine room returns',32.774,1.2,4.23,-33.6,.79,-.23,81,5050,.29,.8,True)
sound('coins','Anthropic stacks rebound',32.843,8.04,1.73,-24,.87,.19,349,10370,.059,.24)
sound('fan','Pass the chip array',35.67,45.2,2.14,-30,1.05,.15,107,6300,.43,.4,True)
sound('dirt','Blade meets the pile',38.782,.172,.86,-16.8,.79,-.24,89,10385,.027,.14)
sound('fall','Metal pieces scatter on impact',38.974,4.14,.972,-20.7,.77,.34,130,9740,.014,.13)
sound('sand','Last grains settle',39.745,0,.714,-25.4,.82,.13,320,9900,.021,.23)
Path("mix/placements.json").write_text(json.dumps(foley,indent=2))
score=source('mix/Counterpart.wav')
# Duck rhythm and beds independently. Keep the delays wide, voice locked to center.
key=np.sqrt(abs(uniform_filter1d(VO[:,0]**2,int(.088*R))))
key=uniform_filter1d(np.clip((to_db(key)+42)/17,0,1),int(.076*R))
# M/S lift over the low mids. The kick, sub and spoken voice stay mono compatible.
side=filt((score[:,0]-score[:,1])*.5,138,'highpass')
score+=np.column_stack((side,-side))*1.14
score=norm(score,-20.60)*db(-3.88*key)[:,None]
side=(FX[:,0]-FX[:,1])*.5
FX+=np.column_stack((side,-side))*.41
fx=(FX*db(8.4)+air*db(5.6))*db(-1.8*key)[:,None]
save('Machines',fx);save('Underscore',score)
raw=score+VO+fx
raw[-852:]*=np.linspace(1,0,852)[:,None]
mix=norm(raw,-15.98)
for k in range(2):mix=norm(softlim(mix,-2.17),-15.84)
save('Master',mix)
