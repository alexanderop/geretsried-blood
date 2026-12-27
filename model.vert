// Trees and cars: one prototype mesh, one row per copy (see engine/models.blood).
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 surface;
layout(location=3) in vec4 rowA;
layout(location=4) in vec4 rowB;
uniform mat4 camera;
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
    if(part>=PART_AMBER && part<=PART_HANDLE){
        // Tilt the rim towards the drinker once the handle reaches the mouth.
        float angle=.61*smoothstep(.72,1.,rowB.y);
        mat2 tilt=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
        v.xy=tilt*v.xy;
        n.xy=tilt*n.xy;
    }
    if(part==PART_CHAIN || part==PART_RUBBER){
        mat2 hang=mat2(cos(rowB.y),sin(rowB.y),-sin(rowB.y),cos(rowB.y));
        v.xy=hang*v.xy;
        n.xy=hang*n.xy;
    }
    if(part==PART_PAW){
        float stride=sin(max(0.,rowB.y)*6.2831853)*sign(v.z*v.x);
        v.x+=stride*.115*(1.-smoothstep(.04,.32,v.y));
        v.y+=max(0.,stride)*.046;
    }
    if(part==PART_TAIL) v.z+=.13*sin(clock*11.)*smoothstep(.24,.5,-v.x);
    if(part==PART_HEAD && rowB.y<0.){
        float angle=rowB.y*1.27;
        v.xy=vec2(.13,.33)+mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*(v.xy-vec2(.13,.33));
    }
    if(part==PART_WING) v.y+=abs(v.z)*sin(clock*27.)*rowB.y;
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
    pos=vec3(rowA.x+ahead.x*v.x+side.x*v.z,v.y,rowA.z+ahead.y*v.x+side.y*v.z);
    lift=rowA.y;
    // Vehicles stand on the slope with every wheel, plants only with their foot: they grow upright.
    // From further away nobody can see the difference.
    if(vehicle || part==7){
        float own=ground(rowA.xz);
        pos.y+=rowA.y-own;
        lift=vehicle && away<120.?ground(pos.xz):own;
    }else if(v.y<1.5 && away<80.) lift=mix(lift+ground(pos.xz)-ground(rowA.xz),lift,max(v.y,0.)/1.5);
    bend=vec3(ahead.x*n.x+side.x*n.z,n.y,ahead.y*n.x+side.y*n.z);
    gl_Position=camera*vec4(raised(pos),1.);
    light=(sun*vec4(raised(pos),1.)).xyz*.5+.5;
}
