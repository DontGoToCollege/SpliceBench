# Splice Bench

A small video workstation for fixing up one clip: trim it, crop it, adjust the picture, put text, shapes and images
on top, and export the result. One `SpliceBench.exe` with no install and no internet. Your videos never leave your
computer.

## Download

Download `SpliceBench.exe` from the [latest release](https://github.com/DontGoToCollege/SpliceBench/releases/latest). It's a single program: no installer, just run it.

## Use it

1. Run `SpliceBench.exe` and drop a video on the window, or click **Open video**.
2. Edit:
   - **Trim** with *Mark in* and *Mark out* (or drag the ends on the timeline).
   - **Adjust**: brightness, contrast, saturation, hue, blur, grayscale, sepia, invert.
   - **Frame**: crop, scale, move, rotate, flip, output size and background.
   - **Layers**: add text, shapes and images, and set when each one appears.
   - **Output**: frame rate, playback speed, volume, mute.
3. **Export video…** saves an MP4 or WebM. Export draws and encodes every frame one by one, so no frame is lost, but
   it can take several times as long as the clip plays. It says "Exported" only once the whole file is written.

Also:

- **Save edit** keeps all your changes in a small `.splice` file. To carry on later, open the same video, then
  **Open edit**.
- **Quick save** re-encodes the video and overwrites the original file. There is no undo for that. The saved
  edits are then part of the file, so they are cleared from the editor.
- **Frame → PNG** saves the current frame as a picture.
- Closing with unsaved edits asks first.
- Press **?** in the app for the keyboard shortcuts.

The app keeps its window position and other data in a `SpliceBench-Data` folder beside the exe, so you can carry both
on a USB stick. If that folder can't be written, it uses `%LOCALAPPDATA%\SpliceBench` instead.

Needs the Microsoft Edge **WebView2 runtime**, which is built into Windows 11 and already on most Windows 10 PCs. If
it's missing, the app says so instead of loading. Video formats are the ones that runtime can play: MP4, WebM and MOV
work; MKV and AVI usually don't.

## History

Splice Bench began as a single HTML file opened in a browser (version 1.0.0, still on the
[releases page](https://github.com/DontGoToCollege/SpliceBench/releases)). From 2.0.0 it is a desktop program. See
[CHANGELOG.md](CHANGELOG.md).

## Build

```powershell
.\publish.ps1          # -> SpliceBench.exe (self-contained .NET 8 WPF + WebView2, about 63 MB)
.\publish.ps1 -Run
```

Needs the .NET 8 SDK. The script refuses to rebuild a version that is already in `Versions\Archive`, and only keeps a
build that passes its own self-check (`SpliceBench.exe --smoke`).

- `web\`: the whole app (plain HTML, CSS and JavaScript, no dependencies): `index.html`, `style.css` and `js\`.
  It still runs on its own in a browser that has WebCodecs (Chrome, Edge, Brave).
- `src\SpliceBench\`: the WPF shell. It serves `web\` from inside the exe on a private address and refuses every other
  request, so the app cannot reach the network. `AppInfo.cs` holds the app's name and colors; `smoke.js` is the
  self-check.
- `tools\make-icon.ps1`: redraws `src\SpliceBench\app.ico`.
- `--devtools` turns on the web inspector and right-click menu.

## License

MIT: free for anyone to use, change and share. See [LICENSE](LICENSE).
