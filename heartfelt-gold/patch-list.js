(() => {
'use strict';
const button=document.getElementById('patchBtn');if(!button)return;
const folder=button.dataset.patchFolder||'TraduzioneITA',status=document.getElementById('patchListStatus'),manual=document.querySelector('.manual-patch a[download]');
const version=name=>{const m=name.match(/(?:v|_)(\d+(?:\.\d+){1,2})/i);return m?m[1]:null;};
const compare=(a,b)=>{const av=(version(a)||'0').split('.').map(Number),bv=(version(b)||'0').split('.').map(Number);for(let i=0;i<Math.max(av.length,bv.length);i++){const d=(bv[i]||0)-(av[i]||0);if(d)return d;}return b.localeCompare(a,'it',{numeric:true});};
async function api(){const url='https://api.github.com/repos/Aprilegambe/PokemonHeartfeltGoldITA/contents/'+folder.split('/').map(encodeURIComponent).join('/')+'?ref=main';const r=await fetch(url,{headers:{Accept:'application/vnd.github+json'},cache:'no-store'});if(!r.ok)throw new Error('GitHub API HTTP '+r.status);const data=await r.json();return data.filter(x=>x.type==='file'&&/\.xdelta3?$/i.test(x.name)).map(x=>({name:x.name,url:x.download_url}));}
async function cdn(){const url='https://data.jsdelivr.com/v1/package/gh/Aprilegambe/PokemonHeartfeltGoldITA@main/flat';const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error('Indice CDN HTTP '+r.status);const data=await r.json(),prefix='/'+folder+'/';return(data.files||[]).filter(x=>x.type==='file'&&x.name.startsWith(prefix)&&!x.name.slice(prefix.length).includes('/')&&/\.xdelta3?$/i.test(x.name)).map(x=>{const name=x.name.slice(prefix.length);return{name,url:'https://raw.githubusercontent.com/Aprilegambe/PokemonHeartfeltGoldITA/main/'+folder+'/'+encodeURIComponent(name)};});}
(async()=>{try{let patches;try{patches=await api();}catch(e){patches=await cdn();}patches.sort((a,b)=>compare(a.name,b.name));if(!patches.length)throw new Error('Nessuna patch .xdelta presente nella cartella '+folder+'.');
const chosen=patches[0];button.dataset.patch=chosen.name;button.dataset.patchUrl=chosen.url;button.dataset.patchReady='true';button.disabled=!document.getElementById('rom')?.files?.[0];
if(manual){manual.href=chosen.url;manual.textContent='Scarica patch XDELTA';manual.removeAttribute('aria-disabled');}
if(status)status.textContent='Patch pronta · '+(version(chosen.name)?'Versione '+version(chosen.name):chosen.name);
}catch(e){button.dataset.patchReady='false';button.disabled=true;if(status)status.textContent='Patcher in attesa della patch: '+(e instanceof Error?e.message:'file non trovato.');if(manual){manual.removeAttribute('href');manual.textContent='Patch non ancora disponibile';manual.setAttribute('aria-disabled','true');}}})();
})();
