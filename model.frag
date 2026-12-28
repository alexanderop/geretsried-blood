uniform bool vehicle;
in vec3 pos, bend, local, light;
in vec2 uv;
flat in int part;
flat in vec2 tag;
flat in float away, breeze, cloudy;
uniform sampler2D leaves, boards;
uniform int shape; // 0 hatchback, 1 estate, 2 SUV, 3 van
out vec4 color;
float hash(float x){return fract(sin(x*12.9898+4.137)*43758.547);}
float leafy(vec3 p){vec3 q=floor(p);return hash(q.x+q.y*57.+q.z*113.);}
float grain(vec2 p){
    vec2 i=floor(p), f=fract(p);f*=f*(3.-2.*f);
    float a=hash(i.x+i.y*57.), b=hash(i.x+1.+i.y*57.), c=hash(i.x+i.y*57.+57.), d=hash(i.x+i.y*57.+58.);
    return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float box(vec2 p,vec2 low,vec2 high){
    vec2 w=max(fwidth(p),vec2(.0015));
    vec2 k=smoothstep(low-w,low+w,p)*(1.-smoothstep(high-w,high+w,p));
    return k.x*k.y;
}
void car(vec3 n,vec3 v,float shade){
    float seed=tag.x;
    bool parked=tag.y>1.5, braking=tag.y>.5 && !parked;
    float pick=fract(hash(floor(seed)+3.)*.999);
    // German registrations: mostly grey, black and white, then blue and red.
    vec3 paint=pick<.27?vec3(.30,.31,.33):pick<.47?vec3(.018,.019,.021):pick<.67?vec3(.80,.80,.79):
        pick<.80?vec3(.52,.53,.55):pick<.89?vec3(.035,.085,.23):pick<.96?vec3(.42,.025,.022):vec3(.10,.16,.12);
    if(shape==3) paint=pick<.7?vec3(.82):paint;
    if(part==6){color=finish(vec3(.01),pos);return;}
    if(part==3){
        float r=length(uv), a=atan(uv.y,uv.x);
        vec3 c=vec3(.016);
        float gloss=.25;
        if(r<.70){
            float spokes=fract(seed*.37)<.5?5.:7.;
            float arm=abs(fract(a/6.2831853*spokes+.5)-.5)/spokes*6.2831853*r;
            float metal=max(max(1.-smoothstep(.055,.075,arm-r*.05),smoothstep(.60,.63,r)),1.-smoothstep(.15,.17,r));
            c=mix(vec3(.012),vec3(.42,.43,.45),metal);
            gloss=.55*metal+.1;
            if(r<.07) c=vec3(.05);
        }else if(r>.93) c*=.75+.25*step(.5,fract(a*14.));
        color=finish(lit(c,n,pos,shade,.7,gloss,.05),pos);
        return;
    }
    float x=local.x, y=local.y, z=abs(local.z), s=uv.x, t=uv.y;
    float base=(shape==2?1.05:shape==3?1.14:.94)-x*.022;
    float front=shape==3?1.62:shape==1?1.42:1.29, rear=shape==3?-1.62:shape==1?-1.38:-1.27;
    float wheel=shape==2?.36:shape==3?.35:.325;
    vec3 c=paint;
    float gloss=.92, f0=.05, dark=1.;
    vec3 glow=vec3(0.);
    if(part==2){
        float arch=min(length(vec2(x-front,y-wheel)),length(vec2(x-rear,y-wheel)));
        if(t>.55 && arch<wheel+.045) discard;
        if(dot(n,v)<-.05){color=finish(vec3(.004),pos);return;}
        bool nose=x>0.;
        // Glazing.
        float glass=0.;
        float wind=shape==3?box(vec2(s,z),vec2(6.35,-1.),vec2(8.5,.80)):box(vec2(s,z),vec2(6.12,-1.),vec2(8.0,.63+.12*(8.-s)*.5));
        float back=shape==3?box(vec2(s,z),vec2(13.05,.05),vec2(13.75,.72)):box(vec2(s,z),vec2(11.95,-1.),vec2(12.95,.66));
        if(t<.5) glass=max(wind,back);
        float b=shape==1?-.42:-.46, tail=shape==1?-2.02:shape==2?-1.72:-1.58;
        if(t>.50){
            float up=base+.012;
            float pane=box(vec2(t,y),vec2(.512,up),vec2(.70,3.));
            float along=shape==3?box(vec2(x,0.),vec2(.80,-1.),vec2(1.60,1.)):
                box(vec2(x+(y-base)*.55,0.),vec2(b+.05,-1.),vec2(.84,1.))+box(vec2(x,0.),vec2(-1.22,-1.),vec2(b-.02,1.))+box(vec2(x+(y-base)*-.35,0.),vec2(tail,-1.),vec2(-1.27,1.));
            glass=max(glass,pane*along);
            // Black pillars and seals between the panes.
            float seal=shape==3?0.:box(vec2(t,y),vec2(.505,base-.004),vec2(.70,3.))*box(vec2(x+(y-base)*.5,0.),vec2(tail-.05,-1.),vec2(.90,1.));
            c=mix(c,vec3(.012),seal);
        }
        if(t>.50 && y<base){
            // Door gaps and handles.
            float gap=min(min(abs(x-(shape==3?1.55:.92)),abs(x-b)),shape==3?9.:abs(x+1.24));
            float line=1.-smoothstep(.003,.003+fwidth(x)*1.2,gap);
            dark*=1.-.75*line*step(.30,y)*step(-1.5,x);
            float grip=max(box(vec2(x,y),vec2(b+.05,base-.13),vec2(b+.24,base-.10)),shape==3?0.:box(vec2(x,y),vec2(-1.20,base-.13),vec2(-1.02,base-.10)));
            c=mix(c,paint*.5,grip);
            dark*=1.-.18*smoothstep(.02,.0,abs(y-(base-.20)));
        }
        // Sills, bumper lip and a shut line around the bonnet.
        float trim=1.-smoothstep(.315,.33,y+(shape==2?-.10:0.));
        c=mix(c,vec3(.02),trim); gloss=mix(gloss,.25,trim);
        if(s>.0 && s<6. && t<.5) dark*=1.-.6*(1.-smoothstep(.004,.004+fwidth(z)*1.2,abs(z-.68)))*step(3.3,s);
        float scale=shape==3?1.12:shape==2?1.06:1.;
        if(nose && s<4.6){
            float low=.565*scale+(shape==3?.14:shape==2?.10:0.);
            vec2 q=vec2(z,y+(.80-z)*.10);
            float lamp=box(q,vec2(.44,low+.01),vec2(.86,low+.135));
            float grille=box(vec2(z,y),vec2(-1.,low-.01),vec2(.40,low+.10));
            float mouth=box(vec2(z,y),vec2(-1.,.33*scale),vec2(.58,.43*scale));
            float slats=.5+.5*sin(y*230.);
            c=mix(c,vec3(.010)+.02*slats,max(grille,mouth)); gloss=mix(gloss,.3,max(grille,mouth));
            c=mix(c,vec3(.32,.34,.36),lamp);
            float beam=lamp*(smoothstep(.055,.03,length(q-vec2(.60,low+.07)))+smoothstep(.05,.028,length(q-vec2(.74,low+.07))));
            c=mix(c,vec3(.04),lamp*.6*(1.-beam));
            if(!parked) glow+=vec3(1.,.96,.88)*(beam*(mode==0?1.4:5.)+box(q,vec2(.46,low+.015),vec2(.84,low+.03))*(mode==0?2.2:3.));
            float plate=box(vec2(local.z,y),vec2(-.26,.445*scale),vec2(.26,.555*scale));
            c=mix(c,vec3(.78),plate); gloss=mix(gloss,.2,plate);
            c=mix(c,vec3(.01,.05,.35),plate*step(.215,-local.z*1.));
            float letters=plate*step(abs(y/scale-.50),.032)*step(.45,fract(local.z*17.+hash(floor(local.z*17.)+seed)*.4))*step(-.19,local.z)*step(local.z,.23);
            c=mix(c,vec3(.02),letters);
        }
        if(!nose && s>12.9){
            float low=shape==3?.90:shape==2?.84:.74;
            float lamp=shape==3?box(vec2(z,y),vec2(.84,.88),vec2(1.1,1.36)):box(vec2(z,y),vec2(.50,low),vec2(1.1,low+.14));
            c=mix(c,vec3(.30,.006,.006),lamp);
            float bar=lamp*(shape==3?1.:box(vec2(z,y),vec2(.52,low+.09),vec2(.88,low+.125)));
            if(!parked) glow+=vec3(1.,.02,.01)*(bar*(mode==0?.5:1.3)+(braking?lamp*3.6:0.));
            float third=box(vec2(z,s),vec2(-1.,11.7),vec2(.16,11.86));
            if(braking) glow+=vec3(1.,.02,.01)*third*3.;
            float high=shape==3?.62:.56;
            float plate=box(vec2(local.z,y),vec2(-.26,high),vec2(.26,high+.11));
            c=mix(c,vec3(.78),plate); gloss=mix(gloss,.2,plate);
            c=mix(c,vec3(.01,.05,.35),plate*step(.215,local.z));
            float letters=plate*step(abs(y-high-.055),.032)*step(.45,fract(local.z*17.+hash(floor(local.z*17.)+seed)*.4))*step(-.23,local.z)*step(local.z,.19);
            c=mix(c,vec3(.02),letters);
            dark*=1.-.7*(1.-smoothstep(.003,.003+fwidth(z)*1.2,abs(z-.70)))*step(.45,y);
        }
        if(glass>.01){
            // Dark cabin with seats behind reflecting glass.
            vec3 deep=local-vec3(dot(v,vec3(tag.x*0.,0.,0.)),0.,0.)-.25*vec3(0.,1.,0.)*v.y;
            float seats=smoothstep(.05,.0,abs(fract((x+.1)*.95)-.5)-.17)*step(deep.y,base+.12);
            c=mix(c,vec3(.010,.012,.013)+.018*seats,glass);
            gloss=mix(gloss,1.,glass); f0=mix(f0,.075,glass);
            dark=mix(dark,1.,glass);
        }
    }
    // A compact community shuttle on an existing scheduled van run.
    if(shape==3 && seed==float(SHUTTLE) && part==2){
        c=y>.84 && y<1.46?vec3(.014,.04,.055):y<.73?vec3(.01,.27,.39):vec3(.86,.82,.71);
        if(y>1.5 && abs(x)>1.7) glow=vec3(1.,.52,.04);
    }
    // Shade towards the road and under the sills.
    float occlusion=smoothstep(-.1,.75,y)*.55+.45;
    color=finish(lit(c*dark,n,pos,shade,occlusion*dark,gloss,f0)+glow,pos);
}
// The light dots of a destination board, see tools/boards.py. q runs from the lower left to the upper right corner.
float dots(vec2 q,float board){
    vec2 k=clamp(q,vec2(.004,.03),vec2(.996,.97));
    return texture(boards,vec2(k.x,(board+1.-k.y)*72./float(textureSize(boards,0).y))).a*step(abs(q.x-.5),.5)*step(abs(q.y-.5),.5);
}
const vec3 AMBER=vec3(1.,.36,.03);
// A bus, painted by position. x points forward, z to the right, where its doors are.
void bus(vec3 n,vec3 v,float shade){
    float number=floor(tag.x+.5)-1000., board=floor(number/10.), state=floor(tag.y+.01), x=local.x, y=local.y, z=local.z, side=abs(z);
    bool navy=mod(number,10.)>.5, stops=state>3.5, braking=state>.5;
    vec3 glow=vec3(0.);
    float open=clamp((state-4.)/40.,0.,1.), inside=mode==0?.10:mode==1?.34:.19;
    const vec3 WARM=vec3(1.,.82,.55);
    if(dot(n,v)<0. && part!=PART_SHELL) n=-n;
    if(part==PART_TYRE){
        float r=length(uv), a=atan(uv.y,uv.x);
        vec3 c=vec3(.016);
        if(r<.68){
            // A steel disc with ten holes and as many nuts.
            float hole=smoothstep(.075,.06,length(vec2(r-.50,(abs(fract(a/6.2831853*10.)-.5)-.0)*r*.62)));
            c=navy?vec3(.30,.31,.33):vec3(.045,.16,.44);
            c=mix(c,vec3(.02),hole*step(.42,r));
            if(r<.30) c*=.55+.45*step(.10,abs(r-.22));
        }
        color=finish(lit(c,n,pos,shade,.65,r<.68?.4:.12,.05),pos);
        return;
    }
    if(part==PART_CABIN){
        int what=int(uv.x+.5);
        vec3 c=what==0?vec3(.10,.11,.12):what==1?vec3(.50,.50,.47):what==2?vec3(.03,.09,.24):what==3?vec3(.80,.52,.02):vec3(.012);
        if(what==1 && z<-1.1 && y>1.3) c=vec3(.10,.12,.14);
        color=finish(lit(c,n,pos,shade,what==4?.5:.55,what==3?.5:.15,.04)+(what==4?vec3(0.):c*WARM*inside*2.2*(.4+.3*y)),pos);
        return;
    }
    if(part==PART_DOOR){
        // Black frame around a tall pane.
        float a=abs(x-uv.x), pane=box(vec2(a,y),vec2(.05,.50),vec2(.555,2.36)), grip=box(vec2(a,y),vec2(.45,.95),vec2(.49,1.75));
        vec3 c=mix(vec3(.018),vec3(.014,.017,.019),pane);
        c=mix(c,vec3(.80,.52,.02),grip);
        color=finish(lit(c,n,pos,shade,.9,mix(.35,1.,pane),mix(.04,.07,pane))+WARM*pane*inside*.8*(1.-grip)*smoothstep(.4,2.2,y),pos);
        return;
    }
    bool top=y>2.995 || n.y>.8, flank=side>1.22 && !top, face=x>0. && !flank && !top, back=x<0. && !flank && !top;
    float wheel=min(length(vec2(x-3.,y-.48)),length(vec2(x+3.,y-.48)));
    if(flank && wheel<.60) discard;
    vec2 gap=vec2(min(abs(x-BUS_DOOR_FRONT),abs(x-BUS_DOOR_REAR)),y);
    bool right=flank && z>0.;
    // Only the version close by has doors of its own.
    if(right && uv.x>.5 && gap.x<.6 && y>.34 && y<2.46) discard;
    if(dot(n,v)<-.05){color=finish(vec3(.25,.25,.23)*(.05+inside),pos);return;}
    vec3 roof=navy?vec3(.47,.62,.022):vec3(.010,.27,.085), low=navy?vec3(.022,.027,.115):vec3(.018,.085,.42), belly=navy?vec3(.105,.115,.185):vec3(.80,.81,.80);
    vec3 c=roof;
    float gloss=.85, f0=.05, glass=0., dark=1.;
    if(flank){
        // From below: skirt, belly with a line, windows, edge of the roof.
        float stripe=navy?box(vec2(y,x),vec2(1.02,-3.6),vec2(1.17,5.6)):0.;
        c=mix(low,belly,smoothstep(-.5,.5,(y-(navy?.80:.86))/max(fwidth(y),.004)));
        c=mix(c,roof,stripe);
        c=mix(c,navy?vec3(.012):roof,step(2.58,y)*(1.-step(navy?2.78:3.2,y)));
        c=mix(c,roof,step(2.78,y));
        glass=box(vec2(x,y),vec2(-5.72,1.34),vec2(5.62,2.60));
        float seam=abs(fract((x+.15)/1.52)-.5)*1.52;
        c=mix(c,vec3(.010),glass);
        glass*=smoothstep(.022,.04,seam)*step(1.42,y)*step(y,2.54);
        if(!navy) c=mix(c,vec3(.022,.12,.50),box(vec2(x,y),vec2(-5.9,2.63),vec2(5.8,2.70)));
        // Grille of the engine, flaps of the skirt and lights along the side.
        if(z<0. && x<-3.9 && x>-5.5 && y>.95 && y<1.26) dark*=.35+.4*step(.5,fract(y*22.));
        dark*=1.-.35*(1.-smoothstep(.004,.004+fwidth(x),abs(fract(x/1.52+.3)-.5)*1.52))*step(y,.86);
        glow+=vec3(1.,.30,.02)*box(vec2(abs(fract(x/2.9+.5)-.5)*2.9,y),vec2(-1.,.55),vec2(.05,.59))*(mode==0?.25:1.);
        if(right){
            float doors=(1.-smoothstep(.62,.63,gap.x))*step(.32,y)*step(y,2.50);
            c=mix(c,vec3(.015),doors);
            glass=mix(glass,smoothstep(.03,.05,min(gap.x,.6-gap.x))*step(.5,y)*step(y,2.36),doors);
        }
        // The line and where it goes, behind the first pane.
        float start=right?2.55:2.15, lamp=dots(vec2((right?x-start:start+1.5-x)/1.5,(y-2.33)/.19),board);
        glass*=1.-box(vec2(x,y),vec2(start-.05,2.31),vec2(start+1.55,2.54));
        glow+=AMBER*lamp*(mode==0?1.9:3.2);
    }else if(face){
        // Windscreen up to the board, the coloured frame around it and the bumper.
        float curve=.10*(side/1.2)*(side/1.2);
        c=mix(low,navy?roof:mix(roof,belly,box(vec2(z,y),vec2(-.98,.98-curve),vec2(.98,1.16))),smoothstep(-.5,.5,(y-.76+curve)/max(fwidth(y),.004)));
        glass=box(vec2(z,y),vec2(-1.14,1.18),vec2(1.14,2.86));
        c=mix(c,vec3(.010),glass);
        float field=box(vec2(z,y),vec2(-1.02,2.545),vec2(1.02,2.83));
        glass*=1.-field;
        glow+=AMBER*dots(vec2((.98-z)/1.96,(y-2.565)/.245),board)*(mode==0?2.4:3.8);
        float lamp=box(vec2(side,y+(1.-side)*.12),vec2(.70,.56),vec2(1.12,.74)), beam=smoothstep(.075,.05,length(vec2(side-.96,y-.65)))+smoothstep(.06,.04,length(vec2(side-.80,y-.63)));
        c=mix(c,vec3(.30,.32,.34),lamp);
        glow+=vec3(1.,.96,.88)*lamp*beam*(mode==0?1.3:5.);
        float plate=box(vec2(z,y),vec2(-.26,.42),vec2(.26,.53));
        c=mix(c,vec3(.78),plate*(1.-.8*step(.5,fract(z*17.+hash(floor(z*17.))*.4))*step(side,.21)*step(abs(y-.475),.03)));
        // Two wipers rest at the lower edge.
        dark*=1.-.7*glass*(1.-smoothstep(.008,.02,abs(y-1.27-.06*side)))*step(side,.95);
    }else if(back){
        c=mix(low,belly,smoothstep(-.5,.5,(y-.86)/max(fwidth(y),.004)));
        c=mix(c,roof,step(2.66,y));
        glass=box(vec2(z,y),vec2(-1.02,1.62),vec2(1.02,2.56));
        c=mix(c,vec3(.010),glass);
        float field=box(vec2(z,y),vec2(-.42,2.24),vec2(.42,2.48));
        glass*=1.-field;
        glow+=AMBER*dots(vec2((z+.40)/.80*.30,(y-2.26)/.20),board)*(mode==0?1.9:3.2)*field;
        float lamp=box(vec2(side,y),vec2(1.0,.98),vec2(1.16,1.52));
        c=mix(c,vec3(.30,.006,.006),lamp);
        glow+=vec3(1.,.02,.01)*lamp*((mode==0?.25:1.)+(braking?3.2*step(1.24,y):0.));
        if(side<.8 && y>.95 && y<1.4) dark*=.45+.4*step(.5,fract(y*18.));
        float plate=box(vec2(z,y),vec2(-.26,.60),vec2(.26,.71));
        c=mix(c,vec3(.78),plate);
    }else{
        // Dust on the roof, hatches, and seams of the housings.
        c=mix(roof,vec3(.42,.44,.42),.10+.10*grain(pos.xz*3.));
        float hatch=min(abs(abs(x+.9)-.45),abs(abs(x-4.2)-.4));
        dark*=1.-.4*(1.-smoothstep(.012,.012+fwidth(x),hatch))*step(side,.42);
        if(y>3.1) dark*=.90+.10*step(.5,fract(x*5.));
        gloss=.45;
    }
    if(glass>.01){
        // Seats and a few heads behind reflecting glass. After dark the lamps under the ceiling light them from above.
        float along=face?z*2.:x, place=floor(along/.82), low=y-1.32;
        float backs=smoothstep(.04,.0,abs(fract(along/.82)-.5)-.24)*(1.-smoothstep(.30,.36,low));
        // Whoever sits there shows a head and shoulders, the driver on the left.
        vec2 sits=face?vec2(z+.55,low-.42):vec2((fract(along/.82)-.5)*.82,low-.42);
        float taken=face?1.:step(.62,hash(place+floor(number)*3.));
        float head=taken*smoothstep(.025,.0,length(sits*vec2(1.15,1.))-.105), body=taken*smoothstep(.03,.0,length((sits+vec2(0.,.36))*vec2(1.,.85))-.22);
        if(face) backs=0.;
        float solid=max(max(backs,head),body);
        c=mix(c,mix(vec3(.013,.016,.018),mix(mix(vec3(.02,.03,.055),vec3(.03),body),vec3(.075,.050,.037),head),solid),glass);
        if(mode!=0) glow+=WARM*glass*inside*(face?.35:1.)*mix(.30+.85*smoothstep(1.3,2.5,y),.10,solid);
        gloss=mix(gloss,1.,glass);f0=mix(f0,.075,glass);dark=mix(dark,1.,glass);
    }
    float occlusion=smoothstep(-.1,.9,y)*.55+.45;
    color=finish(lit(c*dark,n,pos,shade,occlusion*dark,gloss,f0)+glow,pos);
}
void bicycle(vec3 n,float shade){
    float pick=hash(floor(tag.x)+9.);
    vec3 paint=pick<.3?vec3(.02,.022,.025):pick<.5?vec3(.05,.11,.22):pick<.65?vec3(.38,.03,.03):pick<.8?vec3(.62,.62,.60):vec3(.07,.17,.12);
    if(part==33){
        // Rim, hub and spokes, everything else is air.
        float r=length(uv), a=atan(uv.y,uv.x);
        float spoke=abs(fract(a/6.2831853*16.)-.5)*r;
        float thin=max(.018,fwidth(spoke)*.7);
        if(r<.90 && r>.10 && spoke>thin) discard;
        color=finish(lit(vec3(.40,.41,.42),vec3(n.x,n.y,n.z),pos,shade,.8,.5,.25),pos);
        return;
    }
    vec3 c=part==30?paint:part==31?vec3(.018):part==35?vec3(.35,.01,.01):part==36?vec3(.55):vec3(.42,.43,.44);
    vec3 glow=vec3(0.);
    if(tag.x<400. && mode!=0) glow=part==35?vec3(3.,.05,.03):part==36?vec3(5.,4.6,3.9):vec3(0.);
    color=finish(lit(c,n,pos,shade,.8,part==31?.15:.7,part==30?.05:.2)+glow,pos);
}
void person(vec3 n,float shade){
    float seed=floor(tag.x), a=hash(seed+1.), b=hash(seed+20.), d=hash(seed+40.);
    int p=part-10;
    if(tag.x>199. && tag.x<300.){
        // The water carriers: figures cut from pale stone.
        vec3 stone=vec3(.47,.44,.38)*(.72+.34*grain(local.xy*vec2(38.,24.))+.16*grain(local.zy*vec2(150.,130.)));
        color=finish(lit(stone,normalize(n+.12*(grain(local.xy*60.)-.5)),pos,shade,.62+.38*smoothstep(0.,.9,local.y),.06,.04),pos);
        return;
    }
    vec3 c;
    float gloss=.08;
    float tone=hash(seed+7.);
    vec3 skin=tone<.82?mix(vec3(.62,.40,.29),vec3(.50,.29,.19),tone):vec3(.17,.082,.045);
    vec3 hair=d<.25?vec3(.012,.009,.008):d<.55?vec3(.055,.028,.014):d<.78?vec3(.20,.12,.055):vec3(.30,.29,.28);
    if(tag.y>1.5) hair=vec3(.33,.32,.31);
    float top=0.;
    if(p==0){
        c=skin;
        // Lips, brows and a little colour in the cheeks, placed on the rest pose.
        // Eye heights and mouth offsets are measured on the baked figures.
        float h=tag.y<.5?1.499:tag.y<1.5?1.640:1.605, mouth=tag.y<.5?-.061:-.071;
        vec2 f=vec2(abs(local.x),local.y-h);
        if(local.z>.08 && local.y>1.35){
            float full=.0065*sqrt(max(0.,1.-f.x*f.x/.00053));
            float lips=1.-smoothstep(full*.7,full*1.25+.0005,abs(f.y-mouth));
            c=mix(c,c*vec3(.92,.58,.56),lips*step(f.x,.023)*.75);
            c*=1.-.55*(1.-smoothstep(.0006,.0018,abs(f.y-mouth)))*step(f.x,.021);
            float arc=.0215-9.*(f.x-.030)*(f.x-.030);
            c=mix(c,hair*.7+c*.12,.75*(1.-smoothstep(.0015,.0042,abs(f.y-arc)))*smoothstep(.010,.016,f.x)*(1.-smoothstep(.042,.049,f.x)));
            // Lids and sockets.
            c*=1.-.35*(1.-smoothstep(.008,.017,length((f-vec2(.029,.002))*vec2(.8,1.3))));
            c*=mix(vec3(1.),vec3(1.10,.92,.90),smoothstep(.026,.0,length(f-vec2(.040,-.036))));
        }
        gloss=.22;
    }else if(p==1){c=hair*(.75+.5*grain(vec2(local.x*260.+local.z*90.,local.y*14.)));gloss=.30;}
    else if(p==2){
        vec3 coats[8]=vec3[8](vec3(.030,.045,.085),vec3(.42,.40,.36),vec3(.030,.031,.034),vec3(.32,.060,.050),vec3(.11,.15,.10),vec3(.62,.61,.58),vec3(.12,.20,.33),vec3(.36,.23,.12));
        c=coats[int(a*7.99)];
        if(b>.80) c=mix(c,vec3(.70),step(.5,fract(local.y*22.)));
        else if(b>.62) c*=.72+.5*step(.5,fract(local.y*13.))*step(.5,fract((local.x+local.z)*13.));
        // Zip, hem and woven texture.
        if(b<.45 && local.z>0.) c*=1.-.55*(1.-smoothstep(.002,.006,abs(local.x)));
        c*=.86+.22*grain(vec2((local.x+local.z)*420.,local.y*420.));
        if(tag.x>=100. && tag.x<200. && local.z>.03 && abs(local.x)<.15 && local.y<1.28){c=vec3(.10,.19,.12);if(abs(local.x)>.144) c*=.6;}
        top=1.;
    }else if(p==3){
        c=b<.5?vec3(.040,.060,.115):b<.75?vec3(.022,.022,.024):vec3(.26,.21,.15);
        c*=.82+.30*grain(vec2((local.x+local.z)*500.,local.y*160.));
        if(b<.5) c*=1.+.35*smoothstep(.10,.0,abs(local.y-.62))*step(0.,local.z);
        top=1.;
    }else if(p==4){c=a<.4?vec3(.55):a<.7?vec3(.020):vec3(.10,.055,.030);if(local.y<.022) c=vec3(.30);gloss=.2;}
    else{
        c=vec3(.50,.48,.46);
        float r=length(vec2(abs(local.x)-.0292,local.y-(tag.y<.5?1.499:tag.y<1.5?1.640:1.605)));
        vec3 iris=b<.5?vec3(.055,.030,.014):b<.8?vec3(.10,.15,.20):vec3(.09,.11,.05);
        c=mix(iris,c,smoothstep(.0052,.0062,r));
        c*=smoothstep(.0020,.0028,r)*.96+.04;
        gloss=.8;
    }
    if(p==2 || p==3){
        if(int(uv.x)==ACT_BRIDE) c=vec3(.94,.91,.84);
        if(int(uv.x)==ACT_GROOM) c=vec3(.015,.021,.036);
    }
    // Creases in cloth.
    if(top>0.) n=normalize(n+.16*vec3(grain(local.zy*vec2(16.,9.))-.5,.6*(grain(local.xy*vec2(13.,21.))-.5),grain(local.xy*vec2(18.,8.))-.5));
    float occlusion=.62+.38*smoothstep(0.,.9,local.y);
    color=finish(lit(c,n,pos,shade,occlusion,gloss,.04),pos);
}
void main(){
    overcast=cloudy;
    // Traffic of a tile that comes or goes carries its share in the fraction of the last number, see Pile in host/levels.js.
    float hidden=vehicle || part>=10?fract(tag.y)/.45:0.;
    dissolve(away,moment(tag.x),hidden>0.?vec2(0.,1.-hidden):shown);
    if(part==4){
        if(shadowPass || outside(pos.xz)) discard;
        // Soft contact shadow under a vehicle.
        float r=length(max(abs(uv)-vec2(.62,.42),0.)/vec2(.38,.58));
        float a=.72*(1.-smoothstep(0.,1.,r));
        if(pos.y<.05) discard;
        color=vec4(0.,0.,0.,a);
        return;
    }
    if(part==8){
        if(shadowPass || mode==0 || tag.y>1.5 && tag.y<3. || pos.y<.10 || outside(pos.xz)) discard;
        // Two dipped beams that widen and fade. Alpha 0 adds light to the road below.
        float reachOut=clamp(uv.x,0.,1.), spread=.10+.42*reachOut;
        float side=abs(uv.y)-.17;
        float beam=exp(-side*side/(spread*spread*.32))*smoothstep(0.,.10,reachOut)*pow(1.-reachOut,1.7);
        color=vec4(vec3(1.,.88,.66)*beam*(mode==2?.34:.20),0.);
        return;
    }
    if(outside(pos.xz) || (part<10 && part>1 && pos.y<-.02)) discard;
    // The simplest trees are closed crowns in the average colour of the leaves.
    bool crown=part==9;
    vec4 leaf=vec4(tag.y>1.5?vec3(.34,.39,.22):vec3(.40,.455,.34),1.);
    vec3 twig=vec3(.5); // chance per leaf
    if(part==0){
        leaf=texture(leaves,uv,-.7);
        // Keep crowns from thinning out in the distance.
        vec2 w=fwidth(uv)*vec2(2048.,1024.);
        float level=max(0.,log2(max(w.x,w.y)));
        if(leaf.a*(1.+level*.10)<(shadowPass?.40:.50)) discard;
        // From a few metres on, the leaves in the photo melt into one flat shape. Cut
        // leaves into it until they are too small to see.
        float cut=smoothstep(1.2,2.4,level)*(1.-smoothstep(3.8,5.2,level));
        if(!shadowPass && cut>0.){
            vec2 g=uv*vec2(4.,2.)*15.;
            g.x+=.5*mod(floor(g.y),2.);
            vec2 cell=floor(g)+floor(tag.x*50.), q=fract(g)-.5;
            q+=.5*(twig.yz-.5);
            twig=fract(cell.xyx*vec3(.1031,.1030,.0973));
            twig+=dot(twig,twig.yzx+33.33);
            twig=fract((twig.xxy+twig.yzz)*twig.zyx);
            float a=twig.x*6.2831853;
            q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
            if(length(q*vec2(1.,1.7))>mix(1.2,.56,cut) && twig.y>.35) discard;
            twig=mix(vec3(.5),twig,cut);
        }
    }
    if(shadowPass){color=vec4(0.);return;}
    if(crown) twig=vec3(.5,.5,.25+.5*leafy(local*7.+tag.x*30.));
    vec3 n=normalize(bend), v=viewer(pos);
    // Hide foliage cards seen edge-on, where the photo smears into blades.
    if(part==0 && abs(dot(normalize(cross(dFdx(pos),dFdy(pos))),v))<.20+.12*fract(uv.x*173.+uv.y*91.)) discard;
    float shade=shadowed(light,n);
    if(part>=PART_SHELL){bus(n,v,shade);return;}
    if(part>=PART_IRON){
        vec3 c=vec3(.022,.026,.032);
        if(part==PART_OAK) c=vec3(.37,.145,.041)*(.83+.24*grain(local.xz*vec2(99.,10.)));
        if(part==PART_LEATHER) c=vec3(.11,.04,.014);
        if(part==PART_PAPER || part==PART_IVORY) c=vec3(.93,.88,.79);
        if(part==PART_TEAL) c=vec3(.018,.21,.23);
        if(part==PART_RED) c=vec3(.58,.018,.026);
        if(part==PART_CHAIN) c=vec3(.42,.44,.45);
        if(part==PART_RUBBER) c=vec3(.045);
        if(part==PART_GLASS) c=vec3(.50,.52,.53);
        if(part==PART_AMBER) c=vec3(.76,.32,.034);
        if(part==PART_FOAM) c=vec3(.98,.94,.83);
        if(part==PART_HANDLE) c=vec3(.78,.80,.74);
        if(part==PART_GOLD) c=vec3(.67,.35,.095);
        if(part==PART_BLUE) c=vec3(.11,.15,.25);
        if(part==PART_WING) c=vec3(.29,.32,.38);
        if(part==PART_FEATHER || part==PART_PINION){
            // A gull with grey wings and dark tips, or a rook.
            c=tag.y<1.?vec3(.022,.024,.030):part==PART_FEATHER?vec3(.80,.80,.78):abs(local.z)>.40?vec3(.05):vec3(.50,.53,.57);
        }
        if(part==PART_LEAF) c=vec3(.04,.24,.055);
        if(part==PART_ROSE) c=vec3(.77,.045,.15);
        if(part==PART_FUR || part==PART_TAIL || part==PART_PAW) c=vec3(.46,.19,.038);
        if(part==PART_HEAD && local.x<.46 && !(local.y>.54 && local.x>.34 && abs(local.z)>.06)) c=abs(local.z)>.116?vec3(.18,.05,.01):vec3(.49,.21,.045);
        color=finish(part==PART_SCREEN?vec3(.23,.66,.85):lit(c,n,pos,shade,.84,.21,.04),pos);
        return;
    }
    if(part>=30){bicycle(n,shade);return;}
    if(part>=10){person(n,shade);return;}
    if(part==7){
        // Apples, lemons, lettuce, oranges, plums.
        int sort=int(tag.y+.5);
        if(sort>=5){
            float bit=grain(local.xz*9.+tag.x*31.)*.6+grain(local.xy*17.+tag.x*7.)*.4;
            vec3 c=sort==5?mix(vec3(.46,.012,.022),vec3(.68,.045,.075),tag.x)*(.55+.75*bit):sort==6?mix(vec3(.045,.10,.025),vec3(.12,.21,.05),tag.x)*(.5+.8*bit):vec3(.46,.43,.37)*(.8+.35*bit);
            if(sort<7){
                if(leafy(local*3.2+tag.x*9.)<.34) discard;
                n=normalize(n+.9*(vec3(grain(local.xy*8.+tag.x*9.),grain(local.yz*8.),grain(local.zx*8.))-.5));
            }
            color=finish(lit(c,n,pos,shade,.55+.45*smoothstep(-.6,.6,local.y),.12,.04),pos);
            return;
        }
        float a=tag.x, ripe=grain(vec2(local.x*3.+a*40.,local.y*3.+local.z*2.));
        vec3 c=sort==0?mix(vec3(.42,.025,.018),vec3(.50,.34,.05),smoothstep(.45,.85,ripe*.7+a*.4)):sort==1?vec3(.68,.50,.045):
            sort==2?mix(vec3(.10,.22,.025),vec3(.33,.47,.10),ripe):sort==3?vec3(.72,.25,.018):vec3(.085,.020,.055);
        c*=.80+.35*grain(local.xz*24.+local.y*17.);
        if(sort==2) n=normalize(n+1.1*(vec3(grain(local.xy*7.+a*9.),grain(local.yz*7.),grain(local.zx*7.+4.))-.5));
        if(local.y>.80 && sort!=2) c=mix(c,vec3(.10,.08,.03),smoothstep(.80,.93,local.y)*.8);
        float gap=.30+.70*smoothstep(-.7,.45,local.y);
        color=finish(lit(c,n,pos,shade,gap,sort==2?.12:.5,.045),pos);
        return;
    }
    if(part>1 && !crown){car(n,v,shade);return;}
    if(part==1){
        vec2 q=vec2(uv.x*3.,uv.y*26.);
        float ridges=grain(q*vec2(2.,1.))*.6+grain(q*vec2(7.,3.))*.4;
        color=finish(lit(vec3(.13,.105,.080)*(.45+.95*ridges),normalize(n+.35*(ridges-.5)),pos,shade,.65,.05,.04),pos);
        return;
    }
    // Leaves: photo colour, tint per tree, light through the blade, darker inside.
    vec3 c=linear(leaf.rgb);
    float t=tag.x;
    bool fir=tag.y>1.5;
    c*=fir?vec3(.42,.56,.50):mix(vec3(.44,.56,.36),vec3(.62,.66,.34),fract(t*5.7));
    c*=(.62+.76*twig.z)*sheen(breeze);
    n=normalize(n+1.1*(twig-.5));
    float inside=smoothstep(.04,.34,length(local.xz)+.5*max(0.,local.y-.55))*(.55+.45*smoothstep(-.7,.6,n.y));
    float occlusion=.38+.62*inside;
    vec3 s=sunward();
    float through=pow(max(dot(-v,s),0.),3.)*.9+.22;
    vec3 lightIn=ambient(n)*occlusion+sunlight()*shade*(max(dot(n,s)*.75+.25,0.)+through*vec3(.80,.95,.30))+lamps(pos,vec3(0.,1.,0.));
    color=finish(c*lightIn*(.80+.35*hash(floor(uv.x*4.)+floor(local.y*9.))),pos);
}
