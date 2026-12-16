// One shared control and audio profile, kept even when storage is unavailable.
const key = 'anik-controls-v1'
const legacy = { voice:'anik-voice', sfx:'anik-sfx', music:'anik-music', haptics:'anik-haptics' }
const defaults = { assisted:true, reducedMotion:false, autoGas:false, mirror:false,
  captions:true, engine:true, sfx:true, music:true, voice:true, chatter:true, haptics:true,
  raised:false, large:false }
export function normalizePreferences(raw,base=defaults) {
  return Object.freeze(Object.fromEntries(Object.keys(defaults).map(k=>[k,
    typeof raw?.[k]==='boolean'?raw[k]:base[k]])))
}
function read(){
  const base={...defaults,reducedMotion:!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
  try{
    for(const [k,name] of Object.entries(legacy)) base[k]=localStorage.getItem(name)!=='off'
    base.chatter=base.voice
    return normalizePreferences(JSON.parse(localStorage.getItem(key)),base)
  }catch{return normalizePreferences(base)}
}
let prefs=read()
const listeners=new Set()
export const getPreferences=()=>prefs
export function subscribePreferences(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
export function setPreferences(diff){
  prefs=normalizePreferences(diff,prefs)
  try{
    localStorage.setItem(key,JSON.stringify(prefs))
    for(const [k,name] of Object.entries(legacy))localStorage.setItem(name,prefs[k]?'on':'off')
  }catch{}
  for(const fn of listeners)fn()
  return prefs
}
export function drivingInput(input={},settings=prefs){
  return settings.autoGas ? {...input,forward:!input.backward} : input
}
