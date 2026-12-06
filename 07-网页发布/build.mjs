import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=path.join(project,'04-可玩原型');
const version=JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8')).version;
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Unexpected release version');
const output=path.join(source,'artifacts','pages-site'),assets='v'+version;
fs.mkdirSync(output,{recursive:true});
function copy(from,to){
  if(fs.statSync(from).isDirectory()){fs.mkdirSync(to,{recursive:true});for(const name of fs.readdirSync(from))copy(path.join(from,name),path.join(to,name));}
  else fs.writeFileSync(to,fs.readFileSync(from));
}
for(const folder of['src','data','vendor'])copy(path.join(source,folder),path.join(output,assets,folder));
function replace(text,from,to){if(!text.includes(from))throw Error('Publishing path changed: '+from);return text.replaceAll(from,to);}
let html=fs.readFileSync(path.join(source,'index.html'),'utf8');
html=replace(html,'"/src/','"./'+assets+'/src/');html=replace(html,'"/vendor/','"./'+assets+'/vendor/');
const paw='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#f4eddf"/><path fill="#a87b50" d="M8 14c-1-3 1-5 4-5s5 2 4 5c4 1 4 5 0 5-2 0-2-1-4-1s-2 1-4 1c-4 0-4-4 0-5ZM5 9c-2 0-3-4-1-5 2-1 4 4 1 5Zm5-3c-3 0-3-5-1-5 3 0 4 5 1 5Zm5 0c-3 0-2-5 0-5 3 0 3 5 0 5Zm4 3c-3 0-1-6 1-5 3 1 1 5-1 5Z"/></svg>';
html=html.replace('</head>','<link rel="icon" href="data:image/svg+xml,'+encodeURIComponent(paw)+'">\n</head>');
fs.writeFileSync(path.join(output,'index.html'),html);
const boot=path.join(output,assets,'src','boot.js');
fs.writeFileSync(boot,replace(fs.readFileSync(boot,'utf8'),"entry.src = '/src/app.mjs'","entry.src = new URL('app.mjs', document.currentScript.src).href"));
const app=path.join(output,assets,'src','app.mjs');
fs.writeFileSync(app,replace(fs.readFileSync(app,'utf8'),"fetch('/data/levels.json')","fetch(new URL('../data/levels.json',import.meta.url))"));
fs.writeFileSync(path.join(output,'.nojekyll'),'');
const files={};
function visit(folder){for(const item of fs.readdirSync(folder,{withFileTypes:true})){const file=path.join(folder,item.name);if(item.isDirectory())visit(file);else if(item.name!=='pages-manifest.json')files[path.relative(output,file).replaceAll('\\','/')]=createHash('sha256').update(fs.readFileSync(file)).digest('hex');}}
visit(output);fs.writeFileSync(path.join(output,'pages-manifest.json'),JSON.stringify({version,assetDirectory:assets,files},null,2)+'\n');
console.log(JSON.stringify({version,output,files:Object.keys(files).length,sourceUnchanged:true}));
