// YouTube API Key - Load from environment or use default
let API_KEY = "AIzaSyDruJ1iLY5TJ22KCGjVvpBFbyIkya01MgA";

// Load API key from environment if available
async function loadApiKey() {
  try {
    // Try to load from .env file (for development)
    const response = await fetch(".env");
    if (response.ok) {
      const envContent = await response.text();
      const apiKeyMatch = envContent.match(/YOUTUBE_API_KEY=([^\n]+)/);
      if (apiKeyMatch) {
        API_KEY = apiKeyMatch[1];
      }
    }
  } catch (error) {
    console.log("Using default API key");
  }
}

// DOM elements
const playlistUrlInput = document.getElementById("playlistUrl");
const analyzeBtn = document.getElementById("analyzeBtn");
const loadingDiv = document.getElementById("loading");
const errorDiv = document.getElementById("error");
const playlistInfoDiv = document.getElementById("playlistInfo");
const videoListDiv = document.getElementById("videoList");
const videoItemsDiv = document.getElementById("videoItems");
const downloadAllBtn = document.getElementById("downloadAllBtn");
const downloadSelectedBtn = document.getElementById("downloadSelectedBtn");
const downloadAudioBtn = document.getElementById("downloadAudioBtn");
const uncheckAllBtn = document.getElementById("uncheckAllBtn");

// State
let currentPlaylist = null;
let currentVideos = [];
let downloadState = {
  isDownloading: false,
  isPaused: false,
  totalVideos: 0,
  completedVideos: 0,
  failedVideos: 0,
  currentVideo: null,
  downloadId: null,
};

// Event listeners
analyzeBtn.addEventListener("click", analyzePlaylist);
document.getElementById("testBackendBtn").addEventListener("click", testBackendConnection);
downloadAllBtn.addEventListener("click", () => downloadVideos("all"));
downloadSelectedBtn.addEventListener("click", () => downloadVideos("selected"));
downloadAudioBtn.addEventListener("click", () => downloadVideos("audio"));
uncheckAllBtn.addEventListener("click", () => {
  const checkboxes = document.querySelectorAll(".video-checkbox");
  checkboxes.forEach((cb) => (cb.checked = false));
});

// Extract playlist ID from URL
function extractPlaylistId(url) {
  const match = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

// Show/hide elements
function showElement(element) {
  element.classList.remove("hidden");
}

function hideElement(element) {
  element.classList.add("hidden");
}

// Show error message
function showError(message, type = "error") {
  errorDiv.textContent = message;
  errorDiv.className = type === "success" ? "error success" : "error";
  showElement(errorDiv);
  if (type !== "success") {
    hideElement(loadingDiv);
    hideElement(playlistInfoDiv);
  }
}

// Clear error message
function clearError() {
  hideElement(errorDiv);
}

// Test backend connection
async function testBackendConnection() {
  clearError();
  showElement(loadingDiv);
  
  try {
    console.log("Testing backend connection...");
    const healthResponse = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ action: "checkBackendHealth" }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
    
    console.log("Health response:", healthResponse);
    
    if (!healthResponse) {
      showError(`❌ No response from background script. Make sure the extension is loaded properly.`);
      return;
    }
    
    if (healthResponse.success && healthResponse.isHealthy) {
      showError("✅ Backend connection successful! Server is running on port 3001.", "success");
    } else {
      const errorMsg = healthResponse.error || healthResponse.details?.message || "Connection failed";
      const details = healthResponse.details ? `\n\nError details: ${JSON.stringify(healthResponse.details, null, 2)}` : "";
      showError(`❌ Backend connection failed: ${errorMsg}${details}\n\nPlease ensure:\n1. Backend server is running (npm start in backend folder)\n2. Server is on port 3001\n3. No firewall is blocking localhost:3001\n4. Check background script console for detailed logs`);
    }
  } catch (error) {
    console.error("Test connection error:", error);
    showError(`❌ Failed to test connection: ${error.message}\n\nCheck the background script console (chrome://extensions → your extension → service worker) for details.`);
  } finally {
    hideElement(loadingDiv);
  }
}

// Parse ISO 8601 duration
function parseISODuration(iso) {
  const regex = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/;
  const [, h, m, s] = iso.match(regex) || [];
  return (
    (parseInt(h) || 0) * 3600 + (parseInt(m) || 0) * 60 + (parseInt(s) || 0)
  );
}

// Format duration as HH:MM:SS
function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((v) => v.toString().padStart(2, "0")).join(":");
}

// Format duration for display (shorter format)
function formatDurationShort(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);

  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}`;
  } else {
    return `${m}:${(seconds % 60).toString().padStart(2, "0")}`;
  }
}

// Analyze playlist
async function analyzePlaylist() {
  const url = playlistUrlInput.value.trim();
  if (!url) {
    showError("Please enter a YouTube playlist URL");
    return;
  }

  const playlistId = extractPlaylistId(url);
  if (!playlistId) {
    showError("Invalid playlist URL. Please check the URL and try again.");
    return;
  }

  clearError();
  showElement(loadingDiv);
  hideElement(playlistInfoDiv);

  try {
    // Get playlist details
    const playlistRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&id=${playlistId}&key=${API_KEY}`
    );
    const playlistData = await playlistRes.json();

    if (!playlistData.items || !playlistData.items.length) {
      showError("Playlist not found. Please check the URL and try again.");
      return;
    }

    const playlist = playlistData.items[0];

    // Get all videos in the playlist
    let nextPageToken = "";
    let totalDurationSeconds = 0;
    let allVideos = [];

    do {
      const itemsRes = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${playlistId}&maxResults=50&pageToken=${nextPageToken}&key=${API_KEY}`
      );
      const itemsData = await itemsRes.json();

      if (itemsData.items) {
        const videoIds = itemsData.items.map(
          (item) => item.contentDetails.videoId
        );

        // Get video details including duration
        const videosRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,snippet&id=${videoIds.join(
            ","
          )}&key=${API_KEY}`
        );
        const videosData = await videosRes.json();

        if (videosData.items) {
          for (let i = 0; i < itemsData.items.length; i++) {
            const item = itemsData.items[i];
            const video = videosData.items.find(
              (v) => v.id === item.contentDetails.videoId
            );

            if (video) {
              const duration = parseISODuration(video.contentDetails.duration);
              totalDurationSeconds += duration;

              allVideos.push({
                videoId: item.contentDetails.videoId,
                title: item.snippet.title,
                channelTitle:
                  item.snippet.videoOwnerChannelTitle ||
                  item.snippet.channelTitle,
                publishedAt: item.snippet.publishedAt,
                duration: duration,
                thumbnail:
                  item.snippet.thumbnails?.medium?.url ||
                  item.snippet.thumbnails?.default?.url ||
                  "",
              });
            }
          }
        }
      }

      nextPageToken = itemsData.nextPageToken || "";
    } while (nextPageToken);

    // Update state
    currentPlaylist = {
      id: playlistId,
      title: playlist.snippet.title,
      channel: playlist.snippet.channelTitle,
      totalVideos: allVideos.length,
      totalDuration: formatDuration(totalDurationSeconds),
    };
    currentVideos = allVideos;

    // Update UI
    displayPlaylistInfo();
    displayVideoList();
  } catch (error) {
    console.error("Error analyzing playlist:", error);
    showError("Failed to analyze playlist. Please try again.");
  } finally {
    hideElement(loadingDiv);
  }
}

// Display playlist information
function displayPlaylistInfo() {
  document.getElementById("playlistTitle").textContent = currentPlaylist.title;
  document.getElementById("channelName").textContent = currentPlaylist.channel;
  document.getElementById("videoCount").textContent =
    currentPlaylist.totalVideos;
  document.getElementById("totalDuration").textContent =
    currentPlaylist.totalDuration;

  showElement(playlistInfoDiv);
}

// Display video list
function displayVideoList() {
  videoItemsDiv.innerHTML = "";

  currentVideos.forEach((video, index) => {
    const videoItem = document.createElement("div");
    videoItem.className = "video-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "video-checkbox";
    checkbox.checked = true;
    checkbox.dataset.videoId = video.videoId;

    const thumbnail = document.createElement("img");
    thumbnail.className = "video-thumbnail";
    thumbnail.src = video.thumbnail;
    thumbnail.alt = video.title;
    thumbnail.onerror = function () {
      this.src =
        "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNDUiIHZpZXdCb3g9IjAgMCA2MCA0NSIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjYwIiBoZWlnaHQ9IjQ1IiBmaWxsPSIjRjNGNEY2Ii8+CjxwYXRoIGQ9Ik0yMCAxNUw0MCAyMi41TDIwIDMwVjE1WiIgZmlsbD0iIzk5OEE5QSIvPgo8L3N2Zz4K";
    };

    const videoInfo = document.createElement("div");
    videoInfo.className = "video-info";

    const title = document.createElement("div");
    title.className = "video-title";
    title.textContent = video.title;

    const duration = document.createElement("div");
    duration.className = "video-duration";
    duration.textContent = formatDurationShort(video.duration);

    videoInfo.appendChild(title);
    videoInfo.appendChild(duration);

    videoItem.appendChild(checkbox);
    videoItem.appendChild(thumbnail);
    videoItem.appendChild(videoInfo);
    videoItemsDiv.appendChild(videoItem);
  });

  showElement(videoListDiv);
}

// Get selected format
function getSelectedFormat() {
  const formatInput = document.querySelector('input[name="format"]:checked');
  return formatInput ? formatInput.value : "mp4_1080p";
}

// Create progress bar
function createProgressBar() {
  const progressSection = document.createElement("div");
  progressSection.id = "downloadProgress";
  progressSection.className = "download-progress hidden";
  progressSection.innerHTML = `
    <h4>Download Progress</h4>
    <div class="progress-info">
      <span id="progressText">0 / 0 videos completed</span>
      <span id="progressPercentage">0%</span>
    </div>
    <div class="progress-bar-container">
      <div class="progress-bar">
        <div class="progress-fill" id="progressFill"></div>
      </div>
    </div>
    <div class="current-video" id="currentVideo">Ready to download...</div>
    <div class="current-video" id="phaseText" style="margin-top:6px; border-left-color:#38a169;">Preparing...</div>
    <div class="download-controls">
      <button id="pauseBtn" class="control-btn">Pause</button>
      <button id="resumeBtn" class="control-btn hidden">Resume</button>
      <button id="cancelBtn" class="control-btn danger">Cancel</button>
      <button id="openDirBtn" class="control-btn hidden">Open Download Directory</button>
    </div>
  `;

  // Insert after download section
  const downloadSection = document.querySelector(".download-section");
  downloadSection.parentNode.insertBefore(
    progressSection,
    downloadSection.nextSibling
  );

  // Add event listeners
  document.getElementById("pauseBtn").addEventListener("click", pauseDownloads);
  document
    .getElementById("resumeBtn")
    .addEventListener("click", resumeDownloads);
  document
    .getElementById("cancelBtn")
    .addEventListener("click", cancelDownloads);
  document.getElementById("openDirBtn").addEventListener("click", () => {
    // Send message to background script to open the YouTube Downloads folder
    chrome.runtime.sendMessage({
      action: "openDownloadFolder",
      playlist: currentPlaylist?.title || "Unknown Playlist"
    }, (response) => {
      if (!response || !response.success) {
        // Fallback alert with specific path
        const userProfile = navigator.userAgent.includes("Windows") ? "%USERPROFILE%" : "~";
        alert(
          `Downloads are saved to: ${userProfile}/Downloads/YouTube Downloads/${currentPlaylist?.title || "[Playlist Name]"}/\n\nYou can access this folder through your file explorer.`
        );
      }
    });
  });

  return progressSection;
}

// Update progress bar
function updateProgress() {
  const progressSection = document.getElementById("downloadProgress");
  if (!progressSection) return;

  const { totalVideos, completedVideos, failedVideos, currentVideo } =
    downloadState;
  const total = totalVideos;
  const completed = completedVideos + failedVideos;
  // Heuristic: weight in-flight downloads as 50% to show responsiveness
  const activeCount = window.__activeCount || 0;
  const base = completed;
  const weighted = base + activeCount * 0.5;
  const percentage = total > 0 ? Math.round((weighted / total) * 100) : 0;

  // Update text
  document.getElementById(
    "progressText"
  ).textContent = `${completed} / ${total} videos completed`;
  document.getElementById("progressPercentage").textContent = `${percentage}%`;

  // Update progress bar
  document.getElementById("progressFill").style.width = `${percentage}%`;

  // Update current video
  if (currentVideo) {
    document.getElementById(
      "currentVideo"
    ).textContent = `Downloading: ${currentVideo.title}`;
  }
  const phaseText = document.getElementById("phaseText");
  if (phaseText) {
    phaseText.textContent =
      activeCount > 0
        ? "Downloading and writing to disk..."
        : "Preparing next file...";
  }

  // Update control buttons
  const pauseBtn = document.getElementById("pauseBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const openDirBtn = document.getElementById("openDirBtn");

  if (downloadState.isPaused) {
    pauseBtn.classList.add("hidden");
    resumeBtn.classList.remove("hidden");
  } else {
    pauseBtn.classList.remove("hidden");
    resumeBtn.classList.add("hidden");
  }

  // Only show open directory button if not all completed yet
  if (completed + failed < total) {
    openDirBtn.classList.add("hidden");
  }
  
  // Save state
  saveDownloadState();
}

// Pause downloads
function pauseDownloads() {
  downloadState.isPaused = true;
  chrome.runtime.sendMessage({
    action: "pauseDownloads",
    downloadId: downloadState.downloadId,
  });
  updateProgress();
}

// Resume downloads
function resumeDownloads() {
  downloadState.isPaused = false;
  chrome.runtime.sendMessage({
    action: "resumeDownloads",
    downloadId: downloadState.downloadId,
  });
  updateProgress();
}

// Cancel downloads
function cancelDownloads() {
  if (confirm("Are you sure you want to cancel all downloads?")) {
    downloadState.isDownloading = false;
    chrome.runtime.sendMessage({
      action: "cancelDownloads",
      downloadId: downloadState.downloadId,
    });

    // Hide progress bar
    const progressSection = document.getElementById("downloadProgress");
    if (progressSection) {
      progressSection.classList.add("hidden");
    }

    // Reset state
    downloadState = {
      isDownloading: false,
      isPaused: false,
      totalVideos: 0,
      completedVideos: 0,
      failedVideos: 0,
      currentVideo: null,
      downloadId: null,
    };
    
    // Clear state from storage so it doesn't persist
    clearDownloadState();
  }
}

// Download videos
async function downloadVideos(type) {
  if (!currentPlaylist || !currentVideos.length) {
    showError("No playlist loaded. Please analyze a playlist first.");
    return;
  }

  // Check backend health first
  try {
    const healthResponse = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: "checkBackendHealth" }, resolve);
    });

    if (!healthResponse.success || !healthResponse.isHealthy) {
      showError(
        "Backend service is not running. Please start the backend service at http://localhost:3001 and try again. See the installation guide for setup instructions."
      );
      return;
    }
  } catch (error) {
    showError(
      "Failed to check backend service. Please ensure the backend service is running."
    );
    return;
  }

  const format = getSelectedFormat();
  let videosToDownload = [];
  let downloadFormat = format;

  if (type === "all") {
    videosToDownload = currentVideos;
  } else if (type === "selected") {
    const selectedCheckboxes = document.querySelectorAll(
      ".video-checkbox:checked"
    );
    videosToDownload = currentVideos.filter((video) =>
      Array.from(selectedCheckboxes).some(
        (cb) => cb.dataset.videoId === video.videoId
      )
    );
  } else if (type === "audio") {
    // For audio downloads, get all videos (ignore checkboxes)
    videosToDownload = currentVideos;
    downloadFormat = "mp3_audio";
  }

  if (videosToDownload.length === 0) {
    showError("No videos selected for download.");
    return;
  }

  // Initialize download state
  downloadState = {
    isDownloading: true,
    isPaused: false,
    totalVideos: videosToDownload.length,
    completedVideos: 0,
    failedVideos: 0,
    currentVideo: null,
    downloadId: Date.now().toString(),
  };
  
  // Save initial state
  saveDownloadState();

  // Create and show progress bar
  const progressSection = createProgressBar();
  progressSection.classList.remove("hidden");
  updateProgress();

  // Send message to background script to start downloads
  chrome.runtime.sendMessage(
    {
      action: "startDownloads",
      data: {
        playlist: currentPlaylist,
        videos: videosToDownload,
        format: downloadFormat,
        downloadId: downloadState.downloadId,
      },
    },
    (response) => {
      if (response && response.success) {
        console.log("Downloads started successfully");
      } else {
        const errorMessage =
          response && response.error
            ? response.error
            : "Failed to start downloads. Please ensure the backend service is running.";
        showError(errorMessage);
        progressSection.classList.add("hidden");
      }
    }
  );
}

// Listen for download progress updates
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "downloadProgress") {
    const { downloadId, completed, failed, current, total, activeCount } =
      message.data;

    if (downloadId === downloadState.downloadId) {
      downloadState.completedVideos = completed;
      downloadState.failedVideos = failed;
      downloadState.currentVideo = current;
      // expose active count for UI weighting
      window.__activeCount = activeCount || 0;
      updateProgress();

      // Check if download is complete
      if (completed + failed >= total) {
        downloadState.isDownloading = false;
        
        // Send system notification
        chrome.runtime.sendMessage({
          action: "showCompletionNotification",
          data: { completed, failed, total, playlistTitle: downloadState.currentVideo?.title || "Playlist" }
        });
        
        // Hide download controls and info
        const progressSection = document.getElementById("downloadProgress");
        if (progressSection) {
          const controls = progressSection.querySelector(".download-controls");
          const progressInfo = progressSection.querySelector(".progress-info");
          const progressBar = progressSection.querySelector(".progress-bar-container");
          const currentVideo = progressSection.querySelector(".current-video");
          const phaseText = document.getElementById("phaseText");
          
          if (controls) controls.style.display = "none";
          if (progressInfo) progressInfo.style.display = "none";
          if (progressBar) progressBar.style.display = "none";
          if (currentVideo) currentVideo.style.display = "none";
          if (phaseText) phaseText.style.display = "none";
          
          // Show completion message and buttons
          const completionMsg = document.createElement("div");
          completionMsg.className = "completion-message";
          completionMsg.innerHTML = `
            <h4>✅ Download Complete!</h4>
            <p>${completed} videos downloaded successfully${failed > 0 ? `, ${failed} failed` : ""}</p>
            <div class="completion-buttons">
              <button id="openDirBtn" class="control-btn">Open Download Folder</button>
              <button id="startNewBtn" class="control-btn">Start New Download</button>
            </div>
          `;
          progressSection.appendChild(completionMsg);
          
          // Add event listeners
          document.getElementById("openDirBtn").addEventListener("click", () => {
            chrome.runtime.sendMessage({
              action: "openDownloadFolder",
              playlist: currentPlaylist?.title || "Unknown Playlist"
            });
          });
          
          document.getElementById("startNewBtn").addEventListener("click", () => {
            // Clear state and reset UI
            clearDownloadState();
            downloadState = {
              isDownloading: false,
              isPaused: false,
              totalVideos: 0,
              completedVideos: 0,
              failedVideos: 0,
              currentVideo: null,
              downloadId: null,
            };
            progressSection.classList.add("hidden");
            // Reset to initial state
            playlistUrlInput.value = "";
            hideElement(playlistInfoDiv);
            currentPlaylist = null;
            currentVideos = [];
          });
        }
      }
    }
  }
});

// Auto-detect playlist URL from current tab
async function detectPlaylistUrl() {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (
      tab.url &&
      tab.url.includes("youtube.com") &&
      tab.url.includes("list=")
    ) {
      playlistUrlInput.value = tab.url;
    }
  } catch (error) {
    console.log("Could not detect playlist URL from current tab");
  }
}

// Initialize popup
document.addEventListener("DOMContentLoaded", async () => {
  await loadApiKey();
  detectPlaylistUrl();
  await restoreDownloadState();
});

// Save download state
function saveDownloadState() {
  chrome.storage.local.set({
    downloadState: downloadState,
    currentPlaylist: currentPlaylist,
    currentVideos: currentVideos
  });
}

// Restore download state
async function restoreDownloadState() {
  try {
    const result = await chrome.storage.local.get(['downloadState', 'currentPlaylist', 'currentVideos']);
    
    // Only restore if download was actually in progress (not canceled or completed)
    if (result.downloadState && result.downloadState.isDownloading && result.downloadState.downloadId) {
      downloadState = result.downloadState;
      currentPlaylist = result.currentPlaylist;
      currentVideos = result.currentVideos;
      
      // Restore UI
      if (currentPlaylist) {
        displayPlaylistInfo();
        displayVideoList();
      }
      
      // Show progress bar
      const progressSection = createProgressBar();
      progressSection.classList.remove('hidden');
      updateProgress();
    } else {
      // Clear any stale state
      clearDownloadState();
    }
  } catch (error) {
    console.log('No previous download state found');
    // Clear state on error
    clearDownloadState();
  }
}

// Clear download state
function clearDownloadState() {
  chrome.storage.local.remove(['downloadState', 'currentPlaylist', 'currentVideos']);
}
