import {readFileSync,writeFileSync} from 'node:fs';
import {departmentTools} from '../src/ksb-departments.js';
const file=new URL('../src/phan-mem.html',import.meta.url),start='  /* KSB_DEPARTMENTS_START */',end='  /* KSB_DEPARTMENTS_END */';
let html=readFileSync(file,'utf8'),block=start+'\n  var KSBDepartments = ('+departmentTools.toString()+')();\n'+end;
if(html.includes(start))html=html.slice(0,html.indexOf(start))+block+html.slice(html.indexOf(end)+end.length);
else {const at=html.indexOf('  function depts()');html=html.slice(0,at)+block+'\n'+html.slice(at);}
writeFileSync(file,html);
