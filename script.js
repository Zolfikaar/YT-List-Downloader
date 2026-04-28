import {
  createApp,
  ref,
  computed,
} from "https://unpkg.com/vue@3/dist/vue.esm-browser.js";

createApp({
  setup() {
    // Replace with your YouTube Data API v3 key
    const API_KEY = "AIzaSyDruJ1iLY5TJ22KCGjVvpBFbyIkya01MgA";
    const query = ref("");
    const videos = ref([]);
    const loading = ref(false);
    const error = ref(null);
    const playlistInfo = ref(null);
    const playlistVideos = ref([]);

    // Video selection state
    const selectedVideos = ref([]);
    const selectedQuality = ref("720p");

    // Download/progress state (for index.html demo app)
    const isDownloading = ref(false);
    const progress = ref({
      total: 0,
      completed: 0,
      failed: 0,
      percent: 0,
      currentTitle: null,
    });
    const showOpenDir = ref(false);

    // Computed property for toggle button state
    const allVideosSelected = computed(() => {
      return (
        playlistVideos.value.length > 0 &&
        selectedVideos.value.length === playlistVideos.value.length
      );
    });

    function toggleAllVideos() {
      if (allVideosSelected.value) {
        selectedVideos.value = [];
      } else {
        selectedVideos.value = playlistVideos.value.map(
          (video) => video.videoId
        );
      }
    }

    function getFormatForQuality(quality) {
      switch (quality) {
        case "720p":
          // Enforce true 720p first; then allow <=720 but >=480 as fallback
          return "bestvideo[height=720][fps>=30][ext=mp4][vcodec!=av01]+bestaudio[ext=m4a]/bestvideo[height<=720][height>=480][fps>=30]+bestaudio/best[height<=720][height>=480]";
        case "1080p":
          return "bestvideo[height=1080][fps>=30][ext=mp4][vcodec!=av01]+bestaudio[ext=m4a]/bestvideo[height<=1080][height>=720][fps>=30]+bestaudio/best[height<=1080][height>=720]";
        case "audio":
          // We'll extract to MP3 on backend; pick best audio stream
          return "bestaudio";
        default:
          return "bestvideo[height=720][fps>=30][ext=mp4][vcodec!=av01]+bestaudio[ext=m4a]/bestvideo[height<=720][height>=480][fps>=30]+bestaudio/best[height<=720][height>=480]";
      }
    }

    function extractPlaylistId(url) {
      // Extracts the list parameter from a YouTube playlist URL
      const match = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
      return match ? match[1] : null;
    }

    async function fetchPlaylistInfo() {
      const playlistId = extractPlaylistId(query.value);
      if (!playlistId) {
        error.value = "Invalid playlist URL.";
        playlistInfo.value = null;
        playlistVideos.value = [];
        return;
      }
      loading.value = true;
      error.value = null;
      try {
        // Get playlist details
        const playlistRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&id=${playlistId}&key=${API_KEY}`
        );
        const playlistData = await playlistRes.json();
        if (!playlistData.items || !playlistData.items.length) {
          error.value = "Playlist not found.";
          playlistInfo.value = null;
          playlistVideos.value = [];
          return;
        }
        const playlist = playlistData.items[0];
        // Get all videos in the playlist (max 50 per request)
        let nextPageToken = "";
        let totalDurationSeconds = 0;
        let totalVideos = 0;
        let videoIds = [];
        let allVideos = [];
        do {
          const itemsRes = await fetch(
            `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${playlistId}&maxResults=50&pageToken=${nextPageToken}&key=${API_KEY}`
          );
          const itemsData = await itemsRes.json();
          if (itemsData.items) {
            videoIds.push(
              ...itemsData.items.map((item) => item.contentDetails.videoId)
            );
            totalVideos += itemsData.items.length;
            allVideos.push(
              ...itemsData.items.map((item) => ({
                videoId: item.contentDetails.videoId,
                title: item.snippet.title,
                channelTitle:
                  item.snippet.videoOwnerChannelTitle ||
                  item.snippet.channelTitle,
                publishedAt: item.snippet.publishedAt,
              }))
            );
          }
          nextPageToken = itemsData.nextPageToken || "";
        } while (nextPageToken);
        // Get durations for all videos (in batches of 50)
        for (let i = 0; i < videoIds.length; i += 50) {
          const batchIds = videoIds.slice(i, i + 50).join(",");
          const videosRes = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${batchIds}&key=${API_KEY}`
          );
          const videosData = await videosRes.json();
          if (videosData.items) {
            for (const v of videosData.items) {
              totalDurationSeconds += parseISODuration(
                v.contentDetails.duration
              );
            }
          }
        }
        playlistInfo.value = {
          title: playlist.snippet.title,
          channel: playlist.snippet.channelTitle,
          totalVideos,
          totalDuration: formatDuration(totalDurationSeconds),
        };
        playlistVideos.value = allVideos;
        // Reset selections when new playlist is loaded
        selectedVideos.value = [];
      } catch (err) {
        error.value = err.message || "Failed to fetch playlist info.";
        playlistInfo.value = null;
        playlistVideos.value = [];
      } finally {
        loading.value = false;
      }
    }

    // Helper to parse ISO 8601 duration (e.g., PT1H2M3S)
    function parseISODuration(iso) {
      const regex = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/;
      const [, h, m, s] = iso.match(regex) || [];
      return (
        (parseInt(h) || 0) * 3600 + (parseInt(m) || 0) * 60 + (parseInt(s) || 0)
      );
    }
    // Helper to format seconds as HH:MM:SS
    function formatDuration(seconds) {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      return [h, m, s].map((v) => v.toString().padStart(2, "0")).join(":");
    }

    async function downloadSelectedVideos() {
      if (selectedVideos.value.length === 0) {
        alert("No videos selected. Please select videos to download.");
        return;
      }

      const videosToDownload = playlistVideos.value.filter((video) =>
        selectedVideos.value.includes(video.videoId)
      );

      await downloadVideos(videosToDownload);
    }

    async function downloadAllVideos() {
      if (!playlistVideos.value.length) {
        alert("No videos to download. Analyze a playlist first.");
        return;
      }

      await downloadVideos(playlistVideos.value);
    }

    async function downloadVideos(videosToDownload) {
      // Optional: check backend health
      try {
        const healthRes = await fetch("http://localhost:3001/health");
        const healthData = await healthRes.json();
        if (!(healthRes.ok && healthData.status === "OK")) {
          alert(
            "Backend service not available at http://localhost:3001. Please start it and retry."
          );
          return;
        }
      } catch (e) {
        alert(
          "Failed to reach backend at http://localhost:3001. Please start it and retry."
        );
        return;
      }

      isDownloading.value = true;
      showOpenDir.value = false;
      progress.value = {
        total: videosToDownload.length,
        completed: 0,
        failed: 0,
        percent: 0,
        currentTitle: null,
      };

      const format = getFormatForQuality(selectedQuality.value);
      const isAudioOnly = selectedQuality.value === "audio";

      // Sequentially download to get simple responsive progress in this page
      for (const video of videosToDownload) {
        if (!isDownloading.value) break;
        progress.value.currentTitle = video.title;
        try {
          const fileExtension = isAudioOnly ? ".mp3" : ".mp4";
          const resp = await fetch("http://localhost:3001/download", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              url: `https://www.youtube.com/watch?v=${video.videoId}`,
              format: format,
              filename: `YouTube Downloads/${sanitizeFilename(
                playlistInfo.value.title
              )}/${sanitizeFilename(video.title)}${fileExtension}`,
            }),
          });

          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data.success) {
            throw new Error(data.error || `Backend error: ${resp.status}`);
          }
          progress.value.completed += 1;
        } catch (err) {
          console.error("Download failed:", err);
          progress.value.failed += 1;
        } finally {
          const done = progress.value.completed + progress.value.failed;
          progress.value.percent = Math.round(
            (done / progress.value.total) * 100
          );
        }
      }

      isDownloading.value = false;
      showOpenDir.value = true;
      progress.value.currentTitle = null;
    }

    function cancelDownloads() {
      // Simple cancel in this page: stop the loop at next iteration
      if (isDownloading.value) {
        isDownloading.value = false;
      }
    }

    function openDownloadDirectory() {
      // Best-effort: open browser downloads page
      try {
        window.open("chrome://downloads/", "_blank");
      } catch (e) {
        // Ignore
      }
      // Try to open downloads directory
      try {
        // Method 1: Chrome downloads page
        window.open("chrome://downloads/", "_blank");

        // Method 2: Try to open the specific folder
        setTimeout(() => {
          try {
            const downloadsPath =
              "C:\\Users\\Public\\Downloads\\YouTube Downloads";
            window.open(
              "file:///" + downloadsPath.replace(/\\/g, "/"),
              "_blank"
            );
          } catch (e) {
            alert(
              "Files are saved under your system Downloads/YouTube Downloads folder.\n\nYou can access it through your file explorer or go to chrome://downloads/"
            );
          }
        }, 500);
      } catch (e) {
        alert(
          "Files are saved under your system Downloads/YouTube Downloads folder.\n\nYou can access it through your file explorer or go to chrome://downloads/"
        );
      }
    }

    function sanitizeFilename(name) {
      return (name || "")
        .replace(/[<>:"/\\|?*]/g, "_")
        .replace(/\s+/g, "_")
        .substring(0, 100);
    }

    return {
      query,
      videos,
      loading,
      error,
      fetchPlaylistInfo,
      playlistInfo,
      playlistVideos,
      downloadAllVideos,
      downloadSelectedVideos,
      // video selection
      selectedVideos,
      selectedQuality,
      allVideosSelected,
      toggleAllVideos,
      // download UI
      isDownloading,
      progress,
      showOpenDir,
      cancelDownloads,
      openDownloadDirectory,
    };
  },
}).mount("#app");
