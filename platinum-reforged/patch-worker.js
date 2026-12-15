'use strict';
const REQUIRED_CRC32 = 0xd2531c10;
const CRC_TABLE = (() => {
 const table = new Uint32Array(256);
 for (let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);table[n]=c>>>0;}
 return table;
})();
function crc32(bytes){
 let crc=0xffffffff;
 for(let i=0;i<bytes.length;i++)crc=CRC_TABLE[(crc^bytes[i])&0xff]^(crc>>>8);
 return (crc^0xffffffff)>>>0;
}
function varint(b,s,limit){let value=0,shift=1;for(let n=0;n<10;n++){if(s.i>=limit)throw Error('Patch BPS incompleta.');const x=b[s.i++];value+=(x&127)*shift;if(!Number.isSafeInteger(value))throw Error('Dimensione BPS non valida.');if(x&128)return value;shift*=128;value+=shift;}throw Error('Valore BPS non valido.');}
function signed(b,s,limit){const v=varint(b,s,limit),m=Math.floor(v/2);return v&1?-m:m;}
function applyBps(source,patch,progress){
 if(patch.length<16||patch[0]!==66||patch[1]!==80||patch[2]!==83||patch[3]!==49)throw Error('Il file selezionato non è una patch BPS valida.');
 const end=patch.length-12;
 const s={i:4},sourceSize=varint(patch,s,end),targetSize=varint(patch,s,end),meta=varint(patch,s,end);
 if(sourceSize!==source.length)throw Error('ROM non compatibile: la patch richiede un gioco base di '+sourceSize+' byte, ma il file selezionato ne contiene '+source.length+'.');
 if(targetSize>512*1024*1024)throw Error('La ROM risultante supera il limite di 512 MiB.');
 s.i+=meta;if(s.i>end)throw Error('Metadati BPS non validi.');
 progress('Verifica CRC32 della ROM…',8);
 const actualCrc=crc32(source);
 if(actualCrc!==REQUIRED_CRC32){
  const actual=actualCrc.toString(16).padStart(8,'0');
  throw Error('ROM non compatibile: CRC32 richiesto '+REQUIRED_CRC32.toString(16).padStart(8,'0')+', CRC32 del file caricato '+actual+'. Seleziona la ROM corretta di Pokémon Platinum Reforged.');
 }
 const target=new Uint8Array(targetSize);let out=0,sourceRelative=0,targetRelative=0,last=0;
 while(out<targetSize){
  const cmd=varint(patch,s,end),mode=cmd&3,len=(cmd>>>2)+1;
  if(out+len>targetSize)throw Error('Comando BPS oltre la dimensione prevista.');
  if(mode===0){for(let j=0;j<len;j++){target[out]=source[out];out++;}}
  else if(mode===1){if(s.i+len>end)throw Error('Patch BPS incompleta.');target.set(patch.subarray(s.i,s.i+len),out);s.i+=len;out+=len;}
  else if(mode===2){sourceRelative+=signed(patch,s,end);if(sourceRelative<0||sourceRelative+len>source.length)throw Error('Riferimento alla ROM originale non valido.');target.set(source.subarray(sourceRelative,sourceRelative+len),out);sourceRelative+=len;out+=len;}
  else {targetRelative+=signed(patch,s,end);if(targetRelative<0||targetRelative>=out)throw Error('Riferimento alla ROM risultante non valido.');for(let j=0;j<len;j++){if(targetRelative>=out)throw Error('Copia interna BPS non valida.');target[out++]=target[targetRelative++];}}
  if(out-last>Math.max(1,Math.floor(targetSize/100))){progress('Applicazione patch BPS…',Math.min(95,10+Math.floor(out/targetSize*85)));last=out;}
 }
 if(s.i!==end)throw Error('La patch BPS contiene dati non previsti.');
 return target;
}
self.onmessage=e=>{try{const source=new Uint8Array(e.data.source),patch=new Uint8Array(e.data.patch);self.postMessage({type:'progress',text:'Verifica ROM e caricamento patch…',percent:5});const result=applyBps(source,patch,(text,percent)=>self.postMessage({type:'progress',text,percent}));self.postMessage({type:'done',buffer:result.buffer},[result.buffer]);}catch(err){self.postMessage({type:'error',message:err.message||'Errore durante la patch.'});}};
