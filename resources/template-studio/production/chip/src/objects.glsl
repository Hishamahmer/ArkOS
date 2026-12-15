void package(vec3 c,mat3 R,float k,float gap,float intensity){
    vec3 Z=R[2]*k;
    // ceramic substrate, interposer, luminous seam, silicon and eight HBM modules
    box(c-.083*Z,R,k*vec3(1.,1.,.066),.032*k,2,vec3(0));
    box(c-.027*Z,R,k*vec3(.994,.994,.012),.009*k,1,vec3(.92,.7,.37));
    box(c,R,k*vec3(1.,1.,.025),.018*k,3,vec3(intensity,0,0));
    box(c+(.042+gap*.30)*Z,R,k*vec3(.767,.756,.031),.024*k,1,vec3(.84,.87,.93));
    box(c+(.068+gap*.34)*Z,R,k*vec3(.744,.734,.009),.008*k,2,vec3(0));
    box(c+(.102+gap*.71)*Z,R,k*vec3(.48,.627,.026),.015*k,5,lime*.86);
    box(c+(.158+gap*.79)*Z,R,k*vec3(.482,.626,.05),.023*k,1,pearl);
    box(c+(.222+gap)*Z,R,k*vec3(.466,.602,.023),.018*k,4,vec3(0));
    vec3 local=transpose(R)*(ro-c)/k;vec3 ray=transpose(R)*rd;
    vec3 hitplane=local+ray*((.115+gap*.51-local.z)/ray.z);
    float x=sign(hitplane.x);
    for(int j=0;j<4;j++){
        box(c+k*R*vec3( .61*x,(float(j)-1.5)*.334,.115+gap*.51),R,k*vec3(.108,.149,.054),.012*k,11,vec3(0));
    }
    vec2 f=vec2(sign(hitplane.x),sign(hitplane.y));
    for(int j=0;j<6;j++){
        float u=.127+float(j)*.127;
        box(c+k*R*vec3(f*vec2(u,.847),.055),R,k*vec3(.043,.019,.027),.008*k,1,vec3(.98,.84,.61));
        box(c+k*R*vec3(f*vec2(.847,u),.055),R,k*vec3(.019,.043,.027),.008*k,1,vec3(.98,.84,.61));
    }
    drum(c+k*R*vec3(f*.902,.051),R,k*.035,k*.019,k*.006,1,vec3(1.,.82,.53));
}
vec3 darkness(vec2 p,vec3 hue){
    return vec3(.017,.023,.048)+hue*(.106*imp(length((p+vec2(.26,.035))*vec2(2.,2.8)))+.06*imp((.69*p.x-p.y+.18+.16*sin(t*2.))/.42))
      +vec3(.022,.026,.044)*imp((.87*p.x+p.y-.14+.15*cos(t*1.5))/.24);
}
vec3 bright(vec2 p){
    float l=.96-.095*length(p)+.063*sin(3.4*p.x+1.5*p.y+t);
    return l*vec3(.99,.994,1.)-vec3(.11,.087,.046)*imp((p.y-.45*p.x+.43)/.14);
}
void mint(){
    float beat=s(1.28,1.84);
    float open=s(0.,.68);
    envTint=mix(fire,lime,beat);
    float fly=s(2.27,2.93);
    camera(4.13+.40*open-1.99*fly,-.079,6.6,.03);
    col=darkness(uv,vec3(.18,.29,.73))+.127*mix(fire,lime,beat)*imp((uv.y+.34*uv.x)/.17);
    // A chip between two flows, with the upper contact catching the first coin.
    mat3 R=rz(-.23+.37*beat+.14*fly)*ry(-.47+.81*s(0.,2.96))*rx(-.89+.27*open+.16*beat-.65*fly);
    vec3 center=vec3(0.,-.08+.14*sin(t*2.4),0.);
    package(center,R,1.38,.036+.125*(1.-beat),1.);
    for(int j=0;j<4;j++){
       float u=float(j);
       float x=(j%2==0?1.:-1.);
       float ph=(t+.47*u)*.274;
       vec3 pos=vec3(x*(1.85-.33*sin(PI*ph+u)),1.23*cos((ph+.075)*PI*1.68),.57+.58*cos(ph*TAU+u));
       mat3 S=ry(.35+ph*TAU*.76+u)*rz(.47*sin(u+t))*rx(-.57+.48*cos(u+ph*TAU));
       coin(pos,S,.386+.05*cos(u*5.),1.,.04);
    }
}
void keyboard(){
    float push=s(.888,1.024)-s(1.064,1.28);
    float second=s(1.38,1.89);
    float crash=s(2.78,3.295);
    camera(4.95-.88*s(0.,1.6)-.32*s(1.79,3.29)-2.36*crash,.98-.17*second-.51*crash,6.7,-.15+.25*second-.09*s(1.63,3.56));
    mat3 R=ry(-.19+.44*second)*rx(-.84+.36*second+.34*crash);
    envTint=vec3(.66,.74,.93);
    col=bright(uv);
    vec3 c=vec3(.1-.21*second,-.37+.31*second,0);
    vec3 eye=transpose(R)*(ro-c),dir=transpose(R)*rd;
    vec2 p=(eye+dir*(.10-eye.z)/dir.z).xy;
    float j=clamp(floor(p.x/1.49+.5),-3.,3.);
    float i=clamp(floor(p.y/1.49+.5),-2.,1.);
    if(p.y<2.37){
       box(c+R*vec3(0.,-1.9,-.49),R,vec3(5.75,4.31,.24),.19,1,vec3(.75,.78,.85));
       box(c+R*vec3(0.,-1.9,-.228),R,vec3(5.48,4.06,.11),.08,2,vec3(0));
    }
    for(int cx=-1;cx<=1;cx++)for(int cy=-1;cy<=1;cy++){
        if(abs(j+cx)>3.||i+cy>1.)continue;
        float a=j+cx,b=i+cy;
        bool hero=(a==0.&&b==0.);
        float depth=hero?push:s(.104,.18)-s(.24,.37);
        if(!hero)depth=imp((dt-(.12+.137*mod(a*8.+b*3.+14.,6.)))/.073);
        int id=hero?(second>.51?4:3):5+int(mod((b==1.?1.:b==0.?4.:b==-1.?7.:8.)+a,10.));
        vec3 k=c+R*vec3(1.49*a,1.49*b,.17-.18*depth-(hero?.25*imp((dt-1.64)/.106):0.));
        box(k,R,vec3(.709,.709,.28),.127,8,vec3(id,0.,1.));
    }
}
void price(){
    float u=s(-.24,1.62);
    camera(2.64+1.8*u,.65,5.7,.02);
    envTint=fire;
    col=darkness(uv,fire)*.8;
    mat3 R=rz(-.15)*ry(.52-u*.86)*rx(-.71+.32*u);
    vec3 c=vec3(0.,-.31-.45*s(.61,1.24),0.);
    box(c-.38*R[2],R,vec3(4.,4.,.1),.03,3,vec3(1.));
    drum(c-.115*R[2],R,1.39,.17,.068,10,vec3(0));
    coin(c+R[2]*(.16+.83*(1.-s(.0,.75))+.065*imp((dt-.83)/.071)),R*rz(.51-u*.72),1.02,1.,0.);
}
void die(){
    bool macro=SC==5;
    float u=macro?s(-.32,2.8):s(-.69,3.52);
    float floatup=macro?0.:.38*s(-.05,.71)*(1.-s(1.21,1.98));
    float rad=macro?(1.54+1.69*u):(4.08+.7*floatup+.38*sin(u*3.)-1.54*s(2.82,3.43));
    camera(rad,macro?(.73+.26*u):.68+.45*floatup,6.39,0.);
    envTint=mix(ice,lime,macro?s(1.4,2.54):.87);
    col=darkness(uv,envTint);
    mat3 R=macro?rz(.89-.55*u)*ry(.2+.12*u)*rx(-.81+.4*u):
        rz(.31-.56*u)*ry(.56-1.12*u)*rx(-.39-.58*sin(PI*u));
    vec3 c=vec3(macro?.85-.31*u:0.,macro?-.38:-.03-.75*floatup,0.);
    package(c,R,1.52,floatup*2.82,1.);
    if(macro){
       for(int i=-2;i<=2;i++)if(i!=0)
          package(c+R*vec3(3.25*i,0.,0.),R,1.52,0.,.3);
    }
}
void claude(){
   bool spin=SC==10;
   float u=s(-.13,duration+.35);
   float x=spin?TAU*.5*u:3.54*(1.-pow(1.-u,4.))-.4;
   mat3 R=rz(.23-.47*u)*ry(spin?x:x-PI)*rx(-.32+.39*u);
   envTint=vec3(.91,.52,.25);
   camera((spin?3.55:4.14)-.37*sin(PI*u)-(spin?.34:1.44)*s(duration-.37,duration+.21),spin?.25:.45,6.4,0.);
   vec3 center=vec3(0.,spin?0.:-.09+.12*sin(TAU*u),0.);
   col=bright(uv)-vec3(.31,.285,.265)*imp(length((uv+vec2(-.028,spin?.308:.482))*vec2(4.4,21.)));
   drum(center,R,1.23,.132,.067,1,vec3(.95,.82,.72));
   drum(center,R,1.206,.166,.051,9,vec3(0.));
}
