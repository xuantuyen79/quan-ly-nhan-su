import {readFileSync,writeFileSync} from 'node:fs';
import {documentValidator} from '../src/ksb-core-v110-documents.js';
const p=new URL('../src/phan-mem.html',import.meta.url),a='  /* KSB_V110_DOCUMENTS_START */',b='  /* KSB_V110_DOCUMENTS_END */';let s=readFileSync(p,'utf8'),code=a+'\n  var validateProbationDocument = ('+documentValidator.toString()+')();\n'+b;if(s.includes(a))s=s.slice(0,s.indexOf(a))+code+s.slice(s.indexOf(b)+b.length);else s=s.replace('  var SV_PART',code+'\n  var SV_PART');writeFileSync(p,s);
