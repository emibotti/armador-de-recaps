// Motor: lee los archivos, dibuja cada cuadro, mezcla el sonido y exporta. Todo pasa en este navegador, nada se sube.
const MB=Mediabunny,FPS=30,FUENTE='ui-serif,"New York",Georgia,"Times New Roman",serif';
const lienzo=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const aBlob=(c,t='image/jpeg',q=.82)=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(new Error('No se pudo crear la imagen')),t,q));
const script=src=>script[src]??=new Promise((r,j)=>{const s=document.createElement('script');s.src=src;s.onload=r;s.onerror=()=>{delete script[src];j(new Error('No se pudo cargar '+src))};document.head.append(s)});

// ---------- fotos
async function decodificarFoto(file){
  try{return await createImageBitmap(file,{imageOrientation:'from-image'})}catch{}
  const u=URL.createObjectURL(file);
  try{const im=new Image();im.src=u;await im.decode();const c=lienzo(im.naturalWidth,im.naturalHeight);c.getContext('2d').drawImage(im,0,0);return c}catch{}finally{URL.revokeObjectURL(u)}
  await script('lib/heic.js');return HeicTo({blob:file,type:'bitmap'})
}
// achica al tamaño justo para cubrir un cuadro de w x h con el zoom suave
async function foto(file,w,h){const b=await decodificarFoto(file),s=Math.min(1,Math.max(w/b.width,h/b.height)*1.06),c=lienzo(b.width*s,b.height*s),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(b,0,0,c.width,c.height);b.close?.();if(b.getContext)b.width=0;return c}

// fecha de la foto (EXIF), en JPG y HEIC
async function fechaFoto(file){try{const n=/heic|heif/i.test(file.type+file.name)?file.size:Math.min(file.size,262144),u=new Uint8Array(await file.slice(0,n).arrayBuffer()),v=new DataView(u.buffer);
  for(let i=0;i<u.length-16;i++){const le=u[i]==73&&u[i+1]==73&&u[i+2]==42&&!u[i+3],be=u[i]==77&&u[i+1]==77&&!u[i+2]&&u[i+3]==42;if(!le&&!be)continue;
    const g2=o=>v.getUint16(i+o,le),g4=o=>v.getUint32(i+o,le),leer=o=>{const r={};for(let k=0,c=g2(o);k<c;k++){const e=o+2+12*k;r[g2(e)]=g4(e+8)}return r};
    try{const a=leer(g4(4)),b=a[0x8769]?leer(a[0x8769]):{},o=b[0x9003]||a[0x0132];if(!o)continue;const m=String.fromCharCode(...u.subarray(i+o,i+o+19)).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/);if(m)return+new Date(m[1],m[2]-1,m[3],m[4],m[5],m[6])}catch{}}}catch{}return null}

// ---------- videos
async function abrirVideo(file){const input=new MB.Input({source:new MB.BlobSource(file),formats:MB.ALL_FORMATS});
  try{const pista=await input.getPrimaryVideoTrack();if(!pista)throw new Error('No tiene imagen');if(!await pista.canDecode())throw new Error('Este navegador no puede leer este video');
    return{input,pista,t0:await pista.getFirstTimestamp(),cerrar:()=>input.dispose()}}catch(e){input.dispose();throw e}}
async function infoVideo(file){const v=await abrirVideo(file);try{const w=await v.pista.getDisplayWidth(),h=await v.pista.getDisplayHeight(),fin=await v.pista.computeDuration(),au=await v.input.getPrimaryAudioTrack();let fecha=null;try{const d=(await v.input.getMetadataTags()).date;if(d)fecha=+d}catch{}
  return{asp:w/h,len:Math.floor((fin-v.t0)*100)/100,audio:!!au,fecha,mini:await cuadroVideo(v,Math.min(.5,(fin-v.t0)/2),300)}}finally{v.cerrar()}}
async function cuadroVideo(v,t,ancho){const s=await new MB.VideoSampleSink(v.pista).getSample(v.t0+t);if(!s)throw new Error('No se pudo leer un cuadro');const c=lienzo(ancho,ancho*s.displayHeight/s.displayWidth);s.draw(c.getContext('2d'),0,0,c.width,c.height);s.close();return c}

// Lector para la vista previa: decodifica unos cuadros adelante sin frenar la pantalla
class Lector{
  constructor(file){this.cola=[];this.ab=abrirVideo(file);this.ab.catch(()=>{});this.gen=0;this.pos=null}
  async desde(t){const g=++this.gen;this.vaciar();this.pos=t;this.fin=false;let v;try{v=await this.ab}catch(e){this.error=e;return}
    const it=new MB.VideoSampleSink(v.pista).samples(v.t0+t);
    try{for await(const s of it){if(g!=this.gen){s.close();break}this.cola.push(s);this.t0=v.t0;this.alLlegar?.();while(this.cola.length>5&&g==this.gen)await new Promise(r=>this.seguir=r);if(g!=this.gen)break}}catch(e){if(g==this.gen)this.error=e}if(g==this.gen)this.fin=true}
  cuadro(t){while(this.cola.length>1&&this.cola[1].timestamp<=this.t0+t+.001)this.cola.shift().close();if(this.cola.length<=5)this.seguir?.();return this.cola[0]}
  vaciar(){this.cola.forEach(s=>s.close());this.cola=[];this.seguir?.()}
  cerrar(){this.gen++;this.vaciar();this.ab.then(v=>v.cerrar()).catch(()=>{})}
}

// ---------- dibujo de un cuadro (el mismo para la vista previa y para exportar)
const entera=(p,asp)=>p.fit=='entera'||(p.fit!='llenar'&&asp>.85);
const medidas=s=>s instanceof MB.VideoSample?[s.displayWidth,s.displayHeight]:[s.width,s.height];
const poner=(x,s,a,b,c,d)=>s instanceof MB.VideoSample?s.draw(x,a,b,c,d):x.drawImage(s,a,b,c,d);
function fondoBorroso(s){const w=54,h=96,c=lienzo(w,h),x=c.getContext('2d',{willReadFrequently:true}),[sw,sh]=medidas(s),k=Math.max(w/sw,h/sh)*1.1;x.imageSmoothingQuality='high';
  // achicar por mitades evita que el fondo parpadee o salga con puntos
  let f=lienzo(sw*k*4,sh*k*4);let g=f.getContext('2d');g.imageSmoothingQuality='high';poner(g,s,0,0,f.width,f.height);x.drawImage(f,(w-sw*k)/2,(h-sh*k)/2,sw*k,sh*k);
  const im=x.getImageData(0,0,w,h),d=im.data,t=new Float32Array(d.length),r=3;
  for(let v=0;v<2;v++){for(let y=0;y<h;y++)for(let i=0;i<w;i++)for(let q=0;q<3;q++){let a=0;for(let z=-r;z<=r;z++)a+=d[(y*w+Math.min(w-1,Math.max(0,i+z)))*4+q];t[(y*w+i)*4+q]=a/(2*r+1)}
    for(let y=0;y<h;y++)for(let i=0;i<w;i++)for(let q=0;q<3;q++){let a=0;for(let z=-r;z<=r;z++)a+=t[(Math.min(h-1,Math.max(0,y+z))*w+i)*4+q];d[(y*w+i)*4+q]=a/(2*r+1)}}
  for(let i=0;i<d.length;i++)if(i%4!=3)d[i]*=.55;x.putImageData(im,0,0);return c}
function capaTexto(k,t,pos,W,H){const c=lienzo(W,H),x=c.getContext('2d'),s=W/1080,mx=900*s,fT=`700 ${84*s}px ${FUENTE}`,fK=`600 ${42*s}px system-ui,sans-serif`;
  const partir=(txt,f)=>{if(!txt)return[];x.font=f;const o=[];for(const p of txt.split('\n')){let l='';for(let w of p.split(/\s+/)){while(x.measureText(w).width>mx&&w.length>1){let n=w.length-1;while(n>1&&x.measureText(w.slice(0,n)).width>mx)n--;if(l){o.push(l);l=''}o.push(w.slice(0,n));w=w.slice(n)}const m=l?l+' '+w:w;if(l&&x.measureText(m).width>mx){o.push(l);l=w}else l=m}o.push(l)}return o};
  const a=partir(k.trim(),fK),b=partir(t.trim(),fT),lk=52*s,lt=98*s,gap=a.length&&b.length?12*s:0,h=a.length*lk+gap+b.length*lt,y0=pos=='alto'?348*s:pos=='medio'?(H-h)/2:H-348*s-h;
  const g=x.createLinearGradient(0,y0-194*s,0,y0+h+194*s);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.35,'rgba(0,0,0,.6)');g.addColorStop(.65,'rgba(0,0,0,.6)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,y0-194*s,W,h+388*s);
  x.textBaseline='middle';x.fillStyle='#ffd480';x.font=fK;a.forEach((l,i)=>x.fillText(l,90*s,y0+(i+.5)*lk));x.fillStyle='#fff';x.font=fT;b.forEach((l,i)=>x.fillText(l,90*s,y0+a.length*lk+gap+(i+.5)*lt));return c}
const textos=new Map();
function texto(p,W,H){if(!(p.kicker||'').trim()&&!(p.title||'').trim())return null;const k=[p.kicker,p.title,p.pos,W].join('\u0001');if(!textos.has(k)){if(textos.size>40)textos.delete(textos.keys().next().value);textos.set(k,capaTexto(p.kicker||'',p.title||'',p.pos||'bajo',W,H))}return textos.get(k)}
// p pieza, i número de pieza, t segundos dentro de la pieza, s imagen, fondo borroso ya hecho, resta segundos hasta el final del video
function pintar(x,W,H,p,i,t,s,fondo,resta){x.globalAlpha=1;x.fillStyle='#000';x.fillRect(0,0,W,H);x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';
  if(s){const[sw,sh]=medidas(s),e=entera(p,sw/sh),a=Math.min(1,t/p.dur),z=p.video?1:i%2?1.05-.05*a:1+.05*a;
    if(e&&fondo)x.drawImage(fondo,0,0,W,H);
    const k=(e?Math.min(W/sw,H/sh):Math.max(W/sw,H/sh))*z,w=sw*k,h=sh*k,cx=e?.5:(p.cx??50)/100,cy=e?.5:(p.cy??50)/100;
    poner(x,s,(W-w)*cx,(H-h)*cy,w,h)}
  const c=texto(p,W,H);if(c){x.globalAlpha=Math.min(1,t/.23+.05);x.drawImage(c,0,0);x.globalAlpha=1}
  if(resta<1){x.fillStyle=`rgba(0,0,0,${1-Math.max(0,resta)})`;x.fillRect(0,0,W,H)}}

// ---------- sonido
const sonidos=new Map();
// sonido propio de un tramo de video, en un solo AudioBuffer (pegar pedacitos sueltos haría clics)
async function sonidoVideo(id,file,desde,dur){const k=`${id}|${desde.toFixed(2)}|${dur.toFixed(2)}`;if(sonidos.has(k))return sonidos.get(k);
  let r=null;const input=new MB.Input({source:new MB.BlobSource(file),formats:MB.ALL_FORMATS});
  try{const a=await input.getPrimaryAudioTrack(),v=await input.getPrimaryVideoTrack();if(a){const t0=v?await v.getFirstTimestamp():0;
    if(await a.canDecode()){const sr=await a.getSampleRate(),ch=Math.min(2,await a.getNumberOfChannels()),n=Math.ceil(dur*sr);r=new AudioBuffer({length:n,numberOfChannels:ch,sampleRate:sr});
      for await(const b of new MB.AudioBufferSink(a).buffers(t0+desde,t0+desde+dur)){let o=Math.round((b.timestamp-t0-desde)*sr);for(let c=0;c<ch;c++){let d=b.buffer.getChannelData(c);let q=o;if(q<0){d=d.subarray(-q);q=0}if(q<n)r.getChannelData(c).set(d.subarray(0,n-q),q)}}}
    else{const x=new OfflineAudioContext(2,1,48000),b=await x.decodeAudioData(await file.arrayBuffer()),n=Math.ceil(dur*b.sampleRate),o=Math.round(desde*b.sampleRate);r=new AudioBuffer({length:n,numberOfChannels:b.numberOfChannels,sampleRate:b.sampleRate});for(let c=0;c<b.numberOfChannels;c++)r.getChannelData(c).set(b.getChannelData(c).subarray(o,o+n))}}}
  finally{input.dispose()}
  if(sonidos.size>30)sonidos.delete(sonidos.keys().next().value);sonidos.set(k,r);return r}
// piezas: [{id,file,at,dur,start,vol}] con vol>0. Devuelve las fuentes ya programadas en ctx.
async function programar(ctx,destino,piezas,cancion,desde,total,T0=0,cuando=()=>ctx.currentTime){
  const bufs=[];for(const p of piezas)bufs.push(p.at+p.dur>T0?await sonidoVideo(p.id,p.file,p.start,p.dur):null);
  const z=cuando()-T0,en=t=>Math.max(cuando(),z+t),fs=[];
  // curva de volumen por puntos; al empezar en el medio se interpola el valor que corresponde
  const curva=(g,pts)=>{let v=pts[0][1];for(let i=0;i<pts.length-1;i++){const[a,x]=pts[i],[b,y]=pts[i+1];if(T0>=a&&T0<b)v=x+(y-x)*(T0-a)/(b-a);else if(T0>=b)v=y}g.gain.setValueAtTime(v,en(T0));for(const[t,y]of pts)if(t>T0)g.gain.linearRampToValueAtTime(y,en(t))};
  if(cancion){const s=ctx.createBufferSource(),g=ctx.createGain(),b=cancion.baja,fin=Math.min(total,cancion.buf.duration-desde),pts=[[0,1]];
    const tr=[];piezas.forEach((p,i)=>{if(!bufs[i]&&p.at+p.dur>T0)return;const u=tr.at(-1);if(u&&p.at-u[1]<.9)u[1]=p.at+p.dur;else tr.push([p.at,p.at+p.dur])});
    const F=Math.min(2.5,fin/3),nivel=t=>{for(const[a,c]of tr){if(t>=a-.15&&t<a+.15)return 1+(b-1)*(t-a+.15)/.3;if(t>=a+.15&&t<c-.1)return b;if(t>=c-.1&&t<c+.4)return b+(1-b)*(t-c+.1)/.5}return 1};
    const ts=new Set([0,fin-F,fin]);for(const[a,c]of tr)for(const t of[a-.15,a+.15,c-.1,c+.4])if(t>0&&t<fin)ts.add(t);
    for(let t=fin-F;t<fin;t+=.1)ts.add(t);const cur=[...ts].filter(t=>t>=0).sort((a,b)=>a-b).map(t=>[t,nivel(t)*Math.min(1,Math.max(0,(fin-t)/F))]);
    s.buffer=cancion.buf;s.connect(g).connect(destino);curva(g,cur);if(T0<fin){s.start(en(T0),desde+T0,fin-T0);fs.push(s)}}
  piezas.forEach((p,i)=>{if(!bufs[i])return;const s=ctx.createBufferSource(),g=ctx.createGain(),v=p.vol/100,e=p.at+p.dur,f=Math.min(.12,p.dur/3);s.buffer=bufs[i];s.connect(g).connect(destino);curva(g,[[p.at,0],[p.at+f,v],[e-f,v],[e,0]]);s.start(en(Math.max(T0,p.at)),Math.max(0,T0-p.at));fs.push(s)});return{fs,z}}

// canción: primero el lector del navegador; si no puede, se lee pista por pista. El error dice el motivo cuando se conoce.
async function decodificarCancion(file){const pasar=async()=>new OfflineAudioContext(2,1,48000).decodeAudioData(await file.arrayBuffer());
  try{return await pasar()}catch(e){console.warn('decodeAudioData',e)}
  const input=new MB.Input({source:new MB.BlobSource(file),formats:MB.ALL_FORMATS});let ids=[];
  try{const ps=await input.getAudioTracks();for(const a of ps){ids.push(String(await a.getInternalCodecId()));if(!await a.canDecode())continue;
      const bs=[];let fin=0;const t0=await a.getFirstTimestamp();for await(const b of new MB.AudioBufferSink(a).buffers()){bs.push(b);fin=Math.max(fin,b.timestamp-t0+b.duration)}if(!bs.length)continue;
      const sr=bs[0].buffer.sampleRate,ch=Math.min(2,bs[0].buffer.numberOfChannels),r=new AudioBuffer({length:Math.ceil(fin*sr),numberOfChannels:ch,sampleRate:sr});
      for(const b of bs){const o=Math.round((b.timestamp-t0)*sr);for(let c=0;c<ch;c++)r.getChannelData(c).set(b.buffer.getChannelData(c).subarray(0,r.length-o),o)}return r}}
  catch(e){console.warn('pistas',e)}finally{input.dispose()}
  throw new Error(ids.some(i=>/drms|enca/.test(i))?'está protegida contra copia (pasa con las de Apple Music o compradas)':ids.some(i=>/alac/.test(i))?'está en formato Apple Lossless y este navegador no lo lee':'')}

// ---------- exportar
const CALIDADES={alta:{w:1080,h:1920,bitrate:16e6},liviana:{w:720,h:1280,bitrate:5e6}};
async function destinoVideo(){ // el video se va escribiendo en el disco del navegador, así uno largo no llena la memoria
  try{const d=await navigator.storage.getDirectory(),n='exportacion.mp4';await d.removeEntry(n).catch(()=>{});const f=await d.getFileHandle(n,{create:true}),w=await f.createWritable();
    return{modo:'disco',target:new MB.StreamTarget(w,{chunked:true}),archivo:()=>f.getFile(),descartar:async()=>{await w.abort?.().catch(()=>{});await d.removeEntry(n).catch(()=>{})}}}catch{}
  const t=new MB.BufferTarget();return{modo:'memoria',target:t,archivo:async()=>new File([t.buffer],'video.mp4',{type:'video/mp4'}),descartar:async()=>{}}}
async function exportar({piezas,cancion,desde,calidad='alta',avance=()=>{},cancelado=()=>false}){
  const c=CALIDADES[calidad],{w:W,h:H}=c,ini=performance.now(),med={};
  if(typeof VideoEncoder=='undefined'||!await MB.canEncodeVideo('avc',{width:W,height:H,bitrate:c.bitrate}))throw new Error('SIN_ENCODER');
  let a=0;piezas=piezas.map(p=>{const q={...p,at:a,f0:Math.round(a*FPS)};a+=p.dur;q.f1=Math.round(a*FPS);return q});const N=piezas.at(-1).f1,total=N/FPS,con=piezas.filter(p=>p.video&&p.vol);
  let pcm=null;if(cancion||con.length){avance({fase:'sonido',hecho:0,de:N});const x=new OfflineAudioContext(2,Math.ceil(total*48000),48000);await programar(x,x.destination,con,cancion,desde,total,0,()=>0);pcm=await x.startRendering();
    let pico=0;for(let k=0;k<2;k++){const d=pcm.getChannelData(k);for(let i=0;i<d.length;i++){const v=Math.abs(d[i]);if(v>pico)pico=v}}if(pico>.98)for(let k=0;k<2;k++){const d=pcm.getChannelData(k),g=.98/pico;for(let i=0;i<d.length;i++)d[i]*=g}
    if(!await MB.canEncodeAudio('aac',{numberOfChannels:2,sampleRate:48000,bitrate:192000})){await script('lib/aac.js');MediabunnyAacEncoder.registerAacEncoder();med.aac='incluido'}else med.aac='navegador'}
  med.sonido=performance.now()-ini;
  const dst=await destinoVideo();med.modo=dst.modo;const out=new MB.Output({format:new MB.Mp4OutputFormat(dst.modo=='disco'?{fastStart:'reserve'}:{fastStart:'in-memory'}),target:dst.target});
  const lz=lienzo(W,H),x=lz.getContext('2d',{alpha:false}),vs=new MB.CanvasSource(lz,{codec:'avc',bitrate:c.bitrate,keyFrameInterval:2});out.addVideoTrack(vs,{frameRate:FPS,maximumPacketCount:N+8});
  let as=null;if(pcm){as=new MB.AudioBufferSource({codec:'aac',bitrate:192000});out.addAudioTrack(as,{maximumPacketCount:Math.ceil(pcm.length/960)+64})}
  const preparar=async p=>{const n=p.f1-p.f0;try{if(!p.video){const f=await foto(p.file,W,H);return{foto:f,fondo:entera(p,f.width/f.height)?fondoBorroso(f):null}}
      const v=await abrirVideo(p.file),ts=Array.from({length:n},(_,i)=>v.t0+(p.start||0)+i/FPS+.002),it=new MB.VideoSampleSink(v.pista).samplesAtTimestamps(ts)[Symbol.asyncIterator](),pr=(await it.next()).value;
      if(!pr)throw new Error('No se pudo leer el tramo elegido');return{v,it,pr,fondo:entera(p,pr.displayWidth/pr.displayHeight)?fondoBorroso(pr):null}}catch(e){throw Object.assign(new Error(`${p.nombre}: ${e.message}`),{pieza:p.id})}};
  const soltar=async q=>{if(!q)return;q.pr?.close();if(q.it)await q.it.return?.();q.v?.cerrar();if(q.foto)q.foto.width=0};
  let sig=null,act=null,seg=0;const audio=async hasta=>{while(pcm&&seg<pcm.length&&seg/48000<hasta){const n=Math.min(48000,pcm.length-seg),b=new AudioBuffer({length:n,numberOfChannels:2,sampleRate:48000});for(let k=0;k<2;k++)b.copyToChannel(pcm.getChannelData(k).subarray(seg,seg+n),k);seg+=n;await as.add(b)}};
  let bloqueo=null;try{bloqueo=await navigator.wakeLock?.request('screen')}catch{}
  try{await out.start();sig=preparar(piezas[0]);let ult=performance.now();
    for(let i=0;i<piezas.length;i++){const p=piezas[i];act=await sig;sig=piezas[i+1]?preparar(piezas[i+1]):null;sig?.catch(()=>{});
      for(let f=p.f0;f<p.f1;f++){if(cancelado())throw new Error('CANCELADO');
        if(act.it&&f>p.f0){const r=await act.it.next();if(r.value){act.pr.close();act.pr=r.value}}
        pintar(x,W,H,p,i,(f-p.f0)/FPS,act.pr||act.foto,act.fondo,(N-f)/FPS);await vs.add(f/FPS,1/FPS);
        if(f%FPS==0)await audio(f/FPS+1);
        if(performance.now()-ult>150){avance({fase:'imagen',hecho:f,de:N,pieza:i+1,lienzo:lz});await new Promise(r=>{const m=new MessageChannel();m.port1.onmessage=()=>{m.port1.close();r()};m.port2.postMessage(0)});ult=performance.now()}}
      await soltar(act);act=null}
    await audio(1e9);avance({fase:'cierre',hecho:N,de:N});await out.finalize()}
  catch(e){await soltar(act);if(sig)await sig.then(soltar,()=>{});await out.cancel().catch(()=>{});await dst.descartar();throw e}
  finally{bloqueo?.release().catch(()=>{})}
  const archivo=await dst.archivo();med.total=performance.now()-ini;med.segundos=total;med.mb=archivo.size/1e6;return{archivo,medidas:med}}
