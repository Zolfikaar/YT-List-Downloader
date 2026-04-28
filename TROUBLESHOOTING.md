# Troubleshooting Guide

## Common Issues and Solutions

### 🚫 Downloads Not Working (Videos fetched but not downloading)

This is the most common issue. Here's how to fix it:

#### Step 1: Test Your Backend Setup

```bash
cd backend
npm test
```

This will check:

- Node.js version
- yt-dlp installation
- Downloads directory
- YouTube connection

#### Step 2: Start the Backend Service

```bash
cd backend
npm start
```

You should see:

```
YouTube Downloader Backend running on port 3000
Health check: http://localhost:3000/health
```

#### Step 3: Verify Backend is Running

Open http://localhost:3000/health in your browser. You should see:

```json
{
  "status": "OK",
  "timestamp": "...",
  "backendUrl": "http://localhost:3000",
  "downloadsDir": "..."
}
```

### 🔧 yt-dlp Not Installed

If you get "yt-dlp is not installed":

**Windows:**

```bash
pip install yt-dlp
```

**macOS:**

```bash
brew install yt-dlp
# or
pip install yt-dlp
```

**Linux:**

```bash
pip install yt-dlp
# or
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
sudo chmod a+rx /usr/local/bin/yt-dlp
```

### 🐍 Python Not Found

If you get "python is not recognized":

**Windows:**

1. Install Python from https://python.org
2. Make sure to check "Add Python to PATH" during installation
3. Restart your command prompt

**macOS/Linux:**

```bash
# Try python3 instead
python3 -m yt_dlp --version
```

If python3 works, update `backend/server.js` line 95:

```javascript
const ytdlp = spawn("python3", [...args, url]);
```

### 🔑 YouTube API Issues

If playlist analysis fails:

1. Check your API key in `popup.js` (line 2)
2. Ensure YouTube Data API v3 is enabled in Google Cloud Console
3. Check API quota limits

### 🌐 Network/Firewall Issues

If downloads fail with network errors:

1. Check if your firewall blocks localhost:3000
2. Try disabling antivirus temporarily
3. Check if corporate firewall blocks YouTube access

### 📁 Permission Issues

If downloads fail with permission errors:

1. Check Downloads folder permissions
2. Run terminal/command prompt as administrator
3. Try changing download location in `backend/server.js`

### 🔄 Port Already in Use

If you get "port 3000 already in use":

```bash
# Windows
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# macOS/Linux
lsof -ti:3000 | xargs kill -9
```

Or change the port in `backend/server.js` and `background.js`.

### 🏗️ Chrome Extension Issues

#### Extension Not Loading

1. Go to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Reload" on the extension
4. Check for errors in the console

#### Extension Not Detecting Playlists

1. Refresh the YouTube page
2. Make sure the URL contains `list=`
3. Try manually pasting the playlist URL

#### "Backend service not available" Error

1. Make sure backend is running (`npm start`)
2. Check if localhost:3000 is accessible
3. Look for browser console errors

## Quick Diagnosis

Run this checklist:

- [ ] Node.js 16+ installed: `node --version`
- [ ] yt-dlp installed: `python -m yt_dlp --version`
- [ ] Backend dependencies installed: `cd backend && npm install`
- [ ] Backend running: `npm start` (in backend folder)
- [ ] Health check working: http://localhost:3000/health
- [ ] Extension loaded in Chrome
- [ ] YouTube API key configured

## Getting Help

If you're still having issues:

1. Run `npm test` in the backend folder and share the output
2. Check browser console for errors (F12)
3. Check terminal output when running the backend
4. Provide your operating system and versions

## Common Error Messages

### "Backend service is not available"

- Backend server is not running
- Run `cd backend && npm start`

### "yt-dlp failed"

- Video might be private or deleted
- Network connection issues
- yt-dlp needs updating: `pip install --upgrade yt-dlp`

### "API quota exceeded"

- YouTube API daily limit reached
- Wait 24 hours or create new API key

### "Permission denied"

- Downloads folder permission issues
- Run as administrator or change download location

### "Extension could not load"

- Missing files in extension folder
- Check manifest.json is present
- Reload extension in Chrome

## Performance Tips

1. **Limit concurrent downloads**: Reduce `maxConcurrent` in `background.js`
2. **Choose lower quality**: Use 720p or 480p for faster downloads
3. **Check available space**: Ensure enough disk space for downloads
4. **Update yt-dlp regularly**: `pip install --upgrade yt-dlp`
