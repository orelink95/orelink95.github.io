/* =====================================================================
   SIGIL ENGINE  —  magic circles and their grimoire folio
   ---------------------------------------------------------------------
   Shared by the Sigil Maker (sigil-maker.html) and the admin dashboard
   (Folios, data/folios.json). No page code here: data tables, the seeded
   generator, the SVG / canvas renderers, the lore text and the book export.

       const S = Athenaeum.sigil;
       S.generate(seed, archetypeId, purposeId)   -> rings
       S.validState(recipe) / S.normalise(recipe) -> a "Save recipe" file, checked and completed
       S.sceneSVG(state, {mode, bg, anim})        -> SVG markup of the circle
       S.buildLore(state)                         -> the generated text of the book (state.flavour: historical | fantasy)
       S.loreOf(state, folio)                     -> the same, with a folio's flavour, school and own words
       S.applyText(lore, folio.text)              -> with the DM's own words
       S.renderBook(state, scale, {which, cover, text}) -> canvas of the open book
       S.bookPDF(state, {layout, text}) / S.bookPNG(state, {text}) / S.platePNG(state) -> Blob
       S.playersCopy(state, gaps)                 -> the circle with chosen signs and rings missing, and nothing in it that tells which
       S.stateCanvas(state, size, {state, mode, bg}) -> canvas of the circle dormant | active | spent
       S.sceneSVG(state, {trace: seconds})        -> the circle draws itself, ring by ring
       S.registerFont({id, name, b64, mime, lower})  -> an uploaded alphabet
       S.BOOK_COLOURS / S.bookColours(state, folio)  -> the 12 colours of the binding and the initial
   ===================================================================== */
(function (root) {
'use strict';
/* =====================================================================
   RANDOMNESS (seeded)
   ===================================================================== */
function hashStr(s){
  let h1=1779033703,h2=3144134277,h3=1013904242,h4=2773480762;
  for(let i=0;i<s.length;i++){const k=s.charCodeAt(i);
    h1=h2^Math.imul(h1^k,597399067);h2=h3^Math.imul(h2^k,2869860233);
    h3=h4^Math.imul(h3^k,951274213);h4=h1^Math.imul(h4^k,2716044179);}
  h1=Math.imul(h3^(h1>>>18),597399067);h2=Math.imul(h4^(h2>>>22),2869860233);
  h3=Math.imul(h1^(h3>>>17),951274213);h4=Math.imul(h2^(h4>>>19),2716044179);
  return (h1^h2^h3^h4)>>>0;
}
function makeRng(seedStr){
  let a=hashStr(String(seedStr));
  const next=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
  return {
    next,
    int:(lo,hi)=>lo+Math.floor(next()*(hi-lo+1)),
    pick:arr=>arr[Math.floor(next()*arr.length)],
    chance:p=>next()<p,
  };
}
const SEED_WORDS=['VERDANT','AUREATE','UMBRAL','SOLAR','LUNAR','OCCULT','ASHEN','GILDED','HOLLOW','ELDER','SABLE','ARGENT','BRAMBLE','HALLOWED','SUNKEN','THORNED','VESPER','EMBER','MOSSBOUND','IRON'];
function randomSeed(){
  const w=SEED_WORDS[Math.floor(Math.random()*SEED_WORDS.length)];
  const h=Math.floor(Math.random()*0xFFFF).toString(16).toUpperCase().padStart(4,'0');
  return `${w}-${h}`;
}

/* =====================================================================
   SCRIPTS & GLYPH SETS
   ===================================================================== */
const FONTS = {
  latin:'Cinzel, "Noto Sans Symbols 2", Georgia, serif',
  runic:'"Noto Sans Runic", "Segoe UI Historic", sans-serif',
  ogham:'"Noto Sans Ogham", "Segoe UI Historic", sans-serif',
  greek:'"EB Garamond", "Noto Sans Symbols 2", Georgia, serif',
  sym:'"Noto Sans Symbols", "Noto Sans Symbols 2", "Segoe UI Symbol", sans-serif'
};
const g = (s)=>s.split('|').map(x=>{const [c,n]=x.split(':');return {c,n};});
const AZ='ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c=>({c,n:c}));
const SETS_RAW = {
  latin:{label:'Roman capitals', plural:'Roman letters', lore:'Roman capitals', font:FONTS.latin, alphabet:true, base:'latin', adv:.80, sep:'·', rep:'✠',
    glyphs:'ABCDEFGHIKLMNOPQRSTVXYZ'.split('').map(c=>({c,n:c}))},
  uncial:{label:'Uncial', plural:'uncial letters', lore:'an uncial hand', font:'"Uncial Antiqua", Cinzel, "Noto Sans Symbols 2", serif', alphabet:true, base:'latin', adv:.86, sep:'·', rep:'✠', glyphs:AZ},
  blackletter:{label:'Blackletter', plural:'blackletter letters', lore:'a black gothic hand', font:'UnifrakturMaguntia, "Noto Sans Symbols 2", serif', alphabet:true, base:'latin', bookCase:true, adv:.58, sep:'·', rep:'✠', glyphs:AZ},
  manuscript:{label:'Bookhand', plural:'bookhand letters', lore:'a plain bookhand', font:'MedievalSharp, "Noto Sans Symbols 2", serif', alphabet:true, base:'latin', adv:.74, sep:'·', rep:'✠', glyphs:AZ},
  arcane:{label:'Arcane capitals', plural:'arcane capitals', lore:'arcane capitals', font:'Metamorphous, Cinzel, "Noto Sans Symbols 2", serif', alphabet:true, base:'latin', adv:.86, sep:'·', rep:'✠', glyphs:AZ},
  runic:{label:'Elder Futhark', plural:'runes', font:FONTS.runic, alphabet:true, adv:.62, sep:'᛫', rep:'᛬',
    glyphs:g('ᚠ:Fehu|ᚢ:Uruz|ᚦ:Thurisaz|ᚨ:Ansuz|ᚱ:Raidō|ᚲ:Kaunan|ᚷ:Gebō|ᚹ:Wunjō|ᚺ:Hagalaz|ᚾ:Naudiz|ᛁ:Īsaz|ᛃ:Jēra|ᛇ:Eihwaz|ᛈ:Perþ|ᛉ:Algiz|ᛊ:Sōwilō|ᛏ:Tīwaz|ᛒ:Berkanan|ᛖ:Ehwaz|ᛗ:Mannaz|ᛚ:Laguz|ᛜ:Ingwaz|ᛞ:Dagaz|ᛟ:Ōþila')},
  ogham:{label:'Ogham', plural:'ogham letters', font:FONTS.ogham, alphabet:true, adv:.78, sep:' ', rep:'᚜᚛',
    glyphs:g('ᚁ:Beith|ᚂ:Luis|ᚃ:Fearn|ᚄ:Sail|ᚅ:Nion|ᚆ:Úath|ᚇ:Dair|ᚈ:Tinne|ᚉ:Coll|ᚊ:Ceirt|ᚋ:Muin|ᚌ:Gort|ᚍ:nGéadal|ᚎ:Straif|ᚏ:Ruis|ᚐ:Ailm|ᚑ:Onn|ᚒ:Úr|ᚓ:Edad|ᚔ:Idad')},
  greek:{label:'Greek capitals', plural:'Greek letters', lore:'Greek capitals', font:FONTS.greek, alphabet:true, adv:.76, sep:'·', rep:'⁘',
    glyphs:g('Α:Alpha|Β:Beta|Γ:Gamma|Δ:Delta|Ε:Epsilon|Ζ:Zeta|Η:Eta|Θ:Theta|Ι:Iota|Κ:Kappa|Λ:Lambda|Μ:Mu|Ν:Nu|Ξ:Xi|Ο:Omicron|Π:Pi|Ρ:Rho|Σ:Sigma|Τ:Tau|Υ:Upsilon|Φ:Phi|Χ:Chi|Ψ:Psi|Ω:Omega')},
  glagolitic:{label:'Glagolitic', plural:'Glagolitic letters', lore:'Glagolitic letters', font:'"Noto Sans Glagolitic", "Segoe UI Historic", sans-serif', alphabet:true, adv:.82, sep:'·', rep:'⁘',
    glyphs:g('Ⰰ:Azŭ|Ⰱ:Buky|Ⰲ:Vědě|Ⰳ:Glagoli|Ⰴ:Dobro|Ⰵ:Jestŭ|Ⰶ:Živěte|Ⰷ:Dzělo|Ⰸ:Zemlja|Ⰹ:Iže|Ⰻ:I|Ⰼ:Djervĭ|Ⰽ:Kako|Ⰾ:Ljudije|Ⰿ:Myslite|Ⱀ:Našĭ|Ⱁ:Onŭ|Ⱂ:Pokoji|Ⱃ:Rĭci|Ⱄ:Slovo|Ⱅ:Tvrĭdo|Ⱆ:Ukŭ|Ⱇ:Frĭtŭ|Ⱈ:Xěrŭ|Ⱉ:Otŭ|Ⱋ:Šta|Ⱌ:Ci|Ⱍ:Črĭvĭ|Ⱎ:Ša|Ⱏ:Jerŭ|Ⱐ:Jerĭ|Ⱑ:Jatĭ|Ⱓ:Ju')},
  gothic:{label:'Gothic', plural:'Gothic letters', lore:'the Gothic letters of Wulfila', font:'"Noto Sans Gothic", "Segoe UI Historic", sans-serif', alphabet:true, adv:.74, sep:'·', rep:'⁘',
    glyphs:g('𐌰:Ahsa|𐌱:Bairkan|𐌲:Giba|𐌳:Dags|𐌴:Aíƕus|𐌵:Qaírþra|𐌶:Iuja|𐌷:Hagl|𐌸:Þiuþ|𐌹:Eis|𐌺:Kusma|𐌻:Lagus|𐌼:Manna|𐌽:Nauþs|𐌾:Jēr|𐌿:Ūrus|𐍀:Paírþra|𐍂:Raida|𐍃:Sauil|𐍄:Teiws|𐍅:Winja|𐍆:Faíhu|𐍇:Iggws|𐍈:Ƕaír|𐍉:Ōþal')},
  phoenician:{label:'Phoenician', plural:'Phoenician letters', lore:'Phoenician letters', font:'"Noto Sans Phoenician", "Segoe UI Historic", sans-serif', alphabet:true, adv:.74, sep:'·', rep:'⁘',
    glyphs:g('𐤀:ʾAlp|𐤁:Bēt|𐤂:Gaml|𐤃:Delt|𐤄:Hē|𐤅:Wāw|𐤆:Zayin|𐤇:Ḥēt|𐤈:Ṭēt|𐤉:Yōd|𐤊:Kaf|𐤋:Lamd|𐤌:Mēm|𐤍:Nūn|𐤎:Semk|𐤏:ʿAyin|𐤐:Pē|𐤑:Ṣādē|𐤒:Qōp|𐤓:Rōš|𐤔:Šīn|𐤕:Tāw')},
  olditalic:{label:'Etruscan', plural:'Etruscan letters', lore:'Etruscan letters', font:'"Noto Sans Old Italic", "Segoe UI Historic", sans-serif', alphabet:true, adv:.72, sep:'·', rep:'⁘',
    glyphs:g('𐌀:A|𐌁:Be|𐌂:Ke|𐌃:De|𐌄:E|𐌅:Ve|𐌆:Ze|𐌇:He|𐌈:The|𐌉:I|𐌊:Ka|𐌋:El|𐌌:Em|𐌍:En|𐌎:Esh|𐌏:O|𐌐:Pe|𐌑:She|𐌒:Ku|𐌓:Er|𐌔:Es|𐌕:Te|𐌖:U|𐌗:Eks|𐌘:Phe|𐌙:Khe|𐌚:Ef')},
  zodiac:{label:'Zodiac', plural:'signs of the zodiac', font:FONTS.sym, vs:true,
    glyphs:g('♈:Aries|♉:Taurus|♊:Gemini|♋:Cancer|♌:Leo|♍:Virgo|♎:Libra|♏:Scorpio|♐:Sagittarius|♑:Capricornus|♒:Aquarius|♓:Pisces')},
  planets:{label:'Planets', plural:'planetary signs', font:FONTS.sym, vs:true,
    glyphs:g('☉:Sol|☽:Luna|☿:Mercurius|♀:Venus|♂:Mars|♃:Iuppiter|♄:Saturnus')},
  alchemy:{label:'Alchemy', plural:'alchemical signs', font:FONTS.sym, vs:true,
    glyphs:g('🜍:Sulphur|☿:Mercury|🜔:Salt|🜚:Gold|🜛:Silver|🜠:Copper|🜩:Tin|🜪:Lead|🜫:Antimony|🜨:Verdigris|🜕:Nitre|🜹:Sal ammoniac|🜈:Aqua vitae|🜎:Philosophers’ sulphur')},
  elements:{label:'Elements', plural:'elemental signs', font:FONTS.sym, vs:true,
    glyphs:g('🜂:Fire|🜄:Water|🜁:Air|🜃:Earth|🜀:Quintessence')},
  aspects:{label:'Astral aspects', plural:'astral signs', font:FONTS.sym, vs:true,
    glyphs:g('☌:Conjunction|☍:Opposition|△:Trine|□:Square|⚹:Sextile|⚺:Semisextile|⚻:Quincunx|⚼:Sesquiquadrate|☊:Head of the dragon|☋:Tail of the dragon|☄:Comet')},
  hermetic:{label:'Hermetic signs', plural:'hermetic signs', font:FONTS.sym, vs:true,
    glyphs:g('☥:Ankh|⚚:Staff of Hermes|☤:Caduceus|⚕:Rod of Asclepius|⛤:Pentagram|⛧:Inverted pentagram|⚝:Outlined star|⚜:Fleur-de-lis|✠:Maltese cross|☩:Cross of Jerusalem|⚘:Flower|⚔:Crossed swords|🜲:Regulus|🝞:Sublimation')}
};
/* unknown set ids (e.g. a removed custom font) fall back to Roman capitals */
const SETS = new Proxy(SETS_RAW,{get:(t,k)=>(k in t)?t[k]:(typeof k==='string'&&k!=='none'?t.latin:undefined)});
const alphabets = ()=>Object.keys(SETS_RAW).filter(k=>SETS_RAW[k].alphabet);
const symbolSets = ()=>Object.keys(SETS_RAW).filter(k=>!SETS_RAW[k].alphabet);
const glyphChar = (setId,i)=>{const s=SETS[setId];const e=s.glyphs[((i%s.glyphs.length)+s.glyphs.length)%s.glyphs.length];return s.vs&&e.c.length===1?e.c+'︎':(s.lower?e.c.toLowerCase():e.c);};
const glyphName = (setId,i)=>{const s=SETS[setId];return s.glyphs[((i%s.glyphs.length)+s.glyphs.length)%s.glyphs.length].n;};

const TRANS = {
  runic:{di:{TH:'ᚦ',NG:'ᛜ'},m:{A:'ᚨ',B:'ᛒ',C:'ᚲ',D:'ᛞ',E:'ᛖ',F:'ᚠ',G:'ᚷ',H:'ᚺ',I:'ᛁ',J:'ᛃ',K:'ᚲ',L:'ᛚ',M:'ᛗ',N:'ᚾ',O:'ᛟ',P:'ᛈ',Q:'ᚲ',R:'ᚱ',S:'ᛊ',T:'ᛏ',U:'ᚢ',V:'ᚹ',W:'ᚹ',X:'ᚲᛊ',Y:'ᛁ',Z:'ᛉ',Þ:'ᚦ',Æ:'ᚨ',Ð:'ᛞ'}},
  ogham:{di:{NG:'ᚍ'},m:{A:'ᚐ',B:'ᚁ',C:'ᚉ',D:'ᚇ',E:'ᚓ',F:'ᚃ',G:'ᚌ',H:'ᚆ',I:'ᚔ',J:'ᚔ',K:'ᚉ',L:'ᚂ',M:'ᚋ',N:'ᚅ',O:'ᚑ',P:'ᚚ',Q:'ᚊ',R:'ᚏ',S:'ᚄ',T:'ᚈ',U:'ᚒ',V:'ᚃ',W:'ᚃ',X:'ᚉᚄ',Y:'ᚔ',Z:'ᚎ'}},
  greek:{di:{TH:'Θ',PH:'Φ',PS:'Ψ',CH:'Χ',KH:'Χ',KS:'Ξ'},m:{A:'Α',B:'Β',C:'Κ',D:'Δ',E:'Ε',F:'Φ',G:'Γ',H:'Η',I:'Ι',J:'Ι',K:'Κ',L:'Λ',M:'Μ',N:'Ν',O:'Ο',P:'Π',Q:'Κ',R:'Ρ',S:'Σ',T:'Τ',U:'Υ',V:'Υ',W:'Ω',X:'Ξ',Y:'Υ',Z:'Ζ'}},
  glagolitic:{di:{ZH:'Ⰶ',DZ:'Ⰷ',CH:'Ⱍ',SH:'Ⱎ',TS:'Ⱌ',KH:'Ⱈ',JU:'Ⱓ',YU:'Ⱓ'},m:{A:'Ⰰ',B:'Ⰱ',V:'Ⰲ',W:'Ⰲ',G:'Ⰳ',D:'Ⰴ',E:'Ⰵ',Z:'Ⰸ',I:'Ⰻ',J:'Ⰼ',Y:'Ⰹ',K:'Ⰽ',C:'Ⰽ',Q:'Ⰽ',L:'Ⰾ',M:'Ⰿ',N:'Ⱀ',O:'Ⱁ',P:'Ⱂ',R:'Ⱃ',S:'Ⱄ',T:'Ⱅ',U:'Ⱆ',F:'Ⱇ',H:'Ⱈ',X:'ⰍⰔ'}},
  gothic:{di:{TH:'𐌸',HW:'𐍈',KW:'𐌵',QU:'𐌵'},m:{A:'𐌰',B:'𐌱',G:'𐌲',D:'𐌳',E:'𐌴',Q:'𐌵',Z:'𐌶',H:'𐌷',I:'𐌹',K:'𐌺',C:'𐌺',L:'𐌻',M:'𐌼',N:'𐌽',J:'𐌾',Y:'𐌾',U:'𐌿',P:'𐍀',R:'𐍂',S:'𐍃',T:'𐍄',W:'𐍅',V:'𐍅',F:'𐍆',X:'𐍇',O:'𐍉'}},
  phoenician:{di:{SH:'𐤔',TH:'𐤕',CH:'𐤇',TS:'𐤑',PH:'𐤐'},m:{A:'𐤀',B:'𐤁',G:'𐤂',D:'𐤃',E:'𐤄',H:'𐤄',V:'𐤅',W:'𐤅',U:'𐤅',Z:'𐤆',I:'𐤉',J:'𐤉',Y:'𐤉',K:'𐤊',C:'𐤊',L:'𐤋',M:'𐤌',N:'𐤍',S:'𐤎',X:'𐤎',O:'𐤏',P:'𐤐',F:'𐤐',Q:'𐤒',R:'𐤓',T:'𐤕'}},
  olditalic:{di:{TH:'𐌈',PH:'𐌘',KH:'𐌙',CH:'𐌙',SH:'𐌑'},m:{A:'𐌀',B:'𐌁',C:'𐌂',D:'𐌃',E:'𐌄',V:'𐌅',W:'𐌅',Z:'𐌆',H:'𐌇',I:'𐌉',J:'𐌉',Y:'𐌉',K:'𐌊',L:'𐌋',M:'𐌌',N:'𐌍',O:'𐌏',P:'𐌐',Q:'𐌒',R:'𐌓',S:'𐌔',T:'𐌕',U:'𐌖',X:'𐌗',F:'𐌚'}}
};
function translitWord(w, script, classical){
  if(w.includes('_')) return w.split('_').flatMap((x,i)=>[...(i?['_']:[]),...(x?translitWord(x,script,classical):[])]);   // "_": a place left blank
  const S=SETS[script];
  const W=w.normalize('NFD').replace(/[̀-ͯ]/g,'');
  if(S.base==='latin'){
    if(S.bookCase){ const s=W.replace(/[^A-Za-z0-9]/g,''); return Array.from(s.charAt(0).toUpperCase()+s.slice(1).toLowerCase()); }
    let s=W.toUpperCase().replace(/[^A-Z0-9ÆŒ]/g,'');
    if(classical) s=s.replace(/U/g,'V').replace(/J/g,'I').replace(/W/g,'VV');
    if(S.lower) s=s.toLowerCase();
    return Array.from(s);
  }
  const T=TRANS[script]; const out=[];
  const raw=Array.from(w.toUpperCase());
  for(let i=0;i<raw.length;i++){
    const two=(raw[i]+(raw[i+1]||''));
    if(T.di[two]){out.push(T.di[two]);i++;continue;}
    const ch=raw[i].normalize('NFD').replace(/[̀-ͯ]/g,'');
    if(T.m[ch]) out.push(...Array.from(T.m[ch]));
    else if(SETS[script].glyphs.some(gl=>gl.c===raw[i])) out.push(raw[i]);
  }
  return out;
}
function translitSeq(text, script, classical){
  const words=String(text||'').split(/[\s·.,;:]+/).filter(Boolean).map(w=>translitWord(w,script,classical)).filter(a=>a.length);
  const seq=[]; words.forEach((w,i)=>{ if(i) seq.push(SETS[script].sep); seq.push(...w); });
  return seq;
}

/* =====================================================================
   MOTTOES (with glosses for the lore page)
   ===================================================================== */
const MOTTO = {
  'VIRESCIT VULNERE VIRTUS':'courage grows green from a wound',
  'ARDENS SED VIRENS':'burning, yet flourishing',
  'VISITA INTERIORA TERRAE RECTIFICANDO INVENIES OCCULTUM LAPIDEM':'visit the inner earth; by setting it right you will find the hidden stone',
  'IGNE NATURA RENOVATUR INTEGRA':'by fire, nature is made whole again',
  'FIAT LUX':'let there be light',
  'PER ASPERA AD ASTRA':'through hardship to the stars',
  'SIC ITUR AD ASTRA':'thus one goes to the stars',
  'SOL OMNIBUS LUCET':'the sun shines for all',
  'SOL INVICTUS':'the unconquered sun',
  'FLECTERE SI NEQUEO SUPEROS ACHERONTA MOVEBO':'if I cannot bend the gods above, I shall move the river of the dead',
  'NEMO ME IMPUNE LACESSIT':'no one provokes me unpunished',
  'DIES IRAE DIES ILLA':'day of wrath, that day',
  'OMNIA MUTANTUR NIHIL INTERIT':'all things change, nothing perishes',
  'NATURA NIHIL FRUSTRA FACIT':'nature does nothing in vain',
  'ARBOR VITAE':'the tree of life',
  'ALU LAUKAZ ALU':'charm words of the gold bracteates: alu, laukaz (leek)',
  'GIBU AUJA':'I give good fortune',
  'EK ERILAZ':'I, the rune-master',
  'LATHU LAUKAZ GAKAZ ALU':'a charm formula from a gold bracteate',
  'ΓΝΩΘΙ ΣΕΑΥΤΟΝ':'know thyself',
  'ΜΗΔΕΝ ΑΓΑΝ':'nothing in excess',
  'ΠΑΝΤΑ ΡΕΙ':'everything flows',
  'ΕΝ ΤΟ ΠΑΝ':'the all is one',
  'MEMENTO MORI':'remember that you will die',
  'QUOD EST SUPERIUS EST SICUT QUOD EST INFERIUS':'what is above is like what is below',
  'SOLVE ET COAGULA':'dissolve and bind',
  'HIC SUNT DRACONES':'here be dragons',
  'FLUCTUAT NEC MERGITUR':'tossed by the waves, yet she does not sink',
  'MARE LIBERUM':'the free sea',
  'NAVIGARE NECESSE EST':'to sail is necessary',
  'HONI SOIT QUI MAL Y PENSE':'shame on whoever thinks ill of it',
  'NEC PLURIBUS IMPAR':'not unequal to many',
  'SEMPER FIDELIS':'always faithful'
};
/* More mottoes, offered in the ring editor by language: words, gloss (none in English), source, and
   the archetypes that may draw them, beside their own phrases. Adding one there changes the words that
   existing seeds draw (never those of a saved circle: it keeps its rings). */
const MOTTOES = [
  ['la','FACILIS DESCENSUS AVERNO','easy is the way down to Avernus','Virgil, Aeneid 6.126',['infernal','inkwork']],
  ['la','IBANT OBSCURI SOLA SUB NOCTE PER UMBRAM','they went dark, under the lonely night, through the shadow','Virgil, Aeneid 6.268',['infernal','inkwork','tidal']],
  ['la','QUISQUE SUOS PATIMUR MANES','each of us suffers their own ghosts','Virgil, Aeneid 6.743',['infernal','inkwork']],
  ['la','NOX EST PERPETUA UNA DORMIENDA','one unending night is left to sleep','Catullus 5.6',['celestial','inkwork']],
  ['la','OMNES UNA MANET NOX','one night awaits us all','Horace, Odes 1.28.15',['celestial','heraldic']],
  ['la','PULVIS ET UMBRA SUMUS','we are dust and shadow','Horace, Odes 4.7.16',['druidic','inkwork']],
  ['la','ERITIS SICUT DII','you shall be as gods','Genesis 3:5, Vulgate',['verdant','infernal']],
  ['la','ABYSSUS ABYSSUM INVOCAT','the deep calls to the deep','Psalm 41:8, Vulgate',['tidal','infernal']],
  ['la','DE PROFUNDIS CLAMAVI','out of the depths I have cried','Psalm 129:1, Vulgate',['tidal','inkwork']],
  ['la','LUX IN TENEBRIS LUCET','the light shines in the darkness','John 1:5, Vulgate',['celestial','verdant']],
  ['la','MEDIA VITA IN MORTE SUMUS','in the midst of life we are in death','Medieval antiphon',['druidic','inkwork']],
  ['la','TIMOR MORTIS CONTURBAT ME','the fear of death troubles me','Office of the Dead',['infernal','heraldic']],
  ['la','VULNERANT OMNES ULTIMA NECAT','every hour wounds, the last one kills','Sundial inscription',['celestial','heraldic']],
  ['la','VOCATUS ATQUE NON VOCATUS DEUS ADERIT','called or not called, the god will be there','Erasmus, Adagia',['celestial','heraldic']],
  ['la','NIGRUM NIGRIUS NIGRO','a black blacker than black','Alchemical name of the first stage of the Work',['verdant','inkwork']],
  ['la','OBSCURUM PER OBSCURIUS IGNOTUM PER IGNOTIUS','the dark by the darker, the unknown by the more unknown','Alchemical maxim',['verdant','inkwork']],
  ['la','AURUM NOSTRUM NON EST AURUM VULGI','our gold is not the gold of the crowd','Alchemical maxim (Rosarium philosophorum)',['verdant']],
  ['la','IN GIRUM IMUS NOCTE ET CONSUMIMUR IGNI','we go round in the night and are consumed by fire','Medieval palindrome',['infernal','celestial']],
  ['la','SATOR AREPO TENET OPERA ROTAS','Arepo the sower holds the wheels at work','Magic square known from Pompeii; its meaning is disputed',['druidic','inkwork']],
  ['el','ΣΚΙΑΣ ΟΝΑΡ ΑΝΘΡΩΠΟΣ','man is a shadow’s dream','Pindar, Pythian 8.95',['amethyst']],
  ['el','ΦΥΣΙΣ ΚΡΥΠΤΕΣΘΑΙ ΦΙΛΕΙ','nature loves to hide','Heraclitus, fr. B123 DK',['amethyst']],
  ['el','ΟΔΟΣ ΑΝΩ ΚΑΤΩ ΜΙΑ ΚΑΙ ΩΥΤΗ','the way up and the way down are one and the same','Heraclitus, fr. B60 DK',['amethyst']],
  ['el','ΤΑ ΔΕ ΠΑΝΤΑ ΟΙΑΚΙΖΕΙ ΚΕΡΑΥΝΟΣ','the thunderbolt steers all things','Heraclitus, fr. B64 DK',['amethyst']],
  ['el','ΑΘΑΝΑΤΟΙ ΘΝΗΤΟΙ ΘΝΗΤΟΙ ΑΘΑΝΑΤΟΙ','immortals are mortal, mortals immortal','Heraclitus, fr. B62 DK',['amethyst']],
  ['el','ΣΩΜΑ ΣΗΜΑ','the body, a tomb','After Plato, Gorgias 493a',['amethyst']],
  ['el','ΜΕΛΕΤΗ ΘΑΝΑΤΟΥ','a rehearsal of death','Plato, Phaedo 81a',['amethyst']],
  ['el','ΓΗΣ ΠΑΙΣ ΕΙΜΙ ΚΑΙ ΟΥΡΑΝΟΥ ΑΣΤΕΡΟΕΝΤΟΣ','I am a child of Earth and of starry Heaven','Orphic gold tablet from Petelia',['amethyst']],
  ['el','ΘΥΡΑΣ ΕΠΙΘΕΣΘΕ ΒΕΒΗΛΟΙ','close the doors, you profane','Orphic formula',['amethyst']],
  ['el','ΣΙΓΗ ΣΥΜΒΟΛΟΝ ΘΕΟΥ ΖΩΝΤΟΣ ΑΦΘΑΡΤΟΥ','silence, symbol of the living, undying god','Greek Magical Papyri IV.558–560',['amethyst']],
  ['el','ΑΒΛΑΝΑΘΑΝΑΛΒΑ','a magic name that reads the same both ways','Greek Magical Papyri and amulets',['amethyst']],
  ['el','ΑΣΚΙΟΝ ΚΑΤΑΣΚΙΟΝ ΛΙΞ ΤΕΤΡΑΞ ΔΑΜΝΑΜΕΝΕΥΣ ΑΙΣΙΑ','the Ephesian letters, a charm without meaning','Clement of Alexandria, Stromata 5.8.45',['amethyst']],
  ['fr','LA MORT N’Y MORD','death has no bite here','Device of Clément Marot',['heraldic','inkwork']],
  ['fr','JE MEURS OÙ JE M’ATTACHE','I die where I cling','Traditional device of the ivy',['druidic','heraldic']],
  ['fr','SAVOIR OSER VOULOIR SE TAIRE','to know, to dare, to will, to keep silent','Éliphas Lévi, Dogme et rituel de la haute magie',['verdant','heraldic']],
  ['fr','LE SILENCE ÉTERNEL DE CES ESPACES INFINIS M’EFFRAIE','the eternal silence of these infinite spaces frightens me','Pascal, Pensées',['celestial']],
  ['fr','JE SUIS LE TÉNÉBREUX LE VEUF L’INCONSOLÉ','I am the dark one, the widower, the unconsoled','Nerval, El Desdichado',['heraldic','inkwork']],
  ['fr','LE SOLEIL NOIR DE LA MÉLANCOLIE','the black sun of melancholy','Nerval, El Desdichado',['celestial','infernal']],
  ['fr','CRAINS DANS LE MUR AVEUGLE UN REGARD QUI T’ÉPIE','fear, in the blind wall, a gaze that watches you','Nerval, Vers dorés',['druidic','inkwork']],
  ['fr','HORLOGE DIEU SINISTRE EFFRAYANT IMPASSIBLE','clock, sinister god, frightful, unmoved','Baudelaire, L’Horloge',['celestial','heraldic']],
  ['fr','PLONGER AU FOND DU GOUFFRE ENFER OU CIEL QU’IMPORTE','to plunge to the bottom of the gulf, Hell or Heaven, what matter','Baudelaire, Le Voyage',['tidal','infernal']],
  ['fr','Ô MORT VIEUX CAPITAINE IL EST TEMPS LEVONS L’ANCRE','O Death, old captain, it is time, let us weigh anchor','Baudelaire, Le Voyage',['tidal']],
  ['en','AS ABOVE SO BELOW','','Hermetic maxim, after the Emerald Tablet',['verdant','celestial','amethyst']],
  ['en','WEAVE A CIRCLE ROUND HIM THRICE','','Coleridge, Kubla Khan',['druidic','runic']],
  ['en','BY THE PRICKING OF MY THUMBS SOMETHING WICKED THIS WAY COMES','','Shakespeare, Macbeth IV.i',['infernal','druidic']],
  ['en','FULL FATHOM FIVE THY FATHER LIES','','Shakespeare, The Tempest I.ii',['tidal']],
  ['en','WHY THIS IS HELL NOR AM I OUT OF IT','','Marlowe, Doctor Faustus',['infernal']],
  ['en','NO LIGHT BUT RATHER DARKNESS VISIBLE','','Milton, Paradise Lost 1.63',['infernal','inkwork']],
  ['en','WHICH WAY I FLY IS HELL MYSELF AM HELL','','Milton, Paradise Lost 4.75',['infernal']],
  ['en','MY NAME IS LEGION FOR WE ARE MANY','','Mark 5:9, King James Version',['infernal','runic']],
  ['en','ALL THAT WE SEE OR SEEM IS BUT A DREAM WITHIN A DREAM','','Poe, A Dream Within a Dream',['amethyst','tidal']],
  ['en','THE CENTRE CANNOT HOLD','','Yeats, The Second Coming',['celestial','runic']],
  ['en','THAT IS NOT DEAD WHICH CAN ETERNAL LIE','','Lovecraft, The Nameless City',['tidal','runic']]
].map(([lang,text,gloss,source,arch])=>({lang,text,gloss,source,arch}));
MOTTOES.forEach(m=>{ if(m.gloss) MOTTO[m.text]=m.gloss; });
const mottoOf = t=>MOTTOES.find(m=>m.text===String(t||'').toUpperCase().trim());
/* every motto by language: [label, [words…]] */
const mottoGroups = ()=>{ const old=Object.keys(MOTTO).filter(t=>!mottoOf(t)), runes=archById('runic').phrases, lang=t=>runes.includes(t)?'ru':/[Α-Ω]/.test(t)?'el':t.startsWith('HONI')?'fr':'la';
  return [['la','Latin'],['el','Greek'],['fr','French'],['en','English'],['ru','Runic charms']].map(([l,label])=>[label,[...old.filter(t=>lang(t)===l),...MOTTOES.filter(m=>m.lang===l).map(m=>m.text)].sort((a,b)=>a.localeCompare(b))]); };
/* the words of an inscription: Greek asks for Greek letters, and only Latin is carved with V for U */
const setMotto = (p,t)=>{ p.text=t; p.asDrawn=false; if(/[Α-Ω]/.test(t)) p.script='greek'; const m=mottoOf(t); p.classical=!(m&&(m.lang==='fr'||m.lang==='en')); };

/* =====================================================================
   ARCHETYPES & PURPOSES
   ===================================================================== */
const ARCH = [
  {id:'verdant', name:'Verdant Arcanum', epithet:'Emerald halos and gilded orbits',
   inks:{primary:['#1d6a45','#5cc189'],gilt:['#a87a1e','#e6c46c'],ink:['#2a2016','#e8e1c9']},
   inkNames:'verdigris and gold leaf', material:'verdigris and powdered malachite',
   script:'latin', sets:['alchemy','planets','elements'], core:['alchemy','planets'],
   phrases:['VIRESCIT VULNERE VIRTUS','ARDENS SED VIRENS','IGNE NATURA RENOVATUR INTEGRA','VISITA INTERIORA TERRAE RECTIFICANDO INVENIES OCCULTUM LAPIDEM','FIAT LUX'],
   stars:[[7,2],[7,3],[6,2],[8,3]], petals:['vesica','loops','scallop','chain'], figures:['leaves','foil','rosette']},
  {id:'celestial', name:'Celestial Solar', epithet:'Sunbursts and zodiac bands',
   inks:{primary:['#1e4c7a','#86b6e8'],gilt:['#a97710','#f0c75e'],ink:['#231b12','#ece4cc']},
   inkNames:'lapis blue and burnished gold', material:'gold leaf and lapis ink',
   script:'latin', sets:['zodiac','planets'], core:['planets'],
   phrases:['PER ASPERA AD ASTRA','SIC ITUR AD ASTRA','SOL OMNIBUS LUCET','SOL INVICTUS'],
   stars:[[8,3],[12,5],[6,2],[8,2]], petals:['scallop','beads','vesica','flames'], figures:['sun','crescent','rosette']},
  {id:'infernal', name:'Infernal Brimstone', epithet:'Sulphur seals and binding sigils',
   inks:{primary:['#7c1c14','#e35d4c'],gilt:['#80632a','#c9a24a'],ink:['#1b130e','#e6d8c6']},
   inkNames:'cinnabar and tarnished brass', material:'sulphur, ash and cinnabar',
   script:'latin', sets:['alchemy','planets'], core:['alchemy','planets'],
   phrases:['FLECTERE SI NEQUEO SUPEROS ACHERONTA MOVEBO','NEMO ME IMPUNE LACESSIT','DIES IRAE DIES ILLA','MEMENTO MORI'],
   stars:[[5,2],[7,3],[9,4]], petals:['crescent','beads','thorns','flames'], figures:['eye','crescent','cross']},
  {id:'druidic', name:'Druidic Grove', epithet:'Ogham staves and grove wards',
   inks:{primary:['#3b5d27','#93c463'],gilt:['#8c5b26','#d79c5b'],ink:['#251c12','#e8e1c9']},
   inkNames:'moss green and bronze', material:'oak-gall ink and crushed moss',
   script:'ogham', sets:['ogham','elements'], core:['elements','ogham'],
   phrases:['OMNIA MUTANTUR NIHIL INTERIT','NATURA NIHIL FRUSTRA FACIT','ARBOR VITAE'],
   stars:[[3,1],[6,2],[9,2],[9,4]], petals:['vesica','loops','crescent','waves'], figures:['leaves','spiral','foil']},
  {id:'runic', name:'Rune-Ward', epithet:'Elder Futhark staves in iron',
   inks:{primary:['#2d4a5e','#93bad0'],gilt:['#93702a','#dbb65c'],ink:['#1c1712','#e6e1d2']},
   inkNames:'iron blue and red gold', material:'red ochre mixed with blood of the oath-taker',
   script:'runic', sets:['runic'], core:['runic'],
   phrases:['ALU LAUKAZ ALU','GIBU AUJA','EK ERILAZ','LATHU LAUKAZ GAKAZ ALU'],
   stars:[[8,3],[6,2],[4,1],[8,2]], petals:['beads','scallop','thorns','chain'], figures:['cross','sun','spiral']},
  {id:'amethyst', name:'Mystic Amethyst', epithet:'Platonic yantras in violet',
   inks:{primary:['#5a2c84','#bc93e6'],gilt:['#a0781d','#e7c361'],ink:['#21181e','#ece3dc']},
   inkNames:'amethyst violet and gold', material:'amethyst dust and gilded ink',
   script:'greek', sets:['greek','planets','elements'], core:['elements','greek'],
   phrases:['ΓΝΩΘΙ ΣΕΑΥΤΟΝ','ΜΗΔΕΝ ΑΓΑΝ','ΠΑΝΤΑ ΡΕΙ','ΕΝ ΤΟ ΠΑΝ'],
   stars:[[6,2],[12,5],[5,2],[10,3]], petals:['vesica','loops','waves'], figures:['rosette','eye','vesica']},
  {id:'inkwork', name:'Aged Ink', epithet:'Woodcut lines on old vellum',
   inks:{primary:['#3a2918','#d8c69f'],gilt:['#7b5a31','#b9965f'],ink:['#2a1d11','#efe3c4']},
   inkNames:'iron-gall ink and sepia', material:'iron-gall ink',
   script:'latin', sets:['alchemy','zodiac','planets'], core:['alchemy','planets'],
   phrases:['MEMENTO MORI','QUOD EST SUPERIUS EST SICUT QUOD EST INFERIUS','SOLVE ET COAGULA','HIC SUNT DRACONES'],
   stars:[[5,2],[6,2],[7,3],[8,3]], petals:['crescent','scallop','vesica','chain'], figures:['eye','crescent','vesica']},
  {id:'tidal', name:'Tidal Covenant', epithet:'Sea-witch wards in teal and pearl',
   inks:{primary:['#165e5c','#5cc6c0'],gilt:['#8b763a','#dac47c'],ink:['#18211f','#e3ebe8']},
   inkNames:'sea-green and pearl gold', material:'squid ink and crushed pearl',
   script:'uncial', sets:['aspects','planets','elements'], core:['planets','aspects'],
   phrases:['FLUCTUAT NEC MERGITUR','MARE LIBERUM','NAVIGARE NECESSE EST'],
   stars:[[7,3],[9,4],[6,2]], petals:['waves','scallop','crescent'], figures:['crescent','spiral','foil']},
  {id:'heraldic', name:'Gilded Court', epithet:'Heraldic seals in gules and or',
   inks:{primary:['#8c1b1b','#e2675a'],gilt:['#b08a2e','#ecc965'],ink:['#1b2340','#d9def0']},
   inkNames:'gules, or and azure', material:'vermilion and shell gold',
   script:'blackletter', sets:['hermetic','latin'], core:['hermetic'],
   phrases:['HONI SOIT QUI MAL Y PENSE','NEC PLURIBUS IMPAR','SEMPER FIDELIS'],
   stars:[[8,3],[6,2],[4,1]], petals:['beads','thorns','vesica'], figures:['cross','foil','sun']}
];
const archById = id => ARCH.find(a=>a.id===id) || ARCH[0];

const PURPOSES = [
  {id:'summoning', name:'Summoning', noun:'summoning circle', chapter:'De Evocatione', verb:'draws in and holds', object:'whatever answers the call',
   final:'speak the name only once the last line is closed', peril:'A broken line frees what was bound.'},
  {id:'warding', name:'Warding', noun:'ward', chapter:'De Custodia', verb:'turns aside', object:'harm sent against those within',
   final:'never cross the outer line while the ward holds', peril:'A smudged letter opens a door in the ward.'},
  {id:'passage', name:'Passage', noun:'waypoint', chapter:'De Itineribus', verb:'anchors', object:'the far end of the road',
   final:'step onto the centre as the hour turns', peril:'Travellers without the counter-sign arrive scattered.'},
  {id:'transmutation', name:'Transmutation', noun:'transmutation array', chapter:'De Transmutatione', verb:'holds in balance', object:'the four elements',
   final:'set the vessel upon the central sign', peril:'An unbalanced array turns lead to ash, not gold.'},
  {id:'binding', name:'Binding', noun:'binding circle', chapter:'De Vinculis', verb:'locks away', object:'what must not wake',
   final:'fasten the last link before letting go of the first', peril:'Each link undone loosens all the others.'},
  {id:'scrying', name:'Scrying', noun:'scrying circle', chapter:'De Speculis', verb:'opens upon', object:'what is far off, or not yet come',
   final:'look into the centre without blinking', peril:'What is looked upon may look back.'},
  {id:'healing', name:'Healing', noun:'healing circle', chapter:'De Sanatione', verb:'knits together', object:'what was torn',
   final:'lay the sufferer’s hand upon the centre', peril:'The pain goes somewhere. Know where before you begin.'},
  {id:'cursing', name:'Cursing', noun:'curse', chapter:'De Maledictis', verb:'turns against its bearer', object:'every gift of fortune',
   final:'turn your back before the ink has dried', peril:'Ill spoken, it goes home to its maker.'},
  {id:'communion', name:'Communion', noun:'circle of communion', chapter:'De Colloquiis', verb:'carries', object:'one voice between two worlds',
   final:'ask one question, and wait', peril:'Not every voice that answers is the one that was called.'},
  {id:'wild', name:'Wild', noun:'sigil', chapter:'De Signis Incertis', verb:'gathers', object:'the will of its maker',
   final:'let no other eye read it before it is used', peril:'Unrecorded. Proceed with care.'}
];
const purposeById = id => PURPOSES.find(p=>p.id===id) || PURPOSES[0];

/* =====================================================================
   RING TYPES: defaults, editor fields, summaries
   ===================================================================== */
const INK_OPTS=[['primary','Primary ink'],['gilt','Gilding'],['ink','Dark ink'],['vermilion','Vermilion'],['lapis','Lapis blue'],['malachite','Malachite green'],['silver','Silver'],['purple','Tyrian purple'],['custom','Custom colour']];
const FIXED_INKS={vermilion:['#a8321f','#e8705a'],lapis:['#24508f','#86b0ec'],malachite:['#1f6e52','#62c7a0'],silver:['#6f7880','#cfd6dc'],purple:['#66173f','#d27fae']};
const F=(key,label,kind,o={})=>({key,label,kind,...o});
const fInk=F('ink','Ink','select',{options:INK_OPTS});
const fColor=F('color','Custom colour','color',{show:p=>p.ink==='custom'});
const fW=F('weight','Line weight','range',{min:.5,max:8,step:.5});
const setOpts=(ids)=>ids.map(id=>[id,SETS[id].label]);
const allSetOpts=()=>setOpts([...alphabets(),...symbolSets()]);
const fAng=F('ang','Direction','range',{min:0,max:360,unit:'°'});
const lastSign=p=>SETS[p.set].glyphs.length-1;
const SHAPES_LIST=[['star','Star or polygon'],['cross','Cross'],['sun','Sunburst'],['crescent','Crescent moon'],['eye','Eye'],['vesica','Vesica piscis'],['rosette','Rosette of circles'],['leaves','Knot of leaves'],['foil','Gothic foil'],['spiral','Spiral'],
  ['key','Key'],['hand','Hand'],['serpent','Serpent biting its tail'],['chain','Chain'],['dagger','Dagger'],['tree','Tree'],['skull','Skull'],['hourglass','Hourglass']];
const SHAPE_COUNT_LABEL={star:'Points',cross:'Arms',sun:'Rays',rosette:'Circles',leaves:'Leaves',foil:'Lobes',spiral:'Half-turns',chain:'Links'};
const FILL_OPTS=[['none','Open'],['paper','Parchment (hides lines beneath)'],['solid','Solid ink']];
const PETAL_OPTS=[['vesica','Petals'],['crescent','Crescents'],['scallop','Scallops'],['loops','Interlaced rings'],['beads','Beads'],['thorns','Thorns'],['waves','Waves'],['flames','Flames'],['chain','Chain links']];
const PETAL_PLURAL={vesica:'petals',crescent:'crescents',scallop:'scallops',loops:'interlaced rings',beads:'beads',thorns:'thorns',waves:'waves',flames:'flames',chain:'chain links'};

/* the ring types whose signs lie on paper of their own, and what can take its place: `back` */
const PAPERED=['inscription','glyphs','orbits','core','symbol'], BACKS=[['paper','Paper'],['cut','Nothing, the lines stop at the edge'],['none','Nothing, the lines run on']],
  fBack=show=>F('back','Behind the signs','select',{options:BACKS,...(show?{show}:{})});
const TYPES = {
  circle:{label:'Circle', d:{r:300,weight:2,double:false,gap:8,open:0,openAt:0,dash:'none',ink:'primary',color:'#2f7d55'},
    fields:[F('r','Radius','range',{min:10,max:495}),fW,F('double','Double line','toggle'),F('gap','Gap between lines','range',{min:3,max:30,show:p=>p.double}),
      F('open','Opening','range',{min:0,max:180,fmt:v=>+v?`${v}°`:'closed'}),F('openAt','Opening at','range',{min:0,max:360,unit:'°',show:p=>p.open>0}),
      F('dash','Line style','select',{options:[['none','Solid'],['dot','Dotted'],['dash','Dashed']]}),fInk,fColor],
    sum:p=>`Radius ${p.r}${p.open>0?' · open':''}${p.double?' · double':''}${p.dash==='dot'?' · dotted':p.dash==='dash'?' · dashed':''}`},
  inscription:{label:'Inscription', d:{r:430,size:26,text:'FIAT LUX',script:'latin',classical:true,fill:'repeat',dir:'out',frame:true,weight:1.5,ink:'gilt',color:'#2f7d55',asDrawn:false,blankAs:'dots',back:'paper'},
    fields:[F('text','Words','text'),F('motto','Choose a motto','motto'),F('script','Script','select',{options:()=>setOpts(alphabets())}),
      F('classical','Carve U as V','toggle',{show:p=>SETS[p.script].base==='latin'&&!SETS[p.script].bookCase}),
      F('r','Radius','range',{min:40,max:485}),F('size','Letter size','range',{min:10,max:48}),
      F('fill','Spacing','select',{options:[['repeat','Repeat around the ring'],['once','Write once, from the top']]}),
      F('dir','Facing','select',{options:[['out','Read from outside'],['in','Read from inside']]}),
      F('frame','Ruled band','toggle'),fBack(p=>p.frame),fW,fInk,fColor],
    sum:p=>`“${String(p.text).slice(0,22)}${String(p.text).length>22?'…':''}” · ${SETS[p.script].label}`},
  star:{label:'Star or figure', d:{shape:'star',set:'runic',index:0,r:380,n:7,k:2,rot:0,width:40,fillMode:'none',weight:2,nodes:false,inner:false,ink:'primary',color:'#2f7d55',blank:false,blankAs:'dots'},
    fields:[F('shape','Shape','select',{options:[...SHAPES_LIST,['sign','A sign from the codex']]}),
      F('set','Glyphs','select',{options:allSetOpts,show:p=>p.shape==='sign'}),F('index','Sign','range',{min:0,maxOf:lastSign,wrap:true,show:p=>p.shape==='sign',fmt:(v,p)=>glyphName(p.set,v)}),
      F('n',p=>SHAPE_COUNT_LABEL[p.shape]||'Count','range',{min:2,max:12,show:p=>p.shape in SHAPE_COUNT_LABEL}),
      F('k','Step','range',{min:1,max:5,maxOf:p=>Math.max(1,Math.floor((p.n-1)/2)),show:p=>p.shape==='star'}),
      F('r','Radius','range',{min:20,max:495}),F('rot','Rotation','range',{min:0,max:360,unit:'°'}),
      F('width',p=>({cross:'Arm width',sun:'Disc size',crescent:'Thinness',eye:'Opening',leaves:'Leaf width',foil:'Lobe size'})[p.shape]||'Width','range',{min:10,max:90,unit:'%',show:p=>['cross','sun','crescent','eye','leaves','foil'].includes(p.shape)}),
      F('fillMode','Fill','select',{options:FILL_OPTS,show:p=>!['spiral','tree'].includes(p.shape)}),
      F('nodes','Mark the points','toggle',{show:p=>p.shape==='star'}),
      F('inner',p=>p.shape==='star'?'Inscribed circle':'Encircle','toggle',{show:p=>['star','leaves','foil','rosette','cross','sign'].includes(p.shape)}),
      fW,fInk,fColor],
    sum:p=>`${figureName(p)} · radius ${p.r}`},
  glyphs:{label:'Glyph ring', d:{r:250,count:12,set:'zodiac',size:24,offset:0,band:true,frame:'none',orient:'radial',weight:1.2,ink:'ink',color:'#2f7d55',signs:'',blankAs:'dots',back:'paper'},
    fields:[F('set','Glyphs','select',{options:allSetOpts}),F('count','Count','range',{min:2,max:40}),
      F('offset','First glyph','range',{min:0,maxOf:lastSign,wrap:true,fmt:(v,p)=>glyphName(p.set,v)}),
      F('r','Radius','range',{min:30,max:485}),F('size','Glyph size','range',{min:8,max:60}),
      F('band','Ruled band','toggle'),F('frame','Frame each glyph','select',{options:[['none','No frame'],['circle','Circle'],['diamond','Lozenge'],['square','Square'],['shield','Shield']]}),
      fBack(p=>p.band||p.frame!=='none'),F('orient','Orientation','select',{options:[['radial','Turned with the ring'],['upright','Upright']]}),fW,fInk,fColor],
    sum:p=>`${p.count} ${SETS[p.set].plural}`},
  spokes:{label:'Spokes', d:{r1:100,r2:300,count:8,rot:0,style:'line',weight:1.5,ink:'gilt',color:'#2f7d55'},
    fields:[F('count','Count','range',{min:2,max:48}),F('r1','Inner radius','range',{min:0,max:480}),F('r2','Outer radius','range',{min:10,max:495}),
      F('rot','Rotation','range',{min:0,max:360,unit:'°'}),F('style','Style','select',{options:[['line','Plain'],['double','Double'],['dagger','Spear-tipped'],['dotted','Dotted'],['wavy','Serpentine'],['arrow','Arrow-headed']]}),fW,fInk,fColor],
    sum:p=>`${p.count} spokes · ${p.r1}–${p.r2}`},
  ticks:{label:'Degree ticks', d:{r:450,count:72,len:10,major:6,dir:'in',weight:1,ink:'ink',color:'#2f7d55'},
    fields:[F('count','Count','range',{min:8,max:180}),F('r','Radius','range',{min:20,max:495}),F('len','Length','range',{min:3,max:40}),
      F('major','Long tick every','range',{min:0,max:12,fmt:v=>v?String(v):'never'}),F('dir','Direction','select',{options:[['in','Inward'],['out','Outward'],['both','Both ways']]}),fW,fInk,fColor],
    sum:p=>`${p.count} ticks · radius ${p.r}`},
  petals:{label:'Ornament band', d:{r:300,count:12,size:18,style:'vesica',rot:0,weight:1.2,ink:'gilt',color:'#2f7d55'},
    fields:[F('style','Pattern','select',{options:PETAL_OPTS}),
      F('count','Count','range',{min:3,max:60}),F('r','Radius','range',{min:20,max:490}),F('size','Size','range',{min:3,max:70}),
      F('rot','Rotation','range',{min:0,max:360,unit:'°'}),fW,fInk,fColor],
    sum:p=>`${p.count} ${PETAL_PLURAL[p.style]||p.style}`},
  orbits:{label:'Satellites', d:{r:300,count:6,size:24,rot:0,set:'planets',offset:0,track:true,double:false,weight:1.5,ink:'primary',color:'#2f7d55',signs:'',blankAs:'dots',back:'paper'},
    fields:[F('count','Count','range',{min:2,max:16}),F('r','Orbit radius','range',{min:20,max:490}),F('size','Size','range',{min:6,max:70}),
      F('rot','Rotation','range',{min:0,max:360,unit:'°'}),F('set','Glyphs inside','select',{options:()=>[['none','None'],...allSetOpts()]}),
      F('offset','First glyph','range',{min:0,maxOf:lastSign,wrap:true,show:p=>p.set!=='none',fmt:(v,p)=>p.set==='none'?v:glyphName(p.set,v)}),
      F('track','Draw the orbit','toggle'),F('double','Double rim','toggle'),fBack(),fW,fInk,fColor],
    sum:p=>`${p.count} satellites · radius ${p.r}`},
  core:{label:'Centre sign', d:{size:60,set:'planets',index:0,frames:2,weight:2,ink:'primary',color:'#2f7d55',blank:false,blankAs:'dots',back:'paper'},
    fields:[F('set','Glyphs','select',{options:allSetOpts}),F('index','Sign','range',{min:0,maxOf:lastSign,wrap:true,fmt:(v,p)=>glyphName(p.set,v)}),
      F('size','Size','range',{min:16,max:200}),F('frames','Frames','range',{min:0,max:4}),fBack(),fW,fInk,fColor],
    sum:p=>p.blank?'left blank':`${glyphName(p.set,p.index)} · ${SETS[p.set].label}`},
  /* Off-centre elements: `dist` and `ang` place them (0° = top, clockwise) */
  inner:{label:'Inner circle', d:{count:1,dist:200,ang:0,r:120,own:null,ownInks:true,rot:0,seed:'INNER-1',alike:false,style:'verdant',text:'',link:'none',hide:true,weight:1.5,ink:'primary',color:'#2f7d55'},
    fields:[F('count','How many','range',{min:1,max:6}),F('dist','Distance from the centre','range',{min:0,max:460}),fAng,F('r','Size','range',{min:40,max:440}),F('own','Circle','own'),
      F('rot','Turned by','range',{min:0,max:359,unit:'°',show:p=>!!p.own}),F('ownInks','In its own inks','toggle',{show:p=>!!p.own}),
      F('seed','Seed','text',{show:p=>!p.own}),F('alike','All drawn alike','toggle',{show:p=>!p.own&&p.count>1}),F('style','Style','select',{options:ARCH.map(a=>[a.id,a.name]),show:p=>!p.own}),
      F('text','Words around it (empty: from the seed)','text',{show:p=>!p.own}),
      F('link','Linked by','select',{options:[['none','Nothing'],['line','Lines between them'],['centre','Lines to the centre'],['ring','A circle through them']],show:p=>p.count>1||p.dist>0}),
      F('hide','Hide the lines beneath','toggle'),fW,fInk,fColor],
    sum:p=>`${p.own?'Your own · ':''}${p.count>1?`${p.count} circles`:'One circle'} · size ${p.r}`},
  symbol:{label:'Floating sign', d:{what:'sign',set:'planets',index:1,shape:'crescent',n:5,width:40,fillMode:'none',outline:false,dist:300,ang:45,size:34,rot:0,frame:'none',hide:true,back:'paper',weight:1.8,ink:'vermilion',color:'#2f7d55',blank:false,blankAs:'dots'},
    fields:[F('what','Draw','select',{options:[['sign','A sign'],['shape','A shape']]}),
      F('set','Glyphs','select',{options:allSetOpts,show:p=>p.what==='sign'}),F('index','Sign','range',{min:0,maxOf:lastSign,wrap:true,show:p=>p.what==='sign',fmt:(v,p)=>glyphName(p.set,v)}),
      F('shape','Shape','select',{options:SHAPES_LIST,show:p=>p.what==='shape'}),
      F('n',p=>SHAPE_COUNT_LABEL[p.shape]||'Count','range',{min:2,max:12,show:p=>p.what==='shape'&&p.shape in SHAPE_COUNT_LABEL}),
      F('fillMode','Fill','select',{options:[['none','Open'],['solid','Solid ink']],show:p=>p.what==='shape'&&!['spiral','tree'].includes(p.shape)}),
      F('outline','Outline only','toggle',{show:p=>p.what==='sign'}),
      F('dist','Distance from the centre','range',{min:0,max:460}),fAng,F('size','Size','range',{min:8,max:160}),F('rot','Tilt','range',{min:0,max:360,unit:'°'}),
      F('frame','Frame','select',{options:[['none','No frame'],['circle','Circle'],['double','Double circle'],['diamond','Lozenge']]}),
      fBack(),fW,fInk,fColor],
    sum:p=>p.what==='shape'?figureName(symbolShape(p)):p.blank?'left blank':`${glyphName(p.set,p.index)} · ${SETS[p.set].label}`},
  line:{label:'Breaking line', d:{shape:'straight',dist:0,ang:0,rot:60,len:900,bend:30,seed:'CRACK-1',gap:14,draw:true,ends:'none',weight:2,ink:'ink',color:'#2f7d55'},
    fields:[F('shape','Line','select',{options:[['straight','Straight'],['arc','Curved'],['crack','Crack']]}),
      F('rot','Tilt','range',{min:0,max:360,unit:'°'}),F('len','Length','range',{min:40,max:980}),
      F('bend',p=>p.shape==='crack'?'Roughness':'Bend','range',{min:5,max:100,unit:'%',show:p=>p.shape!=='straight'}),F('seed','Seed of the crack','text',{show:p=>p.shape==='crack'}),
      F('dist','Distance from the centre','range',{min:0,max:460}),fAng,
      F('gap','Gap cut in the lines beneath','range',{min:0,max:60}),F('draw','Draw the line itself','toggle'),
      F('ends','Ends','select',{options:[['none','Plain'],['dots','Dots'],['arrows','Arrowheads']],show:p=>p.draw}),fW,fInk,fColor],
    sum:p=>`${({straight:'Straight',arc:'Curved',crack:'Crack'})[p.shape]} · length ${p.len}`},
  wear:{label:'Ink effect', d:{kind:'blood',size:130,force:60,rot:60,dist:200,ang:120,seed:'STAIN-1'},
    fields:[F('kind','Effect','select',{options:[['blood','Bloodstain'],['smudge','Smudged ink'],['fade','Faded ink']]}),
      F('size','Size','range',{min:20,max:500}),F('force','Strength','range',{min:10,max:100,unit:'%'}),
      F('rot',p=>p.kind==='blood'?'Spatter towards':'Smudged towards','range',{min:0,max:360,unit:'°',show:p=>p.kind!=='fade'}),
      F('dist','Distance from the centre','range',{min:0,max:460}),fAng,F('seed','Seed','text')],
    sum:p=>`${({blood:'Bloodstain',smudge:'Smudged',fade:'Faded'})[p.kind]} · size ${p.size}`}
};
const COMMON_FIELDS=[F('spin','Turning','select',{options:[['0','Still'],['1','Sunwise'],['-1','Widdershins']]}),F('period','Turn time','range',{min:20,max:300,unit:' s',show:p=>+p.spin!==0})];
const TYPE_ORDER=['circle','inscription','star','glyphs','spokes','ticks','petals','orbits','core','inner','symbol','line','wear'];
const OFF_CENTRE=['inner','symbol','line','wear'];
const symbolShape=p=>({shape:p.shape,n:p.n,k:p.n===6||p.n<5?1:2,r:p.size,rot:0,width:p.width,weight:p.weight,ink:p.ink,inner:false,nodes:false,fillMode:p.fillMode});

let uidN=0; const uid=()=>`r${Date.now().toString(36)}${(uidN++).toString(36)}`;
function mk(type,p={}){return {id:uid(),type,locked:false,visible:true,p:Object.assign({spin:'0',period:120},TYPES[type].d,p)};}

const NUMW=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
function starName(n,k){
  if(k===1) return ({3:'triangle',4:'square',5:'pentagon',6:'hexagon',7:'heptagon',8:'octagon',9:'enneagon',10:'decagon',11:'hendecagon',12:'dodecagon'})[n];
  const named={'5/2':'pentagram','6/2':'hexagram','7/2':'heptagram','7/3':'heptagram','8/2':'octagram','8/3':'octagram','9/2':'enneagram','9/3':'enneagram','9/4':'enneagram','10/3':'decagram','10/4':'decagram','12/5':'dodecagram'};
  return named[`${n}/${k}`] || `${NUMW[n]}-pointed star`;
}
function figureName(p){
  const n=Math.round(p.n), w=NUMW[n]||String(n);
  switch(p.shape||'star'){
    case 'star': return starName(n,p.k);
    case 'cross': return n===4?'cross pattée':`${w}-armed cross`;
    case 'sun': return `sunburst of ${w} rays`;
    case 'crescent': return 'crescent moon';
    case 'eye': return 'open eye';
    case 'vesica': return 'vesica piscis';
    case 'rosette': return n===6?'seed of life':`rosette of ${w} circles`;
    case 'leaves': return n===3?'triquetra':`knot of ${w} leaves`;
    case 'foil': return ({3:'trefoil',4:'quatrefoil',5:'cinquefoil',6:'sexfoil'})[n]||`${w}-lobed foil`;
    case 'spiral': return 'spiral';
    case 'key': case 'dagger': case 'tree': case 'skull': case 'hourglass': return p.shape;
    case 'hand': return 'open hand';
    case 'sign': return p.blank?'lost sign':`sign of ${glyphName(p.set,p.index)}`;
    case 'serpent': return 'serpent biting its tail';
    case 'chain': return `chain of ${w} links`;
  }
  return 'figure';
}

/* =====================================================================
   GENERATION
   ===================================================================== */
function generate(seed, archId, purposeId){
  const A=archById(archId), P=purposeById(purposeId);
  const R=makeRng(`${seed}|${A.id}|${P.id}`);
  const L=[]; const add=(t,p)=>L.push(mk(t,p));
  const spin=()=>R.chance(.35)?R.pick(['1','-1']):'0';
  const per=()=>R.int(80,200);
  const set=()=>R.pick(A.sets);
  const [n,k]=R.pick(A.stars);
  const words=[...A.phrases,...MOTTOES.filter(m=>m.arch.includes(A.id)).map(m=>m.text)], phrase=()=>{ const p={script:A.script}; setMotto(p,R.pick(words)); return p; };
  const figure=(r,o={})=>{ const shape=R.pick(A.figures);
    const n={cross:R.pick([4,4,6,8]),sun:R.pick([8,12,16]),rosette:6,leaves:R.pick([3,3,4]),foil:R.pick([3,4,4,5,6]),spiral:R.pick([4,6])}[shape]||5;
    return {shape,r,n,k:1,rot:0,width:R.int(30,55),fillMode:shape==='eye'||shape==='crescent'?'paper':'none',inner:R.chance(.5),weight:2,ink:'gilt',...o}; };

  if(P.id==='summoning'){
    add('circle',{r:470,weight:3,double:true,gap:R.int(8,12),ink:'primary'});
    add('inscription',{r:432,size:R.int(24,30),...phrase(),ink:'gilt',spin:spin(),period:per()});
    add('circle',{r:398,weight:2,ink:'primary'});
    add('star',{r:398,n,k,weight:2.5,ink:'primary',inner:R.chance(.4)});
    if(R.chance(.6)) add('petals',{r:310,count:n*R.pick([1,2]),size:R.int(14,22),style:R.pick(A.petals),rot:180/n,ink:'gilt'});
    add('orbits',{r:398,count:n,size:R.int(20,27),set:set(),offset:R.int(0,20),track:false,double:R.chance(.5),ink:'gilt'});
    // the satellites and the star's points stay inside the band, clear of its letters
    { const o=L[L.length-1].p, star=L.find(x=>x.type==='star').p; o.r=star.r=398-o.size-5; }
    add('glyphs',{r:250,count:R.pick([7,12,n*2]),set:set(),size:22,offset:R.int(0,20),ink:'ink',spin:spin(),period:per()});
    add('circle',{r:208,weight:1.5,ink:'primary'});
    if(R.chance(.45)) add('star',figure(160,{ink:'gilt'})); else add('star',{r:208,n,k:1,rot:180/n,weight:1.5,ink:'gilt'});
    add('core',{size:R.int(62,78),set:R.pick(A.core),index:R.int(0,20),frames:2,ink:'primary'});
  } else if(P.id==='warding'){
    add('circle',{r:472,weight:2.5,double:true,gap:8,ink:'primary'});
    add('ticks',{r:455,count:R.pick([60,72,90]),len:10,major:R.pick([5,6]),dir:'in',ink:'ink'});
    const gs=set();
    add('glyphs',{r:416,count:Math.min(24,Math.max(8,SETS[gs].glyphs.length)),set:gs,size:R.int(22,28),offset:R.int(0,10),ink:'ink',spin:spin(),period:per()});
    add('circle',{r:388,weight:2,ink:'primary'});
    add('star',{r:388,n:8,k:1,rot:22.5,weight:2,ink:'gilt'});
    add('star',{r:388,n:8,k:3,weight:2,ink:'primary',nodes:true});
    add('inscription',{r:270,size:R.int(18,22),...phrase(),ink:'gilt',spin:spin(),period:per()});
    const n2=R.pick([4,6,8]);
    add('star',{r:244,n:n2,k:n2===4?1:2,rot:n2===4?45:0,weight:1.6,ink:'primary'});
    add('circle',{r:150,weight:1.6,double:true,gap:6,ink:'primary'});
    add('spokes',{r1:78,r2:150,count:R.pick([8,16]),style:'dagger',ink:'gilt'});
    add('core',{size:R.int(48,58),set:R.pick(A.core),index:R.int(0,20),frames:1,ink:'primary'});
  } else if(P.id==='passage'){
    add('circle',{r:470,weight:3,double:true,gap:8,ink:'primary'});
    add('ticks',{r:455,count:72,len:11,major:6,dir:'in',ink:'ink'});
    const gs=A.sets.includes('zodiac')?'zodiac':set();
    add('glyphs',{r:414,count:12,set:gs,size:28,offset:0,ink:'primary',spin:spin(),period:per()});
    add('spokes',{r1:120,r2:388,count:R.pick([8,16]),style:'dagger',ink:'gilt'});
    add('circle',{r:388,weight:2,ink:'primary'});
    const oc=R.pick([4,6,8]);
    add('orbits',{r:300,count:oc,size:R.int(20,26),rot:180/oc,set:set(),offset:R.int(0,20),track:true,ink:'primary',spin:spin(),period:per()});
    add('star',{r:222,n:8,k:3,weight:2,ink:'gilt'});
    if(R.chance(.4)) add('star',figure(200,{ink:'primary',fillMode:'paper'})); else add('star',{r:222,n:4,k:1,rot:45,weight:1.4,ink:'primary'});
    add('petals',{r:146,count:16,size:10,style:'scallop',ink:'gilt'});
    add('core',{size:R.int(58,70),set:R.pick(A.core),index:R.int(0,20),frames:2,ink:'primary'});
  } else if(P.id==='transmutation'){
    add('circle',{r:470,weight:3,double:true,gap:10,ink:'primary'});
    add('inscription',{r:434,size:R.int(22,27),...phrase(),ink:'gilt',spin:spin(),period:per()});
    add('circle',{r:404,weight:2,ink:'primary'});
    // points and satellites inside the band, clear of its letters; 186 = half of 373, so the circle touches the triangles
    add('star',{r:373,n:3,k:1,rot:0,weight:2.5,ink:'primary'});
    add('star',{r:373,n:3,k:1,rot:180,weight:2.5,ink:'gilt'});
    add('orbits',{r:373,count:6,size:26,set:A.sets.includes('alchemy')?'alchemy':set(),offset:R.int(0,8),track:false,ink:'primary'});
    add('circle',{r:186,weight:2,ink:'primary'});
    add('star',{r:186,n:4,k:1,rot:45,weight:1.8,ink:'gilt'});
    add('circle',{r:132,weight:1.5,ink:'primary'});
    if(R.chance(.4)) add('star',figure(120,{ink:'primary'})); else add('star',{r:132,n:3,k:1,rot:180,weight:1.5,ink:'primary'});
    add('core',{size:R.int(42,52),set:R.pick(A.core),index:R.int(0,20),frames:1,ink:'gilt'});
  } else if(P.id==='binding'){       // chains and locks
    add('circle',{r:472,weight:3,double:true,gap:R.int(8,12),ink:'primary'});
    add('inscription',{r:434,size:R.int(22,27),...phrase(),ink:'gilt',spin:spin(),period:per()});
    add('petals',{r:384,count:R.pick([36,40,44]),size:15,style:'chain',weight:1.8,ink:'ink'});
    add('circle',{r:362,weight:2,ink:'primary'});
    add('star',{r:328,n:4,k:1,rot:0,weight:2.5,ink:'primary'});
    add('star',{r:328,n:4,k:1,rot:45,weight:2.5,ink:'gilt'});
    add('orbits',{r:328,count:R.pick([4,8]),size:R.int(24,29),set:set(),offset:R.int(0,20),track:false,double:true,ink:'primary'});
    { const links=R.pick([9,11]), r=328-L[L.length-1].p.size-8;   // from lock to lock, across the centre
      for(const rot of [0,90]) add('star',{shape:'chain',r,rot,n:links,k:1,weight:1.8,fillMode:'paper',ink:'ink'}); }
    add('circle',{r:112,weight:1.8,dash:'dot',ink:'gilt'});
    add('core',{size:R.int(60,72),set:R.pick(A.core),index:R.int(0,20),frames:3,ink:'primary'});
  } else if(P.id==='scrying'){       // a great eye among the stars
    add('circle',{r:470,weight:2.5,double:true,gap:8,ink:'primary'});
    add('ticks',{r:455,count:R.pick([72,90,120]),len:12,major:R.pick([5,6]),dir:'in',ink:'ink'});
    const gs=set();
    add('glyphs',{r:414,count:R.pick([12,16,18]),set:gs,size:R.int(22,27),offset:R.int(0,20),ink:'primary',spin:spin(),period:per()});
    add('star',{r:382,n:R.pick([9,10,12]),k:R.pick([2,3]),weight:1.6,ink:'gilt',nodes:R.chance(.5),inner:true});
    add('petals',{r:288,count:R.pick([20,24,28]),size:12,style:'crescent',ink:'gilt'});
    add('circle',{r:268,weight:2,ink:'primary'});
    add('star',{shape:'eye',r:262,n:5,k:1,width:R.int(52,66),weight:3,fillMode:'paper',ink:'primary'});
    add('spokes',{r1:88,r2:126,count:R.pick([24,32]),style:'line',weight:1.2,ink:'gilt'});
    add('core',{size:R.int(56,64),set:R.pick(A.core),index:R.int(0,20),frames:2,ink:'primary'});
  } else if(P.id==='healing'){       // a flower round a cross; nothing sharp
    add('circle',{r:470,weight:2.5,double:true,gap:R.int(8,12),ink:'primary'});
    add('petals',{r:440,count:R.pick([24,28,32]),size:15,style:R.pick(['beads','scallop','waves']),ink:'gilt'});
    add('inscription',{r:398,size:R.int(22,26),...phrase(),ink:'gilt',spin:spin(),period:per()});
    add('star',{shape:'rosette',r:362,n:6,k:1,weight:1.8,inner:true,ink:'primary'});
    add('orbits',{r:300,count:6,size:R.int(24,29),rot:30,set:set(),offset:R.int(0,20),track:false,ink:'gilt'});
    add('petals',{r:182,count:R.pick([12,16]),size:22,style:'vesica',ink:'primary'});
    add('circle',{r:152,weight:1.8,double:true,gap:6,ink:'primary'});
    add('star',{shape:'cross',r:142,n:4,k:1,width:R.int(36,52),weight:2,fillMode:'paper',ink:'gilt'});
    add('core',{size:R.int(44,52),set:R.pick(A.core),index:R.int(0,20),frames:1,ink:'primary'});
  } else if(P.id==='cursing'){       // thorns, points turned down, a rim that does not close
    add('circle',{r:462,weight:3.5,open:R.int(10,18),openAt:180,ink:'primary'});
    add('petals',{r:442,count:R.pick([40,48,56]),size:15,style:'thorns',ink:'ink'});
    add('inscription',{r:392,size:R.int(22,27),...phrase(),dir:'in',ink:'primary',spin:R.chance(.5)?'-1':'0',period:per()});
    const [cn,ck]=R.pick([[5,2],[7,2],[7,3],[9,4]]);
    add('star',{r:362,n:cn,k:ck,rot:180,weight:2.5,ink:'primary'});
    add('orbits',{r:362-30,count:cn,size:R.int(20,24),rot:180,set:set(),offset:R.int(0,20),track:false,ink:'ink'});
    { const o=L[L.length-1].p, star=L[L.length-2].p; o.r=star.r=362-o.size-5; }
    add('spokes',{r1:150,r2:206,count:R.pick([9,13]),rot:180,style:'dagger',ink:'gilt'});
    add('circle',{r:150,weight:2,dash:'dash',ink:'ink'});
    const heart=R.pick(['skull','dagger','hourglass','serpent']);
    add('star',{shape:heart,r:heart==='serpent'?118:130,n:5,k:1,weight:2.2,fillMode:'paper',ink:'primary'});
    if(heart==='serpent') add('core',{size:46,set:R.pick(A.core),index:R.int(0,20),frames:0,ink:'primary'});
  } else if(P.id==='communion'){     // a ring of letters, candles, and two worlds that meet
    add('circle',{r:472,weight:2.5,double:true,gap:8,ink:'primary'});
    const letters=SETS[A.script].glyphs.length;
    add('glyphs',{r:428,count:Math.min(26,letters),set:A.script,size:R.int(24,28),offset:0,ink:'ink',spin:spin(),period:per()});
    add('petals',{r:372,count:R.pick([12,14,16]),size:20,style:'flames',ink:'gilt'});
    add('circle',{r:346,weight:2,ink:'primary'});
    add('star',{r:346,n:R.pick([6,12]),k:1,rot:R.pick([0,15]),weight:1.4,ink:'gilt'});
    add('star',{shape:'vesica',r:300,n:5,k:1,rot:90,weight:2.5,ink:'primary'});
    add('orbits',{r:236,count:2,size:R.int(38,46),rot:90,set:set(),offset:R.int(0,20),track:false,double:true,ink:'primary'});
    add('spokes',{r1:92,r2:190,count:R.pick([12,16]),style:'dotted',ink:'gilt'});
    if(R.chance(.5)) add('star',{shape:'hand',r:150,n:5,k:1,weight:2,fillMode:'paper',ink:'gilt'});
    add('core',{size:R.int(52,62),set:R.pick(A.core),index:R.int(0,20),frames:2,ink:'primary'});
  } else {
    let r=470;
    add('circle',{r,weight:R.pick([2,2.5,3]),double:R.chance(.6),gap:R.int(6,12),ink:'primary'}); r-=14;
    let steps=R.int(4,6);
    while(steps-- > 0 && r>170){
      const t=R.pick(['inscription','glyphs','ticks','petals','star','orbits','star','figure']);
      if(t==='figure'){ add('star',figure(r-6,{ink:R.pick(['primary','gilt']),fillMode:'none'})); r=Math.round(r*.55); continue; }
      if(t==='inscription'){const s=R.int(16,26);add('inscription',{r:r-s*.85,size:s,...phrase(),ink:R.pick(['gilt','primary']),spin:spin(),period:per()});r-=s*1.7+10;}
      else if(t==='glyphs'){const s=R.int(18,28);const gs=set();add('glyphs',{r:r-s,count:R.int(6,18),set:gs,size:s,offset:R.int(0,20),ink:'ink',spin:spin(),period:per()});r-=s*2+10;}
      else if(t==='ticks'){add('ticks',{r,count:R.pick([36,60,72,90]),len:R.int(6,14),major:R.pick([0,3,5,6]),dir:'in',ink:'ink'});r-=22;}
      else if(t==='petals'){const s=R.int(10,22);add('petals',{r:r-s,count:R.int(8,24),size:s,style:R.pick(A.petals),ink:'gilt'});r-=s*2+8;}
      else if(t==='orbits'){const s=R.int(14,24);const c=R.int(3,9);add('orbits',{r:r-s,count:c,size:s,set:set(),offset:R.int(0,20),track:R.chance(.6),ink:'primary'});r-=s*2+10;}
      else {const [sn,sk]=R.pick(A.stars);add('circle',{r,weight:1.6,ink:'primary'});add('star',{r,n:sn,k:sk,rot:R.chance(.5)?0:180/sn,weight:2,ink:R.pick(['primary','gilt']),nodes:R.chance(.3)});r=Math.round(r*Math.cos(Math.PI*sk/sn))-8;}
    }
    add('circle',{r:Math.max(70,Math.min(r,160)),weight:1.6,double:R.chance(.5),gap:6,ink:'primary'});
    add('core',{size:Math.max(40,Math.min(r,160)-22),set:R.pick(A.core),index:R.int(0,20),frames:1,ink:'primary'});
  }
  return L;
}

function rerollRing(ring, A){
  const R=makeRng(Math.random()+'x'); const p=ring.p;
  if('signs' in p) p.signs=''; if('blank' in p) p.blank=false; if('asDrawn' in p) p.asDrawn=false;
  switch(ring.type){
    case 'circle': p.double=R.chance(.5); p.dash=R.pick(['none','none','dot','dash']); p.weight=R.pick([1,1.5,2,2.5,3]); break;
    case 'inscription': { const ph=[...A.phrases,...MOTTOES.filter(m=>m.arch.includes(A.id)).map(m=>m.text)].filter(x=>x!==p.text); setMotto(p,R.pick(ph)); break; }
    case 'star': {
      if((p.shape||'star')==='star'){ const [n,k]=R.pick(A.stars.concat([[5,2],[7,3],[8,3],[9,4],[6,1],[12,5]])); p.n=n;p.k=k; p.nodes=R.chance(.4); }
      else if(p.shape==='sign'){ p.set=R.pick(A.sets); p.index=R.int(0,SETS[p.set].glyphs.length-1); }
      else { p.n=R.int(3,8); p.width=R.int(25,65); p.inner=R.chance(.5); }
      break; }
    case 'glyphs': p.set=R.pick(A.sets); p.count=R.pick([6,7,8,12,16,24]); p.offset=R.int(0,20); p.frame=R.pick(['none','none','circle','diamond']); break;
    case 'spokes': p.count=R.pick([6,8,12,16,24]); p.style=R.pick(['line','double','dagger','dotted','wavy','arrow']); break;
    case 'ticks': p.count=R.pick([36,60,72,90,120]); p.major=R.pick([0,3,5,6]); break;
    case 'petals': p.style=R.pick(PETAL_OPTS.map(o=>o[0])); p.count=R.pick([6,8,12,16,24]); break;
    case 'orbits': p.count=R.pick([3,4,5,6,7,8]); p.set=R.pick(A.sets.concat(['none'])); p.offset=R.int(0,20); p.double=R.chance(.5); break;
    case 'core': p.set=R.pick(A.core); p.index=R.int(0,30); p.frames=R.int(1,3); break;
    case 'inner': if(p.own) p.rot=R.int(0,359); else p.seed=randomSeed(); break;
    case 'symbol': if(p.what==='shape'){ p.shape=R.pick(SHAPES_LIST)[0]; p.n=R.int(3,8); } else { p.set=R.pick(A.sets); p.index=R.int(0,30); } p.ang=R.int(0,359); break;
    case 'line': p.rot=R.int(0,359); p.seed=randomSeed(); break;
    case 'wear': p.seed=randomSeed(); break;
  }
}

/* =====================================================================
   GEOMETRY → DRAWING ITEMS (shared by SVG and canvas)
   item kinds: c (circle), p (path), t (text; `open`: stroked with ink and filled with `fill`)
   ===================================================================== */
const rad=d=>d*Math.PI/180;
const polar=(r,deg)=>[r*Math.sin(rad(deg)), -r*Math.cos(rad(deg))];
const f2=v=>Math.round(v*100)/100;
const circlePath=r=>`M0 ${f2(-r)}A${f2(r)} ${f2(r)} 0 1 1 0 ${f2(r)}A${f2(r)} ${f2(r)} 0 1 1 0 ${f2(-r)}Z`;
const gcd=(a,b)=>b?gcd(b,a%b):a;

/* ----- figures that can replace a star ----- */
const FIGURES = {
  cross(p,fill){
    const n=Math.max(3,Math.round(p.n)), r=p.r, phi=180/n, w1=r*p.width/100*.55, c=r*.1+w1*.25, cj=c/Math.cos(rad(phi));
    const pts=[];
    for(let i=0;i<n;i++){ const a=p.rot+i*360/n; const [ex,ey]=polar(r,a); const px=Math.cos(rad(a)), py=Math.sin(rad(a));
      pts.push(polar(cj,a-phi),[ex-px*w1,ey-py*w1],[ex+px*w1,ey+py*w1]); }
    const it=[{k:'p',d:'M'+pts.map(([x,y])=>`${f2(x)} ${f2(y)}`).join('L')+'Z',ink:p.ink,w:p.weight,fill}];
    if(p.inner) it.unshift({k:'c',r:r*.62,ink:p.ink,w:p.weight*.8});
    return it;
  },
  sun(p,fill){
    const n=Math.max(3,Math.round(p.n)), r=p.r, inner=r*(.28+p.width/250);
    let d=''; for(let i=0;i<=2*n;i++){ const a=p.rot+i*180/n; const rr=i%2?inner*1.06:(i%4===0?r:r*.8); const [x,y]=polar(rr,a); d+=`${i?'L':'M'}${f2(x)} ${f2(y)}`; }
    return [{k:'p',d:d+'Z',ink:p.ink,w:p.weight,fill},{k:'c',r:inner,ink:p.ink,w:p.weight,fill:'paper'},{k:'c',r:inner*.78,ink:p.ink,w:p.weight*.6}];
  },
  crescent(p,fill){
    const r=p.r, r2=r*.86, e=r*(.22+p.width/180);
    const y=(r2*r2-r*r-e*e)/(2*e), x=Math.sqrt(Math.max(0,r*r-y*y));
    const d=`M${f2(-x)} ${f2(y)}A${f2(r)} ${f2(r)} 0 1 0 ${f2(x)} ${f2(y)}A${f2(r2)} ${f2(r2)} 0 1 1 ${f2(-x)} ${f2(y)}Z`;
    return [{k:'p',d,tr:{x:0,y:0,a:p.rot},ink:p.ink,w:p.weight,fill}];
  },
  eye(p,fill){
    const r=p.r, sag=r*Math.max(.12,p.width/100)*.9, R=(r*r+sag*sag)/(2*sag);
    const tr={x:0,y:0,a:p.rot};
    return [{k:'p',d:`M${f2(-r)} 0A${f2(R)} ${f2(R)} 0 0 1 ${f2(r)} 0A${f2(R)} ${f2(R)} 0 0 1 ${f2(-r)} 0Z`,tr,ink:p.ink,w:p.weight,fill},
      {k:'c',r:sag*.68,ink:p.ink,w:p.weight,fill:'paper'},{k:'c',r:sag*.27,ink:p.ink,w:0,fill:p.ink}];
  },
  vesica(p,fill){
    const R=p.r/1.5; const [x1,y1]=polar(R/2,p.rot+90), [x2,y2]=polar(R/2,p.rot-90);
    return [{k:'c',x:x1,y:y1,r:R,ink:p.ink,w:p.weight,fill},{k:'c',x:x2,y:y2,r:R,ink:p.ink,w:p.weight}];
  },
  rosette(p,fill){
    const n=Math.max(2,Math.round(p.n)), rho=p.r/2; const it=[];
    if(p.inner) it.push({k:'c',r:p.r,ink:p.ink,w:p.weight,fill});
    it.push({k:'c',r:rho,ink:p.ink,w:p.weight,fill:p.inner?null:fill});
    for(let i=0;i<n;i++){ const [x,y]=polar(rho,p.rot+i*360/n); it.push({k:'c',x,y,r:rho,ink:p.ink,w:p.weight}); }
    return it;
  },
  leaves(p,fill){
    const n=Math.max(2,Math.round(p.n)), r=p.r, w=r*p.width/100*.5, R=((r/2)**2+w*w)/(2*w); const it=[];
    if(p.inner) it.push({k:'c',r:r*.56,ink:p.ink,w:p.weight});
    for(let i=0;i<n;i++) it.push({k:'p',d:`M0 0A${f2(R)} ${f2(R)} 0 0 1 0 ${f2(-r)}A${f2(R)} ${f2(R)} 0 0 1 0 0Z`,tr:{x:0,y:0,a:p.rot+i*360/n},ink:p.ink,w:p.weight,fill});
    return it;
  },
  foil(p,fill){
    const n=Math.max(3,Math.round(p.n)), r=p.r, phi=Math.PI/n, sp=Math.sin(phi);
    const rho=Math.min(r*.95, r*sp/(1+sp)*(1+p.width/180)), dd=r-rho;
    const t=dd*Math.cos(phi)-Math.sqrt(Math.max(0,rho*rho-dd*dd*sp*sp));
    const I=i=>polar(t,p.rot+(i+.5)*360/n);
    let [sx,sy]=I(-1); let d=`M${f2(sx)} ${f2(sy)}`;
    for(let i=0;i<n;i++){ const [x,y]=I(i); d+=`A${f2(rho)} ${f2(rho)} 0 1 1 ${f2(x)} ${f2(y)}`; }
    const it=[{k:'p',d:d+'Z',ink:p.ink,w:p.weight,fill}];
    if(p.inner) it.unshift({k:'c',r,ink:p.ink,w:p.weight*.8});
    return it;
  },
  spiral(p){
    const turns=Math.max(1,Math.round(p.n))/2; const steps=Math.round(120*turns); let d='';
    for(let i=0;i<=steps;i++){ const t=i/steps; const [x,y]=polar(p.r*t,p.rot+t*turns*360); d+=`${i?'L':'M'}${f2(x)} ${f2(y)}`; }
    return [{k:'p',d,ink:p.ink,w:p.weight}];
  },
  sign(p,fill){ // one letter or sign, as large as the circle around it
    if(p.blank) return [...(p.inner?[{k:'c',r:p.r,ink:p.ink,w:p.weight*.8}]:[]),...blankItems(p,0,0,p.r*1.6)];
    const s=glyphChar(p.set,p.index), font=SETS[p.set].font, b=inkBox(s,font);
    const it=[{k:'t',s,x:0,y:0,a:p.rot,size:b?2*p.r/Math.max(.2,Math.hypot(b.w,b.top-b.bottom)):p.r*2,font,ink:p.ink,open:true,w:p.weight,fill,sign:0}];
    if(p.inner) it.unshift({k:'c',r:p.r,ink:p.ink,w:p.weight*.8});
    return it;
  },
  key:(p,fill)=>art(p,fill,[['M-6 -26L-6 96L6 96L6 91L34 91L34 75L22 75L22 66L34 66L34 50L6 50L6 -26Z','body'],['M-13 -27L13 -27L13 -16L-13 -16Z','body'],
    [0,-57,30,'body'],[0,-57,18,'paper'],[-36,-57,6,'body'],[36,-57,6,'body'],[0,-93,6,'body']]),
  hand:(p,fill)=>art(p,fill,[['M-30 94C-30 72 -45 58 -45 28L-45 -50C-45 -63 -26 -63 -26 -50L-26 -12Q-24 -8 -22 -12L-22 -76C-22 -89 -2 -89 -2 -76L-2 -14Q0 -10 2 -14L2 -82C2 -95 22 -95 22 -82L22 -12Q24 -8 26 -12L26 -62C26 -75 45 -75 45 -62L45 12C54 10 62 2 70 -10C79 -23 94 -15 88 -2C78 22 62 50 44 66C36 74 32 82 32 94Z','body'],
    ['M-25 32Q0 8 25 32Q0 56 -25 32Z','line'],[0,32,7,'mark']]),
  serpent(p,fill){ // the body thickens from the tail, at the top, clockwise to the head, which closes on it
    const mid=82, at=(rr,a)=>polar(rr,a), h=a=>1.2+9.8*Math.min(1,(a-4)/190), out=[], inn=[];
    for(let a=4;a<=338;a+=6){ out.push(at(mid+h(a),a)); inn.push(at(mid-h(a),a)); }
    const path=a=>'M'+a.map(([x,y])=>`${f2(x)} ${f2(y)}`).join('L');
    let scales=''; for(let a=64;a<=322;a+=9){ const t=h(a)*.62; scales+=path([at(mid+t,a-3),at(mid,a+2),at(mid-t,a-3)]); }
    const head=path([[334,11],[340,15],[346,16],[351,13],[358,8.5],[363,5.5],[363,-5.5],[358,-8.5],[351,-13],[346,-16],[340,-15],[334,-11]].map(([a,t])=>at(mid+t,a)));
    const [ex,ey]=at(mid+7,349);
    return art(p,fill,[[path([...out,...inn.reverse()])+'Z','body'],[scales,'line',.6],[head+'Z',fill?'body':'paper'],[path([at(mid,363),at(mid-1,356),at(mid-3,350)]),'line',.8],[ex,ey,2.6,'mark']]);
  },
  chain(p,fill){ // links seen from the front and from the side in turn
    const n=Math.max(2,Math.round(p.n)), L=200/(n*.72+.28), step=L*.72, face=[], side=[];
    const link=(y,w,l)=>{ const b=Math.min(w,l/2); return `M${f2(-w)} ${f2(y-l/2+b)}C${f2(-w)} ${f2(y-l/2-b*.33)} ${f2(w)} ${f2(y-l/2-b*.33)} ${f2(w)} ${f2(y-l/2+b)}L${f2(w)} ${f2(y+l/2-b)}C${f2(w)} ${f2(y+l/2+b*.33)} ${f2(-w)} ${f2(y+l/2+b*.33)} ${f2(-w)} ${f2(y+l/2-b)}Z`; };
    for(let i=0;i<n;i++){ const y=-100+L/2+i*step, w=L*.3, t=L*.11;
      if(i%2) side.push([link(y,t*.62,L),fill?'body':'paper']); else face.push([link(y,w,L)+link(y,w-t,L-2*t),'body',1,'evenodd']); }
    return art(p,fill,[...face,...side]);
  },
  dagger:(p,fill)=>art(p,fill,[['M-10 -30L-10 58L0 99L10 58L10 -30Z','body'],['M0 -26L0 80','line',.6],['M-5 -80L5 -80L6 -38L-6 -38Z','body'],['M-5 -70L5 -66M-5 -60L5 -56M-6 -50L6 -46','line',.7],
    ['M-38 -42C-20 -34 20 -34 38 -42L38 -31C20 -24 -20 -24 -38 -31Z','body'],[0,-89,10,'body']]),
  tree(p){
    const tw=['','',''], tips=[];
    const grow=(x,y,l,a,lv,down)=>{ const [dx,dy]=polar(l,a), X=x+dx, Y=y+dy, b=polar(l*.18,a+90); tw[lv]+=`M${f2(x)} ${f2(y)}Q${f2(x+dx/2+b[0])} ${f2(y+dy/2+b[1])} ${f2(X)} ${f2(Y)}`;
      if(lv<2) (lv||down?[-24,24]:[-30,0,30]).forEach(t=>grow(X,Y,l*(down?.72:.74),a+t,lv+1,down)); else if(!down) tips.push([X,Y,4.5,'mark']); };
    [-52,-18,18,52].forEach(a=>grow(0,-8,40*(Math.abs(a)>30?.95:1),a,0,false)); [130,162,198,230].forEach(a=>grow(0,48,24,a,0,true));
    return art(p,null,[['M-5 -10C-4 12 -6 34 -12 50M5 -10C4 12 6 34 12 50M0 -8L0 46','line',1.2],[tw[0],'line',1.3],[tw[1],'line',.9],[tw[2],'line',.6],...tips]);
  },
  skull:(p,fill)=>art(p,fill,[['M0 -90C46 -90 72 -58 68 -18C66 2 55 10 49 22C47 34 44 40 32 44L30 78C18 87 -18 87 -30 78L-32 44C-44 40 -47 34 -49 22C-55 10 -66 2 -68 -18C-72 -58 -46 -90 0 -90Z','body'],
    ['M12 -8C14 -27 44 -29 49 -10C51 8 37 18 25 14C14 12 10 4 12 -8Z','mark'],['M-12 -8C-14 -27 -44 -29 -49 -10C-51 8 -37 18 -25 14C-14 12 -10 4 -12 -8Z','mark'],['M0 14L9 32C4 36 2 30 0 30C-2 30 -4 36 -9 32Z','mark'],
    ['M-31 60Q0 67 31 60M-19 50L-19 79M-6 51L-6 82M6 51L6 82M19 50L19 79','line',.7]]),
  hourglass:(p,fill)=>art(p,fill,[['M-40 -84L-40 84M40 -84L40 84','post'],['M-32 -84C-32 -40 -5 -20 -4 0C-5 20 -32 40 -32 84L32 84C32 40 5 20 4 0C5 -20 32 -40 32 -84Z','glass'],
    ['M-24 -46Q0 -40 24 -46C18 -26 5 -14 2.5 -2L-2.5 -2C-5 -14 -18 -26 -24 -46Z','ink'],['M-28 82C-20 64 -6 58 0 48C6 58 20 64 28 82Z','ink'],['M0 0L0 50','glass',.7],
    ['M-48 -96L48 -96L48 -84L-48 -84Z','body'],['M-48 84L48 84L48 96L-48 96Z','body']])
};
/* Figures drawn on a grid of 100 about the centre. Parts: [path, role, weight, fill rule] or [x, y, radius, role].
   body: takes the figure's fill; mark: ink (parchment when the figure is solid); ink: always ink; line: a stroke; glass: a stroke, never reversed; paper: hides what is beneath */
function art(p,fill,parts){
  const z=p.r/100, solid=fill===p.ink, inside=solid?'paper':p.ink, tr={x:0,y:0,a:p.rot||0};
  return parts.map(q=>{
    const round=typeof q[0]==='number', role=round?q[3]:q[1], w=p.weight*(round?1:q[2]||1);
    const look=role==='mark'?{ink:p.ink,w:0,fill:inside}:role==='ink'?{ink:p.ink,w:0,fill:p.ink}:role==='glass'?{ink:p.ink,w}:role==='paper'?{ink:p.ink,w,fill:'paper'}:role==='line'?{ink:inside,w}:role==='post'?{ink:p.ink,w:w*1.5}:{ink:p.ink,w,fill};
    if(round){ const [x,y]=polar(Math.hypot(q[0],q[1])*z,angleOf([q[0],q[1]])+tr.a); return {k:'c',x,y,r:q[2]*z,...look}; }
    return {k:'p',d:q[0].replace(/-?\d*\.?\d+/g,v=>f2(v*z)),tr,rule:q[3],...look};
  });
}

/* A sign left out of the circle (a players' copy, or "_" in the words). blankAs: how its place looks */
const BLANKS=[['dots','A dotted circle'],['empty','Nothing at all'],['scraped','Scraped away'],['blot','An ink blot']];
function blankItems(p,x,y,size){
  if(p.blankAs==='empty') return [];
  if(p.blankAs!=='scraped'&&p.blankAs!=='blot') return [{k:'c',x,y,r:size*.4,ink:p.ink,w:Math.max(.9,Math.min(3,size*.04)),dash:'dot'}];
  const R=makeRng(`${f2(x)}|${f2(y)}|blank`), rnd=(a,b)=>a+(b-a)*R.next();
  if(p.blankAs==='blot'){
    const rim=[...Array(24)].map((_,i)=>polar(size*rnd(.36,.5),i*15)), mid=(a,b)=>`${f2((a[0]+b[0])/2)} ${f2((a[1]+b[1])/2)}`;
    let d=`M${mid(rim[23],rim[0])}`; rim.forEach((q,i)=>{ d+=`Q${f2(q[0])} ${f2(q[1])} ${mid(q,rim[(i+1)%24])}`; });
    return [{k:'p',d:d+'Z',tr:{x,y,a:0},ink:p.ink,w:0,fill:p.ink},{k:'c',x:x+size*rnd(.5,.7),y:y+size*rnd(-.3,.3),r:size*.06,ink:p.ink,w:0,fill:p.ink}];
  }
  let d=''; for(let i=0;i<9;i++){ const v=(i/8-.5)*size*.85, h=Math.sqrt(Math.max(0,size*size*.2-v*v)); d+=`M${f2(-h*rnd(.7,1.1))} ${f2(v+rnd(-2,2))}L${f2(h*rnd(.7,1.1))} ${f2(v+rnd(-2,2))}`; }
  return [{k:'p',d,tr:{x,y,a:rnd(-40,40)},ink:p.ink,w:Math.max(.8,size*.05),o:.28}];
}
/* `signs`: the signs of a ring one by one ("8 9 - 11"), "-" being a blank. Empty: in order, from `offset` */
function signAt(p,i){
  const own=String(p.signs||'').trim(); if(!own) return p.offset+i;
  const list=own.split(/\s+/), q=list[i%list.length]; return /^\d+$/.test(q)?+q:null;
}
const wordsSeq=p=>p.asDrawn?Array.from(p.text):translitSeq(p.text,p.script,p.classical);   // asDrawn: the text is already in the letters of its script

const RENDER = {
  circle(p){
    if(p.open>0){ // an arc: the circle without its opening
      const a=p.openAt+p.open/2, b=p.openAt+360-p.open/2;
      const arc=(r,w)=>{ const [x1,y1]=polar(r,a),[x2,y2]=polar(r,b); return {k:'p',d:`M${f2(x1)} ${f2(y1)}A${f2(r)} ${f2(r)} 0 ${p.open<180?1:0} 1 ${f2(x2)} ${f2(y2)}`,ink:p.ink,w,dash:p.dash}; };
      return [arc(p.r,p.weight),...(p.double?[arc(Math.max(1,p.r-p.gap),Math.max(.5,p.weight*.55))]:[])];
    }
    const it=[{k:'c',r:p.r,ink:p.ink,w:p.weight,dash:p.dash}];
    if(p.double) it.push({k:'c',r:Math.max(1,p.r-p.gap),ink:p.ink,w:Math.max(.5,p.weight*.55),dash:p.dash});
    return it;
  },
  inscription(p){
    const S=SETS[p.script]; const it=[];
    const seq=wordsSeq(p);
    const half=p.size*.74;
    if(p.frame){
      it.push({k:'p',d:circlePath(p.r+half)+circlePath(Math.max(1,p.r-half)),fill:'paper',rule:'evenodd'});
      it.push({k:'c',r:p.r+half,ink:p.ink,w:p.weight});
      it.push({k:'c',r:Math.max(1,p.r-half),ink:p.ink,w:p.weight});
    }
    if(!seq.length) return it;
    const circ=2*Math.PI*p.r;
    let chars, size=p.size, step;
    if(p.fill==='repeat'){
      const unit=[...seq, ' ', ...Array.from(S.rep), ' '];
      const slots=Math.floor(circ/(size*S.adv));
      let reps=Math.max(1,Math.floor(slots/unit.length));
      chars=[]; for(let i=0;i<reps;i++) chars.push(...unit);
      if(chars.length>slots){ size=Math.max(6,circ/(chars.length*S.adv)); }
      step=360/chars.length;
    } else {
      chars=[...Array.from(p.script==='ogham'?'᚛':S.rep), ' ', ...seq, ...(p.script==='ogham'?['᚜']:[])];
      step=(size*S.adv)/p.r*180/Math.PI;
      if(step*chars.length>356){ step=356/chars.length; size=Math.max(6,rad(step)*p.r/S.adv); }
    }
    const total=step*chars.length;
    const start=p.fill==='repeat'?0:-total/2+step/2;
    if(p.script==='ogham'){ // one unbroken stemline from each opening feather mark to its closing one
      const at=i=>polar(p.r,p.dir==='in'?180-(start+i*step):start+i*step), n=seq.length;
      const spans=p.fill==='repeat'?[...Array(chars.length/(n+4))].map((_,k)=>[k*(n+4)-2,k*(n+4)+n+1]):[[0,chars.length-1]];
      spans.forEach(([a,b])=>{ const [x1,y1]=at(a),[x2,y2]=at(b);
        it.push({k:'p',d:`M${f2(x1)} ${f2(y1)}A${f2(p.r)} ${f2(p.r)} 0 ${(b-a)*step>180?1:0} ${p.dir==='in'?0:1} ${f2(x2)} ${f2(y2)}`,ink:p.ink,w:size*.04}); });
    }
    const marks=new Set([S.sep,...Array.from(S.rep)]); // separators are centred on their own; ogham's sit on the stemline
    chars.forEach((ch,i)=>{
      if(ch===' ') return;
      const a = p.dir==='in' ? 180-(start+i*step) : start+i*step;
      const [x,y]=polar(p.r,a);
      if(ch==='_'){ it.push(...blankItems(p,x,y,size)); return; }
      it.push({k:'t',s:ch,x,y,a:p.dir==='in'?a+180:a,size,font:S.font,ink:p.ink,
        line:p.script==='ogham'||!marks.has(ch)?p.script:null,sign:p.fill==='repeat'?i%(seq.length+Array.from(S.rep).length+2):i-Array.from(p.script==='ogham'?'᚛':S.rep).length-1});
    });
    return it;
  },
  star(p){
    const shape=p.shape||'star';
    const fillRole=p.fillMode==='paper'?'paper':p.fillMode==='solid'?p.ink:null;
    if(shape!=='star') return FIGURES[shape](p,fillRole);
    const n=Math.round(p.n), k=Math.max(1,Math.min(Math.round(p.k),Math.floor((n-1)/2)||1));
    const v=[...Array(n)].map((_,i)=>polar(p.r,p.rot+i*360/n));
    const G=gcd(n,k); let d='';
    for(let s=0;s<G;s++){ let idx=s; d+=`M${f2(v[idx][0])} ${f2(v[idx][1])}`; for(let j=1;j<n/G;j++){ idx=(idx+k)%n; d+=`L${f2(v[idx][0])} ${f2(v[idx][1])}`;} d+='Z'; }
    const it=[{k:'p',d,ink:p.ink,w:p.weight,fill:fillRole}];
    if(p.inner) it.push({k:'c',r:p.r*Math.cos(Math.PI*k/n),ink:p.ink,w:Math.max(.5,p.weight*.6)});
    if(p.nodes) v.forEach(([x,y])=>it.push({k:'c',x,y,r:Math.max(3,p.weight*3.2),ink:p.ink,w:p.weight*.8,fill:'paper'}));
    return it;
  },
  glyphs(p){
    const S=SETS[p.set]; const it=[]; const half=p.size*.95;
    if(p.band){
      it.push({k:'p',d:circlePath(p.r+half)+circlePath(Math.max(1,p.r-half)),fill:'paper',rule:'evenodd'});
      it.push({k:'c',r:p.r+half,ink:p.ink,w:p.weight});
      it.push({k:'c',r:Math.max(1,p.r-half),ink:p.ink,w:p.weight});
    }
    for(let i=0;i<p.count;i++){
      const a=i*360/p.count; const [x,y]=polar(p.r,a); const s=p.size*.78; const fa=p.orient==='radial'?a:0;
      if(p.frame==='circle') it.push({k:'c',x,y,r:p.size*.72,ink:p.ink,w:p.weight*.8,fill:'paper'});
      if(p.frame==='diamond') it.push({k:'p',d:`M0 ${f2(-s)}L${f2(s)} 0L0 ${f2(s)}L${f2(-s)} 0Z`,tr:{x,y,a},ink:p.ink,w:p.weight*.8,fill:'paper'});
      if(p.frame==='square'){ const q=s*.78; it.push({k:'p',d:`M${f2(-q)} ${f2(-q)}H${f2(q)}V${f2(q)}H${f2(-q)}Z`,tr:{x,y,a:fa},ink:p.ink,w:p.weight*.8,fill:'paper'}); }
      if(p.frame==='shield'){ const q=s*.75; it.push({k:'p',d:`M${f2(-q)} ${f2(-q*.95)}H${f2(q)}V${f2(q*.1)}C${f2(q)} ${f2(q*.75)} ${f2(q*.35)} ${f2(q*1.05)} 0 ${f2(q*1.25)}C${f2(-q*.35)} ${f2(q*1.05)} ${f2(-q)} ${f2(q*.75)} ${f2(-q)} ${f2(q*.1)}Z`,tr:{x,y,a:fa},ink:p.ink,w:p.weight*.8,fill:'paper'}); }
      const g=signAt(p,i), size=p.size*(p.frame==='none'?1:.74);
      if(g===null) it.push(...blankItems(p,x,y,size)); else it.push({k:'t',s:glyphChar(p.set,g),x,y,a:fa,size,font:S.font,ink:p.ink,sign:i});
    }
    return it;
  },
  spokes(p){
    const it=[]; let d='';
    for(let i=0;i<p.count;i++){
      const a=p.rot+i*360/p.count; const [x1,y1]=polar(p.r1,a), [x2,y2]=polar(p.r2,a);
      if(p.style==='double'){
        const off=Math.max(2,p.weight*2); const ox=Math.cos(rad(a))*off, oy=Math.sin(rad(a))*off;
        d+=`M${f2(x1+ox)} ${f2(y1+oy)}L${f2(x2+ox)} ${f2(y2+oy)}M${f2(x1-ox)} ${f2(y1-oy)}L${f2(x2-ox)} ${f2(y2-oy)}`;
      } else if(p.style==='dagger'||p.style==='arrow'){
        const tip=Math.min(26,(p.r2-p.r1)*.18); const [xb,yb]=polar(p.r2-tip,a);
        d+=`M${f2(x1)} ${f2(y1)}L${f2(xb)} ${f2(yb)}`;
        const s=tip*(p.style==='arrow'?.55:.32);
        it.push({k:'p',d:p.style==='arrow'?`M0 ${f2(-tip)}L${f2(s)} ${f2(tip*.15)}L0 0L${f2(-s)} ${f2(tip*.15)}Z`:`M0 ${f2(-tip)}L${f2(s)} 0L0 ${f2(tip*.35)}L${f2(-s)} 0Z`,tr:{x:xb,y:yb,a},ink:p.ink,w:p.weight*.7,fill:p.ink});
      } else if(p.style==='wavy'){
        const len=p.r2-p.r1, waves=Math.max(2,Math.round(len/40)), amp=Math.max(3,Math.min(10,len/30));
        for(let j=0;j<=waves*12;j++){ const t=j/(waves*12); const rr=p.r1+len*t; const off=Math.sin(t*waves*2*Math.PI)*amp;
          const [bx,by]=polar(rr,a); const px=Math.cos(rad(a))*off, py=Math.sin(rad(a))*off;
          d+=`${j?'L':'M'}${f2(bx+px)} ${f2(by+py)}`; }
      } else d+=`M${f2(x1)} ${f2(y1)}L${f2(x2)} ${f2(y2)}`;
    }
    it.unshift({k:'p',d,ink:p.ink,w:p.weight,dash:p.style==='dotted'?'dot':'none'});
    return it;
  },
  ticks(p){
    let d='';
    for(let i=0;i<p.count;i++){
      const a=i*360/p.count; const L=(p.major&&i%p.major===0)?p.len*1.8:p.len;
      const r1=p.dir==='out'?p.r:p.dir==='both'?p.r-L/2:p.r-L, r2=p.dir==='out'?p.r+L:p.dir==='both'?p.r+L/2:p.r;
      const [x1,y1]=polar(r1,a),[x2,y2]=polar(r2,a); d+=`M${f2(x1)} ${f2(y1)}L${f2(x2)} ${f2(y2)}`;
    }
    return [{k:'p',d,ink:p.ink,w:p.weight}];
  },
  petals(p){
    const it=[]; const n=p.count; const s=p.size;
    if(p.style==='scallop'){
      const chord=2*p.r*Math.sin(Math.PI/n); const sg=Math.max(1,s); const rho=(chord*chord/4+sg*sg)/(2*sg);
      let d=''; for(let i=0;i<n;i++){ const [x1,y1]=polar(p.r,p.rot+i*360/n),[x2,y2]=polar(p.r,p.rot+(i+1)*360/n);
        d+=(i===0?`M${f2(x1)} ${f2(y1)}`:'')+`A${f2(rho)} ${f2(rho)} 0 ${sg>chord/2?1:0} 1 ${f2(x2)} ${f2(y2)}`; }
      it.push({k:'p',d:d+'Z',ink:p.ink,w:p.weight});
      return it;
    }
    if(p.style==='thorns'){
      let d=''; for(let i=0;i<=2*n;i++){ const [x,y]=polar(i%2?p.r+s:p.r,p.rot+i*180/n); d+=`${i?'L':'M'}${f2(x)} ${f2(y)}`; }
      it.push({k:'p',d:d+'Z',ink:p.ink,w:p.weight,fill:'paper'}); return it;
    }
    if(p.style==='waves'){
      let d=''; const steps=n*16; for(let i=0;i<=steps;i++){ const a=p.rot+i*360/steps; const [x,y]=polar(p.r+s*.5*Math.sin(rad(i*360/steps*n)),a); d+=`${i?'L':'M'}${f2(x)} ${f2(y)}`; }
      it.push({k:'p',d:d+'Z',ink:p.ink,w:p.weight}); return it;
    }
    for(let i=0;i<n;i++){
      const a=p.rot+i*360/n; const [x,y]=polar(p.r,a);
      if(p.style==='vesica'){ const w=s*.42, R=(s*s+w*w)/(2*w);
        it.push({k:'p',d:`M0 ${f2(-s)}A${f2(R)} ${f2(R)} 0 0 1 0 ${f2(s)}A${f2(R)} ${f2(R)} 0 0 1 0 ${f2(-s)}Z`,tr:{x,y,a},ink:p.ink,w:p.weight,fill:'paper'}); }
      else if(p.style==='crescent'){ const dd=s*.42, R2=(s*s+dd*dd)/(2*dd);
        it.push({k:'p',d:`M${f2(-s)} 0A${f2(s)} ${f2(s)} 0 0 1 ${f2(s)} 0A${f2(R2)} ${f2(R2)} 0 0 0 ${f2(-s)} 0Z`,tr:{x,y,a},ink:p.ink,w:p.weight*.6,fill:p.ink}); }
      else if(p.style==='loops'){ it.push({k:'c',x,y,r:s,ink:p.ink,w:p.weight}); }
      else if(p.style==='flames'){ const q=s;
        it.push({k:'p',d:`M0 ${f2(-q)}C${f2(q*.55)} ${f2(-q*.35)} ${f2(q*.5)} ${f2(q*.3)} 0 ${f2(q*.55)}C${f2(-q*.5)} ${f2(q*.3)} ${f2(-q*.55)} ${f2(-q*.35)} 0 ${f2(-q)}ZM0 ${f2(-q*.35)}C${f2(q*.22)} ${f2(-q*.05)} ${f2(q*.2)} ${f2(q*.25)} 0 ${f2(q*.35)}C${f2(-q*.2)} ${f2(q*.25)} ${f2(-q*.22)} ${f2(-q*.05)} 0 ${f2(-q*.35)}Z`,tr:{x,y,a},ink:p.ink,w:p.weight,fill:'paper'}); }
      else if(p.style==='chain'){ // links bent along the ring, each one overlapping the next
        const half=180/n*1.14, ry=s*(i%2?.32:.5); let d='';
        for(let j=0;j<48;j++){ const t=j*Math.PI/24; const [cx,cy]=polar(p.r+ry*Math.sin(t),a+half*Math.cos(t)); d+=`${j?'L':'M'}${f2(cx)} ${f2(cy)}`; }
        it.push({k:'p',d:d+'Z',ink:p.ink,w:p.weight}); }
      else { it.push({k:'c',x,y,r:Math.max(1.5,s*.3),ink:p.ink,w:0,fill:p.ink}); }
    }
    return it;
  },
  orbits(p){
    const it=[];
    if(p.track) it.push({k:'c',r:p.r,ink:p.ink,w:p.weight*.7,dash:'dash'});
    for(let i=0;i<p.count;i++){
      const a=p.rot+i*360/p.count; const [x,y]=polar(p.r,a);
      it.push({k:'c',x,y,r:p.size,ink:p.ink,w:p.weight,fill:'paper'});
      if(p.double) it.push({k:'c',x,y,r:p.size*.78,ink:p.ink,w:p.weight*.6});
      const g=signAt(p,i), size=p.size*(p.double?.95:1.12);
      if(p.set!=='none') it.push(...(g===null?blankItems(p,x,y,size):[{k:'t',s:glyphChar(p.set,g),x,y,a:0,size,font:SETS[p.set].font,ink:p.ink,sign:i}]));
    }
    return it;
  },
  core(p){
    const it=[];
    for(let i=p.frames-1;i>=0;i--) it.push({k:'c',r:p.size+i*11,ink:p.ink,w:i===0?p.weight:p.weight*.6,fill:i===0?'paper':null});
    if(p.frames===0) it.push({k:'c',r:p.size,ink:p.ink,w:0,fill:'paper'});
    if(p.blank) it.push(...blankItems(p,0,0,p.size*1.2));
    else it.push({k:'t',s:glyphChar(p.set,p.index),x:0,y:0,a:0,size:p.size*1.2,font:SETS[p.set].font,ink:p.ink,sign:0});
    return it;
  },
  inner(p){
    const at=spotsOf('inner',p), it=[], line=(a,b)=>`M${f2(a[0])} ${f2(a[1])}L${f2(b[0])} ${f2(b[1])}`;
    if(p.link==='ring') it.push({k:'c',r:p.dist,ink:p.ink,w:p.weight});
    if(p.link==='centre'||(p.link==='line'&&at.length===1)) it.push({k:'p',d:at.map(s=>line([0,0],s)).join(''),ink:p.ink,w:p.weight});
    else if(p.link==='line') it.push({k:'p',d:at.map((s,i)=>at.length===2&&i?'':line(s,at[(i+1)%at.length])).join(''),ink:p.ink,w:p.weight});
    if(p.own) it.push(...ownCircles(p,at)); else at.forEach(([x,y],i)=>it.push(...placeItems(smallCircle(p,p.alike?0:i),x,y)));
    return it;
  },
  symbol(p){
    const [x,y]=polar(p.dist,p.ang), s=p.size, it=[], fr=p.frame, R=s*1.35;
    if(fr==='diamond') it.push({k:'p',d:`M0 ${f2(-R*1.15)}L${f2(R*1.15)} 0L0 ${f2(R*1.15)}L${f2(-R*1.15)} 0Z`,ink:p.ink,w:p.weight,fill:p.hide?'paper':null});
    else { if(fr!=='none'||p.hide) it.push({k:'c',r:fr==='none'?s*(p.what==='sign'?.8:1.08):R,ink:p.ink,w:fr==='none'?0:p.weight,fill:!p.hide?null:fr==='none'?'cut':'paper'});
      if(fr==='double') it.push({k:'c',r:R*.88,ink:p.ink,w:p.weight*.6}); }
    if(p.what==='shape') it.push(...RENDER.star(symbolShape(p)));
    else if(p.blank) it.push(...blankItems(p,0,0,s*1.3));
    else it.push({k:'t',s:glyphChar(p.set,p.index),x:0,y:0,a:0,size:s*1.3,font:SETS[p.set].font,ink:p.ink,sign:0,...(p.outline?{open:true,w:p.weight,fill:null}:{})});
    return placeItems(it,x,y,p.rot);
  },
  line(p){
    const {pts,twigs}=linePoints(p), it=[], path=a=>'M'+a.map(([x,y])=>`${f2(x)} ${f2(y)}`).join('L');
    const dir=(i,a=pts)=>{ const [x1,y1]=a[Math.max(0,i-1)],[x2,y2]=a[Math.min(a.length-1,i+1)], L=Math.hypot(x2-x1,y2-y1)||1; return [(x2-x1)/L,(y2-y1)/L]; };
    if(p.gap>0){ // a ribbon along the line: what is drawn beneath is cut there
      const h=p.gap/2, side=s=>pts.map(([x,y],i)=>{ const [dx,dy]=dir(i); return [x-dy*h*s,y+dx*h*s]; });
      it.push({k:'p',d:path([...side(1),...side(-1).reverse()])+'Z',fill:'cut'});
    }
    if(!p.draw) return it;
    it.push({k:'p',d:path(pts),ink:p.ink,w:p.weight});
    if(twigs.length) it.push({k:'p',d:twigs.map(path).join(''),ink:p.ink,w:p.weight*.6});
    if(p.ends!=='none') [0,pts.length-1].forEach(i=>{ const [x,y]=pts[i], s=Math.max(5,p.weight*3.5);
      if(p.ends==='dots') it.push({k:'c',x,y,r:s*.8,ink:p.ink,w:0,fill:p.ink});
      else { const [dx,dy]=dir(i), a=Math.atan2(dx,-dy)*180/Math.PI+(i?0:180); it.push({k:'p',d:`M0 ${f2(-s*2)}L${f2(s)} ${f2(s*.6)}L0 0L${f2(-s)} ${f2(s*.6)}Z`,tr:{x,y,a},ink:p.ink,w:p.weight*.5,fill:p.ink}); } });
    return it;
  },
  /* Bloodstain: ordinary shapes. Faded: one item `fade`, soft `blots` [x, y, radius, strength] and hard `flecks` that wear the
     ink away. Smudged: one item `smear`, the drawing beneath dragged by dx, dy within its `blots`. */
  wear(p){
    const R=makeRng(`${p.seed}|wear|${p.kind}`), [x,y]=polar(p.dist,p.ang), s=p.size, f=p.force/100, rnd=(a,b)=>a+(b-a)*R.next();
    if(p.kind==='blood'){
      // the pool: a few slow waves, and fingers on the side the blood flew to
      const waves=[[2,.05],[3,.05],[5,.025],[9,.012]].map(([k,h])=>[k,h,rnd(0,360)]), fingers=[...Array(9)].map(()=>[p.rot+(R.chance(.8)?rnd(-55,55):rnd(-180,180)),rnd(.06,.3),rnd(3.5,7)]);
      const rim=[...Array(120)].map((_,i)=>{ const a=i*3; return .5+waves.reduce((t,[k,h,o])=>t+h*Math.sin(rad(k*a+o)),0)+fingers.reduce((t,[c,h,w])=>{ const d=((a-c+540)%360+360)%360-180; return t+h*Math.exp(-d*d/(2*w*w)); },0); });
      const blob=z=>'M'+rim.map((q,i)=>polar((q-z)*s,i*3).map(f2).join(' ')).join('L')+'Z';
      let drops=''; for(let i=0;i<60;i++){ // drops thrown the same way, longer and smaller the further they fly
        const a=p.rot+(R.chance(.8)?rnd(-42,42):rnd(-180,180)), far=rnd(.68,1.6), q=s*(.007+.05*R.next()**3)*(1.9-far*.7), l=q*rnd(1,.6+far), t=q*rnd(0,far*2.2)*(R.chance(.5)?1:0), [cx,cy]=polar(s*far,a), [ux,uy]=polar(1,a), P=(u,v)=>`${f2(cx+ux*u-uy*v)} ${f2(cy+uy*u+ux*v)}`;
        drops+=`M${P(l,0)}C${P(l,q*1.3)} ${P(-l,q*1.3)} ${P(-l-t,0)}C${P(-l,-q*1.3)} ${P(l,-q*1.3)} ${P(l,0)}Z`; }
      const tr={x,y,a:0}, o=.25+f*.55;
      return [{k:'p',d:blob(0)+drops,tr,fill:'blood',o},{k:'p',d:blob(0)+blob(.022),tr,rule:'evenodd',fill:'blood',o:o*.6}];
    }
    if(p.kind==='smudge'){
      const L=10+f*34, [dx,dy]=polar(L,p.rot), [ux,uy]=polar(1,p.rot);
      const blots=[-.5,-.25,0,.25,.5].map(t=>{ const v=rnd(-.14,.14)*s; return [x+ux*t*s-uy*v,y+uy*t*s+ux*v,s*rnd(.42,.58)*(1.1-Math.abs(t)*.6),.95]; });
      return [{k:'smear',fill:'cut',dx,dy,o:.16+f*.2,wipe:.25+f*.4,blots}];
    }
    const blots=[[x,y,s,f*.6]], flecks=[]; // evenly over the area: square root of the distance
    for(let i=0;i<12;i++){ const [bx,by]=polar(s*.75*Math.sqrt(R.next()),rnd(0,360)); blots.push([x+bx,y+by,s*rnd(.18,.42),f*rnd(.35,.9)]); }
    for(let i=0,n=Math.round(Math.min(420,s*1.6)*f);i<n;i++){ const [bx,by]=polar(s*.85*Math.sqrt(R.next()),rnd(0,360)); flecks.push([x+bx,y+by,rnd(.7,3.2)]); }
    return [{k:'fade',fill:'cut',blots,flecks}];
  }
};
// the same drawing without its paper: the lines beneath stop there all the same (cut), or run on (none)
PAPERED.forEach(t=>{ const draw=RENDER[t]; RENDER[t]=p=>{ const list=draw.call(RENDER,p); if(!p.back||p.back==='paper') return list;
  return list.flatMap(it=>it.fill!=='paper'&&it.fill!=='cut'?[it]:[...(p.back==='cut'?[{...it,w:0,fill:'cut'}]:[]),...(it.w>0?[{...it,fill:null}]:[])]); }; });
/* ----- off-centre elements ----- */
const angleOf=([x,y])=>Math.atan2(x,-y)*180/Math.PI;
// Where the element stands: [[x, y, radius], …]
function spotsOf(type,p){
  if(type==='inner'){ const n=Math.max(1,Math.min(12,Math.round(p.count))); return [...Array(n)].map((_,i)=>[...polar(p.dist,p.ang+i*360/n),p.r]); }
  if(type==='symbol') return [[...polar(p.dist,p.ang),p.size*(p.frame==='none'?.9:1.4)]];
  if(type==='line') return [[...polar(p.dist,p.ang),0]];
  if(type==='wear') return [[...polar(p.dist,p.ang),p.kind==='blood'?p.size*.6:Math.min(p.size,40)]]; // a large faded area must not catch every click
  return [];
}
// Items drawn about the centre, moved to x, y and turned by a
function placeItems(items,x,y,a=0){
  const c=Math.cos(rad(a)), s=Math.sin(rad(a)), go=(u=0,v=0)=>[x+u*c-v*s,y+u*s+v*c];
  return items.map(it=>{
    if(it.k==='p'){ const t=it.tr||{x:0,y:0,a:0}, [tx,ty]=go(t.x,t.y); return {...it,tr:{...t,x:tx,y:ty,a:t.a+a}}; }
    const [px,py]=go(it.x,it.y); return {...it,x:px,y:py,...(it.k==='t'?{a:it.a+a}:{})};
  });
}
/* One small circle, about the centre: rim, band of words or signs, figure, sign at its heart.
   Drawn for its size (a big circle scaled down would be too fine to read). `layer`: hides
   what the small circle has already drawn beneath it. */
function smallCircle(p,i){
  const A=archById(p.style), R=makeRng(`${p.seed}|inner|${A.id}|${i}`), r=Math.max(10,p.r), w=p.weight, ink=p.ink, it=[], second=ink==='gilt'?'primary':'gilt';
  it.push({k:'c',r,ink,w:w*1.3,fill:p.hide?'paper':null});
  const rim=r-Math.max(4,r*.045); it.push({k:'c',r:rim,ink,w:w*.6});
  const [n,k]=R.pick(A.stars), size=Math.max(9,Math.min(24,r*.15)), mid=rim-size*.85, edge=mid-size*.85;
  const script=A.script, fits=t=>translitSeq(t,script,true).length+4<=2*Math.PI*mid/(size*SETS[script].adv);
  const words=String(p.text||'').trim()?[p.text]:A.phrases.filter(fits), useWords=!!String(p.text||'').trim()||(words.length&&R.chance(.6)), phrase=words.length?R.pick(words):'';
  if(useWords) it.push(...RENDER.inscription({text:phrase,script,classical:true,r:mid,size,fill:'repeat',dir:'out',frame:false,weight:w,ink:second}));
  else it.push(...RENDER.glyphs({r:mid,count:R.pick([6,7,8,9,12]),set:R.pick(A.sets),size,offset:R.int(0,20),band:false,frame:'none',orient:'radial',weight:w,ink:second}));
  it.push({k:'c',r:edge,ink,w});
  it.push(...RENDER.star({shape:'star',r:edge,n,k,rot:R.chance(.5)?0:180/n,weight:w,fillMode:'none',ink}));
  const core=edge*R.pick([.3,.34,.38]);
  it.push({k:'c',r:core,ink,w,fill:'paper',layer:true});
  it.push({k:'t',s:glyphChar(A.core[0],0),x:0,y:0,a:0,size:core*1.25,font:'',ink});
  const set=R.pick(A.core); Object.assign(it[it.length-1],{s:glyphChar(set,R.int(0,20)),font:SETS[set].font});
  return it;
}
/* One of your own circles as an inner circle: `own` = {rings, weight, inks}, drawn to the size asked for.
   Its lines are thinned less than it is shrunk, so that they still show. Its faded and smeared areas are left
   out: they would wear the circle around it too. */
function ownCircles(p,at){
  const o=p.own, s=p.r/Math.max(1,...o.rings.map(r=>REACH[r.type](r.p))), lw=Math.sqrt(s)*o.weight*p.weight/1.5, out=[];
  const small=it=>it.k==='p'?{...it,tr:{x:(it.tr?it.tr.x:0)*s,y:(it.tr?it.tr.y:0)*s,a:it.tr?it.tr.a:0,s:s*((it.tr||{}).s||1)},w:(it.w||0)*lw}:{...it,x:(it.x||0)*s,y:(it.y||0)*s,w:(it.w||0)*lw,...(it.k==='c'?{r:it.r*s}:{size:it.size*s})};
  const layers=o.rings.map(r=>{ const hue=k=>k==='custom'?r.p.color:p.ownInks&&o.inks[k]||k;
    return RENDER[r.type](r.p).filter(it=>it.k!=='fade'&&it.k!=='smear').map(it=>({...small(it),ink:hue(it.ink),fill:p.hide&&it.fill==='cut'?'paper':hue(it.fill)})); });   // (a line cut on a blank ground: the ground shows)
  if(p.hide) layers.unshift([{k:'c',r:p.r,w:0,ink:null,fill:'paper'}]);
  // ring by ring over all the circles, unless they overlap: then one circle after the other
  const apart=at.length<2||2*p.dist*Math.sin(Math.PI/at.length)>=2*p.r;
  (apart?[at]:at.map(q=>[q])).forEach(spots=>layers.forEach(items=>{
    const list=spots.flatMap(([x,y])=>placeItems(items,x,y,p.rot)); if(list.some(it=>it.fill==='paper'||it.fill==='cut')) list[0]={...list[0],layer:true};
    out.push(...list); }));
  return out;
}
// What is kept of a circle for that: what is drawn, and its three inks. No seed, no name, no hidden ring.
function innerOf(st){
  const A=archById(st.inkArch), inks=Object.fromEntries(['primary','gilt','ink'].map(k=>[k,(st.inkOverride||{})[k]||A.inks[k][0]]));
  return cleanOwn({rings:JSON.parse(JSON.stringify(st.rings)),weight:st.weight,inks},0);
}
// all the rings of a circle, those of its inner circles too
const allRings=rings=>rings.flatMap(r=>[r,...(r.p.own?allRings(r.p.own.rings):[])]);
// The points of a breaking line, and the small side cracks of a crack
function linePoints(p){
  const [cx,cy]=polar(p.dist,p.ang), L=p.len, c=Math.cos(rad(p.rot-90)), s=Math.sin(rad(p.rot-90)), to=([u,v])=>[cx+u*c-v*s,cy+u*s+v*c];
  if(p.shape==='arc'){ // `bend` 100 = half a circle
    const sag=L/2*Math.min(1,Math.max(.01,p.bend/100)), R=(L*L/4+sag*sag)/(2*sag), half=Math.asin(Math.min(1,L/2/R));
    return {pts:[...Array(41)].map((_,i)=>{ const t=-half+half*i/20; return to([R*Math.sin(t),R-sag-R*Math.cos(t)]); }),twigs:[]};
  }
  if(p.shape!=='crack') return {pts:[to([-L/2,0]),to([L/2,0])],twigs:[]};
  const R=makeRng(`${p.seed}|crack`), n=Math.max(4,Math.round(L/38)), amp=p.bend*.4, raw=[], twigs=[];
  for(let i=0;i<=n;i++){ const end=i===0||i===n; raw.push([-L/2+L*(i+(end?0:(R.next()-.5)*.7))/n, end?0:(R.next()-.5)*2*amp]); }
  for(let i=1;i<n;i++) if(R.chance(.3)){ const [u,v]=raw[i], up=R.chance(.5)?1:-1, a=R.int(14,34), b=R.int(8,24); twigs.push([[u,v],[u+a*.6,v+up*a],[u+a*.6+b,v+up*(a+b*.5)]].map(to)); }
  return {pts:raw.map(to),twigs};
}

/* =====================================================================
   COLOUR
   ===================================================================== */
function hexMix(hex,to,t){
  const h=x=>parseInt(x,16); const a=[h(hex.slice(1,3)),h(hex.slice(3,5)),h(hex.slice(5,7))], b=[h(to.slice(1,3)),h(to.slice(3,5)),h(to.slice(5,7))];
  return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('');
}
const PAPER={light:'#efe2c0', dark:'#0e1511'};
function palette(st, mode, bg){
  const A=archById(st.inkArch); const pal={};
  for(const role of ['primary','gilt','ink']){
    const custom=st.inkOverride&&st.inkOverride[role];
    if(mode==='light') pal[role]=custom||A.inks[role][0];
    else pal[role]=custom?hexMix(custom,'#f4ecd6',.45):A.inks[role][1];
  }
  for(const k in FIXED_INKS) pal[k]=FIXED_INKS[k][mode==='light'?0:1];
  pal.paper = bg==='transparent' ? 'none' : st.sheet||PAPER[mode];   // sheet: the colour of a folio's own paper
  pal.wash = pal.primary; pal.blood = mode==='light'?'#7a1410':'#a8261d';
  pal.mode = mode;
  return pal;
}
function ringPal(pal,p){
  if(p.ink!=='custom') return pal;
  const c=/^#[0-9a-f]{6}$/i.test(p.color||'')?p.color:'#2f7d55';
  return {...pal, custom: pal.mode==='light'?c:hexMix(c,'#f4ecd6',.45)};
}

/* =====================================================================
   SVG OUTPUT
   ===================================================================== */
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const DASH=(d,w)=>d==='dot'?`0 ${f2(w*3.2)}`:d==='dash'?`${f2(w*5)} ${f2(w*3.5)}`:null;
const FONT_CSS_URL='https://fonts.googleapis.com/css2?family=Cinzel:wght@600&amp;family=EB+Garamond&amp;family=Noto+Sans+Runic&amp;family=Noto+Sans+Ogham&amp;family=Noto+Sans+Symbols&amp;family=Noto+Sans+Symbols+2&amp;family=MedievalSharp&amp;family=Uncial+Antiqua&amp;family=Metamorphous&amp;family=UnifrakturMaguntia&amp;family=Noto+Sans+Glagolitic&amp;family=Noto+Sans+Gothic&amp;family=Noto+Sans+Phoenician&amp;family=Noto+Sans+Old+Italic&amp;display=swap';
function usedUserFonts(st){
  const ids=new Set();
  allRings(st.rings).forEach(r=>{ [r.p.script,r.p.set].forEach(s=>{ if(typeof s==='string'&&s.startsWith('font-')) ids.add(s.slice(5)); }); });
  return USER_FONTS.filter(f=>ids.has(f.id));
}

/* Signs are centred on their ink, not on the font's line box: each font puts its
   signs at a different height, so they sat above or below the middle of their frame.
   All values are fractions of the font size. null = the font has not loaded yet. */
const inkCache=new Map(); let inkCtx=null;
if(typeof document!=='undefined'&&document.fonts&&document.fonts.addEventListener) document.fonts.addEventListener('loadingdone',()=>inkCache.clear());
function inkBox(s,font){
  const key=s+'|'+font; if(inkCache.has(key)) return inkCache.get(key);
  if(typeof document==='undefined') return null;
  try{ if(document.fonts&&!document.fonts.check(`100px ${font}`,s.replace(/\uFE0E/g,''))) return null; }catch(e){}
  inkCtx=inkCtx||document.createElement('canvas').getContext('2d');
  inkCtx.font=`100px ${font}`; inkCtx.textAlign='left'; inkCtx.textBaseline='alphabetic';
  const m=inkCtx.measureText(s);
  if(m.actualBoundingBoxAscent===undefined) return null;
  const b={dx:(m.width+m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/200, top:m.actualBoundingBoxAscent/100, bottom:-m.actualBoundingBoxDescent/100, w:(m.actualBoundingBoxLeft+m.actualBoundingBoxRight)/100};
  inkCache.set(key,b); return b;
}
/* Baseline shift that centres the letters of an alphabet, the same for all of them */
function lineShift(setId){
  const S=SETS[setId], key=`line|${setId}|${S.lower?1:0}`; if(inkCache.has(key)) return inkCache.get(key);
  if(setId==='ogham'){ const b=inkBox('\u1680',S.font); if(!b) return null; const v=(b.top+b.bottom)/2; inkCache.set(key,v); return v; } // its space is the bare stemline
  const boxes=S.glyphs.map(gl=>inkBox(S.lower?gl.c.toLowerCase():gl.c,S.font));
  if(boxes.some(b=>!b)) return null;
  const mid=a=>a.sort((x,y)=>x-y)[a.length>>1];
  const v=(mid(boxes.map(b=>b.top))+mid(boxes.map(b=>b.bottom)))/2;
  inkCache.set(key,v); return v;
}
/* Where a text item's baseline starts, relative to its point; null while its font loads */
function textShift(it){
  if(it.line){ const v=lineShift(it.line); return v==null?null:{x:0,y:v*it.size}; }
  const b=inkBox(it.s,it.font); return b&&{x:b.dx*it.size,y:(b.top+b.bottom)/2*it.size};
}

// an ink is a role of the palette, or a colour of its own (in an inner circle)
const inkOf=(pal,r)=>pal[r]||(/^#/.test(r)?pal.mode==='dark'?hexMix(r,'#f4ecd6',.45):r:'none');
function itemSVG(it,pal,W,hit){
  const col=r=>r==null?'none':inkOf(pal,r);
  if(it.k==='c'){
    const w=it.w*W; const dash=it.dash&&it.dash!=='none'?DASH(it.dash,w):null;
    if(hit) return `<circle cx="${f2(it.x||0)}" cy="${f2(it.y||0)}" r="${f2(it.r)}" fill="none" stroke="transparent" stroke-width="${HIT}"/>`;
    return `<circle cx="${f2(it.x||0)}" cy="${f2(it.y||0)}" r="${f2(it.r)}" fill="${col(it.fill)}" stroke="${w>0?col(it.ink):'none'}" stroke-width="${f2(w)}"${dash?` stroke-dasharray="${dash}" stroke-linecap="round"`:''}/>`;
  }
  if(it.k==='p'){
    const s=(it.tr||{}).s||1, w=(it.w||0)*W/s; const dash=it.dash&&it.dash!=='none'?DASH(it.dash,w):null;   // (the line itself is not scaled)
    const tr=it.tr?` transform="translate(${f2(it.tr.x)} ${f2(it.tr.y)}) rotate(${f2(it.tr.a)})${s!==1?` scale(${+s.toFixed(4)})`:''}"`:'';
    if(hit) return `<path d="${it.d}"${tr} fill="none" stroke="transparent" stroke-width="${f2(HIT/s)}"/>`;
    return `<path d="${it.d}"${tr} fill="${col(it.fill)}"${it.rule?` fill-rule="${it.rule}"`:''} stroke="${w>0&&it.ink?col(it.ink):'none'}" stroke-width="${f2(w)}" stroke-linejoin="round" stroke-linecap="round"${dash?` stroke-dasharray="${dash}"`:''}${it.o?` opacity="${f2(it.o)}"`:''}/>`;
  }
  if(it.k==='t'){
    const o=textShift(it);
    return `<text x="${f2(it.x+(o?o.x:0))}" y="${f2(it.y+(o?o.y:0))}" font-family="${esc(it.font)}" font-size="${f2(it.size)}" ${hit?`fill="transparent" stroke="transparent" stroke-width="${HIT}"`:it.open?`fill="${col(it.fill)}" stroke="${it.w>0?col(it.ink):'none'}" stroke-width="${f2(it.w*W)}" stroke-linejoin="round"`:`fill="${col(it.ink)}"`} text-anchor="middle"${o?'':' dominant-baseline="central"'}${it.a?` transform="rotate(${f2(it.a)} ${f2(it.x)} ${f2(it.y)})"`:''}>${esc(it.s)}</text>`;
  }
  return '';
}
/* Half the width of the picture: 500, or more when a ring reaches past that, so that
   nothing is cut off at the edge (the circle is then drawn a little smaller). */
const REACH={
  circle:p=>p.r, core:p=>p.size+Math.max(0,p.frames-1)*11,
  inscription:p=>p.r+p.size*.74, glyphs:p=>p.r+p.size*(p.band||p.frame!=='none'?1:.8),
  star:p=>{
    if(p.shape==='cross') return Math.hypot(p.r,p.r*p.width/100*.55);  // the corners of its arms
    if(p.shape==='foil'){ // wide lobes cross the centre and come out on the other side
      const r=p.r, phi=Math.PI/Math.max(3,Math.round(p.n)), sp=Math.sin(phi), rho=Math.min(r*.95,r*sp/(1+sp)*(1+p.width/180)), dd=r-rho;
      return r+2*Math.cos(phi)*Math.max(0,Math.sqrt(Math.max(0,rho*rho-dd*dd*sp*sp))-dd*Math.cos(phi)); }
    return p.r+(p.nodes&&p.shape==='star'?Math.max(3,p.weight*3.2):0);
  },
  spokes:p=>Math.max(p.r1,p.r2)+(p.style==='double'?p.weight:0), ticks:p=>p.r+(p.dir==='out'?p.len*1.8:p.dir==='both'?p.len*.9:0),
  petals:p=>p.r+p.size, orbits:p=>p.r+p.size,
  inner:p=>p.dist+p.r, symbol:p=>p.dist+p.size*(p.frame==='diamond'?1.56:p.frame==='none'?1.1:1.35),
  line:p=>{ const {pts,twigs}=linePoints(p); return Math.max(...[...pts,...twigs.flat()].map(([x,y])=>Math.hypot(x,y)))+(p.draw&&p.ends!=='none'?Math.max(5,p.weight*3.5)*2:0); },
  wear:()=>0  // a stain runs off the edge of the picture
};
function halfWidth(st){
  return Math.max(500,...st.rings.filter(r=>r.visible).map(r=>Math.ceil(REACH[r.type](r.p)+(r.p.weight||0)*(st.weight||1)/2+10)));
}
/* The drawing animation (`trace`: its length in seconds). Each ring has its turn, in the order of the stack: a sweep
   uncovers it from the top round, a star is drawn stroke by stroke, a point of light going ahead. SMIL, so that it
   also runs in a saved file, and so that a page can set its clock (svg.setCurrentTime). */
const TRACE_SHARE={circle:.8,inscription:1.6,star:1.6,glyphs:1.4,spokes:1,ticks:.9,petals:1,orbits:1.2,core:.9,inner:1.3,symbol:.6,line:.5,wear:.6};
function traceSlots(st,seconds){ // {ring id: [start, length]}; each ring starts when the one before is three quarters done
  const list=st.rings.filter(r=>r.visible), out={}; let at=0, end=0;
  list.forEach(r=>{ const d=TRACE_SHARE[r.type]; out[r.id]=[at,d]; end=at+d; at+=d*.75; });
  for(const k in out) out[k]=out[k].map(v=>v*seconds/(end||1));
  return out;
}
const traceTime=st=>Math.round(Math.min(14,2+st.rings.filter(r=>r.visible).reduce((a,r)=>a+TRACE_SHARE[r.type]*.6,0)));
/* hit: also draws wide invisible strokes, so that thin lines are easy to click */
const HIT=26;
const SOFT=[[0,1],[.45,.8],[.75,.3],[1,0]];   // how a soft blot fades towards its edge: [distance, strength]
const smearSteps=e=>[...Array(12)].map((_,i)=>[e.dx*(i+1)/12,e.dy*(i+1)/12,e.o*(1-i/13)]);
const appear=(s,at,dur)=>s?`<g opacity="0"><animate attributeName="opacity" to="1" begin="${f2(at)}s" dur="${f2(Math.max(.1,dur))}s" fill="freeze"/>${s}</g>`:'';
/* How one ring is drawn over time: `of` wraps its drawing, `mask` goes into the defs */
function sweep(ring,at,dur,id,box,H,pal){
  const p=ring.p, spots=spotsOf(ring.type,p), [x,y]=spots.length===1?spots[0]:[0,0], back=p.spin==='-1', Q=H*2.2, end=f2(at+dur);
  const pen=pal.mode==='dark'?'#fff3d0':pal[p.ink]&&pal[p.ink]!=='none'?pal[p.ink]:pal.ink, clock=`begin="${f2(at)}s" dur="${f2(dur)}s"`;
  const light=move=>`<g opacity="0" pointer-events="none"><set attributeName="opacity" to="1" ${clock}/>${move}<circle r="13" fill="${pen}" opacity=".25"/><circle r="5" fill="${pen}"/></g>`;
  if(ring.type==='wear') return {mask:'',of:(s,turn)=>appear(turn(s),at,dur)};
  if(ring.type==='star'&&(p.shape||'star')==='star'){ // the strokes one after the other: only its own outline, the rest comes with it
    return {mask:'',of:(s,turn)=>turn(s.replace(/<path d="([^"]*)"([^>]*?)fill="([^"]*)" stroke="(?!none|transparent)([^"]*)"([^>]*)\/>/,(_,d,a,fill,stroke,b)=>{
      const lines=d.split(/(?=M)/).filter(Boolean), each=dur*.92/lines.length;
      return (fill!=='none'?appear(`<path d="${d}"${a}fill="${fill}"/>`,at,dur*.3):'')+lines.map((q,i)=>{ const t=`begin="${f2(at+i*each)}s" dur="${f2(each)}s"`;
        return `<path d="${q}"${a}fill="none" stroke="${stroke}"${b} pathLength="1" stroke-dasharray="1 1.1" stroke-dashoffset="1.04"><animate attributeName="stroke-dashoffset" from="1.04" to="0" ${t} fill="freeze"/></path><g opacity="0" pointer-events="none"><set attributeName="opacity" to="1" ${t}/><animateMotion path="${q}" ${t}/><circle r="13" fill="${pen}" opacity=".25"/><circle r="5" fill="${pen}"/></g>`; }).join(''); })
      .replace(/<circle [^>]*stroke="(?!none|transparent)[^>]*\/>/g,m=>appear(m,at+dur*.75,dur*.25)))};
  }
  const r=ring.type==='inner'&&spots.length===1?p.r:ring.type==='symbol'?p.size:ring.type==='line'?0:p.r||p.r2||p.size||0;
  return {mask:`<mask id="${id}" maskUnits="userSpaceOnUse" ${box}><g transform="translate(${f2(x)} ${f2(y)}) scale(${back?-1:1} 1) rotate(-90)"><circle r="${f2(Q/2)}" fill="none" stroke="#fff" stroke-width="${f2(Q)}" pathLength="1" stroke-dasharray="1 1.1" stroke-dashoffset="1.01"><animate attributeName="stroke-dashoffset" from="1.01" to="0" ${clock} fill="freeze"/></circle></g><rect ${box} fill="#fff" opacity="0"><set attributeName="opacity" to="1" begin="${end}s"/></rect></mask>`,
    of:(s,turn)=>`<g mask="url(#${id})">${turn(s)}</g>`+(r?`<g transform="translate(${f2(x)} ${f2(y)})">${light(`<animateTransform attributeName="transform" type="rotate" from="0" to="${back?-360:360}" ${clock}/>`).replace(/<circle /g,`<circle cy="${f2(-r)}" `)}</g>`:'')};
}
function sceneSVG(st,{mode='light',bg='none',anim=false,forExport=false,selected=null,thumb=false,hit=false,fontCSS='',trace=0,key=''}={}){ // key: a word of its own for each circle, when a page shows several
  const pal=palette(st,mode,bg); const W=st.weight||1; const washId=key?`wash-${key}`:thumb?`wash-${st.inkArch}`:'wash';
  const H=halfWidth(st), box=`x="${-H}" y="${-H}" width="${2*H}" height="${2*H}"`;
  const cut=bg==='transparent'; let wash='', nMask=0, body0='', masks='', plain=null; // body0: the rings drawn so far; plain: the same without its smears, once there is one
  let o=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-H} ${-H} ${2*H} ${2*H}"${forExport?' width="1000" height="1000"':''}>`;
  if(forExport) o+=`<style>${fontCSS||`@import url('${FONT_CSS_URL}');`}${usedUserFonts(st).map(f=>`@font-face{font-family:"${fontFamilyOf(f.id)}";src:url(data:${f.mime};base64,${f.b64});}`).join('')}</style>`;
  o+=`<defs><radialGradient id="${washId}" r="0.5"><stop offset="0" stop-color="${pal.wash}" stop-opacity="${mode==='light'?.16:.22}"/><stop offset=".75" stop-color="${pal.wash}" stop-opacity="${mode==='light'?.05:.06}"/><stop offset="1" stop-color="${pal.wash}" stop-opacity="0"/></radialGradient>`;
  if(bg==='parchment') o+=`<radialGradient id="parch" r="0.71"><stop offset="0" stop-color="${PAPER.light}"/><stop offset=".68" stop-color="${PAPER.light}"/><stop offset="1" stop-color="#d4bc89"/></radialGradient>`;
  o+='@masks</defs>';
  if(bg==='parchment') o+=`<rect ${box} fill="url(#parch)"/>`;
  if(bg==='night') o+=`<rect ${box} fill="${PAPER.dark}"/>`;
  if(st.wash!==false) wash=`<circle r="480" fill="url(#${washId})"/>`;
  const slots=trace?traceSlots(st,trace):null, still=s=>s;
  if(slots) wash=appear(wash,0,trace*.6);
  for(const ring of st.rings){
    if(!ring.visible) continue;
    const all=RENDER[ring.type](ring.p), rp=ringPal(pal,ring.p), sp=+ring.p.spin;
    const [t0,dt]=slots?slots[ring.id]:[0,0], shown=slots?s=>appear(s,t0,dt*.5):still;
    const turn=s=>(anim && sp) ? `<g><animateTransform attributeName="transform" type="rotate" from="0 0 0" to="${sp*360} 0 0" dur="${ring.p.period}s" repeatCount="indefinite"/>${s}</g>` : s;
    const drawn=!slots?turn:s=>{ const id=`trace-${ring.id}-${nMask++}`, k=sweep(ring,t0,dt,id,box,H,pal); masks+=k.mask; return k.of(s,turn); };
    const group=s=>s?`<g${thumb?'':` data-ring="${ring.id}"`}${selected===ring.id?' class="sel"':''}>${drawn(s)}</g>`:'';
    const hits=hit?all.filter(it=>it.w>0&&it.ink).map(it=>itemSVG(it,rp,W,true)).join('')+spotsOf(ring.type,ring.p).map(([x,y,r])=>`<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(r)}" fill="transparent"/>`).join(''):'';
    // Holes in what is already drawn. A breaking line cuts the rings beneath it (not the wash);
    // on a transparent picture the parchment parts are holes too: there is no paper to hide what is under them.
    const holes=(list,role,andWash)=>{
      if(!list.length) return;
      const id=`cut-${ring.id}${thumb?'-t':''}-${nMask++}`;
      masks+=`<mask id="${id}" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="#fff"/>${shown(turn(list.map(it=>itemSVG({...it,w:0},{[role]:'#000'},W)).join('')))}</mask>`;
      const under=s=>`<g mask="url(#${id})">${s}</g>`; body0=under(body0); if(plain!==null) plain=under(plain); if(andWash&&wash) wash=`<g mask="url(#${id})">${wash}</g>`;
    };
    if(ring.type==='wear'&&all[0].k!=='p'){
      const e=all[0], id=`wear-${ring.id}${thumb?'-t':''}`, c=([x,y,r,a],fill)=>`<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(r)}" fill="${fill}"${a?` fill-opacity="${f2(a)}"`:''}/>`;
      const soft=(n,hex)=>`<radialGradient id="${id}-${n}">${SOFT.map(([at,a])=>`<stop offset="${at}" stop-color="${hex}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
      const mask=(n,inner)=>`<mask id="${id}-${n}" maskUnits="userSpaceOnUse" ${box}>${inner}</mask>`;
      const wipe=e.k==='smear'?e.blots.map(b=>[b[0],b[1],b[2],e.wipe]):e.blots, worn=s=>`<g mask="url(#${id}-m)">${s}</g>`;
      masks+=soft('b','#000')+mask('m',`<rect ${box} fill="#fff"/>${shown(turn(wipe.map(b=>c(b,`url(#${id}-b)`)).join('')+(e.flecks||[]).map(b=>c(b,'#000')).join('')))}`);
      if(e.k==='fade'){ body0=worn(body0); if(plain!==null) plain=worn(plain); }
      else { // copies of the drawing, each a little further and fainter. They repeat `plain`, never another smear.
        if(plain===null) body0=`<g id="${id}">${body0}</g>`; else masks+=`<g id="${id}">${plain}</g>`;
        plain=`<use href="#${id}"/>`;
        masks+=soft('w','#fff')+mask('s',shown(turn(e.blots.map(b=>c(b,`url(#${id}-w)`)).join(''))));
        body0=worn(body0)+`<g mask="url(#${id}-s)" pointer-events="none">${smearSteps(e).map(([x,y,o])=>`<use href="#${id}" x="${f2(x)}" y="${f2(y)}" opacity="${f2(o)}"/>`).join('')}</g>`; }
      const [x,y]=spotsOf('wear',ring.p)[0];
      body0+=group(hits+(hit&&selected===ring.id?`<circle cx="${f2(x)}" cy="${f2(y)}" r="${ring.p.size}" fill="none" stroke="${pal.primary}" stroke-width="1.5" stroke-dasharray="6 6" opacity=".6"/>`:''));
      continue;
    }
    const inOrder=!!ring.p.own&&all.some(it=>it.fill==='cut');   // a line that breaks one of its own rings, not only those beneath it
    if(!inOrder) holes(all.filter(it=>it.fill==='cut'),'cut',false);
    const items=inOrder?all:all.filter(it=>it.fill!=='cut'), draw=list=>list.filter(it=>it.fill!=='cut').map(it=>itemSVG(it,rp,W)).join('');
    const put=(s,over='')=>{ body0+=group(over+s); if(plain!==null&&s) plain+=turn(s); };
    if(!cut&&!inOrder){ put(draw(items),hits); continue; }
    if(inOrder&&hits) put('',hits);
    const layers=[[]]; items.forEach(it=>{ if(it.layer) layers.push([]); layers[layers.length-1].push(it); });
    layers.forEach(list=>{ if(inOrder) holes(list.filter(it=>it.fill==='cut'),'cut',false);
      const first=cut?list.findIndex(it=>it.fill==='paper'):-1;
      if(first>=0){ put(draw(list.slice(0,first))); holes(list.filter(it=>it.fill==='paper'),'paper',true); list=list.slice(first); }
      put(draw(list)); });
  }
  return o.replace('@masks',()=>masks)+wash+body0+'</svg>';
}

/* =====================================================================
   CANVAS OUTPUT (PNG)
   ===================================================================== */
async function ensureFonts(st){
  if(!document.fonts) return;
  const loads=[['600 40px Cinzel','ABC'],['40px "EB Garamond"','ΑΒΓ'],['40px "Noto Sans Runic"','ᚠᚢᚦ'],['40px "Noto Sans Ogham"','ᚁᚂ'],['40px "Noto Sans Symbols"','☉♈🜍'],['40px "Noto Sans Symbols 2"','✠⁘'],['40px "Uncial Antiqua"','AB'],['40px MedievalSharp','AB'],['40px Metamorphous','AB'],['40px UnifrakturMaguntia','Ab'],['40px "Noto Sans Glagolitic"','ⰀⰁ'],['40px "Noto Sans Gothic"','𐌰𐌱'],['40px "Noto Sans Phoenician"','𐤀𐤁'],['40px "Noto Sans Old Italic"','𐌀𐌁'],...USER_FONTS.map(f=>[`40px "${fontFamilyOf(f.id)}"`,'AB'])];
  // the web fonts come in slices: load the ones that hold this circle's own signs
  if(st){ const by={}, whole=set=>{ const S=SETS[set]; S.glyphs.forEach(gl=>(by[S.font]=by[S.font]||new Set()).add(S.lower?gl.c.toLowerCase():gl.c)); };
    st.rings.filter(r=>r.visible).forEach(r=>{ RENDER[r.type](r.p).forEach(it=>{ if(it.k==='t') (by[it.font]=by[it.font]||new Set()).add(it.s.replace(/\uFE0E/g,'')); if(it.line&&r.type==='inner') whole(it.line); });
      if(r.type==='inscription') whole(r.p.script); });
    Object.entries(by).forEach(([f,s])=>loads.push([`40px ${f}`,[...s].join('')])); }
  await Promise.all(loads.map(([f,t])=>document.fonts.load(f,t).catch(()=>{})));
}
/* The letters a circle uses, as @font-face rules with the fonts inside: an SVG that needs nothing
   from the web. Google Fonts cuts each font down to those letters. Throws when offline. */
const WEB_FONTS={Cinzel:':wght@500'}; ['EB Garamond','UnifrakturMaguntia','Uncial Antiqua','MedievalSharp','Metamorphous','Noto Sans Runic','Noto Sans Ogham','Noto Sans Symbols','Noto Sans Symbols 2','Noto Sans Glagolitic','Noto Sans Gothic','Noto Sans Phoenician','Noto Sans Old Italic'].forEach(n=>{ WEB_FONTS[n]=''; });
const fontCSSCache=new Map();
async function svgFonts(st){
  const by={};
  st.rings.filter(r=>r.visible).forEach(r=>RENDER[r.type](r.p).forEach(it=>{ if(it.k!=='t') return;
    it.font.split(',').map(n=>n.trim().replace(/"/g,'')).filter(n=>n in WEB_FONTS).forEach(n=>{ by[n]=by[n]||new Set(); Array.from(it.s.replace(/\uFE0E/g,'')).forEach(ch=>by[n].add(ch)); }); }));
  return (await Promise.all(Object.entries(by).map(([name,chars])=>fontInside(name+WEB_FONTS[name],[...chars].sort().join(''))))).join('');
}
async function fontInside(family,chars){
  const url=`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace('%3A',':').replace('%40','@')}&text=${encodeURIComponent(chars)}`;
  if(fontCSSCache.has(url)) return fontCSSCache.get(url);
  const res=await fetch(url); if(!res.ok){ if(res.status===400) return ''; throw new Error('fonts'); }   // 400: none of these letters in that font
  let text=(await res.text()).replace(/\/\*[^]*?\*\//g,'');
  for(const [,src] of [...text.matchAll(/url\(([^)]+)\)/g)]){
    const f=await fetch(src.replace(/["']/g,'')); if(!f.ok) throw new Error('fonts');
    const b64=abToB64(await f.arrayBuffer()); text=text.replace(src,()=>`data:font/woff2;base64,${b64}`);
  }
  fontCSSCache.set(url,text); return text;
}
function drawCanvas(st,size,{mode,bg,pad=1}){ // pad: 1.2 leaves a fifth more room round it
  const cv=document.createElement('canvas'); cv.width=size; cv.height=size;
  const c=cv.getContext('2d'); const pal=palette(st,mode,bg); const W=st.weight||1; const H=halfWidth(st)*pad;
  c.setTransform(size/(2*H),0,0,size/(2*H),size/2,size/2);
  if(bg==='parchment'){ const gr=c.createRadialGradient(0,0,0,0,0,H*1.414); gr.addColorStop(0,PAPER.light); gr.addColorStop(.68,PAPER.light); gr.addColorStop(1,'#d4bc89'); c.fillStyle=gr; c.fillRect(-H,-H,2*H,2*H); }
  if(bg==='night'){ c.fillStyle=PAPER.dark; c.fillRect(-H,-H,2*H,2*H); }
  if(st.wash!==false){ const gr=c.createRadialGradient(0,0,0,0,0,480); const a=mode==='light'?.16:.22;
    const rgba=(hex,al)=>`rgba(${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)},${al})`;
    gr.addColorStop(0,rgba(pal.wash,a)); gr.addColorStop(.75,rgba(pal.wash,mode==='light'?.05:.06)); gr.addColorStop(1,rgba(pal.wash,0));
    c.fillStyle=gr; c.beginPath(); c.arc(0,0,480,0,Math.PI*2); c.fill(); }
  // a breaking line or a bare sign cuts the rings, not the paper beneath: they are then drawn on a sheet of their own
  const apart=st.rings.some(r=>r.visible&&OFF_CENTRE.includes(r.type)&&RENDER[r.type](r.p).some(it=>it.fill==='cut')); let k=c;
  if(apart){ const sheet=document.createElement('canvas'); sheet.width=sheet.height=size; k=sheet.getContext('2d'); k.setTransform(c.getTransform()); }
  let rp=pal;
  const col=r=>{ const c=r==null?'none':inkOf(rp,r); return c==='none'?null:c; };
  const erase=(ctx,it,path)=>{ ctx.save(); ctx.globalCompositeOperation='destination-out'; ctx.fillStyle='#000'; ctx.fill(path,it.rule||'nonzero'); ctx.restore(); };
  const blots=(ctx,list,a)=>list.forEach(([x,y,r,f])=>{ const gr=ctx.createRadialGradient(x,y,0,x,y,r); SOFT.forEach(([at,v])=>gr.addColorStop(at,`rgba(0,0,0,${v*(a||f)})`)); ctx.fillStyle=gr; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill(); });
  const wear=(ctx,it)=>{
    let smear=null;
    if(it.k==='smear'){ const z=size/(2*H), sheet=()=>{ const s=document.createElement('canvas'); s.width=s.height=size; return s.getContext('2d'); };
      smear=sheet(); smearSteps(it).forEach(([x,y,o])=>{ smear.globalAlpha=o; smear.drawImage(ctx.canvas,x*z,y*z); });
      const area=sheet(); area.setTransform(ctx.getTransform()); blots(area,it.blots); smear.globalAlpha=1; smear.globalCompositeOperation='destination-in'; smear.drawImage(area.canvas,0,0); }
    ctx.save(); ctx.globalCompositeOperation='destination-out'; blots(ctx,it.blots,it.wipe); ctx.fillStyle='#000';
    (it.flecks||[]).forEach(([x,y,r])=>{ ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill(); }); ctx.restore();
    if(smear){ ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.drawImage(smear.canvas,0,0); ctx.restore(); }
  };
  for(const ring of st.rings){
    if(!ring.visible) continue;
    rp=ringPal(pal,ring.p);
    for(const it of RENDER[ring.type](ring.p)){
      if(it.k==='fade'||it.k==='smear'){ wear(k,it); continue; }
      [k,...(apart?[c]:[])].forEach(ctx=>ctx.save());
      if(it.k==='t'){
        k.translate(it.x,it.y); if(it.a) k.rotate(rad(it.a));
        const o=textShift(it);
        k.font=`${it.size}px ${it.font}`; k.textAlign='center'; k.textBaseline=o?'alphabetic':'middle'; k.fillStyle=col(it.ink);
        const X=o?o.x:0, Y=o?o.y:0;
        if(!it.open) k.fillText(it.s,X,Y);
        else {
          if(it.fill==='paper'&&bg==='transparent') [k,...(apart?[c]:[])].forEach(ctx=>{ ctx.setTransform(k.getTransform()); ctx.font=k.font; ctx.textAlign=k.textAlign; ctx.textBaseline=k.textBaseline; ctx.fillStyle='#000'; ctx.globalCompositeOperation='destination-out'; ctx.fillText(it.s,X,Y); ctx.globalCompositeOperation='source-over'; });
          else if(col(it.fill)){ k.fillStyle=col(it.fill); k.fillText(it.s,X,Y); }
          if(it.w>0){ k.lineWidth=it.w*W; k.lineJoin='round'; k.strokeStyle=col(it.ink); k.strokeText(it.s,X,Y); }
        }
      } else {
        if(it.o) k.globalAlpha=it.o;
        const path=it.k==='p'?new Path2D(it.d):new Path2D(); if(it.k==='c') path.arc(it.x||0,it.y||0,it.r,0,Math.PI*2);
        if(it.tr) [k,...(apart?[c]:[])].forEach(ctx=>{ ctx.translate(it.tr.x,it.tr.y); ctx.rotate(rad(it.tr.a)); if(it.tr.s) ctx.scale(it.tr.s,it.tr.s); });
        // on a transparent picture the parchment parts are holes, so that they still hide the lines beneath
        if(it.fill==='cut') erase(k,it,path);
        else if(it.fill==='paper'&&bg==='transparent'){ erase(k,it,path); if(apart) erase(c,it,path); }
        else if(col(it.fill)){ k.fillStyle=col(it.fill); k.fill(path,it.rule||'nonzero'); }
        const w=(it.w||0)*W/((it.tr||{}).s||1); if(w>0&&it.ink&&col(it.ink)){ k.lineWidth=w; k.strokeStyle=col(it.ink); if(it.k==='p'){ k.lineJoin='round'; k.lineCap='round'; }
          if(it.dash==='dot'){ k.setLineDash([0.001,w*3.2]); k.lineCap='round'; } else if(it.dash==='dash'){ k.setLineDash([w*5,w*3.5]); k.lineCap='round'; }
          k.stroke(path); }
      }
      [k,...(apart?[c]:[])].forEach(ctx=>ctx.restore());
    }
  }
  if(apart){ c.setTransform(1,0,0,1,0,0); c.drawImage(k.canvas,0,0); }
  return cv;
}

/* =====================================================================
   STATES  —  the same circle dormant, active or spent: pictures of one size,
   framed alike, that take each other's place on a battle map
   ===================================================================== */
const STATES=[['dormant','Dormant'],['active','Active'],['spent','Spent']];
function stateCanvas(st,size,{state='active',mode='light',bg='transparent',lightOnly=false}={}){
  const sheet=(n=size)=>{ const cv=document.createElement('canvas'); cv.width=cv.height=n; const c=cv.getContext('2d'); c.imageSmoothingQuality='high'; return c; };
  const PAD=1.18, dark=mode==='dark', pal=palette(st,state==='active'?'dark':mode,'none');
  const inked=m=>{ const c=drawCanvas({...st,wash:false},size,{mode:m,bg:'transparent',pad:PAD}).getContext('2d'); c.setTransform(1,0,0,1,0,0); return c; };
  const over=(c,op,colour,a=1)=>{ c.save(); c.globalCompositeOperation=op; c.globalAlpha=a; c.fillStyle=colour; c.fillRect(0,0,size,size); c.restore(); return c; };
  // soft light: the drawing made small, step by step, then large again
  const blurred=(src,steps)=>{ let cv=src, n=size; const down=[]; for(let i=0;i<steps;i++){ n=Math.max(4,Math.round(n/2)); const c=sheet(n); c.drawImage(cv,0,0,n,n); cv=c.canvas; down.push(n); }
    for(let i=down.length-2;i>=-1;i--){ const k=i<0?size:down[i], c=sheet(k); c.drawImage(cv,0,0,k,k); cv=c.canvas; }
    const c=cv.getContext('2d'), g=c.createRadialGradient(size/2,size/2,size*.43,size/2,size/2,size*.5); g.addColorStop(0,'#000'); g.addColorStop(1,'#0000'); c.globalCompositeOperation='destination-in'; c.fillStyle=g; c.fillRect(0,0,size,size); return cv; };   // (nothing left at the edge of the picture)
  const step=Math.log2(size/1024), out=sheet(), put=(cv,a=1,op='source-over')=>{ out.save(); out.globalCompositeOperation=op; out.globalAlpha=a; out.drawImage(cv,0,0); out.restore(); };
  const ground=(colour,a)=>{ const g=out.createRadialGradient(size/2,size/2,0,size/2,size/2,size*.46); g.addColorStop(0,colour+a); g.addColorStop(.7,colour+a); g.addColorStop(1,colour+'00'); out.fillStyle=g; out.fillRect(0,0,size,size); };
  if(bg!=='transparent') out.drawImage(drawCanvas({...st,rings:[],wash:false},size,{mode,bg}),0,0);
  if(state==='dormant'){ // drained of its colour, half gone into the ground
    const c=over(inked(mode),'source-atop',dark?'#8d8f86':'#3d372e',.78); put(c.canvas,dark?.55:.72); return out.canvas;
  }
  if(state==='active'){
    const c=inked('dark'), light=over(inked('dark'),'source-atop',pal.primary,.35).canvas;
    const paper=bg==='parchment', add=paper?'source-over':'lighter'; if(paper) ground('#170e07','c8');   // light does not show on pale paper: it is darkened first
    ground(pal.primary,bg==='transparent'?'30':'26');
    [[3.4,.95],[5,.9],[6.4,.8]].forEach(([n,a])=>{ const b=blurred(light,Math.max(1,Math.round(n+step))); put(b,paper?a*.6:a,add); if(n<6) put(b,a*(paper?.35:.7),add); });
    if(lightOnly) return out.canvas;
    put(c.canvas); put(over(inked('dark'),'source-atop','#ffffff',.9).canvas,.45); return out.canvas;
  }
  // spent: burnt into the ground, broken by flakes, a few embers left
  const R=makeRng(`${(st.full||st).seed}|spent`), c=over(inked(mode),'source-atop',dark?'#5d564e':'#1a1411',.94), at=(k)=>{ const [x,y]=polar(size/2/PAD*Math.sqrt(R.next())*k,R.next()*360); return [size/2+x,size/2+y]; };
  const soot=blurred(over(inked(mode),'source-atop','#0d0805',1).canvas,Math.max(1,Math.round(4.4+step)));
  put(soot,.75); put(soot,.55); ground('#0d0805','2e');
  c.save(); c.globalCompositeOperation='destination-out';
  for(let i=0;i<34;i++){ const [x,y]=at(1), r=size*(.02+.06*R.next()), g=c.createRadialGradient(x,y,0,x,y,r); g.addColorStop(0,`rgba(0,0,0,${.35+.5*R.next()})`); g.addColorStop(1,'rgba(0,0,0,0)'); c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r); }
  c.fillStyle='#000'; for(let i=0;i<900;i++){ const [x,y]=at(1); c.beginPath(); c.arc(x,y,size*(.0006+.0022*R.next()),0,7); c.fill(); }
  c.restore(); put(c.canvas,.92);
  const e=sheet(); for(let i=0;i<46;i++){ const [x,y]=at(.98), r=size*(.008+.02*R.next()), g=e.createRadialGradient(x,y,0,x,y,r); g.addColorStop(0,'rgba(255,196,96,1)'); g.addColorStop(.45,'rgba(236,92,26,.85)'); g.addColorStop(1,'rgba(150,30,8,0)'); e.fillStyle=g; e.fillRect(x-r,y-r,2*r,2*r); }
  e.globalCompositeOperation='destination-in'; e.drawImage(c.canvas,0,0);
  put(blurred(e.canvas,Math.max(1,Math.round(3+step))),.9,'lighter'); put(e.canvas); return out.canvas;
}

/* =====================================================================
   YOUR ALPHABETS (uploaded font files)
   ===================================================================== */
const USER_FONTS=[];
const fontFamilyOf=id=>`SigilUser-${id}`;
function abToB64(buf){ let s=''; const b=new Uint8Array(buf); for(let i=0;i<b.length;i+=0x8000) s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000)); return btoa(s); }
function b64ToAb(b64){ const s=atob(b64); const b=new Uint8Array(s.length); for(let i=0;i<s.length;i++) b[i]=s.charCodeAt(i); return b.buffer; }
async function registerFont(f){
  if(!/^\w+$/.test(f.id)||!Object.values(FONT_MIME).includes(f.mime)) throw new Error('font');
  const ff=new FontFace(fontFamilyOf(f.id), b64ToAb(f.b64)); await ff.load(); document.fonts.add(ff);
  SETS_RAW[`font-${f.id}`]={label:f.name, plural:`${f.name} letters`, lore:`the ${f.name} alphabet`, font:`"${fontFamilyOf(f.id)}", Cinzel, "Noto Sans Symbols 2", serif`,
    alphabet:true, base:'latin', lower:!!f.lower, adv:.82, sep:'·', rep:'✠', glyphs:AZ, user:f.id};
  const at=USER_FONTS.findIndex(x=>x.id===f.id); if(at<0) USER_FONTS.push(f); else USER_FONTS[at]=f;   // the same font with other settings
}
function saveUserFonts(){ try{ localStorage.setItem('sigil-grimoire-fonts', JSON.stringify(USER_FONTS)); return true; }catch(e){ return false; } }
async function loadUserFonts(){ let arr=[]; try{ arr=JSON.parse(localStorage.getItem('sigil-grimoire-fonts'))||[]; }catch(e){} for(const f of arr){ try{ await registerFont(f); }catch(e){} } }
const FONT_MIME={ttf:'font/ttf',otf:'font/otf',woff:'font/woff',woff2:'font/woff2'};

/* =====================================================================
   BOOK (whole spread → canvas → PNG / PDF)
   page = 1000 × 1414 units (A-series ratio)
   ===================================================================== */
const PG={w:1000,h:1414,pad:92};
const BOOKF={
  title:'"MedievalSharp", "IM Fell English", Georgia, serif',
  book:'"IM Fell English", "EB Garamond", Georgia, serif',
  sc:'"IM Fell English SC", "IM Fell English", Georgia, serif',
  initial:'"UnifrakturMaguntia", "IM Fell English", serif'
};
const BINK={ink:'#2b2117',sub:'#5e4b30',head:'#6b5636',rubric:'#9a2b1d',gold:'#a98228',faint:'#8a7552'};
/* How a page is written. A folio brings its own (L.look, admin_tools/folio-page.js), which can also have
   ornament(c,x,y,W), initial(c,letter,x,y,box) and size (of the text, 1 = as here), ruled (the text keeps to the lines) */
const BOOK_LOOK={
  title:s=>`${s}px ${BOOKF.title}`, text:(s,r={})=>r.sc?`${s}px ${BOOKF.sc}`:r.it?`italic ${s}px ${BOOKF.book}`:`${s}px ${BOOKF.book}`,
  head:'#241a10', ink:BINK.ink, sub:BINK.sub, rubric:BINK.rubric, run:BINK.head, faint:BINK.faint, meta:'#7a6544', line:'rgba(107,86,54,.45)', dots:'rgba(94,75,48,.6)'
};
/* The 12 colours of the binding (cover) and of the illuminated initial.
   cover: three stops of the leather; cap: the initial's ground (light, dark); letter: its colour.
   Ids match the bookColour enum of data/schema.js. */
const BOOK_COLOURS=[
  {id:'verdigris',label:'Verdigris',cover:['#1f4a33','#163826','#10291b'],cap:['#2f7a51','#1c4c32'],letter:'#ecc760'},
  {id:'oxblood',label:'Oxblood',cover:['#5c1b1b','#46140f','#2e0c0a'],cap:['#8e2a22','#5c1712'],letter:'#ecc760'},
  {id:'lapis',label:'Lapis',cover:['#1e3762','#162a4c','#0e1a33'],cap:['#2e5597','#1b3566'],letter:'#ecc760'},
  {id:'sable',label:'Sable',cover:['#2c2927','#1e1c1b','#121110'],cap:['#3d3935','#1d1b1a'],letter:'#ecc760'},
  {id:'tyrian',label:'Tyrian purple',cover:['#4c1d42','#3a1532','#260d21'],cap:['#76315f','#4a1c40'],letter:'#ecc760'},
  {id:'indigo',label:'Indigo',cover:['#282c5e','#1e2147','#14162f'],cap:['#3d4396','#262a5e'],letter:'#ecc760'},
  {id:'teal',label:'Teal',cover:['#174c4b','#113a3a','#0a2727'],cap:['#24716d','#154645'],letter:'#ecc760'},
  {id:'slate',label:'Slate',cover:['#3b4652','#2d363f','#1f262d'],cap:['#55626f','#343e48'],letter:'#ecc760'},
  {id:'umber',label:'Umber',cover:['#4d3421','#3a2718','#281a10'],cap:['#7a5332','#4b321f'],letter:'#ecc760'},
  {id:'vermilion',label:'Vermilion',cover:['#9a3221','#7a2618','#531a10'],cap:['#b8402b','#7e2818'],letter:'#f6dc8a'},
  {id:'saffron',label:'Saffron',cover:['#7c5619','#604213','#422c0b'],cap:['#c08a2a','#85591a'],letter:'#fff1c4'},
  {id:'vellum',label:'Vellum',cover:['#d3c196','#bba578','#9c865a'],cap:['#f3e7c7','#d9c492'],letter:'#8f2a1c',light:true}
];
const bookColour=id=>BOOK_COLOURS.find(c=>c.id===id)||BOOK_COLOURS[0];
/* The circle's own choice (recipe: book.cover / book.initial), unless a folio picks another */
function bookColours(st,text){
  const b=(st&&st.book)||{};
  return {cover:bookColour((text&&text.coverColour)||b.cover), initial:bookColour((text&&text.initialColour)||b.initial)};
}
async function ensureBookFonts(st){
  if(typeof document==='undefined'||!document.fonts) return;
  const loads=[['40px MedievalSharp','Ab'],['40px "IM Fell English"','Ab'],['italic 40px "IM Fell English"','Ab'],['40px "IM Fell English SC"','Ab'],['40px UnifrakturMaguntia','T']];
  try{ await Promise.all(loads.map(([f,t])=>document.fonts.load(f,t))); }catch(e){}
  await ensureFonts(st);
}
function setLS(c,v){ try{ c.letterSpacing=v; }catch(e){} }
/* side: verso | recto (the fold and the outer corners) | sheet (a scroll: neither) */
function pageBackground(c,x0,side,seedStr,{paper='#efe2c0',shade='150,110,50',corners=true,h=PG.h}={}){
  c.save();
  c.fillStyle=paper; c.fillRect(x0,0,PG.w,h);
  const R=makeRng(seedStr+side);
  for(let i=0;i<5200*h/PG.h;i++){ const x=x0+R.next()*PG.w, y=R.next()*h; c.fillStyle=`rgba(${R.chance(.5)?'120,90,40':'255,250,235'},${.03+R.next()*.07})`; c.fillRect(x,y,1+R.next()*1.6,1+R.next()*1.6); }
  if(side==='sheet'){ c.restore(); return; }
  const vg=c.createRadialGradient(x0+PG.w/2,PG.h/2,PG.h*.42,x0+PG.w/2,PG.h/2,PG.h*.78);
  vg.addColorStop(0,`rgba(${shade},0)`); vg.addColorStop(1,`rgba(${shade},.30)`); c.fillStyle=vg; c.fillRect(x0,0,PG.w,PG.h);
  const gx=side==='verso'?x0+PG.w:x0; const gg=c.createLinearGradient(gx,0,side==='verso'?gx-130:gx+130,0);
  gg.addColorStop(0,'rgba(70,45,15,.40)'); gg.addColorStop(.35,'rgba(70,45,15,.10)'); gg.addColorStop(1,'rgba(70,45,15,0)');
  c.fillStyle=gg; c.fillRect(x0,0,PG.w,PG.h);
  if(!corners){ c.restore(); return; }
  // corner ornaments on the outer edge
  const corner=new Path2D('M3 3h36M3 3v36M8 8h20M8 8v20M8 8l9 9M28 3c0 5 4 8 8 5M3 28c5 0 8 4 5 8');
  const outerX = side==='verso'? x0+14 : x0+PG.w-14;
  [[outerX,14,side==='verso'?1:-1,1],[outerX,PG.h-14,side==='verso'?1:-1,-1]].forEach(([x,y,sx,sy])=>{
    c.save(); c.translate(x,y); c.scale(sx*1.7,sy*1.7); c.strokeStyle=BINK.gold; c.lineWidth=1.3; c.stroke(corner);
    c.beginPath(); c.arc(17,17,2,0,Math.PI*2); c.fillStyle=BINK.gold; c.fill(); c.restore(); });
  c.restore();
}
function runHead(c,x0,left,right,leftItalic,k=BOOK_LOOK,inset=0){ // inset: past the corners of a border
  const y=PG.pad+18, xl=x0+PG.pad+8+inset, xr=x0+PG.w-PG.pad-8-inset;
  c.textBaseline='alphabetic';
  c.fillStyle=k.run;
  c.font=leftItalic?`italic 30px ${BOOKF.book}`:`25px ${BOOKF.sc}`; setLS(c,leftItalic?'0px':'2px'); c.textAlign='left'; c.fillText(left||'',xl,y);
  c.font=leftItalic?`25px ${BOOKF.sc}`:`italic 30px ${BOOKF.book}`; setLS(c,leftItalic?'2px':'0px'); c.textAlign='right'; c.fillText(right||'',xr,y);
  setLS(c,'0px');
  c.strokeStyle=k.line; c.lineWidth=1.5; c.beginPath(); c.moveTo(xl,y+14); c.lineTo(xr,y+14); c.stroke();
  return y+14;
}
/* word-wrap a list of runs; widthAt(lineIndex) gives the available width */
function layoutRuns(c,runs,widthAt,fontOf){
  const words=[];
  let glue=false;
  runs.forEach(r=>{ String(r.t).split(/(\s+)/).forEach(tok=>{ if(!tok) return; if(/^\s+$/.test(tok)){ glue=false; return; }
    if(glue&&words.length) words[words.length-1].segs.push({t:tok,r}); else words.push({segs:[{t:tok,r}],r}); glue=true; }); });
  words.forEach(w=>{ w.w=0; w.segs.forEach(s=>{ c.font=fontOf(s.r); s.w=c.measureText(s.t).width; w.w+=s.w; }); w.t=w.segs.map(s=>s.t).join(''); });
  c.font=fontOf({}); const sp=c.measureText(' ').width;
  const lines=[]; let cur=[], curW=0;
  words.forEach(w=>{
    const need=cur.length?curW+sp+w.w:w.w;
    if(cur.length && need>widthAt(lines.length)){ lines.push(cur); cur=[w]; curW=w.w; }
    else { if(cur.length) curW+=sp; cur.push(w); curW+=w.w; }
  });
  if(cur.length) lines.push(cur);
  return {lines,sp};
}
function drawLines(c,lay,x,y,lh,widthAt,indentAt,fontOf,colorOf,justify=true,seen=null){ // seen(word, x, y): told where each word is written
  lay.lines.forEach((line,li)=>{
    const W=widthAt(li); const total=line.reduce((s,w)=>s+w.w,0); const gaps=line.length-1;
    const last=li===lay.lines.length-1;
    const gap=(justify&&!last&&gaps>0)?(W-total)/gaps:lay.sp;
    let cx=x+indentAt(li);
    line.forEach(w=>{ if(seen) seen(w,cx,y+li*lh); let sx=cx; w.segs.forEach(s=>{ c.font=fontOf(s.r); c.fillStyle=colorOf(s.r); c.fillText(s.t,sx,y+li*lh); sx+=s.w; }); cx+=w.w+gap; });
  });
  return y+lay.lines.length*lh;
}
function drawVerso(c,x0,L,seed){
  pageBackground(c,x0,'verso',seed);
  writeVerso(c,x0,L,runHead(c,x0,L.folioV,L.chapter,true)+46);
}
/* The text of the left page, as large as it can be. low: how far down it may go */
function writeVerso(c,x0,L,top,{h=PG.h,low=PG.h-PG.pad-10}={}){
  const k=L.look||BOOK_LOOK, room=L.wideMargin?150:0;   // for the notes of a second hand
  if(L.marginal){ c.save(); c.translate(x0+PG.pad+14+room,h/2); c.rotate(-Math.PI/2); c.font=`21px ${BOOKF.sc}`; setLS(c,'3px'); c.fillStyle=k.faint; c.textAlign='center'; c.fillText(L.marginal,0,0); setLS(c,'0px'); c.restore(); }
  const left=x0+PG.pad+56+room, W=PG.w-PG.pad*2-56-8-room;
  // try decreasing sizes until everything fits
  for(let fs=Math.round(31*(k.size||1));fs>=16;fs-=1){
    const r=layoutVerso(c,L,left,W,top,fs,false);
    if(r<=low||fs===16){ L.over=r>low; layoutVerso(c,L,left,W,top,fs,true); break; }
  }
}
/* The illuminated initial of the grimoire: a gilt letter on a square of colour */
function drawInitial(c,letter,bx,by,box,cc){
  const g=c.createRadialGradient(bx+box*.35,by+box*.3,2,bx+box/2,by+box/2,box*.75); g.addColorStop(0,cc.cap[0]); g.addColorStop(1,cc.cap[1]);
  c.fillStyle=g; c.fillRect(bx,by,box,box);
  c.strokeStyle='#b8902f'; c.lineWidth=3; c.strokeRect(bx+1.5,by+1.5,box-3,box-3);
  c.strokeStyle='rgba(230,196,108,.6)'; c.lineWidth=1; c.strokeRect(bx+6,by+6,box-12,box-12);
  c.font=`${Math.round(box*.72)}px ${BOOKF.initial}`; c.fillStyle=cc.letter; c.textAlign='center';
  const ib=inkBox(letter,BOOKF.initial), is=Math.round(box*.72);
  c.textBaseline=ib?'alphabetic':'middle'; c.fillText(letter,bx+box/2+(ib?ib.dx*is:0),by+box/2+(ib?(ib.top+ib.bottom)/2*is:box*.04));
  c.textAlign='left'; c.textBaseline='alphabetic';
}
function layoutVerso(c,L,left,W,y0,fs,draw){
  const k=L.look||BOOK_LOOK; let y=y0; c.textAlign='left'; c.textBaseline='alphabetic';
  const seen=(part,size)=>L.words?(w,x,by)=>{ if(w.t) L.words.push({part,t:w.t,x,y:by,w:w.w,s:size}); }:null;
  // title
  const tfs=Math.round(fs*2.1), tlh=tfs*1.08;
  if(L.titleLa){
    const tl=layoutRuns(c,[{t:L.titleLa}],()=>W,()=>k.title(tfs));
    y+=tfs*.85;
    if(draw) drawLines(c,tl,left,y,tlh,()=>W,()=>0,()=>k.title(tfs),()=>k.head,false,seen('title',tfs));
    y+=(tl.lines.length-1)*tlh;
  }
  // gloss
  if(L.titleEn){
    const gfs=Math.round(fs*1.05);
    const gl=layoutRuns(c,[{t:L.titleEn}],()=>W,()=>k.text(gfs,{it:true}));
    y+=fs*1.25; if(draw) drawLines(c,gl,left,y,gfs*1.2,()=>W,()=>0,()=>k.text(gfs,{it:true}),()=>k.sub,false,seen('subtitle',gfs));
    y+=(gl.lines.length-1)*gfs*1.2;
  }
  // fleuron
  y+=fs*.95;
  if(draw&&k.ornament) k.ornament(c,left,y,W);
  else if(draw){ c.save(); c.translate(left,y); c.scale(1.9,1.9); c.strokeStyle=BINK.gold; c.fillStyle=BINK.gold; c.lineWidth=.8;
    c.beginPath(); c.moveTo(2,7); c.lineTo(46,7); c.moveTo(74,7); c.lineTo(118,7); c.stroke();
    c.beginPath(); c.moveTo(60,1); c.lineTo(66,7); c.lineTo(60,13); c.lineTo(54,7); c.closePath(); c.fill();
    c.beginPath(); c.arc(49,7,1.6,0,7); c.fill(); c.beginPath(); c.arc(71,7,1.6,0,7); c.fill(); c.restore(); }
  y+=fs*2.1;
  L.lines={y,step:fs*1.5,fs};   // where the text stands: the ruled lines of its paper go there
  // body: paragraphs, the first one with an illuminated initial
  const lh=fs*1.5, box=lh*2.85, indentN=3;
  const fontOf=r=>k.text(fs,r), onLine=v=>k.ruled?L.lines.y+Math.ceil((v-L.lines.y)/lh-.01)*lh:v;
  L.paras.forEach((runs,pi)=>{
    if(!runs.length) return;
    const cap=pi===0&&L.dropCap&&L.initial;
    const widthAt=cap?(i=>i<indentN?W-box-fs*.6:W):(i=>i===0&&pi>0?W-fs*1.4:W);
    const indentAt=cap?(i=>i<indentN?box+fs*.6:0):(i=>i===0&&pi>0?fs*1.4:0);
    const bl=layoutRuns(c,runs,widthAt,fontOf);
    if(draw){
      if(cap){
        const bx=left, by=y-fs*.8+2;
        if(!(k.initial&&k.initial(c,L.initial,bx,by,box))) drawInitial(c,L.initial,bx,by,box,L.capColour||BOOK_COLOURS[0]);
      }
      let first=cap&&L.words; // the initial belongs to the first word
      drawLines(c,bl,left,y,lh,widthAt,indentAt,fontOf,()=>k.ink,true,L.words?(w,x,by)=>{ seen('body',fs)(first?{...w,t:L.initial+w.t}:w,x,by); first=false; }:null);
    }
    y+=(cap?Math.max(bl.lines.length*lh, box+fs*.4):bl.lines.length*lh)+(k.ruled?0:fs*.25);
    y=onLine(y);
  });
  y+=(k.ruled?lh:fs*1.1)-lh;
  // rubric
  if(L.rubricLabel||L.rubricText){
    const rRuns=[...(L.rubricLabel?[{t:L.rubricLabel,sc:true}]:[]),...(L.rubricText?[{t:(L.rubricLabel?' ':'')+L.rubricText}]:[])];
    const rFont=r=>k.text(fs,r&&r.sc?r:{it:true}), rh=k.ruled?lh:lh*.97;
    y+=lh;
    const rl=layoutRuns(c,rRuns,()=>W,rFont);
    if(draw) drawLines(c,rl,left,y,rh,()=>W,()=>0,rFont,()=>k.rubric,false,seen('rubric',fs));
    y+=(rl.lines.length-1)*rh + (k.ruled?L.props.length&&lh:fs*.8);
  }
  // properties with dotted leaders
  const pfs=Math.round(fs*.95), plh=k.ruled?lh:pfs*1.5;
  if(L.props.length) y+=plh;
  L.props.forEach(([label,v])=>{
    c.font=k.text(pfs,{sc:true}); const kw=c.measureText(label).width;
    const vl=layoutRuns(c,[{t:v||' '}],()=>W-kw-60,()=>k.text(pfs));
    if(draw){
      c.fillStyle=k.sub; c.font=k.text(pfs,{sc:true}); c.textAlign='left'; c.fillText(label,left,y);
      if(L.words){ seen('table',pfs)({t:label,w:kw},left,y);
        c.font=k.text(pfs); vl.lines.forEach((ln,i)=>{ const t=ln.map(w=>w.t).join(' '), x0=left+W-c.measureText(t).width; let done=''; ln.forEach(w=>{ seen('table',pfs)(w,x0+c.measureText(done).width,y+i*plh); done+=w.t+' '; }); }); }
      c.font=k.text(pfs); c.fillStyle=k.ink; c.textAlign='right';
      vl.lines.forEach((ln,i)=>c.fillText(ln.map(w=>w.t).join(' '),left+W,y+i*plh));
      c.textAlign='left';
      const firstW=vl.lines.length?(c.font=k.text(pfs), c.measureText(vl.lines[0].map(w=>w.t).join(' ')).width):0;
      c.strokeStyle=k.dots; c.lineWidth=1.6; c.setLineDash([1.5,5]); c.lineCap='round';
      c.beginPath(); c.moveTo(left+kw+10,y-4); c.lineTo(left+W-firstW-10,y-4); c.stroke(); c.setLineDash([]);
    }
    y+=Math.max(1,vl.lines.length)*plh;
  });
  return y;
}
/* Where the plate stands on its page */
const PLATE={x:97,y:250,size:PG.w-PG.pad*2-10};
async function drawRecto(c,x0,L,st,withPlate=true){
  pageBackground(c,x0,'recto',(st.full||st).seed);
  runHead(c,x0,L.tabula,L.folioR,false);
  const size=PLATE.size, py=PLATE.y;
  if(withPlate){ const sc=c.getTransform().a; const res=Math.min(4096,Math.max(256,Math.round(size*sc*1.05)));
    c.drawImage(drawCanvas(st,res,{mode:'light',bg:'none'}),x0+PLATE.x,py,size,size); }
  drawCaption(c,x0+PG.w/2,py+size,L);
}
function drawCaption(c,x,y,L,size=PLATE.size){
  const k=L.look||BOOK_LOOK; c.textAlign='center'; c.textBaseline='alphabetic';
  if(L.capTitle){ c.font=k.title(50); c.fillStyle=k.head; c.fillText(L.capTitle,x,y+82,size); }
  if(L.capMeta){ c.font=`23px ${BOOKF.sc}`; setLS(c,'3px'); c.fillStyle=k.meta; c.fillText(L.capMeta,x,y+124,size); setLS(c,'0px'); }
}
/* The leather binding round the pages, and the edges of the leaves beneath */
function drawCover(c,W,H,bk,border=70){
  const cv0=bk.cover.cover, tool=bk.cover.light?'110,80,30':'214,177,90';
  const g=c.createLinearGradient(0,0,W,H); g.addColorStop(0,cv0[0]); g.addColorStop(.55,cv0[1]); g.addColorStop(1,cv0[2]);
  c.fillStyle=g; c.fillRect(0,0,W,H);
  c.strokeStyle=`rgba(${tool},.6)`; c.lineWidth=2; c.strokeRect(18,18,W-36,H-36);
  c.strokeStyle=`rgba(${tool},.35)`; c.lineWidth=1.5; c.strokeRect(28,28,W-56,H-56);
  for(let i=4;i>=1;i--){ c.fillStyle=i%2?'#cdb57f':'#bfa56c'; c.fillRect(border-1,border+i*3,W-border*2+2,PG.h); }
}
/* which: 'spread' | 'verso' | 'recto'; cover adds the leather binding. text: the DM's own words (see applyText):
   a folio, which can be a scroll too, is painted by admin_tools/folio-page.js. ground: a colour behind it */
async function renderBook(st,scale,{which='spread',cover=false,text=null,ground=''}={}){
  const folio=text&&root.Athenaeum.sigil.folio; if(folio) return folio.render(st,scale,{which,cover,text,ground});
  await ensureBookFonts(st);
  const L=loreOf(st,text), bk=bookColours(st,text); L.capColour=bk.initial;
  const pages=which==='spread'?2:1, border=cover?70:0;
  const W=(PG.w*pages+border*2), H=PG.h+border*2+(cover?16:0);
  const cv=document.createElement('canvas'); cv.width=Math.round(W*scale); cv.height=Math.round(H*scale);
  const c=cv.getContext('2d'); c.scale(scale,scale);
  if(cover) drawCover(c,W,H,bk,border);
  c.translate(border,border);
  if(which!=='recto') drawVerso(c,0,L,(st.full||st).seed);
  if(which!=='verso') await drawRecto(c,which==='spread'?PG.w:0,L,st);
  return cv;
}
let jsPDFPromise=null;
function loadJsPDF(){
  if(window.jspdf) return Promise.resolve(window.jspdf);
  if(!jsPDFPromise) jsPDFPromise=new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; s.onload=()=>window.jspdf?res(window.jspdf):rej(new Error('jsPDF missing')); s.onerror=()=>{ jsPDFPromise=null; rej(new Error('load failed')); }; document.head.appendChild(s); });
  return jsPDFPromise;
}
/* layout: 'spread' (one sheet: A3 landscape for a book, as long as it takes for a scroll) | 'pages' (two A4 pages). Resolves to a PDF Blob. */
async function bookPDF(st,{layout='spread',text=null}={}){
  const {jsPDF}=await loadJsPDF(), scale=1.65; // ≈ 200 dpi on A4
  const paint=which=>renderBook(st,scale,{which,text,ground:'#ffffff'}), put=(pdf,cv,x,y,w,h)=>pdf.addImage(cv.toDataURL('image/jpeg',.9),'JPEG',x,y,w,h);
  let pdf;
  if(layout==='spread'){
    const cv=await paint('spread'), w=cv.width/scale*.21, h=cv.height/scale*.21, a3=Math.abs(h-297)<1;
    pdf=new jsPDF({orientation:w>h?'landscape':'portrait',unit:'mm',format:a3?'a3':[w,h],compress:true});
    put(pdf,cv,0,0,w,a3?297:h);
  } else {
    pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
    for(const which of ['verso','recto']){   // a long sheet is made to fit its page
      if(which==='recto') pdf.addPage('a4','portrait');
      const cv=await paint(which), k=Math.min(210/cv.width,297.1/cv.height), w=cv.width*k, h=cv.height*k; put(pdf,cv,(210-w)/2,0,w,h);
    }
  }
  const L=loreOf(st,text);
  pdf.setProperties({title:L.titleLa||L.capTitle||'Folio',subject:L.titleEn||'',creator:'Sigil Grimoire'});
  return pdf.output('blob');
}
const canvasBlob=cv=>new Promise((res,rej)=>cv.toBlob(b=>b?res(b):rej(new Error('canvas')),'image/png'));
async function bookPNG(st,{text=null,scale=2}={}){ return canvasBlob(await renderBook(st,scale,{which:'spread',cover:true,text})); }
async function platePNG(st,{size=2048,bg='parchment'}={}){ await ensureFonts(st); return canvasBlob(drawCanvas(st,size,{mode:bg==='night'?'dark':'light',bg})); }

/* =====================================================================
   LORE (left page) and the DM's own words
   ===================================================================== */
const HEADS=[['Sigillum','Seal'],['Circulus','Circle'],['Clavis','Key'],['Vinculum','Binding'],['Custodia','Ward'],['Porta','Gate'],['Signum','Sign']];
const GENS=[['Lunae Silentis','the Silent Moon'],['Ignis Aeterni','the Undying Fire'],['Portae Clausae','the Closed Gate'],['Stellae Errantis','the Wandering Star'],
  ['Viae Occultae','the Hidden Road'],['Sanguinis Antiqui','the Old Blood'],['Silvae Virentis','the Greening Wood'],['Solis Invicti','the Unconquered Sun'],
  ['Umbrae Profundae','the Deep Shadow'],['Aquae Vivae','the Living Water'],['Coronae Aureae','the Golden Crown'],['Draconis Dormientis','the Sleeping Dragon'],
  ['Ventorum Septem','the Seven Winds'],['Noctis Perpetuae','the Endless Night']];
const SURFACES=['a floor of unhewn stone','vellum stretched on an ash hoop','the threshold of a door','salted earth','a slab of black basalt','the deck of a ship at anchor','a hearthstone swept clean'];
const RITES=['one hour, begun at dusk','the burning of a single candle','moonrise to moonset','seven slow breaths','a day and a night','the space of a whispered psalm'];
const ZOD_GEN=['Arietis','Tauri','Geminorum','Cancri','Leonis','Virginis','Librae','Scorpii','Sagittarii','Capricorni','Aquarii','Piscium'];
const HOURS=['Solis','Lunae','Martis','Mercurii','Iovis','Veneris','Saturni'];
function roman(n){const m=[[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];let s='';for(const [v,r] of m){while(n>=v){s+=r;n-=v;}}return s;}
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

/* Runs of one paragraph: *italic* and **small capitals** */
function parseInline(s){
  const out=[]; String(s).replace(/\s*\n\s*/g,' ').split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).forEach(tok=>{
    if(!tok) return;
    if(/^\*\*[^*]+\*\*$/.test(tok)) out.push({t:tok.slice(2,-2),sc:true});
    else if(/^\*[^*]+\*$/.test(tok)) out.push({t:tok.slice(1,-1),it:true});
    else out.push({t:tok});
  });
  return out;
}
const parseParas=text=>String(text||'').split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean).map(parseInline);
/* The first letter of the first paragraph goes into the illuminated initial */
function splitInitial(paras){
  const first=paras[0]&&paras[0][0];
  if(!first) return {initial:'',paras};
  const m=/^(\s*)(\S)/.exec(first.t); if(!m) return {initial:'',paras};
  const rest=[{...first,t:first.t.slice(m[0].length)},...paras[0].slice(1)];
  return {initial:m[2],paras:[rest,...paras.slice(1)]};
}
function parasHTML(paras){
  return paras.map(runs=>runs.map(r=>r.sc?`<span class="inscr">${esc(r.t)}</span>`:r.it?`<i>${esc(r.t)}</i>`:esc(r.t)).join(''));
}

/* ---------- what the lore says about the circle (shared by both flavours) ---------- */
// Which of the things the text describes have lost their signs: a players' copy must not name them
const blanksOf=vis=>{ const of=t=>vis.find(r=>r.type===t), none=r=>!!r&&!signsOf(r).length&&r.p.set!=='none';
  return {words:p=>String(p.text).includes('_'), glyphs:none(of('glyphs')), orbits:none(of('orbits')), core:!!of('core')&&of('core').p.blank}; };
function analyseCircle(st){
  const vis=st.rings.filter(r=>r.visible);
  const stars=vis.filter(r=>r.type==='star');
  let starDesc=null, mainStar=null;
  if(stars.length){
    const maxR=Math.max(...stars.map(s=>s.p.r));
    const top=stars.filter(s=>Math.abs(s.p.r-maxR)<2);
    mainStar=top.find(s=>(s.p.shape||'star')==='star'&&s.p.k>1)||top[0];
    const tri=top.filter(s=>(s.p.shape||'star')==='star'&&s.p.n===3&&s.p.k===1);
    starDesc = tri.length>=2 ? 'hexagram of two interlaced triangles' : figureName(mainStar.p);
  }
  const spins=vis.map(r=>+r.p.spin).filter(Boolean);
  return {
    vis, mainStar, starDesc,
    figs:stars.filter(s=>s!==mainStar&&(s.p.shape||'star')!=='star'),
    lost:blanksOf(vis),
    insc:vis.filter(r=>r.type==='inscription').sort((a,b)=>b.p.r-a.p.r),
    glyphRing:vis.find(r=>r.type==='glyphs'), core:vis.find(r=>r.type==='core'), orbits:vis.find(r=>r.type==='orbits'),
    dir: spins.length && spins.filter(s=>s<0).length>spins.length/2 ? 'widdershins' : 'sunwise',
    isStar: !!mainStar && (mainStar.p.shape||'star')==='star'
  };
}
const an=w=>/^([aeiou]|hour)/i.test(w)?'an':'a';
const numWord=n=>{ const u=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  const t=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  return n<20?u[n]:n<100?t[Math.floor(n/10)]+(n%10?'-'+u[n%10]:''):String(n); };

/* =====================================================================
   FANTASY FLAVOUR — an arcane tome of the D&D world. Names nothing of the
   setting except the schools of magic (same list as the spellSchool enum).
   ===================================================================== */
const FLAVOURS=[['historical','Grimoire (historical)'],['fantasy','Arcane tome (fantasy)']];
const SCHOOLS=['Abjuration','Conjuration','Divination','Enchantment','Evocation','Illusion','Necromancy','Transmutation','Blood','Chaos','Void'];
const SCHOOL_LINE={
  Abjuration:'Its magic is abjuration: it shields, seals and banishes.',
  Conjuration:'Its magic is conjuration: it brings what is far into this place.',
  Divination:'Its magic is divination: it shows what is hidden, distant or yet to come.',
  Enchantment:'Its magic is enchantment: it bends the minds of all who look upon it.',
  Evocation:'Its magic is evocation: it calls up raw force and lets it loose.',
  Illusion:'Its magic is illusion: it shows what is not there, and hides what is.',
  Necromancy:'Its magic is necromancy: it speaks with what has died, and is answered.',
  Transmutation:'Its magic is transmutation: it changes the nature of things.',
  Blood:'It is blood magic, and it drinks before it works.',
  Chaos:'It is chaos magic, and no two castings end alike.',
  Void:'It is void magic: it opens onto the nothing between the stars.'
};
/* The school a circle falls under when the user leaves it on Auto */
const SCHOOL_AUTO={
  summoning:{_:['Conjuration'],infernal:['Blood','Necromancy','Conjuration'],inkwork:['Necromancy','Conjuration'],amethyst:['Conjuration','Void']},
  warding:{_:['Abjuration'],heraldic:['Abjuration','Enchantment'],runic:['Abjuration']},
  passage:{_:['Conjuration'],amethyst:['Conjuration','Void'],celestial:['Conjuration','Divination']},
  transmutation:{_:['Transmutation'],infernal:['Transmutation','Blood']},
  binding:{_:['Abjuration','Enchantment'],infernal:['Blood','Abjuration'],amethyst:['Void','Abjuration']},
  scrying:{_:['Divination']},
  healing:{_:['Abjuration','Evocation'],druidic:['Transmutation','Abjuration'],infernal:['Blood']},
  cursing:{_:['Necromancy','Enchantment'],infernal:['Blood','Necromancy'],amethyst:['Void','Illusion']},
  communion:{_:['Divination','Necromancy'],inkwork:['Necromancy'],infernal:['Necromancy','Conjuration']},
  wild:{_:['Chaos','Void','Evocation','Divination','Illusion','Enchantment'],celestial:['Divination','Evocation'],amethyst:['Divination','Illusion','Void'],infernal:['Blood','Chaos','Necromancy'],inkwork:['Necromancy','Illusion']}
};
function schoolOf(st){
  if(SCHOOLS.includes(st.school)) return st.school;
  const T=SCHOOL_AUTO[purposeById(st.purpose).id]; const list=T[archById(st.arch).id]||T._;
  return makeRng(`${st.seed}|school`).pick(list);
}
const F_PURPOSE={
  summoning:{book:'Of Callings and Bindings', heads:['Circle','Calling','Binding','Summons'], noun:'summoning circle', verb:'calls and holds', object:'a creature of the outer planes',
    rubric:'Speak the true name only once the last line is closed, and never set foot inside the circle.',
    risk:'If a line breaks, the summoned is free, and remembers.', duration:['Until dispelled','24 hours','1 hour'], time:['1 hour','10 minutes','8 hours']},
  warding:{book:'Of Wards and Seals', heads:['Ward','Seal','Bulwark','Aegis'], noun:'ward', verb:'turns aside', object:'spells and blades sent against those within',
    rubric:'The ward holds until dawn, or until someone smudges a single stroke.',
    risk:'A smudged glyph opens a door in the ward.', duration:['Until dispelled','Until dawn','24 hours'], time:['10 minutes','1 hour','1 minute']},
  passage:{book:'Of Gates and Waystones', heads:['Gate','Waystone','Door','Threshold'], noun:'teleportation circle', verb:'binds', object:'two distant places into a single step',
    rubric:'Both circles must be drawn alike: one wrong glyph and you arrive somewhere else.',
    risk:'Travellers without the sigil sequence arrive scattered.', duration:['1 round','Instantaneous','1 minute'], time:['1 minute','10 minutes','1 hour']},
  transmutation:{book:'Of Changing Things', heads:['Crucible','Array','Alembic','Matrix'], noun:'transmutation array', verb:'unmakes and remakes', object:'whatever is set upon it',
    rubric:'What this circle has changed, it cannot change back.',
    risk:'An unbalanced array turns lead to ash, not gold.', duration:['Instantaneous','Permanent','1 hour'], time:['1 hour','8 hours','10 minutes']},
  binding:{book:'Of Chains and Prisons', heads:['Shackle','Chain','Lock','Fetter'], noun:'binding circle', verb:'holds fast', object:'whatever is brought inside it',
    rubric:'Name the condition of release aloud, or there will be none.',
    risk:'Each time the prisoner speaks, one link rusts.', duration:['Until dispelled','30 days','A year and a day'], time:['1 minute','1 hour','8 hours']},
  scrying:{book:'Of Mirrors and Far Sight', heads:['Eye','Mirror','Lens','Vigil'], noun:'scrying circle', verb:'looks upon', object:'a place or a creature, however far',
    rubric:'Fill the centre with still water, and do not touch its surface.',
    risk:'Whoever is watched may feel it, and turn round.', duration:['Concentration, up to 10 minutes','1 hour','Concentration, up to 1 minute'], time:['10 minutes','1 minute','1 hour']},
  healing:{book:'Of Mending', heads:['Balm','Mending','Wellspring','Mercy'], noun:'circle of mending', verb:'draws out', object:'poison, fever and pain',
    rubric:'Whoever lies inside must want to be healed.',
    risk:'The wound closes, but the scar moves to the caster.', duration:['Instantaneous','8 hours','1 hour'], time:['10 minutes','1 action','1 hour']},
  cursing:{book:'Of Curses and Hexes', heads:['Curse','Hex','Blight','Malison'], noun:'cursed circle', verb:'fastens', object:'ill luck to a single name',
    rubric:'Write the name of the accursed backwards, once, and burn the pen.',
    risk:'If the name is wrong, the curse chooses for itself.', duration:['Until dispelled','Seven days','Until the next new moon'], time:['1 hour','1 action','8 hours']},
  communion:{book:'Of Voices Beyond', heads:['Voice','Séance','Whisper','Parley'], noun:'circle of communion', verb:'opens', object:'a road for one voice, and no more',
    rubric:'Three questions may be asked. The fourth is asked of you.',
    risk:'Something else may answer first.', duration:['1 minute','10 minutes','Until the candles burn out'], time:['1 minute','10 minutes','1 hour']},
  wild:{book:'Of Wild Sigils', heads:['Sigil','Mark','Rune','Glyph'], noun:'sigil', verb:'gathers', object:'raw magic and the will of its maker',
    rubric:'No two scribes have ever drawn this sigil the same way twice.',
    risk:'Unknown. The last scribe did not write it down.', duration:['Concentration, up to 1 hour','1 minute','Until dispelled'], time:['1 action','1 minute','10 minutes']}
};
const F_OF=['of the Ashen Choir','of Nine Lanterns','of the Drowned Star','of Hollow Thrones','of the Unbidden Guest','of the Last Ember','of Whispering Iron',
  'of Seven Thresholds','of the Starless Road','of Silver Rain','of the Sleeping Wyrm','of the Broken Crown','of Glass and Thunder','of the Hungering Dark',
  'of the Pale Tide','of Bone and Lantern','of the Moth-Winged Door','of the Weeping Bell'];
const F_ADJ=['Ninefold','Unbroken','Hollow','Ashen','Gilded','Thrice-Sealed','Crimson','Starbound','Sunken','Wailing','Silent','Iron'];
const F_SOURCES=['a wizard’s travelling spellbook','a drowned grimoire','a dwarven rune-slate','an elven moon-scroll','a tiefling’s contract-ledger',
  'a goblin’s scrawled notes','the margins of a temple psalter','a lich’s discarded notebook','a sea-hag’s bargain-book','an academy examination paper'];
const F_SURFACES=['the floor of a tower room, in black marble','the deck of a ship at anchor','the flagstones of a forgotten crypt','the bark of an ancient oak',
  'a tavern table, in spilled ale','the inside of a sealed door','fresh snow, before dawn','a slab of cold-forged iron'];
const F_MATERIAL={verdant:['powdered emerald and dryad sap','emerald dust'],celestial:['liquid starlight and gold leaf','gold leaf'],infernal:['brimstone, ash and devil’s ichor','powdered brimstone'],
  druidic:['oak ash, moss and moonwater','oak ash'],runic:['forge-iron filings and red ochre','iron filings'],amethyst:['amethyst dust and quicksilver','amethyst dust'],
  inkwork:['squid ink and a raven-feather quill','ink of the finest kind'],tidal:['kraken ink and crushed pearl','crushed pearl'],heraldic:['vermilion and shell gold','shell gold']};
const F_MARGIN=['Copied under a waning moon','Copied by candlelight, third watch','Ink still wet when the wards failed','Do not read aloud','Copied twice; the first copy burned','Mind the seventh line'];
const F_SCRIPT={latin:'the high script',uncial:'the round hand of the scribes',blackletter:'court script',manuscript:'a hedge-wizard’s hand',arcane:'arcane capitals',
  runic:'Dwarvish runes',ogham:'druidic notches',greek:'the tongue of the first mages',glagolitic:'a forgotten northern script',gothic:'giant-script',
  phoenician:'the sea-folk’s merchant script',olditalic:'the letters of a dead tongue'};
const F_SETS={zodiac:'signs of the twelve heavenly houses',planets:'wandering stars',alchemy:'alchemist’s marks',elements:'elemental sigils',aspects:'star-aspects',
  hermetic:'warding signs',runic:'Dwarvish runes',ogham:'druidic marks',greek:'letters of the first mages',latin:'letters of the high script'};
const ordinal=n=>n+(n%100>=11&&n%100<=13?'th':['th','st','nd','rd'][n%10]||'th');

// The sentences about the off-centre elements
function offCentreLore(vis,flavour){
  const out=[], fan=flavour==='fantasy', of=t=>vis.filter(r=>r.type===t);
  const n=of('inner').reduce((a,r)=>a+Math.max(1,Math.min(12,Math.round(r.p.count))),0);
  if(n) out.push(n===1?` A lesser circle ${fan?'turns about a centre of its own':'stands within it, about a centre of its own'}.`:` ${cap(numWord(n))} lesser circles ${fan?'turn within it, each about its own centre':'stand within it, each about its own centre'}.`);
  const signs=of('symbol'), names=signs.map(r=>r.p.what==='shape'?`${an(figureName(symbolShape(r.p)))} ${figureName(symbolShape(r.p))}`:r.p.blank?'a sign now lost':`the sign of ${glyphName(r.p.set,r.p.index)}`);
  if(signs.length===1) out.push(` Apart from the rest ${fan?'floats':'stands'} ${names[0]}.`);
  else if(signs.length) out.push(` ${cap(numWord(signs.length))} ${fan?'marks float':'signs stand'} apart from the rest.`);
  const cuts=of('line').filter(r=>r.p.gap>0);
  if(cuts.length) out.push(cuts.some(r=>r.p.shape==='crack')?` A crack runs across it${fan?', and the magic leaks through':' and breaks its lines'}.`:` ${cuts.length>1?'Strokes cut':'A single stroke cuts'} across its lines.`);
  const worn=new Set(of('wear').map(r=>r.p.kind));
  if(worn.has('fade')) out.push(fan?' Part of its ink has gone pale, as if the magic had drunk it.':' Part of its ink has faded with age.');
  if(worn.has('smudge')) out.push(fan?' Something was dragged across it before the ink was dry.':' A sleeve has smudged it, before the ink was dry.');
  if(worn.has('blood')) out.push(fan?' There is blood on it, and no name beside the blood.':' A bloodstain covers part of it.');
  return out;
}

function buildLoreFantasy(st){
  const A=archById(st.arch), P=purposeById(st.purpose), FP=F_PURPOSE[P.id], src=st.full||st;   // a players' copy keeps the numbers and names of the full page
  const R=makeRng(`${src.seed}|tome|${P.id}`);
  const C=analyseCircle(st); const school=schoolOf({...src,school:st.school});
  const head=R.pick(FP.heads), of=R.pick(F_OF), adj=R.pick(F_ADJ), source=R.pick(F_SOURCES), surface=R.pick(F_SURFACES);
  const leaf=R.int(12,240), book=R.int(1,9), plate=R.int(1,60);
  const [material,matShort]=F_MATERIAL[A.id]||F_MATERIAL.verdant;
  const title=R.chance(.5)?`The ${head} ${of}`:`The ${adj} ${head}`;
  const fset=id=>F_SETS[id]||SETS[id].plural, fscript=id=>F_SCRIPT[id]||SETS[id].lore||SETS[id].label;

  const runs=[]; const T=t=>runs.push({t}); const SC=t=>runs.push({t,sc:true});
  T(`This ${FP.noun} is inked in ${material} upon ${surface}.`);
  if(C.starDesc) T(` Its ${C.starDesc} ${FP.verb} ${FP.object}.`);
  if(C.figs.length) T(` Within it lies ${an(figureName(C.figs[0].p))} ${figureName(C.figs[0].p)}.`);
  if(C.insc.length){
    const i0=C.insc[0].p; const gl=MOTTO[String(i0.text).toUpperCase().trim()];
    if(C.lost.words(i0)) T(` The ${C.insc.length>1?'outer ':''}ring bears words in ${fscript(i0.script)}, but some of their letters are gone.`);
    else { T(` The ${C.insc.length>1?'outer ':''}ring bears the words `); SC(String(i0.text).toUpperCase());
      T(`${gl?`, “${gl}”,`:''} in ${fscript(i0.script)}.`); }
  }
  if(C.lost.glyphs) T(` ${cap(numWord(C.glyphRing.p.count))} places about the centre stand empty.`);
  else if(C.glyphRing) T(` ${cap(numWord(C.glyphRing.p.count))} ${fset(C.glyphRing.p.set)} keep watch about the centre.`);
  else if(C.lost.orbits) T(` ${cap(numWord(C.orbits.p.count))} lesser circles stand empty.`);
  else if(C.orbits&&C.orbits.p.set!=='none') T(` ${cap(numWord(C.orbits.p.count))} lesser circles hold ${fset(C.orbits.p.set)}.`);
  offCentreLore(C.vis,'fantasy').forEach(T);
  if(C.lost.core) T(' The sign that burned at its heart is gone.');
  else if(C.core) T(` At its heart burns the sign of ${glyphName(C.core.p.set,C.core.p.index)}.`);
  T(` ${SCHOOL_LINE[school]}`);
  if(!C.vis.length){ runs.length=0; T('This page waits for a circle. Add a ring from the stack to begin.'); }

  const level=Math.max(1,Math.min(9,Math.round(src.rings.filter(r=>r.visible&&r.type!=='wear').length*0.6)+(P.id==='passage'?2:0)-1));
  const gp=[25,50,100,250,500,1000,1500,2500,5000][level-1];
  const props=[
    ['School', school],
    ['Level', `${ordinal(level)} level`],
    ['Casting time', R.pick(FP.time)],
    ['Components', `V, S, M (${matShort} worth ${gp} gp, consumed)`],
    ['Duration', R.pick(FP.duration)],
    ['Risk', FP.risk]
  ];
  return finishLore({
    titleLa:title, titleEn:`Copied from ${source}`,
    chapter:`Book ${roman(book)} · ${FP.book}`, folioV:`Leaf ${leaf}`, folioR:`Leaf ${leaf+1}`,
    tabula:`Plate ${plate}`, marginal:R.pick(F_MARGIN),
    fullParas:[runs], dropCap:true,
    rubricLabel:R.pick(['Mark well.','Warning.','Caution.']), rubricText:`Trace it ${C.dir}, from the outer ring inward. ${FP.rubric}`, props,
    capTitle:title, capMeta:`Plate ${plate} · ${school}${st.seed?` · Seed ${st.seed}`:''}`
  });
}
/* The lore of a circle in its own flavour, or in the one a folio picks */
function loreOf(st,text){
  const t=text||{};
  const s2={...st, flavour:t.flavour||st.flavour, school:t.school||st.school};
  return applyText(s2.flavour==='fantasy'?buildLoreFantasy(s2):buildLore(s2), text);
}

function buildLore(st){
  if(st.flavour==='fantasy') return buildLoreFantasy(st);
  const A=archById(st.arch), P=purposeById(st.purpose), src=st.full||st;
  const R=makeRng(`${src.seed}|lore|${P.id}`);
  const head=R.pick(HEADS), gen=R.pick(GENS);
  const verso=R.int(6,90)*2, chapter=R.int(1,12), plate=R.int(1,40);
  const sunDeg=R.int(1,30), sunSign=R.pick(ZOD_GEN), hour=R.pick(HOURS);
  const surface=R.pick(SURFACES), rite=R.pick(RITES);
  const vis=st.rings.filter(r=>r.visible);
  const stars=vis.filter(r=>r.type==='star');
  let starDesc=null, mainStar=null;
  if(stars.length){
    const maxR=Math.max(...stars.map(s=>s.p.r));
    const top=stars.filter(s=>Math.abs(s.p.r-maxR)<2);
    mainStar=top.find(s=>(s.p.shape||'star')==='star'&&s.p.k>1)||top[0];
    const tri=top.filter(s=>(s.p.shape||'star')==='star'&&s.p.n===3&&s.p.k===1);
    starDesc = tri.length>=2 ? 'hexagram of two interlaced triangles' : figureName(mainStar.p);
  }
  const figs=stars.filter(s=>s!==mainStar&&(s.p.shape||'star')!=='star');
  const insc=vis.filter(r=>r.type==='inscription').sort((a,b)=>b.p.r-a.p.r);
  const glyphRing=vis.find(r=>r.type==='glyphs');
  const core=vis.find(r=>r.type==='core');
  const orbits=vis.find(r=>r.type==='orbits'), lost=blanksOf(vis);

  const runs=[]; const T=t=>runs.push({t}); const SC=t=>runs.push({t,sc:true});
  T(`This ${P.noun} is drawn in ${A.material} upon ${surface}.`);
  if(starDesc) T(` Its ${starDesc} ${P.verb} ${P.object}.`);
  if(figs.length) T(` Within it lies ${an(figureName(figs[0].p))} ${figureName(figs[0].p)}.`);
  if(insc.length){
    const i0=insc[0].p; const gl=MOTTO[String(i0.text).toUpperCase().trim()]; const S=SETS[i0.script];
    if(lost.words(i0)) T(` The ${insc.length>1?'outer ':''}band bears words in ${S.lore||S.label}, but some of their letters are gone.`);
    else { T(` The ${insc.length>1?'outer ':''}band bears the words `); SC(String(i0.text).toUpperCase());
      T(`${gl?`, “${gl}”,`:''} written in ${S.lore||S.label}.`); }
  }
  if(lost.glyphs) T(` ${cap(numWord(glyphRing.p.count))} places about the centre stand empty.`);
  else if(glyphRing) T(` ${cap(numWord(glyphRing.p.count))} ${SETS[glyphRing.p.set].plural} stand in a ring about the centre.`);
  else if(lost.orbits) T(` ${cap(numWord(orbits.p.count))} lesser circles stand empty.`);
  else if(orbits&&orbits.p.set!=='none') T(` ${cap(numWord(orbits.p.count))} lesser circles hold ${SETS[orbits.p.set].plural}.`);
  offCentreLore(vis,'historical').forEach(T);
  if(lost.core) T(' The sign at its heart is gone.');
  else if(core) T(` At its heart is set the sign of ${glyphName(core.p.set,core.p.index)}.`);
  if(!vis.length){ runs.length=0; T('This page waits for a circle. Add a ring from the stack to begin.'); }

  const spins=vis.map(r=>+r.p.spin).filter(Boolean);
  const dir = spins.length && spins.filter(s=>s<0).length>spins.length/2 ? 'widdershins' : 'sunwise';

  const inks = st.inkOverride && Object.keys(st.inkOverride).length ? 'inks of the scribe’s own mixing' : archById(st.inkArch).inkNames;
  const isStar=mainStar&&(mainStar.p.shape||'star')==='star';
  const props=[
    ['Purpose', P.name],
    ['Rings', String(src.rings.filter(r=>r.visible&&r.type!=='wear').length)],
    isStar ? ['Points', mainStar.p.k>1?`${mainStar.p.n}, star {${mainStar.p.n}/${mainStar.p.k}}`:String(mainStar.p.n)] : ['Figure', mainStar?cap(figureName(mainStar.p)):'none'],
    ['Inks', inks],
    ['Rite', rite],
    ['Peril', P.peril]
  ];
  const titleLa=`${head[0]} ${gen[0]}`;
  return finishLore({
    titleLa, titleEn:`The ${head[1]} of ${gen[1]}`,
    chapter:`Caput ${roman(chapter)} · ${P.chapter}`, folioV:`Folio ${roman(verso)}`, folioR:`Folio ${roman(verso+1)}`,
    tabula:`Tabula ${roman(plate)}`, marginal:`Sol in ${roman(sunDeg)}° ${sunSign} · Hora ${hour}`,
    fullParas:[runs], dropCap:true,
    rubricLabel:'Rubrica.', rubricText:`Trace the rings from the outermost inward, ${dir}, and ${P.final}.`, props,
    capTitle:titleLa, capMeta:`Plate ${roman(plate)} · ${A.name}${st.seed?` · Seed ${st.seed}`:''}`
  });
}
/* Derived fields: the initial, the paragraphs without it, the HTML for the live book */
function finishLore(L){
  const sp=L.dropCap?splitInitial(L.fullParas):{initial:'',paras:L.fullParas};
  L.initial=sp.initial; L.paras=sp.paras;
  const html=parasHTML(L.paras);
  L.bodyHTML=html; L.body=html[0]||'';
  L.rubric=(L.rubricLabel?`<b>${esc(L.rubricLabel)}</b> `:'')+esc(L.rubricText||'');
  return L;
}
/* The DM's own words (a folio's `text`): an empty field keeps the generated
   text, a single "-" leaves that part blank. */
const TEXT_KEYS={folioLeft:'folioV',chapter:'chapter',marginal:'marginal',title:'titleLa',subtitle:'titleEn',
  rubricLabel:'rubricLabel',rubric:'rubricText',plateNumber:'tabula',folioRight:'folioR',caption:'capTitle',captionNote:'capMeta'};
function applyText(L,t){
  if(!t) return L;
  const out={...L};
  const val=v=>typeof v==='string'&&v.trim()!==''?(v.trim()==='-'?'':v.trim()):null;
  for(const [k,lk] of Object.entries(TEXT_KEYS)){ const v=val(t[k]); if(v!==null) out[lk]=v; }
  if(val(t.title)!==null&&val(t.caption)===null) out.capTitle=out.titleLa;
  if(val(t.rubric)===''&&val(t.rubricLabel)===null) out.rubricLabel='';
  const body=val(t.body); if(body!==null) out.fullParas=parseParas(body);
  if(t.pageCaps==='none') out.dropCap=false;
  if(t.hideTable) out.props=[];
  else if(Array.isArray(t.table)&&t.table.some(r=>r&&(r.label||r.value))) out.props=t.table.filter(r=>r&&(r.label||r.value)).map(r=>[String(r.label||''),String(r.value||'')]);
  return finishLore(out);
}


/* =====================================================================
   RECIPES (a saved circle: the Sigil Maker's "Save recipe" file)
   ===================================================================== */
function validState(o){ return !!o && typeof o.seed==='string' && Array.isArray(o.rings) && o.rings.every(r=>r&&TYPES[r.type]&&r.p&&typeof r.id==='string'); }
/* A recipe can come from someone else (a shared link, a file): every value is brought
   back to the kind its ring type expects before anything is drawn or written in the page. */
const isHex=v=>/^#[0-9a-f]{6}$/i.test(v||'');
function cleanParams(type,p,depth=0){
  const T=TYPES[type], out={}, d={spin:'0',period:120,...T.d};
  for(const k in d){
    const v=p[k]===undefined?d[k]:p[k], f=[...T.fields,...COMMON_FIELDS].find(x=>x.key===k);
    if(k==='own'){ out.own=cleanOwn(p.own,depth); continue; }
    if(typeof d[k]==='number'){ const n=+v; out[k]=Number.isFinite(n)?Math.min(k==='count'||k==='n'?200:1000,Math.max(k==='period'||k==='count'||k==='n'||k==='size'?1:k==='offset'||k==='index'||k==='weight'?0:-1000,n)):d[k]; }
    else if(typeof d[k]==='boolean') out[k]=!!v;
    else if(k==='color') out[k]=isHex(v)?v:d[k];
    else if(k==='set'||k==='script') out[k]=/^[\w-]{1,60}$/.test(v)?String(v):d[k];
    else if(f&&Array.isArray(f.options)) out[k]=f.options.some(([id])=>id===String(v))?String(v):d[k];
    else out[k]=String(v).slice(0,400);
  }
  return out;
}
// a circle inside a circle, whose own inner circles can hold one more: no deeper
function cleanOwn(o,depth){
  if(!o||!Array.isArray(o.rings)||depth>1) return null;
  const rings=o.rings.filter(r=>r&&TYPES[r.type]&&r.p&&r.visible!==false).slice(0,60).map(r=>({type:r.type,p:cleanRing(r,depth+1)}));
  return rings.length?{rings,weight:Math.min(5,Math.max(.1,+o.weight||1)),inks:Object.fromEntries(Object.entries(o.inks||{}).filter(([k,v])=>['primary','gilt','ink'].includes(k)&&isHex(v)))}:null;
}
function cleanRing(r,depth=0){ const p=cleanParams(r.type,r.p,depth); if(r.type==='symbol'&&!p.hide){ p.hide=true; p.back='none'; } return p; }
/* What a player changed in the book: shape 'scroll'; caps, the first letter ('uncial', 'plain' or 'none'), or letter, a style of scripts/initials.js */
function bookShape({shape,caps,letter}){
  const out={}; if(shape==='scroll') out.shape=shape;
  if(['uncial','plain','none'].includes(caps)) out.caps=caps;
  else if(letter&&typeof letter==='object'){ const kept=Object.entries(letter).slice(0,150).filter(([k,v])=>/^\w{1,30}$/.test(k)&&(Number.isFinite(v)||typeof v==='boolean'||(typeof v==='string'&&/^[#\w-]{0,60}$/.test(v)))); if(kept.length) out.letter=Object.fromEntries(kept); }
  return out;
}
function normalise(o){
  o.seed=o.seed.slice(0,60); o.rings=o.rings.slice(0,200);
  o.arch=archById(o.arch).id; o.inkArch=archById(o.inkArch||o.arch).id; o.purpose=purposeById(o.purpose).id;
  o.inkOverride=Object.fromEntries(Object.entries(o.inkOverride||{}).filter(([k,v])=>['primary','gilt','ink'].includes(k)&&isHex(v))); o.weight=+o.weight||1; o.wash=o.wash!==false;
  o.book={cover:bookColour((o.book||{}).cover).id, initial:bookColour((o.book||{}).initial).id, ...bookShape(o.book||{})};
  o.flavour=o.flavour==='fantasy'?'fantasy':'historical'; o.school=SCHOOLS.includes(o.school)?o.school:'';
  o.rings.forEach(r=>{ if(!/^[\w-]{1,40}$/.test(r.id)) r.id=uid(); r.p=cleanRing(r); r.visible=r.visible!==false; r.locked=!!r.locked; });
  return o;
}

/* =====================================================================
   PLAYERS' COPY  —  the circle with parts missing, as a puzzle
   gaps = {look: one of BLANKS, rings: {<ring id>: true (the whole ring) | [indexes of its missing signs]}}
   ===================================================================== */
/* The signs of a ring that can be taken out: [{i, name}]. The words of an inscription count once, however often they repeat */
function signsOf(ring){
  const p=ring.p;
  if(ring.type==='glyphs'||(ring.type==='orbits'&&p.set!=='none')) return [...Array(Math.round(p.count))].map((_,i)=>({i,g:signAt(p,i)})).filter(x=>x.g!==null).map(x=>({i:x.i,name:glyphName(p.set,x.g)}));
  if(ring.type==='inscription'){ const S=SETS[p.script], skip=new Set([S.sep,'_',' ']); return wordsSeq(p).map((c,i)=>({i,name:c})).filter(x=>!skip.has(x.name)); }
  if(!p.blank&&(ring.type==='core'||(ring.type==='symbol'&&p.what==='sign')||(ring.type==='star'&&p.shape==='sign'))) return [{i:0,name:glyphName(p.set,p.index)}];
  return [];
}
/* Where they stand on the plate: [{i, x, y, r}], several times the same i when the words repeat */
const signSpots=ring=>{ const ok=new Set(signsOf(ring).map(q=>q.i)); return ok.size?RENDER[ring.type](ring.p).filter(it=>it.k==='t'&&ok.has(it.sign)).map(it=>({i:it.sign,x:it.x,y:it.y,r:Math.max(9,Math.min(90,it.size*.55))})):[]; };
/* What is left holds no trace of what was taken: no seed (it would draw the whole circle again), no hidden ring,
   no sign or letter under its blank. `full`, for the text of the book only, is never saved (see circle() in sigil-maker.html). */
function playersCopy(st,gaps){
  const rings=[];
  st.rings.filter(r=>r.visible).forEach(r=>{
    const g=((gaps||{}).rings||{})[r.id]; if(g===true) return;
    const p={...r.p}; rings.push({id:r.id,type:r.type,locked:false,visible:true,p});
    const all=signsOf(r), gone=new Set(Array.isArray(g)?g:[]), left=all.filter(x=>!gone.has(x.i)); if(left.length===all.length) return;
    p.blankAs=(gaps||{}).look||'dots';
    if(r.type==='inscription'){ p.text=wordsSeq(r.p).map((c,i)=>gone.has(i)?'_':c).join(''); p.asDrawn=true; }
    else if(r.type==='glyphs'||r.type==='orbits'){
      const n=SETS[p.set].glyphs.length; p.signs=[...Array(Math.round(p.count))].map((_,i)=>{ const q=signAt(r.p,i); return gone.has(i)||q===null?'-':((q%n)+n)%n; }).join(' ');
      p.offset=0; if(!left.length) p.set='planets';
    } else { p.blank=true; p.index=0; p.set='planets'; }
  });
  return {...st,seed:'',rings,full:st};
}

root.Athenaeum = root.Athenaeum || {};
root.Athenaeum.sigil = {
  innerOf, allRings, BLANKS, signsOf, signSpots, playersCopy, traceTime, STATES, stateCanvas, PLATE, halfWidth,
  hashStr, makeRng, SEED_WORDS, randomSeed, FONTS, g, AZ, SETS_RAW, SETS, alphabets, symbolSets, glyphChar, glyphName, TRANS, translitWord, translitSeq, MOTTO, MOTTOES, mottoOf, mottoGroups, setMotto, ARCH, archById, PURPOSES, purposeById, INK_OPTS, FIXED_INKS, F, fInk, fColor, fW, setOpts, allSetOpts, SHAPES_LIST, SHAPE_COUNT_LABEL, FILL_OPTS, PETAL_OPTS, PETAL_PLURAL, TYPES, PAPERED, BACKS, COMMON_FIELDS, TYPE_ORDER, mk, NUMW, starName, figureName, generate, rerollRing, rad, polar, f2, circlePath, gcd, FIGURES, RENDER, hexMix, PAPER, palette, ringPal, esc, DASH, FONT_CSS_URL, usedUserFonts, itemSVG, OFF_CENTRE, spotsOf, angleOf, sceneSVG, svgFonts, ensureFonts, drawCanvas, USER_FONTS, fontFamilyOf, abToB64, b64ToAb, registerFont, saveUserFonts, loadUserFonts, FONT_MIME, PG, BOOKF, BINK, ensureBookFonts, setLS, pageBackground, runHead, layoutRuns, drawLines, drawVerso, layoutVerso, drawRecto, renderBook, BOOK_LOOK, writeVerso, drawCaption, drawCover, drawInitial, fontInside, loadJsPDF, bookPDF, canvasBlob, bookPNG, platePNG, HEADS, GENS, SURFACES, RITES, ZOD_GEN, HOURS, roman, cap, parseInline, parseParas, splitInitial, parasHTML, buildLore, finishLore, TEXT_KEYS, applyText, uid, validState, normalise, BOOK_COLOURS, bookColour, bookColours, FLAVOURS, SCHOOLS, schoolOf, buildLoreFantasy, loreOf, analyseCircle
};
})(window);
