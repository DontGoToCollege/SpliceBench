# Changelog

## 2.1.1 (2026-12-26)

- Fixed: after **Quick save** the crop, trim, speed, adjustments and layers stayed applied to the saved file, so a
  second Quick save did them again and damaged it. Hidden layers, and the trim when you save the whole clip, are kept.
- Fixed: speed, volume and mute carried over to the next file you opened.

## 2.1.0 (2026-12-26)

- Export draws and encodes every frame, one by one: no more frozen starts, and no missing or out-of-order frames. It
  can take 2-3 times as long as the clip plays, or more.
- Fixed: wrong pictures in exports on some graphics cards under load.
- "Exported" is said only once the file is written. A source that stops partway is reported as failed.
- MP4 (H.264 + AAC) and WebM (VP9, VP8 or AV1 with Opus).
- The frame rate box keeps values like 29.97.
- "Silence speakers while recording" is gone: export no longer plays anything.
- Fixed: Quick save could drop the sound if it ran before the sound had been read, or on a file over 420 MB.
- Fixed: **Save as…** could empty an existing file before writing it; a failed write then lost the old one.

## 2.0.2 (2026-12-26)

- The window title and the header show the version number.

## 2.0.1 (2026-11-11)

- Fixed: saving a second file in one session (for example a second export) could be held up by a hidden "download
  multiple files" permission.
- The build's self-check now also exports a test clip.

## 2.0.0 (2026-11-11)

- Splice Bench is now a desktop program: one portable `SpliceBench.exe` instead of an HTML file in a browser.
- Saving (exports, `.splice` edits, PNG frames) uses normal Windows Save dialogs.
- **Save as…** and **Quick save** always work. In the browser they depended on a feature some browsers turn off.
- MP4 (H.264 + AAC) export is available alongside WebM.
- Closing with unsaved edits asks first.
- Window size and position are remembered in `SpliceBench-Data` beside the exe.

## 1.0.0

- The original single-file HTML app.
