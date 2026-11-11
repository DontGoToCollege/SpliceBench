// Self-check run by `SpliceBench.exe --smoke` (see RunSmokeAsync in MainWindow.xaml.cs).
// Records a one-second test clip, opens it the way "Open video" does, exports it, and reports
// what the app made of it. Throwing fails the check.
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 });
  const g = c.getContext('2d');
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' });
  const chunks = [];
  rec.ondataavailable = e => chunks.push(e.data);
  const stopped = new Promise(r => rec.onstop = r);
  rec.start();
  for (let i = 0; i < 30; i++) { g.fillStyle = `hsl(${i * 12},80%,50%)`; g.fillRect(0, 0, 320, 180); await sleep(33); }
  rec.stop();
  await stopped;

  const files = new DataTransfer();
  files.items.add(new File(chunks, 'smoke.webm', { type: 'video/webm' }));
  const input = document.querySelector('#fInput');
  input.files = files.files;
  input.dispatchEvent(new Event('change'));

  const chip = document.querySelector('#fileChip');
  for (let i = 0; i < 100 && !chip.classList.contains('on'); i++) await sleep(100);
  if (!chip.classList.contains('on')) throw new Error('the test clip did not load');
  const stage = document.querySelector('#cv');
  if (stage.width !== 320 || stage.height !== 180) throw new Error('stage is ' + stage.width + 'x' + stage.height);

  // Export it (the format offered by default) and wait for the app to say the file was saved.
  await sleep(2500);   // the app measures the clip's frame rate first
  document.querySelector('#btnExport').click();
  const format = document.querySelector('#exFmt').selectedOptions[0].textContent;
  document.querySelector('#exGo').click();
  let exported = '';
  for (let i = 0; i < 200 && !/Exported|failed/i.test(exported); i++) {
    await sleep(100);
    exported = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).join(' | ');
  }
  if (!/Exported/.test(exported)) throw new Error('export as ' + format + ': ' + (exported || 'nothing after 20 s'));
  await sleep(1000);   // let the file finish writing

  return JSON.stringify({
    clip: chip.textContent.trim().replace(/\s+/g, ' '),
    format, exported,
    saveDialogs: !!window.showSaveFilePicker,
    mp4: MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E,mp4a.40.2'),
    webm: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus'),
  });
})()
