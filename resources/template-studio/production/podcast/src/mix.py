"""No Room. Original cue in D minor for sampled piano, divided strings, bass drum and timpani."""
import numpy as np,sys,json,subprocess as sp,functools,math
from pathlib import Path
sys.path.insert(0,str(Path('../../video-code-studio/audio/.venv/Lib/site-packages').resolve()))
import soundfile as sf,scipy.signal as sg,scipy.ndimage as nd,pyloudnorm as pl
S=48000;N=1674*800;T=np.arange(N)/S
def stem():return np.zeros((N,2),dtype='f')
def db(q):return 10**(q/20)
def lv(y):return 20*math.log10(max(1e-8,float(np.max(abs(y)))))
meter=pl.Meter(S)
def lufs(y):return meter.integrated_loudness(y)
def aim(y,v):return y*db(v-lufs(y))
def filt(y,hz,mode='low',order=2):
 return sg.sosfilt(sg.butter(order,hz,btype=mode,fs=S,output='sos'),y,axis=0).astype('f')
def pan(y,p):
 y=y.copy()
 if p<0:y[:,1]*=1+p
 else:y[:,0]*=1-p
 return y
def fade(y,a=.003,r=.02):
 n=len(y);a=min(n,max(1,round(a*S)));r=min(n,max(1,round(r*S)))
 y[:a]*=np.linspace(0,1,a)[:,None]**1.35;y[-r:]*=np.linspace(1,0,r)[:,None]**1.5
 return y
def lay(b,t,y):
 pos=round(t*S);a=max(0,-pos);pos+=a;n=min(len(b)-pos,len(y)-a)
 if n>0:b[pos:pos+n]+=y[a:a+n]
def curve(keys):return np.interp(T,[k[0] for k in keys],[k[1] for k in keys]).astype('f')[:,None]
def sample(prefix,st=0,dur=5,speed=1):
 f=next(Path('assets/foley' if prefix[0].isdigit() else 'assets/notes').glob(prefix+'*'))
 with sf.SoundFile(f) as f1:
  rate=f1.samplerate;f1.seek(round(st*rate));y=f1.read(int(dur*rate*speed)+32,always_2d=True,dtype='float32')
 if y.shape[1]==1:y=np.repeat(y,2,axis=1)
 if speed!=1 or rate!=S:
  # Polyphase resampling preserves the percussion transients and avoids aliasing.
  from fractions import Fraction
  q=Fraction(S/(rate*speed)).limit_denominator(800)
  y=sg.resample_poly(y,q.numerator,q.denominator,axis=0).astype('f')
 return y[:round(dur*S)]
def hall(y,seconds,pre=.024,seed=45):
 rng=np.random.default_rng(seed);h=rng.normal(size=(int(seconds*S),2))
 t=np.arange(len(h))/S
 h*=np.where(t<pre,0,np.exp(-(t-pre)*6.45/seconds))[:,None]
 h=filt(filt(h,4320),105,'high')
 h/=np.sqrt(np.sum(h*h,axis=0))
 return sg.oaconvolve(y,h,axes=0)[:N].astype('f')
def report(name,y):
 print('%s  %.2f LUFS   %.2f dBFS'%(name,lufs(y),lv(y)),flush=True)
 sf.write('sound/'+name+'.wav',y,S,subtype='FLOAT')
def music():
 keys=stem();orch=stem();drums=stem()
 key_map={24+oct*12+k:l+str(oct) for oct in (2,3,4) for k,l in [(0,'C'),(2,'D'),(4,'E')]}
 key_map[84]='C5'
 bows={57:'A2',69:'A3',72:'C4',62:'D3',76:'E4'}
 def piano(t,m,level=-9,dur=3,side=0):
  pitch=min(key_map,key=lambda k:abs(k-m))
  y=sample('GPiano_sus_'+key_map[pitch]+'_',0,dur,2**((m-pitch)/12))
  y=filt(y,2870 if m>57 else 1330)
  fade(y,.004,min(dur*.66,1.57));lay(keys,t,pan(y,side)*db(level-lv(y)))
 def violin(t,m,dur,level,side,attack=.615,detune=0):
  pitch=min(bows,key=lambda k:abs(k-m));y=sample('VlnEns_susVib_'+bows[pitch]+'_',.04,dur,2**((m-pitch+detune)/12))
  y=filt(y,2620);fade(y,attack,dur*.31)
  lay(orch,t,pan(y,side)*db(level-lv(y)))
 # Falling minor third and the suspended second. The second statement loses its last note.
 for t,bass,top in [(0.055,38,[57,62,65,64]),(3.272,34,[53,62,69,65]),(6.391,41,[57,60,64,62]),(9.601,33,[52,57,62,61]),(12.8,34,[53,57,65,64]),(16.004,38,[57,62,69,72]),(19.224,31,[50,58,65,64]),(22.492,33,[52,61,64,70])]:
  piano(t,bass,-4.6,3.8,-.07)
  piano(t+.039,top[0],-9.8,2.52,-.26)
  piano(t+.065,top[1],-10.5,3.25,.24)
  if t<21:
   piano(t+.771,top[2],-10.6,2.981,.35)
   piano(t+1.608,top[3],-12.5,2.29,.13)
  if not (6<t<7 or 16<=t<18):
   piano(t+2.384,bass+12,-12,1.47,-.31)
  violin(t-.52,bass+12,4.15,-13.56,-.31,.88,.04)
  violin(t+.13,top[1],3.54,-17.12,.46,.92,-.03)
 for t,n,d,lev,lr in [(1.722,69,3.12,-21,.54),(4.836,65,2.5,-18,-.53),(7.31,64,3.16,-19,-.58),(9.42,69,2.54,-20,.6),(11.74,70,3.52,-19,.31),(14.34,69,2.23,-17,-.43),(16.75,65,3.25,-17,.34),(19.106,67,2.46,-15,-.42),(20.821,69,3.42,-17,.55),(22.52,70,1.83,-15,-.22),(23.79,73,1.25,-14,.48)]:
  violin(t,n,d,lev,lr,d*.54)
 for i,(t,n) in enumerate([(4.456,57),(5.279,60),(6.058,62),(9.177,57),(10.42,57),(11.193,61),(12.002,62),(13.648,57),(14.428,60),(14.832,62),(15.639,65),(17.963,65),(18.362,64),(18.807,62),(19.581,58),(20.353,62),(20.803,65),(21.581,67),(21.974,65),(22.718,64),(23.113,65),(23.514,69),(23.883,70),(24.287,73)]):
  piano(t,n,-15.2+min(4,(t-18)*.57) if t>18 else -16.9,1.18,.52 if i%2 else -.38)
 # Resolving pedal after the breaker cuts the ensemble.
 piano(25.523,38,-6,2.37)
 piano(25.547,57,-13,2.35,-.23)
 piano(25.651,64,-14,2.216,.28)
 piano(26.776,62,-10,1.124,.20)
 for t,g in [(.119,-6),(3.474,-6),(6.38,-8),(7.252,-11),(9.719,-6),(11.98,-5),(14.526,-8),(16.367,-10),(17.932,-9),(19.403,-6),(21.101,-10),(22.68,-4),(23.615,-8)]:
  y=filt(sample('BDrumNewhit',0,1.896,.86),285)
  lay(drums,t-.022,fade(y,.004,.65)*db(g-lv(y)))
 for t,g in [(1.858,-15),(4.852,-17),(5.626,-16),(6.121,-13),(9.074,-17),(10.405,-13),(11.236,-14),(13.645,-12),(15.236,-12),(17.153,-13),(18.817,-14),(20.737,-10),(22.126,-12),(23.25,-13),(23.961,-9),(24.302,-10),(24.562,-9)]:
  y=filt(sample('Timpani1_Hit',0,.904,.83),610)
  lay(drums,t-.009,fade(y,.001,.536)*db(g-lv(y)))
 for t,d,g in [(3.48,1.433,-16),(9.742,1.915,-19),(14.473,1.32,-21),(19.466,1.684,-18),(24.812,2.912,-12)]:
  y=filt(sample('susCymb1-hit',.011,d,.684)[::-1].copy(),4461)
  lay(drums,t-d,fade(y,d*.78,.04)*db(g-lv(y)))
 score=keys+.27*hall(keys,2.198)+orch+.36*hall(orch,2.74,.042)+drums*.74+.169*hall(drums,1.35,.016)
 score=filt(score,32,'high')
 score-=.356*filt(score,[690,3700],'bandpass')
 score*=curve([(0,.6),(.135,.961),(2.8,.92),(3.56,1.07),(5.978,1.21),(6.88,1.038),(7.33,.768),(8.91,.824),(9.705,1.01),(11.7,1.06),(14.43,1.12),(15.965,.872),(17.75,.851),(19.36,1.12),(22.552,1.004),(24.69,1.24),(24.803,.01),(25.33,.01),(25.546,.968),(27.44,1.23),(27.9,0)])
 return aim(score,-28.7).astype('f')
def sound():
 b=stem();amb=stem();cues=[]
 def rec(prefix,name,t,at,pre,post,peak,rate=1,p=0,lo=67,hi=11800,mode=0):
  y=sample(prefix,max(0,at-pre*rate),pre+post,rate)
  y=filt(filt(y,lo,'high'),hi)
  if mode==1:fade(y,pre*.92,post*.95)
  else:fade(y,min(.025,.62*pre),min(post*.492,.157))
  if mode==2:fade(y,.15,.22)
  peak+=0 if mode==2 else (5.65 if prefix in ('664698','465451','761944') else (3.32 if prefix in ('130153','549878','454590') else 5.2))
  lay(amb if mode==2 else b,t-pre,pan(y,p)*db(peak-lv(y)))
  cues.append(dict(t=round(t,4),f=round(t*60),kind=name,recording=prefix,source_time=at,rate=rate,peak=peak))
 rec('744447','studio air',0,8.8,0,27.9,-45,1,0,100,6100,2)
 rec('536529','machinery in the garage',19.45,6.4,.28,1.552,-42,.82,.06,53,680,2)
 rec('740198','wires under load',22.733,4.18,.166,2.068,-42,.825,.11,85,3625,2)
 # Recorded moving air rides the passing camera. No sound on the type.
 for t,at,pre,post,g,p in [(3.502,31.19,.365,.272,-26,-.17),(7.124,42.51,.247,.182,-25,.32),(9.725,159.71,.224,.26,-29,-.16),(11.743,211.73,.336,.198,-25,.26),(16.429,100.46,.21,.16,-28,-.22),(17.813,81.02,.197,.171,-26,.24),(19.432,166.55,.26,.19,-29,-.29),(21.01,193,.21,.221,-25,-.32),(23.642,201.85,.35,.27,-29,.21),(24.572,42.51,.31,.196,-27,-.26)]:
  rec('574556','camera pass',t,at,pre,post,g,1.74,p,86,3500,1)
 for k,(t,at) in enumerate(zip([3.895,4.303,4.714,5.108,5.482,5.817,6.105,6.393,16.898,17.343],[3.151,5.993,8.179,3.151,5.993,8.179,3.151,5.993,3.151,5.993])):
  rec('664698','tally plunger',t,at,.04,.257,[-23,-26,-25,-25,-24,-26,-24,-20,-20,-19][k],.92+.042*(k%4),.15-.038*(k%8),225,6800)
 for j,(t,at,g) in enumerate([(10.056,1.02,-25),(10.174,3.61,-22),(10.296,5.96,-28),(10.429,8.6,-23),(10.556,12.01,-24),(10.709,1.02,-23),(10.80,5.96,-20),(12.231,3.61,-19),(12.386,12.01,-23),(12.481,8.6,-22)]):
  rec('465451','cartons landing',t,at,.061,.245,g,.83+.116*(j%4),(-1)**j*.304,83,6214)
 rec('761944','shutter rises',20.301,2.921,.769,.22,-22,1.362,.031,97,7674)
 rec('454590','relay housing',22.793,1.259,.069,.24,-26,.86,.07,95,5518)
 rec('130153','breaker trips',24.847,.100,.077,.574,-15,.875,.18,85,8400)
 rec('453689','shower of sparks',24.904,.29,.072,.473,-19,.945,.32,291,8200)
 rec('549878','electrical discharge',24.866,6.68,.082,.466,-19,.72,.25,145,5600)
 Path('sound/cues.json').write_text(json.dumps({'fps':60,'events':sorted(cues,key=lambda x:x['t'])},indent=2))
 return b+.104*hall(b,.756,.031),amb
def voice():
 f=next(Path('source').glob('*.mp4'))
 y=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',str(f),'-vn','-ac','2','-ar','48000','-f','f32le','-']),'<f4').reshape(-1,2)[:N]
 y=filt(y,70,'high')
 y-=.116*filt(y,[151,372],'bandpass');y+=.178*filt(y,[1450,4412],'bandpass')
 y+=.065*filt(y,5410,'high')
 level=np.sqrt(np.clip(nd.uniform_filter1d(np.mean(y.astype('d')**2,1),int(.22*S)),1e-9,None))
 gain=np.clip((20*np.log10(level)+20)*-.361,-2.24,1.9)
 gain=nd.uniform_filter1d(gain,round(.1*S))
 y*=db(gain[:,None])
 return aim(fade(y,.004,.081),-15.7).astype('f')
if __name__=='__main__':
 v=voice();m=music();fx,amb=sound()
 # Reference the actual stem. Breath gaps open the score by under 1.5 dB.
 env=np.sqrt(np.maximum(1e-10,nd.uniform_filter1d(np.mean(v.astype('d')**2,axis=1),19600)))
 m*=db(.87-1.66*np.clip(env[:,None]/.115,0,1))
 # Keep the speaker fixed in the centre. Open the room around the strings
 # and lift only the lowest octave of the piano and drum, below the dialogue.
 low=sg.sosfiltfilt(sg.butter(3,88,btype='low',fs=S,output='sos'),m,axis=0).astype('f')
 wide=m-low
 m+=.77*low+.615*(wide-wide.mean(axis=1,keepdims=True))
 fx+=.35*(fx-fx.mean(axis=1,keepdims=True))
 for name,y in [('voice',v),('score',m),('foley',fx),('ambience',amb)]:report(name,y)
 mixed=aim(v+m+fx+amb,-14.64)
 for a in range(3):
  pk=nd.maximum_filter1d(np.max(np.abs(mixed),axis=1),int(.012*S))
  gain=nd.uniform_filter1d(np.minimum(1,db(-1.88)/(pk+1e-6)),int(.009*S))
  mixed*=gain[:,None]
  if a<2:mixed=aim(mixed,-14.64)
 report('final',fade(mixed,.002,.037));print('Done')
