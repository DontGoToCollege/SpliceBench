# Changelog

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
