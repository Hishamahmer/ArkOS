"""Align recorded props by the peak of each gesture. Keep the archival signal on its own track."""
from score import *
def design():
    b=bus();fx=bus();sig=bus()
    cues=[]
    def place(f,name,v,speed=0,p=0,h=0,where='',length=None):
        key='assets/foley/'+name+'.wav' if (Path('assets/foley')/(name+'.wav')).exists() else name
        y=sample(key,speed).copy()
        if length:y=y[:int(S*length)]
        y=filt(y,43,'high')
        if h:y=filt(y,h)
        y=ramp(y,.0018,.031)
        peak=uniform_filter1d(np.mean(y*y,axis=1),410).argmax()
        add(fx,f/60-peak/S,pan(norm(y),p)*db(v))
        cues.append(dict(f=f,t=round(f/60,5),kind=where,sample=name,pitch=speed,pan=p,trim=v))
    def atmos(name,a,end,v):
        x=sample('assets/foley/'+name+'.wav')
        x=filt(filt(x,58,'high'),3900)
        n=round((end-a)*S)
        if n>len(x):
            overlap=7800
            chain=x.copy()
            while n>len(chain):
                t=np.linspace(0,1,overlap)[:,None]
                chain[-overlap:]=chain[-overlap:]*(1-t)+x[:overlap]*t
                chain=np.vstack([chain,x[overlap:]])
            x=chain
        add(b,a,ramp(level(x[:n].copy(),v),.14,.2))
    atmos('bed_room_freeze',0,9.53,-44)
    atmos('server_hum',1.45,3.9,-38)
    atmos('bed_room_freeze',13.16,21.66,-42)
    atmos('server_hum',22.72,31.53,-40.5)
    atmos('bed_room_freeze',31.25,34.79,-44)
    # The principal sound is a short direct sample of channel one, image one.
    a=sample('audio/first-signal.wav')
    for frame,source,dur,gain in [(94,1.02,1.42,-19.3),(1188,.76,2.38,-31.8),(1407,1.0,1.51,-33.4),(2136,1.01,.98,-36.2)]:
        z=shape(a,source,dur)
        z=filt(filt(z,73,'high'),8900)
        add(sig,frame/60,ramp(level(z,gain),.009 if frame==94 else .11,.049 if frame==94 else .16))
        cues.append(dict(f=frame,t=round(frame/60,5),kind='First image signal',sample='first-signal',start=source,duration=dur))
    place(8,'air_pull',-23,6,-.28,6400,'Platter rises into lens')
    place(44,'paper_card',-27,1,.27,7400,'Question strip slides onto cover')
    place(92,'Metal Latch',-21,-3,.33,6900,'Pickup reaches outer groove')
    place(95,'air_pull',-26,7,-.12,3500,'Lens passes the turntable')
    place(184,'card_1',-24,2,.23,7800,'Label touches monitor')
    place(222,'paper_page',-23,-2,-.29,8100,'Slide crosses sleeve')
    place(231,'card_2',-24,-2,-.08,6000,'Mount lands')
    place(284,'marker_stroke',-25,1,.16,8430,'Grease pencil circles image')
    place(306,'Cloth Rustle',-23,-2,.4,6500,'Jacket opens')
    place(325,'air_dive',-23,7,-.5,6000,'Jacket pulled left')
    place(404,'card_3',-21,-3,-.24,7000,'First print lands on table')
    place(439,'paper_page',-24,1,.34,9300,'Second print slides')
    place(450,'card_1',-24,3,-.08,9300,'Plating photograph lands')
    place(480,'paper_card',-22,-3,.4,8100,'Last print crosses gate')
    place(491,'card_3',-24,1,.23,6100,'Assembly photograph lands')
    place(529,'card_2',-24,-5,-.3,3000,'Left record lands')
    place(542,'Book Close',-24,1,.25,3500,'Right record lands')
    place(566,'air_dive',-19,2,.06,5100,'Camera leaves the rostrum')
    place(719,'air_pull',-21,0,.24,4200,'Cover passes through lens')
    place(805,'air_dive',-23,6,-.26,3800,'Reverse push to disc')
    place(892,'air_pull',-23,6,.26,5300,'Move to etched schematic')
    place(928,'marker_stroke',-24,7,.2,7100,'Needle marked')
    place(939,'marker_stroke',-29,9,-.24,7300,'Arrow drawn')
    place(974,'Cloth Rustle',-28,1,-.12,5800,'Pickup swing')
    place(986,'Metal Latch',-20,-5,.41,7900,'Pickup lowered')
    place(1059,'paper_page',-24,4,-.24,7500,'Speed slip slides up')
    place(1067,'card_1',-26,-1,.23,5900,'Slip settles')
    place(1187,'air_pull',-22,3,.34,4500,'Move into grooves')
    place(1253,'air_dive',-26,7,-.2,5100,'Pull back from the platter')
    place(1377,'air_pull',-22,5,.13,4700,'Camera passes through raster')
    place(1397,'paper_card',-28,1,.32,8000,'Type strip across workbench')
    place(1517,'card_1',-24,-2,-.11,5800,'Question card lands')
    place(1545,'marker_stroke',-24,5,.41,7700,'Line points to oval')
    place(1588,'air_dive',-20,7,-.3,5100,'Cover sweeps in')
    place(1608,'marker_stroke',-25,6,-.22,7600,'Test frame underlined')
    place(1727,'marker_stroke',-24,3,.14,7200,'Outline on comparison circle')
    place(1769,'air_pull',-26,4,-.2,4100,'Return to monitor')
    place(1796,'marker_stroke',-27,5,.48,7200,'Width control marked')
    place(1844,'Metal Latch',-29,-7,.35,4100,'Dial comes to rest')
    place(1889,'air_dive',-23,4,.29,4600,'Pull through film gate')
    place(1930,'paper_card',-30,-2,.18,6200,'Lower strip across gate')
    for j,f in enumerate([1891,1921,1950,1977,2006,2034]):
        place(f,'shutter',-23+[1,-2,-3,-1,-2,1][j],[-1,2,-2,1,0,-3][j],.13*(-1)**j,9200,'Film advance')
    place(2077,'air_dive',-20,-1,-.17,5600,'Planet fills lens')
    place(2180,'air_pull',-23,0,.21,5800,'Reveal album around planet')
    Path('audio/cues.json').write_text(json.dumps({'fps':60,'events':sorted(cues,key=lambda e:e['f'])},indent=1))
    fx+=space(fx,.71)*.088
    fx*=db(-2.05)
    write('props',fx);write('room',b);write('signal',sig)
    return fx+b+sig
def mix():
    fx=design()
    y,r=sf.read('audio/dialog.wav',dtype='f')
    y=sg.resample_poly(y,2,1)
    y=filt(y,85,'high')
    y=y+filt(y,3000,'high')*.15-filt(y,420)*.08
    y=y*(1+np.maximum(0,np.sqrt(np.abs(uniform_filter1d(y*y,2700)))-.067)*5)**(-.7)
    hi=filt(y,6410,'high')
    y-=hi*np.minimum(.4,6*np.sqrt(np.abs(uniform_filter1d(hi*hi,1200))))
    y=np.column_stack((y,y))
    y=level(y,-15.70)
    y+=.025*space(y,.47)
    music,_=sf.read('audio/score.wav',always_2d=True,dtype='f')
    detector=uniform_filter1d(np.minimum(1.,maximum_filter1d(abs(y[:,0]),7000)*5.9),5400)
    music=music-filt(filt(music,820,'high'),4420)*.16*detector[:,None]
    music=music*db(1.1-1.65*detector[:,None])
    # Broaden stereo on the instruments only, retaining a solid mono centre.
    music+=(music-music.mean(1,keepdims=True))*.27
    # Standalone dialogue stem has 4 dB trim. Sum in floating point before bus limiting.
    sf.write('audio/voice.wav',y*db(-4),S,subtype='PCM_24');write('bed',music)
    x=filt(music+fx+y,27,'high')
    x=level(x,-14.25)
    env=maximum_filter1d(np.max(abs(x),axis=1),850)
    reduction=np.minimum(1.,db(-2.47)/np.maximum(.01,env))
    gain=uniform_filter1d(reduction,691)
    x*=gain[:,None]
    print('min gain',gain.min(),'reduced fraction',float((gain<.99).mean()))
    write('mix',ramp(x,.004,.11))
if __name__=='__main__':mix()
