

export const events = ['ketawa','hela','nangis','tercungap'];
// Five pitch targets in semitones, energy targets, overall rate, final stretch, accent depth
export const styles = {
  neutral: [[0,0,0,0,0], [1,1,1,1,1], 1,0,0],
  gembira: [[.9,2.25,1.1,2.0,.55],[1.07,1.21,1.11,1.2,1.02],1.043,.065,1.25],
  sedih: [[-.6,-1.05,-1.75,-2.1,-3.2],[.95,.91,.86,.76,.61],.944,.093,.25],
  tenang: [[-.55,-.2,-.55,-.85,-1.35],[.99,1.01,.95,.93,.87],.974,.054,.38],
  marah: [[-.15,.5,-.4,.3,-1.85],[1.19,1.32,1.18,1.26,1.11],1.031,.031,1.4],
  takut: [[1.65,2.5,1.8,2.7,1.4],[.92,.87,.95,.87,.81],1.057,.07,.47],
  terkejut: [[1.45,3.8,1.05,.12,.9],[1.17,1.33,1.09,1,.96],1.022,.10,1.08],
  keliru: [[.02,-.3,-.9,.15,2.7],[.99,.94,.90,.96,1.07],.989,.103,.5],
  kecewa: [[.3,.52,-.35,-1.9,-2.8],[1.03,1.07,1,.84,.69],.962,.081,.6],
  penat: [[-1.3,-1,-1.45,-1.85,-2.15],[.91,.95,.83,.76,.66],.919,.13,.21]
};
const canonical = s => s === 'bingung' ? 'keliru' : s;
function tone(value) {
  const s=canonical(String(value || 'neutral').trim().toLowerCase());
  if(!Object.hasOwn(styles,s)) throw new Error('Unknown speech style: '+s);
  return s;
}
export function segments(text, {g,normalize,chunk}, style='neutral') {
  let active=tone(style), result=[];
  for(const part of String(text).split(/(\[[^\]\n]*\])/gu)) {
    if(!part.trim()) continue;
    if(part.startsWith('[') && part.endsWith(']')) {
      const tag=part.slice(1,-1).trim().toLowerCase();
      if(events.includes(tag)) result.push({event:tag});
      else if(tag==='neutral'||tag==='biasa'||tag==='reset'||tag==='/'+active||tag==='/bingung'&&active==='keliru') active='neutral';
      else if(tag) active=tone(tag);
      else throw new Error('Empty expression tag');
      continue;
    }
    if(/[\[\]]/.test(part)) throw new Error('Unclosed expression tag');
    for(const sentence of normalize(part.trim()).split(/(?<=[.!?…])\s+|\n+/u)) {
      // Separate the vowels of standalone "maaf" to preserve both syllables.
      const ph=g.phonemize(sentence.trim()).replace(/(^|[^\p{L}])maʔaf(?=$|[^\p{L}])/gu,'$1ma af');
      const chunks=Array.from(chunk(ph,400));
      for(const [index,piece] of chunks.entries()){
        if(!/\p{L}/u.test(piece))continue;
        const phones=Array.from(piece).filter(c=>Object.hasOwn(g.vocab,c));
        const ids=g.tokens(piece);
        if(ids.length>402 || ids.length!==phones.length+2) throw new Error('Token alignment failed');
        result.push({style:active,phones,ids,question:index===chunks.length-1 && /\?\s*$/.test(sentence)});
      }
    }
  }
  if(!result.length)throw new Error('Enter a line of Malay text or an event tag');
  return result;
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function interp(a,x) {
  const p=clamp(x,0,1)*4, k=Math.min(3,Math.floor(p)), t=p-k;
  return a[k]+(a[k+1]-a[k])*(t*t*(3-2*t));
}
export function contour(piece,{speed=1,amount=1}={}) {
  if(!Number.isFinite(speed)||speed<.7||speed>1.25||!Number.isFinite(amount)||amount<0||amount>1.4)
    throw new RangeError('speed 0.7 to 1.25, amount 0 to 1.4');
  const {style,ids,phones,question}=piece;
  const [p,e,rate,stretch,depth]=styles[style];
  const length=ids.length;
  const pitch=new Float32Array(length), energy=new Float32Array(length), tempo=new Float32Array(length);
  if(length!==phones.length+2 || length<3) throw new Error('Mismatched tokens');
  // Place pitch turns on voiced nuclei, not punctuation or the padding token.
  const nuclei=[];
  for(let i=0;i<phones.length;i++)if(/[aeiouəɛɔɑɪʊ]/u.test(phones[i]))nuclei.push(i);
  const first=nuclei[0]??0, last=nuclei.at(-1)??phones.length-1;
  const span=Math.max(1,last-first);
  let focus=first;
  const target=style==='terkejut'?0:style==='marah'?.42:.64;
  for(const n of nuclei)if(Math.abs(n-first-target*span)<Math.abs(focus-first-target*span))focus=n;
  const tail=nuclei.at(-3)??Math.max(first,last-4);
  for(let i=0;i<length;i++){
    const j=i-1, x=clamp((j-first)/span,0,1);
    const peak=Math.exp(-.5*((focus-j)/(style==='marah'?1.25:1.8))**2);
    const end=clamp((j-tail)/Math.max(1,last-tail),0,1);
    // A single question rise. Keliru already has a rise in its own curve.
    const lift=question && style!=='neutral' ? (style==='keliru'?.22:1.45)*end*end : 0;
    const semitones=clamp(interp(p,x)+lift+depth*peak,-3.6,4.15);
    pitch[i]=2**(amount*semitones/12);
    energy[i]=clamp(1+amount*(interp(e,x)-1+.105*depth*peak),.48,1.5);
    tempo[i]=clamp(speed*(1+amount*(rate-1-stretch*end*end-.038*depth*peak)),.7,1.25);
  }
  if(question && style==='keliru'){
    // Give a confirmation particle its own small accent. The graph already reads '?'.
    const ke=phones.findIndex((v,i)=>v==='ə' && phones[i-1]==='k' &&
      (i===1||phones[i-2]===' ') && /[\s,.!?]/u.test(phones[i+1]||''));
    const accent=ke>=0?ke:(nuclei[1]??first);
    const relax=Math.floor((accent+last)/2);
    const bell=(d,w)=>Math.exp(-.5*(d/w)**2);
    for(let i=0;i<length;i++){
      const j=i-1;
      const delta=-.70*bell(j-accent+3,1.5)+.75*bell(j-accent,1.1)-.55*bell(j-relax,2.2);
      pitch[i]=2**(amount*delta/12);
      energy[i]=1+.12*amount*bell(j-accent,1.6);
      tempo[i]=speed;
      if(ke>=0 && j===ke+1 && phones[j]===' ')tempo[i]=Math.max(.64,speed*(1-.32*amount));
      if(phones[j]==='?')tempo[i]=Math.min(1.55,speed*(1+.35*amount));
    }
  }
  for(let j=2;j<phones.length-2;j++){
    if(phones.slice(j-2,j+3).join('')==='ma af'){
      tempo[j+1]=clamp(speed*1.2,.7,1.25);
      tempo[j+2]=clamp(speed*.8,.7,1.25);
    }
  }
  return {pitch,energy,tempo};
}
