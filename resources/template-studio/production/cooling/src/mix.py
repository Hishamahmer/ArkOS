"""Voice, score, location beds and measured contact sounds. All cue anchors are picture frames."""
from audio_base import *
path=Path('assets/foley')
wide='--narrow' not in sys.argv
dest='narrow/' if not wide else ''
(Path('audio')/dest).mkdir(exist_ok=True)
foley=empty();beds=empty()
events=[]
def sound(key):return next(path.glob(key+'*.*')) if key.isdigit() else path/(key if '.' in key else key+'.mp3')
def spot(time,key,offset,duration,level,pan,speed,action,lp=11800,loc=None):
 y=play(sound(key),offset,duration,speed)
 y=cut(filt(filt(y,96,'highpass'),lp),.011 if duration>.27 else .003,min(.08,duration*.23))
 a=abs(y.mean(1)).argmax() if loc is None else round(sr*loc)
 f=round(time*60)
 place(foley,f/60-a/sr,stereo(y*amp(level-peak(y)),pan))
 events.append(dict(f=f,time=round(f/60,4),kind=action,source=sound(key).name,inpoint=offset,duration=duration,speed=speed,anchor=round(a/sr,5)))
def bed(t,t1,key,offset,vol,pan=0,speed=1,fi=.17,fo=.28,lp=8800,hp=70):
 y=cut(filt(filt(play(sound(key),offset,t1-t,speed),hp,'highpass'),lp),fi,fo)
 place(beds,t,stereo(y*amp(vol-db(y.std())),pan))
def book(time,i,vol,pan,action):
 spot(time,'rpg-audio_bookPlace%d.ogg'%i,0,.4,vol,pan,.82+.05*i,action,5400)
def paper(time,n,vol,pan,rate=1,event='loose stock'):
 key,a,d=[('pages',.18,.48),('pages',1.58,.6),('pages',3.92,.66),('pages',5.88,.66),('turn',1.8,.52),('turn',6.89,.62),('turn',7.97,.58),('pages',7.94,.66)][n]
 spot(time,key,a,d/rate,vol,pan,rate,event,8400)
def tear(t,start,vol,pan,rate=1.1):
 spot(t,'rip',start,.36,vol,pan,rate,'fibres split',9400)
# Continuous air in the room, then filtered production recordings under their actual machinery.
bed(0,40,'744447',12,-50,0,1,.012,.34)
for a,b,st,l in [(0,1.69,2,-34),(5,7.97,7,-34),(15.95,23.24,17,-36),(25.22,28.8,30,-39),(33.25,40,42,-36)]:
 bed(a,b,'536529',st,l,.02,1.02,.07,.21,7800)
for a,b,st,pitch in [(0,1.6,30.14,1.57),(5.02,7.75,40.3,1.47),(16.13,18.7,198,1.21),(36.54,40,28.6,1.16)]:
 bed(a,b,'574556',st,-35.5,-.14,pitch,.1,.35,3600,105)
bed(28.91,33.49,'water',76,-37.2,.24,.97,.27,.39,2300)
bed(29.25,32.03,'pipe',1.13,-35.6,-.44,.9,.27,.64,8900)
bed(31.09,33.63,'pipe',17.45,-34.8,.49,1.2,.35,.43,9200)
# Paper and the felt tip follow the drawings and the material cuts.
tear(1.55,8.35,-18,.21,1.34)
paper(1.78,1,-20,-.25,1.48,'phone prints fan out')
book(1.87,2,-21,-.15,'phone print lands')
for t,i,r,p in [(2.28,.234,.71,.19),(2.63,.434,.78,-.15),(3.97,.542,.68,.25),(4.32,1.279,.73,-.18)]:
 spot(t,'marker_stroke.wav',i,.223,-21.5,p,r,'cross out with felt tip',6200)
paper(3.25,4,-19,.15,1.3,'paper chip replaces phone')
book(3.46,1,-25,-.15,'chip settles')
tear(5.08,12.942,-17,-.03,1.02)
paper(5.53,6,-23,.16,1.38,'rack fold opens')
paper(6.77,2,-24,-.29,1.51,'blue strip over the rack')
paper(7.75,3,-17,.27,1.28,'contract leaf replaces cooler')
paper(7.94,7,-23,-.26,1.57,'carbon sheets slip apart')
book(8.08,3,-19,-.06,'stack lands')
spot(9.46,'marker_stroke.wav',.097,.595,-21,.15,1.08,'circle the offer',5850,.22)
paper(10.53,0,-20,.23,1.14,'company name slides in')
tear(12.10,10.852,-18,-.13,1.2)
spot(12.57,'riffle',.23,.61,-24,.09,1.16,'date slips released',8500,.21)
paper(14.12,4,-18,-.18,1.04,'archive cutout rises')
book(14.34,1,-24,.12,'tractor plate contact')
tear(16.05,14.96,-17,.25,1.16)
paper(16.23,6,-22,-.13,1.32,'chiller slides up')
book(16.34,3,-20,-.23,'roof print settles')
paper(18.57,5,-18,-.14,1.3,'accordion flaps')
paper(18.68,0,-21,.29,.98,'second wing')
paper(19.19,2,-22,.24,1.14,'backing slides behind rack')
spot(20.86,'454590',1.132,.42,-23,-.05,.76,'needle mechanism starts',5700)
spot(21.64,'130153',.03,.32,-24,.16,.88,'needle stop',4700)
paper(23.18,1,-18,-.31,1.19,'turn to heaters')
spot(23.83,'riffle',.234,.766,-18,.12,1.69,'heater grid fans open',9100,.174)
spot(25.18,'riffle',.623,.548,-21,-.12,1.7,'prints fold into one rack',8000,.257)
book(25.4,1,-19,.09,'cabinet settles')
paper(26.39,6,-19,-.15,1.19,'paper chip slides into view')
paper(27.42,3,-21,.18,1.29,'warm stock replaces blue')
tear(28.66,8.176,-19,-.27,1.02)
spot(30.67,'454590',9.17,.54,-20,.12,.83,'plate seats on chip',7400)
paper(33.19,2,-19,-.37,.98,'accordion closes')
paper(33.31,5,-21,.26,1.31,'accordion opens')
spot(34.12,'riffle',.27,.93,-21,-.06,1.31,'memory sheets stack',8200,.29)
book(34.77,2,-21,-.07,'chip lid closes')
tear(36.58,12.63,-17,.07,1.35)
paper(37.37,0,-22,-.23,1.14,'yellow title stock enters')
score=load('audio/score.wav')
vox=load('audio/dialogue.wav')
def smooth_power(y,sec=.03):
 return np.sqrt(np.maximum(0,nd.uniform_filter1d(y.mean(axis=1)**2,round(sec*sr))))
vox=filt(vox,82,'highpass')
vox+=.13*filt(vox,[2100,5200],'bandpass')-.085*filt(vox,[190,465],'bandpass')
level=db(smooth_power(vox,.053))
vox*=amp(-np.maximum(level+20,0)*.51)[:,None]
v=match(vox,-16.35)
score=match(score,-25.65)
foley*=amp(1.7)
speak=nd.uniform_filter1d(np.clip((level+41)/17,0,1),10560)
score*=amp(1.05-1.5*speak)[:,None]
# Side gain is reserved for the instruments and the room.
for bus,fac,spread in [(score,1.26,2.06),(beds,1.23,1.76),(foley,1.11,1.59)]:
 diff=(bus[:,0]-bus[:,1])/2
 side=diff*(fac-1)
 if wide:
  side+=sig.sosfiltfilt(sig.butter(2,125,'highpass',fs=sr,output='sos'),diff)*(spread-fac)
 bus[:,0]+=side;bus[:,1]-=side
def limit(y,threshold=-2.4):
 det=nd.maximum_filter1d(abs(y).max(1),size=1120)
 gain=np.minimum(1,amp(threshold)/np.maximum(1e-6,det))
 return y*nd.uniform_filter1d(gain,856)[:,None]
for name,y in [('voice',v),('foley',foley),('air',beds),('instruments',score)]:save(dest+name,y)
mix=match(cut(v+beds+foley+score,.006,.16),-15.65)
for _ in range(2):mix=match(limit(mix),-15.65)
save(dest+'master',mix)
(Path('audio')/dest/'cues.json').write_text(json.dumps(dict(fps=60,events=events),indent=2))
