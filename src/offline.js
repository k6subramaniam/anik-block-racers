let status='Preparing offline play'
const listeners=new Set()
export const getOfflineStatus=()=>status
export const subscribeOffline=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
function show(value){status=value;for(const fn of listeners)fn()}
export async function installOffline(){
  if(!import.meta.env.PROD||!('serviceWorker' in navigator)){show('Online only');return}
  const sw=navigator.serviceWorker
  function check(){sw.controller?.postMessage({type:'anik:check-cache'})}
  sw.addEventListener('message',({data,source})=>{
    if(source===sw.controller&&data?.type==='anik:cache-status')show(data.ready?'Ready offline':'Offline setup incomplete')
  })
  sw.addEventListener('controllerchange',check)
  window.addEventListener('online',check)
  try{
    const registration=await sw.register(`${import.meta.env.BASE_URL}sw.js`)
    setTimeout(()=>{if(status==='Preparing offline play')show('Offline setup incomplete')},30000)
    registration.installing?.addEventListener('statechange',e=>{
      if(e.target.state==='redundant')show('Offline setup incomplete')
    })
    await sw.ready
    check()
  }catch{show('Offline setup incomplete')}
}
