// Deterministic cloud clusters. Reuse one box and one draw call across the sky.
export function skyBlocks(){
  const parts=[]
  for(let i=0;i<36;i++){
    const angle=i*2.4
    const distance=129+17*(i%4)
    const x=4*Math.round(Math.cos(angle)*distance/4)
    const z=4*Math.round(Math.sin(angle)*distance/4)
    const y=[18,31,41,52,26,64,85][i%7]
    const w=16+(i%5)*4
    parts.push([x,y,z,w,4,12])
    parts.push([x+4,y+4,z,w-8,4,8])
    parts.push([x-(i%2?4:0),y,z+8,w-4,4,4])
    if(i%3)parts.push([x-w/2-4,y,z+2,8,4,8])
    if(i%2)parts.push([x+8,y+8,z,8,4,8])
  }
  return parts
}
export const SKY_TINTS={
  valley:['#2885ec','#bbe1f5'],
  blast:['#168ef8','#c2f1fb'],
  canyon:['#458fe8','#ffddb0'],
  frost:['#4989cf','#d5f3f8'],
  skybridge:['#7667d9','#ffd5cc'],
  summit:['#161c50','#674a80'],
  arena:['#2484ec','#bdeafa']
}
