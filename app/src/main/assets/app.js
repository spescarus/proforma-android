'use strict';
const $ = s => document.querySelector(s);
const escapeHtml = str => String(str ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const paths = {
 doc:'M5 2h10l4 4v16H5z M14 2v5h5 M9 12h6 M9 16h4',
 users:'M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 7 M18 14q4 1 4 7',
 user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21q0-7 8-7t8 7',
 clock:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l3 2',
 plus:'M5 12h14 M12 5v14', arrow:'M9 6l6 6-6 6',download:'M12 3v12 M6 9l6 6 6-6 M4 16v5h16v-5',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2q-8 10 0 20 8-10 0-20'
};
function icon(key){
 return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
}
const item = () => ({desc:'',qty:'1',price:''});
function fresh(n){
 const d = new Date();
 return {id:Date.now(),number:d.getFullYear()+'-'+String(n).padStart(3,'0'),
 date:new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10),days:'30',client:'',title:'',items:[item()]};
}
// Keep only one copy of each logo across all history records.
function serialize(data){
 const logos=[];
 const json=JSON.stringify(data,(key,value)=>{
  if(key!=='logo'||!value)return value;
  const index=logos.indexOf(value);
  return index<0?logos.push(value)-1:index;
 });
 return JSON.stringify({logos,json});
}
function restore(){
 const saved=localStorage.getItem('proforma');
 if(!saved)return null;
 const {logos,json}=JSON.parse(saved);
 return JSON.parse(json,(key,value)=>key==='logo'?logos[value]:value);
}
let db = restore() || {
 es:!navigator.language.startsWith('en'),profile:{},clients:[],history:[],seq:1,draft:fresh(1)
};
let q=db.draft, page='doc', editing, origin, timer;
const t=(es,en)=>db.es?es:en;
const client=()=>db.clients.find(c=>c.id===q.client);
const amount=n=>new Intl.NumberFormat(t('de-DE','en-GB'),{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
const money=n=>n===null?'—':t(amount(n)+' €','€'+amount(n));
function hundredths(value){
 const s=value.trim().replace(',','.');
 if(!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
 const [whole,frac='']=s.split('.');
 return Number(whole)*100+Number(frac.padEnd(2,'0'));
}
function lineTotal(i){
 const count=hundredths(i.qty),price=hundredths(i.price);
 if(!count || price===null || !Number.isSafeInteger(count*price+50)) return null;
 return Math.floor((count*price+50)/100);
}
function total(){
 let n=0;
 for(const i of q.items){
  const v=lineTotal(i);
  if(v===null || (n+=v)>999999999999) return null;
 }
 return n;
}
function notify(msg){
 const el=$('[role=status]');
 clearTimeout(timer);
 el.textContent=msg; el.hidden=false;
 timer=setTimeout(()=>el.hidden=true,4000);
}
function persist(){
 try {localStorage.setItem('proforma',serialize(db));return true}
 catch {notify(t('Sin espacio. No se guardaron los cambios.','Storage full. Changes were not saved.'));return false}
}
function btn(action,label,cls='',symbol=''){
 return `<button type="button" class="${cls}" data-action="${action}">${symbol?icon(symbol):''}${label}</button>`;
}
function field(key,label,val='',type='text',limit=90,placeholder=''){
 const attrs=`data-key="${key}" maxlength="${limit}" placeholder="${escapeHtml(placeholder)}"`;
 const control=type==='area'?`<textarea ${attrs}>${escapeHtml(val)}</textarea>`:
 `<input ${attrs} type="${type==='decimal'?'text" inputmode="decimal':type}" value="${escapeHtml(val)}">`;
 return `<label>${label}${control}</label>`;
}
const tabs=()=>({doc:t('Oferta','Quote'),clock:t('Historial','History'),users:t('Clientes','Clients'),user:t('Mi perfil','My profile')});
function render(){
 document.documentElement.lang=t('es','en');
 $('header').innerHTML=`<div class="brand">${icon('doc')}Proforma</div>`+btn('lang',t('English','Español'),'','globe');
 $('nav').innerHTML=Object.entries(tabs()).map(([k,v])=>btn(k,v,page===k?'active':'',k)).join('');
 $('main').innerHTML=page==='doc'?editor():page==='user'||page==='contact'?contactForm():list();
}
function navigate(next){
 page=next;
 if(page==='user') editing={...db.profile};
 render();window.scrollTo(0,0);
}
function editor(){
 return `<div class="split"><h1>${t('Presupuesto','Price quote')}</h1>${btn('new',t('Nuevo','New'),'','plus')}</div>
 <div class="summary"><small>${t('Base imponible','Net total')}</small><strong id="sum">${money(total())}</strong>
 <div class="split"><small>${t('IVA no incluido','VAT excluded')}</small><small>${t('Solo oferta · No es factura','Quote only · Not an invoice')}</small></div></div>
 <section><h2>${t('Datos de la oferta','Quote details')}</h2>
 <div class="row date">${field('number',t('Nº de oferta','Quote no.'),q.number,'text',18)}${field('date',t('Fecha','Date'),q.date,'date')}</div>
 <div class="row"><label>${t('Cliente','Client')}<select data-key="client"><option value="">${t('Selecciona un cliente','Select a client')}</option>
 ${db.clients.map(c=>`<option value="${c.id}" ${q.client===c.id?'selected':''}>${escapeHtml(c.name)} · ${escapeHtml(c.code)}</option>`).join('')}</select></label>
 <button class="square" data-action="addClient" aria-label="${t('Añadir cliente','Add client')}">${icon('plus')}</button></div>
 ${field('title',t('Proyecto o dirección de obra','Project or work address'),q.title,'text',150,t('Opcional','Optional'))}
 </section>
 <section><h2>${t('Productos y servicios','Products and services')}</h2>
 ${q.items.map((i,n)=>`<article>
 ${field(n+'.desc',t('Descripción','Description')+' · '+(n+1),i.desc,'area',10000,t('Producto, trabajo o materiales…','Product, work or materials…'))}
 <div class="row">${field(n+'.qty',t('Unidades','Quantity'),i.qty,'decimal',10)}${field(n+'.price',t('Precio unitario (€)','Unit price (€)'),i.price,'decimal',10,t('0,00','0.00'))}</div>
 <div class="split">${q.items.length>1?btn('remove:'+n,t('Quitar','Remove'),'danger'):'<small>Total</small>'}<b id="line${n}">${money(lineTotal(i))}</b></div></article>`).join('')}
 ${btn('add',t('Añadir línea','Add line'),'soft','plus')}</section>
 <section>${field('days',t('Validez en días','Valid for (days)'),q.days,'decimal',3)}
 <p>${terms()}</p>
 <div class="split"><h2>${t('Base imponible','Net total')}</h2><b id="net">${money(total())}</b></div>
 ${!db.profile.name?btn('user',t('Completar mi perfil','Complete my profile'),'soft','user'):''}
 ${pdfButton('export')}
 ${btn('archive',t('Guardar en historial','Save to history'),'soft')}
 </section>`;
}
function checkForUpdates(manual){
 if(window.Android?.checkUpdates && (manual || db.autoUpdates!==false)){
  Android.checkUpdates(manual,db.es);
 }
}
function updateSettings(){
 if(!window.Android?.appVersion)return '';
 return `<section class="updates"><div class="split">
 <h2>${t('Actualizaciones','Updates')}</h2><small>Proforma ${escapeHtml(Android.appVersion())}</small></div>
 <label class="auto"><input type="checkbox" id="automatic" ${db.autoUpdates!==false?'checked':''}>
 ${t('Buscar al abrir la aplicación','Check when opening the app')}</label>
 <p>${t('Consulta GitHub al abrir la aplicación, cada 6 horas si hay conexión. Tú decides si descargas e instalas la actualización.',
 'Checks GitHub on launch, up to once every 6 hours when online. You choose whether to download and install.')}</p>
 ${btn('updateNow',t('Buscar actualizaciones','Check for updates'),'soft')}</section>`;
}
function contactForm(){
 const c=editing, own=page==='user';
 return `<h1>${own?tabs().user:t('Ficha del cliente','Client details')}</h1><section>
 ${own?`${c.logo?`<img src="${c.logo}" alt="Logo">${btn('clearLogo',t('Quitar logo','Remove logo'),'danger')}`:''}
 <label class="file">${t('Elegir logotipo','Choose logo')}<input type="file" accept="image/*"></label>`:
 field('code',t('Código de cliente','Client code'),c.code,'text',16)}
 ${!own&&window.Android?`
 <h2>${t('Importar de contactos','Import from contacts')}</h2>
 ${btn('pickContact',t('Nombre y teléfono','Name and phone'),'soft','users')}
 <p>${t('Si hay varios números, elige el que quieras guardar.','If there are several numbers, choose the one to save.')}</p>
 ${btn('pickName',t('Solo el nombre','Name only'))}`:''}
 ${field('name',t('Nombre o empresa *','Name or company *'),c.name,'text',65)}
 ${field('tax',t('NIF / CIF','Tax ID'),c.tax,'text',30)}
 ${field('address',t('Dirección, código postal y ciudad','Address, postcode and city'),c.address,'area',140)}
 ${field('phone',t('Teléfono','Phone'),c.phone,'tel',30)}
 ${field('email',t('Correo electrónico','Email'),c.email,'email',70)}
 ${btn('save',t('Guardar','Save'),'primary')}
 ${btn('cancel',t('Cancelar','Cancel'),'soft')}
 ${!own&&c.id?btn('delete',t('Eliminar cliente','Delete client'),'danger'):''}
 <p>${t('Los datos se guardan en este dispositivo.','Data is stored on this device.')}</p></section>${own?updateSettings():''}`;
}
function list(){
 const clients=page==='users',arr=clients?db.clients:db.history;
 return `<h1>${tabs()[page]}</h1><section>
 ${clients?btn('addClient',t('Añadir cliente','Add client'),'primary','plus'):''}
 ${arr.map((c,i)=>btn((clients?'edit:':'open:')+i,`<span>${escapeHtml(clients?c.name:c.number+' · '+c.customer.name)}<small>${escapeHtml(clients?[c.code,c.phone].filter(Boolean).join(' · '):c.date+' · '+money(c.net))}</small></span>`+icon('arrow'),'entry')).join('') || `<p>${clients?t('Aún no hay clientes.','No clients yet.'):t('Aquí aparecerán las ofertas guardadas.','Saved quotes will appear here.')}</p>`}
 </section>`;
}
function snapshot(){
 if(!db.profile.name){navigate('user');notify(t('Completa tu perfil.','Complete your profile.'));return}
 if(!client()){notify(t('Selecciona un cliente.','Select a client.'));return}
 if(!q.number.trim()||!q.date||!/^[1-9]\d{0,2}$/.test(q.days)){
  notify(t('Revisa el número, la fecha y la validez.','Check number, date and validity.'));return
 }
 if(total()===null||q.items.some(i=>!i.desc.trim())){
  notify(t('Revisa cada descripción, cantidad y precio. Usa hasta dos decimales sin separador de miles.','Check descriptions, quantities and prices. Use up to two decimals without thousands separators.'));return
 }
 const record={...q,items:q.items.map(i=>({...i})),customer:client(),net:total(),issuer:db.profile};
 const previous=db.history;
 const old=previous.find(h=>h.id===record.id);
 if(old && JSON.stringify(old)!==JSON.stringify(record)){
  record.id=q.id=Date.now();
 }
 db.history=[record,...previous.filter(h=>h.id!==record.id)];
 if(!persist()){db.history=previous;return}
 return record;
}
let preview=null;
function onContact(name,number){
 if(page!=='contact')return;
 editing.name=Array.from(name.trim()).slice(0,65).join('');
 $('[data-key="name"]').value=editing.name;
 if(number?.trim()){
  editing.phone=number.trim();
  $('[data-key="phone"]').value=editing.phone;
 }
}
function onNativeError(action){
 const messages={
  contact:t('No se pudo leer el contacto. Introduce los datos manualmente.','Could not read the contact. Enter the details manually.'),
  whatsapp:t('WhatsApp no disponible. Prueba «Compartir».','WhatsApp unavailable. Try Share.'),
  email:t('No se encontró una app de correo. Prueba «Compartir».','No email app found. Try Share.'),
  share:t('No se puede compartir. Guarda el PDF.','Cannot share. Save the PDF instead.'),
  missing:t('Vuelve a generar el PDF.','Generate the PDF again.'),
  save:t('No se pudo guardar el PDF.','Could not save PDF.')
 };
 notify(messages[action]||messages.missing);
}
function showPage(){
 const area=$('#paper');
 area.scrollTo(0,0);
 const index=preview.index;
 $('#position').textContent=(index+1)+' / '+preview.pages;
 $('[data-action="prev"]').disabled=index===0;
 $('[data-action="next"]').disabled=index+1===preview.pages;
 const img=new Image();
 img.alt=t('Página ','Page ')+(index+1);
 img.onerror=()=>{img.alt=t('No se puede mostrar esta página. Puedes guardar el PDF.','Cannot display this page. You can still save the PDF.')};
 img.src='/preview/'+preview.id+'/'+index;
 area.replaceChildren(img);
}
function openPreview(record,doc,filename){
 clearTimeout(timer);
 $('[role=status]').hidden=true;
 const id=Android.prepare(doc.output('datauristring').split(',')[1]);
 if(!id){onNativeError('missing');return}
 preview={id,filename,pages:doc.getNumberOfPages(),index:0,email:(record.customer.email||'').trim()};
 const dialog=$('#preview');
 dialog.innerHTML=`
 <div class="split">
  ${btn('closePreview',t('‹ Volver','‹ Back'))}
  <h2 id="pdfTitle">${t('Vista previa','PDF preview')}</h2>
  ${btn('zoom',t('Ampliar','Zoom'))}
 </div>
 <div id="paper"></div>
 <div class="pager">
  ${btn('prev',t('Anterior','Previous'))}<b id="position" aria-live="polite"></b>${btn('next',t('Siguiente','Next'))}
 </div>
 <div class="row">${btn('saveFile',t('Guardar PDF','Save PDF'),'primary','download')}${btn('share',t('Compartir','Share'),'primary')}</div>
 <div class="row">${btn('whatsapp','WhatsApp','soft')}${btn('email',t('Correo electrónico','Email'),'soft')}</div>`;
 document.body.classList.add('viewing');
 for(const el of document.querySelectorAll('header,main,nav'))el.inert=true;
 dialog.hidden=false;
 showPage();
 $('[data-action="closePreview"]').focus();
}
function closePreview(){
 preview=null;
 $('#preview').hidden=true;
 $('#preview').replaceChildren();
 document.body.classList.remove('viewing');
 for(const el of document.querySelectorAll('header,main,nav'))el.inert=false;
}
function previewAction(action){
 if(action==='closePreview'){closePreview();return}
 if(action==='prev'||action==='next'){
  preview.index=Math.max(0,Math.min(preview.pages-1,preview.index+(action==='next'?1:-1)));
  showPage();
 }else if(action==='zoom'){
  const zoomed=$('#paper').classList.toggle('zoomed');
  $('[data-action="zoom"]').textContent=zoomed?t('Ajustar','Fit'):t('Ampliar','Zoom');
 }else if(['saveFile','whatsapp','email','share'].includes(action)){
  Android.deliver(preview.id,preview.filename,action==='saveFile'?'save':action,
    action==='email'?preview.email:'',t('Compartir PDF','Share PDF'));
 }
}
function pdfButton(action){
 return window.Android?btn(action,t('Ver y compartir PDF','View and share PDF'),'primary','doc'):
  btn(action,t('Guardar PDF','Save PDF'),'primary','download');
}
function onExport(ok){notify(ok?t('PDF guardado','PDF saved'):t('Error al guardar el PDF','Could not save PDF'))}
function download(record){
 if(!record)return;
 try{
  const doc=makePdf(record), filename=t('Oferta-','Quote-')+record.number.replace(/[^\w-]/g,'_')+'.pdf';
  if(window.Android) openPreview(record,doc,filename);
  else doc.save(filename);
 }catch(e){console.error(e);onExport(false)}
}
function goBack(){
 if(preview){closePreview();return true}
 if(page==='doc')return false;
 navigate(page==='contact'?origin:'doc');return true;
}
document.addEventListener('input',e=>{
 const k=e.target.dataset.key;
 if(!k)return;
 const v=e.target.value;
 if(page==='user'||page==='contact'){editing[k]=v;return}
 if(k.includes('.')){
  const [index,key]=k.split('.');
  q.items[index][key]=v;
  $('#line'+index).textContent=money(lineTotal(q.items[index]));
  $('#net').textContent=$('#sum').textContent=money(total());
 }else q[k]=v;
 persist();
});
document.addEventListener('change',async e=>{
 if(e.target.id==='automatic'){
  db.autoUpdates=e.target.checked;
  persist();
  return;
 }
 if(e.target.type!=='file'||!e.target.files[0])return;
 const target=editing;
 try{
  const bitmap=await createImageBitmap(e.target.files[0]);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const scale=Math.min(1,800/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  const w=canvas.width,h=canvas.height;
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);bitmap.close();
  // Crop solid black letterboxing on portrait screenshots with a white logo area.
  const pixels=ctx.getImageData(0,0,w,h).data;
  function black(y){
   for(let x=0;x<w;x+=3){
    const p=(y*w+x)*4;
    if(pixels[p]+pixels[p+1]+pixels[p+2]>60)return false;
   }
   return true;
  }
  let top=0,bottom=h;
  while(top<h&&black(top))top++;
  while(bottom>top&&black(bottom-1))bottom--;
  if(top>h*.05&&bottom<h*.95&&bottom>top){
   const crop=ctx.getImageData(0,top,w,bottom-top);
   canvas.height=bottom-top;ctx.putImageData(crop,0,0);
  }
  target.logo=canvas.toDataURL('image/jpeg',.88);
  if(editing===target)render();
 }catch{notify(t('Imagen no válida','Invalid image'))}
});
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(!button)return;
 const [action,index]=button.dataset.action.split(':');
 if(preview){previewAction(action);return}
 if(action in tabs()){if(page!==action||action==='clock')navigate(action);return}
 const history=db.history[index];
 switch(action){
 case 'updateNow':checkForUpdates(true);break;
 case 'lang':db.es=!db.es;persist();render();break;
 case 'addClient':case 'edit':
  origin=page;
  editing=action==='edit'?{...db.clients[index]}:{code:String(Date.now()).slice(-6)};
  navigate('contact');break;
 case 'pickContact':Android.pickContact(true);break;
 case 'pickName':Android.pickContact(false);break;
 case 'cancel':goBack();break;
 case 'clearLogo':delete editing.logo;render();break;
 case 'save':
  if(!editing.name?.trim()){notify(t('Introduce el nombre.','Enter a name.'));return}
  if(page==='user')db.profile=editing;
  else{
   editing.id ||= String(Date.now());
   db.clients=[editing,...db.clients.filter(c=>c.id!==editing.id)];
   if(origin==='doc')q.client=editing.id;
  }
  if(persist()){goBack();notify(t('Datos guardados','Details saved'))}
  break;
 case 'delete':
  if(confirm(t('¿Eliminar este cliente? Las ofertas guardadas conservan sus datos.','Delete this client? Saved quotes retain their details.'))){
   db.clients=db.clients.filter(c=>c.id!==editing.id);
   if(q.client===editing.id)q.client='';
   persist();goBack();
  }break;
 case 'add':
  q.items.push(item());persist();render();$('article:last-of-type textarea').focus();break;
 case 'remove':q.items.splice(index,1);persist();render();break;
 case 'archive':
  if(snapshot())navigate('clock');break;
 case 'export':download(snapshot());break;
 case 'new':case 'copy':
  if(!confirm(t('¿Reemplazar el borrador actual? Guarda antes los cambios que quieras conservar.','Replace the current draft? Save any changes you want to keep first.')))return;
  q=db.draft=fresh(++db.seq);
  if(history){
   q.title=history.title;q.days=history.days;q.client=history.client;
   q.items=history.items.map(i=>({...i}));
  }
  persist();navigate('doc');break;
 case 'open':
  $('main').innerHTML=`<h1>${escapeHtml(history.number)}</h1><section><h2>${escapeHtml(history.customer.name)}</h2>
  <p>${history.date} · ${money(history.net)}</p>
  ${history.items.map(i=>`<article>${escapeHtml(i.desc)}<p>${escapeHtml(i.qty)} × ${money(hundredths(i.price))} = ${money(lineTotal(i))}</p></article>`).join('')}
  ${pdfButton('pdf:'+index)}
  ${btn('copy:'+index,t('Copiar a nueva oferta','Copy to new quote'),'soft')}
  ${btn('forget:'+index,t('Eliminar del historial','Delete from history'),'danger')}
  ${btn('return',tabs().clock,'soft')}</section>`;
  window.scrollTo(0,0);break;
 case 'return':navigate('clock');break;
 case 'pdf':download(history);break;
 case 'forget':
  if(confirm(t('¿Eliminar esta oferta del historial?','Remove this quote from history?'))){
   db.history.splice(index,1);persist();render();
  }break;
 }
});
render();
checkForUpdates(false);
