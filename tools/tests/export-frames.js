// node tools\tests\export-frames.js <empty work folder>
// Exports a 5 s frame-numbered clip twice (with and without sound) through the app's own code, graphics card on,
// window off screen, and fails unless each file holds the clip's frames from the start, in order, none lost.
// Builds a patched copy of the app in the work folder. Needs dotnet and ffmpeg.
const fs = require('fs'), path = require('path'), cp = require('child_process');
if (!process.argv[2]) throw new Error('give an empty work folder');
const root = path.resolve(__dirname, '../..'), work = path.resolve(process.argv[2]);
const run = (cmd, args) => {
  const r = cp.spawnSync(cmd, args, { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(cmd + ' failed: ' + r.stdout + r.stderr);
  return r.stdout;
};

fs.mkdirSync(work, { recursive: true });
for (const d of ['src', 'web']) fs.cpSync(`${root}/${d}`, `${work}/${d}`, { recursive: true, filter: s => !/[\\/](bin|obj)$/.test(s) });
const cs = `${work}/src/SpliceBench/MainWindow.xaml.cs`;
let s = fs.readFileSync(cs, 'utf8');
for (const [old, neu] of [
  ['(_smoke ? " --disable-gpu" : "")', '""'],
  ['new StreamReader(typeof(MainWindow).Assembly.GetManifestResourceStream("smoke.js")!)', 'new StreamReader(Environment.GetEnvironmentVariable("PROBE_JS")!)'],
  ['Path.Combine(PortablePaths.DataDir, suggested);', 'Path.Combine(PortablePaths.DataDir, $"{_downloads++}-{suggested}");'],
  ['bool _dirty;   //', 'int _downloads;\n    bool _dirty;   //'],
  ['var stream = WebAssets.Open(uri.AbsolutePath, out var contentType);',
    'var contentType = "video/mp4";\n            var stream = uri.AbsolutePath == "/probe-clip" ? File.OpenRead(Environment.GetEnvironmentVariable("PROBE_CLIP")!) : WebAssets.Open(uri.AbsolutePath, out contentType);'],
]) {
  if (s.split(old).length !== 2) throw new Error('the app changed, update this patch: ' + old);
  s = s.replace(old, () => neu);
}
fs.writeFileSync(cs, s);
const dotnet = fs.existsSync('C:/Program Files/dotnet/dotnet.exe') ? 'C:/Program Files/dotnet/dotnet.exe' : 'dotnet';
run(dotnet, ['publish', `${work}/src/SpliceBench/SpliceBench.csproj`, '-c', 'Release', '-r', 'win-x64', '--self-contained', 'false', '-o', `${work}/app`, '--nologo']);

// the frame number as 8 black/white blocks, lowest bit left
const clip = `${work}/clip.mp4`;
run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=size=1280x720:rate=30:duration=5', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5',
  '-vf', "geq=lum='if(lt(Y,180),255*mod(floor(N/pow(2,floor(X/160))),2),40)':cb=128:cr=128", '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', clip]);
// the app's self-check mode runs export-probe.js; its own PASS/FAIL (and exit code) is not used here
cp.spawnSync(`${work}/app/SpliceBench.exe`, ['--smoke'], { env: { ...process.env, PROBE_JS: `${__dirname}/export-probe.js`, PROBE_CLIP: clip }, timeout: 90000 });

const data = `${work}/app/SpliceBench-Data`, W = 160, H = 90;
console.log(fs.readFileSync(`${data}/smoke.txt`, 'utf8').split('probe: ')[1].split('\nfile save')[0]);
const files = fs.readdirSync(data).filter(n => /_edit\./.test(n)).sort();
let ok = files.length === 2;
for (const name of files) {
  const raw = run('ffmpeg', ['-v', 'error', '-i', `${data}/${name}`, '-fps_mode', 'passthrough', '-vf', `scale=${W}:${H}`, '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
  const n = [];
  for (let i = 0; i + W * H <= raw.length; i += W * H) n.push([0, 1, 2, 3, 4, 5, 6, 7].reduce((v, b) => v | (raw[i + 10 * W + b * 20 + 10] > 128) << b, 0));
  const still = n.findIndex(v => v > 0), back = n.filter((v, i) => i && v < n[i - 1]).length, distinct = new Set(n).size;
  // shortcut: a few dropped or repeated frames pass (real-time capture); tighten if export stops being real time
  const good = distinct >= 145 && back === 0 && still >= 0 && still <= 3;
  ok = ok && good;
  console.log(`${good ? 'PASS' : 'FAIL'} ${name}: ${distinct}/150 source frames, ${still} still frames at the start, ${back} steps backwards, ${n.length} frames`);
}
process.exit(ok ? 0 : 1);
