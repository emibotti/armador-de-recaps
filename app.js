const $=i=>document.getElementById(i),KE='armador-edicion',tm=s=>`${Math.floor(s/60)}:${(s%60).toFixed(1).padStart(4,'0')}`;
let E={orden:[],fuera:{},piezas:{},titulo:'Mi recap'};try{E=Object.assign(E,JSON.parse(localStorage[KE]||'{}'))}catch{}
const save=()=>{try{localStorage[KE]=JSON.stringify(E)}catch{}};
// D: lo que se sabe de cada archivo. ARCH: los archivos. Las dos cosas se guardan en IndexedDB para no perder nada al recargar.
const D={},ARCH={};let R=null,CAN=null; // R análisis de ritmo, CAN audio de la canción
const base=()=>new Promise((r,j)=>{const q=indexedDB.open('armador-recaps',1);q.onupgradeneeded=()=>{q.result.createObjectStore('piezas');q.result.createObjectStore('otros')};q.onerror=()=>j(q.error);q.onsuccess=()=>r(q.result)});
// en iPhone, que la música suene aunque el botón de silencio esté puesto
try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
let bd=null;const db=async(st,m,fn)=>{bd??=base();const b=await bd;return new Promise((r,j)=>{const t=b.transaction(st,m),x=fn(t.objectStore(st));t.oncomplete=()=>r(x?.result);t.onerror=t.onabort=()=>j(t.error)})};
const aviso=(t,ms)=>{$('aviso').textContent=t||'';$('aviso').hidden=!t;clearTimeout(aviso.t);if(ms)aviso.t=setTimeout(()=>aviso(),ms)};
const plural=(n,a,b)=>`${n} ${n==1?a:b}`;

// ---------- modelo
const lista=()=>E.orden.filter(i=>D[i]&&!D[i].error&&!E.fuera[i]),P=id=>({...D[id],...E.piezas[id]});
const set=(id,o)=>{if(o.dur!=null&&E.antes)E.antes[id]=o.dur;E.piezas[id]={...E.piezas[id],...o};save()};
const total=()=>lista().reduce((a,i)=>a+P(i).dur,0),mus=()=>E.musica||{off:0,beats:[]},baja=()=>(E.baja??25)/100;
const beats=()=>{const m=mus();return(m.beats||[]).map(b=>b-m.off).filter(b=>b>=-.001)};
const tope=p=>p.video?Math.max(.3,p.len-(p.start||0)):15;
let L=[],cur=0,T=0,Z=46;const start=i=>L.slice(0,i).reduce((a,x)=>a+P(x).dur,0);
function count(){const n=lista().length;$('n').textContent=E.orden.length?`${plural(n,'pieza','piezas')} · ${tm(total())}`:'';$('ne').textContent=`${n} de ${E.orden.filter(i=>D[i]&&!D[i].error).length} en el video.`;$('x').disabled=!n;$('t2').disabled=!n}

// ---------- agregar archivos
const esAudio=f=>/^audio\//.test(f.type)||/\.(mp3|m4a|wav|aac|flac|ogg)$/i.test(f.name),esVideo=f=>/^video\//.test(f.type)||/\.(mov|mp4|m4v|webm|mkv|3gp)$/i.test(f.name),esFoto=f=>/^image\//.test(f.type)||/\.(jpe?g|png|heic|heif|webp|gif|avif)$/i.test(f.name);
let cargando=false;
async function agregar(files){files=[...files];const au=files.find(esAudio);if(au)cargarCancion(au,true);
  const ya=new Set(Object.values(D).map(d=>d.clave)),clave=f=>`${f.name}|${f.size}|${f.lastModified}`,nue=files.filter(f=>!esAudio(f)&&(esVideo(f)||esFoto(f))&&!ya.has(clave(f)));if(!nue.length||cargando)return;
  cargando=true;let hechos=0,sinGuardar=false;const pr=$('pr');pr.hidden=false;const di=()=>pr.textContent=`Preparando ${hechos} de ${nue.length}…`;di();
  const cola=[...nue],uno=async()=>{for(let f;f=cola.shift();){const id=crypto.randomUUID().slice(0,8),d={id,nombre:f.name,clave:clave(f),video:esVideo(f)};let mini=null;
    try{if(d.video){const i=await infoVideo(f);mini=await aBlob(i.mini);Object.assign(d,{asp:i.asp,len:i.len,audio:i.audio,fecha:i.fecha||f.lastModified,dur:+Math.min(4,i.len).toFixed(1),start:0})}
      else{const c=await foto(f,300,400);d.asp=c.width/c.height;mini=await aBlob(c);c.width=0;d.fecha=await fechaFoto(f)||f.lastModified;d.dur=2}}
    catch(e){console.error(f.name,e);d.error=/^Este navegador/.test(e.message)?'Este navegador no puede leer este video, probá en Chrome':d.video?'No pude leer este video':'No pude leer esta foto';d.fecha=f.lastModified}
    if(!d.error)try{await db('piezas','readwrite',s=>s.put({d,file:f,mini},id))}catch(e){console.error(e);sinGuardar=true}
    ARCH[id]=f;if(mini)d.th=URL.createObjectURL(mini);D[id]=d;hechos++;di()}};
  await Promise.all([uno(),uno()]);
  const ns=Object.keys(D).filter(i=>!E.orden.includes(i)).sort((a,b)=>D[a].fecha-D[b].fecha);E.orden.push(...ns);save();cargando=false;pr.hidden=true;
  if(sinGuardar)aviso('No hay lugar para guardar todo en este navegador. Podés seguir y exportar, pero si cerrás la página vas a tener que cargar los archivos de nuevo.');
  galeria()}
function galeria(){$('hg').hidden=!E.orden.length;$('gal').replaceChildren(...E.orden.filter(i=>D[i]).map(id=>{const d=D[id],b=document.createElement('button');if(d.error){b.className='mal';b.textContent=`${d.error}: ${d.nombre}`;b.title='Tocá para quitarlo de la lista';b.onclick=()=>{delete D[id];E.orden=E.orden.filter(x=>x!=id);save();galeria()};return b}
    b.style.backgroundImage=`url("${d.th}")`;b.setAttribute('aria-pressed',!E.fuera[id]);b.setAttribute('aria-label',`${d.video?'Video':'Foto'} ${d.nombre}`);if(d.video){const s=document.createElement('span');s.textContent=`Video ${tm(d.len).replace(/\.\d$/,'')}`;b.append(s)}b.append(document.createElement('i'));
    b.onclick=()=>{if(E.fuera[id])delete E.fuera[id];else E.fuera[id]=1;save();b.setAttribute('aria-pressed',!E.fuera[id]);count()};return b}));count()}
$('ab').onclick=()=>$('fm').click();$('fm').onchange=e=>{const f=[...e.target.files];e.target.value='';agregar(f)};
addEventListener('dragover',e=>{e.preventDefault();$('drop').classList.add('on')});addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').classList.remove('on')});addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('on');if(e.dataTransfer?.files.length)agregar(e.dataTransfer.files)});
$('of').onclick=()=>{E.orden.sort((a,b)=>(D[a]?.fecha||0)-(D[b]?.fecha||0));save();galeria()};
$('bo').onclick=async()=>{if(!confirm('¿Empezar de cero? Se borra esta edición de la página. Tus archivos originales no se tocan.'))return;stop();await db('piezas','readwrite',s=>s.clear()).catch(()=>{});await db('otros','readwrite',s=>s.clear()).catch(()=>{});localStorage.removeItem(KE);location.reload()};
$('tit').value=E.titulo;$('tit').oninput=e=>{E.titulo=e.target.value;save()};

// ---------- vista previa
const cv=$('st'),cx=cv.getContext('2d',{alpha:false}),fotos=new Map(),lect=new Map();let play=false,ctxA=null,fuentes=[],reloj=null,pend=false;
const pedir=()=>{if(!pend){pend=true;requestAnimationFrame(()=>{pend=false;cuadro()})}};
function verFoto(id){if(!fotos.has(id)){if(fotos.size>24){const k=fotos.keys().next().value;fotos.delete(k)}const o={c:null};fotos.set(id,o);foto(ARCH[id],540,960).then(c=>{o.c=c;o.fondo=fondoBorroso(c);pedir()}).catch(e=>console.error(e))}return fotos.get(id)}
function lector(id,t,mover){let l=lect.get(id);if(!l){l=new Lector(ARCH[id]);l.alLlegar=pedir;lect.set(id,l);mover=true}if(mover){l.fondo=null;l.desde(t)}return l}
function preparar(i,off,mover){const usar=new Set;for(const[j,o]of[[i,off],[i+1,0]]){const id=L[j];if(!id)continue;const p=P(id);usar.add(id);if(p.video)lector(id,(p.start||0)+o,mover&&j==i);else verFoto(id)}for(const[id,l]of lect)if(!usar.has(id)){l.cerrar();lect.delete(id)}}
function cuadro(){if($('editar').hidden||!L[cur])return;const id=L[cur],p=P(id),t=Math.max(0,T-start(cur));let s,f;if(p.video){const l=lect.get(id);s=l?.cuadro((p.start||0)+t);if(s&&!l.fondo&&entera(p,p.asp))l.fondo=fondoBorroso(s);f=l?.fondo;if(!s)return}else{const o=verFoto(id);s=o.c;f=o.fondo;if(!s)return}
  // en pausa se muestra el texto completo, sin el fundido de entrada
  pintar(cx,540,960,p,cur,play?t:Math.max(t,Math.min(.3,p.dur)),s,f,play?total()-T:9)}
function show(mover){preparar(cur,Math.max(0,T-start(cur)),mover);pedir();$('ti').textContent=`${tm(T)} de ${tm(total())}`;const ph=$('ph');if(ph)ph.style.left=T*Z+'px'}
function stop(){play=false;reloj=null;for(const s of fuentes)try{s.stop()}catch{}fuentes=[];$('pl').textContent='Reproducir'}
const paraMezcla=ids=>{let a=0;return ids.map(id=>{const p=P(id),r={id,file:ARCH[id],nombre:p.nombre,video:p.video,asp:p.asp,at:a,dur:p.dur,start:p.start||0,vol:p.audio?p.vol||0:0,kicker:p.kicker,title:p.title,pos:p.pos,fit:p.fit,cx:p.cx,cy:p.cy};a+=p.dur;return r})};
const cancion=()=>CAN&&E.musica?{buf:CAN,baja:baja()}:null;
$('pl').onclick=async()=>{if(play)return stop();if(!L.length)return;play=true;$('pl').textContent='Pausar';if(T>=total()-.05){T=0;cur=0}const con=paraMezcla(L).filter(p=>p.vol),t0=T;show(true);let z=null;
  if(cancion()||con.length)try{ctxA??=new AudioContext({sampleRate:48000});ctxA.resume();const r=await programar(ctxA,ctxA.destination,con,cancion(),mus().off,total(),T,()=>ctxA.currentTime+.06);if(!play||T!=t0){r.fs.forEach(s=>s.stop());return}fuentes=r.fs;z=r.z}catch(e){console.error(e)}
  const p0=performance.now()/1000-T;reloj=()=>z!=null?Math.max(t0,ctxA.currentTime-z):performance.now()/1000-p0;requestAnimationFrame(tick)};
function tick(){if(!play||!reloj)return;T=reloj();let i=0,a=0;while(i<L.length&&a+P(L[i]).dur<=T){a+=P(L[i]).dur;i++}if(i>=L.length){stop();T=0;sel(0);return}
  if(i!=cur){cur=i;marcar();panel();const e=document.querySelectorAll('.c')[i],w=$('tl');if(e.offsetLeft+e.offsetWidth>w.scrollLeft+w.clientWidth-60)w.scrollLeft=e.offsetLeft-60}
  show(false);requestAnimationFrame(tick)}

// ---------- panel y línea de tiempo
function panel(){const id=L[cur];$('pn').hidden=!id;if(!id)return;const p=P(id);$('nm').textContent=`Pieza ${cur+1} de ${L.length}: ${p.nombre}`;$('d').max=Math.min(15,tope(p)).toFixed(1);$('d').value=p.dur;$('od').textContent=p.dur.toFixed(1)+' s';$('ls').hidden=!p.video;$('lv').hidden=!p.video||!p.audio;
  if(p.video){$('s').max=Math.max(0,p.len-p.dur).toFixed(1);$('s').value=p.start||0;$('v').value=p.vol||0;$('ov').textContent=p.vol?p.vol+' %':'Sin sonido';$('os').textContent=(p.start||0).toFixed(1)+' s'}
  const eje=p.asp>9/16?'cx':'cy';$('lc').hidden=entera(p,p.asp)||Math.abs(p.asp-9/16)<.01;$('cx').value=p[eje]??50;$('k').value=p.kicker||'';$('t').value=p.title||'';$('po').value=p.pos||'bajo';$('fi').value=p.fit||'auto';$('iz').disabled=!cur;$('de').disabled=cur==L.length-1}
function strip(){L=lista();cur=Math.min(cur,Math.max(0,L.length-1));const tr=$('tr');tr.innerHTML='<div id="ph"></div><div id="bt"></div>';L.forEach((id,i)=>{const p=P(id),e=document.createElement('div');e.className='c'+(i==cur?' sel':'');e.style.width=p.dur*Z+'px';e.style.backgroundImage=`url("${p.th}")`;e.innerHTML=`<s>${p.dur.toFixed(1)}</s><div>${p.title||p.kicker?'<em>T</em>':''}${p.video&&p.vol?'<em class="v">Sonido</em>':''}</div><u title="Arrastrá para cambiar la duración"></u>`;e.onpointerdown=ev=>drag(ev,i,e);tr.append(e)});count();pulsos();ritmoTxt();$('ph').style.left=T*Z+'px'}
const marcar=()=>document.querySelectorAll('.c').forEach((e,j)=>e.classList.toggle('sel',j==cur));
function sel(i){cur=i;T=start(i);marcar();const e=document.querySelectorAll('.c')[i],w=$('tl');if(e&&(e.offsetLeft<w.scrollLeft||e.offsetLeft+e.offsetWidth>w.scrollLeft+w.clientWidth))w.scrollLeft=e.offsetLeft-60;show(true);panel()}
// Mouse: arrastrar mueve, el borde derecho cambia la duración. Dedo: deslizar recorre la línea, mantener apretado levanta el clip, el borde cambia la duración.
let tomado=false;
function drag(ev,i,e){if(tomado||ev.button>0)return;const edge=ev.target.tagName=='U',dedo=ev.pointerType!='mouse',w=$('tl'),id=L[i],pid=ev.pointerId;let x=ev.clientX,y=ev.clientY,to=null,x0=0,p,vivo=false,espera=0,raf=0,movio=false;const px=x,py=y;stop();
  const arrancar=()=>{vivo=tomado=true;sel(i);p=P(id);x0=x+w.scrollLeft;if(dedo&&!edge){e.classList.add('alza');navigator.vibrate?.(12)}raf=requestAnimationFrame(correrse)};
  const aplicarMov=()=>{const dx=x+w.scrollLeft-x0;if(Math.abs(dx)>6)movio=true;if(!movio)return;
    if(edge){const mx=Math.min(15,tope(p));let d=Math.round(Math.min(mx,Math.max(.3,p.dur+dx/Z))*10)/10;const a0=start(i),nb=beats().reduce((m,b)=>Math.abs(b-a0-d)<Math.abs(m-a0-d)?b:m,1e9)-a0;if(Math.abs(nb-d)<.12&&nb>=.3&&nb<=mx)d=+nb.toFixed(3);if(d==P(id).dur)return;set(id,{dur:d});e.style.width=d*Z+'px';e.querySelector('s').textContent=d.toFixed(1);panel();count();show()}
    else{e.style.transform=`translateX(${dx}px)`;e.classList.add('lleva');const cs=[...document.querySelectorAll('.c')];cs.forEach(c=>c.classList.remove('drop','fin'));to=cs.findIndex((c,j)=>{if(j==i)return false;const r=c.getBoundingClientRect();return x<r.left+r.width/2});if(to<0)to=cs.length;if(to!=i&&to!=i+1)cs[to]?cs[to].classList.add('drop'):cs.at(-1).classList.add('fin')}};
  // cerca de los bordes de la pantalla la línea avanza sola
  const correrse=()=>{if(!vivo)return;const r=w.getBoundingClientRect(),m=44,v=x>r.right-m?Math.min(1,(x-r.right+m)/m):x<r.left+m?-Math.min(1,(r.left+m-x)/m):0;if(v&&movio){const s=w.scrollLeft;w.scrollLeft+=v*11;if(w.scrollLeft!=s)aplicarMov()}raf=requestAnimationFrame(correrse)};
  const mv=m=>{if(m.pointerId!=pid)return;x=m.clientX;y=m.clientY;if(!vivo){if(Math.hypot(x-px,y-py)>9)fuera();return}aplicarMov()};
  const fuera=()=>{clearTimeout(espera);cancelAnimationFrame(raf);for(const[n,f]of[['pointermove',mv],['pointerup',up],['pointercancel',ca]])removeEventListener(n,f);vivo=tomado=false;e.classList.remove('alza','lleva');e.style.transform='';document.querySelectorAll('.c').forEach(c=>c.classList.remove('drop','fin'))};
  const up=m=>{if(m.pointerId!=pid)return;const era=vivo;fuera();if(!era)return sel(i);if(!movio)return;if(edge)strip();else if(to!=null&&to!=i&&to!=i+1)move(i,to>i?to-1:to)};
  const ca=m=>{if(m.pointerId!=pid)return;const era=vivo;fuera();if(era)strip()};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',ca);
  if(!dedo||edge){if(!dedo)ev.preventDefault();arrancar()}else espera=setTimeout(arrancar,320)}
$('tl').addEventListener('touchmove',e=>{if(tomado&&e.cancelable)e.preventDefault()},{passive:false});$('tl').addEventListener('contextmenu',e=>e.preventDefault());
function move(a,b){b=Math.max(0,Math.min(L.length-1,b));const id=L[a],o=[...L];o.splice(b,0,...o.splice(a,1));
  // lo que está fuera del video conserva su lugar en la galería
  let k=0;E.orden=E.orden.map(x=>L.includes(x)?o[k++]:x);save();cur=b;strip();sel(L.indexOf(id));document.querySelectorAll('.c')[cur].scrollIntoView({inline:'nearest',block:'nearest'})}
$('d').oninput=e=>{stop();const p=P(L[cur]);set(L[cur],{dur:Math.min(+e.target.value,tope(p))});strip();T=start(cur);show();$('od').textContent=P(L[cur]).dur.toFixed(1)+' s'};$('d').onchange=panel;
$('s').oninput=e=>{stop();set(L[cur],{start:+e.target.value});$('os').textContent=(+e.target.value).toFixed(1)+' s';T=start(cur);show(true)};$('s').onchange=panel;
$('v').oninput=e=>{stop();const x=+e.target.value;set(L[cur],{vol:x});$('ov').textContent=x?x+' %':'Sin sonido'};$('v').onchange=()=>{strip();panel()};
const txt=()=>{set(L[cur],{kicker:$('k').value,title:$('t').value,pos:$('po').value});pedir()};$('k').oninput=$('t').oninput=$('po').oninput=txt;$('k').onchange=$('t').onchange=strip;
$('fi').oninput=e=>{set(L[cur],{fit:e.target.value});panel();pedir()};$('cx').oninput=e=>{set(L[cur],{[P(L[cur]).asp>9/16?'cx':'cy']:+e.target.value});pedir()};
$('iz').onclick=()=>{stop();move(cur,cur-1)};$('de').onclick=()=>{stop();move(cur,cur+1)};$('sa').onclick=()=>{stop();E.fuera[L[cur]]=1;save();strip();if(L.length)sel(cur);else tab(false)};
addEventListener('keydown',e=>{if($('editar').hidden||$('dx').open||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName))return;if(e.key==' '){e.preventDefault();$('pl').click()}if(e.key=='ArrowRight'&&cur<L.length-1){stop();sel(cur+1)}if(e.key=='ArrowLeft'&&cur){stop();sel(cur-1)}});
const tab=ed=>{stop();$('elegir').hidden=ed;$('editar').hidden=!ed;$('t1').setAttribute('aria-pressed',!ed);$('t2').setAttribute('aria-pressed',ed);if(ed){strip();if(L.length)sel(cur)}else{galeria();for(const l of lect.values())l.cerrar();lect.clear()}};$('t1').onclick=()=>tab(false);$('t2').onclick=()=>tab(true);

// ---------- canción
function pulsos(){const el=$('bt');if(!el)return;const b=beats(),mx=total();let a=0;const cuts=L.map(i=>a+=P(i).dur);el.innerHTML=b.filter(x=>x<=mx).map(x=>`<b class="${cuts.some(c=>Math.abs(c-x)<.03)?'y':''}" style="left:${(x*Z).toFixed(1)}px"></b>`).join('')}
const ritmoTxt=()=>{$('lb').hidden=!L.some(i=>P(i).video&&P(i).vol);$('er').textContent=E.musica&&R&&L.length>1?`${enRitmo()} de ${L.length-1} cortes en ritmo`:''};
function barra(){const m=E.musica,ok=m&&CAN;$('mc').hidden=!ok;$('ac').textContent=$('mf').textContent=ok?'Cambiar canción':'Elegir canción';if(!ok){$('mm').textContent=m?`Volvé a elegir ${m.name} para escucharla.`:'Podés usar un archivo MP3, M4A o WAV.';return}$('mm').textContent=m.name;$('mo').max=Math.max(0,Math.floor(m.len-5));$('mo').value=m.off;$('oo').textContent=tm(m.off);$('bp').value=m.bpm;$('mb').value=E.baja??25;$('ob').textContent=(E.baja??25)+' %';$('un').hidden=!E.antes;ritmoTxt()}
async function cargarCancion(file,nueva){$('mm').textContent='Buscando el ritmo…';const pr=$('pr');stop();if(nueva&&!cargando){pr.hidden=false;pr.textContent=`Buscando el ritmo de ${file.name}…`}
  try{const buf=await decodificarCancion(file);let an=null;try{an=await ritmo(buf);if(!(an.bpm>0))an=null}catch(e){console.warn('ritmo',e)}R=an;CAN=buf;if(nueva||!E.musica){E.musica={name:file.name,len:buf.duration,off:0,bpm:R?R.bpm:100,beats:R?seguir(R,R.bpm):[]};delete E.antes;save()}barra();pulsos();
    if(nueva){if(!cargando)pr.textContent=`Canción: ${file.name}`;await db('otros','readwrite',s=>s.put(file,'cancion')).catch(()=>aviso('No pude guardar la canción en este navegador. Si recargás la página, vas a tener que elegirla de nuevo.',9000))}return true}
  catch(e){console.error(e);barra();aviso(`No pude leer ${file.name}${e.message?': '+e.message:''}. Probá con otro archivo, mejor si es MP3.`,15000);if(!cargando)pr.hidden=true;return false}}
$('mf').onclick=$('ac').onclick=()=>$('fl').click();$('fl').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)cargarCancion(f,true)};
$('mx').onclick=()=>{stop();R=CAN=null;delete E.musica;delete E.antes;save();db('otros','readwrite',s=>s.delete('cancion')).catch(()=>{});barra();pulsos();ritmoTxt();$('pr').hidden=true};
$('mb').oninput=e=>{stop();E.baja=+e.target.value;$('ob').textContent=E.baja+' %';save()};
const aplicar=(d,msg)=>{if(!d)return aviso(msg,8000);if(L.some((id,i)=>Math.abs(P(id).dur-d[i])>.01))E.antes=E.antes||Object.fromEntries(L.map(i=>[i,P(i).dur]));L.forEach((id,i)=>E.piezas[id]={...E.piezas[id],dur:d[i]});save();strip();sel(cur);barra()};
$('in').onclick=()=>{stop();if(!R||beats().length<4)return aviso('No encontré un ritmo marcado en este audio. Podés usarlo igual, y ajustar las duraciones a mano.',9000);aplicar(segunCancion(),'No queda canción suficiente desde ese punto. Elegí un arranque anterior.')};
$('aj').onclick=()=>{stop();aplicar(sincronizar(),'No queda canción suficiente para todo el video desde ese punto.')};
$('un').onclick=()=>{stop();for(const i in E.antes)E.piezas[i]={...E.piezas[i],dur:E.antes[i]};delete E.antes;save();strip();sel(cur);barra()};
const arr=o=>{stop();E.musica.off=+Math.max(0,o).toFixed(2);save();barra();pulsos();sel(0)};$('de0').onclick=()=>arr(0);$('de1').onclick=()=>{const o=finAudio()-total();arr(E.musica.beats.reduce((m,b)=>Math.abs(b-o)<Math.abs(m-o)?b:m,0))};
const tempo=b=>{if(!R||!(b>=40&&b<=240))return barra();E.musica.bpm=+b.toFixed(1);E.musica.beats=seguir(R,b);save();barra();pulsos()};$('bp').onchange=e=>tempo(+e.target.value);$('mh').onclick=()=>tempo(E.musica.bpm/2);$('md').onclick=()=>tempo(E.musica.bpm*2);
$('mo').oninput=e=>{stop();E.musica.off=+e.target.value;$('oo').textContent=tm(E.musica.off);save();pulsos();ritmoTxt()};

// ---------- exportar
let corte=false,exportando=false,urlF=null;const paso=n=>{for(const i of[1,2,3,4])$('d'+i).hidden=i!=n;$('dt').textContent=['','Exportar video','Exportando','Tu video está listo','No se pudo exportar'][n]},dura=s=>s<60?`${Math.max(1,Math.round(s))} segundos`:plural(Math.round(s/60),'minuto','minutos');
$('x').onclick=()=>{stop();for(const l of lect.values())l.cerrar();lect.clear();const s=total();for(const[i,k]of[['qa','alta'],['ql','liviana']]){const c=CALIDADES[k];$(i).textContent=`${c.w} x ${c.h}, unos ${Math.max(1,Math.round(s*(c.bitrate+192e3)/8e6))} MB`}paso(1);$('dx').showModal()};
async function correr(){const ini=performance.now();corte=false;exportando=true;paso(2);$('pg').removeAttribute('value');$('pt').textContent='Preparando…';
  try{const r=await exportar({piezas:paraMezcla(lista()),cancion:cancion(),desde:mus().off,calidad:document.querySelector('[name=q]:checked').value,cancelado:()=>corte,
      avance:a=>{if(a.fase=='sonido')$('pt').textContent='Mezclando el sonido…';else if(a.fase=='cierre'){$('pg').value=1;$('pt').textContent='Cerrando el archivo…'}else{const q=a.hecho/a.de,t=(performance.now()-ini)/1000;$('pg').value=q;$('pt').textContent=`Pieza ${a.pieza} de ${L.length||lista().length}. ${q>.04?'Faltan unos '+dura(t/q*(1-q))+'.':''}`}}});
    window.ultima=r.medidas;if(urlF)URL.revokeObjectURL(urlF);const nom=(E.titulo.trim()||'Mi recap').replace(/[\\/:*?"<>|]/g,' ')+'.mp4',f=new File([r.archivo],nom,{type:'video/mp4'});urlF=URL.createObjectURL(f);$('vf').src=urlF;$('bj').href=urlF;$('bj').download=nom;
    $('pf').textContent=`${Math.round(r.medidas.mb)} MB, ${tm(r.medidas.segundos)}. Tardó ${dura(r.medidas.total/1000)}.`;$('sh').hidden=!navigator.canShare?.({files:[f]});$('sh').onclick=()=>navigator.share({files:[f]}).catch(()=>{});paso(3)}
  catch(e){if(e.message=='CANCELADO')paso(1);else{console.error(e);window.ultima={error:String(e.message)};$('pe').textContent=e.message=='SIN_ENCODER'?'Este navegador no puede crear el video. Probá en una compu con Chrome, Edge o Safari actualizado.':e.pieza?`Hubo un problema con ${e.message}. Sacá esa pieza o elegí otro tramo y probá de nuevo.`:`Algo falló al crear el video (${e.message}). Probá con la calidad liviana o en una compu con Chrome.`;paso(4)}}
  finally{exportando=false}}
$('xe').onclick=correr;$('xr').onclick=()=>paso(1);$('xx').onclick=()=>{corte=true;$('pt').textContent='Cancelando…'};$('xc').onclick=$('xl').onclick=$('xk').onclick=()=>$('dx').close();
$('dx').oncancel=e=>{if(exportando)e.preventDefault()};$('dx').onclose=()=>{$('vf').pause();if(!$('editar').hidden)show(true)};
addEventListener('beforeunload',e=>{if(exportando||cargando)e.preventDefault()});

// ---------- inicio
const listo=(async()=>{if(typeof VideoEncoder=='undefined'||typeof VideoDecoder=='undefined')aviso('Este navegador no puede armar el video. Abrí esta página en una compu con Chrome, Edge o Safari actualizado.');
  try{const k=await db('piezas','readonly',s=>s.getAll());for(const{d,file,mini}of k){D[d.id]=d;ARCH[d.id]=file;d.th=URL.createObjectURL(mini)}E.orden=E.orden.filter(i=>D[i]);for(const i in D)if(!E.orden.includes(i))E.orden.push(i);galeria();const c=await db('otros','readonly',s=>s.get('cancion'));if(c)await cargarCancion(c,false);else barra()}catch(e){console.error(e);galeria()}})();
