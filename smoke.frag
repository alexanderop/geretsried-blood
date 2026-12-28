in vec3 colour;
in vec2 corner;
flat in float alpha, seed;
out vec4 color;
void main(){
    // A soft ball with ragged edges.
    float r=length(corner);
    if(r>1.) discard;
    float a=alpha*smoothstep(1.,.05,r+.7*(soft(corner*2.4+seed*50.)-.5))*(1.-smoothstep(.75,1.,r));
    color=vec4(colour*a,a);
}
