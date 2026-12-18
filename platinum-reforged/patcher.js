(() => {
'use strict';
const input=document.getElementById('rom'),drop=document.querySelector('.drop'),button=document.getElementById('patchBtn');
if(!input||!drop||!button)return;
const $=id=>document.getElementById(id);
const DB_NAME='rom-patcher-test-db',STORE='roms',ROM_KEY='platinum-reforged';
let db=null;
const languageInputs=[...document.querySelectorAll('input[name="outputLanguage"]')];
function chosenLanguage(){return languageInputs.find(x=>x.checked)?.value||'ita';}
function updateButtonLabel(){if(!completed)button.textContent=chosenLanguage()==='eng'?'Applica versione inglese':'Applica traduzione italiana';}
languageInputs.forEach(x=>x.addEventListener('change',()=>{completed=false;if(resultUrl){URL.revokeObjectURL(resultUrl);resultUrl=null;}updateButtonLabel();button.disabled=!selected;status(chosenLanguage()==='eng'?'Verrà creata la versione inglese.':'Verrà creata la versione italiana.');}));
function openRomDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function readSavedRom(){return new Promise((resolve,reject)=>{const req=db.transaction(STORE).objectStore(STORE).get(ROM_KEY);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});}
function writeSavedRom(value){return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(value,ROM_KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
function deleteSavedRom(){return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(ROM_KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
function setRomStatus(message,kind=''){const el=$('romStatus');el.textContent=message;el.className='status'+(kind?' '+kind:'');}
function updateMemoryUI(){const tag=$('savedTag'),save=$('saveRomBtn'),remove=$('removeRomBtn');if(!tag)return;tag.textContent=selected&&selected._fromStorage?'ROM verificata':'Nessuna ROM';if(!selected)setRomStatus('La ROM rimane sul dispositivo: non viene caricata su GitHub.');save.disabled=!selected||!db||!!selected._fromStorage||selected.size>512*1024*1024;remove.disabled=!selected||!db;}
const workerUrl=new URL('./patch-worker.js?v=20261216-originalromonly',document.currentScript.src);let selected=null,resultUrl=null,worker=null,running=false,completed=false;
const stages=[
 {name:'Platinum Reforged ENG',path:'PATCH/INGLESE/platino_reforged_7.3eng.xdelta',format:'xdelta',sourceCrc:'',size:40354473,sourceName:'ROM originale Pokémon Platino compatibile'},
 {name:'Platinum Reforged ITA',path:'PATCH/ITALIANO/PlatinumReforgedITA.bps',format:'bps',size:24840106,sourceName:'Pokémon Platinum Reforged 7.3 già patchato'}
];
const status=(m,t='')=>{$('status').textContent=m;$('status').className='status'+(t?' '+t:'');};

async function unwrapRomFile(file){
 if(!/\.zip$/i.test(file.name))return file;
 const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
 const min=Math.max(0,bytes.length-65557);let eocd=-1;
 for(let p=bytes.length-22;p>=min;p--){if(view.getUint32(p,true)===0x06054b50){eocd=p;break;}}
 if(eocd<0)throw Error('Archivio ZIP non valido o danneggiato.');
 const count=view.getUint16(eocd+10,true),centralOffset=view.getUint32(eocd+16,true);
 let p=centralOffset,entries=[];
 for(let i=0;i<count;i++){
  if(p+46>bytes.length||view.getUint32(p,true)!==0x02014b50)throw Error('Indice ZIP non valido.');
  const flags=view.getUint16(p+8,true),method=view.getUint16(p+10,true),compressed=view.getUint32(p+20,true),uncompressed=view.getUint32(p+24,true);
  const nameLen=view.getUint16(p+28,true),extraLen=view.getUint16(p+30,true),commentLen=view.getUint16(p+32,true),localOffset=view.getUint32(p+42,true);
  const name=new TextDecoder().decode(bytes.slice(p+46,p+46+nameLen));
  if(/\.nds$/i.test(name)&&!name.endsWith('/'))entries.push({name,flags,method,compressed,uncompressed,localOffset});
  p+=46+nameLen+extraLen+commentLen;
 }
 if(!entries.length)throw Error('Nello ZIP non è stato trovato nessun file .nds.');
 if(entries.length>1)throw Error('Lo ZIP contiene più file .nds. Crea un archivio con una sola ROM.');
 const entry=entries[0];
 if(entry.flags&1)throw Error('Lo ZIP è protetto da password: carica un archivio non protetto.');
 if(entry.uncompressed>512*1024*1024)throw Error('La ROM estratta supera il limite di 512 MiB.');
 const o=entry.localOffset;
 if(view.getUint32(o,true)!==0x04034b50)throw Error('File ZIP interno non valido.');
 const start=o+30+view.getUint16(o+26,true)+view.getUint16(o+28,true),end=start+entry.compressed;
 if(end>bytes.length)throw Error('Dati della ROM incompleti nello ZIP.');
 let output;
 if(entry.method===0)output=bytes.slice(start,end);
 else if(entry.method===8){
  if(typeof DecompressionStream==='undefined')throw Error('Questo browser non supporta l’estrazione ZIP. Estrai la ROM manualmente e carica il file .nds.');
  const stream=new Blob([bytes.slice(start,end)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  output=new Uint8Array(await new Response(stream).arrayBuffer());
 }else throw Error('Metodo di compressione ZIP non supportato.');
 if(output.length!==entry.uncompressed)throw Error('Estrazione ZIP incompleta: dimensione della ROM non valida.');
 return new File([output],entry.name.split('/').pop(),{type:'application/octet-stream'});
}

const EXPECTED_ROM_CRC='69d628e8';
let validationToken=0;
const CRC32_TABLE=(()=>{const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);table[n]=c>>>0;}return table;})();
async function calculateFileCrc32(file){
 let crc=0xffffffff;
 const chunkSize=16*1024*1024;
 for(let offset=0;offset<file.size;offset+=chunkSize){
  const bytes=new Uint8Array(await file.slice(offset,Math.min(offset+chunkSize,file.size)).arrayBuffer());
  for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^CRC32_TABLE[(crc^bytes[i])&255];
  await new Promise(resolve=>setTimeout(resolve,0));
 }
 return ((crc^0xffffffff)>>>0).toString(16).padStart(8,'0');
}
const progress=(m,p)=>{$('progressText').textContent=m;$('progressPercent').textContent=p+'%';$('progressBar').style.width=p+'%';};
async function choose(f){
 if(running)return;
 const token=++validationToken;
 selected=null;completed=false;button.disabled=true;updateMemoryUI();
 $('selected').textContent=f?f.name+' · '+(f.size/1048576).toFixed(1)+' MiB':'';
 $('progressWrap').style.display='none';
 if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=null;
 updateButtonLabel();
 if(!f){setRomStatus('In attesa della ROM originale compatibile.');status('Carica una ROM originale per iniziare.');return;}
 try{f=await unwrapRomFile(f);if(token!==validationToken)return;}catch(error){input.value='';$('selected').textContent='';selected=null;updateMemoryUI();setRomStatus(error.message,'bad');status(error.message,'error');return;}
 $('selected').textContent=f.name+' · '+(f.size/1048576).toFixed(1)+' MiB';
 if(f.size>512*1024*1024){input.value='';$('selected').textContent='';updateMemoryUI();setRomStatus('ROM rifiutata: il file supera il limite di 512 MiB.','bad');status('ROM rifiutata: il file supera il limite di 512 MiB.','error');return;}
 setRomStatus('Controllo della ROM originale… Attendi il completamento del CRC32.');status('Controllo della ROM originale… Attendi il completamento del CRC32.');
 try{
  const actual=await calculateFileCrc32(f);
  if(token!==validationToken)return;
  if(actual!==EXPECTED_ROM_CRC){
   if(f._fromStorage&&db)await deleteSavedRom();
   if(token!==validationToken)return;
   input.value='';$('selected').textContent='';selected=null;updateMemoryUI();
   setRomStatus('ROM rifiutata: CRC32 non corrispondente.\nCRC32 richiesto: '+EXPECTED_ROM_CRC.toUpperCase()+'\nCRC32 della ROM caricata: '+actual.toUpperCase(),'bad');status('ROM rifiutata: file non compatibile.\nCRC32 richiesto: '+EXPECTED_ROM_CRC.toUpperCase()+'\nCRC32 della ROM caricata: '+actual.toUpperCase(),'error');
   return;
  }
  selected=f;updateMemoryUI();updateButtonLabel();button.disabled=false;
  setRomStatus('ROM originale verificata. CRC32: '+actual.toUpperCase(),'good');status('ROM originale verificata correttamente. Puoi procedere.','success');
 }catch(error){if(token!==validationToken)return;input.value='';selected=null;updateMemoryUI();setRomStatus('Errore durante la verifica: '+error.message,'bad');status('Impossibile verificare la ROM: '+error.message,'error');}
}
input.addEventListener('change',()=>choose(input.files[0]));
$('saveRomBtn').addEventListener('click',async()=>{if(!selected||!db)return;try{await writeSavedRom({name:selected.name,blob:selected});selected._fromStorage=true;updateMemoryUI();status('ROM salvata correttamente in questo browser.','success');}catch(e){status('Impossibile salvare la ROM: '+e.message,'error');}});
$('removeRomBtn').addEventListener('click',async()=>{try{await deleteSavedRom();selected=null;input.value='';choose(null);$('selected').textContent='';updateMemoryUI();status('ROM eliminata dalla memoria locale.');}catch(e){status('Impossibile eliminare la ROM: '+e.message,'error');}});
openRomDB().then(async opened=>{db=opened;const saved=await readSavedRom();if(saved&&saved.blob){const restored=new File([saved.blob],saved.name||'ROM.nds',{type:'application/octet-stream'});restored._fromStorage=true;await choose(restored);}else updateMemoryUI();}).catch(e=>{status('Memoria locale non disponibile: '+e.message,'error');});
['dragenter','dragover'].forEach(e=>drop.addEventListener(e,x=>{x.preventDefault();drop.classList.add('drag');}));
['dragleave','drop'].forEach(e=>drop.addEventListener(e,x=>{x.preventDefault();drop.classList.remove('drag');}));
drop.addEventListener('drop',e=>choose(e.dataTransfer.files[0]));
async function getPatch(path,stage,index,total){
 const root=new URL('../',document.baseURI).href,relativePath='platinum-reforged/'+path.split('/').map(encodeURIComponent).join('/');
 const targets=[{url:root+relativePath,label:'GitHub Pages'},{url:'https://raw.githubusercontent.com/Aprilegambe/FariVII_PatcherHub/main/'+relativePath,label:'GitHub Raw'},{url:'https://cdn.jsdelivr.net/gh/Aprilegambe/FariVII_PatcherHub@main/'+relativePath,label:'jsDelivr CDN'}];
 let lastError;
 for(let source=0;source<targets.length;source++){
  const target=targets[source];
  try{
   status('Download '+index+'/'+total+': '+stage.name+' · '+target.label+'…');
   const response=await fetch(target.url,{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);
   let buffer;
   if(!response.body)buffer=await response.arrayBuffer();
   else{
    const reader=response.body.getReader(),chunks=[];let loaded=0,lastPaint=0,lastTime=performance.now(),lastBytes=0;
    while(true){
     const part=await reader.read();if(part.done)break;chunks.push(part.value);loaded+=part.value.length;
     const now=performance.now();
     if(now-lastPaint>250||!lastPaint){
      const speed=((loaded-lastBytes)/1048576/Math.max((now-lastTime)/1000,.001)).toFixed(1),current=(loaded/1048576).toFixed(1),length=Number(response.headers.get('content-length'))||0,totalMb=length?(length/1048576).toFixed(1):'?';
      status('Download '+index+'/'+total+': '+stage.name+' · '+current+' / '+totalMb+' MB · '+speed+' MB/s · '+target.label);
      if(length)progress('Download '+stage.name+'…',Math.min(49,Math.floor(loaded/length*49)));
      lastPaint=now;lastTime=now;lastBytes=loaded;
     }
    }
    const joined=new Uint8Array(loaded);let offset=0;for(const chunk of chunks){joined.set(chunk,offset);offset+=chunk.length;}buffer=joined.buffer;
   }
   if(buffer.byteLength!==stage.size)throw Error('Download incompleto o file non valido: '+stage.name+' · ricevuti '+buffer.byteLength+' byte, attesi '+stage.size+'.');
   return buffer;
  }catch(err){lastError=err;if(source<targets.length-1)status(target.label+' non disponibile ('+err.message+'). Provo il server successivo…');}
 }
 throw Error('Download non riuscito da GitHub Pages, GitHub Raw e jsDelivr: '+(lastError?.message||'errore sconosciuto'));
}

function apply(buffer,patch,stage,index){return new Promise((resolve,reject)=>{worker.onmessage=e=>{const d=e.data;if(d.type==='progress')progress(stage.name+' · '+d.text,Math.min(96,Math.round(index*50+d.percent*.48)));else if(d.type==='done')resolve({buffer:d.buffer});else if(d.type==='error')reject(Error(d.message));};worker.onerror=e=>reject(Error(e.message||'Errore nel motore di patch.'));worker.postMessage({source:buffer,patch,format:stage.format,sourceName:stage.sourceName},[buffer,patch]);});}
button.addEventListener('click',async()=>{if(running||!selected)return;running=true;button.disabled=true;button.textContent='Applicazione in corso…';$('progressWrap').style.display='block';worker=new Worker(workerUrl);
try{let buffer=await selected.arrayBuffer();const selectedStages=chosenLanguage()==='eng'?stages.slice(0,1):stages;for(let i=0;i<selectedStages.length;i++){progress('Download '+selectedStages[i].name+'…',i*50+2);const patch=await getPatch(selectedStages[i].path,selectedStages[i],i+1,selectedStages.length);const result=await apply(buffer,patch,selectedStages[i],i);buffer=result.buffer;}resultUrl=URL.createObjectURL(new Blob([buffer],{type:'application/octet-stream'}));completed=true;const downloadLink=document.createElement('a');downloadLink.href=resultUrl;downloadLink.download='Platinum-Reforged-'+(chosenLanguage()==='eng'?'ENG':'ITA')+'.nds';document.body.append(downloadLink);downloadLink.click();downloadLink.remove();progress('Operazione completata.',100);status('Completato! Il download di Platinum Reforged è stato avviato automaticamente.','success');button.textContent='Download avviato';button.disabled=true;}
catch(e){$('progressWrap').style.display='none';status('ATTENZIONE — '+e.message,'error');button.textContent='Riprova';}
finally{if(worker)worker.terminate();worker=null;running=false;button.disabled=!selected||selected.size>512*1024*1024;if(completed)button.disabled=true;}
});
})();