/**
 * Rendered UI materials for the reliquary HUD.
 *
 * Every surface is a self-contained SVG image with real relief and lighting
 * (fractal-noise grain → diffuse shading → specular highlight), all lit by ONE
 * warm key light from the upper left (azimuth 225°). They are rasterised once
 * by the browser and reused, so animating them is cheap.
 *
 * These stand in for painted bitmap assets: when final art exists, swap the
 * exported data URLs for image paths that follow the same lighting rules.
 */

type Lit = {
  blur?: number;
  depth?: number;
  spec?: number;
  exp?: number;
  freq?: string;
  seed?: number;
  tex?: number;
  relief?: number;
  oct?: number;
};

const svg = (w: number, h: number, body: string) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`);

export const cssUrl = (src: string) => `url("${src}")`;

function lit(id: string, o: Lit = {}): string {
  const { blur = 1.4, depth = 3, spec = 0.8, exp = 20, freq = '.9', seed = 3, tex = 0.14, relief = 0.25, oct = 3 } = o;
  return `<filter id='${id}' x='-20%' y='-20%' width='140%' height='140%' color-interpolation-filters='sRGB'>
    <feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${oct}' seed='${seed}' result='n0'/>
    <feColorMatrix in='n0' type='matrix' values='.33 .33 .33 0 0 .33 .33 .33 0 0 .33 .33 .33 0 0 0 0 0 0 1' result='n'/>
    <feColorMatrix in='n0' type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .33 .33 .33 0 0' result='nA'/>
    <feComposite in='SourceGraphic' in2='n' operator='arithmetic' k1='${2 * tex}' k2='${1 - tex}' result='src'/>
    <feGaussianBlur in='SourceAlpha' stdDeviation='${blur}' result='b0'/>
    <feComposite in='b0' in2='nA' operator='arithmetic' k2='1' k3='${relief * 0.2}' result='b'/>
    <feDiffuseLighting in='b' surfaceScale='${depth}' diffuseConstant='1.3' lighting-color='#fff' result='d'><feDistantLight azimuth='225' elevation='48'/></feDiffuseLighting>
    <feSpecularLighting in='b' surfaceScale='${depth}' specularConstant='${spec}' specularExponent='${exp}' lighting-color='#ffe4b0' result='s'><feDistantLight azimuth='225' elevation='36'/></feSpecularLighting>
    <feComposite in='s' in2='SourceAlpha' operator='in' result='s2'/>
    <feComposite in='src' in2='d' operator='arithmetic' k1='1' result='m'/>
    <feComposite in='m' in2='s2' operator='arithmetic' k2='1' k3='1' result='l'/>
    <feComposite in='l' in2='SourceAlpha' operator='in'/></filter>`;
}

const BRASS = '#8c6a37';
const BRASS_LT = '#a7824a';
const WALNUT = '#2f1d13';
const brassF = (id: string, o: Lit = {}) =>
  lit(id, { blur: 1, depth: 2.4, spec: 1.15, exp: 22, freq: '.85', tex: 0.16, relief: 0.2, ...o });
const recessF = (id: string) => lit(id, { blur: 1.6, depth: -3.5, spec: 0.25, exp: 10, tex: 0.05, relief: 0 });
/** Card slots (x centres) and Skill Point gem sockets inside the 356×96 command tray. */
export const TRAY_W = 356;
export const TRAY_H = 96;
export const SLOT_X = [88, 178, 268];
export const GEM_X = [130, 154, 178, 202, 226];
/** Ability cards are framed at the card art's native 3:4. */
export const CARD_W = 77;
export const CARD_H = 100;
const CARD_BORDER = 4;

export function trayArt(W: number, H: number, opts: { slots?: number[]; holes?: number[] } = {}): string {
  const { slots = [], holes = [] } = opts;
  // A low walnut plinth: brass-capped crown moulding along the top, a brass
  // foot band, velvet-lined niches under each window, gems set in their own bezels.
  const top = (y: number, inset: number) => `M${inset},${y + 22} Q${W / 2},${y - 2} ${W - inset},${y + 22}`;
  const body = `${top(6, 8)} L${W - 5},${H - 12} Q${W - 5},${H - 3} ${W - 14},${H - 3} L14,${H - 3} Q5,${H - 3} 5,${H - 12} Z`;
  const niche = (x: number) => `M${x - 41},62 L${x - 41},22 Q${x - 41},16 ${x - 35},16 L${x + 35},16 Q${x + 41},16 ${x + 41},22 L${x + 41},62 Z`;
  return svg(
    W,
    H,
    `<defs>${lit('wd', { blur: 2.4, depth: 4.5, spec: 0.3, exp: 14, freq: '.004 .18', seed: 8, tex: 0.45, relief: 0.5, oct: 4 })}
      ${brassF('br')}${brassF('br2', { depth: 1.6, spec: 1.4, exp: 30 })}${recessF('rc')}
      ${lit('vv', { blur: 2.2, depth: -4, spec: 0.12, exp: 8, freq: '1.6', seed: 4, tex: 0.3, relief: 0.6, oct: 2 })}
      <linearGradient id='sh' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#000' stop-opacity='.0'/><stop offset='1' stop-color='#000' stop-opacity='.45'/></linearGradient></defs>
    <path d='${body}' fill='${WALNUT}' filter='url(#wd)'/>
    <path d='${body}' fill='url(#sh)'/>
    ${slots.map((x) => `<path d='${niche(x)}' fill='#3c0d14' filter='url(#vv)'/>`).join('')}
    <path d='${top(6, 9)}' fill='none' stroke='${BRASS}' stroke-width='5.5' stroke-linecap='round' filter='url(#br)'/>
    <path d='${top(9.5, 12)}' fill='none' stroke='#1a0f08' stroke-width='1' opacity='.8'/>
    <rect x='8' y='${H - 9}' width='${W - 16}' height='5' rx='2.5' fill='${BRASS}' filter='url(#br)'/>
    ${holes.map((x) => `<circle cx='${x}' cy='${H - 21}' r='11.5' fill='${BRASS}' filter='url(#br2)'/><circle cx='${x}' cy='${H - 21}' r='8.6' fill='#0b0706' filter='url(#rc)'/>`).join('')}
    ${[16, W - 16].map((x) => `<circle cx='${x}' cy='${H - 30}' r='3' fill='${BRASS_LT}' filter='url(#br2)'/>`).join('')}`
  );
}

/** Brass frame around a 3:4 ability card; the art shows through the opening. */
export const CARD_FRAME = svg(
  CARD_W,
  CARD_H,
  `<defs>${brassF('br', { depth: 2.6 })}</defs>
  <path fill-rule='evenodd' fill='${BRASS}' filter='url(#br)' d='M0,4 Q0,0 4,0 L${CARD_W - 4},0 Q${CARD_W},0 ${CARD_W},4 L${CARD_W},${CARD_H - 4} Q${CARD_W},${CARD_H} ${CARD_W - 4},${CARD_H} L4,${CARD_H} Q0,${CARD_H} 0,${CARD_H - 4} Z M${CARD_BORDER},${CARD_BORDER} L${CARD_W - CARD_BORDER},${CARD_BORDER} L${CARD_W - CARD_BORDER},${CARD_H - CARD_BORDER} L${CARD_BORDER},${CARD_H - CARD_BORDER} Z'/>
  ${[[4.5, 4.5], [CARD_W - 4.5, 4.5], [4.5, CARD_H - 4.5], [CARD_W - 4.5, CARD_H - 4.5]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='2.6' fill='${BRASS_LT}' filter='url(#br)'/>`).join('')}`
);

/** A small brass socket set into a card's foot that holds its cost gem. */
export const PIP = svg(
  22,
  22,
  `<defs>${brassF('br', { depth: 2.2, spec: 1.3 })}${recessF('rc')}</defs>
  <circle cx='11' cy='11' r='10' fill='${BRASS}' filter='url(#br)'/>
  <circle cx='11' cy='11' r='7.4' fill='#0b0706' filter='url(#rc)'/>`
);

const ringArt = (d: number) =>
  svg(
    d,
    d,
    `<defs>${brassF('br', { depth: 2.6 })}</defs>
  <path fill-rule='evenodd' fill='${BRASS}' filter='url(#br)' d='M${d / 2},1 a${d / 2 - 1},${d / 2 - 1} 0 1 0 .01 0 Z M${d / 2},${d * 0.115} a${d * 0.385},${d * 0.385} 0 1 0 .01 0 Z'/>`
  );
export const RING64 = ringArt(64);
export const RING32 = ringArt(32);

const gemArt = (on: boolean) => // 18×18 viewBox, drawn at any size
  svg(
    18,
    18,
    `<defs><radialGradient id='g' cx='.42' cy='.38' r='.62'>${
      on
        ? "<stop offset='0' stop-color='#fff1c4'/><stop offset='.28' stop-color='#ffc35e'/><stop offset='.7' stop-color='#d9671c'/><stop offset='1' stop-color='#6e2508'/>"
        : "<stop offset='0' stop-color='#4a3a34'/><stop offset='.5' stop-color='#221714'/><stop offset='1' stop-color='#090505'/>"
    }</radialGradient></defs>
    <circle cx='9' cy='9' r='7.4' fill='url(#g)'/>
    <g stroke='${on ? '#fff3d0' : '#6a5a52'}' stroke-opacity='${on ? 0.35 : 0.25}' stroke-width='.6' fill='none'>
      <polygon points='9,4.2 13.2,6.6 13.2,11.4 9,13.8 4.8,11.4 4.8,6.6'/><path d='M9,1.6 9,4.2 M15.4,5.3 13.2,6.6 M15.4,12.7 13.2,11.4 M9,16.4 9,13.8 M2.6,12.7 4.8,11.4 M2.6,5.3 4.8,6.6'/></g>
    <ellipse cx='6.8' cy='5.9' rx='2' ry='1.2' fill='#fff' opacity='${on ? 0.85 : 0.22}' transform='rotate(-30 6.8 5.9)'/>`
  );
export const GEM_ON = gemArt(true);
export const GEM_OFF = gemArt(false);

/** Brass medallion that carries the ultimate's turns-to-ready numeral. */
export const MEDAL = svg(
  36,
  36,
  `<defs>${brassF('br', { depth: 2.4, spec: 1.3 })}${recessF('rc')}</defs>
  <circle cx='18' cy='18' r='16.5' fill='${BRASS}' filter='url(#br)'/>
  <circle cx='18' cy='18' r='12.2' fill='#1b120d' filter='url(#rc)'/>`
);

/** A scroll's rolled edge (tiles horizontally) and the brass finial that caps it. */
export const ROLL = svg(
  48,
  16,
  `<defs><linearGradient id='c' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#7a5a32'/><stop offset='.18' stop-color='#d9c398'/><stop offset='.38' stop-color='#f6ead0'/><stop offset='.62' stop-color='#cfb283'/><stop offset='.86' stop-color='#7d5d34'/><stop offset='1' stop-color='#3e2a14'/></linearGradient>
  <filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.02 .9' numOctaves='2' seed='3'/><feColorMatrix values='0 0 0 0 .3  0 0 0 0 .2  0 0 0 0 .1  0 0 0 .22 0'/></filter></defs>
  <rect width='48' height='16' fill='url(#c)'/><rect width='48' height='16' filter='url(#n)'/>
  <path d='M0,11.5 Q24,9.5 48,11.5' stroke='#5c4222' stroke-opacity='.35' stroke-width='.7' fill='none'/>`
);
export const FINIAL = svg(
  14,
  24,
  `<defs>${brassF('br', { depth: 2.2, spec: 1.3, exp: 26 })}</defs>
  <rect x='7' y='5' width='7' height='14' rx='1.5' fill='${BRASS}' filter='url(#br)'/>
  <ellipse cx='7' cy='12' rx='5.4' ry='9.6' fill='${BRASS}' filter='url(#br)'/>
  <circle cx='2.4' cy='12' r='2.2' fill='${BRASS_LT}' filter='url(#br)'/>`
);

export const PARCHMENT = cssUrl(
  svg(
    420,
    320,
    `<defs><filter id='p' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.012 .05' numOctaves='4' seed='5'/><feColorMatrix values='0 0 0 0 .44  0 0 0 0 .33  0 0 0 0 .18  0 0 0 .3 0'/></filter>
  <filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='2'/><feColorMatrix values='0 0 0 0 .3  0 0 0 0 .22  0 0 0 0 .12  0 0 0 .18 0'/></filter>
  <radialGradient id='v' cx='.5' cy='.45' r='.75'><stop offset='.55' stop-color='#a07c48' stop-opacity='0'/><stop offset='1' stop-color='#7a5428' stop-opacity='.45'/></radialGradient></defs>
  <rect width='420' height='320' fill='#ead9b4'/><rect width='420' height='320' filter='url(#p)'/><rect width='420' height='320' filter='url(#f)'/><rect width='420' height='320' fill='url(#v)'/>`
  )
);

const plateArt = (w: number, h: number, iron: boolean) =>
  svg(
    w,
    h,
    `<defs>${brassF('br', { depth: 2.8 })}</defs>
  <rect x='1' y='1' width='${w - 2}' height='${h - 2}' rx='6' fill='${iron ? '#2b2522' : BRASS_LT}' filter='url(#br)'/>
  <rect x='6' y='6' width='${w - 12}' height='${h - 12}' rx='3' fill='none' stroke='${iron ? '#0d0b0a' : '#5a4120'}' stroke-width='1'/>
  ${[
    [9, 9],
    [w - 9, 9],
    [9, h - 9],
    [w - 9, h - 9]
  ]
    .map(([x, y]) => `<circle cx='${x}' cy='${y}' r='1.8' fill='${iron ? '#4a403a' : '#c9a463'}' filter='url(#br)'/>`)
    .join('')}`
  );

const plateCache = new Map<string, string>();
/** Dress a button as an engraved brass (or blackened iron) plate sized to its own box. */
export function dressPlate(el: HTMLElement, iron = false) {
  const w = Math.round(el.offsetWidth);
  const h = Math.round(el.offsetHeight);
  if (!w || !h) return;
  const key = `${w}x${h}${iron ? 'i' : ''}`;
  if (!plateCache.has(key)) plateCache.set(key, cssUrl(plateArt(w, h, iron)));
  el.style.backgroundImage = plateCache.get(key)!;
}

export const TRAY_BATTLE = trayArt(TRAY_W, TRAY_H, { slots: SLOT_X, holes: GEM_X });
