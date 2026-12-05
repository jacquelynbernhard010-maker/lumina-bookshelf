const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const wwwDir = path.join(rootDir, 'www');

// Clean & re-create www directory
if (fs.existsSync(wwwDir)) {
    fs.rmSync(wwwDir, { recursive: true, force: true });
}
fs.mkdirSync(wwwDir, { recursive: true });

// Files to copy
const files = ['index.html', 'reader.html', 'download.html', 'privacy.html', 'manifest.json', 'sw.js'];
files.forEach(file => {
    const src = path.join(rootDir, file);
    const dest = path.join(wwwDir, file);
    if (fs.existsSync(src)) {
        fs.copyFileSync(src, dest);
        console.log(`Copied ${file} -> www/${file}`);
    }
});

// Copy assets folder recursively, excluding unused raw packs, source CSS, .DS_Store, and unused .ogg audio duplicates
const assetsSrc = path.join(rootDir, 'assets');
const assetsDest = path.join(wwwDir, 'assets');
if (fs.existsSync(assetsSrc)) {
    fs.cpSync(assetsSrc, assetsDest, {
        recursive: true,
        filter: (src) => {
            const rel = path.relative(assetsSrc, src).replace(/\\/g, '/');
            if (!rel) return true;
            if (rel === 'packs' || rel.startsWith('packs/')) return false;
            if (rel === 'css/tailwind.input.css') return false;
            if (rel.endsWith('.DS_Store')) return false;
            if (rel.startsWith('sounds/') && rel.endsWith('.ogg')) return false;
            return true;
        }
    });
    console.log(`Copied assets/ -> www/assets/ (excluding unused packs, source CSS, and .ogg duplicates)`);
}

console.log('Successfully prepared www directory for Capacitor & Vercel!');
