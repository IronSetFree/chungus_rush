import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {resolve,join,extname} from 'node:path';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {openStore} from './lib/sqlite.mjs';
import {renderPage} from './lib/render.mjs';
import {leaderboard} from './lib/leaderboard.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const types={'.webp':'image/webp','.svg':'image/svg+xml','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff':'font/woff','.txt':'text/plain; charset=utf-8'};
const files=new Map();
function readFiles(folder,base=''){
  for(const e of readdirSync(folder,{withFileTypes:true})){
    const key=base+'/'+e.name,path=join(folder,e.name);
    if(e.isDirectory())readFiles(path,key);
    else if(e.isFile()&&types[extname(key)])files.set(key,{data:readFileSync(path),type:types[extname(key)]})
  }
}
readFiles(join(here,'public'));
const page=renderPage(readFileSync(join(here,'game.html'),'utf8'),readFileSync(join(here,'lib/simulation.mjs'),'utf8'));
files.set('/',{data:page,type:'text/html; charset=utf-8'});
files.set('/index.html',files.get('/'));
export function handler(db){
  return async request=>{
    const path=new URL(request.url).pathname;
    if(path==='/api/board')return leaderboard(request,db);
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    if(path==='/health'){db.prepare('SELECT entry FROM rush_best LIMIT 1').first();return new Response('OK')}
    const file=files.get(path);
    if(!file)return new Response('Not found',{status:404});
    return new Response(request.method==='HEAD'?null:file.data,{headers:{'Content-Type':file.type,'Cache-Control':'no-cache','X-Robots-Tag':'noindex'}})
  }
}
if(import.meta.main){
  const mount=process.env.RAILWAY_VOLUME_MOUNT_PATH;
  if(process.env.RAILWAY_SERVICE_ID&&!mount)throw new Error('Attach a Railway volume at /data to persist the leaderboard.');
  const folder=resolve(mount||process.env.DATA_DIR||join(here,'.local'));
  mkdirSync(folder,{recursive:true});
  const db=openStore(join(folder,'leaderboard.sqlite'));
  const respond=handler(db);
  const app=createServer(async(req,res)=>{
    try{
      const init={headers:req.headers,method:req.method};
      if(!['GET','HEAD'].includes(req.method)){init.body=Readable.toWeb(req);init.duplex='half'}
      const result=await respond(new Request('http://game'+req.url,init));
      res.writeHead(result.status,{'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...Object.fromEntries(result.headers)});
      res.end(Buffer.from(await result.arrayBuffer()))
    }catch{
      res.writeHead(500);res.end('Request unavailable')
    }
  });
  app.listen(Number(process.env.PORT||3000),'0.0.0.0');
  process.on('SIGTERM',()=>app.close(()=>{db.close();process.exit(0)}))
}
