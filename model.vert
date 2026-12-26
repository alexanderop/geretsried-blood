#version 300 es
precision highp float;
precision highp int;
// Trees and cars: one prototype mesh, one row per copy (see engine/models.blood).
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 surface;
layout(location=3) in vec4 rowA;
layout(location=4) in vec4 rowB;
uniform mat4 camera, sun;
uniform vec3 eye;
uniform float clock;
uniform bool vehicle;
out vec3 pos, bend, local, light;
out vec2 uv;
flat out int part;
flat out vec2 tag;
flat out float away;
void main(){
    part=int(surface.z+.5);
    uv=surface.xy;
    tag=rowB.zw;
    away=length(eye-rowA.xyz);
    local=vertex;
    vec2 ahead=vec2(rowA.w,rowB.x), side=vec2(-ahead.y,ahead.x);
    vec3 v=vertex, n=normal;
    if(vehicle){
        if(part==33){
            float a=rowB.y*5./.34;
            uv=mat2(cos(a),-sin(a),sin(a),cos(a))*uv;
        }
        if(part==34){
            // One turn of the pedals covers five metres.
            float a=-rowB.y*6.2831853;
            vec2 q=v.xy-vec2(-.06,.28);
            v.xy=vec2(-.06,.28)+vec2(cos(a)*q.x-sin(a)*q.y,sin(a)*q.x+cos(a)*q.y);
        }
        if(part==3){
            // Wheels turn with the distance driven.
            float r=vertex.y>.0?.34:.34, a=rowB.y/r;
            uv=mat2(cos(a),-sin(a)*sign(vertex.z),sin(a)*sign(vertex.z),cos(a))*uv;
        }
    }else if(part==7) v*=rowB.y;
    else{
        float wide=.88+.3*fract(rowB.z*7.3);
        v*=rowB.y*vec3(wide,1.,wide);
        if(part==0){
            float gust=sin(clock*1.3+rowA.x*.11+rowA.z*.07)+.5*sin(clock*3.1+v.x*2.+v.z);
            v.xz+=gust*.012*v.y*.35;
            v.y+=.012*sin(clock*4.+v.x*5.+v.z*4.)*uv.x;
        }
    }
    pos=vec3(rowA.x+ahead.x*v.x+side.x*v.z,rowA.y+v.y,rowA.z+ahead.y*v.x+side.y*v.z);
    bend=vec3(ahead.x*n.x+side.x*n.z,n.y,ahead.y*n.x+side.y*n.z);
    gl_Position=camera*vec4(pos,1.);
    light=(sun*vec4(pos,1.)).xyz*.5+.5;
}
