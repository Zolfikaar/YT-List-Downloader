const fs = require("fs");
const path = require("path");

// Simple PNG header for a 16x16, 48x48, and 128x128 purple gradient icon
// This creates a basic PNG with a purple gradient background

function createSimplePNG(size) {
  // PNG header
  const pngHeader = Buffer.from([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a, // PNG signature
  ]);

  // For simplicity, we'll create a very basic PNG structure
  // In a real scenario, you'd want to use a proper PNG library

  // Create a simple data URL for a colored square
  const canvas = size;
  const data = [];

  // Create a simple gradient pattern
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Purple gradient from top-left to bottom-right
      const r = Math.floor(102 + (x / size) * 54); // 102 to 156
      const g = Math.floor(126 + (y / size) * 54); // 126 to 180
      const b = Math.floor(234 + ((x + y) / (size * 2)) * 22); // 234 to 256

      data.push(r, g, b, 255); // RGBA
    }
  }

  // For now, let's create a simple colored square as a data URL
  const canvasElement = `
        <canvas width="${size}" height="${size}" id="canvas${size}"></canvas>
        <script>
            const canvas = document.getElementById('canvas${size}');
            const ctx = canvas.getContext('2d');
            
            // Create gradient
            const gradient = ctx.createLinearGradient(0, 0, ${size}, ${size});
            gradient.addColorStop(0, '#667eea');
            gradient.addColorStop(1, '#764ba2');
            
            // Fill background
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, ${size}, ${size});
            
            // Add a simple download icon
            ctx.fillStyle = 'white';
            ctx.fillRect(${size * 0.4}, ${size * 0.3}, ${size * 0.2}, ${
    size * 0.4
  });
            ctx.fillRect(${size * 0.35}, ${size * 0.7}, ${size * 0.3}, ${
    size * 0.1
  });
            
            // Convert to blob and download
            canvas.toBlob(function(blob) {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'icon${size}.png';
                a.click();
                URL.revokeObjectURL(url);
            });
        </script>
    `;

  return canvasElement;
}

// Since we can't easily generate PNG files directly in Node.js without additional libraries,
// let's create a simple HTML file that will generate the icons
const htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <title>Generate Extension Icons</title>
</head>
<body>
    <h1>YouTube Playlist Downloader - Icon Generator</h1>
    <p>This page will automatically generate the required PNG icons for the Chrome extension.</p>
    
    <div id="canvases"></div>
    
    <script>
        const sizes = [16, 48, 128];
        
        function generateIcon(size) {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            canvas.id = 'canvas' + size;
            
            const ctx = canvas.getContext('2d');
            
            // Create gradient background
            const gradient = ctx.createLinearGradient(0, 0, size, size);
            gradient.addColorStop(0, '#667eea');
            gradient.addColorStop(1, '#764ba2');
            
            // Fill background
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, size, size);
            
            // Add border
            ctx.strokeStyle = '#4a5568';
            ctx.lineWidth = Math.max(1, size / 32);
            ctx.strokeRect(size * 0.1, size * 0.1, size * 0.8, size * 0.8);
            
            // Add YouTube play button (simplified)
            ctx.fillStyle = 'white';
            ctx.globalAlpha = 0.9;
            
            const playSize = size * 0.3;
            const playX = size * 0.35;
            const playY = size * 0.35;
            
            ctx.beginPath();
            ctx.moveTo(playX, playY);
            ctx.lineTo(playX + playSize, playY + playSize * 0.5);
            ctx.lineTo(playX, playY + playSize);
            ctx.closePath();
            ctx.fill();
            
            // Add download arrow
            ctx.globalAlpha = 1;
            ctx.strokeStyle = 'white';
            ctx.lineWidth = Math.max(2, size / 16);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            
            const arrowX = size * 0.5;
            const arrowY = size * 0.6;
            const arrowSize = size * 0.2;
            
            // Arrow shaft
            ctx.beginPath();
            ctx.moveTo(arrowX, arrowY - arrowSize);
            ctx.lineTo(arrowX, arrowY + arrowSize);
            ctx.stroke();
            
            // Arrow head
            ctx.beginPath();
            ctx.moveTo(arrowX - arrowSize * 0.3, arrowY + arrowSize * 0.7);
            ctx.lineTo(arrowX, arrowY + arrowSize);
            ctx.lineTo(arrowX + arrowSize * 0.3, arrowY + arrowSize * 0.7);
            ctx.stroke();
            
            // Download base
            ctx.fillStyle = 'white';
            const baseWidth = size * 0.15;
            const baseHeight = size * 0.08;
            ctx.fillRect(arrowX - baseWidth/2, arrowY + arrowSize, baseWidth, baseHeight);
            
            // Convert to blob and download
            canvas.toBlob(function(blob) {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'icon' + size + '.png';
                a.click();
                URL.revokeObjectURL(url);
                console.log('Generated icon' + size + '.png');
            }, 'image/png');
        }
        
        // Generate all icons
        sizes.forEach(size => {
            const div = document.createElement('div');
            div.innerHTML = '<h3>Icon ' + size + 'x' + size + '</h3>';
            div.appendChild(document.createElement('canvas'));
            document.getElementById('canvases').appendChild(div);
            
            setTimeout(() => generateIcon(size), 500);
        });
        
        // Auto-generate after a short delay
        setTimeout(() => {
            sizes.forEach(size => generateIcon(size));
        }, 1000);
    </script>
</body>
</html>
`;

// Write the HTML file
fs.writeFileSync(path.join(__dirname, "generate-icons.html"), htmlContent);

console.log("Icon generator HTML file created!");
console.log(
  "Open icons/generate-icons.html in your browser to generate the PNG icons."
);
console.log("The icons will be automatically downloaded.");
