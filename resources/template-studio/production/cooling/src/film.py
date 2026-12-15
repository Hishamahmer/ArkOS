from scenes import *
import join
import time,sys
calls=[opening,guesses,guesses,cool,deal,archive,tractor,chiller,fullrack,meter,heaters,heat,cooler,memory]
# Require different shots on either side of every transition, including decimal time boundaries.
for first,span,effect in join.moves:
 assert any((first-1)/60 < t <= first/60 for t in TIMES), (first,effect,'check the incoming frame')
def shot(c,t,credit=False):
 if t>=36.58:opening(c,t,True,credit)
 else:
  j=sum(t>=u for u in TIMES)-1;calls[j](c,t)
def expose(t,credit=False,zoom=1.):
 pixels=np.empty((int(1920*zoom),int(1080*zoom),4),np.uint8)
 v=sk.Surface(pixels);c=v.getCanvas();c.scale(zoom,zoom);c.clear(color(INK))
 mount(c,pixels)
 shot(c,t,credit)
 return cv.cvtColor(pixels,cv.COLOR_BGRA2BGR)
def frame(t,credit=False,zoom=1.,finish=True):
 f=round(60*t)
 b=join.compose(f,lambda n:expose(n/60,credit,zoom))
 return join.finish(b,f) if finish else b
def page(ts,n='look',w=300,col=5):
 items=[]
 for t in ts:
  b=frame(t,True)
  b=resize(b,w,round(w*16/9))
  cv.putText(b,str(round(t,2)),(6,22),0,.53,(0,0,0),3,cv.LINE_AA);cv.putText(b,str(round(t,2)),(6,22),0,.53,(254,254,254),1,cv.LINE_AA)
  items.append(b)
 while len(items)%col:items.append(np.zeros_like(items[0]))
 cv.imwrite('qa/'+n+'.jpg',np.vstack([np.hstack(items[i:i+col]) for i in range(0,len(items),col)]),[1,95])
if __name__=='__main__':
 if sys.argv[1]=='page':page(list(map(float,sys.argv[3:])),sys.argv[2])
 elif sys.argv[1]=='detail':
  for a in sys.argv[2:]:cv.imwrite('qa/boards/'+a+'.jpg',frame(float(a),True),[1,97])
