precision highp isampler2D;
// Walking people: 24 baked poses per figure, blended (see tools/people.py).
layout(location=0) in vec4 rest;
layout(location=3) in vec4 rowA;
layout(location=4) in vec4 rowB;
uniform mat4 camera;
uniform isampler2D poses;
uniform int first; // row of this figure's first pose
out vec3 pos, bend, local, light;
out vec2 uv;
flat out int part;
flat out vec2 tag;
flat out float away, breeze, cloudy;
vec3 facing(int w){
    int k=w+32768;
    vec2 e=vec2(k>>8,k&255)/127.5-1.;
    vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y);
    if(n.y<0.) n.xz=(1.-abs(n.zx))*vec2(n.x>=0.?1.:-1.,n.z>=0.?1.:-1.);
    return normalize(n);
}
mat2 swivel(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
ivec4 frameAt(int k){return texelFetch(poses,ivec2(gl_VertexID,first+k),0);}
void main(){
    int code=int(rowB.w), action=code/3, shape=code%3;
    bool regular=rowB.z>=300. && rowB.z<400.;
    bool rides=regular || action==ACT_RIDE || action==ACT_MOUNT;
    bool statue=rowB.z>=200. && rowB.z<300.;
    float t=clock+rowB.z*2.39;
    int count=rides?12:24, start=rides?24:0;
    float beat=fract(rowB.y)*float(count);
    int f=int(beat);
    ivec4 a=frameAt(start+f%count), b=frameAt(start+(f+1)%count);
    vec3 v=mix(vec3(a.xyz),vec3(b.xyz),fract(beat))*.001;
    vec3 n=normalize(mix(facing(a.w),facing(b.w),fract(beat)));
    local=rest.xyz*.001;
    int still=action>=ACT_STAND?action:ACT_STAND;
    float hold=action>=ACT_STAND || action==ACT_CHILD || action==ACT_CHECK && !rides || action==ACT_GROOM?1.:0.;
    if(action==ACT_TEEN || action==ACT_GROOM || action==ACT_TALK){
        still=ACT_TALK;
        hold=.48+.45*sin(t*2.4);
    }
    if(action==ACT_BRIDE){still=ACT_CARRY;hold=1.;}
    if(action==ACT_STROLL || action==ACT_DELIVER){
        still=action==ACT_STROLL?ACT_PUSH:ACT_CARRY;
        hold=smoothstep(.86,1.04,local.y);
    }
    if(action==ACT_REPAIR || action==ACT_BEND){still=ACT_BEND;hold=rowB.y;}
    if(action==ACT_MOUNT || action==ACT_SIT) hold=rowB.y;
    if(action==ACT_SWING){still=ACT_SIT;hold=1.;}
    if(action==ACT_WAVE) hold=.89+.11*sin(t*8.);
    if(rowB.z>=100. && rowB.z<112.){still=ACT_TALK;hold=.5+.46*sin(t*1.86);}
    if(hold>0. || action==ACT_REPAIR || action==ACT_BEND || action==ACT_SIT){
        ivec4 p=frameAt(still);
        if(still==ACT_BEND || still==ACT_SIT){
            ivec4 base=frameAt(ACT_STAND);
            v=vec3(base.xyz)*.001;n=facing(base.w);
        }
        v=mix(v,vec3(p.xyz)*.001,hold);
        n=normalize(mix(n,facing(p.w),hold));
    }
    if(action==ACT_EAT && rowB.y<0.){
        // Move from the tabletop to the mouth without changing the seated legs.
        float lift=-1.-rowB.y;
        ivec4 reach=frameAt(ACT_READ);
        v=mix(vec3(reach.xyz)*.001,v,lift);
        n=normalize(mix(facing(reach.w),n,lift));
        float arm=smoothstep(.22,.40,local.x);
        v+=arm*vec3(-.035*lift,.073*lift-.055,.085*(1.-lift));
    }
    if(!statue){
        float head=smoothstep(shape==0?1.31:1.43,shape==0?1.45:1.57,local.y);
        float glance=.14*sin(t*1.6)+.09*sin(.67*t);
        if(action==ACT_CHECK) glance=.85*sin(t*2.9);
        if(action==ACT_LOOK) glance=.63*sin(t*.71);
        mat2 yaw=swivel(head*glance);
        v.xz=yaw*v.xz;n.xz=yaw*n.xz;
        if(action==ACT_HOUND || action==ACT_CHECK && !rides){
            float pitch=(action==ACT_HOUND?.38:.08)*head;
            v.yz=vec2(1.38,0.)+swivel(pitch)*(v.yz-vec2(1.38,0.));
        }
        float weight=smoothstep(.1,.94,local.y);
        v.x+=.021*weight*sin(1.74*t)*hold;
        v.y+=.006*weight*sin(t*2.88);
        if(action==ACT_PLAY && local.x<-.2) v.y+=.066*sin(clock*12.)*smoothstep(.2,.48,abs(local.x));
        if(action==ACT_RUN || action==ACT_PUPIL){
            v.z+=.14*weight;
            v.y+=.065*abs(sin(beat*6.2831853/24.));
        }
    }
    float size=statue?1.12:rides || rowB.z>=500.?1.:.95+.1*fract(rowB.z*.37);
    if(action==ACT_CHILD || action==ACT_PUPIL || action==ACT_SWING) size=.67;
    if(action==ACT_TEEN) size=.9;
    v*=size;
    if(action==ACT_SWING){
        // Turns about the beam together with the seat, see swings() in engine/koenigsberger.blood.
        vec2 beam=vec2(0.,SWING_BEAM), at=vec2(v.z,v.y)-beam, face=vec2(n.z,n.y);
        mat2 hang=mat2(cos(rowB.y),sin(rowB.y),-sin(rowB.y),cos(rowB.y));
        at=hang*at+beam;face=hang*face;
        v.zy=at;n.zy=face;
    }
    part=10+int(rest.w+.5);
    uv=vec2(float(action),0.);
    tag=vec2(rowB.z,float(shape)+fract(rowB.w));
    away=length(eye-rowA.xyz);
    breeze=0.;
    cloudy=shadowPass?0.:clouds(rowA.xz,air);
    vec2 ahead=vec2(rowA.w,rowB.x), side=vec2(ahead.y,-ahead.x);
    lift=ground(rowA.xz);
    pos=vec3(rowA.x+ahead.x*v.z+side.x*v.x,rowA.y-lift+v.y,rowA.z+ahead.y*v.z+side.y*v.x);
    if(away<50.) lift=ground(pos.xz);
    bend=vec3(ahead.x*n.z+side.x*n.x,n.y,ahead.y*n.z+side.y*n.x);
    gl_Position=camera*vec4(raised(pos),1.);
    light=(sun*vec4(raised(pos),1.)).xyz*.5+.5;
}
