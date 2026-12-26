"""Draw the traffic sign atlas: python3 tools/verkehr.py (from the repository root)."""
W=320
cells=[]
def cell(i,body,sx=1,sy=1): cells.append(f'<g transform="translate({i%5*W} {i//5*W})"><g transform="translate(160 160) scale({sx} {sy})">{body}</g></g>')
F='font-family="DIN Alternate,Bahnschrift,Arial Narrow,Arial,sans-serif" font-weight="bold" text-anchor="middle"'
def T(t,x,y,s,f,extra=''): return f'<text x="{x}" y="{y}" font-size="{s}" fill="{f}" {extra}>{t}</text>'
R,B,Y,K,Wh='#c1121c','#154889','#f6b600','#111','#fff'
import math
def octo(r): return ' '.join(f'{r*math.cos(math.pi/8+k*math.pi/4):.1f},{r*math.sin(math.pi/8+k*math.pi/4):.1f}' for k in range(8))
cell(0,f'<polygon points="{octo(166)}" fill="#fff"/><polygon points="{octo(156)}" fill="{R}"/>'+T('STOP',0,38,108,Wh))
cell(1,f'<path d="M-140-118H140L0 126Z" stroke="{R}" stroke-width="28" stroke-linejoin="round" fill="#fff"/><path d="M-126-110H126L0 109Z" stroke="{R}" stroke-width="30" stroke-linejoin="round" fill="#fff"/>')
cell(2,f'<g transform="rotate(45)"><rect x="-108" y="-108" width="216" height="216" rx="12" fill="#fff" stroke="{K}" stroke-width="5"/><rect x="-74" y="-74" width="148" height="148" fill="{Y}" stroke="{K}" stroke-width="5"/></g>')
for i,v in((3,50),(4,30),(5,20),(6,70)): cell(i,f'<circle r="154" fill="#fff"/><circle r="131" fill="#fff" stroke="{R}" stroke-width="36"/>'+T(v,0,58,164,K))
# 7 one-way: 84 x 30 cm
cell(7,f'<rect x="-420" y="-150" width="840" height="300" rx="24" fill="#fff"/><rect x="-408" y="-138" width="816" height="276" rx="16" fill="{B}"/><path d="M-370 0L-250-105V-62H370V62H-250V105Z" fill="#fff"/>'+T('Einbahnstraße',55,27,82,K),310/840,310/300)
cell(8,f'<circle r="156" fill="#fff"/><circle r="148" fill="{R}"/><rect x="-112" y="-26" width="224" height="52" fill="#fff"/>')
# 9 living street, 90 x 60
cell(9,f'<rect x="-225" y="-150" width="450" height="300" rx="16" fill="#fff"/><rect x="-216" y="-141" width="432" height="282" rx="10" fill="{B}"/><g fill="#fff"><path d="M60 40V-60L130-112 200-60V40Z"/><circle cx="-150" cy="-88" r="21"/><path d="M-172-62h44l20 55-14 6-14-32v45l12 85h-22l-14-72-14 72h-22l12-85v-45l-20 34-12-8Z"/><circle cx="-62" cy="-22" r="15"/><path d="M-78-3h32l16 33-10 6-12-18v28l22 48-15 7-20-44-20 44-15-7 20-48V22l-14 16-9-8Z"/><circle cx="5" cy="84" r="13" /><path d="M66 92l14-30h70l22 30h22v28H60V92Z"/></g><path d="M112 40V-22h36V40Z" fill="{B}"/>',310/450,310/300)
cell(10,f'<rect x="-154" y="-154" width="308" height="308" rx="16" fill="#fff"/><rect x="-146" y="-146" width="292" height="292" rx="10" fill="{B}"/><path d="M0-122L122 104H-122Z" fill="#fff"/><g fill="{K}"><circle cx="6" cy="-62" r="15"/><path d="M-8-44h24l16 38 20 12-6 12-27-14-7-14-2 34 28 54-15 8-31-56-20 58-16-6 22-68 2-32-13 13-8 26-13-4 9-33Z"/><path d="M-92 92l12-22h26l-10 22zm52 0 8-22h26l-6 22zm52 0-3-22h26l5 22zm52 0-8-22h22l12 22z"/></g>')
cell(11,f'<circle r="156" fill="{Y}"/><circle r="138" fill="{Y}" stroke="#00694b" stroke-width="24"/>'+T('H',0,72,204,'#00694b'))
cell(12,f'<rect x="-154" y="-154" width="308" height="308" rx="16" fill="#fff"/><rect x="-146" y="-146" width="292" height="292" rx="10" fill="{B}"/>'+T('P',0,90,250,Wh))
cell(13,f'<circle r="156" fill="#fff"/><circle r="148" fill="{B}"/><path transform="rotate(45)" d="M-112-24H26V-74L118 0 26 74V24H-112Z" fill="#fff"/>')
cell(14,f'<circle r="156" fill="#fff"/><circle r="148" fill="{B}"/><path d="M52 112H20V34Q20 22 8 22H-46V60L-116 6-46-48V-10H20V-52H-14L36-122 86-52H52Z" fill="#fff"/>')
# 15 pedestrian zone with bicycle supplement, 66 x 90
cell(15,f'<rect x="-160" y="-218" width="320" height="308" rx="14" fill="#fff"/><circle cy="-92" r="104" fill="{B}"/><g fill="#fff" transform="translate(0 -92)"><circle cx="-16" cy="-70" r="14"/><path d="M-32-52h30l20 40-10 7-16-24v36l20 68-16 5-19-58-19 58-16-5 18-68v-36l-10 20-11-6Z"/><circle cx="40" cy="-22" r="11"/><path d="M28-8h24l8 24-6 32-6 26H34l-6-26-8-28Z"/></g>'+T('ZONE',0,72,50,K)+f'<rect x="-156" y="104" width="312" height="110" rx="10" fill="#fff" stroke="{K}" stroke-width="6"/>'+T('Radfahrer frei',0,174,46,K),310/320,310/436)
def board(ahead,sub,left,right,bend):
    o=f'<rect x="-450" y="-315" width="900" height="630" rx="26" fill="{K}"/><rect x="-440" y="-305" width="880" height="610" rx="18" fill="{Y}"/>'
    o+=f'<path d="M0 270V-60" stroke="{K}" stroke-width="42" fill="none"/><path d="M0-130L-58-50H58Z" fill="{K}"/>'
    o+=f'<path d="M-20 160H-150" stroke="{K}" stroke-width="{34 if bend<0 else 22}"/><path d="M-215 160L-140 {110}V210Z" fill="{K}"/>'
    o+=f'<path d="M20 160H150" stroke="{K}" stroke-width="{34 if bend>0 else 22}"/><path d="M215 160L140 110V210Z" fill="{K}"/>'
    o+=T(ahead,0,-218,88,K)+T(sub,40,-150 if False else -138,70,K,'dx="110"')
    o+=f'<rect x="-330" y="-190" width="150" height="80" rx="10" fill="{Y}" stroke="{K}" stroke-width="8"/>'+T('B 11',-255,-128,60,K)
    for x,t in((-312,left),(312,right)):
        o+=(f'<rect x="{x-52}" y="0" width="104" height="104" rx="10" fill="{B}" stroke="#fff" stroke-width="6"/>'+T('P',x,84,92,Wh)) if t=='P' else (f'<rect x="{x-112}" y="14" width="224" height="78" rx="8" fill="#fff" stroke="{K}" stroke-width="5"/>'+T(t,x,73,58,K))
    return o
cell(16,board('Königsdorf','Kochel','Zentrum','P',-1),310/900,310/630)
cell(17,board('Wolfratshausen','München','P','Zentrum',1),310/900,310/630)
for i,t in((18,'Karl-Lederer-Platz'),(19,'Graslitzer Straße')): cell(i,f'<rect x="-675" y="-135" width="1350" height="270" rx="26" fill="#fff"/><rect x="-660" y="-120" width="1320" height="240" rx="18" fill="{B}"/>'+T(t,0,52,150,Wh),310/1350,310/270)
# 20 shared foot and cycle path (Zeichen 240), 21 cycle path (237), 22 bicycle painted on the ground
bike=lambda c:f'<g fill="none" stroke="{c}" stroke-width="11"><circle cx="-52" cy="30" r="38"/><circle cx="52" cy="30" r="38"/><path d="M-52 30L-22-26H34L52 30M-22-26L4 30H-52M4 30L34-26M-30-42H-10M34-26L28-46H46" stroke-linejoin="round" stroke-linecap="round"/></g>'
walk='<g fill="#fff"><circle cx="-14" cy="-60" r="13"/><path d="M-26-44h26l18 38-9 6-15-24v34l16 52-15 5-18-50-18 50-15-5 17-52v-28l-10 18-11-6Z"/><circle cx="34" cy="-22" r="10"/><path d="M24-8h22l12 26-9 5-8-14v18l8 32-11 3-8-28-8 28-11-3 9-32Z"/></g>'
cell(20,f'<circle r="156" fill="#fff"/><circle r="148" fill="{B}"/><g transform="translate(6 -56) scale(.82)">{walk}</g><path d="M-128 6H128" stroke="#fff" stroke-width="8"/><g transform="translate(0 62) scale(.86)">{bike("#fff")}</g>')
cell(21,f'<circle r="156" fill="#fff"/><circle r="148" fill="{B}"/><g transform="translate(0 10) scale(1.25)">{bike("#fff")}</g>')
cell(22,f'<g transform="scale(1.5)">{bike("#fff")}</g>')
open('verkehr.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1600" viewBox="0 0 1600 1600">\n<!-- Simplified StVO signs, 5 x 5 cells of 320. Each design is stretched to fill its cell. -->\n<g {F}>\n'+'\n'.join(cells)+'\n</g></svg>\n')
