/**
 * The Cozy Nook - Hand-drawn Cozy Bookshelf Application
 * Restored from approved prototype handdrawn_cozy_shelf.html
 */

document.addEventListener('DOMContentLoaded', async () => {
    try {
        const capUpdater = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorUpdater;
        if (capUpdater && typeof capUpdater.notifyAppReady === 'function') {
            capUpdater.notifyAppReady();
        }
    } catch (e) {}

    const _catSheetCache = {};
    const STAGE_WIDTH = 980;
    // Use the dedicated mobile shelf on real phones (<640px with touch OR mobile UA),
    // while narrow desktop/PWA windows keep scaling the 980px bookcase & decor proportionally from top-left!
    const isPhoneDevice = () => (
        Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        /Mobi|Android|iPhone|iPod/i.test(navigator.userAgent || '')
    );
    const isInstalledApp = () => Boolean(
        window.Capacitor ||
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true
    );
    // Installed app phones stay on Option 2A (portrait-only mobile shelf with mobile decor).
    // Phone browsers hide decor in narrow portrait and show all decor when rotated to landscape.
    const isMobileViewport = () => isPhoneDevice() && (
        isInstalledApp()
            ? Math.min(window.innerWidth || 1024, window.innerHeight || 1024) < 640
            : (window.innerWidth || 1024) < 640
    );
    const shouldHideDecorForPhoneBrowserPortrait = () => (
        isPhoneDevice() &&
        !isInstalledApp() &&
        (window.innerWidth || 1024) < 640 &&
        (window.innerHeight >= window.innerWidth)
    );

    // Lock phone bookshelf to portrait in the installed app; reader.html unlocks for landscape reading
    if (isInstalledApp() && isMobileViewport()) {
        try {
            if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScreenOrientation) {
                window.Capacitor.Plugins.ScreenOrientation.lock({ orientation: 'portrait' }).catch(() => {});
            } else if (screen.orientation && screen.orientation.lock) {
                screen.orientation.lock('portrait').catch(() => {});
            }
        } catch (e) {}
    }
    const getPlantsStorageKey = () => isMobileViewport() ? 'cozy_shelf_plants_mobile' : 'cozy_shelf_plants';
    const getWeightedStorageKey = () => isMobileViewport() ? 'cozy_weighted_decor_mobile' : 'cozy_weighted_decor';
    let lastLayoutIsMobile = isMobileViewport();
    const PLANT_PRESET_ORDER = ['balanced', 'jungle', 'zen', 'cottage'];
    let currentPresetIdx = -1;
    let activeSpotFilter = 'auto';
    let targetedSpotId = null;
    let _reseatStackDecor = false;

    function isHangingDecorItem(item) {
        if (!item) return false;
        if (item.hanging) return true;
        const f = String(item.file || '').toLowerCase();
        const n = String(item.name || '').toLowerCase();
        return f.includes('hanging_') || n.startsWith('hanging ');
    }

    // Expanded Book Spine & Stack Color Palette (12 Illustrated Cozy Spines)
    const bookPalette = [
        // Illustrated Cozy Spines (1:4 crisp hand-drawn editions)
        { name: 'Midnight Celestial', spineImage: 'assets/images/spines/spine_01.png', labelTop: '50%', bg: '#223656', text: '#2C221E', subText: '#5C4A3E', ribbon: '#E5A93C', accent: '#D5B263', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#D5B263', plaqueInnerStroke: '#223656' },
        { name: 'Botanical Sage', spineImage: 'assets/images/spines/spine_02.png', labelTop: '50%', bg: '#4E7358', text: '#223326', subText: '#4B5E4E', ribbon: '#E5A93C', accent: '#223326', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#223326', plaqueInnerStroke: '#4E7358' },
        { name: 'Terracotta Weave', spineImage: 'assets/images/spines/spine_03.png', labelTop: '50%', bg: '#C66B43', text: '#2C221E', subText: '#5C3B2E', ribbon: '#E5A93C', accent: '#6B3019', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#6B3019', plaqueInnerStroke: '#8C4426' },
        { name: 'Lavender Floral', spineImage: 'assets/images/spines/spine_04.png', labelTop: '50%', bg: '#A6839F', text: '#35253B', subText: '#614869', ribbon: '#E5A93C', accent: '#5B3F63', plaqueBg: 'rgba(246, 239, 245, 0.95)', plaqueSolid: '#F6EFF5', plaqueStroke: '#5B3F63', plaqueInnerStroke: '#825F8C' },
        { name: 'Crimson Gothic', spineImage: 'assets/images/spines/spine_05.png', labelTop: '50%', bg: '#6E222A', text: '#2C1A1C', subText: '#5C3236', ribbon: '#E5A93C', accent: '#D5B263', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#D5B263', plaqueInnerStroke: '#6E222A' },
        { name: 'Sage Gingham', spineImage: 'assets/images/spines/spine_06.png', labelTop: '50%', bg: '#8FA680', text: '#263021', subText: '#4A5942', ribbon: '#E5A93C', accent: '#4A5942', plaqueBg: 'rgba(246, 239, 222, 0.95)', plaqueSolid: '#F6EFDE', plaqueStroke: '#4A5942', plaqueInnerStroke: '#8FA680' },
        { name: 'Copper Circuit', spineImage: 'assets/images/spines/spine_07.png', labelTop: '50%', bg: '#373D42', text: '#23272B', subText: '#525960', ribbon: '#C67D53', accent: '#C67D53', plaqueBg: 'rgba(235, 233, 226, 0.95)', plaqueSolid: '#EBE9E2', plaqueStroke: '#C67D53', plaqueInnerStroke: '#373D42' },
        { name: 'Sakura Blossom', spineImage: 'assets/images/spines/spine_08.png', labelTop: '50%', bg: '#E7B5B8', text: '#3B2326', subText: '#6E454A', ribbon: '#D97B82', accent: '#B87278', plaqueBg: 'rgba(247, 239, 235, 0.95)', plaqueSolid: '#F7EFEB', plaqueStroke: '#B87278', plaqueInnerStroke: '#E7B5B8' },
        { name: 'Nautical Compass', spineImage: 'assets/images/spines/spine_09.png', labelTop: '50%', bg: '#2C5C70', text: '#1D333C', subText: '#3A5B68', ribbon: '#C8A355', accent: '#C8A355', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#C8A355', plaqueInnerStroke: '#2C5C70' },
        { name: 'Amber Art Deco', spineImage: 'assets/images/spines/spine_10.png', labelTop: '50%', bg: '#C69244', text: '#2F210D', subText: '#61461E', ribbon: '#773037', accent: '#6B4817', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#6B4817', plaqueInnerStroke: '#C69244' },
        { name: 'Emerald Filigree', spineImage: 'assets/images/spines/spine_11.png', labelTop: '50%', bg: '#2B5944', text: '#1E3329', subText: '#446354', ribbon: '#D5B263', accent: '#D5B263', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#D5B263', plaqueInnerStroke: '#2B5944' },
        { name: 'Skyline Clouds', spineImage: 'assets/images/spines/spine_12.png', labelTop: '50%', bg: '#95B5CE', text: '#243542', subText: '#4B6375', ribbon: '#D5B263', accent: '#5E85A3', plaqueBg: 'rgba(247, 245, 240, 0.95)', plaqueSolid: '#F7F5F0', plaqueStroke: '#5E85A3', plaqueInnerStroke: '#95B5CE' },
        { name: 'Forest Mushroom', spineImage: 'assets/images/spines/spine_13.png', labelTop: '50%', bg: '#2C5C54', text: '#22332D', subText: '#466158', ribbon: '#D5B263', accent: '#D5B263', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#D5B263', plaqueInnerStroke: '#2C5C54' },
        { name: 'Solar Eclipse', spineImage: 'assets/images/spines/spine_14.png', labelTop: '50%', bg: '#2D3A73', text: '#222845', subText: '#4B557D', ribbon: '#E5A93C', accent: '#E5A93C', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#E5A93C', plaqueInnerStroke: '#2D3A73' },
        { name: 'Cozy Teatime', spineImage: 'assets/images/spines/spine_15.png', labelTop: '50%', bg: '#6E4B35', text: '#2C221E', subText: '#5C4233', ribbon: '#D5B263', accent: '#C8A355', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#C8A355', plaqueInnerStroke: '#6E4B35' },
        { name: 'Winter Pine', spineImage: 'assets/images/spines/spine_16.png', labelTop: '50%', bg: '#84A0B5', text: '#243542', subText: '#4B6375', ribbon: '#E5EBF0', accent: '#5E7C94', plaqueBg: 'rgba(247, 248, 250, 0.95)', plaqueSolid: '#F7F8FA', plaqueStroke: '#5E7C94', plaqueInnerStroke: '#84A0B5' },
        { name: 'Starlight Phases', spineImage: 'assets/images/spines/spine_17.png', labelTop: '50%', bg: '#45356B', text: '#281F3D', subText: '#4F426E', ribbon: '#D5B263', accent: '#D5B263', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#D5B263', plaqueInnerStroke: '#45356B' },
        { name: 'Golden Honeycomb', spineImage: 'assets/images/spines/spine_18.png', labelTop: '50%', bg: '#D6A449', text: '#2F210D', subText: '#61461E', ribbon: '#5E4938', accent: '#8F6326', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#8F6326', plaqueInnerStroke: '#D6A449' },
        { name: 'Autumn Maple', spineImage: 'assets/images/spines/spine_19.png', labelTop: '50%', bg: '#B55B34', text: '#2C221E', subText: '#5C3829', ribbon: '#D5B263', accent: '#753317', plaqueBg: 'rgba(246, 237, 212, 0.95)', plaqueSolid: '#F6EDD4', plaqueStroke: '#753317', plaqueInnerStroke: '#B55B34' },
        { name: 'Rose Damask', spineImage: 'assets/images/spines/spine_20.png', labelTop: '50%', bg: '#C97B84', text: '#3B2326', subText: '#6E454A', ribbon: '#D5B263', accent: '#8C4D54', plaqueBg: 'rgba(247, 239, 238, 0.95)', plaqueSolid: '#F7EFEE', plaqueStroke: '#8C4D54', plaqueInnerStroke: '#C97B84' }
    ];

    const coverThemes = bookPalette;

    // Helper to pick a color palette based on user customization or persistent book ID hash (never shifts on search/filter!)
    function getBookStyle(index, book = null) {
        if (book) {
            if (book.palette_name) {
                const byName = bookPalette.find(p => p.name === book.palette_name);
                if (byName) return byName;
            }
            if (book.custom_spine_color) {
                const byHex = bookPalette.find(p => p.bg.toLowerCase() === String(book.spine_color || '').toLowerCase());
                if (byHex) return byHex;
            }
            const key = String(book.id || `${book.title || ''}|${book.author || ''}`);
            if (key && key !== '|') {
                let hash = 0;
                for (let i = 0; i < key.length; i++) {
                    hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
                }
                return bookPalette[Math.abs(hash) % bookPalette.length];
            }
        }
        return bookPalette[Math.abs(index) % bookPalette.length];
    }

    // Feature flag: Cozy Houseplants Greenhouse & Shelf Decorator
    const ENABLE_COZY_PLANTS = true;

    // Helper to resolve decoration asset URLs (supports both 'decorations' and 'plants' folders)
    function getDecorImgSrc(p) {
        if (!p || !p.file) return '';
        if (p.folder === 'plants') return `assets/images/plants/${p.file}`;
        if (p.folder === 'decorations') return `assets/images/decorations/${p.file}`;
        // Fallback detection for legacy items saved before folder distinction
        if (/^[0-3][0-9]_/.test(p.file)) {
            return `assets/images/plants/${p.file}`;
        }
        return `assets/images/decorations/${p.file}`;
    }

    // Cozy Shelf Decor Catalog (Plants, Weighted Shelf Items, Woodland & Figurines)
    const COZY_DECOR_CATALOG = [
        // --- 1. Real-Time Growing Plants (17 items, 6 stages each — grows over real-world days) ---
        // 7 Pot-to-Bloom Flowers (160×220 per frame, bottom-anchored)
        { id: 'grow-bloom-blue-hydrangea', file: 'grow_bloom_blue_hydrangea.png', spriteSheet: 'grow_bloom_blue_hydrangea.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'bloom', aspectRatio: 0.73, name: 'Blue Hydrangea (Growing)', category: 'plants', folder: 'decorations', defaultSize: 120 },
        { id: 'grow-bloom-chamomile-daisies', file: 'grow_bloom_chamomile_daisies.png', spriteSheet: 'grow_bloom_chamomile_daisies.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'bloom', aspectRatio: 0.73, name: 'Chamomile Daisies (Growing)', category: 'plants', folder: 'decorations', defaultSize: 120 },
        { id: 'grow-bloom-lavender-bush', file: 'grow_bloom_lavender_bush.png', spriteSheet: 'grow_bloom_lavender_bush.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'bloom', aspectRatio: 0.73, name: 'Lavender Bush (Growing)', category: 'plants', folder: 'decorations', defaultSize: 120 },
        { id: 'grow-bloom-miniature-rose', file: 'grow_bloom_miniature_rose.png', spriteSheet: 'grow_bloom_miniature_rose.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'bloom', aspectRatio: 0.73, name: 'Miniature Rose (Growing)', category: 'plants', folder: 'decorations', defaultSize: 120 },
        { id: 'grow-bloom-pink-orchid', file: 'grow_bloom_pink_orchid.png', spriteSheet: 'grow_bloom_pink_orchid.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'bloom', aspectRatio: 0.73, name: 'Pink Orchid (Growing)', category: 'plants', folder: 'decorations', defaultSize: 120 },
        { id: 'grow-bloom-sunflower', file: 'grow_bloom_sunflower.png', spriteSheet: 'grow_bloom_sunflower.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'bloom', aspectRatio: 0.73, name: 'Sunflower (Growing)', category: 'plants', folder: 'decorations', defaultSize: 120 },
        { id: 'grow-bloom-tulip-trio', file: 'grow_bloom_tulip_trio.png', spriteSheet: 'grow_bloom_tulip_trio.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'bloom', aspectRatio: 0.73, name: 'Tulip Trio (Growing)', category: 'plants', folder: 'decorations', defaultSize: 120 },
        // 10 Cascading 2-Shelf Vines (160×380 per frame, top-anchored)
        { id: 'grow-vine-blooming-jasmine', file: 'grow_vine_blooming_jasmine.png', spriteSheet: 'grow_vine_blooming_jasmine.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'Blooming Jasmine (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-boston-fern', file: 'grow_vine_boston_fern.png', spriteSheet: 'grow_vine_boston_fern.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'Boston Fern (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-burros-tail', file: 'grow_vine_burros_tail.png', spriteSheet: 'grow_vine_burros_tail.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'Burros Tail (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-english-ivy', file: 'grow_vine_english_ivy.png', spriteSheet: 'grow_vine_english_ivy.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'English Ivy (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-lipstick-plant', file: 'grow_vine_lipstick_plant.png', spriteSheet: 'grow_vine_lipstick_plant.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'Lipstick Plant (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-purple-tradescantia', file: 'grow_vine_purple_tradescantia.png', spriteSheet: 'grow_vine_purple_tradescantia.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'Purple Tradescantia (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-spider-plant', file: 'grow_vine_spider_plant.png', spriteSheet: 'grow_vine_spider_plant.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'Spider Plant (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-string-of-hearts', file: 'grow_vine_string_of_hearts.png', spriteSheet: 'grow_vine_string_of_hearts.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'String of Hearts (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-string-of-pearls', file: 'grow_vine_string_of_pearls.png', spriteSheet: 'grow_vine_string_of_pearls.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'String of Pearls (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'grow-vine-trailing-peperomia', file: 'grow_vine_trailing_peperomia.png', spriteSheet: 'grow_vine_trailing_peperomia.png', growingRow: 0, growingRows: 1, growingFrames: 6, growKind: 'vine', aspectRatio: 0.42, name: 'Trailing Peperomia (Vine)', category: 'plants', folder: 'decorations', defaultSize: 220 },
        { id: 'weighted-monstera-1', file: 'monstera_w_01.png', name: 'Monstera (Terracotta)', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'weighted-monstera-2', file: 'monstera_w_02.png', name: 'Monstera (Porcelain)', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'weighted-monstera-3', file: 'monstera_w_03.png', name: 'Monstera (Sage Pot)', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'weighted-monstera-4', file: 'monstera_w_04.png', name: 'Thai Constellation', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'weighted-monstera-5', file: 'monstera_w_05.png', name: 'Monstera (Teal Pot)', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'weighted-monstera-6', file: 'monstera_w_06.png', name: 'Monstera (Checkered)', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'weighted-monstera-7', file: 'monstera_w_07.png', name: 'Monstera (Blush Pot)', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'weighted-monstera-8', file: 'monstera_w_08.png', name: 'Monstera (Cobalt Pot)', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'weighted-monstera-moss', file: 'monstera_moss_pole.png', name: 'Monstera (Moss Pole)', category: 'plants', folder: 'decorations', defaultSize: 185, weighted: true, tall: true, aspectRatio: 0.52 },
        { id: 'w-figurine_porcelain_cats_pair', file: 'w_figurine_porcelain_cats_pair.png', name: 'Porcelain Cats Pair', category: 'woodland', folder: 'decorations', defaultSize: 120, weighted: true, aspectRatio: 1.29 },
        { id: 'w-figurine_porcelain_woodland_quartet', file: 'w_figurine_porcelain_woodland_quartet.png', name: 'Porcelain Woodland Quartet', category: 'woodland', folder: 'decorations', defaultSize: 120, weighted: true, aspectRatio: 1.29 },
        { id: 'w-planter_baby_seal_bluebells', file: 'w_planter_baby_seal_bluebells.png', name: 'Baby Seal Bluebells', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.98 },
        { id: 'w-planter_bear_cub_bluebells', file: 'w_planter_bear_cub_bluebells.png', name: 'Bear Cub Bluebells', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.96 },
        { id: 'w-planter_chipmunk_succulents', file: 'w_planter_chipmunk_succulents.png', name: 'Chipmunk Succulents', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.85 },
        { id: 'w-planter_chubby_fox_wildflowers', file: 'w_planter_chubby_fox_wildflowers.png', name: 'Chubby Fox Wildflowers', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.99 },
        { id: 'w-planter_cream_bunny_peonies', file: 'w_planter_cream_bunny_peonies.png', name: 'Cream Bunny & Peonies', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.85 },
        { id: 'w-planter_ferret_forget_me_nots', file: 'w_planter_ferret_forget_me_nots.png', name: 'Ferret Forget-Me-Nots', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.99 },
        { id: 'w-planter_fox_marigold_fern', file: 'w_planter_fox_marigold_fern.png', name: 'Fox Marigold & Fern', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.89 },
        { id: 'w-planter_frog_fern_mushrooms', file: 'w_planter_frog_fern_mushrooms.png', name: 'Frog Fern & Mushrooms', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.99 },
        { id: 'w-planter_ginger_cat_chamomile', file: 'w_planter_ginger_cat_chamomile.png', name: 'Ginger Cat Chamomile', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.94 },
        { id: 'w-planter_hamster_daisies_clover', file: 'w_planter_hamster_daisies_clover.png', name: 'Hamster Daisies & Clover', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.92 },
        { id: 'w-planter_hedgehog_succulents_lavender', file: 'w_planter_hedgehog_succulents_lavender.png', name: 'Hedgehog Succulents & Lavender', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.91 },
        { id: 'w-planter_polar_bear_forget_me_nots', file: 'w_planter_polar_bear_forget_me_nots.png', name: 'Polar Bear Forget-Me-Nots', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.95 },
        { id: 'w-planter_porcelain_bunny_roses', file: 'w_planter_porcelain_bunny_roses.png', name: 'Porcelain Bunny & Roses', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.86 },
        { id: 'w-planter_porcelain_cat_fern_ivy', file: 'w_planter_porcelain_cat_fern_ivy.png', name: 'Porcelain Cat Fern & Ivy', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 1.11 },
        { id: 'w-planter_porcelain_cat_ivy', file: 'w_planter_porcelain_cat_ivy.png', name: 'Porcelain Cat Ivy', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 1.05 },
        { id: 'w-planter_porcelain_corgi_sunflowers', file: 'w_planter_porcelain_corgi_sunflowers.png', name: 'Porcelain Corgi Sunflowers', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.93 },
        { id: 'w-planter_porcelain_frog_fern', file: 'w_planter_porcelain_frog_fern.png', name: 'Porcelain Frog & Fern', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.94 },
        { id: 'w-planter_raccoon_fern_daisies', file: 'w_planter_raccoon_fern_daisies.png', name: 'Raccoon Fern & Daisies', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.93 },
        { id: 'w-planter_sleeping_corgi_sunflowers', file: 'w_planter_sleeping_corgi_sunflowers.png', name: 'Sleeping Corgi Sunflowers', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.91 },
        { id: 'w-planter_sphynx_cat_succulents', file: 'w_planter_sphynx_cat_succulents.png', name: 'Sphynx Cat Succulents', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.93 },
        { id: 'w-planter_storybook_dried_wildflowers', file: 'w_planter_storybook_dried_wildflowers.png', name: 'Storybook Dried Wildflowers', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.78 },
        { id: 'w-planter_teapot_teacup_camellias', file: 'w_planter_teapot_teacup_camellias.png', name: 'Teapot & Teacup Camellias', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.76 },
        { id: 'w-planter_tortie_cat_marigolds', file: 'w_planter_tortie_cat_marigolds.png', name: 'Tortie Cat Marigolds', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.9 },
        { id: 'w-planter_tuxedo_cat_daisies', file: 'w_planter_tuxedo_cat_daisies.png', name: 'Tuxedo Cat Daisies', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.88 },
        { id: 'w-planter_white_cat_peonies_yarn', file: 'w_planter_white_cat_peonies_yarn.png', name: 'White Cat Peonies & Yarn', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.88 },
        { id: 'w-planter_witch_black_cat_lavender', file: 'w_planter_witch_black_cat_lavender.png', name: 'Witch Black Cat Lavender', category: 'plants', folder: 'decorations', defaultSize: 145, weighted: true, aspectRatio: 0.93 },
        { id: 'w-tall_camellia_porcelain_pot', file: 'w_tall_camellia_porcelain_pot.png', name: 'Camellia Porcelain Pot', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.74 },
        { id: 'w-tall_fiddle_leaf_fig', file: 'w_tall_fiddle_leaf_fig.png', name: 'Fiddle Leaf Fig', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.56 },
        { id: 'w-tall_foxglove_daisies_pitcher', file: 'w_tall_foxglove_daisies_pitcher.png', name: 'Foxglove & Daisies Pitcher', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.71 },
        { id: 'w-tall_hydrangea_cream_pot', file: 'w_tall_hydrangea_cream_pot.png', name: 'Hydrangea Cream Pot', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.9 },
        { id: 'w-tall_hydrangea_vintage_pitcher', file: 'w_tall_hydrangea_vintage_pitcher.png', name: 'Hydrangea Vintage Pitcher', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.81 },
        { id: 'w-tall_lavender_terracotta_pot', file: 'w_tall_lavender_terracotta_pot.png', name: 'Lavender Terracotta Pot', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.8 },
        { id: 'w-tall_lemon_tree', file: 'w_tall_lemon_tree.png', name: 'Lemon Tree', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.66 },
        { id: 'w-tall_pink_peony_pot', file: 'w_tall_pink_peony_pot.png', name: 'Pink Peony Pot', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.87 },
        { id: 'w-tall_trailing_fuchsia_urn', file: 'w_tall_trailing_fuchsia_urn.png', name: 'Trailing Fuchsia Urn', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.85 },
        { id: 'w-tall_white_pink_orchid', file: 'w_tall_white_pink_orchid.png', name: 'White Pink Orchid', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.88 },
        { id: 'w-tall_wisteria_bonsai', file: 'w_tall_wisteria_bonsai.png', name: 'Wisteria Bonsai', category: 'plants', folder: 'decorations', defaultSize: 180, weighted: true, tall: true, aspectRatio: 0.99 },
        { id: 'w-woodland_fawn_squirrel_hollow', file: 'w_woodland_fawn_squirrel_hollow.png', name: 'Fawn & Squirrel Hollow', category: 'woodland', folder: 'decorations', defaultSize: 120, weighted: true, aspectRatio: 1.34 },
        { id: 'w-woodland_hedgehog_ducklings_dish', file: 'w_woodland_hedgehog_ducklings_dish.png', name: 'Hedgehog & Ducklings Dish', category: 'woodland', folder: 'decorations', defaultSize: 120, weighted: true, aspectRatio: 1.49 },
        { id: 'w-woodland_owl_bunny_stump', file: 'w_woodland_owl_bunny_stump.png', name: 'Owl & Bunny Stump', category: 'woodland', folder: 'decorations', defaultSize: 120, weighted: true, aspectRatio: 1.24 },
        { id: 'w-woodland_porcelain_cottage_tray', file: 'w_woodland_porcelain_cottage_tray.png', name: 'Porcelain Cottage Tray', category: 'woodland', folder: 'decorations', defaultSize: 120, weighted: true, aspectRatio: 1.39 },
        { id: 'w-woodland_sleeping_fox_lantern', file: 'w_woodland_sleeping_fox_lantern.png', name: 'Sleeping Fox & Lantern', category: 'woodland', folder: 'decorations', defaultSize: 120, weighted: true, aspectRatio: 1.3 },
        { id: 'edge-aesthetic_rare_plants-01', file: 'edge_aesthetic_rare_plants_01.png', name: 'Polka Dot Begonia', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-aesthetic_rare_plants-02', file: 'edge_aesthetic_rare_plants_02.png', name: 'Pink Princess Philo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-aesthetic_rare_plants-03', file: 'edge_aesthetic_rare_plants_03.png', name: 'Watermelon Peperomia', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-aesthetic_rare_plants-04', file: 'edge_aesthetic_rare_plants_04.png', name: 'Jade Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-aesthetic_rare_plants-05', file: 'edge_aesthetic_rare_plants_05.png', name: 'Zebra Haworthia', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-aesthetic_rare_plants-06', file: 'edge_aesthetic_rare_plants_06.png', name: 'Marimo Moss Jar', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-aesthetic_rare_plants-07', file: 'edge_aesthetic_rare_plants_07.png', name: 'Mushroom Cloche', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-aesthetic_rare_plants-08', file: 'edge_aesthetic_rare_plants_08.png', name: 'Silver Satin Pothos', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-banana_plants-01', file: 'edge_banana_plants_01.png', name: 'Banana Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-banana_plants-02', file: 'edge_banana_plants_02.png', name: 'Variegated Banana', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-banana_plants-03', file: 'edge_banana_plants_03.png', name: 'Red Abyssinian Banana', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-banana_plants-04', file: 'edge_banana_plants_04.png', name: 'Pink Banana Bloom', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-banana_plants-05', file: 'edge_banana_plants_05.png', name: 'Zebrina Banana', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-banana_plants-06', file: 'edge_banana_plants_06.png', name: 'Dwarf Cavendish', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-banana_plants-07', file: 'edge_banana_plants_07.png', name: 'Sprouting Banana', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-banana_plants-08', file: 'edge_banana_plants_08.png', name: 'Fruiting Banana', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_1-01', file: 'edge_bonsai_trees_vol_1_01.png', name: 'Maple Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_1-02', file: 'edge_bonsai_trees_vol_1_02.png', name: 'Pine Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_1-03', file: 'edge_bonsai_trees_vol_1_03.png', name: 'Ficus Root Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_1-04', file: 'edge_bonsai_trees_vol_1_04.png', name: 'Sakura Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_1-05', file: 'edge_bonsai_trees_vol_1_05.png', name: 'Azalea Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_1-06', file: 'edge_bonsai_trees_vol_1_06.png', name: 'Juniper Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_1-07', file: 'edge_bonsai_trees_vol_1_07.png', name: 'Windswept Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_1-08', file: 'edge_bonsai_trees_vol_1_08.png', name: 'Jade Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_2-01', file: 'edge_bonsai_trees_vol_2_01.png', name: 'Wisteria Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_2-02', file: 'edge_bonsai_trees_vol_2_02.png', name: 'Ginkgo Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_2-03', file: 'edge_bonsai_trees_vol_2_03.png', name: 'Weeping Willow Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_2-04', file: 'edge_bonsai_trees_vol_2_04.png', name: 'Bougainvillea Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_2-05', file: 'edge_bonsai_trees_vol_2_05.png', name: 'Crabapple Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_2-06', file: 'edge_bonsai_trees_vol_2_06.png', name: 'Cedar Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_2-07', file: 'edge_bonsai_trees_vol_2_07.png', name: 'Desert Rose Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-bonsai_trees_vol_2-08', file: 'edge_bonsai_trees_vol_2_08.png', name: 'Boxwood Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-boxwood_topiaries-01', file: 'edge_boxwood_topiaries_01.png', name: 'Sphere Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-boxwood_topiaries-02', file: 'edge_boxwood_topiaries_02.png', name: 'Double Sphere Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-boxwood_topiaries-03', file: 'edge_boxwood_topiaries_03.png', name: 'Cone Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-boxwood_topiaries-04', file: 'edge_boxwood_topiaries_04.png', name: 'Spiral Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-boxwood_topiaries-05', file: 'edge_boxwood_topiaries_05.png', name: 'Heart Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-boxwood_topiaries-06', file: 'edge_boxwood_topiaries_06.png', name: 'Cube Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-boxwood_topiaries-07', file: 'edge_boxwood_topiaries_07.png', name: 'Cloud Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-boxwood_topiaries-08', file: 'edge_boxwood_topiaries_08.png', name: 'Teardrop Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-classic_indoor_plants-01', file: 'edge_classic_indoor_plants_01.png', name: 'Pilea Peperomioides', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-classic_indoor_plants-02', file: 'edge_classic_indoor_plants_02.png', name: 'Snake Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-classic_indoor_plants-03', file: 'edge_classic_indoor_plants_03.png', name: 'Mini Monstera', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-classic_indoor_plants-04', file: 'edge_classic_indoor_plants_04.png', name: 'Aloe Vera', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-classic_indoor_plants-05', file: 'edge_classic_indoor_plants_05.png', name: 'Fittonia Nerve Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-classic_indoor_plants-06', file: 'edge_classic_indoor_plants_06.png', name: 'Baby Fiddle Fig', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-classic_indoor_plants-07', file: 'edge_classic_indoor_plants_07.png', name: 'Succulent Bowl', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-classic_indoor_plants-08', file: 'edge_classic_indoor_plants_08.png', name: 'Calathea Medallion', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-dracaena_palms-01', file: 'edge_dracaena_palms_01.png', name: 'Dragon Tree', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-dracaena_palms-02', file: 'edge_dracaena_palms_02.png', name: 'Corn Plant Dracaena', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-dracaena_palms-03', file: 'edge_dracaena_palms_03.png', name: 'Striped Dracaena', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-dracaena_palms-04', file: 'edge_dracaena_palms_04.png', name: 'Compact Dracaena', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-dracaena_palms-05', file: 'edge_dracaena_palms_05.png', name: 'Red Edge Dracaena', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-dracaena_palms-06', file: 'edge_dracaena_palms_06.png', name: 'Song of India', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-dracaena_palms-07', file: 'edge_dracaena_palms_07.png', name: 'Lemon Lime Dracaena', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-dracaena_palms-08', file: 'edge_dracaena_palms_08.png', name: 'Spotted Dracaena', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_novelty_pots-01', file: 'edge_flowering_novelty_pots_01.png', name: 'African Violet', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_novelty_pots-02', file: 'edge_flowering_novelty_pots_02.png', name: 'Red Geranium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_novelty_pots-03', file: 'edge_flowering_novelty_pots_03.png', name: 'Pastel Ranunculus', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_novelty_pots-04', file: 'edge_flowering_novelty_pots_04.png', name: 'Smiling Face Pot', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_novelty_pots-05', file: 'edge_flowering_novelty_pots_05.png', name: 'Window Herb Box', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_novelty_pots-06', file: 'edge_flowering_novelty_pots_06.png', name: 'Macrame Stand Pothos', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_novelty_pots-07', file: 'edge_flowering_novelty_pots_07.png', name: 'Patterned Dracaena', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_novelty_pots-08', file: 'edge_flowering_novelty_pots_08.png', name: 'Strawberry Pot', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_succulent_pots-01', file: 'edge_flowering_succulent_pots_01.png', name: 'Mini Pink Orchid', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_succulent_pots-02', file: 'edge_flowering_succulent_pots_02.png', name: 'Peace Lily', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_succulent_pots-03', file: 'edge_flowering_succulent_pots_03.png', name: 'String of Pearls', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_succulent_pots-04', file: 'edge_flowering_succulent_pots_04.png', name: 'Potted Lavender', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_succulent_pots-05', file: 'edge_flowering_succulent_pots_05.png', name: 'Pink Hydrangea', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_succulent_pots-06', file: 'edge_flowering_succulent_pots_06.png', name: 'Blooming Cacti', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_succulent_pots-07', file: 'edge_flowering_succulent_pots_07.png', name: 'Mini Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-flowering_succulent_pots-08', file: 'edge_flowering_succulent_pots_08.png', name: 'Red Anthurium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-foliage_palms_succulents-01', file: 'edge_foliage_palms_succulents_01.png', name: 'Tropical Banana', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-foliage_palms_succulents-02', file: 'edge_foliage_palms_succulents_02.png', name: 'Red Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-foliage_palms_succulents-03', file: 'edge_foliage_palms_succulents_03.png', name: 'Purple Oxalis', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-foliage_palms_succulents-04', file: 'edge_foliage_palms_succulents_04.png', name: 'Lucky Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-foliage_palms_succulents-05', file: 'edge_foliage_palms_succulents_05.png', name: 'Boxwood Topiary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-foliage_palms_succulents-06', file: 'edge_foliage_palms_succulents_06.png', name: 'Spiky Aloe', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-foliage_palms_succulents-07', file: 'edge_foliage_palms_succulents_07.png', name: 'Money Tree', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-foliage_palms_succulents-08', file: 'edge_foliage_palms_succulents_08.png', name: 'Parlor Palm', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-glass_terrariums-01', file: 'edge_glass_terrariums_01.png', name: 'Pedestal Jar Terrarium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-glass_terrariums-02', file: 'edge_glass_terrariums_02.png', name: 'Geometric Terrarium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-glass_terrariums-03', file: 'edge_glass_terrariums_03.png', name: 'Moss Bowl Terrarium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-glass_terrariums-04', file: 'edge_glass_terrariums_04.png', name: 'Cylinder Fern Terrarium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-glass_terrariums-05', file: 'edge_glass_terrariums_05.png', name: 'Lantern Terrarium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-glass_terrariums-06', file: 'edge_glass_terrariums_06.png', name: 'Teardrop Terrarium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-glass_terrariums-07', file: 'edge_glass_terrariums_07.png', name: 'Apothecary Jar Terrarium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-glass_terrariums-08', file: 'edge_glass_terrariums_08.png', name: 'Bell Cloche Terrarium', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-hanging_flowering_baskets-01', file: 'edge_hanging_flowering_baskets_01.png', name: 'Hanging Fuchsia', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.56 },
        { id: 'edge-hanging_flowering_baskets-02', file: 'edge_hanging_flowering_baskets_02.png', name: 'Hanging Petunias', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.62 },
        { id: 'edge-hanging_flowering_baskets-03', file: 'edge_hanging_flowering_baskets_03.png', name: 'Hanging Lobelia', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.58 },
        { id: 'edge-hanging_flowering_baskets-04', file: 'edge_hanging_flowering_baskets_04.png', name: 'Hanging Waxflower', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.56 },
        { id: 'edge-hanging_flowering_baskets-05', file: 'edge_hanging_flowering_baskets_05.png', name: 'Hanging Begonias', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.58 },
        { id: 'edge-hanging_flowering_baskets-06', file: 'edge_hanging_flowering_baskets_06.png', name: 'Hanging Geranium', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.6 },
        { id: 'edge-hanging_flowering_baskets-07', file: 'edge_hanging_flowering_baskets_07.png', name: 'Hanging Black-Eyed Susan', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.58 },
        { id: 'edge-hanging_flowering_baskets-08', file: 'edge_hanging_flowering_baskets_08.png', name: 'Hanging Nasturtium', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.58 },
        { id: 'edge-hanging_foliage_baskets-01', file: 'edge_hanging_foliage_baskets_01.png', name: 'Hanging Pothos', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.55 },
        { id: 'edge-hanging_foliage_baskets-02', file: 'edge_hanging_foliage_baskets_02.png', name: 'Hanging String of Pearls', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.52 },
        { id: 'edge-hanging_foliage_baskets-03', file: 'edge_hanging_foliage_baskets_03.png', name: 'Hanging String of Hearts', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.54 },
        { id: 'edge-hanging_foliage_baskets-04', file: 'edge_hanging_foliage_baskets_04.png', name: 'Hanging English Ivy', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.56 },
        { id: 'edge-hanging_foliage_baskets-05', file: 'edge_hanging_foliage_baskets_05.png', name: 'Hanging Burros Tail', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.52 },
        { id: 'edge-hanging_foliage_baskets-06', file: 'edge_hanging_foliage_baskets_06.png', name: 'Hanging Boston Fern', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.62 },
        { id: 'edge-hanging_foliage_baskets-07', file: 'edge_hanging_foliage_baskets_07.png', name: 'Hanging Tradescantia', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.56 },
        { id: 'edge-hanging_foliage_baskets-08', file: 'edge_hanging_foliage_baskets_08.png', name: 'Hanging Lipstick Plant', category: 'plants', folder: 'decorations', defaultSize: 124, hanging: true, aspectRatio: 0.54 },
        { id: 'edge-kitchen_herbs_mini_fruit-01', file: 'edge_kitchen_herbs_mini_fruit_01.png', name: 'Potted Rosemary', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-kitchen_herbs_mini_fruit-02', file: 'edge_kitchen_herbs_mini_fruit_02.png', name: 'Curly Mint', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-kitchen_herbs_mini_fruit-03', file: 'edge_kitchen_herbs_mini_fruit_03.png', name: 'Calamondin Orange', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-kitchen_herbs_mini_fruit-04', file: 'edge_kitchen_herbs_mini_fruit_04.png', name: 'Wild Thyme Bowl', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-kitchen_herbs_mini_fruit-05', file: 'edge_kitchen_herbs_mini_fruit_05.png', name: 'Dwarf Blueberry', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-kitchen_herbs_mini_fruit-06', file: 'edge_kitchen_herbs_mini_fruit_06.png', name: 'Sweet Basil', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-kitchen_herbs_mini_fruit-07', file: 'edge_kitchen_herbs_mini_fruit_07.png', name: 'Chamomile Daisies', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-kitchen_herbs_mini_fruit-08', file: 'edge_kitchen_herbs_mini_fruit_08.png', name: 'Variegated Sage', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-lucky_bamboo-01', file: 'edge_lucky_bamboo_01.png', name: 'Tiered Lucky Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-lucky_bamboo-02', file: 'edge_lucky_bamboo_02.png', name: 'Braided Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-lucky_bamboo-03', file: 'edge_lucky_bamboo_03.png', name: 'Spiral Lucky Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-lucky_bamboo-04', file: 'edge_lucky_bamboo_04.png', name: 'Golden Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-lucky_bamboo-05', file: 'edge_lucky_bamboo_05.png', name: 'Variegated Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-lucky_bamboo-06', file: 'edge_lucky_bamboo_06.png', name: 'Black Stem Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-lucky_bamboo-07', file: 'edge_lucky_bamboo_07.png', name: 'Dwarf Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-lucky_bamboo-08', file: 'edge_lucky_bamboo_08.png', name: 'Heart Lucky Bamboo', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-purple_oxalis-01', file: 'edge_purple_oxalis_01.png', name: 'Purple Shamrock', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-purple_oxalis-02', file: 'edge_purple_oxalis_02.png', name: 'Blooming Oxalis', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-purple_oxalis-03', file: 'edge_purple_oxalis_03.png', name: 'Velvet Oxalis', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-purple_oxalis-04', file: 'edge_purple_oxalis_04.png', name: 'Tall Violet Oxalis', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-purple_oxalis-05', file: 'edge_purple_oxalis_05.png', name: 'White-Bloom Oxalis', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-purple_oxalis-06', file: 'edge_purple_oxalis_06.png', name: 'Clover Oxalis', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-purple_oxalis-07', file: 'edge_purple_oxalis_07.png', name: 'Dark Leaf Oxalis', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-purple_oxalis-08', file: 'edge_purple_oxalis_08.png', name: 'Trailing Oxalis', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-red_aglaonema-01', file: 'edge_red_aglaonema_01.png', name: 'Red Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-red_aglaonema-02', file: 'edge_red_aglaonema_02.png', name: 'Sparkling Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-red_aglaonema-03', file: 'edge_red_aglaonema_03.png', name: 'Pink Rim Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-red_aglaonema-04', file: 'edge_red_aglaonema_04.png', name: 'Ruby Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-red_aglaonema-05', file: 'edge_red_aglaonema_05.png', name: 'Blush Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-red_aglaonema-06', file: 'edge_red_aglaonema_06.png', name: 'Crimson Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-red_aglaonema-07', file: 'edge_red_aglaonema_07.png', name: 'Mini Red Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-red_aglaonema-08', file: 'edge_red_aglaonema_08.png', name: 'Striped Red Aglaonema', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-seasonal_dried_botanicals-01', file: 'edge_seasonal_dried_botanicals_01.png', name: 'Autumn Mums', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-seasonal_dried_botanicals-02', file: 'edge_seasonal_dried_botanicals_02.png', name: 'Cherry Blossom Vase', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-seasonal_dried_botanicals-03', file: 'edge_seasonal_dried_botanicals_03.png', name: 'Cotton & Eucalyptus', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-seasonal_dried_botanicals-04', file: 'edge_seasonal_dried_botanicals_04.png', name: 'Paperwhite Bulbs', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-seasonal_dried_botanicals-05', file: 'edge_seasonal_dried_botanicals_05.png', name: 'Pumpkin & Wheat', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-seasonal_dried_botanicals-06', file: 'edge_seasonal_dried_botanicals_06.png', name: 'Snowdrop Mug', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-seasonal_dried_botanicals-07', file: 'edge_seasonal_dried_botanicals_07.png', name: 'Dried Lavender Bottle', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-seasonal_dried_botanicals-08', file: 'edge_seasonal_dried_botanicals_08.png', name: 'Winter Holly Pot', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-spider_plants-01', file: 'edge_spider_plants_01.png', name: 'Classic Spider Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-spider_plants-02', file: 'edge_spider_plants_02.png', name: 'Variegated Spider Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-spider_plants-03', file: 'edge_spider_plants_03.png', name: 'Curly Bonnie Spider', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-spider_plants-04', file: 'edge_spider_plants_04.png', name: 'Green Spider Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-spider_plants-05', file: 'edge_spider_plants_05.png', name: 'Ribbon Spider Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-spider_plants-06', file: 'edge_spider_plants_06.png', name: 'Flowering Spider', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-spider_plants-07', file: 'edge_spider_plants_07.png', name: 'Dwarf Spider Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-spider_plants-08', file: 'edge_spider_plants_08.png', name: 'Cascading Spider Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tabletop_foliage_succulents-01', file: 'edge_tabletop_foliage_succulents_01.png', name: 'Rubber Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tabletop_foliage_succulents-02', file: 'edge_tabletop_foliage_succulents_02.png', name: 'Calathea Rattlesnake', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tabletop_foliage_succulents-03', file: 'edge_tabletop_foliage_succulents_03.png', name: 'Footed String of Pearls', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tabletop_foliage_succulents-04', file: 'edge_tabletop_foliage_succulents_04.png', name: 'Speckled Pilea', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tabletop_foliage_succulents-05', file: 'edge_tabletop_foliage_succulents_05.png', name: 'Terracotta Spider Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tabletop_foliage_succulents-06', file: 'edge_tabletop_foliage_succulents_06.png', name: 'Fluted ZZ Plant', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tabletop_foliage_succulents-07', file: 'edge_tabletop_foliage_succulents_07.png', name: 'Stoneware Succulent Bowl', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tabletop_foliage_succulents-08', file: 'edge_tabletop_foliage_succulents_08.png', name: 'Blooming Barrel Cactus', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tropical_flowering_pots-01', file: 'edge_tropical_flowering_pots_01.png', name: 'Croton Petra', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tropical_flowering_pots-02', file: 'edge_tropical_flowering_pots_02.png', name: 'Angel Wing Begonia', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tropical_flowering_pots-03', file: 'edge_tropical_flowering_pots_03.png', name: 'Tall Peace Lily', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tropical_flowering_pots-04', file: 'edge_tropical_flowering_pots_04.png', name: 'Neon Pothos', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tropical_flowering_pots-05', file: 'edge_tropical_flowering_pots_05.png', name: 'Ginseng Ficus Bonsai', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tropical_flowering_pots-06', file: 'edge_tropical_flowering_pots_06.png', name: 'Alocasia Polly', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tropical_flowering_pots-07', file: 'edge_tropical_flowering_pots_07.png', name: 'Birds Nest Fern', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-tropical_flowering_pots-08', file: 'edge_tropical_flowering_pots_08.png', name: 'Blush Trailing Ivy', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-woven_basket_ferns-01', file: 'edge_woven_basket_ferns_01.png', name: 'Boston Fern Basket', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-woven_basket_ferns-02', file: 'edge_woven_basket_ferns_02.png', name: 'Maidenhair Fern Basket', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-woven_basket_ferns-03', file: 'edge_woven_basket_ferns_03.png', name: 'Birds Nest Basket', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-woven_basket_ferns-04', file: 'edge_woven_basket_ferns_04.png', name: 'Staghorn Fern Basket', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-woven_basket_ferns-05', file: 'edge_woven_basket_ferns_05.png', name: 'Sword Fern Basket', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-woven_basket_ferns-06', file: 'edge_woven_basket_ferns_06.png', name: 'Button Fern Basket', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-woven_basket_ferns-07', file: 'edge_woven_basket_ferns_07.png', name: 'Asparagus Fern Basket', category: 'plants', folder: 'decorations', defaultSize: 80 },
        { id: 'edge-woven_basket_ferns-08', file: 'edge_woven_basket_ferns_08.png', name: 'Autumn Fern Basket', category: 'plants', folder: 'decorations', defaultSize: 80 }
    ];

    // Alias for backward compatibility
    const COZY_PLANTS = COZY_DECOR_CATALOG;

    function loadInitialPlants() {
        const removedFiles = new Set([
            'cat_pochi_idle.gif', 'cat_pochi_sleep.gif', 'cat_pochi_stretch.gif', 'cat_pochi_groom.gif', 'cat_pochi_sit.gif', 'twinkling_star.gif',
            'cat_mochi_idle.gif', 'cat_mochi_box.gif', 'cat_sleeping_curled.gif',
            'coffee_cup.png', 'tea_cup_1.png', 'tea_cup_2.png', 'croissant.png', 'candy_jar.png', 'jam_jar.png',
            'camera.png', 'photo_frame.png', 'vase.png', 'lamp.png', 'books.png', 'book_1.png', 'book_2.png',
            'cat_cushion.png', 'cat_cushion_pink.png', 'toy_mouse.png', 'toy_bell.png', 'fish_snack.png',
            'candle_lemon.png', 'candle_amber.png', 'candle_scented.png', 'candle_glass.png', 'candle_floral.png',
            'candle_mug.png', 'candle_three_wick.png', 'candle_tealights.png', 'candle_pillar.png', 'candle_brass.png',
            'candle_votive.png', 'candle_cloche.png',
            'lamp_banker.png', 'lamp_mushroom.png', 'lamp_tiffany.png', 'lamp_pleated.png', 'lamp_moon.png', 'lamp_brass.png',
            'lantern_box.png', 'lantern_hurricane.png', 'lantern_oil.png', 'lantern_moroccan.png', 'lantern_vintage.png',
            'fairy_lights_sheet.png',
            '01_monstera.png', '02_banana_plant.png', '03_red_aglaonema.png', '04_purple_oxalis.png', '05_spider_plant.png',
            '06_fern_basket.png', '07_dracaena_patterned_pot.png', '08_lucky_bamboo.png', '09_boxwood_topiary.png', '10_bonsai.png',
            '11_aloe_vera.png', '12_peace_lily.png', '13_african_violet.png', '14_geranium.png', '15_ranunculus.png',
            '16_rose_bush.png', '17_hanging_pothos.png', '18_macrame_hanger.png', '19_face_pot.png', '20_teacup_plant.png',
            '21_window_box.png', '22_monstera_dark_pot.png', '23_rubber_plant.png', '24_money_tree.png', '25_parlor_palm.png',
            '26_broad_leaf.png', '27_pothos_trellis.png', '28_string_of_pearls.png', '29_hanging_fern.png', '30_variegated_patterned_pot.png',
            'clock_mantel.png', 'clock_alarm.png', 'clock_brass.png', 'clock_pocket.png', 'clock_grandfather.png', 'clock_retro.png',
            'bella_preview.png', 'marmi_preview.png', 'bella_marmi_cozy_sheet.png',
            'growing_plants_sheet.png'
        ]);
        try {
            const raw = localStorage.getItem(getPlantsStorageKey());
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    return parsed.filter(item => !removedFiles.has(item.file));
                }
            }
        } catch (e) {}
        // Default starter cozy decor: Monstera plant on shelf top (mobile-scaled on phones)
        return [
            { id: 'decor-starter-2', file: 'monstera_w_01.png', name: 'Monstera (Terracotta)', folder: 'decorations', category: 'plants', xPercent: 68, yPx: isMobileViewport() ? -52 : -70, size: isMobileViewport() ? 56 : 80, flipped: false, anchorType: 'shelftop', anchorOffsetY: 0 }
        ];
    }

    function loadWeightedDecor() {
        try {
            const raw = localStorage.getItem(getWeightedStorageKey());
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {}
        return [];
    }

    // State
    const state = {
        activeShelf: 'all',
        searchQuery: '',
        books: [],
        shelves: [],
        selectedBook: null,
        extractedCoverUrl: '',
        extractedDominantColor: '',
        extractedDescription: '',
        woodTheme: localStorage.getItem('cozy_wood_theme') || 'oak',
        catPose: localStorage.getItem('cozy_cat_pose') || 'marmi-sleep',
        placedPlants: loadInitialPlants(),
        weightedDecor: loadWeightedDecor(),
        decorLocked: localStorage.getItem('cozy_decor_locked') === '1',
        activeDecorCategory: 'all'
    };

    const AUTO_BOOKENDS = [
        { label: 'Sleeping Cat', image: 'assets/images/bookends/bookend_01.png' },
        { label: 'Wooden Owl', image: 'assets/images/bookends/bookend_02.png' },
        { label: 'Amethyst Geode', image: 'assets/images/bookends/bookend_03.png' },
        { label: 'Vintage Globe', image: 'assets/images/bookends/bookend_04.png' }
    ];

    // Top-of-Bookcase Sleeping Cats (224x224 2x-retina 8-frame breathing sheets; click to switch cat)
    const CAT_POSES = [
        { id: 'bella-sleep', label: 'Bella is fast asleep... zZz', zzz: true, sheet: 'topcat_bella.png', row: 0, rows: 1, frames: 8, fpsMs: 260 },
        { id: 'marmi-sleep', label: 'Marmi is fast asleep... zZz', zzz: true, sheet: 'topcat_marmi.png', row: 0, rows: 1, frames: 8, fpsMs: 260 },
        { id: 'misty-sleep', label: 'Misty is fast asleep... zZz', zzz: true, sheet: 'topcat_silver.png', row: 0, rows: 1, frames: 8, fpsMs: 260 },
        { id: 'biscuit-sleep', label: 'Biscuit is stretched out napping... zZz', zzz: true, sheet: 'topcat_ginger_sploot.png', row: 0, rows: 1, frames: 8, fpsMs: 260 },
        { id: 'cloud-sleep', label: 'Cloud is fast asleep... zZz', zzz: true, sheet: 'topcat_ragdoll.png', row: 0, rows: 1, frames: 8, fpsMs: 260 },
        { id: 'chestnut-sleep', label: 'Chestnut is fast asleep... zZz', zzz: true, sheet: 'topcat_brown_tabby.png', row: 0, rows: 1, frames: 8, fpsMs: 260 },
        { id: 'peaches-sleep', label: 'Peaches is fast asleep... zZz', zzz: true, sheet: 'topcat_calico.png', row: 0, rows: 1, frames: 8, fpsMs: 260 },
        { id: 'chai-sleep', label: 'Chai is fast asleep... zZz', zzz: true, sheet: 'topcat_siamese.png', row: 0, rows: 1, frames: 8, fpsMs: 260 },
        { id: 'salem-sleep', label: 'Salem is fast asleep... zZz', zzz: true, sheet: 'topcat_salem.png', row: 0, rows: 1, frames: 8, fpsMs: 260 }
    ];

    // 8 horizontal books (8 * 33px + 7 * 2px = 278px) reach right up to the top border of the 292px shelf bay
    const MAX_STACK_TO_BORDER = 8;

    // DOM Elements
    const shelvesContainer = document.getElementById('shelvesContainer');
    const shelfNavList = document.getElementById('shelfNavList');
    const totalBooksCount = document.getElementById('totalBooksCount');
    const emptyState = document.getElementById('emptyState');
    const searchInput = document.getElementById('searchInput');
    const btnWoodTheme = document.getElementById('btnWoodTheme');
    const woodThemeLabel = document.getElementById('woodThemeLabel');
    const btnPlant = document.getElementById('btnPlant');
    const plantLabel = document.getElementById('plantLabel');

    // Modals
    const readModal = document.getElementById('readModal');
    const uploadModal = document.getElementById('uploadModal');
    const cloudModal = document.getElementById('cloudModal');

    // Read Modal Elements
    const modalCover = document.getElementById('modalCover');
    const modalCoverTitleBox = document.getElementById('modalCoverTitleBox');
    const changeCoverFileInput = document.getElementById('changeCoverFileInput');
    const modalEmoji = document.getElementById('modalEmoji');
    const modalFileType = document.getElementById('modalFileType');
    const modalBookTitle = document.getElementById('modalBookTitle');
    const modalBookAuthor = document.getElementById('modalBookAuthor');
    const modalDetailTitle = document.getElementById('modalDetailTitle');
    const modalDetailAuthor = document.getElementById('modalDetailAuthor');
    const modalDetailDesc = document.getElementById('modalDetailDesc');
    const modalShelfBadge = document.getElementById('modalShelfBadge');
    const btnToggleFavorite = document.getElementById('btnToggleFavorite');
    const favoriteBtnText = document.getElementById('favoriteBtnText');
    const modalProgText = document.getElementById('modalProgText');
    const modalProgFill = document.getElementById('modalProgFill');
    const btnOpenReader = document.getElementById('btnOpenReader');
    const btnPutBack = document.getElementById('btnPutBack');
    const btnCloseReadModal = document.getElementById('btnCloseReadModal');
    const btnDeleteBook = document.getElementById('btnDeleteBook');

    // Upload Elements
    const btnOpenUpload = document.getElementById('btnOpenUpload');
    const btnCloseUploadModal = document.getElementById('btnCloseUploadModal');
    const btnCancelUpload = document.getElementById('btnCancelUpload');
    const uploadForm = document.getElementById('uploadForm');
    const dropZone = document.getElementById('dropZone');
    const bookFileInput = document.getElementById('bookFileInput');
    const fileBanner = document.getElementById('fileBanner');
    const fileNameLabel = document.getElementById('fileNameLabel');
    const btnRemoveFile = document.getElementById('btnRemoveFile');
    const uploadCoverPreviewSection = document.getElementById('uploadCoverPreviewSection');
    const uploadCoverThumb = document.getElementById('uploadCoverThumb');
    const uploadCoverPlaceholder = document.getElementById('uploadCoverPlaceholder');
    const useDetectedCoverCheckbox = document.getElementById('useDetectedCoverCheckbox');
    const customCoverInput = document.getElementById('customCoverInput');
    const customCoverStatus = document.getElementById('customCoverStatus');
    const uploadShelfSelect = document.getElementById('uploadShelfSelect');
    const uploadStyleSelect = document.getElementById('uploadStyleSelect');
    const bookTitleInput = document.getElementById('bookTitleInput');
    const bookAuthorInput = document.getElementById('bookAuthorInput');

    // Bulk & Folder Import Elements
    const btnOpenBulkImport = document.getElementById('btnOpenBulkImport');
    const bulkImportModal = document.getElementById('bulkImportModal');
    const btnCloseBulkModal = document.getElementById('btnCloseBulkModal');
    const btnTriggerFolderPick = document.getElementById('btnTriggerFolderPick');
    const bulkFolderInput = document.getElementById('bulkFolderInput');
    const btnTriggerMultiFilesPick = document.getElementById('btnTriggerMultiFilesPick');
    const bulkFilesInput = document.getElementById('bulkFilesInput');
    const bulkDropZone = document.getElementById('bulkDropZone');
    const bulkImportChooser = document.getElementById('bulkImportChooser');
    const bulkImportProgress = document.getElementById('bulkImportProgress');
    const bulkProgressSub = document.getElementById('bulkProgressSub');
    const bulkProgressBar = document.getElementById('bulkProgressBar');
    const bulkProgressCount = document.getElementById('bulkProgressCount');
    const storageModeLabel = document.getElementById('storageModeLabel');

    // Initialize Storage with Safeguard
    try {
        await window.storageEngine.initIndexedDB();
    } catch (err) {
        console.error('Storage initialization fallback:', err);
    }

    // Initial Load with Safeguard
    try {
        await reloadData();
    } catch (err) {
        console.error('Initial bookshelf load fallback:', err);
    }

    try {
        setupEventListeners();
    } catch (err) {
        console.error('Setup event listeners fallback:', err);
    }

    async function reloadData() {
        await fetchShelves();
        await fetchBooks();
    }

    function setMobileSidebarOpen(isOpen) {
        const navPanel = document.getElementById('mainNavPanel');
        const backdrop = document.getElementById('mobileSidebarBackdrop');
        const pullIcon = document.getElementById('mobilePullTabIcon');
        if (!navPanel) return;
        navPanel.classList.toggle('is-open', isOpen);
        if (backdrop) backdrop.classList.toggle('is-open', isOpen);
        if (pullIcon) {
            pullIcon.innerHTML = isOpen 
                ? '<img src="assets/images/icons/close.png" alt="Close" class="w-3.5 h-3.5 pixel-art-img">'
                : '<img src="assets/images/ui/cat_paw.png" alt="Menu" class="w-5 h-5 pixel-art-img select-none">';
        }
    }

    function setupEventListeners() {
        // Mobile Retractable Side Panel Controls
        const btnOpenMobileSidebar = document.getElementById('btnOpenMobileSidebar');
        const btnCloseMobileSidebar = document.getElementById('btnCloseMobileSidebar');
        const btnMobilePullTab = document.getElementById('btnMobilePullTab');
        const mobileSidebarBackdrop = document.getElementById('mobileSidebarBackdrop');
        const btnQuickMobileUpload = document.getElementById('btnQuickMobileUpload');
        const navPanel = document.getElementById('mainNavPanel');

        if (btnOpenMobileSidebar) {
            btnOpenMobileSidebar.addEventListener('click', () => setMobileSidebarOpen(true));
        }
        if (btnCloseMobileSidebar) {
            btnCloseMobileSidebar.addEventListener('click', () => setMobileSidebarOpen(false));
        }
        if (btnMobilePullTab && navPanel) {
            btnMobilePullTab.addEventListener('click', () => {
                setMobileSidebarOpen(!navPanel.classList.contains('is-open'));
            });
        }
        if (mobileSidebarBackdrop) {
            mobileSidebarBackdrop.addEventListener('click', () => setMobileSidebarOpen(false));
        }
        if (btnQuickMobileUpload) {
            btnQuickMobileUpload.addEventListener('click', () => {
                setMobileSidebarOpen(false);
                uploadModal.classList.add('active');
            });
        }

        // Automatic Shelf Reflow on Device Rotation / Viewport Resize
        let resizeTimer = null;
        let lastContainerWidth = shelvesContainer ? shelvesContainer.clientWidth : window.innerWidth;
        window.addEventListener('resize', () => {
            const nowMobile = isMobileViewport();
            if (nowMobile !== lastLayoutIsMobile) {
                lastLayoutIsMobile = nowMobile;
                state.placedPlants = loadInitialPlants();
                state.weightedDecor = loadWeightedDecor();
                updatePlantButtonUI();
                renderShelves();
                return;
            }
            if (nowMobile) {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(() => {
                    const curW = shelvesContainer ? shelvesContainer.clientWidth : window.innerWidth;
                    if (Math.abs(curW - lastContainerWidth) >= 8 && state.books.length > 0) {
                        lastContainerWidth = curW;
                        renderShelves();
                    }
                }, 150);
            } else {
                updateBookcaseStageScale();
            }
        });

        // Search-to-Locate (scrolls to book & makes it glow with Cat Guide — never removes books or disturbs decor!)
        let debounceTimer;
        const btnClearSearch = document.getElementById('btnClearSearch');
        const btnPrevMatch = document.getElementById('btnPrevMatch');
        const btnNextMatch = document.getElementById('btnNextMatch');
        const syncClearBtn = () => {
            if (btnClearSearch) btnClearSearch.classList.toggle('hidden', !searchInput.value.trim());
        };
        searchInput.addEventListener('input', (e) => {
            state.searchQuery = e.target.value.trim();
            syncClearBtn();
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => locateBooksOnShelf(state.searchQuery), 180);
        });
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                clearTimeout(debounceTimer);
                state.searchQuery = searchInput.value.trim();
                syncClearBtn();
                locateBooksOnShelf(state.searchQuery);
            }
        });
        if (btnClearSearch) {
            btnClearSearch.addEventListener('click', () => {
                searchInput.value = '';
                state.searchQuery = '';
                syncClearBtn();
                locateBooksOnShelf('');
                searchInput.focus();
            });
        }
        if (btnPrevMatch) btnPrevMatch.addEventListener('click', () => cycleSearchMatch(-1));
        if (btnNextMatch) btnNextMatch.addEventListener('click', () => cycleSearchMatch(1));

        // Reading Lists & Main Bookcase Bar
        shelfNavList.addEventListener('click', (e) => {
            const pill = e.target.closest('.shelf-pill');
            if (!pill) return;
            const action = pill.dataset.listAction || 'all';
            setMobileSidebarOpen(false);
            if (action === 'all') {
                locateBooksOnShelf('');
                if (searchInput) searchInput.value = '';
                syncClearBtn();
                const bc = document.querySelector('.wooden-bookcase');
                if (bc) bc.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
                openReadingListsModal(action);
            }
        });

        // Wire Reading Lists Modal Controls + Header "See all" Continue Reading link
        initReadingListsModal();
        const btnOpenContinueList = document.getElementById('btnOpenContinueList');
        if (btnOpenContinueList) {
            btnOpenContinueList.addEventListener('click', () => {
                setMobileSidebarOpen(false);
                openReadingListsModal('continue');
            });
        }

        // Wood Finish Switcher
        updateWoodThemeButtonUI();
        if (btnWoodTheme) {
            btnWoodTheme.addEventListener('click', () => {
                if (window.SoundFx) window.SoundFx.play('coin');
                const themes = ['oak', 'walnut', 'sage', 'sakura'];
                const nextIdx = (themes.indexOf(state.woodTheme) + 1) % themes.length;
                state.woodTheme = themes[nextIdx];
                localStorage.setItem('cozy_wood_theme', state.woodTheme);
                updateWoodThemeButtonUI();
                const bookcaseEl = document.querySelector('.wooden-bookcase');
                if (bookcaseEl) {
                    bookcaseEl.className = `wooden-bookcase wood-${state.woodTheme}`;
                }
            });
        }

        // Sound FX Toggle button
        const btnToggleSound = document.getElementById('btnToggleSound');
        const soundLabel = document.getElementById('soundLabel');

        function updateSoundButtonUI() {
            if (!soundLabel) return;
            const isOn = window.SoundFx && window.SoundFx.enabled;
            soundLabel.innerText = isOn ? 'Sound: On' : 'Sound: Muted';
            if (btnToggleSound) {
                btnToggleSound.style.opacity = isOn ? '1' : '0.65';
                btnToggleSound.title = isOn ? 'Sound effects are active - click to mute' : 'Sound effects are muted - click to enable';
            }
        }

        if (btnToggleSound) {
            updateSoundButtonUI();
            btnToggleSound.addEventListener('click', () => {
                if (window.SoundFx) {
                    const nowOn = window.SoundFx.toggle();
                    updateSoundButtonUI();
                    if (nowOn) window.SoundFx.play('toggle');
                    showToast(nowOn ? 'Cozy UI sounds turned on' : 'UI sounds muted', 'info');
                }
            });
        }

        // Backup & Restore (.zip)
        const backupModal = document.getElementById('backupModal');
        const btnOpenBackup = document.getElementById('btnOpenBackup');
        const btnCloseBackupModal = document.getElementById('btnCloseBackupModal');
        const btnExportBackup = document.getElementById('btnExportBackup');
        const backupRestoreInput = document.getElementById('backupRestoreInput');
        const backupStatusText = document.getElementById('backupStatusText');
        const BACKUP_LS_KEYS = [
            'cozy_shelf_plants',
            'cozy_shelf_plants_mobile',
            'cozy_weighted_decor',
            'cozy_weighted_decor_mobile',
            'cozy_wood_theme',
            'cozy_cat_pose',
            'cozy_decor_locked',
            'cozy_reading_lists'
        ];

        if (btnOpenBackup && backupModal) {
            btnOpenBackup.addEventListener('click', () => {
                if (window.SoundFx) window.SoundFx.play('click');
                if (backupStatusText) backupStatusText.classList.add('hidden');
                backupModal.classList.add('active');
            });
        }
        if (btnCloseBackupModal && backupModal) {
            btnCloseBackupModal.addEventListener('click', () => {
                if (window.SoundFx) window.SoundFx.play('cancel');
                backupModal.classList.remove('active');
            });
        }
        if (backupModal) {
            backupModal.addEventListener('click', (e) => {
                if (e.target === backupModal) backupModal.classList.remove('active');
            });
        }
        if (btnExportBackup) {
            btnExportBackup.addEventListener('click', async () => {
                if (typeof JSZip === 'undefined') {
                    showToast('ZIP library not ready yet — please try again.', 'error');
                    return;
                }
                try {
                    btnExportBackup.disabled = true;
                    if (backupStatusText) {
                        backupStatusText.textContent = 'Packing books & decor into ZIP...';
                        backupStatusText.classList.remove('hidden');
                    }
                    const zip = new JSZip();
                    const allBooks = await window.storageEngine.getBooks('all');
                    const exportedBooks = [];
                    for (let i = 0; i < allBooks.length; i++) {
                        const b = allBooks[i];
                        const copy = { ...b };
                        delete copy.file_blob;
                        if (b.file_blob && !b.is_shell) {
                            const safeName = (b.file_name || `book_${i}.${b.file_type || 'epub'}`).replace(/[^a-zA-Z0-9._-]/g, '_');
                            const zipPath = `files/${i}_${safeName}`;
                            zip.file(zipPath, b.file_blob, { compression: 'STORE' });
                            copy.zipFilePath = zipPath;
                        }
                        exportedBooks.push(copy);
                    }
                    const lsSnapshot = {};
                    BACKUP_LS_KEYS.forEach(k => {
                        const v = localStorage.getItem(k);
                        if (v !== null) lsSnapshot[k] = v;
                    });
                    zip.file('lumina_backup.json', JSON.stringify({
                        version: 1,
                        exportedAt: new Date().toISOString(),
                        books: exportedBooks,
                        localStorage: lsSnapshot
                    }));
                    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `lumina-bookshelf-backup-${new Date().toISOString().slice(0, 10)}.zip`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 4000);
                    if (window.SoundFx) window.SoundFx.play('confirm');
                    if (backupStatusText) backupStatusText.textContent = `Backup downloaded (${allBooks.length} books + decor)!`;
                    showToast('Full backup (.zip) downloaded!', 'success');
                } catch (err) {
                    console.error('Backup export failed:', err);
                    showToast('Backup failed: ' + err.message, 'error');
                } finally {
                    btnExportBackup.disabled = false;
                }
            });
        }
        if (backupRestoreInput) {
            backupRestoreInput.addEventListener('change', async (e) => {
                const file = e.target.files[0];
                if (!file) return;
                if (typeof JSZip === 'undefined') {
                    showToast('ZIP library not ready yet — please try again.', 'error');
                    return;
                }
                if (!confirm('Restore from this backup?\n\nThis will replace your current shelf with the books, shell books, and decor saved in the ZIP.')) {
                    backupRestoreInput.value = '';
                    return;
                }
                try {
                    if (backupStatusText) {
                        backupStatusText.textContent = 'Restoring books & shelf decor...';
                        backupStatusText.classList.remove('hidden');
                    }
                    const zip = await JSZip.loadAsync(file);
                    const manifestFile = zip.file('lumina_backup.json');
                    if (!manifestFile) throw new Error('Invalid backup ZIP (missing lumina_backup.json)');
                    const data = JSON.parse(await manifestFile.async('string'));

                    // Restore localStorage decor, wood, cat, and custom lists
                    BACKUP_LS_KEYS.forEach(k => localStorage.removeItem(k));
                    if (data.localStorage) {
                        Object.entries(data.localStorage).forEach(([k, v]) => {
                            if (typeof v === 'string') localStorage.setItem(k, v);
                        });
                    }

                    // Clear existing books and restore every book / shell book
                    const existing = await window.storageEngine.getBooks('all');
                    for (const oldB of existing) {
                        await window.storageEngine.deleteBook(oldB.id);
                    }
                    for (const b of (data.books || [])) {
                        const record = { ...b };
                        delete record.id;
                        const zp = record.zipFilePath;
                        delete record.zipFilePath;
                        if (zp && zip.file(zp)) {
                            const ab = await zip.file(zp).async('blob');
                            record.file_blob = ab;
                            record.is_shell = false;
                        } else {
                            record.file_blob = null;
                            record.is_shell = true;
                        }
                        await window.storageEngine.saveLocalBook(record);
                    }

                    if (window.SoundFx) window.SoundFx.play('confirm');
                    showToast('Backup restored! Reloading your shelf...', 'success');
                    setTimeout(() => window.location.reload(), 600);
                } catch (err) {
                    console.error('Backup restore failed:', err);
                    showToast('Restore failed: ' + err.message, 'error');
                    if (backupStatusText) backupStatusText.textContent = 'Restore failed: ' + err.message;
                } finally {
                    backupRestoreInput.value = '';
                }
            });
        }

        // Cozy Houseplants Greenhouse Drawer & Catalog
        if (ENABLE_COZY_PLANTS) {
            initPlantGreenhouseTray();
        }

        // Android Bookshelf-First Top Bar, Slide-Out Drawer & Overflow Menu
        const androidDrawer = document.getElementById('androidDrawer');
        const androidDrawerBackdrop = document.getElementById('androidDrawerBackdrop');
        const btnAndroidMenu = document.getElementById('btnAndroidMenu');
        const btnAndroidListsBtn = document.getElementById('btnAndroidListsBtn');
        const btnAndroidSearch = document.getElementById('btnAndroidSearch');
        const androidSearchStrip = document.getElementById('androidSearchStrip');
        const btnAndroidDecor = document.getElementById('btnAndroidDecor');
        const btnAndroidAdd = document.getElementById('btnAndroidAdd');
        const btnAndroidMore = document.getElementById('btnAndroidMore');
        const androidMoreMenu = document.getElementById('androidMoreMenu');

        const setAndroidDrawerOpen = (open) => {
            if (androidDrawer) androidDrawer.classList.toggle('open', open);
            if (androidDrawerBackdrop) androidDrawerBackdrop.classList.toggle('open', open);
            if (open) renderDrawerContinuePills();
        };

        const renderDrawerContinuePills = () => {
            const box = document.getElementById('drawerContinuePills');
            if (!box) return;
            const recents = (state.books || [])
                .filter(b => b.progress && (b.progress.percentage > 0 || b.progress.lastRead))
                .sort((a, b) => (b.progress.lastRead || 0) - (a.progress.lastRead || 0))
                .slice(0, 3);
            if (recents.length === 0) {
                box.innerHTML = '<span class="text-xs text-[#6b584d] italic">No books started yet</span>';
                return;
            }
            box.innerHTML = recents.map(b => {
                const pct = Math.round(b.progress.percentage || 0);
                return `<a href="reader.html?id=${encodeURIComponent(b.id)}" class="android-drawer-continue-pill">
                    <span class="truncate">${escapeHtml(b.title)}</span>
                    <span class="android-drawer-continue-pct">${pct}%</span>
                </a>`;
            }).join('');
        };

        const syncAndroidMenuLabels = () => {
            const woodNames = { oak: 'Honey Oak', walnut: 'Deep Walnut', sage: 'Sage Forest', sakura: 'Sakura Cherry' };
            const wName = woodNames[state.woodTheme] || 'Honey Oak';
            const mw = document.getElementById('moreWoodVal');
            const dw = document.getElementById('drawerWoodLabel');
            if (mw) mw.textContent = wName;
            if (dw) dw.textContent = 'Wood: ' + wName;
            const soundOn = !window.SoundFx || window.SoundFx.enabled;
            const ms = document.getElementById('moreSoundVal');
            const ds = document.getElementById('drawerSoundLabel');
            if (ms) ms.textContent = soundOn ? 'On' : 'Muted';
            if (ds) ds.textContent = soundOn ? 'Sound: On' : 'Sound: Muted';
            const ml = document.getElementById('moreLockVal');
            const dl = document.getElementById('drawerLockLabel');
            const lockTxt = state.decorLocked ? 'Unlock Decor' : 'Lock Decor';
            if (ml) ml.textContent = lockTxt;
            if (dl) dl.textContent = lockTxt;
        };
        syncAndroidMenuLabels();

        const btnCloseAndroidDrawer = document.getElementById('btnCloseAndroidDrawer');
        if (btnCloseAndroidDrawer) btnCloseAndroidDrawer.addEventListener('click', () => setAndroidDrawerOpen(false));
        const drawerSeeAllContinue = document.getElementById('drawerSeeAllContinue');
        if (drawerSeeAllContinue) drawerSeeAllContinue.addEventListener('click', () => { setAndroidDrawerOpen(false); openReadingListsModal('continue'); });
        const drawerSearchInput = document.getElementById('drawerSearchInput');
        if (drawerSearchInput) {
            drawerSearchInput.addEventListener('input', (e) => {
                const q = e.target.value;
                if (searchInput) searchInput.value = q;
                state.searchQuery = q;
                locateBooksOnShelf(q);
            });
        }

        if (btnAndroidMenu) btnAndroidMenu.addEventListener('click', () => setAndroidDrawerOpen(true));
        if (androidDrawerBackdrop) androidDrawerBackdrop.addEventListener('click', () => setAndroidDrawerOpen(false));
        if (btnAndroidListsBtn) btnAndroidListsBtn.addEventListener('click', () => openReadingListsModal('continue'));
        if (btnAndroidAdd) btnAndroidAdd.addEventListener('click', () => { if (btnOpenUpload) btnOpenUpload.click(); });
        if (btnAndroidDecor) btnAndroidDecor.addEventListener('click', () => { if (btnPlant) btnPlant.click(); });

        if (btnAndroidSearch && androidSearchStrip) {
            btnAndroidSearch.addEventListener('click', () => {
                const opening = androidSearchStrip.classList.contains('hidden');
                androidSearchStrip.classList.toggle('hidden');
                if (opening && searchInput) searchInput.focus();
                else if (!opening) {
                    if (searchInput) searchInput.value = '';
                    state.searchQuery = '';
                    locateBooksOnShelf('');
                }
            });
        }

        if (btnAndroidMore && androidMoreMenu) {
            btnAndroidMore.addEventListener('click', (e) => {
                e.stopPropagation();
                syncAndroidMenuLabels();
                androidMoreMenu.classList.toggle('hidden');
            });
            document.addEventListener('click', (e) => {
                if (!e.target.closest('#androidMoreMenu') && !e.target.closest('#btnAndroidMore')) {
                    androidMoreMenu.classList.add('hidden');
                }
            });
        }

        const wireClick = (id, fn) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('click', () => { fn(); syncAndroidMenuLabels(); });
        };
        wireClick('btnMoreWood', () => { if (btnWoodTheme) btnWoodTheme.click(); if (androidMoreMenu) androidMoreMenu.classList.add('hidden'); });
        wireClick('btnMoreSound', () => { if (btnToggleSound) btnToggleSound.click(); if (androidMoreMenu) androidMoreMenu.classList.add('hidden'); });
        wireClick('btnMoreLockDecor', () => { const b = document.getElementById('btnLockDecor'); if (b) b.click(); if (androidMoreMenu) androidMoreMenu.classList.add('hidden'); });
        wireClick('btnMoreAbout', () => { const b = document.getElementById('btnOpenCredits'); if (b) b.click(); if (androidMoreMenu) androidMoreMenu.classList.add('hidden'); });
        wireClick('btnDrawerWood', () => { if (btnWoodTheme) btnWoodTheme.click(); });
        wireClick('btnDrawerSound', () => { if (btnToggleSound) btnToggleSound.click(); });
        wireClick('btnDrawerLock', () => { const b = document.getElementById('btnLockDecor'); if (b) b.click(); });
        wireClick('btnDrawerAbout', () => { setAndroidDrawerOpen(false); const b = document.getElementById('btnOpenCredits'); if (b) b.click(); });

        document.querySelectorAll('#androidDrawer [data-drawer-act]').forEach(row => {
            row.addEventListener('click', () => {
                const act = row.dataset.drawerAct;
                setAndroidDrawerOpen(false);
                if (act === 'shelf') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (act === 'add') {
                    if (btnOpenUpload) btnOpenUpload.click();
                } else if (act === 'decor') {
                    if (btnPlant) btnPlant.click();
                } else {
                    openReadingListsModal(act);
                }
            });
        });

        // Modals
        btnOpenUpload.addEventListener('click', () => {
            setMobileSidebarOpen(false);
            if (window.SoundFx) window.SoundFx.play('click');
            uploadModal.classList.add('active');
        });
        btnCloseUploadModal.addEventListener('click', () => {
            if (window.SoundFx) window.SoundFx.play('cancel');
            uploadModal.classList.remove('active');
        });
        btnCancelUpload.addEventListener('click', () => {
            if (window.SoundFx) window.SoundFx.play('cancel');
            uploadModal.classList.remove('active');
        });

        // Bulk & Folder Import Listeners
        const btnAddMultipleFiles = document.getElementById('btnAddMultipleFiles');
        const btnAddFolder = document.getElementById('btnAddFolder');
        if (btnAddMultipleFiles && bulkFilesInput) {
            btnAddMultipleFiles.addEventListener('click', () => {
                uploadModal.classList.remove('active');
                resetBulkImportModal();
                if (bulkImportModal) bulkImportModal.classList.add('active');
                bulkFilesInput.click();
            });
        }
        if (btnAddFolder && bulkFolderInput) {
            btnAddFolder.addEventListener('click', () => {
                uploadModal.classList.remove('active');
                resetBulkImportModal();
                if (bulkImportModal) bulkImportModal.classList.add('active');
                bulkFolderInput.click();
            });
        }

        if (btnOpenBulkImport) {
            btnOpenBulkImport.addEventListener('click', () => {
                setMobileSidebarOpen(false);
                resetBulkImportModal();
                bulkImportModal.classList.add('active');
            });
        }
        if (btnCloseBulkModal) {
            btnCloseBulkModal.addEventListener('click', () => {
                bulkImportModal.classList.remove('active');
            });
        }
        if (btnTriggerFolderPick && bulkFolderInput) {
            btnTriggerFolderPick.addEventListener('click', () => {
                bulkFolderInput.click();
            });
        }
        if (btnTriggerMultiFilesPick && bulkFilesInput) {
            btnTriggerMultiFilesPick.addEventListener('click', () => {
                bulkFilesInput.click();
            });
        }
        if (bulkFolderInput) {
            bulkFolderInput.addEventListener('change', (e) => {
                if (e.target.files && e.target.files.length > 0) {
                    processBulkFiles(e.target.files);
                }
            });
        }
        if (bulkFilesInput) {
            bulkFilesInput.addEventListener('change', (e) => {
                if (e.target.files && e.target.files.length > 0) {
                    processBulkFiles(e.target.files);
                }
            });
        }

        // Bulk Drop Zone Drag & Drop
        if (bulkDropZone) {
            ['dragenter', 'dragover'].forEach(name => {
                bulkDropZone.addEventListener(name, (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    bulkDropZone.classList.add('bg-[#f4ebd9]');
                });
            });
            ['dragleave', 'drop'].forEach(name => {
                bulkDropZone.addEventListener(name, (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    bulkDropZone.classList.remove('bg-[#f4ebd9]');
                });
            });
            bulkDropZone.addEventListener('drop', async (e) => {
                e.preventDefault();
                e.stopPropagation();
                bulkDropZone.classList.remove('bg-[#f4ebd9]');
                const files = await getFilesFromDataTransfer(e.dataTransfer);
                if (files && files.length > 0) {
                    processBulkFiles(files);
                }
            });
            bulkDropZone.addEventListener('click', () => {
                if (btnTriggerFolderPick) btnTriggerFolderPick.click();
            });
        }

        // One-Click User Troubleshooting & Cache Reset Safeguard
        const btnResetApp = document.getElementById('btnResetApp');
        if (btnResetApp) {
            btnResetApp.addEventListener('click', async (e) => {
                e.preventDefault();
                if (confirm('Reset local bookshelf data and refresh? This clears local browser storage so your bookshelf initializes fresh.')) {
                    if (window.storageEngine && typeof window.storageEngine.resetAllLocalData === 'function') {
                        await window.storageEngine.resetAllLocalData();
                    } else {
                        localStorage.clear();
                    }
                    window.location.reload();
                }
            });
        }

        // Read Modal Actions
        btnCloseReadModal.addEventListener('click', () => {
            if (window.SoundFx) window.SoundFx.play('cancel');
            readModal.classList.remove('active');
        });
        btnPutBack.addEventListener('click', () => {
            if (window.SoundFx) window.SoundFx.play('cancel');
            readModal.classList.remove('active');
        });
        const isShellBook = (b) => Boolean(b && (b.is_shell || !b.file_blob));
        const reattachFileInput = document.getElementById('reattachFileInput');
        const btnOffloadBook = document.getElementById('btnOffloadBook');

        btnOpenReader.addEventListener('click', () => {
            if (!state.selectedBook) return;
            if (isShellBook(state.selectedBook)) {
                if (window.SoundFx) window.SoundFx.play('click');
                if (reattachFileInput) reattachFileInput.click();
                return;
            }
            if (window.SoundFx) window.SoundFx.play('confirm');
            window.location.href = `reader.html?id=${state.selectedBook.id}`;
        });

        if (reattachFileInput) {
            reattachFileInput.addEventListener('change', async (e) => {
                if (!state.selectedBook || !e.target.files.length) return;
                const file = e.target.files[0];
                const fileExt = file.name.split('.').pop().toLowerCase();
                await window.storageEngine.updateBook(state.selectedBook.id, {
                    file_blob: file,
                    file_name: file.name,
                    file_size: file.size || 0,
                    file_type: fileExt,
                    is_shell: false
                });
                state.selectedBook.file_blob = file;
                state.selectedBook.file_name = file.name;
                state.selectedBook.file_type = fileExt;
                state.selectedBook.is_shell = false;
                reattachFileInput.value = '';
                openBookModal(state.selectedBook, null);
                if (window.SoundFx) window.SoundFx.play('confirm');
                showToast('File re-attached — ready to read!', 'success');
                await fetchBooks();
            });
        }

        if (btnOffloadBook) {
            btnOffloadBook.addEventListener('click', async () => {
                if (!state.selectedBook || isShellBook(state.selectedBook)) return;
                if (confirm(`Offload "${state.selectedBook.title}" file to free device space?\n\nYour book, cover, reading progress, and shelf spot will stay on your shelf.`)) {
                    await window.storageEngine.offloadBookFile(state.selectedBook.id);
                    state.selectedBook.file_blob = null;
                    state.selectedBook.file_size = 0;
                    state.selectedBook.is_shell = true;
                    openBookModal(state.selectedBook, null);
                    if (window.SoundFx) window.SoundFx.play('toggle');
                    showToast('File offloaded — kept as Shell Book on shelf!', 'info');
                    await fetchBooks();
                }
            });
        }

        // 4 Shelf Style switcher buttons inside Read Modal
        document.querySelectorAll('.btn-spine-style').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!state.selectedBook) return;
                const newStyle = btn.dataset.style;

                document.querySelectorAll('.btn-spine-style').forEach(b => {
                    b.className = 'btn-spine-style hand-btn hand-btn-sm bg-white';
                });
                btn.className = 'btn-spine-style hand-btn hand-btn-sm hand-btn-terracotta text-white';

                // When stacking a book (or placing on a stack) from Shelf 2+, keep it on the shelf it's currently on!
                let targetShelfIdx = state.selectedBook.preferred_shelf_idx;
                if ((newStyle === 'stacked' || newStyle === 'top-spine') && typeof targetShelfIdx !== 'number') {
                    const bookEl = document.querySelector(`.doodle-book[data-book-id="${CSS.escape(String(state.selectedBook.id))}"]`);
                    const bayEl = bookEl ? bookEl.closest('.bookcase-bay') : null;
                    const parsedShelf = bayEl ? parseInt(bayEl.dataset.shelfIdx, 10) : NaN;
                    if (!isNaN(parsedShelf) && parsedShelf > 0) {
                        targetShelfIdx = parsedShelf;
                        state.selectedBook.preferred_shelf_idx = targetShelfIdx;
                    }
                }

                state.selectedBook.spine_style = newStyle;
                await window.storageEngine.updateBook(state.selectedBook.id, {
                    spine_style: newStyle,
                    preferred_shelf_idx: typeof state.selectedBook.preferred_shelf_idx === 'number' ? state.selectedBook.preferred_shelf_idx : null
                });
                const shelfSelect = document.getElementById('modalTargetShelfSelect');
                if (shelfSelect) {
                    shelfSelect.value = typeof state.selectedBook.preferred_shelf_idx === 'number'
                        ? String(state.selectedBook.preferred_shelf_idx)
                        : 'auto';
                }
                showToast(`Shelf style: ${newStyle}`, 'success');
                renderShelves();
            });
        });

        // Toggle Favorite Button inside Read Modal
        if (btnToggleFavorite) {
            btnToggleFavorite.addEventListener('click', async () => {
                if (!state.selectedBook) return;
                const isFavNow = !(state.selectedBook.is_favorite === true || state.selectedBook.shelf_id === 2);
                state.selectedBook.is_favorite = isFavNow;
                if (!isFavNow && state.selectedBook.shelf_id === 2) {
                    state.selectedBook.shelf_id = 1;
                }

                updateFavoriteButtonUI(isFavNow);

                await window.storageEngine.updateBook(state.selectedBook.id, {
                    is_favorite: isFavNow,
                    shelf_id: state.selectedBook.shelf_id
                });

                if (window.SoundFx) window.SoundFx.play('toggle');
                showToast(isFavNow ? 'Marked as Favorite' : 'Removed from Favorites', 'success');
                await fetchBooks();
            });
        }

        btnDeleteBook.addEventListener('click', async () => {
            if (!state.selectedBook) return;
            if (confirm(`Remove "${state.selectedBook.title}" from your shelf?`)) {
                if (window.SoundFx) window.SoundFx.play('bonk');
                await window.storageEngine.deleteBook(state.selectedBook.id);
                _reseatStackDecor = true;
                readModal.classList.remove('active');
                showToast('Book removed from shelf', 'info');
                await reloadData();
            }
        });

        // Change Cover Button inside Read Modal
        if (changeCoverFileInput) {
            changeCoverFileInput.addEventListener('change', async (e) => {
                if (!state.selectedBook || !e.target.files.length) return;
                const file = e.target.files[0];
                const reader = new FileReader();
                reader.onload = async (evt) => {
                    const dataUrl = evt.target.result;
                    state.selectedBook.cover_url = dataUrl;
                    modalCover.style.backgroundImage = `url("${dataUrl}")`;
                    modalCover.style.backgroundColor = '#2c221e';
                    if (modalCoverTitleBox) modalCoverTitleBox.classList.add('hidden');

                    let dominantColor = state.selectedBook.spine_color;
                    if (window.EpubExtractor && window.EpubExtractor.sampleDominantColor) {
                        try {
                            dominantColor = await window.EpubExtractor.sampleDominantColor(dataUrl);
                            state.selectedBook.spine_color = dominantColor;
                        } catch (err) {}
                    }

                    await window.storageEngine.updateBook(state.selectedBook.id, {
                        cover_url: dataUrl,
                        spine_color: dominantColor
                    });

                    renderShelves();
                    showToast('Cover updated successfully!', 'success');
                };
                reader.readAsDataURL(file);
            });
        }

        // Drag & Drop Upload Handlers
        dropZone.addEventListener('click', () => bookFileInput.click());
        bookFileInput.addEventListener('change', (e) => {
            if (e.target.files.length) handleFileSelected(e.target.files[0]);
        });

        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('bg-[#f3ebd7]');
        });

        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('bg-[#f3ebd7]');
        });

        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('bg-[#f3ebd7]');
            if (e.dataTransfer.files.length) {
                bookFileInput.files = e.dataTransfer.files;
                handleFileSelected(e.dataTransfer.files[0]);
            }
        });

        // Custom Cover upload in Add Book modal
        if (customCoverInput) {
            customCoverInput.addEventListener('change', (e) => {
                if (!e.target.files.length) return;
                const file = e.target.files[0];
                const reader = new FileReader();
                reader.onload = async (evt) => {
                    const dataUrl = evt.target.result;
                    state.extractedCoverUrl = dataUrl;
                    if (uploadCoverThumb) uploadCoverThumb.style.backgroundImage = `url("${dataUrl}")`;
                    if (uploadCoverPlaceholder) uploadCoverPlaceholder.style.display = 'none';
                    if (useDetectedCoverCheckbox) useDetectedCoverCheckbox.checked = true;
                    if (customCoverStatus) customCoverStatus.innerText = file.name;

                    if (window.EpubExtractor && window.EpubExtractor.sampleDominantColor) {
                        try {
                            state.extractedDominantColor = await window.EpubExtractor.sampleDominantColor(dataUrl);
                        } catch (err) {}
                    }
                    showToast('Custom cover selected!', 'success');
                };
                reader.readAsDataURL(file);
            });
        }

        if (useDetectedCoverCheckbox) {
            useDetectedCoverCheckbox.addEventListener('change', () => {
                if (uploadCoverThumb) {
                    if (useDetectedCoverCheckbox.checked && state.extractedCoverUrl) {
                        uploadCoverThumb.style.backgroundImage = `url("${state.extractedCoverUrl}")`;
                        if (uploadCoverPlaceholder) uploadCoverPlaceholder.style.display = 'none';
                    } else {
                        uploadCoverThumb.style.backgroundImage = 'none';
                        if (uploadCoverPlaceholder) uploadCoverPlaceholder.style.display = 'block';
                    }
                }
            });
        }

        btnRemoveFile.addEventListener('click', () => {
            uploadForm.reset();
            fileBanner.classList.add('hidden');
            dropZone.classList.remove('hidden');
            if (uploadCoverPreviewSection) uploadCoverPreviewSection.classList.add('hidden');
            if (uploadCoverThumb) uploadCoverThumb.style.backgroundImage = 'none';
            if (uploadCoverPlaceholder) uploadCoverPlaceholder.style.display = 'block';
            if (customCoverStatus) customCoverStatus.innerText = '';
            state.extractedCoverUrl = '';
            state.extractedDominantColor = '';
            state.extractedDescription = '';
        });

        uploadForm.addEventListener('submit', handleUploadSubmit);

        // Click outside backdrop to close
        readModal.addEventListener('click', (e) => {
            if (e.target === readModal) readModal.classList.remove('active');
        });
        uploadModal.addEventListener('click', (e) => {
            if (e.target === uploadModal) uploadModal.classList.remove('active');
        });
        if (bulkImportModal) {
            bulkImportModal.addEventListener('click', (e) => {
                if (e.target === bulkImportModal) {
                    if (bulkImportProgress && !bulkImportProgress.classList.contains('hidden')) return;
                    bulkImportModal.classList.remove('active');
                }
            });
        }

        // Android Hardware / Gesture Back Button support via Capacitor App plugin
        try {
            const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
            if (capApp && typeof capApp.addListener === 'function') {
                capApp.addListener('backButton', () => {
                    if (readModal && readModal.classList.contains('active')) {
                        readModal.classList.remove('active');
                        return;
                    }
                    if (uploadModal && uploadModal.classList.contains('active')) {
                        uploadModal.classList.remove('active');
                        return;
                    }
                    if (bulkImportModal && bulkImportModal.classList.contains('active')) {
                        if (!(bulkImportProgress && !bulkImportProgress.classList.contains('hidden'))) {
                            bulkImportModal.classList.remove('active');
                        }
                        return;
                    }
                    if (creditsModal && creditsModal.classList.contains('active')) {
                        creditsModal.classList.remove('active');
                        return;
                    }
                    if (cloudModal && cloudModal.classList.contains('active')) {
                        cloudModal.classList.remove('active');
                        return;
                    }
                    const trayDrawer = document.getElementById('plantTrayDrawer');
                    if (trayDrawer && !trayDrawer.classList.contains('hidden')) {
                        trayDrawer.classList.add('hidden');
                        return;
                    }
                    const navPanel = document.getElementById('mainNavPanel');
                    if (navPanel && navPanel.classList.contains('is-open')) {
                        setMobileSidebarOpen(false);
                        return;
                    }
                    capApp.exitApp();
                });
            }
        } catch (e) {}

        // Artist & Creator Credits Modal Handlers
        const btnOpenCredits = document.getElementById('btnOpenCredits');
        const creditsModal = document.getElementById('creditsModal');
        const btnCloseCreditsModal = document.getElementById('btnCloseCreditsModal');
        const btnCreditsOk = document.getElementById('btnCreditsOk');

        function openCredits() {
            if (creditsModal) {
                if (window.SoundFx) window.SoundFx.play('pop');
                creditsModal.classList.add('active');
            }
        }

        function closeCredits() {
            if (creditsModal) {
                if (window.SoundFx) window.SoundFx.play('cancel');
                creditsModal.classList.remove('active');
            }
        }

        if (btnOpenCredits) {
            btnOpenCredits.addEventListener('click', (e) => {
                e.preventDefault();
                openCredits();
            });
        }

        if (btnCloseCreditsModal) {
            btnCloseCreditsModal.addEventListener('click', closeCredits);
        }

        if (btnCreditsOk) {
            btnCreditsOk.addEventListener('click', closeCredits);
        }

        if (creditsModal) {
            creditsModal.addEventListener('click', (e) => {
                if (e.target === creditsModal) {
                    closeCredits();
                }
            });
        }
    }

    async function handleFileSelected(file) {
        fileNameLabel.innerText = file.name;
        dropZone.classList.add('hidden');
        fileBanner.classList.remove('hidden');

        // Extract using client-side ePub parser
        const extracted = await window.EpubExtractor.extract(file);
        bookTitleInput.value = cleanTitle(extracted.title);
        bookAuthorInput.value = extracted.author || 'Unknown Author';
        state.extractedCoverUrl = extracted.cover_url || '';
        state.extractedDominantColor = extracted.dominant_color || '#e07a5f';
        state.extractedDescription = extracted.description || '';

        if (uploadCoverPreviewSection) {
            uploadCoverPreviewSection.classList.remove('hidden');
            if (state.extractedCoverUrl) {
                uploadCoverThumb.style.backgroundImage = `url("${state.extractedCoverUrl}")`;
                if (uploadCoverPlaceholder) uploadCoverPlaceholder.style.display = 'none';
                if (useDetectedCoverCheckbox) useDetectedCoverCheckbox.checked = true;
                if (customCoverStatus) customCoverStatus.innerText = 'Official cover detected';
            } else {
                uploadCoverThumb.style.backgroundImage = 'none';
                if (uploadCoverPlaceholder) uploadCoverPlaceholder.style.display = 'block';
                if (useDetectedCoverCheckbox) useDetectedCoverCheckbox.checked = false;
                if (customCoverStatus) customCoverStatus.innerText = 'No cover found in file';
            }
        }

        if (extracted.cover_url) {
            showToast('Extracted book cover & details!', 'success');
        }
    }

    function isDuplicateBook(existingBooks, title, author, fileName) {
        const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
        const t = norm(title);
        const a = norm(author);
        const fn = norm(fileName);
        return existingBooks.some(b => {
            const bt = norm(b.title);
            const ba = norm(b.author);
            const bfn = norm(b.file_name);
            if (fn && bfn && fn === bfn) return true;
            return t && bt === t && (!a || a === 'unknown author' || !ba || ba === 'unknown author' || ba === a);
        });
    }

    async function handleUploadSubmit(e) {
        e.preventDefault();
        const file = bookFileInput.files[0];
        const shellCheckbox = document.getElementById('shellBookCheckbox');
        const typedTitle = bookTitleInput.value.trim();
        const isShell = Boolean((shellCheckbox && shellCheckbox.checked) || (!file && typedTitle));
        if (!file && !isShell) {
            showToast('Pick a book file or enter a title for a Shell Book!', 'error');
            return;
        }
        if (isShell && !file && !typedTitle) {
            showToast('Please enter a Title for the Shell Book!', 'error');
            return;
        }

        const title = cleanTitle(typedTitle || (file ? file.name : 'Untitled Book'));
        const author = bookAuthorInput.value.trim() || 'Unknown Author';
        const existingBooks = await window.storageEngine.getBooks('all');
        if (isDuplicateBook(existingBooks, title, author, file ? file.name : '')) {
            const keepBoth = confirm(`"${title}" is already on your shelf.\n\nPress OK to add another copy, or Cancel to skip.`);
            if (!keepBoth) {
                showToast(`Skipped duplicate "${title}"`, 'info');
                return;
            }
        }
        const shelf_id = 1; // Always placed on Currently Reading; users can toggle Favorite in the book pop-up
        const spine_style = uploadStyleSelect.value || 'spine';
        const cover_url = (useDetectedCoverCheckbox && useDetectedCoverCheckbox.checked) ? state.extractedCoverUrl : '';
        const spine_color = state.extractedDominantColor || '#e07a5f';

        try {
            await window.storageEngine.saveBook({
                file: isShell ? null : file,
                is_shell: isShell,
                title,
                author,
                shelf_id,
                cover_url,
                spine_color,
                spine_style
            });

            uploadModal.classList.remove('active');
            uploadForm.reset();
            fileBanner.classList.add('hidden');
            dropZone.classList.remove('hidden');
            if (uploadCoverPreviewSection) uploadCoverPreviewSection.classList.add('hidden');
            if (uploadCoverThumb) uploadCoverThumb.style.backgroundImage = 'none';
            if (uploadCoverPlaceholder) uploadCoverPlaceholder.style.display = 'block';
            if (customCoverStatus) customCoverStatus.innerText = '';
            state.extractedCoverUrl = '';
            state.extractedDominantColor = '';
            state.extractedDescription = '';

            if (window.SoundFx) window.SoundFx.play('confirm');
            showToast(`"${title}" slipped onto the shelf!`, 'success');
            await reloadData();
        } catch (err) {
            showToast('Failed to save book: ' + err.message, 'error');
        }
    }

    function resetBulkImportModal() {
        if (bulkImportChooser) bulkImportChooser.classList.remove('hidden');
        if (bulkImportProgress) bulkImportProgress.classList.add('hidden');
        if (bulkProgressBar) bulkProgressBar.style.width = '0%';
        if (bulkProgressCount) bulkProgressCount.textContent = '0 of 0 books processed';
        if (bulkProgressSub) bulkProgressSub.textContent = 'Reading metadata...';
        if (bulkFolderInput) bulkFolderInput.value = '';
        if (bulkFilesInput) bulkFilesInput.value = '';
    }

    async function getFilesFromDataTransfer(dataTransfer) {
        const result = [];
        if (!dataTransfer) return result;

        if (dataTransfer.items && dataTransfer.items.length > 0) {
            const queue = [];
            for (let i = 0; i < dataTransfer.items.length; i++) {
                const item = dataTransfer.items[i];
                if (item.webkitGetAsEntry) {
                    const entry = item.webkitGetAsEntry();
                    if (entry) queue.push(entry);
                }
            }
            if (queue.length > 0) {
                async function readEntry(entry) {
                    if (entry.isFile) {
                        return new Promise((resolve) => {
                            entry.file(f => { result.push(f); resolve(); }, () => resolve());
                        });
                    } else if (entry.isDirectory) {
                        const reader = entry.createReader();
                        const readAllBatch = async () => {
                            return new Promise((resolve) => {
                                reader.readEntries(async (entries) => {
                                    if (!entries || entries.length === 0) {
                                        resolve();
                                    } else {
                                        for (const child of entries) {
                                            await readEntry(child);
                                        }
                                        await readAllBatch();
                                        resolve();
                                    }
                                }, () => resolve());
                            });
                        };
                        await readAllBatch();
                    }
                }
                for (const entry of queue) {
                    await readEntry(entry);
                }
                return result;
            }
        }

        if (dataTransfer.files && dataTransfer.files.length > 0) {
            for (let i = 0; i < dataTransfer.files.length; i++) {
                result.push(dataTransfer.files[i]);
            }
        }
        return result;
    }

    async function processBulkFiles(rawFileList) {
        const bookFiles = Array.from(rawFileList).filter(f => {
            const name = (f.name || '').toLowerCase();
            return (name.endsWith('.epub') || name.endsWith('.pdf') || name.endsWith('.mobi') || name.endsWith('.azw') || name.endsWith('.azw3') || name.endsWith('.prc')) && !name.startsWith('._') && !name.startsWith('.');
        });

        if (bookFiles.length === 0) {
            showToast('No .epub, .pdf, or .mobi books found in the selection.', 'error');
            resetBulkImportModal();
            return;
        }

        if (bulkImportChooser) bulkImportChooser.classList.add('hidden');
        if (bulkImportProgress) bulkImportProgress.classList.remove('hidden');

        let successCount = 0;
        let skippedCount = 0;
        const existingBooks = await window.storageEngine.getBooks('all');
        const total = bookFiles.length;

        for (let i = 0; i < total; i++) {
            const file = bookFiles[i];
            const percent = Math.round(((i) / total) * 100);
            if (bulkProgressBar) bulkProgressBar.style.width = `${percent}%`;
            if (bulkProgressCount) bulkProgressCount.textContent = `${i + 1} of ${total} books processed`;
            if (bulkProgressSub) bulkProgressSub.textContent = `Extracting: ${file.name}`;

            try {
                let extracted = null;
                try {
                    extracted = await window.EpubExtractor.extract(file);
                } catch (extErr) {
                    console.warn('Metadata extractor fallback for', file.name, extErr);
                }

                const title = cleanTitle((extracted && extracted.title) ? extracted.title : file.name);
                const author = (extracted && extracted.author) ? cleanAuthor(extracted.author) : 'Unknown Author';
                if (isDuplicateBook(existingBooks, title, author, file.name)) {
                    skippedCount++;
                    continue;
                }
                const cover_url = (extracted && extracted.cover_url) ? extracted.cover_url : '';
                const spine_color = (extracted && extracted.dominant_color) ? extracted.dominant_color : '#81b29a';

                await window.storageEngine.saveBook({
                    file,
                    title,
                    author,
                    shelf_id: 1,
                    cover_url,
                    spine_color,
                    spine_style: 'spine'
                });
                existingBooks.push({ title, author, file_name: file.name });
                successCount++;
            } catch (err) {
                console.error('Error importing book:', file.name, err);
            }
        }

        if (bulkProgressBar) bulkProgressBar.style.width = '100%';
        if (bulkProgressCount) bulkProgressCount.textContent = skippedCount > 0
            ? `Finished! ${successCount} added, ${skippedCount} duplicate${skippedCount === 1 ? '' : 's'} skipped`
            : `Finished! ${successCount} of ${total} books added`;
        if (bulkProgressSub) bulkProgressSub.textContent = 'Updating your bookshelf...';

        await new Promise(r => setTimeout(r, 450));

        if (bulkImportModal) bulkImportModal.classList.remove('active');
        resetBulkImportModal();

        if (window.SoundFx) window.SoundFx.play('confirm');
        showToast(skippedCount > 0
            ? `Imported ${successCount} new book${successCount === 1 ? '' : 's'}, skipped ${skippedCount} duplicate${skippedCount === 1 ? '' : 's'}.`
            : `Successfully imported ${successCount} books!`, 'success');
        await reloadData();
    }

    // --- Data Rendering ---

    async function fetchShelves() {
        state.shelves = await window.storageEngine.getShelves();

        uploadShelfSelect.innerHTML = '';
        state.shelves.forEach(s => {
            const opt = new Option(s.name, s.id);
            uploadShelfSelect.add(opt);
        });

        const pills = shelfNavList.querySelectorAll('.shelf-pill[data-shelf-id]:not([data-shelf-id="all"])');
        pills.forEach(p => p.remove());
    }

    // --- Custom Reading Lists (localStorage playlists) & Reading Lists Mini-Shelf Modal ---
    function loadCustomReadingLists() {
        try {
            const raw = localStorage.getItem('cozy_reading_lists');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {}
        return [];
    }

    function saveCustomReadingLists(lists) {
        try {
            localStorage.setItem('cozy_reading_lists', JSON.stringify(lists));
        } catch (e) {}
    }

    let activeReadingListTab = 'continue';
    let activeCustomListId = null;

    function openReadingListsModal(tab = 'continue') {
        activeReadingListTab = tab || 'continue';
        const modal = document.getElementById('readingListsModal');
        if (!modal) return;
        document.querySelectorAll('#readingListsTabs [data-rl-tab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.rlTab === activeReadingListTab);
        });
        renderReadingListsModalBody();
        if (window.SoundFx) window.SoundFx.play('pop');
        modal.classList.add('active');
    }

    function renderReadingListsModalBody() {
        const body = document.getElementById('readingListsBody');
        const customBar = document.getElementById('customListsBar');
        const customPills = document.getElementById('customListPills');
        if (!body) return;

        const allBooks = state.books || [];
        const lists = loadCustomReadingLists();
        if (customBar) customBar.classList.toggle('hidden', activeReadingListTab !== 'custom');

        let filtered = [];
        let emptyMsg = 'No books in this list yet.';
        let activeCustomList = null;

        if (activeReadingListTab === 'continue') {
            filtered = allBooks
                .filter(b => (b.reading_progress || 0) > 0 && (b.reading_progress || 0) < 100 || b.last_opened_at)
                .sort((a, b) => new Date(b.last_opened_at || 0) - new Date(a.last_opened_at || 0));
            emptyMsg = 'No books in progress yet — open any book on your shelf to start reading!';
        } else if (activeReadingListTab === 'favorites') {
            filtered = allBooks.filter(b => b.is_favorite === true || b.shelf_id === 2);
            emptyMsg = 'No favorite books yet — click any book on your shelf and tap Favorite!';
        } else if (activeReadingListTab === 'want') {
            filtered = allBooks.filter(b => b.want_to_read === true);
            emptyMsg = 'No books in Want to Read yet — click any book and tap "Want to Read"!';
        } else if (activeReadingListTab === 'custom') {
            if (lists.length > 0 && (!activeCustomListId || !lists.some(l => l.id === activeCustomListId))) {
                activeCustomListId = lists[0].id;
            }
            if (customPills) {
                customPills.innerHTML = '';
                lists.forEach(l => {
                    const pill = document.createElement('div');
                    pill.className = `inline-flex items-center gap-1 rounded-full border-2 border-[#2c221e] px-2.5 py-0.5 text-xs font-bold cursor-pointer ${l.id === activeCustomListId ? 'bg-[#f2cc8f]' : 'bg-white'}`;
                    const labelSpan = document.createElement('span');
                    labelSpan.textContent = `${l.name} (${(l.bookIds || []).length})`;
                    labelSpan.addEventListener('click', () => {
                        activeCustomListId = l.id;
                        renderReadingListsModalBody();
                    });
                    const delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.textContent = '×';
                    delBtn.className = 'ml-1 text-[#7d695c] hover:text-[#c94a38]';
                    delBtn.title = 'Delete list';
                    delBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const next = loadCustomReadingLists().filter(x => x.id !== l.id);
                        saveCustomReadingLists(next);
                        if (activeCustomListId === l.id) activeCustomListId = next[0] ? next[0].id : null;
                        renderReadingListsModalBody();
                    });
                    pill.appendChild(labelSpan);
                    pill.appendChild(delBtn);
                    customPills.appendChild(pill);
                });
            }
            activeCustomList = lists.find(l => l.id === activeCustomListId) || null;
            if (activeCustomList) {
                const idSet = new Set((activeCustomList.bookIds || []).map(String));
                filtered = allBooks.filter(b => idSet.has(String(b.id)));
                emptyMsg = `No books in "${activeCustomList.name}" yet — open any book on your shelf to add it to this playlist!`;
            } else {
                emptyMsg = 'Create a custom reading list above (e.g. "Rainy Day Reads", "2026 TBR")!';
            }
        }

        body.innerHTML = '';
        if (filtered.length === 0) {
            body.innerHTML = `<div class="text-center py-8 px-4 bg-[#fdfaf3] border-2 border-dashed border-[#d8c7b5] rounded-xl text-sm font-bold text-[#7d695c]">${escapeHtml(emptyMsg)}</div>`;
            return;
        }

        // Render books in cozy mini wooden shelves (up to 5 books per mini shelf plank)
        const perShelf = 5;
        for (let i = 0; i < filtered.length; i += perShelf) {
            const chunk = filtered.slice(i, i + perShelf);
            const shelfWrap = document.createElement('div');
            shelfWrap.className = 'mini-shelf-wrap';
            const row = document.createElement('div');
            row.className = 'mini-shelf-row';

            chunk.forEach((b, idx) => {
                const palette = getBookStyle(i + idx, b);
                const card = document.createElement('div');
                card.className = 'mini-shelf-book';
                const pct = Math.round(b.reading_progress || 0);
                const coverStyle = b.cover_url
                    ? `background-image: url('${b.cover_url}'); background-color: #2c221e;`
                    : `background-color: ${palette.bg}; color: ${palette.text};`;

                card.innerHTML = `
                    <div class="mini-shelf-cover" style="${coverStyle}">
                        ${b.cover_url ? '' : `<span class="font-lora text-[9px] font-bold leading-tight line-clamp-4 bg-[#fffdf7]/90 text-[#2c221e] p-1 rounded border border-[#2c221e]">${escapeHtml(cleanTitle(b.title))}</span>`}
                        ${pct > 0 ? `<span class="self-end text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/70 text-white">${pct}%</span>` : ''}
                    </div>
                    <span class="text-[11px] font-bold text-[#fffdf7] text-center truncate w-full mt-1" title="${escapeHtml(cleanTitle(b.title))}">${escapeHtml(cleanTitle(b.title))}</span>
                    <div class="flex items-center gap-1 mt-0.5">
                        <button type="button" class="btn-mini-locate text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#faedcd] text-[#2c221e] border border-[#2c221e]" title="Find on main bookcase">Find</button>
                        ${activeCustomList ? `<button type="button" class="btn-mini-remove text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#fffdf7] text-[#c94a38] border border-[#2c221e]" title="Remove from this list">×</button>` : ''}
                    </div>
                `;
                card.querySelector('.mini-shelf-cover').addEventListener('click', () => {
                    document.getElementById('readingListsModal').classList.remove('active');
                    openBookModal(b, palette);
                });
                card.querySelector('.btn-mini-locate').addEventListener('click', (e) => {
                    e.stopPropagation();
                    document.getElementById('readingListsModal').classList.remove('active');
                    locateSpecificBookOnShelf(b);
                });
                const remBtn = card.querySelector('.btn-mini-remove');
                if (remBtn && activeCustomList) {
                    remBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const nextLists = loadCustomReadingLists().map(l => {
                            if (l.id === activeCustomList.id) {
                                l.bookIds = (l.bookIds || []).filter(id => String(id) !== String(b.id));
                            }
                            return l;
                        });
                        saveCustomReadingLists(nextLists);
                        renderReadingListsModalBody();
                    });
                }
                row.appendChild(card);
            });

            const plank = document.createElement('div');
            plank.className = 'mini-shelf-plank';
            shelfWrap.appendChild(row);
            shelfWrap.appendChild(plank);
            body.appendChild(shelfWrap);
        }
    }

    function initReadingListsModal() {
        const modal = document.getElementById('readingListsModal');
        const btnClose = document.getElementById('btnCloseReadingLists');
        const tabs = document.getElementById('readingListsTabs');
        const btnCreate = document.getElementById('btnCreateCustomList');
        const inputNew = document.getElementById('newCustomListInput');

        if (btnClose && modal) {
            btnClose.addEventListener('click', () => modal.classList.remove('active'));
            modal.addEventListener('click', (e) => {
                if (e.target === modal) modal.classList.remove('active');
            });
        }
        if (tabs) {
            tabs.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-rl-tab]');
                if (!btn) return;
                activeReadingListTab = btn.dataset.rlTab;
                tabs.querySelectorAll('[data-rl-tab]').forEach(b => b.classList.toggle('active', b === btn));
                renderReadingListsModalBody();
            });
        }
        const createList = () => {
            const name = inputNew ? inputNew.value.trim() : '';
            if (!name) return;
            const lists = loadCustomReadingLists();
            const id = 'list-' + Date.now();
            lists.push({ id, name, bookIds: [] });
            saveCustomReadingLists(lists);
            activeCustomListId = id;
            if (inputNew) inputNew.value = '';
            renderReadingListsModalBody();
            showToast(`Created reading list "${name}"!`, 'success');
        };
        if (btnCreate) btnCreate.addEventListener('click', createList);
        if (inputNew) {
            inputNew.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    createList();
                }
            });
        }
    }

    // --- Search-to-Locate: Scroll to Book + Golden Glow + Cat Guide Sprite ---
    let searchMatchElements = [];
    let searchMatchIndex = 0;

    function clearSearchSpotlight() {
        document.querySelectorAll('.doodle-book.is-search-match, .doodle-book.is-search-active-match').forEach(el => {
            el.classList.remove('is-search-match', 'is-search-active-match');
        });
        const oldGuide = document.getElementById('catSearchGuide');
        if (oldGuide) oldGuide.remove();
        const nav = document.getElementById('searchMatchNav');
        if (nav) nav.classList.add('hidden');
        searchMatchElements = [];
        searchMatchIndex = 0;
    }

    function focusSearchMatch(idx) {
        if (!searchMatchElements.length) return;
        searchMatchIndex = (idx + searchMatchElements.length) % searchMatchElements.length;
        searchMatchElements.forEach((el, i) => el.classList.toggle('is-search-active-match', i === searchMatchIndex));
        const targetEl = searchMatchElements[searchMatchIndex];
        const countEl = document.getElementById('searchMatchCount');
        if (countEl) countEl.textContent = `${searchMatchIndex + 1}/${searchMatchElements.length}`;

        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => positionCatGuideOverBook(targetEl), 320);
    }

    function positionCatGuideOverBook(bookEl) {
        if (!bookEl || !document.body.contains(bookEl)) return;
        let guide = document.getElementById('catSearchGuide');
        if (!guide) {
            guide = document.createElement('div');
            guide.id = 'catSearchGuide';
            guide.className = 'cat-search-guide';
            guide.innerHTML = `
                <div class="cat-search-bubble">Meow! Here it is ~</div>
                <img src="assets/images/decorations/bella_preview.png" alt="Cat guide" class="cat-search-sprite">
            `;
            document.body.appendChild(guide);
        }
        const rect = bookEl.getBoundingClientRect();
        const x = Math.max(48, Math.min(window.innerWidth - 48, rect.left + rect.width / 2));
        const y = Math.max(64, rect.top - 4);
        guide.style.left = `${Math.round(x)}px`;
        guide.style.top = `${Math.round(y)}px`;
    }

    window.addEventListener('scroll', () => {
        if (searchMatchElements.length && document.getElementById('catSearchGuide')) {
            positionCatGuideOverBook(searchMatchElements[searchMatchIndex]);
        }
    }, { passive: true });

    function cycleSearchMatch(delta) {
        if (!searchMatchElements.length) return;
        focusSearchMatch(searchMatchIndex + delta);
    }

    function locateSpecificBookOnShelf(book) {
        if (!book) return;
        clearSearchSpotlight();
        const el = document.querySelector(`.doodle-book[data-book-id="${CSS.escape(String(book.id))}"]`);
        if (!el) return;
        el.classList.add('is-search-match');
        searchMatchElements = [el];
        focusSearchMatch(0);
    }

    function locateBooksOnShelf(query) {
        clearSearchSpotlight();
        const q = String(query || '').trim().toLowerCase();
        if (!q) return;

        const matchingIds = new Set(
            (state.books || [])
                .filter(b => {
                    const t = cleanTitle(b.title).toLowerCase();
                    const a = cleanAuthor(b.author).toLowerCase();
                    return t.includes(q) || a.includes(q);
                })
                .map(b => String(b.id))
        );

        const matchedEls = [];
        document.querySelectorAll('.doodle-book[data-book-id]').forEach(el => {
            if (matchingIds.has(el.dataset.bookId)) {
                el.classList.add('is-search-match');
                matchedEls.push(el);
            }
        });

        if (matchedEls.length === 0) {
            showToast(`No books found matching "${query}"`, 'info');
            return;
        }

        searchMatchElements = matchedEls;
        const nav = document.getElementById('searchMatchNav');
        if (nav) {
            nav.classList.toggle('hidden', matchedEls.length <= 1);
            nav.classList.toggle('flex', matchedEls.length > 1);
        }
        focusSearchMatch(0);
    }

    function renderHeaderContinueStrip() {
        const strip = document.getElementById('headerContinueStrip');
        const chipsEl = document.getElementById('headerContinueChips');
        if (!strip || !chipsEl) return;

        const inProgress = (state.books || [])
            .filter(b => ((b.reading_progress || 0) > 0 && (b.reading_progress || 0) < 100) || b.last_opened_at)
            .sort((a, b) => new Date(b.last_opened_at || 0) - new Date(a.last_opened_at || 0))
            .slice(0, 3);

        if (inProgress.length === 0) {
            strip.classList.add('hidden');
            return;
        }

        chipsEl.innerHTML = '';
        inProgress.forEach(b => {
            const pct = Math.max(0, Math.min(100, Math.round(b.reading_progress || 0)));
            const chip = document.createElement('a');
            chip.href = `reader.html?id=${encodeURIComponent(b.id)}`;
            chip.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 border-[#2c221e] bg-[#fdfaf3] hover:bg-[#faedcd] text-xs font-bold text-[#2c221e] shadow-[2px_2px_0px_#2c221e] transition-colors max-w-[210px] no-underline';
            chip.innerHTML = `
                <span class="truncate">${escapeHtml(cleanTitle(b.title))}</span>
                <span class="text-[10px] px-1.5 py-0.2 rounded-full bg-[#e2f0cb] border border-[#2c221e] text-[#2d4222] flex-shrink-0">${pct}%</span>
            `;
            chipsEl.appendChild(chip);
        });
        strip.classList.remove('hidden');
    }

    async function fetchBooks() {
        // Always keep the full library on the main wooden bookcase so decor & books never vanish
        const allBooks = await window.storageEngine.getBooks('all');
        state.books = allBooks;
        totalBooksCount.innerText = allBooks.length;
        const hasAnyDecor = (state.placedPlants && state.placedPlants.length > 0) || (state.weightedDecor && state.weightedDecor.length > 0);

        if (allBooks.length === 0 && !hasAnyDecor) {
            shelvesContainer.innerHTML = '';
            emptyState.classList.remove('hidden');
            const cr = document.getElementById('continueReadingBar');
            if (cr) cr.classList.add('hidden');
            const hs = document.getElementById('headerContinueStrip');
            if (hs) hs.classList.add('hidden');
            return;
        }
        emptyState.classList.add('hidden');

        renderHeaderContinueStrip();
        renderContinueReadingBanner();
        renderShelves();
        if (state.searchQuery) {
            locateBooksOnShelf(state.searchQuery);
        }
        backfillMissingCovers();
    }

    function renderContinueReadingBanner() {
        const bar = document.getElementById('continueReadingBar');
        if (!bar) return;
        if (sessionStorage.getItem('cozy_hide_continue') === '1') {
            bar.classList.add('hidden');
            return;
        }

        const withOpened = state.books
            .filter(b => b.last_opened_at)
            .sort((a, b) => new Date(b.last_opened_at) - new Date(a.last_opened_at));
        const inProgress = state.books
            .filter(b => (b.reading_progress || 0) > 0 && (b.reading_progress || 0) < 100)
            .sort((a, b) => (b.reading_progress || 0) - (a.reading_progress || 0));

        const target = withOpened[0] || inProgress[0];
        const fab = document.getElementById('continueReadingFab');
        const fabPct = document.getElementById('continueFabPct');
        if (!target) {
            bar.classList.add('hidden');
            if (fab) fab.classList.add('hidden');
            return;
        }
        const fabVal = Math.max(0, Math.min(100, Math.round(target.reading_progress || 0)));
        if (fab) {
            fab.href = `reader.html?id=${encodeURIComponent(target.id)}`;
            fab.title = `Resume: ${cleanTitle(target.title)} (${fabVal}%)`;
            fab.classList.remove('hidden');
            if (fabPct) {
                fabPct.textContent = `${fabVal}%`;
                fabPct.classList.toggle('hidden', fabVal <= 0);
            }
        }

        const thumb = document.getElementById('continueCoverThumb');
        const titleEl = document.getElementById('continueBookTitle');
        const fillEl = document.getElementById('continueProgFill');
        const labelEl = document.getElementById('continueProgLabel');
        const linkEl = document.getElementById('continueResumeLink');
        const dismissBtn = document.getElementById('btnDismissContinue');

        if (titleEl) titleEl.innerText = target.title || 'Untitled';
        const pct = Math.max(0, Math.min(100, Math.round(target.reading_progress || 0)));
        const isCompleted = pct >= 100;
        const statusEl = document.getElementById('continueStatusLabel');
        if (statusEl) statusEl.innerText = isCompleted ? 'Finished Reading' : 'Continue Reading';
        if (fillEl) fillEl.style.width = `${pct}%`;
        if (labelEl) labelEl.innerText = `${pct}%`;
        if (linkEl) {
            linkEl.href = `reader.html?id=${encodeURIComponent(target.id)}`;
            linkEl.innerHTML = `<span>${isCompleted ? 'Read Again' : 'Resume'}</span>`;
        }

        if (thumb) {
            if (target.cover_url) {
                thumb.innerHTML = `<img src="${target.cover_url}" alt="" class="w-full h-full object-cover">`;
            } else {
                thumb.style.backgroundColor = target.spine_color || '#81b29a';
                thumb.innerHTML = `<span class="text-[#fffdf7] text-xs font-bold">${(target.title || 'B').charAt(0).toUpperCase()}</span>`;
            }
        }

        if (dismissBtn && !dismissBtn.dataset.wired) {
            dismissBtn.dataset.wired = '1';
            dismissBtn.addEventListener('click', () => {
                sessionStorage.setItem('cozy_hide_continue', '1');
                bar.classList.add('hidden');
                if (window.SoundFx) window.SoundFx.play('cancel');
            });
        }

        bar.classList.remove('hidden');
    }

    // Auto-backfill missing covers for existing books on the shelf
    async function backfillMissingCovers() {
        for (const book of state.books) {
            const needsCover = !book.cover_url || (book.cover_url.startsWith('data:') && book.cover_url.length < 5000);
            if (needsCover) {
                try {
                    let newCover = '';
                    if (book.file_blob && window.EpubExtractor) {
                        newCover = await window.EpubExtractor.extractCoverOnly(book.file_blob);
                    }
                    if (!newCover && window.EpubExtractor) {
                        newCover = await window.EpubExtractor.fetchCoverFromOnline(book.title, book.author);
                    }
                    if (newCover) {
                        book.cover_url = newCover;
                        if (!book.spine_color || book.spine_color === '#81b29a' || book.spine_color === '#e07a5f') {
                            book.spine_color = await window.EpubExtractor.sampleDominantColor(newCover);
                        }
                        await window.storageEngine.updateBook(book.id, { 
                            cover_url: newCover,
                            spine_color: book.spine_color
                        });
                        renderShelves();
                    }
                } catch (e) {
                    console.warn('Cover backfill error:', e);
                }
            }
        }
    }

    function updateWoodThemeButtonUI() {
        if (!woodThemeLabel) return;
        const labels = {
            oak: 'Wood: Honey Oak',
            walnut: 'Wood: Deep Walnut',
            sage: 'Wood: Sage Pine',
            sakura: 'Wood: Sakura Birch'
        };
        woodThemeLabel.innerText = labels[state.woodTheme] || 'Wood: Honey Oak';
    }

    // Returns proportional layout metrics for Phone (<640px), Tablet (640-1023px), and Desktop (>=1024px)
    function getBookcaseScale(el) {
        const bc = el || document.querySelector('.wooden-bookcase');
        if (!bc || !bc.offsetWidth) return 1;
        const r = bc.getBoundingClientRect();
        return r.width > 0 ? (r.width / bc.offsetWidth) : 1;
    }

    function updateBookcaseStageScale() {
        const vp = document.querySelector('.bookcase-stage-viewport');
        const stage = document.querySelector('.bookcase-stage');
        if (!vp || !stage) return;
        if (isMobileViewport()) {
            stage.style.width = '100%';
            stage.style.transform = 'none';
            stage.style.marginLeft = '0px';
            vp.style.height = 'auto';
            return;
        }
        stage.style.width = `${STAGE_WIDTH}px`;
        const availW = vp.clientWidth || window.innerWidth || STAGE_WIDTH;
        const scale = Math.min(1, availW / STAGE_WIDTH);
        stage.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
        stage.style.marginLeft = availW > STAGE_WIDTH ? `${Math.round((availW - STAGE_WIDTH) / 2)}px` : '0px';
        vp.style.height = `${Math.ceil(stage.offsetHeight * scale)}px`;
    }

    function getViewportShelfMetrics() {
        // Option 3: Phones (<640px) get a dedicated, readable mobile shelf; Tablet & Desktop (>=640px) use the locked 980px stage
        if (isMobileViewport()) {
            return {
                mode: 'mobile',
                gap: 3,
                stackWidth: 136, // 132px stack layer + 4px margin
                maxStackToBorder: 7,
                frontWidth: 112,
                leaningExtra: 18,
                wallPadding: 34, // 2*11px bookcase walls + 2*6px bay padding
                minWidthBase: 38,
                widthRange: 9,   // 38px to 46px spine width on phones (fits 6+ books cleanly)
                minHeightBase: 164,
                heightRange: 24, // 164px to 187px spine height on phones
                maxTopSpineBaseH: 222,
                stackLayerPitch: 29,
                topSpineMinW: 38,
                topSpineMaxW: 42
            };
        }
        return {
            mode: 'desktop',
            gap: 4,
            stackWidth: 172, // 168px stack layer + 4px margin
            maxStackToBorder: MAX_STACK_TO_BORDER,
            frontWidth: 140,
            leaningExtra: 26,
            wallPadding: 66,
            minWidthBase: 56,
            widthRange: 15,  // 56px to 70px natural spine width
            minHeightBase: 222,
            heightRange: 34, // 222px to 255px natural spine height
            maxTopSpineBaseH: 276,
            stackLayerPitch: 35,
            topSpineMinW: 48,
            topSpineMaxW: 53
        };
    }

    // Deterministic organic spine dimensions based on book title & author, scaled for phone/tablet/desktop
    function getBookSpineMetrics(book) {
        const vm = getViewportShelfMetrics();
        const seedStr = `${book.title || ''}-${book.author || ''}-${book.id || 0}`;
        let hash = 0;
        for (let i = 0; i < seedStr.length; i++) {
            hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);
            hash |= 0;
        }
        const absHash = Math.abs(hash);
        const width = vm.minWidthBase + (absHash % vm.widthRange);
        const height = vm.minHeightBase + ((absHash >> 3) % vm.heightRange);
        return { width, height };
    }

    // Estimates the horizontal pixel width an upright book occupies on the shelf
    // Consecutive leaning books tuck parallel against each other (-3px), while the last leaning book needs extra room for its tilted top-right corner
    function getUprightBookWidth(book, nextBookOnShelf) {
        const vm = getViewportShelfMetrics();
        const style = book.spine_style || 'spine';
        if (style === 'front') return vm.frontWidth;
        const { width } = getBookSpineMetrics(book);
        if (style === 'leaning') {
            const nextIsLeaning = nextBookOnShelf && (nextBookOnShelf.spine_style === 'leaning');
            return nextIsLeaning ? (width - 3) : (width + vm.leaningExtra);
        }
        return width;
    }

    /**
     * Automatically optimizes stacking and packs each shelf right up to the top and right borders:
     * - Stacks pile all the way up to the top border of the shelf.
     * - When a stack has only 1 or 2 horizontal books at the bottom, up to 3 spine-facing books can stand vertically on top of that bottom book (just like a real library bookcase).
     * - Multiple stacks and upright spines pack snugly right up to the right border of each shelf.
     */
    function packBooksIntoShelves(booksList, bayInnerWidth) {
        const vm = getViewportShelfMetrics();
        const GAP = vm.gap;
        const STACK_WIDTH = vm.stackWidth;
        const maxStack = vm.maxStackToBorder;

        // Track stacks that already have decor placed on top of them — no books can stack or stand on top of them!
        const decorBlockedStacks = new Set();
        (state.placedPlants || []).forEach(p => {
            if (p.anchorType === 'stack' && typeof p.anchorShelfIdx === 'number' && typeof p.anchorStackIdx === 'number') {
                decorBlockedStacks.add(`${p.anchorShelfIdx}-${p.anchorStackIdx}`);
            }
        });

        const buildStackGroupsForBucket = (bucketStacked, bucketTopSpines, shelfIdxForDecorCheck) => {
            const groups = [];
            let sIdx = 0;
            const topQueue = [...bucketTopSpines];
            let localStackIdx = 0;
            while (sIdx < bucketStacked.length) {
                const isDecorBlocked = typeof shelfIdxForDecorCheck === 'number' &&
                    decorBlockedStacks.has(`${shelfIdxForDecorCheck}-${localStackIdx}`);
                if (!isDecorBlocked && topQueue.length > 0) {
                    const baseCount = Math.min(2, bucketStacked.length - sIdx);
                    const bottomBooks = bucketStacked.slice(sIdx, sIdx + baseCount);
                    sIdx += baseCount;
                    const topSpines = topQueue.splice(0, 3);
                    groups.push({ bottomBooks, topSpines });
                } else {
                    const sliceCount = isDecorBlocked ? 1 : maxStack;
                    const slice = bucketStacked.slice(sIdx, sIdx + sliceCount);
                    sIdx += slice.length;
                    groups.push({ bottomBooks: slice, topSpines: [] });
                }
                localStackIdx++;
            }
            return { groups, leftoverTopSpines: topQueue };
        };

        // Partition books into pinned shelves (preferred_shelf_idx = 0,1,2...) vs 'auto' pool
        const pinnedBooksByShelf = new Map();
        let maxPinnedShelfIdx = -1;
        const autoBooks = [];
        booksList.forEach(b => {
            if (typeof b.preferred_shelf_idx === 'number' && !isNaN(b.preferred_shelf_idx) && b.preferred_shelf_idx >= 0) {
                const idx = Math.floor(b.preferred_shelf_idx);
                if (!pinnedBooksByShelf.has(idx)) pinnedBooksByShelf.set(idx, []);
                pinnedBooksByShelf.get(idx).push(b);
                if (idx > maxPinnedShelfIdx) maxPinnedShelfIdx = idx;
            } else {
                autoBooks.push(b);
            }
        });

        const autoStacked = autoBooks.filter(b => b.spine_style === 'stacked');
        const autoTopSpines = autoBooks.filter(b => b.spine_style === 'top-spine');
        const autoOtherUpright = autoBooks.filter(b => b.spine_style !== 'stacked' && b.spine_style !== 'top-spine');
        const autoBuilt = buildStackGroupsForBucket(autoStacked, autoTopSpines, null);
        const autoStackGroups = autoBuilt.groups;
        const uprightPool = [...autoBuilt.leftoverTopSpines, ...autoOtherUpright];

        const weightedByShelf = new Map();
        let maxWeightedShelfIdx = -1;
        if (!shouldHideDecorForPhoneBrowserPortrait()) {
            (state.weightedDecor || []).forEach((wd) => {
                const targetIdx = Math.max(0, Number(wd.shelfIdx) || 0);
                if (!weightedByShelf.has(targetIdx)) weightedByShelf.set(targetIdx, []);
                weightedByShelf.get(targetIdx).push(wd);
                if (targetIdx > maxWeightedShelfIdx) maxWeightedShelfIdx = targetIdx;
            });
        }

        const shelves = [];
        let gPtr = 0;
        let uPtr = 0;

        while (gPtr < autoStackGroups.length || uPtr < uprightPool.length || shelves.length <= maxWeightedShelfIdx || shelves.length <= maxPinnedShelfIdx) {
            const sIndex = shelves.length;
            const shelfWeighted = weightedByShelf.get(sIndex) || [];
            const shelf = { stacks: [], upright: [], weighted: shelfWeighted, usedWidth: 0 };

            // Reserve space for weighted shelf decor first so books flow around it
            shelfWeighted.forEach((wd, idx) => {
                const w = getWeightedDecorWidth(wd, vm);
                const gapNeeded = idx > 0 ? GAP : 0;
                shelf.usedWidth += gapNeeded + w;
            });

            // 0. Place books explicitly pinned to this shelf (e.g. stacked on Shelf 2 stays on Shelf 2!)
            const pinnedForThisShelf = pinnedBooksByShelf.get(sIndex) || [];
            if (pinnedForThisShelf.length > 0) {
                const pStacked = pinnedForThisShelf.filter(b => b.spine_style === 'stacked');
                const pTopSpines = pinnedForThisShelf.filter(b => b.spine_style === 'top-spine');
                const pOther = pinnedForThisShelf.filter(b => b.spine_style !== 'stacked' && b.spine_style !== 'top-spine');
                const pBuilt = buildStackGroupsForBucket(pStacked, pTopSpines, sIndex);
                pBuilt.groups.forEach(grp => {
                    const gapNeeded = (shelf.stacks.length > 0 || shelf.upright.length > 0 || shelf.weighted.length > 0) ? GAP : 0;
                    shelf.stacks.push(grp);
                    shelf.usedWidth += gapNeeded + STACK_WIDTH;
                });
                [...pBuilt.leftoverTopSpines, ...pOther].forEach(ub => {
                    const gapNeeded = (shelf.stacks.length > 0 || shelf.upright.length > 0 || shelf.weighted.length > 0) ? GAP : 0;
                    const w = getUprightBookWidth(ub, null);
                    shelf.upright.push(ub);
                    shelf.usedWidth += gapNeeded + w;
                });
            }

            // 1. Place as many auto stack columns on this shelf as fit up to the right border
            while (gPtr < autoStackGroups.length) {
                const nextStackIdx = shelf.stacks.length;
                const candidateGroup = autoStackGroups[gPtr];
                // If this stack slot has decor on top of it, don't stand top-spines on it
                if (decorBlockedStacks.has(`${sIndex}-${nextStackIdx}`) && candidateGroup.topSpines && candidateGroup.topSpines.length > 0) {
                    candidateGroup.topSpines.forEach(ts => uprightPool.unshift(ts));
                    candidateGroup.topSpines = [];
                }
                const gapNeeded = (shelf.stacks.length > 0 || shelf.upright.length > 0 || shelf.weighted.length > 0) ? GAP : 0;
                if (shelf.usedWidth + gapNeeded + STACK_WIDTH <= bayInnerWidth || (shelf.stacks.length === 0 && shelf.upright.length === 0 && shelf.weighted.length === 0)) {
                    shelf.stacks.push(candidateGroup);
                    shelf.usedWidth += gapNeeded + STACK_WIDTH;
                    gPtr++;
                } else {
                    break;
                }
            }

            // 2. Pack upright books (spines / front / leaning) into the remaining width right up to the right border
            while (uPtr < uprightPool.length) {
                const candidate = uprightPool[uPtr];
                const nextCandidate = uprightPool[uPtr + 1] || null;
                const worstCaseW = getUprightBookWidth(candidate, null);
                const pairW = getUprightBookWidth(candidate, nextCandidate);
                const gapNeeded = (shelf.stacks.length > 0 || shelf.upright.length > 0 || shelf.weighted.length > 0) ? GAP : 0;

                const nextFitsToo = nextCandidate && (
                    shelf.usedWidth + gapNeeded + pairW + GAP + getUprightBookWidth(nextCandidate, null) <= bayInnerWidth
                );
                const effectiveW = nextFitsToo ? pairW : worstCaseW;

                if (shelf.usedWidth + gapNeeded + effectiveW <= bayInnerWidth || (shelf.stacks.length === 0 && shelf.upright.length === 0 && shelf.weighted.length === 0)) {
                    shelf.upright.push(candidate);
                    shelf.usedWidth += gapNeeded + effectiveW;
                    uPtr++;
                } else {
                    break;
                }
            }

            shelves.push(shelf);
        }

        if (shelves.length === 0) {
            shelves.push({ stacks: [], upright: [], weighted: [], usedWidth: 0 });
        }

        return shelves;
    }

    function renderShelves() {
        shelvesContainer.innerHTML = '';

        // Phones (<640px) use real container width for a readable mobile shelf; tablet & desktop use the locked 980px stage
        const vm = getViewportShelfMetrics();
        const containerW = shelvesContainer.clientWidth || window.innerWidth || STAGE_WIDTH;
        const bayInnerWidth = vm.mode === 'mobile'
            ? Math.max(250, containerW - vm.wallPadding)
            : (STAGE_WIDTH - vm.wallPadding);

        const viewport = document.createElement('div');
        viewport.className = 'bookcase-stage-viewport';
        const stage = document.createElement('div');
        stage.className = 'bookcase-stage';
        viewport.appendChild(stage);
        shelvesContainer.appendChild(viewport);

        const packedShelves = packBooksIntoShelves(state.books, bayInnerWidth);
        // Always show one extra empty wooden shelf below the books for breathing room & decor
        packedShelves.push({ stacks: [], upright: [], usedWidth: 0 });

        // Top accessory: Mochi the cozy ginger cat napping on top of the wooden bookcase (Authentic Pixel-art)
        const currentCat = CAT_POSES.find(p => p.id === state.catPose) || CAT_POSES[0];
        const topHeader = document.createElement('div');
        topHeader.className = 'flex items-end justify-between px-6 mb-[-1px] relative z-10';
        topHeader.innerHTML = `
            <div class="cozy-cat-container" id="cozyCat" title="${currentCat.label} (click to switch cat/pose)">
                <div class="cat-purr-bubble" id="catPurrBubble">${currentCat.label}</div>
                <canvas id="catSprite" width="224" height="224" class="bella-top-cat"></canvas>
            </div>
            <div class="flex items-center gap-2 pb-1.5">
                <div class="text-[11px] font-bold text-[#8c735b] select-none hidden sm:block">
                    <span>The Cozy Nook Bookcase</span>
                </div>
            </div>
        `;

        const cozyCat = topHeader.querySelector('#cozyCat');
        const catCanvas = topHeader.querySelector('#catSprite');
        let topCatStop = null;
        const startTopCatPose = (poseObj) => {
            if (typeof topCatStop === 'function') topCatStop();
            if (!catCanvas || !poseObj) return;
            let active = true;
            let frame = 0;
            let timerId = null;
            topCatStop = () => {
                active = false;
                if (timerId) clearTimeout(timerId);
            };
            catCanvas.style.marginBottom = poseObj.lounge ? '-28px' : '';
            getCatSheetImage(poseObj.sheet, (img) => {
                if (!active) return;
                const ctx = catCanvas.getContext('2d');
                if (!ctx) return;
                const totalFrames = poseObj.frames || 6;
                const cellW = Math.floor(img.width / totalFrames);
                const cellH = Math.floor(img.height / (poseObj.rows || 8));
                const step = () => {
                    if (!active || !document.body.contains(catCanvas)) return;
                    ctx.clearRect(0, 0, catCanvas.width, catCanvas.height);
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(img, frame * cellW, (poseObj.row || 0) * cellH, cellW, cellH, 0, 0, catCanvas.width, catCanvas.height);
                    frame = (frame + 1) % totalFrames;
                    timerId = setTimeout(step, poseObj.fpsMs || (poseObj.zzz ? 280 : 220));
                };
                step();
            });
        };

        if (cozyCat) {
            cozyCat.addEventListener('click', () => {
                if (window.SoundFx) window.SoundFx.play('meow');
                const curIdx = CAT_POSES.findIndex(p => p.id === state.catPose);
                const nextIdx = (curIdx + 1) % CAT_POSES.length;
                state.catPose = CAT_POSES[nextIdx].id;
                try { localStorage.setItem('cozy_cat_pose', state.catPose); } catch (e) {}

                const nextCat = CAT_POSES[nextIdx];
                const bubbleEl = cozyCat.querySelector('#catPurrBubble');
                startTopCatPose(nextCat);
                if (bubbleEl) bubbleEl.textContent = nextCat.label;
                cozyCat.title = `${nextCat.label} (click to switch cat/pose)`;
            });
        }
        stage.appendChild(topHeader);
        if (shouldHideDecorForPhoneBrowserPortrait()) {
            if (cozyCat) cozyCat.style.display = 'none';
        } else {
            startTopCatPose(currentCat);
            // Preload all sleeping top-cat sprite sheets so clicking switches instantaneously
            CAT_POSES.forEach((p) => { getCatSheetImage(p.sheet, () => {}); });
        }

        // Outer Wooden Bookcase Frame with selected wood stain
        const bookcase = document.createElement('div');
        bookcase.className = `wooden-bookcase wood-${state.woodTheme}`;

        // Top Wooden Crown Molding with SVG corner brackets & brass trim
        const crown = document.createElement('div');
        crown.className = 'bookcase-crown';
        crown.innerHTML = `
            <svg class="crown-corner crown-corner-left" viewBox="0 0 28 24" aria-hidden="true">
                <path d="M2 22 L2 4 Q2 2 4 2 L24 2 L24 8 Q12 8 8 22 Z" fill="currentColor" stroke="#2d2218" stroke-width="1.6"/>
                <circle cx="9" cy="8" r="2" fill="#e0b861" stroke="#2d2218" stroke-width="1"/>
            </svg>
            <div class="crown-brass-line"></div>
            <svg class="crown-corner crown-corner-right" viewBox="0 0 28 24" aria-hidden="true">
                <path d="M26 22 L26 4 Q26 2 24 2 L4 2 L4 8 Q16 8 20 22 Z" fill="currentColor" stroke="#2d2218" stroke-width="1.6"/>
                <circle cx="19" cy="8" r="2" fill="#e0b861" stroke="#2d2218" stroke-width="1"/>
            </svg>
        `;
        bookcase.appendChild(crown);

        let globalThemeCounter = 0;

        packedShelves.forEach((shelfData, sIdx) => {
            const bay = document.createElement('div');
            bay.className = 'bookcase-bay';
            bay.dataset.shelfIdx = String(sIdx);

            const bookEntries = [];
            shelfData.stacks.forEach((stackGroup) => {
                bookEntries.push({ type: 'stack', stackGroup });
            });
            shelfData.upright.forEach((book) => {
                bookEntries.push({ type: 'upright', book });
            });

            const N = bookEntries.length;
            let pinnedAnyWeighted = false;
            (shelfData.weighted || []).forEach((wd) => {
                if (typeof wd.slotIndex !== 'number') {
                    wd.slotIndex = N;
                    pinnedAnyWeighted = true;
                }
            });
            if (pinnedAnyWeighted) saveWeightedDecor();

            const sortedWeighted = (shelfData.weighted || []).slice().sort((a, b) => a.slotIndex - b.slotIndex);

            let lastItemWasWeighted = false;

            for (let pos = 0; pos <= N; pos++) {
                sortedWeighted.forEach((wd) => {
                    const clamped = Math.max(0, Math.min(N, wd.slotIndex));
                    if (clamped === pos) {
                        bay.appendChild(createWeightedDecorElement(wd, sIdx, packedShelves.length));
                        lastItemWasWeighted = true;
                    }
                });

                if (pos < N) {
                    const entry = bookEntries[pos];
                    let bookEl;
                    if (entry.type === 'stack') {
                        bookEl = createStackedBooksGroup(entry.stackGroup, globalThemeCounter);
                        globalThemeCounter += entry.stackGroup.bottomBooks.length + entry.stackGroup.topSpines.length;
                    } else {
                        const slotIdx = globalThemeCounter;
                        const theme = getBookStyle(slotIdx, entry.book);
                        globalThemeCounter++;
                        bookEl = createDoodleBook(entry.book, theme, null, slotIdx);
                    }
                    bookEl.dataset.bookSlotIdx = String(pos);
                    bay.appendChild(bookEl);
                    lastItemWasWeighted = false;
                }
            }

            const remainingSpace = bayInnerWidth - shelfData.usedWidth;

            // Cozy Illustrated Bookend holding up the row of books on tablet/desktop (omitted on narrow mobile so books have max room)
            if (vm.mode !== 'mobile' && (shelfData.stacks.length > 0 || shelfData.upright.length > 0) && !lastItemWasWeighted && remainingSpace >= 52) {
                const skin = AUTO_BOOKENDS[sIdx % AUTO_BOOKENDS.length];
                const bookend = document.createElement('div');
                bookend.className = 'shelf-bookend is-illustrated';
                bookend.title = `${skin.label} Bookend`;
                bookend.innerHTML = `<img src="${skin.image}" alt="${escapeHtml(skin.label)}" class="shelf-bookend-img" draggable="false">`;
                bay.appendChild(bookend);
            }

            // Only show a slim "+ Slip in" slot on the last shelf if there is open space before the right border
            const isLastShelf = (sIdx === packedShelves.length - 1);
            if (isLastShelf && remainingSpace >= 120) {
                const emptySlot = document.createElement('div');
                emptySlot.className = 'border-2 border-dashed border-[#bfa88f] rounded-md w-14 h-44 flex flex-col items-center justify-center p-1.5 text-center text-xs text-[#8c735b] cursor-pointer hover:border-[#2c221e] hover:text-[#2c221e] transition-colors flex-shrink-0 select-none';
                emptySlot.innerHTML = `
                    <span class="text-base font-bold">+</span>
                    <span class="text-[11px] font-bold">Slip in</span>
                `;
                emptySlot.addEventListener('click', () => uploadModal.classList.add('active'));
                bay.appendChild(emptySlot);
            }

            // Solid Wooden Shelf Plank with SVG Brass Corner Brackets & Centered Nameplate
            const plank = document.createElement('div');
            plank.className = 'sketch-shelf flex items-center justify-between px-8';
            plank.innerHTML = `
                <svg class="shelf-bracket shelf-bracket-left" viewBox="0 0 22 20" aria-hidden="true">
                    <path d="M2 2 L20 2 L20 6 Q10 8 6 18 L2 18 Z" fill="#d4aa4f" stroke="#2d2218" stroke-width="1.6" stroke-linejoin="round"/>
                    <circle cx="6.5" cy="6.5" r="1.4" fill="#7a581c"/>
                </svg>
                <div class="wood-knot" style="left: ${14 + (sIdx * 11) % 25}%;"></div>
                <div class="plank-plate">Shelf ${sIdx + 1}</div>
                <div class="wood-knot" style="left: ${82 - (sIdx * 7) % 20}%;"></div>
                <svg class="shelf-bracket shelf-bracket-right" viewBox="0 0 22 20" aria-hidden="true">
                    <path d="M20 2 L2 2 L2 6 Q12 8 16 18 L20 18 Z" fill="#d4aa4f" stroke="#2d2218" stroke-width="1.6" stroke-linejoin="round"/>
                    <circle cx="15.5" cy="6.5" r="1.4" fill="#7a581c"/>
                </svg>
            `;

            bookcase.appendChild(bay);
            bookcase.appendChild(plank);
        });

        // Solid Bottom Plinth Base
        const plinth = document.createElement('div');
        plinth.className = 'bookcase-plinth';
        bookcase.appendChild(plinth);

        stage.appendChild(bookcase);
        if (ENABLE_COZY_PLANTS) {
            renderPlacedPlants(bookcase);
        }

        // Portal book title tooltip rendered directly on .wooden-bookcase (z-index: 120) so it always floats in front of decor without raising .bookcase-bay's opaque background
        const floatingTooltip = document.createElement('div');
        floatingTooltip.className = 'floating-book-tooltip';
        bookcase.appendChild(floatingTooltip);

        let activeBookHoverEl = null;
        bookcase.addEventListener('pointerover', (e) => {
            const bookEl = e.target.closest('.doodle-book');
            if (!bookEl || !bookcase.contains(bookEl)) return;
            if (activeBookHoverEl === bookEl) return;
            const tipSource = bookEl.querySelector(':scope > .hover-tooltip') || bookEl.querySelector('.hover-tooltip');
            const label = tipSource ? tipSource.textContent.trim() : '';
            if (!label) return;
            activeBookHoverEl = bookEl;
            const scale = getBookcaseScale(bookcase);
            const bcRect = bookcase.getBoundingClientRect();
            const anchorEl = bookEl.querySelector(':scope > .stack-layer') || bookEl;
            const bRect = anchorEl.getBoundingClientRect();
            const x = ((bRect.left + bRect.width / 2) - bcRect.left) / scale;
            const isStacked = anchorEl.classList.contains('stack-layer');
            const liftOffset = isStacked ? 8 : 24;
            const y = ((bRect.top - bcRect.top) / scale) - liftOffset;
            floatingTooltip.textContent = label;
            floatingTooltip.style.left = `${Math.round(x)}px`;
            floatingTooltip.style.top = `${Math.round(y)}px`;
            floatingTooltip.classList.add('is-visible');
        });

        bookcase.addEventListener('pointerout', (e) => {
            if (!activeBookHoverEl) return;
            const related = e.relatedTarget;
            if (related && activeBookHoverEl.contains(related)) return;
            activeBookHoverEl = null;
            floatingTooltip.classList.remove('is-visible');
        });

        updateBookcaseStageScale();
        requestAnimationFrame(updateBookcaseStageScale);
    }

    // --- Cozy Houseplants Greenhouse & Drag-and-Drop Shelf Decorator ---

    function savePlacedPlants() {
        try {
            localStorage.setItem(getPlantsStorageKey(), JSON.stringify(state.placedPlants));
        } catch (e) {}
        updatePlantButtonUI();
    }

    function saveWeightedDecor() {
        try {
            localStorage.setItem(getWeightedStorageKey(), JSON.stringify(state.weightedDecor));
        } catch (e) {}
        updatePlantButtonUI();
    }

    function getWeightedDecorWidth(d, vm) {
        const size = d.size || (d.tall ? 185 : 96);
        const ratio = d.aspectRatio || 0.78;
        const isMobile = vm && vm.mode === 'mobile';
        const scale = isMobile ? 0.68 : 1;
        const rawW = Math.round(size * ratio * scale);
        if (d.tall) {
            // Subtract leaf-overhang margin so books hug the pot while leaves drape in front of spines
            const overlap = isMobile ? 16 : 32;
            return Math.max(34, rawW - overlap);
        }
        return rawW;
    }

    function clearWeightedDropIndicator() {
        document.querySelectorAll('.weighted-drop-indicator').forEach(el => el.remove());
    }

    function resolveWeightedDropTarget(clientX, clientY) {
        const bookcaseEl = document.querySelector('.wooden-bookcase');
        if (!bookcaseEl) return null;
        const bcRect = bookcaseEl.getBoundingClientRect();
        if (clientX < bcRect.left - 30 || clientX > bcRect.right + 30 || clientY < bcRect.top - 40 || clientY > bcRect.bottom + 30) {
            return null;
        }
        const bays = Array.from(bookcaseEl.querySelectorAll('.bookcase-bay'));
        if (bays.length === 0) return null;

        let targetBay = null;
        let bestDist = Infinity;
        bays.forEach((bay) => {
            const r = bay.getBoundingClientRect();
            const dist = (clientY >= r.top && clientY <= r.bottom) ? 0 : Math.min(Math.abs(clientY - r.top), Math.abs(clientY - r.bottom));
            if (dist < bestDist) {
                bestDist = dist;
                targetBay = bay;
            }
        });
        if (!targetBay) return null;

        const shelfIdx = Number(targetBay.dataset.shelfIdx) || 0;
        const bayRect = targetBay.getBoundingClientRect();
        const scale = getBookcaseScale(bookcaseEl);
        const bookEls = Array.from(targetBay.querySelectorAll('[data-book-slot-idx]'));

        let slotIndex = 0;
        let indicatorX = 12;

        if (bookEls.length > 0) {
            for (let i = 0; i < bookEls.length; i++) {
                const r = bookEls[i].getBoundingClientRect();
                const center = r.left + r.width / 2;
                if (clientX > center) {
                    slotIndex = i + 1;
                    indicatorX = ((r.right - bayRect.left) / scale) + 2;
                } else {
                    if (i === 0) {
                        indicatorX = Math.max(8, ((r.left - bayRect.left) / scale) - 2);
                    }
                    break;
                }
            }
        }

        return { bay: targetBay, shelfIdx, slotIndex, indicatorX };
    }

    function showWeightedDropIndicator(target) {
        clearWeightedDropIndicator();
        if (!target || !target.bay) return;
        const line = document.createElement('div');
        line.className = 'weighted-drop-indicator';
        line.style.left = `${Math.round(target.indicatorX)}px`;
        target.bay.appendChild(line);
    }

    function createWeightedDecorElement(d, sIdx) {
        const vm = getViewportShelfMetrics();
        const rawSize = d.size || (d.tall ? 185 : 96);
        const displayH = vm.mode === 'mobile' ? Math.round(rawSize * 0.68) : rawSize;
        const sizes = d.tall ? [150, 185, 220] : (d.category === 'woodland' ? [96, 120, 148] : [115, 145, 175]);
        const sizeLabel = rawSize <= sizes[0] ? 'S' : (rawSize >= sizes[2] ? 'L' : 'M');

        const wrap = document.createElement('div');
        wrap.className = `shelf-weighted-decor${d.tall ? ' is-tall-plant' : ''}`;
        wrap.dataset.weightedId = d.id;
        wrap.title = `${d.name} (Drag between books, or click for controls)`;

        wrap.innerHTML = `
            <div class="plant-action-bar">
                <button type="button" class="plant-ctrl-btn is-pill btn-to-edge" title="Bring to front edge (books sit behind)">Front</button>
                <button type="button" class="plant-ctrl-btn btn-flip" title="Flip horizontal">
                    <img src="assets/images/icons/reload.png" alt="Flip" class="w-3.5 h-3.5 pixel-art-img">
                </button>
                <button type="button" class="plant-ctrl-btn btn-size" title="Change size (S / M / L)">${sizeLabel}</button>
                <button type="button" class="plant-ctrl-btn btn-del" title="Remove decoration">
                    <img src="assets/images/icons/close.png" alt="Remove" class="w-3 h-3 pixel-art-img">
                </button>
            </div>
            <img src="assets/images/${d.folder || 'decorations'}/${d.file}" alt="${escapeHtml(d.name)}" class="shelf-weighted-img ${d.flipped ? 'is-flipped' : ''}" style="height: ${displayH}px;" draggable="false">
        `;

        let hoverTimer = null;
        let justDragged = false;

        wrap.addEventListener('mouseenter', () => {
            if (hoverTimer) { clearTimeout(hoverTimer); hoverTimer = null; }
            wrap.classList.add('is-active');
        });
        wrap.addEventListener('mouseleave', () => {
            hoverTimer = setTimeout(() => {
                wrap.classList.remove('is-active');
            }, 450);
        });
        wrap.addEventListener('click', (e) => {
            if (state.decorLocked || justDragged || e.target.closest('.plant-action-bar')) return;
            e.stopPropagation();
            wrap.classList.toggle('is-active');
        });

        wrap.addEventListener('pointerdown', (e) => {
            if (state.decorLocked) return;
            if (e.target.closest('.plant-action-bar')) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;

            const startX = e.clientX;
            const startY = e.clientY;
            let isDragging = false;
            let ghost = null;
            let lastTarget = null;

            const onPointerMove = (moveEv) => {
                const dx = moveEv.clientX - startX;
                const dy = moveEv.clientY - startY;
                if (!isDragging && Math.hypot(dx, dy) > 6) {
                    isDragging = true;
                    justDragged = true;
                    wrap.classList.add('is-dragging');
                    wrap.classList.remove('is-active');
                    ghost = document.createElement('img');
                    ghost.src = `assets/images/${d.folder || 'decorations'}/${d.file}`;
                    ghost.className = 'plant-drag-ghost';
                    ghost.style.width = `${displayH}px`;
                    ghost.style.height = `${displayH}px`;
                    document.body.appendChild(ghost);
                }
                if (isDragging && ghost) {
                    ghost.style.left = `${moveEv.clientX}px`;
                    ghost.style.top = `${moveEv.clientY}px`;
                    lastTarget = resolveWeightedDropTarget(moveEv.clientX, moveEv.clientY);
                    showWeightedDropIndicator(lastTarget);
                }
            };

            const onPointerUp = (upEv) => {
                window.removeEventListener('pointermove', onPointerMove);
                window.removeEventListener('pointerup', onPointerUp);
                window.removeEventListener('pointercancel', onPointerUp);
                if (ghost) ghost.remove();
                clearWeightedDropIndicator();
                wrap.classList.remove('is-dragging');

                if (isDragging) {
                    const dropTarget = resolveWeightedDropTarget(upEv.clientX, upEv.clientY) || lastTarget;
                    if (dropTarget) {
                        d.shelfIdx = dropTarget.shelfIdx;
                        d.slotIndex = dropTarget.slotIndex;
                        saveWeightedDecor();
                        if (window.SoundFx) window.SoundFx.play('pop');
                        renderShelves();
                    }
                    setTimeout(() => { justDragged = false; }, 100);
                }
            };

            window.addEventListener('pointermove', onPointerMove);
            window.addEventListener('pointerup', onPointerUp);
            window.addEventListener('pointercancel', onPointerUp);
        });

        const btnToEdge = wrap.querySelector('.btn-to-edge');
        if (btnToEdge) {
            btnToEdge.addEventListener('click', (e) => {
                e.stopPropagation();
                const bcEl = document.querySelector('.wooden-bookcase');
                let xPct = 50;
                if (bcEl) {
                    const bcRect = bcEl.getBoundingClientRect();
                    const wRect = wrap.getBoundingClientRect();
                    if (bcRect.width > 0) {
                        xPct = Math.max(2, Math.min(88, Number((((wRect.left - bcRect.left) / bcRect.width) * 100).toFixed(2))));
                    }
                }
                const edgeSize = Math.min(128, Math.max(80, Math.round(rawSize * 0.8)));
                let edgeYPx = (24 + (sIdx + 1) * 318 + sIdx * 24 + 6) - edgeSize;
                if (bcEl) {
                    const planks = bcEl.querySelectorAll('.sketch-shelf');
                    const plank = planks[Math.min(sIdx, Math.max(0, planks.length - 1))];
                    if (plank) {
                        const scale = getBookcaseScale(bcEl);
                        const bcRect = bcEl.getBoundingClientRect();
                        const pRect = plank.getBoundingClientRect();
                        edgeYPx = Math.round(((pRect.top - bcRect.top) / scale) + 6 - edgeSize);
                    }
                }
                state.weightedDecor = state.weightedDecor.filter(item => item.id !== d.id);
                state.placedPlants.push({
                    id: 'decor-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
                    file: d.file,
                    name: d.name,
                    category: d.category,
                    folder: d.folder || 'decorations',
                    xPercent: xPct,
                    yPx: edgeYPx,
                    size: edgeSize,
                    flipped: Boolean(d.flipped),
                    anchorType: 'free',
                    anchorShelfIdx: sIdx,
                    canBeWeighted: true,
                    tall: Boolean(d.tall),
                    aspectRatio: d.aspectRatio || null,
                    weightedSize: rawSize
                });
                saveWeightedDecor();
                savePlacedPlants();
                if (window.SoundFx) window.SoundFx.play('pop');
                renderShelves();
                showToast(`${d.name} moved to front edge!`, 'success');
            });
        }

        const btnFlip = wrap.querySelector('.btn-flip');
        if (btnFlip) {
            btnFlip.addEventListener('click', (e) => {
                e.stopPropagation();
                d.flipped = !d.flipped;
                const img = wrap.querySelector('.shelf-weighted-img');
                if (img) img.classList.toggle('is-flipped', d.flipped);
                saveWeightedDecor();
            });
        }

        const btnSize = wrap.querySelector('.btn-size');
        if (btnSize) {
            btnSize.addEventListener('click', (e) => {
                e.stopPropagation();
                const nextIdx = (sizes.indexOf(rawSize) + 1) % sizes.length;
                d.size = sizes[nextIdx];
                saveWeightedDecor();
                renderShelves();
            });
        }

        const btnDel = wrap.querySelector('.btn-del');
        if (btnDel) {
            btnDel.addEventListener('click', (e) => {
                e.stopPropagation();
                state.weightedDecor = state.weightedDecor.filter(item => item.id !== d.id);
                saveWeightedDecor();
                if (window.SoundFx) window.SoundFx.play('bonk');
                renderShelves();
            });
        }

        return wrap;
    }

    function updatePlantButtonUI() {
        const hideDecor = shouldHideDecorForPhoneBrowserPortrait();
        if (btnPlant) btnPlant.classList.toggle('hidden', hideDecor);
        const trayDrawer = document.getElementById('plantTrayDrawer');
        if (trayDrawer && hideDecor) trayDrawer.classList.add('hidden');
        if (!plantLabel) return;
        const count = state.placedPlants.length + (state.weightedDecor ? state.weightedDecor.length : 0);
        plantLabel.innerText = count > 0 ? `Cozy Decor (${count})` : 'Cozy Decor';
    }

    // Computes all well-organized, non-overlapping plant spots on the current bookcase
    function computeOrganizedPlantSpots(bookcaseEl) {
        if (!bookcaseEl) return [];
        const bcRect = bookcaseEl.getBoundingClientRect();
        if (bcRect.width <= 0) return [];
        const spots = [];

        // 1. Shelftop Crown Spots (avoiding Mochi on the far left 0..20%)
        spots.push({
            spotId: 'shelftop-center',
            category: 'shelftop',
            label: 'Shelftop Center',
            xPercent: 52,
            surfaceY: 10,
            defaultSize: 80
        });
        spots.push({
            spotId: 'shelftop-right',
            category: 'shelftop',
            label: 'Shelftop Right',
            xPercent: 83,
            surfaceY: 10,
            defaultSize: 80
        });
        spots.push({
            spotId: 'shelftop-left-mid',
            category: 'shelftop',
            label: 'Shelftop Mid-Left',
            xPercent: 28,
            surfaceY: 10,
            defaultSize: 64
        });

        // 2. Top of Horizontal Book Stacks (that don't have standing spines on top and have >= 70px vertical room)
        const bays = bookcaseEl.querySelectorAll('.bookcase-bay');
        const planks = bookcaseEl.querySelectorAll('.sketch-shelf');

        bays.forEach((bay, sIdx) => {
            const bayRect = bay.getBoundingClientRect();
            const stackGroups = bay.querySelectorAll('.stack-group');

            stackGroups.forEach((sg, gIdx) => {
                if (sg.querySelector('.stack-top-spines')) return;
                const scale = getBookcaseScale(bookcaseEl);
                const sgRect = sg.getBoundingClientRect();
                const headroom = (sgRect.top - bayRect.top) / scale;
                if (headroom >= 66) {
                    const centerPx = (sgRect.left + sgRect.width / 2) - bcRect.left - (32 * scale);
                    const xPercent = Math.max(2, Math.min(90, (centerPx / bcRect.width) * 100));
                    const surfaceY = Math.round(((sgRect.top - bcRect.top) / scale) + 4);
                    spots.push({
                        spotId: `stack-${sIdx}-${gIdx}`,
                        category: 'stack',
                        label: `Stack Top`,
                        xPercent: Number(xPercent.toFixed(1)),
                        surfaceY,
                        defaultSize: 64
                    });
                }
            });

            // 3. Open Shelf Nook on each shelf plank (right after the last book/bookend)
            const plank = planks[sIdx];
            if (plank) {
                const scale = getBookcaseScale(bookcaseEl);
                const pRect = plank.getBoundingClientRect();
                const plankSurfaceY = Math.round(((pRect.top - bcRect.top) / scale) + 6);

                let maxBookRightPx = 24;
                Array.from(bay.children).forEach((child) => {
                    if (child.classList.contains('doodle-book') || child.classList.contains('stack-group') || child.classList.contains('shelf-bookend')) {
                        const cRect = child.getBoundingClientRect();
                        const rightRel = cRect.right - bcRect.left;
                        if (rightRel > maxBookRightPx) maxBookRightPx = rightRel;
                    }
                });

                const openWidthPx = (bcRect.width - 24) - maxBookRightPx;
                if (openWidthPx >= 68) {
                    const nookXPx = Math.min(bcRect.width - 96, maxBookRightPx + 14);
                    const nookXPercent = Math.max(15, Math.min(89, (nookXPx / bcRect.width) * 100));
                    spots.push({
                        spotId: `nook-${sIdx}-a`,
                        category: 'nook',
                        label: `Shelf ${sIdx + 1} Nook`,
                        xPercent: Number(nookXPercent.toFixed(1)),
                        surfaceY: plankSurfaceY,
                        defaultSize: 80
                    });

                    // If there is plenty of open shelf space, add a second corner nook on the right
                    if (openWidthPx >= 185 && nookXPercent < 74) {
                        spots.push({
                            spotId: `nook-${sIdx}-b`,
                            category: 'nook',
                            label: `Shelf ${sIdx + 1} Corner`,
                            xPercent: 86,
                            surfaceY: plankSurfaceY,
                            defaultSize: 80
                        });
                    }
                } else {
                    // Fallback neat corner spot if shelf is full
                    spots.push({
                        spotId: `nook-${sIdx}-corner`,
                        category: 'nook',
                        label: `Shelf ${sIdx + 1} Corner`,
                        xPercent: 88,
                        surfaceY: plankSurfaceY,
                        defaultSize: 64
                    });
                }
            }
        });

        return spots;
    }

    // Finds the best unoccupied organized spot matching the active category filter
    function pickBestOrganizedSpot(bookcaseEl, preferredCategory = 'auto') {
        const allSpots = computeOrganizedPlantSpots(bookcaseEl);
        if (allSpots.length === 0) return { xPercent: 70, surfaceY: 10, defaultSize: 80, label: 'Shelftop' };

        // 1. If the user explicitly clicked a "+ Plant Spot" marker on the shelf, use it!
        if (targetedSpotId) {
            const targeted = allSpots.find(s => s.spotId === targetedSpotId);
            if (targeted) {
                targetedSpotId = null;
                return targeted;
            }
        }

        // 2. Filter by category if requested; for 'auto', prefer shelf nooks first so tall decor never overlaps the bookcase label
        const candidates = preferredCategory === 'auto'
            ? allSpots.filter(s => s.category !== 'shelftop' || (s.xPercent < 32 || s.xPercent > 72))
            : allSpots.filter(s => s.category === preferredCategory);
        const orderedCandidates = preferredCategory === 'auto'
            ? [...candidates.filter(s => s.category === 'nook'), ...candidates.filter(s => s.category !== 'nook')]
            : candidates;
        const pool = orderedCandidates.length > 0 ? orderedCandidates : allSpots;

        // 3. Pick the first spot that doesn't already have a plant right on it
        for (const spot of pool) {
            const occupied = state.placedPlants.some(p => {
                const pBottom = p.yPx + (p.size || 80);
                return Math.abs(p.xPercent - spot.xPercent) < 8 && Math.abs(pBottom - spot.surfaceY) < 24;
            });
            if (!occupied) return spot;
        }

        // 4. If all spots in pool are occupied, slightly offset from the first spot
        const fallback = pool[state.placedPlants.length % pool.length];
        return {
            ...fallback,
            xPercent: Math.min(90, Math.max(8, fallback.xPercent + ((state.placedPlants.length % 3) - 1) * 6))
        };
    }

    // Applies one of the 4 curated interior-designer plant layouts tailored to the user's current books
    function applyCuratedPlantPreset(presetKey) {
        const bookcaseEl = document.querySelector('.wooden-bookcase');
        if (!bookcaseEl) return;

        const spots = computeOrganizedPlantSpots(bookcaseEl);
        const shelftopCenter = spots.find(s => s.spotId === 'shelftop-center') || { xPercent: 52, surfaceY: 10 };
        const shelftopRight = spots.find(s => s.spotId === 'shelftop-right') || { xPercent: 83, surfaceY: 10 };
        const shelftopLeft = spots.find(s => s.spotId === 'shelftop-left-mid') || { xPercent: 28, surfaceY: 10 };
        const stackSpots = spots.filter(s => s.category === 'stack');
        const nookSpots = spots.filter(s => s.category === 'nook');

        const newPlants = [];
        const addAtSpot = (spot, file, name, sizeOverride, flipped = false) => {
            if (!spot) return;
            const sz = sizeOverride || spot.defaultSize || 80;
            newPlants.push({
                id: 'plant-' + Date.now() + '-' + Math.floor(Math.random() * 10000) + '-' + newPlants.length,
                file,
                name,
                xPercent: spot.xPercent,
                yPx: spot.surfaceY - sz,
                size: sz,
                flipped
            });
        };

        if (presetKey === 'jungle') {
            addAtSpot(shelftopLeft, '28_string_of_pearls.png', 'String of Pearls', 64, false);
            addAtSpot(shelftopCenter, '02_banana_plant.png', 'Banana Plant', 96, false);
            addAtSpot(shelftopRight, '29_hanging_fern.png', 'Hanging Fern', 80, true);
            if (stackSpots[0]) addAtSpot(stackSpots[0], '05_spider_plant.png', 'Spider Plant', 64, false);
            if (nookSpots[0]) addAtSpot(nookSpots[0], '22_monstera_dark_pot.png', 'Dark Monstera', 80, false);
            if (nookSpots[1]) addAtSpot(nookSpots[1], '25_parlor_palm.png', 'Parlor Palm', 80, true);
        } else if (presetKey === 'zen') {
            addAtSpot(shelftopCenter, '10_bonsai.png', 'Bonsai', 80, false);
            addAtSpot(shelftopRight, '08_lucky_bamboo.png', 'Lucky Bamboo', 80, false);
            if (stackSpots[0]) addAtSpot(stackSpots[0], '11_aloe_vera.png', 'Aloe Vera', 64, false);
            if (nookSpots[0]) addAtSpot(nookSpots[0], '09_boxwood_topiary.png', 'Boxwood Topiary', 80, false);
            if (nookSpots[1]) addAtSpot(nookSpots[1], '24_money_tree.png', 'Money Tree', 80, false);
        } else if (presetKey === 'cottage') {
            addAtSpot(shelftopCenter, '21_window_box.png', 'Window Box', 80, false);
            addAtSpot(shelftopRight, '16_rose_bush.png', 'Rose Bush', 80, false);
            if (stackSpots[0]) addAtSpot(stackSpots[0], '13_african_violet.png', 'African Violet', 64, false);
            if (nookSpots[0]) addAtSpot(nookSpots[0], '15_ranunculus.png', 'Ranunculus', 80, false);
            if (nookSpots[1]) addAtSpot(nookSpots[1], '14_geranium.png', 'Geranium', 80, true);
        } else {
            // 'balanced' default
            addAtSpot(shelftopCenter, '10_bonsai.png', 'Bonsai', 80, false);
            addAtSpot(shelftopRight, '17_hanging_pothos.png', 'Hanging Pothos', 80, false);
            if (stackSpots[0]) addAtSpot(stackSpots[0], '20_teacup_plant.png', 'Teacup Plant', 64, false);
            if (nookSpots[0]) addAtSpot(nookSpots[0], '01_monstera.png', 'Monstera', 80, false);
            if (nookSpots[1]) addAtSpot(nookSpots[1], '12_peace_lily.png', 'Peace Lily', 80, true);
        }

        state.placedPlants = newPlants;
        savePlacedPlants();
        renderPlacedPlants(bookcaseEl);

        // Highlight active preset pill if open
        document.querySelectorAll('.plant-preset-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.preset === presetKey);
        });

        const presetNames = {
            balanced: 'Balanced Nook',
            jungle: 'Lush Jungle',
            zen: 'Zen Study',
            cottage: 'Cottage Bloom'
        };
        showToast(`Styled shelf with "${presetNames[presetKey] || 'Balanced Nook'}" layout!`, 'success');
    }

    function cycleCuratedPlantPreset() {
        currentPresetIdx = (currentPresetIdx + 1) % PLANT_PRESET_ORDER.length;
        applyCuratedPlantPreset(PLANT_PRESET_ORDER[currentPresetIdx]);
    }

    // Snaps plant bottom (yPx + size) to nearby bookcase surfaces (shelftop crown, shelf planks, or book stacks)
    function snapPlantPosition(bookcaseEl, xPercent, rawYPx, size) {
        if (!bookcaseEl) return rawYPx;
        const bookcaseRect = bookcaseEl.getBoundingClientRect();
        const plantCenterX = bookcaseRect.left + (xPercent / 100) * bookcaseRect.width + (size / 2);
        const plantBottomY = rawYPx + size;
        const SNAP_THRESHOLD = 18;

        // 1. Shelftop crown surface (y = 10px inside bookcase)
        if (Math.abs(plantBottomY - 10) <= SNAP_THRESHOLD) {
            return 10 - size;
        }

        const scale = getBookcaseScale(bookcaseEl);
        // 2. Any wooden shelf plank (.sketch-shelf)
        const planks = bookcaseEl.querySelectorAll('.sketch-shelf');
        for (const plank of planks) {
            const pRect = plank.getBoundingClientRect();
            const plankSurfaceY = ((pRect.top - bookcaseRect.top) / scale) + 6;
            if (Math.abs(plantBottomY - plankSurfaceY) <= SNAP_THRESHOLD) {
                return Math.round(plankSurfaceY - size);
            }
        }

        // 3. Top of any horizontal book stack (.stack-group)
        const stackGroups = bookcaseEl.querySelectorAll('.stack-group');
        for (const sg of stackGroups) {
            const sgRect = sg.getBoundingClientRect();
            if (plantCenterX >= sgRect.left - 12 && plantCenterX <= sgRect.right + 12) {
                const stackTopY = ((sgRect.top - bookcaseRect.top) / scale) + 4;
                if (Math.abs(plantBottomY - stackTopY) <= SNAP_THRESHOLD) {
                    return Math.round(stackTopY - size);
                }
            }
        }

        return Math.round(rawYPx);
    }

    // Computes a responsive shelf/surface anchor for a placed decor item
    function computePlantAnchor(bookcaseEl, xPercent, yPx, size) {
        if (!bookcaseEl) return { anchorType: 'shelftop', anchorOffsetY: 0 };
        const bcRect = bookcaseEl.getBoundingClientRect();
        const scale = getBookcaseScale(bookcaseEl);
        const plantCenterX = bcRect.left + (xPercent / 100) * bcRect.width + ((size / 2) * scale);
        const plantBottomY = yPx + size;
        const SNAP_THRESHOLD = 22;

        if (Math.abs(plantBottomY - 10) <= SNAP_THRESHOLD) {
            return { anchorType: 'shelftop', anchorOffsetY: 0 };
        }

        const bays = bookcaseEl.querySelectorAll('.bookcase-bay');
        for (let sIdx = 0; sIdx < bays.length; sIdx++) {
            const stackGroups = bays[sIdx].querySelectorAll('.stack-group');
            for (let gIdx = 0; gIdx < stackGroups.length; gIdx++) {
                const sgRect = stackGroups[gIdx].getBoundingClientRect();
                if (plantCenterX >= sgRect.left - (14 * scale) && plantCenterX <= sgRect.right + (14 * scale)) {
                    const stackTopY = ((sgRect.top - bcRect.top) / scale) + 4;
                    if (Math.abs(plantBottomY - stackTopY) <= SNAP_THRESHOLD) {
                        return { anchorType: 'stack', anchorShelfIdx: sIdx, anchorStackIdx: gIdx, anchorOffsetY: 0 };
                    }
                }
            }
        }

        const planks = bookcaseEl.querySelectorAll('.sketch-shelf');
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let i = 0; i < planks.length; i++) {
            const pRect = planks[i].getBoundingClientRect();
            const plankSurfaceY = ((pRect.top - bcRect.top) / scale) + 6;
            const dist = Math.abs(plantBottomY - plankSurfaceY);
            if (dist <= SNAP_THRESHOLD && dist < bestDist) {
                bestDist = dist;
                bestIdx = i;
            }
        }
        if (bestIdx !== -1) {
            return { anchorType: 'plank', anchorShelfIdx: bestIdx, anchorOffsetY: 0 };
        }

        return {
            anchorType: 'free',
            anchorOffsetY: 0
        };
    }

    // Resolves the live Y pixel position from a decor item's shelf/surface anchor
    function resolvePlantTopPx(bookcaseEl, p) {
        const size = p.size || 80;
        if (!bookcaseEl) return p.yPx || 0;
        const bcRect = bookcaseEl.getBoundingClientRect();
        if (bcRect.height <= 0) return p.yPx || 0;

        if (!p.anchorType) {
            Object.assign(p, computePlantAnchor(bookcaseEl, p.xPercent || 0, p.yPx || 0, size));
        }

        const scale = getBookcaseScale(bookcaseEl);
        const offset = p.anchorOffsetY || 0;
        if (p.anchorType === 'shelftop') {
            return Math.round(10 + offset - size);
        }

        const bays = bookcaseEl.querySelectorAll('.bookcase-bay');
        const planks = bookcaseEl.querySelectorAll('.sketch-shelf');

        if (p.anchorType === 'stack') {
            const bay = bays[Math.min(p.anchorShelfIdx ?? 0, Math.max(0, bays.length - 1))];
            const sgs = bay ? bay.querySelectorAll('.stack-group') : [];
            const sg = sgs[p.anchorStackIdx ?? 0];
            if (sg) {
                const sgRect = sg.getBoundingClientRect();
                return Math.round(((sgRect.top - bcRect.top) / scale) + 4 + offset - size);
            }
            // Keep existing yPx instead of dropping the item onto the plank if a resized weighted item shifts the stack
            return Math.round(p.yPx || 0);
        }

        if (p.anchorType === 'plank') {
            if (planks.length > 0) {
                const plank = planks[Math.min(p.anchorShelfIdx ?? 0, planks.length - 1)];
                const pRect = plank.getBoundingClientRect();
                return Math.round(((pRect.top - bcRect.top) / scale) + 6 + offset - size);
            }
        }

        // Fixed-ratio stage: free-placed items keep their exact unscaled yPx so adding books/shelves NEVER shifts them
        return Math.round(p.yPx || 0);
    }

    function initPlantGreenhouseTray() {
        const trayDrawer = document.getElementById('plantTrayDrawer');
        const catalogGrid = document.getElementById('plantCatalogGrid');
        const btnCloseTray = document.getElementById('btnClosePlantTray');
        const btnLockDecor = document.getElementById('btnLockDecor');
        const btnClearPlants = document.getElementById('btnClearPlants');

        const applyDecorLockUI = () => {
            document.body.classList.toggle('decor-locked', Boolean(state.decorLocked));
            if (btnLockDecor) {
                btnLockDecor.textContent = state.decorLocked ? 'Decor Locked' : 'Lock Decor';
                btnLockDecor.style.backgroundColor = state.decorLocked ? '#f2cc8f' : '#fffdf7';
                btnLockDecor.title = state.decorLocked
                    ? 'Unlock decor to edit, drag, or show pop-up controls again'
                    : 'Lock decor so pop-ups and dragging stay off while browsing';
            }
        };

        applyDecorLockUI();
        updatePlantButtonUI();

        if (btnLockDecor) {
            btnLockDecor.addEventListener('click', () => {
                state.decorLocked = !state.decorLocked;
                try {
                    localStorage.setItem('cozy_decor_locked', state.decorLocked ? '1' : '0');
                } catch (e) {}
                if (state.decorLocked) {
                    state.activePlantId = null;
                    document.querySelectorAll('.placed-plant.is-active, .shelf-weighted-decor.is-active').forEach(el => {
                        el.classList.remove('is-active');
                    });
                }
                applyDecorLockUI();
                if (window.SoundFx) window.SoundFx.play(state.decorLocked ? 'toggle' : 'pop');
                showToast(
                    state.decorLocked
                        ? 'Decor locked — pop-ups and dragging are off while browsing.'
                        : 'Decor unlocked — you can move and edit items again.',
                    'success'
                );
            });
        }

        const refreshMarkers = () => {
            const bc = document.querySelector('.wooden-bookcase');
            if (bc) renderPlacedPlants(bc);
        };

        if (btnPlant && trayDrawer) {
            btnPlant.addEventListener('click', () => {
                setMobileSidebarOpen(false);
                const isOpening = trayDrawer.classList.contains('hidden');
                trayDrawer.classList.toggle('hidden');
                document.body.classList.toggle('cozy-decor-open', isOpening);
                if (window.SoundFx) window.SoundFx.play(isOpening ? 'toggle' : 'cancel');
                refreshMarkers();
            });
        }
        if (btnCloseTray && trayDrawer) {
            btnCloseTray.addEventListener('click', () => {
                if (window.SoundFx) window.SoundFx.play('cancel');
                trayDrawer.classList.add('hidden');
                document.body.classList.remove('cozy-decor-open');
                targetedSpotId = null;
                refreshMarkers();
            });
        }
        if (btnClearPlants) {
            btnClearPlants.addEventListener('click', () => {
                if (window.SoundFx) window.SoundFx.play('bonk');
                state.placedPlants = [];
                state.weightedDecor = [];
                savePlacedPlants();
                saveWeightedDecor();
                renderShelves();
                refreshMarkers();
                showToast('Cleared all decorations from the shelf', 'success');
            });
        }

        // Category Filter Pills (All / Cats / Knick-Knacks / Toys / Plants)
        document.querySelectorAll('.decor-cat-pill').forEach(btn => {
            btn.addEventListener('click', () => {
                state.activeDecorCategory = btn.dataset.cat || 'all';
                document.querySelectorAll('.decor-cat-pill').forEach(b => {
                    b.classList.toggle('active', b === btn);
                });
                renderCatalogGrid();
            });
        });

        // Target Spot Filter Pills (Best Open Spot / Shelftop / Top of Stack / Shelf Nook)
        document.querySelectorAll('.plant-spot-pill').forEach(btn => {
            btn.addEventListener('click', () => {
                activeSpotFilter = btn.dataset.spot || 'auto';
                targetedSpotId = null;
                document.querySelectorAll('.plant-spot-pill').forEach(b => {
                    b.classList.toggle('active', b === btn);
                });
                refreshMarkers();
            });
        });

        function renderCatalogGrid() {
            if (!catalogGrid) return;
            catalogGrid.innerHTML = '';

            const filteredItems = state.activeDecorCategory === 'all'
                ? COZY_DECOR_CATALOG
                : (state.activeDecorCategory === 'weighted'
                    ? COZY_DECOR_CATALOG.filter(item => Boolean(item.weighted))
                    : (state.activeDecorCategory === 'growing'
                        ? COZY_DECOR_CATALOG.filter(item => Boolean(item.growKind))
                        : COZY_DECOR_CATALOG.filter(item => item.category === state.activeDecorCategory)));

            filteredItems.forEach((decorItem) => {
                const card = document.createElement('div');
                card.className = 'plant-tray-item';
                card.title = `Click to place ${decorItem.name} into the selected shelf spot, or drag anywhere`;
                const itemImgSrc = getDecorImgSrc(decorItem);
                if (decorItem.bellaPose || typeof decorItem.bellaRow === 'number') {
                    card.innerHTML = `
                        <canvas width="64" height="64" class="w-11 h-11 mx-auto"></canvas>
                        <span class="plant-tray-name">${escapeHtml(decorItem.name)}</span>
                    `;
                    const thumbCanvas = card.querySelector('canvas');
                    const poseRows = { idle: 0, sit: 3, sleep: 4, play: 6, stretch: 7 };
                    const rowIdx = typeof decorItem.bellaRow === 'number'
                        ? decorItem.bellaRow
                        : (poseRows[decorItem.bellaPose] ?? 0);
                    const colIdx = decorItem.previewCol || 0;
                    const sheetFile = decorItem.spriteSheet || 'bella_sheet.png';
                    getCatSheetImage(sheetFile, (img) => {
                        const ctx = thumbCanvas.getContext('2d');
                        const cellW = Math.floor(img.width / 6);
                        const cellH = Math.floor(img.height / 8);
                        ctx.clearRect(0, 0, 64, 64);
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(img, colIdx * cellW, rowIdx * cellH, cellW, cellH, 0, 0, 64, 64);
                    });
                } else if (typeof decorItem.growingRow === 'number') {
                    const sheetFile = decorItem.spriteSheet || decorItem.file || 'growing_plants_sheet.png';
                    const totalFrames = decorItem.growingFrames || 6;
                    const totalRows = decorItem.growingRows || 1;
                    const tagLabel = decorItem.growKind === 'vine' ? 'Vine' : 'Grow';
                    card.innerHTML = `
                        <span class="weighted-tag">${tagLabel}</span>
                        <canvas width="128" height="128" class="w-11 h-11 mx-auto object-contain"></canvas>
                        <span class="plant-tray-name">${escapeHtml(decorItem.name)}</span>
                    `;
                    const thumbCanvas = card.querySelector('canvas');
                    getCatSheetImage(sheetFile, (img) => {
                        const ctx = thumbCanvas.getContext('2d');
                        const cellW = img.width / totalFrames;
                        const cellH = img.height / totalRows;
                        const previewCol = totalFrames - 1;
                        ctx.clearRect(0, 0, thumbCanvas.width, thumbCanvas.height);
                        ctx.imageSmoothingEnabled = true;
                        ctx.imageSmoothingQuality = 'high';
                        const scale = Math.min(thumbCanvas.width / cellW, thumbCanvas.height / cellH);
                        const drawW = cellW * scale;
                        const drawH = cellH * scale;
                        const dx = (thumbCanvas.width - drawW) / 2;
                        const dy = (thumbCanvas.height - drawH) / 2;
                        ctx.drawImage(img, previewCol * cellW, decorItem.growingRow * cellH, cellW, cellH, dx, dy, drawW, drawH);
                    });
                } else if (typeof decorItem.garlandRow === 'number') {
                    card.innerHTML = `
                        <canvas width="64" height="64" class="w-11 h-11 mx-auto"></canvas>
                        <span class="plant-tray-name">${escapeHtml(decorItem.name)}</span>
                    `;
                    const thumbCanvas = card.querySelector('canvas');
                    getCatSheetImage('fairy_lights_sheet.png', (img) => {
                        const ctx = thumbCanvas.getContext('2d');
                        const cellW = Math.floor(img.width / 6);
                        const cellH = Math.floor(img.height / 7);
                        ctx.clearRect(0, 0, 64, 64);
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(img, 0, decorItem.garlandRow * cellH, cellW, cellH, 0, 12, 64, 48);
                    });
                } else {
                    card.innerHTML = `
                        ${decorItem.weighted ? '<span class="weighted-tag">Shelf</span>' : ''}
                        <img src="${itemImgSrc}" alt="${escapeHtml(decorItem.name)}">
                        <span class="plant-tray-name">${escapeHtml(decorItem.name)}</span>
                    `;
                }

                // Handle placing items cleanly across touch and desktop:
                // Weighted items ALSO place onto the shelf edge by default so they are easy to position, with a 'Shelf' button to tuck inside between books!
                const buildPlacedDecorRecord = (xPct, yVal, customSize) => {
                    const isWeightedType = Boolean(decorItem.weighted);
                    const isHanging = isHangingDecorItem(decorItem);
                    const isGrowing = typeof decorItem.growingRow === 'number';
                    const isVine = decorItem.growKind === 'vine';
                    const isBloom = decorItem.growKind === 'bloom';
                    const mob = isMobileViewport();
                    const defaultEdgeSz = isVine
                        ? (mob ? 160 : (decorItem.defaultSize || 220))
                        : (isBloom
                            ? (mob ? 88 : (decorItem.defaultSize || 120))
                            : (isHanging
                                ? (mob ? 88 : 124)
                                : (isWeightedType
                                    ? (mob ? 72 : Math.min(128, Math.max(88, Math.round((decorItem.defaultSize || 145) * 0.78))))
                                    : (mob ? 56 : (decorItem.defaultSize || 80)))));
                    const sz = customSize || defaultEdgeSz;
                    return {
                        id: 'decor-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
                        file: decorItem.file,
                        spriteSheet: decorItem.spriteSheet || null,
                        bellaPose: decorItem.bellaPose || null,
                        bellaRow: typeof decorItem.bellaRow === 'number' ? decorItem.bellaRow : null,
                        garlandRow: typeof decorItem.garlandRow === 'number' ? decorItem.garlandRow : null,
                        growingRow: isGrowing ? decorItem.growingRow : null,
                        growingRows: isGrowing ? (decorItem.growingRows || 1) : null,
                        growingFrames: isGrowing ? (decorItem.growingFrames || 6) : null,
                        growKind: decorItem.growKind || null,
                        plantedAt: isGrowing ? Date.now() : null,
                        daysPerStage: isGrowing ? 3 : null,
                        name: decorItem.name,
                        category: decorItem.category,
                        folder: decorItem.folder || 'decorations',
                        xPercent: Number(Number(xPct).toFixed(2)),
                        yPx: Math.round(yVal),
                        size: sz,
                        flipped: false,
                        hanging: isHanging,
                        canBeWeighted: isWeightedType,
                        tall: Boolean(decorItem.tall),
                        aspectRatio: decorItem.aspectRatio || (isHanging ? 0.58 : null),
                        weightedSize: isWeightedType ? (decorItem.defaultSize || 145) : null
                    };
                };

                const placeInOrganizedSpot = () => {
                    const bookcaseEl = document.querySelector('.wooden-bookcase');
                    if (!bookcaseEl) return;
                    const isHanging = isHangingDecorItem(decorItem);
                    const isWeightedType = Boolean(decorItem.weighted);
                    let targetX = 82;
                    let targetY = 30;
                    let spotLabel = 'the shelf';

                    if (isHanging) {
                        // Hang from the underside of the crown molding or a shelf plank with a hook!
                        const secondShelfY = isMobileViewport() ? 292 : 370;
                        const firstShelfY = isMobileViewport() ? 18 : 28;
                        const hangCandidates = [
                            { x: isMobileViewport() ? 78 : 84, y: firstShelfY, label: 'Shelf 1 Hook' },
                            { x: isMobileViewport() ? 10 : 14, y: firstShelfY, label: 'Shelf 1 Left Hook' },
                            { x: isMobileViewport() ? 78 : 84, y: secondShelfY, label: 'Shelf 2 Hook' },
                            { x: 46, y: firstShelfY, label: 'Shelf 1 Center Hook' }
                        ];
                        const openHang = hangCandidates.find(c => !state.placedPlants.some(p => Math.abs(p.xPercent - c.x) < 9 && Math.abs((p.yPx || 0) - c.y) < 35))
                            || hangCandidates[state.placedPlants.length % hangCandidates.length];
                        targetX = openHang.x;
                        targetY = openHang.y;
                        spotLabel = openHang.label;
                    } else {
                        const bestSpot = pickBestOrganizedSpot(bookcaseEl, activeSpotFilter);
                        const mob = isMobileViewport();
                        const isVine = decorItem.growKind === 'vine';
                        const isBloom = decorItem.growKind === 'bloom';
                        const sz = isVine
                            ? (mob ? 160 : (decorItem.defaultSize || 220))
                            : (isBloom
                                ? (mob ? 88 : (decorItem.defaultSize || 120))
                                : (isWeightedType
                                    ? (mob ? 72 : Math.min(128, Math.max(88, Math.round((decorItem.defaultSize || 145) * 0.78))))
                                    : (mob ? 56 : (decorItem.defaultSize || bestSpot.defaultSize || 80))));
                        targetX = bestSpot.xPercent;
                        targetY = isVine
                            ? Math.round(bestSpot.surfaceY - sz * 0.24)
                            : bestSpot.surfaceY - sz;
                        spotLabel = bestSpot.label;
                    }

                    state.placedPlants.push(buildPlacedDecorRecord(targetX, targetY));
                    savePlacedPlants();
                    renderPlacedPlants(bookcaseEl);
                    const isCat = decorItem.category === 'cats' || (decorItem.name && decorItem.name.toLowerCase().includes('cat'));
                    if (window.SoundFx) window.SoundFx.play(isCat ? 'meow' : 'pop');
                };

                let touchMoved = false;
                let touchStartX = 0;
                let touchStartY = 0;
                let touchStartTime = 0;
                let mouseJustDragged = false;

                // Track touch gestures to prevent accidental placement while scrolling
                card.addEventListener('pointerdown', (e) => {
                    if (e.pointerType === 'touch') {
                        // DO NOT preventDefault! Allow native touch scrolling.
                        touchMoved = false;
                        touchStartX = e.clientX;
                        touchStartY = e.clientY;
                        touchStartTime = Date.now();

                        const onTouchMove = (moveEv) => {
                            if (Math.hypot(moveEv.clientX - touchStartX, moveEv.clientY - touchStartY) > 8) {
                                touchMoved = true;
                            }
                        };
                        const onTouchEnd = () => {
                            window.removeEventListener('pointermove', onTouchMove);
                            window.removeEventListener('pointerup', onTouchEnd);
                            window.removeEventListener('pointercancel', onTouchCancel);
                        };
                        const onTouchCancel = () => {
                            touchMoved = true;
                            onTouchEnd();
                        };

                        window.addEventListener('pointermove', onTouchMove, { passive: true });
                        window.addEventListener('pointerup', onTouchEnd, { passive: true });
                        window.addEventListener('pointercancel', onTouchCancel, { passive: true });
                        return;
                    }

                    // Mouse drag-and-drop to bookcase
                    if (e.pointerType === 'mouse') {
                        if (e.button !== 0) return;
                        e.preventDefault();

                        const startX = e.clientX;
                        const startY = e.clientY;
                        let isDragging = false;
                        let ghost = null;
                        const defaultSize = decorItem.weighted
                            ? Math.min(128, Math.max(88, Math.round((decorItem.defaultSize || 145) * 0.78)))
                            : (decorItem.defaultSize || 80);

                        const onMouseMove = (moveEv) => {
                            const dx = moveEv.clientX - startX;
                            const dy = moveEv.clientY - startY;
                            if (!isDragging && Math.hypot(dx, dy) > 6) {
                                isDragging = true;
                                mouseJustDragged = true;
                                ghost = document.createElement('img');
                                const cardCanvas = card.querySelector('canvas');
                                ghost.src = cardCanvas ? cardCanvas.toDataURL() : itemImgSrc;
                                ghost.className = 'plant-drag-ghost';
                                const ratio = decorItem.aspectRatio || (isHangingDecorItem(decorItem) ? 0.58 : 1);
                                ghost.style.width = `${Math.round(defaultSize * ratio)}px`;
                                ghost.style.height = `${defaultSize}px`;
                                document.body.appendChild(ghost);
                            }
                            if (isDragging && ghost) {
                                ghost.style.left = `${moveEv.clientX}px`;
                                ghost.style.top = `${moveEv.clientY}px`;
                            }
                        };

                        const onMouseUp = (upEv) => {
                            window.removeEventListener('pointermove', onMouseMove);
                            window.removeEventListener('pointerup', onMouseUp);
                            if (ghost) ghost.remove();
                            clearWeightedDropIndicator();

                            if (isDragging) {
                                const bookcaseEl = document.querySelector('.wooden-bookcase');
                                if (bookcaseEl) {
                                    const bcRect = bookcaseEl.getBoundingClientRect();
                                    const scale = getBookcaseScale(bookcaseEl);
                                    const inHorizontal = upEv.clientX >= bcRect.left - 30 && upEv.clientX <= bcRect.right + 30;
                                    const inVertical = upEv.clientY >= bcRect.top - 110 && upEv.clientY <= bcRect.bottom + 30;
                                    if (inHorizontal && inVertical) {
                                        const isHanging = isHangingDecorItem(decorItem);
                                        const ratio = decorItem.aspectRatio || (isHanging ? 0.58 : 1);
                                        const dispW = defaultSize * ratio;
                                        const rawX = upEv.clientX - bcRect.left - ((dispW / 2) * scale);
                                        const maxXPct = isMobileViewport() ? 82 : 92;
                                        const xPercent = Math.max(0, Math.min(maxXPct, (rawX / bcRect.width) * 100));
                                        const rawYPx = isHanging
                                            ? Math.round((upEv.clientY - bcRect.top - (12 * scale)) / scale)
                                            : Math.round((upEv.clientY - bcRect.top - (defaultSize * 0.5 * scale)) / scale);

                                        state.placedPlants.push(buildPlacedDecorRecord(xPercent, rawYPx, defaultSize));
                                        savePlacedPlants();
                                        renderPlacedPlants(bookcaseEl);
                                        const isCat = decorItem.category === 'cats' || (decorItem.name && decorItem.name.toLowerCase().includes('cat'));
                                        if (window.SoundFx) window.SoundFx.play(isCat ? 'meow' : 'pop');
                                    }
                                }
                                setTimeout(() => { mouseJustDragged = false; }, 100);
                            }
                        };

                        window.addEventListener('pointermove', onMouseMove);
                        window.addEventListener('pointerup', onMouseUp);
                    }
                });

                // Click event handles taps and clicks; ignores scrolls and mouse drags
                card.addEventListener('click', (e) => {
                    if (mouseJustDragged) {
                        e.preventDefault();
                        e.stopPropagation();
                        return;
                    }
                    if (touchMoved || (touchStartTime && (Date.now() - touchStartTime > 400))) {
                        e.preventDefault();
                        e.stopPropagation();
                        return;
                    }
                    placeInOrganizedSpot();
                });

                catalogGrid.appendChild(card);
            });
        }

        renderCatalogGrid();
    }

    // Dismiss pinned plant toolbar when clicking outside any placed plant
    document.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('.placed-plant')) {
            state.activePlantId = null;
            document.querySelectorAll('.placed-plant.is-active').forEach(el => el.classList.remove('is-active'));
        }
    });

    function getCatSheetImage(sheetFile, cb) {
        const key = sheetFile || 'bella_sheet.png';
        if (_catSheetCache[key] && _catSheetCache[key].complete && _catSheetCache[key].naturalWidth > 0) {
            cb(_catSheetCache[key]);
            return;
        }
        if (!_catSheetCache[key]) {
            const img = new Image();
            img.src = `assets/images/decorations/${key}`;
            _catSheetCache[key] = img;
        }
        _catSheetCache[key].addEventListener('load', () => cb(_catSheetCache[key]), { once: true });
    }

    function startGrowingPlantCanvas(canvas, wrap, plantData) {
        const sheetFile = plantData.spriteSheet || plantData.file || 'growing_plants_sheet.png';
        const rowIdx = plantData.growingRow ?? 0;
        const totalRows = plantData.growingRows || (sheetFile === 'growing_plants_sheet.png' ? 8 : 1);
        const totalFrames = plantData.growingFrames || 6;
        const daysPerStage = plantData.daysPerStage || 3;
        let previewStage = null;

        const getPlantedAt = () => plantData.plantedAt || Date.now();
        const getElapsedDays = () => Math.max(0, (Date.now() - getPlantedAt()) / (1000 * 60 * 60 * 24));

        const computeStage = () => {
            if (previewStage !== null) return previewStage;
            return Math.min(totalFrames - 1, Math.max(0, Math.floor(getElapsedDays() / daysPerStage)));
        };

        getCatSheetImage(sheetFile, (img) => {
            const ctx = canvas.getContext('2d');
            const cellW = img.width / totalFrames;
            const cellH = img.height / totalRows;
            const isLegacySheet = sheetFile === 'growing_plants_sheet.png';
            // Use crisp 2x retina backing canvas for new high-res growing sheets
            if (!isLegacySheet) {
                canvas.width = Math.round(cellW * 2);
                canvas.height = Math.round(cellH * 2);
            }
            const badgeEl = wrap.querySelector('.plant-growth-badge');

            const draw = () => {
                const st = computeStage();
                wrap.title = plantData.name;
                if (badgeEl) {
                    badgeEl.remove();
                }
                canvas.style.marginBottom = (isLegacySheet && st >= 3) ? '-10px' : '0px';
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.imageSmoothingEnabled = !isLegacySheet;
                if (!isLegacySheet) ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, st * cellW, rowIdx * cellH, cellW, cellH, 0, 0, canvas.width, canvas.height);
            };
            draw();

            const timer = setInterval(() => {
                if (!document.body.contains(canvas)) {
                    clearInterval(timer);
                    return;
                }
                if (previewStage === null) draw();
            }, 60000);

            wrap.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                previewStage = ((previewStage !== null ? previewStage : computeStage()) + 1) % totalFrames;
                if (window.SoundFx) window.SoundFx.play('pop');
                draw();
                showToast(`${plantData.name}: Stage ${previewStage + 1}/${totalFrames} preview`, 'info');
            });
        });
    }

    function startGarlandCanvasAnimation(canvas, rowIdx, tileAcross = false, targetWidth = 128) {
        let frame = 0;
        let lastFrameAt = 0;
        getCatSheetImage('fairy_lights_sheet.png', (img) => {
            const ctx = canvas.getContext('2d');
            const cellW = Math.floor(img.width / 6);
            const cellH = Math.floor(img.height / 7);
            if (tileAcross) {
                canvas.width = Math.max(300, targetWidth + 40);
                canvas.height = 44;
            }
            const draw = () => {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.imageSmoothingEnabled = false;
                if (tileAcross) {
                    const segW = 110;
                    const count = Math.ceil(canvas.width / segW);
                    for (let i = 0; i < count; i++) {
                        ctx.drawImage(img, frame * cellW, rowIdx * cellH, cellW, cellH, i * segW, 0, segW, 44);
                    }
                } else {
                    ctx.drawImage(img, frame * cellW, rowIdx * cellH, cellW, cellH, 0, 0, canvas.width, canvas.height);
                }
            };
            draw();
            const timer = setInterval(() => {
                if (!document.body.contains(canvas)) {
                    clearInterval(timer);
                    return;
                }
                const now = performance.now();
                if (now - lastFrameAt >= 280) {
                    lastFrameAt = now;
                    frame = (frame + 1) % 6;
                    draw();
                }
            }, 90);
        });
    }

    function startBellaSpriteAnimation(canvas, wrap, plantData) {
        const ANIMS = {
            idle:    { row: 0, frames: 6, fps: 3 },
            sit:     { row: 3, frames: 6, fps: 2.5 },
            sleep:   { row: 4, frames: 6, fps: 2 },
            play:    { row: 6, frames: 6, fps: 3.5 },
            stretch: { row: 7, frames: 6, fps: 2.5 }
        };
        const poseKey = (plantData && plantData.bellaPose && ANIMS[plantData.bellaPose])
            ? plantData.bellaPose
            : 'idle';
        const hasCustomRow = plantData && typeof plantData.bellaRow === 'number';
        const activeRow = hasCustomRow ? plantData.bellaRow : ANIMS[poseKey].row;
        const activeFps = hasCustomRow ? 2.5 : ANIMS[poseKey].fps;
        const activeFrames = 6;
        const sheetFile = (plantData && plantData.spriteSheet)
            || (plantData && plantData.file === 'marmi_preview.png' ? 'marmi_sheet.png' : 'bella_sheet.png');
        let frame = 0;
        let lastFrameAt = 0;

        getCatSheetImage(sheetFile, (img) => {
            const ctx = canvas.getContext('2d');
            const cellW = Math.floor(img.width / 6);
            const cellH = Math.floor(img.height / 8);

            const draw = () => {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.imageSmoothingEnabled = false;
                const yOffset = (!hasCustomRow && poseKey === 'sleep') ? 8 : 0;
                ctx.drawImage(img, frame * cellW, activeRow * cellH, cellW, cellH, 0, yOffset, canvas.width, canvas.height - yOffset);
            };
            draw();

            const tickTimer = setInterval(() => {
                if (!document.body.contains(canvas)) {
                    clearInterval(tickTimer);
                    return;
                }
                const now = performance.now();
                if (now - lastFrameAt >= 1000 / activeFps) {
                    lastFrameAt = now;
                    frame = (frame + 1) % activeFrames;
                    draw();
                }
            }, 90);

            wrap.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                if (window.SoundFx) window.SoundFx.play('meow');
            });
        });
    }

    function renderPlacedPlants(bookcaseEl) {
        if (!bookcaseEl) return;
        bookcaseEl.querySelectorAll('.placed-plant, .shelf-plant-spot-marker').forEach(el => el.remove());
        if (shouldHideDecorForPhoneBrowserPortrait()) return;

        // When the Cozy Greenhouse drawer is open, display interactive "+ Plant Spot" guide markers on unoccupied spots
        const trayDrawer = document.getElementById('plantTrayDrawer');
        const isGreenhouseOpen = trayDrawer && !trayDrawer.classList.contains('hidden');
        if (isGreenhouseOpen) {
            const spots = computeOrganizedPlantSpots(bookcaseEl);
            spots.forEach((spot) => {
                if (activeSpotFilter !== 'auto' && spot.category !== activeSpotFilter) return;
                const isOccupied = state.placedPlants.some(p => {
                    const pBottom = p.yPx + (p.size || 80);
                    return Math.abs(p.xPercent - spot.xPercent) < 8 && Math.abs(pBottom - spot.surfaceY) < 24;
                });
                if (isOccupied) return;

                const marker = document.createElement('div');
                marker.className = `shelf-plant-spot-marker ${targetedSpotId === spot.spotId ? 'is-targeted' : ''}`;
                marker.style.left = `${spot.xPercent}%`;
                marker.style.top = `${spot.surfaceY - 58}px`;
                marker.title = `Click to target ${spot.label} for your next decoration`;
                marker.innerHTML = `
                    <span class="text-xs leading-none">+</span>
                    <span>${escapeHtml(spot.label)}</span>
                `;
                marker.addEventListener('click', (e) => {
                    e.stopPropagation();
                    targetedSpotId = (targetedSpotId === spot.spotId) ? null : spot.spotId;
                    renderPlacedPlants(bookcaseEl);
                    if (targetedSpotId) {
                        showToast(`Selected "${spot.label}" — click any item above to place it here!`, 'success');
                    }
                });
                bookcaseEl.appendChild(marker);
            });
        }

        let reseatedAny = false;
        const doReseat = _reseatStackDecor;
        _reseatStackDecor = false;

        state.placedPlants.forEach((p) => {
            const size = p.size || 80;
            // Edge decor coordinates stay frozen unless missing, OR a book was just deleted from its stack
            if (typeof p.yPx !== 'number' || Number.isNaN(p.yPx)) {
                p.yPx = resolvePlantTopPx(bookcaseEl, p);
            } else if (doReseat && p.anchorType === 'stack') {
                const bays = bookcaseEl.querySelectorAll('.bookcase-bay');
                const bay = bays[Math.min(p.anchorShelfIdx ?? 0, Math.max(0, bays.length - 1))];
                const sgs = bay ? bay.querySelectorAll('.stack-group') : [];
                const sg = sgs[p.anchorStackIdx ?? 0];
                if (sg) {
                    const scale = getBookcaseScale(bookcaseEl);
                    const bcRect = bookcaseEl.getBoundingClientRect();
                    const sgRect = sg.getBoundingClientRect();
                    const newTopY = Math.round(((sgRect.top - bcRect.top) / scale) + 4 - size);
                    if (newTopY > p.yPx) {
                        p.yPx = newTopY;
                        reseatedAny = true;
                    }
                }
            }
            const wrap = document.createElement('div');
            const isNearTop = (typeof p.yPx === 'number' && p.yPx < 48);
            wrap.className = `placed-plant ${state.activePlantId === p.id ? 'is-active' : ''} ${isNearTop ? 'is-near-top' : ''}`;
            wrap.dataset.plantId = p.id;
            wrap.style.left = `${p.xPercent}%`;
            wrap.style.top = `${Math.round(p.yPx)}px`;
            wrap.title = `${p.name} (Click for controls, drag to move)`;

            const isHanging = isHangingDecorItem(p);
            const isVineGrowth = p.growKind === 'vine';
            const isBloomGrowth = p.growKind === 'bloom';
            const canToggleWeighted = Boolean(p.canBeWeighted) || (p.file && (p.file.startsWith('w_') || p.file === 'monstera_moss_pole.png'));
            const mob = isMobileViewport();
            const sizeCycle = isVineGrowth
                ? (mob ? [128, 160, 196] : [176, 220, 268])
                : (isBloomGrowth
                    ? (mob ? [72, 88, 108] : [96, 120, 148])
                    : (isHanging
                        ? (mob ? [72, 88, 108] : [104, 124, 148])
                        : (canToggleWeighted
                            ? (mob ? [58, 72, 92] : [88, 112, 138])
                            : (mob ? [46, 56, 68] : [64, 80, 96]))));
            const sizeLabel = size <= sizeCycle[0] ? 'S' : (size >= sizeCycle[2] ? 'L' : 'M');
            const itemImgSrc = getDecorImgSrc(p);
            const isGrowingPlant = typeof p.growingRow === 'number' || p.file === 'growing_plants_sheet.png';
            const isSpriteCat = !isGrowingPlant && (p.file === 'bella_preview.png' || p.file === 'marmi_preview.png' || p.file === 'bella_marmi_cozy_sheet.png' || (Boolean(p.spriteSheet) && typeof p.garlandRow !== 'number'));
            const isGarlandItem = !isGrowingPlant && (typeof p.garlandRow === 'number' || p.file === 'fairy_lights_sheet.png');
            if (isGrowingPlant) wrap.classList.add('is-growing-plant');
            if (isHanging) wrap.classList.add('is-hanging-plant');
            const effRatio = p.aspectRatio || (isVineGrowth ? 0.42 : (isBloomGrowth ? 0.73 : (isHanging ? 0.58 : 1)));

            wrap.innerHTML = `
                <div class="plant-action-bar">
                    ${isGrowingPlant ? `<span class="plant-growth-badge" title="Grows automatically in real-world days">Growing daily</span>` : ''}
                    ${canToggleWeighted ? `<button type="button" class="plant-ctrl-btn is-pill btn-to-weighted" title="Put inside shelf between books">Shelf</button>` : ''}
                    <button type="button" class="plant-ctrl-btn btn-flip" title="Flip horizontal">
                        <img src="assets/images/icons/reload.png" alt="Flip" class="w-3.5 h-3.5 pixel-art-img">
                    </button>
                    <button type="button" class="plant-ctrl-btn btn-size" title="Change size (S / M / L)">${sizeLabel}</button>
                    <button type="button" class="plant-ctrl-btn btn-del" title="Remove decoration">
                        <img src="assets/images/icons/close.png" alt="Remove" class="w-3 h-3 pixel-art-img">
                    </button>
                </div>
                ${isHanging ? `
                <div class="hanging-plant-hook" aria-hidden="true">
                    <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
                        <rect x="4" y="1.5" width="14" height="5.5" rx="2.2" fill="#d9ad50" stroke="#2d2218" stroke-width="1.6"/>
                        <circle cx="7.2" cy="4.2" r="1" fill="#2d2218"/>
                        <circle cx="14.8" cy="4.2" r="1" fill="#2d2218"/>
                        <path d="M11 7 L11 13.5 C11 17 15.5 17 15.5 14 C15.5 12.3 13.8 11.8 13 12.5" stroke="#2d2218" stroke-width="3.4" stroke-linecap="round"/>
                        <path d="M11 7 L11 13.5 C11 17 15.5 17 15.5 14 C15.5 12.3 13.8 11.8 13 12.5" stroke="#ecc76d" stroke-width="1.6" stroke-linecap="round"/>
                    </svg>
                </div>` : ''}
                ${isSpriteCat
                    ? `<canvas width="128" height="128" class="placed-plant-sprite ${p.flipped ? 'is-flipped' : ''}" style="width: ${Math.round(size * 1.2)}px; height: ${Math.round(size * 1.2)}px; margin-top: -${Math.round(size * 0.2)}px;"></canvas>`
                    : (isGrowingPlant
                        ? `<canvas width="${isVineGrowth ? 320 : 320}" height="${isVineGrowth ? 760 : 440}" class="placed-plant-sprite ${p.flipped ? 'is-flipped' : ''}" style="width: ${Math.round(size * effRatio)}px; height: ${size}px;"></canvas>`
                        : (isGarlandItem
                            ? `<canvas width="128" height="128" class="placed-plant-sprite ${p.flipped ? 'is-flipped' : ''}" style="width: ${size}px; height: ${size}px;"></canvas>`
                            : `<img src="${itemImgSrc}" alt="${escapeHtml(p.name)}" class="placed-plant-sprite ${p.flipped ? 'is-flipped' : ''}" style="width: ${Math.round(size * effRatio)}px; height: ${size}px;">`))
                }
            `;

            if (isSpriteCat) {
                const catCanvas = wrap.querySelector('canvas.placed-plant-sprite');
                if (catCanvas) startBellaSpriteAnimation(catCanvas, wrap, p);
            } else if (isGarlandItem) {
                const gCanvas = wrap.querySelector('canvas.placed-plant-sprite');
                if (gCanvas) startGarlandCanvasAnimation(gCanvas, p.garlandRow ?? 0, false);
            } else if (isGrowingPlant) {
                const gpCanvas = wrap.querySelector('canvas.placed-plant-sprite');
                if (gpCanvas) startGrowingPlantCanvas(gpCanvas, wrap, p);
            }

            // Sticky hover timer (650ms grace period so cursor never loses the bubble)
            let hoverTimer = null;
            wrap.addEventListener('mouseenter', () => {
                if (hoverTimer) {
                    clearTimeout(hoverTimer);
                    hoverTimer = null;
                }
                wrap.classList.add('is-hovered');
            });
            wrap.addEventListener('mouseleave', () => {
                hoverTimer = setTimeout(() => {
                    wrap.classList.remove('is-hovered');
                }, 650);
            });

            const spriteImg = wrap.querySelector('.placed-plant-sprite');

            const btnToWeighted = wrap.querySelector('.btn-to-weighted');
            if (btnToWeighted) {
                btnToWeighted.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const wRect = wrap.getBoundingClientRect();
                    const centerX = wRect.left + wRect.width / 2;
                    const centerY = wRect.top + wRect.height * 0.7;
                    const dropTarget = resolveWeightedDropTarget(centerX, centerY);
                    const targetShelfIdx = dropTarget ? dropTarget.shelfIdx : (typeof p.anchorShelfIdx === 'number' ? p.anchorShelfIdx : 0);
                    const targetBay = document.querySelector(`.bookcase-bay[data-shelf-idx="${targetShelfIdx}"]`);
                    const fallbackSlot = targetBay ? targetBay.querySelectorAll('[data-book-slot-idx]').length : 0;
                    const targetSlotIdx = dropTarget ? dropTarget.slotIndex : fallbackSlot;

                    state.placedPlants = state.placedPlants.filter(item => item.id !== p.id);
                    state.weightedDecor.push({
                        id: 'weighted-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
                        file: p.file,
                        name: p.name,
                        category: p.category,
                        folder: p.folder || 'decorations',
                        shelfIdx: targetShelfIdx,
                        slotIndex: targetSlotIdx,
                        size: p.weightedSize || (p.tall ? 180 : 145),
                        tall: Boolean(p.tall),
                        aspectRatio: p.aspectRatio || null,
                        flipped: Boolean(p.flipped)
                    });
                    savePlacedPlants();
                    saveWeightedDecor();
                    if (window.SoundFx) window.SoundFx.play('pop');
                    renderShelves();
                    showToast(`${p.name} tucked inside Shelf ${targetShelfIdx + 1}!`, 'success');
                });
            }

            // Flip button (updates in-place so bubble stays open right under cursor)
            const btnFlip = wrap.querySelector('.btn-flip');
            btnFlip.addEventListener('click', (e) => {
                e.stopPropagation();
                p.flipped = !p.flipped;
                state.activePlantId = p.id;
                wrap.classList.add('is-active');
                spriteImg.classList.toggle('is-flipped', p.flipped);
                savePlacedPlants();
            });

            // Size cycle button (updates in-place; hanging plants grow downward from their hook, pot plants grow upward)
            const btnSize = wrap.querySelector('.btn-size');
            btnSize.addEventListener('click', (e) => {
                e.stopPropagation();
                const oldSize = p.size || sizeCycle[1];
                const curIdx = sizeCycle.findIndex(s => Math.abs(s - oldSize) <= 6);
                const nextSize = sizeCycle[(curIdx === -1 ? 1 : curIdx + 1) % sizeCycle.length];
                const oldBottom = (typeof p.yPx === 'number' ? p.yPx : 0) + oldSize;
                p.size = nextSize;
                if (!isHanging && !isVineGrowth) {
                    p.yPx = Math.round(oldBottom - nextSize);
                }
                state.activePlantId = p.id;
                wrap.classList.add('is-active');

                wrap.style.top = `${p.yPx}px`;
                spriteImg.style.width = `${Math.round(nextSize * effRatio)}px`;
                spriteImg.style.height = `${nextSize}px`;
                btnSize.textContent = nextSize <= sizeCycle[0] ? 'S' : (nextSize >= sizeCycle[2] ? 'L' : 'M');
                savePlacedPlants();
            });

            // Delete button
            const btnDel = wrap.querySelector('.btn-del');
            btnDel.addEventListener('click', (e) => {
                e.stopPropagation();
                if (hoverTimer) clearTimeout(hoverTimer);
                state.placedPlants = state.placedPlants.filter(item => item.id !== p.id);
                if (state.activePlantId === p.id) state.activePlantId = null;
                savePlacedPlants();
                renderPlacedPlants(bookcaseEl);
            });

            // Dragging placed plant around the bookcase (or click to pin toolbar open)
            wrap.addEventListener('pointerdown', (e) => {
                if (state.decorLocked) return;
                if (e.target.closest('.plant-ctrl-btn')) return;
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                e.preventDefault();
                e.stopPropagation();

                // Pin this plant's adjustment bubble open
                document.querySelectorAll('.placed-plant.is-active').forEach(el => {
                    if (el !== wrap) el.classList.remove('is-active');
                });
                state.activePlantId = p.id;
                wrap.classList.add('is-active');

                const startX = e.clientX;
                const startY = e.clientY;
                let hasMoved = false;

                const wrapRect = wrap.getBoundingClientRect();
                const offsetX = e.clientX - wrapRect.left;
                const offsetY = e.clientY - wrapRect.top;
                const curSize = p.size || 80;

                const onPointerMove = (moveEv) => {
                    if (!hasMoved && Math.hypot(moveEv.clientX - startX, moveEv.clientY - startY) > 4) {
                        hasMoved = true;
                        wrap.classList.add('is-dragging');
                    }
                    if (!hasMoved) return;

                    const freshBcRect = bookcaseEl.getBoundingClientRect();
                    const scale = getBookcaseScale(bookcaseEl);
                    const rawX = moveEv.clientX - freshBcRect.left - offsetX;
                    const xPercent = Math.max(-2, Math.min(94, (rawX / freshBcRect.width) * 100));
                    const rawYPx = Math.round((moveEv.clientY - freshBcRect.top - offsetY) / scale);

                    p.xPercent = Number(xPercent.toFixed(2));
                    p.yPx = rawYPx;
                    wrap.style.left = `${p.xPercent}%`;
                    wrap.style.top = `${p.yPx}px`;
                };

                const onPointerUp = () => {
                    window.removeEventListener('pointermove', onPointerMove);
                    window.removeEventListener('pointerup', onPointerUp);
                    wrap.classList.remove('is-dragging');
                    if (hasMoved) {
                        Object.assign(p, computePlantAnchor(bookcaseEl, p.xPercent, p.yPx, curSize));
                        savePlacedPlants();
                    }
                };

                window.addEventListener('pointermove', onPointerMove);
                window.addEventListener('pointerup', onPointerUp);
            });

            bookcaseEl.appendChild(wrap);
        });
        if (reseatedAny) savePlacedPlants();
    }

    function getRibbonClass(book) {
        const prog = Math.round(book.reading_progress || 0);
        if (prog >= 100) return 'dangle-ribbon is-completed';
        if (prog > 0) return 'dangle-ribbon in-progress';
        return 'dangle-ribbon';
    }

    function computeBookSeed(book) {
        const seedStr = `${book.title || ''}-${book.author || ''}-${book.id || 0}`;
        let hash = 0;
        for (let i = 0; i < seedStr.length; i++) {
            hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);
            hash |= 0;
        }
        return Math.abs(hash);
    }

    // Refinement #1: Smart Title Wrapping & Automatic Font Scaling for Long Book Titles (Desktop, Tablet & Phone)
    function formatSpineTitle(raw) {
        const base = cleanTitle(raw);
        const stripped = base.split(':')[0].split('(')[0].trim();
        return stripped || base;
    }

    function formatSpineAuthor(raw) {
        const base = cleanAuthor(raw);
        const lower = base.toLowerCase();
        if (!base || lower === 'unknown' || lower === 'unknown author') return '';
        const parts = base.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
            const firstInitial = parts[0].replace(/[^a-zA-Z0-9]/g, '').charAt(0).toUpperCase();
            const lastName = parts[parts.length - 1];
            return firstInitial ? `${firstInitial}. ${lastName}` : lastName;
        }
        return base;
    }

    function getSmartSpineTitleStyle(title, spineWidth, spineHeight, isVertical = false) {
        const len = (title || '').length;
        const isCompact = spineHeight < 210;
        const isMobileSpine = spineWidth < 52;

        if (isVertical) {
            let fontSize = isMobileSpine ? '7.4px' : (isCompact ? '9.5px' : '10.5px');
            let lineClamp = 2;
            let letterSpacing = isMobileSpine ? '0.01em' : '0.03em';
            if (len <= 14) {
                fontSize = isMobileSpine ? '7.6px' : (isCompact ? '9.5px' : '10.8px');
                lineClamp = 2;
                letterSpacing = isMobileSpine ? '0.015em' : '0.03em';
            } else if (len <= 24) {
                fontSize = isMobileSpine ? '7.0px' : (isCompact ? '8.8px' : '9.8px');
                lineClamp = 2;
                letterSpacing = isMobileSpine ? '0.005em' : '0.02em';
            } else {
                fontSize = isMobileSpine ? '6.4px' : (isCompact ? '8px' : '8.8px');
                lineClamp = 2;
                letterSpacing = '0em';
            }
            return `font-size: ${fontSize}; -webkit-line-clamp: ${lineClamp}; letter-spacing: ${letterSpacing};`;
        }

        let fontSize = isMobileSpine ? '7.8px' : '10.2px';
        let lineClamp = isCompact ? 3 : 4;
        let letterSpacing = isMobileSpine ? '0.01em' : '0.025em';

        if (len <= 11) {
            fontSize = isMobileSpine ? '8.0px' : (spineWidth >= 60 ? '10.8px' : '10.2px');
            lineClamp = 3;
            letterSpacing = isMobileSpine ? '0.015em' : '0.03em';
        } else if (len <= 20) {
            fontSize = isMobileSpine ? '7.3px' : '9.4px';
            lineClamp = isCompact ? 3 : 4;
            letterSpacing = isMobileSpine ? '0.005em' : '0.02em';
        } else if (len <= 32) {
            fontSize = isMobileSpine ? '6.7px' : '8.5px';
            lineClamp = isCompact ? 4 : 5;
            letterSpacing = '0em';
        } else {
            fontSize = isMobileSpine ? '6.2px' : '7.8px';
            lineClamp = isCompact ? 4 : 5;
            letterSpacing = '0em';
        }

        return `font-size: ${fontSize}; -webkit-line-clamp: ${lineClamp}; letter-spacing: ${letterSpacing};`;
    }

    // Refinement #2 & #3: 10 Non-Stretched Fixed-Aspect SVG Vector Spine Ornament Archetypes
    function getVectorSpineMotifParts(motifIdx, palette, isCompact = false) {
        const s = palette.accent || '#78222b';
        const inner = palette.plaqueInnerStroke || s;
        const dot = palette.text || '#fffdf7';
        const m = ((motifIdx % 10) + 10) % 10;

        if (isCompact) {
            // Compact fixed-aspect caps for shorter spines standing on top of 1-2 book horizontal stacks
            const compactTop = `
                <svg viewBox="0 0 52 26" fill="none" preserveAspectRatio="xMidYMid meet">
                    <line x1="4" y1="4" x2="48" y2="4" stroke="${s}" stroke-width="1.6"/>
                    <polygon points="26,7 36,14 26,21 16,14" fill="none" stroke="${s}" stroke-width="1.5"/>
                    <circle cx="26" cy="14" r="1.6" fill="${dot}"/>
                    <line x1="4" y1="24" x2="48" y2="24" stroke="${s}" stroke-width="1.4"/>
                </svg>`;
            const compactBottom = `
                <svg viewBox="0 0 52 26" fill="none" preserveAspectRatio="xMidYMid meet">
                    <line x1="4" y1="2" x2="48" y2="2" stroke="${s}" stroke-width="1.4"/>
                    <polygon points="26,5 36,12 26,19 16,12" fill="none" stroke="${s}" stroke-width="1.5"/>
                    <circle cx="26" cy="12" r="1.6" fill="${dot}"/>
                    <line x1="4" y1="22" x2="48" y2="22" stroke="${s}" stroke-width="1.6"/>
                </svg>`;
            return {
                topSvg: compactTop,
                bottomSvg: compactBottom,
                plaqueClass: m % 2 === 0 ? 'plaque-rect' : 'plaque-medallion',
                lowerOrnamentSvg: ''
            };
        }

        switch (m) {
            case 0: // Archetype 1: Aztec Folk Cross & Framed Plaque
                return {
                    plaqueClass: 'plaque-rect',
                    lowerOrnamentSvg: '',
                    topSvg: `
                        <svg viewBox="0 0 52 46" fill="none" preserveAspectRatio="xMidYMid meet">
                            <line x1="4" y1="5" x2="48" y2="5" stroke="${s}" stroke-width="1.8"/>
                            <line x1="4" y1="9" x2="48" y2="9" stroke="${s}" stroke-width="1.8"/>
                            <polygon points="26,13 40,26 26,39 12,26" fill="none" stroke="${s}" stroke-width="1.8"/>
                            <line x1="17" y1="18" x2="35" y2="34" stroke="${s}" stroke-width="1.3"/>
                            <line x1="35" y1="18" x2="17" y2="34" stroke="${s}" stroke-width="1.3"/>
                            <line x1="4" y1="43" x2="48" y2="43" stroke="${s}" stroke-width="1.8"/>
                        </svg>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 46" fill="none" preserveAspectRatio="xMidYMid meet">
                            <line x1="4" y1="3" x2="48" y2="3" stroke="${s}" stroke-width="1.8"/>
                            <polygon points="26,7 40,20 26,33 12,20" fill="none" stroke="${s}" stroke-width="1.8"/>
                            <line x1="17" y1="12" x2="35" y2="28" stroke="${s}" stroke-width="1.3"/>
                            <line x1="35" y1="12" x2="17" y2="28" stroke="${s}" stroke-width="1.3"/>
                            <line x1="4" y1="37" x2="48" y2="37" stroke="${s}" stroke-width="1.8"/>
                            <line x1="4" y1="41" x2="48" y2="41" stroke="${s}" stroke-width="1.8"/>
                        </svg>`
                };

            case 1: // Archetype 2: Concentric Diamond Medallion
                return {
                    plaqueClass: 'plaque-medallion',
                    lowerOrnamentSvg: '',
                    topSvg: `
                        <svg viewBox="0 0 52 44" fill="none" preserveAspectRatio="xMidYMid meet">
                            <polygon points="26,6 43,22 26,38 9,22" fill="none" stroke="${s}" stroke-width="1.6"/>
                            <polygon points="26,12 37,22 26,32 15,22" fill="none" stroke="${inner}" stroke-width="1.2"/>
                            <circle cx="26" cy="22" r="2" fill="${dot}"/>
                        </svg>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 44" fill="none" preserveAspectRatio="xMidYMid meet">
                            <polygon points="26,6 43,22 26,38 9,22" fill="none" stroke="${s}" stroke-width="1.6"/>
                            <polygon points="26,12 37,22 26,32 15,22" fill="none" stroke="${inner}" stroke-width="1.2"/>
                            <circle cx="26" cy="22" r="2" fill="${dot}"/>
                        </svg>`
                };

            case 2: // Archetype 3: Vertical Barcode Ribs & Concentric Square Stamp
                return {
                    plaqueClass: 'plaque-double',
                    lowerOrnamentSvg: '',
                    topSvg: `
                        <svg viewBox="0 0 52 48" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.5">
                                <line x1="6" y1="4" x2="6" y2="22"/><line x1="10" y1="4" x2="10" y2="22"/>
                                <line x1="14" y1="4" x2="14" y2="22"/><line x1="18" y1="4" x2="18" y2="22"/>
                                <line x1="22" y1="4" x2="22" y2="22"/><line x1="26" y1="4" x2="26" y2="22"/>
                                <line x1="30" y1="4" x2="30" y2="22"/><line x1="34" y1="4" x2="34" y2="22"/>
                                <line x1="38" y1="4" x2="38" y2="22"/><line x1="42" y1="4" x2="42" y2="22"/>
                                <line x1="46" y1="4" x2="46" y2="22"/>
                                <line x1="3" y1="25" x2="49" y2="25" stroke-width="1.9"/>
                            </g>
                            <rect x="16" y="29" width="20" height="16" fill="none" stroke="${s}" stroke-width="1.5"/>
                            <rect x="21" y="33" width="10" height="8" fill="${s}"/>
                        </svg>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 48" fill="none" preserveAspectRatio="xMidYMid meet">
                            <rect x="16" y="3" width="20" height="16" fill="none" stroke="${s}" stroke-width="1.5"/>
                            <rect x="21" y="7" width="10" height="8" fill="${s}"/>
                            <g stroke="${s}" stroke-width="1.5">
                                <line x1="3" y1="23" x2="49" y2="23" stroke-width="1.9"/>
                                <line x1="6" y1="26" x2="6" y2="44"/><line x1="10" y1="26" x2="10" y2="44"/>
                                <line x1="14" y1="26" x2="14" y2="44"/><line x1="18" y1="26" x2="18" y2="44"/>
                                <line x1="22" y1="26" x2="22" y2="44"/><line x1="26" y1="26" x2="26" y2="44"/>
                                <line x1="30" y1="26" x2="30" y2="44"/><line x1="34" y1="26" x2="34" y2="44"/>
                                <line x1="38" y1="26" x2="38" y2="44"/><line x1="42" y1="26" x2="42" y2="44"/>
                                <line x1="46" y1="26" x2="46" y2="44"/>
                            </g>
                        </svg>`
                };

            case 3: // Archetype 4: Graduated Horizontal Rib Clusters
                return {
                    plaqueClass: 'plaque-open',
                    lowerOrnamentSvg: '',
                    topSvg: `
                        <svg viewBox="0 0 52 38" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.9" stroke-linecap="round">
                                <line x1="13" y1="8" x2="39" y2="8"/>
                                <line x1="10" y1="14" x2="42" y2="14"/>
                                <line x1="7" y1="20" x2="45" y2="20"/>
                                <line x1="10" y1="26" x2="42" y2="26"/>
                                <line x1="13" y1="32" x2="39" y2="32"/>
                            </g>
                        </svg>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 54" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.8" stroke-linecap="round">
                                <line x1="13" y1="5" x2="39" y2="5"/>
                                <line x1="10" y1="10" x2="42" y2="10"/>
                                <line x1="7" y1="15" x2="45" y2="15"/>
                                <line x1="10" y1="20" x2="42" y2="20"/>
                                <line x1="13" y1="25" x2="39" y2="25"/>
                                <line x1="13" y1="34" x2="39" y2="34"/>
                                <line x1="10" y1="39" x2="42" y2="39"/>
                                <line x1="7" y1="44" x2="45" y2="44"/>
                                <line x1="10" y1="49" x2="42" y2="49"/>
                            </g>
                        </svg>`
                };

            case 4: // Archetype 5: Vintage Oval Cameo & Filigree Scroll
                return {
                    plaqueClass: 'plaque-cameo',
                    lowerOrnamentSvg: '',
                    topSvg: `
                        <svg viewBox="0 0 52 36" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.6" fill="none">
                                <line x1="6" y1="7" x2="46" y2="7"/>
                                <path d="M12 20 C19 11, 21 25, 26 16 C31 25, 33 11, 40 20"/>
                                <circle cx="26" cy="16" r="1.8" fill="${s}"/>
                                <line x1="6" y1="29" x2="46" y2="29"/>
                            </g>
                        </svg>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 36" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.6" fill="none">
                                <line x1="6" y1="7" x2="46" y2="7"/>
                                <path d="M12 20 C19 11, 21 25, 26 16 C31 25, 33 11, 40 20"/>
                                <circle cx="26" cy="16" r="1.8" fill="${s}"/>
                                <line x1="6" y1="28" x2="46" y2="28"/>
                                <line x1="6" y1="32" x2="46" y2="32"/>
                            </g>
                        </svg>`
                };

            case 5: // Archetype 6: Ribbed Header & Diagonal Lattice Cross
                return {
                    plaqueClass: 'plaque-rect',
                    lowerOrnamentSvg: '',
                    topSvg: `
                        <svg viewBox="0 0 52 50" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.3">
                                <line x1="5" y1="5" x2="47" y2="5"/><line x1="5" y1="9" x2="47" y2="9"/>
                                <line x1="5" y1="13" x2="47" y2="13"/><line x1="5" y1="17" x2="47" y2="17"/>
                                <line x1="3" y1="21" x2="49" y2="21" stroke-width="1.8"/>
                                <line x1="11" y1="25" x2="41" y2="44" stroke-width="1.5"/>
                                <line x1="41" y1="25" x2="11" y2="44" stroke-width="1.5"/>
                                <line x1="3" y1="48" x2="49" y2="48" stroke-width="1.8"/>
                            </g>
                        </svg>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 50" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.3">
                                <line x1="3" y1="2" x2="49" y2="2" stroke-width="1.8"/>
                                <line x1="11" y1="6" x2="41" y2="25" stroke-width="1.5"/>
                                <line x1="41" y1="6" x2="11" y2="25" stroke-width="1.5"/>
                                <line x1="3" y1="29" x2="49" y2="29" stroke-width="1.8"/>
                                <line x1="5" y1="33" x2="47" y2="33"/><line x1="5" y1="37" x2="47" y2="37"/>
                                <line x1="5" y1="41" x2="47" y2="41"/><line x1="5" y1="45" x2="47" y2="45"/>
                            </g>
                        </svg>`
                };

            case 6: // Archetype 7: Radiating Folk Rhombus
                return {
                    plaqueClass: 'plaque-medallion',
                    lowerOrnamentSvg: '',
                    topSvg: `
                        <svg viewBox="0 0 52 46" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.5" fill="none">
                                <polygon points="26,9 41,23 26,37 11,23"/>
                                <polygon points="26,14 35,23 26,32 17,23"/>
                                <line x1="26" y1="3" x2="26" y2="9"/>
                                <line x1="26" y1="37" x2="26" y2="43"/>
                                <line x1="4" y1="23" x2="11" y2="23"/>
                                <line x1="41" y1="23" x2="48" y2="23"/>
                            </g>
                        </svg>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 46" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.5" fill="none">
                                <polygon points="26,9 41,23 26,37 11,23"/>
                                <polygon points="26,14 35,23 26,32 17,23"/>
                                <line x1="26" y1="3" x2="26" y2="9"/>
                                <line x1="26" y1="37" x2="26" y2="43"/>
                                <line x1="4" y1="23" x2="11" y2="23"/>
                                <line x1="41" y1="23" x2="48" y2="23"/>
                            </g>
                        </svg>`
                };

            case 7: // Archetype 8: Stamp Block & Calligraphic Teardrop Loop Knot
                return {
                    plaqueClass: 'plaque-stamp',
                    topSvg: `
                        <svg viewBox="0 0 52 20" fill="none" preserveAspectRatio="xMidYMid meet">
                            <line x1="6" y1="8" x2="46" y2="8" stroke="${s}" stroke-width="1.8"/>
                            <circle cx="26" cy="14" r="2" fill="${s}"/>
                        </svg>`,
                    lowerOrnamentSvg: `
                        <div class="vector-cap mt-1">
                            <svg viewBox="0 0 52 54" fill="none" preserveAspectRatio="xMidYMid meet">
                                <g stroke="${s}" stroke-width="2" fill="none" stroke-linecap="round">
                                    <path d="M26 8 C14 22, 14 36, 26 46 C38 36, 38 22, 26 8 Z"/>
                                    <path d="M26 19 C19 28, 19 37, 26 46 C33 37, 33 28, 26 19 Z"/>
                                    <line x1="26" y1="3" x2="26" y2="8"/>
                                    <line x1="26" y1="46" x2="26" y2="51"/>
                                </g>
                            </svg>
                        </div>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 20" fill="none" preserveAspectRatio="xMidYMid meet">
                            <circle cx="26" cy="6" r="2" fill="${s}"/>
                            <line x1="6" y1="13" x2="46" y2="13" stroke="${s}" stroke-width="1.8"/>
                        </svg>`
                };

            case 8: // Archetype 9: Recessed Arch Plaque & Celtic Figure-8 Braid
                return {
                    plaqueClass: 'plaque-arch',
                    topSvg: `
                        <svg viewBox="0 0 52 20" fill="none" preserveAspectRatio="xMidYMid meet">
                            <line x1="5" y1="7" x2="47" y2="7" stroke="${s}" stroke-width="1.8"/>
                            <line x1="9" y1="12" x2="43" y2="12" stroke="${s}" stroke-width="1.3"/>
                        </svg>`,
                    lowerOrnamentSvg: `
                        <div class="vector-cap mt-1">
                            <svg viewBox="0 0 52 52" fill="none" preserveAspectRatio="xMidYMid meet">
                                <g stroke="${s}" stroke-width="2" fill="none">
                                    <path d="M18 8 C13 19, 39 29, 34 40 C30 48, 22 48, 18 40 C13 29, 39 19, 34 8 Z"/>
                                    <path d="M34 8 C39 19, 13 29, 18 40 C22 48, 30 48, 34 40 C39 29, 13 19, 18 8 Z"/>
                                </g>
                            </svg>
                        </div>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 20" fill="none" preserveAspectRatio="xMidYMid meet">
                            <line x1="9" y1="8" x2="43" y2="8" stroke="${s}" stroke-width="1.3"/>
                            <line x1="5" y1="13" x2="47" y2="13" stroke="${s}" stroke-width="1.8"/>
                        </svg>`
                };

            default: // Archetype 10: Quatrefoil Floral Clover & Recessed Frame
                return {
                    plaqueClass: 'plaque-rect',
                    lowerOrnamentSvg: '',
                    topSvg: `
                        <svg viewBox="0 0 52 44" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.6" fill="none">
                                <circle cx="26" cy="19" r="7"/>
                                <circle cx="20.5" cy="19" r="4.5"/>
                                <circle cx="31.5" cy="19" r="4.5"/>
                                <circle cx="26" cy="13.5" r="4.5"/>
                                <circle cx="26" cy="24.5" r="4.5"/>
                                <line x1="5" y1="38" x2="47" y2="38"/>
                            </g>
                        </svg>`,
                    bottomSvg: `
                        <svg viewBox="0 0 52 44" fill="none" preserveAspectRatio="xMidYMid meet">
                            <g stroke="${s}" stroke-width="1.6" fill="none">
                                <line x1="5" y1="6" x2="47" y2="6"/>
                                <circle cx="26" cy="25" r="7"/>
                                <circle cx="20.5" cy="25" r="4.5"/>
                                <circle cx="31.5" cy="25" r="4.5"/>
                                <circle cx="26" cy="19.5" r="4.5"/>
                                <circle cx="26" cy="30.5" r="4.5"/>
                            </g>
                        </svg>`
                };
        }
    }

    // Refinement #4: Matching Vector Ornament End-Caps for Horizontal Stacked Books
    function getHorizontalStackEndcapSvg(motifIdx, palette) {
        const s = palette.accent || '#78222b';
        const inner = palette.plaqueInnerStroke || s;
        const dot = palette.text || '#fffdf7';
        const m = ((motifIdx % 5) + 5) % 5;

        if (m === 0) {
            // Folk Cross Diamond
            const svg = `
                <svg viewBox="0 0 24 24" fill="none">
                    <line x1="3" y1="3" x2="3" y2="21" stroke="${s}" stroke-width="1.6"/>
                    <polygon points="14,4 21,12 14,20 7,12" fill="none" stroke="${s}" stroke-width="1.5"/>
                    <line x1="10" y1="8" x2="18" y2="16" stroke="${s}" stroke-width="1.2"/>
                    <line x1="18" y1="8" x2="10" y2="16" stroke="${s}" stroke-width="1.2"/>
                </svg>`;
            return { leftSvg: svg, rightSvg: svg };
        } else if (m === 1) {
            // Concentric Diamond with Pearl Dot
            const svg = `
                <svg viewBox="0 0 24 24" fill="none">
                    <polygon points="12,3 21,12 12,21 3,12" fill="none" stroke="${s}" stroke-width="1.5"/>
                    <polygon points="12,7 17,12 12,17 7,12" fill="none" stroke="${inner}" stroke-width="1.1"/>
                    <circle cx="12" cy="12" r="1.6" fill="${dot}"/>
                </svg>`;
            return { leftSvg: svg, rightSvg: svg };
        } else if (m === 2) {
            // Concentric Squares
            const svg = `
                <svg viewBox="0 0 24 24" fill="none">
                    <rect x="4" y="4" width="16" height="16" fill="none" stroke="${s}" stroke-width="1.5"/>
                    <rect x="7.5" y="7.5" width="9" height="9" fill="none" stroke="${s}" stroke-width="1.2"/>
                    <rect x="10" y="10" width="4" height="4" fill="${s}"/>
                </svg>`;
            return { leftSvg: svg, rightSvg: svg };
        } else if (m === 3) {
            // Vintage Oval Cameo Medallion
            const svg = `
                <svg viewBox="0 0 24 24" fill="none">
                    <ellipse cx="12" cy="12" rx="7" ry="9" fill="${palette.plaqueSolid || s}" stroke="${s}" stroke-width="1.5"/>
                    <ellipse cx="12" cy="12" rx="4.5" ry="6.5" fill="none" stroke="${inner}" stroke-width="1"/>
                </svg>`;
            return { leftSvg: svg, rightSvg: svg };
        } else {
            // Quatrefoil Clover
            const svg = `
                <svg viewBox="0 0 24 24" fill="none">
                    <g stroke="${s}" stroke-width="1.4" fill="none">
                        <circle cx="12" cy="12" r="4.5"/>
                        <circle cx="8.5" cy="12" r="3"/>
                        <circle cx="15.5" cy="12" r="3"/>
                        <circle cx="12" cy="8.5" r="3"/>
                        <circle cx="12" cy="15.5" r="3"/>
                    </g>
                </svg>`;
            return { leftSvg: svg, rightSvg: svg };
        }
    }

    // Creates an individual book item on the shelf (or standing on top of a 1-2 book bottom stack)
    function createDoodleBook(book, theme, customDimensions = null, slotIdx = 0) {
        const item = document.createElement('div');
        const rawStyle = book.spine_style || 'spine';
        const style = customDimensions ? 'spine' : (rawStyle === 'top-spine' ? 'spine' : rawStyle);
        const palette = theme || coverThemes[0];
        const color = palette.bg;
        const displayTitle = cleanTitle(book.title);
        const displayAuthor = cleanAuthor(book.author);
        const ribbonClass = getRibbonClass(book);

        item.className = `doodle-book ${style === 'leaning' ? 'is-leaning' : ''}`;
        if (book && book.id !== undefined) item.dataset.bookId = String(book.id);

        if (style === 'front') {
            // Front-Facing Cover
            item.innerHTML = `
                <div class="hover-tooltip">${escapeHtml(displayTitle)}</div>
                <div class="book-front-cover">
                    <div class="${ribbonClass}" style="background-color: ${palette.ribbon};"></div>
                    <span class="text-xs font-bold uppercase tracking-wide bg-black/60 px-2 py-0.5 rounded text-white self-start backdrop-blur-sm shadow-sm z-10">${escapeHtml(book.file_type || 'epub')}</span>
                    
                    ${book.cover_url ? '' : `
                    <div class="bg-[#fffdf7] border-2 border-[#2c221e] p-2.5 rounded-md text-[#2c221e] z-10 my-auto shadow-sm text-center">
                        <h4 class="font-lora font-bold text-xs line-clamp-3 leading-snug">${escapeHtml(displayTitle)}</h4>
                        <div class="w-8 h-[1px] bg-[#2c221e]/30 mx-auto my-1.5"></div>
                        <p class="font-lora italic text-[10px] text-[#5c4a3e] truncate">${escapeHtml(displayAuthor)}</p>
                    </div>
                    `}
                </div>
            `;

            const frontCoverEl = item.querySelector('.book-front-cover');
            if (book.cover_url) {
                frontCoverEl.style.backgroundImage = `url("${book.cover_url}")`;
                frontCoverEl.style.backgroundColor = '#2c221e';
            } else {
                frontCoverEl.style.backgroundColor = color;
                frontCoverEl.style.color = palette.text;
            }
        } else {
            // Vector Book Spine (Standing, Leaning, or Standing on top of a 1-2 book stack)
            const metrics = getBookSpineMetrics(book);
            const spineWidth = customDimensions ? customDimensions.width : metrics.width;
            const height = customDimensions ? customDimensions.height : metrics.height;
            const isCompact = height < 218;

            if (palette.spineImage) {
                const spineTitle = formatSpineTitle(book.title);
                const spineAuthor = formatSpineAuthor(book.author);
                const titleStyle = getSmartSpineTitleStyle(spineTitle, spineWidth, height, true);
                item.innerHTML = `
                    <div class="hover-tooltip">${escapeHtml(displayTitle)}</div>
                    <div class="book-body is-illustrated select-none" style="
                        width: ${spineWidth}px;
                        height: ${height}px;
                        color: ${palette.text};
                    ">
                        <div class="${ribbonClass}" style="background: ${palette.ribbon};"></div>
                        <img src="${palette.spineImage}" alt="" class="illustrated-spine-img" draggable="false">
                        <div class="illustrated-spine-label" style="top: ${palette.labelTop || '50%'};">
                            <span class="spine-title-text" style="${titleStyle}; color: ${palette.text};">${escapeHtml(spineTitle)}</span>
                            ${spineAuthor ? `<span class="spine-author-text" style="color: ${palette.subText || palette.text};">${escapeHtml(spineAuthor)}</span>` : ''}
                        </div>
                    </div>
                `;
            } else {
                const titleStyle = getSmartSpineTitleStyle(displayTitle, spineWidth, height, false);
                // Mix-and-match motif index so adjacent books never duplicate color OR ornament archetype
                const seed = computeBookSeed(book);
                const motifIdx = (slotIdx * 3 + (seed % 3)) % 10;
                const motifParts = getVectorSpineMotifParts(motifIdx, palette, isCompact);

                // For solid contrast stamp/cameo plaques, ensure text color contrasts against plaqueBg
                const plaqueTextColor = (motifParts.plaqueClass === 'plaque-stamp')
                    ? '#fffdf7'
                    : palette.text;
                const plaqueSubTextColor = (motifParts.plaqueClass === 'plaque-stamp')
                    ? '#fde68a'
                    : (palette.subText || palette.text);

                item.innerHTML = `
                    <div class="hover-tooltip">${escapeHtml(displayTitle)}</div>
                    <div class="book-body select-none" style="
                        width: ${spineWidth}px;
                        height: ${height}px;
                        background-color: ${color};
                        color: ${palette.text};
                        --spine-bg: ${color};
                        --plaque-bg: ${palette.plaqueBg};
                        --plaque-stroke: ${palette.plaqueStroke || palette.accent};
                        --plaque-inner-stroke: ${palette.plaqueInnerStroke || palette.accent};
                    ">
                        <div class="${ribbonClass}" style="background: ${palette.ribbon};"></div>
                        <div class="vector-cap vector-cap-top">${motifParts.topSvg}</div>
                        <div class="vector-center-zone">
                            <div class="vector-plaque ${motifParts.plaqueClass}" style="color: ${plaqueTextColor};">
                                <span class="spine-title-text" style="${titleStyle}">${escapeHtml(displayTitle)}</span>
                                <div class="spine-divider" style="background: ${palette.plaqueStroke || palette.accent};"></div>
                                <div class="spine-author-frame">
                                    <span class="spine-author-text" style="color: ${plaqueSubTextColor};">${escapeHtml(displayAuthor)}</span>
                                </div>
                            </div>
                            ${motifParts.lowerOrnamentSvg || ''}
                        </div>
                        <div class="vector-cap vector-cap-bottom">${motifParts.bottomSvg}</div>
                    </div>
                `;
            }
        }

        item.addEventListener('click', () => openBookModal(book, palette));
        return item;
    }

    // Creates a stack column:
    // - Up to 8 horizontal books stacked all the way to the top border of the shelf
    // - Or 1-2 horizontal books at the bottom with spine-facing books standing directly on top of them!
    function createStackedBooksGroup(stackGroup, baseThemeIdx) {
        const { bottomBooks, topSpines } = stackGroup;
        const wrap = document.createElement('div');
        wrap.className = 'stack-group';
        const offsets = [-1.5, 1.5, -1, 2, -0.5, 1, -1.5, 0.5];

        // If there are standing spine-facing books resting on top of the 1-2 bottom stacked books, render them above the horizontal base
        if (topSpines && topSpines.length > 0) {
            const vm = getViewportShelfMetrics();
            const topRow = document.createElement('div');
            topRow.className = 'stack-top-spines';
            const maxTopSpineHeight = vm.maxTopSpineBaseH - (bottomBooks.length * vm.stackLayerPitch);

            topSpines.forEach((tb, idx) => {
                const slotIdx = baseThemeIdx + bottomBooks.length + idx;
                const theme = getBookStyle(slotIdx, tb);
                const naturalMetrics = getBookSpineMetrics(tb);
                const topSpineWidth = Math.min(vm.topSpineMaxW, Math.max(vm.topSpineMinW, naturalMetrics.width - 8));
                const topSpineHeight = Math.min(maxTopSpineHeight, maxTopSpineHeight - ((idx * 6) % 12));
                topRow.appendChild(createDoodleBook(tb, theme, { width: topSpineWidth, height: topSpineHeight }, slotIdx));
            });

            wrap.appendChild(topRow);
        }

        // Render the horizontal stacked books at the bottom (with matching illustrated spines or vector colors)
        bottomBooks.forEach((b, i) => {
            const slotIdx = baseThemeIdx + i;
            const palette = getBookStyle(slotIdx, b);
            const color = palette.bg;
            const displayTitle = cleanTitle(b.title);
            const displayAuthor = cleanAuthor(b.author);
            const offsetX = offsets[i % offsets.length];

            const layer = document.createElement('div');
            layer.className = 'doodle-book';
            if (b && b.id !== undefined) layer.dataset.bookId = String(b.id);
            if (palette.spineImage) {
                const stackImg = palette.stackImage || palette.spineImage.replace('.png', '_h.png');
                const stackTitle = formatSpineTitle(b.title);
                const stackAuthor = formatSpineAuthor(b.author);
                layer.innerHTML = `
                    <div class="hover-tooltip">${escapeHtml(displayTitle)}</div>
                    <div class="stack-layer is-illustrated select-none" style="color: ${palette.text}; transform: translateX(${offsetX}px);">
                        <img src="${stackImg}" alt="" class="illustrated-stack-img" draggable="false">
                        <div class="illustrated-stack-label">
                            <div class="font-lora font-bold text-[9px] sm:text-[9.5px] leading-tight truncate" style="color: ${palette.text};">${escapeHtml(stackTitle)}</div>
                            ${stackAuthor ? `<div class="font-lora italic text-[7.5px] sm:text-[8px] leading-tight truncate" style="color: ${palette.subText || palette.text};">${escapeHtml(stackAuthor)}</div>` : ''}
                        </div>
                    </div>
                `;
            } else {
                const endcaps = getHorizontalStackEndcapSvg(slotIdx, palette);
                layer.innerHTML = `
                    <div class="hover-tooltip">${escapeHtml(displayTitle)}</div>
                    <div class="stack-layer select-none" style="background-color: ${color}; color: ${palette.text}; transform: translateX(${offsetX}px);">
                        <div class="stack-vector-endcap">${endcaps.leftSvg}</div>
                        <div class="flex-1 px-1.5 text-center overflow-hidden">
                            <div class="font-lora font-bold text-[10px] sm:text-[10.5px] leading-tight truncate" style="color: ${palette.text};">${escapeHtml(displayTitle)}</div>
                            <div class="font-lora italic text-[8px] sm:text-[8.5px] leading-tight truncate" style="color: ${palette.subText || palette.text};">${escapeHtml(displayAuthor)}</div>
                        </div>
                        <div class="stack-vector-endcap">${endcaps.rightSvg}</div>
                    </div>
                `;
            }
            layer.addEventListener('click', () => openBookModal(b, palette));
            wrap.appendChild(layer);
        });

        return wrap;
    }

    // --- Pop-Out Book Modal ---

    function updateFavoriteButtonUI(isFav) {
        if (!btnToggleFavorite || !favoriteBtnText) return;
        const favIconImg = document.getElementById('modalFavoriteIconImg');
        if (isFav) {
            btnToggleFavorite.className = 'hand-btn hand-btn-sm bg-[#f2cc8f] text-[#2c221e] text-xs font-bold py-1 px-3 flex items-center gap-1.5';
            favoriteBtnText.innerText = 'Favorited';
            if (favIconImg) favIconImg.src = 'assets/images/icons/star_large.png';
            if (modalShelfBadge) modalShelfBadge.innerText = 'In Favorites';
        } else {
            btnToggleFavorite.className = 'hand-btn hand-btn-sm bg-white text-[#2c221e] text-xs font-bold py-1 px-3 flex items-center gap-1.5 hover:bg-[#fff9e6] transition-colors';
            favoriteBtnText.innerText = 'Mark as Favorite';
            if (favIconImg) favIconImg.src = 'assets/images/icons/star.png';
            if (modalShelfBadge) modalShelfBadge.innerText = 'Shelf: Currently Reading';
        }
    }

    function renderSpineColorSwatches(book, currentTheme) {
        const swatchContainer = document.getElementById('spineColorSwatches');
        const labelEl = document.getElementById('selectedPaletteLabel');
        if (!swatchContainer) return;

        swatchContainer.innerHTML = '';
        const activePaletteName = book.palette_name || '';

        if (labelEl) {
            labelEl.innerText = activePaletteName ? `${activePaletteName}` : `Auto Varied (${currentTheme ? currentTheme.name : 'Default'})`;
        }

        // "Auto" pill button so user can reset to automatic varied shelf rotation
        const autoBtn = document.createElement('button');
        autoBtn.type = 'button';
        autoBtn.className = `px-2.5 py-1 md:px-2 md:py-0.5 text-[11px] md:text-[10px] font-bold rounded-full border-2 border-[#2c221e] transition-transform ${
            !activePaletteName ? 'bg-[#2c221e] text-[#fffdf7] scale-105' : 'bg-[#fffdf7] text-[#2c221e] hover:bg-[#f4e8d6]'
        }`;
        autoBtn.innerText = 'Auto';
        autoBtn.title = 'Automatically vary spine color across the shelf';
        autoBtn.addEventListener('click', async () => {
            book.palette_name = '';
            book.custom_spine_color = false;
            await window.storageEngine.updateBook(book.id, {
                palette_name: '',
                custom_spine_color: false
            });
            renderShelves();
            renderSpineColorSwatches(book, currentTheme);
            showToast('Set spine color to Auto Varied', 'success');
        });
        swatchContainer.appendChild(autoBtn);

        const selectPalette = async (pal) => {
            book.palette_name = pal.name;
            book.spine_color = pal.bg;
            book.custom_spine_color = true;
            if (!book.cover_url && modalCover) {
                modalCover.style.backgroundColor = pal.bg;
            }
            await window.storageEngine.updateBook(book.id, {
                palette_name: pal.name,
                spine_color: pal.bg,
                custom_spine_color: true
            });
            renderShelves();
            renderSpineColorSwatches(book, pal);
            showToast(`Spine style set to ${pal.name}!`, 'success');
        };

        bookPalette.forEach((pal) => {
            const isSelected = activePaletteName === pal.name;
            const sw = document.createElement('button');
            sw.type = 'button';
            sw.title = pal.name;
            sw.className = `w-6 h-11 rounded border-2 border-[#2c221e] bg-[#fffdf7] overflow-hidden p-0.5 flex items-center justify-center transition-transform ${
                isSelected ? 'ring-2 ring-offset-1 ring-[#2c221e] scale-110' : 'hover:scale-105'
            }`;
            sw.innerHTML = `<img src="${pal.spineImage}" alt="${escapeHtml(pal.name)}" class="w-full h-full object-contain pointer-events-none">`;
            sw.addEventListener('click', () => selectPalette(pal));
            swatchContainer.appendChild(sw);
        });
    }

    async function openBookModal(book, theme) {
        state.selectedBook = book;
        const displayTitle = cleanTitle(book.title);
        const displayAuthor = cleanAuthor(book.author);

        if (book.cover_url) {
            modalCover.style.backgroundImage = `url("${book.cover_url}")`;
            modalCover.style.backgroundColor = '#2c221e';
            if (modalCoverTitleBox) modalCoverTitleBox.classList.add('hidden');
        } else {
            modalCover.style.backgroundImage = 'none';
            modalCover.style.backgroundColor = theme ? theme.bg : (book.spine_color || '#E5A93C');
            if (modalCoverTitleBox) modalCoverTitleBox.classList.remove('hidden');
        }

        if (modalEmoji) modalEmoji.innerText = '';
        const shellMode = Boolean(book.is_shell || !book.file_blob);
        modalFileType.innerText = shellMode ? 'SHELL' : (book.file_type || 'epub');
        const shellBadge = document.getElementById('modalShellBadge');
        const openTxt = document.getElementById('openReaderBtnText');
        const offloadBtn = document.getElementById('btnOffloadBook');
        if (shellBadge) shellBadge.classList.toggle('hidden', !shellMode);
        if (openTxt) openTxt.innerText = shellMode ? 'Re-attach File' : 'Open & Read';
        if (offloadBtn) offloadBtn.classList.toggle('hidden', shellMode);
        modalBookTitle.innerText = displayTitle;
        modalBookAuthor.innerText = displayAuthor;

        modalDetailTitle.innerText = displayTitle;
        modalDetailAuthor.innerText = "by " + displayAuthor;

        const isFav = book.is_favorite === true || book.shelf_id === 2;
        updateFavoriteButtonUI(isFav);

        // Want to Read toggle inside Book Detail Card
        const btnToggleWantRead = document.getElementById('btnToggleWantRead');
        const wantReadText = document.getElementById('wantReadBtnText');
        const syncWantReadUI = (isWant) => {
            if (!btnToggleWantRead) return;
            btnToggleWantRead.className = isWant
                ? 'hand-btn hand-btn-sm bg-[#e2f0cb] text-[#2d4222] text-xs font-bold py-1 px-2 flex items-center gap-1'
                : 'hand-btn hand-btn-sm bg-white text-xs font-bold py-1 px-2 flex items-center gap-1 hover:bg-[#eef6ef] transition-colors';
            if (wantReadText) wantReadText.innerText = isWant ? 'Wanting ✓' : 'Want to Read';
        };
        syncWantReadUI(book.want_to_read === true);
        if (btnToggleWantRead && !btnToggleWantRead.dataset.bound) {
            btnToggleWantRead.dataset.bound = '1';
            btnToggleWantRead.addEventListener('click', async () => {
                if (!state.selectedBook) return;
                const nextWant = !(state.selectedBook.want_to_read === true);
                state.selectedBook.want_to_read = nextWant;
                await window.storageEngine.updateBook(state.selectedBook.id, { want_to_read: nextWant });
                syncWantReadUI(nextWant);
                if (window.SoundFx) window.SoundFx.play('pop');
                showToast(nextWant ? 'Added to Want to Read!' : 'Removed from Want to Read', 'success');
            });
        }

        // Custom Reading List membership chips inside Book Detail Card
        const customListsContainer = document.getElementById('modalCustomListsContainer');
        const btnOpenListsFromModal = document.getElementById('btnOpenListsFromModal');
        if (btnOpenListsFromModal && !btnOpenListsFromModal.dataset.bound) {
            btnOpenListsFromModal.dataset.bound = '1';
            btnOpenListsFromModal.addEventListener('click', () => {
                readModal.classList.remove('active');
                openReadingListsModal('custom');
            });
        }
        const renderModalCustomLists = () => {
            if (!customListsContainer || !state.selectedBook) return;
            const lists = loadCustomReadingLists();
            customListsContainer.innerHTML = '';
            if (lists.length === 0) {
                customListsContainer.innerHTML = '<span class="text-[11px] text-[#8c786c] italic">No custom lists yet — click Manage Lists to create one.</span>';
                return;
            }
            lists.forEach(l => {
                const inList = (l.bookIds || []).some(id => String(id) === String(state.selectedBook.id));
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = `hand-btn hand-btn-sm text-[11px] font-bold px-2.5 py-0.5 ${inList ? 'bg-[#f2cc8f] text-[#2c221e]' : 'bg-white text-[#5a483d]'}`;
                chip.textContent = `${inList ? '✓ ' : '+ '}${l.name}`;
                chip.addEventListener('click', () => {
                    const updated = loadCustomReadingLists().map(item => {
                        if (item.id === l.id) {
                            const ids = (item.bookIds || []).map(String);
                            const bid = String(state.selectedBook.id);
                            item.bookIds = ids.includes(bid) ? ids.filter(x => x !== bid) : [...ids, bid];
                        }
                        return item;
                    });
                    saveCustomReadingLists(updated);
                    if (window.SoundFx) window.SoundFx.play('pop');
                    renderModalCustomLists();
                });
                customListsContainer.appendChild(chip);
            });
        };
        renderModalCustomLists();

        const prog = Math.round(book.reading_progress || 0);
        modalProgText.innerText = `${prog}% completed`;
        modalProgFill.style.width = `${prog}%`;

        // Highlight active style button
        const curStyle = book.spine_style || 'spine';
        document.querySelectorAll('.btn-spine-style').forEach(b => {
            if (b.dataset.style === curStyle) {
                b.className = 'btn-spine-style hand-btn hand-btn-sm hand-btn-terracotta text-white';
            } else {
                b.className = 'btn-spine-style hand-btn hand-btn-sm bg-white';
            }
        });

        // Target Shelf selector inside Book Detail Card
        const shelfSelect = document.getElementById('modalTargetShelfSelect');
        if (shelfSelect) {
            shelfSelect.value = typeof book.preferred_shelf_idx === 'number' ? String(book.preferred_shelf_idx) : 'auto';
            if (!shelfSelect.dataset.bound) {
                shelfSelect.dataset.bound = '1';
                shelfSelect.addEventListener('change', async () => {
                    if (!state.selectedBook) return;
                    const val = shelfSelect.value === 'auto' ? null : parseInt(shelfSelect.value, 10);
                    state.selectedBook.preferred_shelf_idx = val;
                    await window.storageEngine.updateBook(state.selectedBook.id, { preferred_shelf_idx: val });
                    if (window.SoundFx) window.SoundFx.play('pop');
                    showToast(val === null ? 'Shelf placement set to Auto' : `Pinned to Shelf ${val + 1}`, 'success');
                    renderShelves();
                });
            }
        }

        renderSpineColorSwatches(book, theme);

        // Reset inline edit form on every modal open
        const editMetaForm = document.getElementById('modalEditMetaForm');
        const btnToggleEditMeta = document.getElementById('btnToggleEditMeta');
        const editTitleInput = document.getElementById('editMetaTitleInput');
        const editAuthorInput = document.getElementById('editMetaAuthorInput');
        const btnSaveMetaEdit = document.getElementById('btnSaveMetaEdit');
        const btnCancelMetaEdit = document.getElementById('btnCancelMetaEdit');
        if (editMetaForm) editMetaForm.classList.add('hidden');
        if (editTitleInput) editTitleInput.value = displayTitle;
        if (editAuthorInput) editAuthorInput.value = displayAuthor;
        if (btnToggleEditMeta && !btnToggleEditMeta.dataset.bound) {
            btnToggleEditMeta.dataset.bound = '1';
            btnToggleEditMeta.addEventListener('click', () => {
                if (!state.selectedBook) return;
                const form = document.getElementById('modalEditMetaForm');
                const tIn = document.getElementById('editMetaTitleInput');
                const aIn = document.getElementById('editMetaAuthorInput');
                if (tIn) tIn.value = cleanTitle(state.selectedBook.title);
                if (aIn) aIn.value = cleanAuthor(state.selectedBook.author);
                if (form) form.classList.toggle('hidden');
            });
        }
        if (btnCancelMetaEdit && !btnCancelMetaEdit.dataset.bound) {
            btnCancelMetaEdit.dataset.bound = '1';
            btnCancelMetaEdit.addEventListener('click', () => {
                const form = document.getElementById('modalEditMetaForm');
                if (form) form.classList.add('hidden');
            });
        }
        if (btnSaveMetaEdit && !btnSaveMetaEdit.dataset.bound) {
            btnSaveMetaEdit.dataset.bound = '1';
            btnSaveMetaEdit.addEventListener('click', async () => {
                if (!state.selectedBook) return;
                const tIn = document.getElementById('editMetaTitleInput');
                const aIn = document.getElementById('editMetaAuthorInput');
                const newTitle = (tIn ? tIn.value.trim() : '') || state.selectedBook.title;
                const newAuthor = (aIn ? aIn.value.trim() : '') || 'Unknown Author';
                await window.storageEngine.updateBook(state.selectedBook.id, { title: newTitle, author: newAuthor });
                state.selectedBook.title = newTitle;
                state.selectedBook.author = newAuthor;
                modalBookTitle.innerText = newTitle;
                modalBookAuthor.innerText = newAuthor;
                modalDetailTitle.innerText = newTitle;
                modalDetailAuthor.innerText = 'by ' + newAuthor;
                const form = document.getElementById('modalEditMetaForm');
                if (form) form.classList.add('hidden');
                if (window.SoundFx) window.SoundFx.play('confirm');
                showToast('Book details updated!', 'success');
                await fetchBooks();
            });
        }

        if (window.SoundFx) window.SoundFx.play('pop');
        readModal.classList.add('active');
    }

    // --- Utilities ---

    function cleanTitle(raw) {
        if (!raw) return 'Untitled';
        return raw
            .replace(/\.[^/.]+$/, "")
            .replace(/[_-]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function cleanAuthor(raw) {
        if (!raw || raw.toLowerCase() === 'unknown') return 'Unknown Author';
        return raw.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    }

    function isLightColor(color) {
        if (!color) return false;
        const c = color.trim();
        let r = 0, g = 0, b = 0;
        if (c.startsWith('#')) {
            const hex = c.slice(1);
            if (hex.length === 3) {
                r = parseInt(hex[0] + hex[0], 16);
                g = parseInt(hex[1] + hex[1], 16);
                b = parseInt(hex[2] + hex[2], 16);
            } else if (hex.length >= 6) {
                r = parseInt(hex.slice(0, 2), 16);
                g = parseInt(hex.slice(2, 4), 16);
                b = parseInt(hex.slice(4, 6), 16);
            }
        } else if (c.startsWith('rgb')) {
            const match = c.match(/\d+/g);
            if (match && match.length >= 3) {
                r = parseInt(match[0], 10);
                g = parseInt(match[1], 10);
                b = parseInt(match[2], 10);
            }
        }
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luminance > 0.62;
    }

    function showToast(msg, type = 'success') {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerHTML = `<span>${escapeHtml(msg)}</span>`;

        const container = document.getElementById('toastContainer');
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(10px)';
            toast.style.transition = 'all 0.25s ease';
            setTimeout(() => toast.remove(), 250);
        }, 2800);
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
});
