/* FLECAP · service worker.
   Red primero para todo lo crítico: la aplicación nunca se sirve desde la caché
   mientras hay red, así que no se entrega una versión anterior. La caché sólo
   entra cuando la red no responde. */
/* r7: sólo cambia el nombre de la caché. El documento de la app se sigue
   sirviendo con red primero y `cache:'no-store'`, de modo que con conexión
   nunca se entrega una versión anterior; el bump refresca de inmediato la
   copia precacheada que se usa sólo cuando no hay red. */
const CACHE = 'flecap-matriz-unica-20261217-r15';
const STATIC = [
  './piping.js?v=21', './obra.js?v=28', './obra.css?v=24', './soldadura-rio-tinto.html', './rio-tinto-cm6003.html',
  './manifest.webmanifest',
  './portal-nuevo.html',
  './online-config.js',
  './proyectos/app/index.html',
  './'
];
const APP_DOC = './proyectos/app/index.html';
const MAX_RUNTIME = 60;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => Promise.all(STATIC.map(u => c.add(new Request(new URL(u,self.location.href),{cache:'reload'})).catch(()=>null)))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k=>k.startsWith('flecap-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('message', event => { if(event.data && event.data.type==='SKIP_WAITING') self.skipWaiting(); });

/* Acota la caché de recursos servidos en caliente: sin tope crecía sin
   límite y una entrada vieja podía volver a aparecer días después. */
async function trim(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_RUNTIME) return;
    for (const k of keys.filter(r=>!STATIC.some(u=>new URL(u,location.href).pathname===new URL(r.url).pathname)).slice(0, keys.length - MAX_RUNTIME)) await cache.delete(k);
  } catch (e) {}
}

self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isCritical = event.request.mode === 'navigate' || /\/(index\.html|online-config\.js|portal-nuevo\.html)$/.test(url.pathname);
  if(isCritical){
    // Red primero (sin caché) para recibir actualizaciones; sin red, la copia precacheada.
    // El respaldo pedía './index.html' (el portal de la raíz) para una URL de la
    // obra: si esa copia no estaba, respondía vacío y la aplicación quedaba en
    // blanco para siempre. Ahora se encadena la misma solicitud, luego el
    // documento de la app y por último la portada.
    event.respondWith(fetch(event.request,{cache:'no-store'}).catch(async()=>{
      const own = await caches.match(event.request,{ignoreSearch:true});
      if (own) return own;
      const app = await caches.match(APP_DOC,{ignoreSearch:true});
      if (app) return app;
      const root = await caches.match('./',{ignoreSearch:true});
      if (root) return root;
      return new Response('FLECAP está sin conexión y esta pantalla no está guardada todavía. Recargá al volver la red.', {
        status: 503, headers: {'Content-Type':'text/plain; charset=utf-8'}
      });
    }));
    return;
  }
  // Compatibilidad con el HTML que todavía solicita el panel anterior.
  if(url.origin===location.origin && url.pathname==='/obra.js' && ['24','25','26','27'].includes(url.searchParams.get('v'))){
    const current=new URL('/obra.js?v=28',location.origin).href;
    event.respondWith(fetch(current,{cache:'no-store'}).then(r=>{
      if(!r.ok)throw Error('Panel no disponible');
      return r;
    }).catch(async()=> (await caches.match(current))||new Response('',{status:504})));
    return;
  }
  const panelAsset=url.origin===location.origin && ['/obra.css','/obra.js'].includes(url.pathname);
  event.respondWith(fetch(event.request,panelAsset?{cache:'no-cache'}:{}).then(r=>{
    if(r && r.ok && url.origin===location.origin){
      const copy=r.clone();
      caches.open(CACHE).then(c=>c.put(event.request,copy).then(()=>trim(c))).catch(()=>null);
    }
    return r;
  }).catch(()=>caches.match(event.request,{ignoreSearch:true}).then(r=>r||new Response('',{status:504,statusText:'offline'}))));
});
