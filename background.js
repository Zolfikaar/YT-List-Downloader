// Background service worker for YouTube Playlist Downloader

// Backend service URL - update this to your backend URL
const BACKEND_URL = "http://localhost:3001";

// Download state management
let activeDownloads = new Map(); // downloadId -> downloadState
let downloadQueue = new Map(); // downloadId -> queue
let progressTimers = new Map(); // downloadId -> intervalId

// Check backend service health
async function checkBackendHealth() {
  try {
    console.log(`[Backend Health] Checking ${BACKEND_URL}/health`);
    const response = await fetch(`${BACKEND_URL}/health`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      console.error(`[Backend Health] HTTP error! status: ${response.status}`);
      return false;
    }
    
    const data = await response.json();
    console.log(`[Backend Health] Response:`, data);
    return data.status === "OK";
  } catch (error) {
    console.error("[Backend Health] Fetch failed:", error);
    console.error("[Backend Health] Error details:", {
      message: error.message,
      name: error.name,
      stack: error.stack
    });
    return false;
  }
}

// Handle messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "startDownloads") {
    handleDownloads(request.data)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true; // Keep message channel open for async response
  } else if (request.action === "pauseDownloads") {
    pauseDownloads(request.downloadId);
    sendResponse({ success: true });
  } else if (request.action === "resumeDownloads") {
    resumeDownloads(request.downloadId);
    sendResponse({ success: true });
  } else if (request.action === "cancelDownloads") {
    cancelDownloads(request.downloadId);
    sendResponse({ success: true });
  } else if (request.action === "checkBackendHealth") {
    checkBackendHealth()
      .then((isHealthy) => {
        console.log(`[Backend Health] Health check result: ${isHealthy}`);
        sendResponse({ success: true, isHealthy });
      })
      .catch((error) => {
        console.error(`[Backend Health] Error in checkBackendHealth:`, error);
        sendResponse({ 
          success: false, 
          isHealthy: false,
          error: error.message || String(error),
          details: {
            name: error.name,
            stack: error.stack
          }
        });
      });
    return true;
  } else if (request.action === "openDownloadFolder") {
    openDownloadFolder(request.playlist)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  } else if (request.action === "showCompletionNotification") {
    const { completed, failed, total } = request.data;
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon48.png",
      title: "Downloads Complete!",
      message: `${completed} videos downloaded successfully${failed > 0 ? `, ${failed} failed` : ""}`
    });
    sendResponse({ success: true });
  }
});

// Handle downloads
async function handleDownloads(data) {
  const { playlist, videos, format, downloadId } = data;

  // Check if backend is healthy before starting downloads
  const isBackendHealthy = await checkBackendHealth();
  if (!isBackendHealthy) {
    throw new Error(
      "Backend service is not available. Please ensure the backend server is running at " +
        BACKEND_URL
    );
  }

  // Initialize download state
  const downloadState = {
    id: downloadId,
    playlist,
    videos,
    format,
    total: videos.length,
    completed: 0,
    failed: 0,
    current: null,
    isPaused: false,
    isCancelled: false,
    queue: [...videos],
    activeDownloads: new Set(),
  };

  activeDownloads.set(downloadId, downloadState);

  try {
    // Start processing downloads
    startProgressHeartbeat(downloadId);
    await processDownloadQueue(downloadId);

    const finalState = activeDownloads.get(downloadId);
    if (finalState) {
      return {
        success: true,
        message: `Downloaded ${finalState.completed} videos successfully. ${finalState.failed} failed.`,
        total: finalState.total,
        completed: finalState.completed,
        failed: finalState.failed,
      };
    }
  } catch (error) {
    console.error("Download error:", error);
    return { success: false, error: error.message };
  } finally {
    // Clean up
    stopProgressHeartbeat(downloadId);
    activeDownloads.delete(downloadId);
  }
}

// Process download queue
async function processDownloadQueue(downloadId) {
  const downloadState = activeDownloads.get(downloadId);
  if (!downloadState) return;

  const maxConcurrent = 3; // Limit concurrent downloads

  while (downloadState.queue.length > 0 && !downloadState.isCancelled) {
    // Wait if paused
    while (downloadState.isPaused && !downloadState.isCancelled) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    if (downloadState.isCancelled) break;

    // Start downloads up to max concurrent
    while (
      downloadState.activeDownloads.size < maxConcurrent &&
      downloadState.queue.length > 0 &&
      !downloadState.isCancelled
    ) {
      const video = downloadState.queue.shift();
      downloadState.current = video;
      downloadState.activeDownloads.add(video.videoId);

      // Update progress
      updateDownloadProgress(downloadId);

      // Start download
      downloadVideo(
        video,
        downloadState.format,
        downloadState.playlist.title,
        downloadId
      )
        .then((result) => {
          downloadState.completed++;
          downloadState.activeDownloads.delete(video.videoId);
          updateDownloadProgress(downloadId);
        })
        .catch((error) => {
          console.error(`Failed to download ${video.title}:`, error);
          downloadState.failed++;
          downloadState.activeDownloads.delete(video.videoId);
          updateDownloadProgress(downloadId);
        });
    }

    // Wait a bit before checking again
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  // Wait for remaining active downloads to complete
  while (downloadState.activeDownloads.size > 0 && !downloadState.isCancelled) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

// Update download progress
function updateDownloadProgress(downloadId) {
  const downloadState = activeDownloads.get(downloadId);
  if (!downloadState) return;

  // Send progress update to popup
  chrome.runtime.sendMessage({
    action: "downloadProgress",
    data: {
      downloadId,
      completed: downloadState.completed,
      failed: downloadState.failed,
      current: downloadState.current,
      total: downloadState.total,
      activeCount: downloadState.activeDownloads.size,
      queueRemaining: downloadState.queue.length,
    },
  });
}

// Periodic heartbeat to keep UI progress responsive during fetch+write phases
function startProgressHeartbeat(downloadId) {
  stopProgressHeartbeat(downloadId);
  const id = setInterval(() => {
    const state = activeDownloads.get(downloadId);
    if (!state) {
      stopProgressHeartbeat(downloadId);
      return;
    }
    updateDownloadProgress(downloadId);
    // Stop when queue empty and no active downloads
    if (state.queue.length === 0 && state.activeDownloads.size === 0) {
      stopProgressHeartbeat(downloadId);
    }
  }, 500);
  progressTimers.set(downloadId, id);
}

function stopProgressHeartbeat(downloadId) {
  const id = progressTimers.get(downloadId);
  if (id) {
    clearInterval(id);
    progressTimers.delete(downloadId);
  }
}

// Pause downloads
function pauseDownloads(downloadId) {
  const downloadState = activeDownloads.get(downloadId);
  if (downloadState) {
    downloadState.isPaused = true;
    console.log(`Downloads paused for ${downloadId}`);
  }
}

// Resume downloads
function resumeDownloads(downloadId) {
  const downloadState = activeDownloads.get(downloadId);
  if (downloadState) {
    downloadState.isPaused = false;
    console.log(`Downloads resumed for ${downloadId}`);
  }
}

// Cancel downloads
function cancelDownloads(downloadId) {
  const downloadState = activeDownloads.get(downloadId);
  if (downloadState) {
    downloadState.isCancelled = true;
    downloadState.isPaused = false;

    // Cancel any active downloads
    downloadState.activeDownloads.clear();
    downloadState.queue = [];

    console.log(`Downloads cancelled for ${downloadId}`);

    // Send final progress update
    updateDownloadProgress(downloadId);
  }
}

// Download a single video
async function downloadVideo(video, format, playlistTitle, downloadId) {
  const videoUrl = `https://www.youtube.com/watch?v=${video.videoId}`;
  const sanitizedTitle = sanitizeFilename(video.title);
  const sanitizedPlaylistTitle = sanitizeFilename(playlistTitle);

  // Create filename based on format
  const filename = createFilename(
    sanitizedTitle,
    format,
    sanitizedPlaylistTitle
  );

  try {
    // Use backend to handle the actual download
    const response = await fetch(`${BACKEND_URL}/download`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: videoUrl,
        // Prefer progressive MP4 (video+audio in one). If the selected preset is audio-only, backend should convert to mp3.
        format: getFormatString(format),
        filename: filename,
      }),
    });

    if (!response.ok) {
      throw new Error(`Backend service error: ${response.status}`);
    }

    const data = await response.json();

    if (data.success) {
      console.log(`Successfully downloaded: ${video.title}`);

      // Show notification
      chrome.notifications.create({
        type: "basic",
        iconUrl: "icons/icon48.png",
        title: "Download Complete",
        message: `${video.title} saved to Downloads/YouTube Downloads/`,
      });

      return { success: true, filename: data.filename };
    } else {
      throw new Error(data.error || "Backend download failed");
    }
  } catch (error) {
    console.error(`Failed to download ${video.title}:`, error);
    throw error;
  }
}

// Get format string for backend
function getFormatString(format) {
  const formatMap = {
    // Use ffmpeg merging for best quality (video+audio separate streams)
    mp4_1080p:
      "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best",
    mp4_720p:
      "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best",
    mp4_480p:
      "bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480][ext=mp4]/best",
    mp4_144p:
      "bestvideo[height<=144][ext=mp4]+bestaudio[ext=m4a]/best[height<=144][ext=mp4]/best",
    // Audio-only with ffmpeg conversion to mp3
    mp3_audio: "bestaudio[ext=m4a]/bestaudio",
  };

  return formatMap[format] || formatMap["mp4_720p"];
}

// Create filename based on format
function createFilename(title, format, playlistTitle) {
  const formatExt = getFormatExtension(format);
  const sanitizedTitle = title.replace(/[<>:"/\\|?*]/g, "_").substring(0, 100);

  // Return path relative to Downloads/YouTube Downloads folder
  return `${playlistTitle}/${sanitizedTitle}.${formatExt}`;
}

// Get file extension for format
function getFormatExtension(format) {
  const extensions = {
    mp4_1080p: "mp4",
    mp4_720p: "mp4",
    mp4_480p: "mp4",
    mp4_144p: "mp4",
    mp3_audio: "mp3",
  };

  return extensions[format] || "mp4";
}

// Sanitize filename
function sanitizeFilename(filename) {
  return filename
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\s+/g, "_")
    .substring(0, 50);
}

// Handle installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    console.log("YouTube Playlist Downloader installed");

    // Set up default settings
    chrome.storage.local.set({
      defaultFormat: "mp4_1080p",
      maxConcurrentDownloads: 3,
      downloadPath: "YouTube Downloads",
      backendUrl: BACKEND_URL,
    });

    // Show welcome notification with download location info
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon48.png",
      title: "YouTube Playlist Downloader",
      message:
        "Extension installed! Videos will be saved to Downloads/YouTube Downloads/",
    });
  }
});

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
  // This will open the popup automatically due to manifest configuration
  console.log("Extension icon clicked");
});

// Periodic health check
setInterval(async () => {
  const isHealthy = await checkBackendHealth();
  if (!isHealthy) {
    console.warn("Backend service is not responding");
  }
}, 30000); // Check every 30 seconds

// Open download folder
async function openDownloadFolder(playlistTitle) {
  try {
    const sanitizedTitle = sanitizeFilename(playlistTitle);
    
    // Send just the playlist name, backend will handle the full path
    const response = await fetch(`${BACKEND_URL}/open-folder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderPath: sanitizedTitle })
    });
    
    if (response.ok) {
      const data = await response.json();
      return { success: data.success };
    } else {
      return { success: false, error: "Backend service unavailable" };
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// Clean up on extension unload
chrome.runtime.onSuspend.addListener(() => {
  // Cancel all active downloads
  for (const [downloadId, downloadState] of activeDownloads) {
    downloadState.isCancelled = true;
  }
  activeDownloads.clear();
});
