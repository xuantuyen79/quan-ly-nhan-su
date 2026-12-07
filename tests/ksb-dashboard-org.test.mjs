import {departmentTools} from '../src/ksb-departments.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {gunzipSync} from 'node:zlib';
const html=await readFile(new URL('../src/phan-mem.html',import.meta.url),'utf8');
const cut=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const orgCode=cut('  var ROOT_RE =','  PAGES.tochuc =');
const uid='umwlvah146e7w';
function fixture(){
 const depts=['Ban Điều Hành','HĐQT','P.HCNS','P.Kế toán','P.KTMMT','P.KH-PTKD','B.KTNB','B.ATLĐ','P.QLĐĐ-DA'];
 const counts=[4,1,23,8,7,7,5,5,8];let n=0;
 const data={NV:[],PB:[],CV:[],CA:[],KH:[],QP:[],GT:[],QT:[],LS:[],DON:[],HD:[],CC:{},BL:{}};
 depts.forEach((dept,i)=>{const code='PB'+i;let first='';for(let j=0;j<counts[i];j++){const id='UI'+String(++n).padStart(3,'0');first ||=id;data.NV.push({'Mã NV':id,'Họ và tên':'Nhân sự kiểm thử '+id,'Phòng ban':dept,'Chức vụ':i===1?'Chủ tịch HĐQT':i===0?(j?'Phó Tổng Giám đốc':'Tổng Giám đốc'):j?'Chuyên viên':'Trưởng phòng','Ngày vào làm':'2020-01-01','Trạng thái':'Đang làm việc','Giới tính':'Nam'});}data.PB.push({'Mã phòng ban':code,'Tên phòng ban':dept,'Mã NV trưởng bộ phận':first});});
 return {id:uid,name:'KSB — DỮ LIỆU KIỂM THỬ CÁCH LY',source:'local',folder:'ui-only',kn:[],ver:1,data};
}
function context(u){return vm.createContext({S:{settings:{}},pbParG:(n,u)=>departmentTools().ancestors(u,n)[0]||'',pbDescG:(n,u)=>departmentTools().descendants(u,n),KSBDepartments:departmentTools(),ACTS:{},HR:{maternitySet:()=>new Set(),dnum:x=>x?Date.parse(x)/86400000:null,staffState:()=> 'working',ymLabel:x=>x,vnDate:x=>x},HRR:{contractsOf:()=>({}),currentContract:()=>null},nvIndex:u=>Object.fromEntries(u.data.NV.map(e=>[e['Mã NV'],e])),cmp:(a,b)=>String(a||'').localeCompare(String(b||'')),shortName:x=>x,shortDept:x=>x,shortUnit:x=>x,unitById:id=>id===u.id?u:null,isMulti:()=>false,maAllU:()=>[u],esc:x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),avatarOf:()=>'',givenName:x=>x,vn:x=>x});}
test('dashboard and flat organization order follow actual HĐQT → executive model without data mutations',()=>{
 for(const board of ['HĐQT','Hội đồng quản trị','Hội đồng quản trị (HĐQT)']){
 const u=fixture();u.data.PB[1]['Tên phòng ban']=board;u.data.NV.filter(e=>e['Phòng ban']==='HĐQT').forEach(e=>e['Phòng ban']=board);const before=JSON.stringify(u),c=context(u);vm.runInContext(orgCode+cut('  function teamCard(','  // SỰ KIỆN / CÔNG VIỆC'),c);
 const o=c.orgOf(u,'2026-12-01');assert.equal(o.depts[0],o.root);assert.equal(o.depts[1].name,'Ban Điều Hành');assert.equal(o.depts[1].parent,o.root.code);
 const d={staff:{active:u.data.NV.length,working:u.data.NV.length},moves:{joined:[],left:[],month:'2026-12'},depts:u.data.PB.map(p=>({unit:u.name,name:p['Tên phòng ban'],plan:null})),people:u.data.NV.map(e=>({unit:u.name,e,state:'working'}))};
 const out=c.teamCard(d,[u],'2026-12-01');assert.ok(out.indexOf('data-dk="'+u.name+'|'+board+'"')<out.indexOf('data-dk="'+u.name+'|Ban Điều Hành"'));assert.equal(JSON.stringify(u),before);
 }
});
test('urgent rows 1–6 retain people and source fields; only explicit grouped mode hides them',()=>{
 const u=fixture(),c=context(u);Object.assign(c,{HRR:{KINDS:{no_hd:{name:'Thiếu HĐ'}}},S:{done:{}},isDone:()=>false,alFix:()=>null,refDate:()=> '2026-12-01'});
 vm.runInContext(cut('  function urgentCard()','  /* 12/11 góp ý: nút "Xử lý"'),c);c.personLink=(_u,id,name)=>'<a data-id="'+id+'">'+name+'</a>';
 const alerts=u.data.NV.slice(0,6).map((e,i)=>({id:e['Mã NV'],name:e['Họ và tên'],dept:e['Phòng ban'],unitId:uid,unit:u.name,key:'a'+i,kind:'no_hd',level:'gap',title:'Nội dung '+i,detail:'Chi tiết '+i,sources:['Hồ sơ','Sổ hợp đồng']}));c.alertList=()=>alerts;
 const before=JSON.stringify(alerts),out=c.urgentCard();for(const a of alerts){assert.ok(out.includes(a.name));assert.ok(out.includes(a.title));assert.ok(out.includes(a.detail));assert.ok(out.includes('data-id="'+a.id+'"'));}
 assert.equal((out.match(/Mở hồ sơ/g)||[]).length,6);assert.equal((out.match(/Đối chiếu: Hồ sơ · Sổ hợp đồng/g)||[]).length,6);
 // Direct map is also used in the personnel profile; its index must never suppress identity.
 assert.equal((alerts.map(c.alertRow).join('').match(/Mở hồ sơ/g)||[]).length,6);
 assert.ok(!c.alertRow(alerts[1],true).includes('vc-who'));
 const group={...alerts[0],id:'',name:'',people:['UI001','UI002']};const gh=c.alertRow(group,false);assert.ok(gh.includes('Cả đơn vị'));assert.ok(gh.includes('2 người liên quan'));assert.ok(!gh.includes('data-act="profile"'));
 const noPerson=c.alertRow({...group,people:[],unit:''},false);assert.ok(!noPerson.includes('undefined'));assert.ok(!noPerson.includes('UI001'));assert.equal(JSON.stringify(alerts),before);
});

test('all inline application scripts parse successfully',()=>{
 let count=0;
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/\bsrc=|application\/(?:json|ld\+json)/.test(m[1])||!m[2].trim())continue;
  new vm.Script(m[2],{filename:'phan-mem-inline-'+(++count)});
 }
 assert.ok(count>0);
});

test('built Worker desktop: dashboard rows, fit/zoom/pan/resize/filter/reload, aligned personnel, immutable stored data', {skip:!process.env.KSB_PLAYWRIGHT_MODULE,timeout:180000},async t=>{
 const req=createRequire(import.meta.url),runtime=createRequire(req.resolve('wrangler/package.json')),{build}=runtime('esbuild'),{Miniflare,convertV4MiniflareOptions}=runtime('miniflare'),{chromium}=createRequire(process.env.KSB_PLAYWRIGHT_MODULE)('playwright');
 const buildResult=await build({entryPoints:[new URL('../src/worker.js',import.meta.url).pathname],bundle:true,write:false,keepNames:true,format:'esm',platform:'browser',loader:{'.html':'text','.txt':'text'}});
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:buildResult.outputFiles[0].text,compatibilityDate:'2025-09-01',d1Databases:{DB:'dashboard-org-isolated-tests'}}));t.after(()=>mf.dispose());
 await mf.dispatchFetch('https://ksb.local/api/qt/toi');const db=await mf.getD1Database('DB'),tok='isolated-dashboard-org-token',now=Date.now();await db.prepare("INSERT INTO phien(tok,vai,ma,created,last) VALUES (?,'qt',NULL,?,?)").bind(createHash('sha256').update(tok).digest('hex'),now,now).run();
 const headers={cookie:'qtt_qt='+tok,'content-type':'application/json'};
 async function put(k,v){const r=await mf.dispatchFetch('https://ksb.local/api/qt/kv',{method:'POST',headers,body:JSON.stringify({k,v:JSON.stringify(v),force:1})});assert.equal((await r.json()).ok,true);}
 const u=fixture();await put('units',[uid]);await put('unit:'+uid,u);await put('settings',{refMode:'fixed',refDate:'2026-12-01',unit:uid,color:'reu',colorV:2});
 const originalData=JSON.stringify(u.data);
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const q=route.request();if(!q.url().startsWith('https://ksb.local/'))return route.abort();if(q.method()!=='GET')writes.push(q.url());const r=await mf.dispatchFetch(q.url(),{method:q.method(),headers:{...q.headers(),cookie:'qtt_qt='+tok},...(q.postData()?{body:q.postData()}: {})});const h=Object.fromEntries(r.headers);delete h['content-encoding'];await route.fulfill({status:r.status,headers:h,body:Buffer.from(await r.arrayBuffer())});});
 const evidence=[];const outDir=process.env.KSB_REVIEW_OUTPUT;
 if(outDir)await mkdir(outDir,{recursive:true});
 const shot=async name=>{if(outDir)await page.screenshot({path:outDir+'/'+name+'.png',fullPage:false});};
 await page.goto('https://ksb.local/quan-tri#home');await page.locator('.db-team .db-dept').first().waitFor();
 const names=await page.locator('.db-dept-n').allTextContents();assert.ok(names[0].startsWith('HĐQT'));assert.ok(names[1].startsWith('Ban Điều Hành'));
 const rows=page.locator('.al-list').first().locator(':scope>.vc');assert.equal(await rows.count(),6);
 for(let i=0;i<6;i++){const row=rows.nth(i);assert.equal(await row.locator('.vc-who .plink').count(),1);const name=await row.locator('.vc-who .plink').innerText();assert.ok(u.data.NV.some(e=>e['Họ và tên']===name));assert.ok((await row.locator('.vc-title').innerText()).length>0);assert.ok((await row.locator('.vc-from').innerText()).includes('Hồ sơ'));assert.equal(await row.getByRole('button',{name:'Mở hồ sơ',exact:true}).count(),1);}
 await shot('dashboard');
 await page.goto('https://ksb.local/quan-tri#tochuc');await page.locator('.org-viewport').waitFor();
 async function fitted(label){await page.waitForTimeout(180);const m=await page.locator('.org-viewport').first().evaluate(v=>{const r=v.getBoundingClientRect(),c=v.querySelector('.org').getBoundingClientRect();return {viewport:{w:v.clientWidth,h:v.clientHeight,top:r.top,bottom:r.bottom},chart:{left:c.left-r.left,top:c.top-r.top,w:c.width,h:c.height},scrollW:v.scrollWidth,scrollH:v.scrollHeight,scale:v.closest('.org-card').querySelector('output').textContent,bottom:innerHeight};});evidence.push({label,...m});assert.ok(m.chart.w<=m.viewport.w+1,JSON.stringify(m));assert.ok(m.chart.h<=m.viewport.h+1,JSON.stringify(m));assert.ok(m.chart.left>=-1&&m.chart.top>=-1,JSON.stringify(m));assert.ok(m.viewport.bottom<=m.bottom+1,JSON.stringify(m));}
 for(const [w,h]of [[1440,1000],[1366,768],[1920,1080]]){await page.setViewportSize({width:w,height:h});await fitted(w+'x'+h);await shot('org-fit-'+w);}
 const align=await page.locator('.od[data-od]').evaluateAll(cards=>cards.map(card=>{const r=card.getBoundingClientRect(),texts=[...card.querySelectorAll('.op-tx')].map(e=>({x:e.getBoundingClientRect().left-r.left,align:getComputedStyle(e).textAlign}));return {name:card.querySelector('.od-n').textContent,texts};}));for(const card of align){assert.ok(card.texts.every(x=>x.align==='left'));assert.ok(card.texts.every(x=>Math.abs(x.x-card.texts[0].x)<1),JSON.stringify(card));}
 const depth=await page.locator('.org').evaluate(c=>{const cards=[...c.querySelectorAll('.od[data-od]')];const top=n=>cards.find(x=>x.querySelector('.od-n').textContent===n).getBoundingClientRect().top;return [top('HĐQT'),top('Ban Điều Hành'),top('P.HCNS')];});assert.ok(depth[0]<depth[1]&&depth[1]<depth[2]);
 for(let i=0;i<8;i++)await page.getByRole('button',{name:'Phóng to sơ đồ',exact:true}).click();
 const view=page.locator('.org-viewport').first();assert.ok(await view.evaluate(v=>v.scrollHeight>v.clientHeight&&v.scrollWidth>v.clientWidth));
 // Drag the empty gutter, leaving native personnel drag/drop untouched.
 const b=await view.boundingBox();await page.mouse.move(b.x+b.width-25,b.y+b.height-25);await page.mouse.down();await page.mouse.move(b.x+b.width-180,b.y+80,{steps:10});await page.mouse.up();assert.ok(await view.evaluate(v=>v.scrollTop>0));
 await view.evaluate(v=>{v.scrollLeft=v.scrollWidth;v.scrollTop=v.scrollHeight;});const reachable=await view.evaluate(v=>{const r=v.getBoundingClientRect(),cards=[...v.querySelectorAll('.od')],right=cards.at(-1).getBoundingClientRect();return right.right<=r.right+1&&right.bottom<=r.bottom+1;});assert.ok(reachable);
 const scale=await page.locator('.org-controls output').innerText();await page.getByRole('button',{name:'Thu nhỏ sơ đồ',exact:true}).click();assert.notEqual(await page.locator('.org-controls output').innerText(),scale);
 await page.getByRole('button',{name:'Vừa màn hình',exact:true}).click();await fitted('fit-after-pan');
 await page.locator('#orgLeft').check();await fitted('filter-rerender');await page.reload();await page.locator('.org-viewport').waitFor();await fitted('reload');
 assert.deepEqual(errors,[]);const storedResponse=await mf.dispatchFetch('https://ksb.local/api/qt/kv?k=unit:'+uid,{headers});const stored=await storedResponse.json();const saved=JSON.parse(stored.z?gunzipSync(Buffer.from(stored.v,'base64')).toString():stored.v);assert.equal(JSON.stringify(saved.data),originalData,'stored personnel and departments changed');
 if(outDir)await writeFile(outDir+'/browser-evidence.json',JSON.stringify({evidence,align,errors,writes},null,2));
});

 test('organization opens at 72 percent; explicit fit and manual zoom remain available',()=>{
 const listeners={},buttons=Object.fromEntries(['in','out','fit'].map(a=>[a,{getAttribute:()=>a,addEventListener:(_e,f)=>listeners[a]=f}]));
 const output={},stage={style:{}},chart={parentNode:stage,offsetWidth:2000,offsetHeight:1000,style:{}},view={isConnected:true,style:{},clientWidth:1000,clientHeight:500,scrollLeft:0,scrollTop:0,getBoundingClientRect:()=>({top:200}),addEventListener(){}};
 const card={querySelector:s=>s==='.org-viewport'?view:s==='.org-stage>.org'?chart:s==='output'?output:s.includes('in')?buttons.in:buttons.out,querySelectorAll:()=>Object.values(buttons)};
 const c=vm.createContext({$$:()=>[card],document:{querySelector:()=>view},window:{innerHeight:1000,addEventListener(){},removeEventListener(){}},requestAnimationFrame:f=>{f();return 1;},cancelAnimationFrame(){}});
 vm.runInContext(cut('  var orgViewportCleanup =','  BINDS.tochuc ='),c);c.bindOrgViewports();assert.equal(output.textContent,'72%');assert.equal(chart.style.transform,'scale(0.72)');listeners.in();assert.equal(output.textContent,'90%');listeners.fit();assert.equal(output.textContent,'50%');
 c.bindOrgViewports();assert.equal(output.textContent,'72%');
 });
