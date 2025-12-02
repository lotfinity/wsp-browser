# WhatsApp Multi-Session Manager

A beautiful Electron app for managing multiple WhatsApp sessions in a grid layout.

## Features

- ✨ Multiple WhatsApp sessions in one window
- 🎨 Customizable colored frames for each session
- ⌨️ Chrome-like keyboard shortcuts
- 🔄 Session persistence and auto-restore
- 📊 Real-time system stats (CPU/RAM)
- 🎯 Auto-hiding control panels
- 🌈 Bootstrap 5 UI with modern design

## Keyboard Shortcuts

- `Ctrl+T` (Cmd+T on Mac) - New Session
- `Ctrl+W` - Close focused session
- `Ctrl+H` - Hide/Show focused session
- `Ctrl++` - Zoom in
- `Ctrl+-` - Zoom out
- `Ctrl+0` - Reset zoom
- `Ctrl+Shift+I` - Open DevTools

## Quick Start

### Easy Setup (Recommended)

**Linux/Mac:**
```bash
git clone https://github.com/lotfinity/wsp-browser.git
cd wsp-browser
./setup.sh
npm start
```

**Windows:**
```cmd
git clone https://github.com/lotfinity/wsp-browser.git
cd wsp-browser
setup.bat
npm start
```

The setup script automatically installs all dependencies for you!

### Manual Installation

```bash
npm install
npm start
```

### Build Installers

```bash
# Install dependencies
npm install

# Build for all platforms
npm run build

# Build for specific platform
npm run build:win   # Windows (NSIS installer)
npm run build:mac   # macOS (DMG)
npm run build:linux # Linux (DEB + AppImage)
```

## Development

1. Clone the repository
2. Run `npm install`
3. Run `npm start` to launch the app

## License

MIT
