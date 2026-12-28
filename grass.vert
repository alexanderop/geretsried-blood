// Blades of grass around the point the camera looks at. Copies sit on a fixed grid in the
// world, so they stay in place while the camera moves. ground.webp says where lawn is.
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
uniform mat4 camera;
uniform vec2 middle; // centre of the patch of grass
uniform int across; // tufts along one side of the patch
uniform float spacing, grown; // grown is below 1 while a tile appears
uniform vec2 shrunk;
uniform sampler2D cover, ortho;
out vec3 shine;
float chance(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
    vec2 cell=floor(middle/spacing)+vec2(gl_InstanceID%across,gl_InstanceID/across)-float(across/2);
    float seed=chance(cell);
    vec2 at=(cell+vec2(chance(cell+7.),chance(cell+19.)))*spacing;
    float range=float(across)*spacing*.5;
    float mown=textureLod(cover,(at-tile)/TILE+.5,0.).r;
    // Shrink towards the rim of the patch and where the lawn ends.
    float size=smoothstep(range,range*.55,length(at-middle))*smoothstep(.72,.95,mown)*grown;
    if(size<.05 || max(abs(at.x-tile.x),abs(at.y-tile.y))>TILE*.5){gl_Position=vec4(2.,2.,2.,1.);return;}
    lift=ground(at);
    float away=length(eye-vec3(at.x,lift,at.y)), a=seed*6.2831853;
    mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a));
    // Mown lawn with longer tufts. Blades get wider with distance so they do not flicker.
    float high=(.045+.05*chance(cell*1.7+3.)+.09*step(.94,chance(cell+41.)))*size;
    vec3 v=vec3(turn*vertex.xz*(.06+away*.0012),vertex.y*high).xzy;
    // The same wind as in the trees, see model.vert. Blades are soft: a gust lays them down.
    float blow=wind(at,air);
    overcast=clouds(at,air);
    vec2 lean=sway(at,blow,air)*vertex.y*vertex.y;
    v.xz+=lean*high*(.8+.5*seed);
    v.y*=1.-.42*dot(lean,lean);
    vec3 pos=vec3(at.x,0.,at.y)+v;
    float rise=vertex.y;
    gl_Position=camera*vec4(raised(pos),1.);
    vec3 n=normal;
    n.xz=turn*n.xz;
    n=normalize(n+vec3(0.,1.5,0.));
    vec3 c=lawn(at,textureLod(ortho,(at-tile)/TILE+.5,5.-shrunk.x).rgb);
    c=linear(c*mix(.85,1.32,rise)*(.88+.24*seed)*sheen(blow));
    float shade=shaded((sun*vec4(raised(pos),1.)).xyz*.5+.5);
    // Low light shines through the blades.
    float through=pow(max(dot(-viewer(pos),sunward()),0.),3.)*rise*.5;
    shine=c*(ambient(n)*(.75+.25*rise)+sunlight()*shade*(max(dot(n,sunward()),0.)+through)+lamps(pos,n));
}
