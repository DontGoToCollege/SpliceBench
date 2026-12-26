'use strict';
/* ---------- 5. timeline --------------------------------------------------- */
const ROW_V=48, ROW_L=26, ROW_A=44, RULER=24;
let trackDefs=[];
function rebuildTracks(){
  const heads=$('#tlHeads'), inner=$('#tlInner');
  trackDefs=[];
  trackDefs.push({kind:'ruler',h:RULER});
  overlays().forEach(l=>trackDefs.push({kind:'layer',h:ROW_L,layer:l}));
  trackDefs.push({kind:'video',h:ROW_V});
  if(S.hasAudio)trackDefs.push({kind:'audio',h:ROW_A});

  heads.innerHTML=''; 
  Array.from(inner.querySelectorAll('.trow,.ruler')).forEach(n=>n.remove());
  trackDefs.forEach(t=>{
    const hd=document.createElement('div');
    hd.className='thead'; hd.style.height=t.h+'px';
    if(t.kind==='ruler'){hd.innerHTML='<span class="tag">TC</span><span class="nm" style="color:#5d6878">'+(P.fps||30)+' fps</span>';}
    else if(t.kind==='video'){hd.innerHTML='<span class="tag">V1</span><span class="nm">Video</span>';
      hd.onclick=()=>select('video');}
    else if(t.kind==='audio'){hd.innerHTML='<span class="tag">A1</span><span class="nm">Audio</span><span class="mute'+(P.muteSource?' off':'')+'">'+(P.muteSource?'✕':'♪')+'</span>';
      hd.querySelector('.mute').onclick=e=>{e.stopPropagation();P.muteSource=!P.muteSource;applyVolume();rebuildTracks();syncAll();};}
    else{
      const ic=t.layer.type==='text'?'T':t.layer.type==='image'?'IMG':'▭';
      hd.innerHTML='<span class="tag">'+ic+'</span><span class="nm"></span>';
      hd.querySelector('.nm').textContent=t.layer.name;
      if(S.sel===t.layer.id)hd.classList.add('sel');
      hd.onclick=()=>select(t.layer.id);
    }
    heads.appendChild(hd);

    const row=document.createElement('div');
    row.className=t.kind==='ruler'?'ruler':'trow';
    row.style.height=t.h+'px';
    row.dataset.kind=t.kind;
    if(t.layer)row.dataset.layer=t.layer.id;
    inner.appendChild(row);
  });
  // playhead must stay last child for z-order
  inner.appendChild($('#playhead'));
  layoutTimeline();
}
function totalW(){return Math.max(200,(S.dur||1)*S.pps);}
function layoutTimeline(){
  const inner=$('#tlInner');
  const w=totalW();
  inner.style.width=w+'px';
  Array.from(inner.children).forEach(n=>{if(n.id!=='playhead')n.style.width=w+'px';});
  drawRuler(); drawFilmstrip(); drawWave(); drawClips(); positionPlayhead();
  $('#lblIn').textContent=fmtTC(P.trimIn,P.fps);
  $('#lblOut').textContent=fmtTC(P.trimOut,P.fps);
  $('#lblRange').textContent=fmtDur(Math.max(0,P.trimOut-P.trimIn));
}
function rowEl(kind,id){
  return $('#tlInner').querySelector(id?'.trow[data-layer="'+id+'"]':(kind==='ruler'?'.ruler':'.trow[data-kind="'+kind+'"]'));
}
/* Timeline canvases only cover the visible window (+ margin) so that a long
   clip at high zoom does not need a 200 000px canvas. The context is
   translated so every draw routine can keep using absolute timeline pixels. */
function viewWindow(){
  const sc=$('#tlScroll');
  const tw=totalW();
  const x0=Math.max(0,Math.floor(sc.scrollLeft-240));
  const w=Math.max(1,Math.min(tw-x0,(sc.clientWidth||800)+480));
  return {x0,w,x1:x0+w};
}
function fitCanvas(row,h){
  let c=row.querySelector('canvas');
  if(!c){c=document.createElement('canvas');row.appendChild(c);}
  const {x0,w,x1}=viewWindow();
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(c.width!==Math.floor(w*dpr)||c.height!==Math.floor(h*dpr)){
    c.width=Math.max(1,Math.floor(w*dpr)); c.height=Math.floor(h*dpr);
  }
  c.style.width=w+'px'; c.style.height=h+'px'; c.style.left=x0+'px';
  const g=c.getContext('2d');
  g.setTransform(dpr,0,0,dpr,0,0);
  g.clearRect(0,0,w,h);
  g.translate(-x0,0);
  return {g,w,h,x0,x1};
}
function niceStep(pps){
  const targets=[1/60,1/30,.1,.2,.5,1,2,5,10,15,30,60,120,300,600,1800,3600];
  for(const t of targets){ if(t*pps>=64)return t; }
  return 3600;
}
function drawRuler(){
  const row=rowEl('ruler'); if(!row)return;
  const {g,h,x0,x1}=fitCanvas(row,RULER);
  g.fillStyle='#1b212c'; g.fillRect(x0,0,x1-x0,h);
  const step=niceStep(S.pps);
  g.strokeStyle='#36415380'; g.lineWidth=1;
  g.fillStyle='#7c8798'; g.font='10px ui-monospace,monospace'; g.textBaseline='middle';
  const sub=step/(step>=1?(step>=10?5:4):2);
  const tA=Math.max(0,Math.floor(x0/S.pps/sub)*sub), tB=Math.min(S.dur+step,x1/S.pps+sub);
  for(let t=tA;t<=tB;t+=sub){
    const x=Math.round(t*S.pps)+.5;
    const major=Math.abs(t/step-Math.round(t/step))<1e-6;
    g.beginPath(); g.moveTo(x,major?6:h-6); g.lineTo(x,h); 
    g.strokeStyle=major?'#4a5768':'#2c3644'; g.stroke();
    if(major&&t<=S.dur+1e-6) g.fillText(step<1?t.toFixed(2)+'s':fmtTC(t,P.fps).slice(3),x+4,9);
  }
  // trim shading + handles
  Array.from(row.querySelectorAll('.trimzone,.trimh')).forEach(n=>n.remove());
  const mk=(cls,l,wd)=>{const d=document.createElement('div');d.className=cls;d.style.left=l+'px';if(wd!=null)d.style.width=wd+'px';row.appendChild(d);return d;};
  if(P.trimIn>0)mk('trimzone',0,P.trimIn*S.pps);
  if(P.trimOut<S.dur)mk('trimzone',P.trimOut*S.pps,Math.max(0,(S.dur-P.trimOut)*S.pps));
  const hi=mk('trimh i',P.trimIn*S.pps-4); hi.dataset.h='in'; hi.title='Trim in';
  const ho=mk('trimh o',P.trimOut*S.pps-5); ho.dataset.h='out'; ho.title='Trim out';
}
function drawFilmstrip(){
  const row=rowEl('video'); if(!row)return;
  const {g,h,x0,x1}=fitCanvas(row,ROW_V);
  const end=S.dur*S.pps;
  g.fillStyle='#141a23'; g.fillRect(x0,0,x1-x0,h);
  const pad=3, th=h-pad*2;
  if(S.thumbs.length&&S.vh){
    const tw=Math.max(16,Math.round(th*(S.vw/S.vh)));
    g.save(); g.beginPath(); g.rect(x0,pad,x1-x0,th); g.clip();
    for(let x=Math.floor(x0/tw)*tw;x<Math.min(x1,end);x+=tw){
      const t=(x+tw/2)/S.pps;
      let best=S.thumbs[0],bd=1e9;
      for(const th2 of S.thumbs){const d=Math.abs(th2.t-t);if(d<bd){bd=d;best=th2;}}
      try{g.drawImage(best.c,x,pad,tw,th);}catch(e){}
      g.strokeStyle='#0e1116'; g.lineWidth=1; g.beginPath();g.moveTo(x+.5,pad);g.lineTo(x+.5,pad+th);g.stroke();
    }
    g.restore();
  }else{
    g.fillStyle='#233444'; g.fillRect(x0,pad,Math.min(x1,end)-x0,th);
    g.fillStyle='#5d6878'; g.font='11px system-ui'; g.fillText('building filmstrip…',x0+8,h/2+4);
  }
  g.strokeStyle='#3c5568'; g.strokeRect(.5,pad+.5,end-1,th-1);
  g.fillStyle='rgba(6,9,13,.62)';
  if(P.trimIn>0)g.fillRect(x0,0,Math.max(0,P.trimIn*S.pps-x0),h);
  if(P.trimOut<S.dur)g.fillRect(Math.max(x0,P.trimOut*S.pps),0,x1,h);
}
function drawWave(){
  const row=rowEl('audio'); if(!row)return;
  const {g,h,x0,x1}=fitCanvas(row,ROW_A);
  const end=S.dur*S.pps, mid=h/2;
  g.fillStyle='#141a23'; g.fillRect(x0,0,x1-x0,h);
  if(S.peaks){
    const N=S.peaks.length/2;
    g.fillStyle=P.muteSource?'#3d4654':'#4cc9d6';
    for(let x=x0;x<Math.min(x1,end);x++){
      const i=Math.min(N-1,Math.max(0,Math.floor(x/end*N)));
      const mn=S.peaks[i*2], mx=S.peaks[i*2+1];
      const y1=mid-mx*(mid-3), y2=mid-mn*(mid-3);
      g.fillRect(x,y1,1,Math.max(1,y2-y1));
    }
    g.strokeStyle='#2c3644'; g.beginPath();g.moveTo(x0,mid+.5);g.lineTo(Math.min(x1,end),mid+.5);g.stroke();
  }else{
    g.fillStyle='#5d6878'; g.font='11px system-ui';
    g.fillText(S.hasAudio?'audio track (waveform unavailable)':'no audio',x0+8,mid+4);
  }
  g.fillStyle='rgba(6,9,13,.62)';
  if(P.trimIn>0)g.fillRect(x0,0,Math.max(0,P.trimIn*S.pps-x0),h);
  if(P.trimOut<S.dur)g.fillRect(Math.max(x0,P.trimOut*S.pps),0,x1,h);
}
function drawClips(){
  overlays().forEach(l=>{
    const row=rowEl('layer',l.id); if(!row)return;
    row.innerHTML='';
    const s=l.start||0, e=(l.end&&l.end>s)?l.end:S.dur;
    const clip=document.createElement('div');
    clip.className='clip'+(S.sel===l.id?' sel':'');
    clip.style.left=(s*S.pps)+'px';
    clip.style.width=Math.max(8,(e-s)*S.pps)+'px';
    if(l.type==='text')clip.style.background='linear-gradient(#3a3450,#2b2740)',clip.style.borderColor='#544b74';
    if(l.type==='image')clip.style.background='linear-gradient(#2f4438,#24352c)',clip.style.borderColor='#3f6350';
    const lbl=document.createElement('span'); lbl.className='lbl';
    lbl.textContent=l.type==='text'?(String(l.text||'').split('\n')[0]||l.name):l.name;
    clip.appendChild(lbl);
    const hl=document.createElement('div'); hl.className='hh l'; hl.dataset.edge='l';
    const hr=document.createElement('div'); hr.className='hh r'; hr.dataset.edge='r';
    clip.appendChild(hl); clip.appendChild(hr);
    clip.dataset.layer=l.id;
    if(!l.visible)clip.style.opacity='.4';
    row.appendChild(clip);
  });
}
function positionPlayhead(){
  const ph=$('#playhead');
  ph.style.left=(video.currentTime*S.pps)+'px';
  if(S.playing){
    const sc=$('#tlScroll'), x=video.currentTime*S.pps;
    if(x<sc.scrollLeft+20||x>sc.scrollLeft+sc.clientWidth-40)
      sc.scrollLeft=Math.max(0,x-sc.clientWidth*.35);
  }
}
let tlScrollRaf=false;
function onTlScroll(){
  const sc=$('#tlScroll');
  $('#tlHeads').scrollTop=sc.scrollTop;
  if(tlScrollRaf)return; tlScrollRaf=true;
  requestAnimationFrame(()=>{ tlScrollRaf=false; drawRuler(); drawFilmstrip(); drawWave(); });
}
function tlZoom(f){
  const sc=$('#tlScroll');
  const anchor=(sc.scrollLeft+sc.clientWidth/2)/S.pps;
  S.pps=clamp(S.pps*f,2,4000);
  layoutTimeline();
  sc.scrollLeft=Math.max(0,anchor*S.pps-sc.clientWidth/2);
}
function tlFit(){
  const sc=$('#tlScroll');
  if(!S.dur)return;
  S.pps=clamp((sc.clientWidth-16)/S.dur,2,4000);
  layoutTimeline(); sc.scrollLeft=0;
}
