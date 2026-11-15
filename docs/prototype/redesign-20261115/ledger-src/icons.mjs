// Извлекает пути иконок Lucide (ISC) в JSON для вшивания в HTML.
import fs from 'fs';
const D='/usr/local/lib/node_modules/@cloudcli-ai/cloudcli/node_modules/lucide-react/dist/esm/icons/';
const names=process.argv.slice(2);
const out={};
for(const n of names){
  const f=D+n+'.js';
  if(!fs.existsSync(f)){console.error('missing',n);continue;}
  const src=fs.readFileSync(f,'utf8');
  const m=src.match(/const __iconNode = (\[[\s\S]*?\]);\nconst/);
  const node=eval(m[1]);
  out[n]=node.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).filter(([k])=>k!=='key').map(([k,v])=>`${k}="${v}"`).join(' ')+'/>').join('');
}
fs.writeFileSync('icons.json',JSON.stringify(out,null,1));
console.log(Object.keys(out).length);
