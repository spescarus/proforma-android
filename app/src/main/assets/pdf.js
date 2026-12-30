'use strict';
function terms(){
 return t('No se incluyen el IVA, tasas, ni los permisos municipales.','VAT, fees and municipal permits are excluded.');
}
function makePdf(record){
 const pdf=new jspdf.jsPDF({unit:'pt',format:'a4',compress:true});
 pdf.addFileToVFS('regular.ttf',fontRegular);
 pdf.addFileToVFS('bold.ttf',fontBold);
 pdf.addFont('regular.ttf','Proforma','normal');
 pdf.addFont('bold.ttf','Proforma','bold');
 const navy='#14355f',blue='#145acf',ink='#21354c',gray='#506781',light='#eaf1fa';
 const {issuer,customer,items}=record;
 let page=0,y=0,subtotal=0;
 function font(size,bold=false){pdf.setFont('Proforma',bold?'bold':'normal');pdf.setFontSize(size)}
 function text(s,x,top,size=10,bold=false,color=ink,align='left'){
  font(size,bold);pdf.setTextColor(color);pdf.text(String(s),x,top,{align});
 }
 function box(x,top,w,h,color){pdf.setFillColor(color);pdf.rect(x,top,w,h,'F')}
 function lines(str,width,size,bold=false){
  font(size,bold);
  return pdf.splitTextToSize(str,width);
 }
 function contact(c,x,start,width){
  let pos=start;
  for(const [k,v] of [c.name,c.tax&&t('NIF / CIF  ','Tax ID  ')+c.tax,c.address,c.phone,c.email].entries()){
   if(!v)continue;
   for(const line of lines(v.replace(/\s+/g,' ').trim(),width,k?9:12,!k)){
    text(line,x,pos,k?9:12,!k,k?gray:navy);
    pos+=k?12:16;
   }
  }
  return pos;
 }
 function carry(label,top){
  text(label,447,top,10,true,gray,'right');
  text(money(subtotal),550,top,10,true,navy,'right');
 }
 function header(){
  if(page){carry(t('Suma y sigue','Carried forward'),760);pdf.addPage()}
  page++;
  box(36,32,523,3,blue);
  let start=36;
  if(issuer.logo){
   const image=pdf.getImageProperties(issuer.logo);
   const ratio=Math.min(106/image.width,82/image.height);
   pdf.addImage(issuer.logo,'JPEG',36,46,image.width*ratio,image.height*ratio,'brand');
   start=151;
  }
  const end=contact(issuer,start,62,378-start);
  text(t('PRESUPUESTO','QUOTATION'),559,68,19,true,navy,'right');
  text(t('Oferta de precio · No es factura','Price quote · Not an invoice'),559,86,10,true,blue,'right');
  const top=Math.max(143,end+12);
  box(36,top,252,21,navy);box(298,top,261,21,navy);
  const fields=[[t('Nº oferta','Quote no.'),record.number,44,92],[t('Fecha','Date'),record.date.split('-').reverse().join('/'),142,55],[t('Cliente','Client'),customer.code||'-',202,78]];
  let left=top+48;
  for(const [label,value,x,w] of fields){
   text(label,x,top+14,9,true,'#ffffff');
   const parts=lines(value,w,9);
   parts.forEach((s,i)=>text(s,x,top+36+12*i,9));
   left=Math.max(left,top+36+12*parts.length);
  }
  text(t('Datos del cliente','Client details'),308,top+14,9,true,'#ffffff');
  y=Math.max(left,contact(customer,308,top+39,243))+11;
  box(36,y,523,23,light);
  text(t('Unidades','Quantity'),44,y+15,9,true);
  text(t('Descripción','Description'),107,y+15,9,true);
  text(t('Precio (€)','Price (€)'),451,y+15,9,true,ink,'right');
  text('Total (€)',550,y+15,9,true,ink,'right');
  y+=43;
  if(page>1){carry(t('Sumas anteriores','Brought forward'),y);y+=24}
  box(36,782,523,1,light);
  text(t('Oferta de precio · No es factura','Price quote · Not an invoice'),36,801,9,true,gray);
  text(t('Pág. ','Page ')+page,559,801,9,true,gray,'right');
 }
 header();
 if(record.title.trim()){
  for(const s of lines(record.title.trim(),510,12,true)){text(s,44,y,12,true,blue);y+=16}
  y+=7;
 }
 for(const i of items){
  const desc=lines(i.desc.trim(),264,10);
  if(y+Math.min(desc.length,12)*14>(i===items[items.length-1]?670:742))header();
  const line=lineTotal(i);
  text(amount(hundredths(i.qty)),96,y,9,false,ink,'right');
  text(amount(hundredths(i.price)),451,y,10,false,ink,'right');
  text(amount(line),550,y,10,true,navy,'right');
  subtotal+=line;
  for(const [n,s] of desc.entries()){
   const lastItem=i===items[items.length-1];
   // Keep some of the final description with the net total.
   if(y>733 || (lastItem && desc.length-n===4 && y+4*14+19>690))header();
   text(s,107,y);y+=14;
  }
  box(36,y,523,.8,light);y+=19;
 }
 if(y>690)header();
 y=Math.max(y+8,655);
 box(286,y,273,38,navy);
 text(t('Base imponible','Net total'),296,y+24,11,true,'#ffffff');
 text(money(subtotal),547,y+25,15,true,'#ffffff','right');
 text(terms(),559,y+56,10,false,gray,'right');
 text(t('Precios con validez de ','Prices valid for ')+record.days+t(' días',' days'),559,y+72,10,true,navy,'right');
 return pdf;
}
