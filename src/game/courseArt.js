import { pixelTileData } from './voxelStyle.js'

// Four staggered rows, one texel of recessed mortar and a sunlit bevel.
// The neutral tile is tinted by each circuit's local rock palette.
export function coursePixels(kind) {
  if (kind === 'pavers') {
    const pixels = pixelTileData('road',64)
    const tones = [8,-12,3,-6,-8,-4,10,1,-13,7,-7,2,3,-11,5,-6]
    for (let y=0;y<64;y++) for (let x=0;x<64;x++) {
      const col=(x+(y&16?8:0))%64, u=col%16, v=y%16, i=(y*64+x)*4
      const shade = !u || !v ? 145 : u===1 || v===15 ? 247 : u===15 || v===1 ? 191 :
        pixels[i]+tones[(y>>4)*4+(col>>4)]
      pixels[i]=pixels[i+1]=pixels[i+2]=shade
    }
    return pixels
  }
  const pixels = new Uint8Array(16*16*4)
  const glyph = kind==='coin' ? [28,62,119,99,99,99,119,62,28]
    : kind==='turbo' ? [6,12,24,62,126,12,24,48,32]
    : [62,127,99,7,14,28,0,28,28]
  const palette = kind==='coin' ? [0x884112,0xffce35,0xff9e14,0xfffaab]
    : kind==='turbo' ? [0x032356,0x1fc7e0,0x10649c,0xeaffff]
    : [0x112141,0x979797,0x303846,0xffffff]
  for(let y=0;y<16;y++) for(let x=0;x<16;x++) {
    const edge=Math.min(x,y,15-x,15-y)
    const mark=(a,b)=>a>=4 && a<=10 && (glyph[b-3] & (1<<(10-a)))
    const index=!edge?0:edge===1?(y<8&&x<14?3:2):mark(x,y)?3:mark(x-1,y-1)?0:1
    const rgb=palette[index]
    pixels.set([rgb>>16,(rgb>>8)&255,rgb&255,255],((15-y)*16+x)*4)
  }
  return pixels
}

// Each entry is relative to its local gate. The entire course uses two batches.
export function gateBlocks(width, accent, finish) {
  const blocks=[], stone='#485366', base='#293244', span=width+2.6
  const add=(x,y,w,h,d,color,lit=false)=>blocks.push({x,y,w,h,d,color,lit})
  const top=finish?8.9:5.8
  for(const side of [-1,1]) {
    const x=side*span/2
    add(x,.5,1.9,1,1.9,base)
    add(x,1.22,1.62,.44,1.62,stone)
    add(x,(top+1.44)/2,1.04,top-1.44,1.04,stone)
    add(x,1.8,1.16,.36,1.16,accent,true)
    add(x,top-.12,1.64,.42,1.64,base)
    add(x,top+.55,1.13,.92,1.13,'#ffdf74',true)
    add(x,top+1.15,1.55,.28,1.55,base)
    add(x,top+1.46,.84,.34,.84,stone)
    if(finish) {
      add(x,5.7,1.38,.55,1.38,accent,true)
      add(x-side*.85,6.15,2.85,.56,1.25,base)
    } else {
      add(x-side*1.15,top-.8,1.44,.92,.36,accent,true)
      add(x-side*1.45,top-1.43,.84,.34,.36,accent,true)
    }
  }
  if(finish){
    const inner=span-1.04, cols=Math.round(inner/.98)
    add(0,6.64,inner,.42,1.04,base)
    add(0,6.95,inner,.20,.98,accent,true)
    add(0,8.9,inner,.40,1.04,base)
    for(let c=0;c<cols;c++) for(let r=0;r<2;r++){
      add(((c+.5)/cols-.5)*inner,7.4625+r*.825,inner/cols,.825,.84,
        (c+r)%2?'#fbffe5':'#152234',true)
    }
  }
  return blocks
}
