type Track = { id: string; src: string; title: string; artist: string; album: string; cover: string; duration: number };
type SavedMusic = { id?: string; time?: number; volume?: number; mode?: number };
declare const __MUSIC_ENABLED__: boolean;
const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector);
const $$ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(selector));
const readSaved = (): SavedMusic => { try { return JSON.parse(localStorage.getItem('blog-music') || '{}') || {}; } catch { return {}; } };
const clock = (n: number) => Number.isFinite(n) && n >= 0 ? `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}` : '0:00';

class MusicPlayer {
    audio = $<HTMLAudioElement>('#site-audio')!;
    tracks: Track[] = JSON.parse($('#music-library')?.textContent || '[]');
    index = 0;
    mode = 0;
    status = '';
    pendingTime = 0;
    lastSave = 0;
    constructor() {
        const saved = readSaved();
        const savedIndex = this.tracks.findIndex(t => t.id === saved.id);
        this.index = Math.max(0, savedIndex);
        this.mode = [0, 1, 2].includes(saved.mode!) ? saved.mode! : 0;
        this.audio.volume = typeof saved.volume === 'number' && Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : .7;
        if (this.tracks.length) this.select(this.index, false, savedIndex >= 0 && Number.isFinite(saved.time) ? Math.max(0, saved.time!) : 0);
        this.audio.addEventListener('loadedmetadata', () => {
            if (this.pendingTime && Number.isFinite(this.audio.duration)) {
                this.audio.currentTime = Math.min(this.pendingTime, Math.max(0, this.audio.duration - .1));
                this.pendingTime = 0;
            }
            this.render();
        });
        ['play', 'pause', 'durationchange', 'volumechange', 'timeupdate'].forEach(event => this.audio.addEventListener(event, () => {
            this.render();
            if (event !== 'timeupdate' || Date.now() - this.lastSave > 2000) this.save();
        }));
        this.audio.addEventListener('ended', () => this.mode === 1 ? this.select(this.index, true) : this.next(1));
        this.audio.addEventListener('error', () => {
            this.status = '这首音频无法播放，请检查文件格式或选择其他歌曲。';
            this.render();
        });
        document.addEventListener('click', event => {
            const button = (event.target as Element).closest<HTMLElement>('[data-music]');
            if (!button) return;
            switch (button.dataset.music) {
                case 'toggle': this.audio.paused ? this.play() : this.audio.pause(); break;
                case 'previous': if (this.audio.currentTime > 3) this.audio.currentTime = 0; else this.next(-1); break;
                case 'next': this.next(1); break;
                case 'repeat': this.mode = (this.mode + 1) % 3; this.save(); this.render(); break;
                case 'select': this.select(Number(button.dataset.index), true); break;
            }
        });
        document.addEventListener('input', event => {
            const input = event.target as HTMLInputElement;
            if (input.matches('[data-volume]')) this.audio.volume = Number(input.value);
            if (input.matches('[data-seek]')) {
                const duration = this.duration();
                if (duration) {
                    const time = Number(input.value) / 1000 * duration;
                    if (this.audio.readyState >= 1) this.audio.currentTime = time;
                    else this.pendingTime = time;
                    this.save(); this.render();
                }
            }
        });
        window.addEventListener('pagehide', () => this.save());
        if ('mediaSession' in navigator) {
            const actions: [MediaSessionAction, () => void][] = [
                ['play', () => this.play()], ['pause', () => this.audio.pause()],
                ['previoustrack', () => this.next(-1)], ['nexttrack', () => this.next(1)],
            ];
            actions.forEach(([name, handler]) => { try { navigator.mediaSession.setActionHandler(name, handler); } catch {} });
        }
        this.mount();
    }
    duration() { return Number.isFinite(this.audio.duration) ? this.audio.duration : this.tracks[this.index]?.duration || 0; }
    save() {
        this.lastSave = Date.now();
        try { localStorage.setItem('blog-music', JSON.stringify({ id: this.tracks[this.index]?.id, time: this.pendingTime || this.audio.currentTime, volume: this.audio.volume, mode: this.mode })); } catch {}
    }
    async play() {
        if (!this.tracks.length) return;
        this.status = '';
        try { await this.audio.play(); }
        catch (error) { if ((error as Error).name !== 'AbortError') this.status = '未能开始播放，请再次点击播放，或选择其他歌曲。'; }
        this.render();
    }
    select(index: number, autoplay: boolean, time = 0) {
        if (!this.tracks[index]) return;
        this.index = index; this.pendingTime = time; this.status = '';
        this.audio.src = this.tracks[index].src;
        if ('mediaSession' in navigator && 'MediaMetadata' in window) {
            const track = this.tracks[index];
            navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: track.album,
                artwork: track.cover ? [{ src: new URL(track.cover, location.href).href }] : [] });
        }
        this.save(); this.render();
        if (autoplay) void this.play();
    }
    next(direction: number) {
        if (!this.tracks.length) return;
        const count = this.tracks.length;
        const next = this.mode === 2 && count > 1 ? (this.index + 1 + Math.floor(Math.random() * (count - 1))) % count : (this.index + direction + count) % count;
        this.select(next, true);
    }
    mount() {
        $$('[data-player]').forEach(panel => {
            const list = $('[data-track-list]', panel)!;
            list.replaceChildren(...this.tracks.map((track, index) => {
                const item = document.createElement('li');
                const button = document.createElement('button');
                button.type = 'button'; button.dataset.music = 'select'; button.dataset.index = String(index);
                button.textContent = track.artist ? `${track.title} / ${track.artist}` : track.title;
                item.append(button); return item;
            }));
        });
        this.render();
    }
    render() {
        const track = this.tracks[this.index];
        const title = track?.title || '还没有音乐';
        $$('[data-mobile-title]').forEach(el => el.textContent = title);
        $$('[data-player]').forEach(panel => {
            $('[data-track-title]', panel)!.textContent = title;
            $('[data-track-artist]', panel)!.textContent = track?.artist || '';
            const cover = $('[data-cover]', panel)!;
            if (cover.dataset.src !== (track?.cover || '')) {
                cover.dataset.src = track?.cover || '';
                cover.replaceChildren();
                if (track?.cover) { const img = document.createElement('img'); img.src = track.cover; img.alt = ''; cover.append(img); }
                else { const note = document.createElement('span'); note.textContent = '♫'; cover.append(note); }
            }
            const playing = !this.audio.paused;
            const toggle = $('[data-music="toggle"]', panel)!;
            toggle.textContent = playing ? 'Ⅱ' : '▶';
            toggle.setAttribute('aria-label', playing ? '暂停' : '播放'); toggle.title = playing ? '暂停' : '播放';
            panel.classList.toggle('is-playing', playing);
            $('[data-music="repeat"]', panel)!.textContent = ['列表循环', '单曲循环', '随机播放'][this.mode];
            $('[data-elapsed]', panel)!.textContent = clock(this.pendingTime || this.audio.currentTime);
            $('[data-duration]', panel)!.textContent = clock(this.duration());
            const seek = $<HTMLInputElement>('[data-seek]', panel)!;
            if (document.activeElement !== seek) seek.value = String(this.duration() ? (this.pendingTime || this.audio.currentTime) / this.duration() * 1000 : 0);
            seek.setAttribute('aria-valuetext', `${clock(this.pendingTime || this.audio.currentTime)} / ${clock(this.duration())}`);
            const volume = $<HTMLInputElement>('[data-volume]', panel)!;
            if (document.activeElement !== volume) volume.value = String(this.audio.volume);
            $('[data-track-count]', panel)!.textContent = `(${this.tracks.length})`;
            $('[data-music-status]', panel)!.textContent = this.status || (!track ? '暂时没有收录歌曲。' : '');
            $$<HTMLButtonElement>('button, input', panel).forEach(control => control.disabled = !track);
            $$('[data-index]', panel).forEach(button => {
                const selected = Number(button.dataset.index) === this.index;
                button.classList.toggle('is-current', selected);
                if (selected) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current');
            });
        });
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = this.audio.paused ? 'paused' : 'playing';
    }
}

class Lightbox {
    dialog = $<HTMLDialogElement>('#media-lightbox')!;
    items: HTMLAnchorElement[] = [];
    index = 0;
    trigger: HTMLElement | null = null;
    constructor() {
        document.addEventListener('click', event => {
            const target = event.target as Element;
            const link = target.closest<HTMLAnchorElement>('[data-lightbox]');
            const img = target.closest<HTMLImageElement>('.article-content img');
            if (link) {
                event.preventDefault(); this.open($$<HTMLAnchorElement>('[data-lightbox]'), link);
            } else if (img && !img.closest('a:not(.image-link)')) {
                event.preventDefault();
                const images = $$<HTMLImageElement>('.article-content img').filter(image => !image.closest('a:not(.image-link)'));
                const links = images.map(image => { const a = document.createElement('a'); a.href = image.closest<HTMLAnchorElement>('a.image-link')?.href || image.currentSrc || image.src; a.dataset.title = image.alt; return a; });
                this.trigger = img; this.items = links; this.index = images.indexOf(img); this.show(); this.dialog.showModal();
            }
            if (target.closest('[data-lightbox-close]')) this.dialog.close();
            if (target.closest('[data-lightbox-prev]')) this.step(-1);
            if (target.closest('[data-lightbox-next]')) this.step(1);
        });
        this.dialog.addEventListener('click', event => { if (event.target === this.dialog) this.dialog.close(); });
        this.dialog.addEventListener('keydown', event => {
            if (event.key === 'ArrowLeft') { event.preventDefault(); this.step(-1); }
            if (event.key === 'ArrowRight') { event.preventDefault(); this.step(1); }
        });
        this.dialog.addEventListener('close', () => { document.body.classList.remove('lightbox-open'); if (this.trigger?.isConnected) this.trigger.focus(); });
    }
    open(items: HTMLAnchorElement[], active: HTMLAnchorElement) {
        this.items = items; this.index = items.indexOf(active); this.trigger = active;
        this.show(); this.dialog.showModal();
    }
    step(delta: number) { this.index = (this.index + delta + this.items.length) % this.items.length; this.show(); }
    show() {
        const item = this.items[this.index]; if (!item) return;
        document.body.classList.add('lightbox-open');
        const img = $<HTMLImageElement>('img', this.dialog)!; img.src = item.href; img.alt = item.dataset.title || '';
        $('[data-lightbox-title]', this.dialog)!.textContent = item.dataset.title || '';
        $('[data-lightbox-position]', this.dialog)!.textContent = `${this.index + 1} / ${this.items.length}`;
        const source = $<HTMLAnchorElement>('[data-lightbox-source]', this.dialog)!;
        const sourceURL = item.dataset.source;
        source.hidden = !sourceURL;
        if (sourceURL) source.href = sourceURL; else source.removeAttribute('href');
    }
}

const loadedScripts = new Map<string, Promise<void>>();
function loadScript(src: string): Promise<void> {
    if (!loadedScripts.has(src)) loadedScripts.set(src, new Promise((resolve, reject) => {
        const script = document.createElement('script'); script.src = src;
        script.onload = () => resolve();
        script.onerror = () => { script.remove(); loadedScripts.delete(src); reject(new Error(`Unable to load ${src}`)); };
        document.head.append(script);
    }));
    return loadedScripts.get(src)!;
}
let pageCleanup = () => {};
let pageSerial = 0;
let searchIndex: Promise<any[]> | undefined;

async function initPage() {
    pageCleanup();
    const lifecycle = new AbortController();
    const { signal } = lifecycle;
    const serial = ++pageSerial;
    const headers = $$<HTMLElement>('.article-content h1[id], .article-content h2[id], .article-content h3[id], .article-content h4[id], .article-content h5[id], .article-content h6[id]');
    let scheduled = false;
    const updateTOC = () => {
        if (scheduled) return; scheduled = true;
        requestAnimationFrame(() => {
            scheduled = false; if (signal.aborted) return;
            let active = headers[0]?.id;
            for (const heading of headers) { if (heading.getBoundingClientRect().top <= 100) active = heading.id; }
            $$('#TableOfContents li').forEach(li => li.classList.remove('active-class'));
            $$<HTMLAnchorElement>('#TableOfContents a').forEach(a => {
                try { if (decodeURIComponent(a.hash.slice(1)) === active) a.parentElement?.classList.add('active-class'); } catch {}
            });
        });
    };
    window.addEventListener('scroll', updateTOC, { passive: true, signal });
    const resize = new ResizeObserver(updateTOC);
    const article = $('.article-content'); if (article) resize.observe(article);
    pageCleanup = () => { lifecycle.abort(); resize.disconnect(); };
    updateTOC();
    $$('.article-content .highlight').forEach(highlight => {
        const button = document.createElement('button'); button.className = 'copyCodeButton'; button.type = 'button'; button.textContent = '复制';
        button.addEventListener('click', async () => {
            const code = $('td:last-child code', highlight) || $('code', highlight);
            try { await navigator.clipboard.writeText(code?.textContent || ''); button.textContent = '已复制'; }
            catch { button.textContent = '复制失败'; }
            setTimeout(() => { button.textContent = '复制'; }, 1500);
        }, { signal });
        highlight.append(button);
    });
    const comments = $('[data-page-giscus]');
    if (comments) {
        const script = document.createElement('script'); script.src = 'https://giscus.app/client.js'; script.async = true; script.crossOrigin = 'anonymous';
        for (const attr of comments.attributes) if (attr.name.startsWith('data-') && !['data-page-giscus', 'data-light-theme', 'data-dark-theme'].includes(attr.name)) script.setAttribute(attr.name, attr.value);
        script.dataset.theme = document.documentElement.dataset.scheme === 'dark' ? comments.dataset.darkTheme : comments.dataset.lightTheme;
        comments.append(script);
    }
    const form = $<HTMLFormElement>('[data-site-search]');
    if (form) {
        const input = $<HTMLInputElement>('input[name="keyword"]', form)!;
        input.value = new URL(location.href).searchParams.get('keyword') || '';
        const query = input.value.trim().toLocaleLowerCase();
        const label = $('.search-result--title')!;
        if (query && form.dataset.json) {
            label.textContent = '正在搜索…';
            try {
                searchIndex ||= fetch(form.dataset.json).then(response => { if (!response.ok) throw Error('Search index unavailable'); return response.json(); }).catch(error => { searchIndex = undefined; throw error; });
                const pages = await searchIndex;
                if (signal.aborted) return;
                const terms = query.split(/\s+/);
                const results = pages.filter(page => terms.every(term => `${page.title} ${page.content}`.toLocaleLowerCase().includes(term)));
                label.textContent = `找到 ${results.length} 篇文章`;
                const list = $('.search-result--list')!;
                results.forEach(page => {
                    const item = document.createElement('article'); const a = document.createElement('a'); a.href = page.permalink;
                    const details = document.createElement('div'); details.className = 'article-details';
                    const title = document.createElement('h2'); title.className = 'article-title'; title.textContent = page.title;
                    const preview = document.createElement('p'); preview.className = 'article-preview';
                    const start = Math.max(0, page.content.toLocaleLowerCase().indexOf(terms[0]) - 30);
                    preview.textContent = (start ? '…' : '') + page.content.slice(start, start + 160) + '…';
                    details.append(title, preview); a.append(details); item.append(a); list.append(item);
                });
            } catch { if (!signal.aborted) label.textContent = '搜索暂时不可用，请稍后重试。'; }
        } else label.textContent = '输入关键词，搜索文章。';
    }
    if (signal.aborted) return;
    if ($('[data-page-math]')) {
        try {
            // Theme helper emits dependency scripts in document order.
            for (const script of $$<HTMLScriptElement>('.main script[src]')) if (script.src.includes('katex')) await loadScript(script.src);
            if (serial !== pageSerial) return;
            const render = (window as any).renderMathInElement;
            if (render) $$('.main-article, .widget--toc').forEach(el => render(el, { delimiters: [
                { left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false },
                { left: '\\(', right: '\\)', display: false }, { left: '\\[', right: '\\]', display: true },
            ], ignoredClasses: ['gist'], throwOnError: false }));
        } catch (error) { console.warn('Math rendering unavailable', error); }
    }
    if ($('[data-page-mermaid]')) {
        try {
            if (!(window as any).mermaid) await loadScript('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js');
            if (serial !== pageSerial) return;
            const marker = $('[data-page-mermaid]')!;
            const integration = await import(marker.dataset.module!);
            if (signal.aborted) return;
            await integration.initMermaidPage(JSON.parse(marker.dataset.config || '{}'), signal);
        } catch (error) { console.warn('Diagram rendering unavailable', error); }
    }
}

class SiteNavigation {
    request?: AbortController;
    current = new URL(location.href);
    generation = 0;
    constructor(private player: MusicPlayer | null, private lightbox: Lightbox) {
        history.scrollRestoration = 'manual';
        history.replaceState({ ...history.state, blogScroll: [scrollX, scrollY] }, '');
        let scrollTimer: ReturnType<typeof setTimeout> | undefined;
        window.addEventListener('scroll', () => {
            if (scrollTimer) return;
            scrollTimer = setTimeout(() => {
                scrollTimer = undefined;
                if (!this.request && location.href === this.current.href) this.saveScroll();
            }, 100);
        }, { passive: true });
        document.addEventListener('click', event => {
            const mouse = event as MouseEvent;
            if (event.defaultPrevented || mouse.button !== 0 || mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.altKey) return;
            const a = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
            if (!a || a.target && a.target !== '_self' || a.hasAttribute('download') || a.hasAttribute('data-no-pjax') || a.matches('[data-lightbox]')) return;
            const url = new URL(a.href);
            if (!this.accept(url)) return;
            event.preventDefault();
            if (url.pathname === this.current.pathname && url.search === this.current.search) {
                this.request?.abort(); ++this.generation;
                this.request = undefined; document.documentElement.classList.remove('is-navigating');
                this.saveScroll(); history.pushState({ blogScroll: [0, 0] }, '', url);
                this.current = url; this.scrollToURL(url); return;
            }
            void this.go(url);
        });
        document.addEventListener('submit', event => {
            const form = event.target as HTMLFormElement;
            if (form.matches('.search-form')) {
                const url = new URL(form.action); if (!this.accept(url)) return;
                event.preventDefault();
                const data = new FormData(form); for (const [name, value] of data) if (typeof value === 'string') url.searchParams.set(name, value);
                void this.go(url);
            }
            if (form.matches('.pagination-jump-form')) {
                event.preventDefault(); if (!form.reportValidity()) return;
                const pagination = $('.pagination')!; const number = Number($<HTMLInputElement>('input', form)?.value);
                if (number < 1 || number > Number(pagination.dataset.total)) return;
                $<HTMLDialogElement>('#pagination-jump-dialog')?.close();
                const href = number === 1 ? pagination.dataset.firstUrl : pagination.dataset.formatUrl?.replace(/2([^\d]*)$/, `${number}$1`);
                if (href) void this.go(new URL(href, location.href));
            }
        });
        document.addEventListener('click', event => {
            if ((event.target as Element).closest('.pagination-jump-trigger')) $<HTMLDialogElement>('#pagination-jump-dialog')?.showModal();
        });
        window.addEventListener('popstate', event => {
            const url = new URL(location.href);
            if (url.pathname === this.current.pathname && url.search === this.current.search) {
                this.request?.abort(); ++this.generation; this.current = url;
                this.request = undefined; document.documentElement.classList.remove('is-navigating');
                this.scrollToURL(url, event.state?.blogScroll); return;
            }
            void this.go(url, false, event.state?.blogScroll);
        });
    }
    accept(url: URL) { return url.origin === location.origin && (url.pathname.endsWith('/') || url.pathname.endsWith('.html')) && !url.pathname.endsWith('/404.html'); }
    saveScroll() { history.replaceState({ ...history.state, blogScroll: [scrollX, scrollY] }, ''); }
    scrollToURL(url: URL, saved?: number[]) {
        requestAnimationFrame(() => {
            if (saved) window.scrollTo(saved[0], saved[1]);
            else if (url.hash) { try { document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView(); } catch {} }
            else window.scrollTo(0, 0);
        });
    }
    async go(url: URL, push = true, saved?: number[]) {
        if (push) this.saveScroll();
        this.request?.abort(); this.request = new AbortController();
        const request = this.request; const generation = ++this.generation;
        const timeout = setTimeout(() => request.abort('timeout'), 20000);
        document.documentElement.classList.add('is-navigating');
        $('#site-navigation-status')!.textContent = '正在加载页面';
        try {
            const response = await fetch(url.href, { signal: request.signal, headers: { 'X-Blog-Navigation': '1' } });
            if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw Error('Page unavailable');
            const page = new DOMParser().parseFromString(await response.text(), 'text/html');
            const nextMain = $('.main-container > main', page); const oldMain = $('.main-container > main');
            if (!nextMain || !oldMain || !$('#site-features', page) || $('#site-features', page)?.textContent !== $('#site-features')?.textContent || new URL(response.url).origin !== location.origin) throw Error('Unsupported page');
            if (generation !== this.generation) return;
            const actualURL = new URL(response.url); actualURL.hash = url.hash;
            pageCleanup(); this.lightbox.dialog.close();
            if (push) history.pushState({ blogScroll: [0, 0] }, '', actualURL);
            this.current = actualURL;
            document.title = page.title;
            document.body.className = page.body.className;
            $('.main-container')!.className = $('.main-container', page)!.className;
            const metadata = 'meta[name="description"], meta[property^="og:"], meta[name^="twitter:"], link[rel="canonical"], link[rel="alternate"]';
            $$(metadata, document.head).forEach(el => el.remove());
            $$(metadata, page.head).forEach(el => document.head.append(document.importNode(el, true)));
            $$<HTMLLinkElement>('link[rel="stylesheet"]', page).forEach(link => {
                if (!$$<HTMLLinkElement>('link[rel="stylesheet"]', document).some(existing => existing.href === link.href)) document.head.append(document.importNode(link, true));
            });
            oldMain.replaceWith(document.importNode(nextMain, true));
            const oldRight = $('.main-container > .right-sidebar'); const nextRight = $('.main-container > .right-sidebar', page);
            if (nextRight) {
                const right = document.importNode(nextRight, true);
                if (oldRight) oldRight.replaceWith(right); else $('.main-container')!.insertBefore(right, $('.main-container > main'));
            } else oldRight?.remove();
            // Left sidebar is persistent so its menu and color-scheme listeners remain bound.
            $$<HTMLAnchorElement>('.left-sidebar #main-menu a').forEach(a => {
                const incoming = $$<HTMLAnchorElement>('.left-sidebar #main-menu a', page).find(b => b.getAttribute('href') === a.getAttribute('href'));
                a.closest('li')?.classList.toggle('current', !!incoming?.closest('li')?.classList.contains('current'));
            });
            this.player?.mount();
            // Preserve trusted author-supplied inline scripts and page-only external scripts.
            // Theme integrations are initialized explicitly with cleanup, not by replaying load events.
            for (const old of $$<HTMLScriptElement>('.main script')) {
                if (generation !== this.generation) return;
                if (old.type && !['module', 'text/javascript', 'application/javascript'].includes(old.type)) continue;
                if (old.src.includes('giscus.app') || old.src.includes('katex') || old.src.includes('mermaid')) continue;
                if (old.src) { try { await loadScript(old.src); } catch (error) { console.warn(error); } }
                else { const script = document.createElement('script'); script.type = old.type || 'text/javascript'; script.textContent = old.textContent; old.replaceWith(script); }
            }
            if (generation !== this.generation) return;
            void initPage();
            this.scrollToURL(actualURL, saved);
            const main = $('.main-container > main')!; main.tabIndex = -1; main.focus({ preventScroll: true });
            $('#site-navigation-status')!.textContent = `已打开：${document.title}`;
            window.dispatchEvent(new CustomEvent('blog:page-ready', { detail: { url: actualURL.href } }));
        } catch (error) {
            if (generation !== this.generation || request.signal.aborted && request.signal.reason !== 'timeout') return;
            console.warn('Using regular navigation', error);
            location.assign(url.href);
        } finally {
            clearTimeout(timeout);
            if (generation === this.generation) { this.request = undefined; document.documentElement.classList.remove('is-navigating'); }
        }
    }
}

export function startSite() {
    const player = __MUSIC_ENABLED__ ? new MusicPlayer() : null;
    const lightbox = new Lightbox();
    new SiteNavigation(player, lightbox);
    void initPage();
    window.addEventListener('onColorSchemeChange', () => {
        const container = $('[data-page-giscus]');
        const iframe = $<HTMLIFrameElement>('.giscus-frame');
        if (container && iframe) iframe.contentWindow?.postMessage({ giscus: { setConfig: {
            theme: document.documentElement.dataset.scheme === 'dark' ? container.dataset.darkTheme : container.dataset.lightTheme,
        } } }, 'https://giscus.app');
    });
}
