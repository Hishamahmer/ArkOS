"""Product photography for NO ROOM. World units are centimetres. Origin is the front view centre."""
import bpy as b,math,sys,os,random,time
from math import sin,cos,pi,radians as rad
from mathutils import Vector,Euler
from pathlib import Path
root=Path(__file__).resolve().parents[1]
os.chdir(root)
args=sys.argv[sys.argv.index('--')+1:];what=args[0]
rand=random.Random(912)
def clean():
 b.ops.wm.read_factory_settings(use_empty=True)
 sc=b.context.scene
 sc.render.engine='CYCLES'
 sc.cycles.samples=12
 sc.cycles.max_bounces=5
 sc.cycles.diffuse_bounces=2
 sc.cycles.glossy_bounces=3
 sc.cycles.sample_clamp_indirect=4.
 sc.cycles.use_denoising=True
 sc.cycles.use_adaptive_sampling=True
 sc.cycles.adaptive_threshold=.068
 sc.cycles.seed=19
 sc.render.use_persistent_data=True
 sc.render.image_settings.file_format='PNG'
 sc.render.image_settings.compression=12
 sc.render.image_settings.color_mode='RGBA'
 sc.render.film_transparent=True
 sc.render.resolution_percentage=100
 sc.render.fps=60
 sc.render.threads_mode='FIXED';sc.render.threads=12
 sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
 sc.world=b.data.worlds.new('Softbox');sc.world.use_nodes=True
 sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.31,.29,.28,1)
 try:
  prefs=b.context.preferences.addons['cycles'].preferences
  prefs.compute_device_type='OPTIX'
  prefs.get_devices()
  active=False
  for dev in prefs.devices:
   dev.use=(dev.type=='OPTIX')
   if dev.use:active=True
  if active:sc.cycles.device='GPU'
  print('Cycles',sc.cycles.device,flush=True)
 except Exception as e:print(e)
 return sc
sc=clean()
def reset():
 for o in list(b.data.objects):
  if o.type not in ('CAMERA','LIGHT'):b.data.objects.remove(o,do_unlink=True)
def paint(name,col,met=0,rough=.45,grain=0,uneven=0,em=0):
 m=b.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes;l=m.node_tree.links;bs=n.get('Principled BSDF')
 bs.inputs['Metallic'].default_value=met
 bs.inputs['Roughness'].default_value=rough
 bs.inputs['Base Color'].default_value=(*col,1)
 if em:bs.inputs['Emission Color'].default_value=(*col,1);bs.inputs['Emission Strength'].default_value=em
 if grain:
  coords=n.new('ShaderNodeTexCoord')
  noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=grain;noise.inputs['Detail'].default_value=3.4;noise.inputs['Roughness'].default_value=.63
  l.new(coords.outputs['Object'],noise.inputs['Vector'])
  bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.38;bump.inputs['Distance'].default_value=.13/grain
  l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],bs.inputs['Normal'])
  r=n.new('ShaderNodeMapRange');r.inputs[3].default_value=rough*.56;r.inputs[4].default_value=rough*1.48
  l.new(noise.outputs['Fac'],r.inputs[0]);l.new(r.outputs[0],bs.inputs['Roughness'])
  if uneven:
   noise2=n.new('ShaderNodeTexNoise');noise2.inputs['Scale'].default_value=2.3;noise2.inputs['Detail'].default_value=7
   l.new(coords.outputs['Object'],noise2.inputs['Vector'])
   mix=n.new('ShaderNodeMixRGB');mix.inputs[1].default_value=(*[c*(1-uneven) for c in col],1);mix.inputs[2].default_value=(*[c*(1+uneven) for c in col],1)
   l.new(noise2.outputs['Fac'],mix.inputs[0]);l.new(mix.outputs[0],bs.inputs['Base Color'])
 return m
nickel=paint('Brushed steel',(.46,.46,.44),.94,.235,110,.35)
chrome=paint('Reflector',(.74,.725,.69),1,.133,142)
pewter=paint('Graphite',(.1,.102,.105),.86,.27,71,.4)
black=paint('Bakelite',(.014,.016,.018),.27,.295,94,.45)
coal=paint('Grip',(.009,.010,.011),.04,.57,81,.4)
lacquer=paint('Racing red',(.59,.019,.006),.42,.24,120,.49)
signal=paint('Pointer',(.95,.052,.009),.12,.37,0,0,.14)
paper=paint('Bone',(.87,.8,.64),.02,.48,0,0,.12)
white=paint('White',(.96,.92,.80),.02,.38,0,0,.42)
brass=paint('Brass',(.52,.285,.112),.88,.24,83,.35)
def empty(pos=(0,0,0),p=None,rot=(0,0,0)):
 o=b.data.objects.new('Assembly',None);b.context.collection.objects.link(o)
 o.location=pos;o.rotation_euler=rot;o.parent=p
 return o
def finish(o,m,edge=0,p=None,rot=None,smooth=False):
 if m:o.data.materials.append(m)
 if smooth or edge:
  for face in o.data.polygons:face.use_smooth=True
 if edge:
  mod=o.modifiers.new('Rolled lip','BEVEL');mod.width=edge;mod.segments=5;mod.harden_normals=True
  if not smooth:
   mod=o.modifiers.new('Normals','WEIGHTED_NORMAL');mod.keep_sharp=True
 o.parent=p
 if rot:o.rotation_euler=rot
 return o
def box(pos,sz,m,bev=0,p=None,r=None):
 b.ops.mesh.primitive_cube_add(size=1,location=pos)
 o=b.context.object
 for v in o.data.vertices:
  for j in range(3):v.co[j]*=sz[j]
 return finish(o,m,bev,p,r)
ax={'x':(0,pi/2,0),'y':(pi/2,0,0),'z':(0,0,0)}
def cyl(pos,ra,h,m,axis='z',bev=.008,p=None,n=64):
 b.ops.mesh.primitive_cylinder_add(vertices=n,radius=ra,depth=h,location=pos)
 return finish(b.context.object,m,bev,p,ax[axis] if isinstance(axis,str) else axis)
def ring(pos,R,r,m,axis='y',p=None):
 b.ops.mesh.primitive_torus_add(major_segments=80,minor_segments=16,major_radius=R,minor_radius=r,location=pos)
 return finish(b.context.object,m,0,p,ax[axis],True)
def tube(seq,r,m,p=None,bez=True):
 c=b.data.curves.new('Lead','CURVE');c.dimensions='3D';c.resolution_u=20;c.bevel_depth=r;c.bevel_resolution=5
 sp=c.splines.new('BEZIER' if bez else 'POLY')
 if bez:
  sp.bezier_points.add(len(seq)-1)
  for a,v in zip(sp.bezier_points,seq):
   a.co=v;a.handle_left_type='AUTO';a.handle_right_type='AUTO'
 else:
  sp.points.add(len(seq)-1)
  for a,v in zip(sp.points,seq):a.co=(*v,1)
 o=b.data.objects.new('Lead',c);b.context.collection.objects.link(o);return finish(o,m,0,p)
ft=b.data.fonts.load('C:/Windows/Fonts/arialbd.ttf')
cond=b.data.fonts.load('C:/Windows/Fonts/arialnb.ttf')
def text(s,pos,sz,m,p=None,ft=ft,r=(pi/2,0,0),w=1,spacing=1):
 c=b.data.curves.new('Letterpress','FONT');c.body=s;c.align_x='CENTER';c.align_y='CENTER';c.size=sz;c.font=ft;c.space_character=spacing
 c.extrude=.0015;c.resolution_u=10
 o=b.data.objects.new(s,c);o.location=pos;o.scale.x=w;b.context.collection.objects.link(o);return finish(o,m,0,p,r)
def screw(x,y,z,scale,p=None):
 a=empty((x,y,z),p,(0,rand.random()*3,0));a.scale=(scale,)*3
 cyl((0,0,0),.115,.046,pewter,'y',.011,a,36);cyl((0,-.034,0),.089,.066,nickel,'y',.016,a,40);box((0,-.067,0),(.146,.006,.022),coal,.002,a)
def aim(o,pt=(0,0,0)):o.rotation_euler=(Vector(pt)-o.location).to_track_quat('-Z','Y').to_euler()
def light(pos,power,sx,sy=None,col=(1,.955,.88)):
 b.ops.object.light_add(type='AREA',location=pos);o=b.context.object;o.data.energy=power;o.data.color=col;o.data.shape='RECTANGLE'
 o.data.size=sx;o.data.size_y=sy or sx;aim(o);return o
b.ops.object.camera_add(location=(0,-23,1.2))
cam=sc.camera=b.context.object;cam.data.lens=72;aim(cam)
key=light((-4,-5,7),640,4,7);rim=light((4.4,2,5.8),890,2,6,(.84,.91,1));fill=light((6,-6,.5),280,1.2,6,(.84,.9,1));bounce=light((-3,-3,-5),90,6,3,(1,.76,.58))
def photo(path,x=1220,y=1020,samples=12):
 sc.render.resolution_x=x;sc.render.resolution_y=y;sc.cycles.samples=samples
 sc.render.filepath=str(root/'assets'/path)
 t0=time.time();b.ops.render.render(write_still=True);print('OK',path,x,y,round(time.time()-t0,2),flush=True)
def sat(q):return min(max(q,0),1)
def ease(q):
 q=sat(q);return q*q*(3-2*q)
def pulse(q):return ease((q+.079)/.079)*(1-ease((q-.018)/.106))
def tally():
 t=empty()
 # Die-cast body and rolled caps
 cyl((0,0,0),1.48,3.76,black,'x',.137,t,128)
 for sign in [-1,1]:
  X=lambda x:x*sign
  for x,r,w,m in [(1.52,1.508,.09,pewter),(1.62,1.532,.13,chrome),(1.762,1.492,.204,nickel),(1.89,1.36,.05,pewter),(1.94,1.293,.09,nickel),(2,1.14,.04,chrome)]:
   cyl((X(x),0,0),r,w,m,'x',min(.045,w*.32),t,112)
  ring((X(2.01),0,0),1.074,.033,pewter,'x',t)
  for k in range(3):
   a=k*2*pi/3;cyl((X(2.036),.88*cos(a),.88*sin(a)),.083,.035,pewter,'x',.01,t,24)
 # side knob
 cyl((2.11,0,0),.34,.39,nickel,'x',.04,t)
 cyl((2.46,0,0),.801,.58,black,'x',.086,t)
 for j in range(42):
  a=2*pi*j/42
  cyl((2.45,.793*cos(a),.793*sin(a)),.043,.462,black,'x',.016,t,12)
 cyl((2.752,0,0),.615,.034,pewter,'x',.01,t);cyl((2.78,0,0),.38,.045,chrome,'x',.016,t)
 # Finger bail
 tube([(-1.28,.12,.87),(-1.25,.23,1.86),(-1.27,.27,2.54),(-.96,.27,2.96),(-.42,.24,2.97),(-.11,.22,2.52),(-.2,.19,1.41)],.082,chrome,t)
 box((-.79,.25,1.44),(1.69,.53,.20),pewter,.07,t)
 for x in (-1.28,-.2):cyl((x,.2,1.57),.14,.22,nickel,'z',.018,t)
 # front winding window
 verts=[];faces=[]
 for k in range(129):
  a=rad(24+312*k/128)
  for xx in (-1.49,1.49):verts.append((xx,-.626-1.393*cos(a),.042+1.393*sin(a)))
  if k: faces.append((2*k-2,2*k-1,2*k+1,2*k))
 mesh=b.data.meshes.new('Hood');mesh.from_pydata(verts,[],faces)
 shell=b.data.objects.new('Hood',mesh);b.context.collection.objects.link(shell);finish(shell,black,0,t,None,True)
 shell.modifiers.new('Thickness','SOLIDIFY').thickness=.049
 shell.modifiers.new('Round','BEVEL').width=.012
 box((0,-1.35,0),(3.39,.62,1.91),pewter,.24,t)
 box((0,-1.637,0),(3.36,.185,1.756),nickel,.088,t)
 box((0,-1.731,0),(3.142,.086,1.495),black,.042,t)
 box((0,-1.784,.04),(2.61,.088,1.094),coal,.035,t)
 reels=[]
 for j in range(4):
  x=(j-1.5)*.625
  o=empty((x,-.626,.042),t);reels.append(o)
  cyl((0,0,0),1.291,.596,coal,'x',.016,o,112)
  for k in range(10):
   a=k*pi/5
   text(str(k),(0,-1.295*cos(a),1.295*sin(a)),.89,white if j!=3 else signal,o,ft,(pi/2-a,0,0),.969)
  if j!=3:box((x+.313,-1.918,.04),(.026,.044,1.049),black,.006,t)
 for s in [-1,1]:
  for z in [-.54,.54]:screw(s*1.427,-1.785,z,.87,t)
 for s in [-1,1]:
  box((0,-1.868,s*.595+.036),(2.675,.169,.17),pewter,.035,t)
  box((0,-1.941,s*.686+.036),(2.593,.019,.018),chrome,.006,t)
 # mechanical press and guide
 cyl((.876,-.064,1.481),.37,.31,pewter,'z',.05,t)
 cyl((.876,-.064,1.66),.28,.14,nickel,'z',.03,t)
 pl=empty((.876,-.064,1.5),t)
 cyl((0,0,.5),.143,.92,chrome,'z',.02,pl)
 cyl((0,0,.93),.45,.116,pewter,'z',.042,pl)
 cyl((0,0,1.042),.519,.229,lacquer,'z',.073,pl)
 ring((0,0,1.15),.388,.009,signal,'z',pl)
 box((0,-1.438,-1.04),(2.192,.16,.394),black,.062,t,(rad(23),0,0))
 text('R E P S', (0,-1.522,-1.057),.275,paper,t,ft,(pi/2+rad(23),0,0),1.08,1.1)
 cam.location=(.3,-19.72,1.75);aim(cam,(.235,0,.49));cam.data.lens=67
 nums=list(range(208,430))+list(range(972,1075)) if len(args)==1 else range(int(args[1]),int(args[2])+1,int(args[3]) if len(args)>3 else 1)
 for i in nums:
  sec=i/60
  if i<600:
   u=sat((sec-3.53)/3.61);hits=[3.895,4.303,4.714,5.108,5.482,5.817,6.105,6.393];initial=92
   t.rotation_euler=(rad(-4+11*sin(u*pi)),rad(-17+26*ease(u)),rad(37*cos((u+.08)*pi)*.87))
   x,y=1344,1228
  else:
   u=sat((sec-16.2)/1.69);hits=[16.898,17.343];initial=0
   t.rotation_euler=(rad(4-7*u),rad(4-7*ease(u)),rad(-11+19*ease(u)))
   x,y=1792,1540
   cam.location=(0,-18,1.05);aim(cam,(.25,0,.616))
  pl.location.z=1.5-.489*sum(pulse(sec-h) for h in hits)
  for j,o in enumerate(reels):
   d=10**(3-j);k=initial//d+sum(ease((sec-h+.052)/.104) for a,h in enumerate(hits,1) if (initial+a)%d==0)
   o.rotation_euler.x=k*pi/5
  photo(f'tally/{i:04}.png',x,y,12)
if what=='tally':tally()
if what in ('garage','cartons','panel','trip','set'):
 exec(compile(Path('src/workshop.py').read_text('utf8'),'workshop.py','exec'))
