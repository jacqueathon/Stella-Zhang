// Decorative artwork, generated locally without fetching any external images.
export const styles = {
  chip: ['Processor', '#10285d','#246aff','#8bf4ff','#ffd568'],
  orbit: ['Orbit', '#481647','#ad3496','#ffabe8','#ffcf72'],
  growth: ['Growth', '#063e38','#009879','#79ffca','#e3ff80'],
  horizon: ['Sunrise', '#632336','#ed6148','#ffb083','#ffe994'],
  compass: ['Compass', '#312368','#7352e5','#c4baff','#82fbf3'],
  layers: ['Layers', '#0b3447','#0787b0','#77e4ff','#fff1b0']
};

export function unpack(body){
  const match=/^<!-- cover:([a-z]+) -->\r?\n/.exec(body);
  return match && Object.hasOwn(styles,match[1])
    ? {style:match[1],text:body.slice(match[0].length)}
    : {style:'auto',text:body};
}
export function pack(text,style){
  return Object.hasOwn(styles,style) ? `<!-- cover:${style} -->\n${text}` : text;
}

const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
export function artwork(title,choice,slug=""){
  let seed=0;
  for(const c of title)seed=(Math.imul(seed,31)+c.codePointAt(0))>>>0;
  const key=Object.hasOwn(styles,choice)?choice:Object.keys(styles)[seed%6];
  const [,dark,mid,light,accent]=styles[key];
  const tilt=seed%23-11;
  const lines=repeat(4,i=>`<path d="M${97+16*i} 58v-24" stroke-width="8"/>`);
  const shapes={
    chip:()=>`<g transform="rotate(-18 120 120)">
      ${repeat(4,i=>`<g transform="rotate(${90*i} 120 120)">${lines}</g>`)}
      <rect x="50" y="50" width="140" height="140" rx="19" fill="${dark}" stroke-width="4"/>
      <rect x="65" y="65" width="110" height="110" rx="12" fill="${mid}"/>
      <path d="M83 158l26-76h15l23 76h-16l-4-16h-24l-5 16zM107 129h17l-8-30zM151 82h13v76h-13z" fill-rule="evenodd" fill="${accent}" stroke="none"/></g>`,
    orbit:()=>`<g transform="rotate(-28 120 120)">
      <circle cx="120" cy="120" r="74" fill="${accent}"/>
      <circle cx="120" cy="137" r="65" fill="${mid}" stroke="none"/>
      ${repeat(6,i=>`<path d="M46 101 C-60 ${118+i*10} 298 ${118+i*10} 194 101" stroke-width="3"/>`)}
      <circle cx="211" cy="80" r="10" fill="${light}"/></g>`,
    growth:()=>repeat(3,i=>`<g transform="translate(${31+i*59} ${141-i*45})">
      <path d="M0 0l26-14 26 14v160H0Z" fill="${i===2?accent:light}"/>
      <path d="M0 0l26 14v150H0Z" fill="${mid}"/><path d="M52 0L26 14v150h26Z" fill="${dark}"/></g>`),
    horizon:()=>`<circle cx="128" cy="97" r="67" fill="${accent}" stroke="none"/>
      ${repeat(20,i=>`<path d="M-80 ${140+i*5}q70 -60 150 0t150 0t150 0v160H-80Z" fill="${dark}"/>`)}`,
    compass:()=>`<circle cx="120" cy="120" r="89" fill="${dark}"/>
      ${repeat(40,i=>`<path transform="rotate(${9*i} 120 120)" d="M120 34v${i%5?7:15}" stroke-width="2"/>`)}
      <path d="M120 50l16 55 54 15-54 15-16 55-16-55-54-15 54-15Z" fill="${mid}"/>
      <path d="M178 59l-38 81-81 38 41-78Z" fill="${accent}"/><path d="M59 178l81-38-40-40Z" fill="${light}"/><circle cx="120" cy="120" r="12" fill="${dark}"/>`,
    layers:()=>repeat(3,i=>`<g transform="translate(120 ${162-i*44}) scale(1 .55) rotate(45)">
      <rect x="-69" y="-69" width="138" height="138" rx="14" fill="${[dark,mid,light][i]}" stroke-width="3"/>
      <rect x="-38" y="-38" width="76" height="76" rx="8" fill="${i===2?accent:dark}"/></g>`)
  };
  for(const c of slug)seed=(Math.imul(seed,31)+c.codePointAt(0))>>>0;
  const dots=repeat(24,i=>`<circle cx="${(seed%239+i*73)%240}" cy="${(seed%193+i*i*17)%240}" r="${i%3+1}"/>`);
  return {dark,mid,light,svg:`<svg aria-hidden="true" viewBox="0 0 240 240">
    <g fill="${light}" opacity=".65">${dots}</g>
    <g fill="none" stroke="${light}" transform="rotate(${tilt} 120 120)">${shapes[key]()}</g></svg>`};
}

// Prefer a different motif from the last five updates. Resolve published
// articles first so a private draft never changes the member gallery.
export function assignStyles(posts){
  const result=new Map();
  const recent=[];
  const keys=Object.keys(styles);
  function next(){
    return keys.find(key=>!recent.includes(key));
  }
  for(const visible of [true,false]){
    for(const post of [...posts].reverse()){
      if(post.visible!==visible)continue;
      const {style}=unpack(post.body);
      const key=style==='auto'?next():style;
      result.set(post.slug,key);
      recent.unshift(key);
      recent.length=Math.min(5,recent.length);
    }
  }
  result.set(null,next());
  return result;
}
