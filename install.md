# Installation Guide

## Quick Setup

Follow these steps to install and set up the YouTube Playlist Downloader Chrome Extension:

### 1. Install the Chrome Extension

1. **Download the extension files** to your computer
2. **Open Chrome** and go to `chrome://extensions/`
3. **Enable Developer Mode** (toggle in top right)
4. **Click "Load unpacked"** and select the extension folder
5. **Pin the extension** to your toolbar

### 2. Set Up YouTube API Key

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable **YouTube Data API v3**
4. Create credentials (API Key)
5. Open `popup.js` and replace the API key:
   ```javascript
   const API_KEY = "YOUR_API_KEY_HERE";
   ```

### 3. Set Up Backend Service (Required for Downloads)

#### Option A: Local Backend (Recommended)

1. **Install Node.js** (version 16 or higher)
2. **Install yt-dlp**:

   ```bash
   # Windows (using chocolatey)
   choco install yt-dlp

   # macOS (using homebrew)
   brew install yt-dlp

   # Linux
   sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
   sudo chmod a+rx /usr/local/bin/yt-dlp
   ```

3. **Navigate to backend folder**:

   ```bash
   cd backend
   ```

4. **Install dependencies**:

   ```bash
   npm install
   ```

5. **Start the backend service**:

   ```bash
   npm start
   ```

6. **Verify it's running** by visiting `http://localhost:3000/health`

#### Option B: Use Public Service (Limited)

If you can't set up a local backend, the extension will show an error message when trying to download. You can still analyze playlists and view video information.

### 4. Test the Extension

1. **Go to a YouTube playlist** (e.g., any playlist URL)
2. **Click the extension icon** in your toolbar
3. **Paste the playlist URL** or let it auto-detect
4. **Click "Analyze Playlist"**
5. **Select a video format** and try downloading
6. **Check your Downloads/YouTube Downloads folder** for downloaded videos

## Download Location

Videos are automatically saved to your Downloads folder in this structure:

```
Downloads/
└── YouTube Downloads/
    └── [Playlist Name]/
        ├── Video1.mp4
        ├── Video2.mp4
        └── ...
```

## Troubleshooting

### Extension Not Loading

- Make sure all files are in the same folder
- Check that `manifest.json` is in the root folder
- Reload the extension in Chrome

### API Key Issues

- Verify the API key is correct
- Check that YouTube Data API v3 is enabled
- Ensure the API key has proper permissions

### Backend Service Issues

- Make sure Node.js is installed
- Verify yt-dlp is installed and working
- Check that port 3000 is not in use
- Look for error messages in the terminal

### Download Issues

- Ensure the backend service is running
- Check that yt-dlp can access YouTube
- Verify your internet connection
- Check Chrome's download settings

## File Structure

Your extension folder should look like this:

```
youtube-playlist-downloader/
├── manifest.json
├── popup.html
├── popup.css
├── popup.js
├── background.js
├── content.js
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── backend/
│   ├── server.js
│   ├── package.json
│   └── downloads/
└── README.md
```

## Next Steps

1. **Customize the extension** by modifying the code
2. **Add your own download formats** in `background.js`
3. **Deploy the backend** to a cloud service for production use
4. **Submit to Chrome Web Store** (requires additional setup)

## Support

If you encounter issues:

1. Check the troubleshooting section above
2. Verify all dependencies are installed
3. Check the browser console for error messages
4. Ensure your API key and backend service are working

## Legal Notice

This extension is for personal use only. Please respect YouTube's Terms of Service and copyright laws. Only download content that you have permission to download.
