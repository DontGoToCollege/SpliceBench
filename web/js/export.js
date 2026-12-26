'use strict';
/* ---------- 8. export ----------------------------------------------------- */
function formats(){
  const c=[
    {l:'MP4 · H.264 + AAC',m:'video/mp4;codecs=avc1.42E01E,mp4a.40.2',e:'mp4'},
    {l:'MP4 · H.264',m:'video/mp4;codecs=avc1.42E01E',e:'mp4'},
    {l:'MP4 (browser default)',m:'video/mp4',e:'mp4'},
    {l:'WebM · VP9 + Opus',m:'video/webm;codecs=vp9,opus',e:'webm'},
    {l:'WebM · VP8 + Opus',m:'video/webm;codecs=vp8,opus',e:'webm'},
    {l:'WebM · AV1 + Opus',m:'video/webm;codecs=av01.0.05M.08,opus',e:'webm'},
    {l:'WebM (browser default)',m:'video/webm',e:'webm'}
  ];
  if(!window.MediaRecorder)return [];
  const out=[], seen={};
  c.forEach(f=>{
    try{ if(MediaRecorder.isTypeSupported(f.m)&&!seen[f.l]){seen[f.l]=1;out.push(f);} }catch(e){}
  });
  return out;
}
function openExport(overwrite){
  if(!S.ready)return toast('Load a video first.','warn');
  const fs=formats();
  if(!fs.length)return toast('This browser cannot record video (MediaRecorder unavailable).','err');
  const srcExt=extOf(S.file?S.file.name:'');
  let def=fs.findIndex(f=>f.e===srcExt);
  if(def<0)def=0;
  const dur=(P.trimOut-P.trimIn)/Math.max(.0625,P.speed);
  const canOver=!!S.handle;
  openModal(
    '<h3>'+(overwrite?'Quick save — overwrite original':'Export video')+'</h3><div class="mb">'+
    (overwrite?'<div class="hint" style="color:#f0a92b;margin-top:0">This replaces <b>'+(S.file?S.file.name:'')+'</b> on disk with a re-encoded copy. There is no undo.</div>':'')+
    '<div class="ctrl"><label>Format</label><div class="body"><select id="exFmt">'+
      fs.map((f,i)=>'<option value="'+i+'"'+(i===def?' selected':'')+'>'+f.l+'</option>').join('')+
    '</select></div></div>'+
    '<div class="ctrl"><label>Quality</label><div class="body"><select id="exQ">'+
      '<option value="0.06">Draft (small)</option><option value="0.12" selected>Standard</option>'+
      '<option value="0.22">High</option><option value="0.4">Maximum</option></select></div></div>'+
    '<div class="ctrl"><label>Frame rate</label><div class="body"><input type="number" id="exFps" value="'+Math.round(P.fps)+'" min="1" max="120" style="flex:1;width:auto"></div></div>'+
    '<div class="ctrl"><label>Range</label><div class="body"><select id="exRange">'+
      '<option value="trim">Trimmed '+fmtTC(P.trimIn,P.fps)+' → '+fmtTC(P.trimOut,P.fps)+'</option>'+
      '<option value="all">Whole clip</option></select></div></div>'+
    '<div class="ctrl"><label>Audio</label><div class="body"><label class="chk"><input type="checkbox" id="exAudio"'+(S.hasAudio&&!P.muteSource?' checked':'')+(S.hasAudio?'':' disabled')+'> Include audio</label></div></div>'+
    '<div class="ctrl"><label>Monitor</label><div class="body"><label class="chk"><input type="checkbox" id="exMute" checked> Silence speakers while recording</label></div></div>'+
    '<div class="readout" style="margin-top:10px">'+
      '<b>output</b> '+P.outW+'×'+P.outH+'<br><b>runtime</b> ~'+fmtDur(dur)+
      '<br><b>method</b> real-time capture — encoding takes about as long as the clip plays'+
      (P.speed!==1?'<br><b>speed</b> '+P.speed+'× is baked in':'')+
    '</div>'+
    '<div id="exProgWrap" style="display:none"><div class="prog"><i id="exProg"></i></div>'+
      '<div class="readout" id="exStat">starting…</div></div>'+
    '</div><div class="mf">'+
      '<button class="btn" id="exCancel">Cancel</button>'+
      (overwrite?'<button class="btn warn" id="exGo">Overwrite file</button>'
        :'<button class="btn" id="exSaveAs"'+(FSA?'':' disabled title="Needs File System Access API"')+'>Save as…</button>'+
         '<button class="btn primary" id="exGo">Download</button>')+
    '</div>',
    m=>{
      m.querySelector('#exCancel').onclick=()=>{ if(S.exporting)abortExport(); else closeModal(); };
      const run=target=>{
        const i=parseInt(m.querySelector('#exFmt').value,10);
        const opts={
          fmt:fs[i],
          q:parseFloat(m.querySelector('#exQ').value),
          fps:clamp(parseInt(m.querySelector('#exFps').value,10)||30,1,120),
          whole:m.querySelector('#exRange').value==='all',
          audio:m.querySelector('#exAudio').checked,
          silence:m.querySelector('#exMute').checked,
          target
        };
        m.querySelector('#exProgWrap').style.display='';
        m.querySelector('#exGo').disabled=true;
        const sa=m.querySelector('#exSaveAs'); if(sa)sa.disabled=true;
        doExport(opts);
      };
      m.querySelector('#exGo').onclick=()=>run(overwrite?'overwrite':'download');
      if(m.querySelector('#exSaveAs'))m.querySelector('#exSaveAs').onclick=()=>run('saveas');
    });
  if(overwrite&&!canOver){
    toast('Quick save needs the file opened through "Open video".','warn');
  }
}
let REC=null, exAbort=false;
function abortExport(){ exAbort=true; try{REC&&REC.state!=='inactive'&&REC.stop();}catch(e){} }
function exProg(p,msg){
  const b=$('#exProg'), s=$('#exStat');
  if(b)b.style.width=Math.round(p*100)+'%';
  if(s&&msg)s.textContent=msg;
}
async function doExport(o){
  if(S.exporting)return;
  S.exporting=true; exAbort=false;
  const t0=o.whole?0:P.trimIn, t1=o.whole?S.dur:P.trimOut;
  const wasTool=S.tool;
  if(S.tool==='crop')setTool('select');
  pause();
  try{
    ensureAudio();
    if(AC&&AC.state==='suspended')await AC.resume();
    const px=P.outW*P.outH;
    const bitrate=clamp(Math.round(px*o.fps*o.q),500e3,80e6);
    const stream=cv.captureStream(o.fps);
    if(o.audio&&streamDest){
      streamDest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
    }
    if(o.silence&&gainNode&&AC){ try{gainNode.disconnect(AC.destination);monitorOn=false;}catch(e){} }
    const chunks=[];
    REC=new MediaRecorder(stream,{mimeType:o.fmt.m,videoBitsPerSecond:bitrate,audioBitsPerSecond:192000});
    REC.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
    const stopped=new Promise(res=>{REC.onstop=res;});

    await seekTo(t0);
    composite(ctx,video.currentTime);
    applySpeed();
    REC.start(200);
    await video.play();
    const span=(t1-t0);
    const tick=()=>{
      if(!S.exporting)return;
      composite(ctx,video.currentTime);
      const p=clamp((video.currentTime-t0)/Math.max(.001,span),0,1);
      exProg(p,'recording — '+fmtTC(video.currentTime,P.fps)+'  ('+Math.round(p*100)+'%)');
      if(exAbort||video.currentTime>=t1-1e-3||video.ended){
        video.pause();
        setTimeout(()=>{try{REC.state!=='inactive'&&REC.stop();}catch(e){}},260);
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await stopped;
    stream.getTracks().forEach(t=>{ if(t.kind==='video')t.stop(); });
    if(!monitorOn&&gainNode&&AC){ try{gainNode.connect(AC.destination);monitorOn=true;}catch(e){} }
    S.exporting=false;
    if(exAbort){ exProg(0,'cancelled'); toast('Export cancelled.','warn'); closeModal(); return; }
    exProg(1,'writing file…');
    const blob=new Blob(chunks,{type:o.fmt.m.split(';')[0]});
    const name=baseOf(S.file?S.file.name:'video')+'_edit.'+o.fmt.e;
    if(o.target==='overwrite')      await overwriteFile(blob,o.fmt);
    else if(o.target==='saveas')    await saveAs(blob,name,o.fmt);
    else                            { download(blob,name); toast('Exported '+name+' · '+fmtBytes(blob.size),'ok',5000); }
    closeModal();
  }catch(err){
    S.exporting=false;
    if(!monitorOn&&gainNode&&AC){try{gainNode.connect(AC.destination);monitorOn=true;}catch(e){}}
    exProg(0,'failed');
    toast('Export failed: '+(err&&err.message||err),'err',6000);
  }
  if(wasTool==='crop')setTool('crop');
  scheduleRender();
}
