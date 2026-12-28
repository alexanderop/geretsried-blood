#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
precision highp sampler2DArray;
// Shared by every fragment shader and by the vertex shaders of everything instanced: one sun,
// one sky, one tone curve, one ground.
uniform sampler2D sky;
uniform sampler2DArray materials;
uniform sampler2D field, glow; // r contact shade, g lamp light: finely for the tile being drawn, coarsely for the whole map
uniform bool own; // Is this surface part of a tile that has its own field?
uniform vec2 tile; // centre of the map tile being drawn
uniform sampler2DShadow depth;
uniform mat4 sun;
uniform vec3 eye;
uniform int mode;
uniform bool shadowPass;
uniform float reach; // width of the shadow map in metres
uniform float clock;
uniform float air; // the same clock for the weather. It starts again after WEATHER_LOOP seconds, and nothing jumps there
uniform vec2 still; // distances over which the swaying of a tree fades, because it becomes smaller than a pixel
uniform vec4 span; // distances over which something fades in and out again, in metres
uniform highp sampler2D terrain; // ground heights, one every grid.z metres
uniform vec4 grid; // west and north of the first height, step in metres, lowest ground
uniform vec4 area; // west, north, width and depth of the map
uniform uint sheet[32]; // which tiles are on the map: one row each, a bit per column
// Positions are measured from the ground: y is the height above it, lift how high the ground
// itself lies there. So a wall or a lamp looks the same on a hill as in the valley.
#ifdef VERTEX
out float lift;
// The same as height() in engine/relief.blood.
float ground(vec2 at){
    ivec2 most=textureSize(terrain,0)-1;
    vec2 q=clamp((at-grid.xy)/grid.z,vec2(0.),vec2(most));
    ivec2 k=min(ivec2(q),most-1);
    vec2 f=q-vec2(k);
    float a=texelFetch(terrain,k,0).r, d=texelFetch(terrain,k+1,0).r;
    if(f.x>f.y){float b=texelFetch(terrain,k+ivec2(1,0),0).r;return a+f.x*(b-a)+f.y*(d-b);}
    float c=texelFetch(terrain,k+ivec2(0,1),0).r;
    return a+f.y*(c-a)+f.x*(d-c);
}
#else
in float lift;
#endif
vec3 raised(vec3 at){return vec3(at.x,at.y+lift,at.z);}
// The map need not be a rectangle.
bool outside(vec2 at){
    ivec2 k=ivec2(floor((at-area.xy)/TILE));
    return k.x<0 || k.y<0 || k.x>31 || k.y>31 || (sheet[k.y]>>k.x&1u)==0u;
}
float noise(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
// ---- Weather ----
// All of it depends on the place on the map and on the time alone, so it knows no tiles and no versions of them.
const vec2 WIND=vec2(.9397,-.342); // blows to the east-north-east
const float ROUND=6.2831853/WEATHER_LOOP; // times a whole number, this is a frequency that fits into the loop
// Smooth noise that travels with the wind. size is that of a patch along and across the wind, in metres. In one loop
// a whole number of patches passes, and the pattern repeats after them.
float drifting(vec2 at,vec2 size,float patches,float clock){
    vec2 p=vec2(dot(at,WIND),dot(at,vec2(-WIND.y,WIND.x)))/size;
    p.x-=clock*patches/WEATHER_LOOP;
    vec2 i=floor(p), f=p-i;
    f*=f*f*(f*(f*6.-15.)+10.);
    float a=mod(i.x,patches), b=mod(i.x+1.,patches);
    return mix(mix(noise(vec2(a,i.y)),noise(vec2(b,i.y)),f.x),mix(noise(vec2(a,i.y+1.)),noise(vec2(b,i.y+1.)),f.x),f.y);
}
// Strength of the wind, 0 to 1: a slow wave over the map at 8 m/s, and gusts that run through it at 11 m/s.
float wind(vec2 at,float clock){
    float wave=drifting(at,vec2(420.,600.),69.,clock);
    // The front of a gust is ragged: the wave pushes it forwards and aside.
    float gust=drifting(at+wave*vec2(150.,190.),vec2(75.,190.),528.,clock);
    return clamp(.08+.36*wave+(.34+.5*wave)*smoothstep(.48,.86,gust),0.,1.);
}
// Which way and how far something bends in it. blow is wind() at the same place. It rocks more the harder it blows.
vec2 sway(vec2 at,float blow,float clock){
    float rock=sin(1500.*ROUND*clock-dot(at,vec2(.35,.21))), shake=sin(2130.*ROUND*clock+dot(at,vec2(.17,-.41)));
    return blow*((1.+.24*rock)*WIND+.20*shake*vec2(-WIND.y,WIND.x));
}
// Leaves and blades show their pale side where a gust passes.
float sheen(float blow){return 1.+.30*(blow-.36);}
// How much of the sun a cloud takes away, 0 to 1. They drift at 6.5 m/s.
float clouds(vec2 at,float clock){
    return smoothstep(.45,.63,.66*drifting(at,vec2(640.,500.),37.,clock)+.34*drifting(at+900.,vec2(240.,210.),97.,clock));
}
vec3 linear(vec3 c){return pow(max(c,vec3(0.)),vec3(2.2));}
vec3 sunward(){return -normalize(vec3(sun[0].z,sun[1].z,sun[2].z));}
vec3 viewer(vec3 at){return normalize(eye-raised(at));}
vec3 skylight(vec3 d,float blur){
    vec3 s=sunward();
    float up=max(d.y,0.), turn=atan(d.x,d.z)-atan(s.x,s.z);
    float height=asin(clamp(up,0.,1.))/1.5707963;
    vec3 photo=linear(textureLod(sky,vec2(fract(.59+turn/6.2831853),1.-height*.985-.012),blur).rgb);
    vec3 c;
    if(mode==0) c=photo*1.55;
    else if(mode==1){
        float light=dot(photo,vec3(.33));
        float toward=.5+.5*dot(normalize(d.xz+1e-4),normalize(s.xz));
        c=mix(mix(vec3(.62,.26,.13),vec3(1.5,.62,.20),toward*toward),mix(vec3(.10,.14,.29),vec3(.20,.21,.34),toward),pow(height,.42));
        c*=.62+1.1*light;
    }else c=mix(vec3(.030,.036,.062),vec3(.006,.010,.026),pow(height,.5))+photo*vec3(.010,.013,.022);
    // Below the horizon reflections see the ground.
    vec3 ground=mode==0?vec3(.20,.21,.18):mode==1?vec3(.13,.10,.09):vec3(.008,.010,.014);
    return mix(ground,c,smoothstep(-.06,.02,d.y));
}
// Above the clouds.
vec3 sunshine(){return mode==0?vec3(3.05,2.78,2.36):mode==1?vec3(3.3,1.62,.66):vec3(.055,.075,.13);}
// On the ground. The shadow of a cloud takes at most 35 % by day, less from the low sun, and there is none at night.
// overcast is clouds() here. Every shader sets it once: city.frag per pixel, the others per tree, car or blade.
float overcast=0.;
vec3 sunlight(){return sunshine()*(1.-(mode==0?.35:mode==1?.16:0.)*overcast);}
vec3 ambient(vec3 n){
    vec3 top=mode==0?vec3(.66,.80,1.04):mode==1?vec3(.34,.35,.50):vec3(.044,.060,.112);
    vec3 low=mode==0?vec3(.42,.40,.34):mode==1?vec3(.27,.19,.14):vec3(.020,.022,.032);
    return mix(low,top,.5+.5*n.y);
}
// One hard sample, for shaders without a pixel position.
float shaded(vec3 light){
    if(min(light.x,light.y)<0. || max(light.x,light.y)>1.) return 1.;
    return textureLod(depth,vec3(light.xy,light.z-.0004),0.);
}
#ifndef VERTEX
uniform vec2 shown; // share of the pixels that belong to this version of a tile, from and to
// Dissolves pixel by pixel. Whatever takes over at the same distances fills exactly the gaps.
// Copies of a mesh take turns: each has its own moment, so few are half dissolved at a time.
float moment(float seed){return fract(sin(seed*91.7)*4375.5);}
void dissolve(float away,float turn,vec2 part){
    float t=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    if(turn>=0.) t=turn*.88+t*.12;
    if(t<part.x || t>=part.y) discard;
    if(away<mix(span.x,span.y,t) || away>=mix(span.z,span.w,t)) discard;
}
float shadowed(vec3 light,vec3 n){
    if(min(light.x,light.y)<0. || max(light.x,light.y)>1.) return 1.;
    float a=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
    float slope=1.-clamp(dot(n,sunward()),0.,1.);
    // Same distance in metres however deep the shadow map is, see frame() in engine.blood.
    float bias=(reach*(1.7e-6+4.2e-6*slope)+.00006)*600.*length(vec3(sun[0].z,sun[1].z,sun[2].z)), wide=max(.00042,.085/reach), sum=0.;
    for(int i=0;i<8;i++){
        float t=(float(i)+.5)*.125;
        vec2 o=r*vec2(cos(float(i)*2.39996),sin(float(i)*2.39996))*sqrt(t)*wide;
        sum+=texture(depth,vec3(light.xy+o,light.z-bias));
    }
    return sum*.125;
}
#endif
// What is baked on the ground plan. The field of a tile reaches a little over its border, see LIGHT in host/mason.js.
vec2 baked(vec2 at){return own?texture(field,(at-tile)/TILE/1.0625+.5).rg:texture(glow,(at-area.xy)/area.zw).rg;}
vec3 lamps(vec3 at,vec3 n){
    if(mode==0) return vec3(0.);
    float g=baked(at.xz).g;
    vec3 c=linear(vec3(1.,.80,.54))*g*(mode==2?2.1:.34)*(1.-smoothstep(1.,7.,at.y))*(.45+.55*max(n.y,.2));
    // Festoon lights over the market aisle, in the axes of plaza().
    vec2 st=at.xz-vec2(81.,-48.);
    float t=dot(st,vec2(-.64,.768)), w=abs(dot(st,vec2(.768,.64)));
    if(t>-17. && t<19. && w<6.4 && at.y<3.3){
        float ends=smoothstep(-17.,-13.,t)*(1.-smoothstep(15.,19.,t));
        c+=linear(vec3(1.,.82,.58))*ends*(1.-smoothstep(3.6,6.4,w))*(mode==2?.72:.36)*(.62+.38*n.y);
    }
    return c;
}
// Diffuse plus one glossy layer. gloss 0 is matt, 1 a mirror-like lacquer.
vec3 lit(vec3 albedo,vec3 n,vec3 at,float shade,float occlusion,float gloss,float f0){
    vec3 v=viewer(at), s=sunward(), h=normalize(v+s);
    float nl=max(dot(n,s),0.), nv=max(dot(n,v),.02);
    vec3 direct=sunlight()*nl*shade, c=albedo*(ambient(n)*occlusion+direct+lamps(at,n));
    float fresnel=f0+(1.-f0)*pow(1.-nv,5.)*gloss;
    float power=exp2(2.+9.*gloss);
    c*=1.-fresnel*gloss;
    c+=skylight(reflect(-v,n),mix(7.,.5,gloss))*fresnel*gloss*occlusion;
    c+=direct*pow(max(dot(n,h),0.),power)*(power+8.)*.035*fresnel*gloss;
    return c;
}
// Linear light. post.frag applies exposure and the tone curve.
vec4 finish(vec3 c,vec3 at){return vec4(min(c,vec3(60.)),1.);}
// Surface relief from the stacked photo materials. x is brightness, yz the slope.
vec3 relief(vec2 uv,int layer){
    vec3 m=texture(materials,vec3(uv,float(layer))).rgb;
    return vec3(m.r*2.,m.gb*2.-1.);
}
// Smooth value noise for natural surfaces.
float soft(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f*=f*(3.-2.*f);
    return mix(mix(noise(i),noise(i+vec2(1,0)),f.x),mix(noise(i+vec2(0,1)),noise(i+vec2(1,1)),f.x),f.y);
}
// Colour of mown grass before light falls on it. photo is the aerial, blurred over several
// metres: it only says how dry the lawn is, not how bright, so its shadows stay out.
vec3 lawn(vec2 at,vec3 photo){
    float dry=clamp((photo.r/max(photo.g,.01)-.90)*4.,0.,1.);
    dry=clamp(dry+.55*(soft(at*.23)-.5)+.35*(soft(at*1.1+5.)-.5),0.,1.);
    vec3 c=mix(vec3(.330,.385,.215),vec3(.445,.440,.285),dry);
    // Clover and moss in patches.
    c=mix(c,vec3(.285,.365,.215),.55*smoothstep(.62,.80,soft(at*.8+31.)));
    return c*(.90+.12*soft(at*3.7)+.08*soft(at*.5+3.));
}
