const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

console.log("🔍 Testing YouTube Downloader Backend Setup...\n");

// Test 1: Check Node.js version
console.log("1. Checking Node.js version...");
console.log(`   Node.js version: ${process.version}`);
const majorVersion = parseInt(process.version.slice(1));
if (majorVersion >= 16) {
  console.log("   ✅ Node.js version is compatible (16+)\n");
} else {
  console.log(
    "   ❌ Node.js version too old. Please upgrade to v16 or higher\n"
  );
  process.exit(1);
}

// Test 2: Check if yt-dlp is installed
console.log("2. Checking yt-dlp installation...");
const ytdlpCheck = spawn("python", ["-m", "yt_dlp", "--version"]);

ytdlpCheck.stdout.on("data", (data) => {
  console.log(`   yt-dlp version: ${data.toString().trim()}`);
  console.log("   ✅ yt-dlp is installed and working\n");
  testDownloadsDirectory();
});

ytdlpCheck.stderr.on("data", (data) => {
  console.log("   ❌ yt-dlp error:", data.toString());
});

ytdlpCheck.on("close", (code) => {
  if (code !== 0) {
    console.log("   ❌ yt-dlp is not installed or not working properly");
    console.log("   Please install yt-dlp using:");
    console.log("   pip install yt-dlp");
    console.log("   or visit: https://github.com/yt-dlp/yt-dlp\n");
    process.exit(1);
  }
});

// Test 3: Check downloads directory
function testDownloadsDirectory() {
  console.log("3. Checking downloads directory...");
  const downloadsDir = path.join(
    os.homedir(),
    "Downloads",
    "YouTube Downloads"
  );

  if (!fs.existsSync(downloadsDir)) {
    try {
      fs.mkdirSync(downloadsDir, { recursive: true });
      console.log(`   ✅ Created downloads directory: ${downloadsDir}\n`);
    } catch (error) {
      console.log(
        `   ❌ Failed to create downloads directory: ${error.message}\n`
      );
      process.exit(1);
    }
  } else {
    console.log(`   ✅ Downloads directory exists: ${downloadsDir}\n`);
  }

  testYouTubeConnection();
}

// Test 4: Test YouTube connection
function testYouTubeConnection() {
  console.log("4. Testing YouTube connection...");
  console.log("   Testing with a short video...");

  // Test with a very short, public domain video
  const testUrl = "https://www.youtube.com/watch?v=jNQXAC9IVRw"; // Me at the zoo (first YouTube video)

  const ytdlpTest = spawn("python", [
    "-m",
    "yt_dlp",
    "--no-download",
    "--get-title",
    testUrl,
  ]);

  ytdlpTest.stdout.on("data", (data) => {
    console.log(`   Video title: ${data.toString().trim()}`);
    console.log("   ✅ YouTube connection working\n");
    console.log("🎉 All tests passed! Your backend setup is ready.");
    console.log("\nTo start the backend server, run:");
    console.log("   npm start");
    console.log("\nThen test the health endpoint:");
    console.log("   http://localhost:3000/health");
  });

  ytdlpTest.stderr.on("data", (data) => {
    console.log("   ❌ YouTube connection error:", data.toString());
  });

  ytdlpTest.on("close", (code) => {
    if (code !== 0) {
      console.log("   ❌ Failed to connect to YouTube");
      console.log(
        "   This might be a network issue or YouTube blocking access"
      );
      console.log(
        "   Try running the backend server anyway - it might work for different videos\n"
      );
    }
  });
}

// Handle errors
process.on("uncaughtException", (error) => {
  console.log(`\n❌ Unexpected error: ${error.message}`);
  process.exit(1);
});
