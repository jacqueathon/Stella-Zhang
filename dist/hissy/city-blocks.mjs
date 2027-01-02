// Orthographic projection of a 120 × 120 lot. SVG symbols let the city reuse
// detailed faces at any zoom without redrawing them during a pan.
const point=(x,y,z=0)=>[x-y,(x+y)*.56-z].join(',');
const face=(points,fill,stroke='#44608a',width=1.25)=>
  `<polygon points="${points.map(v=>point(...v)).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
function slab(x,y,z,w,d,h,[roof,left,right],line){
  const X=x+w,Y=y+d,H=z+h;
  return face([[x,Y,z],[X,Y,z],[X,Y,H],[x,Y,H]],left,line)+
    face([[X,y,z],[X,Y,z],[X,Y,H],[X,y,H]],right,line)+
    face([[x,y,H],[X,y,H],[X,Y,H],[x,Y,H]],roof,line);
}
const use=(name,x,y)=>`<use href="#nc-${name}" x="${x}" y="${y}"/>`;
const symbol=(name,markup)=>`<g id="nc-${name}">${markup}</g>`;
const pavement=['#fff2d4','#dbcca8','#c3b79f'];
const colours=[
  ['#edfaff','#9fd4ff','#6697dc'],['#fffbf6','#ffbd98','#ed8a7e'],
  ['#f6f1ff','#cdb9ff','#9588d9'],['#ebfffa','#83e1c8','#40b7af'],
  ['#fff9e7','#ffda75','#ec9f52'],['#fff8ff','#ffbbd4','#cf80a6']
];
function building(index,industry){
  const hospital=/health|medical|pharma/i.test(industry);
  const civic=/finance|education|insurance|government|legal|bank/i.test(industry);
  const factory=/manufactur|defense|industrial|energy/i.test(industry);
  const colour=hospital?['#fff','#e5fafc','#99c7dc']:civic?['#fffbef','#ffe3b2','#dba171']:colours[index%colours.length];
  const floors=factory?1:hospital||civic?2:[3,2,3,4,2,3,3,4][index%8],h=floors*14+6;
  const w=civic||factory?64:index%2?56:42,d=index%3?40:52,x=-w/2,y=-d/2;
  let s=use('lot',0,0)+face([[x,y],[x+w+19,y-5],[x+w+23,y+d-8],[x+w,y+d]],'#6c829b55','none');
  s+=slab(x,y,3,w,d,h,colour);
  for(let level=0;level<floors;level++){
    const z=8+level*15;
    for(let side=0;side<2;side++){
      const edge=side?d:w;
      for(let i=5;i<edge-7;i+=11){
        const pane=(a,b)=>side?[x+w,y+a,b]:[x+a,y+d,b];
        const light=(i+level+index+side)%5===0;
        s+=face([pane(i,z),pane(i+7,z),pane(i+7,z+9),pane(i,z+9)],
          light?'#fff8bf':side?'#386596':'#e0f6ff','#48628d',.85);
      }
    }
  }
  s+=slab(x-2,y-2,h+3,w+4,d+4,4,['#f9fcff','#e5eefb','#b4cce6']);
  if(hospital){
    s+=slab(-14,-5,h+7,28,10,25,colour);
    const red=['#ff8d83','#ff5959','#c44262'];
    s+=slab(-3,5,h+10,6,2,19,red)+slab(-10,5,h+16,20,2,6,red);
  }else if(civic){
    for(let j=-28;j<=28;j+=14)s+=slab(j-2,y+d,4,5,5,h,['white','#fffdf0','#efd5a5']);
    s+=slab(x-1,y+d,h+3,w+2,7,4,colour);
    s+=face([[x-2,y+d+7,h+7],[x+w+2,y+d+7,h+7],[0,y+d+7,h+24]],'#fff3d6');
    s+=face([[0,y+d+7,h+24],[x+w+2,y+d+7,h+7],[x+w+2,y-2,h+7],[0,y-2,h+24]],'#81a2d9');
  }else if(factory){
    for(const j of [-20,0,20]){
      s+=slab(j-5,-10,h+7,10,10,28,colour)+slab(j-6,-11,h+34,12,12,6,colours[1]);
    }
  }else if(index%3===0){
    s+=slab(-11,-10,h+7,22,20,9,colour)+slab(-2,-2,h+16,3,3,8,colour);
    s+=`<circle cx="0" cy="${-h-24}" r="3" fill="#ff8369" stroke="#425c84"/>`;
  }else if(index%3===1){
    for(let i=0;i<4;i++)s+=slab(-23+12*i,-12,h+7,10,23,2,['#719be4','#4876b3','#395893']);
  }else s+=slab(-14,-12,h+7,26,24,8,colour)+slab(-7,-6,h+15,13,12,4,colour);
  s+=slab(-7,y+d,3,14,2,13,['#ecf8ff','#4e7198','#335178']);
  for(let i=0;i<5;i++)s+=slab(-12.5+i*5,y+d,16,5,8,3,i%2?['white','#f6ede1','#efdebc']:['#ff9277','#eb6957','#ca5746']);
  return s+use('tree',-57,5)+use('tree',57,5);
}
function scenery(){
  const tree='<ellipse cy="1" rx="11" ry="5" fill="#3a775037"/><path d="M0 0v-15" stroke="#765b56" stroke-width="4"/><path d="M0-35C-8-35-17-11-7-7Q1-3 8-9C15-15 7-35 0-35Z" fill="#53bb8c" stroke="#346e68" stroke-width="1.4"/><path d="M0-32Q-10-20-6-13Q1-10 3-24Z" fill="#a2e89e"/>';
  const base=slab(-49,-49,-3,98,98,5,pavement,'#899aaa');
  let road=face([[-60,-60],[60,-60],[60,60],[-60,60]],'#9caec2','#9caec2');
  for(let i=-51;i<60;i+=23)road+=`<path d="M${point(i,60)}l11 6.16M${point(60,i)}l-11 6.16" stroke="#f7fafc" stroke-width="1.6"/>`;
  for(let i=0;i<5;i++)road+=`<path d="M${point(51+i*4,44)}l-8 4.48" stroke="white" stroke-width="2"/>`;
  const lawn=slab(-45,-45,2,90,90,2,['#b8e89c','#a4d589','#76bd93'],'#91c292');
  const park=use('lot',0,0)+lawn+face([[-45,-6],[45,-6],[45,6],[-45,6]],'#fff2c6','none')+
    use('tree',-22,-16)+use('tree',8,-18)+use('tree',-45,1)+use('tree',34,-6)+use('tree',53,4)+use('tree',-12,24);
  const pond=use('lot',0,0)+lawn+'<ellipse rx="42" ry="20" fill="#7ed6f4" stroke="#fff" stroke-width="3"/><path d="M-20-4h18M4 7h15" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'+use('tree',-54,5)+use('tree',50,3)+use('tree',25,26);
  const plaza=use('lot',0,0)+use('tree',-51,0)+use('tree',49,0)+
    '<ellipse rx="38" ry="21" fill="#eaf5ff" stroke="#748897" stroke-width="2"/><ellipse rx="33" ry="17" fill="#72caff"/><path d="M-17-4Q-8-34 0 1Q10-36 18-4M0-2v-27" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"/>';
  const house=use('lot',0,0)+lawn+slab(-24,-17,4,43,30,16,colours[1])+slab(-26,-19,20,47,34,4,colours[2])+slab(-16,-14,24,24,18,5,colours[0])+use('tree',36,8)+use('tree',-34,9);
  const car=slab(-10,-5,0,20,10,6,colours[4])+slab(-6,-4,6,11,8,4,colours[0]);
  return symbol('tree',tree)+symbol('lot',road+base)+symbol('park',park)+symbol('pond',pond)+symbol('car',car)+symbol('house',house)+symbol('plaza',plaza);
}
export function cityBlocks(slots){
  const occupied=new Map(slots.map(({x,y},i)=>[x+','+y,i]));
  let blocks='';
  const extent=Math.max(6,...slots.map(s=>Math.max(Math.abs(s.x),Math.abs(s.y))))+6;
  const sceneryTypes=['park','park','house','pond','park','plaza','park','house','park','pond','park'];
  // Painter's order, back to front. Alternate rows meet on the diagonal.
  for(let y=-extent;y<=extent;y++){
    for(let x=-extent;x<=extent;x++){
      if((x+y)%2)continue;
      const i=occupied.get(x+','+y),seed=Math.abs(13*x+17*y+3*x*y);
      const tile=i===undefined?sceneryTypes[seed%sceneryTypes.length]:'office'+i;
      blocks+=use(tile,x*120,y*67.2);
      if(seed%7===1)blocks+=use('car',x*120+54,y*67.2+30);
    }
  }
  const defs=scenery()+slots.map((slot,i)=>symbol('office'+i,building(i,slot.industry))).join('');
  return `<svg aria-hidden="true" width="1" height="1" style="overflow:visible"><defs>${defs}</defs>${blocks}</svg>`;
}
