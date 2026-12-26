#version 300 es
layout(location=0) in vec4 vertex;
layout(location=1) in float level; // height of the ground, or of the floor of a house
uniform mat4 camera, sun;
out vec3 pos;
out float lift;
out vec3 light;
flat out float material;
out vec2 panel;
flat out vec2 along;
void main(){
    pos=vertex.xyz;
    lift=level;
    vec4 world=vec4(pos.x,pos.y+lift,pos.z,1.);
    material=vertex.w;
    along=vec2(0);
    if(material>=float(REC_WALL)){
        float turn=(floor(material)-float(REC_WALL))/2000.*3.14159265;
        along=vec2(-cos(turn),sin(turn));
        material=float(MAT_BUILDING)+fract(material);
    }
    // Signs and paths carry the position on them in the fraction, see marked() in relief.blood.
    float code=fract(vertex.w)*65536.;
    panel=vec2(floor(code/1024.)/63.,mod(code,1024.)/1023.);
    gl_Position=camera*world;
    light=(sun*world).xyz*.5+.5;
}
