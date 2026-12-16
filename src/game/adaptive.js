import {useEffect,useState} from 'react'
import {getRenderBudget,isCoarsePointer} from './mobile.js'
export function useAdaptiveBudget(quality,active){
  const [eco,setEco]=useState(false)
  useEffect(()=>{
    if(quality!=='auto'){setEco(false);return}
    if(!active||eco)return
    let start=0,frames=0,slow=0,token
    const frame=t=>{
      if(document.hidden||!start||t-start>3500){start=t;frames=0;slow=0}
      else if(t-start>=2000){
        const fps=frames*1000/(t-start)
        slow=fps<26?slow+1:0
        if(slow>=2){setEco(true);return}
        frames=0;start=t
      }
      frames++
      token=requestAnimationFrame(frame)
    }
    token=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(token)
  },[quality,active,eco])
  return getRenderBudget(quality==='auto'&&eco?'eco':quality,{coarse:isCoarsePointer(),memory:navigator.deviceMemory,cores:navigator.hardwareConcurrency})
}
