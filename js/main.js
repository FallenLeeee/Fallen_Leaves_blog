/**
 * FallenLeaves · 交互层
 * - README 按需加载解析器（marked 仅在首次展开时拉取）
 * - 卡片展开 / 收起（button + aria-expanded，键盘可达）
 * - 顶部导航当前节高亮
 * - 背景沿用线上版本：Three.js 点阵 + 萤火粒子 / 移动端 2D 点阵
 * 无构建、无框架。内容不依赖 JS：没有 JS 时卡片与文案照样可读。
 */

import { initFireflyParallax } from './ui.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ─── README ─── */

let markedReady = null;
/** marked 是 UMD 包：按需注入 script 标签，解析器只在首次展开 README 时下载。 */
function loadMarked() {
    if (!markedReady) {
        markedReady = new Promise((resolve, reject) => {
            if (window.marked) return resolve(window.marked);
            const s = document.createElement('script');
            s.src = 'vendor/marked.min.js';
            s.onload = () => (window.marked ? resolve(window.marked) : reject(new Error('marked 未导出全局对象')));
            s.onerror = () => reject(new Error('marked 加载失败'));
            document.head.appendChild(s);
        });
    }
    return markedReady;
}

let projectsReady = null;
/** 项目 README 数据只在第一次展开时下载，不占首屏。 */
function loadProjects() {
    if (window.__projects) return Promise.resolve(window.__projects);
    if (!projectsReady) {
        projectsReady = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'projects-data.js';
            s.onload = () => (window.__projects ? resolve(window.__projects) : reject(new Error('项目数据未导出')));
            s.onerror = () => reject(new Error('项目数据加载失败'));
            document.head.appendChild(s);
        });
    }
    return projectsReady;
}

function setState(host, text, isError) {
    host.textContent = '';
    const p = document.createElement('p');
    p.className = isError ? 'rm-state err' : 'rm-state';
    p.setAttribute('role', isError ? 'alert' : 'status');
    p.textContent = text;
    host.appendChild(p);
}

async function renderReadme(card) {
    const host = card.querySelector('.card-readme');
    const pad = card.querySelector('.card-readme-pad');
    if (!host || !pad || host.dataset.state === 'ready' || host.dataset.state === 'loading') return;

    const index = Number(card.dataset.project);

    host.dataset.state = 'loading';
    setState(pad, '✦ 加载 README 中…');

    let item = null;
    try {
        const [marked, projects] = await Promise.all([loadMarked(), loadProjects()]);
        item = (projects || [])[index];
        if (!item || !item.md) {
            setState(pad, '暂无 README', true);
            host.dataset.state = 'error';
            return;
        }
        // README 来自自己的仓库；链接一律新标签 + noopener
        const html = marked.parse(item.md, { gfm: true, breaks: false });
        pad.textContent = '';
        const body = document.createElement('div');
        body.className = 'md';
        body.innerHTML = html;
        body.querySelectorAll('a[href]').forEach((a) => {
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener');
        });
        body.querySelectorAll('img').forEach((img) => {
            img.loading = 'lazy';
            img.decoding = 'async';
        });
        body.querySelectorAll('table').forEach((table) => {
            // 窄屏横向滚动需要独立滚动容器
            const wrap = document.createElement('div');
            wrap.className = 'md-table';
            table.replaceWith(wrap);
            wrap.appendChild(table);
        });
        pad.appendChild(body);
        host.dataset.state = 'ready';
    } catch (err) {
        console.error(err);
        pad.textContent = '';
        const pre = document.createElement('pre');
        pre.className = 'md';
        pre.textContent = (item && item.md) || 'README 加载失败，请稍后重试。';
        pad.appendChild(pre);
        host.dataset.state = 'ready';
    }
}

function syncHash(card, open) {
    const id = card.dataset.project;
    if (id === undefined) return;
    const want = '#project-' + id;
    if (open) {
        history.replaceState(null, '', want);
    } else if (location.hash === want) {
        history.replaceState(null, '', location.pathname + location.search);
    }
}

function toggleCard(card) {
    const btn = card.querySelector('.card-toggle');
    const host = card.querySelector('.card-readme');
    if (!btn || !host) return;
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    syncHash(card, open);

    if (!open) {
        card.classList.remove('is-open');
        return;
    }

    // 内容已就绪（再次展开）时直接触发过渡
    if (host.dataset.state === 'ready' || host.dataset.state === 'error') {
        card.classList.add('is-open');
        return;
    }

    // 首次展开：等内容加载完再触发 0fr → 1fr，避免异步内容把过渡打断
    renderReadme(card).then(() => {
        if (btn.getAttribute('aria-expanded') !== 'true') return;
        requestAnimationFrame(() => card.classList.add('is-open'));
    });
}

/** 支持 #project-N 深链直接展开对应项目 README */
function openFromHash() {
    const m = /^#project-(\d+)$/.exec(location.hash);
    if (!m) return;
    const card = document.querySelector('.card[data-project="' + m[1] + '"]');
    if (!card) return;
    const btn = card.querySelector('.card-toggle');
    if (btn && btn.getAttribute('aria-expanded') !== 'true') {
        toggleCard(card);
        requestAnimationFrame(() => {
            card.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
        });
    }
}

function initCards() {
    const list = document.querySelector('.cards');
    if (!list) return;
    // 点卡片任意位置即可预览 README（链接与 README 正文内不触发收起）
    list.addEventListener('click', (e) => {
        const card = e.target.closest('.card');
        if (!card) return;
        if (e.target.closest('a')) return;
        if (e.target.closest('.card-readme')) return;
        if (String(window.getSelection?.() || '').length) return;
        toggleCard(card);
    });
}

/* ─── 顶部导航当前节高亮 ─── */

function initNav() {
    const links = [...document.querySelectorAll('.bar-nav a[href^="#"]')];
    const sections = links
        .map((a) => document.querySelector(a.getAttribute('href')))
        .filter(Boolean);
    if (!sections.length || !('IntersectionObserver' in window)) return;

    const io = new IntersectionObserver(
        (entries) => {
            for (const en of entries) {
                if (!en.isIntersecting) continue;
                const target = en.target.id;
                links.forEach((a) => {
                    a.setAttribute('aria-current', String(target !== '' && a.getAttribute('href') === '#' + target));
                });
            }
        },
        { rootMargin: '-30% 0px -60% 0px', threshold: 0 }
    );
    sections.forEach((s) => io.observe(s));
    // 回到首屏（hero 区间）时清掉导航高亮
    const hero = document.querySelector('.hero');
    if (hero) {
        const ioHero = new IntersectionObserver(
            (entries) => {
                for (const en of entries) {
                    if (en.isIntersecting) links.forEach((a) => a.setAttribute('aria-current', 'false'));
                }
            },
            { rootMargin: '-30% 0px -60% 0px', threshold: 0 }
        );
        ioHero.observe(hero);
    }
}

/* ─── 滚动入场 ─── */

function initReveal() {
    const targets = [...document.querySelectorAll('.block, .status')];
    if (!targets.length) return;
    targets.forEach((el) => el.classList.add('reveal'));

    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
        targets.forEach((el) => el.classList.add('in'));
        return;
    }
    const io = new IntersectionObserver(
        (entries) => {
            for (const en of entries) {
                if (en.isIntersecting) {
                    en.target.classList.add('in');
                    io.unobserve(en.target);
                }
            }
        },
        { threshold: 0.08, rootMargin: '0px 0px -6% 0px' }
    );
    targets.forEach((el) => io.observe(el));
}

/* ─── 背景：线上版本（Three.js 点阵 + 萤火粒子；移动端 2D 点阵） ─── */

async function startBackground() {
    const coarse = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    const narrow = Math.min(window.innerWidth, window.innerHeight) < 640;

    if (coarse || narrow) {
        try {
            const { startLegacyBg } = await import('./legacyBg.js');
            startLegacyBg({ reduceMotion: reduceMotion.matches });
        } catch (err) {
            console.warn('legacy bg failed.', err);
        }
        return;
    }

    try {
        const [{ createCore }, { createGridField }, { createFireflies }, { createScrollDirector }] = await Promise.all([
            import('./three/core.js'),
            import('./three/gridField.js'),
            import('./three/fireflies.js'),
            import('./three/scrollDirector.js')
        ]);

        const canvas = document.getElementById('webgl');
        let core;
        try {
            core = createCore(canvas);
        } catch (err) {
            console.warn('WebGL unavailable.', err);
            const { startLegacyBg } = await import('./legacyBg.js');
            startLegacyBg({ reduceMotion: reduceMotion.matches });
            return;
        }

        const { state } = core;
        const grid = createGridField(state);
        const flies = createFireflies(state);
        const scrollDir = createScrollDirector(state);

        window.addEventListener('mousemove', (e) => {
            state.mouse.x = e.clientX;
            state.mouse.y = e.clientY;
            state.mouse.nx = (e.clientX / window.innerWidth) * 2 - 1;
            state.mouse.ny = -((e.clientY / window.innerHeight) * 2 - 1);
        }, { passive: true });

        // 预热一帧
        state.renderer.render(state.scene, state.camera);

        let last = performance.now();
        function frame(now) {
            if (!state.running) return;
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            state.time = now * 0.001;
            grid.update(state.time, dt);
            flies.update(state.time, dt);
            scrollDir.update(state.time, dt);
            state.renderer.render(state.scene, state.camera);
            requestAnimationFrame(frame);
        }

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                state.running = false;
            } else if (!state.running) {
                state.running = true;
                last = performance.now();
                requestAnimationFrame(frame);
            }
        });

        grid.boostIntro();
        requestAnimationFrame(frame);
    } catch (err) {
        console.warn('Three.js load failed.', err);
    }
}

/* ─── 电脑端彩蛋：双击流萤解锁窗口拖动 + 顶栏 menu ─── */

function initWindowManager() {
    if (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 620) return;

    const root = document.documentElement;
    const wrap = document.getElementById('bar-menu-wrap');
    const btn = document.getElementById('bar-menu-btn');
    const pop = document.getElementById('bar-menu');
    const firefly = document.querySelector('.corner-firefly');
    const wins = [...document.querySelectorAll('.win')];
    if (!wrap || !btn || !pop || !firefly || !wins.length) return;

    root.classList.add('has-desk');
    wrap.hidden = false;

    let enabled = false;
    let open = false;
    let topZ = 1;
    let drag = null;

    function endDrag() {
        if (!drag) return;
        const { win, bar, id } = drag;
        win.classList.remove('dragging');
        try { bar.releasePointerCapture(id); } catch (err) { /* noop */ }
        drag = null;
    }

    function sync() {
        root.classList.toggle('win-drag-on', enabled);
    }

    function setEnabled(v) {
        enabled = v;
        if (!v) endDrag();
        sync();
    }

    // 彩蛋：双击右下角流萤（坐标命中；线稿保持 pointer-events:none，不挡底下的链接）
    document.addEventListener('dblclick', (e) => {
        const r = firefly.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
        e.preventDefault();
        setEnabled(!enabled);
    });
    document.addEventListener('dragstart', (e) => {
        if (e.target === firefly) e.preventDefault();
    });

    /* 菜单 */
    function items() { return [...pop.querySelectorAll('.bar-menu-item:not([hidden])')]; }

    function setOpen(v, focusFirst) {
        open = v;
        pop.hidden = !v;
        btn.setAttribute('aria-expanded', String(v));
        if (v && focusFirst) requestAnimationFrame(() => items()[0]?.focus());
    }

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setOpen(!open, !open);
    });

    document.addEventListener('pointerdown', (e) => {
        if (open && !wrap.contains(e.target)) setOpen(false);
    });

    document.addEventListener('keydown', (e) => {
        if (!open) return;
        if (e.key === 'Escape') {
            setOpen(false);
            btn.focus();
            return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const list = items();
            if (!list.length) return;
            e.preventDefault();
            const i = list.indexOf(document.activeElement);
            const next = e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
            list[next].focus();
        }
    });

    pop.addEventListener('click', (e) => {
        if (e.target.closest('a')) setOpen(false);
    });

    /* 拖动：只在解锁状态下，按住窗口标题栏移动 */
    document.addEventListener('pointerdown', (e) => {
        if (!enabled || e.button !== 0 || e.pointerType !== 'mouse') return;
        const handle = e.target.closest('.win-bar, .win-body');
        if (!handle) return;
        // 正文里只排除链接、按钮、项目卡与 README；其余区域都可以抓
        if (handle.classList.contains('win-body') && e.target.closest('a, button, input, select, textarea, summary, .card, .card-readme, .md')) return;
        const win = handle.closest('.win');
        if (!win) return;
        if (open) setOpen(false);
        e.preventDefault();
        drag = {
            win, bar: handle, id: e.pointerId,
            sx: e.clientX, sy: e.clientY,
            ox: parseFloat(win.dataset.dx) || 0,
            oy: parseFloat(win.dataset.dy) || 0
        };
        win.classList.add('dragging');
        win.style.zIndex = String(++topZ);
        try { handle.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    });

    document.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = drag.ox + e.clientX - drag.sx;
        const dy = drag.oy + e.clientY - drag.sy;
        drag.win.dataset.dx = String(dx);
        drag.win.dataset.dy = String(dy);
        drag.win.style.transform = 'translate3d(' + dx + 'px, ' + dy + 'px, 0)';
    });

    document.addEventListener('pointerup', (e) => {
        if (drag && e.pointerId === drag.id) endDrag();
    });
    document.addEventListener('pointercancel', (e) => {
        if (drag && e.pointerId === drag.id) endDrag();
    });

    sync();
}

/* ─── boot ─── */

function boot() {
    initCards();
    initNav();
    initReveal();
    initFireflyParallax();
    initWindowManager();
    openFromHash();
    window.addEventListener('hashchange', openFromHash);

    // 首屏绘制后再启动背景，避免大模块解析拖住第一帧
    if ('requestIdleCallback' in window) {
        requestIdleCallback(startBackground, { timeout: 900 });
    } else {
        setTimeout(startBackground, 120);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
    boot();
}
