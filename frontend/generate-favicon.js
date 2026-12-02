// Simple HTML canvas-based favicon generator
const fs = require('fs');

// For now, just copy the SVG as favicon
fs.copyFileSync('favicon.svg', 'favicon.ico');

console.log('✅ Favicon created (SVG format)');
