import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const port=Number(process.env.CAT_PUZZLE_PORT||4175);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
const server=http.createServer((req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
  let requestPath;
  try{requestPath=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end();return;}
  if(requestPath==='/__cat_health'){
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify({app:'cozy-cat-puzzle',version,pid:process.pid}));return;
  }
  if(requestPath==='/')requestPath='/index.html';
  if(requestPath==='/favicon.ico'){res.writeHead(204);res.end();return;}
  const file=path.resolve(root,'.'+requestPath);
  const allowed=file.startsWith(root+path.sep)&&!requestPath.includes('\0');
  if(!allowed){res.writeHead(403);res.end();return;}
  fs.stat(file,(error,stat)=>{
    if(error||!stat.isFile()){res.writeHead(404);res.end('Not found');return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
  });
});
server.on('error',error=>{
  console.error(error.code==='EADDRINUSE'?'端口已在使用；可先打开 http://localhost:'+port+' 查看已运行的试玩。':error.message);
  process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>console.log('猫咪挤一挤：http://localhost:'+server.address().port));
