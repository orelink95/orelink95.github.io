/* The drawings of an open book's pages (scripts/book-pages.js), made from a seed: the same book
   always gets the same stains. Needs book-art.js and scroll-shapes.js.
     PAPERS, WEAR       [name, paper, ink, second colour, rulings]; the damage a page can have
     wear, marble       canvas paintings (data URLs): the damage over a page, a marbled endpaper
     border, ornament, initial, stamp   SVG
   Look: styles/book-pages.css. */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const { rng, H, N, F, hex, mix, S } = ATH.bookArt.kit;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const PAPERS = {
    cream: ['Cream', '#ece3cf', '#2b211a', '#7a5a34'], white: ['White', '#f4f2ea', '#1f1f22', '#5d5a55'], yellowed: ['Yellowed', '#e3cf9f', '#33240f', '#7d5a22'], grey: ['Grey', '#d3d1c9', '#232426', '#5a5a58'],
    pulp: ['Pulp', '#d9c9a6', '#2c2119', '#7a5b3a'], vellum: ['Dark vellum', '#2a2130', '#e4d7b8', '#c9a45c'], ruled: ['Ruled', '#eee8d6', '#26314d', '#6f695d', 'ruled'], squared: ['Squared', '#ece8d9', '#28304a', '#6f695d', 'squared'],
};
const isDark = id => { const [r, g, b] = hex(PAPERS[id][1]); return r * .3 + g * .59 + b * .11 < 110; };
// The lines of a ruled or squared sheet, lh = the height of a line of text, y = where the first one starts
function rulings(kind, lh, y = 0) {
    const at = (n, dir = '') => `linear-gradient(${dir}transparent ${n - 1}px, rgb(70 105 150 / ${kind === 'ruled' ? .3 : .2}) 0)`;
    return kind === 'ruled' ? `${at(lh)} 0 ${y}px / 100% ${lh}px` : kind === 'squared' ? `${at(lh / 2)} 0 ${y}px / 100% ${lh / 2}px, ${at(lh / 2, '90deg, ')} 0 0 / ${lh / 2}px 100%` : '';
}

/* ---------- The damage, painted over a page of w x h (flip: a left page, its outer edge on the left) ---------- */
const once = new Map(), kept = (key, make) => { if (!once.has(key)) once.set(key, make()); return once.get(key); };
function wear(kind, w, h, seed, paper, flip) {
  const z = .7;   // painted a little smaller than it is shown
  const c=document.createElement('canvas');c.width=Math.round(w*z);c.height=Math.round(h*z);const x=c.getContext('2d'),im=x.createImageData(c.width,c.height),d=im.data,s=rng(seed)()*999|0,under=mix(hex(paper),[60,42,24],.5);
  const blots=[];const r=rng(seed+'b');for(let i=0;i<(kind==='worn'?3:kind==='battered'?6:0);i++)blots.push([r()*w,r()*h,26+r()*44,.6+r()*.6]);
  for(let q=0;q<c.height;q++)for(let p=0;p<c.width;p++){const a=p/z,b=q/z,A=flip?a:w-1-a,i=(q*c.width+p)*4;   // A: from the outer edge
    let col=[92,58,22],al=0;const e=Math.min(A,b,h-1-b),n=F(a/46,b/46,s,4),f=F(a/11,b/11,s+5,3);
    al=.3*Math.exp(-e/(20+50*n))*(kind==='none'?0:1);
    if(kind==='worn'||kind==='battered'){for(const [u,v,R,k] of blots){const D=Math.hypot(a-u,b-v)+(F(a/26,b/26,s+u|0,3)-.5)*26;const ring=Math.exp(-(((D-R)/2.6)**2))*.34+S(R,R-14,D)*.12;al+=ring*k*(.6+.8*n)}al+=S(.62,.72,F(a/5,b/5,s+9,2))*.1*n}
    if(kind==='water'){const L=h*.62+(F(a/90,3,s,3)-.5)*230;const D=b-L;al+=D>0?.13+.3*Math.exp(-D/7)+.08*f:.0;const L2=L+70+(n-.5)*50;al+=b>L2?.07+.2*Math.exp(-(b-L2)/5):0;col=[104,78,44]}
    if(kind==='battered'){const D=A+(h-1-b)-105-(f-.5)*26-(n-.5)*60;if(D<0){col=under;al=1}else if(D<3){col=[250,240,220];al=.8}else al+=.3*Math.exp(-(D-3)/8)}
    if(kind==='scorched'){const near=Math.min(A*1.15+(b*.09),(h-1-b)*1.05+A*.2,b*1.5+A*.42+46);const D=near-10-(n-.46)*88-(f-.5)*18;
      if(D<0){col=[13,9,8];al=1}else if(D<9){col=mix([18,10,6],[64,34,16],D/9);al=.97}else{al=Math.max(al,.93*Math.exp(-(D-9)/17));al=Math.max(al,.4*Math.exp(-(D-9)/60));col=mix([44,22,10],[120,72,28],S(0,60,D))}}
    if(kind==='clawed'){for(let k=0;k<4;k++){const u=a+b*.42-w*.38-k*46-(F(b/40,k,s,2)-.5)*16,t=(b-h*.1-k*12)/(h*.66);if(t>0&&t<1){const W=7*Math.sin(Math.PI*t)**.6*(.7+f*.6);const D=Math.abs(u)-W;if(D<0){col=under;al=u>W-2.5?1:.96;if(u<-W+3)col=mix(under,[20,12,8],.6)}else if(D<2){col=[252,244,226];al=.75}}}}
    d[i]=col[0];d[i+1]=col[1];d[i+2]=col[2];d[i+3]=Math.min(1,al)*255}
  x.putImageData(im,0,0);return c.toDataURL('image/webp',.9)}

/* ---------- Marbled endpapers ---------- */
const MARBLES = {
    red: ['Red and blue', ['#6f2b27', '#24404f', '#b8965a', '#33282a', '#8d4a38', '#3f5a55', '#cbb485']], blue: ['Blue', ['#1f3350', '#c9bfa0', '#2f5674', '#16202f', '#7d93a0', '#8a6a3a']],
    green: ['Green', ['#24402f', '#c8b98a', '#4b6a4a', '#17241d', '#8a7a3e', '#6f2f2a']], brown: ['Brown', ['#4a2f20', '#c9ab78', '#7a5232', '#241710', '#96653c', '#d8c69c']],
    violet: ['Violet', ['#3a2550', '#c2a86a', '#5d3f78', '#1a1224', '#8a6f9c', '#2f4460']], black: ['Black and gold', ['#17151a', '#a98a4a', '#2c2830', '#0c0b0e', '#5b4a2a', '#3a3440']],
};
function marble(w, h, seed, pal) {
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),im=x.createImageData(w,h),d=im.data,s=rng(seed)()*999|0,P=pal.map(hex);
  for(let b=0;b<h;b++)for(let a=0;a<w;a++){const comb=Math.abs(((a/21+.18*F(a/40,b/40,s,2))%1)-.5)*2,v=b/13+comb*2.1+F(a/80,b/80,s+3,3)*4+F(a/14,b/14,s+6,2)*.5,q=((v%P.length)+P.length)%P.length,k=Math.floor(q),t=q-k,edge=S(.0,.07,t);
    const col=mix(mix(P[k],P[(k+P.length-1)%P.length],1-edge),[255,246,220],t>.05&&t<.09?.35:0),g=(H(a,b,s)-.5)*12;const i=(b*w+a)*4;for(let z=0;z<3;z++)d[i+z]=col[z]+g;d[i+3]=255}
  x.putImageData(im,0,0);return c.toDataURL('image/webp',.9)}

/* ---------- Borders, ornaments, initials ---------- */
function border(kind,w,h,c,c2){if(kind==='none')return '';const L=(i,sw)=>`<rect x="${i}" y="${i}" width="${w-2*i}" height="${h-2*i}" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
  if(kind==='rule')return `<svg class="bp__border" aria-hidden="true" viewBox="0 0 ${w} ${h}">${L(1,1.1)}</svg>`;
  if(kind==='double')return `<svg class="bp__border" aria-hidden="true" viewBox="0 0 ${w} ${h}">${L(1.5,2.2)}${L(6.5,.8)}</svg>`;
  const G=46,corner=`<g fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round"><path d="M4 ${G+34}V${G}C4 18 18 4 ${G} 4H${G+34}"/><path d="M4 ${G}C22 ${G} 34 40 33 27C32 17 18 17 18 27C18 33 25 34 26 28M${G} 4C${G} 22 40 34 27 33"/><path d="M12 ${G+26}C12 ${G+10} 22 ${G+8} 30 ${G}C${G} ${G-6} ${G+8} 22 ${G+10} 14 ${G+14} 12 ${G+26} 12 ${G+26} 12"/><path d="M34 34L52 52" stroke-width="1"/></g><path d="M44 44c10-2 14 4 13 13-9 1-15-3-13-13z" fill="${c2}"/><circle cx="60" cy="60" r="1.8" fill="${c}"/><circle cx="5" cy="5" r="3" fill="${c2}" stroke="${c}"/>`;
  const at=(x,y,a,b)=>`<g transform="translate(${x} ${y}) scale(${a} ${b})">${corner}</g>`,e=G+34;
  const side=`<g stroke="${c}" stroke-width="1.5"><path d="M${e} 4H${w/2-50}M${w/2+50} 4H${w-e}M${e} ${h-4}H${w/2-50}M${w/2+50} ${h-4}H${w-e}M4 ${e}V${h-e}M${w-4} ${e}V${h-e}"/></g><g stroke="${c}" stroke-width=".7"><path d="M${e} 12H${w/2-50}M${w/2+50} 12H${w-e}M${e} ${h-12}H${w/2-50}M${w/2+50} ${h-12}H${w-e}M12 ${e-8}V${h-e+8}M${w-12} ${e-8}V${h-e+8}"/></g>`;
  const mid=y=>ATH.scrollShapes.fleuron(w/2,y,1.05,c,c2);
  return `<svg class="bp__border" aria-hidden="true" viewBox="0 0 ${w} ${h}">${side}${at(0,0,1,1)}${at(w,0,-1,1)}${at(0,h,1,-1)}${at(w,h,-1,-1)}${mid(8)}${mid(h-8)}</svg>`}
const ORNAMENTS = {
    leaf: ['Leaf', (c, c2) => `<span style="color:${c2}">\u2767</span>`],
    vine: ['Vine', (c, c2) => `<svg viewBox="-46 -10 92 20">${ATH.scrollShapes.fleuron(0, 0, 1, c, c2)}</svg>`],
    rule: ['Rule', (c, c2) => `<svg viewBox="0 0 92 20"><path d="M6 10H38M54 10H86" stroke="${c}"/><path d="M46 5l5 5-5 5-5-5z" fill="${c2}"/></svg>`],
    stars: ['Stars', c => `<svg viewBox="0 0 92 20">${[22, 46, 70].map(x => `<path d="M${x} 5v10M${x - 4.3} 7.500l8.600 5M${x - 4.3} 12.500l8.600-5" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`).join('')}</svg>`],
    moons: ['Moons', (c, c2) => `<svg viewBox="0 0 92 20"><circle cx="46" cy="10" r="5.500" fill="${c2}"/><path d="M31 4a6 6 0 1 0 0 12 8 8 0 0 1 0-12zM61 4a6 6 0 1 1 0 12 8 8 0 0 0 0-12z" fill="${c}"/></svg>`],
    wave: ['Wave', c => `<svg viewBox="0 0 92 20"><path d="M11 10q5-7 10 0t10 0 10 0 10 0 10 0 10 0 10 0" fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/></svg>`],
};
const ornament = (id, c, c2) => `<span class="bk-orn" aria-hidden="true">${(ORNAMENTS[id] || ORNAMENTS.leaf)[1](c, c2)}</span>`;
function initial(l, [bg,bg2,gold,ink],font='Cinzel'){const vine=(x,y,r)=>`<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0C8-16 24-15 25-4S12 7 12-2 19-6 19-3M6-7C0-14 2-21 9-22" fill="none" stroke="${gold}" stroke-width="1.5" stroke-linecap="round"/><path d="M9-22c5-3 9 0 9 4-5 2-9 0-9-4zM25-4c5 0 7 4 5 8-4-1-7-4-5-8z" fill="${bg2}" stroke="${gold}" stroke-width=".6"/><circle cx="3" cy="-13" r="1.7" fill="${gold}"/></g>`;
  return `<svg class="bk-ini" viewBox="0 0 100 100" role="img" aria-label="${l}"><rect width="100" height="100" fill="${gold}"/><rect x="3" y="3" width="94" height="94" fill="${ink}"/><rect x="5.500" y="5.500" width="89" height="89" fill="${bg}"/>${vine(9,40,0)}${vine(91,60,180)}${vine(60,9,90)}${vine(40,91,270)}${[[12,12],[88,12],[12,88],[88,88]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.2" fill="${gold}"/>`).join('')}<text x="50" y="74" text-anchor="middle" font-family="${font}" font-weight="700" font-size="68" fill="${gold}" stroke="${ink}" stroke-width="3" paint-order="stroke">${l}</text></svg>`}

/* ---------- Library stamps: { top, bottom, line1, line2, colour, shape } ---------- */
let uid = 0;
function stamp({ top = '', bottom = '', line1 = '', line2 = '', colour, shape }) {
    const i = `bst${++uid}`, c = /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : '#3f3a86', oval = shape === 'oval', rect = shape === 'rect', rx = oval ? 98 : 75, W = rx + 5, hh = rect ? 52 : 80;
    // (a long text is set smaller, so that it stays on its line)
    const fit = (s, room, size) => f1(Math.min(size, room / Math.max(1, [...s].length) / .86));
    const text = (s, y, room, size) => s ? `<text y="${y}" font-size="${fit(s, room, size)}">${esc(s)}</text>` : '';
    const arc = (id, r, sweep) => `<path id="${i}${id}" d="M${-r - rx + 75} 0A${r + rx - 75} ${r} 0 0 ${sweep} ${r + rx - 75} 0"/>`;
    const round = (s, id, size) => s ? `<text font-size="${fit(s, oval ? 185 : 150, size)}" letter-spacing="1.2"><textPath href="#${i}${id}" startOffset="50%">${esc(s)}</textPath></text>` : '';
    const body = rect
        ? `<rect x="-94" y="-46" width="188" height="92" rx="5" fill="none" stroke="${c}" stroke-width="3"/><rect x="-89" y="-41" width="178" height="82" rx="2" fill="none" stroke="${c}"/>${text(top, -24, 160, 12)}${text(line1, line2 ? -3 : 6, 160, 17)}${text(line2, 16, 160, 15)}${text(bottom, 34, 160, 11)}`
        : `<ellipse rx="${rx}" ry="75" fill="none" stroke="${c}" stroke-width="3"/><ellipse rx="${rx - 5}" ry="70" fill="none" stroke="${c}"/><ellipse rx="${rx - 31}" ry="44" fill="none" stroke="${c}" stroke-width="1.5"/>${round(top, 'a', 12.5)}${round(bottom, 'b', 11)}${text(line1, line2 ? -5 : 5, oval ? 115 : 74, 14)}${text(line2, 14, oval ? 115 : 74, 15)}${line1 || line2 ? `<path d="M-26 23H26M-26-24H26" stroke="${c}"/>` : ''}`;
    return `<svg class="bk-stamp bk-stamp--${rect ? 'rect' : oval ? 'oval' : 'round'}" viewBox="${rect ? '-98 -50 196 100' : `${-W} -80 ${2 * W} ${2 * hh}`}" role="img" aria-label="${esc(`Stamp: ${[top, line1, line2, bottom].filter(Boolean).join(', ')}`)}"><defs><filter id="${i}f" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence baseFrequency=".09" numOctaves="3" seed="${uid % 9 + 2}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -5.5 3.5"/><feComposite in="SourceGraphic" operator="in"/></filter>${arc('a', 54, 1)}${arc('b', 62, 0)}</defs><g filter="url(#${i}f)" fill="${c}" text-anchor="middle" font-family="Cinzel, serif" font-weight="700">${body}</g></svg>`;
}
const f1 = v => +v.toFixed(1);

ATH.pageArt = {
    PAPERS, MARBLES, ORNAMENTS, isDark, rulings, border, ornament, initial, stamp,
    wear: (...a) => kept(a.join(), () => wear(...a)),
    marble: (w, h, seed, id) => kept(['m', w, h, seed, id].join(), () => marble(w, h, seed, (MARBLES[id] || MARBLES.red)[1])),
};
})(window.Athenaeum);
