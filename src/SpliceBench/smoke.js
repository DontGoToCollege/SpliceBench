// Self-check run by `SpliceBench.exe --smoke` (see RunSmokeAsync in MainWindow.xaml.cs).
// Takes a stored one-second test clip, opens it the way "Open video" does, exports it, and checks the
// encoder and the sound. Throwing fails the check.
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const noScriptErrors = () => { if (window.ERRORS.length) throw new Error('script errors: ' + window.ERRORS.join('; ')); };
  noScriptErrors();
  // The test clip: one second of ffmpeg's test pattern, 320x180 at 30 fps, stored here because recording one
  // live lost its first second or more (the whole clip). Made with:
  // ffmpeg -f lavfi -i testsrc=size=320x180:rate=30:duration=1 -c:v libvpx -b:v 60k -an clip.webm
  const clip = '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';
  const bytes = Uint8Array.from(atob(clip), ch => ch.charCodeAt(0));

  const files = new DataTransfer();
  files.items.add(new File([bytes], 'smoke.webm', { type: 'video/webm' }));
  const input = document.querySelector('#fInput');
  input.files = files.files;
  input.dispatchEvent(new Event('change'));

  const chip = document.querySelector('#fileChip');
  for (let i = 0; i < 100 && !chip.classList.contains('on'); i++) await sleep(100);
  if (!chip.classList.contains('on')) throw new Error('the test clip did not load');
  const stage = document.querySelector('#cv');
  if (stage.width !== 320 || stage.height !== 180) throw new Error('stage is ' + stage.width + 'x' + stage.height);

  // Export it as MP4 and as WebM through the dialog, waiting for the app to say the file was written.
  await sleep(2500);   // the app measures the clip's frame rate first
  await formatsReady;
  const exported = [];
  for (const ext of ['mp4', 'webm']) {
    document.querySelector('#toasts').textContent = '';
    document.querySelector('#btnExport').click();
    const list = document.querySelector('#exFmt');
    const at = FORMATS.findIndex(f => f.e === ext);
    if (at < 0) throw new Error('this PC cannot encode ' + ext);
    list.value = String(at);
    document.querySelector('#exGo').click();
    let said = '';
    for (let i = 0; i < 300 && !/Exported|failed|cancelled/i.test(said); i++) {
      await sleep(100);
      said = [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).join(' | ');
    }
    if (!/Exported/.test(said)) throw new Error('export as ' + ext + ': ' + (said || 'nothing after 30 s'));
    if (/ \d+ B\b/.test(said)) throw new Error('the export came out empty: ' + said);
    exported.push(said);
  }

  // The stored clip has no sound, so give the encoder a tone of its own. It checks its own frame count and reads
  // the file back; here the sound must come back too, at its full length.
  const tone = seconds => Float32Array.from({ length: seconds * 48000 }, (_, i) => .5 * Math.sin(i * 2 * Math.PI * 440 / 48000));
  const job = more => Object.assign({ width: 320, height: 180, fps: 30, count: 30, bitrate: 1e6, sound: [tone(1), tone(1)],
    draw: (k, g) => { g.fillStyle = 'rgb(' + k * 8 + ',0,0)'; g.fillRect(0, 0, 320, 180); } }, more);
  for (const fmt of FORMATS) {
    const blob = await encodeMovie(job({ fmt }));
    const back = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await blob.arrayBuffer());
    if (Math.abs(back.duration - 1) > .1) throw new Error(fmt.l + ': ' + back.duration + ' s of sound came back for 1 s');
  }
  // a cancelled or broken export gives no file
  const refused = async more => { try { await encodeMovie(job({ fmt: FORMATS[0], ...more })); } catch (e) { return e.message; } return ''; };
  if (await refused({ cancelled: () => true }) !== 'cancelled') throw new Error('cancel was ignored');
  if (await refused({ draw: k => { if (k === 5) throw new Error('broken frame'); } }) !== 'broken frame') throw new Error('a failed frame was ignored');
  if (await refused({ count: 0, sound: null }) === '') throw new Error('an empty export was accepted');

  // a picture that ended well before the time asked for (a cut-off source holds its last frame) is refused
  const still = document.createElement('video'); still.muted = true;
  const ready = once(still, 'loadeddata', 20000); still.src = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' })); await ready;
  await seekExact(still, .5);
  document.createElement('canvas').getContext('2d').drawImage(still, 0, 0);
  checkFrame(still, .5);
  let frozen = '';
  try { checkFrame(still, 3); } catch (e) { frozen = e.message; }
  if (!/picture stops/.test(frozen)) throw new Error('a frozen picture was accepted');

  // speed change that keeps the pitch: half or double the length, still 440 Hz
  for (const speed of [.5, 1.5, 2]) {
    const [out] = timeStretch([tone(2)], speed, Math.round(96000 / speed));
    let ups = 0;
    for (let i = 1; i < out.length; i++) if (out[i - 1] < 0 && out[i] >= 0) ups++;
    const hz = ups / (out.length / 48000);
    if (Math.abs(hz - 440) > 6) throw new Error('at ' + speed + 'x the 440 Hz tone became ' + hz.toFixed(1) + ' Hz');
  }
  // Quick save bakes the edits into the file, so they must not stay applied to it (a second one did them twice).
  // Saved onto a file in the page's private storage, where no dialog is needed.
  const until = async (what, ok) => {
    for (let i = 0; i < 300 && !ok(); i++) await sleep(100);
    if (!ok()) throw new Error('quick save: ' + what);
  };
  const quick = await (await navigator.storage.getDirectory()).getFileHandle('smoke-quick.webm', { create: true });
  const open = async () => {
    await writeHandle(quick, new Blob([bytes], { type: 'video/webm' }));
    await loadFile(await quick.getFile(), quick);
    await until('the clip was not read', () => S.hasAudio !== null);
  };
  const edits = () => JSON.stringify([P.crop, P.tr, P.adj, P.trimIn, P.trimOut, P.speed, P.volume, P.muteSource, P.layers.map(l => l.type)]);
  const untouched = (trimIn, trimOut, ...layers) => JSON.stringify([{ x: 0, y: 0, w: S.vw, h: S.vh }, DEF_TR, DEF_ADJ,
    trimIn, trimOut, 1, 1, false, [...layers, 'video']]);
  const edit = visible => {
    P.crop = { x: 10, y: 10, w: 300, h: 160 }; P.tr = { ...DEF_TR, flipH: true }; P.adj = { ...DEF_ADJ, bri: 120 };
    Object.assign(P, { trimIn: .2, trimOut: .8, speed: 2, volume: .5, muteSource: true });
    P.layers = [{ ...newBox(), visible }, videoLayer()];
  };
  const quickSave = async range => {
    $('#toasts').textContent = '';
    openExport(true);
    $('#exRange').value = range;
    $('#exGo').click();
    await until('nothing was said', () => /Exported|failed|cancelled/i.test($('#toasts').textContent));
    await until('the file was not loaded again', () => S.ready && !S.exporting);
    closeModal();
    await sleep(2000);   // the reloaded clip's frame rate is measured
    return $('#toasts').textContent;
  };

  await open();
  edit(true);
  const before = edits();
  quick.createWritable = () => Promise.reject(new Error('disk full'));
  let said = await quickSave('trim');
  delete quick.createWritable;
  if (!/failed.*disk full/.test(said) || edits() !== before) throw new Error('a failed quick save lost the edits: ' + said + ' ' + edits());
  said = await quickSave('trim');
  if (!/Exported over/.test(said)) throw new Error('quick save: ' + said);
  if (edits() !== untouched(0, S.dur) || S.dirty) throw new Error('quick save left its edits applied: ' + edits());

  // what the export left out stays: a hidden layer, and the trim when the whole clip was saved
  await open();
  edit(false);
  said = await quickSave('all');
  if (!/Exported over/.test(said)) throw new Error('quick save of the whole clip: ' + said);
  if (edits() !== untouched(.1, .4, 'box') || !S.dirty) throw new Error('quick save of the whole clip: ' + edits());
  // nor does an edit carry over to the next file opened (that is the same file after Save as onto it)
  edit(true);
  await open();
  if (edits() !== untouched(0, S.dur) || S.dirty) throw new Error('opening a file kept the last edits: ' + edits());
  noScriptErrors();

  return JSON.stringify({
    clip: chip.textContent.trim().replace(/\s+/g, ' '),
    exported, formats: FORMATS.map(f => f.l),
    saveDialogs: !!window.showSaveFilePicker,
  });
})()
