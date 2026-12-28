// Own drawings for the kinds of places, on 24 by 24 points.
const SHAPES={
  city:'M4 20h16M6 20V10M12 20V10M18 20V10M3 9l9-5 9 5Z',
  church:'M12 3v7M9 5.5h6M6 21v-7l6-4 6 4v7Z',
  school:'M2 9l10-5 10 5-10 5ZM6 11.5V17c3 3 9 3 12 0v-5.5',
  shop:'M5 8h14l1 12H4ZM8.5 10V7a3.5 3.5 0 0 1 7 0v3',
  grocery:'M3 9h18l-2.5 11h-13ZM8 9l3-6M16 9l-3-6',
  food:'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-4 6-3 10h3',
  health:'M12 5v14M5 12h14',
  sport:'M12 3a9 9 0 1 0 .01 0M5 6c5 3 5 9 0 12M19 6c-5 3-5 9 0 12',
  fitness:'M7 7v10M17 7v10M3.5 9.5v5M20.5 9.5v5M7 12h10',
  swim:'M3 10q3-4 6 0t6 0 6 0M3 16q3-4 6 0t6 0 6 0',
  play:'M4 21 8 4h8l4 17M10 4v11M14 4v11M9.5 15h5',
  home:'M4 11l8-7 8 7M6 10v10h12V10',
  bus:'M5 4h14v13H5ZM5 11h14M8 17v3M16 17v3',
  transport:'M4 17v-5l2-5h12l2 5v5ZM4 12h16M7 17v2M17 17v2'
}
const KINDS_WITH_ICON={'Church':'church','Bus stop':'bus'}

export function drawIcon({kind,more}){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'), path=document.createElementNS('http://www.w3.org/2000/svg','path')
  svg.setAttribute('viewBox','0 0 24 24')
  path.setAttribute('d',SHAPES[KINDS_WITH_ICON[kind] ?? more.kind] ?? SHAPES.city)
  svg.append(path)
  return svg
}
