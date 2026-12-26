#version 300 es
precision highp float;
// Darkens creases and the ground around objects from the depth buffer.
in vec2 at;
uniform sampler2D scene, distance;
uniform vec4 lens; // near, far, focal length, aspect
out vec4 color;
float metres(vec2 uv){
    float z=texture(distance,uv).r*2.-1.;
    return 2.*lens.x*lens.y/(lens.y+lens.x-z*(lens.y-lens.x));
}
vec3 place(vec2 uv){
    float z=metres(uv);
    return vec3((uv*2.-1.)*vec2(lens.w,1.)/lens.z*z,-z);
}
void main(){
    vec4 c=texture(scene,at);
    // One invalid pixel would spread through the blurred copies.
    if(!(c.r>=0. && c.g>=0. && c.b>=0.)) c=vec4(0.,0.,0.,1.);
    vec3 p=place(at);
    if(-p.z>lens.y*.94){color=c;return;}
    // Slope from the flatter neighbour on each axis, so that small steps draw no dotted line.
    vec2 texel=1./vec2(textureSize(distance,0));
    vec3 left=p-place(at-vec2(texel.x,0.)), right=place(at+vec2(texel.x,0.))-p;
    vec3 below=p-place(at-vec2(0.,texel.y)), above=place(at+vec2(0.,texel.y))-p;
    vec3 n=normalize(cross(abs(left.z)<abs(right.z)?left:right,abs(below.z)<abs(above.z)?below:above));
    float radius=max(.75,-p.z*.011), spread=radius*lens.z*.5/-p.z;
    float turn=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), sum=0.;
    for(int i=0;i<11;i++){
        float t=(float(i)+.5)/11.;
        float a=turn+float(i)*2.39996;
        vec3 d=place(at+vec2(cos(a)/lens.w,sin(a))*spread*t)-p;
        float l=length(d);
        sum+=max(0.,dot(d,n)/(l+1e-4)-.12)*(1.-smoothstep(radius*.6,radius*1.6,l));
    }
    float open=clamp(1.-1.55*sum/11.,0.,1.);
    // Bright lamps and windows are sources, not surfaces.
    float source=smoothstep(1.2,3.,max(c.r,max(c.g,c.b)));
    color=vec4(c.rgb*mix(open*open*.45+open*.55,1.,source),c.a);
}
