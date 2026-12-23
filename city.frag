#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 pos;
in vec3 light;
flat in float material;
uniform sampler2D ortho, tower, signs;
uniform float clock;
uniform sampler2D field;
uniform sampler2DShadow depth;
uniform mat4 sun;
uniform int mode;
uniform bool street, shadowPass;
out vec4 color;
float noise(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float hand(vec2 q,float angle,float radius,float thickness){
    vec2 axis=vec2(sin(angle),cos(angle));
    float d=length(q-axis*clamp(dot(q,axis),-.09,radius));
    return 1.-smoothstep(thickness,thickness+max(.005,fwidth(d)),d);
}
void main(){
    if(shadowPass){color=vec4(0.);return;}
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
    vec2 front=pos.xz-vec2(18.6,10.3);
    float side=dot(front,vec2(.857,.515));
    float u=dot(front,vec2(.515,-.857));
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
        if(u> -14. && u<25. && side> -2. && side<18.){
            vec2 tile=vec2(u,side)*vec2(1.65,2.4);
            tile.x+=.5*mod(floor(tile.y),2.);
            vec2 joint=smoothstep(vec2(0.),fwidth(tile)+.014,fract(tile));
            base=vec3(.785,.751,.70)*(.87+.09*joint.x*joint.y+.067*noise(floor(tile)));
            if(side>12.2) base*=.87;
            if(abs(side-12.2)<.15) base*=.67;
            if(abs(side-10.2)<.22) base*=.82+.14*cos(side*155.);
            float cover=length(vec2(mod(u+7.,12.)-6.,side-11.2));
            if(cover<.36) base*=cover>.3?.41:.85;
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
            bool mainWall=hall && abs(side+1.93)<.29 && abs(n.x)>.7;
            if(mainWall){
                float slot=u<0.?(u+9.35)/2.68:(u-4.1)/2.82;
                uv=vec2(slot+.5,(pos.y-.02)/3.92);
            }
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
            if(mainWall){
                float x=(u<0.?2.68:2.82)*q.x;
                float y=pos.y;
                float ax=abs(x);
                float wx=abs(y-5.90);
                float wy=min(abs(y-1.98),wx);
                float border=mod(floor(y/.54),2.)*.19+.52;
                vec3 sandstone=vec3(.90,.699,.433);
                vec3 plaster=vec3(.973,.933,.837);
                base=plaster;
                mask=0.;
                if(wy<1.01 && ax<1.21) {
                    float stripe=mod(floor((y-ax)*5.1),2.);
                    base=mix(vec3(.475,.583,.677),vec3(.954,.95,.915),stripe);
                    if(wy>.973 || ax>1.17) base*=.76;
                }
                if(wy<1.10 && ax<.704) base=sandstone;
                if(ax<.601 && wy<.968) {
                    base=vec3(.96,.945,.87);
                    if(ax>.043 && ax<.535 && wy<.892 && abs(wy-.308)>.037) mask=1.;
                }
                if((abs(y-3.1)<.077 || abs(y-7.03)<.087) && ax<.79) base=sandstone;
                if(y>7.06 && y<7.98){
                    float arch=length(vec2(x,y-7.06));
                    if(arch<.654) base=sandstone;
                    if(arch<.427) base=plaster;
                    if(abs(arch-.67)<.025) base*=.68;
                    if(ax<.085 && y<7.82) base=sandstone;
                }
                if(abs(y-9.08)<.237 && ax<.54){
                    base=vec3(.82,.78,.70);
                    if(abs(y-9.08)<.143 && ax>.035 && ax<.437) base=vec3(.21,.24,.25);
                }
                if(u< -10.97+border || u>22.95-border){
                    base=sandstone*(fract(y/.54)<.04?.74:1.);
                    mask=0.;
                }
                if(y<.41) base=vec3(.59,.53,.46);
                base*=.957+.075*noise(floor(vec2(u,y)*57.));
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
            float mullion=mainWall?1.:step(.011,line.x)*step(.009,abs(q.y-.045));
            vec3 glass=mix(vec3(.13,.185,.23),vec3(.43,.57,.65),.5-q.y);
            glass*=.65+.35*noise(floor(uv));
            base=mix(base,mix(vec3(.83,.81,.76),glass,mullion),mask);
            if(mode!=0) glow=vec3(1.,.61,.24)*mask*lit*(.5+.7*mullion);
            if(!mainWall && hall && pos.y<8. && pos.y>4. && line.x<.215 && abs(q.y+.247)<.046)
                base=mix(vec3(.35,.03,.01),vec3(.98,.06,.12),noise(floor(pos.xy*24.)));

            if(seed>.982 && seed<.99){
                vec2 bay=vec2(width/4.3,(pos.y-5.3)/3.18);
                vec2 f=fract(bay);
                float unit=floor(bay.x);
                float blind=noise(floor(bay));
                base=vec3(.90,.89,.84);
                glow=vec3(0.);
                if(pos.y<4.2 || (pos.y>5.3 && f.y>.09 && f.x>.042)){
                    base=mix(vec3(.12,.17,.22),vec3(.48,.56,.63),f.y)*(.63+.37*blind);
                    if(mod(unit,3.)<1. && pos.y>5.3) base*=.43;
                    if(night && blind>.57) glow=vec3(.99,.68,.33)*blind;
                    if(fract(bay.x*3.)<.037 || f.y>.973){ base=vec3(.11,.12,.15); glow=vec3(0.); }
                    if(f.y<.34 && pos.y>5.3){
                        base=mix(base,vec3(.55,.65,.69),.51);
                        if(f.y>.31) base=vec3(.21,.22,.21);
                    }
                }
            }
            if(hall && abs(side)<.16 && abs(u)<2.06){
                base=texture(tower,vec2(.5+u/4.,1.-pos.y/12.8)).rgb;
                vec2 dial=vec2(u,pos.y-10.83);
                if(length(dial)<.88){
                    float mins=(night?1290.:dusk?1080.:610.)+clock*.5;
                    float hands=max(hand(dial,mins*.104719755,.757,.036),hand(dial,mins*.008726646,.57,.047));
                    base=mix(base,vec3(.113,.091,.073),hands);
                    if(length(dial)<.073) base=vec3(.98,.75,.22);
                }
                glow=vec3(0.);
                if(night) glow=base*.36;
            }
            base*=.77+.23*smoothstep(0.,2.2,pos.y);
        }
    }
    else if(id==4 && u> -14. && u<25. && side> -2. && side<18.) discard;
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
        base=mix(vec3(.27,.34,.29),vec3(.76,.78,.70),.41+.085*wave);
        float ripple=sin(pos.x*21.+clock*2.+3.*sin(pos.z*7.-clock));
        base+=.08*ripple+.05*sin(pos.z*35.-4.*clock);
        glow=base*.18+vec3(.23,.22,.17)*pow(max(0.,wave),8.);
    }else if(id>=17 && id<=20){
        base=id==17?vec3(.91,.18,.09):id==18?vec3(.035,.41,.42):id==19?vec3(.95,.57,.09):vec3(.22,.41,.7);
        if(pos.y>2.1 && fract(dot(pos.xz,vec2(-.64,.768))*2.)<.44) base=vec3(.99,.93,.8);
    }else if(id==21) base=vec3(.43,.23,.12);
    else if(id==27) base=vec3(.82,.59,.32);
    else if(id==28) base=vec3(.22,.216,.204);
    else if(id==29) base=vec3(.53,.19,.09);
    else if(id==30) base=vec3(.45,.48,.49);
    else if(id==31) base=vec3(.41,.19,.082);
    else if(id==32) base=vec3(.063,.075,.09);
    else if(id==33 || id==34){
        vec2 st=pos.xz-vec2(81.,-48.);
        float board=dot(st,vec2(-.64,.768));
        float slat=fract(pos.y*7.);
        float timber=.89+.09*sin(board*6.4+sin(pos.y*94.))+.07*grain;
        base=(id==33?vec3(.54,.28,.14):vec3(.84,.59,.32))*timber;
        if(slat<.06) base*=.5;
    }
    else if(id>=35 && id<=39){
        base=id==35?vec3(.98,.085,.025):id==36?vec3(.98,.72,.07):
             id==37?vec3(.43,.69,.08):id==38?vec3(.86,.29,.03):vec3(.38,.095,.24);
        base*=.91+.14*grain;
    }
    else if(id>=40 && id<=43){
        vec2 st=pos.xz-vec2(81.,-48.);
        float t=dot(st,vec2(-.64,.768))/.999424;
        float offset=mod(t+15.8,5.6)-2.8;
        float dir=sign(dot(st,vec2(.768,.64)));
        float v=clamp((2.59-pos.y)/.49,.005,.995);
        base=texture(signs,vec2(.5+dir*offset/2.14,(float(id-40)+v)*.25)).rgb;
        glow=base*(night?.76:.2);
    }
    else if(id==44) base=vec3(.96,.93,.84);
    else if(id>=45 && id<=48) base=id==45?vec3(.11,.072,.054):id==46?vec3(.38,.17,.065):id==47?vec3(.77,.59,.32):vec3(.47,.43,.39);
    else if(id>=49 && id<=51) base=id==49?vec3(.86,.59,.4):id==50?vec3(.6,.335,.207):vec3(.94,.703,.537);
    else if(id>=52 && id<=58){
        base=id==52?vec3(.18,.34,.52):id==53?vec3(.82,.31,.215):id==54?vec3(.97,.64,.18):
            id==55?vec3(.21,.5,.38):id==56?vec3(.44,.234,.33):id==57?vec3(.82,.71,.55):vec3(.17,.22,.29);
        if(id==57) base*=.62+.38*step(.45,fract(pos.y*13.));
    }
    else if(id==25) base=vec3(.86,.81,.706)*(.87+.13*grain);
    else if(id==26) glow=vec3(1.,.79,.4);
    else if(id==23) base=vec3(.83,.035,.075);
    else if(id==24) base=aerial*.58;
    else if(id==22) base=vec3(.86,.61,.41);
    if(id==1 && hall && side> -2.3 && pos.y<10. && night)
        glow+=base*.24;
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
        shadow+=.25*texture(depth,vec3(light.xy+delta,light.z-(street?.00024:.00165)));
    }
    if(street && (min(light.x,light.y)<0. || max(light.x,light.y)>1.)) shadow=1.;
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
            float pool=(.68-bulbs)*(1.-smoothstep(3.8,6.,w));
            rgb+=vec3(.92,.44,.12)*pool*(id==0 || id==3 ? 1.0:.36);
            if(id>=17 && id<=20) glow+=base*.29;
            if(id>=33 && id<=39) glow+=base*.55;
            if(id>=45) glow+=base*.21;
        }
        if(id==16) glow+=vec3(.05,.24,.31);
        if(id==25) glow+=base*.46;
    }
    // Soft shoulder for pale plaster and the stone plaza in direct sun.
    vec3 peak=max(rgb-.68,vec3(0.));
    rgb=min(rgb,vec3(.68))+.32*(1.-exp(-peak*2.9));
    color=vec4(rgb+glow,1.);
}
