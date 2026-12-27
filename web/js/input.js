'use strict';
/* ---------- 6. interaction ------------------------------------------------ */
/* stage coordinates */
function stagePos(e){
  const r=uic.getBoundingClientRect();
  return {x:(e.clientX-r.left)*(uic.width/r.width), y:(e.clientY-r.top)*(uic.height/r.height)};
}
function hitLayer(p){
  for(const l of P.layers){
    if(l.type==='video'||!l.visible||l.locked)continue;
    if(!layerActive(l,video.currentTime))continue;
    const b=l._bb; if(!b)continue;
    if(p.x>=b.x-4&&p.x<=b.x+b.w+4&&p.y>=b.y-4&&p.y<=b.y+b.h+4)return l;
  }
  return null;
}
function hitHandle(p){
  const l=selLayer(); if(!l||l.type==='video')return null;
  const k=12/S.zoom;
  for(const h of handlesFor(l)){
    if(Math.abs(p.x-h.x)<k&&Math.abs(p.y-h.y)<k)return h.k;
  }
  return null;
}
uic.addEventListener('mousedown',e=>{
  if(!S.ready)return;
  if(e.button===1||S.spaceDown){startPan(e);return;}
  if(e.button!==0)return;
  const p=stagePos(e);

  if(S.tool==='crop'){ cropMouseDown(e,p); return; }
  if(S.tool==='text'){
    const l=newText(p.x/P.outW,p.y/P.outH);
    P.layers.unshift(l); select(l.id); setTool('select');
    rebuildTracks(); renderLayers(); syncAll(); scheduleRender(); markDirty();
    return;
  }
  if(S.tool==='box'){
    const l=newBox(p.x/P.outW,p.y/P.outH,0,0);
    P.layers.unshift(l); select(l.id);
    S.drag={mode:'draw',l,ox:p.x,oy:p.y};
    rebuildTracks(); renderLayers();
    bindDrag(e); return;
  }
  const h=hitHandle(p);
  if(h){
    const l=selLayer();
    S.drag={mode:'resize',k:h,l,start:{x:p.x,y:p.y},orig:JSON.parse(JSON.stringify({x:l.x,y:l.y,w:l.w,h:l.h,size:l.size})),bb:Object.assign({},l._bb)};
    bindDrag(e); return;
  }
  const l=hitLayer(p);
  if(l){
    select(l.id);
    S.drag={mode:'move',l,start:{x:p.x,y:p.y},orig:{x:l.x,y:l.y}};
    bindDrag(e);
  }else{
    select('video');
  }
});
uic.addEventListener('dblclick',e=>{
  const l=hitLayer(stagePos(e));
  if(l&&l.type==='text'){ select(l.id); showTab('layer'); const ta=$('#txt_text'); if(ta){ta.focus();ta.select();} }
});
uic.addEventListener('mousemove',e=>{
  if(S.drag)return;
  const p=stagePos(e);
  if(S.tool==='crop'){
    const c=S.cropDraft||P.crop; const k=12/S.zoom;
    let cur='default';
    for(const h of cropHandles(c)){
      if(Math.abs(p.x-h.x)<k&&Math.abs(p.y-h.y)<k){
        cur=({n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize',nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize'})[h.k];break;
      }
    }
    if(cur==='default'&&p.x>c.x&&p.x<c.x+c.w&&p.y>c.y&&p.y<c.y+c.h)cur='move';
    uic.style.cursor=cur; return;
  }
  if(S.tool==='text'){uic.style.cursor='text';return;}
  if(S.tool==='box'){uic.style.cursor='crosshair';return;}
  const h=hitHandle(p);
  uic.style.cursor=h?({nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize'})[h]||'pointer'
    :(hitLayer(p)?'move':'default');
});
function bindDrag(e){
  e.preventDefault();
  const mm=ev=>dragMove(ev), mu=()=>{document.removeEventListener('mousemove',mm);document.removeEventListener('mouseup',mu);dragEnd();};
  document.addEventListener('mousemove',mm); document.addEventListener('mouseup',mu);
}
function dragMove(e){
  const d=S.drag; if(!d)return;
  const p=stagePos(e);
  if(d.mode==='pan'){
    S.pan.x=d.px+(e.clientX-d.cx); S.pan.y=d.py+(e.clientY-d.cy); applyZoom(); return;
  }
  if(d.mode==='crop'){ cropDragMove(p,e); return; }
  if(d.mode==='draw'){
    const l=d.l;
    l.x=Math.min(d.ox,p.x)/P.outW; l.y=Math.min(d.oy,p.y)/P.outH;
    l.w=Math.abs(p.x-d.ox)/P.outW; l.h=Math.abs(p.y-d.oy)/P.outH;
    scheduleRender(); return;
  }
  const l=d.l; if(!l)return;
  if(d.mode==='move'){
    let nx=d.orig.x+(p.x-d.start.x)/P.outW, ny=d.orig.y+(p.y-d.start.y)/P.outH;
    if(e.shiftKey){ if(Math.abs(p.x-d.start.x)>Math.abs(p.y-d.start.y))ny=d.orig.y; else nx=d.orig.x; }
    l.x=Math.round(nx*10000)/10000; l.y=Math.round(ny*10000)/10000;
  }else if(d.mode==='resize'){
    if(l.type==='text'){
      const dy=(p.y-d.start.y);
      const f=clamp(1+dy/Math.max(20,d.bb.h),.1,20);
      l.size=Math.max(6,Math.round(d.orig.size*f));
    }else{
      const b=d.bb; let x=b.x,y=b.y,w=b.w,h=b.h;
      if(d.k.includes('e'))w=p.x-b.x;
      if(d.k.includes('s'))h=p.y-b.y;
      if(d.k.includes('w')){w=b.x+b.w-p.x;x=p.x;}
      if(d.k.includes('n')){h=b.y+b.h-p.y;y=p.y;}
      if(e.shiftKey&&b.w&&b.h){const ar=b.w/b.h; if(Math.abs(w/ar)>Math.abs(h))h=w/ar; else w=h*ar;}
      if(w<4){w=4;} if(h<4){h=4;}
      l.x=x/P.outW;l.y=y/P.outH;l.w=w/P.outW;l.h=h/P.outH;
    }
  }
  scheduleRender(); syncAll();
}
function dragEnd(){
  const d=S.drag; S.drag=null;
  if(!d)return;
  if(d.mode==='draw'){
    const l=d.l;
    if(l.w*P.outW<6||l.h*P.outH<6){ l.w=.3;l.h=.15; }
    setTool('select'); rebuildTracks(); renderLayers();
  }
  if(d.mode==='crop'){ commitCrop(); }
  markDirty(); syncAll(); scheduleRender();
}
function startPan(e){
  e.preventDefault();
  S.drag={mode:'pan',cx:e.clientX,cy:e.clientY,px:S.pan.x,py:S.pan.y};
  $('#viewport').classList.add('grabbing');
  const mm=ev=>dragMove(ev), mu=()=>{document.removeEventListener('mousemove',mm);document.removeEventListener('mouseup',mu);S.drag=null;$('#viewport').classList.remove('grabbing');};
  document.addEventListener('mousemove',mm); document.addEventListener('mouseup',mu);
}
$('#viewport').addEventListener('mousedown',e=>{
  if(e.target===uic)return;
  if(e.button===1||e.button===0&&S.spaceDown)startPan(e);
});
$('#viewport').addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey){e.preventDefault();zoomBy(e.deltaY<0?1.12:1/1.12,e.clientX,e.clientY);}
  else{e.preventDefault();S.pan.x-=e.deltaX;S.pan.y-=e.deltaY;applyZoom();}
},{passive:false});

/* crop tool ---------------------------------------------------------------*/
function cropMouseDown(e,p){
  const c=S.cropDraft||Object.assign({},P.crop);
  S.cropDraft=c;
  const k=12/S.zoom; let k2=null;
  for(const h of cropHandles(c)){ if(Math.abs(p.x-h.x)<k&&Math.abs(p.y-h.y)<k){k2=h.k;break;} }
  if(k2)S.drag={mode:'crop',k:k2,start:p,orig:Object.assign({},c)};
  else if(p.x>c.x&&p.x<c.x+c.w&&p.y>c.y&&p.y<c.y+c.h)S.drag={mode:'crop',k:'move',start:p,orig:Object.assign({},c)};
  else S.drag={mode:'crop',k:'new',start:p,orig:Object.assign({},c)};
  bindDrag(e);
}
function cropDragMove(p,e){
  const d=S.drag, o=d.orig; let c=S.cropDraft;
  const dx=p.x-d.start.x, dy=p.y-d.start.y;
  if(d.k==='move'){
    c.x=clamp(o.x+dx,0,S.vw-o.w); c.y=clamp(o.y+dy,0,S.vh-o.h); c.w=o.w; c.h=o.h;
  }else if(d.k==='new'){
    c.x=Math.max(0,Math.min(d.start.x,p.x)); c.y=Math.max(0,Math.min(d.start.y,p.y));
    c.w=Math.min(S.vw-c.x,Math.abs(dx)); c.h=Math.min(S.vh-c.y,Math.abs(dy));
  }else{
    let x=o.x,y=o.y,w=o.w,h=o.h;
    if(d.k.includes('e'))w=o.w+dx;
    if(d.k.includes('s'))h=o.h+dy;
    if(d.k.includes('w')){x=o.x+dx;w=o.w-dx;}
    if(d.k.includes('n')){y=o.y+dy;h=o.h-dy;}
    if(e.shiftKey){const ar=o.w/o.h; if(Math.abs(w/ar)>Math.abs(h))h=w/ar;else w=h*ar;}
    x=clamp(x,0,S.vw-8); y=clamp(y,0,S.vh-8);
    c.x=x;c.y=y;c.w=clamp(w,8,S.vw-x);c.h=clamp(h,8,S.vh-y);
  }
  c.x=Math.round(c.x);c.y=Math.round(c.y);c.w=Math.round(c.w);c.h=Math.round(c.h);
  drawCropView(); syncAll();
}
function commitCrop(){
  if(!S.cropDraft)return;
  const c=S.cropDraft;
  if(c.w<8||c.h<8){S.cropDraft=Object.assign({},P.crop);drawCropView();return;}
  P.crop={x:c.x,y:c.y,w:c.w,h:c.h};
}
function setTool(t){
  const prev=S.tool;
  if(prev==='crop'&&t!=='crop'){ commitCrop(); S.cropDraft=null; }
  S.tool=t;
  $$('.tool').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
  if(t==='crop'){ S.cropDraft=Object.assign({},P.crop); showTab('transform'); }
  resizeCanvases();
  if(prev!==t&&(prev==='crop'||t==='crop'))zoomFit();
  scheduleRender();
}
$$('.tool').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));

/* timeline interaction ----------------------------------------------------*/
const tlScroll=$('#tlScroll');
tlScroll.addEventListener('mousedown',e=>{
  if(!S.ready)return;
  const inner=$('#tlInner'), r=inner.getBoundingClientRect();
  const toT=x=>clamp((x-r.left)/S.pps,0,S.dur);
  const trim=e.target.closest('.trimh');
  if(trim){
    e.preventDefault();
    const which=trim.dataset.h;
    const mv=ev=>{
      const t=toT(ev.clientX);
      if(which==='in')P.trimIn=Math.min(t,P.trimOut-1/(P.fps||30));
      else P.trimOut=Math.max(t,P.trimIn+1/(P.fps||30));
      layoutTimeline(); syncAll(); markDirty();
    };
    const up=()=>{document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);};
    document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);
    return;
  }
  const clip=e.target.closest('.clip');
  if(clip){
    e.preventDefault();
    const l=layerAt(clip.dataset.layer); if(!l)return;
    select(l.id);
    const edge=e.target.dataset.edge;
    const t0=toT(e.clientX);
    const s0=l.start||0, e0=(l.end&&l.end>s0)?l.end:S.dur;
    const mv=ev=>{
      const dt=toT(ev.clientX)-t0;
      if(edge==='l'){ l.start=clamp(s0+dt,0,e0-.05); }
      else if(edge==='r'){ l.end=clamp(e0+dt,(l.start||0)+.05,S.dur); }
      else { const d=e0-s0; l.start=clamp(s0+dt,0,S.dur-d); l.end=l.start+d; }
      drawClips(); syncAll(); markDirty();
    };
    const up=()=>{document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);scheduleRender();};
    document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);
    return;
  }
  // scrub
  pause();
  const mv=ev=>{seek(toT(ev.clientX));};
  mv(e);
  const up=()=>{document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);};
  document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);
});
tlScroll.addEventListener('scroll',onTlScroll,{passive:true});
tlScroll.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey){e.preventDefault();tlZoom(e.deltaY<0?1.2:1/1.2);}
},{passive:false});

/* timeline height grip ----------------------------------------------------*/
$('#tlGrip').addEventListener('mousedown',e=>{
  e.preventDefault();
  const y0=e.clientY, h0=$('#timeline').getBoundingClientRect().height;
  const mv=ev=>{
    const h=clamp(h0+(y0-ev.clientY),120,Math.max(160,window.innerHeight-260));
    document.documentElement.style.setProperty('--tl',h+'px');
  };
  const up=()=>{document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);
    layoutTimeline();zoomFit();};
  document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);
});

/* keyboard ---------------------------------------------------------------- */
function typing(){
  const a=document.activeElement;
  return a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.tagName==='SELECT'||a.isContentEditable);
}
document.addEventListener('keydown',e=>{
  if(S.exporting)return;   // no edits under an export that is running
  if(e.code==='Space'&&!typing()){S.spaceDown=true;uic.style.cursor='grab';}
  const k=e.key;
  if((e.ctrlKey||e.metaKey)&&k.toLowerCase()==='s'){e.preventDefault();e.shiftKey?openExport():saveProject();return;}
  if(typing())return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  switch(k){
    case ' ': e.preventDefault(); togglePlay(); break;
    case 'ArrowLeft': e.preventDefault(); stepFrames(e.shiftKey?-(P.fps||30):-1); break;
    case 'ArrowRight': e.preventDefault(); stepFrames(e.shiftKey?(P.fps||30):1); break;
    case 'Home': pause(); seek(P.trimIn); break;
    case 'End': pause(); seek(P.trimOut-1/(P.fps||30)); break;
    case 'i': case 'I': markIn(); break;
    case 'o': case 'O': markOut(); break;
    case 'v': case 'V': setTool('select'); break;
    case 'c': case 'C': setTool('crop'); break;
    case 't': case 'T': setTool('text'); break;
    case 'b': case 'B': setTool('box'); break;
    case '+': case '=': zoomBy(1.2); break;
    case '-': case '_': zoomBy(1/1.2); break;
    case '0': zoomFit(); break;
    case '1': S.zoom=1; S.pan={x:0,y:0}; applyZoom(); break;
    case 'Delete': case 'Backspace': deleteLayer(); break;
    case '?': showHelp(); break;
  }
});
document.addEventListener('keyup',e=>{if(e.code==='Space'){S.spaceDown=false;uic.style.cursor='default';}});

/* drag & drop -------------------------------------------------------------*/
const vp=$('#viewport');
['dragenter','dragover'].forEach(ev=>vp.addEventListener(ev,e=>{e.preventDefault();vp.classList.add('drop');}));
['dragleave','drop'].forEach(ev=>vp.addEventListener(ev,e=>{e.preventDefault();if(ev==='dragleave'&&e.relatedTarget&&vp.contains(e.relatedTarget))return;vp.classList.remove('drop');}));
vp.addEventListener('drop',async e=>{
  const items=e.dataTransfer.items;
  if(FSA&&items&&items[0]&&items[0].getAsFileSystemHandle){
    try{
      const h=await items[0].getAsFileSystemHandle();
      if(h&&h.kind==='file'){const f=await h.getFile();
        if(/^image\//.test(f.type))return addImageFile(f);
        return loadFile(f,h);}
    }catch(err){}
  }
  const f=e.dataTransfer.files[0];
  if(!f)return;
  if(/^image\//.test(f.type))addImageFile(f); else loadFile(f,null);
});
