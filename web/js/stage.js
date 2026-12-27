'use strict';
/* ---------- 4. compositor ------------------------------------------------ */
function resizeCanvases(){
  const cropMode=S.tool==='crop';
  const w=cropMode?S.vw:(P.outW||S.vw||640), h=cropMode?S.vh:(P.outH||S.vh||360);
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
  if(uic.width!==w||uic.height!==h){uic.width=w;uic.height=h;}
  applyZoom();
  $('#stageInfo').textContent=(P.outW||0)+'×'+(P.outH||0)+(cropMode?'  · crop view '+S.vw+'×'+S.vh:'');
}
function filterString(){
  const a=P.adj, f=[];
  if(a.bri!==100)f.push('brightness('+(a.bri/100)+')');
  if(a.con!==100)f.push('contrast('+(a.con/100)+')');
  if(a.sat!==100)f.push('saturate('+(a.sat/100)+')');
  if(a.hue)f.push('hue-rotate('+a.hue+'deg)');
  if(a.blur)f.push('blur('+a.blur+'px)');
  if(a.gray)f.push('grayscale('+(a.gray/100)+')');
  if(a.sepia)f.push('sepia('+(a.sepia/100)+')');
  if(a.invert)f.push('invert('+(a.invert/100)+')');
  return f.length?f.join(' '):'none';
}
/* where the cropped source lands inside the output frame */
function destRect(){
  const cw=P.crop.w||S.vw||1, ch=P.crop.h||S.vh||1;
  const ow=P.outW||cw, oh=P.outH||ch;
  let dw,dh;
  if(P.fit==='stretch'){ dw=ow; dh=oh; }
  else{
    const s=(P.fit==='cover')?Math.max(ow/cw,oh/ch):Math.min(ow/cw,oh/ch);
    dw=cw*s; dh=ch*s;
  }
  dw*=P.tr.scale; dh*=P.tr.scale;
  return {dx:(ow-dw)/2+P.tr.x, dy:(oh-dh)/2+P.tr.y, dw, dh};
}
function drawVideoInto(g,src){
  const r=destRect(), ow=P.outW, oh=P.outH;
  g.save();
  g.filter=filterString();
  g.translate(ow/2+P.tr.x, oh/2+P.tr.y);
  if(P.tr.rot)g.rotate(P.tr.rot*Math.PI/180);
  g.scale(P.tr.flipH?-1:1, P.tr.flipV?-1:1);
  try{
    g.drawImage(src, P.crop.x,P.crop.y,P.crop.w,P.crop.h, -r.dw/2,-r.dh/2, r.dw,r.dh);
  }catch(e){ if(src!==video)throw e; }   // an export must not quietly leave the picture out
  g.restore();
}
function layerActive(l,t){
  if(!l.visible)return false;
  const s=l.start||0, e=(l.end&&l.end>s)?l.end:Infinity;
  return t>=s-1e-6 && t<=e+1e-6;
}
function textLines(l){return String(l.text==null?'':l.text).split('\n');}
function textMetrics(g,l){
  g.save(); applyFont(g,l);
  const lines=textLines(l);
  let w=0; lines.forEach(s=>{w=Math.max(w,g.measureText(s).width);});
  const lh=l.size*l.line;
  g.restore();
  return {w,h:lines.length*lh,lh,lines};
}
function applyFont(g,l){
  g.font=(l.italic?'italic ':'')+(l.weight||400)+' '+l.size+'px '+l.font;
  if('letterSpacing' in g)g.letterSpacing=(l.track||0)+'px';
  g.textBaseline='alphabetic';
}
function drawText(g,l){
  const px=l.x*P.outW, py=l.y*P.outH;
  const m=textMetrics(g,l);
  g.save();
  g.globalAlpha=l.opacity;
  g.globalCompositeOperation=l.blend||'source-over';
  g.translate(px,py);
  if(l.rot)g.rotate(l.rot*Math.PI/180);
  applyFont(g,l);
  g.textAlign=l.align;
  const top=-m.h/2;
  if(l.boxOn){
    const pad=l.boxPad;
    let bx = l.align==='center'?-m.w/2 : l.align==='right'?-m.w : 0;
    roundRect(g,bx-pad,top-pad,m.w+pad*2,m.h+pad*2,l.boxR);
    g.globalAlpha=l.opacity*l.boxA; g.fillStyle=l.boxC; g.fill();
    g.globalAlpha=l.opacity;
  }
  if(l.shadow){g.shadowColor=l.shadowC;g.shadowBlur=l.shadowBlur;g.shadowOffsetX=l.shadowX;g.shadowOffsetY=l.shadowY;}
  m.lines.forEach((s,i)=>{
    const yy=top+m.lh*(i+1)-m.lh*.24;
    if(l.strokeW>0){g.lineWidth=l.strokeW*2;g.strokeStyle=l.strokeC;g.lineJoin='round';g.strokeText(s,0,yy);}
    g.fillStyle=l.color; g.fillText(s,0,yy);
  });
  g.restore();
  const bx = l.align==='center'?px-m.w/2 : l.align==='right'?px-m.w : px;
  l._bb={x:bx,y:py-m.h/2,w:m.w,h:m.h};
}
function roundRect(g,x,y,w,h,r){
  r=Math.min(r||0,Math.abs(w)/2,Math.abs(h)/2);
  g.beginPath();
  g.moveTo(x+r,y); g.lineTo(x+w-r,y); g.quadraticCurveTo(x+w,y,x+w,y+r);
  g.lineTo(x+w,y+h-r); g.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  g.lineTo(x+r,y+h); g.quadraticCurveTo(x,y+h,x,y+h-r);
  g.lineTo(x,y+r); g.quadraticCurveTo(x,y,x+r,y); g.closePath();
}
function drawBox(g,l){
  const x=l.x*P.outW,y=l.y*P.outH,w=l.w*P.outW,h=l.h*P.outH;
  g.save();
  g.globalAlpha=l.opacity; g.globalCompositeOperation=l.blend||'source-over';
  g.translate(x+w/2,y+h/2); if(l.rot)g.rotate(l.rot*Math.PI/180); g.translate(-w/2,-h/2);
  roundRect(g,0,0,w,h,l.radius);
  g.fillStyle=l.color; g.fill();
  if(l.strokeW>0){g.lineWidth=l.strokeW;g.strokeStyle=l.strokeC;g.stroke();}
  g.restore();
  l._bb={x,y,w,h};
}
function drawImg(g,l){
  const x=l.x*P.outW,y=l.y*P.outH,w=l.w*P.outW,h=l.h*P.outH;
  l._bb={x,y,w,h};
  if(!l._img)return;
  g.save();
  g.globalAlpha=l.opacity; g.globalCompositeOperation=l.blend||'source-over';
  g.translate(x+w/2,y+h/2); if(l.rot)g.rotate(l.rot*Math.PI/180);
  try{ g.drawImage(l._img,-w/2,-h/2,w,h); }catch(e){}
  g.restore();
}
/* full composite of one frame into a 2d context sized outW x outH */
function composite(g,t,src=video){
  g.save();
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; g.filter='none';
  g.fillStyle=P.bg; g.fillRect(0,0,P.outW,P.outH);
  const vl=P.layers.find(l=>l.type==='video');
  if(vl&&vl.visible)drawVideoInto(g,src);
  for(let i=P.layers.length-1;i>=0;i--){
    const l=P.layers[i];
    if(l.type==='video')continue;
    if(!layerActive(l,t))continue;
    if(l.type==='text')drawText(g,l);
    else if(l.type==='box')drawBox(g,l);
    else if(l.type==='image')drawImg(g,l);
  }
  g.restore();
}
/* main draw ---------------------------------------------------------------*/
let rafPending=false;
function scheduleRender(){
  if(rafPending)return; rafPending=true;
  requestAnimationFrame(()=>{rafPending=false;drawAll();});
}
function drawAll(){
  if(!S.ready)return;
  if(S.tool==='crop'){ drawCropView(); }
  else{ composite(ctx,video.currentTime); drawOverlay(); }
  updateTC(); positionPlayhead();
}
function drawCropView(){
  ctx.save();
  ctx.fillStyle='#0b0e13'; ctx.fillRect(0,0,S.vw,S.vh);
  ctx.filter=filterString();
  try{ctx.drawImage(video,0,0,S.vw,S.vh);}catch(e){}
  ctx.restore();
  // overlay dimming + handles
  const c=S.cropDraft||P.crop;
  uix.clearRect(0,0,S.vw,S.vh);
  uix.save();
  uix.fillStyle='rgba(6,9,13,.68)';
  uix.beginPath();
  uix.rect(0,0,S.vw,S.vh);
  uix.rect(c.x,c.y,c.w,c.h);
  uix.fill('evenodd');
  uix.strokeStyle='#4cc9d6'; uix.lineWidth=Math.max(1,2/S.zoom); uix.strokeRect(c.x,c.y,c.w,c.h);
  // thirds
  uix.globalAlpha=.35; uix.lineWidth=Math.max(1,1/S.zoom);
  for(let i=1;i<3;i++){
    uix.beginPath();uix.moveTo(c.x+c.w*i/3,c.y);uix.lineTo(c.x+c.w*i/3,c.y+c.h);uix.stroke();
    uix.beginPath();uix.moveTo(c.x,c.y+c.h*i/3);uix.lineTo(c.x+c.w,c.y+c.h*i/3);uix.stroke();
  }
  uix.globalAlpha=1;
  const hs=Math.max(6,10/S.zoom);
  uix.fillStyle='#4cc9d6';
  cropHandles(c).forEach(p=>uix.fillRect(p.x-hs/2,p.y-hs/2,hs,hs));
  uix.restore();
}
function cropHandles(c){
  return [
    {k:'nw',x:c.x,y:c.y},{k:'n',x:c.x+c.w/2,y:c.y},{k:'ne',x:c.x+c.w,y:c.y},
    {k:'e',x:c.x+c.w,y:c.y+c.h/2},{k:'se',x:c.x+c.w,y:c.y+c.h},
    {k:'s',x:c.x+c.w/2,y:c.y+c.h},{k:'sw',x:c.x,y:c.y+c.h},{k:'w',x:c.x,y:c.y+c.h/2}
  ];
}
function drawOverlay(){
  uix.clearRect(0,0,uic.width,uic.height);
  const k=1/S.zoom;
  if(S.guides){
    uix.save();
    uix.strokeStyle='rgba(255,255,255,.22)'; uix.lineWidth=k;
    for(let i=1;i<3;i++){
      uix.beginPath();uix.moveTo(P.outW*i/3,0);uix.lineTo(P.outW*i/3,P.outH);uix.stroke();
      uix.beginPath();uix.moveTo(0,P.outH*i/3);uix.lineTo(P.outW,P.outH*i/3);uix.stroke();
    }
    uix.strokeStyle='rgba(240,169,43,.4)'; uix.setLineDash([8*k,6*k]);
    uix.strokeRect(P.outW*.05,P.outH*.05,P.outW*.9,P.outH*.9);
    uix.strokeRect(P.outW*.1,P.outH*.1,P.outW*.8,P.outH*.8);
    uix.restore();
  }
  const l=selLayer();
  if(!l||l.type==='video'||!l._bb)return;
  if(!layerActive(l,video.currentTime))return;
  const b=l._bb;
  uix.save();
  uix.strokeStyle='#4cc9d6'; uix.lineWidth=1.5*k; uix.setLineDash([5*k,4*k]);
  uix.strokeRect(b.x,b.y,b.w,b.h);
  uix.setLineDash([]);
  const hs=9*k;
  uix.fillStyle='#4cc9d6';
  handlesFor(l).forEach(p=>uix.fillRect(p.x-hs/2,p.y-hs/2,hs,hs));
  uix.restore();
}
function handlesFor(l){
  const b=l._bb; if(!b)return [];
  if(l.type==='text')return [{k:'se',x:b.x+b.w,y:b.y+b.h}];
  return [{k:'nw',x:b.x,y:b.y},{k:'ne',x:b.x+b.w,y:b.y},{k:'sw',x:b.x,y:b.y+b.h},{k:'se',x:b.x+b.w,y:b.y+b.h}];
}

/* ---------- viewport zoom / pan ------------------------------------------ */
function applyZoom(){
  const st=$('#stage');
  st.style.width=cv.width+'px'; st.style.height=cv.height+'px';
  st.style.transform='translate(-50%,-50%) translate('+S.pan.x+'px,'+S.pan.y+'px) scale('+S.zoom+')';
  cv.style.width=cv.width+'px'; cv.style.height=cv.height+'px';
  uic.style.width=cv.width+'px'; uic.style.height=cv.height+'px';
  $('#zLbl').textContent=Math.round(S.zoom*100)+'%';
}
function zoomFit(){
  const vp=$('#viewport').getBoundingClientRect();
  if(!cv.width||!cv.height)return;
  S.zoom=Math.min((vp.width-56)/cv.width,(vp.height-56)/cv.height);
  S.zoom=clamp(S.zoom,.02,8); S.pan={x:0,y:0}; applyZoom();
}
function zoomBy(f,cx,cy){
  const old=S.zoom;
  S.zoom=clamp(S.zoom*f,.02,16);
  if(cx!=null){
    const vp=$('#viewport').getBoundingClientRect();
    const ox=cx-vp.left-vp.width/2-S.pan.x, oy=cy-vp.top-vp.height/2-S.pan.y;
    const r=S.zoom/old;
    S.pan.x-=ox*(r-1); S.pan.y-=oy*(r-1);
  }
  applyZoom();
}

/* ---------- transport ----------------------------------------------------- */
function applySpeed(){
  video.playbackRate=clamp(P.speed,.0625,16);
  try{
    video.preservesPitch=P.preservePitch;
    video.mozPreservesPitch=P.preservePitch;
    video.webkitPreservesPitch=P.preservePitch;
  }catch(e){}
}
function seek(t){
  if(!S.ready)return;
  video.currentTime=clamp(t,0,Math.max(0,S.dur-1e-4));
  scheduleRender();
}
/* resolves once the frame at t is actually decoded — resolves immediately if
   we are already there, since no 'seeked' event would ever fire */
function seekTo(t){
  t=clamp(t,0,Math.max(0,S.dur-1e-4));
  if(Math.abs(video.currentTime-t)<1e-3)return Promise.resolve();
  video.currentTime=t;
  return once(video,'seeked',8000).catch(()=>{});
}
function stepFrames(n){
  pause();
  seek(video.currentTime + n/(P.fps||30));
}
function play(){
  if(!S.ready||S.playing)return;
  ensureAudio();
  if(AC&&AC.state==='suspended')AC.resume();
  if(video.currentTime>=P.trimOut-1e-3)video.currentTime=P.trimIn;
  applySpeed();
  video.play().then(()=>{
    S.playing=true; $('#tPlay').textContent='❚❚'; loop();
  }).catch(e=>toast('Playback blocked: '+e.message,'err'));
}
function pause(){
  if(!S.playing){video.pause();return;}
  video.pause(); S.playing=false; $('#tPlay').textContent='▶';
}
function togglePlay(){S.playing?pause():play();}
function loop(){
  if(!S.playing)return;
  if(video.currentTime>=P.trimOut-1e-3){ pause(); video.currentTime=P.trimOut; drawAll(); return; }
  drawAll();
  requestAnimationFrame(loop);
}
function updateTC(){
  $('#tcNow').textContent=fmtTC(video.currentTime,P.fps);
  $('#tcDur').textContent=fmtTC(S.dur,P.fps);
  $('#frNow').textContent=Math.round(video.currentTime*P.fps);
}
video.addEventListener('seeked',()=>{if(!S.playing)scheduleRender();});
video.addEventListener('loadeddata',()=>scheduleRender());
video.addEventListener('ended',()=>{pause();});
