// Smoke of a chimney: one mesh of cards for each, see puffs() in engine/models.blood. Every card is one puff that leaves
// the stack, rises, spreads and drifts away with the wind. Then it starts again from below.
layout(location=0) in vec3 vertex; // corner of the card, and which puff it is, 0 to 1
layout(location=3) in vec4 rowA;
layout(location=4) in vec4 rowB;
uniform mat4 camera;
uniform float part; // below 1 while the tile comes or goes
out vec3 colour;
out vec2 corner;
flat out float alpha, seed;
void main(){
    lift=0.;
    float turn=air/WEATHER_PUFF+vertex.z+rowB.z, age=fract(turn), blow=wind(rowA.xz,air);
    // Chance for each puff. The count starts again with the clock.
    seed=noise(vec2(mod(floor(turn),WEATHER_LOOP/WEATHER_PUFF)+vertex.z*97.,rowB.z*311.));
    float away=length(eye-rowA.xyz), near=1.-smoothstep(span.z,span.w,away);
    // Thin by day, thicker in the evening, when people light their stoves.
    alpha=(mode==0?.55:mode==1?.95:.62)*near*part*smoothstep(0.,.04,age)*pow(1.-age,1.5);
    if(alpha<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec2 across=vec2(-WIND.y,WIND.x);
    vec3 at=rowA.xyz;
    at.y+=(7.5-3.*blow)*(1.-pow(1.-age,1.6));
    at.xz+=(WIND*(1.+7.*blow)+across*(seed-.5)*2.6)*age*(.25+.75*age);
    at.xz+=across*.35*age*sin(600.*ROUND*air+age*7.+rowB.z*40.);
    float size=mix(.24,1.3+.5*seed,pow(age,.8));
    vec3 front=normalize(eye-at), right=normalize(cross(vec3(0.,1.,0.),front)), up=cross(front,right);
    corner=vertex.xy;
    gl_Position=camera*vec4(at+(right*vertex.x+up*vertex.y)*size,1.);
    overcast=clouds(rowA.xz,air);
    colour=vec3(.70,.71,.74)*(ambient(vec3(0.,.6,0.))+sunlight()*.34);
}
