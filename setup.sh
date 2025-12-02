#!/bin/bash

# WhatsApp Multi-Session Setup Script
# This script will install dependencies and start the application

set -e

echo "================================================"
echo "WhatsApp Multi-Session Manager - Setup"
echo "================================================"
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed!"
    echo "Please install Node.js from: https://nodejs.org/"
    exit 1
fi

echo "✓ Node.js found: $(node --version)"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed!"
    exit 1
fi

echo "✓ npm found: $(npm --version)"
echo ""

# Install dependencies
echo "📦 Installing dependencies..."
npm install

echo ""
echo "================================================"
echo "✅ Setup complete!"
echo "================================================"
echo ""
echo "To start the application, run:"
echo "  npm start"
echo ""
echo "Keyboard shortcuts:"
echo "  Ctrl+T    - Add new session"
echo "  Ctrl+W    - Close current session"
echo "  Ctrl+H    - Hide/Show session"
echo "  Ctrl++/-  - Zoom in/out"
echo "  Ctrl+0    - Reset zoom"
echo ""
