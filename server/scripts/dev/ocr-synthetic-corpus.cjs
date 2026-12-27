'use strict';
const { execFileSync } = require('node:child_process');
const { pdf } = require('./hosted-ocr-quality.cjs');
const font = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
const variants = [
  ['native','clean','low','high'], ['tilt','rotate90','rotate180','rotate270'],
  ['columns2','columns3','stamp','signature'], ['border','photocopy','contrast','noise'],
  ['heavy','table','sparse','illegible'],
];
const seeds = { development: [71251,82047], reserved: [912638,43019] };
function random(seed) {
  let state = seed;
  return () => ((state = (Math.imul(1664525,state)+1013904223) >>> 0) / 2**32);
}
function reference(seed,kind,index) {
  const rng = random(seed);
  const number = max => Math.floor(rng()*max);
  const pick = list => list[number(list.length)];
  const name = pick(['Amalia','Bruno','César','Dalia','Elías','Inés','Ángel'])+' '+
    pick(['Valle','Cañada','Núñez','Pérez','Méndez','Paz','López']);
  const date = String(number(19)+10)+'/0'+(number(9)+1)+'/2026';
  const docket = (1200+number(8500))+'/2026';
  const phrase = pick(['daño emergente','pago parcial','mora civil','prueba pericial','costas del juicio']);
  const heading = ['Sentencia','Resolución','Providencia','Escrito','Notificación','Voto'][index%6];
  const lines = [
    heading+' de prueba '+(index+1), 'Sala ficticia '+pick(['Alfa','Beta','Delta','Sur','Norte']),
    'Expediente '+docket, 'Fecha '+date, name, 'Autos sobre '+phrase,
    'Vistos los antecedentes', 'Se agrega la copia simple', 'Acta de audiencia '+(10+number(80)),
    'Según el artículo '+(20+number(60)), 'Se admite la petición', 'Regístrese y notifíquese.',
  ];
  if (kind==='table') lines.splice(6,6,'Rubro     Valor     Año','Capital     300     2025','Interés     120     2026','Total     420     2026');
  return {kind,seed,lines,name,docket,date,phrase};
}
function draw(ref) {
  const {kind,lines,seed} = ref;
  const rng = random(seed+391);
  const columns = kind==='columns3' ? 3 : kind==='columns2' ? 2 : 1;
  const size = columns===3 ? 10 : columns===2 ? 13 : kind==='low' ? 11 : 15;
  const dpi = kind==='low'?72 : kind==='illegible'?28 : kind==='high'?300 : kind==='photocopy'?104 : 180;
  const stride = Math.ceil(lines.length/columns);
  const text = [];
  if (kind==='border') text.push('0 g 0 0 14 792 re f 592 0 20 792 re f');
  if (kind==='contrast') text.push('0.91 g 0 0 612 792 re f 0.69 g');
  if (kind==='photocopy') text.push('0.84 g 0 0 612 792 re f 0.27 g');
  lines.forEach((line,i)=>{
    const x = 34+Math.floor(i/stride)*(548/columns)+(kind==='sparse'? (i%2)*176 : 0);
    const y = 712-(i%stride)*(kind==='sparse'?52:30);
    text.push('BT /F '+size+' Tf '+x+' '+y+' Td ('+line+') Tj ET');
  });
  if (kind==='stamp') text.push('0.48 G 2 w 147 571 102 44 re S 0.48 g BT /F 12 Tf 163 593 Td (TEST) Tj ET');
  if (kind==='signature') text.push('0.3 G 1.1 w 117 310 m 157 411 170 258 245 395 c 219 267 188 372 110 322 c S');
  const dots = kind==='heavy'?1750:kind==='noise'?440:kind==='photocopy'?250:0;
  for (let i=0;i<dots;i++) {
    const px=kind==='heavy'?1.4:0.95;
    text.push('0.36 g '+Math.floor(rng()*349+21)+' '+Math.floor(rng()*390+353)+' '+px+' '+px+' re f');
  }
  const commands=text.join('\n');
  if(kind==='native') return {resource:'/Font << /F ',object:font,commands,dpi:null};
  const jpeg = execFileSync(process.env.OCR_RENDERER_PATH,['-singlefile','-jpeg','-r',String(dpi),'-'],{
    windowsHide:true,input:pdf(commands,'/Font << /F 5 0 R >>',font),maxBuffer:5*1024*1024,stdio:['pipe','pipe','pipe'],
  });
  const matrix = {rotate90:'0 752 -583 0 603 12',rotate270:'0 -752 583 0 9 782',
    rotate180:'-612 0 0 -792 612 792',tilt:'586 33 -43 759 45 4'}[kind] ?? '612 0 0 792 0 0';
  return {
    dpi,resource:'/XObject << /I ',commands:'q '+matrix+' cm /I Do Q',
    object:'<< /Type /XObject /Subtype /Image /Width '+Math.ceil(8.5*dpi)+' /Height '+11*dpi+
      ' /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /DCTDecode /Length '+jpeg.length+
      ' >>\nstream\n'+jpeg.toString('latin1')+'\nendstream',
  };
}
function assemble(pages) {
  const kids=pages.map((_,i)=>(i*3+3)+' 0 R').join(' ');
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids ['+kids+'] /Count '+pages.length+' >>'];
  for(const page of pages){
    const n=objects.length+1;
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << '+page.resource+(n+2)+' 0 R >> >> /Contents '+(n+1)+' 0 R >>',
      '<< /Length '+page.commands.length+' >>\nstream\n'+page.commands+'\nendstream',page.object);
  }
  const offsets=[];
  let data='%PDF-1.4\n';
  for(const [i,object] of objects.entries()){
    offsets.push(data.length);
    data+=(i+1)+' 0 obj\n'+object+'\nendobj\n';
  }
  const xref=data.length, size=objects.length+1;
  data+='xref\n0 '+size+'\n0000000000 65535 f \n';
  for(const offset of offsets) data+=String(offset).padStart(10,'0')+' 00000 n \n';
  return Buffer.from(data+'trailer\n<< /Size '+size+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n','latin1');
}
function* corpus(partition) {
  for (const seed of seeds[partition]) for(const [index,group] of variants.entries()) {
    const refs=group.map((kind,i)=>reference(seed+index*4+i,kind,index*4+i));
    const pages=refs.map(draw);
    yield {id:partition+'-'+seed+'-'+index,refs:refs.map((r,i)=>({...r,dpi:pages[i].dpi})),pdf:assemble(pages)};
  }
}
module.exports={corpus};
