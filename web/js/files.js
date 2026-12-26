'use strict';
async function saveAs(blob,name,fmt){
  try{
    const h=await window.showSaveFilePicker({suggestedName:name,
      types:[{description:fmt.e.toUpperCase()+' video',accept:{[fmt.m.split(';')[0]]:['.'+fmt.e]}}]});
    const w=await h.createWritable(); await w.write(blob); await w.close();
    toast('Saved '+h.name+' · '+fmtBytes(blob.size),'ok',5000);
  }catch(e){
    if(e&&e.name==='AbortError')return;
    download(blob,name); toast('Save dialog unavailable — downloaded instead.','warn');
  }
}
async function overwriteFile(blob,fmt){
  if(!S.handle){ download(blob,baseOf(S.file.name)+'_edit.'+fmt.e); toast('No file handle — downloaded instead.','warn'); return; }
  const srcExt=extOf(S.file.name);
  if(srcExt!==fmt.e && !confirm('The original is .'+srcExt+' but the encoder produced .'+fmt.e+
    '.\n\nOverwriting will leave a '+fmt.e.toUpperCase()+' stream inside a file named .'+srcExt+
    ', which some players will refuse. Continue anyway?')) return;
  try{
    const perm=await S.handle.queryPermission({mode:'readwrite'});
    if(perm!=='granted'){
      const req=await S.handle.requestPermission({mode:'readwrite'});
      if(req!=='granted'){toast('Write permission denied.','err');return;}
    }
    const w=await S.handle.createWritable();
    await w.write(blob); await w.close();
    const f=await S.handle.getFile();
    toast('Overwrote '+f.name+' · '+fmtBytes(f.size),'ok',5000);
    await loadFile(f,S.handle,true);
  }catch(e){
    toast('Could not write the file: '+(e.message||e),'err',6000);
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
    '<div class="hint" style="margin-top:14px">Export records the composited canvas in real time, so a two-minute clip takes about two minutes. '+
    (FSA?'Quick save and Save as… write straight to disk.':'This browser has the File System Access API disabled, so files download instead of writing in place — in Brave, turn on <b>brave://flags/#file-system-access-api</b>.')+
    '</div></div><div class="mf"><button class="btn primary" id="hpClose">Close</button></div>',
    m=>{m.querySelector('#hpClose').onclick=closeModal;});
}
$('#btnHelp').onclick=showHelp;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#scrim').classList.contains('on')&&!S.exporting)closeModal();});
