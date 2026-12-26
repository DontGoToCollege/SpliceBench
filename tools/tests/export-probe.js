// Run inside the page by export-frames.js: load the clip, export with sound, then without.
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $$ = s => document.querySelector(s);
  const files = new DataTransfer();
  files.items.add(new File([await (await fetch('/probe-clip')).blob()], 'clip.mp4', { type: 'video/mp4' }));
  $$('#fInput').files = files.files;
  $$('#fInput').dispatchEvent(new Event('change'));
  for (let i = 0; i < 100 && !$$('#fileChip').classList.contains('on'); i++) await sleep(100);
  await sleep(2500); // the app measures the frame rate first
  const out = [];
  for (const sound of [true, false]) {
    $$('#toasts').textContent = '';
    $$('#btnExport').click();
    $$('#exAudio').checked = sound;
    $$('#exGo').click();
    let toast = '';
    for (let i = 0; i < 250 && !/Exported|failed/i.test(toast); i++) { await sleep(100); toast = $$('#toasts').textContent; }
    await sleep(1500);
    out.push((sound ? 'with sound: ' : 'without sound: ') + toast);
  }
  return out.join(' | ');
})()
