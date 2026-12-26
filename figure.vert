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
flat out float away;
vec3 facing(int w){
    int k=w+32768;
    vec2 e=vec2(k>>8,k&255)/127.5-1.;
    vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y);
    if(n.y<0.) n.xz=(1.-abs(n.zx))*vec2(n.x>=0.?1.:-1.,n.z>=0.?1.:-1.);
    return normalize(n);
}
void main(){
    // Seeds from 300 ride bicycles, the rest walk.
    bool rides=rowB.z>=300.;
    int from=rides?first+24:first, count=rides?12:24;
    float beat=fract(rowB.y)*float(count);
    int f=int(beat);
    ivec4 a=texelFetch(poses,ivec2(gl_VertexID,from+f%count),0), b=texelFetch(poses,ivec2(gl_VertexID,from+(f+1)%count),0);
    vec3 v=mix(vec3(a.xyz),vec3(b.xyz),fract(beat))*.001;
    vec3 n=normalize(mix(facing(a.w),facing(b.w),fract(beat)));
    float size=rowB.z>199.?(rides?1.:1.12):.95+.1*fract(rowB.z*.37);
    v*=size;
    part=10+int(rest.w+.5);
    local=rest.xyz*.001;
    uv=vec2(0.);
    tag=rowB.zw;
    away=length(eye-rowA.xyz);
    vec2 ahead=vec2(rowA.w,rowB.x), side=vec2(ahead.y,-ahead.x);
    lift=ground(rowA.xz);
    pos=vec3(rowA.x+ahead.x*v.z+side.x*v.x,rowA.y-lift+v.y,rowA.z+ahead.y*v.z+side.y*v.x);
    if(away<50.) lift=ground(pos.xz);
    bend=vec3(ahead.x*n.z+side.x*n.x,n.y,ahead.y*n.z+side.y*n.x);
    gl_Position=camera*vec4(raised(pos),1.);
    light=(sun*vec4(raised(pos),1.)).xyz*.5+.5;
}
