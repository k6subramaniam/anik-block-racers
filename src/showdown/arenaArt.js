import {randomFor} from './rules.js'

// Images start at the bottom as in DataTexture. Positive V on a launch deck
// points uphill, independent of the ramp's orientation in world space.
export const TILE_SIZE=64
const boltRows=[[6,6],[6,7],[7,8],[7,9],[8,10],[4,11],[4,11],[5,8],[6,8],[6,9],[7,10],[8,10]]
export function arenaPixels(kind){
  const data=new Uint8Array(TILE_SIZE*TILE_SIZE*4),rand=randomFor(538)
  for(let y=0;y<TILE_SIZE;y++)for(let x=0;x<TILE_SIZE;x++){
    const u=x%16,v=y%16,edge=Math.min(x,63-x),bolt=Math.min(edge,y,63-y)
    let rgb,light=0
    if(kind==='pavers'){
      const slab=(x>>4)+4*(y>>4)
      rgb=[0x4e6972,0x59737b,0x52707a,0x486676,0x55717a][slab*7%5]
      // Bevels and patches of lighter mineral chips in each slate block.
      light=(rand()-.5)*9+Math.sin((x>>1)*18+(y>>1)*29)*6
      if(u===0||v===0)light=-29
      else if(u===15||v===1)light=-13
      else if(u===1||v===15)light+=16
      else if(rand()<.035)light+=19
      if(edge<3&&Math.min(y,63-y)<3)rgb=0x7f9e99
    }else if(kind==='deck'){
      rgb=0xda7732
      light=(rand()-.5)*8+Math.sin((x>>3)+y*25)*13
      if(y%8===0||(x+(y>>3)*16)%32===0)light=-42
      else if(y%8===7)light+=31
      if(edge<6){rgb=edge===5?0xffce60:0x482b26;light*=.45}
      if(edge>=1&&edge<=3&&v>=5&&v<=7)rgb=0xffba38
      const chevron=(y+Math.floor(Math.abs(x-31.5)/4)*3)%24
      if(edge>=13&&y>=8&&y<54&&chevron>=9&&chevron<=18){
        rgb=chevron<12?0x883e19:0xfff39a;light=0
      }
      if(y>=60)rgb=(x>>3)%2?0x34283a:0xffdf62
    }else if(kind==='boost'){
      rgb=bolt<3?0x132643:bolt<7?0x89fff3:bolt<10?0x12888f:0x1badbc
      if(edge<11&&y%16<6)rgb=0x11385d
      // Eight-pixel steps form a lightning inlay.
      const row=y>>2,col=x>>2
      if(row>=2&&row<=13){
        const [start,end]=boltRows[row-2]
        if(col>=start&&col<=end)rgb=0xfffb87
      }
    }else throw new RangeError('Unknown arena texture')
    const index=(y*TILE_SIZE+x)*4
    for(let k=0;k<3;k++)data[index+k]=Math.min(255,Math.max(0,((rgb>>(16-k*8))&255)+light))
    data[index+3]=255
  }
  return data
}

// A clear apron behind the low wall lets the follow camera swing freely.
// Distant terraces, sentinel gates and trees never enter the driving bounds.
export function arenaSurround({bounds,accent}){
  const half=bounds.maxX,groups={stone:[],grass:[],dirt:[],leaves:[],oak:[],lamps:[]}
  const rand=randomFor(701+half),segments=Math.ceil((half+2)/2),span=(half+2)*2/segments
  for(let side=0;side<4;side++){
    const sign=side<2?1:-1
    function add(kind,u,y,r,w,h,d,color){
      const v=half+r
      groups[kind].push(side%2
        ?{x:sign*v,y,z:sign*u,w:d,h,d:w,color}
        :{x:sign*u,y,z:-sign*v,w,h,d,color})
    }
    for(let i=0;i<segments;i++){
      const u=(i-(segments-1)/2)*span
      add('stone',u,.47,1.8,span-.03,.96,1.6,i%2?'#e5bd5d':'#43526c')
      add('stone',u,1.05,1.8,span-.06,.22,1.7,i%2?'#fff2a0':'#707c93')
      if(i%4===0)add('lamps',u,.52,.97,1.2,.38,.12,'#fff5ae')
    }
    add('grass',0,1,13,2*half+28,2,7,'#639942')
    for(let u=-half-24;u<=half+24;u+=8){
      const high=4+Math.floor(rand()*5)*3,r=33+Math.round(rand()*6)
      add('dirt',u,high/2,r,8,high,16,'#87573d')
      add('grass',u,high+.9,r,8,1.8,16,'#8abb43')
      const h=1+Math.floor(rand()*4),radius=20+Math.floor(rand()*3)
      add('dirt',u,h/2,radius,8,h,13,'#a06745')
      add('grass',u,h+.55,radius,8,1.1,13,'#93c449')
      if(Math.abs(u)<18||Math.abs(u)>half+10||rand()<.15)continue
      const trunk=3+Math.floor(rand()*7),height=h+1+trunk
      const offset=17+Math.round(rand()*6)
      add('oak',u,h+1+trunk/2,offset,2,trunk,2,'#6b462b')
      add('leaves',u,height,offset,7,3,7,'#347745')
      add('leaves',u,height+2.75,offset,5,2.5,5,rand()<.5?'#5bb442':'#77c94e')
      add('leaves',u,height+5,offset,2.8,2,2.8,'#95cf49')
    }
    // Each gateway echoes the little drones on the field.
    const paint=[accent,'#69cddb','#ff9059','#c98dff'][side]
    for(const s of [-1,1]){
      for(let j=0;j<5;j++)add('stone',s*11,2+j*4,19,5,3.98,5,j%2?'#424e60':'#59647a')
      add('stone',s*11,21,19,7,2,7,paint)
      add('lamps',s*11,23,19,3,3,3,'#ffd266')
      add('stone',s*11,25,19,5,1,5,'#423644')
      add('lamps',s*2.6,16.6,15.1,1.65,2.9,.6,'#91ffff')
    }
    add('stone',0,16,19,17,11,6,paint)
    add('stone',0,16,15.8,14,7,1,'#172335')
    add('lamps',0,14.1,15.1,3,.6,.6,'#91ffff')
    add('stone',0,23,19,1,3,1,'#344960')
    add('lamps',0,25.5,19,2.4,2.4,2.4,'#ffd266')
  }
  return groups
}

export function rampSupports(ramp){
  const n=Math.ceil(ramp.length/2),depth=ramp.length/n,parts=[]
  // Each step reaches the sloped surface only at its downhill end.
  for(let i=1;i<n;i++){
    const h=i*ramp.height/n
    parts.push({x:0,y:h/2,z:ramp.length/2-depth*(i+.5),w:ramp.width+.08,h,d:depth-.025,color:i%2?'#76452f':'#8c5639'})
  }
  return parts
}
