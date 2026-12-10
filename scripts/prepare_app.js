const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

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

async function generateOtaBundle() {
    if (process.env.SKIP_OTA_BUNDLE === '1') {
        console.log('SKIP_OTA_BUNDLE=1 set; skipping www/ota generation.');
        return;
    }

    const JSZip = require('jszip');
    const zip = new JSZip();

    function addDirToZip(dir, prefix = '') {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
                if (relPath === 'ota') continue;
                addDirToZip(fullPath, relPath);
            } else {
                zip.file(relPath, fs.readFileSync(fullPath));
            }
        }
    }

    addDirToZip(wwwDir);
    const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
    });

    const checksum = crypto.createHash('sha256').update(zipBuffer).digest('hex');
    const version = `1.0.${Math.floor(Date.now() / 1000)}`;
    const otaDir = path.join(wwwDir, 'ota');
    fs.mkdirSync(otaDir, { recursive: true });
    fs.writeFileSync(path.join(otaDir, 'bundle.zip'), zipBuffer);
    fs.writeFileSync(
        path.join(otaDir, 'update.json'),
        JSON.stringify(
            {
                version,
                url: 'https://lumina-bookshelf.vercel.app/ota/bundle.zip',
                checksum
            },
            null,
            2
        ) + '\n'
    );

    const mb = (zipBuffer.length / (1024 * 1024)).toFixed(2);
    console.log(`Generated OTA bundle v${version} (${mb} MB, sha256:${checksum.slice(0, 12)}...)`);
}

generateOtaBundle().catch((err) => {
    console.error('Failed to generate OTA bundle:', err);
    process.exit(1);
});
