// Shared browser/Worker validation for the approved probation forms, not a new storage system.
export function documentValidator() {
  return function validate(f) {
    const fail=m=>{throw new Error(m);},name=String(f?.name||''),ext=(/\.([a-z0-9]+)$/i.exec(name)||[])[1]?.toLowerCase(),data=String(f?.data||'');
    if(!['pdf','doc','docx','xls','xlsx'].includes(ext)||!data||data.length>1398104||data.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))fail('Phiếu phải là Word, Excel hoặc PDF hợp lệ, tối đa 1 MB.');
    let raw;try{raw=atob(data);if(btoa(raw)!==data)fail('Base64 sai');}catch{fail('Dữ liệu tệp không hợp lệ.');}
    if(raw.length>1048576)fail('Tệp lớn hơn 1 MB.');const b=Uint8Array.from(raw,c=>c.charCodeAt(0)),h=a=>a.every((n,i)=>b[i]===n),ascii=new TextDecoder().decode(b);
    const types={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
    if(f.type&&f.type!==types[ext]&&f.type!=='application/octet-stream')fail('MIME không khớp loại tệp.');
    if(ext==='pdf'){if(!ascii.startsWith('%PDF-'))fail('Nội dung không phải PDF.');}
    else if(ext==='docx'||ext==='xlsx'){
      if(!h([80,75,3,4]))fail('Không phải tệp Office Open XML.');const view=new DataView(b.buffer),names=new Set();let total=0,n=0;
      for(let i=0;i+46<=b.length;i++)if(view.getUint32(i,true)===0x02014b50){const len=view.getUint16(i+28,true),extra=view.getUint16(i+30,true),comment=view.getUint16(i+32,true),off=view.getUint32(i+42,true),size=view.getUint32(i+24,true);if(i+46+len+extra+comment>b.length||off+30>b.length||view.getUint32(off,true)!==0x04034b50||view.getUint16(i+8,true)&1)fail('Cấu trúc Office không hợp lệ.');const path=new TextDecoder().decode(b.subarray(i+46,i+46+len));if(/(^|\/)\.\.(\/|$)|vbaProject\.bin/i.test(path))fail('Không nhận đường dẫn hoặc macro trong mẫu.');names.add(path);total+=size;n++;i+=45+len+extra+comment;}
      if(n>1000||total>10485760||!names.has('[Content_Types].xml')||!names.has(ext==='docx'?'word/document.xml':'xl/workbook.xml'))fail('Thiếu cấu trúc Office hoặc tệp nén vượt giới hạn.');
    }else if(h([208,207,17,224,161,177,26,225])){const marker=ext==='doc'?'WordDocument':'Workbook';if(!raw.includes([...marker].map(c=>c+'\0').join('')))fail('Nội dung Office không khớp định dạng.');}
    else if(ext==='doc'&&/^\s*(?:<!doctype html>|<html)/i.test(ascii.replace(/^\uFEFF/,''))){if(/<\s*(script|iframe|object|embed)|\bon\w+\s*=|javascript:/i.test(ascii))fail('Mẫu Word HTML chứa nội dung không an toàn.');}
    else fail('Chữ ký tệp không khớp phần mở rộng.');
    return {...f,type:types[ext],name:name.replace(/[\\/:*?"<>|\r\n]+/g,'_').slice(0,120)};
  };
}
export const validateProbationDocument=documentValidator();
