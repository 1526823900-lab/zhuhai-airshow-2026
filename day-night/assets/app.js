/* ==========================================================================
   珠海航展 · 全景数字导览
   UI / navigation / one-key interaction
   ========================================================================== */
(function () {
  'use strict';

  const DATA = window.AIRSHOW_DATA;
  if (!DATA) return;

  const POINTS = DATA.points;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad = (n) => String(n).padStart(2, '0');
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const mobileLayout = () => window.innerWidth <= 760 ||
    (window.innerHeight <= 570 && window.innerWidth <= 1100 && window.matchMedia('(orientation: landscape)').matches);

  const categoryLabel = {
    pavilion: '主题展馆',
    aircraft: '室外飞行器',
    defense: '防务装备',
    experience: '现场体验'
  };
  const filterLabel = {
    all: '全部',
    pavilion: '展馆',
    aircraft: '飞行器',
    defense: '防务',
    experience: '体验'
  };

  /* Detail icons: Lucide (ISC), https://lucide.dev
     Copyright (c) 2026 Lucide Icons and Contributors.
     Permission to use, copy, modify, and/or distribute this software for any
     purpose with or without fee is hereby granted, provided that the above
     copyright notice and this permission notice appear in all copies.
     THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
     WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
     MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
     ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
     WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
     ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
     OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE. */
  const ICON_ATTRS = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  const PLANE_ICON = `<svg ${ICON_ATTRS}><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2"/></svg>`;
  const ICONS = {
    pavilion: `<svg ${ICON_ATTRS}><path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11"/><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z"/><path d="M6 13h12"/><path d="M6 17h12"/></svg>`,
    space: `<svg ${ICON_ATTRS}><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09"/><path d="M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05"/></svg>`,
    globe: `<svg ${ICON_ATTRS}><path d="M21.54 15H17a2 2 0 0 0-2 2v4.54"/><path d="M7 3.34V5a3 3 0 0 0 3 3 2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17"/><path d="M11 21.95V18a2 2 0 0 0-2-2 2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05"/><circle cx="12" cy="12" r="10"/></svg>`,
    defense: `<svg ${ICON_ATTRS}><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>`,
    aircraft: PLANE_ICON,
    show: `<svg ${ICON_ATTRS}><path d="M2 22h20"/><path d="M6.36 17.4 4 17l-2-4 1.1-.55a2 2 0 0 1 1.8 0l.17.1a2 2 0 0 0 1.8 0L8 12 5 6l.9-.45a2 2 0 0 1 2.09.2l4.02 3a2 2 0 0 0 2.1.2l4.19-2.06a2.4 2.4 0 0 1 1.73-.17L21 7a1.4 1.4 0 0 1 .87 1.99l-.38.76c-.23.46-.6.84-1.07 1.08L7.58 17.2a2 2 0 0 1-1.22.18Z"/></svg>`,
    gate: `<svg ${ICON_ATTRS}><path d="M10 21H2"/><path d="M10 3H7a2 2 0 0 0-2 2v16"/><path d="M14 12h.01"/><path d="M19 21V5a2 2 0 0 0-1.675-1.974l-6.163-1.013A1 1 0 0 0 10 3v18a1 1 0 0 0 1.124.992z"/><path d="M22 21h-3"/></svg>`,
    experience: `<svg ${ICON_ATTRS}><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>`,
    jet: PLANE_ICON,
    transport: PLANE_ICON,
    seaplane: PLANE_ICON,
    airliner: PLANE_ICON,
    uav: PLANE_ICON,
    dronewing: PLANE_ICON,
    heli: PLANE_ICON,
    engine: PLANE_ICON,
    evtol: PLANE_ICON
  };

  const dom = {
    body: document.body,
    worldCanvas: $('world'),
    loading: $('loading'),
    loadingBar: $('loadingBar'),
    loadingText: $('loadingText'),
    clock: $('clockTime'),
    filterRow: $('filterRow'),
    pointList: $('pointList'),
    directoryCount: $('directoryCount'),
    directory: $('directory'),
    directoryBtn: $('directoryBtn'),
    directoryClose: $('directoryClose'),
    scrim: $('screenScrim'),
    detailPanel: $('detailPanel'),
    detailClose: $('detailClose'),
    detailCode: $('detailCode'),
    detailCategory: $('detailCategory'),
    detailTitle: $('detailTitle'),
    detailEn: $('detailEn'),
    detailTagline: $('detailTagline'),
    detailIcon: $('detailIcon'),
    detailStats: $('detailStats'),
    detailDesc: $('detailDesc'),
    detailHighlights: $('detailHighlights'),
    detailZone: $('detailZone'),
    detailCoord: $('detailCoord'),
    detailFocusBtn: $('detailFocusBtn'),
    detailNextBtn: $('detailNextBtn'),
    detailFlightBtn: $('detailFlightBtn'),
    hoverCard: $('hoverCard'),
    hoverCat: $('hoverCat'),
    hoverIndex: $('hoverIndex'),
    hoverTitle: $('hoverTitle'),
    hoverSummary: $('hoverSummary'),
    toast: $('toast'),
    toastText: $('toastText'),
    peekCard: $('peekCard'),
    peekIndex: $('peekIndex'),
    peekCat: $('peekCat'),
    peekTitle: $('peekTitle'),
    peekText: $('peekText'),
    oneKey: $('oneKey'),
    oneKeyWrap: $('onekeyWrap'),
    oneKeyProgress: $('oneKeyProgress'),
    oneKeyIndex: $('oneKeyIndex'),
    modeTransition: $('modeTransition'),
    modeTransitionLabel: $('modeTransitionLabel'),
    detailFlightLabel: null,
    flightBtn: $('flightBtn'),
    flightBtnLabel: $('flightBtnLabel'),
    liveBadge: $('liveBadge'),
    flightStopBtn: $('flightStopBtn'),
    directoryFlightBtn: $('directoryFlightBtn'),
    originalBtn: $('originalBtn'),
    viewFitBtn: $('viewFitBtn'),
    viewFitLabel: $('viewFitLabel'),
    focusDimmer: $('focusDimmer'),
    planModal: $('planOriginalModal'),
    planClose: $('planOriginalClose'),
    resetBtn: $('resetBtn'),
    helpBtn: $('helpBtn'),
    helpModal: $('helpModal'),
    helpClose: $('helpClose'),
    helpConfirm: $('helpConfirm'),
    fullscreenBtn: $('fullscreenBtn'),
    themeToggle: $('themeToggle'),
    themeToggleLabel: $('themeToggleLabel'),
    compassNeedle: $('compassNeedle'),
    compassHeading: $('compassHeading'),
    viewModeReadout: $('viewModeReadout'),
    viewAngleReadout: $('viewAngleReadout'),
    scaleMeterValue: $('scaleMeterValue'),
    bpScaleBar: $('bpScaleBar'),
    bpScaleLabel: $('bpScaleLabel'),
    ariaLive: $('ariaLive'),
    helpTitle: $('helpTitle')
  };

  const state = {
    ready: false,
    mode: '3d',
    activeId: null,
    detailId: null,
    filter: 'all',
    hoverId: null,
    transitioning: false,
    directoryOpen: false,
    modalOpen: false,
    planOpen: false,
    lastPlanFocus: null,
    panelOpen: false,
    flightActive: false,
    keyCursor: -1,
    suppressClickUntil: 0,
    lastFocus: null,
    peekTimer: 0,
    toastTimer: 0,
    suppressPeek: false
  };

  let world = null;
  const rowEls = new Map();
  const baseArc = 326.726;
  let bootStart = 0;

  /* ======================================================================
     Loading / boot
     ====================================================================== */
  function setLoading(percent, text) {
    const p = clamp(percent, 0, 100);
    dom.loadingBar.style.width = p + '%';
    const pct = p >= 100 ? '就绪' : `${Math.round(p)}%`;
    dom.loadingText.textContent = text ? `${text} · ${pct}` : `${pct}`;
  }

  function showFatal(message) {
    const screen = dom.loading;
    if (!screen) return;
    const center = screen.querySelector('.loading-center');
    if (center) {
      const kicker = center.querySelector('.loading-kicker');
      const heading = center.querySelector('h2');
      const track = center.querySelector('.loading-track');
      const status = center.querySelector('.loading-status');
      if (kicker) kicker.textContent = 'RENDER ENGINE OFFLINE';
      if (heading) heading.textContent = '三维场景启动失败';
      if (track) track.style.display = 'none';
      if (status) {
        status.innerHTML = `${message || '当前浏览器可能不支持 WebGL。'}<br>请使用最新版 Chrome / Edge / Safari，并开启硬件加速。`;
        status.style.lineHeight = '1.9';
      }
      if (!center.querySelector('.fatal-retry')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cta cta-primary fatal-retry';
        btn.innerHTML = '重新加载 <span aria-hidden="true">↻</span>';
        btn.style.marginTop = '18px';
        btn.style.minWidth = '138px';
        btn.addEventListener('click', () => window.location.reload());
        center.appendChild(btn);
      }
    }
    dom.body.classList.remove('is-loading');
    dom.body.classList.add('is-ready');
    screen.classList.remove('is-hidden');
  }

  async function boot() {
    bootStart = performance.now();
    buildStaticUI();
    bindChromeEvents();
    bindKeyboard();
    bindOneKey();
    updateClock();
    window.setInterval(updateClock, 15000);
    setLoading(4, '载入导览数据');

    if (!window.THREE || !window.AirshowWorld) {
      showFatal('Three.js 渲染库未能载入。');
      return;
    }

    try {
      world = new window.AirshowWorld({
        data: DATA,
        canvas: dom.worldCanvas,
        isMobile: isTouch || window.innerWidth <= 760,
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onProgress: setLoading,
        onHover: handleHover,
        onPick: handleTapPick,
        onFrame: handleFrameInfo
      });
      await world.init();
    } catch (err) {
      console.error(err);
      showFatal(err && err.message ? err.message : '无法创建 WebGL 上下文。');
      return;
    }

    const elapsed = performance.now() - bootStart;
    if (elapsed < 1450) await wait(1450 - elapsed);
    setLoading(100, '数字沙盘就绪');
    await wait(260);

    dom.body.classList.remove('is-loading');
    dom.body.classList.add('is-ready');
    dom.loading.classList.add('is-hidden');
    if (world && world.restartIntro) world.restartIntro();
    dom.body.dataset.mode = '3d';
    state.ready = true;
    document.body.classList.toggle('is-touch', isTouch);
    updateFitButton();

    updateModeUI();
    updateThemeUI(world.theme);
    updateDetailFlightButton();
    updateKeyUI(getPointById(state.activeId));
    setHoverEnabledState(true);

    window.setTimeout(() => {
      showToast(isTouch
        ? '夜景已开 · 右上角切换日景 · 轻触编号查看 · 单键轻点/长按'
        : '夜景已开 · 右上角切换日景 · 悬浮编号查看 · 空格轻点/长按', 7600);
    }, 850);
  }

  /* ======================================================================
     Static UI build
     ====================================================================== */
  function buildStaticUI() {
    dom.directoryCount.textContent = String(POINTS.length);
    dom.directoryBtn.setAttribute('aria-expanded', 'false');
    buildFilters();
    buildPointList();
  }

  function buildFilters() {
    if (!dom.filterRow) return;
    dom.filterRow.innerHTML = '';
    DATA.filters.forEach((f) => {
      const count = f.id === 'all' ? POINTS.length : POINTS.filter((p) => p.category === f.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-chip' + (f.id === state.filter ? ' is-active' : '');
      btn.dataset.filter = f.id;
      btn.setAttribute('aria-pressed', f.id === state.filter ? 'true' : 'false');
      btn.innerHTML = `${escapeHTML(f.label)}<span>${count}</span>`;
      btn.addEventListener('click', () => applyFilter(f.id));
      dom.filterRow.appendChild(btn);
    });
  }

  function buildPointList() {
    if (!dom.pointList) return;
    dom.pointList.innerHTML = '';
    POINTS.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'point-row';
      btn.dataset.id = p.id;
      btn.style.setProperty('--row-accent', p.accent);
      btn.innerHTML = `
        <span class="pt-no">${pad(idx + 1)}</span>
        <span class="pt-copy">
          <span class="pt-name">${escapeHTML(p.name)}</span>
          <span class="pt-kind">${escapeHTML(p.kind)}</span>
        </span>
        <span class="pt-arrow" aria-hidden="true">↗</span>`;
      btn.addEventListener('click', () => {
        openPoint(p.id);
        if (mobileLayout()) closeDirectory();
      });
      btn.addEventListener('mouseenter', () => {
        if (isTouch) return;
        // subtle list -> map sync; keeps hover card hidden because pointer is over the panel
        document.querySelectorAll('.point-row.is-hover').forEach((el) => el.classList.remove('is-hover'));
        btn.classList.add('is-hover');
      });
      btn.addEventListener('mouseleave', () => btn.classList.remove('is-hover'));
      dom.pointList.appendChild(btn);
      rowEls.set(p.id, btn);
    });
  }

  function applyFilter(filterId) {
    if (!filterId || state.filter === filterId) return;
    state.filter = filterId;
    document.querySelectorAll('.filter-chip').forEach((btn) => {
      const on = btn.dataset.filter === filterId;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const visible = getFilteredPoints();
    dom.directoryCount.textContent = String(visible.length);
    rowEls.forEach((row, id) => {
      const p = getPointById(id);
      const show = filterId === 'all' || (p && p.category === filterId);
      row.hidden = !show;
      row.classList.toggle('is-dimmed', !show);
    });
    if (world) {
      world.setFilter((p) => filterId === 'all' || p.category === filterId);
    }
    if (state.activeId) {
      const active = getPointById(state.activeId);
      if (!active || (filterId !== 'all' && active.category !== filterId)) {
        if (state.detailId) closeDetail();
        state.activeId = null;
        state.keyCursor = -1;
        hidePeek();
        if (world) world.setActive(null);
        updateRows();
        updateKeyUI(visible[0] || getFilteredPoints()[0] || null);
      }
    }
    showToast(`已筛选：${filterLabel[filterId]} · ${visible.length} 个点位`, 2200);
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ======================================================================
     Directory
     ====================================================================== */
  function openDirectory(options) {
    if (!dom.directory) return;
    if (state.directoryOpen) return;
    state.directoryOpen = true;
    dom.directory.classList.add('is-open');
    dom.directoryBtn.setAttribute('aria-expanded', 'true');
    if (mobileLayout()) {
      dom.scrim.classList.add('is-open');
      setHoverEnabledState(false);
      hideHoverCard();
    }
    const firstFilter = dom.filterRow && dom.filterRow.querySelector('.filter-chip');
    if (!options || !options.initial) {
      // Keep focus predictable for keyboard, but don't jump the viewport on mobile.
      if (!isTouch && firstFilter) firstFilter.focus({ preventScroll: true });
    }
  }

  function closeDirectory() {
    if (!dom.directory || !state.directoryOpen) return;
    state.directoryOpen = false;
    dom.directory.classList.remove('is-open');
    dom.directoryBtn.setAttribute('aria-expanded', 'false');
    dom.scrim.classList.remove('is-open');
    if (!state.detailId && !state.modalOpen) setHoverEnabledState(true);
    if (!isTouch) dom.directoryBtn.focus({ preventScroll: true });
  }

  function toggleDirectory() {
    if (state.directoryOpen) closeDirectory();
    else openDirectory();
  }

  /* ======================================================================
     Detail panel
     ====================================================================== */
  function openPoint(id, options) {
    const p = getPointById(id);
    if (!p) return;
    if (state.modalOpen) return;
    const idx = POINTS.findIndex((item) => item.id === id);
    state.activeId = id;
    state.detailId = id;
    state.keyCursor = idx;
    hideHoverCard();
    hidePeek();
    state.toastTimer && window.clearTimeout(state.toastTimer);
    dom.toast.classList.remove('is-visible');
    if (world) {
      world.setActive(id);
      world.focusById(id);
      world.setHoverEnabled(false);
      const closeUp = p.category === 'aircraft' || p.category === 'defense';
      const portraitSheet = mobileLayout() && window.innerHeight > window.innerWidth;
      world.setViewShift(portraitSheet ? (closeUp ? -0.46 : -0.32) : 0);
    }
    fillDetail(p, idx);
    dom.detailPanel.classList.add('is-open');
    dom.detailPanel.setAttribute('aria-hidden', 'false');
    dom.body.classList.add('detail-open');
    dom.detailPanel.scrollTop = 0;
    updateRows();
    updateKeyUI(p);
    announce(`${p.name}，${categoryLabel[p.category] || p.kind}。已打开详情。`);
    if (mobileLayout()) {
      dom.oneKeyWrap.classList.add('onekey-hint-hidden');
      closeDirectory();
    }
  }

  function fillDetail(p, idx) {
    dom.detailPanel.style.setProperty('--item-accent', p.accent);
    dom.detailCode.textContent = `NO.${pad(idx + 1)}`;
    dom.detailCategory.textContent = categoryLabel[p.category] || p.kind;
    dom.detailTitle.textContent = p.name;
    dom.detailEn.textContent = p.en;
    dom.detailTagline.textContent = p.tagline;
    dom.detailIcon.innerHTML = ICONS[p.icon] || ICONS[p.category] || ICONS.aircraft;
    dom.detailIcon.title = categoryLabel[p.category] || '';
    dom.detailStats.innerHTML = p.stats.map((s) => `
      <div class="stat">
        <span class="stat-k">${escapeHTML(s.k)}</span>
        <span class="stat-v">${escapeHTML(s.v)}</span>
      </div>`).join('');
    dom.detailDesc.textContent = p.desc;
    dom.detailHighlights.innerHTML = p.highlights.map((h) => `<li>${escapeHTML(h)}</li>`).join('');
    dom.detailZone.textContent = p.zone;
    const y = p.position[1] > 0 ? `ALT ${Math.round(p.position[1])}` : `Z ${Math.round(p.position[2])}`;
    dom.detailCoord.textContent = `X ${Math.round(p.position[0])} / ${y}`;
    dom.detailFlightBtn.hidden = !(p.action === 'flight');
    updateDetailFlightButton();
  }

  function closeDetail() {
    if (!state.detailId) return;
    state.detailId = null;
    dom.detailPanel.classList.remove('is-open');
    dom.detailPanel.setAttribute('aria-hidden', 'true');
    dom.body.classList.remove('detail-open');
    dom.oneKeyWrap.classList.remove('onekey-hint-hidden');
    if (world && state.ready) {
      world.setViewShift(0);
      world.setHoverEnabled(!state.modalOpen && !(state.directoryOpen && mobileLayout()));
    }
    updateRows();
    dom.detailPanel.scrollTop = 0;
  }

  function getNextFilteredPoint(currentId, step) {
    const list = getFilteredPoints();
    if (!list.length) return null;
    const currentIndex = currentId ? list.findIndex((p) => p.id === currentId) : -1;
    const direction = step == null ? 1 : step;
    let nextIndex;
    if (currentIndex === -1) nextIndex = direction > 0 ? 0 : list.length - 1;
    else nextIndex = (currentIndex + direction + list.length) % list.length;
    return list[nextIndex];
  }

  function openNextDetail() {
    const next = getNextFilteredPoint(state.activeId, 1);
    if (!next) return;
    openPoint(next.id);
  }

  function focusActive() {
    if (!state.activeId || !world) return;
    world.focusById(state.activeId);
    if (mobileLayout() && state.detailId) {
      const p = getPointById(state.activeId);
      closeDetail();
      showPeek(p, 3200);
    }
    announce('已将镜头聚焦到当前点位。');
  }

  /* ======================================================================
     Hover card
     ====================================================================== */
  function handleHover(id, coords) {
    if (!state.ready) return;
    if (state.modalOpen || state.detailId || !id) {
      hideHoverCard();
      state.hoverId = null;
      return;
    }
    const p = getPointById(id);
    if (!p) {
      hideHoverCard();
      return;
    }
    state.hoverId = id;
    const idx = POINTS.findIndex((item) => item.id === id);
    dom.hoverCat.textContent = `${filterLabel[p.category] || p.category} · ${p.kind}`;
    dom.hoverIndex.textContent = `NO.${pad(idx + 1)}`;
    dom.hoverTitle.textContent = p.name;
    dom.hoverSummary.textContent = p.summary;
    dom.hoverCard.style.setProperty('--hover-accent', p.accent);
    dom.hoverCard.classList.add('is-visible');
    positionHoverCard(coords && coords.x != null ? coords.x : window.innerWidth / 2, coords && coords.y != null ? coords.y : window.innerHeight / 2);
  }

  function positionHoverCard(x, y) {
    const card = dom.hoverCard;
    if (!card) return;
    const cw = card.offsetWidth || 294;
    const ch = card.offsetHeight || 140;
    let left = x + 20;
    let top = y + 20;
    if (left + cw > window.innerWidth - 14) left = x - cw - 18;
    if (top + ch > window.innerHeight - 18) top = y - ch - 18;
    left = clamp(left, 12, window.innerWidth - cw - 12);
    top = clamp(top, 74, window.innerHeight - ch - 12);
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
  }

  function hideHoverCard() {
    dom.hoverCard.classList.remove('is-visible');
    state.hoverId = null;
  }

  /* ======================================================================
     Tap / object selection
     ====================================================================== */
  function handleTapPick(id) {
    if (!state.ready) return;
    if (id) {
      openPoint(id);
    } else if (state.detailId) {
      closeDetail();
    } else {
      hidePeek();
    }
  }

  /* ======================================================================
     One-key: short press cycles, long press opens
     ====================================================================== */
  const hold = {
    active: false,
    pointerId: null,
    source: null,
    start: 0,
    fired: false,
    cancelled: false,
    raf: 0,
    startX: 0,
    startY: 0
  };
  const HOLD_MS = 680;

  function bindOneKey() {
    if (!dom.oneKey) return;
    dom.oneKey.addEventListener('pointerdown', (e) => {
      if (!state.ready || e.button > 0) return;
      e.preventDefault();
      dom.oneKey.focus({ preventScroll: true });
      beginHold('pointer', e.pointerId, e.clientX, e.clientY);
      try { dom.oneKey.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    });
    dom.oneKey.addEventListener('pointermove', (e) => {
      if (!hold.active || hold.source !== 'pointer' || hold.pointerId !== e.pointerId) return;
      if (Math.hypot(e.clientX - hold.startX, e.clientY - hold.startY) > 38) {
        cancelHold();
      }
    });
    const finish = (e) => {
      if (!hold.active) return;
      if (hold.source !== 'pointer' || (e && e.pointerId !== undefined && e.pointerId !== hold.pointerId)) return;
      endHold();
    };
    dom.oneKey.addEventListener('pointerup', finish);
    dom.oneKey.addEventListener('pointercancel', () => cancelHold());
    dom.oneKey.addEventListener('lostpointercapture', (e) => {
      if (hold.active && hold.source === 'pointer' && (!e || e.pointerId === hold.pointerId)) endHold();
    });
    dom.oneKey.addEventListener('click', (e) => {
      // Keyboard "Enter" fires a click; pointer presses are handled above.
      if (e.detail === 0 && !hold.active) {
        e.preventDefault();
        shortPressAction();
      }
    });
    dom.oneKey.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => {
      if (hold.active) cancelHold();
    });
  }

  function beginHold(source, pointerId, x, y) {
    if (hold.active || state.modalOpen) return;
    hold.active = true;
    hold.source = source;
    hold.pointerId = pointerId == null ? null : pointerId;
    hold.start = performance.now();
    hold.fired = false;
    hold.cancelled = false;
    hold.startX = x || 0;
    hold.startY = y || 0;
    dom.oneKey.classList.add('is-holding');
    dom.oneKey.classList.remove('is-cycled');
    setKeyProgress(0);
    announce('按住以打开当前点位详情。');
    const tick = () => {
      if (!hold.active || hold.fired) return;
      const elapsed = performance.now() - hold.start;
      const p = clamp(elapsed / HOLD_MS, 0, 1);
      setKeyProgress(p);
      if (p >= 1) {
        fireLongPress();
        return;
      }
      hold.raf = requestAnimationFrame(tick);
    };
    hold.raf = requestAnimationFrame(tick);
  }

  function endHold() {
    if (!hold.active) return;
    const wasFired = hold.fired;
    hold.active = false;
    window.cancelAnimationFrame(hold.raf);
    dom.oneKey.classList.remove('is-holding');
    setKeyProgress(0);
    if (!wasFired) {
      shortPressAction();
    }
    hold.pointerId = null;
    hold.source = null;
  }

  function cancelHold() {
    if (!hold.active) return;
    hold.active = false;
    hold.cancelled = true;
    window.cancelAnimationFrame(hold.raf);
    dom.oneKey.classList.remove('is-holding');
    setKeyProgress(0);
    hold.pointerId = null;
    hold.source = null;
  }

  function setKeyProgress(ratio) {
    if (!dom.oneKeyProgress) return;
    const offset = baseArc * (1 - clamp(ratio, 0, 1));
    dom.oneKeyProgress.style.strokeDashoffset = String(offset);
  }

  function fireLongPress() {
    if (!hold.active) return;
    hold.fired = true;
    // The panel appears under the finger; swallow the compatibility click that
    // follows a touch release so it cannot activate a button in the new panel.
    state.suppressClickUntil = performance.now() + 760;
    dom.oneKey.classList.add('is-holding');
    haptic([15, 26, 18]);
    window.cancelAnimationFrame(hold.raf);
    setKeyProgress(1);
    openSelectedFromKey();
  }

  function shortPressAction() {
    if (!state.ready || state.modalOpen) return;
    const list = getFilteredPoints();
    if (!list.length) {
      showToast('当前分类没有可探索点位。', 2200);
      return;
    }
    if (state.detailId) {
      closeDetail();
    }
    let current = state.activeId;
    let next = getNextFilteredPoint(current, 1);
    if (!next) next = list[0];
    if (current && next.id === current && list.length > 1) {
      next = getNextFilteredPoint(current, 1);
    }
    previewPoint(next);
    dom.oneKey.classList.remove('is-cycled');
    void dom.oneKey.offsetWidth;
    dom.oneKey.classList.add('is-cycled');
    haptic(8);
    announce(`已切换到 ${next.name}。长按单键查看详情。`);
  }

  function openSelectedFromKey() {
    if (!state.ready) return;
    let p = getPointById(state.activeId);
    const filtered = getFilteredPoints();
    if (!p || (state.filter !== 'all' && p.category !== state.filter)) {
      p = filtered[0] || null;
    }
    if (!p) {
      showToast('当前分类没有可探索点位。', 2200);
      return;
    }
    openPoint(p.id);
  }

  function previewPoint(p) {
    if (!p) return;
    state.activeId = p.id;
    state.keyCursor = POINTS.findIndex((item) => item.id === p.id);
    if (world) {
      world.setActive(p.id);
      world.focusById(p.id);
    }
    updateRows();
    updateKeyUI(p);
    showPeek(p, 5600);
  }

  function updateKeyUI(p) {
    if (!dom.oneKey) return;
    const idx = p ? Math.max(0, POINTS.findIndex((item) => item.id === p.id)) : 0;
    dom.oneKeyIndex.textContent = pad(idx + 1);
    const accent = p ? p.accent : '#58e6ff';
    dom.oneKeyWrap.style.setProperty('--key-accent', accent);
    const label = p ? `当前点位：${p.name}。短按切换点位，长按查看详情。` : '单键漫游：短按切换点位，长按查看详情。';
    dom.oneKey.setAttribute('aria-label', label);
  }

  /* ======================================================================
     Peek / toast / announcements
     ====================================================================== */
  function showPeek(p, duration) {
    if (!p) return;
    hideHoverCard();
    dom.peekCard.style.setProperty('--peek-accent', p.accent);
    const idx = POINTS.findIndex((item) => item.id === p.id);
    dom.peekIndex.textContent = pad(idx + 1);
    dom.peekCat.textContent = `${filterLabel[p.category] || p.category}`;
    dom.peekTitle.textContent = p.name;
    dom.peekText.textContent = p.summary;
    dom.peekCard.classList.add('is-visible');
    dom.peekCard.setAttribute('aria-hidden', 'false');
    dom.toast.classList.remove('is-visible');
    window.clearTimeout(state.peekTimer);
    state.peekTimer = window.setTimeout(() => {
      hidePeek();
    }, duration || 5200);
  }

  function hidePeek() {
    window.clearTimeout(state.peekTimer);
    dom.peekCard.classList.remove('is-visible');
    dom.peekCard.setAttribute('aria-hidden', 'true');
  }

  function showToast(text, duration) {
    if (!dom.toast) return;
    hidePeek();
    window.clearTimeout(state.toastTimer);
    dom.toastText.textContent = text;
    dom.toast.classList.add('is-visible');
    state.toastTimer = window.setTimeout(() => {
      dom.toast.classList.remove('is-visible');
    }, duration || 3200);
  }

  function hideToast() {
    window.clearTimeout(state.toastTimer);
    dom.toast.classList.remove('is-visible');
  }

  function announce(text) {
    if (!dom.ariaLive) return;
    dom.ariaLive.textContent = '';
    window.setTimeout(() => {
      dom.ariaLive.textContent = text;
    }, 30);
  }

  function haptic(pattern) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (err) { /* noop */ }
    }
  }

  /* ======================================================================
     View mode
     ====================================================================== */
  function requestMode(mode, onDone) {
    if (!state.ready || mode !== '2d' && mode !== '3d') return;
    if (mode === state.mode) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    if (state.transitioning) return;
    state.transitioning = true;
    hideHoverCard();
    hidePeek();
    setHoverEnabledState(false);
    dom.modeTransitionLabel.textContent = mode === '2d' ? 'SITE PLAN / 2026' : 'SITE MODEL / 2026';
    dom.modeTransition.classList.add('is-active');
    window.setTimeout(() => {
      state.mode = mode;
      dom.body.dataset.mode = mode;
      if (world) world.setMode(mode, false, { focusActive: !!state.detailId });
      updateModeUI();
      updateFitButton();
      updateCameraReadout();
      window.setTimeout(() => {
        dom.modeTransition.classList.remove('is-active');
        state.transitioning = false;
        setHoverEnabledState(!state.modalOpen && !(state.directoryOpen && mobileLayout()));
        if (typeof onDone === 'function') onDone();
      }, 320);
    }, 420);
    if (mobileLayout() && state.directoryOpen) closeDirectory();
    announce(mode === '2d' ? '已切换到二维平面图。' : '已切换到三维全景沙盘。');
  }

  function updateFitButton() {
    if (!dom.viewFitBtn || !dom.viewFitLabel || !world) return;
    const core = world.portraitCoreView !== false;
    dom.viewFitLabel.textContent = core ? '全图' : '核心';
    dom.viewFitBtn.setAttribute('aria-pressed', core ? 'false' : 'true');
    dom.viewFitBtn.setAttribute('aria-label', core ? '展开完整沙盘' : '回到竖屏核心视角');
  }

  function toggleFitView() {
    if (!world) return;
    const core = world.togglePortraitCore();
    updateFitButton();
    haptic([8]);
    showToast(core ? '已回到竖屏核心区 · 点“全图”看完整沙盘' : '已展开全图 · 点“核心”回到模型', 2200);
  }

  function updateModeUI() {
    document.querySelectorAll('[data-mode-btn]').forEach((btn) => {
      const on = btn.dataset.modeBtn === state.mode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (dom.viewModeReadout) {
      dom.viewModeReadout.textContent = state.mode === '2d' ? '2D OFFICIAL PLAN' : '3D 2026 SITE';
    }
  }

  function handleFrameInfo(info) {
    if (!state.ready) return;
    if (dom.compassNeedle) {
      dom.compassNeedle.style.transform = `rotate(${info.needle.toFixed(1)}deg)`;
    }
    if (dom.compassHeading) {
      dom.compassHeading.textContent = `${String(Math.round(info.bearing) % 360).padStart(3, '0')}°`;
    }
    if (dom.viewAngleReadout) {
      dom.viewAngleReadout.textContent = info.mode === '2d' ? 'ORTHO / TOP' : `ELEV ${Math.round(info.elevation)}°`;
    }
    updateScaleMeter(info);
    updateFocusDimmer();
  }

  function updateFocusDimmer() {
    const active = state.activeId && state.activeId !== 'flight' && (!!state.detailId || dom.peekCard.classList.contains('is-visible'));
    if (!active) {
      document.body.classList.remove('is-focusing');
      return;
    }
    const el = document.querySelector('.world-label.is-active');
    if (!el || el.classList.contains('is-offscreen')) {
      document.body.classList.remove('is-focusing');
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.bottom < 0 || r.top > window.innerHeight) {
      document.body.classList.remove('is-focusing');
      return;
    }
    const root = document.documentElement;
    root.style.setProperty('--fx', (r.left + r.width / 2).toFixed(1) + 'px');
    root.style.setProperty('--fy', (r.top + r.height / 2).toFixed(1) + 'px');
    document.body.classList.add('is-focusing');
  }

  function updateScaleMeter(info) {
    const ppm = info.pixelsPerMeter;
    if (!ppm || !isFinite(ppm)) return;
    const lengths = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
    let length = lengths[lengths.length - 1];
    for (let i = 0; i < lengths.length; i++) {
      const px = lengths[i] * ppm;
      if (px >= 48) {
        length = lengths[i];
        break;
      }
    }
    let px = length * ppm;
    px = Math.max(34, Math.min(190, px));
    const key = `${length}:${Math.round(px)}`;
    if (state.lastScaleKey === key) return;
    state.lastScaleKey = key;
    document.documentElement.style.setProperty('--scale-meter-width', `${px.toFixed(1)}px`);
    document.documentElement.style.setProperty('--bp-scale-width', `${px.toFixed(1)}px`);
    if (dom.scaleMeterValue) dom.scaleMeterValue.textContent = `${length} M`;
    if (dom.bpScaleLabel) dom.bpScaleLabel.textContent = `${length} M · 实尺`;
  }

  function updateCameraReadout() {
    if (dom.viewModeReadout) dom.viewModeReadout.textContent = state.mode === '2d' ? '2D OFFICIAL PLAN' : '3D 2026 SITE';
    if (state.mode === '2d' && dom.viewAngleReadout) dom.viewAngleReadout.textContent = 'ORTHO / TOP';
    if (dom.compassNeedle && state.mode === '2d') dom.compassNeedle.style.transform = 'rotate(0deg)';
  }

  function setHoverEnabledState(enabled) {
    if (world) world.setHoverEnabled(!!enabled);
    if (!enabled) hideHoverCard();
  }

  /* ======================================================================
     Flight show
     ====================================================================== */
  function setFlightUI(active) {
    state.flightActive = !!active;
    dom.flightBtn.classList.toggle('is-live', state.flightActive);
    dom.flightBtn.setAttribute('aria-pressed', state.flightActive ? 'true' : 'false');
    dom.flightBtnLabel.textContent = state.flightActive ? '停止表演' : '飞行表演';
    dom.liveBadge.classList.toggle('is-visible', state.flightActive);
    dom.liveBadge.setAttribute('aria-hidden', state.flightActive ? 'false' : 'true');
    document.body.classList.toggle('flight-active', state.flightActive);
    if (dom.flightStopBtn) dom.flightStopBtn.hidden = !state.flightActive;
    if (dom.directoryFlightBtn) {
      dom.directoryFlightBtn.classList.toggle('is-live', state.flightActive);
      dom.directoryFlightBtn.setAttribute('aria-pressed', state.flightActive ? 'true' : 'false');
      const label = dom.directoryFlightBtn.querySelector('.df-copy b');
      const small = dom.directoryFlightBtn.querySelector('.df-copy small');
      if (label) label.textContent = state.flightActive ? '停止飞行表演' : '启动飞行表演';
      if (small) small.textContent = state.flightActive ? 'LIVE FLIGHT / 进行中' : 'FLIGHT SHOW / 现场';
    }
    updateDetailFlightButton();
  }

  function updateDetailFlightButton() {
    if (!dom.detailFlightBtn) return;
    const active = state.flightActive;
    dom.detailFlightBtn.innerHTML = active
      ? '<span class="cta-play cta-stop" aria-hidden="true"></span> 停止飞行表演'
      : '<span class="cta-play" aria-hidden="true"></span> 开始飞行表演';
  }

  function beginFlightNow(options) {
    if (!state.ready || state.flightActive) return;
    if (world) world.startFlight();
    setFlightUI(true);
    haptic([10, 20, 10]);
    showToast('镜头跟随编队 · 拖动可切回自由视角', 4200);
    if (!options || !options.keepDetail) {
      if (state.detailId) closeDetail();
      if (world) {
        state.activeId = 'flight';
        world.setActive('flight');
        if (world.viewFlight) world.viewFlight();
        updateRows();
        updateKeyUI(getPointById('flight'));
      }
    }
  }

  function startFlight(options) {
    if (!state.ready) return;
    if (state.flightActive) {
      stopFlight();
      return;
    }
    if (state.mode !== '3d') {
      requestMode('3d', () => beginFlightNow(options));
      return;
    }
    beginFlightNow(options);
  }

  function stopFlight() {
    if (world) world.stopFlight();
    setFlightUI(false);
    showToast('飞行表演已结束 · 回到全景视角', 2800);
  }

  function toggleFlight() {
    if (!state.flightActive) startFlight();
    else stopFlight();
  }

  /* ======================================================================
     Help / chrome
     ====================================================================== */
  function bindChromeEvents() {
    document.addEventListener('click', (e) => {
      if (performance.now() < state.suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    if (dom.directoryBtn) dom.directoryBtn.addEventListener('click', toggleDirectory);
    if (dom.directoryClose) dom.directoryClose.addEventListener('click', closeDirectory);
    if (dom.scrim) dom.scrim.addEventListener('click', closeDirectory);
    document.querySelectorAll('[data-mode-btn]').forEach((btn) => {
      btn.addEventListener('click', () => requestMode(btn.dataset.modeBtn));
    });
    if (dom.detailClose) dom.detailClose.addEventListener('click', closeDetail);
    if (dom.detailFocusBtn) dom.detailFocusBtn.addEventListener('click', focusActive);
    if (dom.detailNextBtn) dom.detailNextBtn.addEventListener('click', openNextDetail);
    if (dom.detailFlightBtn) {
      dom.detailFlightBtn.addEventListener('click', () => {
        if (state.flightActive) stopFlight();
        else startFlight();
      });
    }
    if (dom.themeToggle) dom.themeToggle.addEventListener('click', toggleTheme);
    if (dom.flightBtn) dom.flightBtn.addEventListener('click', toggleFlight);
    if (dom.directoryFlightBtn) {
      dom.directoryFlightBtn.addEventListener('click', () => {
        if (state.flightActive) {
          stopFlight();
        } else {
          if (state.directoryOpen) closeDirectory();
          startFlight();
        }
      });
    }
    if (dom.flightStopBtn) dom.flightStopBtn.addEventListener('click', stopFlight);
    if (dom.viewFitBtn) dom.viewFitBtn.addEventListener('click', toggleFitView);
    if (dom.originalBtn) dom.originalBtn.addEventListener('click', openPlanOriginal);
    if (dom.planClose) dom.planClose.addEventListener('click', closePlanOriginal);
    if (dom.planModal) {
      dom.planModal.querySelectorAll('[data-close-plan]').forEach((el) => el.addEventListener('click', closePlanOriginal));
    }
    if (dom.resetBtn) {
      dom.resetBtn.addEventListener('click', () => {
        if (world) world.resetView();
        closeDetail();
        hidePeek();
        state.activeId = null;
        updateRows();
        updateKeyUI(null);
        showToast('视角已重置 · 全景沙盘回到总览', 2200);
      });
    }
    if (dom.helpBtn) dom.helpBtn.addEventListener('click', openHelp);
    if (dom.helpClose) dom.helpClose.addEventListener('click', closeHelp);
    if (dom.helpConfirm) dom.helpConfirm.addEventListener('click', closeHelp);
    if (dom.helpModal) {
      dom.helpModal.querySelectorAll('[data-close-modal]').forEach((el) => el.addEventListener('click', closeHelp));
    }
    if (dom.fullscreenBtn) {
      if (!document.documentElement.requestFullscreen) {
        dom.fullscreenBtn.style.display = 'none';
      } else {
        dom.fullscreenBtn.addEventListener('click', toggleFullscreen);
      }
    }
    document.addEventListener('fullscreenchange', () => {
      if (!dom.fullscreenBtn) return;
      dom.fullscreenBtn.setAttribute('aria-label', document.fullscreenElement ? '退出全屏' : '进入全屏');
      dom.fullscreenBtn.title = document.fullscreenElement ? '退出全屏' : '全屏';
    });
    window.addEventListener('resize', () => {
      if (!state.ready) return;
      if (!mobileLayout() && state.directoryOpen && !(window.innerWidth >= 1180)) {
        // keep the user's explicit choice; no auto-close
      }
      if (state.detailId && !mobileLayout()) {
        dom.oneKeyWrap.classList.remove('onekey-hint-hidden');
      }
      if (world) {
        const dp = state.detailId ? getPointById(state.detailId) : null;
        const closeUp = dp && (dp.category === 'aircraft' || dp.category === 'defense');
        const portraitSheet = state.detailId && mobileLayout() && window.innerHeight > window.innerWidth;
        world.setViewShift(portraitSheet ? (closeUp ? -0.46 : -0.32) : 0);
      }
      positionHoverIfVisible();
      updateFitButton();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hideHoverCard();
    });
  }

  function openHelp() {
    if (!dom.helpModal) return;
    if (state.modalOpen) return;
    state.lastFocus = document.activeElement;
    state.modalOpen = true;
    dom.helpModal.classList.add('is-open');
    dom.helpModal.setAttribute('aria-hidden', 'false');
    setHoverEnabledState(false);
    hideHoverCard();
    hidePeek();
    window.setTimeout(() => {
      if (dom.helpClose) dom.helpClose.focus({ preventScroll: true });
    }, 120);
  }

  function closeHelp() {
    if (!dom.helpModal || !state.modalOpen) return;
    state.modalOpen = false;
    dom.helpModal.classList.remove('is-open');
    dom.helpModal.setAttribute('aria-hidden', 'true');
    setHoverEnabledState(!state.detailId && !(state.directoryOpen && mobileLayout()));
    if (state.lastFocus && state.lastFocus.focus) {
      state.lastFocus.focus({ preventScroll: true });
    }
  }

  function openPlanOriginal() {
    if (!dom.planModal || state.modalOpen) return;
    if (state.directoryOpen && mobileLayout()) closeDirectory();
    state.lastPlanFocus = document.activeElement;
    state.modalOpen = true;
    state.planOpen = true;
    dom.planModal.classList.add('is-open');
    dom.planModal.setAttribute('aria-hidden', 'false');
    setHoverEnabledState(false);
    hideHoverCard();
    hidePeek();
    window.setTimeout(() => {
      if (dom.planClose) dom.planClose.focus({ preventScroll: true });
    }, 100);
  }

  function closePlanOriginal() {
    if (!dom.planModal || !state.planOpen) return;
    state.planOpen = false;
    state.modalOpen = false;
    dom.planModal.classList.remove('is-open');
    dom.planModal.setAttribute('aria-hidden', 'true');
    setHoverEnabledState(!state.detailId && !(state.directoryOpen && mobileLayout()));
    const back = state.lastPlanFocus;
    if (back && back.focus) back.focus({ preventScroll: true });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  function positionHoverIfVisible() {
    if (!dom.hoverCard.classList.contains('is-visible') || !world) return;
    positionHoverCard(world.mouseX || window.innerWidth / 2, world.mouseY || window.innerHeight / 2);
  }

  function updateThemeUI(theme) {
    const night = theme !== 'day';
    if (dom.themeToggleLabel) dom.themeToggleLabel.textContent = night ? '夜景' : '日景';
    if (dom.themeToggle) {
      dom.themeToggle.setAttribute('aria-label', night ? '当前夜景，切换到日景' : '当前日景，切换到夜景');
      dom.themeToggle.setAttribute('aria-pressed', String(night));
      dom.themeToggle.title = night ? '切换到日景' : '切换到夜景';
      dom.themeToggle.classList.toggle('is-night', night);
    }
    dom.body.classList.toggle('is-night', night);
  }

  function toggleTheme() {
    if (!world || !world.setTheme) return;
    const next = world.theme === 'night' ? 'day' : 'night';
    world.setTheme(next);
    updateThemeUI(next);
    haptic([8]);
    if (next === 'night') {
      showToast(state.mode === '2d' ? '夜景已开 · 回到 3D 查看展馆灯与航行灯' : '夜景 · 展馆窗灯 / 跑道灯 / 飞机航行灯已开', 2800);
    } else {
      showToast('日景 · 自然光模式', 2200);
    }
  }

  /* ======================================================================
     Keyboard
     ====================================================================== */
  function bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      const target = e.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
      if (typing) return;
      if (e.key === 'Escape') {
        if (state.modalOpen) { if (state.planOpen) closePlanOriginal(); else closeHelp(); e.preventDefault(); return; }
        if (state.directoryOpen && mobileLayout()) { closeDirectory(); e.preventDefault(); return; }
        if (state.detailId) { closeDetail(); e.preventDefault(); return; }
        if (state.directoryOpen) { closeDirectory(); e.preventDefault(); return; }
        return;
      }
      if (state.modalOpen) {
        if (e.key === 'Tab' && (state.planOpen ? dom.planModal : dom.helpModal)) {
          const modalEl = state.planOpen ? dom.planModal : dom.helpModal;
          const focusable = Array.from(modalEl.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])'))
            .filter((el) => !el.disabled && el.offsetParent !== null);
          if (focusable.length) {
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
        return;
      }

      if (e.code === 'Space') {
        const isButton = target && target.closest && target.closest('button');
        if (isButton && target !== dom.oneKey) return;
        e.preventDefault();
        if (!e.repeat) beginHold('keyboard');
        return;
      }
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        toggleTheme();
      } else if (key === 'm') {
        e.preventDefault();
        requestMode(state.mode === '3d' ? '2d' : '3d');
      } else if (key === 'h' || e.key === '?') {
        e.preventDefault();
        if (state.modalOpen) closeHelp();
        else openHelp();
      } else if (key === 'r') {
        e.preventDefault();
        if (world) world.resetView();
        closeDetail();
        hidePeek();
        state.activeId = null;
        updateRows();
        updateKeyUI(null);
      } else if (e.key === 'ArrowRight' && !typing) {
        if (state.detailId) {
          openNextDetail();
        } else {
          shortPressAction();
        }
      } else if (e.key === 'ArrowLeft' && !typing) {
        if (state.detailId) {
          const p = getPointById(state.activeId);
          const prev = getNextFilteredPoint(p ? p.id : null, -1);
          if (prev) openPoint(prev.id);
        } else {
          const list = getFilteredPoints();
          if (list.length) {
            const current = state.activeId;
            let prev;
            if (!current) prev = list[list.length - 1];
            else {
              const idx = list.findIndex((p) => p.id === current);
              prev = list[(idx - 1 + list.length) % list.length];
            }
            previewPoint(prev);
          }
        }
      } else if (e.key === 'Enter' && !isButtonAction(target)) {
        if (state.activeId && !state.detailId) openPoint(state.activeId);
      }
    }, { passive: false });

    document.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && hold.active && hold.source === 'keyboard') {
        e.preventDefault();
        endHold();
      }
    });
  }

  function isButtonAction(target) {
    return target && target.closest && target.closest('button');
  }

  /* ======================================================================
     Utility
     ====================================================================== */
  function getPointById(id) {
    if (!id) return null;
    return POINTS.find((p) => p.id === id) || null;
  }

  function getFilteredPoints() {
    return state.filter === 'all' ? POINTS.slice() : POINTS.filter((p) => p.category === state.filter);
  }

  function updateRows() {
    rowEls.forEach((row, id) => {
      row.classList.toggle('is-active', id === state.activeId);
      row.setAttribute('aria-current', id === state.activeId ? 'true' : 'false');
    });
  }

  function updateClock() {
    if (!dom.clock) return;
    try {
      const fmt = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
      dom.clock.textContent = fmt.format(new Date());
    } catch (err) {
      const d = new Date();
      dom.clock.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
  }

  /* Expose a tiny debug API for local verification / power users. */
  window.ZHUHAI_GUIDE = {
    openPoint,
    closeDetail,
    requestMode,
    startFlight,
    stopFlight,
    get state() { return state; },
    get world() { return world; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
