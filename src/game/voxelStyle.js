/** Original 16 x 16 pixel-art materials and deterministic lightweight voxel scenery.
 * No Minecraft/Mojang art or texture assets are used. Pure, Node-testable data.
 */
import { nearestRoad, ROAD_WIDTH } from './track.js'
import { LANDMARK_OBSTACLES, ZONES } from './openWorld.js'
import { WATER_BODIES } from './water.js'

export const PIXEL_SIZE = 16
export const VOXEL_TERRAIN = Object.freeze([
  { id: 'meadow', x: 0, z: 0, w: 312, h: 264, y: .040, color: '#75b34b', type: 'grass' },
  { id: 'neon', x: 86, z: -58, w: 105, h: 113, y: .050, color: '#566e80', type: 'stone' },
  { id: 'crystal', x: -86, z: -58, w: 105, h: 113, y: .050, color: '#84bbbf', type: 'ice' },
  { id: 'canyon', x: -86, z: 66, w: 105, h: 105, y: .050, color: '#d7ad66', type: 'sand' },
  { id: 'ember', x: 86, z: 66, w: 105, h: 105, y: .050, color: '#72575b', type: 'basalt' },
  { id: 'grove', x: 0, z: -110, w: 56, h: 37, y: .058, color: '#61b159', type: 'grass' },
  { id: 'blockhaven', x: -77, z: 0, w: 92, h: 94, y: .062, color: '#67ac47', type: 'grass' },
])

const PALETTES = Object.freeze({
  grass: [244, 218, 236, 254, 204, 228, 241, 219, 248],
  log: [185, 222, 197, 236, 248, 177, 224, 246],
  planks: [217, 226, 244, 223, 242, 252],
  sandstone: [209, 247, 239, 234, 212, 232, 244],
  grassSide: [176, 195, 225, 238, 245, 213],
  dirt: [214, 233, 246, 193, 221, 240, 207, 232],
  stone: [216, 232, 244, 200, 226, 251, 211, 238],
  cobble: [191, 234, 244, 210, 253, 226, 205, 239],
  road: [200, 236, 251, 213, 245, 224, 208, 237],
  oak: [197, 228, 251, 209, 238, 223, 211, 247],
  leaves: [185, 231, 250, 214, 240, 194, 227, 247],
  sand: [209, 236, 251, 218, 250, 226, 204, 241],
  ice: [206, 241, 254, 228, 249, 213, 245, 251],
  snow: [230, 251, 254, 240, 252, 245, 233, 249],
  basalt: [191, 231, 253, 216, 239, 199, 227, 245],
  brick: [185, 216, 243, 206, 232, 251, 196, 225],
  glass: [219, 245, 254, 233, 250, 225, 242, 255],
  glow: [221, 250, 255, 237, 250, 243, 255, 247],
  wool: [226, 243, 255, 233, 252, 246, 231, 249],
})
export const VOXEL_SURFACE_TYPES = Object.freeze(Object.keys(PALETTES))

function mixHash(x, y, seed) {
  let h = (Math.imul(x + 41, 374761393) ^ Math.imul(y + 17, 668265263) ^ Math.imul(seed + 77, 2246822519)) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/** Source pixels are authored from the bottom row upwards. Grain follows the
 * material. Broad patches sit under the small flecks, so relief survives mipmaps. */
export function pixelTileData(kind = 'stone', size = PIXEL_SIZE, seed = 1987) {
  if (!Number.isInteger(size) || size < 4 || size > 64) throw new RangeError('pixel tile size must be 4..64')
  const palette = PALETTES[kind] || PALETTES.stone
  const data = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const noise = mixHash(x,y,seed)
      const patch = mixHash(x>>1,y>>1,seed)
      const deposit = mixHash(x>>2,(y+(x>>2))>>2,seed)
      const grain = mixHash(x,y>>2,seed)
      let shade = palette[noise%palette.length]*.25 + palette[patch%palette.length]*.75
      let r=1,g=1,b=1
      switch(kind){
        case 'grass':
          shade += (deposit%5)*5-10
          if(grain%13===0)shade-=19
          if(patch%7===0){r=.91;b=.97}
          else if(patch%5===0){g=.98;b=.85}
          break
        case 'grassSide': {
          const depth=size-1-y
          const hem=Math.floor(size*.2)+mixHash(x>>1,0,seed)%3+(grain%5===0?1:0)
          if(depth<hem){
            r=.44;g=.78;b=.3
            if(depth===hem-1)shade*=.73
          }else{
            r=.68;g=.46;b=.31
            if(depth<hem+2||y===0)shade*=.76
            if(patch%9===0){r=.56;g=.5;b=.43}
          }
          break
        }
        case 'log':
          shade=palette[grain%palette.length]*.66+palette[mixHash(x,0,seed)%palette.length]*.34
          if(x%5===0&&grain%4)shade-=48
          break
        case 'planks': case 'oak':
          shade=233+(mixHash(x>>2,y,seed)%24)-12
          if(y%4===0)shade=162
          else if((x+((y>>2)%2)*8)%16===0)shade=174
          else if(y%4===1)shade+=13
          break
        case 'cobble':
          if(x%5===0||y%5===0)shade=168
          else if(x%5===1||y%5===4)shade+=16
          break
        case 'brick': case 'sandstone':
          if(kind==='sandstone')shade=shade*.45+palette[mixHash(x>>3,y,seed)%palette.length]*.55
          if(y%4===0||(x+((y>>2)%2)*4)%8===0)shade=kind==='brick'?158:185
          else if(y%4===3)shade+=18
          break
        case 'road':
          shade=223+(patch%23)-10+(deposit%17)-8
          if(noise%29===1)shade-=32
          break
        case 'glass':
          if(x%8===0||y%8===0)shade=161
          else if((x-y+size)%8===3)shade=255
          break
        case 'ice':
          if((x-y+(y>>2)+size)%13===0)shade=255
          if(patch%5===0){r=.83;g=.93}
          break
        case 'leaves':
          if(patch%6===0||noise%13===0){shade*=.68;b=.85}
          else if(noise%4===1){r=.87;shade+=22}
          break
        case 'dirt': case 'basalt': case 'stone': case 'sand':
          if(deposit%7===0)shade-=20
          if(noise%13===0)shade-=31
          break
      }
      const j=(y*size+x)*4
      data[j]=shade*r;data[j+1]=shade*g;data[j+2]=shade*b;data[j+3]=255
    }
  }
  return new Uint8Array(data.buffer)
}

/** A four-by-four quilt avoids repeating an identical fleck every few metres. */
export function groundPixels(kind){
  const n=PIXEL_SIZE,span=n*4
  const data=new Uint8Array(span*span*4)
  for(let i=0;i<16;i++){
    const tile=pixelTileData(kind,n,1753+i)
    const brightness=[1,.95,.99,.93,.97,1,.94,.99,1,.98,.95,.98,.94,.99,.97,1][i]
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const src=(y*n+x)*4,dst=((y+(i>>2)*n)*span+x+(i%4)*n)*4
      for(let c=0;c<3;c++)data[dst+c]=Math.round(tile[src+c]*brightness)
      data[dst+3]=255
    }
  }
  return data
}

export function classifyVoxelSurface(materialName = '', meshName = '') {
  const mat = String(materialName).toLowerCase(), mesh = String(meshName).toLowerCase()
  const both = `${mat} ${mesh}`
  if (/prefab_kart/.test(mesh)) return /visor|glass/.test(both)?'glass':'wool'
  if (/trunk|bark/.test(both)) return 'log'
  if (/grass|meadow/.test(both)) return 'grass'
  if (/earth|dirt/.test(both)) return 'dirt'
  if (/sandstone/.test(both)) return 'sandstone'
  if (/explore_path/.test(both)) return 'cobble'
  if (/windshield|window|visor|glass/.test(both)) return 'glass'
  if (/lava|magma|fire|glow|neon|rune|light|gold/.test(both)) return 'glow'
  if (/ice|snow|crystal|glacier|frost/.test(both)) return 'ice'
  if (/sand|canyon|desert|dune|wheat/.test(both)) return 'sand'
  if (/wood|oak|plank|timber|bark|trunk|log|fence|beam|door/.test(both)) return 'oak'
  if (/leaf|foliage|pine|crown|bush|grass|meadow|emerald|moss/.test(both)) return 'leaves'
  if (/roof|brick|clay|terracotta|rust/.test(both)) return 'brick'
  if (/road|charcoal|asphalt|track_main|curb|checker|start_arch/.test(both)) return 'road'
  if (/cobble|path|plaza|cobblestone/.test(both)) return 'cobble'
  if (/basalt|obsidian|ember|volcano|iron/.test(both)) return 'basalt'
  if (/ivory|white|helmet|wool|sheep|snowcap/.test(both)) return 'wool'
  return 'stone'
}

function rngFor(seed) {
  let state = seed >>> 0
  return () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296 }
}

const CONNECTOR_SEGMENTS = Object.freeze([
  [[34,-14],[63,-29]], [[63,-29],[105,-53]],
  [[-33,-17],[-62,-36]], [[-62,-36],[-104,-60]],
  [[-32,16],[-64,32]], [[-64,32],[-105,73]],
  [[34,13],[65,31]], [[65,31],[105,75]],
  [[-3,-24],[-3,-66]], [[-3,-66],[-3,-104]],
])
function distanceToSegment(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
}
export function isSafeVoxelSceneryPosition(x, z) {
  if (Math.abs(x) > 143 || Math.abs(z) > 118) return false
  // Keep canopies well clear of the six-lane road edge.
  if (nearestRoad({ x, z }).distance < ROAD_WIDTH / 2 + 5) return false
  if (WATER_BODIES.some(b => ((x - b.x) / (b.rx + 4)) ** 2 + ((z - b.z) / (b.rz + 4)) ** 2 < 1)) return false
  if (ZONES.some(t => Math.hypot(t.x - x, t.z - z) < t.radius * .78)) return false
  if (LANDMARK_OBSTACLES.some(o => Math.hypot(o.x - x, o.z - z) < (o.radius || 2) + 4)) return false
  if (CONNECTOR_SEGMENTS.some(([a,b]) => distanceToSegment(x, z, a, b) < 8)) return false
  // Blockhaven is a walkable town: leave room for pedestrians, farm and shops.
  if (x > -131 && x < -32 && z > -56 && z < 46) return false
  return true
}

export function generateVoxelScenery(count = 135, seed = 7391) {
  const r = rngFor(seed), trees = []
  for (let i = 0; i < 4000 && trees.length < count; i++) {
    // Check the rounded position that is actually stored, not the raw sample.
    const x = Math.round((r() - .5) * 2840) / 10, z = Math.round((r() - .5) * 2320) / 10
    if (!isSafeVoxelSceneryPosition(x, z)) continue
    if (trees.some(p => (p.x-x)**2 + (p.z-z)**2 < 33)) continue
    trees.push({ id: `voxel-oak-${trees.length}`, x, z, height: 3.3 + r() * 2.5,
      canopy: 3.2 + r() * 1.9, shade: r() > .48 ? 0 : 1, radius: .85 })
  }
  return trees
}
export const VOXEL_TREES = Object.freeze(generateVoxelScenery())

export function generateVoxelFlowers(count = 170, seed = 4105) {
  const r = rngFor(seed), flowers = []
  for (let i = 0; i < 2200 && flowers.length < count; i++) {
    const x = (r() - .5) * 279, z = (r() - .5) * 225
    if (!isSafeVoxelSceneryPosition(x,z)) continue
    flowers.push({x, z, color:Math.floor(r()*4), size:.5+r()*.75})
  }
  return flowers
}
export const VOXEL_FLOWERS = Object.freeze(generateVoxelFlowers())

/** Stepped dirt/grass edges near the far corners (away from the active track). */
export const VOXEL_HILLS = Object.freeze([
  [-139, -109], [139, -109], [-139, 108], [139, 109],
  [-140, -18], [140, 16], [-17, 115], [14, 115],
].flatMap(([x,z],h) => Array.from({length:9},(_,i)=>({
  x:x+(i%3-1)*3.2,z:z+(Math.floor(i/3)-1)*3.2,
  height:.65+(3-Math.max(Math.abs(i%3-1),Math.abs(Math.floor(i/3)-1)))*.72+(h%3)*.2,
}))));

export const VOXEL_TREE_COLLIDERS = Object.freeze(VOXEL_TREES.map(tree => ({ id: tree.id, x: tree.x, z: tree.z, radius: tree.radius })))
