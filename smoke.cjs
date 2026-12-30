const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try {
 const p=await browser.newPage({viewport:{width:390,height:844},locale:'es-ES'});
 p.on('pageerror',e=>{throw e});
 p.on('console',e=>console.log(e.text().slice(0,200)));
 p.setDefaultTimeout(4000);
 await p.route('http://localhost/**',route=>route.fulfill({path:path.resolve('app/src/main/assets',path.basename(route.request().url()))}));
 await p.goto('http://localhost/index.html');
 const click=a=>p.click('[data-action="'+a+'"]');
 const fill=(k,v)=>p.fill('[data-key="'+k+'"]',v);
 assert.equal(await p.evaluate(()=>lineTotal({qty:'1,5',price:'0.03'})),5);
 for(const price of ['','-1','1,234','1.2.3'])assert.equal(await p.evaluate(price=>lineTotal({qty:'2',price}),price),null);
 await click('user');
 await fill('name','Clima Ejemplo S.L.');
 await fill('address','Calle de Ejemplo, 12 · Madrid');
 await fill('email','oficina@example.com');
 await click('save');
 await click('addClient');
 await fill('code','C-001');
 await fill('name','Cliente de demostración');
 await fill('address','Madrid, España');
 await click('save');
 await fill('title','Instalación de aire acondicionado');
 await fill('0.desc','Planta primera · Instalación de dos equipos\nDesmontaje de las unidades existentes.\nMontaje, conexión eléctrica y puesta en marcha.');
 await fill('0.price','3400,00');
 await click('add');
 await fill('1.desc','Planta baja · Suministro e instalación de equipo 4 × 1\nBomba de calor con cuatro unidades interiores.\nMontaje de líneas frigoríficas y desagües.\nPruebas de funcionamiento.');
 await fill('1.price','8176');
 await p.reload();
 assert.equal(await p.innerText('#sum'),'11.576,00 €');
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),390);
 await p.evaluate(()=>scrollTo(0,0)); await p.screenshot({path:'/tmp/editor.png'});
 async function save(file){
  const download=p.waitForEvent('download');
  await click('export');
  await (await download).saveAs('/tmp/'+file+'.pdf');
 }
 await save('Oferta');
 await fill('0.desc','Instalación de equipos\n'+'Revisión de la conexión eléctrica.\n'.repeat(32));
 await fill('1.desc','Instalación\n'+'Puesta en marcha.\n'.repeat(20));
 await save('Multipage');
 await click('lang');
 assert.equal(await p.innerText('#sum'),'€11,576.00');
 await save('Quote');
 await click('clock');await click('open:0');
 assert.match(await p.innerText('main'),/Cliente de demostración/);
 await click('user');
 const logo=await p.evaluate(()=>{
  const canvas=document.createElement('canvas');
  canvas.width=300;canvas.height=600;
  const g=canvas.getContext('2d');
  g.fillRect(0,0,300,600);g.fillStyle='white';g.fillRect(0,150,300,300);
  g.fillStyle='blue';g.font='36px sans-serif';g.fillText('DEMO',90,300);
  return canvas.toDataURL().split(',')[1];
 });
 await p.setInputFiles('input[type=file]',{name:'logo.png',mimeType:'image/png',buffer:Buffer.from(logo,'base64')});
 await p.waitForSelector('img');
 assert.equal(await p.locator('img').evaluate(i=>i.naturalHeight),300);
 await click('save');await p.reload();
 await save('WithLogo');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.proforma).logos.length),1);
 // Exercise Android UI commands with a simulated bridge. Poppler renders
 // the actual generated PDF for the preview in this Linux-only test.
 const {execFileSync}=require('node:child_process');
 const fs=require('node:fs');
 await p.route('http://localhost/preview/**',async route=>{
  const page=Number(route.request().url().split('/').pop())+1;
  const data=await p.evaluate(()=>window.pdfPayload);
  const png=execFileSync('pdftoppm',['-f',String(page),'-singlefile','-scale-to','1150','-png','-'],
   {input:Buffer.from(data,'base64'),maxBuffer:5000000});
  await route.fulfill({contentType:'image/png',body:png});
 });
 await p.evaluate(()=>{
  window.actions=[];
  window.Android={
   pickContact(withPhone){
    if(window.cancelPick)return;
    const numbers=['+34 600 000 001','+34 600 000 002'];
    onContact('Ana López & <Test>',withPhone?numbers[1]:null);
   },
   prepare(data){window.pdfPayload=data;return 'example-id'},
   deliver(...args){window.actions.push(args)}
  };
  render();
 });
 await click('addClient');
 await fill('email','ana@example.com');
 await fill('phone','123');
 await click('pickName');
 assert.equal(await p.inputValue('[data-key="phone"]'),'123');
 await click('pickContact');
 assert.equal(await p.inputValue('[data-key="phone"]'),'+34 600 000 002');
 assert.equal(await p.inputValue('[data-key="email"]'),'ana@example.com');
 await p.evaluate(()=>{window.cancelPick=true});
 await click('pickContact');
 assert.equal(await p.inputValue('[data-key="phone"]'),'+34 600 000 002');
 assert.equal(await p.inputValue('[data-key="name"]'),'Ana López & <Test>');
 await click('save');
 assert.equal(await p.evaluate(()=>restore().clients[0].phone),'+34 600 000 002');
 await click('export');
 await p.waitForFunction(()=>document.querySelector('#paper img')?.naturalWidth>0);
 assert.equal(await p.innerText('#position'),'1 / 2');
 await p.screenshot({path:'/tmp/pdf-view.png'});
 await click('next');
 await p.waitForFunction(()=>document.querySelector('#paper img')?.naturalWidth>0);
 assert.equal(await p.innerText('#position'),'2 / 2');
 await click('zoom');
 assert(await p.evaluate(()=>document.querySelector('#paper').scrollWidth>innerWidth));
 await click('zoom');
 for(const action of ['saveFile','whatsapp','email','share'])await click(action);
 const actions=await p.evaluate(()=>window.actions);
 assert.deepEqual(actions.map(a=>a[2]),['save','whatsapp','email','share']);
 assert.deepEqual(actions.map(a=>a[3]),['','','ana@example.com','']);
 assert(actions.every(a=>a[0]==='example-id' && a[1].endsWith('.pdf')));
 await click('closePreview');await click('lang');
 await click('clock');await click('open:0');await click('pdf:0');
 assert.equal(await p.innerText('#pdfTitle'),'Vista previa');
 assert(await p.evaluate(()=>goBack()));
 assert(await p.isHidden('#preview'));
 await p.evaluate(()=>{
  window.checks=[];
  Android.appVersion=()=>'1.3';
  Android.checkUpdates=(manual,es)=>window.checks.push([manual,es]);
  checkForUpdates(false);
 });
 await click('user');
 assert.match(await p.innerText('.updates'),/Proforma 1.3/);
 await p.uncheck('#automatic');
 assert.equal(await p.evaluate(()=>restore().autoUpdates),false);
 await p.evaluate(()=>checkForUpdates(false));
 await click('updateNow');
 await click('lang');
 assert.equal(await p.isChecked('#automatic'),false);
 await p.check('#automatic');
 await p.evaluate(()=>checkForUpdates(false));
 assert.deepEqual(await p.evaluate(()=>window.checks),[[false,true],[true,true],[false,false]]);
 console.log('OK');
 }finally{await browser.close()}
})();
