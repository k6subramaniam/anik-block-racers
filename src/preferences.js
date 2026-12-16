// One shared control and audio profile, kept even when storage is unavailable.
const key = 'anik-controls-v1'
const legacy = { voice:'anik-voice', sfx:'anik-sfx', music:'anik-music', haptics:'anik-haptics' }
const defaults = { assisted:true, reducedMotion:false, autoGas:false, mirror:false,
  captions:true, engine:true, sfx:true, music:true, voice:true, chatter:true, haptics:true,
  raised:false, large:false, musicLevel:75, voiceLevel:75, sfxLevel:75, engineLevel:75 }
export function normalizePreferences(raw,base=defaults) {
  const next={}
  for(const key of Object.keys(defaults)){
    const value=raw?.[key], fallback=base[key]??defaults[key]
    if(typeof defaults[key]==='number'){
      next[key]=Number.isFinite(value)?Math.min(100,Math.max(0,Math.round(value))):fallback
    }else next[key]=typeof value==='boolean'?value:fallback
  }
  return Object.freeze(next)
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
  const previous=prefs
  prefs=normalizePreferences(diff,prefs)
  try{
    localStorage.setItem(key,JSON.stringify(prefs))
    for(const [k,name] of Object.entries(legacy))if(previous[k]!==prefs[k])localStorage.setItem(name,prefs[k]?'on':'off')
  }catch{}
  for(const fn of listeners)fn()
  return prefs
}
export function drivingInput(input={},settings=prefs){
  return settings.autoGas ? {...input,forward:!input.backward} : input
}
