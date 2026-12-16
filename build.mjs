import {build} from 'esbuild';import fs from 'fs';import crypto from 'crypto';
for(const [out,art] of [['dist',false],['artifact',true]]){fs.mkdirSync(out,{recursive:true});
 await build({entryPoints:{app:'src/app.js'},bundle:true,minify:true,target:['safari16','chrome110'],outdir:out,define:{ARTIFACT:String(art)},legalComments:'none',logLevel:'error'});
 await build({entryPoints:{app:'src/css-in.css'},bundle:true,minify:true,target:['safari16','chrome110'],outdir:out,loader:{'.woff2':'dataurl'},logLevel:'error'});
 fs.copyFileSync('src/dish.jpg',out+'/dish.jpg');let h=fs.readFileSync('src/index.html','utf8');
 if(!art){h=h.replace('<!--PWA-->','<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Slime Lab"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#06303d">');
  for(const s of [180,192,512])fs.copyFileSync(`src/icon-${s}.png`,`${out}/icon-${s}.png`);
  fs.writeFileSync(out+'/manifest.webmanifest',JSON.stringify({name:'Slime Lab',short_name:'Slime Lab',start_url:'./',scope:'./',display:'standalone',background_color:'#06303d',theme_color:'#06303d',icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]}));fs.writeFileSync(out+'/.nojekyll','');
  const files=['./','index.html','app.js','app.css','dish.jpg','manifest.webmanifest','icon-192.png','icon-180.png','icon-512.png'];fs.writeFileSync(out+'/index.html',h);const v=crypto.createHash('md5').update(files.slice(1).map(f=>fs.readFileSync(out+'/'+f).toString('base64')).join('')).digest('hex').slice(0,8);
  fs.writeFileSync(out+'/sw.js',`const P='slime-life|'+new URL(self.registration.scope).pathname+'|',C=P+'${v}',F=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith(P)&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin||e.request.url.includes('/pr-preview/'))return;e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});`)
 }else fs.writeFileSync(out+'/index.html',h)}
