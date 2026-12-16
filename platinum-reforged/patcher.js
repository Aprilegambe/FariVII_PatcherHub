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
function updateMemoryUI(){const tag=$('savedTag'),save=$('saveRomBtn'),remove=$('removeRomBtn');if(!tag)return;tag.textContent=selected&&selected._fromStorage?'ROM salvata su questo dispositivo':'ROM non salvata';$('romStatus').textContent=selected?(selected._fromStorage?'ROM recuperata dalla memoria locale.':'File selezionato: premi “Salva ROM” per conservarlo.'):'La ROM resta sul dispositivo e non viene caricata su un server.';save.disabled=!selected||!db||!!selected._fromStorage||selected.size>512*1024*1024;remove.disabled=!db;}
const workerUrl=new URL('./patch-worker.js?v=20261216-crc1',document.currentScript.src);let selected=null,resultUrl=null,worker=null,running=false,completed=false;
const stages=[
 {name:'Platinum Reforged ENG',path:'PATCH/INGLESE/platino_reforged_7.3eng.xdelta',format:'xdelta',sourceCrc:'',sourceName:'ROM originale Pokémon Platino compatibile'},
 {name:'Platinum Reforged ITA',path:'PATCH/ITALIANO/PlatinumReforgedITA.bps',format:'bps',sourceCrc:'d2531c10',sourceName:'Pokémon Platinum Reforged 7.3 già patchato'}
];
const status=(m,t='')=>{$('status').textContent=m;$('status').className='status'+(t?' '+t:'');};
const progress=(m,p)=>{$('progressText').textContent=m;$('progressPercent').textContent=p+'%';$('progressBar').style.width=p+'%';};
function choose(f){if(running)return;selected=f||null;completed=false;updateMemoryUI();$('selected').textContent=selected?selected.name+' · '+(selected.size/1048576).toFixed(1)+' MiB':'';updateButtonLabel();button.disabled=!selected||selected.size>512*1024*1024;$('progressWrap').style.display='none';status(selected&&selected.size>512*1024*1024?'Il file supera il limite di 512 MiB.':'Seleziona la ROM originale compatibile di Pokémon Platino.');if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=null;}
input.addEventListener('change',()=>choose(input.files[0]));
$('saveRomBtn').addEventListener('click',async()=>{if(!selected||!db)return;try{await writeSavedRom({name:selected.name,blob:selected});selected._fromStorage=true;updateMemoryUI();status('ROM salvata correttamente in questo browser.','success');}catch(e){status('Impossibile salvare la ROM: '+e.message,'error');}});
$('removeRomBtn').addEventListener('click',async()=>{try{await deleteSavedRom();selected=null;input.value='';choose(null);$('selected').textContent='';updateMemoryUI();status('ROM eliminata dalla memoria locale.');}catch(e){status('Impossibile eliminare la ROM: '+e.message,'error');}});
openRomDB().then(async opened=>{db=opened;const saved=await readSavedRom();if(saved&&saved.blob){const restored=new File([saved.blob],saved.name||'ROM.nds',{type:'application/octet-stream'});restored._fromStorage=true;choose(restored);$('selected').textContent=restored.name+' · '+(restored.size/1048576).toFixed(1)+' MiB';updateMemoryUI();status('ROM recuperata dalla memoria locale. Puoi applicare la patch senza ricaricarla.','success');}else updateMemoryUI();}).catch(e=>{status('Memoria locale non disponibile: '+e.message,'error');});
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
   if(buffer.byteLength<1000)throw Error('File patch incompleto: ricevuti '+buffer.byteLength+' byte.');
   return buffer;
  }catch(err){lastError=err;if(source<targets.length-1)status(target.label+' non disponibile ('+err.message+'). Provo il server successivo…');}
 }
 throw Error('Download non riuscito da GitHub Pages, GitHub Raw e jsDelivr: '+(lastError?.message||'errore sconosciuto'));
}

function apply(buffer,patch,stage,index){return new Promise((resolve,reject)=>{worker.onmessage=e=>{const d=e.data;if(d.type==='progress')progress(stage.name+' · '+d.text,Math.min(96,Math.round(index*50+d.percent*.48)));else if(d.type==='done')resolve({buffer:d.buffer,crc32:d.crc32});else if(d.type==='error')reject(Error(d.message));};worker.onerror=e=>reject(Error(e.message||'Errore nel motore di patch.'));worker.postMessage({source:buffer,patch,format:stage.format,sourceCrc32:stage.sourceCrc,sourceName:stage.sourceName},[buffer,patch]);});}
button.addEventListener('click',async()=>{if(running||!selected)return;running=true;button.disabled=true;button.textContent='Applicazione in corso…';$('progressWrap').style.display='block';worker=new Worker(workerUrl);
try{let buffer=await selected.arrayBuffer();const selectedStages=chosenLanguage()==='eng'?stages.slice(0,1):stages;const crcResults=[];for(let i=0;i<selectedStages.length;i++){progress('Download '+selectedStages[i].name+'…',i*50+2);const patch=await getPatch(selectedStages[i].path,selectedStages[i],i+1,selectedStages.length);const result=await apply(buffer,patch,selectedStages[i],i);buffer=result.buffer;crcResults.push(selectedStages[i].name+' · CRC32: '+result.crc32);}resultUrl=URL.createObjectURL(new Blob([buffer],{type:'application/octet-stream'}));completed=true;const downloadLink=document.createElement('a');downloadLink.href=resultUrl;downloadLink.download='Platinum-Reforged-'+(chosenLanguage()==='eng'?'ENG':'ITA')+'.nds';document.body.append(downloadLink);downloadLink.click();downloadLink.remove();progress('Operazione completata.',100);status('Completato! Il download di Platinum Reforged è stato avviato automaticamente.'+'\n\n'+crcResults.join('\n'),'success');button.textContent='Download avviato';button.disabled=true;}
catch(e){$('progressWrap').style.display='none';status('ATTENZIONE — '+e.message,'error');button.textContent='Riprova';}
finally{if(worker)worker.terminate();worker=null;running=false;button.disabled=!selected||selected.size>512*1024*1024;if(completed)button.disabled=true;}
});
})();