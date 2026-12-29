in vec3 pos;
in vec3 light;
flat in float material;
in vec2 panel;
flat in vec2 along;
uniform bool prepass; // depth only, so that hidden walls are never shaded
uniform vec2 shrunk; // how often the photo and the ground map of this tile have been halved
uniform sampler2D ortho, cover, tower, signs, verkehr, laeden;
out vec4 color;
float hand(vec2 q,float angle,float radius,float thickness){
    vec2 axis=vec2(sin(angle),cos(angle));
    float d=length(q-axis*clamp(dot(q,axis),-.09,radius));
    return 1.-smoothstep(thickness,thickness+max(.005,fwidth(d)),d);
}
// How the traced places on tile 4,4 are turned: Edeka, the flats at Königsberger Weg, Am Stern (see names.json).
float turned(vec2 at){return at.x>1815.?.8788:at.y<1848. && at.x>1725.?.775:.5388;}
// The way along a wall there. Normals from derivatives tremble, and so far from the origin that would shake
// everything drawn along the wall. All these walls run along or across their place.
vec2 wallway(vec3 n){
    // Any fixed direction close to the right one will do, so five are enough for all the houses there.
    float a=mod(atan(n.x,-n.z),1.5707963);
    a=a<.46?.37:a<.70?.61:a<.845?.79:a<1.15?.9:1.4;
    vec2 way=vec2(cos(a),sin(a));
    return abs(dot(n.xz,way))>.7?vec2(-way.y,way.x):way;
}
// Roadway of the new centre: grey broom-finished concrete, darker where tyres run.
vec3 concrete(vec2 q){
    vec3 grit=relief(q/1.5,0);
    return vec3(.465,.455,.435)*(.70+.32*grit.x)*(.93+.12*soft(q*.45))*(1.-.10*smoothstep(.55,.85,soft(q*.21+3.)));
}
// Slabs of 42 cm in half bond. Also used for terraces.
vec3 slabs(vec2 at,float near,out vec3 n){
    vec2 grid=at/.42;
    grid.x+=.5*mod(floor(grid.y),2.);
    vec2 cell=floor(grid), q=fract(grid), w=fwidth(at)/.42+.035;
    vec2 gap=smoothstep(vec2(0.),w,q)*smoothstep(vec2(0.),w,1.-q);
    vec3 face=relief(at/1.1+noise(cell)*3.,4);
    n=normalize(vec3(face.y*.2,1.,-face.z*.2));
    return vec3(.535,.525,.505)*(.78+.24*noise(cell))*(.55+.45*face.x)*mix(1.,.45+.55*gap.x*gap.y,near);
}
// What the ground looks like from nearby. The photo is far too coarse for that, so it only
// tints the lawn, and ground.webp decides which material lies where.
vec3 underfoot(vec2 at,vec2 uv,int id,float near,out vec3 n){
    // Edges wander by a few centimetres.
    vec2 fray=vec2(soft(at*5.),soft(at.yx*5.+9.))-.5;
    vec3 what=texture(cover,uv+fray*.00025).rgb;
    float w=.08+.5*near*fwidth(what.r);
    float grass=smoothstep(.5-w,.5+w,what.r), loose=smoothstep(.42,.58,what.g), slab=smoothstep(.42,.58,what.b);
    float yard=textureLod(cover,uv,4.-shrunk.y).r;
    if(id!=MAT_GROUND){grass=0.;loose=0.;slab=0.;}
    // Asphalt, patched and cracked, paler in yards than on the road.
    vec3 tar=relief(at/1.7,0), broad=relief(at.yx/9.,4);
    vec3 c=(id==MAT_ROAD?vec3(.400,.402,.405):vec3(.475,.468,.450))*(.34+.68*tar.x)*mix(1.,broad.x,.55)*(.92+.15*soft(at*.35));
    vec2 slope=tar.yz*.42;
    float mend=step(.95,noise(floor(vec2(dot(at,vec2(.86,.5)),dot(at,vec2(-.5,.86)))/vec2(5.3,1.7))));
    c*=1.-.09*mend;
    float crack=abs(soft(at*.8+7.)-.5)+.6*abs(soft(at*3.1)-.5)*.12;
    c*=1.-.20*smoothstep(.016,.002,crack)*smoothstep(.45,.65,soft(at*.19));
    c*=1.-.10*smoothstep(.55,.95,soft(at*.55+40.));
    if(slab>0.){
        vec3 m;
        c=mix(c,slabs(at,near,m),slab);
        slope=mix(slope,vec2(m.x,-m.z),slab);
    }
    if(loose>0.){
        // Pebbles, with soil showing between them and weeds here and there.
        vec3 grit=relief(at/.9,0);
        vec2 q=at*17.+1.6*vec2(soft(at*7.),soft(at*7.+20.)), cell=floor(q);
        float stone=noise(cell), round=smoothstep(.62,.25,length(fract(q)-.5+.35*(vec2(stone,noise(cell+5.))-.5)));
        vec3 pebble=mix(vec3(.40,.375,.33),mix(vec3(.50,.47,.42),vec3(.70,.68,.63),stone),round*near);
        pebble=mix(pebble,vec3(.36,.29,.215),.75*smoothstep(.50,.72,soft(at*.33+12.)));
        pebble=mix(pebble,vec3(.27,.35,.14),.8*smoothstep(.70,.80,soft(at*1.9+3.)));
        // Wide open soil is a field: the photo knows its colour, furrows and all.
        // Towards the border of the tile a smaller part counts, or the other side would come to a different result.
        vec2 inner=min(uv,1.-uv)*TILE;
        float wide=clamp(log2(5.*max(.2,min(inner.x,inner.y))),0.,6.);
        float field=smoothstep(.45,.80,textureLod(cover,uv,max(0.,wide-shrunk.y)).g);
        if(field>0.) pebble=mix(pebble,textureLod(ortho,uv,max(0.,3.-shrunk.x)).rgb*(.68+.22*soft(at*2.6)+.10*soft(at*9.)),field);
        c=mix(c,pebble*(.50+.50*grit.x)*(.90+.2*soft(at*2.)),loose);
        slope=mix(slope,grit.yz*.7,loose);
    }
    // Soil and dead leaves collect where something hard meets the lawn.
    float rim=smoothstep(.03,.42,what.r)*(1.-grass)*float(id==MAT_GROUND);
    c=mix(c,vec3(.265,.225,.155)*(.7+.6*tar.x*.5),rim*(.05+.42*soft(at*2.3)));
    if(id==MAT_DRIVE){
        // Kerb stones where the drive runs through a garden.
        float edge=min(panel.y,1.-panel.y);
        float kerb=smoothstep(.030,.024,edge)*smoothstep(.22,.42,yard);
        c=mix(c,vec3(.56,.555,.535)*(.75+.25*tar.x),kerb);
        c=mix(c,vec3(.27,.25,.18),.5*smoothstep(.10,.03,edge)*(1.-kerb)*soft(at*2.5)*smoothstep(.22,.42,yard));
    }
    if(grass>0.){
        vec3 turf=relief(at/2.3,1)*.55+relief(at.yx/5.3+.3,1)*.45;
        vec3 green=lawn(at,textureLod(ortho,uv,5.-shrunk.x).rgb)*(.40+.62*turf.x);
        // Worn spots, and daisies.
        green=mix(green,vec3(.41,.375,.275)*(.6+.4*turf.x),.45*smoothstep(.70,.95,.7*soft(at*.62+77.)+.3*soft(at*3.3)));
        vec2 bed=at*4.5;
        float bloom=step(.955,noise(floor(bed)+13.))*smoothstep(.62,.72,soft(at*.28+60.))*step(length(fract(bed)-.5),.085);
        green=mix(green,vec3(.93,.92,.86),bloom*near);
        // The cut edge of the turf throws a small shadow.
        green*=1.-.18*smoothstep(.80,.50,what.r);
        c=mix(c,green,grass);
        slope=mix(slope,turf.yz*.8,grass);
    }
    n=normalize(vec3(slope.x,1.,-slope.y));
    return c;
}
struct Wall{vec3 base,glow;float gloss,f0,hollow;};
// Light from a room, or not, per window.
vec3 room(vec2 cell){float k=noise(cell+3.);return mode==0?vec3(0.):vec3(1.,.73,.42)*step(mode==2?.55:.7,k)*(.25+.5*k);}
// Own patterns for the buildings of the new centre, after Street View (September 2023).
// w runs along the wall, y up, both in metres; flank is the view slope for looking into recesses.
float shelves(vec2 q){return .12+.55*noise(floor(q*vec2(.8,.9)+7.))*(.6+.8*noise(floor(q*vec2(3.1,2.7))))+.25*smoothstep(.25,.0,abs(q.y-2.55));}
Wall facade(int style,float w,float y,vec2 flank,vec3 n){
    Wall o=Wall(vec3(.90,.90,.885),vec3(0.),0.,.04,1.);
    vec2 at=vec2(w,y);
    o.base*=.82+.20*relief(at/2.8,3).x;
    vec3 pane=vec3(.075,.09,.10), frame=vec3(.10,.105,.11);
    if(style==9){
        // Königsdorfer Alm. Lapped logs below the vertical gable boards.
        float board=y>2.65?w*6.:y*4.8;
        float seam=smoothstep(.02,.12,fract(board));
        float wood=soft(vec2(y>2.65?w:y,y>2.65?y:w)*vec2(65.,1.4));
        o.base=mix(vec3(.29,.125,.061),vec3(.52,.245,.102),wood);
        o.base*=mix(.48,1.,seam)*(.80+.27*noise(vec2(floor(board),1.)));
        return o;
    }
    if(style==10){
        // Edeka on Breslauer Weg: grey concrete posts, tall shop windows, a pale beam and a dark band below the roof.
        float x=fract(w/5.1)*5.1;
        o.base=vec3(.60,.60,.585)*(.80+.24*relief(at/2.4,3).x);
        if(x>.55 && y>.55 && y<3.75){
            vec2 q=at-flank*1.1;
            o.base=mix(vec3(.055,.065,.07),vec3(.34,.32,.28),step(.5,noise(floor(q*vec2(1.5,1.4))))*step(q.y,2.4));
            o.gloss=1.;o.f0=.10;
            if(fract((x-.55)/1.52)<.045 || y<.63 || y>3.66){o.base=frame*1.6;o.gloss=.3;}
            else if(mode!=0) o.glow=vec3(.95,.88,.70)*(mode==2?.55:.3)*shelves(q)*1.5;
        }else if(y>4.35){
            o.base=x<.55?o.base:vec3(.29,.31,.335)*(.9+.1*step(.03,fract((x-.55)/1.52)));o.gloss=.25;
        }
        return o;
    }
    if(style==2){
        // Aldi block: deep loggias, shifted by half a bay on every other floor.
        if(y<4.1){
            vec2 q=at-flank*.9;
            float post=min(fract(w/1.55),1.-fract(w/1.55))*1.55;
            o.base=mix(vec3(.08,.09,.09),vec3(.30,.29,.26),step(.55,noise(floor(q*vec2(1.3,1.1))))*step(q.y,2.4)*step(.2,q.y));
            o.gloss=1.;o.f0=.09;
            if(post<.05 || abs(y-3.0)<.05){o.base=frame;o.gloss=.4;}
            if(mode!=0) o.glow=vec3(.95,.84,.62)*(mode==2?.55:.3)*shelves(q)*1.5;
            return o;
        }
        float level=(y-5.55)/3.05, k=floor(level);
        if(level<0.) return o;
        float x=w/6.3+.5*mod(k,2.), bay=floor(x);
        vec2 q=vec2((fract(x)-.5)*6.3,fract(level)*3.05), low=vec2(-2.45,.36), high=vec2(2.45,2.68);
        if(q.x>low.x && q.x<high.x && q.y>low.y && q.y<high.y){
            vec2 d=q-flank*1.5;
            bool side=d.x<low.x || d.x>high.x, over=d.y>high.y;
            o.hollow=.42+.45*smoothstep(high.y,low.y,d.y);
            if(side) o.base*=.86;
            else if(over){o.base*=.62;o.hollow=.5;}
            else{
                float part=floor((d.x+2.45)/1.225), pick=noise(vec2(bay*4.+part,k));
                o.base=pick>.66?vec3(.23,.235,.24)*(.75+.25*step(.3,fract(d.x*14.))):pick>.5?vec3(.86,.86,.84):pane;
                o.gloss=pick<=.5?1.:.1;o.f0=.08;
                if(abs(fract((d.x+2.45)/1.225)-.5)>.46){o.base=frame;o.gloss=.3;}
                if(pick<=.5) o.glow=room(vec2(bay,k));
            }
            // Pale green glass rail in the plane of the wall.
            if(q.y<low.y+.92){
                vec3 behind=o.base;
                o.base=mix(behind,vec3(.55,.74,.69),.58);o.gloss=.9;o.f0=.07;o.glow*=.4;o.hollow=max(o.hollow,.8);
                if(q.y>low.y+.88 || abs(fract((q.x+2.45)/1.225)-.5)>.488) o.base=vec3(.48,.58,.55);
            }
        }
        return o;
    }
    if(style==1){
        // C&A block: shop windows behind round columns, a green glass floor, two ribbons above.
        if(y<3.7){
            vec2 q=at-flank*1.8;
            float col=abs(fract(w/6.4)-.5)*6.4;
            o.base=mix(vec3(.07,.075,.08),vec3(.34,.30,.25),step(.6,noise(floor(q*vec2(1.6,1.4))))*step(q.y,2.2));
            o.gloss=1.;o.f0=.08;o.hollow=.7;
            if(fract(q.x/2.1)<.035){o.base=frame;o.gloss=.3;}
            if(col<.17){o.base=vec3(.30,.31,.32);o.gloss=.3;o.hollow=1.;}
            else if(mode!=0) o.glow=vec3(.95,.82,.60)*(mode==2?.5:.28)*shelves(q)*1.5;
            return o;
        }
        if(y>4.75 && y<7.15){
            float x=w/1.15, pick=noise(vec2(floor(x),4.));
            o.base=pick>.82?vec3(.78,.69,.48):pick>.70?vec3(.88):mix(vec3(.05,.20,.17),vec3(.16,.42,.35),pick);
            o.gloss=1.;o.f0=.10;
            if(fract(x)<.06 || abs(y-6.3)<.03){o.base=vec3(.16,.20,.19);o.gloss=.4;}
            if(pick<.7) o.glow=room(vec2(floor(x/4.),2.))*vec3(.6,1.,.8);
            return o;
        }
        float level=(y-7.95)/3.15, f=fract(level)*3.15, k=floor(level);
        if(level>0. && f>.55 && f<2.35 && y<20.){
            float x=w/1.75, pick=noise(vec2(floor(x),k+9.));
            float in_=fract(x)*1.75;
            if(pick<.44){
                o.base=pane;o.gloss=1.;o.f0=.09;o.glow=room(vec2(floor(x),k));
                if(in_<.09 || in_>1.66 || f<.63 || f>2.27) {o.base=frame;o.gloss=.3;}
            }else if(pick<.80) o.base=vec3(.66,.67,.67)*(in_<.04?.6:1.);
            else{
                // Dark red side wall of a recessed loggia.
                vec2 d=vec2(in_,f)-flank*.9;
                o.base=d.x<0.||d.x>1.75?vec3(.42,.045,.035):pane;o.gloss=d.x<0.||d.x>1.75?.05:1.;o.hollow=.7;
                if(f<1.35) {o.base=mix(o.base,vec3(.70,.72,.72),.75);}
            }
        }else if(level>0. && abs(f-.52)<.03) o.base*=.7;
        return o;
    }
    if(style==3 || style==4){
        float foot=style==3?7.2:-1.;
        if(y<foot){
            // Savings bank: tall black glass with a red band.
            vec2 q=at-flank*1.4;
            o.base=mix(vec3(.022,.026,.032),vec3(.13,.12,.11),step(.7,noise(floor(q*vec2(.9,.8))))*step(q.y,3.));
            o.gloss=1.;o.f0=.11;
            if(fract(w/1.6)<.035 || abs(fract(y/2.35)-.5)>.488){o.base=vec3(.02);o.gloss=.4;}
            if(abs(y-2.95)<.11){o.base=vec3(.78,.035,.02);o.gloss=.3;o.glow=o.base*(mode==0?.05:.5);}
            else if(mode!=0) o.glow=vec3(.9,.86,.74)*(mode==2?.35:.2)*shelves(q)*1.5;
            return o;
        }
        // Long pale and dark bricks.
        vec2 q=vec2(w/.49,y/.067);
        q.x+=.37*mod(floor(q.y),3.);
        vec2 gap=smoothstep(vec2(0.),fwidth(q)+vec2(.03,.16),fract(q));
        float tone=noise(floor(q)), blur=clamp(1.3-fwidth(q.y)*1.6,0.,1.);
        o.base=vec3(.50,.49,.475)*mix(.92,(.62+.62*tone)*(.55+.45*gap.x*gap.y),blur);
        if(style==4 && y<3.3){
            float x=fract(w/5.8)*5.8;
            if(x>1. && x<4.3 && y<2.75){
                vec2 r=at-flank*1.;
                o.base=mix(vec3(.05),vec3(.35,.32,.30),step(.55,noise(floor(r*2.))));o.gloss=1.;o.f0=.08;
                if(x<1.09||x>4.21||abs(x-2.6)<.04||y>2.67){o.base=frame;o.gloss=.3;}
                if(mode!=0) o.glow=vec3(.9,.8,.6)*.35*shelves(r)*1.5;
            }
            return o;
        }
        float level=(y-(style==3?7.7:3.6))/3.1, k=floor(level);
        float x=w/3.4+.31*mod(k*2.,3.), wide=noise(vec2(floor(x),k))>.72?1.05:.52;
        vec2 c=vec2((fract(x)-.5)*3.4,(fract(level)-.52)*3.1);
        if(level>0. && abs(c.x)<wide && abs(c.y)<1.18){
            vec2 d=c-flank*.28;
            o.base=pane*.8;o.gloss=1.;o.f0=.09;o.glow=room(vec2(floor(x),k));
            if(abs(d.x)>wide || abs(d.y)>1.18){o.base=vec3(.06);o.gloss=.1;o.hollow=.6;}
            else if(abs(c.x)>wide-.07 || abs(c.y)>1.11){o.base=vec3(.03);o.gloss=.35;}
            else if(c.y<-.25 && fract(c.x*9.)<.18){o.base=vec3(.03);o.gloss=.3;}
        }
        return o;
    }
    if(style==0){
        // PulsG: blank rendered base towards Martin-Luther-Weg, shops towards the square,
        // an open gallery, then a tight grid of dark loggias.
        bool lane=n.z>.45;
        if(y<4.6){
            o.base=mix(o.base,vec3(.90,.885,.83),.7);
            if(lane){
                float x=mod(w,24.);
                if(x<4.6 && y<3.7){o.base=vec3(.84)*(.86+.14*step(.08,fract(y*3.4)));if(x<.12||x>4.48||y>3.6) o.base*=.7;}
                if(x>9. && x<10.6 && y>3.0 && y<3.5) o.base*=.45+.55*step(.5,fract(y*16.));
                if(y<.12) o.base*=.6;
            }else if(fract(w/6.6)>.13 && y>.2 && y<3.5){
                vec2 q=at-flank*1.2;
                o.base=mix(vec3(.08,.085,.09),vec3(.36,.33,.28),step(.52,noise(floor(q*vec2(1.7,1.5))))*step(q.y,2.));
                o.gloss=1.;o.f0=.09;
                if(fract(w/1.65)<.045 || abs(y-2.7)<.04){o.base=vec3(.20,.24,.23);o.gloss=.3;}
                if(mode!=0) o.glow=vec3(.95,.82,.58)*(mode==2?.55:.3)*shelves(q)*1.5;
            }
            return o;
        }
        if(y<7.5){
            // Gallery: rail in front, windows two metres behind.
            vec2 q=at-flank*2.;
            bool rail=y<5.75;
            o.hollow=.45+.3*smoothstep(7.5,5.,q.y);
            o.base=q.y>7.5?vec3(.80):fract(q.x/3.3)<.62?pane:vec3(.62,.16,.09)*step(.86,noise(vec2(floor(q.x/3.3),1.)))+vec3(.20)*step(noise(vec2(floor(q.x/3.3),1.)),.86);
            o.gloss=q.y>7.5?0.:.9;o.f0=.08;
            if(abs(fract(w/5.)-.5)*5.<.07){o.base=vec3(.78);o.gloss=.1;o.hollow=1.;}
            float bars=clamp(1.4-fwidth(w)*9.,0.,1.);
            if(rail && (fract(w*8.)<.30 || y>5.68 || bars<.5)){o.base=mix(mix(o.base,vec3(.55,.60,.62),.4),vec3(.55,.60,.62),bars);o.gloss=.2;o.hollow=.95;}
            else o.glow=room(vec2(floor(q.x/3.3),1.));
            return o;
        }
        float level=(y-7.9)/2.95, k=floor(level), x=w/6.9;
        vec2 q=vec2((fract(x)-.5)*6.9,fract(level)*2.95);
        if(level>0. && abs(q.x)<3.12 && q.y>.22 && q.y<2.66){
            vec2 d=q-flank*.95;
            if(abs(d.x)>3.12){o.base*=.82;o.hollow=.6;}
            else if(d.y>2.66){o.base*=.6;o.hollow=.55;}
            else{
                float part=floor((d.x+3.12)/1.04), pick=noise(vec2(floor(x)*6.+part,k+2.));
                o.base=pick>.80?vec3(.78,.77,.74):pick>.68?vec3(.20,.205,.21):pane*.8;
                o.gloss=pick>.68?.1:1.;o.f0=.08;
                o.hollow=.5+.4*smoothstep(2.6,.4,d.y);
                if(pick<.68) o.glow=room(vec2(floor(x)*2.+floor(part/3.),k));
                if(abs(fract((d.x+3.12)/1.04)-.5)>.455 || d.y>2.55){o.base=frame*.6;o.gloss=.3;}
            }
            // Dark uprights and the solid lower part of the loggia.
            if(abs(q.x)>3.04 || abs(abs(q.x)-1.04)<.05){o.base=frame*.7;o.gloss=.3;o.hollow=.9;}
            if(q.y<1.15){
                float bars=clamp(1.4-fwidth(w)*9.,0.,1.);
                if(fract(w*8.5)<.32 || q.y>1.09 || bars<.5){o.base=mix(mix(o.base,frame,.45),frame,bars);o.glow*=.5;o.gloss=.3;}
            }
        }
        return o;
    }
    if(style==11){
        // Hall beside the stadium: upright boards above a white wall with a ribbon of windows.
        if(y>3.1){
            float board=w*7.;
            o.base=mix(vec3(.30,.135,.075),vec3(.44,.21,.115),noise(vec2(floor(board),3.)))*(.70+.30*smoothstep(.02,.14,fract(board)));
            return o;
        }
        vec2 q=vec2(fract(w/2.4)*2.4,y);
        if(q.x>.22 && q.x<2.18 && y>1.75 && y<2.75){
            o.base=pane;o.gloss=1.;o.f0=.09;o.glow=room(vec2(floor(w/2.4),2.));
            if(q.x<.29 || q.x>2.11 || y<1.82 || y>2.68){o.base=frame*2.5;o.gloss=.3;}
        }
        return o;
    }
    // 5 red and white panels, 6 orange, grey and white strips.
    bool red=style==5;
    float strip_=red?fract(w/6.2):fract(w/9.6);
    if(red){if(strip_<.42) o.base=vec3(.66,.055,.045)*(.9+.1*step(.02,fract(y/1.5)));}
    else if(style==6) o.base=strip_<.42?vec3(.86,.47,.20)*(.85+.2*relief(at/2.6,3).x):strip_<.68?vec3(.60,.62,.64):o.base;
    if(y<3.3){
        o.base=vec3(.60,.61,.61);
        if(style==8) o.base=vec3(.80,.79,.76);
        if(y>2.95) {o.base=style==6?vec3(.62,.06,.05):vec3(.88);return o;}
        if(fract(w/4.8)>.16 && y>.35){
            vec2 q=at-flank;
            o.base=mix(vec3(.08),vec3(.38,.34,.29),step(.5,noise(floor(q*vec2(1.8,1.6)))));o.gloss=1.;o.f0=.08;
            if(fract(w/1.6)<.04){o.base=frame;o.gloss=.3;}
            if(mode!=0) o.glow=vec3(.95,.82,.6)*(mode==2?.5:.28)*shelves(q)*1.5;
        }
        return o;
    }
    vec2 c=vec2((fract(w/3.1)-.5)*3.1,(fract((y-3.5)/3.05)-.5)*3.05);
    if(abs(c.x)<.68 && abs(c.y)<.80 && y>3.5){
        vec2 d=c-flank*.16;
        o.base=pane;o.gloss=1.;o.f0=.09;o.glow=room(floor(vec2(w/3.1,y/3.05)));
        if(abs(d.x)>.68||abs(d.y)>.80){o.base=vec3(.5);o.gloss=0.;o.hollow=.6;}
        else if(abs(c.x)>.60||abs(c.y)>.72||abs(c.x)<.035){o.base=vec3(.86);o.gloss=.3;}
    }
    return o;
}
// ---- Schools ----
// Where the real front stands back the survey has a closed wall. engine/schools.blood builds what is behind it: the covered walk of the
// Mittelschule, the hall below its upper floor and the entrance of the pool. From afar the wall stays.
bool opened(int id){
    if(id!=MAT_SECTION && (id!=MAT_BUILDING || along==vec2(0.)) || pos.y>3.7 || shrunk.x>2.5) return false;
    // The entrance of the Isardammschule and the canteen of the Karl-Lederer schools.
    vec2 there=pos.z<0.?pos.xz-vec2(634.6,-923.4):pos.xz-vec2(1200.,1950.), way=pos.z<0.?vec2(.93625,.35134):vec2(.97079,.23994);
    there=vec2(dot(there,way),dot(there,vec2(-way.y,way.x)));
    if(pos.z<0.) return there.x> -2.9 && there.x< -2.2 && there.y> -15.5 && there.y<5.1 && pos.y<2.65;
    if(there.y>16.3 && there.y<17.1 && there.x> -62. && there.x< -46.8) return pos.y<3.;
    vec2 from=pos.xz-vec2(590.,650.), at=vec2(dot(from,vec2(.9567,-.2910)),dot(from,vec2(.2910,.9567)));
    return at.x>30.4 && at.x<35.2 && at.y>128.7 && at.y<147.6 && pos.y<3.35 || at.x>15. && at.x<34.4 && at.y>147.6 && at.y<151.2 && pos.y<3.2
        || at.x>114.2 && at.x<121.6 && at.y>189.5 && at.y<190.6;
}
const vec2 CAMPUS=vec2(590.,650.), EASTWARD=vec2(.9567,-.2910);
const vec3 BLUE_FRAME=vec3(.15,.235,.36), CONCRETE=vec3(.60,.595,.57);
// Class rooms are dark after school, but for a caretaker here and there.
vec3 lesson(vec2 cell){return mode==0?vec3(0.):vec3(1.,.86,.62)*step(mode==2?.955:.88,noise(cell+17.))*.42;}
// Panes in a row: q from the lower left corner of one, size of it, bar half as wide as its frame.
void glaze(inout Wall o,vec2 q,vec2 size,float bar,vec3 frame,vec2 cell){
    bool rim=min(min(q.x,size.x-q.x),min(q.y,size.y-q.y))<bar;
    o.base=rim?frame:mix(vec3(.125,.145,.15),mix(vec3(.21,.235,.225),vec3(.33,.385,.42),noise(cell+8.)),smoothstep(.1,.9,q.y/size.y+.5*noise(cell+2.)-.25));
    o.gloss=rim?.3:1.;o.f0=rim?.04:.09;o.glow=rim?vec3(0.):lesson(cell);
}
// Storeys with a ribbon of windows between closed bands. tint 0: grey slabs and coloured posts, as renovated since 2020.
// 1: pale concrete and blue frames of 1972. 3: white plaster and grey frames, the class rooms at the forest. 2: white plaster with single reddish windows, the side of the new wing to the garden.
void ribbon(inout Wall o,vec2 at,float storey,float storeys,int tint,vec2 flank){
    float level=floor(at.y/storey), y=at.y-level*storey, bay=tint==2?3.3:7.2, x=mod(at.x,bay);
    vec3 panel=tint==0?vec3(.43,.44,.45):tint==1?vec3(.72,.715,.69):tint==3?vec3(.82,.825,.82):vec3(.86,.86,.84);
    vec2 joint=smoothstep(vec2(0.),fwidth(at)+.018,vec2(mod(at.x,tint==0?1.8:3.6),mod(at.y+.1,tint==0?.295:storey)));
    o.base=panel*(.86+.14*relief(at/2.7,3).x)*(.80+.20*joint.x*joint.y);
    if(tint==0) o.base*=.94+.10*noise(vec2(floor(at.x/1.8),floor((at.y+.1)/.295)));
    if(at.y<.45) o.base=CONCRETE*.7;
    float side=tint==2?.75:tint==0?.42:.10, sill=tint==0?.98:.95, head=tint==2?2.4:2.92;
    if(level<storeys && x>side && x<bay-side && y>sill && y<head){
        float count=tint==2?2.:tint==0?6.:4., wide=(bay-2.*side)/count, k=floor((x-side)/wide);
        vec2 cell=vec2(floor(at.x/bay)*7.+k,level), q=vec2(x-side-k*wide,y-sill), size=vec2(wide,head-sill);
        float pick=noise(cell+5.);
        vec3 post=tint==1?BLUE_FRAME:tint==3?vec3(.36,.38,.40):pick<.4?vec3(.80,.34,.06):pick<.72?vec3(.84,.61,.10):vec3(.58,.10,.06);
        glaze(o,q,size,tint==2?.09:tint==1?.075:.055,tint==2?vec3(.50,.16,.07):post,cell);
        // Every second pane opens, in a grey frame of its own. The upper light stays shut.
        if(tint!=2 && mod(k,2.)<1. && q.y<size.y-.42){
            vec2 leaf=min(q-.07,vec2(size.x-.07,size.y-.42)-q);
            if(min(leaf.x,leaf.y)<.075){o.base=tint==1?BLUE_FRAME*1.3:vec3(.27,.28,.29);o.gloss=.3;o.glow=vec3(0.);}
        }
        // Outer blinds, let down by the room.
        float room_=noise(vec2(floor(at.x/bay),level)+31.), down=head-(head-sill)*(room_>.62?(room_-.62)*2.4:0.);
        if(y>down && tint!=2){o.base=vec3(.52,.53,.53)*(.70+.30*smoothstep(.1,.4,fract(y*13.)));o.gloss=.15;o.glow*=.2;}
        o.hollow=.72+.28*smoothstep(0.,.25,head-y);
    }
    if(level<storeys && x>side && x<bay-side && abs(y-sill+.03)<.035) o.base=vec3(.62,.63,.64);
}
// A wall of glass between slim posts: stairs and corridors.
void curtain(inout Wall o,vec2 at,vec2 grid,vec3 frame){
    vec2 cell=floor(at/grid);
    glaze(o,at-cell*grid,grid,.045,frame,cell);
    o.glow=mode==0||o.gloss<.9?vec3(0.):vec3(.95,.84,.62)*(mode==2?.10:.06)*(.5+.8*noise(cell+4.));
}
// Painted boards of the pupils. Free shapes, none of the pictures there.
vec3 mural(vec2 q,float kind){
    vec2 p=q*vec2(.75,.95)+vec2(kind*9.,0.);
    float blob=soft(p*1.5)+.10*soft(p*4.1), wave=q.y+.38*sin(q.x*1.7+kind*2.)+.17*sin(q.x*4.3-kind), step_=floor(blob*3.6), pick=noise(vec2(step_,kind));
    vec3 cool=mix(mix(vec3(.14,.36,.55),vec3(.20,.52,.30),pick),vec3(.60,.72,.28),step(.72,pick)), warm=mix(mix(vec3(.80,.42,.20),vec3(.46,.28,.55),pick),vec3(.90,.72,.55),step(.7,pick));
    vec3 c=mix(mod(kind,2.)<1.?cool:warm,mod(kind,2.)<1.?vec3(.84,.60,.48):vec3(.35,.50,.62),smoothstep(.0,.04,wave-1.35));
    return mix(c,vec3(.12,.13,.16),smoothstep(.05,.02,min(fract(blob*3.6),1.-fract(blob*3.6)))*.75);
}
// The court of the two schools: glass behind posts, red concrete slabs, grey gables with a small window box each.
void court(inout Wall o,vec2 at,vec2 flank,bool gable,float art){
    vec2 q=at-flank*(at.y<3.2?1.1:0.);
    if(at.y<3.05){
        float k=floor(q.x/1.72);
        glaze(o,vec2(q.x-k*1.72,clamp(q.y,0.,3.05)),vec2(1.72,3.05),.07,BLUE_FRAME,vec2(k,1.));
        if(abs(q.y-2.15)<.05 || q.y<.5 && mod(k,5.)>1.){o.base=BLUE_FRAME;o.gloss=.3;}
        // The canopy already throws its shadow on it.
        o.base*=1.7;o.hollow=.95;
    }else if(at.y<3.65) o.base=CONCRETE*.62;
    else if(at.y<6.75){
        vec2 slab=smoothstep(vec2(0.),fwidth(at)+.02,vec2(mod(at.x,2.45),at.y-3.65));
        o.base=vec3(.60,.445,.385)*(.84+.18*relief(at/2.1,0).x)*(.75+.25*slab.x);
        if(!gable && at.y>4.45 && at.y<6.1){
            float k=floor(at.x/1.55);
            glaze(o,vec2(at.x-k*1.55,at.y-4.45),vec2(1.55,1.65),.08,BLUE_FRAME,vec2(k,2.));
        }
        if(art>=0. && at.y>4.2 && at.y<6.35) o.base=mix(mural(vec2(at.x,at.y-4.2),art),vec3(.45,.45,.43),.22);
    }else{
        float rain=soft(vec2(at.x*3.1,at.y*.22));
        o.base=CONCRETE*(1.02+.12*relief(at/2.3,3).x)*(.86+.16*rain);
        if(gable && abs(mod(at.x,6.6)-3.3)<.42 && abs(at.y-7.35)<.32) glaze(o,vec2(abs(mod(at.x,6.6)-3.3),at.y-7.03),vec2(.42,.64),.07,vec3(.12),vec2(3.));
    }
}
void hall_(inout Wall o,vec2 at,bool fresh){
    // Pale slabs, a downpipe on every axis and a strip of light below the roof.
    vec2 joint=smoothstep(vec2(0.),fwidth(at)+.018,vec2(mod(at.x,3.45),mod(at.y,1.32)));
    o.base=(fresh?vec3(.60,.61,.61):vec3(.71,.71,.685))*(.88+.12*relief(at/2.7,3).x)*(.84+.16*joint.x*joint.y);
    float top=fresh?4.1:6.2, high=fresh?1.15:1.35;
    if(at.y>top && at.y<top+high){float k=floor(at.x/1.72);glaze(o,vec2(at.x-k*1.72,at.y-top),vec2(1.72,high),.055,vec3(.33,.35,.36),vec2(floor(at.x/6.9),9.));}
    if(abs(mod(at.x,6.9)-.3)<.06){o.base=vec3(.40,.41,.42);o.gloss=.3;o.glow=vec3(0.);}
    if(at.y<.35) o.base=CONCRETE*.65;
}
void stifter(inout Wall o,vec2 at,vec2 side,vec2 flank){
    // Mittelschule: glass below, a jutting storey of concrete and blue windows, corrugated sheets on top.
    float pair=mod(at.x,4.6);
    if(at.y>7.55){
        o.base=vec3(.52,.52,.505)*(.74+.26*smoothstep(-.6,.6,sin(at.y*42.)));
        if(at.y>8.35 && at.y<10.35 && pair>.9 && pair<3.7) glaze(o,vec2(mod(pair-.9,1.4),at.y-8.35),vec2(1.4,2.),.075,vec3(.52,.48,.27),vec2(floor(at.x/4.6),3.));
    }else if(at.y>3.3){
        o.base=vec3(.66,.655,.63)*(.86+.14*relief(at/2.4,3).x)*(.82+.18*smoothstep(0.,fwidth(at.x)+.02,mod(at.x,2.3)));
        if(at.y>4.55 && at.y<6.55){
            float k=floor(at.x/1.15);
            glaze(o,vec2(at.x-k*1.15,at.y-4.55),vec2(1.15,2.),mod(k,2.)<1.?.075:.10,BLUE_FRAME*1.5,vec2(floor(at.x/9.2),2.));
            if(abs(at.y-5.95)<.05){o.base=BLUE_FRAME*1.5;o.glow=vec3(0.);}
        }
    }else{
        vec2 q=at-flank*.5;
        float k=floor(q.x/2.3);
        glaze(o,vec2(q.x-k*2.3,at.y),vec2(2.3,3.3),.07,BLUE_FRAME*1.4,vec2(floor(at.x/9.2),1.));
        if(at.y<.95) o.base=vec3(.70,.70,.68)*(at.y<.1 || mod(q.x,2.3)<.08?.5:1.);
        if(abs(at.y-2.4)<.05) o.base=BLUE_FRAME*1.4;
        if(mod(at.x,4.6)<.32) o.base=CONCRETE;
        o.hollow=.75;
    }
}
void stripes(inout Wall o,vec2 at,bool roof,bool plain){
    // The pool: pale slabs below, slate ones above, crossed by thin lines of orange, white and grey.
    vec2 slab=vec2(3.,.76), joint=smoothstep(vec2(0.),fwidth(at)+.012,mod(at,slab));
    o.base=(roof?vec3(.27,.285,.325):vec3(.63,.65,.63))*(.93+.07*noise(floor(at/slab)))*(.72+.28*joint.x*joint.y);
    o.gloss=roof?.4:.25;
    float row=floor(at.y/.76), run=floor(at.x/7.5+noise(vec2(row,4.))), pick=noise(vec2(run,row)+.5);
    if(!plain && pick>.60 && abs(mod(at.y,.76)-.38)<.055 && fract(at.x/7.5+noise(vec2(row,4.)))<.25+pick*.7) o.base=pick>.80?vec3(.80,.53,.09):roof?vec3(.75):vec3(.17,.18,.20);
}
// ---- The other schools ----
// Rows of windows. rise: height of the lowest sill, of a window, from storey to storey, and half a frame. bay: first edge, distance, width, panes.
bool rooms(inout Wall o,vec2 q,vec4 rise,vec4 bay,float storeys,vec3 frame){
    float level=floor((q.y-rise.x)/rise.z), y=q.y-rise.x-level*rise.z, k=floor((q.x-bay.x)/bay.y), x=q.x-bay.x-k*bay.y;
    if(level<0. || level>=storeys || y>rise.y || x>bay.z) return false;
    float wide=bay.z/bay.w, j=floor(x/wide);
    glaze(o,vec2(x-j*wide,y),vec2(wide,rise.y),rise.w,frame,vec2(k*7.+j,level));
    // Tall ones have an upper light of their own.
    if(rise.y>2.2 && abs(y-rise.y+.62)<rise.w){o.base=frame;o.gloss=.3;o.glow=vec3(0.);}
    o.hollow=.72+.28*smoothstep(0.,.25,rise.y-y);
    return true;
}
void coat(inout Wall o,vec2 q,vec3 tone){o.base=tone*(.90+.10*relief(q/2.7,3).x)*(q.y<.35?.72:1.);}
// Slabs with narrow joints.
void slabbed(inout Wall o,vec2 q,vec2 size,vec3 tone){
    vec2 joint=smoothstep(vec2(0.),fwidth(q)+.018,mod(q,size));
    o.base=tone*(.92+.08*relief(q/2.7,3).x)*(.72+.28*joint.x*joint.y);
}
// Boards or corrugated sheets along x, so many a metre.
float boards(float x,float count){return mix(.62+.38*smoothstep(.04,.2,fract(x*count)),.93,smoothstep(.2,.7,fwidth(x*count)));}
void lederer(inout Wall o,vec2 at,vec2 side,vec2 q){
    const vec3 OCHRE=vec3(.72,.575,.37), WHITE=vec3(.86,.855,.84), CREAM=vec3(.81,.755,.58), LIGHT=vec3(.87), STEEL=vec3(.40,.45,.48), RED=vec3(.36,.165,.145);
    float y=q.y;
    if(at.x>44. && at.y< -76.){
        // The house for the afternoons, of modules with a second storey since 2025: blue sheets, dark red where a corner is cut out, timber below the roof.
        bool nook=side.x<-.5 && at.y< -108. || at.x>59.2 && y<3.7;
        o.base=(nook?vec3(.33,.10,.105):vec3(.245,.365,.405))*(nook?1.:boards(y,9.));
        if(y>7.35) o.base=vec3(.56,.40,.25)*(.86+.14*relief(q/1.1,1).x);
        else if(abs(y-3.72)<.05) o.base=vec3(.50,.53,.54);
        else if(side.x<-.5) rooms(o,q,vec4(.15,2.35,3.75,.06),nook?vec4(.4,4.6,2.7,3.):vec4(.7,3.52,2.1,2.),2.,vec3(.47,.45,.41));
        else if(!rooms(o,q,vec4(.15,2.35,3.75,.06),vec4(2.,11.2,2.2,2.),2.,vec3(.10))) rooms(o,q,vec4(1.35,1.05,3.75,.06),vec4(6.4,5.6,1.05,1.),2.,vec3(.10));
        return;
    }
    if(dot(at-vec2(88.1,-7.8),vec2(.933,-.36))>.3){
        // Sports hall: red slabs, pale ones above, narrow windows, timber below the wide roof.
        slabbed(o,q,y<7.9?vec2(4.8,.98):vec2(2.4,1.25),y<7.9?RED:vec3(.60,.605,.61));
        if(y>11.45) o.base=vec3(.50,.27,.12);
        else if(!rooms(o,q,vec4(2.3,.62,4.55,.07),vec4(1.,4.4,2.5,2.),2.,LIGHT)) if(side.y<0.) rooms(o,q,vec4(8.7,2.0,9.,.08),vec4(8.,11.,3.,3.),1.,LIGHT);
        if(y<.4) o.base=CONCRETE*.7;
        return;
    }
    if(at.x< -42. && at.y>-1.){
        // Canteen: weathered boards round a front of glass.
        o.base=mix(vec3(.27,.235,.205),vec3(.41,.345,.28),noise(vec2(floor(y*8.),floor(q.x/3.7))))*boards(y,8.);
        if(side.y<.5 && side.x>.5 && at.y>9. && at.y<11. && y<2.7) curtain(o,vec2(at.y-9.,y),vec2(1.,2.7),vec3(.17));
        return;
    }
    if(at.x< -42.){
        // The old sports hall. No picture of it was found.
        slabbed(o,q,vec2(3.6,1.4),vec3(.80,.79,.74));
        rooms(o,q,vec4(4.4,1.7,9.,.06),vec4(.3,3.6,3.2,3.),1.,STEEL);
        return;
    }
    if(at.x< -33.15 && at.y<-5.){coat(o,q,vec3(.55,.56,.56));rooms(o,q,vec4(.2,2.4,9.,.06),vec4(.4,2.6,2.2,2.),1.,STEEL);return;}
    if(at.x<6. && at.y> -33.4 && at.y< -12.9){
        // Round hall of the Mittelschule: glass in turquoise frames below a brim of slate.
        if(y>4.9) o.base=vec3(.33,.36,.39);
        else curtain(o,q,vec2(1.45,2.45),vec3(.10,.42,.45));
        return;
    }
    if(at.x> -11.6 && at.x<5.9 && at.y> -46.3 && at.y< -33.1){
        // The way into it: ochre above a wave of grey, three windows that lean.
        o.base=OCHRE*(.9+.1*relief(q/2.7,3).x);
        if(y<1.55+.18*sin(q.x*1.1)) o.base=vec3(.50,.51,.51)*(.85+.15*smoothstep(-.4,.4,sin(q.x*22.)));
        float k=floor((at.y+44.)/2.1), x=at.y+44.-k*2.1-1.-(k-1.)*.16*(y-1.8);
        if(side.x< -.5 && k>=0. && k<3. && abs(x)<.42 && abs(y-1.85)<1.) glaze(o,vec2(x+.42,y-.85),vec2(.84,2.),.08,vec3(.10,.42,.45),vec2(k,2.));
        return;
    }
    if(at.x<13.3 && at.y< -42. || at.x<35.2 && at.y> -12.9){
        // Mittelschule: ochre ground floor, a pale blue line, lilac white towards the street and yellow towards the yard.
        bool wing=at.y< -42., yard=wing || side.y<-.5;
        float line_=wing?3.75:4.75;
        coat(o,q,y<line_?OCHRE:y<line_+.28?vec3(.56,.58,.63):yard?CREAM:vec3(.80,.745,.73));
        if(abs(side.y)<.5) return;
        if(wing) rooms(o,q,vec4(1.25,1.45,3.3,.07),vec4(.7,1.62,1.2,1.),mod(floor((q.x-.7)/1.62),5.)<3.?3.:0.,LIGHT);
        else if(at.x> -32.4 && at.x<33.2) rooms(o,q,vec4(1.35,2.5,4.1,.08),vec4(2.32,3.12,2.55,3.),3.,LIGHT);
        return;
    }
    if(at.x<47.65 && at.y> -34.){
        // Glass between the two schools, with a red slab beside the entrance of the Grundschule.
        if(side.x< -.5 && at.x>43. && at.y> -5.2){slabbed(o,q,vec2(1.55,2.5),RED*1.1);return;}
        curtain(o,q,vec2(1.25,1.95),STEEL);
        if(y>7.8) o.base=mix(o.base,vec3(.50,.57,.61),.75);
        if(at.x<43.6 && at.y> -5.4 && y<3.4){
            float k=floor((at.x-35.)/1.4);
            if(k>=2. && k<5.) glaze(o,vec2(at.x-35.-k*1.4,y),vec2(1.4,2.6),.11,vec3(.80,.60,.08),vec2(k));
            else o.base*=.6;
        }
        return;
    }
    if(at.y< -47.2 && at.x<60.9 && at.y< -54.5 || at.y< -47.2 && at.x<24. || at.x>60.4 && at.x<61. && at.y< -53.){
        // Sports hall below the green roof, with a strip of glass on the side to the lawn.
        slabbed(o,q,vec2(3.,1.45),WHITE*.93);
        if(side.y< -.5) rooms(o,q,vec4(3.4,1.5,9.,.06),vec4(.5,4.5,3.9,3.),1.,STEEL);
        return;
    }
    // Grundschule: white bands, ribbons of grey windows, a yellow line above each.
    bool yard=side.x>.8 && at.x>72.;
    coat(o,q,WHITE);
    vec4 bay=vec4(.5,7.7,7.35,6.);
    if(at.y< -53. || at.x>86.2 && side.x>.5){curtain(o,q,vec2(1.3,2.1),STEEL);return;}
    if(!rooms(o,q,vec4(1.6,2.55,4.3,.055),bay,2.,STEEL)){
        float x=mod(q.x-bay.x,bay.y), h=mod(y-4.2,4.3);
        if(x<bay.z && h<.13 && y>4. && y<9.) o.base=vec3(.72,.72,.09);
        else if(yard && x<bay.z && y>.1 && y<1.6) o.base=vec3(.42,.53,.60)*(mod(x,bay.z/bay.w)<.07?.6:1.);
        else if(side.y>.5 && at.y>-9. && x<bay.z && y<.5) o.base=y>.42?vec3(.72,.72,.09):vec3(.10,.11,.12);
    }
}
void isardamm(inout Wall o,vec2 at,vec2 side,vec2 q){
    const vec3 WHITE=vec3(.86,.86,.845), BLUE=vec3(.10,.20,.32), PANEL=vec3(.60,.635,.665);
    float y=q.y;
    if(at.x< -41. && at.y>17.){
        // The house for the afternoons, 2021: upright boards, grey where the weather comes from, one long window with red fields.
        float part=mod(q.x-.8,7.2), up=floor(q.x*7.);
        o.base=mix(side.x>.5?vec3(.66,.46,.28):vec3(.44,.39,.33),side.x>.5?vec3(.76,.57,.37):vec3(.55,.50,.43),noise(vec2(up,floor(y/2.3))))*boards(q.x,7.);
        if(y>3.95) o.base=vec3(.10,.105,.11);
        else if(y>.95 && y<2.75 && part<6.) o.base=vec3(.36,.045,.055);
        if(abs(side.y)<.5) rooms(o,q,vec4(.95,1.8,9.,.055),vec4(.8,7.2,2.5,2.),1.,vec3(.085,.09,.10));
        if(abs(side.y)<.5) rooms(o,q,vec4(mod(floor((q.x-4.)/7.2),2.)<1.?.95:.1,mod(floor((q.x-4.)/7.2),2.)<1.?1.8:2.65,9.,.055),vec4(4.,7.2,2.8,2.),1.,vec3(.085,.09,.10));
        return;
    }
    bool front=side.x< -.5 && at.x<1.6;
    coat(o,q,WHITE);
    if(at.y>48.){
        // Class rooms in the south: white gables under a barrel roof, a corner of glass, dark ribbons with a slope of sheets between them.
        if(side.y>.5){
            bool between=y>4.1 && y<5.5;
            if(between) o.base=vec3(.38,.47,.52)*(.7+.3*smoothstep(-.4,.4,sin(q.x*2.1)));
            else if(!rooms(o,q,vec4(.8,3.2,4.85,.06),vec4(.2,6.1,5.9,5.),2.,vec3(.16,.18,.20))) o.base=PANEL*.8;
        }else if(side.y< -.5 || at.y<53.) {if(at.x< -20.7 || y>.9 && at.x<7.) curtain(o,q,vec2(1.45,1.75),at.x< -20.7?PANEL:PANEL*.9);}
        else if(side.x< -.5 && at.y<56.) curtain(o,q,vec2(1.45,1.75),PANEL);
        if(y>9.3 && side.y>.5) o.base=vec3(.20,.21,.22);
        return;
    }
    if(at.y< -18.8){
        // Sports hall: closed white walls. The house behind it has windows of its own.
        if(at.x>7.) rooms(o,q,vec4(1.2,1.4,3.3,.07),vec4(.6,3.1,2.3,2.),2.,BLUE);
        else if(at.y> -19.3 && y>3.) o.base=PANEL;
        return;
    }
    if(at.x>1.6 && at.x<20.5 && at.y>29.){curtain(o,q,vec2(1.6,2.2),PANEL);return;}
    bool glass=front && at.y> -4.6 || side.y>.5 && at.x> -24.6 && at.y>25.;
    if(glass){
        // Storeys of glass between grey posts, the upper panes framed in blue and yellow.
        float bay=mod(q.x,6.2), x=mod(bay,1.5);
        o.base=PANEL*(bay>6.?.7:1.);
        vec2 p=vec2(x,y-(y<4.6?1.2:5.6)), size=vec2(1.5,2.75);
        if(bay<6. && p.y>0. && p.y<size.y && y<9.){
            bool low=p.y<.85;
            glaze(o,low?p:vec2(p.x,p.y-.85),vec2(1.5,low?.85:size.y-.85),low?.04:.09,low?PANEL:BLUE*1.4,vec2(floor(q.x/1.5),floor(y/4.6)));
            vec2 rim=min(vec2(x,p.y-.85),vec2(1.5-x,size.y-p.y));
            if(!low && min(rim.x,rim.y)>.09 && min(rim.x,rim.y)<.135) o.base=vec3(.76,.55,.10);
        }
        if(y>8.9) coat(o,q,WHITE*.95);
        return;
    }
    // White plaster with small windows in blue and yellow frames.
    bool blind=side.x< -.5 && at.x< -17.;
    if(!blind && mod(q.x,8.6)<6.4 && rooms(o,q,vec4(1.7,1.15,4.55,.12),vec4(.3,1.55,1.,1.),2.,BLUE)){
        vec2 p=vec2(mod(q.x-.3,1.55),mod(y-1.7,4.55)), rim=min(p,vec2(1.,1.15)-p);
        if(min(rim.x,rim.y)>.055 && min(rim.x,rim.y)<.12) o.base=vec3(.76,.55,.10);
    }
}
void marc(inout Wall o,vec2 at,vec2 side,vec2 q){
    const vec3 DARK=vec3(.095,.10,.11);
    float y=q.y;
    if(at.x< -.2 && at.y>19.){
        // The hall of 1969, not yet renewed: stained concrete, a band of green slats, painted boards below.
        o.base=CONCRETE*(.98+.14*relief(q/2.3,3).x)*(.72+.34*soft(vec2(q.x*2.6,y*.2)));
        if(y>4.45 && y<6.) o.base=vec3(.09,.25,.23)*boards(q.x,6.);
        else if(y<2.55 && y>.2 && at.y<22.5 && side.y< -.5) o.base=mix(mural(vec2(q.x,y),0.),vec3(.18,.42,.32),.45);
        else if(y<2.6 && y>.9 && abs(side.y)>.5) rooms(o,q,vec4(.9,1.7,9.,.07),vec4(.4,4.2,3.6,3.),1.,DARK);
        return;
    }
    // White slabs and long dark windows since 2022, a strip of colour in the reveal of some.
    slabbed(o,q,vec2(3.45,1.72),vec3(.84,.845,.85));
    bool door=side.y< -.5 && at.x<14.7 && at.y> -8.;
    vec2 p=q;
    if(door && at.x>8.2){
        if(!rooms(o,q,vec4(4.75,1.85,9.,.06),vec4(8.7,2.5,1.95,2.),1.,DARK) && y<3.) curtain(o,vec2(at.x-8.2,y),vec2(1.6,3.),DARK);
        return;
    }
    // Where the rhythm of long and short windows begins on each side.
    bool gable=side.x< -.5 && at.y< -7.4, back=side.y>.5;
    p.x=door?at.x>8.?-1.:at.x-1.:gable?at.y+16.2:abs(side.x)>.5?at.y+7.2:back?at.x:at.x-14.2;
    bool wide=door || mod(p.x,11.4)<7.4;
    vec4 bay=door?vec4(0.,20.,6.8,6.):gable?vec4(.6,5.,2.6,3.):back && at.x>22.5?vec4(24.,20.,2.6,3.):wide?vec4(.6,11.4,6.6,6.):vec4(8.,11.4,2.6,3.);
    // The second door, on the north side.
    if(at.y< -17. && at.x>22. && at.x<25. && y<2.7){curtain(o,vec2(at.x-22.2,y),vec2(1.3,2.7),DARK);return;}
    if(rooms(o,p,vec4(.75,1.9,4.05,.06),bay,2.,DARK)){
        float x=mod(p.x-bay.x,bay.y), pick=noise(vec2(floor(p.x/11.4),floor(y/4.))+(wide?3.:9.));
        if(x<.12 && pick>.3){o.base=pick>.75?vec3(.55,.05,.05):pick>.5?vec3(.07,.33,.16):vec3(.07,.18,.42);o.gloss=.2;o.glow=vec3(0.);}
    }
}
void waldorf(inout Wall o,vec2 at,vec2 side,vec2 q){
    const vec3 WHITE=vec3(.85,.855,.885), FRAME=vec3(.88);
    float y=q.y;
    coat(o,q,WHITE);
    if(at.x< -12.4){
        // The former factory hall behind the school.
        if(side.y>.5) rooms(o,q,vec4(1.3,1.7,9.,.06),vec4(.8,5.4,4.3,4.),1.,FRAME);
        if(y>5.) o.base=vec3(.50,.52,.54);
        return;
    }
    if(abs(side.y)>.5 && (at.y> -1. || at.y< -43.)){
        // Gables: two pairs of tall windows on every floor and one like a fan.
        float w=at.x-(at.x>20.?30.1:-12.3), x=abs(w-6.15);
        if(x>1.7 && x<4.2) rooms(o,vec2(x,y),vec4(1.1,1.95,3.45,.075),vec4(1.75,1.35,.9,1.),3.,FRAME);
        vec2 p=vec2(w-6.15,y-11.6);
        if(p.y>0. && length(p)<1.15){o.base=abs(p.x)<.05||length(p)>1.05||abs(length(p)-.55)<.035?FRAME:vec3(.13,.15,.16);o.gloss=.8;}
        return;
    }
    if(at.x>27.4 && at.x<30.2 && at.y> -20.2 && at.y< -15. && y<4.7){
        // The glass box of the entrance.
        if(y<3.) curtain(o,q,vec2(1.05,2.5),FRAME*.95); else o.base=vec3(.55,.57,.58);
        return;
    }
    // Pilasters on every axis, ribbons of five. Single windows at the ends towards the street.
    bool end=abs(side.x)>.5 && at.y> -11.9;
    if(end) rooms(o,vec2(at.y,y),vec4(1.45,1.5,3.45,.075),vec4(-9.6,3.4,1.15,1.),3.,FRAME);
    else if(!rooms(o,q,vec4(1.5,1.45,3.45,.075),vec4(.5,6.1,5.4,5.),3.,FRAME) && mod(q.x-.5,6.1)>5.5) o.base*=1.04-.16*step(6.02,mod(q.x-.5,6.1));
}
// Origin and direction of a school, as in names.json.
vec4 frame_of(int kind){
    return kind<4?vec4(CAMPUS,EASTWARD):kind==5?vec4(1200.,1950.,.97079,.23994):kind==6?vec4(634.6,-923.4,.93625,.35134):
        pos.z>0.?vec4(752.2,1943.2,.93971,-.34196):vec4(-164.,-1459.,.88607,.46355);
}
Wall school(int kind,vec2 at,float y,vec2 side,vec2 flank,float along_){
    Wall o=Wall(vec3(.8),vec3(0.),0.,.04,1.);
    bool lengthways=abs(side.y)>abs(side.x);
    float w=lengthways?at.x:at.y;
    vec2 q=vec2(w,y);
    if(kind>4){
        q.x=along_;
        if(kind==5) lederer(o,at,side,q);
        else if(kind==6) isardamm(o,at,side,q);
        else if(pos.z>0.) marc(o,at,side,q);
        else waldorf(o,at,side,q);
        return o;
    }
    if(kind==0){
        bool garden=lengthways && side.y>0.;
        if(at.x> -36.5 && at.x<31. && at.y> -27. && at.y<12. && !(garden && at.y< -20.) && !(at.x>1. && (side.x>0. || at.y<5.)) && !(at.x< -34. && side.x<0.)){
            // Gables and the flat bays between them, as the survey and the photo have them.
            bool west=side.x>.5;
            bool gable=west?at.y< -17. || at.y> -12. && at.y<1.9:at.x> -20. && at.x< -4.8 || at.x>1. && at.x<15.8;
            float art=!gable?-1.:west?(at.y> -24.3 && at.y< -17.9?2.:at.y> -11. && at.y< -5.6?1.:-1.):lengthways && at.x> -19.4 && at.x< -13.2?3.:lengthways && at.x> -10.6 && at.x< -5.4?0.:-1.;
            court(o,q,flank,gable,at.x>0.&&!lengthways?-1.:art);
        }
        else if(at.y< -70. && at.x< -45.) ribbon(o,q+vec2(0.,.75),3.62,3.,garden?2:0,flank);
        else if(garden && at.y< -20. && at.y> -27.) ribbon(o,q,3.5,2.,1,flank);
        // Bridges and stairs of glass between the wings.
        else if(at.x> -61. && at.x< -51.2 && at.y> -54. && at.y<16.5 && lengthways || !lengthways && at.y>25.6 && at.y<36.) ribbon(o,q,3.5,2.,3,flank);
        // The gable towards the street has no windows.
        else if(at.x>31. && at.y>36.) o.base=vec3(.84,.845,.84)*(.86+.14*relief(q/2.7,3).x);
        // Saw-tooth roofs seen from behind: concrete below slanting glass.
        else if(at.x> -46. && at.x<23. && at.y> -26. && at.y<20. && y>6.6){
            o.base=CONCRETE*(1.02+.12*relief(q/2.3,3).x)*(.86+.16*soft(vec2(w*3.1,y*.22)));
            if(!lengthways && y>7.7){float k=floor(w/1.3);glaze(o,vec2(w-k*1.3,y-7.7),vec2(1.3,9.),.07,vec3(.45,.47,.48),vec2(k,5.));}
        }
        else ribbon(o,q,3.52,3.,at.x< -83. || at.x< -51. && at.y>24. && at.y<62.5 && !(at.x> -61.2 && lengthways)?3:0,flank);
    }
    else if(kind==1) hall_(o,q,at.y< -88.);
    else if(kind==2){
        if(at.x>29.&&at.y<129.){
            // Its sports hall: blue glass between posts, a white band, dark slats below the wide roof.
            o.base=vec3(.74,.74,.72)*(.88+.12*relief(q/2.7,3).x)*(.86+.14*smoothstep(0.,fwidth(w)+.02,mod(w,2.4)));
            float k=floor(w/1.2);
            if(y<4.3 && y>.5 && (at.x>40. || y<2.6)){glaze(o,vec2(w-k*1.2,mod(y-.5,1.27)),vec2(1.2,1.27),.05,BLUE_FRAME*1.4,vec2(floor(w/7.2),1.));}
            if(mod(w,4.8)<.35) o.base=CONCRETE;
            if(y>6.7) o.base=vec3(.10,.105,.11)*(.6+.4*step(.3,fract(w*3.)));
        }
        else if(at.x> -11. && at.x<3. && at.y<140.){
            // Low wing with tall blue windows above white boards.
            o.base=vec3(.66,.655,.63)*(.86+.14*relief(q/2.4,3).x);
            float x=mod(w,2.3);
            if(y<3.6 && x>.16){
                if(y>1.) glaze(o,vec2(mod(x-.16,1.07),y-1.),vec2(1.07,2.6),.075,BLUE_FRAME*2.,vec2(floor(w/2.3),1.));
                else o.base=vec3(.78,.78,.76)*(abs(mod(x-.16,1.07)-.53)>.46||y<.12?.55:1.);
            }else if(y<3.6) o.base=BLUE_FRAME*1.6;
            if(y>5.2 && y<6.7){float k=floor(w/1.4);glaze(o,vec2(w-k*1.4,y-5.2),vec2(1.4,1.5),.07,BLUE_FRAME*1.6,vec2(k,4.));}
        }
        // Round stair towers of metal and glass at both ends.
        else if(at.x<-46.||at.x> -29.8 && at.x< -25.6 && at.y>156.) curtain(o,q,vec2(1.2,2.2),vec3(.50,.52,.53));
        else stifter(o,q,side,flank);
    }
    else if(at.x>52.6 && at.y>189.){
        // Pool.
        stripes(o,vec2(along_,y),y>5.42,at.x>111. && y>3.9 && y<5.42);
        bool corner=at.x>113. && abs(side.x)<.97;
        if(corner && y>.35 && y<3.75 && (side.y<-.5?at.x>113.6:at.y<205.)) curtain(o,vec2(along_,y+2.),vec2(1.7,5.8),vec3(.07,.075,.08));
        else if(side.y< -.9 && y>1.55 && y<2.95 && mod(at.x,14.)<5.6 && at.x>66. && at.x<112.) glaze(o,vec2(mod(at.x,2.8),y-1.55),vec2(2.8,1.4),.06,vec3(.06),vec2(1.));
        else if(side.y>.8 && at.x>72. && at.x<122. && y>.3 && y<5.1) curtain(o,q,vec2(2.4,4.8),vec3(.40,.42,.43));
        // Lit until ten: warm in the hall with the desk, cool above the water.
        if(o.glow!=vec3(0.)) o.glow=(corner?vec3(.95,.80,.55):vec3(.62,.80,.82))*(mode==1?.34:.10)*(.45+.55*smoothstep(0.,3.4,y));
    }
    else if(at.x>78. && at.y<112. && at.y>80.){
        // Heating plant: larch boards above raw concrete.
        float board=y*7.;
        bool tower_=at.x>91. && at.y<98.;
        o.base=y>3.3 || tower_?mix(vec3(.38,.225,.13),vec3(.56,.36,.21),noise(vec2(floor(board),floor(along_/3.1))))*(.6+.4*smoothstep(.05,.2,fract(board))):vec3(.58,.58,.56)*(.82+.18*relief(vec2(along_,y)/2.4,3).x);
    }
    else if(at.x>51.5 && at.y>140.){
        // Car park: bands of slate slabs with dark gaps, some of them yellow, and stairs behind glass.
        bool stairs=y>9.2 || lengthways==false && (at.x>100.?at.y>157.8 && at.y<166.:at.y>158.5 && at.y<165.3);
        if(stairs){curtain(o,q,vec2(1.9,2.75),vec3(.62,.63,.62));o.base=mix(o.base,vec3(.50,.54,.54),.5);}
        else{
            float level=mod(y+.25,2.85), band=floor(y/.71), run=floor(w/3.6);
            bool gap=level>1.55 && level<2.35;
            o.base=gap?vec3(.085,.09,.095):noise(vec2(run,band)+3.)>.93?vec3(.82,.52,.08):vec3(.41,.425,.44);
            if(!gap) o.base*=.7+.3*smoothstep(.03,.08,mod(y,.71));
            if(gap && mode!=0) o.glow=vec3(.9,.9,.8)*(.03+.09*noise(vec2(floor(w/2.4),floor(y/2.85))));
        }
    }
    // The shed with the bins, of grey slats.
    else if(at.x>52. && at.y>40.) o.base=vec3(.37,.385,.40)*(.66+.34*smoothstep(.06,.2,fract(y*5.)));
    else if(at.y> -36. && at.y< -16.){
        // Class rooms in containers: corrugated grey sheets, white windows, two storeys.
        o.base=vec3(.45,.46,.47)*(.72+.28*smoothstep(-.5,.5,sin(y*33.)));
        float x=mod(w,4.6), level=mod(y,3.9);
        if(x>1. && x<3.5 && level>1.15 && level<2.9) glaze(o,vec2(mod(x-1.,1.25),level-1.15),vec2(1.25,1.75),.08,vec3(.80),vec2(floor(w/4.6),floor(y/3.9)));
    }
    else{
        // Canteen: dark red boards with groups of white windows.
        o.base=vec3(.36,.145,.14)*(.70+.30*smoothstep(.02,.12,fract(w*3.6)))*(.88+.14*relief(q/2.7,3).x);
        float x=mod(w-1.,5.4);
        if(x>.55 && x<4.75 && y>1.7 && y<4.7) glaze(o,vec2(mod(x-.55,1.05),y-1.7),vec2(1.05,3.),.08,vec3(.78),vec2(floor(w/5.4),1.));
        if(y>6.4) o.base=vec3(.42,.43,.44);
    }
    return o;
}
// A wall of a school as seen from v, with the mean of four samples from far away.
Wall campus_wall(int kind,float y,vec3 n,vec3 v){
    vec4 frame=frame_of(kind);
    vec2 east=frame.zw, across=vec2(-east.y,east.x), from=pos.xz-frame.xy, at=vec2(dot(from,east),dot(from,across)), side=vec2(dot(n.xz,east),dot(n.xz,across));
    vec2 way=abs(side.y)>.97?east:abs(side.x)>.97?across:vec2(-n.z,n.x);
    // Inside the wall, so that a corner never belongs to the wrong side.
    at-=side*.05;
    vec2 flank=vec2(dot(v.xz,way),v.y)/max(dot(v,n),.16);
    float run=dot(from,way);
    Wall w=school(kind,at,y,side,flank,run);
    float wide=max(length(fwidth(at)),fwidth(y));
    if(wide>.10) for(int k=0;k<3;k++){
        vec2 to=vec2(k==1?0.:.5,k==0?0.:.5)*vec2(length(vec2(dFdx(run),dFdy(run))),fwidth(y));
        Wall more=school(kind,at+vec2(dot(way,east),dot(way,across))*to.x,y+to.y,side,flank,run+to.x);
        float part=1./float(k+2);
        w.base=mix(w.base,more.base,part);w.glow=mix(w.glow,more.glow,part);w.gloss=mix(w.gloss,more.gloss,part);w.hollow=mix(w.hollow,more.hollow,part);
    }
    return w;
}
// ---- Landmarks ----
// Which coat a wall has, in the order of "coats" in names.json, or -1. They fill the gaps that the numbers of the schools and halls leave, see COATS in
// survey/facades.py.
int coat_of(float seed){int k=int(floor(seed*1024.));return k>=1004&&k<=1007?k-1004:k>=1010&&k<=1013?k-1006:k==1009?8:-1;}
// ---- Sudetenstrasse between Richard-Wagner-Strasse and Mozartweg ----
// Where a house stands along the street tells its colour. Windows towards the street are parts of geretsried-sudetenstrasse.json, except those of the care home.
// The other sides were not seen, they get plain windows.
struct Shell {vec3 tone,foot;float edge,floors;vec2 span;};
Shell shell_of(vec2 at){
    vec3 white=vec3(.87,.87,.855), cream=vec3(.87,.82,.68);
    if(at.y>44.){
        if(at.x<-370.) return Shell(white,cream,4.,2.,vec2(-408.3,-385.3));
        if(at.x<-350.7) return Shell(white,white,0.,2.,vec2(-361.8,-350.7));
        if(at.x<-337.) return Shell(cream,cream,0.,2.,vec2(-350.7,-339.8));
        if(at.x<-298.) return Shell(white,white,0.,4.,vec2(-334.5,-302.));
        if(at.x<-223.) return Shell(vec3(.83,.83,.81),vec3(.80,.80,.78),0.,at.x<-241.2?2.:1.,vec2(-269.6,-241.));
        if(at.x<-187.3) return Shell(vec3(.665,.68,.695),vec3(.76,.765,.76),3.75,3.,vec2(-222.5,-187.2));
        if(at.x<-161.6) return Shell(vec3(.74,.385,.24),vec3(.60,.61,.62),2.95,4.,vec2(-187.2,-161.5));
        if(at.x<-67.3) return Shell(vec3(.90,.90,.89),vec3(.90,.90,.89),0.,4.,at.x<-96.?vec2(-161.5,-96.):vec2(-96.,-67.4));
        if(at.x<-62.4) return Shell(vec3(.88,.65,.51),vec3(.86,.77,.57),3.,3.,vec2(-67.4,-47.2));
        return Shell(vec3(.85,.76,.57),vec3(.74,.48,.36),3.,3.,vec2(-67.4,-47.2));
    }
    if(at.x<-393. && at.y<-13.4) return Shell(vec3(.88,.77,.49),vec3(.88,.77,.49),0.,3.,vec2(-13.4,-60.));
    if(at.x>-413. && at.x<-393.) return Shell(vec3(.88,.79,.56),vec3(.80,.79,.76),3.6,3.,vec2(-413.,-396.4));
    if(at.x<-393.) return Shell(vec3(.72,.73,.75),vec3(.55,.55,.55),3.4,3.,vec2(-13.4,6.5));
    if(at.x<-301.05) return Shell(white,vec3(.86,.49,.26),3.4,3.,vec2(-311.1,-301.));
    if(at.x<-290.9) return Shell(vec3(.85,.79,.62),vec3(.50,.49,.47),3.4,3.,vec2(-301.,-290.9));
    if(at.x<-270.8) return Shell(vec3(.71,.67,.53),vec3(.52,.46,.38),3.4,3.,vec2(-290.8,-270.8));
    if(at.x<-258.95) return Shell(white,white,0.,4.,vec2(-270.7,-259.));
    if(at.x<-236.) return Shell(vec3(.90,.87,.765),vec3(.80,.79,.76),3.3,3.,vec2(-258.9,-236.1));
    if(at.x<-155.) return Shell(white,white,0.,at.x>-186.7?2.:1.,vec2(-186.6,-160.2));
    return Shell(white,vec3(.63,.61,.565),at.y>7.?3.9:0.,4.,vec2(-151.3,-96.3));
}
// ---- Sudetenstrasse between Breslauer Weg and Jeschkenstrasse ----
// look 0: plaster, 1: upright sheets, 2: slabs of concrete, 3: brown bricks, 4: smooth panels, 5: upright boards above the edge. floors counts rows of plain windows
// with frames of the third colour, which the sides get that nobody has seen. A wall with parts of its own towards the street has none there.
struct Yard {vec3 tone,foot,frame;float edge;int look;float floors;};
Yard yard_of(vec2 at){
    vec3 white=vec3(.875,.875,.86), dark=vec3(.17,.15,.14), pale=vec3(.84);
    if(at.y<37.){
        if(at.x<190.) return Yard(at.x>143.1 && at.x<148.2 && at.y>20. || at.x<137. && at.y<14.?vec3(.88,.845,.72):vec3(.88,.875,.83),white,pale,0.,0,4.);
        if(at.x<245.) return Yard(vec3(.89,.89,.88),white,vec3(.24,.13,.10),0.,0,3.);
        if(at.x<312.) return Yard(white,white,dark,0.,0,0.);
        if(at.x<355.) return Yard(vec3(.89,.885,.87),white,dark,0.,0,3.);
        if(at.x<405.) return Yard(vec3(.895,.895,.89),white,dark,0.,0,0.);
        if(at.x<444. && at.y>8.) return Yard(vec3(.80,.79,.75),white,pale,0.,0,0.);
        if(at.x<474. && at.y>-9.) return Yard(vec3(.885,.885,.88),vec3(.66,.71,.76),vec3(.10,.14,.34),3.6,0,0.);
        if(at.x<560.) return Yard(vec3(.88,.875,.86),white,pale,0.,0,at.x>520.?1.:0.);
        if(at.x<600.) return Yard(vec3(.80,.79,.76),white,dark,0.,0,1.);
        if(at.x<655.) return Yard(vec3(.86,.85,.80),white,pale,0.,0,0.);
        if(at.x<690.) {if(at.y>14.9) return Yard(vec3(.89,.89,.88),white,pale,0.,0,0.);return Yard(vec3(.74,.755,.76),white,pale,0.,1,0.);}
        if(at.x<750.) return Yard(vec3(.88,.88,.87),white,pale,0.,4,0.);
        if(at.x<817.) return Yard(vec3(.885,.88,.86),white,pale,0.,0,1.);
        if(at.x<850.) return Yard(at.x>838.?vec3(.70,.68,.62):vec3(.89,.885,.87),white,pale,0.,0,0.);
        if(at.x<900.) {if(at.x>885.7) return Yard(vec3(.89,.88,.87),white,vec3(.55,.10,.08),0.,0,0.);return Yard(at.x<867. && at.y>18.?vec3(.60,.65,.67):vec3(.88,.88,.88),vec3(.89,.89,.885),pale,3.2,0,0.);}
        if(at.x<1034.) return Yard(vec3(.83,.83,.80),white,vec3(.30,.33,.32),0.,4,0.);
        return Yard(vec3(.86,.85,.80),white,pale,0.,0,0.);
    }
    if(at.x<172.){
        // The flats at Altvaterstrasse: blocks in white, pale yellow and a blue like lilac, side by side.
        vec3 yellow=vec3(.88,.81,.63), blue=vec3(.62,.68,.78);
        if(at.y<77. && at.x>142.) return Yard(at.x>156.2?vec3(.87,.855,.795):at.x>147.2?yellow:white,white,dark,0.,0,at.x>156.2?3.:at.x>147.2?6.:5.);
        return Yard(at.x>134.?(at.y<77.?yellow:white):at.x>127.6?blue:white,white,dark,0.,0,7.);
    }
    if(at.x<215.) {if(at.y-68.4>1.19*(at.x-202.8)+.4 && at.y>68.) return Yard(vec3(.62,.36,.17),white,dark,3.6,5,2.);return Yard(vec3(.865,.86,.84),white,dark,0.,0,2.);}
    if(at.x<298. && at.y<70.) return Yard(vec3(.52,.075,.065),white,dark,0.,0,0.);
    if(at.x<298.) return Yard(vec3(.82,.79,.68),white,pale,0.,0,2.);
    if(at.x<350.) return Yard(vec3(.80,.81,.81),white,dark,0.,0,0.);
    if(at.x<376.) return Yard(vec3(.87,.865,.85),white,dark,0.,0,1.);
    if(at.x<488. && at.y<81.) return Yard(vec3(.52,.505,.475),white,pale,0.,2,0.);
    if(at.x<620.) return Yard(at.x<500.?vec3(.83,.83,.82):vec3(.70,.715,.725),vec3(.86),pale,at.x<500.?4.4:0.,1,0.);
    if(at.x<660.) return Yard(vec3(.33,.315,.30),vec3(.87,.87,.86),dark,4.1,5,0.);
    if(at.x<710.) return Yard(at.y<53.5?vec3(.27,.28,.31):vec3(.88,.88,.87),vec3(.88,.88,.87),pale,6.7,0,0.);
    if(at.x<774.) return Yard(vec3(.87,.87,.855),white,pale,0.,4,0.);
    if(at.x<803.) return Yard(vec3(.24,.185,.17),vec3(.74,.735,.71),dark,6.9,5,0.);
    if(at.x<839.) return Yard(vec3(.88,.88,.86),white,dark,0.,0,2.);
    if(at.x<856. || at.x<869.4 && at.y<62.) return Yard(vec3(.16,.10,.075),vec3(.87,.865,.85),dark,at.y<62.7?3.:0.,5,0.);
    if(at.x<905.) return Yard(vec3(.88,.875,.86),white,dark,0.,0,0.);
    if(at.x<925.) return Yard(vec3(.68,.64,.53),white,dark,0.,0,0.);
    if(at.x<958.) return Yard(vec3(.87,.865,.84),white,dark,0.,0,0.);
    if(at.x<1012.) return Yard(vec3(.67,.69,.725),white,pale,0.,4,at.y>50.?2.:0.);
    if(at.x<1040.) return Yard(vec3(.89,.885,.87),white,pale,0.,0,0.);
    if(at.x<1110.) return Yard(vec3(.87,.86,.83),white,vec3(.27,.17,.12),0.,0,3.);
    if(at.x<1140.) return Yard(vec3(.87,.87,.86),white,dark,0.,0,0.);
    if(at.x<1176.2) return Yard(vec3(.83,.84,.845),vec3(.885,.885,.88),dark,4.7,1,0.);
    if(at.x<1210.) return Yard(vec3(.53,.44,.355),white,dark,0.,3,0.);
    return Yard(at.y>62.?vec3(.86):vec3(.36,.365,.39),at.y>62.?vec3(.86):vec3(.88,.88,.87),dark,5.9,0,0.);
}
void yard_wall(inout Wall o,vec2 q,vec2 at,vec2 side){
    Yard s=yard_of(at);
    bool north=at.y<37., front=north?side.y>.7:side.y<-.7, across=abs(side.x)>.7;
    float run=across?at.y:at.x, y=q.y;
    bool upper=y>=s.edge;
    vec3 tone=upper?s.tone:s.foot;
    coat(o,q,tone);
    if(!upper) {}
    else if(s.look==1){o.base=tone*boards(q.x,4.);o.gloss=.3;o.f0=.08;}
    else if(s.look==4) slabbed(o,q,vec2(6.2,1.36),tone);
    else if(s.look==5) o.base=tone*boards(q.x,6.)*(.86+.2*relief(q/1.7,1).x);
    else if(s.look==3){
        // Bricks in courses of eight centimetres, darker and lighter ones.
        vec2 b=vec2(q.x/.25,y/.083);
        b.x+=.5*mod(floor(b.y),2.);
        float fine=1.-smoothstep(.2,.7,fwidth(b.y));
        vec2 rim=min(fract(b),1.-fract(b))*vec2(.25,.083);
        o.base=tone*mix(1.,(.72+.55*noise(floor(b)+4.))*(.62+.38*smoothstep(.004,.012,min(rim.x,rim.y))),fine);
        if(abs(mod(y,3.35)-.1)<.05) o.base*=.6;
    }
    else if(s.look==2){
        if(at.x<443.55){
            // Washed concrete with a smooth band on top and a row of tall panes below it.
            vec2 joint=vec2(mod(run-.4,5.75),0.);
            bool top=y>8.65;
            o.base=(top?vec3(.72,.73,.72):vec3(.62,.60,.56)*(.84+.32*noise(floor(q*42.))*(1.-smoothstep(.2,.7,fwidth(q.y*42.)))))*(.88+.14*relief(q/2.4,3).x);
            if(joint.x<.05 || abs(y-8.65)<.03 || abs(y-6.8)<.02) o.base*=.6;
            float level=y-.6;
            if(level>0. && level<4.4) glaze(o,vec2(mod(run,.8),mod(level,2.2)),vec2(.8,2.2),.05,vec3(.66,.67,.66),vec2(floor(run/.8),floor(level/2.2)));
        }else{
            // Concrete with stains between broad pilasters, and long rows of ribbed glass in which single windows open.
            float k=run-450.4, bay=floor(k/11.9), x=k-bay*11.9;
            o.base=vec3(.70,.685,.64)*(.80+.26*relief(q/3.1,3).x)*(.82+.2*soft(vec2(q.x*1.6,y*.3)));
            if(x>9.9 && (x<10.05 || abs(x-10.9)<.05 || x>11.8)) o.base*=.84;
            if(!across && x>.2 && x<9.8 && y>5. && y<6.2){
                float part=mod(x-.2,4.8);
                if(part>1.9 && part<2.9) glaze(o,vec2(part-1.9,y-5.),vec2(1.,1.2),.09,vec3(.82),vec2(bay,floor(x/4.8)));
                else {o.base=vec3(.29,.335,.375)*(.8+.3*smoothstep(-.5,.5,sin(q.x*21.)))*(.8+.3*soft(q*vec2(.8,.3)));o.gloss=.5;o.f0=.08;}
            }
        }
    }
    // Number 49: slabs and a row of dark panes high up on its sides as well.
    if(at.x>262. && at.x<312. && north && !front && y>7.9 && y<10.2){float x=mod(run,4.7);if(x>.5) glaze(o,vec2(mod(x-.5,1.4),y-7.9),vec2(1.4,2.3),.07,s.frame,vec2(floor(run/4.7),2.));}
    // Number 51: red sheets below the windows.
    if(at.x>316. && at.x<355. && north && (y>2.95 && y<3.9 || y>6. && y<6.9)) o.base=vec3(.47,.15,.095)*boards(q.x,5.);
    // Number 53: three storeys of green glass behind the entrance.
    if(at.x>360. && at.x<397. && north && front && at.y<30.3 && y<6.95){
        vec2 cell=vec2(floor(q.x/1.25),floor(y/1.4));
        glaze(o,vec2(mod(q.x,1.25),mod(y,1.4)),vec2(1.25,1.4),.045,vec3(.17,.24,.24),cell);
        if(o.gloss>.9) o.base=mix(o.base*vec3(.62,.98,.92),vec3(.24,.36,.36),.35*noise(cell+1.))+vec3(.02,.05,.045)*soft(q*.6);
        return;
    }
    // Club Vital: the red band around the lower part.
    if(at.x>855. && at.x<885.75 && north && at.y>14. && y>4.3 && y<5.25) o.base=vec3(.66,.06,.07);
    // A blue stripe on the wash of the petrol station.
    if(at.x>735.8 && at.x<748. && north && at.y>-2. && y>3.75) o.base=y>4.05?vec3(.04,.20,.52):vec3(.36,.62,.10);
    // Teppich-Welt: two balloons with coloured stripes, cut off by the corners of the house.
    if(at.x>869. && at.x<889. && !north && front && y>2.){
        bool east=at.x>880.;
        vec2 b=vec2(at.x-(east?887.9:870.1),y-5.9);
        float r=length(b*vec2(1.,.86));
        if(r<1.85 && (east || b.x<1.6)){
            float stripe=floor((atan(b.x/max(.35,sqrt(max(0.,3.4-b.y*b.y*.74))))+1.6)*2.8), row=floor((b.y+2.2)/1.05), pick=mod(stripe+row*2.,4.);
            o.base=east?(pick<1.?vec3(.62,.12,.09):pick<2.?vec3(.80,.60,.26):pick<3.?vec3(.72,.30,.12):vec3(.76,.68,.42)):(pick<1.?vec3(.10,.17,.40):pick<2.?vec3(.13,.42,.33):pick<3.?vec3(.72,.50,.16):vec3(.10,.30,.44));
            if(r>1.8) o.base=vec3(.20);
        }
        if(abs(y-3.9)<.02) o.base*=.8;
    }
    if(front && !(at.x>560. && at.x<600.) || s.floors<.5) return;
    float storey=s.floors>5.5?2.75:3.05, column=floor(q.x/3.3), x=q.x-column*3.3-.95, level=floor(y/storey), h=y-level*storey-.95;
    if(level<s.floors && x>0. && x<1.4 && h>0. && h<1.35){
        glaze(o,vec2(mod(x,.7),h),vec2(.7,1.35),.07,s.frame,vec2(column,level));
        if(mode!=0) o.glow=room(vec2(column+3.,level*3.))*.8;
    }
}
vec2 faced;
void street_wall(inout Wall o,vec2 q){
    float y=q.y;
    vec2 east=vec2(.8583,.5131), from=pos.xz-vec2(1689.2,1864.6), at=vec2(dot(from,east),dot(from,vec2(-east.y,east.x))), side=vec2(dot(faced,east),dot(faced,vec2(-east.y,east.x)));
    at-=side*.06;
    if(at.x>100.){yard_wall(o,q,at,side);return;}
    bool across=abs(side.x)>.7;
    float run=across?at.y:at.x;
    if(at.x>-376. && at.x<-319. && at.y<12.){
        // The care home: five storeys in cream and ochre, narrow white windows in dark frames.
        float k=run-(across?-39.4:-371.7), column=floor(k/2.95), x=k-column*2.95, level=floor((y-1.)/3.4), h=y-1.-level*3.4, stripe=mod(column,9.);
        coat(o,vec2(run,y),(stripe>.5 && stripe<2.5) || (stripe>3.5 && stripe<5.5)?vec3(.90,.75,.52):vec3(.90,.865,.77));
        if(y<.9) o.base=vec3(.56,.56,.53);
        else if(level>=0. && level<4. && x>.95 && x<2.15 && h>1.25 && h<3.05){
            if(x<1.05 || x>2.05 || h<1.35 || h>2.92) o.base=vec3(.19,.16,.14);
            else {glaze(o,vec2(mod(x-1.05,.5),h-1.35),vec2(.5,1.57),.06,vec3(.84),vec2(column,level));if(noise(vec2(column+3.,level*7.))>.84 && h>2.1) o.base=vec3(.50,.25,.17);if(mode!=0) o.glow=room(vec2(column,level*3.))*.8;}
        }
        return;
    }
    Shell s=shell_of(at);
    bool west=at.x<-393. && at.y<44., front=west?at.y>-13.4 && (side.x<-.7 || side.y>.7):at.y>44.?side.y<-.7:side.y>.7;
    coat(o,vec2(run,y),y<s.edge?s.foot:s.tone);
    // Slabs of concrete below the flat roof of the department store.
    if(at.x>-151.4 && at.y<44. && at.y>7. && y<3.9) slabbed(o,vec2(run,y),vec2(2.4,5.),vec3(.63,.61,.565));
    if(front || across && !west || s.floors<1.5) return;
    float wide=abs(s.span.y-s.span.x), count=max(1.,floor(wide/3.3+.5)), pitch=wide/count, k=run-min(s.span.x,s.span.y), column=floor(k/pitch), x=k-column*pitch-(pitch-1.3)*.5, level=floor(y/2.8), h=y-level*2.8-.95;
    if(level<s.floors && column>=0. && column<count && x>0. && x<1.3 && h>0. && h<1.35){
        glaze(o,vec2(mod(x,.65),h),vec2(.65,1.35),.07,vec3(.84,.84,.82),vec2(column+s.span.x,level));
        if(mode!=0) o.glow=room(vec2(column+s.span.x,level*3.))*.8;
    }
}
// q runs along the wall and up. Windows and doors are built by engine/landmarks.blood, only the flats at Banater Straße have theirs here.
Wall coated(int kind,vec2 q){
    Wall o=Wall(vec3(.8),vec3(0.),0.,.04,1.);
    if(kind==0) coat(o,q,vec3(.865,.845,.765));
    else if(kind==1){
        // Shingles of larch, grey from the weather, in courses of 14 cm.
        float course=q.y/.14, row=floor(course), wide=(q.x+.37*mod(row*7.,5.))/.115, fine=1.-smoothstep(.2,.7,fwidth(course));
        float pick=noise(vec2(floor(wide),row));
        o.base=mix(vec3(.37,.31,.255),vec3(.60,.545,.48),pick*.65+.35*soft(q*vec2(.5,.35)))*mix(.86,(.55+.45*smoothstep(.0,.25,fract(course)))*(.75+.25*smoothstep(.03,.12,fract(wide))),fine);
        // Below the eaves the wood is still red.
        o.base=mix(o.base,vec3(.44,.25,.165)*(.7+.4*pick),.5*smoothstep(.5,.95,soft(vec2(q.x*.7,q.y*.2)+3.)));
    }
    else if(kind==2){
        o.base=CONCRETE*(.98+.14*relief(q/2.3,3).x)*(.84+.18*soft(vec2(q.x*2.7,q.y*.22)));
        // Boards of the formwork.
        o.base*=mix(.90+.10*smoothstep(.0,.08,fract(q.y/.62)),.97,smoothstep(.1,.5,fwidth(q.y/.62)));
    }
    else if(kind==3){float b=q.y*6.5;o.base=mix(vec3(.17,.115,.085),vec3(.33,.225,.155),noise(vec2(floor(b),floor(q.x/3.6))))*mix(.60+.4*smoothstep(.05,.22,fract(b)),.93,smoothstep(.2,.7,fwidth(b)));}
    else if(kind==4){o.base=vec3(.64,.66,.67)*boards(q.x,4.);o.gloss=.3;o.f0=.1;}
    else if(kind==5) slabbed(o,q,vec2(2.6,1.35),vec3(.365,.37,.37));
    else if(kind==6){
        float level=floor((q.y-.1)/2.95), y=q.y-.1-level*2.95, bay=floor(q.x/3.3), x=q.x-bay*3.3, pick=noise(vec2(bay*3.,level*5.+2.));
        coat(o,q+vec2(0.,1.),vec3(.885,.875,.84));
        // The lowest storey stands on a grey plinth.
        if(q.y<.55) o.base=vec3(.47,.47,.455)*(.85+.15*relief(q/2.7,3).x);
        float left=pick<.5?.5:1.15;
        if(level>=0. && y>.55 && y<2.55 && x>left && x<left+1.5){
            glaze(o,vec2(mod(x-left,.75),y-.55),vec2(.75,2.),.05,vec3(.21,.19,.17),vec2(bay,level));
            if(mode!=0) o.glow=room(vec2(bay,level*3.))*.8;
            o.hollow=.75+.25*smoothstep(0.,.25,2.55-y);
        }
        // A panel of the same brown beside every window.
        else if(level>=0. && y>.55 && y<2.55 && (pick<.5?x>=left+1.5 && x<left+2.:x>left-.5 && x<=left)) o.base=vec3(.42,.345,.28)*(.8+.2*smoothstep(-.4,.4,sin(q.x*42.)));
    }
    else if(kind==8) street_wall(o,q);
    else coat(o,q,vec3(.80,.80,.775));
    return o;
}
// Seen from far away it is the mean of four samples.
Wall coated_wall(int kind,vec2 q){
    Wall w=coated(kind,q);
    vec2 right=dFdx(q), upward=dFdy(q);
    if(max(length(right),length(upward))>.12) for(int k=0;k<3;k++){
        Wall more=coated(kind,q+right*(k==1?0.:.5)+upward*(k==0?0.:.5));
        float part=1./float(k+2);
        w.base=mix(w.base,more.base,part);w.glow=mix(w.glow,more.glow,part);w.gloss=mix(w.gloss,more.gloss,part);w.hollow=mix(w.hollow,more.hollow,part);
    }
    return w;
}
// The photo of the Loisach-Isar canal south of Gelting, where it was full.
const vec3 DEEP=vec3(.25,.295,.23);
void main(){
    dissolve(length(eye-raised(pos)),-1.,shown);
    int id=int(material);
    // Ground and houses already end exactly at the border of the tile. Cutting them again would leave
    // a dark line there, because a pixel can lie a little outside the triangle it belongs to.
    if(opened(id)) discard;
    bool fitted=id==MAT_GROUND || id==MAT_BUILDING || id==MAT_SECTION || id==MAT_EDGE;
    if(!fitted && max(abs(pos.x-tile.x),abs(pos.z-tile.y))>TILE*.5+.005) discard;
    // These have holes that only the full shader knows.
    if(prepass && (id==MAT_CLEAR || id==MAT_PERFORATED || id>=MAT_LENS_OFF && id<=MAT_PATH_GRAVEL || id>=MAT_FENCE && id<=MAT_CHIMNEY || id==MAT_NET || id>=MAT_RODS && id<=MAT_NETTING)) discard;
    // Traffic signs: 5 x 4 atlas, cut to their outline in both passes.
    vec4 plate=vec4(1.);
    // Signs on paths continue the atlas after the road signs.
    if((id>=MAT_SIGN && id<MAT_SIGN_END) || id==MAT_PATH_SIGN || id==MAT_BICYCLE_MARK){
        float cell=float(id<MAT_SIGN_END?id-MAT_SIGN:id-MAT_PATH_SIGN+MAT_SIGN_END-MAT_SIGN);
        vec2 uv=clamp(panel,.008,.992);
        plate=texture(verkehr,vec2(mod(cell,5.)+uv.x,floor(cell/5.)+1.-uv.y)/5.);
        if(plate.a<.5) discard;
    }
    if(id>=MAT_SHOP_SIGN && id<MAT_SHOP_SIGN_END){
        float cell=float(id-MAT_SHOP_SIGN);
        vec2 uv=clamp(panel,.01,.99);
        plate=texture(laeden,vec2(mod(cell,4.)+uv.x,floor(cell/4.)+1.-uv.y)/vec2(4.,float(textureSize(laeden,0).y)/96.));
        // Single letters on a wall have nothing between them.
        if(plate.a<.5) discard;
    }
    if(shadowPass){color=vec4(0.);return;}
    vec3 toRight=dFdx(pos), toTop=dFdy(pos), n=normalize(cross(toRight,toTop));
    vec2 climb=vec2(dFdx(lift),dFdy(lift));
    vec3 v=viewer(pos);
    // Derivative normals can face either way: turn them to the viewer.
    if(dot(n,v)<0.) n=-n;
    float gloss=0., f0=.04, hollow=1.;
    float near=1.-smoothstep(.03,.12,length(fwidth(pos)));
    if(along!=vec2(0.)){
        vec3 square=vec3(along.y,0.,-along.x);
        n=square*(dot(square,n)<0.?-1.:1.);
    }
    float seed=fract(material);
    bool dusk=mode==1, night=mode==2;
    vec3 base=vec3(.52,.63,.36);
    vec3 glow=vec3(0.);
    vec2 mapUV=(pos.xz-tile)/TILE+.5;
    // The photo already contains sunlight: scale it back to a surface colour.
    vec3 aerial=texture(ortho,mapUV).rgb*.80;
    // Lift the bluish shadows that the photo already contains. The scene casts its own.
    float dim=smoothstep(.02,-.03,aerial.r-aerial.b)*smoothstep(.34,.20,dot(aerial,vec3(.34,.55,.11)));
    aerial=mix(aerial,aerial*vec3(2.1,1.85,1.65)+vec3(.09,.085,.065),dim);
    float grain=noise(floor(pos.xz*12.));
    bool hall=seed>.99;
    // Schools share seven numbers above the houses, see SCHOOLS in survey/facades.py.
    int school_=int(floor(seed*1024.))-984;
    if(school_>7 || school_==4) school_=-1;
    vec2 front=pos.xz-vec2(18.6,10.3);
    float side=dot(front,vec2(.857,.515));
    float u=dot(front,vec2(.515,-.857));
    if(id==MAT_GROUND || id==MAT_ROAD || id==MAT_DRIVE){
        base=mix(aerial,vec3(.62,.64,.53),.14);
        if(id==MAT_ROAD) base=mix(base,vec3(.335,.34,.35),.70);
        if(id==MAT_DRIVE) base=mix(base,vec3(.50,.495,.48),.55);
        vec2 st=pos.xz-vec2(81.,-48.);
        vec2 square=vec2(dot(st,vec2(-.64,.768)),dot(st,vec2(.768,.64)));
        if(u> -14. && u<25. && side> -2. && side<18.){
            vec2 tile=vec2(u,side)*vec2(1.65,2.4);
            tile.x+=.5*mod(floor(tile.y),2.);
            vec2 joint=smoothstep(vec2(0.),fwidth(tile)+.014,fract(tile));
            base=vec3(.62,.60,.565)*(.87+.09*joint.x*joint.y+.067*noise(floor(tile)));
            if(side>12.2) base*=.87;
            if(abs(side-12.2)<.15) base*=.67;
            if(abs(side-10.2)<.22) base*=.82+.14*cos(side*155.);
            float cover=length(vec2(mod(u+7.,12.)-6.,side-11.2));
            if(cover<.36) base*=cover>.3?.41:.85;
        }
        vec2 new=pos.xz-vec2(138.5,-114.7);
        vec2 street=vec2(dot(new,vec2(.79,.613)),dot(new,vec2(.613,-.79)));
        bool centre=(street.x> -84. && street.x<62. && street.y> -10. && street.y<18.)
            || (square.x> -96. && square.x<66. && abs(square.y)<13.) || (u> -14. && u<25. && side> -2. && side<18.)
            || (abs(dot(pos.xz-vec2(43.,-64.),vec2(.86,.5)))<23. && abs(dot(pos.xz-vec2(43.,-64.),vec2(-.5,.86)))<11.)
            || (dot(pos.xz-vec2(93.2,17.6),vec2(.795,.607))<0. && dot(pos.xz-vec2(93.2,17.6),vec2(-.607,.795))<6.2 && dot(pos.xz-vec2(93.2,17.6),vec2(-.607,.795))> -9. && pos.x>30.)
            || (pos.x>8. && pos.x<62. && dot(pos.xz-vec2(42.,20.),vec2(.891,.454))<15. && dot(pos.xz-vec2(42.,20.),vec2(.891,.454))> -14. && dot(pos.xz-vec2(42.,20.),vec2(-.454,.891))<17. && dot(pos.xz-vec2(42.,20.),vec2(-.454,.891))> -40.)
            || (abs(dot(pos.xz-vec2(27.,-23.),vec2(.5,-.87)))<6. && abs(dot(pos.xz-vec2(27.,-23.),vec2(.87,.5)))<15.);
        if(centre){
            // Exposed aggregate: pale cement with small dark and warm stones, cast in long fields.
            float detail=1.-smoothstep(.010,.045,length(fwidth(pos)));
            vec2 grit=pos.xz*26.;
            float stone=noise(floor(grit)), chip=smoothstep(.42,.20,length(fract(grit)-.5+.3*(vec2(stone,noise(floor(grit)+7.))-.5)));
            base=vec3(.665,.640,.590)*(.93+.10*soft(pos.xz*.7)+.05*soft(pos.xz*4.));
            base=mix(base,stone<.35?vec3(.30,.29,.28):stone<.5?vec3(.52,.40,.30):vec3(.80,.78,.73),chip*.62*detail);
            vec2 field=(abs(street.y)<18.&&street.x> -84.&&pos.z< -90.?street:square)/vec2(6.,4.);
            vec2 cut=min(fract(field),1.-fract(field))*vec2(6.,4.);
            base*=1.-.22*(1.-smoothstep(.012,.012+fwidth(pos.x)*1.5,min(cut.x,cut.y)));
            // Chewing gum, tyre marks and damp patches.
            base*=1.-.10*smoothstep(.62,.80,soft(pos.xz*.33+4.));
            if(id==MAT_ROAD) base=concrete(pos.xz);
            aerial=base;
        }
        // The distant version of a tile has no ground map.
        float close=centre || shrunk.x>2.5?0.:1.-smoothstep(.22,.85,length(fwidth(pos)));
        if(close<1.){
            base+=.045*(grain-.5);
            // Official 20 cm imagery gives the colour, scanned turf and tarmac the relief.
            // Borders in the photo are soft: break them up and draw them crisp.
            vec2 frayed=mapUV+(vec2(soft(pos.xz*2.7),soft(pos.zx*2.7+9.))-.5)*.0012;
            vec3 calm=textureLod(ortho,frayed,max(0.,1.5-shrunk.x)).rgb*.80;
            calm=mix(calm,calm*vec3(2.1,1.85,1.65)+vec3(.09,.085,.065),dim);
            float green=(calm.g-max(calm.r,calm.b))*16.+.12+.35*(soft(pos.xz*9.)-.5);
            float grass=centre?0.:smoothstep(.30,.52,green)*float(id!=MAT_ROAD);
            // Colour from the wider surroundings, detail from the scans.
            vec3 wide=textureLod(ortho,mapUV,3.-shrunk.x).rgb*.80;
            base=mix(base,wide,id==MAT_ROAD||centre?0.:.55*near);
            if(id!=MAT_ROAD && !centre && grass<.5) base=mix(base,vec3(dot(base,vec3(.33)))*vec3(1.03,1.,.95),.55);
            vec3 turf=relief(pos.xz/2.3,1)*.6+relief(pos.zx/6.1+.3,1)*.4;
            vec3 tar=relief(pos.xz/1.9,0);
            vec3 worn=relief(pos.zx/7.3,4);
            if(centre) base*=.80+.22*worn.x;
            else base*=mix(tar.x*mix(1.,worn.x,.5),.30+.75*turf.x,grass);
            base=mix(base,vec3(dot(base,vec3(.34,.55,.11)))*vec3(.93,1.10,.66),grass*.62);
            vec2 slope=mix(tar.yz*.35,turf.yz*.95,grass);
            n=normalize(vec3(slope.x,1.,-slope.y));
            if(id==MAT_GROUND) base=mix(base,base*vec3(.93,.94,.95),1.-grass);
        }
        if(close>0.){
            vec3 m, nearby=underfoot(pos.xz,mapUV,id,near,m);
            base=mix(base,nearby,close);
            n=normalize(mix(n,m,close));
        }
        // Gusts run over whatever is green, like grass.vert close up.
        float green=smoothstep(.0,.05,base.g-max(base.r,base.b));
        if(id==MAT_GROUND && green>0.) base*=mix(1.,sheen(wind(pos.xz,air)),green);
    }else if(id==MAT_BUILDING){
        if(along==vec2(0.)){
            float pitch=sqrt(max(0.,1.-n.y*n.y));
            float tiles=1.;
            base=aerial;
            if(pitch>.12){
                // Tile courses run along the eaves; the photo supplies the real colour.
                vec2 fall=normalize(n.xz+1e-5);
                vec2 course=vec2(dot(pos.xz,vec2(-fall.y,fall.x)),dot(pos.xz,fall)/max(n.y,.3));
                vec3 tile=relief(course/vec2(3.4,-3.4),2);
                tiles=.42+.62*tile.x;
                float red=clamp((aerial.r-aerial.b)*4.-.1,0.,1.);
                base=mix(aerial,mix(vec3(.40,.38,.37),vec3(.60,.31,.21),red),.42)*tiles;
                vec3 along3=vec3(-fall.y,0.,fall.x), down=cross(along3,n);
                n=normalize(n+.75*(along3*tile.y-down*tile.z));
                gloss=.12;
            }else{
                // Bluish leftovers of photographed shadows on flat roofs become plain gravel.
                base=mix(base,vec3(.63,.62,.57),.9*smoothstep(-.015,.035,base.b-base.r+.6*max(0.,base.g-base.r-.03)));
                base*=.72+.32*relief(pos.xz/3.,4).x;
            }
            if(seed>.88 && seed<.90) base=vec3(.39,.25,.19)*tiles;
            if(seed>.9685 && seed<.9715) base=vec3(.43,.45,.44)*(.8+.25*relief(pos.xz/3.,4).x);
            if(seed>.975 && seed<.98) base=mix(aerial,vec3(.52,.25,.17),.55)*tiles;
            if(seed>.86 && seed<.88) base=vec3(.60,.60,.59)*(.75+.3*relief(pos.xz/2.,0).x);
            // Shingles on the older churches, slate on Maria Hilf. In the photo both are bleached by the sun.
            int cap=coat_of(seed);
            if(pitch>.12 && (cap==0 || cap==7)) base=(cap==0?mix(aerial*vec3(.62,.56,.50),vec3(.27,.225,.185),.72):vec3(.20,.205,.215))*tiles*1.15;
            if(seed>.93 && seed<.95){
                // Ice rink: standing seams that run from the ridge to the eaves, and pavers on its terrace.
                vec2 rib=vec2(dot(pos.xz,vec2(.786,-.618)),dot(pos.xz,vec2(.618,.786)));
                float seam=smoothstep(.05,.12,abs(fract(rib.x/.62)-.5)), wide=fwidth(rib.x/.62);
                base=pitch>.03 || pos.y>10.?vec3(.60,.625,.645)*mix(.74+.26*seam,.96,smoothstep(.15,.6,wide))*(.95+.08*soft(rib*vec2(.12,.5))):slabs(rib,near,n)*.72;
                gloss=pos.y>5.?.35:0.;f0=.12;
            }
            if(seed>.9845 && seed<.9855) base=vec3(.50,.385,.31)*(.78+.22*smoothstep(.04,.12,abs(fract(dot(pos.xz,vec2(.504,.864))/.5)-.5)));
            if(seed>.95 && seed<.96) base=vec3(.60,.60,.585)*(.72+.32*relief(pos.xz/3.,4).x);
            if(school_>4){
                // Green roofs, solar panels, sheets and tiles as the photo has them.
                bool tiles_=school_==7 && pos.z<0. && pitch>.12;
                n=pitch>.12?normalize(cross(toRight,toTop)):n;if(dot(n,v)<0.) n=-n;
                vec4 frame=frame_of(school_);
                vec2 east=frame.zw, fall=abs(dot(n.xz,east))>abs(dot(n.xz,vec2(-east.y,east.x)))?vec2(-east.y,east.x):east;
                bool sheets=pitch>.03 && !tiles_;
                base=tiles_?mix(aerial,vec3(.42,.20,.125),.55)*tiles:sheets?mix(aerial,vec3(.60,.62,.64)*(.5+dot(aerial,vec3(.33))),.7):aerial*(.80+.22*relief(pos.xz/3.,4).x);
                if(sheets && n.y>.6){
                    float rib=dot(pos.xz,fall)/(school_==6?.95:.55);
                    base*=mix(school_==6?.62+.42*abs(sin(rib*3.1416)):.86+.14*smoothstep(.05,.13,abs(fract(rib)-.5)),.92,smoothstep(.15,.6,fwidth(rib)));gloss=.25;
                }
                if(n.y<.6){Wall w=campus_wall(school_,max(pos.y,0.),normalize(vec3(n.x,0.,n.z)),v);base=w.base;glow=w.glow;gloss=w.gloss;f0=w.f0;}
            }
            else if(school_>=0){
                // Sheet metal and gravel, as the photo has them. Walls that lean count as roofs in the survey.
                base=mix(aerial,vec3(dot(aerial,vec3(.33))),.6);
                // The photo has moss and the shade of trees on them.
                base.g=min(base.g,(base.r+base.b)*.5+.01);
                base=mix(base,vec3(.56,.57,.58),smoothstep(.0,.05,aerial.g-aerial.b)*smoothstep(.50,.30,aerial.g)*.8)*(.80+.22*relief(pos.xz/3.,4).x);
                n=pitch>.12?normalize(cross(toRight,toTop)):n;if(dot(n,v)<0.) n=-n;
                if(pitch>.03 && n.y>.6){
                    vec2 fall=abs(dot(n.xz,EASTWARD))>abs(dot(n.xz,vec2(-EASTWARD.y,EASTWARD.x)))?vec2(-EASTWARD.y,EASTWARD.x):EASTWARD;
                    float rib=dot(pos.xz,fall)/.55, fine=fwidth(rib);
                    base*=mix(.86+.14*smoothstep(.05,.13,abs(fract(rib)-.5)),.98,smoothstep(.15,.6,fine));gloss=.25;
                }
                if(n.y<.6){Wall w=campus_wall(school_,max(pos.y,0.),normalize(vec3(n.x,0.,n.z)),v);base=w.base;glow=w.glow;gloss=w.gloss;f0=w.f0;}
            }
            if(hall) base=mix(vec3(.40,.235,.185),vec3(.21,.23,.27),step(12.81,pos.y)*step(13.,pos.x))*tiles;
        }else{
            // Below its floor a house on a slope shows a plain foundation.
            float up=max(pos.y,0.);
            // Plaster tones from the town's own survey photos: white, cream, ochre, pale green.
            // The first part of the fraction picks the tone (see TONES in survey/facades.py).
            int tone=int(seed/.07);
            base=tone==0?vec3(.92,.915,.88):tone==1?vec3(.93,.88,.74):tone==2?vec3(.89,.77,.56):tone==3?vec3(.80,.85,.75):
                tone==4?vec3(.89,.71,.43):tone==5?vec3(.90,.79,.54):tone==6?vec3(.87,.79,.63):vec3(.92,.915,.88);
            base*=.96+.05*soft(vec2(pos.x+pos.z,pos.y)*9.);
            float width=dot(pos.xz,along);
            vec2 uv=vec2(width/3.15,(up-.28)/3.12);
            if(hall) uv=vec2((dot(pos.xz-vec2(18.6,10.3),vec2(-.515,.857)))/3.5+.5,(up+.15)/4.);
            // Walls at right angles to the tower front count their windows along the other axis.
            if(hall && abs(dot(along,vec2(-.515,.857)))<.6) uv.x=dot(pos.xz-vec2(18.6,10.3),vec2(.857,.515))/3.5+.2;
            bool mainWall=hall && abs(side+1.93)<.29 && abs(n.x)>.7;
            if(mainWall){
                float slot=u<0.?(u+9.35)/2.68:(u-4.1)/2.82;
                uv=vec2(slot+.5,(up-.02)/3.92);
            }
            vec2 q=fract(uv)-.5;
            vec2 line=abs(q);
            vec2 aa=max(fwidth(uv)*.55,vec2(.001));
            vec2 pane=1.-smoothstep(vec2(.205,.246),vec2(.205,.246)+aa,line);
            float mask=pane.x*pane.y;
            float lit=step(night?.42:.76,noise(floor(uv)+seed*30.));
            if(seed>.975 && seed<.98){
                // Upright boards, on tall halls above a white plinth.
                float board=abs(fract(width/.19)-.5), thin=fwidth(width/.19);
                if(up>2.6 || seed<.9775) base=vec3(.33,.205,.145)*mix(.55+.45*smoothstep(.03,.09,board),.93,smoothstep(.2,.7,thin))*(.85+.3*soft(vec2(floor(width/.19)*7.,up*.7)));
                mask=0.;
            }
            if(hall){
                base=vec3(.93,.905,.835);
                if(line.x<.42 && line.y<.24) base=mod(floor((q.y+abs(q.x))*13.),2.)<1.?vec3(.93):vec3(.41,.54,.66);
                if(line.x<.236 && line.y<.28) base=vec3(.84,.65,.41);
                if(up>8. && up<10.2) mask=0.;
                if(up>8. && up<10.2) base=up>9.85?vec3(.75,.53,.27):vec3(.94,.88,.76);
            }
            if(mainWall){
                float x=(u<0.?2.68:2.82)*q.x;
                float y=up;
                float ax=abs(x);
                float wx=abs(y-5.90);
                float wy=min(abs(y-1.98),wx);
                float border=mod(floor(y/.54),2.)*.19+.52;
                vec3 sandstone=vec3(.90,.699,.433);
                vec3 plaster=vec3(.92,.90,.84);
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
            vec2 flank=vec2(dot(v.xz,along),v.y)/max(dot(v,n),.16);
            if(!hall && seed<.70){
                bool shop=up<3.41 && pos.x>32. && pos.x<252. && (pos.z<0. && pos.z> -98. || pos.z< -186. && pos.z> -290.);
                vec2 metre=vec2(3.15,3.12), open=shop?vec2(.42,.40):vec2(.185,.225);
                float kind=noise(floor(uv)+seed*30.), other=noise(floor(uv)*1.7+seed*51.);
                vec2 deep=q-flank*.17/metre, room=q-flank*.62/metre;
                vec2 edge=(open-abs(q))*metre, inner=(open-abs(deep))*metre;
                vec3 trim=tone==6?vec3(.20,.12,.075):fract(seed*17.)<.7?vec3(.90,.90,.88):vec3(.33,.22,.14);
                mask=0.; glow=vec3(0.);
                vec3 dust=relief(vec2(width,pos.y)/2.4,3);
                base*=.78+.24*dust.x;
                if(tone==6){
                    // Horizontal fibre-cement panels with staggered butt joints.
                    vec2 board=vec2(width/1.6,pos.y/.40);
                    board.x+=.5*mod(floor(board.y),2.);
                    vec2 joint=smoothstep(vec2(0.),fwidth(board)+vec2(.006,.03),fract(board));
                    base*=(.79+.21*joint.x*joint.y)*(.95+.09*noise(floor(board)));
                }
                n=normalize(n+.10*(vec3(along.x,0.,along.y)*dust.y+vec3(0.,1.,0.)*dust.z));
                // Rain streaks below the sills and a splash-dark plinth.
                base*=1.-.07*soft(vec2(width*6.,pos.y*.5))*smoothstep(.0,.5,-q.y);
                if(up<.42) base=mix(base,vec3(.46,.45,.43),.75);
                hollow*=.80+.20*smoothstep(.0,.35,max(-edge.x,-edge.y));
                if(!shop && abs(q.x)<open.x+.022 && abs(q.y+open.y+.012)<.013) base=vec3(.62,.60,.57);
                // Windows smaller than a few pixels melt into the wall instead of flickering.
                vec2 step2=fwidth(vec2(width,up));
                float melt=smoothstep(.22,.62,max(step2.x,step2.y));
                vec3 plain=base*(shop?.42:.80);
                if(min(edge.x,edge.y)>0.){
                    float sunk=min(inner.x,inner.y);
                    if(sunk<0.){base*=.80;hollow=.62;}
                    else{
                        float bar=shop?abs(abs(deep.x)-.14)*metre.x:abs(deep.x)*metre.x;
                        float shutter=(!shop && kind>.70)?open.y-2.*open.y*(kind-.70)*2.6:9.;
                        hollow=.55+.45*smoothstep(.0,.22,(open.y-deep.y)*metre.y);
                        if(deep.y>shutter){
                            // Roller shutter, partly down.
                            base=vec3(.80,.79,.76)*(.72+.28*smoothstep(.08,.35,fract(up*21.)));
                        }else if(sunk<.075 || bar<.045){base=trim;gloss=.35;}
                        else{
                            vec3 inside=vec3(.10,.105,.11);
                            float fold=.72+.28*sin(room.x*metre.x*46.+other*9.);
                            float cloth=other<.62?smoothstep(open.x*(.35+.5*other),open.x*(.42+.5*other),abs(room.x)):0.;
                            inside=mix(inside,vec3(.80,.78,.73)*fold*.62,cloth);
                            if(!shop && other>.80 && room.y< -open.y*.45 && abs(room.x+.05)<.05) inside=vec3(.16,.27,.10);
                            if(shop) inside=mix(vec3(.12),vec3(.34,.31,.27),step(.5,noise(floor(room*vec2(9.,7.)+floor(uv)*7.)))*step(room.y,.02));
                            base=inside;
                            gloss=1.;f0=.09;
                            float lamp=step(night?.45:.72,noise(floor(uv)+seed*30.+4.));
                            if(mode!=0) glow=(shop?vec3(.95,.84,.66):vec3(1.,.70,.36))*lamp*(.35+.5*cloth*fold+.15);
                        }
                    }
                }
                base=mix(base,plain,melt);
                gloss*=1.-melt;hollow=mix(hollow,.95,melt);
                if(mode!=0) glow=mix(glow,vec3(1.,.72,.38)*(shop?.22:.05),melt);
            }
            if(!hall && seed>.70) mask=0.;
            if(school_>=0){Wall w=campus_wall(school_,up,n,v);base=w.base;glow=w.glow;gloss=w.gloss;f0=w.f0;hollow=w.hollow;}
            int coat_=coat_of(seed);
            if(coat_>=0){faced=n.xz;Wall w=coated_wall(coat_,vec2(width,up));base=w.base;glow=w.glow;gloss=w.gloss;f0=w.f0;hollow=w.hollow;}
            if(seed>.93 && seed<.96){
                // Ice rink: white plaster above the terrace, grey below it and on the wing with the changing rooms.
                bool low=seed>.95 || pos.y<2.38;
                base=(low?vec3(.36,.375,.40):vec3(.87,.875,.88))*(.82+.20*relief(vec2(width,pos.y)/2.6,3).x);
            }
            if(seed>.9705 && seed<.975){base=aerial;n=vec3(0.,1.,0.);}
            if(hall && mask>.5){gloss=.9;f0=.08;}
            float mullion=mainWall?1.:step(.011,line.x)*step(.009,abs(q.y-.045));
            vec3 glass=mix(vec3(.13,.185,.23),vec3(.43,.57,.65),.5-q.y);
            glass*=.65+.35*noise(floor(uv));
            base=mix(base,mix(vec3(.83,.81,.76),glass,mullion),mask);
            if(mode!=0 && hall) glow=vec3(1.,.61,.24)*mask*lit*(.5+.7*mullion);
            if(!mainWall && hall && up<8. && up>4. && line.x<.215 && abs(q.y+.247)<.046)
                base=mix(vec3(.35,.03,.01),vec3(.98,.06,.12),noise(floor(pos.xy*24.)));

            if(seed>.70 && seed<.93){
                int style=int((seed-.70)/.02);
                if(style==7){
                    base=vec3(.66,.68,.69)*(.72+.28*smoothstep(-.6,.6,sin(width*31.4)));gloss=.3;f0=.12;
                }else{
                    Wall w=facade(style,width,up,flank,n);
                    // From far away one sample per pixel would flicker: take the mean of four.
                    vec2 right=dFdx(vec2(width,up)), upward=dFdy(vec2(width,up));
                    if(max(length(right),length(upward))>.16) for(int k=0;k<3;k++){
                        vec2 to=(vec2(k==1?0.:.5,k==0?0.:.5))*mat2(right.x,upward.x,right.y,upward.y);
                        Wall more=facade(style,width+to.x,up+to.y,flank,n);
                        float part=1./float(k+2);
                        w.base=mix(w.base,more.base,part);w.glow=mix(w.glow,more.glow,part);
                        w.gloss=mix(w.gloss,more.gloss,part);w.hollow=mix(w.hollow,more.hollow,part);
                    }
                    base=w.base;glow=w.glow;gloss=w.gloss;f0=w.f0;hollow=w.hollow;
                }
            }
            if(hall && abs(side)<.16 && abs(u)<2.06){
                base=texture(tower,vec2(.5+u/4.,1.-up/12.8)).rgb;
                vec2 dial=vec2(u,up-10.83);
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
    else if(id==MAT_STEEL || id==MAT_IRON){base=id==MAT_STEEL?vec3(.50,.52,.53):vec3(.20,.20,.20);gloss=.45;f0=.2;}
    else if(id==MAT_SOIL) base=vec3(.28,.18,.13);
    else if(id==MAT_EDGE){
        // Cut edge of the model: turf, soil and a dark timber frame below.
        float run=abs(n.x)>.5?pos.z:pos.x;
        float lip=.45+.5*soft(vec2(run*.35,2.));
        if(pos.y>-lip) base=vec3(.25,.33,.15)*(.7+.5*soft(pos.zx*3.+pos.y*5.));
        else if(pos.y>-2.6) base=mix(vec3(.31,.22,.15),vec3(.40,.33,.25),soft(vec2(run*.8,pos.y*2.5)))*(.75+.4*soft(vec2(run*3.,pos.y*7.)));
        else{
            float streak=soft(vec2(run*.05,pos.y*2.6))*.6+soft(vec2(run*.22,pos.y*11.))*.4;
            base=mix(vec3(.17,.105,.07),vec3(.29,.19,.125),streak);
            float seam=min(abs(fract(run/55.+.5)-.5)*55.,min(abs(pos.y+3.1),abs(pos.y+lift-grid.w+16.6)));
            base*=.45+.55*smoothstep(.05,.18,seam);
            gloss=.45;
        }
    }else if(id==MAT_CABLE) base=vec3(.08,.15,.23);
    else if(id==MAT_LAMP) glow=mode==0?vec3(.4):vec3(1.,.86,.47);
    else if(id==MAT_STONE) base=vec3(.60,.60,.58)*(.86+.12*soft(vec2(pos.x+pos.z,pos.y*1.7+pos.x)*5.)+.08*soft(pos.xz*43.+pos.y*39.));
    else if(id==MAT_WATER){
        float wave=sin(pos.x*8.+clock*2.+sin(pos.z*13.+clock))*cos(pos.z*11.-clock*3.);
        wave+=.4*sin(pos.z*38.+pos.x*12.+clock*5.);
        base=mix(vec3(.27,.34,.29),vec3(.76,.78,.70),.41+.085*wave);
        float ripple=sin(pos.x*21.+clock*2.+3.*sin(pos.z*7.-clock));
        base+=.08*ripple+.05*sin(pos.z*35.-4.*clock);
        glow=base*.18+vec3(.23,.22,.17)*pow(max(0.,wave),8.);
    }else if(id==MAT_RIVER || id==MAT_CANAL){
        // Clear green water over pale gravel. The photo knows where it is shallow. It shows the canal at Gelting drained
        // for repairs, so that part takes the colour which the canal has further south.
        vec3 photo=(id==MAT_CANAL?DEEP:textureLod(ortho,mapUV,max(0.,2.-shrunk.x)).rgb)*.80;
        float bright=dot(photo,vec3(.33)), shallow=smoothstep(.34,.56,bright), wide=length(fwidth(pos.xz));
        vec2 at=pos.xz;
        base=mix(photo*vec3(.62,.80,.72)+vec3(.035,.075,.065),photo*vec3(.80,.86,.80),shallow);
        // Stones on the bed, and broken water where it runs over them.
        float grain=relief(at/2.7,0).x;
        base*=mix(1.,.72+.30*grain,(1.-smoothstep(.05,.4,wide))*(.35+.65*shallow));
        vec2 drift=vec2(clock*.55,-clock*.35);
        float e=.35;
        vec2 q=at*.55+drift, r=at*1.9-drift*1.3+7.;
        vec2 wave=(vec2(soft(q+vec2(e,0.)),soft(q+vec2(0.,e)))-soft(q))*.55+(vec2(soft(r+vec2(e,0.)),soft(r+vec2(0.,e)))-soft(r))*.42;
        // Waves smaller than a pixel only leave a duller surface.
        float calm=1.-smoothstep(.25,1.6,wide);
        n=normalize(vec3(wave.x*calm,1.,wave.y*calm));
        base+=vec3(.16)*shallow*calm*smoothstep(.62,.80,soft(at*vec2(1.3,1.1)+drift*2.6)*.6+.4*soft(at*4.7-drift*4.));
        gloss=mix(.93,.62,max(shallow*.7,1.-calm));f0=.03;
    }else if(id>=MAT_AWNING && id<MAT_AWNING_END){
        base=id==MAT_AWNING?vec3(.91,.18,.09):id==MAT_AWNING+1?vec3(.035,.41,.42):id==MAT_AWNING+2?vec3(.95,.57,.09):vec3(.22,.41,.7);
        if(pos.y>2.1 && fract(dot(pos.xz,vec2(-.64,.768))*2.)<.44) base=vec3(.99,.93,.8);
    }else if(id==MAT_PLANTER) base=vec3(.43,.23,.12);
    else if(id==MAT_SANDSTONE) base=vec3(.82,.59,.32);
    else if(id==MAT_CORNICE) base=vec3(.53,.19,.09);
    else if(id==MAT_OAK) base=vec3(.41,.19,.082);
    else if(id==MAT_BLACK) base=vec3(.063,.075,.09);
    else if(id==MAT_BOARDS || id==MAT_CRATE){
        vec2 st=pos.xz-vec2(81.,-48.);
        float board=dot(st,vec2(-.64,.768));
        float slat=fract(pos.y*7.);
        float timber=.89+.09*sin(board*6.4+sin(pos.y*94.))+.07*grain;
        base=(id==MAT_BOARDS?vec3(.54,.28,.14):vec3(.84,.59,.32))*timber;
        if(slat<.06) base*=.5;
    }
    else if(id>=MAT_STALL_SIGN && id<MAT_STALL_SIGN_END){
        vec2 st=pos.xz-vec2(81.,-48.);
        float t=dot(st,vec2(-.64,.768))/.999424;
        float offset=mod(t+15.8,5.6)-2.8;
        float dir=sign(dot(st,vec2(.768,.64)));
        float v=clamp((2.59-pos.y)/.49,.005,.995);
        base=texture(signs,vec2(.5+dir*offset/2.14,(float(id-MAT_STALL_SIGN)+v)*.25)).rgb;
        glow=base*(night?.76:.2);
    }
    else if(id==MAT_ASPHALT){
        // Carriageway: rolled asphalt with worn wheel tracks and repair joints.
        vec3 tar=relief(pos.xz/1.7,0), broad=relief(pos.zx/9.,4);
        base=mix(aerial,vec3(.345,.35,.36),.80)*(.30+.72*tar.x)*mix(1.,broad.x,.55);
        base*=.95+.09*soft(pos.xz*.35);
        n=normalize(vec3(tar.y*.45,1.,-tar.z*.45));
        gloss=.22;
    }
    else if((id>=MAT_SIGN && id<MAT_SIGN_END) || id==MAT_PATH_SIGN){
        base=gl_FrontFacing?plate.rgb:vec3(.56,.58,.59);
        if(gl_FrontFacing) glow=base*(night?.34:.16);
    }
    else if(id==MAT_ROOF_TILES){
        float red=clamp((aerial.r-aerial.b)*4.-.1,0.,1.);
        vec2 fall=normalize(n.xz+1e-5);
        vec2 course=vec2(dot(pos.xz,vec2(-fall.y,fall.x)),dot(pos.xz,fall)/max(n.y,.3));
        base=mix(vec3(.40,.38,.37),vec3(.60,.31,.21),max(red,.35))*(.42+.62*relief(course/vec2(3.4,-3.4),2).x);
    }
    else if(id==MAT_EAVES) base=n.y<-.4?vec3(.50,.40,.30)*(.80+.2*step(.08,fract((pos.x+pos.z)*6.))):vec3(.36,.27,.20);
    else if(id==MAT_SHEET_METAL){base=vec3(.42,.44,.45);gloss=.4;f0=.3;}
    else if(id==MAT_BICYCLE_MARK){
        // Bicycle painted on the path, a little worn.
        float wear=relief(pos.xz/1.7,0).x*.6+soft(pos.xz*4.)*.5;
        if(wear>1.12) discard;
        base=vec3(.80,.80,.78);
    }
    else if(id==MAT_FENCE){
        // Bar mesh fence.
        vec2 grid=vec2(pos.x*20.,pos.y*5.), blurred=fwidth(grid);
        vec2 bars=abs(fract(grid)-.5);
        float wire=max(step(.40,bars.x),step(.46,bars.y));
        // Too fine to resolve: let a matching share of pixels through instead.
        float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if((blurred.x>.4?step(dither,.26):wire)<.5) discard;
        base=vec3(.36,.38,.38);gloss=.3;f0=.2;
    }
    else if(id==MAT_RODS){
        // Galvanised rods, upright every 5 cm, across every 20 cm. From far away they are a thin veil.
        vec2 grid=vec2((abs(n.x)>abs(n.z)?pos.z:pos.x)*10.,pos.y*5.), blurred=fwidth(grid);
        vec2 rod=abs(fract(grid)-.5);
        float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if((blurred.x>.4?step(dither,.20):max(step(.44,rod.x),step(.45,rod.y)))<.5) discard;
        base=vec3(.66,.69,.71);gloss=.4;f0=.2;
    }
    else if(id==MAT_NET || id==MAT_CORD || id==MAT_NETTING){
        // Cord: white for goals, dark for tennis, green for ball nets. The meshes run along x or z, whichever the net does more.
        vec2 grid=vec2(abs(n.x)>abs(n.z)?pos.z:pos.x,abs(n.y)>.75?pos.x+pos.z:pos.y)*8., blurred=fwidth(grid);
        vec2 cord=abs(fract(grid)-.5);
        float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if((max(blurred.x,blurred.y)>.35?step(dither,.24):max(step(.42,cord.x),step(.42,cord.y)))<.5) discard;
        base=id==MAT_NET?vec3(.80,.81,.80):id==MAT_CORD?vec3(.10,.115,.10):vec3(.12,.42,.30);
    }
    else if(id==MAT_SCREEN){
        // Woven screens with a hem, a little lighter where the sun shines through.
        float wave=soft(vec2(pos.x+pos.z,pos.y)*vec2(1.4,.9));
        base=vec3(.10,.45,.30)*(.80+.34*wave);
    }
    else if(id==MAT_ALLWEATHER || id==MAT_FADED){
        // Granules of rubber: new and bright, or bleached by the sun.
        vec3 fine=relief(pos.xz/1.1,0);
        base=(id==MAT_ALLWEATHER?vec3(.65,.285,.235):vec3(.62,.385,.315))*(.84+.16*fine.x+.12*(noise(floor(pos.xz*70.))-.5)*near)*(.95+.10*soft(pos.xz*.3));
    }
    else if(id==MAT_WORN || id==MAT_LILAC){
        // Old paint lets the rubber through.
        base=id==MAT_LILAC?vec3(.71,.45,.49):mix(vec3(.72,.52,.44),vec3(.64,.38,.30),smoothstep(.35,.8,soft(pos.xz*2.3)));
    }
    else if(id>=MAT_TARTAN && id<=MAT_BEACH){
        // Sports grounds. The photo tints the grass, but only its wide average, or its lines and shadows would show twice.
        vec3 fine=relief(pos.xz/1.1,0);
        float speck=noise(floor(pos.xz*70.));
        if(id==MAT_TARTAN) base=vec3(.48,.275,.215)*(.80+.20*fine.x+.16*(speck-.5)*near)*(.94+.12*soft(pos.xz*.3));
        else if(id==MAT_PITCH || id==MAT_TURF){
            vec3 turf=relief(pos.xz/2.3,1)*.55+relief(pos.zx/5.3+.3,1)*.45;
            vec3 tone=lawn(pos.xz,textureLod(ortho,mapUV,max(0.,5.-shrunk.x)).rgb);
            // Mown grass keeps worn patches, synthetic turf is even and a little blue.
            base=id==MAT_TURF?vec3(.285,.345,.265)*(.86+.12*turf.x+.10*soft(pos.xz*.8)):tone*(.56+.52*turf.x)*(.90+.2*soft(pos.xz*.16));
            if(id==MAT_PITCH) base=mix(base,vec3(.40,.37,.24)*(.6+.4*turf.x),.35*smoothstep(.66,.95,.7*soft(pos.xz*.22+31.)+.3*soft(pos.xz*2.7)));
            n=normalize(vec3(turf.y*.5,1.,-turf.z*.5));
        }
        else if(id==MAT_CLAY) base=vec3(.66,.350,.225)*(.90+.10*fine.x)*(.97+.05*soft(pos.xz*.16+7.)*relief(pos.zx/6.7,1).x);
        else if(id==MAT_COURT) base=vec3(.35,.44,.30)*(.84+.16*fine.x+.08*(speck-.5)*near);
        else{
            // Raked sand.
            base=vec3(.78,.70,.54)*(.74+.28*fine.x)*(.90+.2*soft(pos.xz*1.7));
            n=normalize(vec3(fine.y*.5,1.,-fine.z*.5));
        }
    }
    else if(id==MAT_SLATS){base=vec3(.16,.13,.11)*(.55+.45*smoothstep(.06,.16,abs(fract((pos.x+pos.z)*4.)-.5)));gloss=.25;}
    else if(id==MAT_AZURE){base=pos.y<.2?vec3(.23,.35,.55)*(.85+.2*relief(pos.xz/1.1,0).x):vec3(.03,.42,.80);gloss=pos.y<.2?.1:.4;}
    else if(id==MAT_GROUND_COVER){
        // Low ground cover on the island.
        float tuft=soft(pos.xz*7.)*.5+soft(pos.xz*19.)*.5;
        base=mix(vec3(.17,.26,.10),vec3(.36,.41,.21),tuft)*(.65+.6*relief(pos.xz/1.4,1).x*.8);
        n=normalize(n+vec3(relief(pos.xz/1.4,1).yz,0.).xzy*1.2);
    }
    else if(id==MAT_CHIMNEY) base=vec3(.55,.33,.25)*(.80+.25*step(.12,fract(pos.y*12.))*step(.06,fract((pos.x+pos.z)*4.+.5*floor(pos.y*12.))));
    else if(id==MAT_SECTION){
        // Cut through a house at the edge of the model: floors and walls in section.
        float slab=abs(fract((pos.y-.15)/3.12)-.5)*3.12;
        base=mix(vec3(.50,.46,.40),vec3(.24,.21,.19),step(1.44,slab));
        base*=.85+.2*soft(vec2(pos.x+pos.z,pos.y)*3.);
    }
    else if(id>=MAT_GARAGE_WHITE && id<=MAT_GARAGE_GREY){
        base=id==MAT_GARAGE_WHITE?vec3(.86,.86,.83):id==MAT_GARAGE_BROWN?vec3(.34,.23,.15):vec3(.36,.40,.43);
        base*=.70+.30*smoothstep(.0,.16,fract(pos.y*4.4));gloss=.2;
    }
    else if(id==MAT_CONCRETE){
        base=concrete(pos.xz);
        n=normalize(vec3(relief(pos.xz/1.5,0).y*.3,1.,-relief(pos.xz/1.5,0).z*.3));
    }
    else if(id==MAT_SOLAR){
        vec2 cell=panel*vec2(6.,1.);
        vec2 rim=min(fract(cell),1.-fract(cell));
        base=mix(vec3(.018,.024,.045),vec3(.045,.060,.10),noise(floor(cell)));
        base=mix(vec3(.46,.48,.50),base,smoothstep(.0,.05+fwidth(cell.x),min(rim.x*1.7,rim.y*1.5)));
        gloss=1.;f0=.08;
    }
    else if(id>=MAT_IVORY && id<=MAT_NAVY){
        // In the order of names.json, from ivory to navy.
        vec3 paint[16]=vec3[16](vec3(.87,.87,.84),vec3(.075,.080,.088),vec3(.52,.54,.55),vec3(.66,.045,.035),
            vec3(.93,.66,.02),vec3(.16,.42,.44),vec3(.09,.24,.62),vec3(.30,.175,.095),
            vec3(.30,.20,.44),vec3(.05,.16,.09),vec3(.34,.345,.35),vec3(.25,.155,.09),
            vec3(.17,.115,.055),vec3(.86,.33,.05),vec3(.70,.60,.42),vec3(.035,.075,.20));
        base=paint[id-MAT_IVORY];
        gloss=id==MAT_DARK||id==MAT_ZINC||id==MAT_BLUE||id==MAT_RED||id==MAT_YELLOW?.4:.12;
        if(id==MAT_ZINC){gloss=.6;f0=.3;}
        if(id==MAT_WALNUT) base*=.78+.4*soft(vec2(pos.x+pos.z,pos.y)*vec2(3.,22.));
        if(id==MAT_MULCH) base*=.45+1.1*soft(pos.xz*17.)*soft(pos.zx*31.);
        if(id==MAT_SAND) base*=.8+.35*soft(pos.xz*14.);
        if(id==MAT_GRANITE){
            // Slate-grey granite slabs.
            vec2 slab=vec2(dot(pos.xz,vec2(.79,.613)),dot(pos.xz,vec2(-.613,.79)))/vec2(.9,.45);
            slab.x+=.5*mod(floor(slab.y),2.);
            vec2 gap=smoothstep(vec2(0.),fwidth(slab)+.02,fract(slab));
            base*=(.80+.30*noise(floor(slab)))*(.7+.3*gap.x*gap.y)*(.85+.3*soft(pos.xz*30.));
        }
    }
    else if(id==MAT_PATINA){
        // Copper sheets on the domes, dark green with paler streaks.
        base=mix(vec3(.075,.105,.095),vec3(.20,.29,.25),soft(vec2(atan(n.x,n.z)*9.,pos.y*.5))*.75+.2*soft(pos.xz*2.+pos.y));gloss=.4;f0=.1;
    }
    else if(id==MAT_SHINGLES){
        float course=pos.y/.16;
        base=mix(vec3(.17,.135,.11),vec3(.36,.31,.27),noise(vec2(floor(course),floor(atan(n.x,n.z)*9.+dot(pos.xz,vec2(n.z,-n.x))*7.))))*mix(.6+.4*smoothstep(0.,.3,fract(course)),.9,smoothstep(.2,.7,fwidth(course)));
    }
    else if(id==MAT_GOLD){base=vec3(.93,.66,.20);gloss=.8;f0=.45;}
    else if(id==MAT_PATH_ASPHALT){
        // Shared path: old pale asphalt, stones showing, grass creeping in from the edge.
        vec3 tar=relief(pos.xz/1.3,0), broad=relief(pos.zx/6.,4);
        base=vec3(.560,.550,.530)*(.50+.52*tar.x)*mix(1.,broad.x,.5)*(.94+.12*soft(pos.xz*.6));
        float edge=min(panel.y,1.-panel.y);
        base=mix(base,vec3(.30,.34,.17)*(.6+.6*relief(pos.xz/1.7,1).x),smoothstep(.055,.0,edge-.05*soft(pos.xz*3.)+.012)*.8);
        float crack=abs(soft(pos.xz*.9+7.)-.5);
        bool outer=pos.x>1765. && dot(pos.xz-vec2(1689.2,1864.6),vec2(.8583,.5131))>95.;
        base*=1.-(outer?.10:.35)*smoothstep(.010,.0,crack)*step(.55,soft(pos.xz*.21));
        // Pavements east of Breslauer Weg: patched asphalt, darker where it is newer, with a joint every few metres.
        if(outer){
            float d=dot(pos.xz,vec2(.8583,.5131)), part=floor(d/7.3), k=abs(fract(d/7.3)-.5)*7.3;
            base*=vec3(.82,.825,.84)*(.90+.18*noise(vec2(part,3.)))*(1.-.3*smoothstep(.035,.0,abs(k-3.6)));
        }
        n=normalize(vec3(tar.y*.4,1.,-tar.z*.4));
    }
    else if(id==MAT_PATH_SLABS){
        base=slabs(pos.xz,near,n);
        // Those on Sudetenstraße at Am Stern are old and dark.
        vec2 q=pos.xz-vec2(1689.2,1864.6);
        float d=dot(q,vec2(.8583,.5131)), s=dot(q,vec2(-.5131,.8583));
        if(abs(d-9.)<88. && s>34. && s<53. || d>-421. && d<-79. && s>40.) base*=vec3(.70,.715,.725);
        // On the sunny side they are paler and brown.
        else if(d>-421. && d<-79. && s>24.) base*=vec3(.86,.83,.77);
    }
    else if(id==MAT_PATH_GRAVEL){
        // Compacted gravel with a greener middle strip.
        vec3 grit=relief(pos.xz/.9,0), turf=relief(pos.xz/2.,1);
        base=vec3(.60,.555,.475)*(.42+.60*grit.x)*(.90+.2*soft(pos.xz*2.));
        float middle=smoothstep(.13,.02,abs(panel.y-.5))*soft(pos.xz*1.3), rim=smoothstep(.12,.0,min(panel.y,1.-panel.y));
        base=mix(base,vec3(.31,.36,.17)*(.5+.6*turf.x),max(middle*.7,rim*.75));
        n=normalize(vec3(grit.y*.6,1.,-grit.z*.6));
    }
    else if(id>=MAT_SHOP_SIGN && id<MAT_SHOP_SIGN_END){
        base=plate.rgb;
        glow=base*(night?.62:mode==1?.3:.1);
    }
    else if(id==MAT_LENS_OFF) base=vec3(.05,.055,.05);
    else if(id>=MAT_LENS_RED && id<=MAT_LENS_GREEN){
        base=vec3(0.);
        glow=id==MAT_LENS_RED?vec3(1.,.07,.035):id==MAT_LENS_AMBER?vec3(1.,.63,.04):vec3(.05,.93,.5);
    }
    else if(id==MAT_MARKING){
        // Road paint wears off where the tarmac grain stands proud.
        float wear=relief(pos.xz/1.7,0).x*.6+soft(pos.xz*2.3)*.55;
        base=mix(vec3(.88,.88,.85),vec3(.50,.50,.50),smoothstep(.86,1.12,wear)*.75*step(pos.y,.2));
    }
    else if(id==MAT_GLASS){base=mix(vec3(.09,.12,.15),vec3(.30,.36,.38),clamp((pos.y-.9)*1.1,0.,1.));gloss=.95;f0=.09;}
    else if(id==MAT_PLASTER){
        vec3 dust=relief(vec2(pos.x+pos.z,pos.y)/2.4,3);
        base=vec3(.92,.918,.90)*(.80+.22*dust.x)*(1.-.10*smoothstep(.5,.0,pos.y));
    }
    else if(id==MAT_PAVERS){
        // Grey concrete blocks of 10 by 20 cm, laid along the rows of cars.
        bool yard=pos.x<1000.;
        float turn=yard?-.2953:turned(pos.xz);
        vec2 at=vec2(dot(pos.xz,vec2(cos(turn),sin(turn))),dot(pos.xz,vec2(-sin(turn),cos(turn)))), grid=at/vec2(.2,.1);
        grid.x+=.5*mod(floor(grid.y),2.);
        vec2 gap=smoothstep(vec2(0.),fwidth(grid)+vec2(.05,.09),fract(grid));
        float fine=1.-smoothstep(.25,.9,fwidth(grid.y));
        base=(pos.x>1815.?vec3(.62,.575,.51):vec3(.585,.565,.53))*(.74+.32*relief(at/2.3,4).x)*mix(1.,.90+.18*noise(floor(grid)),fine)*mix(.94,.62+.38*gap.x*gap.y,fine);
        // Oil and tyres.
        base*=1.-.16*smoothstep(.62,.86,soft(at*.62+31.));
        n=normalize(vec3(relief(at/2.3,4).y*.2,1.,-relief(at/2.3,4).z*.2));
        // School yards: slabs of washed concrete, warm and evenly worn.
        if(yard) base=mix(slabs(at,near,n),vec3(.50,.49,.47),.5)*(pos.z>790.?vec3(.92,.95,1.):vec3(1.07,1.02,.93))*(.94+.10*soft(at*.11));
    }
    else if(id==MAT_SHOP_WINDOW){
        // Glazing with shelves and light behind it.
        vec2 way=wallway(n), at=vec2(dot(pos.xz,way),pos.y), slant=vec2(dot(v.xz,way),v.y)/max(dot(v,n),.2), q=at-slant*1.4;
        // Racks two metres high with gaps between them, a pale back wall and rows of lamps above.
        float rack=step(.32,noise(vec2(floor(q.x*.5),3.))), shelf=fract(q.y*2.6), goods=noise(floor(q*vec2(7.,2.6)));
        float tint=noise(floor(q*vec2(2.7,2.6)+9.));
        vec3 ware=mix(mix(vec3(.50,.36,.27),vec3(.66,.61,.48),tint),vec3(.36,.43,.47),step(.66,tint))*(.70+.4*goods);
        // From across the car park single packets run together.
        ware=mix(ware,vec3(.50,.47,.41),smoothstep(.03,.12,length(fwidth(at))));
        base=vec3(.40,.40,.37)*(.75+.25*smoothstep(0.,3.,q.y));
        if(q.y<2.1 && rack>0.) base=mix(ware*.85,vec3(.42),step(.86,shelf));
        if(q.y>2.9) base=vec3(.62,.63,.60)*(.55+.45*step(.62,fract(q.x*.35)));
        if(q.y<.12) base=vec3(.30,.29,.27);
        base*=mode==0?.9:1.;
        gloss=1.;f0=.09;
        glow=vec3(1.,.93,.78)*(mode==0?1.15:mode==1?.80:.95)*(q.y>2.9?.9:.4)*base*1.4;
    }
    else if(id>=MAT_FABRIC && id<MAT_FABRIC_END){
        // Cloth stretched behind the bars of a balcony: brick red, ochre or cream, faded by the sun.
        float w=dot(pos.xz,wallway(n)), fine=1.-smoothstep(.02,.07,fwidth(w));
        base=id==MAT_FABRIC?vec3(.62,.385,.33):id==MAT_FABRIC+1?vec3(.88,.655,.33):vec3(.77,.72,.61);
        base*=mix(.86,.74+.26*smoothstep(-.7,.5,sin(w*52.)),fine)*(.86+.24*soft(vec2(w*1.7,pos.y*.6)));
        if(fine>0. && fract(w/.125)<.14) base=mix(base,vec3(.42,.44,.45),fine);
    }
    else if(id==MAT_SHUTTER){
        // Sliding shutters of larch slats.
        float slat=fract(pos.y*9.5), fine=1.-smoothstep(.25,.8,fwidth(pos.y*9.5));
        base=vec3(.74,.53,.36)*(.82+.3*noise(vec2(floor(pos.y*9.5),floor(dot(pos.xz,vec2(.7)))))) * mix(.86,.45+.55*smoothstep(.0,.22,slat),fine);
    }
    else if(id==MAT_PERFORATED){
        // Dark sheet metal with rows of round holes.
        vec2 q=vec2(dot(pos.xz,wallway(n)),pos.y)/.075;
        float fine=1.-smoothstep(.25,.7,fwidth(q.y));
        if(fine>.5 && length(fract(q)-.5)<.27) discard;
        base=vec3(.215,.225,.245)*mix(.82,1.,fine);gloss=.35;f0=.12;
    }
    else if(id>=MAT_PAINT && id<MAT_PAINT_END){
        // Painted plaster, in the order of survey/rows.py.
        vec3 tint[11]=vec3[11](vec3(.87,.69,.44),vec3(.72,.76,.37),vec3(.905,.82,.56),vec3(.47,.57,.75),vec3(.88,.61,.50),
            vec3(.73,.45,.35),vec3(.92,.84,.67),vec3(.815,.84,.53),vec3(.475,.445,.415),vec3(.56,.67,.78),vec3(.63,.67,.71));
        base=tint[id-MAT_PAINT]*(.80+.22*relief(vec2(pos.x+pos.z,pos.y)/2.4,3).x)*(1.-.08*smoothstep(.5,.0,pos.y));
    }
    else if(id>=MAT_RENDER && id<MAT_RENDER_END){
        // Am Stern and the houses opposite: plaster in peach, sand yellow, pale grey, beige grey and the dark grey around the windows, steel panels
        // of the balconies, orange and ochre blinds, and the setts around the trees.
        vec3 tint[20]=vec3[20](vec3(.88,.77,.635),vec3(.86,.80,.645),vec3(.72,.72,.71),vec3(.67,.635,.575),vec3(.40,.40,.39),
            vec3(.50,.52,.53),vec3(.36,.17,.07),vec3(.50,.43,.27),vec3(.50,.49,.465),
            // West of Mozartweg: brown boards, blue and greenish glass of balconies, wine red and terracotta awnings, shop windows that mirror the sky, turf between stones, slate.
            vec3(.255,.115,.08),vec3(.105,.15,.33),vec3(.37,.42,.41),vec3(.33,.05,.06),vec3(.52,.33,.255),vec3(.24,.30,.35),vec3(.25,.27,.13),vec3(.24,.26,.29),
            // East of Breslauer Weg: the light green of the petrol station and the green glass of number 53, and yellowish pavers of the yards.
            vec3(.36,.62,.10),vec3(.20,.36,.35),vec3(.575,.55,.505));
        base=tint[id-MAT_RENDER]*(.84+.18*relief(vec2(pos.x+pos.z,pos.y)/2.4,3).x);
        if(id==MAT_RENDER+5){gloss=.35;f0=.08;}
        if(id==MAT_RENDER+9) base*=mix(.55+.45*smoothstep(.03,.2,fract(dot(pos.xz,wallway(n))/.13)),.92,smoothstep(.2,.7,fwidth(dot(pos.xz,wallway(n))/.13)));
        if(id==MAT_RENDER+10 || id==MAT_RENDER+11 || id==MAT_RENDER+18){gloss=.8;f0=.08;}
        if(id==MAT_RENDER+14){
            // The far side of the street in the glass, brighter towards the top, and a dim room behind it.
            vec2 q=vec2(dot(pos.xz,wallway(n)),pos.y);
            float roofs=.75+.7*noise(vec2(floor(q.x/2.6),3.));
            base=mix(vec3(.15,.165,.17),vec3(.42,.50,.57),smoothstep(-.35,.35,q.y-roofs-.4*soft(q*vec2(1.4,.6))))*(.75+.35*soft(q*vec2(.8,.5)+7.));
            gloss=1.;f0=.09;
            // East of Breslauer Weg one sees more of the rooms behind it.
            if(pos.x>1780.) base+=vec3(.05,.052,.05)*(.6+.8*soft(q*vec2(1.9,1.1)));
            if(mode!=0) glow=vec3(1.,.86,.66)*(mode==2?.22:.34)*(.4+.6*noise(vec2(floor(q.x/3.7),5.)));
        }
        if(id==MAT_RENDER+19){
            // Pavers of 10 by 20 cm, darker where cars have stood, with some weeds.
            vec2 q=vec2(dot(pos.xz,vec2(.8583,.5131)),dot(pos.xz,vec2(-.5131,.8583)))/vec2(.2,.1);
            q.x+=.5*mod(floor(q.y),2.);
            vec2 rim=min(fract(q),1.-fract(q))*vec2(.2,.1);
            float fine=1.-smoothstep(.2,.7,length(fwidth(q)));
            base*=mix(.93,(.84+.26*noise(floor(q)))*(.66+.34*smoothstep(.002,.009,min(rim.x,rim.y))),fine)*(.86+.24*soft(pos.xz*.45))*(1.-.18*smoothstep(.62,.85,soft(pos.xz*.7+31.)));
            base=mix(base,vec3(.26,.29,.13),.3*smoothstep(.70,.86,soft(pos.xz*1.7+4.)));
        }
        if(id==MAT_RENDER+15){
            // Pavers with grass in wide joints.
            vec2 q=vec2(dot(pos.xz,vec2(.8583,.5131)),dot(pos.xz,vec2(-.5131,.8583)))/vec2(.24,.16);
            q.x+=.5*mod(floor(q.y),2.);
            vec2 rim=min(fract(q),1.-fract(q))*vec2(.24,.16);
            float fine=1.-smoothstep(.2,.7,length(fwidth(q))), stone=smoothstep(.025,.045,min(rim.x,rim.y))*step(.30,noise(floor(q)+2.)+.35*soft(pos.xz*.8));
            base=mix(vec3(.25,.29,.12)*(.55+.9*soft(pos.xz*9.)),vec3(.40,.395,.36)*(.75+.4*noise(floor(q))),mix(.42,stone,fine));
        }
        if(id==MAT_RENDER+8){
            // Rows of rough stones as wide as a hand, no two alike, with moss in the joints.
            vec2 q=vec2(dot(pos.xz,vec2(.8583,.5131)),dot(pos.xz,vec2(-.5131,.8583)))/vec2(.17,.13);
            q.x+=.5*mod(floor(q.y),2.)+.3*noise(vec2(floor(q.y),3.));
            vec2 rim=min(fract(q),1.-fract(q));
            float fine=1.-smoothstep(.15,.6,length(fwidth(q))), stone=smoothstep(.03,.2,min(rim.x,rim.y));
            base*=(.72+.5*noise(floor(q)))*mix(1.,mix(.52,1.,stone),fine);
            base=mix(base,vec3(.13,.17,.07),(1.-stone)*fine*step(.6,soft(pos.xz*1.3)));
        }
    }
    else if(id==MAT_CHANNEL_GLASS || id==MAT_CORRUGATED_GLASS){
        // Upright channels of cast glass, or the matt panes of a balcony.
        float w=dot(pos.xz,wallway(n)), fine=1.-smoothstep(.04,.16,fwidth(w)), rib=abs(fract(w/.26)-.5);
        base=id==MAT_CHANNEL_GLASS?vec3(.47,.56,.55)*mix(.92,.78+.4*rib,fine):vec3(.70,.76,.76);
        base*=.86+.18*soft(vec2(w*.4,pos.y*.5));
        gloss=.7;f0=.08;
        if(id==MAT_CHANNEL_GLASS) glow=vec3(.9,.95,.8)*(mode==0?0.:mode==1?.10:.20);
    }
    else if(id==MAT_PANE){
        // Window of a flat, with curtains. Some rooms are lit in the evening.
        vec2 way=wallway(n), q=vec2(dot(pos.xz,way),pos.y);
        vec2 room=vec2(floor(q.x/3.4),floor(q.y/2.95));
        float pick=noise(room+5.), fold=.75+.25*sin(q.x*38.), cloth=step(.45,pick)*smoothstep(.35,.5,abs(fract(q.x/1.7+pick)-.5)*1.3);
        base=mix(vec3(.075,.095,.115),vec3(.70,.69,.65)*fold,cloth*.75);
        gloss=.95;f0=.09;
        glow=vec3(1.,.72,.40)*(mode==0?0.:step(mode==2?.5:.68,noise(room+21.)))*(.45+.4*cloth*fold);
    }
    else if(id==MAT_CLEAR){
        // Safety glass: most of what is behind it shows through.
        float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(dither>.30) discard;
        base=vec3(.60,.71,.69);gloss=.9;f0=.09;
    }
    else if(id==MAT_BULB) glow=vec3(1.,.79,.4);
    if(id==MAT_BUILDING && hall && side> -2.3 && pos.y<10. && night)
        glow+=base*.24;
    if((id==MAT_STONE || id==MAT_WATER) && n.y>.5) gloss=id==MAT_WATER?.9:.1;
    float occlusion=hollow*(id==MAT_EDGE?1.:1.-.50*baked(pos.xz).r*(1.-smoothstep(0.,3.2,pos.y)));
    vec3 rgb=vec3(0.);
    if(mode!=0){
        vec2 st=pos.xz-vec2(81.,-48.);
        float t=dot(st,vec2(-.64,.768));
        float w=abs(dot(st,vec2(.768,.64)));
        if(t> -15.8 && t<17.8 && w<6. && pos.y<3.3){
            
            if(id>=MAT_AWNING && id<MAT_AWNING_END) glow+=base*.29;
            if(id==MAT_BOARDS || id==MAT_CRATE) glow+=base*.55;
        }
        if(id==MAT_WATER) glow+=vec3(.05,.24,.31);
    }
    // Whatever follows the ground leans with it. Walls and level things have a constant lift.
    float turn=toRight.x*toTop.z-toRight.z*toTop.x;
    if(id!=MAT_BUILDING && n.y>.2 && abs(turn)>1e-12){
        vec2 slope=vec2(climb.x*toTop.z-climb.y*toRight.z,climb.y*toRight.x-climb.x*toTop.x)/turn;
        n=normalize(vec3(n.x-slope.x*n.y,n.y,n.z-slope.y*n.y));
    }
    if(!night) overcast=clouds(pos.xz,air);
    float shade=shadowed(light,n);
    vec3 total=lit(linear(base),n,pos,shade,occlusion,gloss,f0)+linear(glow)*(mode==0?1.1:1.9)+linear(rgb*.8);
    color=finish(total,pos);
}
