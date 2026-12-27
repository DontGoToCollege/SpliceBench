// node tools\tests\export-frames.js <empty work folder>
// Exports frame-numbered clips through the app's own code (graphics card on, window off screen) and fails unless
// every file holds exactly the frames asked for, in order and on time, with the sound in step and the colors kept,
// and unless a source that is cut short is reported as failed. Builds a patched copy of the app. Needs dotnet and ffmpeg.
const fs = require('fs'), path = require('path'), cp = require('child_process');
if (!process.argv[2]) throw new Error('give an empty work folder');
const root = path.resolve(__dirname, '../..'), work = path.resolve(process.argv[2]);
const run = (cmd, args) => {
  const r = cp.spawnSync(cmd, args, { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(cmd + ' failed: ' + r.stdout + r.stderr);
  return r;
};

fs.mkdirSync(work, { recursive: true });
for (const d of ['src', 'web']) fs.cpSync(`${root}/${d}`, `${work}/${d}`, { recursive: true, filter: s => !/[\\/](bin|obj)$/.test(s) });
const cs = `${work}/src/SpliceBench/MainWindow.xaml.cs`;
let s = fs.readFileSync(cs, 'utf8');
for (const [old, neu] of [
  ['new StreamReader(typeof(MainWindow).Assembly.GetManifestResourceStream("smoke.js")!)', 'new StreamReader(Environment.GetEnvironmentVariable("PROBE_JS")!)'],
  ['Path.Combine(PortablePaths.DataDir, suggested);', 'Path.Combine(PortablePaths.DataDir, $"{_downloads++}-{suggested}");'],
  ['bool _dirty;   //', 'int _downloads;\n    bool _dirty;   //'],
  ['if (root.GetProperty("type").GetString() == "dirty")', 'if (root.GetProperty("type").GetString() == "hide") Web.Visibility = Visibility.Hidden;\n            if (root.GetProperty("type").GetString() == "show") Web.Visibility = Visibility.Visible;\n            if (root.GetProperty("type").GetString() == "log") PortablePaths.Log(root.GetProperty("value").GetString()!);\n            if (root.GetProperty("type").GetString() == "dirty")'],
  ['var stream = WebAssets.Open(uri.AbsolutePath, out var contentType);',
    'var contentType = "video/mp4";\n            var stream = uri.AbsolutePath == "/probe-clip" ? File.OpenRead(Path.Combine(Environment.GetEnvironmentVariable("PROBE_CLIPS")!, uri.Query.TrimStart(\'?\'))) : WebAssets.Open(uri.AbsolutePath, out contentType);'],
]) {
  if (s.split(old).length !== 2) throw new Error('the app changed, update this patch: ' + old);
  s = s.replace(old, () => neu);
}
fs.writeFileSync(cs, s);
const dotnet = fs.existsSync('C:/Program Files/dotnet/dotnet.exe') ? 'C:/Program Files/dotnet/dotnet.exe' : 'dotnet';
run(dotnet, ['publish', `${work}/src/SpliceBench/SpliceBench.csproj`, '-c', 'Release', '-r', 'win-x64', '--self-contained', 'false', '-o', `${work}/app`, '--nologo']);

// 5 s at 30 fps: the frame number as 8 black/white blocks (lowest bit left), a red and a green patch, a beep at 2 s
const bit = 'mod(floor(N/pow(2,floor(X/160))),2)*255';
const vf = `format=rgb24,geq=r='if(lt(Y,180),${bit},if(lt(X,640),220,20))':g='if(lt(Y,180),${bit},if(lt(X,640),30,180))':b='if(lt(Y,180),${bit},if(lt(X,640),40,60))',` +
  'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv';
for (const [name, codec] of [['clip.mp4', ['-c:v', 'libx264', '-c:a', 'aac', '-movflags', '+faststart']], ['clip.webm', ['-c:v', 'libvpx-vp9', '-b:v', '2M', '-c:a', 'libopus']]]) {
  run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=size=1280x720:rate=30:duration=5',
    '-f', 'lavfi', '-i', "aevalsrc='if(between(t,2,2.2),0.8*sin(2*PI*1000*t),0)':s=48000:d=5", '-vf', vf, ...codec, `${work}/${name}`]);
}
// the same with frames 30-119 and 121-135 left out, so one frame is held for 3 s
run('ffmpeg', ['-v', 'error', '-y', '-i', `${work}/clip.mp4`, '-vf', "select='lt(n,30)+eq(n,120)+gt(n,135)'", '-fps_mode', 'vfr', '-c:v', 'libx264', '-c:a', 'copy', `${work}/vfr.mp4`]);
const held = all => all.map(i => i < 30 ? i : i < 120 ? 29 : i < 136 ? 120 : i);
const whole = fs.readFileSync(`${work}/clip.mp4`);
fs.writeFileSync(`${work}/cut.mp4`, whole.subarray(0, Math.floor(whole.length / 2)));
// the app's self-check mode runs export-probe.js; its own PASS/FAIL (and exit code) is not used here
const data = `${work}/app/SpliceBench-Data`;
fs.rmSync(data, { recursive: true, force: true });
// a second copy (its own data folder) loads the graphics card meanwhile, as other programs do on a PC in use
fs.cpSync(`${work}/app`, `${work}/load`, { recursive: true });
const load = cp.spawn(`${work}/load/SpliceBench.exe`, ['--smoke'], { env: { ...process.env, PROBE_JS: `${__dirname}/export-load.js`, PROBE_CLIPS: work }, stdio: 'ignore' });
cp.spawnSync(`${work}/app/SpliceBench.exe`, ['--smoke'], { env: { ...process.env, PROBE_JS: `${__dirname}/export-probe.js`, PROBE_CLIPS: work }, timeout: 900000 });
load.kill();

const said = fs.readFileSync(`${data}/smoke.txt`, 'utf8').split('probe: ')[1].split('\nfile save')[0];
console.log(said);
let ok = true;
const check = (good, text) => { ok = ok && good; console.log(`${good ? 'PASS' : 'FAIL'} ${text}`); };

const W = 160, H = 90;
const pictures = (file, fmt, size) => {
  const raw = run('ffmpeg', ['-v', 'error', '-i', file, '-fps_mode', 'passthrough', '-vf', `scale=${W}:${H}`, '-pix_fmt', fmt, '-f', 'rawvideo', '-']).stdout;
  return Array.from({ length: raw.length / (W * H * size) }, (_, i) => raw.subarray(i * W * H * size, (i + 1) * W * H * size));
};
const patches = f => [40, 120].flatMap(x => [...pictures(f, 'rgb24', 3)[0].subarray((70 * W + x) * 3, (70 * W + x) * 3 + 3)]);
const colors = patches(`${work}/clip.mp4`);
const all = Array.from({ length: 150 }, (_, i) => i);
const files = fs.readdirSync(data);
// [saved file, frames it must hold, when the beep starts]
for (const [name, want, beep] of [
  ['0-clip_edit.mp4', all, 2], ['1-clip_edit.mp4', all, null], ['2-clip_edit.webm', all, 2],
  ['3-clip_edit.mp4', Array.from({ length: 45 }, (_, i) => 30 + 2 * i), .5],
  ['4-clip_edit.mp4', all, 2], ['5-clip_edit.mp4', all, 2], ['6-quick.mp4', all, 2], ['7-vfr_edit.mp4', held(all), 2],
]) {
  if (!files.includes(name)) { check(false, `${name}: not written`); continue; }
  const file = `${data}/${name}`;
  const got = pictures(file, 'gray', 1).map(p => [0, 1, 2, 3, 4, 5, 6, 7].reduce((v, b) => v | (p[10 * W + b * 20 + 10] > 128) << b, 0));
  const wrong = want.filter((v, i) => got[i] !== v).length;
  const times = run('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', file]).stdout
    .toString().trim().split(/\s+/).map(parseFloat);
  const late = times.filter((t, i) => Math.abs(t - i / 30) > .0015).length;
  const errors = run('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-']).stderr.toString().trim();
  const off = Math.max(...patches(file).map((v, i) => Math.abs(v - colors[i])));
  let sound = 'no sound';
  let soundOk = beep === null;
  const streams = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', file]).stdout.toString();
  if (/audio/.test(streams)) {
    const pcm = run('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-']).stdout;
    let first = -1;
    for (let i = 0; i < pcm.length / 4; i++) if (Math.abs(pcm.readFloatLE(i * 4)) > .2) { first = i / 48000; break; }
    const length = pcm.length / 4 / 48000;
    soundOk = beep !== null && Math.abs(first - beep) < .05 && Math.abs(length - want.length / 30) < .1;
    sound = `beep at ${first.toFixed(3)} s (want ${beep}), sound ${length.toFixed(2)} s`;
  }
  check(got.length === want.length && !wrong && !late && !errors && off <= 12 && soundOk,
    `${name}: ${got.length}/${want.length} frames, ${wrong} wrong, ${late} off time, colors within ${off}, ${sound}${errors ? ', decode errors: ' + errors : ''}`);
}
check(/cancel: Export cancelled\. \[at frame \d+ of 150/.test(said), 'Cancel stops the export after progress was shown');
check(/cut-source: Export failed: (the picture stops at|the video could not be decoded at)/.test(said), 'a cut-off source is reported as failed');
check(files.filter(n => /\.(mp4|webm)$/.test(n)).length === 8, 'the cancelled and the failed export wrote nothing');
check((said.match(/: Exported/g) || []).length === 8, 'all eight good exports said "Exported"');
check(/page was hidden: true/.test(said), 'the hidden-page case really ran hidden');
check(/script errors: *(\n|$)/.test(said), 'no script errors');
process.exit(ok ? 0 : 1);
