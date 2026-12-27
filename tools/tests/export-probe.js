// Run inside the page by export-frames.js: load a clip, run each export case, report what the app said.
// The order of the cases that save a file must match export-frames.js.
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const load = async (name, type) => {
    const files = new DataTransfer();
    files.items.add(new File([await (await fetch('/probe-clip?' + name)).blob()], name, { type }));
    $('#fInput').files = files.files;
    $('#fInput').dispatchEvent(new Event('change'));
    for (let i = 0; i < 100 && !(S.ready && S.file.name === name); i++) await sleep(100);
    await sleep(2500); // the app measures the frame rate and reads the sound first
  };
  const said = [];
  const run = async (label, ext, sound, overwrite) => {
    $('#toasts').textContent = '';
    openExport(overwrite);
    $('#exFmt').value = String(FORMATS.findIndex(f => f.e === ext));
    $('#exAudio').checked = sound;
    $('#exGo').click();
    let toast = '';
    for (let i = 0; i < 1200 && !/Exported|failed|cancelled/i.test(toast); i++) { await sleep(100); toast = $('#toasts').textContent; }
    closeModal();
    await sleep(500);
    said.push(label + ': ' + toast);
    chrome.webview.postMessage({ type: 'log', value: label + ': ' + toast });
  };
  await formatsReady;
  await load('clip.mp4', 'video/mp4');
  // Cancel, pressed once a few frames are done: progress must be shown, and no file written
  $('#toasts').textContent = '';
  openExport();
  $('#exGo').click();
  let progress = '';
  for (let i = 0; i < 300 && !/frame [3-9]|frame \d\d/.test(progress); i++) { await sleep(100); progress = $('#exStat').textContent; }
  $('#exCancel').click();
  for (let i = 0; i < 700 && S.exporting; i++) await sleep(100);
  await sleep(500);
  said.push('cancel: ' + $('#toasts').textContent + ' [at ' + progress + ']');
  await run('mp4', 'mp4', true);
  await run('mp4-nosound', 'mp4', false);
  await run('webm', 'webm', true);
  Object.assign(P, { trimIn: 1, trimOut: 4, speed: 2 });
  await run('mp4-trim-2x', 'mp4', true);
  Object.assign(P, { trimIn: 0, trimOut: S.dur, speed: 1 });
  chrome.webview.postMessage({ type: 'hide' });
  await sleep(1000);
  const hidden = document.hidden;
  await run('mp4-hidden', 'mp4', true);
  chrome.webview.postMessage({ type: 'show' });
  await load('clip.webm', 'video/webm');
  await run('from-webm', 'mp4', true);
  // Quick save, onto a file in the page's private storage (no Save dialog there)
  await load('clip.mp4', 'video/mp4');
  const handle = await (await navigator.storage.getDirectory()).getFileHandle('quick.mp4', { create: true });
  S.handle = handle;
  await run('quick-save', 'mp4', true, true);
  const written = await handle.getFile();
  const copy = document.createElement('a');
  copy.href = URL.createObjectURL(written); copy.download = 'quick.mp4'; copy.click();
  await sleep(1500);
  S.handle = null;
  // a variable-rate source holding one frame for 3 s: that is not a damaged file
  await load('vfr.mp4', 'video/mp4');
  P.fps = 30;
  await run('variable-rate', 'mp4', true);
  // a source that ends halfway through its data: the export must say it failed, and write nothing
  await load('cut.mp4', 'video/mp4');
  await run('cut-source', 'mp4', false);
  return said.join('\n') + '\npage was hidden: ' + hidden + '\nscript errors: ' + ERRORS.join('; ');
})()
