(() => {
  'use strict';
  const input = document.getElementById('rom');
  const drop = document.querySelector('.drop');
  const button = document.getElementById('patchBtn');
  if (!input || !drop || !button) return;
  const maxSize = 512 * 1024 * 1024;
  const $ = id => document.getElementById(id);
  let selected = null, resultUrl = null, worker = null, running = false, completed = false;
  const applyLabel = button.textContent.trim();
  const status = (message, success = false, error = false) => {
    const el = $('status');
    el.textContent = message;
    el.className = 'status' + (success ? ' success' : error ? ' error' : '');
  };
  const progress = (message, percent) => {
    $('progressText').textContent = message;
    $('progressPercent').textContent = percent + '%';
    $('progressBar').style.width = percent + '%';
  };
  const choose = file => {
    if (running) return;
    selected = file || null;
    completed = false;
    $('selected').textContent = selected ? selected.name + ' · ' + (selected.size / 1048576).toFixed(1) + ' MiB' : '';
    button.textContent = applyLabel;
    button.dataset.mode = 'apply';
    button.disabled = !selected || selected.size > maxSize;
    $('progressWrap').style.display = 'none';
    status(selected && selected.size > maxSize ? 'Il file supera il limite di 512 MiB.' : 'Seleziona la ROM di Platinum Reforged già patchata.');
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = null;
  };
  input.addEventListener('change', () => choose(input.files[0]));
  ['dragenter', 'dragover'].forEach(type => drop.addEventListener(type, e => { e.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(type => drop.addEventListener(type, e => { e.preventDefault(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop', e => choose(e.dataTransfer.files[0]));
  const workerUrl = new URL('./patch-worker.js', document.currentScript.src);
  async function fetchPatch(primary) { const urls=[primary, 'https://aprilegambe.github.io/PokemonPlatinumReforgedITA/TraduzioneITA/PlatinumReforgedITA.bps', 'https://cdn.jsdelivr.net/gh/Aprilegambe/PokemonPlatinumReforgedITA@main/TraduzioneITA/PlatinumReforgedITA.bps']; let last; for (const url of [...new Set(urls)]) { try { const r=await fetch(url,{cache:'no-store'}); if(!r.ok) throw new Error('HTTP '+r.status); const b=await r.arrayBuffer(); if(b.byteLength<1000) throw new Error('File patch incompleto.'); return new Response(b); } catch(e){last=e;} } throw new Error('Download patch non riuscito: '+(last?.message||'errore')); }
  button.addEventListener('click', async () => {
    if (running) return;
    if (completed && resultUrl) {
      const link = document.createElement('a');
      link.href = resultUrl;
      link.download = selected.name.replace(/\.nds$/i, '') + (button.dataset.suffix || '_ITA') + '.nds';
      document.body.append(link); link.click(); link.remove();
      return;
    }
    if (!selected) return;
    running = true; button.disabled = true; button.textContent = 'Applicazione in corso…';
    $('progressWrap').style.display = 'block';
    progress('Lettura ROM e caricamento patch…', 10);
    try {
      const [source, response] = await Promise.all([
        selected.arrayBuffer(),
        fetchPatch(button.dataset.patch)
      ]);
      if (!response.ok) throw new Error('Impossibile caricare la patch (' + response.status + ').');
      const patch = await response.arrayBuffer();
      progress('Applicazione patch BPS…', 15);
      worker = new Worker(workerUrl);
      const output = await new Promise((resolve, reject) => {
        worker.onmessage = event => {
          const data = event.data;
          if (data.type === 'progress') progress(data.text, data.percent);
          else if (data.type === 'done') resolve(data.buffer);
          else if (data.type === 'error') reject(new Error(data.message));
        };
        worker.onerror = event => reject(new Error(event.message || 'Errore durante l’elaborazione della ROM.'));
        worker.postMessage({ source, patch }, [source, patch]);
      });
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      resultUrl = URL.createObjectURL(new Blob([output], { type: 'application/octet-stream' }));
      completed = true;
      button.dataset.mode = 'download';
      button.textContent = 'Scarica ROM tradotta (.nds)';
      progress('Traduzione applicata correttamente.', 100);
      status('Traduzione completata. Premi nuovamente il pulsante per scaricare la ROM italiana.', true);
    } catch (error) {
      $('progressWrap').style.display = 'none';
      completed = false;
      button.textContent = applyLabel;
      status('ATTENZIONE — ' + (error.message || 'Errore durante l’applicazione della patch.'), false, true);
    } finally {
      if (worker) worker.terminate();
      worker = null; running = false;
      button.disabled = completed ? false : (!selected || selected.size > maxSize);
    }
  });
})();