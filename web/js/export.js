'use strict';
/* ---------- 8. export ----------------------------------------------------- */
function openExport(overwrite){
  if(S.exporting)return;
  if(!S.ready)return toast('Load a video first.','warn');
  const fs=FORMATS;
  if(!fs.length)return toast('This PC cannot encode video (WebCodecs is unavailable).','err');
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
    '<div class="ctrl"><label>Frame rate</label><div class="body"><input type="number" id="exFps" value="'+P.fps+'" min="1" max="120" step="any" style="flex:1;width:auto"></div></div>'+
    '<div class="ctrl"><label>Range</label><div class="body"><select id="exRange">'+
      '<option value="trim">Trimmed '+fmtTC(P.trimIn,P.fps)+' → '+fmtTC(P.trimOut,P.fps)+'</option>'+
      '<option value="all">Whole clip</option></select></div></div>'+
    '<div class="ctrl"><label>Audio</label><div class="body"><label class="chk"><input type="checkbox" id="exAudio"'+(S.hasAudio!==false&&!P.muteSource?' checked':'')+(S.hasAudio!==false?'':' disabled')+'> Include audio</label></div></div>'+
    '<div class="readout" style="margin-top:10px">'+
      '<b>output</b> '+P.outW+'×'+P.outH+'<br><b>runtime</b> ~'+fmtDur(dur)+
      '<br><b>method</b> frame by frame — every frame is drawn and encoded, which can take several times the runtime'+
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
      const run=async target=>{
        const i=parseInt(m.querySelector('#exFmt').value,10);
        const opts={
          fmt:fs[i],
          q:parseFloat(m.querySelector('#exQ').value),
          fps:clamp(parseFloat(m.querySelector('#exFps').value)||30,1,120),
          whole:m.querySelector('#exRange').value==='all',
          audio:m.querySelector('#exAudio').checked,
          target
        };
        m.querySelector('#exProgWrap').style.display='';
        m.querySelector('#exGo').disabled=true;
        const sa=m.querySelector('#exSaveAs'); if(sa)sa.disabled=true;
        if(target==='overwrite'){
          // ask now: the browser only allows it right after a click, and encoding takes longer than that
          try{ if(await S.handle.requestPermission({mode:'readwrite'})!=='granted')throw new Error('write permission denied'); }
          catch(e){ closeModal(); return toast('Export failed: cannot write the original file ('+e.message+').','err',6000); }
          if(!m.querySelector('#exGo'))return;   // cancelled meanwhile
        }
        doExport(opts);
      };
      m.querySelector('#exGo').onclick=()=>run(overwrite?'overwrite':'download');
      if(m.querySelector('#exSaveAs'))m.querySelector('#exSaveAs').onclick=()=>run('saveas');
    });
  if(overwrite&&!canOver){
    toast('Quick save needs the file opened through "Open video".','warn');
  }
}
let exAbort=false;
function abortExport(){ exAbort=true; }
function exProg(p,msg){
  const b=$('#exProg'), s=$('#exStat');
  if(b)b.style.width=Math.round(p*100)+'%';
  if(s&&msg)s.textContent=msg;
}
async function doExport(o){
  if(S.exporting)return;
  S.exporting=true; exAbort=false;
  const wasTool=S.tool, file=S.file, handle=S.handle, url=S.url;
  if(S.tool==='crop')setTool('select');
  pause();
  let src=null;
  try{
    const t0=o.whole?0:P.trimIn, t1=o.whole?S.dur:P.trimOut, speed=clamp(P.speed,.0625,16);
    if(!(t1-t0>0))throw new Error('the length of this video is unknown, so there is nothing to export');
    const count=Math.max(1,Math.round((t1-t0)/speed*o.fps));
    const width=P.outW-P.outW%2, height=P.outH-P.outH%2;   // the encoders need even sizes
    for(const l of P.layers){
      if(l._img)await l._img.decode().catch(()=>{throw new Error('the picture in layer "'+l.name+'" could not be read');});
    }
    let sound=null;
    if(o.audio){ exProg(0,'reading sound…'); sound=await renderSound(t0,t1,speed,count/o.fps); }
    // a video element of its own, so nothing done to the preview can change what is exported
    src=document.createElement('video'); src.muted=true; src.preload='auto';
    const loaded=once(src,'loadeddata',30000); src.src=url; await loaded;
    // aim a little into each frame: WebM times are rounded to a millisecond
    const into=.25/(S.detFps||P.fps||30);
    const blob=await encodeMovie({
      fmt:o.fmt,width,height,fps:o.fps,count,sound,
      bitrate:clamp(Math.round(width*height*o.fps*o.q),500e3,80e6),
      progress:exProg, cancelled:()=>exAbort,
      draw:async(k,g)=>{
        const t=t0+k*speed/o.fps;
        const at=Math.max(0,Math.min(t+into,S.dur-.001)), shown=P.layers.some(l=>l.type==='video'&&l.visible);
        if(shown)await seekExact(src,at);
        composite(g,t,src);
        if(shown)checkFrame(src,at);
      }
    });
    S.exporting=false; closeModal();
    const name=baseOf(file?file.name:'video')+'_edit.'+o.fmt.e;
    if(o.target==='overwrite')      await overwriteFile(blob,o.fmt,file,handle,{whole:o.whole,t0,speed});
    else if(o.target==='saveas')    await saveAs(blob,name,o.fmt);
    else                            await saveDownload(blob,name);
  }catch(err){
    if(err.message===CANCELLED){ toast('Export cancelled.','warn'); closeModal(); }
    else{ exProg(0,'failed: '+err.message); toast('Export failed: '+(err&&err.message||err),'err',8000); }
  }
  S.exporting=false;
  if(src){ src.removeAttribute('src'); src.load(); }
  if(wasTool==='crop')setTool('crop');
  scheduleRender();
}
