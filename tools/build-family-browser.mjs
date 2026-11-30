import fs from 'node:fs';
const source=fs.readFileSync(new URL('../src/ksb-family.js',import.meta.url),'utf8');
const names=[...source.matchAll(/^export (?:const|function) (\w+)/gm)].map(x=>x[1]);
fs.writeFileSync(new URL('../src/ksb-family-runtime.txt',import.meta.url),source.replace(/^export /gm,'')+'\nwindow.KSBFamily={'+names.join(',')+'};\n');
