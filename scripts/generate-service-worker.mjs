import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'

const dist = new URL('../dist/', import.meta.url)
const root = dist.pathname
async function gather(dir) {
  const found = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, e.name)
    if (e.isDirectory()) found.push(...await gather(path))
    else if (!/\.map$/.test(e.name) && e.name !== 'sw.js') found.push('/' + relative(root, path).replaceAll('\\', '/'))
  }
  return found
}
const files = [...new Set(['/', ...(await gather(root))])].sort()
// A content fingerprint gives each deployment its own shell cache. GitHub Pages
// serves multiple projects on one origin, so this game must not purge their caches.
const fingerprint = createHash('sha256')
for (const path of files) {
  fingerprint.update(path)
  if (path !== '/') fingerprint.update(await readFile(join(root, path.slice(1))))
}
const cacheVersion = fingerprint.digest('hex').slice(0, 12)
// Cache entrypoint and generated hashed JS/CSS so the install is launchable offline.
const worker = `/* ANIK Block Racers Samsung Galaxy Edition: PWA offline worker */
const CACHE_PREFIX = 'anik-block-racers-';
const SHELL = CACHE_PREFIX + 'shell-${cacheVersion}';
const BASE = new URL(self.registration.scope).pathname;
const MODEL = BASE + 'models/valley-63cf1bd3.glb';
const PRECACHE = ${JSON.stringify(files, null, 2)}.map(path => BASE + path.slice(1));
self.addEventListener('install', event => {
  // These recordings replaced silent files at the same paths. Revalidate
  // them on installation even if the old HTTP cache has time left.
  const requests = PRECACHE.map(path => path.startsWith(BASE + 'audio/chatter/')
    ? new Request(path, {cache:'no-cache'}) : path);
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== SHELL).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data?.type!=='anik:check-cache')return;
  event.waitUntil((async()=>{
    const cache=await caches.open(SHELL);
    const paths=new Set((await cache.keys()).map(req=>new URL(req.url).pathname));
    event.source?.postMessage({type:'anik:cache-status',ready:paths.has(MODEL)&&PRECACHE.every(p=>paths.has(p))});
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  const url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(BASE))return;
  if(req.mode==='navigate'){
    event.respondWith(fetch(req).catch(async()=> (await caches.open(SHELL)).match(BASE)));
  }else if(PRECACHE.includes(url.pathname)){
    event.respondWith(caches.open(SHELL).then(async cache=>(await cache.match(url.pathname))||fetch(req)));
  }
});
`;
await writeFile(new URL('../dist/sw.js', import.meta.url), worker)
console.log(`Offline service worker generated; ${files.length} shell files included.`)
