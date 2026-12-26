'use strict';
/* ---------- layers panel -------------------------------------------------- */
function select(id){
  S.sel=id;
  renderLayers(); rebuildTracks(); syncAll(); scheduleRender();
  const l=selLayer();
  if(l&&l.type!=='video')showTab('layer');
}
function renderLayers(){
  const box=$('#layerList'); box.innerHTML='';
  P.layers.forEach(l=>{
    const d=document.createElement('div');
    d.className='lay'+(S.sel===l.id?' sel':'')+(l.visible?'':' hidden-l');
    const ic=l.type==='video'?'▶':l.type==='text'?'T':l.type==='image'?'▨':'▭';
    d.innerHTML='<span class="eye" title="Show / hide">'+(l.visible?'◉':'○')+'</span>'+
      '<span class="ic">'+ic+'</span><span class="nm"></span>'+
      (l.type!=='video'?'<span class="lk" title="Lock">'+(l.locked?'🔒':'')+'</span>':'');
    d.querySelector('.nm').textContent=l.name;
    d.onclick=()=>select(l.id);
    d.querySelector('.eye').onclick=e=>{e.stopPropagation();l.visible=!l.visible;renderLayers();drawClips();scheduleRender();markDirty();};
    const lk=d.querySelector('.lk');
    if(lk)lk.onclick=e=>{e.stopPropagation();l.locked=!l.locked;renderLayers();};
    d.ondblclick=e=>{
      e.stopPropagation();
      const n=prompt('Layer name',l.name); if(n){l.name=n;renderLayers();rebuildTracks();markDirty();}
    };
    box.appendChild(d);
  });
}
function moveLayer(dir){
  const l=selLayer(); if(!l||l.type==='video')return;
  const i=P.layers.indexOf(l), j=i+dir;
  if(j<0||j>=P.layers.length||P.layers[j].type==='video')return;
  P.layers.splice(i,1); P.layers.splice(j,0,l);
  renderLayers(); rebuildTracks(); scheduleRender(); markDirty();
}
function dupLayer(){
  const l=selLayer(); if(!l||l.type==='video')return;
  const c=Object.assign({},l); c.id=uid(); c.name=l.name+' copy';
  c.x=l.x+.02; c.y=l.y+.02;
  P.layers.splice(P.layers.indexOf(l),0,c);
  select(c.id); renderLayers(); rebuildTracks(); markDirty();
}
function deleteLayer(){
  const l=selLayer(); if(!l||l.type==='video')return;
  P.layers.splice(P.layers.indexOf(l),1);
  S.sel='video'; renderLayers(); rebuildTracks(); syncAll(); scheduleRender(); markDirty();
}
$('#layUp').onclick=()=>moveLayer(-1);
$('#layDown').onclick=()=>moveLayer(1);
$('#layDup').onclick=dupLayer;
$('#layDel').onclick=deleteLayer;
$('#addText').onclick=()=>{
  if(!S.ready)return toast('Load a video first.','warn');
  const l=newText(); P.layers.unshift(l); select(l.id); rebuildTracks(); renderLayers(); scheduleRender(); markDirty();
};
$('#addBox').onclick=()=>{
  if(!S.ready)return toast('Load a video first.','warn');
  const l=newBox(); P.layers.unshift(l); select(l.id); rebuildTracks(); renderLayers(); scheduleRender(); markDirty();
};
$('#addImg').onclick=()=>{if(!S.ready)return toast('Load a video first.','warn');$('#fImg').click();};
$('#fImg').addEventListener('change',e=>{const f=e.target.files[0];if(f)addImageFile(f);e.target.value='';});
function addImageFile(file){
  if(!S.ready)return toast('Load a video first.','warn');
  const fr=new FileReader();
  fr.onload=()=>{
    const img=new Image();
    img.onload=()=>{
      const l=newImage(img,file.name.replace(/\.[^.]+$/,''));
      l._src=fr.result;
      P.layers.unshift(l); select(l.id); rebuildTracks(); renderLayers(); scheduleRender(); markDirty();
    };
    img.src=fr.result;
  };
  fr.readAsDataURL(file);
}

/* ---------- 7. inspector controls ---------------------------------------- */
const CTRLS=[];
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;}
function addCtrl(parent,spec){
  const row=el('div','ctrl'+(spec.stack?' stack':''));
  if(spec.label!==false){row.appendChild(el('label',null,spec.label||''));}
  const body=el('div','body'); row.appendChild(body);
  let sync=()=>{};
  const fire=v=>{ spec.set(v); if(spec.after)spec.after(); scheduleRender(); markDirty(); };

  if(spec.type==='range'){
    const r=document.createElement('input'); r.type='range';
    r.min=spec.min; r.max=spec.max; r.step=spec.step||1;
    const n=document.createElement('input'); n.type='number';
    n.min=spec.min; n.max=spec.max; n.step=spec.step||1;
    body.appendChild(r); body.appendChild(n);
    r.oninput=()=>{n.value=r.value;fire(parseFloat(r.value));};
    n.onchange=()=>{const v=clamp(parseFloat(n.value)||0,spec.min,spec.max);n.value=v;r.value=v;fire(v);};
    sync=()=>{const v=spec.get(); if(v==null)return; r.value=v; n.value=Math.round(v*1000)/1000;};
  }
  else if(spec.type==='number'){
    const n=document.createElement('input'); n.type='number';
    if(spec.min!=null)n.min=spec.min; if(spec.max!=null)n.max=spec.max; n.step=spec.step||1;
    n.style.flex='1'; n.style.width='auto';
    body.appendChild(n);
    n.onchange=()=>{let v=parseFloat(n.value); if(isNaN(v))v=spec.get(); if(spec.min!=null)v=Math.max(spec.min,v); if(spec.max!=null)v=Math.min(spec.max,v); n.value=v; fire(v);};
    sync=()=>{n.value=spec.get();};
  }
  else if(spec.type==='text'){
    const n=document.createElement('input'); n.type='text';
    body.appendChild(n);
    n.oninput=()=>fire(n.value);
    sync=()=>{if(document.activeElement!==n)n.value=spec.get()||'';};
  }
  else if(spec.type==='textarea'){
    const n=document.createElement('textarea'); n.id=spec.id||'';
    body.appendChild(n);
    n.oninput=()=>{spec.set(n.value);if(spec.after)spec.after();scheduleRender();markDirty();};
    sync=()=>{if(document.activeElement!==n)n.value=spec.get()||'';};
  }
  else if(spec.type==='color'){
    const c=document.createElement('input'); c.type='color';
    const t=document.createElement('input'); t.type='text'; t.style.width='72px'; t.style.flex='0 0 72px';
    body.appendChild(c); body.appendChild(t);
    c.oninput=()=>{t.value=c.value;fire(c.value);};
    t.onchange=()=>{if(/^#[0-9a-f]{6}$/i.test(t.value)){c.value=t.value;fire(t.value);}else t.value=spec.get();};
    sync=()=>{const v=spec.get()||'#000000';c.value=v;t.value=v;};
  }
  else if(spec.type==='select'){
    const s=document.createElement('select');
    (spec.options||[]).forEach(o=>{
      const op=document.createElement('option');
      op.value=(o.v!==undefined?o.v:o); op.textContent=(o.l!==undefined?o.l:o);
      s.appendChild(op);
    });
    body.appendChild(s);
    s.onchange=()=>fire(spec.num?parseFloat(s.value):s.value);
    sync=()=>{s.value=spec.get();};
  }
  else if(spec.type==='check'){
    const w=el('label','chk'); const c=document.createElement('input'); c.type='checkbox';
    w.appendChild(c); w.appendChild(el('span',null,spec.text||''));
    body.appendChild(w);
    c.onchange=()=>fire(c.checked);
    sync=()=>{c.checked=!!spec.get();};
  }
  else if(spec.type==='seg'){
    const s=el('div','seg');
    (spec.options||[]).forEach(o=>{
      const b=document.createElement('button'); b.textContent=o.l; b.dataset.v=o.v;
      b.onclick=()=>fire(spec.num?parseFloat(o.v):o.v);
      s.appendChild(b);
    });
    body.appendChild(s);
    sync=()=>{Array.from(s.children).forEach(b=>b.classList.toggle('on',String(b.dataset.v)===String(spec.get())));};
  }
  else if(spec.type==='buttons'){
    const w=el('div','btnrow'); w.style.margin='0';
    (spec.buttons||[]).forEach(b=>{
      const btn=el('button','btn sm',b.l);
      btn.onclick=()=>{b.fn();scheduleRender();syncAll();markDirty();};
      w.appendChild(btn);
    });
    row.className='ctrl stack'; row.innerHTML=''; if(spec.label)row.appendChild(el('label',null,spec.label));
    row.appendChild(w);
  }
  parent.appendChild(row);
  CTRLS.push({sync,spec,row});
  return row;
}
function group(parent,title,rightBtn){
  const g=el('div','grp'); const h=el('div','gh'); h.appendChild(el('span',null,title));
  h.appendChild(el('span','spacer'));
  if(rightBtn){const b=el('button','btn sm ghost',rightBtn.l);b.onclick=()=>{rightBtn.fn();syncAll();scheduleRender();markDirty();};h.appendChild(b);}
  g.appendChild(h); parent.appendChild(g); return g;
}
function syncAll(){
  CTRLS.forEach(c=>{try{if(c.spec.when&&!c.spec.when()){c.row.style.display='none';return;}c.row.style.display='';c.sync();}catch(e){}});
  const l=selLayer();
  $('#pLayer').querySelectorAll('[data-for]').forEach(n=>{
    n.style.display=(l&&n.dataset.for.split(',').includes(l.type))?'':'none';
  });
  const note=$('#layNote');
  if(note)note.style.display=(l&&l.type!=='video')?'none':'';
  $('#pLayer').querySelectorAll('.grp').forEach(g=>{
    const rows=Array.from(g.querySelectorAll('.ctrl'));
    g.style.display=(rows.length&&rows.every(r=>r.style.display==='none'))?'none':'';
  });
  $('#volLbl').textContent=Math.round(P.volume*100)+'%';
  $('#tVol').value=Math.round(P.volume*100);
  $('#tSpeed').value=String(P.speed);
  $('#lblIn').textContent=fmtTC(P.trimIn,P.fps);
  $('#lblOut').textContent=fmtTC(P.trimOut,P.fps);
  $('#lblRange').textContent=fmtDur(Math.max(0,P.trimOut-P.trimIn));
  const ro=$('#roInfo');
  if(ro){
    ro.innerHTML='<b>source</b> '+(S.vw||0)+'×'+(S.vh||0)+' · '+fmtDur(S.dur)+'<br>'+
      '<b>detected fps</b> '+(S.detFps?S.detFps:'—')+'<br>'+
      '<b>crop</b> '+Math.round(P.crop.w||0)+'×'+Math.round(P.crop.h||0)+' @ '+Math.round(P.crop.x||0)+','+Math.round(P.crop.y||0)+'<br>'+
      '<b>output</b> '+P.outW+'×'+P.outH+' · '+P.fps+' fps<br>'+
      '<b>range</b> '+fmtTC(P.trimIn,P.fps)+' → '+fmtTC(P.trimOut,P.fps);
  }
}
function showTab(name){
  $$('.tab').forEach(t=>t.classList.toggle('on',t.dataset.tab===name));
  $$('.panel').forEach(p=>p.classList.toggle('on',p.dataset.panel===name));
}
$$('.tab').forEach(t=>t.onclick=()=>showTab(t.dataset.tab));
// the desktop shell asks before closing while there are unsaved edits
function tellShell(){ if(window.chrome&&chrome.webview)chrome.webview.postMessage({type:'dirty',value:S.dirty}); }
function markDirty(){S.dirty=true;tellShell();}
/* ---------- panel: ADJUST ------------------------------------------------- */
(function buildAdjust(){
  const root=$('#pAdjust');
  const g=group(root,'Image',{l:'Reset',fn:()=>{P.adj=Object.assign({},DEF_ADJ);}});
  const A=(label,key,min,max,step)=>addCtrl(g,{type:'range',label,min,max,step:step||1,
    get:()=>P.adj[key],set:v=>P.adj[key]=v});
  A('Brightness','bri',0,300);
  A('Contrast','con',0,300);
  A('Saturation','sat',0,300);
  A('Hue','hue',-180,180);
  A('Blur','blur',0,40,.5);
  A('Grayscale','gray',0,100);
  A('Sepia','sepia',0,100);
  A('Invert','invert',0,100);
  const g2=group(root,'Presets');
  addCtrl(g2,{type:'buttons',label:false,buttons:[
    {l:'Punchy',fn:()=>Object.assign(P.adj,DEF_ADJ,{con:118,sat:118,bri:104})},
    {l:'Flat',fn:()=>Object.assign(P.adj,DEF_ADJ,{con:88,sat:88})},
    {l:'B&W',fn:()=>Object.assign(P.adj,DEF_ADJ,{gray:100,con:112})},
    {l:'Warm',fn:()=>Object.assign(P.adj,DEF_ADJ,{sepia:22,sat:112,bri:103})},
    {l:'Cool',fn:()=>Object.assign(P.adj,DEF_ADJ,{hue:-12,sat:106})},
    {l:'Night',fn:()=>Object.assign(P.adj,DEF_ADJ,{bri:78,con:122,sat:82})}
  ]});
  const g3=group(root,'Notes');
  const p=el('div','hint','Adjustments apply to the video layer only, across the whole clip, and are baked into exports.');
  g3.appendChild(p);
})();

/* ---------- panel: FRAME (transform + crop) ------------------------------- */
(function buildTransform(){
  const root=$('#pTransform');
  const gc=group(root,'Crop',{l:'Reset',fn:()=>{P.crop={x:0,y:0,w:S.vw,h:S.vh};S.cropDraft=Object.assign({},P.crop);}});
  addCtrl(gc,{type:'buttons',label:false,buttons:[
    {l:'Edit crop on frame',fn:()=>setTool(S.tool==='crop'?'select':'crop')}
  ]});
  const CR=(label,key)=>addCtrl(gc,{type:'number',label,min:0,step:1,
    get:()=>Math.round((S.cropDraft||P.crop)[key]||0),
    set:v=>{
      P.crop[key]=v;
      P.crop.x=clamp(P.crop.x,0,Math.max(0,S.vw-8));
      P.crop.y=clamp(P.crop.y,0,Math.max(0,S.vh-8));
      P.crop.w=clamp(P.crop.w,8,S.vw-P.crop.x);
      P.crop.h=clamp(P.crop.h,8,S.vh-P.crop.y);
      if(S.cropDraft)S.cropDraft=Object.assign({},P.crop);
      if(S.tool==='crop')drawCropView();
    }});
  CR('X','x'); CR('Y','y'); CR('Width','w'); CR('Height','h');
  addCtrl(gc,{type:'buttons',label:false,buttons:[
    {l:'16:9',fn:()=>cropAspect(16/9)},{l:'9:16',fn:()=>cropAspect(9/16)},
    {l:'1:1',fn:()=>cropAspect(1)},{l:'4:5',fn:()=>cropAspect(4/5)}
  ]});

  const gt=group(root,'Placement',{l:'Reset',fn:()=>{P.tr=Object.assign({},DEF_TR);}});
  addCtrl(gt,{type:'seg',label:'Fit',options:[{v:'contain',l:'Contain'},{v:'cover',l:'Cover'},{v:'stretch',l:'Stretch'}],
    get:()=>P.fit,set:v=>P.fit=v});
  addCtrl(gt,{type:'range',label:'Scale',min:.05,max:5,step:.01,get:()=>P.tr.scale,set:v=>P.tr.scale=v});
  addCtrl(gt,{type:'range',label:'Offset X',min:-2000,max:2000,step:1,get:()=>P.tr.x,set:v=>P.tr.x=v});
  addCtrl(gt,{type:'range',label:'Offset Y',min:-2000,max:2000,step:1,get:()=>P.tr.y,set:v=>P.tr.y=v});
  addCtrl(gt,{type:'range',label:'Rotate',min:-180,max:180,step:.5,get:()=>P.tr.rot,set:v=>P.tr.rot=v});
  addCtrl(gt,{type:'buttons',label:false,buttons:[
    {l:'Flip H',fn:()=>P.tr.flipH=!P.tr.flipH},
    {l:'Flip V',fn:()=>P.tr.flipV=!P.tr.flipV},
    {l:'Rotate 90°',fn:()=>{P.tr.rot=((P.tr.rot+90+180)%360)-180;}},
    {l:'Center',fn:()=>{P.tr.x=0;P.tr.y=0;}}
  ]});
  const gb=group(root,'Padding');
  gb.appendChild(el('div','hint','To letterbox or expand the frame, set an output size in the Output tab that is larger or a different shape than the crop. Empty area is filled with the background colour.'));
  addCtrl(gb,{type:'color',label:'Background',get:()=>P.bg,set:v=>P.bg=v});
})();
function cropAspect(ar){
  const c=Object.assign({},P.crop);
  let w=c.w,h=w/ar;
  if(h>S.vh){h=S.vh;w=h*ar;}
  if(w>S.vw){w=S.vw;h=w/ar;}
  const cx=c.x+c.w/2, cy=c.y+c.h/2;
  P.crop={x:clamp(Math.round(cx-w/2),0,S.vw-Math.round(w)),y:clamp(Math.round(cy-h/2),0,S.vh-Math.round(h)),
    w:Math.round(w),h:Math.round(h)};
  S.cropDraft=Object.assign({},P.crop);
}

/* ---------- panel: LAYER -------------------------------------------------- */
(function buildLayer(){
  const root=$('#pLayer');
  const L=()=>selLayer();
  const isL=t=>()=>{const l=L();return !!l&&(t?t.split(',').includes(l.type):l.type!=='video');};

  const note=el('div','hint','Select a text, shape, or image layer to edit it. The video layer is controlled from the Adjust and Frame tabs.');
  note.id='layNote'; root.appendChild(note);

  const gc=group(root,'Layer');
  addCtrl(gc,{type:'text',label:'Name',when:isL(),get:()=>L().name,set:v=>{L().name=v;renderLayers();rebuildTracks();}});
  addCtrl(gc,{type:'range',label:'Opacity',min:0,max:1,step:.01,when:isL(),get:()=>L().opacity,set:v=>L().opacity=v});
  addCtrl(gc,{type:'select',label:'Blend',when:isL(),options:['source-over','multiply','screen','overlay','darken','lighten','color-dodge','difference','hard-light','soft-light'].map(v=>({v,l:v==='source-over'?'normal':v})),
    get:()=>L().blend,set:v=>L().blend=v});
  addCtrl(gc,{type:'number',label:'Start (s)',min:0,step:.05,when:isL(),get:()=>+( L().start||0).toFixed(2),set:v=>{L().start=Math.max(0,v);drawClips();}});
  addCtrl(gc,{type:'number',label:'End (s)',min:0,step:.05,when:isL(),get:()=>+((L().end||S.dur)).toFixed(2),set:v=>{L().end=v;drawClips();}});
  addCtrl(gc,{type:'buttons',label:false,when:isL(),buttons:[
    {l:'Span whole clip',fn:()=>{L().start=0;L().end=S.dur;drawClips();}},
    {l:'Start here',fn:()=>{L().start=video.currentTime;drawClips();}},
    {l:'End here',fn:()=>{L().end=video.currentTime;drawClips();}}
  ]});

  const gt=group(root,'Text');
  gt.dataset.for='text';
  addCtrl(gt,{type:'textarea',label:false,id:'txt_text',when:isL('text'),get:()=>L().text,set:v=>{L().text=v;drawClips();}});
  addCtrl(gt,{type:'select',label:'Font',when:isL('text'),options:[
    {v:'Inter, system-ui, sans-serif',l:'Inter / System'},
    {v:'Georgia, serif',l:'Georgia'},
    {v:'"Times New Roman", serif',l:'Times'},
    {v:'Impact, "Arial Black", sans-serif',l:'Impact'},
    {v:'"Arial Black", sans-serif',l:'Arial Black'},
    {v:'"Trebuchet MS", sans-serif',l:'Trebuchet'},
    {v:'Verdana, sans-serif',l:'Verdana'},
    {v:'"Courier New", monospace',l:'Courier'},
    {v:'ui-monospace, Consolas, monospace',l:'Mono'},
    {v:'"Comic Sans MS", cursive',l:'Comic Sans'}
  ],get:()=>L().font,set:v=>L().font=v});
  addCtrl(gt,{type:'number',label:'Size',min:4,max:2000,when:isL('text'),get:()=>L().size,set:v=>L().size=v});
  addCtrl(gt,{type:'seg',label:'Weight',num:true,when:isL('text'),options:[{v:300,l:'Light'},{v:400,l:'Reg'},{v:700,l:'Bold'},{v:900,l:'Black'}],get:()=>L().weight,set:v=>L().weight=v});
  addCtrl(gt,{type:'seg',label:'Align',when:isL('text'),options:[{v:'left',l:'Left'},{v:'center',l:'Center'},{v:'right',l:'Right'}],get:()=>L().align,set:v=>L().align=v});
  addCtrl(gt,{type:'color',label:'Colour',when:isL('text'),get:()=>L().color,set:v=>L().color=v});
  addCtrl(gt,{type:'check',label:'Italic',text:'Italic',when:isL('text'),get:()=>L().italic,set:v=>L().italic=v});
  addCtrl(gt,{type:'range',label:'Line height',min:.7,max:3,step:.05,when:isL('text'),get:()=>L().line,set:v=>L().line=v});
  addCtrl(gt,{type:'range',label:'Tracking',min:-20,max:60,step:.5,when:isL('text'),get:()=>L().track,set:v=>L().track=v});
  addCtrl(gt,{type:'range',label:'Rotate',min:-180,max:180,step:.5,when:isL('text'),get:()=>L().rot,set:v=>L().rot=v});
  addCtrl(gt,{type:'range',label:'Outline',min:0,max:20,step:.5,when:isL('text'),get:()=>L().strokeW,set:v=>L().strokeW=v});
  addCtrl(gt,{type:'color',label:'Outline col',when:isL('text'),get:()=>L().strokeC,set:v=>L().strokeC=v});
  addCtrl(gt,{type:'check',label:'Shadow',text:'Drop shadow',when:isL('text'),get:()=>L().shadow,set:v=>L().shadow=v});
  addCtrl(gt,{type:'range',label:'Shadow blur',min:0,max:80,when:isL('text'),get:()=>L().shadowBlur,set:v=>L().shadowBlur=v});
  addCtrl(gt,{type:'check',label:'Backing',text:'Box behind text',when:isL('text'),get:()=>L().boxOn,set:v=>L().boxOn=v});
  addCtrl(gt,{type:'color',label:'Box colour',when:isL('text'),get:()=>L().boxC,set:v=>L().boxC=v});
  addCtrl(gt,{type:'range',label:'Box opacity',min:0,max:1,step:.05,when:isL('text'),get:()=>L().boxA,set:v=>L().boxA=v});
  addCtrl(gt,{type:'range',label:'Box padding',min:0,max:120,when:isL('text'),get:()=>L().boxPad,set:v=>L().boxPad=v});
  addCtrl(gt,{type:'range',label:'Box radius',min:0,max:80,when:isL('text'),get:()=>L().boxR,set:v=>L().boxR=v});

  const gs=group(root,'Shape'); gs.dataset.for='box';
  addCtrl(gs,{type:'color',label:'Fill',when:isL('box'),get:()=>L().color,set:v=>L().color=v});
  addCtrl(gs,{type:'range',label:'Corner',min:0,max:300,when:isL('box'),get:()=>L().radius,set:v=>L().radius=v});
  addCtrl(gs,{type:'range',label:'Border',min:0,max:40,when:isL('box'),get:()=>L().strokeW,set:v=>L().strokeW=v});
  addCtrl(gs,{type:'color',label:'Border col',when:isL('box'),get:()=>L().strokeC,set:v=>L().strokeC=v});
  addCtrl(gs,{type:'range',label:'Rotate',min:-180,max:180,step:.5,when:isL('box'),get:()=>L().rot,set:v=>L().rot=v});

  const gp=group(root,'Position'); gp.dataset.for='box,image,text';
  addCtrl(gp,{type:'number',label:'X px',step:1,when:isL('box,image,text'),get:()=>Math.round(L().x*P.outW),set:v=>L().x=v/P.outW});
  addCtrl(gp,{type:'number',label:'Y px',step:1,when:isL('box,image,text'),get:()=>Math.round(L().y*P.outH),set:v=>L().y=v/P.outH});
  addCtrl(gp,{type:'number',label:'W px',step:1,when:isL('box,image'),get:()=>Math.round(L().w*P.outW),set:v=>L().w=v/P.outW});
  addCtrl(gp,{type:'number',label:'H px',step:1,when:isL('box,image'),get:()=>Math.round(L().h*P.outH),set:v=>L().h=v/P.outH});
  addCtrl(gp,{type:'buttons',label:false,when:isL('box,image,text'),buttons:[
    {l:'Centre H',fn:()=>{const l=L();l.x=l.type==='text'?.5:(1-(l.w||0))/2;}},
    {l:'Centre V',fn:()=>{const l=L();l.y=l.type==='text'?.5:(1-(l.h||0))/2;}},
    {l:'Fill frame',fn:()=>{const l=L();if(l.type!=='text'){l.x=0;l.y=0;l.w=1;l.h=1;}}}
  ]});
  const gi=group(root,'Image'); gi.dataset.for='image';
  addCtrl(gi,{type:'range',label:'Rotate',min:-180,max:180,step:.5,when:isL('image'),get:()=>L().rot,set:v=>L().rot=v});
  addCtrl(gi,{type:'buttons',label:false,when:isL('image'),buttons:[
    {l:'Reset aspect',fn:()=>{const l=L();if(l._img){const ar=l._img.naturalWidth/l._img.naturalHeight;l.h=(l.w*P.outW/ar)/P.outH;}}}
  ]});
})();

/* ---------- panel: OUTPUT ------------------------------------------------- */
(function buildProject(){
  const root=$('#pProject');
  const go=group(root,'Output frame');
  addCtrl(go,{type:'number',label:'Width',min:16,max:8192,step:2,get:()=>P.outW,set:v=>{P.outW=Math.round(v/2)*2;resizeCanvases();}});
  addCtrl(go,{type:'number',label:'Height',min:16,max:8192,step:2,get:()=>P.outH,set:v=>{P.outH=Math.round(v/2)*2;resizeCanvases();}});
  addCtrl(go,{type:'buttons',label:'Presets',buttons:[
    {l:'Source',fn:()=>setOut(S.vw,S.vh)},
    {l:'Crop',fn:()=>setOut(Math.round(P.crop.w),Math.round(P.crop.h))},
    {l:'1080p',fn:()=>setOut(1920,1080)},
    {l:'720p',fn:()=>setOut(1280,720)},
    {l:'9:16',fn:()=>setOut(1080,1920)},
    {l:'1:1',fn:()=>setOut(1080,1080)},
    {l:'4:5',fn:()=>setOut(1080,1350)},
    {l:'4K',fn:()=>setOut(3840,2160)}
  ]});
  addCtrl(go,{type:'color',label:'Background',get:()=>P.bg,set:v=>P.bg=v});

  const gp=group(root,'Playback & timing');
  addCtrl(gp,{type:'number',label:'Frame rate',min:1,max:240,step:.001,get:()=>P.fps,set:v=>{P.fps=v;rebuildTracks();updateTC();}});
  addCtrl(gp,{type:'buttons',label:false,buttons:[
    {l:'24',fn:()=>{P.fps=24;rebuildTracks();}},{l:'25',fn:()=>{P.fps=25;rebuildTracks();}},
    {l:'30',fn:()=>{P.fps=30;rebuildTracks();}},{l:'60',fn:()=>{P.fps=60;rebuildTracks();}},
    {l:'Detected',fn:()=>{if(S.detFps){P.fps=S.detFps;rebuildTracks();}}}
  ]});
  addCtrl(gp,{type:'select',label:'Speed',num:true,options:[.25,.5,.75,1,1.25,1.5,2,3,4].map(v=>({v,l:v+'×'})),
    get:()=>P.speed,set:v=>{P.speed=v;applySpeed();}});
  addCtrl(gp,{type:'check',label:'Pitch',text:'Keep audio pitch when speed changes',get:()=>P.preservePitch,set:v=>{P.preservePitch=v;applySpeed();}});
  addCtrl(gp,{type:'range',label:'Volume',min:0,max:1.5,step:.01,get:()=>P.volume,set:v=>{P.volume=v;applyVolume();}});
  addCtrl(gp,{type:'check',label:'Mute',text:'Mute source audio',get:()=>P.muteSource,set:v=>{P.muteSource=v;applyVolume();rebuildTracks();}});
  addCtrl(gp,{type:'number',label:'Trim in',min:0,step:.01,get:()=>+P.trimIn.toFixed(2),set:v=>{P.trimIn=clamp(v,0,P.trimOut-.05);layoutTimeline();}});
  addCtrl(gp,{type:'number',label:'Trim out',min:0,step:.01,get:()=>+P.trimOut.toFixed(2),set:v=>{P.trimOut=clamp(v,P.trimIn+.05,S.dur);layoutTimeline();}});

  const gi=group(root,'Summary');
  const ro=el('div','readout'); ro.id='roInfo'; gi.appendChild(ro);
  const gh=group(root,'Edit file');
  addCtrl(gh,{type:'buttons',label:false,buttons:[
    {l:'Save edit (.splice)',fn:saveProject},
    {l:'Open edit',fn:()=>$('#fProj').click()},
    {l:'Reset all edits',fn:()=>{if(confirm('Discard every adjustment, crop, and layer?')){
      P.adj=Object.assign({},DEF_ADJ);P.tr=Object.assign({},DEF_TR);
      P.crop={x:0,y:0,w:S.vw,h:S.vh};P.layers=[videoLayer()];S.sel='video';
      P.trimIn=0;P.trimOut=S.dur;P.outW=S.vw;P.outH=S.vh;P.speed=1;P.volume=1;
      applySpeed();applyVolume();resizeCanvases();rebuildTracks();renderLayers();}}}
  ]});
})();
function setOut(w,h){
  if(!w||!h)return;
  P.outW=Math.max(16,Math.round(w/2)*2); P.outH=Math.max(16,Math.round(h/2)*2);
  resizeCanvases(); zoomFit();
}

/* ---------- transport wiring --------------------------------------------- */
$('#tPlay').onclick=togglePlay;
$('#tPrev').onclick=()=>stepFrames(-1);
$('#tNext').onclick=()=>stepFrames(1);
$('#tStart').onclick=()=>{pause();seek(P.trimIn);};
$('#tEnd').onclick=()=>{pause();seek(Math.max(0,P.trimOut-1/(P.fps||30)));};
$('#tSpeed').onchange=e=>{P.speed=parseFloat(e.target.value);applySpeed();syncAll();markDirty();};
$('#tVol').oninput=e=>{P.volume=parseInt(e.target.value,10)/100;applyVolume();$('#volLbl').textContent=e.target.value+'%';markDirty();};
function markIn(){P.trimIn=Math.min(video.currentTime,P.trimOut-1/(P.fps||30));layoutTimeline();syncAll();markDirty();}
function markOut(){P.trimOut=Math.max(video.currentTime,P.trimIn+1/(P.fps||30));layoutTimeline();syncAll();markDirty();}
$('#setIn').onclick=markIn;
$('#setOut').onclick=markOut;
$('#clrTrim').onclick=()=>{P.trimIn=0;P.trimOut=S.dur;layoutTimeline();syncAll();markDirty();};
$('#zIn').onclick=()=>zoomBy(1.2);
$('#zOut').onclick=()=>zoomBy(1/1.2);
$('#zFit').onclick=zoomFit;
$('#z100').onclick=()=>{S.zoom=1;S.pan={x:0,y:0};applyZoom();};
$('#tlIn').onclick=()=>tlZoom(1.35);
$('#tlOut').onclick=()=>tlZoom(1/1.35);
$('#tlFit').onclick=tlFit;
$('#safeGuides').onchange=e=>{S.guides=e.target.checked;scheduleRender();};
$('#btnOpen').onclick=pickVideo;
$('#btnOpen2').onclick=pickVideo;
