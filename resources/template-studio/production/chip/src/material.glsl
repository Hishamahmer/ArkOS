// The Mint | coordinates: Z faces the lens. Local surfaces keep their own tool marks.
uniform vec2 res;
uniform float t, dt, duration;
uniform sampler2D art;
out vec4 pixel;
const float PI=3.14159265, TAU=6.28318531;
const vec3 pearl=vec3(.91,.93,.99), ice=vec3(.41,.55,1.), lime=vec3(.68,1.,.105), fire=vec3(1.,.255,.133), yellow=vec3(1.,.69,.22);
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float ramp(float a,float b,float x){return smoothstep(0.,1.,(x-a)/(b-a));}
float s(float a,float b){return ramp(a,b,dt);}
float imp(float x){return exp(-x*x);}
float h21(vec2 p){vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){
 vec2 id=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(h21(id),h21(id+vec2(1,0)),f.x),mix(h21(id+vec2(0,1)),h21(id+1.),f.x),f.y);
}
float band(float a,float w,float x){return 1.-smoothstep(.52,1.,abs(x-a)/w);}
vec2 rot2(vec2 p,float a){float c=cos(a),b=sin(a);return vec2(p.x*c-p.y*b,p.x*b+p.y*c);}
mat3 rx(float a){float c=cos(a),b=sin(a);return mat3(1,0,0,0,c,b,0,-b,c);}
mat3 ry(float a){float c=cos(a),b=sin(a);return mat3(c,0,-b,0,1,0,b,0,c);}
mat3 rz(float a){float c=cos(a),b=sin(a);return mat3(c,b,0,-b,c,0,0,0,1);}
vec2 uv;
vec3 ro,rd,col,envTint;
float best;
vec3 N,L,P,B,V,aux;
int mat;
mat3 frame;
void camera(float width,float cy,float distance,float roll){
 ro=vec3(0,cy,distance);
 rd=normalize(vec3(rot2(uv,roll)*width,-distance));
}
float mask(int id,vec2 p){
 if(max(abs(p.x),abs(p.y))>.994)return 0.;
 vec2 cell=vec2(id%4,id/4);
 return textureLod(art,(cell+.5+.5*p*vec2(1,-1))*.25,0.1).a;
}
float sdB(vec3 p,vec3 b,float r){
 vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;
}
void hit(float d,vec3 lp,vec3 ln,mat3 orient,vec3 size,int m,vec3 info){
 best=d;L=lp;P=ro+rd*d;N=orient*ln;B=size;mat=m;frame=orient;aux=info;V=transpose(orient)*(-rd);
}
// Bounded analytical entry, then find the fillet. This keeps edges stable in macro.
void box(vec3 center,mat3 R,vec3 size,float r,int m,vec3 info){
 vec3 a=transpose(R)*(ro-center),b=transpose(R)*rd;
 vec3 k=1./b,q=-a*k,g=size*abs(k),lo=q-g,hi=q+g;
 float d=max(max(lo.x,lo.y),lo.z),end=min(min(hi.x,hi.y),hi.z);
 if(d>=best||d<0.||end<d)return;
 vec3 p=a+d*b;
 if(max(max(abs(p.x)-size.x,abs(p.y)-size.y),abs(p.z)-size.z)>-r){
    for(int i=0;i<9;i++){
       float stepd=sdB(p,size,r);
       if(stepd<.00012)break;
       d+=stepd;
       if(d>min(end,best))return;
       p=a+d*b;
    }
    if(sdB(p,size,r)>.001)return;
 }
 vec3 n=normalize(p-clamp(p,-size+r,size-r));
 hit(d,p,n,R,size,m,info);
}
// Cylinder local axis is Z. The barrel and machined rolled edges are independent.
void drum(vec3 center,mat3 R,float rad,float height,float r,int m,vec3 info){
 vec3 a=transpose(R)*(ro-center),b=transpose(R)*rd;
 float k=max(1e-9,dot(b.xy,b.xy)),q=dot(a.xy,b.xy),g=q*q-k*(dot(a.xy,a.xy)-rad*rad);
 if(g<0.)return;
 float v=sqrt(g),nearD=(-q-v)/k,farD=(-q+v)/k;
 vec2 caps=(-a.z+vec2(-height,height))/b.z;
 float d=max(nearD,min(caps.x,caps.y)),end=min(farD,max(caps.x,caps.y));
 if(d>=best||d<0.||end<d)return;
 vec3 p=a+d*b;
 vec2 z;
 for(int i=0;i<7;i++){
    z=vec2(length(p.xy)-rad,abs(p.z)-height)+r;
    float stepd=length(max(z,0.))-r;
    if(stepd<.00012)break;d+=stepd;if(d>min(end,best))return;p=a+d*b;
 }
 vec3 n=normalize(vec3(p.xy/max(.0001,length(p.xy))*max(z.x,0.),max(z.y,0.)*sign(p.z)));
 hit(d,p,n,R,vec3(rad,rad,height),m,info);
}
vec3 studio(vec3 r,float rough){
    r.xz=rot2(r.xz,.165*sin(.93*t)+.20);
    vec3 a=vec3(.047,.065,.106)+.05*r.y;
    float w=r.y+.41*r.x-.1*r.z;
    a+=pearl*(.58*imp((w-.53)/(.22+rough))+.48*band(.61,.09+rough,w));
    a+=vec3(.72,.81,1.)*1.15*imp((w+.28)/(.037+rough*.72));
    a+=envTint*(1.2*imp((r.x+.79+.23*r.z)/(.12+rough))+.75*imp((w+.89)/.26));
    a+=vec3(1.,.92,.79)*imp((r.x-.7+.2*r.y)/(.045+rough))*.85;
    a+=vec3(.53,.57,.78)*(.4+.55*smoothstep(-.45,.8,r.y))*(1.-smoothstep(-.93,-.15,r.z));
    return a;
}
vec3 metal(vec3 n,vec3 tone,float rough){
    vec3 r=reflect(rd,n);float edge=pow(1.-sat(dot(n,-rd)),3.);
    return tone*mix(studio(r,rough),vec3(.45,.5,.58),sat(rough*1.12))+edge*mix(.86*envTint,pearl,.62)*.42;
}
float pave(vec2 x,float num,float border){
    vec2 q=abs(fract(x*num)-.5)*2.;
    return 1.-smoothstep(1.-border,1.-border*.54,max(q.x,q.y));
}
vec3 silicon(vec2 p,vec3 n){
   vec2 q=abs(p);
   vec2 g=vec2(11.,14.);
   vec2 cell=floor(q*g);
   float value=h21(cell);
   float sweep=.5+.5*cos(3.6*p.x+2.3*p.y+2.77*t);
   vec3 tint=.58+.42*cos(vec3(0.,2.,4.)+q.x*1.2+sin(t)*1.83+value*.32);
   vec3 c=mix(vec3(.047,.055,.108),vec3(.17,.31,.435),value);
   c+=.125*tint*(.22+.78*sweep);
   c*=.47+.53*pave(q*g,1.,.12);
   c+=.05*pave(q*vec2(28.,123.),1.,.52)*vec3(.75,1.,1.);
   c+=.08*band(.82,.01,q.y)*pearl+.052*band(.02,.005,q.x);
   float sum=q.y+.23*p.x;
   float l=mask(1,p*1.17);
   float pl=max(q.x,q.y);
   c=mix(c,c*.265+.015,1.-smoothstep(.53,.59,pl));
   c=mix(c,lime+.21*pearl,l);
   c+=vec3(.11,.2,.32)*imp((sum-.54+.46*sin(t*1.62))/.18);
   c+=.16*metal(n,vec3(.67,.81,1.),.12);
   c+=band(.98,.018,pl)*lime*.9;
   c+=band(.963,.014,pl)*vec3(.6);
   return c;
}
vec3 board(vec2 p,vec3 n,float level){
   vec2 q=abs(p); if(q.x<q.y)q=q.yx;
   float z=q.x;
   float angle=atan(q.y,q.x);
   float paths=q.y+.37*clamp(q.x-.53,0.,.19)+.06*clamp((q.x-.8)*7.,0.,1.);
   float line=band(.5,.128,fract(paths*93.));
   float gr=pave(q,32.,.32);
   float tracks=band(.5,.18,fract(angle*106.));
   float pin=ramp(.3,.1,length(fract(q*42.)-.5));
   vec3 c=vec3(.018,.06,.059)+vec3(.032,.066,.051)*line;
   c+=metal(n,vec3(.42,.74,.73),.1)*.31;
   c+=vec3(.29,.43,.42)*gr*float(z>.80&&z<.92)*(.53+.47*sin(166.*q.x));
   c+=vec3(.7,.57,.302)*pin*float(z>.923);
   c+=band(.97,.005,z)*yellow;
   c+=lime*(tracks*.61+.07)*level*imp((z-fract(t*.68)*1.44)/.15);
   c+=band(.762,.005,z)*lime*.54;
   return c;
}
vec3 shade(){
    vec3 n=N;vec3 ln=transpose(frame)*n;
    vec2 p=L.xy/B.xy;
    vec2 q=abs(p);float side=max(q.x,q.y);float a=atan(p.y,p.x),r=length(p);
    vec3 h=reflect(rd,n);
    float facing=sat(dot(n,-rd));
    float brushed=noise(vec2(L.x*35.,L.y*1700.))-.5;
    vec3 c=metal(n,vec3(.91,.93,.97),.065)*(.95+.1*brushed);
    float diffuse=max(0.,dot(n,normalize(vec3(-.27,.69,.77))));
    if(mat==1){
        c*=aux;
    }else if(mat==2){
        c=vec3(.022,.025,.054)+.11*c+.035*diffuse;
    }else if(mat==3){
        c=mix(.6*c,board(p,n,aux.x),smoothstep(.6,.97,abs(ln.z)));
    }else if(mat==4){
        c=mix(c,silicon(p,n),smoothstep(.4,.98,abs(ln.z)));
    }else if(mat==5){
        c=aux*(.86+.28*diffuse)+.17*c;
    }else if(mat==6){
        p.x*=sign(ln.z);float pattern=mask(0,p*.98);
        float offset=.004;
        vec2 dn=vec2(mask(0,(p+vec2(offset,0))*.98),mask(0,(p+vec2(0,offset))*.98))-pattern;
        vec3 nt=normalize(n-frame*vec3(dn*.72,0));
        float rings=band(.915,.009,r)+.45*band(.89,.006,r)+.4*band(.731,.003,r);
        float shell=band(.94,.028,r);
        float glint=pow(abs(sin(2.*a-1.94*t-.4*L.z)),6.);
        float lath=noise(vec2(r*580.,4.*a));
        vec3 core=metal(nt,vec3(1.,.93,.8),.16)*.58+vec3(.4,.395,.36)*(.57+glint*.5+lath*.16);
        core+=vec3(.31,.33,.3)*rings;
        vec3 front=mix(core,.096*vec3(.77,.68,.56)+.12*metal(nt,vec3(1.),.12),pattern);
        front+=abs(dn.y)*.39+abs(dn.x)*.3;
        front=mix(front,metal(nt,vec3(1.),.08)+.18,shell);
        float angle=atan(L.y,L.x);
        float knurl=.62+.36*smoothstep(-.5,.5,sin(angle*132.));
        float z=fract((B.z-L.z)/aux.z);
        float beveled=band(.06,.055,z)-band(.934,.07,z);
        vec3 wall=metal(normalize(n+frame[2]*beveled*.68),vec3(1.),.12)*knurl;
        wall+=.18+band(.88,.043,z)*.26;
        wall*=.36+.64*smoothstep(.0,.135,min(z,1.-z));
        wall*=.66+.34*smoothstep(-B.z,B.z,L.z);
        c=mix(wall,front,smoothstep(.2,.97,abs(ln.z)));
        vec3 tint=mix(vec3(1.,.78,.46),vec3(.92,.97,1.),aux.y);
        c*=tint;
        c+=.24*envTint*sq(1.-facing)+envTint*.22*band(.974,.016,r)*abs(ln.z);
        c+=.12*imp((p.y+p.x*.2-.69*sin(t*3.))/.26)*abs(ln.z);
    }else if(mat==7){
        c=.055*metal(n,pearl,.25)+aux*(.64+.37*diffuse);
        c+=.02*noise(L.xy*600.);
        c+=.24*pow(1.-facing,2.)+.085*imp((h.x+.8)/.32);
    }else if(mat==8){
        float ink=mask(int(aux.x),p)*smoothstep(.65,.98,ln.z);
        if(aux.x<4.5)ink=mask(dt<1.64?3:4,p)*smoothstep(.65,.98,ln.z);
        vec3 base=mix(pearl*.95,vec3(.09,.095,.126),aux.y);
        if(aux.x<4.5)base=aux.z>0.?lime:vec3(.97,.34,.16);
        vec3 plastic=base*(.55+.47*diffuse)+.115*c+.025*(noise(L.xy*375.)-.5);
        c=mix(plastic,aux.y>.5?pearl:vec3(.023,.035,.05),ink);
        c+=.21*sq(1.-facing);
    }else if(mat==9){
        float rings=band(.91,.016,r)+band(.96,.015,r);
        c=.18*c+.085;
        float maskC=mask(2,p*1.04);
        c=mix(c,vec3(.83,.307,.167)+.17*diffuse+.11*c,abs(ln.z));
        c+=.28*rings;
        c=mix(c,vec3(1.,.976,.89),maskC*smoothstep(.66,.97,ln.z));
    }else if(mat==10){
        c=mix(.21*c,.03+.13*c,abs(ln.z));
        c+=band(.86,.013,r)*.65;
        c+=band(.907,.007,r)*.2;
        c+=band(.93,.02,r)*envTint*(1.24+.46*cos(t*3.));
        c+=band(.717,.022,r)*envTint*1.3;
        c*=.4+.6*r;
    }else if(mat==11){
        c=.09*c+.025+diffuse*.016;
        c+=band(.75,.017,side)*.12;
        c+=.24*mask(15,p*1.2)*smoothstep(.5,.97,ln.z);
    }else if(mat==12){
        c*=vec3(1.16,.78,.28);
        c+=vec3(.36,.167,.02)*diffuse;
        c*=.81+.19*smoothstep(-2.24,-1.48,P.y);
        c*=.94+.079*noise(L.xy*212.);
        c+=.23*pow(1.-facing,4.);
    }else if(mat==13){
        c=.07+.13*c+vec3(.1)*diffuse;
        c=mix(c,aux,mask(1,p*1.28)*smoothstep(.65,.96,ln.z));
    }
    return c;
}
void coin(vec3 pos,mat3 R,float rad,float count,float silver){
    float stepC=rad*.145;
    drum(pos,R,rad,.5*count*stepC,.022*rad,6,vec3(0,silver,stepC));
}
