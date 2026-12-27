// Run by export-frames.js in a second copy of the app: keeps the graphics card busy while the first one exports.
// Without this the AMD hardware decoder's wrong frames do not show up.
(async () => {
  await formatsReady;
  const end = Date.now() + 600000;
  while (Date.now() < end) {
    for (const [width, height] of [[1920, 1080], [3840, 2160]]) {
      for (const fmt of FORMATS.slice(0, 2)) {
        await encodeMovie({ fmt, width, height, fps: 30, count: 12, bitrate: 8e6, sound: null,
          draw: (k, g) => { g.fillStyle = 'hsl(' + k * 30 + ' 80% 50%)'; g.fillRect(0, 0, width, height); } }).catch(() => {});
      }
    }
  }
})()
