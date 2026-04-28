const express = require("express");
const cors = require("cors");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");

// Load environment variables
// Try backend/.env first, then fall back to root/.env
require("dotenv").config({ path: path.join(__dirname, ".env") });
if (!process.env.PORT) {
  require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
}

const app = express();
const PORT = process.env.PORT || 3000;
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:3000";

// Middleware
app.use(
  cors({
    origin: "*", // Allow all origins (for Chrome extension)
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());
app.use(express.static("public"));

// Use user's Downloads folder
const downloadsDir = path.join(os.homedir(), "Downloads", "YouTube Downloads");
if (!fs.existsSync(downloadsDir)) {
  fs.mkdirSync(downloadsDir, { recursive: true });
}

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    backendUrl: BACKEND_URL,
    downloadsDir: downloadsDir,
  });
});

// Get available formats for a video
app.get("/formats/:videoId", async (req, res) => {
  const { videoId } = req.params;
  const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;

  try {
    const formats = await getVideoFormats(videoUrl);
    res.json({ success: true, formats });
  } catch (error) {
    console.error("Error getting formats:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get direct download URL
app.post("/download-url", async (req, res) => {
  const { url, format } = req.body;

  if (!url) {
    return res.status(400).json({ success: false, error: "URL is required" });
  }

  try {
    const downloadUrl = await getDownloadUrl(url, format);
    res.json({ success: true, downloadUrl });
  } catch (error) {
    console.error("Error getting download URL:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Download video to server
app.post("/download", async (req, res) => {
  const { url, format, filename } = req.body;

  if (!url) {
    return res.status(400).json({ success: false, error: "URL is required" });
  }

  try {
    const result = await downloadVideo(url, format, filename);
    res.json({ success: true, ...result });
  } catch (error) {
    console.error("Error downloading video:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get video info
app.post("/info", async (req, res) => {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ success: false, error: "URL is required" });
  }

  try {
    const info = await getVideoInfo(url);
    res.json({ success: true, info });
  } catch (error) {
    console.error("Error getting video info:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Open download folder
app.post("/open-folder", async (req, res) => {
  const { folderPath } = req.body;

  if (!folderPath) {
    return res
      .status(400)
      .json({ success: false, error: "Folder path is required" });
  }

  try {
    // folderPath is just the playlist name, join with downloadsDir
    const fullPath = path.join(downloadsDir, folderPath);

    // Create folder if it doesn't exist
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true });
    }

    // Open folder using system command
    const { exec } = require("child_process");
    const command =
      process.platform === "win32"
        ? `explorer "${fullPath}"`
        : process.platform === "darwin"
        ? `open "${fullPath}"`
        : `xdg-open "${fullPath}"`;

    exec(command, (error) => {
      if (error) {
        console.error("Error opening folder:", error);
        res.json({ success: false, error: "Could not open folder" });
      } else {
        res.json({ success: true });
      }
    });
  } catch (error) {
    console.error("Error opening folder:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Helper function to get video formats
async function getVideoFormats(url) {
  return new Promise((resolve, reject) => {
    const ytdlp = spawn("python", [
      "-m",
      "yt_dlp",
      "--list-formats",
      "--no-playlist",
      "--extractor-args",
      "youtube:player_client=android,web",
      url,
    ]);

    let output = "";
    let error = "";

    ytdlp.stdout.on("data", (data) => {
      output += data.toString();
    });

    ytdlp.stderr.on("data", (data) => {
      error += data.toString();
    });

    ytdlp.on("close", (code) => {
      if (code === 0) {
        const formats = parseFormats(output);
        resolve(formats);
      } else {
        reject(new Error(`yt-dlp failed: ${error}`));
      }
    });
  });
}

// Helper function to get download URL
async function getDownloadUrl(url, format) {
  return new Promise((resolve, reject) => {
    const args = [
      "-m",
      "yt_dlp",
      "-f",
      format,
      "-g",
      "--no-playlist",
      "--extractor-args",
      "youtube:player_client=android,web",
    ];

    const ytdlp = spawn("python", [...args, url]);

    let output = "";
    let error = "";

    ytdlp.stdout.on("data", (data) => {
      output += data.toString();
    });

    ytdlp.stderr.on("data", (data) => {
      error += data.toString();
    });

    ytdlp.on("close", (code) => {
      if (code === 0) {
        const urls = output.trim().split("\n");
        resolve(urls[0]); // Return first URL (video URL)
      } else {
        reject(new Error(`yt-dlp failed: ${error}`));
      }
    });
  });
}

// Helper function to download video
async function downloadVideo(url, format, filename) {
  return new Promise((resolve, reject) => {
    const outputPath = path.join(downloadsDir, filename);

    // Determine if this is audio-only or video+audio
    const isAudioOnly = format === "mp3_audio";

    // Map format to high-quality yt-dlp format selectors
    let actualFormat;
    if (format === "mp3_audio") {
      actualFormat = "bestaudio";
    } else if (format === "mp4_1080p") {
      actualFormat = "best[height<=1080]";
    } else if (format === "mp4_720p") {
      actualFormat = "best";
    } else if (format === "mp4_480p") {
      actualFormat = "best[height<=480]";
    } else if (format === "webm_1080p") {
      actualFormat = "best[height<=1080][ext=webm]";
    } else {
      actualFormat = "best";
    }

    console.log(`isAudioOnly: ${isAudioOnly}`);
    console.log(`actualFormat: ${actualFormat}`);

    const args = [
      "-m",
      "yt_dlp",
      "-f",
      actualFormat,
      "-o",
      outputPath,
      "--no-playlist",
    ];

    // Add audio-specific flags only for audio-only downloads
    if (isAudioOnly) {
      // For audio-only, extract to MP3 with best quality
      args.push("--extract-audio");
      args.push("--audio-format", "mp3");
      args.push("--audio-quality", "0");
    } else {
      // For video downloads, ensure MP4 output and high quality
      args.push("--merge-output-format", "mp4");
      args.push("--embed-metadata");
    }

    // Add common flags for better quality
    args.push("--no-part", "--no-mtime");
    // Use supported clients for better compatibility
    args.push("--extractor-args");
    args.push("youtube:player_client=android,web");

    console.log(`\n=== DOWNLOAD START ===`);
    console.log(`URL: ${url}`);
    console.log(`Format: ${actualFormat}`);
    console.log(`Output: ${outputPath}`);
    console.log(`Full command: python ${args.join(" ")}`);
    console.log(`======================\n`);

    const ytdlp = spawn("python", [...args, url]);

    let progress = "";
    let error = "";

    ytdlp.stdout.on("data", (data) => {
      const output = data.toString();
      progress += output;
      console.log("yt-dlp stdout:", output);
    });

    ytdlp.stderr.on("data", (data) => {
      const output = data.toString();
      error += output;
      console.log("yt-dlp stderr:", output);
    });

    ytdlp.on("close", (code) => {
      if (code === 0) {
        resolve({
          filePath: outputPath,
          filename: filename,
          size: fs.existsSync(outputPath) ? fs.statSync(outputPath).size : 0,
        });
      } else {
        reject(new Error(`yt-dlp failed: ${error}`));
      }
    });
  });
}

// Helper function to get video info
async function getVideoInfo(url) {
  return new Promise((resolve, reject) => {
    const ytdlp = spawn("python", [
      "-m",
      "yt_dlp",
      "--dump-json",
      "--no-playlist",
      url,
    ]);

    let output = "";
    let error = "";

    ytdlp.stdout.on("data", (data) => {
      output += data.toString();
    });

    ytdlp.stderr.on("data", (data) => {
      error += data.toString();
    });

    ytdlp.on("close", (code) => {
      if (code === 0) {
        try {
          const info = JSON.parse(output);
          resolve(info);
        } catch (parseError) {
          reject(new Error("Failed to parse video info"));
        }
      } else {
        reject(new Error(`yt-dlp failed: ${error}`));
      }
    });
  });
}

// Helper function to parse formats output
function parseFormats(output) {
  const lines = output.split("\n");
  const formats = [];

  for (const line of lines) {
    if (line.includes("ID") && line.includes("EXT")) {
      continue; // Skip header
    }

    const match = line.match(/^(\d+)\s+(\w+)\s+(\d+x\d+|\w+)\s+(.+)$/);
    if (match) {
      const [, id, ext, resolution, info] = match;
      formats.push({
        id: id.trim(),
        ext: ext.trim(),
        resolution: resolution.trim(),
        info: info.trim(),
      });
    }
  }

  return formats;
}

// Error handling middleware
app.use((error, req, res, next) => {
  console.error("Server error:", error);
  res.status(500).json({ success: false, error: "Internal server error" });
});

// Start server
app.listen(PORT, () => {
  console.log(`YouTube Downloader Backend running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Backend URL: ${BACKEND_URL}`);
  console.log(`Downloads directory: ${downloadsDir}`);
});

module.exports = app;
