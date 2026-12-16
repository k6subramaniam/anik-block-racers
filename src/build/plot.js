// Packed columns keep a complete workshop under 500 bytes. All positions are
// integer cells on the island, independent of race coordinates or inventory.
export const WIDTH=7, LIMIT=5
export const MATERIALS=[
  {id:'oak',label:'Timber',color:'#e5ad67'},
  {id:'stone',label:'Slate',color:'#afc3dc'},
  {id:'brick',label:'Clay',color:'#ef7657'},
  {id:'leaves',label:'Leaves',color:'#8cd757'},
  {id:'ice',label:'Ice',color:'#5bdff1'},
  {id:'glow',label:'Lantern',color:'#ffd455'},
]
export const PLOT_KEY='anik-sky-workshop-v1'
export const emptyPlot=()=>Array(WIDTH*WIDTH).fill('')
export function readPlot(storage){
  try{
    const cells=JSON.parse((storage??globalThis.localStorage)?.getItem(PLOT_KEY))
    if(Array.isArray(cells)&&cells.length===WIDTH*WIDTH&&cells.every(col=>
      typeof col==='string'&&col.length<=LIMIT&&/^[0-5]*$/.test(col)))return cells
  }catch{}
  return emptyPlot()
}
export function savePlot(cells,storage){
  try{(storage??globalThis.localStorage).setItem(PLOT_KEY,JSON.stringify(cells));return true}catch{return false}
}
export function editPlot(cells,index,tool){
  if(!Number.isInteger(index)||!Number.isInteger(tool)||index<0||index>=cells.length||tool< -1||tool>=MATERIALS.length)return cells
  const col=cells[index]
  if(tool===-1?!col:col.length>=LIMIT)return cells
  const next=cells.slice()
  next[index]=tool===-1?col.slice(0,-1):col+tool
  return next
}
export function moveCursor(index,key,turns){
  let [x,z]=({ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]})[key]||[0,0]
  for(let i=0;i<turns;i++) [x,z]=[z,-x]
  const bound=n=>Math.min(WIDTH-1,Math.max(0,n))
  return bound(index%WIDTH+x)+WIDTH*bound(Math.floor(index/WIDTH)+z)
}
