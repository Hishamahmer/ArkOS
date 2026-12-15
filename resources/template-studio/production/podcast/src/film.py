from scenes import *
import time,concurrent.futures as fu,subprocess as sp
def flecks():
 rng=random.Random(7437)
 for i in range(258):
  a=(rng.uniform(-pi,pi) if i%4<2 else rng.gauss(-1.18,.67))
  v=rng.uniform(370,3700)
  yield (rng.random()**3*.133,v*cos(a),v*sin(a),rng.uniform(.175,.78),rng.uniform(.94,4),rng.choice(['#ffe2a8','#fff6d4','#ff8d43','#ffe7cd']))
dust=list(flecks())
def spark(c,t,x,y):
 u=t-24.806
 if u<-.048:return
 m=gs(u,.027,.055)
 if m>.004:
  for col,r,k in [('#fc4814',724,.48),('#ff963d',418,.98),('#ffedd0',235,1),('#fffee9',107,1)]:oval(c,x,y,r,r,col,m*k,r*.271)
  oval(c,x,y,1948,19,'#ffbc6e',.568*m,17)
 for j,(delay,vx,vy,dur,w,col) in enumerate(dust):
  q=u-delay
  if q<0 or q>dur:continue
  d=cl(q/dur)
  a=(1-d**1.5)**1.67
  xx=x+vx*q*(1-.45*q);yy=y+vy*q*(1-.46*q)+1413*q*q
  if not -55<xx<W+55 or not -55<yy<1975:continue
  lag=.029*(1-d*.72) if j%4 else .058*(1-d*.61)
  X=xx-lag*(vx*(1-.92*q));Y=yy-lag*(vy*(1-.92*q)+2826*q)
  line(c,X,Y,xx,yy,w*2,'#ef3f04',a*.83,w*1.96)
  line(c,X,Y,xx,yy,w*(1-d*.67),col,a)
  oval(c,xx,yy,w*1.7,w*1.7,'#fffded',a,.55)
def circuit(c,i,t,im):
 # Counterpoint to the shutter. The switch opens as the needle falls.
 u=out(t,22.64,23.126,4)
 push=E(t,23.355,24.023);jolt=gs(t,24.846,.039)
 drop=E(t,24.83,25.023)
 ground(c,t)
 # Panel cables must run continuously over the left and right edges.
 pull=E(t,24.114,24.692)
 z=1111+84*u+545*push+112*jolt
 y=1228+191*(1-u)+297*push-647*pull
 if drop<1:
  plate(c,im,540-12*jolt,y,z,0,.66,1-drop)
  fade(c,'#0d0909',.05*(1-u))
 a=1-E(t,23.239,23.402)
 if a>0:
  ins(c,t,'A circuit',501,333-180*(1-a),111,22.628,'i',sweep=.085,alpha=a)
  ins(c,t,'breaker',541,463-180*(1-a),151,22.956,sweep=.079,alpha=a)
 zq=E(t,23.377,23.609)
 if zq>0:
  tr(c,540,372+80*(1-zq)-690*pull,.86+.14*zq)
  ins(c,t,'just',421,916,87,23.279,'i',alpha=1-drop)
  ins(c,t,'overloads',540+sin(86*t)*2*push,1065,170,23.517,color=red,mw=849,sweep=.173,alpha=1-drop)
  c.restore()
 fade(c,'#100d0c',.16*E(t,24.33,24.757)+.825*drop)
 fade(c,'#ffe8ac',.58*jolt)
 if t>24.793:
  typeon(c,t,'sparks.',540,899-38*E(t,24.81,25.23),249,24.839,'i',sweep=.061,dur=.107,shadow=1)
def exposure(i):
 # Apparent speed in master pixels per frame, including the margin of the lens.
 if 210<=i<=229:v=100*max(0,1-(i-209.1)/34)**3
 elif 416<=i<=429:v=360*max(0,(i-416)/14)**2.4
 elif 583<=i<648:v=94 if i<=644 else 51
 elif 687<=i<=704:v=325*max(0,(i-687)/18)**2.35
 elif 705<=i<=728:v=72*(1-(i-705)/40)**2.66+6
 elif 982<=i<=1001:v=147*(1-(i-981)/30)**3.2
 elif 1060<=i<=1070:v=460*max(0,(i-1060)/11)**2.4
 elif 1164<=i<=1185:v=93*(1-(i-1164)/32)**3+8
 elif 1249<=i<=1261:v=310*((i-1249)/13)**2.52
 elif 1359<=i<=1374:v=58*(1-(i-1359)/30)**3+3
 elif 1450<=i<=1475:v=38
 elif 1488<=i<=1494:v=32
 else:return 1,0.
 width=min(.296,70/max(v,1))
 if 583<=i<648:width=.21
 return max(3,math.ceil(v*width/1.37)),width
def draw(i,f=None,credit=False,native=True):
 s=newshot(i);t=i/60
 im=None
 if s in [1,6,10]:
  name='trip' if s==10 else 'tally'
  if not native and not Path('assets/%s/%04d.png'%(name,i)).exists():i2=next(q for q in [326,236,295] if Path('assets/%s/%04d.png'%(name,q)).exists())
  else:i2=i
  im=pic('%s/%04d.png'%(name,i2))
 surf=sk.Surface(W,H)
 c=surf.getCanvas()
 # Integrate the graphic camera over the shutter. Never sample across an edit.
 count,width=exposure(i) if native else (1,0.)
 if count>1:result=np.zeros((H,W,4),np.float32)
 for shot in range(count):
  sub=((shot+.5)/count-.5)*width
  stamp=t+sub/60
  if i in [210,583,1164]:stamp=max(t,stamp)
  c.clear(rgba(ink))
  if f is not None:performance(c,i,stamp,f,credit)
  elif s in (1,6):counter(c,i,stamp,im)
  elif s==3:paperhead(c,i,stamp)
  elif s==4:room(c,i,stamp)
  elif s==8:storage(c,i,stamp)
  elif s==10:circuit(c,i,stamp,im)
  if i>=1486 and i<1539:spark(c,stamp,779,1177)
  arr=surf.makeImageSnapshot().toarray(colorType=sk.ColorType.kBGRA_8888_ColorType)
  if count>1:cv.accumulate(arr,result)
 if count>1:arr=cv.convertScaleAbs(result,alpha=1/count)
 return cv.cvtColor(arr,cv.COLOR_BGRA2BGR)
def proof(nums):
 cap=cv.VideoCapture(str(raw))
 for n in nums:
  f=None
  if live(n):cap.set(1,n);f=grade(cap.read()[1])
  frame=draw(n,f,True,False)
  cv.imwrite(f'qa/key{n:04}.jpg',frame,[1,96])
  print(n,flush=True)
 cap.release()
if __name__=='__main__':
 proof(list(map(int,sys.argv[1:])))
