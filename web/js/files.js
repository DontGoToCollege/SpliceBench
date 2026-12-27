'use strict';
/* Save through the program's own Save dialog, and report only once the file is really written. */
async function saveDownload(blob,name){
  const shell=window.chrome&&chrome.webview;
  const a=document.createElement('a');
  const url=a.href=URL.createObjectURL(blob); a.download=name;
  const state=new Promise(res=>{
    if(!shell)return setTimeout(res,1500,'completed');   // a plain browser does not say
    const h=e=>{ if(e.data.type==='download'&&e.data.url===url){shell.removeEventListener('message',h);res(e.data.state);} };
    shell.addEventListener('message',h);
  });
  document.body.appendChild(a); a.click(); a.remove();
  const end=await state;
  URL.revokeObjectURL(url);
  if(end==='completed')toast('Exported '+name+' · '+fmtBytes(blob.size),'ok',5000);
  else if(end==='cancelled')toast('Export cancelled — nothing was saved.','warn');
  else toast('Export failed: '+name+' could not be written.','err',8000);
}
/* createWritable only replaces the file when close() succeeds, so a failure leaves the old one as it was */
async function writeHandle(h,blob){
  const w=await h.createWritable();
  try{ await w.write(blob); await w.close(); }
  catch(e){ try{await w.abort();}catch(x){} throw e; }
  const f=await h.getFile();
  if(f.size!==blob.size)throw new Error('only '+fmtBytes(f.size)+' of '+fmtBytes(blob.size)+' reached the disk');
  return f;
}
async function saveAs(blob,name,fmt){
  // In the program, its own Save dialog: the browser's picker empties an existing file the moment it is picked,
  // so a write that then failed would lose it.
  if(window.chrome&&chrome.webview)return saveDownload(blob,name);
  let h;
  try{
    h=await window.showSaveFilePicker({suggestedName:name,
      types:[{description:fmt.e.toUpperCase()+' video',accept:{['video/'+fmt.e]:['.'+fmt.e]}}]});
  }catch(e){
    if(e&&e.name==='AbortError')return toast('Export cancelled — nothing was saved.','warn');
    return saveDownload(blob,name);   // the picker is not allowed long after the click
  }
  try{ await writeHandle(h,blob); toast('Exported '+h.name+' · '+fmtBytes(blob.size),'ok',5000); }
  catch(e){ toast('Export failed: could not write '+h.name+' ('+e.message+').','err',8000); }
}
async function overwriteFile(blob,fmt,file,handle,{whole,t0,speed}){
  if(!handle){ toast('No file handle — saving a copy instead.','warn'); return saveDownload(blob,baseOf(file.name)+'_edit.'+fmt.e); }
  const srcExt=extOf(file.name);
  if(srcExt!==fmt.e && !confirm('The original is .'+srcExt+' but the encoder produced .'+fmt.e+
    '.\n\nOverwriting will leave a '+fmt.e.toUpperCase()+' stream inside a file named .'+srcExt+
    ', which some players will refuse. Continue anyway?')) return toast('Export cancelled — nothing was saved.','warn');
  try{
    const f=await writeHandle(handle,blob);
    toast('Exported over '+f.name+' · '+fmtBytes(f.size),'ok',5000);
    if(S.handle!==handle)return;
    // The edits are in the file now. Only what the export left out stays: hidden layers, and the trim under "Whole clip".
    const at=t=>t&&Math.max(0,(t-t0)/speed);
    const layers=P.layers.filter(l=>l.type!=='video'&&!l.visible).map(l=>Object.assign({},l,{start:at(l.start),end:at(l.end)}));
    const trim=whole&&(P.trimIn>0||P.trimOut<S.dur)&&[P.trimIn/speed,P.trimOut/speed];
    await loadFile(f,handle,layers.length||trim?{layers,trim}:null);
  }catch(e){
    toast('Export failed: could not write the file ('+(e.message||e)+').','err',8000);
  }
}
$('#btnExport').onclick=()=>openExport(false);
$('#btnQuick').onclick=()=>{
  if(!S.handle)return toast('Quick save needs the file opened through "Open video" (or dropped in on Chrome/Edge).','warn',5000);
  openExport(true);
};
$('#btnFrame').onclick=()=>{
  if(!S.ready)return toast('Load a video first.','warn');
  const c=document.createElement('canvas'); c.width=P.outW; c.height=P.outH;
  composite(c.getContext('2d'),video.currentTime);
  c.toBlob(b=>{download(b,baseOf(S.file.name)+'_'+fmtTC(video.currentTime,P.fps).replace(/:/g,'-')+'.png');
    toast('Frame saved as PNG.','ok');},'image/png');
};

/* ---------- project file --------------------------------------------------*/
function saveProject(){
  if(!S.ready)return toast('Load a video first.','warn');
  const data=JSON.parse(JSON.stringify(P,(k,v)=>k==='_img'||k==='_bb'?undefined:v));
  data.app='splice-bench'; data.version=VERSION;
  data.source={name:S.file?S.file.name:'',size:S.file?S.file.size:0,w:S.vw,h:S.vh,dur:S.dur};
  download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),
    baseOf(S.file?S.file.name:'edit')+'.splice');
  S.dirty=false; tellShell();
  toast('Edit saved. Open the same video, then "Open edit" to restore it.','ok',5000);
}
$('#btnProjSave').onclick=saveProject;
$('#btnProjOpen').onclick=()=>$('#fProj').click();
$('#fProj').addEventListener('change',e=>{
  const f=e.target.files[0]; e.target.value='';
  if(!f)return;
  const fr=new FileReader();
  fr.onload=()=>{
    try{
      const d=JSON.parse(fr.result);
      if(d.app!=='splice-bench')throw new Error('not a Splice Bench edit file');
      if(!S.ready)return toast('Load the video first, then open the edit.','warn',5000);
      if(d.source&&d.source.name&&S.file&&d.source.name!==S.file.name)
        toast('Heads up: this edit was made for "'+d.source.name+'".','warn',5000);
      Object.keys(d).forEach(k=>{ if(k in P) P[k]=d[k]; });
      P.layers=(d.layers||[]).map(l=>{
        if(l.type==='image'&&l._src){const img=new Image();img.src=l._src;l._img=img;img.onload=scheduleRender;}
        return l;
      });
      if(!P.layers.some(l=>l.type==='video'))P.layers.push(videoLayer());
      S.sel='video';
      applySpeed(); applyVolume(); resizeCanvases(); zoomFit();
      rebuildTracks(); renderLayers(); syncAll(); scheduleRender();
      toast('Edit restored.','ok');
    }catch(err){ toast('Could not read that edit file: '+err.message,'err',5000); }
  };
  fr.readAsText(f);
});

/* ---------- help ----------------------------------------------------------*/
function showHelp(){
  const K=[
    ['Space','Play / pause'],['← / →','Step one frame'],['Shift + ← / →','Jump one second'],
    ['Home / End','Go to trim in / out'],['I / O','Mark trim in / out'],
    ['V','Select tool'],['C','Crop tool'],['T','Text tool'],['B','Shape tool'],
    ['+ / −','Zoom viewer'],['0','Fit to window'],['1','Zoom 100%'],
    ['Space + drag','Pan the viewer'],['Ctrl + wheel','Zoom viewer or timeline'],
    ['Delete','Remove selected layer'],['Double-click text','Jump to its editor'],
    ['Ctrl + S','Save edit file'],['Ctrl + Shift + S','Open export dialog']
  ];
  openModal('<h3>Keyboard</h3><div class="mb"><div class="keys">'+
    K.map(k=>'<kbd>'+k[0]+'</kbd><div>'+k[1]+'</div>').join('')+'</div>'+
    '<div class="hint" style="margin-top:14px">Export draws and encodes every frame, so it can take several times as long as the clip plays. '+
    (FSA?'Quick save and Save as… write straight to disk.':'This browser has the File System Access API disabled, so files download instead of writing in place — in Brave, turn on <b>brave://flags/#file-system-access-api</b>.')+
    '</div></div><div class="mf"><button class="btn primary" id="hpClose">Close</button></div>',
    m=>{m.querySelector('#hpClose').onclick=closeModal;});
}
$('#btnHelp').onclick=showHelp;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#scrim').classList.contains('on')&&!S.exporting)closeModal();});
