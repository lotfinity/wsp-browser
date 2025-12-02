You are an expert Electron developer. 

Write a complete minimal Electron app that does the following:

Goal:
- Create ONE Electron window that shows FOUR embedded browser views in a 2×2 grid layout.
- Each of the four views must use a SEPARATE persistent session (different storage/cookies), so they can each log into a different web account (e.g. different WhatsApp Web sessions).
- The four views should automatically resize when the main window is resized, always keeping the 2×2 grid.

Technical requirements:
1. Use plain JavaScript (no TypeScript).
2. Target a recent Electron version (e.g. ^32, but do not hard-code a specific version constraint).
3. Use `BrowserWindow` plus `BrowserView` (not `<webview>` tags).
4. For the four sessions, use Electron’s `partition` option with different names, e.g.:
   - "persist:session1"
   - "persist:session2"
   - "persist:session3"
   - "persist:session4"
5. Each BrowserView should load the same URL by default:
   - `https://web.whatsapp.com/`
   (but make it easy to change this URL in one place in the code).
6. Layout:
   - Create one `BrowserWindow` (e.g. 1600x900) with no menu bar.
   - Add four `BrowserView` instances to that window.
   - Arrange them in a 2×2 grid:
     - top-left
     - top-right
     - bottom-left
     - bottom-right
   - When the window is resized, recompute and update the bounds of all four BrowserViews so they always fill the window in a perfect grid (no overlap, no gaps).
7. Include basic window behavior:
   - Create the main window when the app is ready.
   - Re-create the window on macOS when the dock icon is clicked and no windows are open.
   - Quit when all windows are closed (except on macOS).
8. Add a small helper in the code to show how to change the URL for all four views in one place (e.g. a constant `START_URL` at the top of the main file).
9. Optionally, add a keyboard shortcut (like Ctrl+Shift+I) that toggles DevTools for the currently focused BrowserView, but this is not mandatory.

Project structure:
- Generate a `package.json` file with:
  - `"name"` set to something like `"multi-session-grid"`
  - `"main"` pointing to the main Electron script (e.g. `"main.js"`)
  - A `"start"` script that runs Electron, e.g. `"start": "electron ."`
  - Electron listed as a dependency or devDependency.
- Generate a main Electron file (e.g. `main.js`) that:
  - Sets up the Electron app, creates the window, creates the four BrowserViews, assigns them different `partition`s, loads the URL, and handles the resize logic.
- No frontend HTML is required beyond what Electron needs by default, since everything is done in BrowserViews.

Output:
- First, output the full `package.json`.
- Then output the full content of `main.js`.
- Make sure the code is self-contained and can be run with:
  1. `npm install`
  2. `npm start`

Make sure the code runs without syntax errors, and that each of the four BrowserViews has its own persistent session.
