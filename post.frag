#version 300 es
precision highp float;
// Close-up lens: blur away from the focus plane, glow, exposure and film curve.
in vec2 at;
uniform sampler2D scene, former, distance;
uniform vec4 lens;
uniform float focus, aperture, change;
uniform vec2 exposure; // of the new and the former lighting
uniform int taps;
out vec4 color;
float metres(vec2 uv){
    float z=texture(distance,uv).r*2.-1.;
    return 2.*lens.x*lens.y/(lens.y+lens.x-z*(lens.y-lens.x));
}
float blur(float z){return clamp(aperture*abs(z-focus*clamp(z/focus,.93,1.07))/z,0.,.013);}
vec3 look(vec2 uv,float level){
    vec3 c=textureLod(scene,uv,level).rgb*exposure.x;
    if(change>0.) c=mix(c,textureLod(former,uv,level).rgb*exposure.y,change);
    return c;
}
void main(){
    float z=metres(at), own=blur(z), wide=own;
    if(aperture>0.)
    // Take the largest nearby blur so soft foregrounds spill over sharp edges.
    for(int i=0;i<8;i++){
        float a=float(i)*.7853982;
        vec2 q=at+vec2(cos(a)/lens.w,sin(a))*.007;
        float d=metres(q);
        if(d<z) wide=max(wide,blur(d)*.9);
    }
    float height=float(textureSize(scene,0).y);
    vec3 sum=look(at,0.);
    float total=1.;
    if(wide*height>.7){
        float turn=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float level=max(0.,log2(wide*height*2./sqrt(float(taps)))-.4);
        for(int i=0;i<taps;i++){
            float t=sqrt((float(i)+.5)/float(taps)), a=turn+float(i)*2.39996;
            vec2 q=at+vec2(cos(a)/lens.w,sin(a))*t*wide;
            float d=metres(q), b=blur(d);
            // A sample counts if its own disc reaches this pixel.
            float w=smoothstep(t*wide-.0009,t*wide+.0004,d<z?b:min(b,max(own,.0002)));
            sum+=look(q,level)*w;
            total+=w;
        }
    }
    vec3 c=sum/total;
    vec3 glow=max(look(at,4.)-1.1,0.)*.10+max(look(at,5.5)-.9,0.)*.12+max(look(at,7.)-.7,0.)*.10;
    c+=glow;
    c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
    c=pow(clamp(c,0.,1.),vec3(1./2.2));
    // Gentle contrast, a touch of warmth and a photographic vignette.
    c=mix(c,c*c*(3.-2.*c),.22);
    c*=vec3(1.012,1.,.982);
    vec2 v=(at-.5)*vec2(1.05,.95);
    c*=1.-.42*dot(v,v);
    c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.;
    color=vec4(c,1.);
}
