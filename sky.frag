in vec2 at;
uniform vec4 lens; // heading, pitch, focal length, aspect
out vec4 color;
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ridge(float x){
    float i=floor(x), f=fract(x);f*=f*(3.-2.*f);
    return mix(hash(vec2(i,3.)),hash(vec2(i+1.,3.)),f);
}
// Distance from a point on the floor to the table above it. The table has the outline of the map.
float clearance(vec2 at){
    vec2 low=area.xy, high=area.xy+area.zw;
    float best=length(max(abs(at-(low+high)*.5)-(high-low)*.5,0.))+2.*TILE;
    vec2 middle=low+(floor((at-low)/TILE)+.5)*TILE;
    for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++){
        vec2 one=middle+vec2(i,j)*TILE;
        if(!outside(one)) best=min(best,length(max(abs(at-one)-TILE*.5+20.,0.)));
    }
    return best;
}
void main(){
    float a=cos(lens.x), b=sin(lens.x), c=cos(lens.y), d=sin(lens.y);
    vec3 v=normalize(vec3(-b*c,d,-a*c)+vec3(a,0.,-b)*at.x*lens.w/lens.z+vec3(b*d,c,a*d)*at.y/lens.z);
    vec3 light=skylight(vec3(v.x,max(v.y,.001),v.z),0.);
    vec3 s=sunward();
    if(mode!=2) light+=sunshine()*(4.*smoothstep(.99985,.99995,dot(v,s))+.10*pow(max(dot(v,s),0.),220.));
    else{
        vec2 g=vec2(atan(v.x,v.z),v.y)*260.;
        float star=hash(floor(g));
        light+=vec3(.55,.6,.7)*step(.9978,star)*smoothstep(.36,.0,length(fract(g)-.5))*(.3+1.4*fract(star*7919.))*smoothstep(.03,.25,v.y);
    }
    // Beyond the surveyed square: wooded valley all round, the Alps to the south.
    float turn=atan(v.x,v.z);
    float alps=.5*smoothstep(1.5,.5,abs(turn))*(.045+.075*ridge(turn*5.+9.)+.040*ridge(turn*17.)+.014*ridge(turn*61.));
    float wood=.012+.012*ridge(turn*9.+4.)+.007*ridge(turn*43.)+.003*ridge(turn*210.);
    vec3 haze=skylight(normalize(vec3(v.x,.035,v.z)),5.);
    float snow=smoothstep(.030,.052,v.y+.012*ridge(turn*130.));
    vec3 rock=mix(haze*.62*vec3(.80,.92,1.10),haze*.95,snow*.6);
    light=mix(light,rock,smoothstep(.0012,-.0012,v.y-alps));
    vec3 leaves=vec3(.055,.085,.035)*(ambient(vec3(0,1,0))+sunshine()*.35)*(.7+.6*ridge(turn*300.));
    light=mix(light,mix(leaves,haze,.42),smoothstep(.0014,-.0014,v.y-wood));
    // Below the backdrop the model stands in a dim hall. The floor catches some light
    // that spills over the edge of the table.
    float down=max(-v.y,.0005);
    vec2 floorAt=eye.xz+v.xz/down*(eye.y+70.);
    float away=clearance(floorAt);
    vec3 hall=mode==0?vec3(.17,.155,.14):mode==1?vec3(.062,.046,.038):vec3(.010,.012,.020);
    float boards=.92+.08*step(.03,fract(floorAt.x/26.));
    vec3 ground=hall*(.16+.95*exp(-away/max(210.,.1*length(area.zw))))*boards;
    ground*=.35+.65*smoothstep(0.,130.,away);
    ground=mix(hall*.16,ground,exp(-length(floorAt-eye.xz)/max(2600.,1.3*length(area.zw))));
    light=mix(light,ground,smoothstep(.004,-.012,v.y));
    color=vec4(light,1.);
}
