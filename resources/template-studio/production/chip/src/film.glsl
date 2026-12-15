void main(){
   uv=(gl_FragCoord.xy-.5*res)*vec2(1,-1)/res.x;
   best=999.;mat=0;col=vec3(0.);
   if(SC==0)mint();
   else if(SC==1)keyboard();
   else if(SC==2)price();
   else if(SC==3)aisle();
   else if(SC==4)replies();
   else if(SC==5 || SC==6)die();
   else if(SC==7 || SC==10)claude();
   else if(SC==8 || SC==9 || SC==11)cash();
   else if(SC==12)grid();
   else shovel();
   bool light=SC==1||SC==7||SC==10;
   vec3 backdrop=col;
   if(mat!=0){
      col=shade();
      if(SC==1&&mat==8) col*=.73+.27*ramp(-.13,.4,L.z+.15);
      if(SC==8||SC==9||SC==11){
          col*=.83+.17*ramp(-.1,1.8,P.y);
          col=mix(col,vec3(.021,.026,.053),.997*ramp(-.11,.009,uv.y));
          col*=1.-.59*ramp(-.44,-.87,uv.y);
      }
      if(SC==13) col=mix(col,backdrop,ramp(.263,.339,uv.y));
      if(SC==4||SC==5||SC==12||SC==2)col=mix(col,backdrop,.98*ramp(.055,.453,uv.y));
      if(SC==1)col=mix(col,backdrop,smoothstep(.145,.3,uv.y));
   }
   if(SC==0)col=mix(col,backdrop,1.*ramp(.278,.394,abs(uv.y)));
   if(SC==1&&mat==0)col-=vec3(.34,.32,.29)*imp((uv.y+.41)/.24);
   if(SC==4)col*=1.-.57*ramp(-.28,-.81,uv.y);
   if(SC==6)col=mix(col,backdrop,.99*ramp(.16,.288,uv.y));
   if(SC==7)col=mix(col,backdrop,1.*ramp(.145,.284,uv.y));
   if(SC==12)col*=1.-.73*ramp(-.28,-.83,uv.y);
   if(SC==8||SC==9||SC==11)col=mix(col,darkness(uv,envTint*.52+ice*.44),ramp(-.14,.028,uv.y));
   if(SC==12)col=mix(col,backdrop,ramp(.02,.33,uv.y));
   float vign=dot(uv,uv);
   col*=1.-(light?.068:.26)*vign;
   pixel=vec4(max(col,vec3(.0)),1.);
}
