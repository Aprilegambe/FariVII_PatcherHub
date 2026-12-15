(() => {
'use strict';
const input=document.getElementById('rom'),drop=document.querySelector('.drop'),button=document.getElementById('patchBtn');
if(!input||!drop||!button)return;
const $=id=>document.getElementById(id);const workerUrl=new URL('./patch-worker.js?v=20261215-pipeline1',document.currentScript.src);let selected=null,resultUrl=null,worker=null,running=false,completed=false;
const stages=[
 {name:'Heartfelt Gold ENG',path:'PATCH/INGLESE/Heartfelt-Gold-v1.0.15-Patch-Zoomed-In.xdelta',format:'xdelta',sourceCrc:'',sourceName:'ROM originale compatibile'},
 {name:'Heartfelt Gold ITA',path:'PATCH/ITALIANO/HFG_1.0.15_ITA.xdelta',format:'xdelta',sourceCrc:'484e134e',sourceName:'Heartfelt Gold 1.0.15 già patchato'}
];
const status=(m,t='')=>{$('status').textContent=m;$('status').className='status'+(t?' '+t:'');};
const progress=(m,p)=>{$('progressText').textContent=m;$('progressPercent').textContent=p+'%';$('progressBar').style.width=p+'%';};
function choose(f){if(running)return;selected=f||null;completed=false;$('selected').textContent=selected?selected.name+' · '+(selected.size/1048576).toFixed(1)+' MiB':'';button.textContent='Applica traduzione italiana';button.disabled=!selected||selected.size>512*1024*1024;$('progressWrap').style.display='none';status(selected&&selected.size>512*1024*1024?'Il file supera il limite di 512 MiB.':'Seleziona la ROM originale compatibile di Pokémon HeartGold (USA).');if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=null;}
input.addEventListener('change',()=>choose(input.files[0]));
['dragenter','dragover'].forEach(e=>drop.addEventListener(e,x=>{x.preventDefault();drop.classList.add('drag');}));
['dragleave','drop'].forEach(e=>drop.addEventListener(e,x=>{x.preventDefault();drop.classList.remove('drag');}));
drop.addEventListener('drop',e=>choose(e.dataTransfer.files[0]));
async function getPatch(path){const url=new URL(path,document.baseURI);const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Download patch non riuscito ('+r.status+'): '+path);const b=await r.arrayBuffer();if(b.byteLength<1000)throw Error('File patch incompleto: '+path);return b;}
function apply(buffer,patch,stage,index){return new Promise((resolve,reject)=>{worker.onmessage=e=>{const d=e.data;if(d.type==='progress')progress(stage.name+' · '+d.text,Math.min(96,Math.round((index*50)+(d.percent*.48))));else if(d.type==='done')resolve(d.buffer);else if(d.type==='error')reject(Error(d.message));};worker.onerror=e=>reject(Error(e.message||'Errore nel motore di patch.'));worker.postMessage({source:buffer,patch,format:stage.format,sourceCrc32:stage.sourceCrc,sourceName:stage.sourceName},[buffer,patch]);});}
button.addEventListener('click',async()=>{if(running)return;if(completed&&resultUrl){const a=document.createElement('a');a.href=resultUrl;a.download='Heartfelt-Gold-1.0.15-ITA.nds';document.body.append(a);a.click();a.remove();return;}if(!selected)return;running=true;button.disabled=true;button.textContent='Applicazione in corso…';$('progressWrap').style.display='block';worker=new Worker(workerUrl);
try{let buffer=await selected.arrayBuffer();for(let i=0;i<stages.length;i++){progress('Download '+stages[i].name+'…',i*50+2);const patch=await getPatch(stages[i].path);buffer=await apply(buffer,patch,stages[i],i);}resultUrl=URL.createObjectURL(new Blob([buffer],{type:'application/octet-stream'}));completed=true;button.textContent='Scarica Heartfelt Gold ITA (.nds)';progress('Traduzione completata.',100);status('Completato! Premi il pulsante per scaricare Heartfelt Gold in italiano.','success');}
catch(e){$('progressWrap').style.display='none';status('ATTENZIONE — '+e.message,'error');button.textContent='Riprova';}
finally{if(worker)worker.terminate();worker=null;running=false;button.disabled=!selected||selected.size>512*1024*1024; if(completed)button.disabled=false;}
});
})();