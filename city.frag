#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 pos;
in vec3 light;
flat in float material;
uniform sampler2D ortho, tower;
uniform float clock;
uniform sampler2D field;
uniform sampler2DShadow depth;
uniform mat4 sun;
uniform int mode;
out vec4 color;
float noise(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
void main(){
    vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
    if(max(abs(pos.x),abs(pos.z))>220.01 || (pos.y<-.01 && material!=8.)) discard;
    float seed=fract(material);
    int id=int(material);
    bool dusk=mode==1, night=mode==2;
    vec3 base=vec3(.52,.63,.36);
    vec3 glow=vec3(0.);
    vec2 mapUV=pos.xz/440.+.5;
    vec3 aerial=texture(ortho,mapUV).rgb;
    float grain=noise(floor(pos.xz*12.));
    bool hall=seed>.99;
    if(id==0 || id==2 || id==3){
        base=mix(aerial,vec3(.62,.64,.53),.14);
        if(id==2) base=mix(base,vec3(.32,.33,.36),.48);
        vec2 st=pos.xz-vec2(81.,-48.);
        vec2 square=vec2(dot(st,vec2(-.64,.768)),dot(st,vec2(.768,.64)));
        if(square.x> -22. && square.x<73. && abs(square.y)<10.){
            vec2 tile=square*vec2(1.3,1.9);
            tile.x+=.5*mod(floor(tile.y),2.);
            vec2 joint=smoothstep(vec2(0.),fwidth(tile)+.016,fract(tile));
            base=mix(vec3(.82,.785,.715),base,.2)*(.87+.09*joint.x*joint.y+.085*noise(floor(tile)));
        }
        base+=.045*(grain-.5);
    }else if(id==1){
        if(abs(n.y)>.25){
            vec2 roof=pos.xz*vec2(4.,3.);
            float tiles=.91+.09*noise(floor(roof));
            base=mix(aerial,vec3(.52,.34,.25),.19)*tiles;
            if(hall) base=mix(vec3(.52,.205,.135),vec3(.21,.23,.27),step(12.81,pos.y)*step(13.,pos.x))*tiles;
        }else{
            base=mix(vec3(.95,.91,.81),vec3(.79,.71,.62),seed);
            vec2 along=normalize(vec2(-n.z,n.x));
            float width=dot(pos.xz,along);
            vec2 uv=vec2(width/3.15,(pos.y-.28)/3.12);
            if(hall) uv=vec2((dot(pos.xz-vec2(18.6,10.3),vec2(-.515,.857)))/3.5+.5,(pos.y+.15)/4.);
            vec2 q=fract(uv)-.5;
            vec2 line=abs(q);
            vec2 aa=max(fwidth(uv)*.55,vec2(.001));
            vec2 pane=1.-smoothstep(vec2(.205,.246),vec2(.205,.246)+aa,line);
            float mask=pane.x*pane.y;
            float lit=step(night?.42:.76,noise(floor(uv)+seed*30.));
            if(hall){
                base=vec3(.95,.88,.745);
                if(line.x<.42 && line.y<.24) base=mod(floor((q.y+abs(q.x))*13.),2.)<1.?vec3(.93):vec3(.41,.54,.66);
                if(line.x<.236 && line.y<.28) base=vec3(.84,.65,.41);
                if(pos.y>8. && pos.y<10.2) mask=0.;
                if(pos.y>8. && pos.y<10.2) base=pos.y>9.85?vec3(.75,.53,.27):vec3(.94,.88,.76);
            }
            if(!hall){
                vec2 edge=abs(line-vec2(.225,.26));
                if((edge.x<.025 && line.y<.27) || (edge.y<.019 && line.x<.246)) base*=.69;
                if(abs(q.y+.276)<.022 && line.x<.261) base=vec3(.43,.39,.35);
                if(pos.y<3.41 && pos.x>32. && pos.z<0. && pos.z> -98.){
                    mask=(1.-smoothstep(.404,.43,line.x))*(1.-smoothstep(.37,.42,line.y));
                    if(q.y>.42) base=vec3(.16,.18,.21);
                }
            }
            float mullion=step(.011,line.x)*step(.009,abs(q.y-.045));
            vec3 glass=mix(vec3(.13,.185,.23),vec3(.43,.57,.65),.5-q.y);
            glass*=.65+.35*noise(floor(uv));
            base=mix(base,mix(vec3(.83,.81,.76),glass,mullion),mask);
            if(mode!=0) glow=vec3(1.,.61,.24)*mask*lit*(.5+.7*mullion);
            if(hall && pos.y<8. && pos.y>4. && line.x<.215 && abs(q.y+.247)<.046)
                base=mix(vec3(.35,.03,.01),vec3(.98,.06,.12),noise(floor(pos.xy*24.)));
            vec2 front=pos.xz-vec2(18.6,10.3);
            float side=dot(front,vec2(.857,.515));
            float u=dot(front,vec2(.515,-.857));
            if(hall && abs(side)<.16 && abs(u)<2.06){
                base=texture(tower,vec2(.5+u/4.,1.-pos.y/12.8)).rgb;
                glow=vec3(0.);
                if(night) glow=base*.36;
            }
            base*=.77+.23*smoothstep(0.,2.2,pos.y);
        }
    }
    else if(id==4) base=vec3(.97,.91,.77);
    else if(id==5) base=vec3(.28,.18,.13);
    else if(id==6) base=mix(vec3(.07,.26,.23),vec3(.22,.45,.28),seed);
    else if(id==7){
        base=mix(vec3(.19,.43,.22),vec3(.66,.73,.24),seed);
        if(seed>.76) base=mix(vec3(.97,.55,.09),vec3(.84,.23,.06),(seed-.76)*4.);
    }else if(id==8){
        base=pos.y> -1.?vec3(.36,.44,.28):pos.y> -12.?vec3(.29,.225,.21):vec3(.145,.16,.2);
        if(abs(pos.y+12.)<.3) glow=vec3(.85,.45,.17);
    }else if(id==9) base=vec3(.96,.24,.09);
    else if(id==10) base=vec3(1.);
    else if(id==11) base=vec3(.08,.15,.23);
    else if(id==13) glow=mode==0?vec3(.4):vec3(1.,.86,.47);
    else if(id==12) glow=vec3(1.,.8,.47);
    else if(id==15) base=vec3(.53,.535,.52)*(.8+.24*grain);
    else if(id==16){
        float wave=sin(pos.x*8.+clock*2.+sin(pos.z*13.+clock))*cos(pos.z*11.-clock*3.);
        wave+=.4*sin(pos.z*38.+pos.x*12.+clock*5.);
        base=mix(vec3(.08,.26,.29),vec3(.62,.81,.89),.4+.22*wave);
        glow=base*.28;
    }else if(id>=17 && id<=20){
        base=id==17?vec3(.91,.18,.09):id==18?vec3(.035,.41,.42):id==19?vec3(.95,.57,.09):vec3(.22,.41,.7);
        if(pos.y>2.3 && fract(dot(pos.xz,vec2(-.64,.768))*2.)<.44) base=vec3(.99,.93,.8);
    }else if(id==21) base=vec3(.43,.23,.12);
    else if(id==25) base=vec3(.86,.81,.706)*(.87+.13*grain);
    else if(id==26) glow=vec3(1.,.79,.4);
    else if(id==23) base=vec3(.83,.035,.075);
    else if(id==24) base=aerial*.58;
    else if(id==22) base=vec3(.86,.61,.41);
    if(id==6 || id==7) {
        float leaves=noise(floor(pos.xz*3.+pos.y*3.));
        base*=.69+.45*leaves;
        base=mix(base,vec3(.14,.29,.12),.23);
    }
    vec3 dir=-normalize(vec3(sun[0].z,sun[1].z,sun[2].z));
    float ndl=max(0.,dot(n,dir));
    float shadow=0.;
    for(int i=0;i<4;i++){
        vec2 delta=(vec2(i&1,i>>1)-.5)*.00057;
        shadow+=.25*texture(depth,vec3(light.xy+delta,light.z-.00165));
    }
    vec3 sky=night?vec3(.19,.28,.49):dusk?vec3(.54,.55,.68):vec3(.68,.75,.88);
    vec3 beam=night?vec3(.19,.27,.39):dusk?vec3(1.38,.86,.43):vec3(.71,.64,.49);
    vec3 rgb=base*(sky*(.76+.24*n.y)+beam*shadow*ndl);
    vec2 baked=texture(field,pos.xz/440.+.5).rg;
    if(id!=8){
        rgb*=1.-.42*baked.r*(1.-smoothstep(0.,3.,pos.y));
        if(mode!=0) rgb+=vec3(1.,.58,.16)*baked.g*(night?.76:.27)*(1.-smoothstep(0.,6.,pos.y));
    }
    if(mode!=0){
        vec2 st=pos.xz-vec2(81.,-48.);
        float t=dot(st,vec2(-.64,.768));
        float w=abs(dot(st,vec2(.768,.64)));
        float bulbs=abs(fract((t+13.)/5.6+.5)-.5);
        if(t> -15.8 && t<17.8 && w<6. && pos.y<3.3){
            rgb+=vec3(.92,.44,.12)*(.68-bulbs)*(1.-smoothstep(3.8,6.,w));
            if(id>=17 && id<=20) glow+=base*.52;
        }
        if(id==16) glow+=vec3(.05,.24,.31);
        if(id==25) glow+=base*.46;
    }
    // Soft shoulder for pale plaster and the stone plaza in direct sun.
    vec3 peak=max(rgb-.68,vec3(0.));
    rgb=min(rgb,vec3(.68))+.32*(1.-exp(-peak*2.9));
    color=vec4(rgb+glow,1.);
}
