/**
 * The Cozy Nook - Storage Engine (Safe Local-First IndexedDB)
 * Supports Bookmarks, EPUB covers, reading modes, and shelf customization
 */

class StorageEngine {
    constructor() {
        this.dbName = 'CozyNookDB';
        this.dbVersion = 2;
        this.db = null;
    }

    getSupabaseConfig() {
        return { url: '', key: '', isEnabled: false };
    }

    setSupabaseConfig() {
        // Cloud sync removed per configuration
    }

    async initIndexedDB() {
        if (this.db) return this.db;

        const openDB = () => {
            return new Promise((resolve, reject) => {
                let isSettled = false;
                const timer = setTimeout(() => {
                    if (!isSettled) {
                        isSettled = true;
                        reject(new Error('IndexedDB open timed out after 4 seconds'));
                    }
                }, 4000);

                const req = indexedDB.open(this.dbName, this.dbVersion);

                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains('shelves')) {
                        const shelfStore = db.createObjectStore('shelves', { keyPath: 'id', autoIncrement: true });
                        shelfStore.createIndex('slug', 'slug', { unique: true });
                    }
                    if (!db.objectStoreNames.contains('books')) {
                        const bookStore = db.createObjectStore('books', { keyPath: 'id', autoIncrement: true });
                        bookStore.createIndex('shelf_id', 'shelf_id', { unique: false });
                    }
                };

                req.onblocked = () => {
                    console.warn('CozyNookDB upgrade blocked by an existing open tab.');
                };

                req.onsuccess = async (e) => {
                    if (isSettled) return;
                    isSettled = true;
                    clearTimeout(timer);
                    this.db = e.target.result;
                    this.db.onversionchange = () => {
                        if (this.db) {
                            this.db.close();
                            this.db = null;
                        }
                    };
                    try {
                        await this.seedDefaultDataIfNeeded();
                    } catch (err) {
                        console.warn('Seed error ignored:', err);
                    }
                    resolve(this.db);
                };

                req.onerror = (e) => {
                    if (isSettled) return;
                    isSettled = true;
                    clearTimeout(timer);
                    reject(e.target.error || new Error('IndexedDB open failed'));
                };
            });
        };

        try {
            return await openDB();
        } catch (err) {
            console.warn('Primary IndexedDB initialization failed, starting auto-recovery:', err);
            try {
                await new Promise((resolve) => {
                    const delReq = indexedDB.deleteDatabase(this.dbName);
                    delReq.onsuccess = () => resolve();
                    delReq.onerror = () => resolve();
                    delReq.onblocked = () => resolve();
                });
                return await openDB();
            } catch (recoveryErr) {
                console.error('Self-healing IndexedDB recreation failed:', recoveryErr);
                return null;
            }
        }
    }

    async seedDefaultDataIfNeeded() {
        const shelves = await this.getLocalShelves();
        if (shelves.length === 0) {
            const defaultShelves = [
                { id: 1, name: 'Currently Reading', slug: 'currently-reading', color: '#e07a5f' },
                { id: 2, name: 'Favorites', slug: 'favorites', color: '#81b29a' }
            ];
            for (const s of defaultShelves) {
                await this.saveLocalShelf(s);
            }
        } else {
            // Clean up removed default shelves from existing local databases
            for (const s of shelves) {
                if (s.name === 'Bedtime Stories' || s.name === 'Poetry & Lore' || s.slug === 'bedtime-stories' || s.slug === 'poetry-lore') {
                    await this.deleteLocalShelf(s.id);
                }
            }
        }

        const books = await this.getLocalBooks();
        for (const b of books) {
            if (b.shelf_id === 3 || b.shelf_id === 4) {
                await this.updateLocalBook(b.id, { shelf_id: 1 });
            } else if (b.shelf_id === 2 && !b.is_favorite) {
                await this.updateLocalBook(b.id, { shelf_id: 1, is_favorite: true });
            }
        }

        if (books.length === 0) {
            try {
                const res = await fetch('assets/sample/the_time_machine.epub');
                if (res.ok) {
                    const blob = await res.blob();
                    await this.saveLocalBook({
                        title: 'The Time Machine',
                        author: 'H. G. Wells',
                        description: 'An English scientist invents a device that transports him into the distant year 802,701 AD.',
                        file_blob: blob,
                        file_name: 'the_time_machine.epub',
                        file_size: blob.size,
                        file_type: 'epub',
                        cover_url: 'assets/sample/cover_time_machine.png',
                        shelf_id: 1,
                        reading_progress: 18,
                        last_cfi: '',
                        bookmarks: [
                            { id: 1, cfi: 'epubcfi(/6/6[chapter1]!/4/2/1:0)', title: 'Chapter I: Introduction', date: 'Oct 31, 2026', snippet: 'The Time Traveller was expounding a recondite matter to us...' }
                        ],
                        spine_style: 'upright', // 'upright', 'leaning', or 'stacked'
                        spine_color: '#e07a5f'
                    });
                }
            } catch (err) {
                console.warn('Could not seed sample book:', err);
            }
        }
    }

    // --- SHELVES API ---

    async getShelves() {
        let shelves = [];
        try {
            shelves = await this.getLocalShelves();
        } catch (e) {
            shelves = [];
        }
        shelves = shelves.filter(s => s.name !== 'Bedtime Stories' && s.name !== 'Poetry & Lore' && s.slug !== 'bedtime-stories' && s.slug !== 'poetry-lore');
        if (shelves.length === 0) {
            shelves = [
                { id: 1, name: 'Currently Reading', slug: 'currently-reading', color: '#e07a5f' },
                { id: 2, name: 'Favorites', slug: 'favorites', color: '#81b29a' }
            ];
        }
        return shelves;
    }

    async resetAllLocalData() {
        try {
            if (this.db) {
                this.db.close();
                this.db = null;
            }
            await new Promise((resolve) => {
                const req = indexedDB.deleteDatabase(this.dbName);
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
                req.onblocked = () => resolve();
            });
        } catch (e) {}

        try {
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && (k.startsWith('cozy_') || k.startsWith('lumina_'))) {
                    keysToRemove.push(k);
                }
            }
            keysToRemove.forEach(k => localStorage.removeItem(k));
        } catch (e) {}
    }

    async createShelf(name, color = '#81b29a') {
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.floor(Math.random() * 1000);
        const shelfData = { name, slug, color };
        const localShelf = { id: Date.now(), ...shelfData };
        await this.saveLocalShelf(localShelf);
        return localShelf;
    }

    // --- BOOKS API ---

    async getBooks(shelfId = 'all', searchQuery = '') {
        let books = await this.getLocalBooks();
        books.sort((a, b) => (a.sort_order ?? a.id) - (b.sort_order ?? b.id));

        if (shelfId !== 'all') {
            const sid = parseInt(shelfId, 10);
            if (sid === 2) {
                // Favorites filter: books marked as favorite
                books = books.filter(b => b.is_favorite === true || b.shelf_id === 2);
            } else {
                books = books.filter(b => b.shelf_id === sid || !b.shelf_id);
            }
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            books = books.filter(b => 
                (b.title && b.title.toLowerCase().includes(q)) ||
                (b.author && b.author.toLowerCase().includes(q)) ||
                (b.description && b.description.toLowerCase().includes(q))
            );
        }

        return books;
    }

    async reorderBooks(orderedIds) {
        if (!Array.isArray(orderedIds)) return;
        for (let i = 0; i < orderedIds.length; i++) {
            const id = isNaN(orderedIds[i]) ? orderedIds[i] : parseInt(orderedIds[i], 10);
            await this.updateLocalBook(id, { sort_order: i + 1 });
        }
    }

    async getBook(id) {
        id = isNaN(id) ? id : parseInt(id, 10);
        return this.getLocalBook(id);
    }

    async saveBook({ file, title, author, description, shelf_id, cover_url, spine_color, spine_style, is_favorite, is_shell }) {
        const hasFile = Boolean(file && file.name);
        const fileExt = hasFile ? file.name.split('.').pop().toLowerCase() : 'shell';

        const localRecord = {
            title: title || (hasFile ? file.name.replace(/\.[^/.]+$/, "").replace(/_/g, " ") : 'Untitled Book'),
            author: author || 'Unknown Author',
            description: description || '',
            file_blob: hasFile ? file : null,
            file_name: hasFile ? file.name : '',
            file_size: hasFile ? (file.size || 0) : 0,
            file_type: fileExt,
            is_shell: Boolean(is_shell || !hasFile),
            cover_url: cover_url || '',
            shelf_id: 1,
            is_favorite: Boolean(is_favorite),
            reading_progress: 0,
            last_cfi: '',
            bookmarks: [],
            spine_style: spine_style || 'spine',
            spine_color: spine_color || '#81b29a',
            sort_order: Date.now(),
            created_at: new Date().toISOString()
        };

        const id = await this.saveLocalBook(localRecord);
        localRecord.id = id;
        return localRecord;
    }

    async offloadBookFile(id) {
        id = isNaN(id) ? id : parseInt(id, 10);
        await this.updateLocalBook(id, { file_blob: null, file_size: 0, is_shell: true });
    }

    async updateProgress(id, progress, lastCfi = '') {
        id = isNaN(id) ? id : parseInt(id, 10);
        await this.updateLocalBook(id, { reading_progress: progress, last_cfi: lastCfi });
    }

    async addBookmark(bookId, bookmark) {
        bookId = isNaN(bookId) ? bookId : parseInt(bookId, 10);
        const book = await this.getLocalBook(bookId);
        if (!book) return false;

        const bookmarks = book.bookmarks || [];
        const newBookmark = {
            id: Date.now(),
            cfi: bookmark.cfi,
            title: bookmark.title || 'Bookmark',
            snippet: bookmark.snippet || '',
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        };

        bookmarks.push(newBookmark);
        await this.updateLocalBook(bookId, { bookmarks });
        return newBookmark;
    }

    async removeBookmark(bookId, bookmarkId) {
        bookId = isNaN(bookId) ? bookId : parseInt(bookId, 10);
        const book = await this.getLocalBook(bookId);
        if (!book) return false;

        const bookmarks = (book.bookmarks || []).filter(b => b.id !== bookmarkId);
        await this.updateLocalBook(bookId, { bookmarks });
        return true;
    }

    async addHighlight(bookId, highlight) {
        bookId = isNaN(bookId) ? bookId : parseInt(bookId, 10);
        const book = await this.getLocalBook(bookId);
        if (!book) return false;

        const highlights = book.highlights || [];
        const newHighlight = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            cfi: highlight.cfi || '',
            text: highlight.text || '',
            note: highlight.note || '',
            color: highlight.color || 'yellow',
            chapter: highlight.chapter || '',
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        };

        highlights.push(newHighlight);
        await this.updateLocalBook(bookId, { highlights });
        return newHighlight;
    }

    async updateHighlightNote(bookId, highlightId, note) {
        bookId = isNaN(bookId) ? bookId : parseInt(bookId, 10);
        const book = await this.getLocalBook(bookId);
        if (!book) return false;

        const highlights = (book.highlights || []).map(h =>
            h.id === highlightId ? { ...h, note: note || '' } : h
        );
        await this.updateLocalBook(bookId, { highlights });
        return true;
    }

    async removeHighlight(bookId, highlightId) {
        bookId = isNaN(bookId) ? bookId : parseInt(bookId, 10);
        const book = await this.getLocalBook(bookId);
        if (!book) return false;

        const highlights = (book.highlights || []).filter(h => h.id !== highlightId);
        await this.updateLocalBook(bookId, { highlights });
        return true;
    }

    async getStorageStats() {
        const books = await this.getLocalBooks();
        let totalBytes = 0;
        for (const b of books) {
            if (b.file_blob && b.file_blob.size) {
                totalBytes += b.file_blob.size;
            } else if (b.file_size) {
                totalBytes += b.file_size;
            }
        }
        return { bookCount: books.length, totalBytes };
    }

    async exportLibraryBackup() {
        if (typeof JSZip === 'undefined') {
            throw new Error('JSZip is not loaded');
        }
        const zip = new JSZip();
        const shelves = await this.getLocalShelves();
        const books = await this.getLocalBooks();
        const booksFolder = zip.folder('books');

        const exportedBooks = [];
        for (const b of books) {
            const copy = { ...b };
            delete copy.file_blob;
            if (b.file_blob) {
                const safeName = (b.file_name || `${b.id}.epub`).replace(/[^a-zA-Z0-9._-]/g, '_');
                const entryName = `${b.id}_${safeName}`;
                booksFolder.file(entryName, b.file_blob);
                copy._backup_file_entry = `books/${entryName}`;
            }
            exportedBooks.push(copy);
        }

        const settingsKeys = [
            'cozy_shelf_decor_v1',
            'cozy_wood_theme',
            'cozy_sound_enabled',
            'reader_theme',
            'reader_font',
            'reader_font_size',
            'reader_mode',
            'reader_brightness',
            'reader_warmth'
        ];
        const settings = {};
        for (const key of settingsKeys) {
            const val = localStorage.getItem(key);
            if (val !== null) settings[key] = val;
        }

        const manifest = {
            version: 1,
            app: 'lumina-bookshelf',
            exported_at: new Date().toISOString(),
            shelves,
            books: exportedBooks,
            settings
        };

        zip.file('lumina-backup.json', JSON.stringify(manifest, null, 2));
        return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    }

    async importLibraryBackup(file) {
        if (typeof JSZip === 'undefined') {
            throw new Error('JSZip is not loaded');
        }
        const zip = await JSZip.loadAsync(file);
        const manifestFile = zip.file('lumina-backup.json');
        if (!manifestFile) {
            throw new Error('Invalid backup file: missing lumina-backup.json');
        }

        const manifest = JSON.parse(await manifestFile.async('string'));
        if (!manifest || !Array.isArray(manifest.books)) {
            throw new Error('Invalid backup manifest format');
        }

        // Restore shelves (merge by name)
        const existingShelves = await this.getLocalShelves();
        const existingShelfNames = new Set(existingShelves.map(s => (s.name || '').toLowerCase()));
        if (Array.isArray(manifest.shelves)) {
            for (const s of manifest.shelves) {
                if (s.name && !existingShelfNames.has(s.name.toLowerCase())) {
                    await this.saveLocalShelf({ name: s.name, color: s.color || '#81b29a' });
                    existingShelfNames.add(s.name.toLowerCase());
                }
            }
        }

        // Restore books (skip exact duplicates by title+file_name, or add new)
        const existingBooks = await this.getLocalBooks();
        const existingKeys = new Set(
            existingBooks.map(b => `${(b.title || '').toLowerCase()}::${(b.file_name || '').toLowerCase()}`)
        );

        let restoredCount = 0;
        let skippedCount = 0;
        for (const b of manifest.books) {
            const key = `${(b.title || '').toLowerCase()}::${(b.file_name || '').toLowerCase()}`;
            if (existingKeys.has(key)) {
                skippedCount++;
                continue;
            }

            let fileBlob = null;
            if (b._backup_file_entry) {
                const entry = zip.file(b._backup_file_entry);
                if (entry) {
                    const rawBlob = await entry.async('blob');
                    const mimeType = b.file_type === 'pdf' ? 'application/pdf' : 'application/epub+zip';
                    fileBlob = new File([rawBlob], b.file_name || 'book.epub', { type: mimeType });
                }
            }

            const record = { ...b };
            delete record.id;
            delete record._backup_file_entry;
            if (fileBlob) {
                record.file_blob = fileBlob;
            }

            await this.saveLocalBook(record);
            existingKeys.add(key);
            restoredCount++;
        }

        // Restore UI & reader settings
        if (manifest.settings && typeof manifest.settings === 'object') {
            for (const [k, v] of Object.entries(manifest.settings)) {
                if (typeof v === 'string') {
                    localStorage.setItem(k, v);
                }
            }
        }

        return { restoredCount, skippedCount };
    }

    async updateBookSpineStyle(id, spine_style) {
        id = isNaN(id) ? id : parseInt(id, 10);
        await this.updateLocalBook(id, { spine_style });
    }

    async updateBook(id, updates) {
        id = isNaN(id) ? id : parseInt(id, 10);
        await this.updateLocalBook(id, updates);
    }

    async deleteBook(id) {
        id = isNaN(id) ? id : parseInt(id, 10);
        await this.deleteLocalBook(id);
    }

    // --- IndexedDB Primitives ---

    getLocalShelves() {
        return new Promise((resolve) => {
            const tx = this.db.transaction('shelves', 'readonly');
            const store = tx.objectStore('shelves');
            const req = store.getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => resolve([]);
        });
    }

    saveLocalShelf(shelf) {
        return new Promise((resolve) => {
            const tx = this.db.transaction('shelves', 'readwrite');
            const store = tx.objectStore('shelves');
            store.put(shelf);
            tx.oncomplete = () => resolve(shelf);
        });
    }

    deleteLocalShelf(id) {
        return new Promise((resolve) => {
            const tx = this.db.transaction('shelves', 'readwrite');
            const store = tx.objectStore('shelves');
            store.delete(id);
            tx.oncomplete = () => resolve(true);
        });
    }

    getLocalBooks() {
        return new Promise((resolve) => {
            const tx = this.db.transaction('books', 'readonly');
            const store = tx.objectStore('books');
            const req = store.getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => resolve([]);
        });
    }

    getLocalBook(id) {
        return new Promise((resolve) => {
            const tx = this.db.transaction('books', 'readonly');
            const store = tx.objectStore('books');
            const req = store.get(id);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        });
    }

    saveLocalBook(book) {
        return new Promise((resolve) => {
            const tx = this.db.transaction('books', 'readwrite');
            const store = tx.objectStore('books');
            const req = store.add(book);
            req.onsuccess = (e) => resolve(e.target.result);
        });
    }

    updateLocalBook(id, updates) {
        return new Promise(async (resolve) => {
            const book = await this.getLocalBook(id);
            if (!book) return resolve(false);
            const updated = Object.assign(book, updates);
            const tx = this.db.transaction('books', 'readwrite');
            const store = tx.objectStore('books');
            store.put(updated);
            tx.oncomplete = () => resolve(true);
        });
    }

    deleteLocalBook(id) {
        return new Promise((resolve) => {
            const tx = this.db.transaction('books', 'readwrite');
            const store = tx.objectStore('books');
            store.delete(id);
            tx.oncomplete = () => resolve(true);
        });
    }
}

window.storageEngine = new StorageEngine();
