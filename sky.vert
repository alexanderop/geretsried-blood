#version 300 es
out vec2 at;
void main(){
    at=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
    gl_Position=vec4(at,1.,1.);
}
