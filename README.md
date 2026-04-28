# YouTube Playlist Downloader Chrome Extension

A powerful Chrome extension that allows you to download YouTube playlist videos in various formats and resolutions with advanced progress tracking and download controls.

## Features

- 🎯 **Easy Playlist Analysis**: Paste any YouTube playlist URL and get detailed information
- 📹 **Multiple Video Formats**: Download in MP4 (1080p, 720p, 480p) and WebM (1080p)
- ✅ **Selective Downloads**: Choose specific videos from the playlist
- 🎨 **Modern UI**: Clean, intuitive interface with beautiful design
- 🔗 **Auto-Detection**: Automatically detects playlist URLs from current YouTube tabs
- ⌨️ **Keyboard Shortcuts**: Use Ctrl+Shift+D to quickly open the downloader
- 📊 **Progress Tracking**: Real-time progress bar with download status
- ⏸️ **Download Controls**: Pause, resume, and cancel downloads
- 🔒 **Secure API Key**: Environment-based configuration for security
- 📁 **Organized Downloads**: Videos saved to Downloads/YouTube Downloads folder
- 🔧 **Easy Troubleshooting**: Built-in backend testing and comprehensive troubleshooting guide

## Quick Start

**Having trouble with downloads? Follow these 3 steps:**

1. **Install dependencies:**

   ```bash
   pip install yt-dlp
   ```

2. **Start the backend:**

   ```bash
   cd backend
   npm install
   npm start
   ```

3. **Test the setup:**
   ```bash
   npm test
   ```

If all tests pass, your downloads should work! For detailed setup instructions, see the [Installation](#installation) section below.

## New Features in v1.1

### 🔒 **Enhanced Security**

- **Environment Variables**: API keys stored in `.env` file
- **Secure Configuration**: No hardcoded sensitive data
- **Git Ignore**: Sensitive files excluded from version control

### 📊 **Progress Tracking**

- **Real-time Progress Bar**: Visual progress indicator
- **Download Statistics**: Completed/failed video counts
- **Current Video Display**: Shows which video is being downloaded
- **Percentage Completion**: Accurate progress percentage

### ⏸️ **Download Controls**

- **Pause Downloads**: Temporarily stop all downloads
- **Resume Downloads**: Continue paused downloads
- **Cancel Downloads**: Stop all downloads completely
- **Queue Management**: Intelligent download queuing

## Installation

### Method 1: Load as Unpacked Extension (Development)

1. **Download or Clone** this repository to your local machine
2. **Open Chrome** and navigate to `chrome://extensions/`
3. **Enable Developer Mode** by toggling the switch in the top right
4. **Click "Load unpacked"** and select the folder containing the extension files
5. **Pin the extension** to your toolbar for easy access

### Method 2: Install from Chrome Web Store (Coming Soon)

_This extension will be available on the Chrome Web Store soon._

## Setup

### YouTube API Key (Required)

1. Go to the [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the **YouTube Data API v3**
4. Create credentials (API Key)
5. **Create a `.env` file** in the root directory:
   ```bash
   YOUTUBE_API_KEY=your_api_key_here
   BACKEND_URL=http://localhost:3000
   ```

### Backend Service Setup (For Actual Downloads)

The extension includes a complete Node.js backend that uses `yt-dlp` for video downloads.

**Option 1: Local Backend (Recommended)**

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

## Usage

### Basic Usage

1. **Navigate to a YouTube playlist** or paste a playlist URL
2. **Click the extension icon** in your Chrome toolbar
3. **Click "Analyze Playlist"** to load playlist information
4. **Select your preferred format**
5. **Choose download option**:
   - "Download All Videos" - Downloads the entire playlist
   - "Download Selected" - Downloads only checked videos

### Advanced Features

- **Auto-Detection**: When you're on a YouTube playlist page, the extension automatically detects the playlist
- **Keyboard Shortcut**: Press `Ctrl+Shift+D` while on a playlist page to open the downloader
- **Format Selection**: Choose from multiple video formats based on your needs
- **Progress Monitoring**: Watch real-time progress with detailed statistics
- **Download Control**: Pause, resume, or cancel downloads at any time

### Progress Tracking

The extension provides comprehensive progress tracking:

- **Progress Bar**: Visual indicator showing download completion
- **Statistics**: Shows completed, failed, and total video counts
- **Current Video**: Displays which video is currently being downloaded
- **Percentage**: Real-time completion percentage
- **Status Updates**: Live updates as downloads progress

### Download Controls

- **Pause**: Temporarily stop all downloads (downloads can be resumed)
- **Resume**: Continue paused downloads from where they left off
- **Cancel**: Stop all downloads completely (cannot be resumed)

## Supported Formats

### Video Formats

- **MP4 1080p**: High-quality video with 1080p resolution (includes audio)
- **MP4 720p**: Good quality video with 720p resolution (includes audio)
- **MP4 480p**: Standard quality video with 480p resolution (includes audio)
- **WebM 1080p**: High-quality WebM format with 1080p resolution (includes audio)

> **Note**: All video formats include both video and audio streams in a single file.

## Download Location

Videos are automatically saved to your Downloads folder in the following structure:

```
Downloads/
└── YouTube Downloads/
    └── [Playlist Name]/
        ├── Video1.mp4
        ├── Video2.mp4
        └── ...
```

## File Structure

```
youtube-playlist-downloader/
├── manifest.json          # Extension manifest
├── popup.html            # Extension popup interface
├── popup.css             # Popup styling
├── popup.js              # Popup functionality
├── background.js         # Background service worker
├── content.js            # Content script for YouTube pages
├── .env                  # Environment variables (create this)
├── .gitignore           # Git ignore file
├── icons/                # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── backend/              # Backend service
│   ├── server.js
│   ├── package.json
│   └── downloads/
└── README.md             # This file
```

## Security Features

### Environment Variables

- API keys stored in `.env` file (not in code)
- `.env` file excluded from version control
- Secure configuration management

### API Key Management

- Automatic loading from environment
- Fallback to default key if needed
- No hardcoded sensitive data

## Troubleshooting

### Quick Fix for Download Issues

The most common issue is that downloads don't work even though playlists are fetched. This usually means the backend service isn't running.

**Quick Solution:**

1. **Test your backend setup:**

   ```bash
   cd backend
   npm test
   ```

2. **Start the backend service:**

   ```bash
   cd backend
   npm start
   ```

3. **Verify it's working:**
   - Open http://localhost:3000/health in your browser
   - You should see a JSON response with `"status": "OK"`

### Comprehensive Troubleshooting

For detailed troubleshooting of all common issues, see **[TROUBLESHOOTING.md](TROUBLESHOOTING.md)**.

This guide covers:

- Backend setup verification
- yt-dlp installation issues
- Python configuration problems
- Network and firewall issues
- Chrome extension problems
- Performance optimization

### Common Issues

1. **"Backend service not available" Error**

   - Backend server is not running
   - Run `cd backend && npm start`

2. **"yt-dlp failed" Error**

   - yt-dlp is not installed
   - Run `pip install yt-dlp`

3. **Extension not working on YouTube**

   - Refresh the YouTube page
   - Check if the extension is enabled
   - Clear browser cache and reload

4. **Progress bar not updating**
   - Check browser console for errors
   - Ensure backend service is running
   - Verify download permissions

### API Quota Limits

The YouTube Data API has daily quotas. If you hit the limit:

- Wait for the quota to reset (usually 24 hours)
- Create additional API keys
- Consider implementing caching for playlist data

## Development

### Prerequisites

- Node.js (for backend service)
- yt-dlp (for video downloads)
- Chrome browser

### Local Development

1. **Clone the repository**
2. **Create `.env` file** with your API key
3. **Set up the backend service** (see Setup section)
4. **Load the extension** in Chrome
5. **Make changes** to the code
6. **Reload the extension** in Chrome

### Environment Variables

Create a `.env` file in the root directory:

```bash
# YouTube Data API v3 Key
YOUTUBE_API_KEY=your_api_key_here

# Backend Service Configuration
BACKEND_URL=http://localhost:3000

# Download Settings
MAX_CONCURRENT_DOWNLOADS=3
DOWNLOAD_TIMEOUT=300000
```

### Building for Production

1. **Update the API key** in `.env` file
2. **Set up a production backend** service
3. **Update the backend URL** in `.env`
4. **Test thoroughly** before publishing

## Legal Notice

This extension is for personal use only. Please respect YouTube's Terms of Service and copyright laws. Only download content that you have permission to download.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

If you encounter any issues or have questions:

1. Check the troubleshooting section above
2. Verify all dependencies are installed
3. Check the browser console for error messages
4. Ensure your API key and backend service are working

## Changelog

### Version 1.1.0

- Added progress tracking with real-time progress bar
- Implemented download controls (pause, resume, cancel)
- Enhanced security with environment variables
- Added comprehensive download statistics
- Improved error handling and user feedback

### Version 1.0.0

- Initial release
- Basic playlist analysis
- Multiple format support
- Modern UI design
- Auto-detection of playlist URLs
