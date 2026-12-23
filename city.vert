#version 300 es
layout(location=0) in vec4 vertex;
uniform mat4 camera, sun;
out vec3 pos;
out vec3 light;
flat out float material;
void main(){
    pos=vertex.xyz;
    material=vertex.w;
    gl_Position=camera*vec4(pos,1.);
    light=(sun*vec4(pos,1.)).xyz*.5+.5;
}
