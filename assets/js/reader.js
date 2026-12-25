/**
 * The Cozy Nook - Universal Reader Engine
 * Multi-format reading: EPUB, PDF, and MOBI
 * Modes: Single-page / Two-page spread / Continuous scroll + Bookmark management
 */

document.addEventListener('DOMContentLoaded', async () => {
    // Allow free rotation (portrait or landscape) while reading a book on phones
    try {
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScreenOrientation) {
            window.Capacitor.Plugins.ScreenOrientation.unlock().catch(() => {});
        } else if (screen.orientation && screen.orientation.unlock) {
            screen.orientation.unlock();
        }
    } catch (e) {}

    const params = new URLSearchParams(window.location.search);
    const bookId = params.get('id');

    if (!bookId) {
        window.location.href = 'index.html';
        return;
    }

    // DOM Elements
    const bookTitle = document.getElementById('bookTitle');
    const bookAuthor = document.getElementById('bookAuthor');
    const readerLoader = document.getElementById('readerLoader');
    const epubViewer = document.getElementById('epubViewer');
    const btnPrevPage = document.getElementById('btnPrevPage');
    const btnNextPage = document.getElementById('btnNextPage');
    const progressIndicator = document.getElementById('progressIndicator');
    const progressFill = document.getElementById('progressFill');
    const footerProgress = document.getElementById('footerProgress');
    const chapterTitleEl = document.getElementById('chapterTitle');
    const btnDownloadBook = document.getElementById('btnDownloadBook');

    // Mode Switchers
    const btnModeSingle = document.getElementById('btnModeSingle');
    const btnModeSpread = document.getElementById('btnModeSpread');
    const btnModeScroll = document.getElementById('btnModeScroll');
    const modeButtons = [btnModeSingle, btnModeSpread, btnModeScroll];

    // Bookmarking Elements
    const btnAddBookmark = document.getElementById('btnAddBookmark');
    const bookmarkIcon = document.getElementById('bookmarkIcon');
    const bookmarkText = document.getElementById('bookmarkText');
    const bookmarkCount = document.getElementById('bookmarkCount');
    const bookmarkList = document.getElementById('bookmarkList');

    // Drawer Elements
    const btnToggleDrawer = document.getElementById('btnToggleDrawer');
    const btnCloseDrawer = document.getElementById('btnCloseDrawer');
    const tocSidebar = document.getElementById('tocSidebar');
    const tabChapters = document.getElementById('tabChapters');
    const tabBookmarks = document.getElementById('tabBookmarks');
    const tocList = document.getElementById('tocList');

    // Appearance Elements
    const btnAppearance = document.getElementById('btnAppearance');
    const appearanceMenu = document.getElementById('appearanceMenu');
    const btnFontInc = document.getElementById('btnFontInc');
    const btnFontDec = document.getElementById('btnFontDec');
    const fontSizeDisplay = document.getElementById('fontSizeDisplay');
    const themeChoices = document.querySelectorAll('.theme-choice');
    const fontButtons = document.querySelectorAll('.font-btn');
    const spacingButtons = document.querySelectorAll('.spacing-btn');
    const alignButtons = document.querySelectorAll('.align-btn');
    const pdfZoomSection = document.getElementById('pdfZoomSection');
    const btnPdfZoomOut = document.getElementById('btnPdfZoomOut');
    const btnPdfZoomIn = document.getElementById('btnPdfZoomIn');
    const btnPdfZoomFit = document.getElementById('btnPdfZoomFit');
    const pdfZoomDisplay = document.getElementById('pdfZoomDisplay');
    let pdfZoom = parseFloat(localStorage.getItem('cozy_pdf_zoom') || '1.0');
    if (isNaN(pdfZoom) || pdfZoom < 0.6 || pdfZoom > 2.2) pdfZoom = 1.0;

    // Fullscreen & Zen View Elements
    const btnFullscreen = document.getElementById('btnFullscreen');
    const fullscreenIcon = document.getElementById('fullscreenIcon');
    const fullscreenText = document.getElementById('fullscreenText');
    const btnMenuFullscreen = document.getElementById('btnMenuFullscreen');
    const btnFloatingZen = document.getElementById('btnFloatingZen');
    const zenIcon = document.getElementById('zenIcon');
    const zenText = document.getElementById('zenText');
    const btnMenuZen = document.getElementById('btnMenuZen');

    // Mobile / Tablet Center Title & Reader Side Panel Elements
    const mobileCenterTitle = document.getElementById('mobileCenterTitle');
    const btnReaderPullTab = document.getElementById('btnReaderPullTab');
    const readerPullTabIcon = document.getElementById('readerPullTabIcon');
    const readerDrawerBackdrop = document.getElementById('readerDrawerBackdrop');
    const btnSidebarFullscreen = document.getElementById('btnSidebarFullscreen');
    const sidebarFullscreenIcon = document.getElementById('sidebarFullscreenIcon');
    const sidebarFullscreenText = document.getElementById('sidebarFullscreenText');
    const btnSidebarZen = document.getElementById('btnSidebarZen');
    const btnSidebarBookmark = document.getElementById('btnSidebarBookmark');
    const sidebarBookmarkIcon = document.getElementById('sidebarBookmarkIcon');
    const sidebarBookmarkText = document.getElementById('sidebarBookmarkText');
    const btnSidebarDownload = document.getElementById('btnSidebarDownload');

    // State
    let currentReadingMode = localStorage.getItem('cozy_reading_mode') || 'single';
    if (window.innerWidth < 640 && currentReadingMode === 'spread') {
        currentReadingMode = 'single';
    }
    let currentFontSize = parseInt(localStorage.getItem('cozy_reader_font_size') || '105', 10);
    let currentTheme = localStorage.getItem('cozy_reader_theme') || 'theme-sepia';
    let currentFontFamily = localStorage.getItem('cozy_reader_font') || "'Lora', Georgia, serif";
    let currentLineHeight = localStorage.getItem('cozy_reader_line_height') || '1.65';
    let currentTextAlign = localStorage.getItem('cozy_reader_align') || 'left';

    document.body.className = currentTheme;
    document.documentElement.style.setProperty('--reader-font', currentFontFamily);
    if (fontSizeDisplay) fontSizeDisplay.innerText = currentFontSize + '%';

    // Synchronize active states on UI buttons immediately
    themeChoices.forEach(b => {
        b.classList.toggle('active', b.dataset.theme === currentTheme);
    });
    fontButtons.forEach(b => {
        b.classList.toggle('active', b.dataset.font === currentFontFamily);
    });
    spacingButtons.forEach(b => {
        b.classList.toggle('active', b.dataset.spacing === currentLineHeight);
    });
    alignButtons.forEach(b => {
        b.classList.toggle('active', b.dataset.align === currentTextAlign);
    });

    // Wire drawer open/close immediately so Menu & paw tab always respond right away
    function setDrawerOpen(isOpen) {
        if (!tocSidebar) return;
        if (isOpen) {
            tocSidebar.classList.add('open');
            if (readerDrawerBackdrop) readerDrawerBackdrop.classList.add('active');
            if (readerPullTabIcon) {
                readerPullTabIcon.innerHTML = '<img src="assets/images/icons/close.png" alt="Close" class="w-3.5 h-3.5 pixel-art-img">';
            }
        } else {
            tocSidebar.classList.remove('open');
            if (readerDrawerBackdrop) readerDrawerBackdrop.classList.remove('active');
            if (readerPullTabIcon) {
                readerPullTabIcon.innerHTML = '<img src="assets/images/ui/cat_paw.png" alt="Menu" class="w-4 h-4 pixel-art-img select-none">';
            }
        }
    }

    if (btnToggleDrawer) btnToggleDrawer.addEventListener('click', () => setDrawerOpen(!tocSidebar.classList.contains('open')));
    if (btnCloseDrawer) btnCloseDrawer.addEventListener('click', () => setDrawerOpen(false));
    if (readerDrawerBackdrop) readerDrawerBackdrop.addEventListener('click', () => setDrawerOpen(false));
    if (btnReaderPullTab) btnReaderPullTab.addEventListener('click', () => setDrawerOpen(!tocSidebar.classList.contains('open')));

    // Init storage & load book
    await window.storageEngine.initIndexedDB();
    const book = await window.storageEngine.getBook(bookId);

    if (!book) {
        alert('Book not found on your shelf!');
        window.location.href = 'index.html';
        return;
    }

    window.storageEngine.updateBook(book.id, { last_opened_at: new Date().toISOString() }).catch(() => {});

    const tapZoneHint = document.getElementById('tapZoneHint');
    if (tapZoneHint && !localStorage.getItem('cozy_tap_hint_seen')) {
        localStorage.setItem('cozy_tap_hint_seen', '1');
        tapZoneHint.classList.remove('hidden');
        setTimeout(() => tapZoneHint.classList.add('fade-out'), 2600);
        setTimeout(() => tapZoneHint.classList.add('hidden'), 3100);
    }

    bookTitle.innerText = book.title;
    const androidReaderTitle = document.getElementById('androidReaderTitle');
    if (androidReaderTitle) androidReaderTitle.innerText = book.title;
    bookAuthor.innerText = book.author || 'Unknown Author';
    document.title = `${book.title} - The Cozy Nook`;
    if (mobileCenterTitle) mobileCenterTitle.innerText = book.title;

    function updateChapterTitle(title) {
        if (chapterTitleEl) chapterTitleEl.innerText = title;
        if (mobileCenterTitle) mobileCenterTitle.innerText = title;
    }

    // Determine book file format
    let bookFormat = (book.file_type || '').toLowerCase();
    if (!bookFormat && book.file_name) {
        bookFormat = book.file_name.split('.').pop().toLowerCase();
    }

    // Download handler for both desktop and mobile side panel
    function handleDownloadBook() {
        if (book.file_blob) {
            const url = URL.createObjectURL(book.file_blob);
            const a = document.createElement('a');
            a.href = url;
            const ext = bookFormat ? `.${bookFormat}` : '.epub';
            a.download = book.file_name || `${book.title}${ext}`;
            a.click();
            URL.revokeObjectURL(url);
        } else if (book.file_url) {
            window.open(book.file_url, '_blank');
        }
    }
    if (btnDownloadBook) btnDownloadBook.addEventListener('click', handleDownloadBook);
    if (btnSidebarDownload) btnSidebarDownload.addEventListener('click', handleDownloadBook);

    // Prepare input source
    let epubSource;
    if (book.file_blob) {
        epubSource = await book.file_blob.arrayBuffer();
    } else if (book.file_url) {
        epubSource = book.file_url;
    }

    // Magic bytes fallback check
    if (epubSource instanceof ArrayBuffer && epubSource.byteLength >= 4) {
        const u8 = new Uint8Array(epubSource.slice(0, 4));
        if (u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46) {
            bookFormat = 'pdf';
        } else if (u8[0] === 0x50 && u8[1] === 0x4B) {
            bookFormat = 'epub';
        } else if (epubSource.byteLength >= 68) {
            const view = new DataView(epubSource);
            const creator = view.getUint32(64, false);
            if (creator === 0x4D4F4249 || creator === 0x50616C6D) {
                bookFormat = 'mobi';
            }
        }
    }
    if (!bookFormat) bookFormat = 'epub';

    // --- Reader Themes & Typography Engine ---
    const THEME_CONFIG = {
        'theme-light': {
            bg: '#ffffff',
            text: '#1a1a1a',
            accent: '#2a6f97',
            heading: '#111111'
        },
        'theme-sepia': {
            bg: '#fbf5e8',
            text: '#2c221e',
            accent: '#e07a5f',
            heading: '#1a120e'
        },
        'theme-dark': {
            bg: '#1e1916',
            text: '#f2ebd9',
            accent: '#f2cc8f',
            heading: '#fff5e4'
        },
        'theme-black': {
            bg: '#000000',
            text: '#e0d6c8',
            accent: '#f2cc8f',
            heading: '#ffffff'
        }
    };

    function generateReaderCSS(themeKey, fontFamily, fontSizePercent) {
        const theme = THEME_CONFIG[themeKey] || THEME_CONFIG['theme-sepia'];
        const isDyslexic = fontFamily.includes('OpenDyslexic');
        const dyslexicRegularUrl = new URL('assets/vendor/opendyslexic/index.css', window.location.href).href;
        const dyslexicBoldUrl = new URL('assets/vendor/opendyslexic/700.css', window.location.href).href;
        return `
            @import url('${dyslexicRegularUrl}');
            @import url('${dyslexicBoldUrl}');

            html {
                background-color: ${theme.bg} !important;
                background: ${theme.bg} !important;
                color: ${theme.text} !important;
                font-size: ${fontSizePercent}% !important;
            }

            body {
                background-color: ${theme.bg} !important;
                background: ${theme.bg} !important;
                color: ${theme.text} !important;
                font-family: ${fontFamily} !important;
                font-size: 1rem !important;
                line-height: ${isDyslexic ? Math.max(1.85, parseFloat(currentLineHeight)) : currentLineHeight} !important;
                text-align: ${currentTextAlign} !important;
                ${isDyslexic ? 'letter-spacing: 0.04em !important; word-spacing: 0.08em !important;' : ''}
                -webkit-font-smoothing: antialiased !important;
                -moz-osx-font-smoothing: grayscale !important;
            }

            *, *:before, *:after,
            html body, html body *,
            body, p, span, div, small,
            h1, h2, h3, h4, h5, h6,
            header, footer, nav,
            blockquote, article, section,
            em, strong, b, i, u,
            li, ul, ol, dl, dt, dd,
            a, [class*="chapter"], [class*="title"], [class*="heading"], [class*="header"], [class*="dropcap"] {
                font-family: ${fontFamily} !important;
                ${isDyslexic ? 'letter-spacing: 0.04em !important; word-spacing: 0.08em !important;' : ''}
            }

            body, p, span, div, small, blockquote, article, section, em, strong, b, i, li, ul, ol, dl, dt, dd {
                color: ${theme.text} !important;
                background-color: transparent !important;
                background: transparent !important;
            }

            h1, h2, h3, h4, h5, h6,
            [class*="chapter"], [class*="title"], [class*="heading"], [class*="header"] {
                color: ${theme.heading} !important;
                background-color: transparent !important;
                background: transparent !important;
                font-weight: 700 !important;
                line-height: 1.3 !important;
            }

            [class*="dropcap"] {
                letter-spacing: normal !important;
                word-spacing: normal !important;
                width: auto !important;
                padding: 0 !important;
                margin: 0 0.04em 0 0 !important;
                float: left !important;
                line-height: 0.88 !important;
            }

            p {
                line-height: ${isDyslexic ? Math.max(1.85, parseFloat(currentLineHeight)) : currentLineHeight} !important;
                text-align: ${currentTextAlign} !important;
                margin-bottom: 0.9em !important;
            }

            a, a:link, a:visited {
                color: ${theme.accent} !important;
                text-decoration: underline !important;
                background-color: transparent !important;
            }

            img, svg, image {
                max-width: 100% !important;
                height: auto !important;
                display: block !important;
                margin: 12px auto !important;
            }

            html, body {
                scrollbar-width: none !important;
                -ms-overflow-style: none !important;
            }
            ::-webkit-scrollbar {
                display: none !important;
                width: 0px !important;
                height: 0px !important;
            }
            .hl-yellow { fill: #fde68a !important; fill-opacity: 0.45 !important; background: rgba(253, 230, 138, 0.45) !important; }
            .hl-mint   { fill: #bbf7d0 !important; fill-opacity: 0.45 !important; background: rgba(187, 247, 208, 0.45) !important; }
            .hl-rose   { fill: #fecdd3 !important; fill-opacity: 0.45 !important; background: rgba(254, 205, 211, 0.45) !important; }
        `;
    }

    function injectStylesIntoDoc(doc) {
        if (!doc) return;
        const head = doc.head || doc.getElementsByTagName('head')[0] || doc.documentElement;
        if (!head) return;

        if (!doc.getElementById('cozy-google-fonts')) {
            const fontLink = doc.createElement('link');
            fontLink.id = 'cozy-google-fonts';
            fontLink.rel = 'stylesheet';
            fontLink.href = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&family=Lora:ital,wght@0,400;0,500;0,600;1,400&family=Merriweather:ital,wght@0,300;0,400;0,700;1,300&display=swap';
            head.appendChild(fontLink);
        }

        if (!doc.getElementById('cozy-dyslexic-fonts')) {
            const dysLink = doc.createElement('link');
            dysLink.id = 'cozy-dyslexic-fonts';
            dysLink.rel = 'stylesheet';
            dysLink.href = new URL('assets/vendor/opendyslexic/index.css', window.location.href).href;
            head.appendChild(dysLink);

            const dysBold = doc.createElement('link');
            dysBold.id = 'cozy-dyslexic-bold';
            dysBold.rel = 'stylesheet';
            dysBold.href = new URL('assets/vendor/opendyslexic/700.css', window.location.href).href;
            head.appendChild(dysBold);
        }

        let styleTag = doc.getElementById('cozy-reader-injected-style');
        if (!styleTag) {
            styleTag = doc.createElement('style');
            styleTag.id = 'cozy-reader-injected-style';
            head.appendChild(styleTag);
        } else {
            head.appendChild(styleTag);
        }
        styleTag.textContent = generateReaderCSS(currentTheme, currentFontFamily, currentFontSize);
    }

    function applyCurrentTheme() {
        document.body.className = currentTheme;
        document.documentElement.style.setProperty('--reader-font', currentFontFamily);

        if (bookFormat === 'mobi' && mobiIframe && mobiIframe.contentDocument) {
            injectStylesIntoDoc(mobiIframe.contentDocument);
            applyMobiModeStyles(mobiIframe.contentDocument, currentReadingMode);
        } else if (bookFormat === 'epub') {
            const iframes = epubViewer.querySelectorAll('iframe');
            iframes.forEach(iframe => {
                try {
                    const doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
                    if (doc) injectStylesIntoDoc(doc);
                } catch (e) {}
            });

            if (rendition) {
                try {
                    rendition.themes.select(currentTheme);
                    rendition.themes.fontSize(currentFontSize + '%');
                    rendition.themes.font(currentFontFamily);
                } catch (e) {}
            }
        }
    }

    // ========================================================
    // ENGINE 1: PDF READING ENGINE
    // ========================================================
    let pdfDoc = null;
    let pdfCurrentPage = 1;
    let pdfTotalPages = 1;

    async function initPdfEngine() {
        if (typeof pdfjsLib === 'undefined') {
            throw new Error('PDF.js library is not loaded');
        }
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdf.worker.min.js';

        if (book.last_cfi && book.last_cfi.startsWith('page-')) {
            const savedP = parseInt(book.last_cfi.replace('page-', ''), 10);
            if (!isNaN(savedP) && savedP >= 1) pdfCurrentPage = savedP;
        }

        const loadingTask = pdfjsLib.getDocument({ data: epubSource });
        pdfDoc = await loadingTask.promise;
        pdfTotalPages = pdfDoc.numPages;

        if (pdfCurrentPage > pdfTotalPages) pdfCurrentPage = 1;

        try {
            const outline = await pdfDoc.getOutline();
            renderPdfOutline(outline);
        } catch (e) {
            renderPdfPageList(pdfTotalPages);
        }

        // Show PDF Zoom and hide EPUB-only typography controls
        if (pdfZoomSection) pdfZoomSection.classList.remove('hidden');
        document.querySelectorAll('.epub-only-control').forEach(el => el.classList.add('hidden'));
        if (pdfZoomDisplay) pdfZoomDisplay.innerText = `${Math.round(pdfZoom * 100)}%`;

        const applyPdfZoom = (nextZoom) => {
            pdfZoom = Math.max(0.6, Math.min(2.2, Number(nextZoom.toFixed(2))));
            localStorage.setItem('cozy_pdf_zoom', String(pdfZoom));
            if (pdfZoomDisplay) pdfZoomDisplay.innerText = `${Math.round(pdfZoom * 100)}%`;
            if (currentReadingMode === 'scroll') {
                renderPdfScrollMode();
            } else {
                renderPdfPaginatedMode();
            }
        };
        if (btnPdfZoomOut) btnPdfZoomOut.addEventListener('click', () => applyPdfZoom(pdfZoom - 0.15));
        if (btnPdfZoomIn) btnPdfZoomIn.addEventListener('click', () => applyPdfZoom(pdfZoom + 0.15));
        if (btnPdfZoomFit) btnPdfZoomFit.addEventListener('click', () => applyPdfZoom(1.0));

        renderBookmarksList();
        renderPdfMode(currentReadingMode);
    }

    function renderPdfMode(mode) {
        currentReadingMode = mode;
        localStorage.setItem('cozy_reading_mode', mode);

        modeButtons.forEach(b => {
            if (b) b.classList.toggle('active', b.dataset.mode === mode);
        });
        document.querySelectorAll('.sidebar-mode-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.mode === mode);
        });

        epubViewer.innerHTML = '';
        const modeClass = mode === 'scroll' ? 'scroll-mode' : (mode === 'spread' ? 'spread-mode' : 'single-page-mode');
        epubViewer.className = `epub-viewer ${modeClass}`;

        if (mode === 'scroll') {
            btnPrevPage.style.display = 'none';
            btnNextPage.style.display = 'none';
            renderPdfScrollMode();
        } else {
            btnPrevPage.style.display = 'flex';
            btnNextPage.style.display = 'flex';
            renderPdfPaginatedMode();
        }
    }

    async function renderPdfPageToCanvas(pageNum, canvas) {
        if (!pdfDoc || pageNum < 1 || pageNum > pdfTotalPages) return;
        const page = await pdfDoc.getPage(pageNum);
        const unscaledViewport = page.getViewport({ scale: 1.0 });

        const containerWidth = epubViewer.clientWidth || window.innerWidth;
        const containerHeight = (epubViewer.clientHeight || window.innerHeight) - 40;
        const dpr = window.devicePixelRatio || 1;

        let targetWidth = containerWidth - 36;
        if (currentReadingMode === 'spread') {
            targetWidth = (containerWidth / 2) - 44;
        }
        if (targetWidth > 820) targetWidth = 820;

        let scale = targetWidth / unscaledViewport.width;
        if (scale * unscaledViewport.height > containerHeight && currentReadingMode !== 'scroll') {
            scale = containerHeight / unscaledViewport.height;
        }
        scale *= pdfZoom;
        if (scale < 0.25) scale = 0.25;

        const viewport = page.getViewport({ scale: scale * dpr });
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.round(viewport.height / dpr)}px`;
        canvas.className = 'pdf-page-canvas';

        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport: viewport }).promise;
    }

    async function renderPdfPaginatedMode() {
        readerLoader.style.display = 'block';
        epubViewer.innerHTML = '';

        const wrap = document.createElement('div');
        wrap.className = 'pdf-viewer-wrap';

        const container = document.createElement('div');
        container.className = 'pdf-canvas-container';

        const isWide = window.innerWidth >= 640;
        const showSpread = currentReadingMode === 'spread' && isWide && pdfCurrentPage + 1 <= pdfTotalPages;

        const canvas1 = document.createElement('canvas');
        container.appendChild(canvas1);
        await renderPdfPageToCanvas(pdfCurrentPage, canvas1);

        if (showSpread) {
            const canvas2 = document.createElement('canvas');
            container.appendChild(canvas2);
            await renderPdfPageToCanvas(pdfCurrentPage + 1, canvas2);
            // Normalize facing pages to the same rendered height so Page 1 never looks shrunken next to Page 2
            const h1 = parseFloat(canvas1.style.height) || canvas1.height;
            const h2 = parseFloat(canvas2.style.height) || canvas2.height;
            const targetH = Math.min(h1, h2);
            if (targetH > 0) {
                if (h1 > targetH) {
                    canvas1.style.height = `${Math.round(targetH)}px`;
                    canvas1.style.width = 'auto';
                }
                if (h2 > targetH) {
                    canvas2.style.height = `${Math.round(targetH)}px`;
                    canvas2.style.width = 'auto';
                }
            }
        }

        wrap.appendChild(container);
        epubViewer.appendChild(wrap);

        wrap.addEventListener('click', (e) => {
            const w = window.innerWidth;
            if (e.clientX < w * 0.35) {
                pdfPrevPage();
            } else if (e.clientX > w * 0.65) {
                pdfNextPage();
            }
        });

        let touchStartX = 0;
        let touchStartY = 0;
        wrap.addEventListener('touchstart', (e) => {
            if (!e.changedTouches || !e.changedTouches.length) return;
            touchStartX = e.changedTouches[0].screenX;
            touchStartY = e.changedTouches[0].screenY;
        }, { passive: true });

        wrap.addEventListener('touchend', (e) => {
            if (!e.changedTouches || !e.changedTouches.length) return;
            const deltaX = e.changedTouches[0].screenX - touchStartX;
            const deltaY = e.changedTouches[0].screenY - touchStartY;
            if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3) {
                if (deltaX < 0) {
                    pdfNextPage();
                } else {
                    pdfPrevPage();
                }
            }
        }, { passive: true });

        readerLoader.style.display = 'none';
        updatePdfProgress();
    }

    async function renderPdfScrollMode() {
        readerLoader.style.display = 'block';
        epubViewer.innerHTML = '';

        const scrollList = document.createElement('div');
        scrollList.className = 'pdf-scroll-list';

        for (let p = 1; p <= pdfTotalPages; p++) {
            const pageWrap = document.createElement('div');
            pageWrap.className = 'pdf-scroll-page-slot';
            pageWrap.dataset.pageNum = p;
            pageWrap.style.minHeight = '300px';

            const canvas = document.createElement('canvas');
            canvas.dataset.pageNum = p;
            pageWrap.appendChild(canvas);
            scrollList.appendChild(pageWrap);
        }

        epubViewer.appendChild(scrollList);

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const canvas = entry.target.querySelector('canvas');
                    const pageNum = parseInt(entry.target.dataset.pageNum, 10);
                    if (canvas && !canvas.dataset.rendered) {
                        canvas.dataset.rendered = 'true';
                        renderPdfPageToCanvas(pageNum, canvas);
                    }
                    pdfCurrentPage = pageNum;
                    updatePdfProgress();
                }
            });
        }, { root: epubViewer, rootMargin: '400px 0px 400px 0px', threshold: 0.1 });

        scrollList.querySelectorAll('.pdf-scroll-page-slot').forEach(slot => observer.observe(slot));

        if (pdfCurrentPage > 1) {
            setTimeout(() => {
                const targetSlot = scrollList.querySelector(`.pdf-scroll-page-slot[data-page-num="${pdfCurrentPage}"]`);
                if (targetSlot) targetSlot.scrollIntoView({ behavior: 'smooth' });
            }, 300);
        }

        readerLoader.style.display = 'none';
        updatePdfProgress();
    }

    function updatePdfProgress() {
        const isSpread = currentReadingMode === 'spread' && window.innerWidth >= 640 && pdfCurrentPage + 1 <= pdfTotalPages;
        const lastVisiblePage = isSpread ? Math.min(pdfTotalPages, pdfCurrentPage + 1) : pdfCurrentPage;
        const percent = Math.max(1, Math.min(100, Math.floor((lastVisiblePage / pdfTotalPages) * 100)));
        const pageLabel = isSpread ? `Pages ${pdfCurrentPage}–${lastVisiblePage} of ${pdfTotalPages}` : `Page ${pdfCurrentPage} of ${pdfTotalPages}`;
        if (footerProgress) footerProgress.innerText = `${percent}% read`;
        if (progressFill) progressFill.style.width = `${percent}%`;
        updateChapterTitle(pageLabel);
        checkIfCurrentPageIsBookmarked(`page-${pdfCurrentPage}`);
        saveReadingProgress(`page-${pdfCurrentPage}`, percent);
    }

    function pdfNextPage() {
        if (!pdfDoc) return;
        const step = (currentReadingMode === 'spread' && window.innerWidth >= 640) ? 2 : 1;
        if (pdfCurrentPage + step <= pdfTotalPages) {
            pdfCurrentPage += step;
            renderPdfPaginatedMode();
        } else if (pdfCurrentPage < pdfTotalPages) {
            pdfCurrentPage = pdfTotalPages;
            renderPdfPaginatedMode();
        }
    }

    function pdfPrevPage() {
        if (!pdfDoc) return;
        const step = (currentReadingMode === 'spread' && window.innerWidth >= 640) ? 2 : 1;
        if (pdfCurrentPage - step >= 1) {
            pdfCurrentPage -= step;
            renderPdfPaginatedMode();
        } else if (pdfCurrentPage > 1) {
            pdfCurrentPage = 1;
            renderPdfPaginatedMode();
        }
    }

    function renderPdfOutline(outline) {
        tocList.innerHTML = '';
        if (!outline || outline.length === 0) {
            renderPdfPageList(pdfTotalPages);
            return;
        }

        const addItems = (items) => {
            items.forEach(item => {
                const link = document.createElement('a');
                link.className = 'toc-item';
                link.innerText = item.title ? item.title.trim() : 'Section';
                link.href = 'javascript:void(0)';
                link.addEventListener('click', async () => {
                    let destPage = 1;
                    if (typeof item.dest === 'string') {
                        const dest = await pdfDoc.getDestination(item.dest);
                        if (dest && dest[0]) {
                            const pageIndex = await pdfDoc.getPageIndex(dest[0]);
                            destPage = pageIndex + 1;
                        }
                    } else if (Array.isArray(item.dest) && item.dest[0]) {
                        const pageIndex = await pdfDoc.getPageIndex(item.dest[0]);
                        destPage = pageIndex + 1;
                    }
                    pdfCurrentPage = destPage;
                    setDrawerOpen(false);
                    renderPdfMode(currentReadingMode);
                });
                tocList.appendChild(link);
                if (item.items && item.items.length) {
                    addItems(item.items);
                }
            });
        };
        addItems(outline);
    }

    function renderPdfPageList(totalPages) {
        tocList.innerHTML = '';
        const step = totalPages > 40 ? 5 : 1;
        for (let p = 1; p <= totalPages; p += step) {
            const link = document.createElement('a');
            link.className = 'toc-item';
            link.innerText = step === 1 ? `Page ${p}` : `Page ${p} - ${Math.min(totalPages, p + step - 1)}`;
            link.href = 'javascript:void(0)';
            const targetPage = p;
            link.addEventListener('click', () => {
                pdfCurrentPage = targetPage;
                setDrawerOpen(false);
                renderPdfMode(currentReadingMode);
            });
            tocList.appendChild(link);
        }
    }

    // ========================================================
    // ENGINE 2: MOBI READING ENGINE
    // ========================================================
    let mobiData = null;
    let mobiIframe = null;

    async function initMobiEngine() {
        if (typeof MobiParser === 'undefined') {
            throw new Error('MobiParser library is not loaded');
        }

        mobiData = await MobiParser.parse(epubSource);
        if (!mobiData || !mobiData.html) {
            throw new Error('Could not parse MOBI content');
        }

        renderBookmarksList();
        renderMobiMode(currentReadingMode);
    }

    function renderMobiMode(mode) {
        currentReadingMode = mode;
        localStorage.setItem('cozy_reading_mode', mode);

        modeButtons.forEach(b => {
            if (b) b.classList.toggle('active', b.dataset.mode === mode);
        });
        document.querySelectorAll('.sidebar-mode-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.mode === mode);
        });

        epubViewer.innerHTML = '';
        const modeClass = mode === 'scroll' ? 'scroll-mode' : (mode === 'spread' ? 'spread-mode' : 'single-page-mode');
        epubViewer.className = `epub-viewer ${modeClass}`;

        readerLoader.style.display = 'block';

        const iframe = document.createElement('iframe');
        iframe.className = 'mobi-viewer-iframe';
        iframe.src = 'about:blank';
        epubViewer.appendChild(iframe);
        mobiIframe = iframe;

        iframe.onload = () => {
            const doc = iframe.contentDocument || iframe.contentWindow.document;
            doc.open();
            doc.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                </head>
                <body>
                    <div id="mobiContentWrap">
                        ${mobiData.html}
                    </div>
                </body>
                </html>
            `);
            doc.close();

            injectStylesIntoDoc(doc);
            applyMobiModeStyles(doc, mode);

            const win = iframe.contentWindow;
            win.addEventListener('scroll', () => {
                const sTop = win.scrollY || doc.documentElement.scrollTop;
                const sHeight = doc.documentElement.scrollHeight - win.innerHeight;
                if (sHeight > 0) {
                    const percent = Math.max(0, Math.min(100, Math.round((sTop / sHeight) * 100)));
                    if (footerProgress) footerProgress.innerText = `${percent}% read`;
                    if (progressFill) progressFill.style.width = `${percent}%`;
                    saveReadingProgress(`mobi-${percent}`, percent);
                }
            }, { passive: true });

            if (book.last_cfi && book.last_cfi.startsWith('mobi-')) {
                const savedPercent = parseInt(book.last_cfi.replace('mobi-', ''), 10);
                if (!isNaN(savedPercent) && savedPercent > 0) {
                    setTimeout(() => {
                        const sHeight = doc.documentElement.scrollHeight - win.innerHeight;
                        win.scrollTo({ top: (savedPercent / 100) * sHeight, behavior: 'auto' });
                    }, 200);
                }
            }

            doc.addEventListener('keydown', (e) => {
                if (e.key === 'f' || e.key === 'F') {
                    e.preventDefault();
                    toggleFullscreen();
                } else if (e.key === 'z' || e.key === 'Z') {
                    e.preventDefault();
                    toggleZenMode();
                } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
                    win.scrollBy({ top: win.innerHeight * 0.85, behavior: 'smooth' });
                } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
                    win.scrollBy({ top: -win.innerHeight * 0.85, behavior: 'smooth' });
                }
            });

            readerLoader.style.display = 'none';
        };

        btnPrevPage.style.display = mode === 'scroll' ? 'none' : 'flex';
        btnNextPage.style.display = mode === 'scroll' ? 'none' : 'flex';
    }

    function applyMobiModeStyles(doc, mode) {
        if (!doc) return;
        let modeStyle = doc.getElementById('cozy-mobi-mode-style');
        if (!modeStyle) {
            modeStyle = doc.createElement('style');
            modeStyle.id = 'cozy-mobi-mode-style';
            doc.head.appendChild(modeStyle);
        }

        const maxW = mode === 'spread' ? '1100px' : (mode === 'single' ? '740px' : '760px');
        const columns = (mode === 'spread' && window.innerWidth >= 640) ? '2' : '1';

        modeStyle.textContent = `
            #mobiContentWrap {
                max-width: ${maxW};
                margin: 0 auto;
                padding: 24px 20px;
                box-sizing: border-box;
                ${columns === '2' ? 'column-count: 2; column-gap: 40px;' : ''}
            }
        `;
    }

    // ========================================================
    // ENGINE 3: EPUB READING ENGINE
    // ========================================================
    let epubBook, rendition;

    function registerEpubThemes() {
        Object.keys(THEME_CONFIG).forEach(themeKey => {
            const t = THEME_CONFIG[themeKey];
            rendition.themes.register(themeKey, {
                'html': { 'background': `${t.bg} !important`, 'background-color': `${t.bg} !important`, 'color': `${t.text} !important` },
                'body': { 'background': `${t.bg} !important`, 'background-color': `${t.bg} !important`, 'color': `${t.text} !important`, 'font-family': `${currentFontFamily} !important` },
                'p, span, div, h1, h2, h3, h4, em, strong, li': { 'color': `${t.text} !important`, 'background': 'transparent !important', 'background-color': 'transparent !important', 'font-family': `${currentFontFamily} !important` }
            });
        });
    }

    function renderReaderEngine(mode) {
        currentReadingMode = mode;
        localStorage.setItem('cozy_reading_mode', mode);

        modeButtons.forEach(b => {
            if (b) b.classList.toggle('active', b.dataset.mode === mode);
        });
        document.querySelectorAll('.sidebar-mode-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.mode === mode);
        });

        const modeClass = mode === 'scroll' ? 'scroll-mode' : (mode === 'spread' ? 'spread-mode' : 'single-page-mode');
        epubViewer.className = `epub-viewer ${modeClass}`;
        if (mode === 'scroll') {
            btnPrevPage.style.display = 'none';
            btnNextPage.style.display = 'none';
        } else {
            btnPrevPage.style.display = 'flex';
            btnNextPage.style.display = 'flex';
        }

        if (rendition) {
            try { rendition.destroy(); } catch(e) {}
        }

        readerLoader.style.display = 'block';

        const options = {
            width: "100%",
            height: "100%"
        };

        if (mode === 'single') {
            options.spread = "none";
            options.flow = "paginated";
            options.minSpreadWidth = 10000;
        } else if (mode === 'spread') {
            options.spread = "always";
            options.flow = "paginated";
            options.minSpreadWidth = 0;
        } else if (mode === 'scroll') {
            options.manager = "continuous";
            options.flow = "scrolled";
        }

        rendition = epubBook.renderTo("epubViewer", options);
        registerEpubThemes();

        rendition.hooks.content.register((contents) => {
            const doc = contents.document;
            if (doc) {
                injectStylesIntoDoc(doc);

                if (currentReadingMode === 'scroll') {
                    doc.addEventListener('wheel', (e) => {
                        epubViewer.scrollBy({ top: e.deltaY, behavior: 'auto' });
                    }, { passive: true });
                } else {
                    doc.addEventListener('click', (e) => {
                        const pageWidth = contents.window.innerWidth;
                        if (e.clientX < pageWidth * 0.35) {
                            if (rendition) rendition.prev();
                        } else if (e.clientX > pageWidth * 0.65) {
                            if (rendition) rendition.next();
                        }
                    });

                    let touchStartX = 0;
                    let touchStartY = 0;
                    doc.addEventListener('touchstart', (e) => {
                        if (!e.changedTouches || !e.changedTouches.length) return;
                        touchStartX = e.changedTouches[0].screenX;
                        touchStartY = e.changedTouches[0].screenY;
                    }, { passive: true });

                    doc.addEventListener('touchend', (e) => {
                        if (!e.changedTouches || !e.changedTouches.length) return;
                        const deltaX = e.changedTouches[0].screenX - touchStartX;
                        const deltaY = e.changedTouches[0].screenY - touchStartY;
                        if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.35) {
                            if (deltaX < 0) {
                                if (rendition) rendition.next();
                            } else {
                                if (rendition) rendition.prev();
                            }
                        }
                    }, { passive: true });
                }

                doc.addEventListener('keydown', (e) => {
                    if (e.key === 'f' || e.key === 'F') {
                        e.preventDefault();
                        toggleFullscreen();
                    } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
                        if (rendition && currentReadingMode !== 'scroll') {
                            e.preventDefault();
                            rendition.next();
                        }
                    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
                        if (rendition && currentReadingMode !== 'scroll') {
                            e.preventDefault();
                            rendition.prev();
                        }
                    }
                });

                doc.addEventListener('mousemove', (e) => {
                    if (!isZenMode) return;
                    if (e.clientY < 30) {
                        document.body.classList.add('hover-top');
                    } else if (e.clientY > 80) {
                        document.body.classList.remove('hover-top');
                    }
                });

                doc.addEventListener('wheel', (e) => {
                    if (currentReadingMode === 'scroll' && epubViewer) {
                        epubViewer.scrollBy({ top: e.deltaY, left: 0 });
                    }
                }, { passive: true });
            }
        });

        rendition.on('rendered', (section, view) => {
            if (view && view.document) {
                injectStylesIntoDoc(view.document);
            }
        });

        let scrollThrottle = false;
        epubViewer.onscroll = () => {
            if (currentReadingMode !== 'scroll' || !rendition || scrollThrottle) return;
            const { scrollTop, scrollHeight, clientHeight } = epubViewer;
            if (scrollHeight - (scrollTop + clientHeight) < 450) {
                scrollThrottle = true;
                rendition.next();
                setTimeout(() => { scrollThrottle = false; }, 300);
            }
        };

        const startTarget = book.last_cfi || undefined;
        rendition.display(startTarget).then(() => {
            readerLoader.style.display = 'none';
            applyCurrentTheme();
            if (typeof window.__applySavedEpubHighlights === 'function') {
                window.__applySavedEpubHighlights();
            }
        }).catch(() => {
            rendition.display();
            readerLoader.style.display = 'none';
        });

        rendition.on('selected', (cfiRange, contents) => {
            if (typeof window.__handleEpubSelection === 'function') {
                window.__handleEpubSelection(cfiRange, contents);
            }
        });

        rendition.on('relocated', (location) => {
            if (!location || !location.start) return;

            const cfi = location.start.cfi;
            book.last_cfi = cfi;
            let percent = 0;

            if (epubBook.locations && epubBook.locations.total > 0) {
                percent = Math.floor(epubBook.locations.percentageFromCfi(cfi) * 100);
            }

            if (footerProgress) footerProgress.innerText = `${percent}% read`;
            if (progressFill) progressFill.style.width = `${percent}%`;

            checkIfCurrentPageIsBookmarked(cfi);
            saveReadingProgress(cfi, percent);
        });

        rendition.on('click', (e) => {
            const target = e.target;
            if (target && target.closest && target.closest('a, button, input')) return;
            const win = target && target.ownerDocument && target.ownerDocument.defaultView;
            const selText = win && win.getSelection ? win.getSelection().toString().trim() : '';
            if (selText) return;

            if (typeof window.__hideSelectionPopover === 'function') {
                window.__hideSelectionPopover();
            }

            const iframe = epubViewer ? epubViewer.querySelector('iframe') : null;
            const frameLeft = iframe ? iframe.getBoundingClientRect().left : 0;
            const screenX = frameLeft + e.clientX;
            const width = window.innerWidth;
            if (mode !== 'scroll') {
                if (screenX < width * 0.25) {
                    rendition.prev();
                    return;
                }
                if (screenX > width * 0.75) {
                    rendition.next();
                    return;
                }
            }
            if (screenX >= width * 0.25 && screenX <= width * 0.75) {
                registerCenterDoubleTap();
            }
        });
    }

    function initEpubEngine() {
        epubBook = ePub(epubSource);
        renderReaderEngine(currentReadingMode);

        epubBook.ready.then(() => epubBook.locations.generate(1000));
        epubBook.loaded.navigation.then(nav => {
            renderChapters(nav.toc);
        });
        renderBookmarksList();
    }

    // Launch Format Engine
    try {
        if (bookFormat === 'pdf') {
            await initPdfEngine();
        } else if (bookFormat === 'mobi' || bookFormat === 'azw' || bookFormat === 'azw3' || bookFormat === 'prc') {
            await initMobiEngine();
        } else {
            initEpubEngine();
        }
    } catch (err) {
        console.error('Book Load Error:', err);
        readerLoader.innerHTML = `<p style="color:#ef4444;">Could not load book.<br><small>${err.message}</small></p>`;
    }

    // --- Mode Switcher Clicks ---
    function handleSwitchMode(mode) {
        if (bookFormat === 'pdf') {
            renderPdfMode(mode);
        } else if (bookFormat === 'mobi' || bookFormat === 'azw' || bookFormat === 'azw3' || bookFormat === 'prc') {
            renderMobiMode(mode);
        } else {
            renderReaderEngine(mode);
        }
    }

    if (btnModeSingle) btnModeSingle.addEventListener('click', () => handleSwitchMode('single'));
    if (btnModeSpread) btnModeSpread.addEventListener('click', () => handleSwitchMode('spread'));
    if (btnModeScroll) btnModeScroll.addEventListener('click', () => handleSwitchMode('scroll'));
    document.querySelectorAll('.sidebar-mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.mode) {
                handleSwitchMode(btn.dataset.mode);
                setDrawerOpen(false);
            }
        });
    });

    // --- Navigation Controls ---
    btnPrevPage.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (window.SoundFx) window.SoundFx.play('click', 0.28);
        if (bookFormat === 'pdf') {
            pdfPrevPage();
        } else if (bookFormat === 'mobi') {
            if (mobiIframe && mobiIframe.contentWindow) {
                mobiIframe.contentWindow.scrollBy({ top: -mobiIframe.contentWindow.innerHeight * 0.85, behavior: 'smooth' });
            }
        } else {
            if (rendition) rendition.prev();
        }
    });

    btnNextPage.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (window.SoundFx) window.SoundFx.play('click', 0.28);
        if (bookFormat === 'pdf') {
            pdfNextPage();
        } else if (bookFormat === 'mobi') {
            if (mobiIframe && mobiIframe.contentWindow) {
                mobiIframe.contentWindow.scrollBy({ top: mobiIframe.contentWindow.innerHeight * 0.85, behavior: 'smooth' });
            }
        } else {
            if (rendition) rendition.next();
        }
    });

    // --- Full Screen & Zen Reading Engine ---
    function isFullscreenActive() {
        return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
    }

    async function toggleFullscreen() {
        try {
            if (!isFullscreenActive()) {
                const docEl = document.documentElement;
                if (docEl.requestFullscreen) {
                    await docEl.requestFullscreen();
                } else if (docEl.webkitRequestFullscreen) {
                    await docEl.webkitRequestFullscreen();
                } else if (docEl.msRequestFullscreen) {
                    await docEl.msRequestFullscreen();
                }
            } else {
                if (document.exitFullscreen) {
                    await document.exitFullscreen();
                } else if (document.webkitExitFullscreen) {
                    await document.webkitExitFullscreen();
                } else if (document.msExitFullscreen) {
                    await document.msExitFullscreen();
                }
            }
        } catch (err) {
            console.warn('Fullscreen request failed, falling back to Zen mode:', err);
            toggleZenMode();
        }
    }

    function updateFullscreenUI() {
        const active = isFullscreenActive();
        document.body.classList.toggle('is-fullscreen', active);
        if (btnFullscreen) {
            btnFullscreen.classList.toggle('is-active-fullscreen', active);
            if (fullscreenIcon) {
                fullscreenIcon.innerHTML = `<img src="assets/images/icons/${active ? 'close.png' : 'settings.png'}" alt="" class="w-3.5 h-3.5 pixel-art-img">`;
            }
            if (fullscreenText) fullscreenText.innerText = active ? 'Exit Full' : 'Full Screen';
            btnFullscreen.title = active ? 'Exit Full Screen (F or Esc)' : 'Toggle Full Screen (F)';
        }
        if (btnMenuFullscreen) {
            btnMenuFullscreen.innerHTML = `<img src="assets/images/icons/${active ? 'close.png' : 'settings.png'}" alt="" class="w-3.5 h-3.5 pixel-art-img mr-2"> <span>${active ? 'Exit Full Screen (F)' : 'Toggle Full Screen (F)'}</span>`;
        }
        if (btnSidebarFullscreen) {
            btnSidebarFullscreen.classList.toggle('active-action', active);
            if (sidebarFullscreenIcon) {
                sidebarFullscreenIcon.innerHTML = active
                    ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
                    : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
            }
            if (sidebarFullscreenText) sidebarFullscreenText.innerText = active ? 'Exit Full' : 'Full Screen';
        }
        showToast(active ? 'Entered Full Screen — double-tap center for menu' : 'Exited Full Screen', 'info');
        setTimeout(() => {
            if (rendition) rendition.resize();
            if (bookFormat === 'pdf' && currentReadingMode !== 'scroll') renderPdfPaginatedMode();
        }, 150);
    }

    let lastCenterTapAt = 0;
    function registerCenterDoubleTap() {
        // Single-tap center toggles the Android top bar + bottom scrubber bar cleanly
        const opening = !document.body.classList.contains('android-chrome-open');
        document.body.classList.toggle('android-chrome-open', opening);

        if (document.body.classList.contains('is-fullscreen')) {
            const now = Date.now();
            if (now - lastCenterTapAt <= 360) {
                lastCenterTapAt = 0;
                const willOpen = !tocSidebar.classList.contains('open');
                setDrawerOpen(willOpen);
                if (window.SoundFx) window.SoundFx.play(willOpen ? 'toggle' : 'cancel');
            } else {
                lastCenterTapAt = now;
            }
        }
    }

    const readerStageEl = document.getElementById('readerStage');
    if (readerStageEl) {
        readerStageEl.addEventListener('click', (e) => {
            if (e.target.closest('aside, button, a, input, .selection-popover, .reader-pull-tab, .android-reader-topbar, .android-reader-scrubber')) return;
            const width = window.innerWidth;
            if (e.clientX >= width * 0.25 && e.clientX <= width * 0.75) {
                registerCenterDoubleTap();
            }
        });
    }

    // Wire Android Reader Top Bar & Bottom Scrubber Controls
    const btnAndroidReaderDrawer = document.getElementById('btnAndroidReaderDrawer');
    const readerScrubSlider = document.getElementById('readerScrubSlider');
    const readerScrubPct = document.getElementById('readerScrubPct');
    const btnScrubPrev = document.getElementById('btnScrubPrev');
    const btnScrubNext = document.getElementById('btnScrubNext');
    const btnScrubMode = document.getElementById('btnScrubMode');
    const btnScrubTheme = document.getElementById('btnScrubTheme');
    const btnScrubFont = document.getElementById('btnScrubFont');
    const btnScrubChapters = document.getElementById('btnScrubChapters');
    const btnScrubMore = document.getElementById('btnScrubMore');

    if (btnAndroidReaderDrawer) {
        btnAndroidReaderDrawer.addEventListener('click', () => {
            document.body.classList.remove('android-chrome-open');
            setDrawerOpen(true);
        });
    }
    if (btnScrubPrev) btnScrubPrev.addEventListener('click', () => { if (bookFormat === 'pdf') pdfPrevPage(); else if (rendition) rendition.prev(); });
    if (btnScrubNext) btnScrubNext.addEventListener('click', () => { if (bookFormat === 'pdf') pdfNextPage(); else if (rendition) rendition.next(); });
    if (btnScrubMode) {
        btnScrubMode.addEventListener('click', () => {
            const modes = ['single', 'scroll', 'spread'];
            const nextMode = modes[(modes.indexOf(currentReadingMode) + 1) % modes.length];
            const btn = document.querySelector(`.sidebar-mode-btn[data-mode="${nextMode}"]`);
            if (btn) btn.click();
        });
    }
    if (btnScrubTheme) {
        btnScrubTheme.addEventListener('click', () => {
            const themes = ['theme-light', 'theme-sepia', 'theme-dark', 'theme-black'];
            const nextTheme = themes[(themes.indexOf(currentTheme) + 1) % themes.length];
            const btn = document.querySelector(`.theme-choice[data-theme="${nextTheme}"]`);
            if (btn) btn.click();
        });
    }
    if (btnScrubFont) {
        btnScrubFont.addEventListener('click', () => {
            document.body.classList.remove('android-chrome-open');
            setDrawerOpen(true);
            const panel = document.querySelector('.sidebar-appearance-panel');
            if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }
    if (btnScrubChapters) {
        btnScrubChapters.addEventListener('click', () => {
            document.body.classList.remove('android-chrome-open');
            setDrawerOpen(true);
            if (tabChapters) tabChapters.click();
        });
    }
    if (btnScrubMore) {
        btnScrubMore.addEventListener('click', () => {
            document.body.classList.remove('android-chrome-open');
            setDrawerOpen(true);
            const tabSearch = document.getElementById('tabSearch');
            if (tabSearch) tabSearch.click();
        });
    }
    if (readerScrubSlider) {
        readerScrubSlider.addEventListener('input', (e) => {
            if (readerScrubPct) readerScrubPct.innerText = `${e.target.value}%`;
        });
        readerScrubSlider.addEventListener('change', (e) => {
            const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
            if (bookFormat === 'pdf' && pdfTotalPages > 0) {
                pdfCurrentPage = Math.max(1, Math.min(pdfTotalPages, Math.round((pct / 100) * pdfTotalPages) || 1));
                if (currentReadingMode === 'scroll') {
                    const slot = epubViewer.querySelector(`.pdf-scroll-page-slot[data-page-num="${pdfCurrentPage}"]`);
                    if (slot) slot.scrollIntoView({ behavior: 'smooth' });
                } else {
                    renderPdfPaginatedMode();
                }
                updatePdfProgress();
            } else if (bookFormat === 'epub' && epubBook && epubBook.spine && rendition) {
                const spineItems = epubBook.spine.spineItems || [];
                if (spineItems.length > 0) {
                    const idx = Math.min(spineItems.length - 1, Math.floor((pct / 100) * spineItems.length));
                    rendition.display(spineItems[idx].href);
                }
            }
        });
    }

    ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(evt => {
        document.addEventListener(evt, updateFullscreenUI);
    });

    let isZenMode = false;
    function toggleZenMode() {
        // Zen View has been removed — full-screen reader with the paw side tab is now the default.
    }

    if (btnFullscreen) btnFullscreen.addEventListener('click', toggleFullscreen);
    if (btnSidebarFullscreen) btnSidebarFullscreen.addEventListener('click', toggleFullscreen);
    if (btnMenuFullscreen) {
        btnMenuFullscreen.addEventListener('click', () => {
            appearanceMenu.classList.remove('show');
            toggleFullscreen();
        });
    }

    if (btnFloatingZen) btnFloatingZen.addEventListener('click', toggleZenMode);
    if (btnSidebarZen) btnSidebarZen.addEventListener('click', toggleZenMode);
    if (btnMenuZen) {
        btnMenuZen.addEventListener('click', () => {
            appearanceMenu.classList.remove('show');
            toggleZenMode();
        });
    }

    // Keyboard shortcuts (F for fullscreen, arrow/space for page turns)
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        if (e.key === 'f' || e.key === 'F') {
            e.preventDefault();
            toggleFullscreen();
            return;
        }
        if (currentReadingMode === 'scroll') return;
        if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
            if (bookFormat === 'pdf') pdfNextPage();
            else if (rendition) rendition.next();
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
            if (bookFormat === 'pdf') pdfPrevPage();
            else if (rendition) rendition.prev();
        }
    });

    // --- Bookmarks Feature ---
    const pageBookmarkRibbon = document.getElementById('pageBookmarkRibbon');
    const headerBookmarkBadge = document.getElementById('headerBookmarkBadge');

    async function toggleBookmarkCurrentPage() {
        let cfi = '';
        let pageText = '';
        let percent = 0;

        if (bookFormat === 'pdf') {
            cfi = `page-${pdfCurrentPage}`;
            percent = Math.floor((pdfCurrentPage / pdfTotalPages) * 100);
            pageText = `Page ${pdfCurrentPage} of ${pdfTotalPages} (${percent}%)`;
        } else if (bookFormat === 'mobi') {
            percent = parseInt(footerProgress.innerText) || 0;
            cfi = `mobi-${percent}`;
            pageText = `${percent}% read`;
        } else {
            if (!rendition) return;
            const location = rendition.currentLocation();
            if (!location || !location.start) return;
            cfi = location.start.cfi;
            if (epubBook && epubBook.locations && epubBook.locations.total > 0) {
                percent = Math.floor(epubBook.locations.percentageFromCfi(cfi) * 100);
            } else if (footerProgress) {
                percent = parseInt(footerProgress.innerText) || 0;
            }
            pageText = location.start.displayed && location.start.displayed.page 
                ? `Page ${location.start.displayed.page} (${percent}%)` 
                : `${percent}% read`;
        }

        const curBook = await window.storageEngine.getBook(book.id);
        const bookmarks = curBook.bookmarks || [];
        const existingIndex = bookmarks.findIndex(b => b.cfi === cfi);

        if (existingIndex !== -1) {
            const bmId = bookmarks[existingIndex].id;
            await window.storageEngine.removeBookmark(book.id, bmId);
            if (window.SoundFx) window.SoundFx.play('bonk');
            showToast('Bookmark removed', 'info');
        } else {
            const curChapter = (chapterTitleEl && chapterTitleEl.innerText.trim()) ? chapterTitleEl.innerText.trim() : 'Bookmarked Page';
            await window.storageEngine.addBookmark(book.id, {
                cfi: cfi,
                title: curChapter,
                snippet: `${pageText} • Saved spot`
            });
            if (window.SoundFx) window.SoundFx.play('coin');
            showToast(`Page bookmarked (${percent}% read)!`, 'success');
            showBookmarksTab();
        }

        await checkIfCurrentPageIsBookmarked(cfi);
        await renderBookmarksList();
    }

    if (btnAddBookmark) btnAddBookmark.addEventListener('click', toggleBookmarkCurrentPage);
    if (btnSidebarBookmark) btnSidebarBookmark.addEventListener('click', toggleBookmarkCurrentPage);
    if (pageBookmarkRibbon) pageBookmarkRibbon.addEventListener('click', toggleBookmarkCurrentPage);

    async function renderBookmarksList() {
        const updatedBook = await window.storageEngine.getBook(book.id);
        const bookmarks = (updatedBook && updatedBook.bookmarks) ? updatedBook.bookmarks : [];
        if (bookmarkCount) bookmarkCount.innerText = bookmarks.length;

        if (headerBookmarkBadge) {
            if (bookmarks.length > 0) {
                headerBookmarkBadge.innerText = bookmarks.length;
                headerBookmarkBadge.classList.remove('hidden');
            } else {
                headerBookmarkBadge.classList.add('hidden');
            }
        }

        if (bookmarks.length === 0) {
            bookmarkList.innerHTML = `
                <div class="p-4 text-center">
                    <p class="font-bold text-sm text-[#2c221e] mb-1">No bookmarks yet</p>
                    <p class="text-xs text-[#786457]">Click "Bookmark" at the top to save your favorite spots!</p>
                </div>
            `;
            return;
        }

        bookmarkList.innerHTML = '';
        bookmarks.forEach((bm, idx) => {
            const card = document.createElement('div');
            card.className = 'bookmark-card';
            card.innerHTML = `
                <div class="flex items-start justify-between">
                    <div class="font-bold text-sm text-[#2c221e] flex items-center gap-1.5">
                        <span>${escapeHtml(bm.title || `Bookmark #${idx + 1}`)}</span>
                    </div>
                    <button class="btn-delete-bookmark p-1 hover:scale-110 active:scale-95 transition-transform" title="Remove bookmark">
                        <img src="assets/images/icons/close.png" alt="Remove" class="w-2.5 h-2.5 pixel-art-img">
                    </button>
                </div>
                <div class="text-xs text-[#786457] mt-1 flex items-center justify-between">
                    <span>${escapeHtml(bm.snippet || '')}</span>
                    <span class="text-[10px] text-[#a39488]">${escapeHtml(bm.date || '')}</span>
                </div>
                <div class="mt-2 pt-1 border-t border-[#f0e7d8] text-right">
                    <span class="text-xs font-bold text-[#e07a5f] hover:underline inline-flex items-center gap-1 justify-end">
                        <span>Jump to page</span>
                        <img src="assets/images/ui/arrow_wood_right.png" alt="" class="w-3.5 h-2 pixel-art-img">
                    </span>
                </div>
            `;

            card.addEventListener('click', (e) => {
                if (e.target.closest('.btn-delete-bookmark')) return;
                if (bookFormat === 'pdf') {
                    if (bm.cfi && bm.cfi.startsWith('page-')) {
                        const p = parseInt(bm.cfi.replace('page-', ''), 10);
                        if (!isNaN(p)) {
                            pdfCurrentPage = p;
                            renderPdfMode(currentReadingMode);
                        }
                    }
                } else if (bookFormat === 'mobi') {
                    if (bm.cfi && bm.cfi.startsWith('mobi-') && mobiIframe && mobiIframe.contentWindow) {
                        const pct = parseInt(bm.cfi.replace('mobi-', ''), 10);
                        const doc = mobiIframe.contentDocument;
                        const win = mobiIframe.contentWindow;
                        const sHeight = doc.documentElement.scrollHeight - win.innerHeight;
                        win.scrollTo({ top: (pct / 100) * sHeight, behavior: 'smooth' });
                    }
                } else {
                    if (rendition) rendition.display(bm.cfi);
                }
                setDrawerOpen(false);
                showToast(`Jumped to ${bm.title || 'bookmark'}`, 'info');
            });

            card.querySelector('.btn-delete-bookmark').addEventListener('click', async (e) => {
                e.stopPropagation();
                await window.storageEngine.removeBookmark(book.id, bm.id);
                showToast('Bookmark removed', 'info');
                await renderBookmarksList();
            });

            bookmarkList.appendChild(card);
        });
    }

    async function checkIfCurrentPageIsBookmarked(currentCfi) {
        const curBook = await window.storageEngine.getBook(book.id);
        if (!curBook) return;
        const bookmarks = curBook.bookmarks || [];
        const isBm = bookmarks.some(b => b.cfi === currentCfi);

        if (isBm) {
            if (btnAddBookmark) {
                btnAddBookmark.classList.add('is-bookmarked');
                bookmarkIcon.innerHTML = '<img src="assets/images/icons/star_large.png" alt="" class="w-3.5 h-3.5 pixel-art-img">';
                bookmarkText.innerText = 'Bookmarked';
            }
            if (pageBookmarkRibbon) pageBookmarkRibbon.classList.add('active');
            if (btnSidebarBookmark) {
                btnSidebarBookmark.classList.add('is-bookmarked');
                if (sidebarBookmarkIcon) sidebarBookmarkIcon.innerHTML = '<img src="assets/images/icons/star_large.png" alt="" class="w-3.5 h-3.5 pixel-art-img">';
                if (sidebarBookmarkText) sidebarBookmarkText.innerText = 'Page Bookmarked';
            }
        } else {
            if (btnAddBookmark) {
                btnAddBookmark.classList.remove('is-bookmarked');
                bookmarkIcon.innerHTML = '<img src="assets/images/icons/star.png" alt="" class="w-3.5 h-3.5 pixel-art-img">';
                bookmarkText.innerText = 'Bookmark';
            }
            if (pageBookmarkRibbon) pageBookmarkRibbon.classList.remove('active');
            if (btnSidebarBookmark) {
                btnSidebarBookmark.classList.remove('is-bookmarked');
                if (sidebarBookmarkIcon) sidebarBookmarkIcon.innerHTML = '<img src="assets/images/icons/star.png" alt="" class="w-3.5 h-3.5 pixel-art-img">';
                if (sidebarBookmarkText) sidebarBookmarkText.innerText = 'Bookmark Current Page';
            }
        }
    }

    const tabHighlights = document.getElementById('tabHighlights');
    const tabSearch = document.getElementById('tabSearch');
    const highlightsList = document.getElementById('highlightsList');
    const highlightCount = document.getElementById('highlightCount');
    const searchPanel = document.getElementById('searchPanel');

    function setActiveDrawerTab(tabName) {
        const tabs = [
            { btn: tabChapters, panel: tocList, name: 'chapters' },
            { btn: tabBookmarks, panel: bookmarkList, name: 'bookmarks' },
            { btn: tabHighlights, panel: highlightsList, name: 'highlights' },
            { btn: tabSearch, panel: searchPanel, name: 'search' }
        ];
        tabs.forEach(t => {
            if (!t.btn || !t.panel) return;
            if (t.name === tabName) {
                t.btn.classList.add('active');
                t.panel.classList.remove('hidden');
            } else {
                t.btn.classList.remove('active');
                t.panel.classList.add('hidden');
            }
        });
    }

    function showBookmarksTab() { setActiveDrawerTab('bookmarks'); }
    function showChaptersTab() { setActiveDrawerTab('chapters'); }
    function showHighlightsTab() { setActiveDrawerTab('highlights'); }
    function showSearchTab() {
        setActiveDrawerTab('search');
        const inp = document.getElementById('inBookSearchInput');
        if (inp) setTimeout(() => inp.focus(), 80);
    }

    tabChapters.addEventListener('click', showChaptersTab);
    tabBookmarks.addEventListener('click', showBookmarksTab);
    if (tabHighlights) tabHighlights.addEventListener('click', showHighlightsTab);
    if (tabSearch) tabSearch.addEventListener('click', showSearchTab);

    function renderChapters(toc) {
        tocList.innerHTML = '';
        if (!toc || toc.length === 0) {
            tocList.innerHTML = '<p class="text-xs text-[#786457] p-3">No table of contents available.</p>';
            return;
        }

        toc.forEach(item => {
            const link = document.createElement('a');
            link.className = 'toc-item';
            link.innerText = item.label ? item.label.trim() : 'Chapter';
            link.href = 'javascript:void(0)';
            link.addEventListener('click', () => {
                if (rendition) rendition.display(item.href);
                setDrawerOpen(false);
                updateChapterTitle(item.label.trim());
            });
            tocList.appendChild(link);
        });
    }

    // --- Appearance Controls & Custom Typography ---
    if (btnAppearance) {
        btnAppearance.addEventListener('click', (e) => {
            e.stopPropagation();
            appearanceMenu.classList.toggle('show');
        });
    }

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.dropdown-wrapper') && appearanceMenu) appearanceMenu.classList.remove('show');
    });

    themeChoices.forEach(btn => {
        btn.addEventListener('click', () => {
            const chosen = btn.dataset.theme;
            currentTheme = chosen;
            localStorage.setItem('cozy_reader_theme', chosen);

            themeChoices.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            if (window.SoundFx) window.SoundFx.play('toggle');
            applyCurrentTheme();
        });
    });

    fontButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const font = btn.dataset.font;
            currentFontFamily = font;
            localStorage.setItem('cozy_reader_font', font);

            fontButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            applyCurrentTheme();
        });
    });

    spacingButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            currentLineHeight = btn.dataset.spacing || '1.65';
            localStorage.setItem('cozy_reader_line_height', currentLineHeight);
            spacingButtons.forEach(b => b.classList.toggle('active', b === btn));
            applyCurrentTheme();
        });
    });

    alignButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            currentTextAlign = btn.dataset.align || 'left';
            localStorage.setItem('cozy_reader_align', currentTextAlign);
            alignButtons.forEach(b => b.classList.toggle('active', b === btn));
            applyCurrentTheme();
        });
    });

    if (btnFontInc) {
        btnFontInc.addEventListener('click', () => {
            if (currentFontSize < 180) {
                currentFontSize += 10;
                updateFontSize();
            }
        });
    }

    if (btnFontDec) {
        btnFontDec.addEventListener('click', () => {
            if (currentFontSize > 70) {
                currentFontSize -= 10;
                updateFontSize();
            }
        });
    }

    function updateFontSize() {
        if (fontSizeDisplay) fontSizeDisplay.innerText = currentFontSize + '%';
        localStorage.setItem('cozy_reader_font_size', currentFontSize);
        applyCurrentTheme();
    }

    // --- Progress Persistence ---
    let saveTimer;
    let hasPlayedLevelUp = false;
    function saveReadingProgress(cfi, progress) {
        const scrubSlider = document.getElementById('readerScrubSlider');
        const scrubPct = document.getElementById('readerScrubPct');
        if (scrubSlider) scrubSlider.value = Math.round(progress || 0);
        if (scrubPct) scrubPct.innerText = `${Math.round(progress || 0)}%`;
        if (progress >= 100 && !hasPlayedLevelUp && (!book.reading_progress || book.reading_progress < 100)) {
            hasPlayedLevelUp = true;
            if (window.SoundFx) window.SoundFx.play('levelUp');
            showToast('Book completed! Dangle ribbon awarded on shelf ~', 'success');
        }
        clearTimeout(saveTimer);
        saveTimer = setTimeout(async () => {
            try {
                await window.storageEngine.updateProgress(book.id, progress, cfi);
            } catch (err) {}
        }, 1200);
    }

    function showToast(msg, type = 'success') {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerHTML = `<span>${escapeHtml(msg)}</span>`;
        const tc = document.getElementById('toastContainer');
        if (tc) tc.appendChild(toast);
        setTimeout(() => toast.remove(), 2500);
    }

    // Return to shelf link sound
    const btnBackToShelf = document.querySelector('a[href="index.html"]');
    if (btnBackToShelf) {
        btnBackToShelf.addEventListener('click', () => {
            if (window.SoundFx) window.SoundFx.play('cancel');
        });
    }

    // Android Hardware / Gesture Back Button: close open reader panels or return to bookshelf
    try {
        const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
        if (capApp && typeof capApp.addListener === 'function') {
            capApp.addListener('backButton', () => {
                const openPanel = document.querySelector('.reader-drawer.active, .modal-backdrop.active, #tocDrawer.open, #settingsDrawer.open');
                if (openPanel) {
                    openPanel.classList.remove('active', 'open');
                    return;
                }
                window.location.href = 'index.html';
            });
        }
    } catch (e) {}

    function escapeHtml(str) {
        if (!str) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.addEventListener('resize', () => {
        if (rendition) rendition.resize();
        if (bookFormat === 'pdf' && currentReadingMode !== 'scroll') {
            renderPdfPaginatedMode();
        }
    });

    // =========================================================
    // BRIGHTNESS & WARMTH FILTER OVERLAY
    // =========================================================
    const brightnessSlider = document.getElementById('brightnessSlider');
    const brightnessDisplay = document.getElementById('brightnessDisplay');
    const warmthSlider = document.getElementById('warmthSlider');
    const warmthDisplay = document.getElementById('warmthDisplay');
    const readingFilterOverlay = document.getElementById('readingFilterOverlay');

    let currentBrightness = parseInt(localStorage.getItem('reader_brightness') || '100', 10);
    let currentWarmth = parseInt(localStorage.getItem('reader_warmth') || '0', 10);

    function applyReadingFilter() {
        if (brightnessSlider) brightnessSlider.value = currentBrightness;
        if (brightnessDisplay) brightnessDisplay.innerText = currentBrightness + '%';
        if (warmthSlider) warmthSlider.value = currentWarmth;
        if (warmthDisplay) warmthDisplay.innerText = currentWarmth + '%';

        if (readingFilterOverlay) {
            const dimAlpha = Math.max(0, Math.min(0.65, (100 - currentBrightness) / 100));
            const warmAlpha = Math.max(0, Math.min(0.35, (currentWarmth / 100) * 0.55));
            if (warmAlpha > 0 && dimAlpha > 0) {
                readingFilterOverlay.style.background = `linear-gradient(rgba(0,0,0,${dimAlpha}), rgba(0,0,0,${dimAlpha})), rgba(255, 170, 70, ${warmAlpha})`;
            } else if (warmAlpha > 0) {
                readingFilterOverlay.style.background = `rgba(255, 170, 70, ${warmAlpha})`;
            } else if (dimAlpha > 0) {
                readingFilterOverlay.style.background = `rgba(0, 0, 0, ${dimAlpha})`;
            } else {
                readingFilterOverlay.style.background = 'transparent';
            }
        }
    }

    if (brightnessSlider) {
        brightnessSlider.addEventListener('input', (e) => {
            currentBrightness = parseInt(e.target.value, 10) || 100;
            localStorage.setItem('reader_brightness', currentBrightness);
            applyReadingFilter();
        });
    }

    if (warmthSlider) {
        warmthSlider.addEventListener('input', (e) => {
            currentWarmth = parseInt(e.target.value, 10) || 0;
            localStorage.setItem('reader_warmth', currentWarmth);
            applyReadingFilter();
        });
    }
    applyReadingFilter();

    // =========================================================
    // PDF & MOBI TAP-ZONE NAVIGATION (LEFT / CENTER / RIGHT)
    // =========================================================
    if (epubViewer) {
        epubViewer.addEventListener('click', (e) => {
            if (bookFormat !== 'pdf' && bookFormat !== 'mobi') return;
            if (e.target && e.target.closest && e.target.closest('a, button, input')) return;
            const sel = window.getSelection ? window.getSelection().toString().trim() : '';
            if (sel) return;

            const width = window.innerWidth;
            if (currentReadingMode !== 'scroll' && bookFormat === 'pdf') {
                if (e.clientX < width * 0.25) {
                    pdfPrevPage();
                    return;
                }
                if (e.clientX > width * 0.75) {
                    pdfNextPage();
                    return;
                }
            }
            if (e.clientX >= width * 0.25 && e.clientX <= width * 0.75) {
                if (typeof toggleZenMode === 'function') toggleZenMode();
            }
        });
    }

    // =========================================================
    // HIGHLIGHTS & NOTES ENGINE (EPUB)
    // =========================================================
    const selectionPopover = document.getElementById('selectionPopover');
    const btnSelectionNote = document.getElementById('btnSelectionNote');
    const btnSelectionCopy = document.getElementById('btnSelectionCopy');
    const btnSelectionClose = document.getElementById('btnSelectionClose');
    let pendingSelection = null;

    window.__hideSelectionPopover = function () {
        if (selectionPopover) selectionPopover.classList.add('hidden');
        pendingSelection = null;
    };

    const HIGHLIGHT_STYLES = {
        yellow: { fill: '#fde047', 'fill-opacity': '0.42', 'mix-blend-mode': 'multiply' },
        mint:   { fill: '#6ee7b7', 'fill-opacity': '0.45', 'mix-blend-mode': 'multiply' },
        rose:   { fill: '#fda4af', 'fill-opacity': '0.48', 'mix-blend-mode': 'multiply' }
    };

    window.__applySavedEpubHighlights = function () {
        if (!rendition || !book || !Array.isArray(book.highlights)) return;
        for (const h of book.highlights) {
            if (h.cfi) {
                const c = HIGHLIGHT_STYLES[h.color] ? h.color : 'yellow';
                try {
                    rendition.annotations.add('highlight', h.cfi, { id: h.id }, null, `hl-${c}`, HIGHLIGHT_STYLES[c]);
                } catch (e) {}
            }
        }
        renderHighlightsList();
    };

    window.__handleEpubSelection = function (cfiRange, contents) {
        if (!contents || !contents.window || !selectionPopover) return;
        const sel = contents.window.getSelection();
        const text = sel ? sel.toString().trim() : '';
        if (!text) return;

        let x = window.innerWidth / 2;
        let y = 90;
        try {
            const range = sel.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            const iframe = epubViewer.querySelector('iframe');
            const frameRect = iframe ? iframe.getBoundingClientRect() : { left: 0, top: 0 };
            x = Math.max(90, Math.min(window.innerWidth - 90, frameRect.left + rect.left + rect.width / 2));
            y = Math.max(64, frameRect.top + rect.top - 10);
        } catch (e) {}

        pendingSelection = { cfi: cfiRange, text, contents };
        selectionPopover.style.left = `${x}px`;
        selectionPopover.style.top = `${y}px`;
        selectionPopover.classList.remove('hidden');
    };

    async function saveHighlightFromSelection(color = 'yellow', note = '') {
        if (!pendingSelection || !book || !window.storageEngine) return;
        const { cfi, text, contents } = pendingSelection;
        const chapter = chapterTitle ? chapterTitle.innerText : '';
        const saved = await window.storageEngine.addHighlight(book.id, { cfi, text, note, color, chapter });
        if (saved) {
            book.highlights = book.highlights || [];
            book.highlights.push(saved);
            if (rendition) {
                const c = HIGHLIGHT_STYLES[color] ? color : 'yellow';
                try {
                    rendition.annotations.add('highlight', cfi, { id: saved.id }, null, `hl-${c}`, HIGHLIGHT_STYLES[c]);
                } catch (e) {}
            }
            renderHighlightsList();
            showToast(note ? 'Note saved!' : 'Highlight saved!', 'success');
            if (window.SoundFx) window.SoundFx.play('pop');
        }
        try {
            if (contents && contents.window) contents.window.getSelection().removeAllRanges();
        } catch (e) {}
        window.__hideSelectionPopover();
    }

    if (selectionPopover) {
        selectionPopover.querySelectorAll('.sel-hl-dot').forEach(btn => {
            btn.addEventListener('click', () => {
                saveHighlightFromSelection(btn.dataset.color || 'yellow', '');
            });
        });
    }
    if (btnSelectionNote) {
        btnSelectionNote.addEventListener('click', () => {
            if (!pendingSelection) return;
            const note = prompt('Add a note to this passage:', '');
            if (note !== null) {
                saveHighlightFromSelection('yellow', note.trim());
            }
        });
    }
    if (btnSelectionCopy) {
        btnSelectionCopy.addEventListener('click', async () => {
            if (!pendingSelection) return;
            try {
                await navigator.clipboard.writeText(pendingSelection.text);
                showToast('Copied quote!', 'success');
            } catch (e) {}
            window.__hideSelectionPopover();
        });
    }
    if (btnSelectionClose) {
        btnSelectionClose.addEventListener('click', window.__hideSelectionPopover);
    }

    function renderHighlightsList() {
        if (!highlightsList) return;
        const items = (book && Array.isArray(book.highlights)) ? book.highlights : [];
        if (highlightCount) highlightCount.innerText = items.length;
        highlightsList.innerHTML = '';

        if (items.length === 0) {
            highlightsList.innerHTML = '<p class="text-xs text-[#786457] p-3 italic">Select any text while reading an EPUB to highlight it or attach a note.</p>';
            return;
        }

        const colorMap = { yellow: '#fde68a', mint: '#bbf7d0', rose: '#fecdd3' };
        items.slice().reverse().forEach(h => {
            const card = document.createElement('div');
            card.className = 'highlight-card mb-2 text-xs';
            card.innerHTML = `
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="inline-flex items-center gap-1.5 font-bold opacity-75">
                        <span style="width:10px;height:10px;border-radius:50%;display:inline-block;border:1px solid #2c221e;background:${colorMap[h.color] || '#fde68a'};"></span>
                        ${escapeHtml(h.chapter || 'Passage')}
                    </span>
                    <button type="button" class="text-[11px] font-bold text-[#b84a39] hover:underline btn-del-hl">Delete</button>
                </div>
                <p class="italic text-[#3d3028] line-clamp-3 mb-1">“${escapeHtml(h.text)}”</p>
                ${h.note ? `<p class="bg-[#faedcd] px-2 py-1 rounded text-[#2c221e] font-semibold mt-1">${escapeHtml(h.note)}</p>` : ''}
                <div class="flex items-center justify-between mt-1.5 text-[10px] opacity-65">
                    <span>${escapeHtml(h.date || '')}</span>
                    <button type="button" class="font-bold underline btn-edit-note">${h.note ? 'Edit Note' : '+ Add Note'}</button>
                </div>
            `;

            card.addEventListener('click', (e) => {
                if (e.target.closest('.btn-del-hl') || e.target.closest('.btn-edit-note')) return;
                if (rendition && h.cfi) {
                    rendition.display(h.cfi);
                    setDrawerOpen(false);
                }
            });

            card.querySelector('.btn-del-hl').addEventListener('click', async (e) => {
                e.stopPropagation();
                await window.storageEngine.removeHighlight(book.id, h.id);
                book.highlights = (book.highlights || []).filter(x => x.id !== h.id);
                if (rendition && h.cfi) {
                    try { rendition.annotations.remove(h.cfi, 'highlight'); } catch (err) {}
                }
                renderHighlightsList();
                showToast('Highlight removed', 'success');
            });

            card.querySelector('.btn-edit-note').addEventListener('click', async (e) => {
                e.stopPropagation();
                const updated = prompt('Edit note:', h.note || '');
                if (updated === null) return;
                await window.storageEngine.updateHighlightNote(book.id, h.id, updated.trim());
                h.note = updated.trim();
                renderHighlightsList();
                showToast('Note updated', 'success');
            });

            highlightsList.appendChild(card);
        });
    }
    setTimeout(renderHighlightsList, 300);

    // =========================================================
    // IN-BOOK SEARCH (EPUB, PDF, MOBI)
    // =========================================================
    const inBookSearchInput = document.getElementById('inBookSearchInput');
    const btnRunBookSearch = document.getElementById('btnRunBookSearch');
    const inBookSearchResults = document.getElementById('inBookSearchResults');

    async function runInBookSearch() {
        if (!inBookSearchInput || !inBookSearchResults) return;
        const query = inBookSearchInput.value.trim();
        if (!query || query.length < 2) {
            inBookSearchResults.innerHTML = '<p class="text-[#786457] p-2 italic">Enter at least 2 characters to search.</p>';
            return;
        }

        inBookSearchResults.innerHTML = '<p class="text-[#786457] p-2 font-bold">Searching book...</p>';
        const results = [];

        try {
            if (bookFormat === 'epub' && epubBook && epubBook.spine) {
                for (const item of epubBook.spine.spineItems) {
                    try {
                        await item.load(epubBook.load.bind(epubBook));
                        const found = await item.find(query);
                        for (const f of found) {
                            results.push({ label: item.idref || 'Section', excerpt: f.excerpt, cfi: f.cfi });
                            if (results.length >= 40) break;
                        }
                        item.unload();
                    } catch (e) {}
                    if (results.length >= 40) break;
                }
            } else if (bookFormat === 'pdf' && pdfDoc) {
                const qLower = query.toLowerCase();
                for (let p = 1; p <= pdfTotalPages; p++) {
                    const page = await pdfDoc.getPage(p);
                    const tc = await page.getTextContent();
                    const pageText = tc.items.map(it => it.str).join(' ');
                    const idx = pageText.toLowerCase().indexOf(qLower);
                    if (idx !== -1) {
                        const start = Math.max(0, idx - 35);
                        const end = Math.min(pageText.length, idx + query.length + 55);
                        results.push({ label: `Page ${p}`, excerpt: '...' + pageText.slice(start, end) + '...', pageNum: p });
                        if (results.length >= 40) break;
                    }
                }
            } else if (bookFormat === 'mobi') {
                const mobiFrame = epubViewer ? epubViewer.querySelector('iframe') : null;
                const docText = mobiFrame && mobiFrame.contentDocument && mobiFrame.contentDocument.body
                    ? mobiFrame.contentDocument.body.innerText
                    : '';
                const qLower = query.toLowerCase();
                let pos = 0;
                while (results.length < 40) {
                    const idx = docText.toLowerCase().indexOf(qLower, pos);
                    if (idx === -1) break;
                    const start = Math.max(0, idx - 35);
                    const end = Math.min(docText.length, idx + query.length + 55);
                    results.push({ label: `Match ${results.length + 1}`, excerpt: '...' + docText.slice(start, end) + '...', offsetRatio: idx / Math.max(1, docText.length) });
                    pos = idx + query.length;
                }
            }
        } catch (err) {
            console.error('Search error:', err);
        }

        inBookSearchResults.innerHTML = '';
        if (results.length === 0) {
            inBookSearchResults.innerHTML = `<p class="text-[#786457] p-2 italic">No matches found for "${escapeHtml(query)}".</p>`;
            return;
        }

        results.forEach(r => {
            const card = document.createElement('div');
            card.className = 'search-result-card';
            // Convert raw chapter IDs like "chapter2" -> "Chapter 2"
            const prettyLabel = String(r.label || '').replace(/^chapter(\d+)$/i, 'Chapter $1');
            const safeExcerpt = escapeHtml(r.excerpt || '');
            const safeQuery = escapeHtml(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const highlightedExcerpt = safeQuery
                ? safeExcerpt.replace(new RegExp(`(${safeQuery})`, 'gi'), '<mark>$1</mark>')
                : safeExcerpt;
            card.innerHTML = `
                <div class="font-bold text-[11px] text-[#e07a5f] mb-0.5">${escapeHtml(prettyLabel)}</div>
                <div class="text-xs text-[#2c221e] leading-snug">${highlightedExcerpt}</div>
            `;
            card.addEventListener('click', () => {
                if (bookFormat === 'epub' && rendition && r.cfi) {
                    rendition.display(r.cfi);
                } else if (bookFormat === 'pdf' && r.pageNum) {
                    pdfCurrentPage = r.pageNum;
                    if (currentReadingMode === 'scroll') {
                        const slot = epubViewer.querySelector(`.pdf-scroll-page-slot[data-page-num="${r.pageNum}"]`);
                        if (slot) slot.scrollIntoView({ behavior: 'smooth' });
                    } else {
                        renderPdfPaginatedMode();
                    }
                    updatePdfProgress();
                } else if (bookFormat === 'mobi' && typeof r.offsetRatio === 'number') {
                    const mobiFrame = epubViewer ? epubViewer.querySelector('iframe') : null;
                    if (mobiFrame && mobiFrame.contentWindow && mobiFrame.contentDocument) {
                        const sh = mobiFrame.contentDocument.documentElement.scrollHeight;
                        mobiFrame.contentWindow.scrollTo({ top: Math.floor(sh * r.offsetRatio), behavior: 'smooth' });
                    }
                }
                setDrawerOpen(false);
            });
            inBookSearchResults.appendChild(card);
        });
    }

    if (btnRunBookSearch) btnRunBookSearch.addEventListener('click', runInBookSearch);
    if (inBookSearchInput) {
        inBookSearchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') runInBookSearch();
        });
    }
});
