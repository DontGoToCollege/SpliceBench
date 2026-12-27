'use strict';
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const uid=()=>Math.random().toString(36).slice(2,9);
const nowMs=()=>performance.now();

/* ---------- 1. utilities ------------------------------------------------- */
function toast(msg,kind,ms){
  const el=document.createElement('div');
  el.className='toast '+(kind||'');
  el.textContent=msg;
  $('#toasts').appendChild(el);
  setTimeout(()=>{el.style.opacity='0';el.style.transition='opacity .25s';
    setTimeout(()=>el.remove(),260);}, ms||3200);
}
function once(el,ev,timeout){
  return new Promise((res,rej)=>{
    let done=false;
    const h=()=>{if(done)return;done=true;el.removeEventListener(ev,h);res();};
    el.addEventListener(ev,h);
    if(timeout)setTimeout(()=>{if(!done){done=true;el.removeEventListener(ev,h);rej(new Error('timeout '+ev));}},timeout);
  });
}
function fmtTC(t,fps){
  t=Math.max(0,t||0); fps=fps||30;
  let f=Math.round(t*fps);
  const ff=f%fps; f=Math.floor(f/fps);
  const ss=f%60; f=Math.floor(f/60);
  const mm=f%60; const hh=Math.floor(f/60);
  const p=n=>String(n).padStart(2,'0');
  return p(hh)+':'+p(mm)+':'+p(ss)+':'+p(ff);
}
function fmtDur(t){
  t=Math.max(0,t||0);
  const s=Math.floor(t%60), m=Math.floor(t/60)%60, h=Math.floor(t/3600);
  const p=n=>String(n).padStart(2,'0');
  return (h?h+':':'')+p(m)+':'+p(s);
}
function fmtBytes(b){
  if(b==null)return '—';
  const u=['B','KB','MB','GB']; let i=0;
  while(b>=1024&&i<u.length-1){b/=1024;i++;}
  return b.toFixed(b<10&&i>0?1:0)+' '+u[i];
}
function extOf(name){const m=/\.([a-z0-9]+)$/i.exec(name||'');return m?m[1].toLowerCase():'';}
function baseOf(name){return (name||'video').replace(/\.[^.]+$/,'');}
function download(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);
}
const FSA = !!(window.showOpenFilePicker && window.showSaveFilePicker);

/* modal helper -------------------------------------------------------------*/
let modalOnClose=null;
function openModal(html,onMount){
  const m=$('#modal'); m.innerHTML=html; $('#scrim').classList.add('on');
  if(onMount)onMount(m);
}
function closeModal(){
  $('#scrim').classList.remove('on'); $('#modal').innerHTML='';
  if(modalOnClose){const f=modalOnClose;modalOnClose=null;f();}
}
$('#scrim').addEventListener('mousedown',e=>{if(e.target===$('#scrim')&&!S.exporting)closeModal();});

/* ---------- 2. state ----------------------------------------------------- */
const DEF_ADJ={bri:100,con:100,sat:100,hue:0,blur:0,gray:0,sepia:0,invert:0};
const DEF_TR ={scale:1,x:0,y:0,rot:0,flipH:false,flipV:false};

const P={   // project — everything that defines the edit
  v:1, fps:30, outW:0, outH:0, bg:'#000000', fit:'contain',
  trimIn:0, trimOut:0, speed:1, preservePitch:true, volume:1, muteSource:false,
  crop:{x:0,y:0,w:0,h:0},
  tr:Object.assign({},DEF_TR),
  adj:Object.assign({},DEF_ADJ),
  layers:[]          // index 0 = topmost. video layer always last.
};
const S={   // session — runtime only
  file:null, handle:null, url:null, dur:0, vw:0, vh:0, hasAudio:false, detFps:null,
  tool:'select', zoom:1, pan:{x:0,y:0}, sel:null, playing:false, ready:false,
  pps:80, thumbs:[], thumbW:0, peaks:null, exporting:false, guides:false,
  cropDraft:null, drag:null, spaceDown:false, dirty:false
};
const video=document.createElement('video');
video.playsInline=true; video.preload='auto'; video.crossOrigin='anonymous';
const cv=$('#cv'), ctx=cv.getContext('2d',{alpha:false});
const uic=$('#ui'), uix=uic.getContext('2d');

/* audio graph */
let AC=null, srcNode=null, gainNode=null;
function ensureAudio(){
  if(AC)return true;
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    srcNode=AC.createMediaElementSource(video);
    gainNode=AC.createGain();
    gainNode.gain.value=P.muteSource?0:P.volume;
    srcNode.connect(gainNode);
    gainNode.connect(AC.destination);
    return true;
  }catch(e){ AC=null; return false; }
}
function applyVolume(){
  const g=P.muteSource?0:P.volume;
  if(gainNode) gainNode.gain.value=g; else video.volume=clamp(g,0,1);
}

/* layer factories ----------------------------------------------------------*/
function videoLayer(){
  return {id:'video',type:'video',name:'Video',visible:true,locked:false,opacity:1,blend:'source-over'};
}
function newText(x,y){
  return {id:uid(),type:'text',name:'Text',visible:true,locked:false,opacity:1,blend:'source-over',
    start:0,end:0,text:'New text',x:x==null?.5:x,y:y==null?.5:y,
    size:Math.round((P.outH||1080)*.07),font:'Inter, system-ui, sans-serif',weight:700,italic:false,
    color:'#ffffff',align:'center',valign:'middle',line:1.2,track:0,rot:0,
    strokeW:0,strokeC:'#000000',shadow:false,shadowBlur:12,shadowC:'#000000',shadowX:0,shadowY:2,
    boxOn:false,boxC:'#000000',boxA:.55,boxPad:14,boxR:6};
}
function newBox(x,y,w,h){
  return {id:uid(),type:'box',name:'Shape',visible:true,locked:false,opacity:1,blend:'source-over',
    start:0,end:0,x:x==null?.25:x,y:y==null?.25:y,w:w==null?.5:w,h:h==null?.2:h,
    color:'#000000',radius:0,strokeW:0,strokeC:'#ffffff',rot:0};
}
function newImage(img,name){
  const ar=img.naturalWidth/img.naturalHeight;
  let w=.5,h=(.5*(P.outW/ar))/P.outH;
  return {id:uid(),type:'image',name:name||'Image',visible:true,locked:false,opacity:1,blend:'source-over',
    start:0,end:0,x:.25,y:.25,w:w,h:h,rot:0,_img:img,_src:null};
}
function layerAt(id){return P.layers.find(l=>l.id===id)||null;}
function selLayer(){return S.sel?layerAt(S.sel):null;}
function overlays(){return P.layers.filter(l=>l.type!=='video');}

/* ---------- 3. media loading --------------------------------------------- */
async function pickVideo(){
  if(FSA){
    try{
      const [h]=await window.showOpenFilePicker({multiple:false,types:[{description:'Video',
        accept:{'video/*':['.mp4','.m4v','.webm','.mov','.ogv','.mkv','.avi']}}]});
      const f=await h.getFile();
      loadFile(f,h);
      return;
    }catch(e){ if(e && e.name==='AbortError')return; }
  }
  $('#fInput').click();
}
$('#fInput').addEventListener('change',e=>{
  const f=e.target.files[0]; if(f)loadFile(f,null); e.target.value='';
});

async function loadFile(file,handle,keep){   // keep: edits a Quick save left out of the file
  if(!file)return;
  if(!/^video\//.test(file.type) && !['mp4','webm','mov','m4v','mkv','avi','ogv'].includes(extOf(file.name))){
    toast('That does not look like a video file.','err'); return;
  }
  if(S.url)URL.revokeObjectURL(S.url);
  S.file=file; S.handle=handle||null; S.url=URL.createObjectURL(file);
  S.ready=false; S.thumbs=[]; S.peaks=null; S.hasAudio=null;   // null: not known yet
  S.detFps=null;
  $('#tlStatus').textContent='reading media…';
  video.src=S.url;
  try{ await once(video,'loadedmetadata',20000); }
  catch(err){
    toast('Could not read this file. The browser may not support its codec (mkv/avi usually fail).','err',6000);
    $('#tlStatus').textContent=''; return;
  }
  S.dur=isFinite(video.duration)?video.duration:0;
  S.vw=video.videoWidth; S.vh=video.videoHeight;
  if(!S.vw||!S.vh){toast('No video track found in that file.','err');return;}

  // every load starts unedited: an edit carried over would be done to the file a second time
  P.outW=S.vw; P.outH=S.vh;
  P.crop={x:0,y:0,w:S.vw,h:S.vh};
  P.tr=Object.assign({},DEF_TR);
  P.adj=Object.assign({},DEF_ADJ);
  P.trimIn=0; P.trimOut=S.dur;
  P.speed=1; P.volume=1; P.muteSource=false;
  P.layers=[videoLayer()];
  S.sel='video';
  if(keep){
    P.layers.unshift(...keep.layers);
    if(keep.trim)[P.trimIn,P.trimOut]=keep.trim.map(t=>Math.min(t,S.dur));
  }
  S.dirty=!!keep; tellShell();
  S.ready=true;
  video.currentTime=P.trimIn||0;
  applyVolume(); applySpeed();

  $('#emptyState').style.display='none';
  const chip=$('#fileChip'); chip.classList.add('on');
  chip.querySelector('.nm').textContent=file.name;
  chip.querySelector('.meta').textContent=S.vw+'×'+S.vh+' · '+fmtDur(S.dur)+' · '+fmtBytes(file.size);
  $('#btnQuick').disabled=!S.handle;
  $('#btnQuick').title=S.handle?'Re-encode and overwrite '+file.name
    :'Only available when the file was opened through "Open video" (File System Access API)';

  resizeCanvases(); zoomFit(); rebuildTracks(); syncAll(); renderLayers();
  await detectFps();
  scheduleRender();
  buildFilmstrip();
  buildWaveform(file);
  $('#tlStatus').textContent='';
}

/* fps estimate via requestVideoFrameCallback -------------------------------*/
async function detectFps(){
  if(!('requestVideoFrameCallback' in HTMLVideoElement.prototype))return;
  return new Promise(res=>{
    const times=[]; let n=0; const wasMuted=video.muted;
    video.muted=true;
    const start=video.currentTime;
    const cb=(now,meta)=>{
      times.push(meta.mediaTime); n++;
      if(n<12 && !video.paused){ video.requestVideoFrameCallback(cb); }
      else finish();
    };
    let done=false;
    function finish(){
      if(done)return; done=true;
      video.pause(); video.muted=wasMuted; video.currentTime=start;
      const d=[];
      for(let i=1;i<times.length;i++){const dt=times[i]-times[i-1]; if(dt>0.001&&dt<0.5)d.push(dt);}
      if(d.length>3){
        d.sort((a,b)=>a-b);
        const med=d[Math.floor(d.length/2)];
        const f=Math.round(1/med*1000)/1000;
        const common=[23.976,24,25,29.97,30,48,50,59.94,60,90,120];
        let best=common.reduce((a,c)=>Math.abs(c-f)<Math.abs(a-f)?c:a,common[0]);
        if(Math.abs(best-f)>2) best=Math.round(f);
        S.detFps=best;
        P.fps=Math.round(best*1000)/1000;
        syncAll(); drawRuler(); updateTC();
      }
      res();
    }
    video.play().then(()=>{video.requestVideoFrameCallback(cb);setTimeout(finish,1400);})
      .catch(()=>{done=true;res();});
  });
}

/* filmstrip ----------------------------------------------------------------*/
async function buildFilmstrip(){
  if(!S.dur||!S.url)return;
  const v=document.createElement('video');
  v.src=S.url; v.muted=true; v.preload='auto'; v.playsInline=true;
  try{ await once(v,'loadeddata',20000);}catch(e){return;}
  const th=42, tw=Math.max(24,Math.round(th*(S.vw/S.vh)));
  S.thumbW=tw;
  const count=clamp(Math.round(S.dur/ (S.dur>240?6:S.dur>60?2.5:1)),8,90);
  const list=[];
  for(let i=0;i<count;i++){
    const t=(i+.5)*(S.dur/count);
    try{
      v.currentTime=Math.min(t,Math.max(0,S.dur-0.05));
      await once(v,'seeked',6000);
      const c=document.createElement('canvas'); c.width=tw; c.height=th;
      c.getContext('2d').drawImage(v,0,0,tw,th);
      list.push({t,c});
    }catch(e){ break; }
    if(i%5===0){S.thumbs=list.slice();drawFilmstrip();}
  }
  S.thumbs=list; drawFilmstrip();
  v.removeAttribute('src'); v.load();
}

/* waveform -----------------------------------------------------------------*/
async function buildWaveform(file){
  if(!file)return;
  if(file.size>420*1024*1024){ $('#tlStatus').textContent='file too large for waveform'; setTimeout(()=>$('#tlStatus').textContent='',2600); return; }
  try{
    $('#tlStatus').textContent='decoding audio…';
    const ab=await file.arrayBuffer();
    const ac=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1024,44100);
    const buf=await ac.decodeAudioData(ab);
    const N=3000, peaks=new Float32Array(N*2);
    const chs=Math.min(buf.numberOfChannels,2);
    const len=buf.length, per=len/N;
    const data=[]; for(let c=0;c<chs;c++)data.push(buf.getChannelData(c));
    for(let i=0;i<N;i++){
      let mn=0,mx=0;
      const s=Math.floor(i*per), e=Math.min(len,Math.floor((i+1)*per));
      const step=Math.max(1,Math.floor((e-s)/900));
      for(let j=s;j<e;j+=step){
        for(let c=0;c<chs;c++){const v=data[c][j]; if(v<mn)mn=v; if(v>mx)mx=v;}
      }
      peaks[i*2]=mn; peaks[i*2+1]=mx;
    }
    S.peaks=peaks; S.hasAudio=true;
    rebuildTracks(); drawWave();
  }catch(e){
    S.hasAudio=!!(video.mozHasAudio||video.webkitAudioDecodedByteCount>0||(video.audioTracks&&video.audioTracks.length));
    rebuildTracks();
  }
  $('#tlStatus').textContent='';
}
