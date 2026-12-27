'use strict';
/* ---------- init ----------------------------------------------------------*/
window.addEventListener('resize',()=>{if(S.ready)positionPlayhead();});
window.addEventListener('beforeunload',e=>{ if(S.dirty&&S.ready){e.preventDefault();e.returnValue='';} });
$('#btnQuick').disabled=true;
if(!FSA){
  $('#btnQuick').title='File System Access API unavailable in this browser — exports will download instead';
}
renderLayers(); syncAll();
setTimeout(()=>{ if(!S.ready) $('#tlStatus').textContent='no media'; },300);
document.querySelector('.brand b').textContent+=' '+VERSION;
formatsReady.then(()=>console.log('Splice Bench '+VERSION+' ready. FSA:'+FSA+' formats:',FORMATS.map(f=>f.l)));
