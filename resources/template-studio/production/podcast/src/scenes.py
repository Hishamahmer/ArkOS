"""No Room | motion and type score. Frame numbers index the supplied 60 fps picture."""
from press import *
boundaries=(0,210,430,583,705,867,982,1071,1164,1262,1359,1514,N)
def newshot(i):return sum(i>=x for x in boundaries)-1
def live(i):return newshot(i) in (0,2,5,7,9,11)
def lead(c,t,s,x,y,sz,on,k='b',**kw):
 kw.setdefault('shadow',.81);kw.setdefault('dy',.31)
 typeon(c,t,s,x,y,sz,on,k,**kw)
def performance(c,i,t,f,credit):
 s=newshot(i)
 if s==0:
  speaker(c,t,f,0,3.51,1.012,1.106)
  q=E(t,1.245,1.819)
  tr(c,535+3*q,1338-87*q,1-.095*q,0,540,1338)
  lead(c,t,'People talk about',487,1214,78,.016,'i',byword=[.016,.154,.326],sweep=.065,dur=.158)
  lead(c,t,'discipline',540,1380,178,.525,sweep=.12,dur=.155,mw=852)
  lead(c,t,'and',479,1493,85,1.22,'i',sweep=.043)
  lead(c,t,'determination',536,1616,147,1.722,sweep=.175,dur=.164,mw=907)
  c.restore()
  leak(c,t,3.5,1.05)
 elif s==2:
  speaker(c,t,f,7.16,9.72,1.114,1.023)
  q=E(t,7.862,8.368);tr(c,540,1366-48*q,1,0,540,1366)
  lead(c,t,'Why people',481,1212,90,7.228,'i',byword=[7.228,7.424],sweep=.042)
  lead(c,t,'fall off',408,1378,163,7.622,byword=[7.622,7.86],sweep=.04)
  lead(c,t,'the',769,1379,103,8.005,'i',sweep=.015)
  lead(c,t,'wagon',548,1495,154,8.097,sweep=.093)
  lead(c,t,'so often',619,1611,96,8.445,'i',byword=[8.445,8.592],sweep=.07)
  c.restore()
  leak(c,t,583/60,.56)
 elif s==5:
  speaker(c,t,f,14.45,16.36,1.023,1.068)
  tr(c,540,1432-18*E(t,14.45,16.3),1,0,540,1432)
  lead(c,t,'There’s',381,1285,82,14.449,'i')
  lead(c,t,'no room',540,1404,166,14.677,byword=[14.677,14.827],sweep=.061)
  lead(c,t,'for',275,1513,83,15.146,'i',sweep=.014)
  lead(c,t,'consistency.',621,1510,113,15.316,sweep=.152,mw=484)
  c.restore()
 elif s==7:
  speaker(c,t,f,17.85,19.4,1.077,1.001)
  lead(c,t,'but then the',455,1278,86,17.801,'i',byword=[17.801,17.966,18.115],sweep=.044)
  lead(c,t,'mind',526,1446,189,18.21,sweep=.078)
  lead(c,t,'takes over',600,1556,118,18.477,'i',byword=[18.477,18.743],sweep=.048)
  leak(c,t,19.4,.62)
 elif s==9:
  speaker(c,t,f,21.04,22.64,1.055,1.105)
  lead(c,t,'And then it’s like a',532,1230,79,21.012,'i',byword=[21.012,21.166,21.42,21.579,21.74],sweep=.045)
  lead(c,t,'circuit',477,1376,166,21.805,sweep=.069)
  lead(c,t,'breaker,',536,1505,154,22.122,sweep=.091)
  lead(c,t,'man.',711,1595,90,22.448,'i',sweep=.053)
 elif s==11:
  speaker(c,t,f,25.15,27.9,1.006,1.093)
  a=1-E(t,26.087,26.308)
  lead(c,t,'And our',461,1334,98,25.339,'i',byword=[25.339,25.568],alpha=a,sweep=.045)
  lead(c,t,'minds…',558,1473,177,25.657,alpha=a,sweep=.084)
  lead(c,t,'That’s',391,1287,91,26.271,'i',sweep=.067)
  lead(c,t,'our',278,1424,111,26.543,'i',sweep=.044)
  lead(c,t,'mind,',641,1420,174,26.744,sweep=.073)
  lead(c,t,'man.',646,1527,100,27.129,'i',sweep=.053)
  if credit:creditmark(c,t)
  fade(c,'#090706',E(t,27.61,27.946))
@cache(1)
def rails(i):
 t=i/60;p=E(t,3.89,6.876)
 canvas=sk.Surface(W,H);c=canvas.getCanvas()
 ground(c,t)
 lift=E(t,4.86,5.972)*(1-E(t,6.06,6.952))
 cable(c,[(-280,500+188*p-131*lift),(118,455+131*p-165*lift),(132,146+105*p-91*lift),(741,107+27*p),(1090,83),(1237,35),(1433,-210)],20,red,.86,1.6)
 cable(c,[(-260,1910),(317,1915),(966,1854-93*p),(1287,1445-101*p)],23,red,.92,2.8)
 return canvas.makeImageSnapshot()
def counter(c,i,t,im):
 if i<600:
  e=out(t,3.485,4.052,4)
  p=E(t,3.89,6.876)
  d=acc(t,6.934,430/60,3.4)
  # The arc of a lead doubles as a cut line across the paper.
  c.drawImage(rails(i),0,0)
  tr(c,540-d*1430,950-31*p,1+.04*p)
  turns=E(t,5.781,6.262)
  # A change in pressure. The press stays in sync with the rolls.
  y=959+(1-e)*690-91*turns+7*sin(4.6*t)
  w=1277+105*p-166*turns
  ins(c,t,'repetitions',536,518-58*turns,151,3.65,sweep=.172,alpha=1-E(t,5.78,6.023),dy=.45,mw=871)
  ins(c,t,'and all this',492,1414+85*turns,86,4.627,'i',byword=[4.627,4.893,5.109],alpha=1-E(t,5.85,6.044),sweep=.046)
  ins(c,t,'sh*t.',715,1504+85*turns,97,5.341,'i',color=red,alpha=1-E(t,5.85,6.044),sweep=.062)
  oval(c,530,1348-115*turns,471+98*turns,50,ink,.155*e,26)
  plate(c,im,539-89*(1-e),y,w,-13*(1-e),.812)
  ins(c,t,'Consistency.',535,1394,158,6.053,sweep=.172,dur=.165,mw=846)
  c.restore();leak(c,t,3.5,1.02)
  # Continuation of the left throw.
  if d>.002:
   c.save();c.clipRect(sk.Rect.MakeXYWH(1080-1185*d,0,1200,1920));fade(c,'#9f2114',1);c.restore()
 else:
  ground(c,t)
  e=out(t,16.355,16.846,4.2);v=E(t,16.97,17.376);w=1630+246*v
  p=acc(t,17.68,17.85,3.4)
  tr(c,540,960+1380*p,1+.081*v)
  # The counter fills the lens. A second pressure stroke advances it twice.
  y=894+(1-e)*991
  plate(c,im,532+71*(1-e)-48*v,y,w,-4-1.4*v,.85)
  ins(c,t,'They may do it',542,296,80,16.31,'i',sweep=.16,alpha=1-E(t,16.82,17.176))
  ins(c,t,'once',536,1536-36*v,152,16.765,alpha=1-E(t,17.012,17.139),sweep=.064)
  ins(c,t,'or twice,',539,1536,148,17.14,byword=[17.14,17.261],sweep=.067)
  c.restore()
def profile():
 p=sk.Path()
 p.moveTo(362,1392);p.cubicTo(373,1325,387,1269,358,1239)
 p.cubicTo(309,1192,265,1204,237,1201);p.cubicTo(203,1196,196,1167,209,1132)
 p.cubicTo(219,1107,195,1103,203,1082)
 p.lineTo(225,1065);p.cubicTo(205,1068,178,1053,192,1036)
 p.cubicTo(206,1016,207,999,180,999);p.cubicTo(155,998,141,987,151,966)
 p.cubicTo(170,938,221,876,206,851);p.cubicTo(189,826,198,816,210,791)
 p.cubicTo(228,747,207,717,263,630)
 p.cubicTo(330,524,494,497,612,519);p.cubicTo(817,554,919,679,918,855)
 p.cubicTo(917,984,863,1053,797,1123)
 p.cubicTo(761,1160,730,1208,741,1261)
 p.cubicTo(751,1323,825,1358,856,1392)
 p.close();return p
# Three independent distances allow the front of the stack to pass the lens first.
layout=[(534,1273,524,-2,3,10.056),(337,1090,352,-8,1,10.118),(694,1060,480,5,0,10.174),
 (458,975,356,-14,4,10.237),(756,893,388,7,7,10.296),(305,880,375,-7,3,10.353),
 (556,806,315,-10,1,10.429),(778,704,345,11,2,10.504),(347,686,379,5,6,10.556),
 (593,621,374,-7,0,10.62),(430,535,331,11,7,10.709),(751,475,335,-8,5,10.8)]
def paperhead(c,i,t):
 ground(c,t)
 a=out(t,9.688,10.081,4);u=E(t,9.817,11.785)
 exit=acc(t,11.466,11.75,3.35)
 tr(c,539,936-25*u+212*(1-a),.788+.116*a+.071*u+1.7*exit,-4*(1-a),540,940-151*exit)
 path=profile()
 c.save();c.translate(-10,22);c.drawPath(path,paint('#170e07',.22,0,19));c.restore()
 c.drawPath(path,paint('#1e1b19'));c.save();c.clipPath(path,doAntiAlias=True)
 put(c,stock(1),520,970,1680)
 for k,(x,y,w,angle,q,land) in enumerate(layout):
  # Fixed gravity on the way down. Damped recoil at the contact point.
  z=t-land;f=1-prog(t,land-.353,land)**1.88
  if z > 0:f=.029*abs(sin(31*z))*exp(-z*13)
  xx=x+f*(80 if k%2 else -91)
  if y-1190*f<-30:continue
  plate(c,pic('box/%d.png'%q),xx,y-1190*f,w,angle+(47 if k%2 else -42)*f,.45)
 c.drawPath(path,paint('#0d0b08',.65,35,17));c.restore()
 c.drawPath(path,paint(ink,1,8))
 ins(c,t,'is because',449,271,73,9.623,'i',sweep=.039)
 ins(c,t,'their',307,407,91,9.764,'i',sweep=.043)
 ins(c,t,'mind',640,432,159,9.921,sweep=.072)
 ins(c,t,'is',216,1538,86,10.229,'i',sweep=.03)
 ins(c,t,'full',434,1550,168,10.46,color=red,sweep=.061)
 ins(c,t,'of',642,1538,84,10.706,'i',sweep=.023)
 ins(c,t,'sh*t.',831,1538,88,10.89,'i',sweep=.045)
 c.restore()
 leak(c,t,583/60,.56)
def room(c,i,t):
 ground(c,t)
 e=out(t,11.742,12.311,4);u=E(t,12.21,14.469)
 g=E(t,12.723,13.606)
 # Two banks of cartons close from opposite sides. The inscription keeps just enough room.
 tr(c,540,960,1.28-.334*e+.065*u,.62*(1-e))
 ins(c,t,'There’s',427,793-53*g,102,11.824,'i',sweep=.063)
 ins(c,t,'no room',536,996-105*g,219,12.116,byword=[12.116,12.241],color=ink,mw=894,sweep=.073)
 ins(c,t,'in that mind for',555,1032+105*(1-g),93,12.595,'i',byword=[12.595,12.899,13.131,13.402],sweep=.045)
 ins(c,t,'discipline.',549,1210,174,13.664,color=red,sweep=.107,mw=794)
 c.restore()
 for j,(x,y,w,r,d,k) in enumerate([(143,237,755,-17,0,1),(936,297,733,18,0,4),(555,186,757,7,0,3),(-11,418,594,23,0,0),(802,100,643,-18,0,7),
   (9,1657,693,-13,1,5),(645,1731,1165,-6,1,7),(1048,1612,687,-15,1,4),(221,1934,847,7,1,0),(990,1983,815,17,1,2)]):
  s=1 if d else -1
  f=out(t,11.71+j*.018,12.37+j*.018,3.44)
  kx=x+(x-540)*.217*(1-f)
  yy=y+s*(285*(1-f)+301*(1-e))+(91 if d else -55)*g
  fy=gs(t,12.227+j*.031,.082)*s
  plate(c,pic('box/%s.png'%k),kx,yy+fy*10,w*(1+.057*u),r+4.6*s*(1-f)+1.8*u,.67 if j not in (8,9) else 1.19)
def storage(c,i,t):
 ground(c,t)
 down=out(t,19.378,19.897,4)
 q=E(t,19.725,20.596)
 to=acc(t,20.821,1262/60,3.52)
 tr(c,540-40*to,934-65*to+418*(1-down),.883+.124*down+.036*q+1.65*to,-5.7*(1-down))
 w=1155;mid=974
 im=pic('plates/garage.png')
 oval(c,540,1355,976,91,ink,.234,25)
 plate(c,im,540,mid,w,depth=.79)
 # The projection is shared with the housing, only the inner curtain moves.
 p=out(t,19.51,20.457,2.23)
 c.save()
 c.clipRect(sk.Rect.MakeLTRB(540-.326*w,mid-.211*w,540+.326*w,mid+.295*w),doAntiAlias=True)
 h=mid+.294*w-536*p
 if p<1:rect(c,165,h-5,750,38,ink,.35*(1-p**5),blur=22)
 put(c,pic('plates/door.png'),540,mid-536*p,w,cubic=True)
 c.restore()
 ins(c,t,'in that',408,320,84,19.321,'i',sweep=.049)
 ins(c,t,'cluttered',554,456,151,19.443,sweep=.13)
 ins(c,t,'garage.',561,1545,180,20.231,sweep=.127)
 c.restore()
 leak(c,t,19.4,.62)
