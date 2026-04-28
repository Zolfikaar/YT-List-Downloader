# Base Vue.js script for YouTube API
_Exported on 6/20/2025 at 00:27:28 GMT+3 from Cursor (1.0.0)_

---

**User**

useing vuejs, write a base script that ready to implement to use youtube api 

---

**Cursor**

Here’s a base Vue 3 script (using CDN, as in your example) that is ready for you to implement YouTube API calls. This script sets up a structure with a placeholder for your API key, a method to fetch data from the YouTube API, and a reactive variable to store results. You can expand on this to suit your needs (e.g., search, list videos, etc.).

I’ll update your `script.js` to provide this base:

- Add a placeholder for the YouTube API key.
- Add a `query` ref for search input.
- Add a `videos` ref to store results.
- Add a `fetchVideos` method to call the YouTube Data API v3 (search endpoint).
- Add basic error handling.

You can then connect this to your HTML and expand as needed.



```javascript
import { createApp, ref } from 'https://unpkg.com/vue@3/dist/vue.esm-browser.js'

createApp({
  setup() {
    // Replace with your YouTube Data API v3 key
    const API_KEY = 'YOUR_YOUTUBE_API_KEY';
    const query = ref('');
    const videos = ref([]);
    const loading = ref(false);
    const error = ref(null);

    async function fetchVideos() {
      if (!query.value) return;
      loading.value = true;
      error.value = null;
      try {
        const response = await fetch(
          `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&q=${encodeURIComponent(query.value)}&key=${API_KEY}`
        );
        const data = await response.json();
        if (data.items) {
          videos.value = data.items;
        } else {
          error.value = data.error?.message || 'No results found.';
        }
      } catch (err) {
        error.value = err.message || 'Failed to fetch videos.';
      } finally {
        loading.value = false;
      }
    }

    return {
      query,
      videos,
      loading,
      error,
      fetchVideos
    };
  }
}).mount('#app')

```

Your `script.js` is now set up as a Vue 3 base script, ready for YouTube API integration. It includes:

- A placeholder for your YouTube API key.
- Reactive variables for the search query, video results, loading state, and error messages.
- An async `fetchVideos` method to call the YouTube Data API v3 (search endpoint).

You can now connect this logic to your HTML (e.g., with an input for `query`, a button to trigger `fetchVideos`, and a list to display `videos`). Let me know if you need help with the HTML or further Vue integration!

---

**User**

i have a playlist link thats it's link goes in the input, when i click enter or submit, firstly i want to display some info about it like total time of the list, the number of total videos, the name of the channel, etc.

---

**Cursor**

```javascript
import {
  createApp,
  ref,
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
          return;
        }
        const playlist = playlistData.items[0];
        // Get all videos in the playlist (max 50 per request)
        let nextPageToken = '';
        let totalDurationSeconds = 0;
        let totalVideos = 0;
        let videoIds = [];
        do {
          const itemsRes = await fetch(
            `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${playlistId}&maxResults=50&pageToken=${nextPageToken}&key=${API_KEY}`
          );
          const itemsData = await itemsRes.json();
          if (itemsData.items) {
            videoIds.push(...itemsData.items.map(item => item.contentDetails.videoId));
            totalVideos += itemsData.items.length;
          }
          nextPageToken = itemsData.nextPageToken || '';
        } while (nextPageToken);
        // Get durations for all videos (in batches of 50)
        for (let i = 0; i < videoIds.length; i += 50) {
          const batchIds = videoIds.slice(i, i + 50).join(',');
          const videosRes = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${batchIds}&key=${API_KEY}`
          );
          const videosData = await videosRes.json();
          if (videosData.items) {
            for (const v of videosData.items) {
              totalDurationSeconds += parseISODuration(v.contentDetails.duration);
            }
          }
        }
        playlistInfo.value = {
          title: playlist.snippet.title,
          channel: playlist.snippet.channelTitle,
          totalVideos,
          totalDuration: formatDuration(totalDurationSeconds),
        };
      } catch (err) {
        error.value = err.message || "Failed to fetch playlist info.";
        playlistInfo.value = null;
      } finally {
        loading.value = false;
      }
    }

    // Helper to parse ISO 8601 duration (e.g., PT1H2M3S)
    function parseISODuration(iso) {
      const regex = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/;
      const [, h, m, s] = iso.match(regex) || [];
      return (parseInt(h) || 0) * 3600 + (parseInt(m) || 0) * 60 + (parseInt(s) || 0);
    }
    // Helper to format seconds as HH:MM:SS
    function formatDuration(seconds) {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      return [h, m, s]
        .map((v) => v.toString().padStart(2, '0'))
        .join(':');
    }

    return {
      query,
      videos,
      loading,
      error,
      fetchPlaylistInfo,
      playlistInfo,
    };
  },
}).mount("#app");

```

```html
<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Document</title>
  <script src="https://unpkg.com/vue@3/dist/vue.global.js"></script>
</head>

<body>

  <div id="app">
    <form @submit.prevent="fetchPlaylistInfo">
      <input type="text" v-model="query" placeholder="Paste YouTube playlist link here" />
      <button type="submit">Get Playlist Info</button>
    </form>
    <div v-if="loading">Loading...</div>
    <div v-if="error" style="color: red;">{{ error }}</div>
    <div v-if="playlistInfo" style="margin-top: 1em;">
      <h2>Playlist Info</h2>
      <p><strong>Title:</strong> {{ playlistInfo.title }}</p>
      <p><strong>Channel:</strong> {{ playlistInfo.channel }}</p>
      <p><strong>Total Videos:</strong> {{ playlistInfo.totalVideos }}</p>
      <p><strong>Total Duration:</strong> {{ playlistInfo.totalDuration }}</p>
    </div>
  </div>

  <script src="script.js" type="module"></script>
</body>

</html>

```

You can now paste a YouTube playlist link into the input, submit the form, and see:

- Playlist title
- Channel name
- Total number of videos
- Total duration (HH:MM:SS)

**How it works:**
- The form uses `v-model="query"` and triggers `fetchPlaylistInfo` on submit.
- The script extracts the playlist ID, fetches playlist details and all video durations, and displays the info.
- Errors and loading states are handled and shown.

Let me know if you want to display more details or need further customization!

---

**User**

i want to get the videos of th play list so i can download them all with one click after selecting the download path

---

**Cursor**

To achieve this, you need to:

1. **Fetch all video details from the playlist** (IDs, titles, etc.).
2. **Display the list of videos** in your UI.
3. **Allow the user to select a download path** (this requires a desktop environment, not possible in a browser alone).
4. **Provide a “Download All” button** that, when clicked, downloads all videos to the selected path.

**Important:**  
- Downloading YouTube videos directly from the browser is not possible due to browser and YouTube restrictions. You need a backend or a desktop app (like Electron) to handle the actual downloads.
- If you want to just list the videos and their URLs, that’s possible in the browser. For actual downloads, you’ll need to use something like `youtube-dl` or `yt-dlp` on the backend or in a desktop app.

### Here’s how to proceed in your current Vue app:

#### 1. Fetch and display all videos in the playlist

I’ll update your script to:
- Fetch all video details (title, videoId, etc.) for the playlist.
- Store them in a `playlistVideos` array.
- Display them in your UI.
- Add a “Download All” button (which, for now, will just log the video URLs).

#### 2. (Optional) Downloading videos
- If you want to actually download, let me know if you want a Node.js backend, Electron app, or something else.

---

**Let’s update your code to fetch and display all playlist videos, and add a placeholder for the download action.**

```javascript
import {
  createApp,
  ref,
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
        let nextPageToken = '';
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
            videoIds.push(...itemsData.items.map(item => item.contentDetails.videoId));
            totalVideos += itemsData.items.length;
            allVideos.push(...itemsData.items.map(item => ({
              videoId: item.contentDetails.videoId,
              title: item.snippet.title,
              channelTitle: item.snippet.videoOwnerChannelTitle || item.snippet.channelTitle,
              publishedAt: item.snippet.publishedAt
            })));
          }
          nextPageToken = itemsData.nextPageToken || '';
        } while (nextPageToken);
        // Get durations for all videos (in batches of 50)
        for (let i = 0; i < videoIds.length; i += 50) {
          const batchIds = videoIds.slice(i, i + 50).join(',');
          const videosRes = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${batchIds}&key=${API_KEY}`
          );
          const videosData = await videosRes.json();
          if (videosData.items) {
            for (const v of videosData.items) {
              totalDurationSeconds += parseISODuration(v.contentDetails.duration);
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
      return (parseInt(h) || 0) * 3600 + (parseInt(m) || 0) * 60 + (parseInt(s) || 0);
    }
    // Helper to format seconds as HH:MM:SS
    function formatDuration(seconds) {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      return [h, m, s]
        .map((v) => v.toString().padStart(2, '0'))
        .join(':');
    }

    function downloadAllVideos() {
      // In browser, we can't download YouTube videos directly.
      // For now, just log the video URLs. In a desktop app, you could trigger downloads.
      const urls = playlistVideos.value.map(v => `https://www.youtube.com/watch?v=${v.videoId}`);
      console.log('Download these URLs:', urls);
      alert('This would download all videos. Check the console for URLs.');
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
    };
  },
}).mount("#app");

```

```html
<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Document</title>
  <script src="https://unpkg.com/vue@3/dist/vue.global.js"></script>
</head>

<body>

  <div id="app">
    <form @submit.prevent="fetchPlaylistInfo">
      <input type="text" v-model="query" placeholder="Paste YouTube playlist link here" />
      <button type="submit">Get Playlist Info</button>
    </form>
    <div v-if="loading">Loading...</div>
    <div v-if="error" style="color: red;">{{ error }}</div>
    <div v-if="playlistInfo" style="margin-top: 1em;">
      <h2>Playlist Info</h2>
      <p><strong>Title:</strong> {{ playlistInfo.title }}</p>
      <p><strong>Channel:</strong> {{ playlistInfo.channel }}</p>
      <p><strong>Total Videos:</strong> {{ playlistInfo.totalVideos }}</p>
      <p><strong>Total Duration:</strong> {{ playlistInfo.totalDuration }}</p>
    </div>
    <div v-if="playlistVideos.length" style="margin-top: 2em;">
      <h3>Playlist Videos</h3>
      <ul>
        <li v-for="video in playlistVideos" :key="video.videoId">
          <a :href="`https://www.youtube.com/watch?v=${video.videoId}`" target="_blank">{{ video.title }}</a>
        </li>
      </ul>
      <button @click="downloadAllVideos">Download All</button>
    </div>
  </div>

  <script src="script.js" type="module"></script>
</body>

</html>

```

You can now:

- See all videos in the playlist (with titles and links) after submitting a playlist URL.
- Click the "Download All" button, which (for now) will log all video URLs and show an alert.

**Note:**  
Downloading YouTube videos directly from the browser is not possible due to browser and YouTube restrictions. If you want to actually download the videos, you’ll need a backend or a desktop app (like Electron) to handle the downloads.

Let me know if you want to proceed with a backend or desktop solution for real downloads, or if you want to export the URLs for use with tools like `yt-dlp`!

