#version 300 es
layout(location=0) in vec4 vertex;
uniform mat4 camera, sun;
out vec3 pos;
out vec3 light;
flat out float material;
out vec2 panel;
flat out vec2 along;
void main(){
    pos=vertex.xyz;
    material=vertex.w;
    along=vec2(0);
    if(material>=float(REC_WALL)){
        float turn=(floor(material)-float(REC_WALL))/2000.*3.14159265;
        along=vec2(-cos(turn),sin(turn));
        material=float(MAT_BUILDING)+fract(material);
    }
    // Sign panels carry their texture corner in the material fraction.
    int corner=int(fract(vertex.w)*4.);
    panel=vec2(corner==1||corner==2,corner>=2);
    // Round joints of a path count as its middle.
    if(fract(vertex.w)>.94 && (int(vertex.w)==MAT_DRIVE || vertex.w>float(MAT_PATH_ASPHALT) && vertex.w<float(MAT_SHOP_SIGN))) panel=vec2(.5);
    gl_Position=camera*vec4(pos,1.);
    light=(sun*vec4(pos,1.)).xyz*.5+.5;
}
