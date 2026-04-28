// Content script for YouTube Playlist Downloader

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "getCurrentPageInfo") {
    const pageInfo = getCurrentPageInfo();
    sendResponse(pageInfo);
  }
});

// Get current page information
function getCurrentPageInfo() {
  const url = window.location.href;
  const isYouTube = url.includes("youtube.com");
  const isPlaylist = url.includes("list=");

  let playlistId = null;
  let videoId = null;
  let title = "";
  let channel = "";

  if (isYouTube) {
    // Extract playlist ID
    const playlistMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
    if (playlistMatch) {
      playlistId = playlistMatch[1];
    }

    // Extract video ID
    const videoMatch = url.match(/[?&]v=([a-zA-Z0-9_-]+)/);
    if (videoMatch) {
      videoId = videoMatch[1];
    }

    // Get page title
    title = document.title.replace(" - YouTube", "");

    // Try to get channel name
    const channelElement =
      document.querySelector('a[href*="/channel/"]') ||
      document.querySelector('a[href*="/c/"]') ||
      document.querySelector('a[href*="/user/"]');
    if (channelElement) {
      channel = channelElement.textContent.trim();
    }
  }

  return {
    url,
    isYouTube,
    isPlaylist,
    playlistId,
    videoId,
    title,
    channel,
  };
}

// Auto-detect when user is on a playlist page
function detectPlaylistPage() {
  const pageInfo = getCurrentPageInfo();

  if (pageInfo.isYouTube && pageInfo.isPlaylist) {
    // Send message to background script
    chrome.runtime.sendMessage({
      action: "playlistDetected",
      data: pageInfo,
    });
  }
}

// Add download button to YouTube playlist pages
function addDownloadButton() {
  const pageInfo = getCurrentPageInfo();

  if (pageInfo.isYouTube && pageInfo.isPlaylist) {
    // Check if button already exists
    if (document.getElementById("yt-playlist-downloader-btn")) {
      return;
    }

    // Find a good place to insert the button
    const targetContainer =
      document.querySelector("#top-level-buttons-computed") ||
      document.querySelector("#actions-inner") ||
      document.querySelector("#menu-container");

    if (targetContainer) {
      const downloadBtn = document.createElement("button");
      downloadBtn.id = "yt-playlist-downloader-btn";
      downloadBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>
        </svg>
        Download Playlist
      `;
      downloadBtn.style.cssText = `
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        border: none;
        border-radius: 8px;
        padding: 8px 16px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 8px;
        margin-left: 8px;
        transition: transform 0.2s ease;
      `;

      downloadBtn.addEventListener("click", () => {
        // Open extension popup
        chrome.runtime.sendMessage({ action: "openPopup" });
      });

      downloadBtn.addEventListener("mouseenter", () => {
        downloadBtn.style.transform = "translateY(-1px)";
      });

      downloadBtn.addEventListener("mouseleave", () => {
        downloadBtn.style.transform = "translateY(0)";
      });

      targetContainer.appendChild(downloadBtn);
    }
  }
}

// Remove download button when leaving playlist page
function removeDownloadButton() {
  const existingBtn = document.getElementById("yt-playlist-downloader-btn");
  if (existingBtn) {
    existingBtn.remove();
  }
}

// Monitor URL changes (for YouTube's SPA navigation)
let currentUrl = window.location.href;

function checkUrlChange() {
  if (window.location.href !== currentUrl) {
    currentUrl = window.location.href;
    removeDownloadButton();
    setTimeout(addDownloadButton, 1000); // Wait for page to load
  }
}

// Set up URL change monitoring
setInterval(checkUrlChange, 1000);

// Initial setup
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(addDownloadButton, 2000); // Wait for YouTube to load
});

// Also check when page is fully loaded
window.addEventListener("load", () => {
  setTimeout(addDownloadButton, 1000);
});

// Listen for YouTube's navigation events
if (typeof window.history !== "undefined") {
  const originalPushState = window.history.pushState;
  const originalReplaceState = window.history.replaceState;

  window.history.pushState = function (...args) {
    originalPushState.apply(this, args);
    setTimeout(() => {
      removeDownloadButton();
      addDownloadButton();
    }, 1000);
  };

  window.history.replaceState = function (...args) {
    originalReplaceState.apply(this, args);
    setTimeout(() => {
      removeDownloadButton();
      addDownloadButton();
    }, 1000);
  };
}

// Add keyboard shortcut (Ctrl+Shift+D)
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.shiftKey && event.key === "D") {
    event.preventDefault();
    const pageInfo = getCurrentPageInfo();

    if (pageInfo.isYouTube && pageInfo.isPlaylist) {
      chrome.runtime.sendMessage({ action: "openPopup" });
    }
  }
});

// Inject CSS for better styling
const style = document.createElement("style");
style.textContent = `
  #yt-playlist-downloader-btn:hover {
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  }
  
  #yt-playlist-downloader-btn:active {
    transform: translateY(0) !important;
  }
`;
document.head.appendChild(style);
