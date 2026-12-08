/* ==========================================================================
   珠海航展 · 全景数字导览
   Three.js digital diorama / interactions / labels
   ========================================================================== */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEG = 180 / Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
  const rand = (seed) => {
    let s = seed >>> 0;
    return function () {
      s += 0x6D2B79F5;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const HALL_ROWS = [-33, -6, 21, 48];

  // Day / night palettes. Night keeps colour but drops the sun to a cool moon,
  // so the warm windows, runway lights and aircraft navigation lights read.
  const THEMES = {
    day: {
      skyTop: 0x5aaed0, skyHorizon: 0xffe2b5, skyBottom: 0xf0d6b3,
      sun: 0xfff1cd, sunSprite: 0xffefc4, sunOpacity: 0.8, sunScale: 160,
      oceanDeep: 0x0d4e5e, oceanShallow: 0x3a9aa5, oceanSun: 0xfff2c9,
      fog: 0xc7e1e4, fogDensity: 0.0006, background: 0xc4e3ea,
      hemiSky: 0xd9f3ff, hemiGround: 0x6d7a5f, hemi: 1.1,
      ambient: 0xc4dde0, ambientInt: 0.52,
      sunColor: 0xfff3da, sunInt: 1.55,
      fill: 0xa8ddec, fillInt: 0.38,
      rim: 0xffd2a0, rimInt: 0.24,
      stars: 0, accent: 0.2, exposure: 1.08
    },
    night: {
      skyTop: 0x020710, skyHorizon: 0x152836, skyBottom: 0x010306,
      sun: 0xbcd7e8, sunSprite: 0xd6e7f2, sunOpacity: 0.5, sunScale: 120,
      oceanDeep: 0x01070b, oceanShallow: 0x061a24, oceanSun: 0x8fb4c9,
      fog: 0x050b10, fogDensity: 0.00155, background: 0x02070b,
      hemiSky: 0x315a70, hemiGround: 0x010203, hemi: 0.18,
      ambient: 0x08141a, ambientInt: 0.14,
      sunColor: 0xbfd6e6, sunInt: 0.28,
      fill: 0x1d4058, fillInt: 0.08,
      rim: 0xffb27a, rimInt: 0.03,
      stars: 0.85, accent: 0.75, exposure: 0.95
    }
  };
  // 真实比例基准：1 个场景单位 = 4.8 m
  // 场地约 220 × 164 u ≈ 1,056 × 787 m ≈ 83 公顷
  const METERS_PER_UNIT = 4.8;
  const RUNWAY_LENGTH_U = 4000 / METERS_PER_UNIT;
  const RUNWAY_WIDTH_U = 45 / METERS_PER_UNIT;
  // 2026 官方场地图比例：整幅图对应约 83 公顷；图幅 2771 × 1280 px
  const PLAN_W = 280;
  const PLAN_D = 280 * (1280 / 2771);
  const PLAN_HALLS = new Set(['hall1','hall2','hall3','hall4','hall5','hall6','hall7','hall8','hall9','hall10','hall11']);

  class AirshowWorld {
    constructor(options) {
      this.options = options || {};
      this.data = this.options.data;
      this.canvas = this.options.canvas;
      this.onProgress = this.options.onProgress || (() => {});
      this.onHover = this.options.onHover || (() => {});
      this.onPick = this.options.onPick || (() => {});
      this.onFrame = this.options.onFrame || (() => {});
      this.coarsePointer = window.matchMedia('(hover: none) and (pointer: coarse)').matches || navigator.maxTouchPoints > 0;
      this.isMobile = !!this.options.isMobile || this.coarsePointer;
      this.isHandheld = this.isMobile || this.coarsePointer;
      this.portraitCoreView = true;
      this.introDuration = this.isHandheld ? 1500 : 3200;
      this.reducedMotion = !!this.options.reducedMotion;

      this.mode = '3d';
      this.activeId = null;
      this.hoverId = null;
      this.filterFn = null;
      this.hoverEnabled = true;
      this.mouseInside = false;
      this.mouseX = 0;
      this.mouseY = 0;
      this.dragging = false;
      this.pointers = new Map();
      this.tapCandidate = null;
      this.pinch = null;
      this.time = 0;
      this.frame = 0;
      this._lastPick = 0;
      this._lastInfo = 0;
      this._lastInteract = 0;
      this._introStart = 0;
      this._idle = false;
      this._raf = null;
      this._lastFrameAt = 0;
      this.theme = 'night';
      this.themeTarget = 1;
      this.themeProgress = 1;
      this.themeAnimating = false;
      this.nightMeshes = [];
      this.hallGlassMats = [];
      this.hallAccentMats = [];
      this.navGroups = [];
      this.navBeacons = [];
      this._flight = {
        active: false,
        phase: 0,
        jets: [],
        trails: [],
        group: null,
        cameraFollow: false
      };
      this.hotspots = [];
      this.byId = new Map();
      this.pickMeshes = [];
      this.labelLayer = document.getElementById('labelLayer');
      this.hoverId = null;
      this._clock = new THREE.Clock();
      this._raycaster = new THREE.Raycaster();
      this._pointerNdc = new THREE.Vector2(-10, -10);
      this._tmpVec = new THREE.Vector3();
      this._tmpVec2 = new THREE.Vector3();
      this._camInfo = { bearing: 0, elevation: 0, mode: '3d' };
      this._viewShift = 0;
      this.planTex = null;
      this.planMapMat = null;
      this.planHallsGroup = null;
      this._loop = this._loop.bind(this);
    }

    async init() {
      this.onProgress(7, '初始化 WebGL 渲染器');
      this._initRenderer();
      await wait(90);

      this.onProgress(18, '编织金湾海岸线');
      this._initScene();
      this._buildSkyAndSea();
      await wait(100);

      this.onProgress(36, '绘制 2026 总规线稿');
      this.planTex = this._makePlanTexture();
      this._buildPlanBoard();
      await wait(80);

      this.onProgress(58, '搭建 11 座官方展馆');
      this._buildHalls();
      await nextFrame();
      await wait(80);

      this.onProgress(76, '停泊室外静展机队');
      this._buildAircraft();
      this._buildBackgroundAircraft();
      this._buildGroundDefence();
      this._buildGate();
      await wait(80);

      this.onProgress(88, '点亮飞行表演空域');
      this._buildFlightShow();
      this._createLabels();
      this._bindEvents();
      this._onResize();
      this._setSceneMode(this.mode, true);
      this._applyFilter();
      await wait(80);

      this.onProgress(97, '校准导览坐标系');
      this._introStart = performance.now();
      this.hotspots.forEach((h) => {
        h.glow = 0;
        h.targetGlow = 0;
      });
      this.onProgress(100, '数字沙盘就绪');
      this.setTheme('night', true);
      this.ready = true;
      this._clock.start();
      this._loop();

      if (window) window.__airshowWorld = this;
    }

    /* ======================================================================
       Renderer / cameras / lights
       ====================================================================== */
    _initRenderer() {
      const renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: !this.isMobile,
        alpha: false,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.25 : 1.75));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.98;
      renderer.shadowMap.enabled = !this.isMobile;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.autoClear = true;
      this.renderer = renderer;
      this.maxAniso = renderer.capabilities.getMaxAnisotropy();

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x061219);
      this.fog = new THREE.FogExp2(0x0b1e26, 0.00155);
      this.scene.fog = this.fog;

      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      this.fov = aspect < 0.8 ? 52 : aspect < 1.15 ? 46 : 42;
      this.camera = new THREE.PerspectiveCamera(this.fov, aspect, 0.5, 1800);
      this.ortho = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.2, 1300);
      this.ortho.up.set(0, 0, -1);

      this._initOrbitState();
      this._resizeOrtho(true);
    }

    _viewportAspect() {
      return window.innerWidth / Math.max(1, window.innerHeight);
    }

    _baseRadius() {
      const aspect = this._viewportAspect();
      const tan = Math.tan((this.fov * 0.5) / DEG);
      const desiredWidth = 350 + 50 * clamp((aspect - 0.46) / 1.25, 0, 1);
      return clamp(desiredWidth / (2 * tan * aspect), 240, 820);
    }

    _defaultCameraGoals() {
      const aspect = this._viewportAspect();
      const base = this._baseRadius();
      const portrait = aspect < 0.8;
      if (portrait && this.portraitCoreView && this._portraitCoreViewport()) {
        const hFov = 2 * Math.atan(Math.tan((this.fov * 0.5) / DEG) * aspect);
        const coreRadius = 158 / (2 * Math.tan(Math.max(0.1, hFov) / 2));
        return {
          theta: -0.98,
          phi: 0.97,
          radius: clamp(coreRadius, 245, 370),
          target: new THREE.Vector3(-30, 4.3, 4)
        };
      }
      return {
        theta: -1.02,
        phi: portrait ? 0.94 : 1.0,
        radius: base * (portrait ? 0.9 : 0.94),
        target: new THREE.Vector3(-28, portrait ? 4.4 : 3.8, portrait ? 5 : 4)
      };
    }

    _applyDefaultGoals() {
      this.wake();
      const goals = this._defaultCameraGoals();
      this.orbit.goalTheta = goals.theta;
      this.orbit.goalPhi = goals.phi;
      this.orbit.goalRadius = goals.radius;
      this.orbit.goalTarget.copy(goals.target);
    }

    _portraitCoreViewport() {
      return this._viewportAspect() < 0.8 && (window.innerWidth <= 760 || (this.coarsePointer && window.innerWidth <= 1024));
    }

    isPortraitCoreActive() {
      return this.portraitCoreView && this._portraitCoreViewport();
    }

    togglePortraitCore() {
      this.wake();
      if (!this.isPortraitCoreActive() && this.portraitCoreView === false) {
        this.portraitCoreView = true;
      } else {
        this.portraitCoreView = !this.portraitCoreView;
      }
      this._applyDefaultGoals();
      return this.portraitCoreView;
    }

    restartIntro() {
      this.wake();
      if (this.reducedMotion) return;
      const goals = this._defaultCameraGoals();
      this._introStart = performance.now();
      this.orbit.theta = goals.theta - 0.24;
      this.orbit.phi = Math.max(0.62, goals.phi - 0.08);
      this.orbit.radius = goals.radius * 1.12;
      this.orbit.target.copy(goals.target).add(new THREE.Vector3(-6, 3, 7));
      this.orbit.theta = goals.theta - 0.24;
      this.orbit.goalTheta = goals.theta;
      this.orbit.goalPhi = goals.phi;
      this.orbit.goalRadius = goals.radius;
      this.orbit.goalTarget.copy(goals.target);
    }

    _initOrbitState() {
      const base = this._baseRadius();
      const portrait = this._viewportAspect() < 0.8;
      const goals = this._defaultCameraGoals();
      this.orbit = {
        theta: this.reducedMotion ? goals.theta : goals.theta - 0.5,
        phi: this.reducedMotion ? goals.phi : Math.max(0.6, goals.phi - 0.22),
        radius: this.reducedMotion ? goals.radius : goals.radius * 1.32,
        target: this.reducedMotion ? goals.target.clone() : goals.target.clone().add(new THREE.Vector3(-14, 8, 12)),
        goalTheta: goals.theta,
        goalPhi: goals.phi,
        goalRadius: goals.radius,
        goalTarget: goals.target.clone()
      };
      this._renderOrbitCamera();
    }

    _initScene() {
      const aspect = this._viewportAspect();
      this.scene.fog = this.fog;

      this.hemi = new THREE.HemisphereLight(0x82bccd, 0x04090b, 0.3);
      this.scene.add(this.hemi);

      this.ambient = new THREE.AmbientLight(0x0e252d, 0.22);
      this.scene.add(this.ambient);

      this.sun = new THREE.DirectionalLight(0xffc28b, 1.02);
      this.sun.position.set(-185, 215, 158);
      this.sun.castShadow = !this.isMobile;
      this.sun.shadow.mapSize.set(this.isMobile ? 1024 : 2048, this.isMobile ? 1024 : 2048);
      const sc = this.sun.shadow.camera;
      sc.left = -185;
      sc.right = 185;
      sc.top = 185;
      sc.bottom = -185;
      sc.near = 10;
      sc.far = 720;
      this.sun.shadow.bias = -0.00035;
      this.sun.shadow.normalBias = 0.65;
      this.scene.add(this.sun);
      this.sun.target.position.set(0, 0, -10);
      this.scene.add(this.sun.target);

      this.fill = new THREE.DirectionalLight(0x408eab, 0.18);
      this.fill.position.set(160, 95, -190);
      this.scene.add(this.fill);

      this.rim = new THREE.DirectionalLight(0xff9b63, 0.17);
      this.rim.position.set(40, 55, 210);
      this.scene.add(this.rim);

      this.accentLights = [];
      [
        { color: 0x48dcf2, intensity: 2.2, distance: 48, pos: [0, 9, 7] },
        { color: 0xffc06b, intensity: 1.5, distance: 38, pos: [44, 10, -31] },
        { color: 0xff82c4, intensity: 1.0, distance: 31, pos: [44, 7, 49] },
        { color: 0x5ff0c4, intensity: 1.0, distance: 31, pos: [-44, 7, 49] },
        { color: 0xff9460, intensity: 0.8, distance: 26, pos: [88, 5, 38] }
      ].forEach((spec) => {
        const light = new THREE.PointLight(spec.color, spec.intensity, spec.distance, 1.5);
        light.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
        light.castShadow = false;
        light.userData.baseIntensity = spec.intensity;
        this.accentLights.push(light);
        this.scene.add(light);
      });
      this.hoverLight = new THREE.PointLight(0x58e6ff, 0, 56, 1.45);
      this.scene.add(this.hoverLight);

      this.world = new THREE.Group();
      this.world.name = 'world';
      this.scene.add(this.world);

      this.skyGroup = new THREE.Group();
      this.skyGroup.name = 'sky';
      this.scene.add(this.skyGroup);

      this.sceneryGroup = new THREE.Group();
      this.sceneryGroup.name = 'scenery';
      this.scene.add(this.sceneryGroup);

      this.siteGroup = new THREE.Group();
      this.siteGroup.name = 'site';
      this.world.add(this.siteGroup);

      this.nightGroup = new THREE.Group();
      this.nightGroup.name = 'night-lights';
      this.world.add(this.nightGroup);

      this.aircraftGroup = new THREE.Group();
      this.aircraftGroup.name = 'aircraft';
      this.world.add(this.aircraftGroup);

      this.detailGroup = new THREE.Group();
      this.detailGroup.name = 'details';
      this.world.add(this.detailGroup);

      this.flightGroup = new THREE.Group();
      this.flightGroup.name = 'flight-show';
      this.flightGroup.visible = false;
      this.scene.add(this.flightGroup);

      this.flightMarkerGroup = new THREE.Group();
      this.flightMarkerGroup.name = 'flight-marker';
      this.flightMarkerGroup.visible = true;
      this.scene.add(this.flightMarkerGroup);

      this.blueprintGroup = new THREE.Group();
      this.blueprintGroup.name = 'blueprint';
      this.blueprintGroup.visible = false;
      this.scene.add(this.blueprintGroup);

      this.fxGroup = new THREE.Group();
      this.fxGroup.name = 'fx';
      this.world.add(this.fxGroup);

      this.pulseMats = [];
      this.flags = [];
      this.spinners = [];
      this.rotators = [];
      this.floating = [];
      this.beacons = [];
      this.tourPulse = null;

      this._initCanvasTextures();
    }

    /* ======================================================================
       Canvas textures
       ====================================================================== */
    _makeTexture(w, h, draw, repeat) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      draw(ctx, w, h);
      const tx = new THREE.CanvasTexture(canvas);
      tx.anisotropy = this.maxAniso;
      tx.encoding = THREE.sRGBEncoding;
      if (repeat) {
        tx.wrapS = THREE.RepeatWrapping;
        tx.wrapT = THREE.RepeatWrapping;
        tx.repeat.set(repeat[0], repeat[1]);
      }
      return tx;
    }

    _initCanvasTextures() {
      this.tex = {};

      this.tex.glow = this._makeTexture(128, 128, (c, w) => {
        const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.16, 'rgba(255,255,255,.86)');
        g.addColorStop(0.44, 'rgba(255,255,255,.22)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, w);
      });

      this.tex.aura = this._makeTexture(256, 256, (c, w) => {
        c.clearRect(0, 0, w, w);
        const cx = w / 2;
        const g = c.createRadialGradient(cx, cx, w * 0.18, cx, cx, w * 0.49);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.54, 'rgba(255,255,255,.025)');
        g.addColorStop(0.72, 'rgba(255,255,255,.24)');
        g.addColorStop(0.78, 'rgba(255,255,255,.62)');
        g.addColorStop(0.82, 'rgba(255,255,255,.16)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, w);
        c.strokeStyle = 'rgba(255,255,255,.22)';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(cx, cx, w * 0.395, 0, TAU);
        c.stroke();
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * TAU;
          const r1 = w * 0.415;
          const r2 = i % 6 === 0 ? w * 0.455 : w * 0.437;
          c.beginPath();
          c.moveTo(cx + Math.cos(a) * r1, cx + Math.sin(a) * r1);
          c.lineTo(cx + Math.cos(a) * r2, cx + Math.sin(a) * r2);
          c.strokeStyle = i % 6 === 0 ? 'rgba(255,255,255,.65)' : 'rgba(255,255,255,.18)';
          c.stroke();
        }
      });

      this.tex.marker = this._makeTexture(128, 128, (c, w) => {
        c.clearRect(0, 0, w, w);
        const cx = w / 2;
        c.strokeStyle = 'rgba(255,255,255,.65)';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(cx, cx, 31, 0, TAU);
        c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.22)';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(cx, cx, 43, 0, TAU);
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,.96)';
        c.beginPath();
        c.arc(cx, cx, 5.5, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,.85)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(cx, 14);
        c.lineTo(cx, 24);
        c.moveTo(cx, 104);
        c.lineTo(cx, 114);
        c.moveTo(14, cx);
        c.lineTo(24, cx);
        c.moveTo(104, cx);
        c.lineTo(114, cx);
        c.stroke();
      });

      this.tex.beam = this._makeTexture(128, 512, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        const g = c.createLinearGradient(0, h, 0, 0);
        g.addColorStop(0, 'rgba(255,255,255,.96)');
        g.addColorStop(0.16, 'rgba(255,255,255,.6)');
        g.addColorStop(0.56, 'rgba(255,255,255,.12)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        const gx = c.createLinearGradient(0, 0, w, 0);
        gx.addColorStop(0, 'rgba(255,255,255,0)');
        gx.addColorStop(0.32, 'rgba(255,255,255,.28)');
        gx.addColorStop(0.5, 'rgba(255,255,255,.88)');
        gx.addColorStop(0.68, 'rgba(255,255,255,.28)');
        gx.addColorStop(1, 'rgba(255,255,255,0)');
        c.globalCompositeOperation = 'destination-in';
        c.fillStyle = gx;
        c.fillRect(0, 0, w, h);
      });

      this.tex.ground = this._makeTexture(1024, 768, (c, w, h) => {
        c.fillStyle = '#192b31';
        c.fillRect(0, 0, w, h);
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, 'rgba(57,94,101,.2)');
        g.addColorStop(0.5, 'rgba(11,27,33,.12)');
        g.addColorStop(1, 'rgba(42,73,77,.22)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);

        const r = rand(1288);
        for (let i = 0; i < 1500; i++) {
          const x = r() * w;
          const y = r() * h;
          const a = r() * 0.045;
          c.fillStyle = r() > 0.5 ? `rgba(197,231,228,${a})` : `rgba(0,10,14,${a * 1.8})`;
          c.fillRect(x, y, r() * 2 + 0.5, r() * 2 + 0.5);
        }

        c.strokeStyle = 'rgba(130,190,196,.075)';
        c.lineWidth = 1;
        for (let x = 0; x <= w; x += 32) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, h);
          c.stroke();
        }
        for (let y = 0; y <= h; y += 32) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(w, y);
          c.stroke();
        }
        c.strokeStyle = 'rgba(142,204,208,.13)';
        for (let x = 0; x <= w; x += 128) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, h);
          c.stroke();
        }
        for (let y = 0; y <= h; y += 96) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(w, y);
          c.stroke();
        }

        c.strokeStyle = 'rgba(225,197,139,.1)';
        c.setLineDash([20, 18]);
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(w / 2 - 28, h);
        c.lineTo(w / 2 - 28, h * 0.2);
        c.stroke();
        c.beginPath();
        c.moveTo(w / 2 + 28, h);
        c.lineTo(w / 2 + 28, h * 0.2);
        c.stroke();
      });

      this.tex.siteGrid = this._makeTexture(1024, 768, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.lineWidth = 1;
        for (let x = 0; x <= w; x += 20) {
          const major = x % 80 === 0;
          c.strokeStyle = major ? 'rgba(102,228,239,.25)' : 'rgba(102,228,239,.09)';
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, h);
          c.stroke();
        }
        for (let y = 0; y <= h; y += 20) {
          const major = y % 80 === 0;
          c.strokeStyle = major ? 'rgba(102,228,239,.25)' : 'rgba(102,228,239,.09)';
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(w, y);
          c.stroke();
        }
        const rr = rand(451);
        for (let i = 0; i < 120; i++) {
          c.fillStyle = `rgba(151,241,247,${rr() * 0.18})`;
          c.fillRect(Math.floor(rr() * 50) * 20, Math.floor(rr() * 38) * 20, 2, 2);
        }
      });

      this.tex.runway = this._makeTexture(2048, 256, (c, w, h) => {
        c.fillStyle = '#262e31';
        c.fillRect(0, 0, w, h);
        const r = rand(727);
        for (let i = 0; i < 900; i++) {
          c.fillStyle = `rgba(180,201,205,${r() * 0.045})`;
          c.fillRect(r() * w, r() * h, r() * 9 + 1, r() * 2 + 0.5);
        }
        c.fillStyle = 'rgba(222,235,232,.7)';
        for (let x = 76; x < w - 76; x += 128) {
          c.fillRect(x, h / 2 - 2, 66, 4);
        }
        c.strokeStyle = 'rgba(238,242,232,.82)';
        c.lineWidth = 5;
        c.strokeRect(36, 12, w - 72, h - 24);
        c.fillStyle = 'rgba(236,239,228,.85)';
        c.font = '700 100px "Consolas", monospace';
        c.textAlign = 'center';
        c.save();
        c.translate(160, h / 2);
        c.rotate(Math.PI / 2);
        c.fillText('04', 0, 35);
        c.restore();
        c.save();
        c.translate(w - 160, h / 2);
        c.rotate(-Math.PI / 2);
        c.fillText('22', 0, 35);
        c.restore();
        c.globalAlpha = 0.5;
        c.fillStyle = '#e7c17a';
        c.fillRect(36, h - 38, w * 0.18, 2);
        c.fillRect(w - 36 - w * 0.18, 22, w * 0.18, 2);
      });

      this.tex.windows = this._makeTexture(256, 512, (c, w, h) => {
        c.fillStyle = '#06141a';
        c.fillRect(0, 0, w, h);
        const r = rand(9087);
        for (let y = 12; y < h - 10; y += 17) {
          for (let x = 10; x < w - 10; x += 19) {
            if (r() > 0.4) {
              c.fillStyle = r() > 0.67 ? 'rgba(255,218,157,.82)' : 'rgba(140,215,226,.42)';
              c.fillRect(x, y, 7, 4.5);
            }
          }
        }
        c.fillStyle = 'rgba(255,208,138,.22)';
        for (let y = 8; y < h; y += 60) {
          c.fillRect(0, y, w, 1);
        }
      }, [1, 1]);

      this.tex.blueprintGrid = this._makeTexture(512, 512, (c, w, h) => {
        c.fillStyle = '#071820';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(97,190,201,.12)';
        c.lineWidth = 1;
        for (let i = 0; i <= 8; i++) {
          const p = (i / 8) * w;
          c.beginPath(); c.moveTo(p, 0); c.lineTo(p, h); c.stroke();
          c.beginPath(); c.moveTo(0, p); c.lineTo(w, p); c.stroke();
        }
        c.strokeStyle = 'rgba(97,190,201,.22)';
        for (let i = 0; i <= 2; i++) {
          const p = (i / 2) * w;
          c.beginPath(); c.moveTo(p, 0); c.lineTo(p, h); c.stroke();
          c.beginPath(); c.moveTo(0, p); c.lineTo(w, p); c.stroke();
        }
        const r = rand(24);
        for (let i = 0; i < 80; i++) {
          c.fillStyle = `rgba(148,222,228,${r() * 0.1})`;
          c.fillRect(r() * w, r() * h, 1, 1);
        }
      }, [6, 6]);

      this.tex.helipad = this._makeTexture(512, 512, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.strokeStyle = 'rgba(130,255,202,.7)';
        c.lineWidth = 11;
        c.beginPath();
        c.arc(w / 2, h / 2, w * 0.38, 0, TAU);
        c.stroke();
        c.fillStyle = 'rgba(205,255,232,.82)';
        c.font = '700 210px "Bahnschrift", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('H', w / 2, h / 2 + 8);
      });

      this.tex.nightWindows = this._makeTexture(512, 128, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        for (let row = 0; row < 2; row++) {
          for (let i = 0; i < 18; i++) {
            const warm = (i * 7 + row * 11) % 5 !== 0;
            const a = 0.45 + ((i * 13 + row * 7) % 6) * 0.08;
            c.fillStyle = warm
              ? `rgba(255, 208, 150, ${a})`
              : `rgba(170, 224, 255, ${a * 0.8})`;
            c.fillRect(10 + i * 28, 18 + row * 54, 18, 30);
          }
        }
      });

      this.tex.drone = this.tex.glow;
    }

    _signTexture(code, title, en, accent, wide) {
      return this._makeTexture(wide ? 1536 : 1024, wide ? 384 : 320, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = 'rgba(3,13,18,.88)';
        c.beginPath();
        const r = 14;
        c.roundRect(3, 3, w - 6, h - 6, r);
        c.fill();
        c.strokeStyle = accent;
        c.globalAlpha = 0.58;
        c.lineWidth = 2;
        c.stroke();
        c.globalAlpha = 1;

        c.fillStyle = accent;
        c.fillRect(26, h * 0.22, 5, h * 0.56);
        c.font = `600 ${wide ? 132 : 118}px "Bahnschrift", "Arial Narrow", sans-serif`;
        c.fillStyle = accent;
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        c.fillText(code, 50, h * 0.47);

        const tx = wide ? 300 : 240;
        c.font = `500 ${wide ? 98 : 82}px "Microsoft YaHei", "PingFang SC", sans-serif`;
        c.fillStyle = 'rgba(237,250,250,.94)';
        c.fillText(title, tx, h * 0.4);
        c.font = `400 ${wide ? 37 : 30}px "Cascadia Code", "Consolas", monospace`;
        c.fillStyle = 'rgba(175,214,218,.58)';
        c.fillText(en, tx, h * 0.71);
        c.strokeStyle = 'rgba(180,230,235,.18)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(tx, h * 0.57);
        c.lineTo(w - 28, h * 0.57);
        c.stroke();
      });
    }

    _gateSignTexture() {
      return this._makeTexture(1536, 360, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = 'rgba(3,12,16,.9)';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(111,247,227,.5)';
        c.lineWidth = 3;
        c.strokeRect(7, 7, w - 14, h - 14);
        c.strokeStyle = 'rgba(111,247,227,.15)';
        c.strokeRect(21, 21, w - 42, h - 42);
        c.textAlign = 'center';
        c.fillStyle = 'rgba(235,255,251,.96)';
        c.font = '600 118px "Microsoft YaHei", "PingFang SC", sans-serif';
        c.fillText('珠 海 航 展', w / 2, h * 0.49);
        c.fillStyle = 'rgba(111,247,227,.7)';
        c.font = '400 34px "Cascadia Code", "Consolas", monospace';
        c.fillText('CHINA  AIRSHOW  ·  ZHUHAI', w / 2, h * 0.72);
        c.fillStyle = 'rgba(244,202,122,.7)';
        c.fillRect(w / 2 - 58, h * 0.57, 116, 2);
      });
    }

    _labelTexture(text) {
      return this._makeTexture(512, 160, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = 'rgba(4,15,20,.88)';
        c.beginPath();
        c.roundRect(3, 3, w - 6, h - 6, 8);
        c.fill();
        c.strokeStyle = 'rgba(140,220,228,.3)';
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = 'rgba(228,246,247,.82)';
        c.font = '500 45px "Microsoft YaHei", "PingFang SC", sans-serif';
        c.textAlign = 'center';
        c.fillText(text, w / 2, h / 2 + 15);
        c.fillStyle = 'rgba(120,220,235,.8)';
        c.fillRect(w / 2 - 34, 22, 68, 2);
      });
    }

    /* ======================================================================
       Sky / ocean / distant world
       ====================================================================== */
    _buildSkyAndSea() {
      const skyUniforms = {
        uTop: { value: new THREE.Color(0x061724) },
        uHorizon: { value: new THREE.Color(0x9f5d4f) },
        uBottom: { value: new THREE.Color(0x071117) },
        uSun: { value: new THREE.Color(0xffc68c) },
        uSunDir: { value: new THREE.Vector3(-0.61, 0.3, 0.57).normalize() },
        uTime: { value: 0 }
      };
      const skyMat = new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vDir = normalize(world.xyz);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position.z = gl_Position.w;
          }
        `,
        fragmentShader: `
          uniform vec3 uTop, uHorizon, uBottom, uSun, uSunDir;
          uniform float uTime;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.52));
            col = mix(col, uBottom, smoothstep(0.015, -0.22, h));
            float sd = max(dot(d, normalize(uSunDir)), 0.0);
            col += uSun * pow(sd, 280.0) * 1.8;
            col += uSun * pow(sd, 9.0) * 0.16;
            float haze = pow(1.0 - clamp(abs(h), 0.0, 1.0), 8.0);
            col += uHorizon * haze * 0.28;
            float band = smoothstep(0.02, 0.18, h) * (1.0 - smoothstep(0.26, 0.56, h));
            float cloud = sin(d.x * 9.0 + sin(d.z * 5.0) * 2.2) *
                          sin(d.z * 13.0 - sin(d.x * 3.0) * 1.7);
            col += uHorizon * band * smoothstep(0.35, 0.95, cloud) * 0.055;
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 28), skyMat);
      this.sky.frustumCulled = false;
      this.sky.renderOrder = -20;
      this.skyGroup.add(this.sky);
      this.skyUniforms = skyUniforms;

      const starGeo = new THREE.BufferGeometry();
      const starPos = [];
      const r = rand(7834);
      for (let i = 0; i < 480; i++) {
        const theta = r() * TAU;
        const y = 0.15 + r() * 0.85;
        const rad = Math.sqrt(1 - y * y);
        starPos.push(Math.cos(theta) * rad * 790, y * 790, Math.sin(theta) * rad * 790);
      }
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
      this.stars = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({
          color: 0xc9edf5,
          size: 1.2,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          fog: false,
          blending: THREE.AdditiveBlending
        })
      );
      this.skyGroup.add(this.stars);

      const glowTex = this.tex.glow;
      this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffba83,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
        fog: false
      }));
      this.sunSprite.material.depthTest = true;
      this.sunSprite.material.opacity = 0.55;
      this.sunSprite.position.set(-430, 238, 402);
      this.sunSprite.scale.set(160, 160, 1);
      this.skyGroup.add(this.sunSprite);

      const oceanUniforms = {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(0x03141b) },
        uShallow: { value: new THREE.Color(0x0b3947) },
        uSun: { value: new THREE.Color(0xffc48b) },
        uSunDir: { value: skyUniforms.uSunDir.value.clone() }
      };
      const oceanMat = new THREE.ShaderMaterial({
        uniforms: oceanUniforms,
        fog: false,
        vertexShader: `
          varying vec3 vWorld;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uDeep, uShallow, uSun, uSunDir;
          varying vec3 vWorld;
          void main() {
            vec2 p = vWorld.xz;
            float w1 = sin(p.x * 0.073 + uTime * 0.48);
            float w2 = sin(p.y * 0.111 - uTime * 0.35 + 1.4);
            float w3 = sin((p.x + p.y) * 0.039 + uTime * 0.17);
            float h = w1 * 0.5 + w2 * 0.3 + w3 * 0.2;
            vec3 n = normalize(vec3(
              -cos(p.x * 0.073 + uTime * 0.48) * 0.12,
              1.0,
              -cos(p.y * 0.111 - uTime * 0.35 + 1.4) * 0.1
            ));
            vec3 viewDir = normalize(cameraPosition - vWorld);
            float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 2.4);
            vec3 col = mix(uDeep, uShallow, fres * 0.82 + (h * 0.5 + 0.5) * 0.1);
            vec3 sunDir = normalize(uSunDir);
            vec3 reflected = reflect(-sunDir, n);
            float spec = pow(max(dot(viewDir, reflected), 0.0), 90.0);
            col += uSun * spec * 0.72;
            float shimmer = smoothstep(0.9, 1.0, sin(p.x * 0.19 + uTime * 0.85) * sin(p.y * 0.154 - uTime * 0.6));
            col += vec3(0.23, 0.58, 0.64) * shimmer * 0.035;
            float dist = length(cameraPosition - vWorld);
            float haze = 1.0 - exp(-dist * 0.00115);
            col = mix(col, vec3(0.035, 0.085, 0.105), haze * 0.8);
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
      this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(2200, 2200, 1, 1), oceanMat);
      this.ocean.rotation.x = -Math.PI / 2;
      this.ocean.position.y = -1.2;
      this.sceneryGroup.add(this.ocean);
      this.oceanUniforms = oceanUniforms;

      this._buildDistantScenery();
    }

    _buildDistantScenery() {
      const r = rand(2771);
      const hillMat = new THREE.MeshStandardMaterial({
        color: 0x0b2024,
        roughness: 0.96,
        metalness: 0.02,
        flatShading: true
      });
      const hillMatBack = new THREE.MeshStandardMaterial({
        color: 0x0a1a1e,
        roughness: 1,
        flatShading: true
      });
      const hillGroup = new THREE.Group();
      for (let i = 0; i < 28; i++) {
        const a = -Math.PI * 0.08 - (i / 27) * Math.PI * 0.86;
        const radius = 430 + r() * 110;
        const h = 20 + r() * 54;
        const base = 30 + r() * 55;
        const geo = new THREE.ConeGeometry(base, h, 5 + Math.floor(r() * 3), 1);
        const mesh = new THREE.Mesh(geo, i % 3 === 0 ? hillMatBack : hillMat);
        mesh.position.set(Math.cos(a) * radius, -2, Math.sin(a) * radius);
        mesh.rotation.y = r() * TAU;
        mesh.scale.x = 1.5 + r() * 1.4;
        hillGroup.add(mesh);
      }
      for (let i = 0; i < 9; i++) {
        const side = i < 5 ? 1 : -1;
        const a = side * (0.15 + r() * 0.48) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        const radius = 360 + r() * 130;
        const h = 16 + r() * 35;
        const base = 28 + r() * 36;
        const mesh = new THREE.Mesh(new THREE.ConeGeometry(base, h, 5, 1), hillMat);
        mesh.position.set(Math.cos(a) * radius, -2, Math.sin(a) * radius);
        mesh.scale.x = 1.4 + r() * 1.5;
        hillGroup.add(mesh);
      }
      this.sceneryGroup.add(hillGroup);

      const cityGroup = new THREE.Group();
      const cityMat = new THREE.MeshStandardMaterial({
        color: 0x0d2027,
        roughness: 0.7,
        metalness: 0.4
      });
      const winMat = new THREE.MeshBasicMaterial({
        map: this.tex.windows,
        color: 0xffd39b,
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
        fog: true
      });
      const cityLightPositions = [];
      const cityLightColors = [];
      const addTower = (x, z, w, d, h, win) => {
        const mat = win ? [winMat, cityMat, cityMat, cityMat, winMat, winMat] : cityMat;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        tower.position.set(x, h / 2 - 0.5, z);
        cityGroup.add(tower);
        for (let k = 0; k < 11; k++) {
          const yy = 4 + r() * (h - 5);
          const xx = x + (r() - 0.5) * w;
          const zz = z + d / 2 + 0.35;
          cityLightPositions.push(xx, yy, zz);
          const c = new THREE.Color(r() > 0.35 ? 0xffce92 : 0x8de1ea);
          cityLightColors.push(c.r, c.g, c.b);
        }
        if (h > 58) {
          const crown = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.6, 0.4, d * 0.6),
            new THREE.MeshBasicMaterial({ color: 0xffdca0, transparent: true, opacity: 0.75, toneMapped: false })
          );
          crown.position.set(x, h + 0.4, z);
          cityGroup.add(crown);
        }
        if (r() > 0.52) {
          const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 3 + r() * 5, d * 0.4), cityMat);
          roof.position.set(x, h + 1, z);
          cityGroup.add(roof);
        }
      };
      for (let i = 0; i < 24; i++) {
        const x = 105 + r() * 170;
        const z = -235 - r() * 130;
        const w = 6 + r() * 9;
        const d = 6 + r() * 9;
        const h = 18 + r() * 70;
        addTower(x, z, w, d, h, true);
      }
      for (let i = 0; i < 14; i++) {
        const x = -280 - r() * 150;
        const z = -185 - r() * 150;
        addTower(x, z, 5 + r() * 8, 5 + r() * 8, 12 + r() * 45, true);
      }
      const cityLightGeo = new THREE.BufferGeometry();
      cityLightGeo.setAttribute('position', new THREE.Float32BufferAttribute(cityLightPositions, 3));
      cityLightGeo.setAttribute('color', new THREE.Float32BufferAttribute(cityLightColors, 3));
      cityGroup.add(new THREE.Points(cityLightGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        vertexColors: true,
        size: 1.4,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      })));
      const cityGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.tex.glow,
        color: 0xffa56a,
        transparent: true,
        opacity: 0.075,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false
      }));
      cityGlow.position.set(180, 45, -260);
      cityGlow.scale.set(360, 165, 1);
      cityGroup.add(cityGlow);
      this.sceneryGroup.add(cityGroup);

      // distant bridge silhouette
      const bridgeGroup = new THREE.Group();
      const deckMat = new THREE.MeshBasicMaterial({ color: 0x1e353a, toneMapped: false });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(520, 1.2, 4), deckMat);
      deck.position.set(-35, 8, -272);
      bridgeGroup.add(deck);
      const lightMat = new THREE.MeshBasicMaterial({ color: 0xf3d6a1, transparent: true, opacity: 0.8, toneMapped: false });
      const pointGeo = new THREE.SphereGeometry(0.75, 5, 4);
      for (let i = 0; i < 34; i++) {
        const light = new THREE.Mesh(pointGeo, lightMat);
        light.position.set(-275 + i * 15, 9.2, -270);
        bridgeGroup.add(light);
      }
      [-120, -30, 60].forEach((x) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(3, 48, 3), deckMat);
        pylon.position.set(x, 29, -272);
        bridgeGroup.add(pylon);
        const cableMat = new THREE.LineBasicMaterial({ color: 0x274950, transparent: true, opacity: 0.7 });
        for (let c = -1; c <= 1; c += 2) {
          const pts = [];
          for (let i = 0; i <= 18; i++) {
            const t = i / 18;
            pts.push(new THREE.Vector3(x + c * t * 54, 52 - Math.pow(t, 0.8) * 43, -272));
          }
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat);
          bridgeGroup.add(line);
        }
      });
      this.sceneryGroup.add(bridgeGroup);

      const beaconPositions = [];
      for (let i = 0; i < 22; i++) {
        const a = r() * TAU;
        const radius = 320 + r() * 180;
        beaconPositions.push(Math.cos(a) * radius, 1.5 + r() * 2, Math.sin(a) * radius);
      }
      const beaconGeo = new THREE.BufferGeometry();
      beaconGeo.setAttribute('position', new THREE.Float32BufferAttribute(beaconPositions, 3));
      const coastLights = new THREE.Points(beaconGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        color: 0xffc98a,
        size: 2.1,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      }));
      this.coastLights = coastLights;
      this.sceneryGroup.add(coastLights);

      this.particles3D = this._buildParticles();
      this.sceneryGroup.add(this.particles3D);
    }

    _buildParticles() {
      const r = rand(557);
      const count = this.isMobile ? 160 : 300;
      const pos = [];
      for (let i = 0; i < count; i++) {
        pos.push((r() - 0.5) * 300, 2 + r() * 55, (r() - 0.5) * 220);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        map: this.tex.glow,
        color: 0x9fe9f2,
        size: 0.7,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        toneMapped: false
      });
      const points = new THREE.Points(geo, mat);
      points.userData.basePositions = pos.slice();
      return points;
    }

    /* ======================================================================
       Site / runway / landscaping
       ====================================================================== */
    _roundedRectShape(w, d, r) {
      const s = new THREE.Shape();
      const x = -w / 2;
      const y = -d / 2;
      s.moveTo(x + r, y);
      s.lineTo(x + w - r, y);
      s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + d - r);
      s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
      s.lineTo(x + r, y + d);
      s.quadraticCurveTo(x, y + d, x, y + d - r);
      s.lineTo(x, y + r);
      s.quadraticCurveTo(x, y, x + r, y);
      return s;
    }

    _flatShapeGeometry(shape, curveSegments, width, depth) {
      const geo = new THREE.ShapeGeometry(shape, curveSegments || 24);
      geo.rotateX(-Math.PI / 2);
      if (width && depth) {
        const pos = geo.attributes.position;
        const uv = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          uv[i * 2] = (pos.getX(i) + width / 2) / width;
          uv[i * 2 + 1] = (pos.getZ(i) + depth / 2) / depth;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      }
      return geo;
    }

    _makePlanTexture() {
      const W = 2048;
      const H = Math.round(W * PLAN_D / PLAN_W);
      const cv = document.createElement('canvas');
      cv.width = W;
      cv.height = H;
      const c = cv.getContext('2d');
      const X = (x) => (x / PLAN_W + 0.5) * W;
      const Y = (z) => (z / PLAN_D + 0.5) * H;
      const S = W / PLAN_W;
      const rgba = (hex, a) => {
        const h = hex.replace('#', '');
        const v = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
        return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
      };
      const rr = (x, y, w, h, r) => {
        const rad = Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
        c.beginPath();
        c.moveTo(x + rad, y);
        c.arcTo(x + w, y, x + w, y + h, rad);
        c.arcTo(x + w, y + h, x, y + h, rad);
        c.arcTo(x, y + h, x, y, rad);
        c.arcTo(x, y, x + w, y, rad);
        c.closePath();
      };
      const label = (text, x, z, size, color, align) => {
        c.fillStyle = color;
        c.font = `500 ${size}px "Cascadia Code", "Microsoft YaHei", sans-serif`;
        c.textAlign = align || 'center';
        c.fillText(text, X(x), Y(z));
      };

      const bg = c.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1c23');
      bg.addColorStop(0.52, '#08171d');
      bg.addColorStop(1, '#040e13');
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);

      // faint survey grid
      c.save();
      for (let gx = 0; gx <= W; gx += 24) {
        c.strokeStyle = gx % 120 === 0 ? 'rgba(92,190,199,.13)' : 'rgba(92,190,199,.05)';
        c.lineWidth = 1;
        c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H); c.stroke();
      }
      for (let gy = 0; gy <= H; gy += 24) {
        c.strokeStyle = gy % 120 === 0 ? 'rgba(92,190,199,.13)' : 'rgba(92,190,199,.05)';
        c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke();
      }
      c.restore();

      // outer site boundary
      c.save();
      c.strokeStyle = 'rgba(202,86,88,.72)';
      c.lineWidth = 2.2;
      c.setLineDash([11, 9]);
      c.strokeRect(X(-136), Y(-58), X(136) - X(-136), Y(58) - Y(-58));
      c.strokeStyle = 'rgba(99,206,214,.24)';
      c.lineWidth = 1;
      c.setLineDash([]);
      c.strokeRect(X(-139), Y(-60), X(139) - X(-139), Y(60) - Y(-60));
      c.restore();

      // airport road
      c.fillStyle = 'rgba(36,72,80,.72)';
      c.fillRect(X(-137), Y(-54.8), X(137) - X(-137), S * 9.5);
      c.strokeStyle = 'rgba(133,211,216,.46)';
      c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(X(-137), Y(-54.8)); c.lineTo(X(137), Y(-54.8)); c.stroke();
      c.beginPath(); c.moveTo(X(-137), Y(-45.3)); c.lineTo(X(137), Y(-45.3)); c.stroke();
      c.setLineDash([8, 10]);
      c.strokeStyle = 'rgba(161,225,229,.28)';
      c.beginPath(); c.moveTo(X(-137), Y(-50)); c.lineTo(X(137), Y(-50)); c.stroke();
      c.setLineDash([]);
      label('AIRPORT ROAD / 机场路', -86, -57.8, 17, 'rgba(200,236,238,.7)', 'left');

      // parking lots
      const parking = (x, z, w, d, count) => {
        c.fillStyle = 'rgba(30,64,73,.55)';
        c.strokeStyle = 'rgba(101,185,195,.34)';
        c.lineWidth = 1;
        rr(X(x - w / 2), Y(z - d / 2), S * w, S * d, 2);
        c.fill(); c.stroke();
        c.strokeStyle = 'rgba(101,185,195,.2)';
        for (let i = 1; i < count; i++) {
          const xx = X(x - w / 2 + (w / count) * i);
          c.beginPath(); c.moveTo(xx, Y(z - d / 2)); c.lineTo(xx, Y(z + d / 2)); c.stroke();
        }
      };
      parking(-123, -35, 20, 8, 6);
      parking(-123, -25, 20, 8, 6);
      parking(-110, 47, 18, 7, 5);
      parking(7, 49, 22, 8, 6);
      parking(58, 47, 15, 7, 4);

      // main forecourt / internal roads
      c.strokeStyle = 'rgba(85,172,181,.46)';
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(X(-110), Y(3)); c.lineTo(X(54), Y(3)); c.stroke();
      c.strokeStyle = 'rgba(85,172,181,.28)';
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(X(-14), Y(-18)); c.lineTo(X(-14), Y(3)); c.stroke();
      c.beginPath(); c.moveTo(X(35), Y(-18)); c.lineTo(X(35), Y(3)); c.stroke();
      c.beginPath(); c.moveTo(X(-105), Y(-35)); c.lineTo(X(-105), Y(3)); c.stroke();
      c.beginPath(); c.moveTo(X(54), Y(-35)); c.lineTo(X(54), Y(3)); c.stroke();

      // static display zones
      const zone = (x1, z1, x2, z2, title, en, accent) => {
        const ax = X(x1), ay = Y(z1), bx = X(x2), by = Y(z2);
        c.save();
        c.fillStyle = rgba(accent || '#56cbd4', 0.09);
        c.strokeStyle = rgba(accent || '#56cbd4', 0.45);
        c.lineWidth = 1.5;
        c.setLineDash([7, 7]);
        rr(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay), 4);
        c.fill(); c.stroke();
        c.restore();
        c.fillStyle = 'rgba(199,235,237,.7)';
        c.font = '600 15px "Microsoft YaHei", sans-serif';
        c.textAlign = 'left';
        c.fillText(title, Math.min(ax, bx) + 12, Math.min(ay, by) + 20);
        c.fillStyle = 'rgba(124,194,201,.5)';
        c.font = '10px "Cascadia Code", monospace';
        c.fillText(en, Math.min(ax, bx) + 12, Math.min(ay, by) + 34);
      };
      zone(-134, -15, -103, 24, '商业示范飞行区', 'COMMERCIAL DEMO FLIGHT', '#58dce5');
      zone(-96, 1, -71, 24, '航空工业静展区', 'AVIC FEATURE DISPLAY', '#7de8ca');
      zone(-67, 1, -23, 27, '空军静展区', 'PLAAF DEMO FLIGHT', '#6bb9ff');
      zone(-122, 28, 18, 47, '军方飞行展区', 'AERO-BATIC TEAM', '#75d7e0');
      zone(22, 0, 47, 20, '航天静展区', 'AEROSPACE FEATURE DISPLAY', '#f4c979');
      zone(28, 22, 54, 43, '商用及公务机', 'COMMERCIAL & BUSINESS JETS', '#b59aff');
      zone(86, -8, 133, 44, '地面装备演示区', 'GROUND EQUIPMENT DEMONSTRATION', '#ff9d71');
      zone(53, -14, 65, 40, '通航展区', 'GENERAL AVIATION', '#70e3b4');

      // A/B/C dining, press center, lawn
      const block = (x, z, w, d, fill, stroke, title) => {
        c.fillStyle = fill; c.strokeStyle = stroke; c.lineWidth = 1.2;
        rr(X(x - w / 2), Y(z - d / 2), S * w, S * d, 3); c.fill(); c.stroke();
        if (title) label(title, x, z + 0.5, 11, 'rgba(220,235,220,.55)');
      };
      block(-2, -30, 21, 9, 'rgba(120,86,38,.22)', 'rgba(217,177,99,.36)', 'C 餐厅');
      block(37, -9, 23, 28, 'rgba(113,83,35,.2)', 'rgba(217,177,99,.3)', 'B 餐厅');
      block(30, -22, 13, 7, 'rgba(94,52,73,.22)', 'rgba(227,143,182,.3)', '新闻中心');
      block(49, -20, 11, 8, 'rgba(52,78,88,.3)', 'rgba(138,194,204,.28)', 'A 餐厅');

      // halls from actual data
      const halls = this.data.points.filter((p) => p.category === 'pavilion');
      halls.forEach((p, i) => {
        const x = X(p.position[0] - p.hall.w / 2);
        const y = Y(p.position[2] - p.hall.d / 2);
        const w = Math.max(3, S * p.hall.w);
        const h = Math.max(3, S * p.hall.d);
        c.save();
        c.shadowColor = rgba(p.accent, 0.5);
        c.shadowBlur = 10;
        c.fillStyle = rgba(p.accent, 0.055);
        c.strokeStyle = rgba(p.accent, 0.74);
        c.lineWidth = 1.6;
        rr(x, y, w, h, 3);
        c.fill(); c.stroke();
        c.restore();
      });

      // entrances
      const entrances = [
        [1, -112, -37, 'P2'], [2, -45, -40, ''], [3, 12, -40, ''],
        [4, 67, -22, 'P1'], [5, 79, 50, '']
      ];
      entrances.forEach(([n, x, z, p]) => {
        c.save();
        c.fillStyle = 'rgba(49,121,112,.7)';
        c.strokeStyle = 'rgba(140,241,220,.78)';
        c.lineWidth = 1.5;
        rr(X(x) - 15, Y(z) - 11, 30, 22, 3);
        c.fill(); c.stroke();
        c.fillStyle = 'rgba(232,255,248,.95)';
        c.font = '600 15px "Cascadia Code", monospace';
        c.textAlign = 'center';
        c.fillText(String(n), X(x), Y(z) + 5);
        c.restore();
        if (p) label(p, x - 4, z - 2.2, 10, 'rgba(160,232,220,.62)');
      });
      label('1号入口', -112, -32.8, 10, 'rgba(180,230,225,.58)');
      label('2号入口', -45, -35.8, 10, 'rgba(180,230,225,.58)');
      label('3号入口', 12, -35.8, 10, 'rgba(180,230,225,.58)');
      label('4号入口', 67, -17.8, 10, 'rgba(180,230,225,.58)');
      label('5号入口', 79, 55, 10, 'rgba(180,230,225,.58)');

      // north arrow
      c.save();
      c.translate(X(124), Y(-51));
      c.strokeStyle = 'rgba(153,232,236,.62)';
      c.lineWidth = 1.2;
      c.beginPath(); c.arc(0, 0, 19, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(170,240,244,.8)';
      c.beginPath(); c.moveTo(0, -25); c.lineTo(6, -8); c.lineTo(-6, -8); c.closePath(); c.fill();
      c.font = '11px "Cascadia Code", monospace';
      c.textAlign = 'center';
      c.fillText('N', 0, -31);
      c.restore();

      // scale + title
      const scaleW = (100 / METERS_PER_UNIT) * S;
      c.strokeStyle = 'rgba(180,235,237,.7)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(X(-132), Y(56)); c.lineTo(X(-132) + scaleW, Y(56));
      c.moveTo(X(-132), Y(55.2)); c.lineTo(X(-132), Y(56.8));
      c.moveTo(X(-132) + scaleW, Y(55.2)); c.lineTo(X(-132) + scaleW, Y(56.8));
      c.stroke();
      label('100 M', -132 + 10.5, 58, 11, 'rgba(180,235,237,.7)', 'left');
      c.fillStyle = 'rgba(143,210,215,.5)';
      c.font = '500 12px "Cascadia Code", monospace';
      c.textAlign = 'right';
      c.fillText('ZHUHAI AIRSHOW 2026  /  SITE PLAN', X(132), Y(58));

      const tex = new THREE.CanvasTexture(cv);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = Math.min(this.maxAniso || 8, 8);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      return tex;
    }

    _buildPlanBoard() {
      const W = PLAN_W;
      const D = PLAN_D;
      const baseShape = this._roundedRectShape(W + 8, D + 8, 3.2);
      const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
        depth: 2.8,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.5,
        bevelThickness: 0.5,
        curveSegments: 8
      });
      baseGeo.rotateX(-Math.PI / 2);
      const base = new THREE.Mesh(
        baseGeo,
        new THREE.MeshStandardMaterial({ color: 0x0c1b1f, roughness: 0.62, metalness: 0.48 })
      );
      base.position.y = -3.3;
      base.receiveShadow = true;
      base.name = 'official-site-board';
      this.siteGroup.add(base);

      const under = new THREE.Mesh(
        new THREE.PlaneGeometry(W + 5.2, D + 5.2),
        new THREE.MeshBasicMaterial({ color: 0x1d3439, toneMapped: false })
      );
      under.rotation.x = -Math.PI / 2;
      under.position.y = 0.02;
      this.siteGroup.add(under);

      if (this.planTex) {
        this.planMapMat = new THREE.MeshBasicMaterial({
          map: this.planTex,
          color: new THREE.Color(0xffffff),
          toneMapped: false
        });
        const map = new THREE.Mesh(new THREE.PlaneGeometry(W, D), this.planMapMat);
        map.rotation.x = -Math.PI / 2;
        map.position.y = 0.035;
        map.name = 'official-site-map';
        this.siteGroup.add(map);
      } else {
        const fallback = new THREE.Mesh(
          new THREE.PlaneGeometry(W, D),
          new THREE.MeshBasicMaterial({ color: 0x31514f, toneMapped: false })
        );
        fallback.rotation.x = -Math.PI / 2;
        fallback.position.y = 0.035;
        this.siteGroup.add(fallback);
      }

      const frameMat = new THREE.LineBasicMaterial({ color: 0x5bdbe4, transparent: true, opacity: 0.48, toneMapped: false });
      const fw = W / 2 + 2.4;
      const fd = D / 2 + 2.4;
      const frame = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-fw, 0.12, -fd), new THREE.Vector3(fw, 0.12, -fd),
          new THREE.Vector3(fw, 0.12, fd), new THREE.Vector3(-fw, 0.12, fd)
        ]),
        frameMat
      );
      this.siteGroup.add(frame);

      const cornerMat = new THREE.LineBasicMaterial({ color: 0x9af7ff, transparent: true, opacity: 0.7, toneMapped: false });
      const cornerPts = [];
      const cLen = 9;
      [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx, sz]) => {
        const x = sx * fw;
        const z = sz * fd;
        cornerPts.push(new THREE.Vector3(x, 0.14, z), new THREE.Vector3(x - sx * cLen, 0.14, z));
        cornerPts.push(new THREE.Vector3(x, 0.14, z), new THREE.Vector3(x, 0.14, z - sz * cLen));
      });
      this.siteGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cornerPts), cornerMat));

      this.planHallsGroup = new THREE.Group();
      this.planHallsGroup.name = 'official-halls';
      this.siteGroup.add(this.planHallsGroup);
    }

    _buildSite() {
      const W = 220;
      const D = 164;
      const shoreShape = this._roundedRectShape(W + 7, D + 7, 26);
      const shoreGeo = new THREE.ExtrudeGeometry(shoreShape, {
        depth: 3.4,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 1,
        bevelThickness: 1.1,
        curveSegments: 20
      });
      shoreGeo.rotateX(-Math.PI / 2);
      const shore = new THREE.Mesh(
        shoreGeo,
        new THREE.MeshStandardMaterial({ color: 0x08171b, roughness: 0.92, metalness: 0.06 })
      );
      shore.position.y = -5.1;
      shore.receiveShadow = true;
      this.siteGroup.add(shore);

      const islandShape = this._roundedRectShape(W, D, 24);
      const islandGeo = new THREE.ExtrudeGeometry(islandShape, {
        depth: 5,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 1.2,
        bevelThickness: 1.3,
        curveSegments: 22
      });
      islandGeo.rotateX(-Math.PI / 2);
      const islandSideMaterial = new THREE.MeshStandardMaterial({
        color: 0x122126,
        roughness: 0.82,
        metalness: 0.22
      });
      const islandTopMaterial = new THREE.MeshStandardMaterial({
        color: 0x152529,
        roughness: 0.92,
        metalness: 0.05
      });
      const island = new THREE.Mesh(islandGeo, [islandTopMaterial, islandSideMaterial]);
      island.position.y = -6.3;
      island.receiveShadow = true;
      island.castShadow = false;
      this.siteGroup.add(island);

      const groundGeo = this._flatShapeGeometry(islandShape, 28, W, D);
      const groundMat = new THREE.MeshStandardMaterial({
        map: this.tex.ground,
        color: 0x4a5c5e,
        roughness: 0.92,
        metalness: 0.06
      });
      this.ground = new THREE.Mesh(groundGeo, groundMat);
      this.ground.position.y = 0.015;
      this.ground.receiveShadow = true;
      this.siteGroup.add(this.ground);

      const gridGeo = groundGeo.clone();
      const groundGrid = new THREE.Mesh(
        gridGeo,
        new THREE.MeshBasicMaterial({
          map: this.tex.siteGrid,
          transparent: true,
          opacity: 0.32,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      groundGrid.position.y = 0.034;
      this.groundGrid = groundGrid;
      this.siteGroup.add(groundGrid);

      const mapTint = new THREE.Mesh(
        groundGeo.clone(),
        new THREE.MeshBasicMaterial({
          color: 0x35585f,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      mapTint.position.y = 0.026;
      mapTint.visible = false;
      this.mapTint = mapTint;
      this.siteGroup.add(mapTint);

      // perimeter luminous edge
      const shapePoints = islandShape.getPoints(160);
      const curvePoints = shapePoints.map((p) => new THREE.Vector3(p.x, 0.18, -p.y));
      const perimeterCurve = new THREE.CatmullRomCurve3(curvePoints, true);
      const perimeter = new THREE.Mesh(
        new THREE.TubeGeometry(perimeterCurve, 260, 0.23, 3, true),
        new THREE.MeshBasicMaterial({
          color: 0x74f3ff,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      this.siteGroup.add(perimeter);

      const edgeLights = [];
      for (let i = 0; i < 90; i++) {
        const p = perimeterCurve.getPointAt(i / 90);
        edgeLights.push(p.x, 0.42, p.z);
      }
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeLights, 3));
      this.siteGroup.add(new THREE.Points(edgeGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        color: 0x8af6ff,
        size: 2.4,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      })));

      // main pedestrian spine
      const promenade = new THREE.Mesh(
        new THREE.PlaneGeometry(19, 160),
        new THREE.MeshStandardMaterial({ color: 0x344345, roughness: 0.82, metalness: 0.12 })
      );
      promenade.rotation.x = -Math.PI / 2;
      promenade.position.set(0, 0.075, -4);
      promenade.receiveShadow = true;
      this.siteGroup.add(promenade);

      const promenadeInset = new THREE.Mesh(
        new THREE.PlaneGeometry(13.4, 160),
        new THREE.MeshStandardMaterial({ color: 0x273638, roughness: 0.78, metalness: 0.16 })
      );
      promenadeInset.rotation.x = -Math.PI / 2;
      promenadeInset.position.set(0, 0.085, -4);
      promenadeInset.receiveShadow = true;
      this.siteGroup.add(promenadeInset);

      [-6.2, 6.2].forEach((x) => {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.035, 154),
          new THREE.MeshBasicMaterial({ color: 0x7fe8ee, transparent: true, opacity: 0.46, blending: THREE.AdditiveBlending, toneMapped: false })
        );
        strip.position.set(x, 0.12, -4);
        this.siteGroup.add(strip);
      });

      const centerLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.04, 154),
        new THREE.MeshBasicMaterial({ color: 0xe6c285, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, toneMapped: false })
      );
      centerLine.position.set(0, 0.12, -4);
      this.siteGroup.add(centerLine);

      // cross walks
      [-33, -6, 21, 48].forEach((z) => {
        const walk = new THREE.Mesh(
          new THREE.PlaneGeometry(82, 5.2),
          new THREE.MeshStandardMaterial({ color: 0x2b3a3c, roughness: 0.88, metalness: 0.08 })
        );
        walk.rotation.x = -Math.PI / 2;
        walk.position.set(0, 0.068, z - 17);
        walk.receiveShadow = true;
        this.siteGroup.add(walk);
      });

      // hall pads
      HALL_ROWS.forEach((z) => {
        [-44, 44].forEach((x) => {
          const pad = new THREE.Mesh(
            new THREE.PlaneGeometry(47, 32),
            new THREE.MeshStandardMaterial({ color: 0x1e2d30, roughness: 0.9, metalness: 0.08 })
          );
          pad.rotation.x = -Math.PI / 2;
          pad.position.set(x, 0.058, z);
          pad.receiveShadow = true;
          this.siteGroup.add(pad);
          this._addPadCorners(x, z, 45, 30, 0x78dce5, 0.26);
        });
      });

      // entrance forecourt
      const forecourt = new THREE.Mesh(
        new THREE.PlaneGeometry(158, 29),
        new THREE.MeshStandardMaterial({ color: 0x2b3a3c, roughness: 0.84, metalness: 0.12 })
      );
      forecourt.rotation.x = -Math.PI / 2;
      forecourt.position.set(0, 0.07, 71.5);
      forecourt.receiveShadow = true;
      this.siteGroup.add(forecourt);
      const entranceRing = new THREE.Mesh(
        new THREE.RingGeometry(18, 18.25, 72),
        new THREE.MeshBasicMaterial({ color: 0x6df1e4, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      entranceRing.rotation.x = -Math.PI / 2;
      entranceRing.position.set(0, 0.13, 70);
      this.siteGroup.add(entranceRing);

      // outdoor static apron
      const apron = new THREE.Mesh(
        new THREE.PlaneGeometry(207, 30),
        new THREE.MeshStandardMaterial({ color: 0x1f2e31, roughness: 0.91, metalness: 0.09 })
      );
      apron.rotation.x = -Math.PI / 2;
      apron.position.set(0, 0.062, -64);
      apron.receiveShadow = true;
      this.siteGroup.add(apron);
      const apronLineMat = new THREE.MeshBasicMaterial({ color: 0xdfc27b, transparent: true, opacity: 0.3, toneMapped: false });
      for (let x = -88; x <= 88; x += 44) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(20, 0.015, 0.1), apronLineMat);
        line.position.set(x, 0.1, -73.5);
        this.siteGroup.add(line);
      }
      const apronEdge = new THREE.Mesh(new THREE.BoxGeometry(207, 0.02, 0.16), new THREE.MeshBasicMaterial({ color: 0xdfc27b, transparent: true, opacity: 0.42, toneMapped: false }));
      apronEdge.position.set(0, 0.09, -78.4);
      this.siteGroup.add(apronEdge);

      const apronLightPositions = [];
      const apronLightColors = [];
      const addApronLight = (x, z, hex) => {
        apronLightPositions.push(x, 0.45, z);
        const col = new THREE.Color(hex);
        apronLightColors.push(col.r, col.g, col.b);
      };
      for (let x = -96; x <= 96; x += 9.6) {
        addApronLight(x, -78.4, 0x64b8ff);
        addApronLight(x, -49.6, 0x64b8ff);
      }
      for (let x = -88; x <= 88; x += 16) addApronLight(x, -64, 0xffd08a);
      const apronGeo = new THREE.BufferGeometry();
      apronGeo.setAttribute('position', new THREE.Float32BufferAttribute(apronLightPositions, 3));
      apronGeo.setAttribute('color', new THREE.Float32BufferAttribute(apronLightColors, 3));
      const apronLights = new THREE.Points(apronGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        vertexColors: true,
        size: 2.4,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      }));
      apronLights.name = 'apron-night-lights';
      this.nightGroup.add(apronLights);

      // Blue perimeter edge lights around the display island.
      const perimeterPositions = [];
      const perimeterColors = [];
      const addPerimeter = (x, z, hex) => {
        perimeterPositions.push(x, 0.42, z);
        const col = new THREE.Color(hex);
        perimeterColors.push(col.r, col.g, col.b);
      };
      for (let x = -106; x <= 106; x += 8.5) {
        addPerimeter(x, -68, 0x5fb8ff);
        addPerimeter(x, 68, 0x5fb8ff);
      }
      for (let z = -59.5; z <= 59.5; z += 8.5) {
        addPerimeter(-106, z, 0x5fb8ff);
        addPerimeter(106, z, 0x5fb8ff);
      }
      const perimeterGeo = new THREE.BufferGeometry();
      perimeterGeo.setAttribute('position', new THREE.Float32BufferAttribute(perimeterPositions, 3));
      perimeterGeo.setAttribute('color', new THREE.Float32BufferAttribute(perimeterColors, 3));
      const perimeterLights = new THREE.Points(perimeterGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        vertexColors: true,
        size: 1.8,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      }));
      perimeterLights.name = 'perimeter-night-lights';
      this.nightGroup.add(perimeterLights);

      // grass pockets between halls
      const grassMat = new THREE.MeshStandardMaterial({ color: 0x0e241c, roughness: 1, metalness: 0 });
      for (let i = 0; i < 3; i++) {
        const z = (HALL_ROWS[i] + HALL_ROWS[i + 1]) / 2;
        [-1, 1].forEach((side) => {
          const lawn = new THREE.Mesh(new THREE.PlaneGeometry(46, 5.4), grassMat);
          lawn.rotation.x = -Math.PI / 2;
          lawn.position.set(side * 44, 0.052, z);
          lawn.receiveShadow = true;
          this.siteGroup.add(lawn);
        });
      }

      // west/east side plazas for the small aircraft
      [
        [-88, -20, 28, 24],
        [89, -21, 28, 24],
        [88, 38, 25, 24]
      ].forEach((p) => {
        const pad = new THREE.Mesh(
          new THREE.PlaneGeometry(p[2], p[3]),
          new THREE.MeshStandardMaterial({ color: 0x223236, roughness: 0.91, metalness: 0.08 })
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(p[0], 0.064, p[1]);
        pad.receiveShadow = true;
        this.siteGroup.add(pad);
        this._addPadCorners(p[0], p[1], p[2] - 2, p[3] - 2, 0xd9c188, 0.18);
      });

      this._buildCentralRing();
      this._buildLampPosts();
      this._buildCrowd();
      this._buildFlags();
      this._buildServiceVehicles();
    }

    _addPadCorners(x, z, w, d, color, opacity) {
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, toneMapped: false });
      const pts = [
        new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(-w / 2 + 5, 0, -d / 2),
        new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(-w / 2, 0, -d / 2 + 5),
        new THREE.Vector3(w / 2, 0, -d / 2), new THREE.Vector3(w / 2 - 5, 0, -d / 2),
        new THREE.Vector3(w / 2, 0, -d / 2), new THREE.Vector3(w / 2, 0, -d / 2 + 5),
        new THREE.Vector3(-w / 2, 0, d / 2), new THREE.Vector3(-w / 2 + 5, 0, d / 2),
        new THREE.Vector3(-w / 2, 0, d / 2), new THREE.Vector3(-w / 2, 0, d / 2 - 5),
        new THREE.Vector3(w / 2, 0, d / 2), new THREE.Vector3(w / 2 - 5, 0, d / 2),
        new THREE.Vector3(w / 2, 0, d / 2), new THREE.Vector3(w / 2, 0, d / 2 - 5)
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.LineSegments(geo, mat);
      line.position.set(x, 0.13, z);
      this.siteGroup.add(line);
    }

    _buildCentralRing() {
      const group = new THREE.Group();
      group.position.set(0, 0.1, 7);
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(12.4, 64),
        new THREE.MeshStandardMaterial({
          color: 0x0c3039,
          emissive: 0x0b5260,
          emissiveIntensity: 0.4,
          roughness: 0.16,
          metalness: 0.5
        })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.02;
      group.add(pool);
      const poolRim = new THREE.Mesh(
        new THREE.TorusGeometry(12.4, 0.14, 6, 80),
        new THREE.MeshBasicMaterial({ color: 0xf1c983, transparent: true, opacity: 0.55, toneMapped: false })
      );
      poolRim.rotation.x = Math.PI / 2;
      poolRim.position.y = 0.12;
      group.add(poolRim);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(2.4, 3.2, 1.2, 20),
        new THREE.MeshStandardMaterial({ color: 0x2a393c, roughness: 0.55, metalness: 0.55 })
      );
      base.position.y = 0.7;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf2c97c,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(7.8, 0.18, 6, 96), ringMat);
      ringA.position.y = 9.1;
      ringA.rotation.x = 0.12;
      group.add(ringA);
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.11, 5, 80), new THREE.MeshBasicMaterial({
        color: 0x6ff4e4,
        transparent: true,
        opacity: 0.76,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      }));
      ringB.position.y = 9.1;
      ringB.rotation.y = 1.2;
      ringB.rotation.x = 0.35;
      group.add(ringB);
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.8, 1),
        new THREE.MeshBasicMaterial({ color: 0xffe2a7, toneMapped: false })
      );
      core.position.y = 9.1;
      group.add(core);

      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.tex.glow,
        color: 0xf7ca83,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      }));
      glow.position.y = 9;
      glow.scale.set(20, 20, 1);
      group.add(glow);

      const beam = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.tex.beam,
        color: 0xf4c97e,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false
      }));
      beam.position.y = 21;
      beam.scale.set(12, 34, 1);
      group.add(beam);

      const rayMat = new THREE.MeshBasicMaterial({
        color: 0x8ff4e7,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const ray = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 3.8), rayMat);
        ray.position.set(Math.cos(a) * 9.2, 0.17, Math.sin(a) * 9.2);
        ray.rotation.y = -a;
        group.add(ray);
      }

      const sparks = [];
      const rr = rand(552);
      for (let i = 0; i < 48; i++) {
        const a = rr() * TAU;
        const rad = 3 + rr() * 6;
        sparks.push(Math.cos(a) * rad, 1.6 + rr() * 10, Math.sin(a) * rad);
      }
      const sparkGeo = new THREE.BufferGeometry();
      sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(sparks, 3));
      const spark = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        color: 0xffe1a3,
        size: 0.8,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      }));
      group.add(spark);
      group.userData.ringA = ringA;
      group.userData.ringB = ringB;
      group.userData.core = core;
      group.userData.glow = glow;
      group.userData.spark = spark;
      group.userData.beam = beam;
      this.centralRing = group;
      this.siteGroup.add(group);
    }

    _buildLampPosts() {
      const lampPositions = [];
      for (let z = 64; z >= -58; z -= 11.5) {
        lampPositions.push([-10.6, z], [10.6, z]);
      }
      const postGeo = new THREE.CylinderGeometry(0.05, 0.09, 2.4, 5);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x263438, roughness: 0.48, metalness: 0.68 });
      const posts = new THREE.InstancedMesh(postGeo, postMat, lampPositions.length);
      const dummy = new THREE.Object3D();
      lampPositions.forEach((p, i) => {
        dummy.position.set(p[0], 1.2, p[1]);
        dummy.updateMatrix();
        posts.setMatrixAt(i, dummy.matrix);
      });
      posts.castShadow = true;
      this.siteGroup.add(posts);

      const glows = [];
      lampPositions.forEach((p) => {
        glows.push(p[0], 2.45, p[1]);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(glows, 3));
      const points = new THREE.Points(geo, new THREE.PointsMaterial({
        map: this.tex.glow,
        color: 0xffe0ae,
        size: 2.2,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      }));
      this.lampGlowPoints = points;
      this.siteGroup.add(points);
    }

    _buildCrowd() {
      const rr = rand(3189);
      const positions = [];
      for (let i = 0; i < 104; i++) {
        let x;
        let z;
        if (i < 64) {
          x = (rr() - 0.5) * 15;
          z = 66 - rr() * 128;
        } else if (i < 88) {
          x = (rr() - 0.5) * 150;
          z = 66 + rr() * 8;
        } else {
          const side = rr() > 0.5 ? 1 : -1;
          x = side * (68 + rr() * 25);
          z = (rr() - 0.5) * 120;
        }
        if (Math.hypot(x, z - 7) < 13) continue;
        positions.push([x, z]);
      }
      const count = positions.length;
      const bodyGeo = new THREE.CylinderGeometry(0.16, 0.23, 1.1, 5);
      const headGeo = new THREE.SphereGeometry(0.18, 5, 4);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
      const headMat = new THREE.MeshStandardMaterial({ color: 0xe6d6c2, roughness: 0.9 });
      const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
      const heads = new THREE.InstancedMesh(headGeo, headMat, count);
      const dummy = new THREE.Object3D();
      const colors = [0x68dfe5, 0xe8d6ae, 0xf1a98e, 0xcfd6d2, 0x8ba8cf, 0xd7a8b3];
      positions.forEach((p, i) => {
        const s = (0.88 + (i % 5) * 0.055) * 0.34;
        dummy.position.set(p[0], 0.58 * s, p[1]);
        dummy.rotation.y = (i * 1.37) % TAU;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        dummy.position.y = 1.23 * s;
        dummy.updateMatrix();
        heads.setMatrixAt(i, dummy.matrix);
        if (bodies.setColorAt) bodies.setColorAt(i, new THREE.Color(colors[i % colors.length]));
      });
      if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
      bodies.castShadow = true;
      bodies.receiveShadow = false;
      heads.castShadow = false;
      this.siteGroup.add(bodies);
      this.siteGroup.add(heads);
    }

    _buildFlags() {
      const rr = rand(696);
      const colors = [0xb83b35, 0x2ea7b7, 0xd8b15a, 0xc95476, 0x4b9278, 0x8197c4];
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x4a5859, roughness: 0.35, metalness: 0.7 });
      const xPositions = [-58, -48, -39, 39, 48, 58];
      xPositions.forEach((x, idx) => {
        const g = new THREE.Group();
        g.position.set(x, 0.1, 76);
        const h = (8.6 + rr() * 1.1) * 0.46;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 6), poleMat);
        pole.position.y = h / 2;
        pole.castShadow = true;
        g.add(pole);
        const w = 1.42;
        const geo = new THREE.PlaneGeometry(w, 0.94, 12, 5);
        geo.translate(w / 2, 0, 0);
        const mat = new THREE.MeshStandardMaterial({
          color: colors[idx % colors.length],
          roughness: 0.82,
          metalness: 0.02,
          side: THREE.DoubleSide,
          emissive: colors[idx % colors.length],
          emissiveIntensity: 0.07
        });
        const cloth = new THREE.Mesh(geo, mat);
        cloth.position.set(0.04, h - 0.62, 0);
        cloth.castShadow = true;
        g.add(cloth);
        g.userData.cloth = cloth;
        g.userData.base = geo.attributes.position.array.slice();
        g.userData.phase = rr() * TAU;
        this.flags.push(g);
        this.siteGroup.add(g);
      });
    }

    _buildServiceVehicles() {
      const rr = rand(811);
      const vehicleMat = new THREE.MeshStandardMaterial({ color: 0xd8e2df, roughness: 0.55, metalness: 0.3 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x10272d, roughness: 0.15, metalness: 0.8 });
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090d0f, roughness: 0.95 });
      const positions = [[-31, -54, 0.4], [62, -51, -0.1], [-67, -47, Math.PI * 0.9]];
      positions.forEach((p) => {
        const g = new THREE.Group();
        g.position.set(p[0], 0.2, p[1]);
        g.rotation.y = p[2];
        g.scale.setScalar(0.36);
        const body = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.1, 1.9), vehicleMat);
        body.position.y = 0.85;
        body.castShadow = true;
        g.add(body);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.85, 1.82), glassMat);
        cab.position.set(-0.6, 1.78, 0);
        g.add(cab);
        const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.26, 8);
        [[-1.35, 0.85], [1.35, 0.85], [-1.35, -0.85], [1.35, -0.85]].forEach((w) => {
          const wheel = new THREE.Mesh(wheelGeo, wheelMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(w[0], 0.35, w[1]);
          g.add(wheel);
        });
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 6, 4),
          new THREE.MeshBasicMaterial({ color: 0xffc66d, toneMapped: false })
        );
        lamp.position.set(0.8, 2.24, 0);
        g.add(lamp);
        g.rotation.y += rr() * 0.2;
        this.siteGroup.add(g);
      });
    }

    _buildRunway() {
      this.runwayGroup = new THREE.Group();
      this.runwayGroup.name = 'runway';
      this.siteGroup.add(this.runwayGroup);
      const add = (child) => this.runwayGroup.add(child);
      const runwayShape = this._roundedRectShape(840, 12, 5.5);
      const baseGeo = new THREE.ExtrudeGeometry(runwayShape, {
        depth: 2.1,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.5,
        bevelThickness: 0.5,
        curveSegments: 12
      });
      baseGeo.rotateX(-Math.PI / 2);
      const base = new THREE.Mesh(baseGeo, new THREE.MeshStandardMaterial({ color: 0x0b171a, roughness: 0.94, metalness: 0.06 }));
      base.position.set(0, -3.1, -105);
      base.receiveShadow = true;
      add(base);

      const stripGeo = this._flatShapeGeometry(runwayShape, 20, 840, 12);
      const strip = new THREE.Mesh(
        stripGeo,
        new THREE.MeshStandardMaterial({ color: 0x101b1e, roughness: 0.94, metalness: 0.05 })
      );
      strip.position.set(0, 0.02, -105);
      strip.receiveShadow = true;
      add(strip);

      const surface = new THREE.Mesh(
        new THREE.PlaneGeometry(822, RUNWAY_WIDTH_U),
        new THREE.MeshStandardMaterial({
          map: this.tex.runway,
          color: 0xd9e4e0,
          roughness: 0.88,
          metalness: 0.06
        })
      );
      surface.rotation.x = -Math.PI / 2;
      surface.position.set(0, 0.055, -105);
      surface.receiveShadow = true;
      add(surface);

      const edgeMat = new THREE.MeshBasicMaterial({ color: 0xcfeeea, transparent: true, opacity: 0.58, toneMapped: false });
      [-4.7, 4.7].forEach((z) => {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(824, 0.05, 0.12), edgeMat);
        edge.position.set(0, 0.12, -105 + z);
        add(edge);
      });

      this._buildRunwayMarkings();

      const lightPositions = [];
      for (let x = -414; x <= 414; x += 10) {
        const warm = x < -330 || x > 330;
        lightPositions.push([x, 0.55, -100.1, warm]);
        lightPositions.push([x, 0.55, -109.9, warm]);
      }
      const positions = [];
      const colors = [];
      lightPositions.forEach((p) => {
        positions.push(p[0], p[1], p[2]);
        const c = new THREE.Color(p[3] ? 0xffb271 : 0x9af1ff);
        colors.push(c.r, c.g, c.b);
      });
      const lightGeo = new THREE.BufferGeometry();
      lightGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      lightGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const runwayEdge = new THREE.Points(lightGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        vertexColors: true,
        size: 1.6,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      }));
      add(runwayEdge);
      this.runwayEdgeLights = runwayEdge;

      // Night runway / taxiway lighting: blue edges, white centreline, warm approach.
      const nightPositions = [];
      const nightColors = [];
      const addNight = (x, y, z, hex) => {
        nightPositions.push(x, y, z);
        const col = new THREE.Color(hex);
        nightColors.push(col.r, col.g, col.b);
      };
      for (let x = -390; x <= 390; x += 24) addNight(x, 0.55, -105, 0xeaf6ff);
      for (let x = -336; x <= 336; x += 24) {
        addNight(x, 0.48, -92, 0x5ab7ff);
        addNight(x, 0.48, -118, 0x5ab7ff);
      }
      [-418, -408, -398, 398, 408, 418].forEach((x) => {
        addNight(x, 0.55, -100, 0xffb467);
        addNight(x, 0.55, -110, 0xffb467);
      });
      const nightGeo = new THREE.BufferGeometry();
      nightGeo.setAttribute('position', new THREE.Float32BufferAttribute(nightPositions, 3));
      nightGeo.setAttribute('color', new THREE.Float32BufferAttribute(nightColors, 3));
      const runwayNight = new THREE.Points(nightGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        vertexColors: true,
        size: 2.0,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      }));
      add(runwayNight);
      this.runwayNightLights = runwayNight;

      const taxi = new THREE.Mesh(
        new THREE.BoxGeometry(16, 1.1, 18),
        new THREE.MeshStandardMaterial({ color: 0x1a282b, roughness: 0.9, metalness: 0.1 })
      );
      taxi.position.set(18, -0.52, -92);
      taxi.receiveShadow = true;
      add(taxi);
      const taxiTop = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 18),
        new THREE.MeshStandardMaterial({ color: 0x344143, roughness: 0.9, metalness: 0.1 })
      );
      taxiTop.rotation.x = -Math.PI / 2;
      taxiTop.position.set(18, 0.055, -92);
      add(taxiTop);
      const taxiLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.02, 18),
        new THREE.MeshBasicMaterial({ color: 0xe6c878, transparent: true, opacity: 0.6, toneMapped: false })
      );
      taxiLine.position.set(18, 0.08, -92);
      add(taxiLine);

      this._buildControlTower(this.runwayGroup);
      this._addRunwayText(this.runwayGroup);
    }

    _buildRunwayMarkings() {
      const positions = [];
      const indices = [];
      const y = 0.13;
      const quads = [];
      const addQuad = (cx, cz, w, d) => {
        quads.push([cx, cz, w, d]);
      };
      for (let x = -405; x <= 405; x += 12) {
        addQuad(x, -105, 5.2, 0.22);
      }
      [-1, 1].forEach((side) => {
        const edgeX = side * 411;
        for (let i = 0; i < 8; i++) {
          addQuad(edgeX, -108.7 + i * 1.06, 4.4, 0.5);
        }
        addQuad(side * 300, -108.8, 5.6, 0.45);
        addQuad(side * 300, -101.2, 5.6, 0.45);
      });
      quads.forEach((q) => {
        const [cx, cz, w, d] = q;
        const x0 = cx - w / 2;
        const x1 = cx + w / 2;
        const z0 = cz - d / 2;
        const z1 = cz + d / 2;
        const start = positions.length / 3;
        positions.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
        indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const markings = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: 0xd9e7e3,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        toneMapped: false
      }));
      markings.position.z = 0;
      this.runwayGroup.add(markings);

      // centerline glow, readable from overview
      const center = new THREE.Mesh(
        new THREE.PlaneGeometry(812, 0.16),
        new THREE.MeshBasicMaterial({
          color: 0x8deef1,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      center.rotation.x = -Math.PI / 2;
      center.position.set(0, 0.15, -105);
      this.runwayGroup.add(center);
    }

    _buildControlTower(parent) {
      const g = new THREE.Group();
      g.position.set(-108, 0, -115);
      g.scale.setScalar(0.42);
      const towerMat = new THREE.MeshStandardMaterial({ color: 0xc3d0ce, roughness: 0.58, metalness: 0.2 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x0c3038,
        roughness: 0.12,
        metalness: 0.75,
        emissive: 0x1d7180,
        emissiveIntensity: 0.35
      });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.1, 26, 16), towerMat);
      shaft.position.y = 13;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      g.add(shaft);
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 3.4, 1.2, 20), towerMat);
      deck.position.y = 25.7;
      g.add(deck);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 2.4, 20), glassMat);
      cab.position.y = 27.4;
      g.add(cab);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.2, 0.55, 20), towerMat);
      roof.position.y = 28.9;
      g.add(roof);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 5), towerMat);
      antenna.position.y = 32;
      g.add(antenna);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xff574d, toneMapped: false })
      );
      beacon.position.y = 35.1;
      g.add(beacon);
      const radarGroup = new THREE.Group();
      radarGroup.position.y = 30;
      const dish = new THREE.Mesh(
        new THREE.SphereGeometry(1.5, 12, 8, 0, TAU, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xd7e1dc, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.4 })
      );
      dish.rotation.x = Math.PI * 0.75;
      dish.rotation.z = 0.2;
      radarGroup.add(dish);
      g.add(radarGroup);
      g.userData.radar = radarGroup;
      g.userData.beacon = beacon;
      this.controlTower = g;
      (parent || this.siteGroup).add(g);

      const hangarMat = new THREE.MeshStandardMaterial({ color: 0x263b3e, roughness: 0.82, metalness: 0.24 });
      [-64, -36].forEach((x, i) => {
        const h = new THREE.Group();
        h.position.set(x, 0, -117);
        const body = new THREE.Mesh(new THREE.BoxGeometry(20, 5, 9), hangarMat);
        body.position.y = 2.5;
        h.add(body);
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 20, 16, 1, false, 0, Math.PI), hangarMat);
        roof.rotation.z = Math.PI / 2;
        roof.position.y = 5;
        h.add(roof);
        (parent || this.siteGroup).add(h);
      });
    }

    _addRunwayText(parent) {
      const tx = this._makeTexture(512, 256, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = 'rgba(121,164,170,.38)';
        c.font = '400 30px "Cascadia Code", monospace';
        c.textAlign = 'center';
        c.fillText('ZUH  /  RWY 04-22', w / 2, 55);
        c.fillStyle = 'rgba(234,197,128,.45)';
        c.font = '500 20px "Microsoft YaHei", sans-serif';
        c.fillText('珠海金湾 · 航展飞行区', w / 2, 95);
        c.strokeStyle = 'rgba(128,205,213,.3)';
        c.beginPath();
        c.moveTo(w * 0.2, 120);
        c.lineTo(w * 0.8, 120);
        c.stroke();
        c.fillStyle = 'rgba(128,205,213,.22)';
        c.font = '300 16px "Cascadia Code", monospace';
        c.fillText('MAIN RUNWAY / 4,000 M', w / 2, 150);
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(20, 10), new THREE.MeshBasicMaterial({
        map: tx,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false
      }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(71, 0.04, -97.6);
      (parent || this.siteGroup).add(mesh);
    }

    _buildLandscaping() {
      const rr = rand(4390);
      const positions = [];
      const blocked = (x, z) => {
        if (Math.abs(x) < 24) return true;
        if (Math.abs(Math.abs(x) - 44) < 24 && HALL_ROWS.some((row) => Math.abs(z - row) < 20)) return true;
        if (z < -46 && Math.abs(x) < 108) return true;
        if (z > 57 && Math.abs(x) < 80) return true;
        if (Math.hypot(x, z - 7) < 16) return true;
        if (Math.hypot(x + 88, z + 20) < 15) return true;
        if (Math.hypot(x - 89, z + 21) < 15) return true;
        if (Math.hypot(x - 88, z - 38) < 15) return true;
        if (Math.hypot(x, z - 76) < 26) return true;
        if (Math.abs(z + 105) < 24) return true;
        return false;
      };
      for (let i = 0; i < 220; i++) {
        const x = (rr() - 0.5) * 204;
        const z = (rr() - 0.5) * 144;
        if (Math.abs(x) > 104 || Math.abs(z) > 73) continue;
        if (blocked(x, z)) continue;
        positions.push([x, z]);
      }
      positions.push([-77, 76], [77, 76], [-96, 30], [96, 18], [-96, -5], [96, 55], [-26, 61], [26, 61]);
      const count = positions.length;
      const trunkGeo = new THREE.CylinderGeometry(0.13, 0.22, 1.25, 5);
      const crownGeo = new THREE.IcosahedronGeometry(1.32, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b3630, roughness: 0.98 });
      const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.01 });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, count);
      const dummy = new THREE.Object3D();
      const greens = [0x20433b, 0x285346, 0x2f5d48, 0x35664d, 0x2b5247];
      positions.forEach((p, i) => {
        const scale = (0.8 + rr() * 0.75) * 0.76;
        dummy.position.set(p[0], 0.68 * scale, p[1]);
        dummy.scale.set(scale, scale, scale);
        dummy.rotation.y = rr() * TAU;
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.y = 1.9 * scale;
        dummy.scale.set(scale * (0.8 + rr() * 0.5), scale * (1 + rr() * 0.55), scale * (0.8 + rr() * 0.5));
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);
        if (crowns.setColorAt) crowns.setColorAt(i, new THREE.Color(greens[i % greens.length]));
      });
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      trunks.castShadow = true;
      trunks.receiveShadow = true;
      crowns.castShadow = true;
      crowns.receiveShadow = true;
      this.siteGroup.add(trunks);
      this.siteGroup.add(crowns);

      // small glow marker strips at path junctions
      const dotMat = new THREE.MeshBasicMaterial({ color: 0x70ebf0, transparent: true, opacity: 0.45, toneMapped: false });
      [-70, -48, 38, 60].forEach((z) => {
        [-10.2, 10.2].forEach((x) => {
          const dot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), dotMat);
          dot.rotation.x = -Math.PI / 2;
          dot.position.set(x, 0.14, z);
          this.siteGroup.add(dot);
        });
      });
    }

    /* ======================================================================
       Pavilions
       ====================================================================== */
    _buildHalls() {
      const halls = this.data.points.filter((p) => p.category === 'pavilion');
      halls.forEach((p, index) => {
        const cfg = p.hall;
        const root = new THREE.Group();
        root.position.set(p.position[0], p.position[1], p.position[2]);
        (this.planHallsGroup || this.siteGroup).add(root);
        const visual = new THREE.Group();
        root.add(visual);
        const accent = p.accent;
        const glowMats = [];
        const accentBasic = (opacity, blending) => {
          const mat = new THREE.MeshBasicMaterial({
            color: accent,
            transparent: true,
            opacity,
            depthWrite: false,
            blending: blending || THREE.NormalBlending,
            toneMapped: false
          });
          glowMats.push({ mat, base: opacity, range: 0.35, prop: 'opacity' });
          return mat;
        };
        const bodyTone = [0x14272d, 0x192a2e, 0x13242a, 0x1b2b2d, 0x162629, 0x14262c, 0x172d2e, 0x192629][index % 8];
        const bodyMat = new THREE.MeshStandardMaterial({
          color: bodyTone,
          roughness: 0.68,
          metalness: 0.34,
          emissive: new THREE.Color(accent),
          emissiveIntensity: 0.018
        });
        glowMats.push({ mat: bodyMat, base: 0.018, range: 0.66, prop: 'emissiveIntensity' });
        const concreteMat = new THREE.MeshStandardMaterial({ color: 0x253438, roughness: 0.9, metalness: 0.12 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x071316, roughness: 0.38, metalness: 0.66 });
        const roofPalette = [0x486064, 0x796644, 0x3b5052, 0x2e4b58, 0x4c4b3e, 0x34464b, 0x3d5955, 0x513d46];
        const roofMat = new THREE.MeshStandardMaterial({
          color: roofPalette[index % roofPalette.length],
          roughness: 0.42,
          metalness: 0.58,
          emissive: new THREE.Color(accent),
          emissiveIntensity: 0.025
        });
        glowMats.push({ mat: roofMat, base: 0.025, range: 0.34, prop: 'emissiveIntensity' });
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0x071c24,
          emissive: new THREE.Color(accent),
          emissiveIntensity: 0.48,
          roughness: 0.1,
          metalness: 0.86,
          transparent: true,
          opacity: 0.92
        });
        glassMat.userData.nightGlass = true;
        this.hallGlassMats.push({ mat: glassMat, baseEmissive: glassMat.emissive.clone(), baseIntensity: glassMat.emissiveIntensity });
        glowMats.push({ mat: glassMat, base: 0.48, range: 0.55, prop: 'emissiveIntensity' });

        const w = cfg.w;
        const d = cfg.d;
        const h = cfg.h;
        const baseY = 0.55;

        const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 4.5, 0.6, d + 4.5), concreteMat);
        plinth.position.y = 0.3;
        plinth.receiveShadow = true;
        plinth.castShadow = true;
        visual.add(plinth);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.3, d + 0.8), darkMat);
        lower.position.y = baseY + 0.65;
        lower.receiveShadow = true;
        lower.castShadow = true;
        visual.add(lower);

        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
        body.position.y = baseY + 0.65 + h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        visual.add(body);

        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 1.35, d + 0.45), glassMat);
        band.position.y = baseY + 2.2 + h * 0.43;
        band.castShadow = true;
        visual.add(band);

        [-0.66, 0.66].forEach((dir) => {
          const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.075, d + 0.22), accentBasic(0.58, THREE.AdditiveBlending));
          trim.position.y = baseY + 2.2 + h * 0.43 + dir * 0.72;
          visual.add(trim);
        });

        const topEdge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.1, d + 0.5), accentBasic(0.34));
        topEdge.position.y = baseY + 0.65 + h - 0.12;
        visual.add(topEdge);

        // luminous eave rim, so pavilion silhouettes read clearly from above
        const rimMat = accentBasic(0.62, THREE.AdditiveBlending);
        const rimW = w + 2.6;
        const rimD = d + 2.6;
        const rimY = baseY + 0.65 + h + 0.045;
        [
          [rimW, 0.11, 0.15, 0, rimD / 2],
          [rimW, 0.11, 0.15, 0, -rimD / 2],
          [0.15, 0.11, rimD, rimW / 2, 0],
          [0.15, 0.11, rimD, -rimW / 2, 0]
        ].forEach((r) => {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(r[0], r[1], r[2]), rimMat);
          bar.position.set(r[3], rimY, r[4]);
          visual.add(bar);
        });

        // low-level light cove around the plinth
        const coveMat = accentBasic(0.42, THREE.AdditiveBlending);
        [
          [w + 6, 0.09, 0.12, 0, (d + 6) / 2],
          [w + 6, 0.09, 0.12, 0, -(d + 6) / 2],
          [0.12, 0.09, d + 6, (w + 6) / 2, 0],
          [0.12, 0.09, d + 6, -(w + 6) / 2, 0]
        ].forEach((r) => {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(r[0], r[1], r[2]), coveMat);
          bar.position.set(r[3], 0.24, r[4]);
          visual.add(bar);
        });

        // facade fins, denser on the inward-facing side
        const inner = p.position[0] < 0 ? 1 : -1;
        for (let i = 0; i < 9; i++) {
          const fin = new THREE.Mesh(
            new THREE.BoxGeometry(0.17, h * 0.67, 0.7),
            accentBasic(0.32 + (i % 2) * 0.22)
          );
          fin.position.set(inner * (w / 2 + 0.22), baseY + 1.4 + h * 0.36, -d / 2 + 2.2 + i * ((d - 4.4) / 8));
          visual.add(fin);
        }
        for (let i = 0; i < 7; i++) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.7, h * 0.5, 0.16), accentBasic(0.2));
          fin.position.set(-w / 2 + 2.6 + i * ((w - 5.2) / 6), baseY + 2 + h * 0.26, d / 2 + 0.22);
          visual.add(fin);
        }
        // corner light pillars
        [-1, 1].forEach((sx) => {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, h + 1.6, 0.12), accentBasic(0.4, THREE.AdditiveBlending));
          pillar.position.set(sx * (w / 2 - 0.5), baseY + 1.1 + (h + 1.6) / 2, d / 2 + 0.31);
          visual.add(pillar);
        });

        // hall-specific roof
        let roofTop = baseY + 0.65 + h;
        if (cfg.roof === 'barrel') {
          roofTop = this._barrelRoof(visual, w, d, h, baseY, roofMat, accentBasic, glowMats);
        } else if (cfg.roof === 'dome') {
          roofTop = this._domeRoof(visual, w, d, h, baseY, roofMat, glassMat, accentBasic, glowMats);
        } else if (cfg.roof === 'wedge') {
          roofTop = this._wedgeRoof(visual, w, d, h, baseY, roofMat, accentBasic);
        } else if (cfg.roof === 'glass') {
          roofTop = this._glassRoof(visual, w, d, h, baseY, roofMat, glassMat, accentBasic);
        } else if (cfg.roof === 'fortress') {
          roofTop = this._fortressRoof(visual, w, d, h, baseY, roofMat, darkMat, accentBasic);
        } else if (cfg.roof === 'fins') {
          roofTop = this._finsRoof(visual, w, d, h, baseY, roofMat, glassMat, accentBasic);
        } else if (cfg.roof === 'solar') {
          roofTop = this._solarRoof(visual, w, d, h, baseY, roofMat, accentBasic, glassMat);
        } else if (cfg.roof === 'ribbon') {
          roofTop = this._ribbonRoof(visual, w, d, h, baseY, roofMat, accentBasic);
        }

        this._addRoofDetails(visual, p, cfg, index, w, d, h, baseY, roofTop, accentBasic);

        // south facade sign
        const signTex = this._signTexture(String(index + 1).padStart(2, '0'), p.name, p.en, accent, false);
        const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(16.5, 5.15), signMat);
        sign.position.set(0, baseY + Math.min(6.3, h * 0.68), d / 2 + 0.26);
        visual.add(sign);

        // inward side sign
        const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(14.2, 4.4), signMat);
        sideSign.position.set(inner * (w / 2 + 0.29), baseY + Math.min(6.1, h * 0.58), 0);
        sideSign.rotation.y = inner * Math.PI / 2;
        visual.add(sideSign);

        // night architecture: eave cove, roof-corner lamps, lit windows, ground pool
        const nightCoveMat = new THREE.MeshBasicMaterial({
          color: 0xffd39b,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          toneMapped: false
        });
        const coveY = roofTop + 0.32;
        [
          [0, coveY, d / 2 + 0.18, w * 0.94, 0.11, 0.11],
          [0, coveY, -d / 2 - 0.18, w * 0.94, 0.11, 0.11],
          [w / 2 + 0.18, coveY, 0, 0.11, 0.11, d * 0.94],
          [-w / 2 - 0.18, coveY, 0, 0.11, 0.11, d * 0.94]
        ].forEach(([x, y, z, sx, sy, sz]) => {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), nightCoveMat);
          bar.position.set(x, y, z);
          visual.add(bar);
          this.nightMeshes.push(bar);
        });

        const cornerMat = new THREE.MeshBasicMaterial({ color: 0xfff3d8, toneMapped: false });
        [-1, 1].forEach((sx) => {
          [-1, 1].forEach((sz) => {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), cornerMat);
            lamp.position.set(sx * (w / 2 - 0.35), coveY + 0.12, sz * (d / 2 - 0.35));
            visual.add(lamp);
            this.nightMeshes.push(lamp);
          });
        });

        const nightWindowMat = new THREE.MeshBasicMaterial({
          map: this.tex.nightWindows,
          color: 0xffffff,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        });
        const nightWindows = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.76, h * 0.22), nightWindowMat);
        nightWindows.position.set(0, baseY + 0.65 + h * 0.3, d / 2 + 0.62);
        visual.add(nightWindows);
        this.nightMeshes.push(nightWindows);

        const signGlow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.tex.glow,
          color: 0xffc47f,
          transparent: true,
          opacity: 0.26,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        }));
        signGlow.position.set(0, baseY + Math.min(6.3, h * 0.68), d / 2 + 0.5);
        signGlow.scale.set(18, 5.4, 1);
        visual.add(signGlow);
        this.nightMeshes.push(signGlow);

        const pool = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.tex.glow,
          color: 0xffb56f,
          transparent: true,
          opacity: 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        }));
        pool.position.set(p.position[0], 0.85, p.position[2] + d / 2 + 2.4);
        pool.scale.set(w * 1.25, 5.5, 1);
        this.nightGroup.add(pool);

        // roof greebles + beacons
        const greebleMat = new THREE.MeshStandardMaterial({ color: 0x41545a, roughness: 0.55, metalness: 0.45 });
        for (let i = 0; i < 4; i++) {
          const greeble = new THREE.Mesh(new THREE.BoxGeometry(1.4 + i * 0.4, 0.55 + (i % 2) * 0.45, 1.1 + (i % 3) * 0.3), greebleMat);
          greeble.position.set(-w * 0.27 + i * 4.1, roofTop - 0.8 + (i % 2) * 0.2, -d * 0.25 + (i % 3) * 2.4);
          greeble.castShadow = true;
          visual.add(greeble);
        }
        [-1, 1].forEach((sx) => {
          [-1, 1].forEach((sz) => {
            const b = new THREE.Mesh(
              new THREE.SphereGeometry(0.16, 6, 4),
              new THREE.MeshBasicMaterial({ color: index % 2 ? 0xffb477 : 0x8df5ff, toneMapped: false })
            );
            b.position.set(sx * (w / 2 - 0.8), baseY + 0.65 + h + 0.28, sz * (d / 2 - 0.8));
            visual.add(b);
            this.pulseMats.push({ mat: b.material, base: 0.35, speed: 0.7 + index * 0.05, phase: sx + sz });
          });
        });

        // base planting
        const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x1d4438, roughness: 1 });
        [-1, 1].forEach((sideZ) => {
          const hedge = new THREE.Mesh(new THREE.BoxGeometry(w - 3, 0.6, 1.1), hedgeMat);
          hedge.position.set(0, 0.7, sideZ * (d / 2 + 2.8));
          hedge.castShadow = true;
          visual.add(hedge);
        });

        const roofParts = [];
        visual.traverse((o) => {
          if (!o.isMesh) return;
          if (o.position.y > h * 1.02) {
            o.userData.baseY = o.position.y;
            roofParts.push(o);
          }
          if (!o.material || !o.material.isMeshStandardMaterial) return;
          if (o.position.y > h * 1.02 && !o.material.transparent) {
            o.material.color.setHex(0xd3dcd6);
            o.material.metalness = 0.14;
            o.material.roughness = 0.56;
          } else if (o.position.y > 1.8 && !o.material.transparent) {
            o.material.color.setHex(0xb6c3bd);
            o.material.metalness = 0.1;
            o.material.roughness = 0.64;
          } else {
            o.material.metalness = Math.min(o.material.metalness, 0.22);
            o.material.roughness = Math.max(o.material.roughness, 0.6);
          }
        });
        const accentSeen = new Set();
        visual.traverse((o) => {
          if (!o.isMesh || !o.material || !o.material.isMeshBasicMaterial || o.material.map) return;
          if (!o.material.transparent || accentSeen.has(o.material)) return;
          accentSeen.add(o.material);
          this.hallAccentMats.push({
            mat: o.material,
            baseColor: o.material.color.clone(),
            baseOpacity: o.material.opacity
          });
        });

        this._registerHotspot(p, root, visual, {
          glowMats,
          hit: { w: w + 7, h: Math.max(15, h + 9), d: d + 7, y: Math.max(7.5, (h + 6) / 2) },
          auraSize: Math.max(w, d) * 0.92,
          auraY: 0.33,
          auraOpacity: 0.1,
          lift: true,
          markerY: p.labelHeight,
          haloY: roofTop + 1.7,
          beam: { width: 13, height: 26, y: 23 },
          focusHeight: h * 1.55,
          scaleStrength: 0.012
        });
        const hallHotspot = this.byId.get(p.id);
        if (hallHotspot) hallHotspot.roofParts = roofParts;
      });
    }

    _addRoofDetails(parent, p, cfg, index, w, d, h, baseY, roofTop, accentBasic) {
      const accent = p.accent;
      const eave = baseY + 0.65 + h;
      const additiveLine = (color, opacity) => new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });

      if (cfg.roof === 'barrel') {
        const rise = 4.2;
        const halfD = d / 2 + 0.82;
        [-w / 3, 0, w / 3].forEach((x, i) => {
          const pts = [];
          for (let a = 0; a <= 24; a++) {
            const t = (a / 24) * Math.PI;
            pts.push(new THREE.Vector3(x, Math.sin(t) * rise + 0.06, Math.cos(t) * halfD));
          }
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), additiveLine(accent, i === 1 ? 0.52 : 0.28));
          line.position.y = eave;
          parent.add(line);
        });
      } else if (cfg.roof === 'dome') {
        const domeBase = baseY + h + 2.7;
        [0.35, 0.58, 0.78].forEach((f, i) => {
          const a = f * Math.PI / 2;
          const r = 9.55 * Math.cos(a);
          const y = domeBase + 9.55 * Math.sin(a) * 0.72;
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(r, 0.06, 4, 72),
            new THREE.MeshBasicMaterial({
              color: i === 1 ? 0x74f1e4 : accent,
              transparent: true,
              opacity: 0.32 + i * 0.06,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              toneMapped: false
            })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.y = y;
          parent.add(ring);
        });
      } else if (cfg.roof === 'wedge') {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, 0.08, 0.18), accentBasic(0.46, THREE.AdditiveBlending));
        edge.position.set(0, eave + 0.12, d / 2 + 0.9);
        parent.add(edge);
        [-1, 1].forEach((side) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, d + 2.2), accentBasic(0.25, THREE.AdditiveBlending));
          rail.position.set(side * (w / 2 + 1.1), eave + 0.1, 0);
          parent.add(rail);
        });
      } else if (cfg.roof === 'ribbon') {
        [-3.4, 3.4].forEach((z) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 0.07, 0.16), accentBasic(0.44, THREE.AdditiveBlending));
          rail.position.set(0, eave + 2.3, z);
          parent.add(rail);
        });
      } else {
        const skylight = new THREE.Mesh(
          new THREE.PlaneGeometry(w * 0.46, d * 0.42),
          new THREE.MeshBasicMaterial({
            color: accent,
            transparent: true,
            opacity: 0.11,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false
          })
        );
        skylight.rotation.x = -Math.PI / 2;
        skylight.position.set(0, roofTop + 0.08, 0);
        parent.add(skylight);
        for (let i = 0; i < 3; i++) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.04, 0.11), accentBasic(0.24, THREE.AdditiveBlending));
          strip.position.set(0, roofTop + 0.12, -d * 0.2 + i * d * 0.2);
          parent.add(strip);
        }
      }

      // holographic roof identifier — readable from the 2D plan view
      const code = String(index + 1).padStart(2, '0');
      const badgeTex = this._makeTexture(512, 512, (c, wid) => {
        c.clearRect(0, 0, wid, wid);
        c.save();
        c.translate(wid / 2, wid / 2);
        c.strokeStyle = accent;
        c.globalAlpha = 0.35;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, 0, 146, 0, TAU);
        c.stroke();
        c.globalAlpha = 0.22;
        c.beginPath();
        c.arc(0, 0, 170, 0, TAU);
        c.stroke();
        c.globalAlpha = 0.5;
        c.setLineDash([5, 10]);
        c.beginPath();
        c.arc(0, 0, 118, 0, TAU);
        c.stroke();
        c.setLineDash([]);
        [-184, 184].forEach((xy) => {
          c.beginPath();
          c.moveTo(-34, xy);
          c.lineTo(34, xy);
          c.moveTo(xy, -34);
          c.lineTo(xy, 34);
          c.stroke();
        });
        c.globalAlpha = 0.92;
        c.fillStyle = accent;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = '300 238px "Bahnschrift", "Arial Narrow", sans-serif';
        c.fillText(code, 0, -12);
        c.globalAlpha = 0.72;
        c.fillStyle = 'rgba(235,250,250,.8)';
        c.font = '500 26px "Microsoft YaHei", sans-serif';
        c.fillText(p.name, 0, 128);
        c.globalAlpha = 0.4;
        c.font = '400 16px "Cascadia Code", monospace';
        c.fillText('PAVILION / CHINA AIRSHOW', 0, 158);
        c.restore();
      });
      badgeTex.generateMipmaps = true;
      badgeTex.minFilter = THREE.LinearMipmapLinearFilter;
      const badgeMat = new THREE.MeshBasicMaterial({
        map: badgeTex,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        depthWrite: false,
        alphaTest: 0.02,
        toneMapped: false
      });
      badgeMat.polygonOffset = true;
      badgeMat.polygonOffsetFactor = -1;
      badgeMat.polygonOffsetUnits = -1;
      const badge = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 10.5), badgeMat);
      badge.rotation.x = -Math.PI / 2;
      badge.position.set(0, roofTop + 0.42, 0);
      badge.renderOrder = 2;
      parent.add(badge);
      // Keep roof identifiers static: no opacity pulse, no shimmer.
    }

    _barrelRoof(parent, w, d, h, baseY, roofMat, accentBasic) {
      const rise = 4.2;
      const widthSeg = 6;
      const arcSeg = 24;
      const positions = [];
      const indices = [];
      const halfD = d / 2 + 0.8;
      for (let ix = 0; ix <= widthSeg; ix++) {
        const x = -w / 2 - 0.7 + (ix / widthSeg) * (w + 1.4);
        for (let ia = 0; ia <= arcSeg; ia++) {
          const a = (ia / arcSeg) * Math.PI;
          positions.push(x, Math.sin(a) * rise, Math.cos(a) * halfD);
        }
      }
      for (let ix = 0; ix < widthSeg; ix++) {
        for (let ia = 0; ia < arcSeg; ia++) {
          const a = ix * (arcSeg + 1) + ia;
          const b = a + arcSeg + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const roof = new THREE.Mesh(geo, roofMat);
      roof.position.y = baseY + 0.65 + h;
      roof.castShadow = true;
      roof.receiveShadow = true;
      parent.add(roof);

      [-1, 1].forEach((side) => {
        const capShape = new THREE.Shape();
        capShape.moveTo(-halfD, 0);
        for (let i = 0; i <= 24; i++) {
          const a = Math.PI - (i / 24) * Math.PI;
          capShape.lineTo(Math.cos(a) * halfD, Math.sin(a) * rise);
        }
        capShape.lineTo(halfD, 0);
        capShape.closePath();
        const capGeo = new THREE.ShapeGeometry(capShape);
        capGeo.rotateY(side * Math.PI / 2);
        const cap = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({
          color: 0x263a3e,
          roughness: 0.72,
          metalness: 0.3,
          side: THREE.DoubleSide
        }));
        cap.position.set(side * (w / 2 + 0.72), baseY + 0.65 + h, 0);
        parent.add(cap);
      });

      const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, 0.08, 0.22), accentBasic(0.44, THREE.AdditiveBlending));
      ridge.position.set(0, baseY + 0.65 + h + rise + 0.05, 0);
      parent.add(ridge);
      return baseY + 0.65 + h + rise;
    }

    _domeRoof(parent, w, d, h, baseY, roofMat, glassMat, accentBasic) {
      const drumY = baseY + h;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.8, 2.7, 32), glassMat);
      drum.position.y = drumY + 1.35;
      drum.castShadow = true;
      parent.add(drum);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(9.8, 0.12, 6, 60),
        accentBasic(0.7, THREE.AdditiveBlending)
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = drumY + 2.72;
      parent.add(ring);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(9.5, 32, 18, 0, TAU, 0, Math.PI / 2), roofMat);
      dome.scale.y = 0.72;
      dome.position.y = drumY + 2.7;
      dome.castShadow = true;
      dome.receiveShadow = true;
      parent.add(dome);
      const lattice = new THREE.Mesh(
        new THREE.SphereGeometry(9.55, 16, 9, 0, TAU, 0, Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0xf3c777,
          wireframe: true,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      lattice.scale.y = 0.72;
      lattice.position.y = drumY + 2.7;
      parent.add(lattice);
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.16, 4.2, 5),
        new THREE.MeshStandardMaterial({ color: 0xc6d0c7, metalness: 0.7, roughness: 0.3 })
      );
      spire.position.y = drumY + 2.7 + 6.7;
      parent.add(spire);
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd893, toneMapped: false }));
      star.position.y = drumY + 2.7 + 8.85;
      parent.add(star);
      return drumY + 2.7 + 6.8;
    }

    _wedgeRoof(parent, w, d, h, baseY, roofMat, accentBasic) {
      const rise = 3.9;
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2 - 0.8, 0);
      shape.lineTo(w / 2 + 0.8, 0);
      shape.lineTo(w / 2 + 0.8, rise * 0.18);
      shape.lineTo(-w / 2 - 0.8, rise);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: d + 1.6,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.16,
        bevelThickness: 0.16
      });
      geo.translate(0, 0, -(d + 1.6) / 2);
      const roof = new THREE.Mesh(geo, roofMat);
      roof.position.y = baseY + 0.65 + h;
      roof.castShadow = true;
      parent.add(roof);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.08, 0.2), accentBasic(0.35, THREE.AdditiveBlending));
      edge.position.set(0, baseY + 0.65 + h + rise * 0.58, d / 2 + 0.8);
      edge.rotation.z = -Math.atan2(rise * 0.82, w + 1.6);
      parent.add(edge);
      return baseY + 0.65 + h + rise;
    }

    _glassRoof(parent, w, d, h, baseY, roofMat, glassMat, accentBasic) {
      const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, h * 0.55, d * 0.84), glassMat);
      upper.position.y = baseY + 0.65 + h * 0.8;
      upper.castShadow = true;
      parent.add(upper);
      for (let i = 0; i < 8; i++) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, h * 0.58, 0.16), accentBasic(0.22));
        mullion.position.set(-w * 0.38 + i * (w * 0.76 / 7), baseY + 0.65 + h * 0.8, d * 0.425 + 0.08);
        parent.add(mullion);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, 0.55, d + 2.4), roofMat);
      roof.position.y = baseY + 0.65 + h + 0.28;
      roof.castShadow = true;
      parent.add(roof);
      const solarMat = new THREE.MeshBasicMaterial({ color: 0x2d6476, transparent: true, opacity: 0.62, toneMapped: false });
      for (let i = 0; i < 4; i++) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.15, 0.08, d * 0.62), solarMat);
        panel.position.set(-w * 0.3 + i * w * 0.2, baseY + 0.65 + h + 0.61, 0);
        panel.rotation.z = -0.04;
        parent.add(panel);
      }
      const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(w + 2.5, 0.06, 0.12), accentBasic(0.7, THREE.AdditiveBlending));
      glowStrip.position.set(0, baseY + 0.65 + h + 0.6, d / 2 + 1.2);
      parent.add(glowStrip);
      return baseY + 0.65 + h + 0.6;
    }

    _fortressRoof(parent, w, d, h, baseY, roofMat, darkMat, accentBasic) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, 1.2, d + 2.4), darkMat);
      parapet.position.y = baseY + 0.65 + h + 0.4;
      parapet.castShadow = true;
      parent.add(parapet);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 0.2, d + 1), roofMat);
      roof.position.y = baseY + 0.65 + h + 1.04;
      parent.add(roof);
      for (let i = 0; i < 5; i++) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.14), accentBasic(0.4, THREE.AdditiveBlending));
        strip.position.set(-w * 0.3 + i * w * 0.15, baseY + 0.65 + h + 1.16, d / 2 + 0.65);
        parent.add(strip);
      }
      const radar = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 2.1, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x38464a, metalness: 0.5, roughness: 0.5, emissive: 0xff9b6a, emissiveIntensity: 0.08 })
      );
      radar.position.set(-w * 0.22, baseY + 0.65 + h + 2.6, 0);
      radar.rotation.x = -0.24;
      radar.rotation.y = 0.2;
      parent.add(radar);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 2.3, 5), darkMat);
      post.position.set(-w * 0.22, baseY + 0.65 + h + 1.65, 0);
      parent.add(post);
      return baseY + 0.65 + h + 2.4;
    }

    _finsRoof(parent, w, d, h, baseY, roofMat, glassMat, accentBasic) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 0.4, d + 2), roofMat);
      roof.position.y = baseY + 0.65 + h + 0.2;
      roof.castShadow = true;
      parent.add(roof);
      for (let i = 0; i < 7; i++) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 5.2 + (i % 3) * 1.3, 1.35),
          i % 2 ? glassMat : accentBasic(0.22)
        );
        fin.position.set(-w * 0.37 + i * (w * 0.74 / 6), baseY + 0.65 + h + 2.9, -d * 0.05 + (i % 2) * 2.4);
        fin.castShadow = true;
        parent.add(fin);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 0.5, 20), glassMat);
      cap.position.set(w * 0.22, baseY + 0.65 + h + 1.2, d * 0.1);
      parent.add(cap);
      return baseY + 0.65 + h + 5.4;
    }

    _solarRoof(parent, w, d, h, baseY, roofMat, accentBasic, glassMat) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 4, 0.36, d + 4), roofMat);
      canopy.position.y = baseY + 0.65 + h + 1.5;
      canopy.castShadow = true;
      parent.add(canopy);
      const solarMat = new THREE.MeshStandardMaterial({
        color: 0x113b48,
        roughness: 0.22,
        metalness: 0.68,
        emissive: 0x2fd3b3,
        emissiveIntensity: 0.13
      });
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 2; j++) {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.08, 3.1), solarMat);
          panel.position.set(-w * 0.3 + i * w * 0.2, baseY + 0.65 + h + 1.72, -d * 0.18 + j * d * 0.36);
          parent.add(panel);
        }
      }
      const pad = new THREE.Mesh(new THREE.CircleGeometry(4.4, 40), new THREE.MeshBasicMaterial({
        map: this.tex.helipad,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false
      }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(w * 0.24, baseY + 0.65 + h + 1.73, d * 0.13);
      parent.add(pad);
      for (let i = 0; i < 4; i++) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.5, 5), glassMat);
        leg.position.set(-w * 0.33 + i * w * 0.22, baseY + 0.65 + h + 0.75, d * 0.48);
        parent.add(leg);
      }
      const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(w + 4.2, 0.08, 0.13), accentBasic(0.48, THREE.AdditiveBlending));
      glowStrip.position.set(0, baseY + 0.65 + h + 1.28, d / 2 + 2);
      parent.add(glowStrip);
      return baseY + 0.65 + h + 1.8;
    }

    _ribbonRoof(parent, w, d, h, baseY, roofMat, accentBasic) {
      const rise = 2.2;
      const halfD = d / 2 + 2;
      const widthSeg = 4;
      const arcSeg = 16;
      const positions = [];
      const indices = [];
      for (let ix = 0; ix <= widthSeg; ix++) {
        const x = -w / 2 - 2 + (ix / widthSeg) * (w + 4);
        for (let ia = 0; ia <= arcSeg; ia++) {
          const a = (ia / arcSeg) * Math.PI;
          positions.push(x, Math.sin(a) * rise, Math.cos(a) * halfD);
        }
      }
      for (let ix = 0; ix < widthSeg; ix++) {
        for (let ia = 0; ia < arcSeg; ia++) {
          const a = ix * (arcSeg + 1) + ia;
          const b = a + arcSeg + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const roof = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: 0x3b4b4b,
        metalness: 0.55,
        roughness: 0.4
      }));
      roof.position.y = baseY + 0.65 + h + 0.2;
      roof.castShadow = true;
      parent.add(roof);
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(w + 5, 0.12, 0.2), accentBasic(0.55, THREE.AdditiveBlending));
      ribbon.position.set(0, baseY + 0.65 + h + 2.46, 0);
      parent.add(ribbon);
      return baseY + 0.65 + h + 2.65;
    }

    /* ======================================================================
       Aircraft
       ====================================================================== */
    _buildAircraft() {
      const planes = this.data.points.filter((p) => p.category === 'aircraft');
      planes.forEach((p) => {
        const root = new THREE.Group();
        root.position.set(p.position[0], p.position[1], p.position[2]);
        this.aircraftGroup.add(root);
        const visual = new THREE.Group();
        visual.rotation.y = p.heading || 0;
        root.add(visual);

        const real = p.real || { length: 20, span: 20 };
        const spanU = real.span / METERS_PER_UNIT;
        const lengthU = real.length / METERS_PER_UNIT;
        const padRadius = Math.max(2.2, spanU * 0.78 + 0.65);
        this._addAircraftPad(root, p, padRadius);

        const glowMats = [];
        const accentBasic = (opacity, blending) => {
          const mat = new THREE.MeshBasicMaterial({
            color: p.accent,
            transparent: true,
            opacity,
            depthWrite: false,
            blending: blending || THREE.NormalBlending,
            toneMapped: false
          });
          glowMats.push({ mat, base: opacity, range: 0.4, prop: 'opacity' });
          return mat;
        };

        let modelData;
        switch (p.model) {
          case 'j20':
            modelData = this._makeFighter({ accent: p.accent, accentBasic, glowMats, canards: true, twinTail: true, dark: false });
            break;
          case 'j35':
            modelData = this._makeFighter({ accent: p.accent, accentBasic, glowMats, canards: false, twinTail: true, dark: true });
            break;
          case 'y20':
            modelData = this._makeTransport({ accent: p.accent, accentBasic, glowMats });
            break;
          case 'ag600':
            modelData = this._makeAmphibian({ accent: p.accent, accentBasic, glowMats });
            break;
          case 'c919':
            modelData = this._makeAirliner({ accent: p.accent, accentBasic, glowMats });
            break;
          case 'attack11':
            modelData = this._makeFlyingWing({ accent: p.accent, accentBasic, glowMats });
            break;
          case 'wingloong':
            modelData = this._makeWingLoong({ accent: p.accent, accentBasic, glowMats });
            break;
          case 'z20':
            modelData = this._makeHelicopter({ accent: p.accent, accentBasic, glowMats });
            break;
          default:
            modelData = this._makeFighter({ accent: p.accent, accentBasic, glowMats, canards: true, twinTail: true, dark: false });
        }
        const model = modelData.group;
        // 按真实机长 / 翼展换算为非等比缩放，保证缩略模型的相对尺度真实
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const scaleX = clamp(spanU / Math.max(rawSize.x, 0.001), 0.04, 2);
        const scaleZ = clamp(lengthU / Math.max(rawSize.z, 0.001), 0.04, 2);
        const scaleY = (scaleX + scaleZ) / 2;
        model.scale.set(scaleX, scaleY, scaleZ);
        visual.add(model);
        this._addAircraftNavLights(model, p);
        this.spinners.push(...(modelData.spinners || []));
        if (modelData.props) {
          modelData.props.forEach((prop) => {
            prop.userData.spin = prop.userData.spin || 8;
            this.spinners.push(prop);
          });
        }

        const hitW = spanU * 1.55 + 1.4;
        const hitD = lengthU * 1.35 + 1.4;
        const hitH = Math.max(2.2, spanU * 0.32 + 1.5);
        p.labelHeight = Math.max(2.4, Math.min(6.2, padRadius * 0.95 + 1.3));
        const hs = this._registerHotspot(p, root, visual, {
          glowMats,
          hit: {
            w: hitW,
            h: hitH,
            d: hitD,
            y: hitH * 0.5
          },
          auraSize: padRadius * 1.75,
          auraY: 0.32,
          auraOpacity: 0.15,
          markerY: p.labelHeight,
          beam: { width: Math.max(1.2, spanU * 0.42), height: Math.max(4, spanU * 1.1 + 0.5) },
          focusHeight: 1.2,
          scaleStrength: 0.035,
          lift: true
        });
        hs.padRadius = padRadius;
        hs.displayName = p.name;
        hs.hitSizes = [hitW, hitH, hitD];
        hs.realSpan = real.span;
        hs.realLength = real.length;
      });
    }

    _buildBackgroundAircraft() {
      // 静展区补充的非交互机队。按真实尺度的近似机型缩略，四个部件各用一个 InstancedMesh。
      const specs = [
        [-112, 5.5, 2.0, 0.12, 'transport', 0xd6ddd7],
        [-99, 5.5, 0.76, -0.18, 'fighter', 0xc3cdca],
        [-68, 5.5, 0.82, 0.08, 'fighter', 0xb3c0bd],
        [35, 5.5, 1.82, -0.1, 'airliner', 0xdde2dc],
        [52, 5.5, 0.78, 0.2, 'fighter', 0xaebbb8],
        [-112, 42, 0.74, 0.14, 'fighter', 0xd9dfda],
        [-96, 42, 1.78, -0.08, 'airliner', 0xbec9c6],
        [-72, 42, 0.82, 0.22, 'fighter', 0xd1d8d4],
        [-52, 42, 0.72, -0.2, 'fighter', 0xacb9b6],
        [-30, 42, 1.72, 0.1, 'transport', 0xdbe1db],
        [-8, 42, 0.78, -0.16, 'fighter', 0xc2cdca],
        [18, 44, 0.74, 0.18, 'fighter', 0xb6c2bf],
        [36, 46, 1.7, 0.05, 'transport', 0xc8d2ce]
      ];
      const count = specs.length;
      const bodyGeo = new THREE.BoxGeometry(0.62, 0.55, 4.2);
      const wingGeo = new THREE.BoxGeometry(4.9, 0.09, 1.24);
      const tailGeo = new THREE.BoxGeometry(1.72, 0.075, 0.72);
      const finGeo = new THREE.BoxGeometry(0.08, 1.0, 0.8);
      const makePart = (geo) => {
        const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.66, metalness: 0.2 });
        const mesh = new THREE.InstancedMesh(geo, mat, count);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        this.aircraftGroup.add(mesh);
        return mesh;
      };
      const bodies = makePart(bodyGeo);
      const wings = makePart(wingGeo);
      const tails = makePart(tailGeo);
      const fins = makePart(finGeo);
      const root = new THREE.Object3D();
      const part = new THREE.Object3D();
      specs.forEach((spec, i) => {
        const [x, z, s, rot, kind, color] = spec;
        const yScale = kind === 'transport' ? 1.8 : kind === 'airliner' ? 1.6 : 0.75;
        root.position.set(x, 0.02, z);
        root.rotation.set(0, rot, 0);
        root.scale.set(s, yScale, s);
        root.updateMatrixWorld(true);
        const c = new THREE.Color(color);
        const setInstance = (mesh, px, py, pz, sx, sy, sz) => {
          part.position.set(px, py, pz);
          part.scale.set(sx, sy, sz);
          part.updateMatrix();
          const m = new THREE.Matrix4().multiplyMatrices(root.matrixWorld, part.matrix);
          mesh.setMatrixAt(i, m);
          mesh.setColorAt(i, c);
        };
        setInstance(bodies, 0, 0.34, 0, 1, 1, 1);
        setInstance(wings, 0, 0.3, 0.45, 1, 1, 1);
        setInstance(tails, 0, 0.33, -1.6, 1, 1, 1);
        setInstance(fins, 0, 0.78, -1.68, 1, 1, 1);
      });
      [bodies, wings, tails, fins].forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });

      // Navigation lights for the 13 background static aircraft.
      const navPositions = [];
      const navColors = [];
      specs.forEach(([x, z, s, rot, kind]) => {
        const y = kind === 'fighter' ? 1.0 : 2.1;
        const lights = [
          [x - 1.55 * s, y, z + 0.45, 0xff4c4c],
          [x + 1.55 * s, y, z + 0.45, 0x4dff9a],
          [x, y, z - 1.65 * s, 0xf2fbff]
        ];
        lights.forEach(([lx, ly, lz, hex]) => {
          navPositions.push(lx, ly, lz);
          const col = new THREE.Color(hex);
          navColors.push(col.r, col.g, col.b);
        });
      });
      const navGeo = new THREE.BufferGeometry();
      navGeo.setAttribute('position', new THREE.Float32BufferAttribute(navPositions, 3));
      navGeo.setAttribute('color', new THREE.Float32BufferAttribute(navColors, 3));
      const backgroundNav = new THREE.Points(navGeo, new THREE.PointsMaterial({
        map: this.tex.glow,
        vertexColors: true,
        size: 2.4,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false
      }));
      backgroundNav.name = 'background-aircraft-nav-lights';
      backgroundNav.visible = this.theme === 'night';
      this.backgroundNav = backgroundNav;
      this.aircraftGroup.add(backgroundNav);
    }

    _addAircraftNavLights(parent, p) {
      const cfg = {
        j20: { x: 6.0, y: 1.3, z: -0.6, top: 2.3, tail: -2.8 },
        j35: { x: 6.5, y: 1.25, z: -0.5, top: 2.3, tail: -2.8 },
        y20: { x: 10.6, y: 3.95, z: -1.0, top: 5.2, tail: -8.5 },
        ag600: { x: 8.9, y: 3.25, z: -0.5, top: 4.3, tail: -6.2 },
        c919: { x: 9.2, y: 2.0, z: -0.6, top: 4.0, tail: -7.3 },
        attack11: { x: 6.8, y: 1.0, z: -0.1, top: 1.8, tail: -2.5 },
        wingloong: { x: 9.1, y: 1.86, z: 0, top: 2.3, tail: -3.3 },
        z20: { x: 1.0, y: 2.15, z: 0.7, top: 3.0, tail: -5.9 }
      }[p.model];
      if (!cfg) return;

      const attach = parent.parent || parent;
      const spanU = (p.real && p.real.span ? p.real.span : 13) / METERS_PER_UNIT;
      const lengthU = (p.real && p.real.length ? p.real.length : 13) / METERS_PER_UNIT;
      const wingX = Math.max(1.0, spanU * 0.46);
      const wingY = Math.max(0.55, spanU * 0.11);
      const noseZ = Math.max(1.2, lengthU * 0.42);
      const tailZ = -Math.max(1.2, lengthU * 0.44);
      const topY = Math.max(1.5, spanU * 0.32);
      const group = new THREE.Group();
      group.name = 'nav-lights';
      const redMat = new THREE.MeshBasicMaterial({ color: 0xff4c4c, transparent: true, opacity: 1, toneMapped: false });
      const greenMat = new THREE.MeshBasicMaterial({ color: 0x4dff9a, transparent: true, opacity: 1, toneMapped: false });
      const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, opacity: 1, toneMapped: false });
      const bulbGeo = new THREE.SphereGeometry(0.16, 6, 4);

      const left = new THREE.Mesh(bulbGeo, redMat);
      left.position.set(-wingX, wingY, 0);
      group.add(left);
      const right = new THREE.Mesh(bulbGeo, greenMat);
      right.position.set(wingX, wingY, 0);
      group.add(right);
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 4), whiteMat);
      tail.position.set(0, wingY + 0.1, tailZ);
      group.add(tail);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 4), whiteMat);
      nose.position.set(0, wingY, noseZ);
      group.add(nose);

      const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 4), redMat.clone());
      topBeacon.position.set(0, topY, tailZ * 0.35);
      group.add(topBeacon);
      const bottomBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), redMat.clone());
      bottomBeacon.position.set(0, 0.1, tailZ * 0.35);
      group.add(bottomBeacon);

      const glowTex = this.tex.glow;
      const glow = (color, x, y, z, scale, opacity) => {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTex, color, transparent: true, opacity,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }));
        sprite.position.set(x, y, z);
        sprite.scale.set(scale, scale, 1);
        group.add(sprite);
        return sprite;
      };
      glow(0xff4c4c, -wingX, wingY, 0, 2.2, 0.7);
      glow(0x4dff9a, wingX, wingY, 0, 2.2, 0.7);
      glow(0xf2fbff, 0, wingY + 0.1, tailZ, 1.8, 0.55);
      const topGlow = glow(0xff3c3c, 0, topY, tailZ * 0.35, 2.2, 0.6);
      const bottomGlow = glow(0xff3c3c, 0, 0.1, tailZ * 0.35, 1.6, 0.45);

      this.navBeacons.push({
        mats: [topBeacon.material, bottomBeacon.material],
        glows: [topGlow, bottomGlow]
      });
      this.navGroups.push(group);
      group.visible = this.theme === 'night';
      attach.add(group);
    }
    _addAircraftPad(root, p, radius) {
      const pad = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 48),
        new THREE.MeshStandardMaterial({
          color: 0x2b3b3e,
          roughness: 0.86,
          metalness: 0.12,
          emissive: new THREE.Color(p.accent),
          emissiveIntensity: 0.018
        })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.06;
      pad.receiveShadow = true;
      root.add(pad);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.35, radius - 0.18, 64),
        new THREE.MeshBasicMaterial({
          color: p.accent,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.1;
      root.add(ring);

      const lineMat = new THREE.MeshBasicMaterial({ color: p.accent, transparent: true, opacity: 0.2, toneMapped: false });
      for (let i = 0; i < 4; i++) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.7, radius * 0.18), 0.02, 0.06), lineMat);
        const a = (i / 4) * TAU;
        dash.position.set(Math.cos(a) * (radius + 1.2), 0.11, Math.sin(a) * (radius + 1.2));
        dash.rotation.y = -a;
        root.add(dash);
      }

      const labelTex = this._makeTexture(512, 160, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = 'rgba(4,14,18,.8)';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = p.accent;
        c.globalAlpha = 0.45;
        c.lineWidth = 2;
        c.strokeRect(4, 4, w - 8, h - 8);
        c.globalAlpha = 1;
        c.fillStyle = p.accent;
        c.font = '500 26px "Cascadia Code", monospace';
        c.fillText(`STATIC  /  ${p.en.split(' ')[0]}`, 22, 52);
        c.fillStyle = 'rgba(238,250,250,.86)';
        c.font = '500 38px "Microsoft YaHei", sans-serif';
        c.fillText(p.name, 22, 108);
      });
      const plateW = Math.max(1.2, radius * 0.46);
      const plateH = plateW * 0.31;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(plateW, plateH), new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
        toneMapped: false,
        side: THREE.DoubleSide
      }));
      plate.position.set(0, plateH * 0.5 + 0.25, radius + 0.9);

      const padPool = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.tex.glow,
        color: 0xffb56f,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      }));
      padPool.position.set(0, 0.45, 0);
      padPool.scale.set(radius * 2.2, radius * 2.2, 1);
      root.add(padPool);
      this.nightMeshes.push(padPool);

      const padNightRing = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.42, radius - 0.16, 56),
        new THREE.MeshBasicMaterial({
          color: 0xffb56f,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        })
      );
      padNightRing.rotation.x = -Math.PI / 2;
      padNightRing.position.y = 0.09;
      root.add(padNightRing);
      this.nightMeshes.push(padNightRing);
      plate.rotation.x = -0.16;
      root.add(plate);
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, plateH * 0.5 + 0.25, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x4b5a5c, metalness: 0.55, roughness: 0.5 })
      );
      stand.position.set(0, (plateH * 0.5 + 0.25) * 0.5, radius + 0.9);
      root.add(stand);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.tex.glow,
        color: p.accent,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        toneMapped: false
      }));
      glow.position.set(0, 0.3, 0);
      glow.scale.set(radius * 2.1, radius * 2.1, 1);
      root.add(glow);
    }

    _standardMaterial(color, metalness, roughness, opts) {
      return new THREE.MeshStandardMaterial(Object.assign({
        color,
        metalness: metalness == null ? 0.55 : metalness,
        roughness: roughness == null ? 0.4 : roughness
      }, opts || {}));
    }

    _flyWingShape(points) {
      const shape = new THREE.Shape();
      shape.moveTo(points[0][0], -points[0][1]);
      for (let i = 1; i < points.length; i++) {
        shape.lineTo(points[i][0], -points[i][1]);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.18,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.04,
        bevelThickness: 0.04
      });
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0.18, 0);
      return geo;
    }

    _addJetGear(parent, mat) {
      const wheelGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.19, 8);
      const strutGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.05, 5);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x070c0e, roughness: 0.9 });
      const strutMat = new THREE.MeshStandardMaterial({ color: 0x69777a, metalness: 0.7, roughness: 0.3 });
      const positions = [[0, 2.35], [-1.25, -0.7], [1.25, -0.7]];
      positions.forEach((p, i) => {
        const strut = new THREE.Mesh(strutGeo, strutMat);
        strut.position.set(p[0], 0.62, p[1]);
        parent.add(strut);
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.23, p[1]);
        parent.add(wheel);
        if (i === 0) {
          const bay = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.7), mat);
          bay.position.set(p[0], 1.2, p[1]);
          parent.add(bay);
        }
      });
    }

    _makeFighter(opts) {
      const group = new THREE.Group();
      const accent = opts.accent;
      const bodyMat = this._standardMaterial(opts.dark ? 0x4b6068 : 0x788b8e, 0.74, 0.32, {
        emissive: new THREE.Color(accent),
        emissiveIntensity: 0.012
      });
      const wingMat = this._standardMaterial(opts.dark ? 0x566b73 : 0x8a9b9d, 0.66, 0.4, {
        emissive: new THREE.Color(accent),
        emissiveIntensity: 0.015,
        side: THREE.DoubleSide
      });
      const darkMat = this._standardMaterial(0x263338, 0.7, 0.34);
      const glass = this._standardMaterial(0x08171d, 0.92, 0.08, {
        emissive: 0x1d5b68,
        emissiveIntensity: 0.22
      });
      const trimMat = opts.accentBasic(0.72, THREE.AdditiveBlending);

      const fusGeo = new THREE.CylinderGeometry(0.38, 0.82, 7.2, 10);
      fusGeo.rotateX(Math.PI / 2);
      const fuselage = new THREE.Mesh(fusGeo, bodyMat);
      fuselage.scale.set(1, 0.62, 1);
      fuselage.position.set(0, 1.22, 0.2);
      fuselage.castShadow = true;
      group.add(fuselage);

      const noseGeo = new THREE.ConeGeometry(0.55, 2.8, 10);
      noseGeo.rotateX(Math.PI / 2);
      const nose = new THREE.Mesh(noseGeo, bodyMat);
      nose.scale.set(1, 0.62, 1);
      nose.position.set(0, 1.22, 4.6);
      nose.castShadow = true;
      group.add(nose);

      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 8, 0, TAU, 0, Math.PI / 2), glass);
      cockpit.scale.set(0.9, 0.7, 2.0);
      cockpit.position.set(0, 1.62, 2.1);
      group.add(cockpit);

      const wingGeoR = this._flyWingShape([
        [0.55, 1.8], [opts.canards ? 5.9 : 6.4, -0.9], [5.3, -2.0], [0.6, -2.5]
      ]);
      const wingR = new THREE.Mesh(wingGeoR, wingMat);
      wingR.position.set(0, 1.14, 0);
      wingR.castShadow = true;
      group.add(wingR);
      const wingL = new THREE.Mesh(wingGeoR, wingMat);
      wingL.scale.x = -1;
      wingL.position.set(0, 1.14, 0);
      wingL.castShadow = true;
      group.add(wingL);

      if (opts.canards) {
        const canardGeo = this._flyWingShape([
          [0.5, 2.7], [2.6, 1.95], [2.45, 1.3], [0.55, 1.35]
        ]);
        const cR = new THREE.Mesh(canardGeo, wingMat);
        cR.position.set(0, 1.24, 0);
        group.add(cR);
        const cL = new THREE.Mesh(canardGeo, wingMat);
        cL.scale.x = -1;
        cL.position.set(0, 1.24, 0);
        group.add(cL);
      }

      [-1, 1].forEach((side) => {
        const finShape = new THREE.Shape();
        finShape.moveTo(-1.1, 0);
        finShape.lineTo(0.8, 0);
        finShape.lineTo(0.35, 2.1);
        finShape.lineTo(-0.65, 2.25);
        finShape.closePath();
        const finGeo = new THREE.ShapeGeometry(finShape);
        const fin = new THREE.Mesh(finGeo, wingMat);
        fin.rotation.y = side * Math.PI / 2;
        fin.position.set(side * 0.72, 1.4, -2.45);
        fin.rotation.z = side * 0.18;
        group.add(fin);
        const finTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.45, 0.08), trimMat);
        finTrim.position.set(side * 0.9, 2.28, -2.86);
        group.add(finTrim);
      });

      [-0.52, 0.52].forEach((x) => {
        const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.33, 1.2, 10), darkMat);
        engine.rotation.x = Math.PI / 2;
        engine.position.set(x, 1.12, -3.2);
        group.add(engine);
        const exhaust = new THREE.Mesh(
          new THREE.CircleGeometry(0.25, 12),
          opts.accentBasic(0.55, THREE.AdditiveBlending)
        );
        exhaust.position.set(x, 1.12, -3.82);
        exhaust.rotation.y = Math.PI;
        group.add(exhaust);
      });

      const intakeL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 2.1), darkMat);
      intakeL.position.set(-0.85, 1.0, 1.4);
      group.add(intakeL);
      const intakeR = intakeL.clone();
      intakeR.position.x = 0.85;
      group.add(intakeR);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 3.5), trimMat);
      stripe.position.set(-0.84, 1.1, 0.8);
      stripe.rotation.z = 0.05;
      group.add(stripe);

      this._addJetGear(group, bodyMat);
      const spinner = new THREE.Group();
      const turbine = new THREE.Mesh(
        new THREE.CircleGeometry(0.18, 8),
        new THREE.MeshBasicMaterial({ color: 0xa7d9df, transparent: true, opacity: 0.5, toneMapped: false, side: THREE.DoubleSide })
      );
      spinner.position.set(0, 1.12, -3.86);
      spinner.add(turbine);
      group.add(spinner);
      this.spinners.push({ obj: spinner, axis: 'z', speed: 3.2 });

      return { group, spinners: [] };
    }

    _makeTransport(opts) {
      const group = new THREE.Group();
      const accent = opts.accent;
      const hull = this._standardMaterial(0x9ca9a5, 0.46, 0.44, {
        emissive: new THREE.Color(accent),
        emissiveIntensity: 0.008
      });
      const wingMat = this._standardMaterial(0x9daba7, 0.4, 0.5, { side: THREE.DoubleSide });
      const darkMat = this._standardMaterial(0x27363a, 0.62, 0.36);
      const glass = this._standardMaterial(0x0a1b21, 0.86, 0.12, { emissive: 0x235b66, emissiveIntensity: 0.2 });
      const trim = opts.accentBasic(0.5, THREE.AdditiveBlending);

      const fusGeo = new THREE.CylinderGeometry(1.75, 1.95, 12.6, 16);
      fusGeo.rotateX(Math.PI / 2);
      const fuselage = new THREE.Mesh(fusGeo, hull);
      fuselage.scale.set(1, 0.9, 1);
      fuselage.position.set(0, 2.7, -0.2);
      fuselage.castShadow = true;
      group.add(fuselage);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(1.76, 16, 10, 0, TAU, 0, Math.PI / 2), hull);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 2.7, 5.9);
      nose.scale.set(1, 1.9, 0.9);
      nose.castShadow = true;
      group.add(nose);

      const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.72, 4.2, 14), hull);
      tailCone.rotation.x = -Math.PI / 2;
      tailCone.position.set(0, 2.7, -8.5);
      tailCone.castShadow = true;
      group.add(tailCone);

      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.86, 12, 8, 0, TAU, 0, Math.PI / 2), glass);
      cockpit.scale.set(1.25, 0.9, 1.6);
      cockpit.position.set(0, 4.15, 4.5);
      group.add(cockpit);

      const wingGeo = this._flyWingShape([
        [0, 2], [11.1, -1.3], [10.4, -2.6], [0, -2.9]
      ]);
      const wingR = new THREE.Mesh(wingGeo, wingMat);
      wingR.position.set(0, 3.95, -0.2);
      wingR.castShadow = true;
      group.add(wingR);
      const wingL = new THREE.Mesh(wingGeo, wingMat);
      wingL.scale.x = -1;
      wingL.position.set(0, 3.95, -0.2);
      wingL.castShadow = true;
      group.add(wingL);

      const engines = [];
      [-8.2, -5.9, 5.9, 8.2].forEach((x) => {
        const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.8, 10), darkMat);
        engine.rotation.x = Math.PI / 2;
        engine.position.set(x, 3.46, -0.1);
        group.add(engine);
        const intake = new THREE.Mesh(new THREE.CircleGeometry(0.52, 12), darkMat);
        intake.position.set(x, 3.46, 1.3);
        group.add(intake);
        const glow = new THREE.Mesh(new THREE.CircleGeometry(0.24, 10), opts.accentBasic(0.25, THREE.AdditiveBlending));
        glow.position.set(x, 3.46, -1.52);
        glow.rotation.y = Math.PI;
        group.add(glow);
        engines.push(engine);
      });

      const hStab = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.2, 2.2), wingMat);
      hStab.position.set(0, 6.6, -7.8);
      hStab.rotation.z = 0.02;
      group.add(hStab);
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.lineTo(2.6, 0);
      finShape.lineTo(0.55, 4.4);
      finShape.lineTo(0, 4.4);
      finShape.closePath();
      const finGeo = new THREE.ShapeGeometry(finShape);
      const fin = new THREE.Mesh(finGeo, wingMat);
      fin.rotation.y = Math.PI / 2;
      fin.position.set(0, 4.5, -7.9);
      group.add(fin);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.1, 0.08), trim);
      strip.position.set(0, 2.1, 0);
      group.add(strip);
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.9, 0.08), trim);
      door.position.set(5.8, 2.8, 0.2);
      door.rotation.y = Math.PI / 2;
      group.add(door);

      this._addTransportGear(group, hull, 2.7);
      this.spinners.push({ obj: group, axis: 'none', speed: 0 });
      return { group, spinners: [] };
    }

    _addTransportGear(parent, hull, y) {
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x080c0e, roughness: 0.9 });
      const strutMat = new THREE.MeshStandardMaterial({ color: 0x6e7a7a, metalness: 0.7, roughness: 0.3 });
      const wheels = [[-6.2, -4.7], [6.2, -4.7], [-6.2, -7.2], [6.2, -7.2], [0, 4.7]];
      wheels.forEach((p) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.1, 5), strutMat);
        strut.position.set(p[0], 1.35, p[1]);
        parent.add(strut);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 8), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.48, p[1]);
        parent.add(wheel);
      });
    }

    _makeAirliner(opts) {
      const group = new THREE.Group();
      const accent = opts.accent;
      const hull = this._standardMaterial(0xe3ece9, 0.3, 0.46);
      const blue = this._standardMaterial(0x1f6b93, 0.4, 0.36);
      const wingMat = this._standardMaterial(0xc8d4d2, 0.55, 0.38, { side: THREE.DoubleSide });
      const darkMat = this._standardMaterial(0x223238, 0.62, 0.38);
      const glass = this._standardMaterial(0x0a1c23, 0.85, 0.1, { emissive: 0x2e7080, emissiveIntensity: 0.16 });
      const trim = opts.accentBasic(0.55, THREE.AdditiveBlending);

      const fusGeo = new THREE.CylinderGeometry(1.35, 1.55, 12.4, 18);
      fusGeo.rotateX(Math.PI / 2);
      const fuselage = new THREE.Mesh(fusGeo, hull);
      fuselage.scale.set(1, 0.92, 1);
      fuselage.position.set(0, 2.5, 0);
      fuselage.castShadow = true;
      group.add(fuselage);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 10, 0, TAU, 0, Math.PI / 2), hull);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 2.5, 6.15);
      nose.scale.set(1, 1.9, 0.92);
      group.add(nose);
      const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.38, 3.6, 14), hull);
      tailCone.rotation.x = -Math.PI / 2;
      tailCone.position.set(0, 2.5, -7.9);
      group.add(tailCone);

      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 8, 0, TAU, 0, Math.PI / 2), glass);
      cockpit.scale.set(1.15, 0.6, 1.6);
      cockpit.position.set(0, 3.35, 5.25);
      group.add(cockpit);

      const wingGeo = this._flyWingShape([
        [0, 1.8], [9.5, -1.2], [8.9, -2.3], [0, -2.6]
      ]);
      const wingR = new THREE.Mesh(wingGeo, wingMat);
      wingR.position.set(0, 2.0, -0.1);
      wingR.castShadow = true;
      group.add(wingR);
      const wingL = new THREE.Mesh(wingGeo, wingMat);
      wingL.scale.x = -1;
      wingL.position.set(0, 2.0, -0.1);
      wingL.castShadow = true;
      group.add(wingL);

      [-4.7, 4.7].forEach((x) => {
        const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.58, 2.1, 12), hull);
        engine.rotation.x = Math.PI / 2;
        engine.position.set(x, 1.62, 0.1);
        group.add(engine);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 5, 14), blue);
        rim.position.set(x, 1.62, 1.18);
        group.add(rim);
        const exhaust = new THREE.Mesh(new THREE.CircleGeometry(0.28, 10), darkMat);
        exhaust.position.set(x, 1.62, -0.95);
        exhaust.rotation.y = Math.PI;
        group.add(exhaust);
        const glow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), opts.accentBasic(0.25, THREE.AdditiveBlending));
        glow.position.set(x, 1.62, -0.97);
        glow.rotation.y = Math.PI;
        group.add(glow);
      });

      const hStab = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.16, 1.9), wingMat);
      hStab.position.set(0, 2.9, -7.2);
      group.add(hStab);
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.lineTo(1.9, 0);
      finShape.lineTo(0.55, 3.9);
      finShape.lineTo(0, 3.9);
      finShape.closePath();
      const fin = new THREE.Mesh(new THREE.ShapeGeometry(finShape), blue);
      fin.rotation.y = Math.PI / 2;
      fin.position.set(0, 3.3, -7.25);
      group.add(fin);

      const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 9.5), blue);
      stripeL.position.set(-1.42, 2.55, -0.2);
      group.add(stripeL);
      const stripeR = stripeL.clone();
      stripeR.position.x = 1.42;
      group.add(stripeR);
      const accentLine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 9.4), trim);
      accentLine.position.set(-1.44, 2.72, -0.2);
      group.add(accentLine);
      const accentLine2 = accentLine.clone();
      accentLine2.position.x = 1.44;
      group.add(accentLine2);

      this._addTransportGear(group, hull, 2.5);
      return { group, spinners: [] };
    }

    _makeAmphibian(opts) {
      const group = new THREE.Group();
      const accent = opts.accent;
      const hull = this._standardMaterial(0xe3e7df, 0.32, 0.46);
      const hullAccent = this._standardMaterial(0x2d7180, 0.4, 0.4);
      const wingMat = this._standardMaterial(0xd8e1db, 0.4, 0.44, { side: THREE.DoubleSide });
      const darkMat = this._standardMaterial(0x24343a, 0.55, 0.44);
      const glass = this._standardMaterial(0x092029, 0.9, 0.12, { emissive: 0x2d6f7b, emissiveIntensity: 0.18 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(1.62, 18, 12), hull);
      body.scale.set(1, 0.75, 4.2);
      body.position.set(0, 1.8, 0.4);
      body.castShadow = true;
      group.add(body);
      const lowerHull = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.7, 8.2, 10, 1), hullAccent);
      lowerHull.rotation.x = Math.PI / 2;
      lowerHull.scale.set(1, 0.7, 1);
      lowerHull.position.set(0, 1.15, 0.3);
      group.add(lowerHull);
      const keel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.65, 7.4), hullAccent);
      keel.position.set(0, 0.85, 0.2);
      group.add(keel);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(1.35, 3.2, 14), hull);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 1.9, 7.1);
      nose.scale.set(1, 0.7, 1);
      group.add(nose);
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.82, 12, 8, 0, TAU, 0, Math.PI / 2), glass);
      cockpit.scale.set(1.2, 0.65, 1.6);
      cockpit.position.set(0, 2.6, 5.3);
      group.add(cockpit);

      const wingGeo = this._flyWingShape([
        [0, 1.7], [9.2, -1.4], [8.5, -2.6], [0, -2.8]
      ]);
      const wingR = new THREE.Mesh(wingGeo, wingMat);
      wingR.position.set(0, 3.25, -0.3);
      wingR.castShadow = true;
      group.add(wingR);
      const wingL = new THREE.Mesh(wingGeo, wingMat);
      wingL.scale.x = -1;
      wingL.position.set(0, 3.25, -0.3);
      group.add(wingL);

      const props = [];
      [-6.6, -4.2, 4.2, 6.6].forEach((x) => {
        const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.34, 2.2, 10), darkMat);
        engine.rotation.x = Math.PI / 2;
        engine.position.set(x, 2.85, -0.7);
        group.add(engine);
        const prop = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 0.05), new THREE.MeshStandardMaterial({
            color: 0x1b272b,
            roughness: 0.4,
            metalness: 0.55
          }));
          blade.position.y = 0.58;
          blade.rotation.z = (i / 4) * TAU;
          const arm = new THREE.Group();
          arm.rotation.z = (i / 4) * TAU;
          arm.add(blade);
          prop.add(arm);
        }
        prop.position.set(x, 2.85, 0.42);
        group.add(prop);
        props.push(prop);
      });

      const tail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.17, 1.7), wingMat);
      tail.position.set(0, 3.35, -5.5);
      group.add(tail);
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.lineTo(1.8, 0);
      finShape.lineTo(0.55, 3.2);
      finShape.lineTo(0, 3.2);
      finShape.closePath();
      const fin = new THREE.Mesh(new THREE.ShapeGeometry(finShape), hullAccent);
      fin.rotation.y = Math.PI / 2;
      fin.position.set(0, 2.8, -5.6);
      group.add(fin);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 7.6), hullAccent);
      stripe.position.set(-1.48, 2.1, 0.4);
      group.add(stripe);
      const stripe2 = stripe.clone();
      stripe2.position.x = 1.48;
      group.add(stripe2);
      const stripeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 7.4), opts.accentBasic(0.45, THREE.AdditiveBlending));
      stripeGlow.position.set(-1.51, 2.22, 0.4);
      group.add(stripeGlow);
      const stripeGlow2 = stripeGlow.clone();
      stripeGlow2.position.x = 1.51;
      group.add(stripeGlow2);

      return { group, spinners: [], props };
    }

    _makeFlyingWing(opts) {
      const group = new THREE.Group();
      const accent = opts.accent;
      const shellMat = this._standardMaterial(0x4e5e62, 0.64, 0.38, {
        emissive: new THREE.Color(accent),
        emissiveIntensity: 0.015,
        side: THREE.DoubleSide
      });
      const darkMat = this._standardMaterial(0x1c292d, 0.7, 0.36);
      const shape = new THREE.Shape();
      shape.moveTo(-0.7, -2.8);
      shape.lineTo(-6.4, 0.3);
      shape.lineTo(-7.1, 1.8);
      shape.lineTo(-2.3, 1.45);
      shape.lineTo(0, 2.7);
      shape.lineTo(2.3, 1.45);
      shape.lineTo(7.1, 1.8);
      shape.lineTo(6.4, 0.3);
      shape.lineTo(0.7, -2.8);
      shape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.34,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.12,
        bevelThickness: 0.12,
        steps: 1
      });
      wingGeo.rotateX(-Math.PI / 2);
      wingGeo.translate(0, 0.85, 0);
      const wing = new THREE.Mesh(wingGeo, shellMat);
      wing.castShadow = true;
      group.add(wing);

      const center = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 8), shellMat);
      center.scale.set(0.7, 0.45, 2.1);
      center.position.set(0, 1.0, 0.5);
      group.add(center);
      const intake = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.32, 1.4), darkMat);
      intake.position.set(0, 1.25, 1.5);
      group.add(intake);
      const exhaust = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.4), opts.accentBasic(0.6, THREE.AdditiveBlending));
      exhaust.position.set(0, 1.0, -2.8);
      group.add(exhaust);
      const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 6), darkMat);
      sensor.position.set(0, 0.82, 2.1);
      group.add(sensor);
      const gear = new THREE.Group();
      [-1.4, 1.4].forEach((x) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.18, 8), darkMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.27, -0.65);
        gear.add(wheel);
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 5), darkMat);
        strut.position.set(x, 0.56, -0.65);
        gear.add(strut);
      });
      group.add(gear);
      return { group, spinners: [] };
    }

    _makeWingLoong(opts) {
      const group = new THREE.Group();
      const accent = opts.accent;
      const hull = this._standardMaterial(0xa9b5b3, 0.43, 0.48);
      const wingMat = this._standardMaterial(0xa2afac, 0.38, 0.55, { side: THREE.DoubleSide });
      const dark = this._standardMaterial(0x253338, 0.55, 0.42);
      const glass = this._standardMaterial(0x0b1b21, 0.85, 0.15, { emissive: 0x2e6570, emissiveIntensity: 0.15 });

      const fusGeo = new THREE.CylinderGeometry(0.34, 0.4, 7, 10);
      fusGeo.rotateX(Math.PI / 2);
      const fuselage = new THREE.Mesh(fusGeo, hull);
      fuselage.position.set(0, 1.8, 0);
      fuselage.castShadow = true;
      group.add(fuselage);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.2, 10), hull);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 1.8, 4.05);
      group.add(nose);
      const hump = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, TAU, 0, Math.PI / 2), glass);
      hump.scale.set(1, 0.5, 2.3);
      hump.position.set(0, 2.0, 1.4);
      group.add(hump);
      const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), dark);
      sensor.scale.set(1, 0.9, 1.2);
      sensor.position.set(0, 1.38, 2.95);
      group.add(sensor);

      const wingGeo = this._flyWingShape([
        [0, 1.15], [9.4, 0.5], [9.4, -0.6], [0, -1.2]
      ]);
      const wingR = new THREE.Mesh(wingGeo, wingMat);
      wingR.position.set(0, 1.86, 0);
      wingR.castShadow = true;
      group.add(wingR);
      const wingL = new THREE.Mesh(wingGeo, wingMat);
      wingL.scale.x = -1;
      wingL.position.set(0, 1.86, 0);
      group.add(wingL);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.1), wingMat);
      tail.position.set(0, 1.82, -3.2);
      group.add(tail);
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.lineTo(0.9, 0);
      finShape.lineTo(0.25, 2.3);
      finShape.lineTo(0, 2.3);
      finShape.closePath();
      [-0.55, 0.55].forEach((x) => {
        const fin = new THREE.Mesh(new THREE.ShapeGeometry(finShape), wingMat);
        fin.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
        fin.position.set(x, 1.85, -3.1);
        fin.rotation.z = x > 0 ? -0.18 : 0.18;
        group.add(fin);
      });

      const prop = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.05), dark);
        blade.position.y = 0.55;
        const arm = new THREE.Group();
        arm.rotation.z = (i / 3) * TAU;
        arm.add(blade);
        prop.add(arm);
      }
      prop.position.set(0, 1.8, -3.65);
      group.add(prop);

      const gear = new THREE.Group();
      [[-0.7, 2.2], [0.7, 2.2], [0, -2.4]].forEach((p, i) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 5), dark);
        strut.position.set(p[0], 1.05, p[1]);
        gear.add(strut);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 7), dark);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.6, p[1]);
        gear.add(wheel);
      });
      group.add(gear);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 3.8), opts.accentBasic(0.4, THREE.AdditiveBlending));
      trim.position.set(-0.4, 1.9, 0.3);
      group.add(trim);
      return { group, spinners: [], props: [prop] };
    }

    _makeHelicopter(opts) {
      const group = new THREE.Group();
      const accent = opts.accent;
      const hull = this._standardMaterial(0x536765, 0.5, 0.43);
      const dark = this._standardMaterial(0x232f31, 0.65, 0.36);
      const glass = this._standardMaterial(0x0a1a20, 0.9, 0.12, { emissive: 0x2b6772, emissiveIntensity: 0.17 });
      const accentMat = opts.accentBasic(0.5, THREE.AdditiveBlending);

      const body = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 10), hull);
      body.scale.set(1.1, 0.86, 2.0);
      body.position.set(0, 1.85, 0.2);
      body.castShadow = true;
      group.add(body);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), hull);
      nose.scale.set(1.05, 0.8, 1.3);
      nose.position.set(0, 1.65, 2.1);
      group.add(nose);
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8, 0, TAU, 0, Math.PI / 2), glass);
      cockpit.scale.set(1.0, 0.7, 1.4);
      cockpit.position.set(0, 2.2, 2.1);
      group.add(cockpit);

      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.46, 5.4, 8), hull);
      boom.rotation.x = Math.PI / 2;
      boom.position.set(0, 2.0, -3.7);
      group.add(boom);
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 1.35), hull);
      tailFin.position.set(0, 2.55, -6.1);
      tailFin.rotation.z = -0.08;
      group.add(tailFin);
      const tailRotor = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.06), dark);
        blade.position.y = 0.62;
        const arm = new THREE.Group();
        arm.rotation.z = (i / 4) * TAU;
        arm.add(blade);
        tailRotor.add(arm);
      }
      tailRotor.position.set(0.14, 2.4, -6.7);
      tailRotor.rotation.y = Math.PI / 2;
      group.add(tailRotor);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.9, 6), dark);
      mast.position.set(0, 2.95, 0.2);
      group.add(mast);
      const rotor = new THREE.Group();
      rotor.position.set(0, 3.38, 0.2);
      for (let i = 0; i < 5; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.055, 0.34), dark);
        blade.position.x = 3.7;
        const arm = new THREE.Group();
        arm.rotation.y = (i / 5) * TAU;
        arm.add(blade);
        rotor.add(arm);
      }
      const rotorDisc = new THREE.Mesh(
        new THREE.RingGeometry(6.8, 7.0, 48),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
      );
      rotorDisc.rotation.x = -Math.PI / 2;
      rotorDisc.position.y = 3.4;
      group.add(rotorDisc);
      group.add(rotor);

      const skids = new THREE.Group();
      [-1, 1].forEach((side) => {
        const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 5), dark);
        skid.rotation.x = Math.PI / 2;
        skid.position.set(side * 0.92, 0.45, 0.4);
        skids.add(skid);
        [-1.3, 1.4].forEach((z) => {
          const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5), dark);
          strut.position.set(side * 0.92, 0.87, z);
          strut.rotation.z = side * 0.3;
          skids.add(strut);
        });
      });
      group.add(skids);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 4.0), accentMat);
      stripe.position.set(-1.36, 1.85, 0);
      group.add(stripe);
      const stripe2 = stripe.clone();
      stripe2.position.x = 1.36;
      group.add(stripe2);

      this.spinners.push({ obj: rotor, axis: 'y', speed: 5.5 });
      this.spinners.push({ obj: tailRotor, axis: 'z', speed: 11 });
      this.rotators.push({ obj: rotorDisc, axis: 'y', speed: 0.1 });
      return { group, spinners: [] };
    }

    _buildGroundDefence() {
      const p = this.data.points.find((item) => item.id === 'hq9');
      if (!p) return;
      const root = new THREE.Group();
      root.position.set(p.position[0], p.position[1], p.position[2]);
      this.aircraftGroup.add(root);
      const visual = new THREE.Group();
      visual.rotation.y = p.heading || 0;
      root.add(visual);
      const glowMats = [];
      const accentBasic = (opacity, blending) => {
        const mat = new THREE.MeshBasicMaterial({
          color: p.accent,
          transparent: true,
          opacity,
          depthWrite: false,
          blending: blending || THREE.NormalBlending,
          toneMapped: false
        });
        glowMats.push({ mat, base: opacity, range: 0.35, prop: 'opacity' });
        return mat;
      };

      const army = this._standardMaterial(0x465b47, 0.35, 0.66);
      const armyDark = this._standardMaterial(0x1e2b24, 0.45, 0.55);
      const metal = this._standardMaterial(0x5c6662, 0.72, 0.34);
      const glass = this._standardMaterial(0x0a1719, 0.9, 0.12, { emissive: 0x2c4d43, emissiveIntensity: 0.15 });

      const truck = new THREE.Group();
      truck.position.y = 0.25;
      const base = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.9, 3.1), armyDark);
      base.position.y = 1.05;
      base.castShadow = true;
      truck.add(base);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.3, 2.95), army);
      cab.position.set(3.2, 2.2, 0);
      cab.castShadow = true;
      truck.add(cab);
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 2.3), glass);
      windshield.position.set(4.62, 2.7, 0);
      windshield.rotation.y = Math.PI / 2;
      truck.add(windshield);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.65, 2.8), army);
      bed.position.set(-1.6, 1.7, 0);
      truck.add(bed);

      const launcher = new THREE.Group();
      launcher.position.set(-1.8, 2.5, 0);
      launcher.rotation.z = -0.75;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.6, 2.4), metal);
      rail.position.y = 2.3;
      launcher.add(rail);
      const canisterMat = this._standardMaterial(0x59664e, 0.38, 0.54);
      for (let i = 0; i < 4; i++) {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 5.3, 10), canisterMat);
        can.position.set((i % 2 ? 0.4 : -0.4), 2.3, (Math.floor(i / 2) ? 0.6 : -0.6));
        can.rotation.x = 0.02;
        launcher.add(can);
      }
      launcher.rotation.z = -0.45;
      truck.add(launcher);

      const wheels = [[-3.3, 1.55], [3.2, 1.55], [-2.2, -1.55], [2.3, -1.55], [-3.3, -1.55], [-2.2, 1.55]];
      wheels.forEach((w) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.42, 10), armyDark);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(w[0], 0.72, w[1]);
        wheel.castShadow = true;
        truck.add(wheel);
      });
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffb25e, toneMapped: false }));
      light.position.set(4.2, 3.5, 0.9);
      truck.add(light);

      visual.add(truck);
      const radarGroup = new THREE.Group();
      radarGroup.position.set(p.position[0] < 0 ? 9 : -9, 0.2, 4.5);
      radarGroup.rotation.y = 0.7;
      const radarBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 2.4), armyDark);
      radarBase.position.y = 1.2;
      radarBase.castShadow = true;
      radarGroup.add(radarBase);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 3.2, 6), metal);
      mast.position.y = 3.1;
      radarGroup.add(mast);
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 2.0, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x536158, roughness: 0.55, metalness: 0.4, emissive: 0xff8a5c, emissiveIntensity: 0.05 })
      );
      panel.position.y = 4.6;
      panel.rotation.x = -0.1;
      radarGroup.add(panel);
      visual.add(radarGroup);
      this.radarGroupHQ = radarGroup;
      // 发射车 / 雷达车按约 12 m 车长缩略
      visual.scale.setScalar(0.3);
      p.labelHeight = 2.8;

      const padMat = new THREE.MeshStandardMaterial({ color: 0x2d3d38, roughness: 0.92, metalness: 0.08 });
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.05;
      root.add(pad);
      this._addPadCorners(p.position[0], p.position[2], 10.5, 7.5, 0xffa271, 0.24);

      this._registerHotspot(p, root, visual, {
        glowMats,
        hit: { w: 7, h: 4, d: 6, y: 2 },
        auraSize: 8,
        auraY: 0.3,
        auraOpacity: 0.18,
        markerY: p.labelHeight,
        beam: { width: 1.6, height: 4 },
        focusHeight: 1.2,
        scaleStrength: 0.02,
        lift: true
      });
    }

    _buildGate() {
      const p = this.data.points.find((item) => item.id === 'entrance');
      if (!p) return;
      const root = new THREE.Group();
      root.position.set(p.position[0], p.position[1], p.position[2]);
      this.detailGroup.add(root);
      const visual = new THREE.Group();
      root.add(visual);
      const glowMats = [];
      const accentBasic = (opacity, blending) => {
        const mat = new THREE.MeshBasicMaterial({
          color: p.accent,
          transparent: true,
          opacity,
          depthWrite: false,
          blending: blending || THREE.NormalBlending,
          toneMapped: false
        });
        glowMats.push({ mat, base: opacity, range: 0.35, prop: 'opacity' });
        return mat;
      };

      const frameMat = this._standardMaterial(0x31484c, 0.55, 0.42);
      const lightMat = new THREE.MeshBasicMaterial({ color: 0x7af5e6, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      glowMats.push({ mat: lightMat, base: 0.55, range: 0.35, prop: 'opacity' });
      [-15.5, 15.5].forEach((x) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 17, 3.2), frameMat);
        pylon.position.set(x, 8.5, 0);
        pylon.castShadow = true;
        visual.add(pylon);
        const inner = new THREE.Mesh(new THREE.BoxGeometry(0.12, 13.2, 2.1), lightMat);
        inner.position.set(x + (x < 0 ? 1.1 : -1.1), 8.0, 1.62);
        visual.add(inner);
        for (let i = 0; i < 4; i++) {
          const bracket = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 0.2), lightMat);
          bracket.position.set(x, 4.4 + i * 3, 1.72);
          visual.add(bracket);
        }
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(29, 2.2, 3.4), frameMat);
      beam.position.set(0, 16.8, 0);
      beam.castShadow = true;
      visual.add(beam);
      const lightBar = new THREE.Mesh(new THREE.BoxGeometry(23, 0.18, 0.2), lightMat);
      lightBar.position.set(0, 15.65, 1.72);
      visual.add(lightBar);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(25, 5.8),
        new THREE.MeshBasicMaterial({ map: this._gateSignTexture(), transparent: true, toneMapped: false })
      );
      sign.position.set(0, 11.4, 1.8);
      visual.add(sign);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(38, 0.28, 8.2), new THREE.MeshStandardMaterial({ color: 0x3c4d4e, roughness: 0.55, metalness: 0.35 }));
      canopy.position.set(0, 6.5, 0);
      canopy.castShadow = true;
      visual.add(canopy);
      const canopyGlow = new THREE.Mesh(new THREE.BoxGeometry(38.2, 0.08, 8.3), accentBasic(0.4, THREE.AdditiveBlending));
      canopyGlow.position.set(0, 6.34, 0);
      visual.add(canopyGlow);
      for (let i = -3; i <= 3; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 8), frameMat);
        rib.position.set(i * 5.2, 6.7, 0);
        visual.add(rib);
      }
      const portal = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 14),
        new THREE.MeshBasicMaterial({
          color: p.accent,
          transparent: true,
          opacity: 0.035,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      portal.position.set(0, 8, 0.1);
      visual.add(portal);

      // 入口构筑物同样按真实尺度缩略（宽约 90 m、高约 42 m）
      visual.scale.setScalar(0.55);
      p.labelHeight = 13;
      this._registerHotspot(p, root, visual, {
        glowMats,
        hit: { w: 24, h: 12, d: 7, y: 5.5 },
        auraSize: 15,
        auraY: 0.32,
        auraOpacity: 0.16,
        markerY: p.labelHeight,
        beam: { width: 6, height: 15, y: 12 },
        focusHeight: 5.5,
        scaleStrength: 0.008
      });
    }

    _buildFlightShow() {
      const p = this.data.points.find((item) => item.id === 'flight');
      if (!p) return;
      const root = new THREE.Group();
      root.position.set(p.position[0], p.position[1], p.position[2]);
      this.flightMarkerGroup.add(root);
      const glowMats = [];
      const accentBasic = (opacity, blending) => {
        const mat = new THREE.MeshBasicMaterial({
          color: p.accent,
          transparent: true,
          opacity,
          depthWrite: false,
          blending: blending || THREE.NormalBlending,
          toneMapped: false
        });
        glowMats.push({ mat, base: opacity, range: 0.3, prop: 'opacity' });
        return mat;
      };
      const core = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.tex.glow,
        color: p.accent,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      }));
      core.scale.set(14, 14, 1);
      root.add(core);
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(6.2 + i * 1.2, 0.055, 4, 72),
          accentBasic(0.5 - i * 0.1, THREE.AdditiveBlending)
        );
        ring.rotation.x = 1.0 + i * 0.7;
        ring.rotation.y = i * 0.7;
        root.add(ring);
        rings.push(ring);
      }
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 8, 42, 20, 1, true),
        new THREE.MeshBasicMaterial({
          color: p.accent,
          transparent: true,
          opacity: 0.018,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      beam.position.y = -21;
      root.add(beam);

      this._registerHotspot(p, root, root, {
        glowMats,
        hit: { w: 20, h: 20, d: 20, y: 0 },
        auraSize: 0,
        auraY: 0,
        auraOpacity: 0,
        markerY: p.labelHeight,
        beam: null,
        focusHeight: 0,
        scaleStrength: 0.04
      });
      const hs = this.byId.get(p.id);
      hs.flightRings = rings;
      hs.flightCore = core;
      hs.flightBeam = beam;

      // actual aerobatic formation
      this._buildFormation();
    }

    _buildFormation() {
      const formation = new THREE.Group();
      formation.visible = false;
      this.flightGroup.add(formation);
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-176, 36, 62),
        new THREE.Vector3(-92, 49, 108),
        new THREE.Vector3(38, 61, 98),
        new THREE.Vector3(172, 47, 30),
        new THREE.Vector3(126, 38, -76),
        new THREE.Vector3(0, 53, -98),
        new THREE.Vector3(-156, 43, -38)
      ], true, 'catmullrom', 0.12);
      this.flightPath = path;
      const colors = [0xf67469, 0xf5d68b, 0x67ddec, 0xf19abf, 0x7be0c1, 0xf1a766, 0xa9d3ff];
      const offsets = [
        [0, 0, 0],
        [-2.3, 0.05, -2.0],
        [2.3, 0.05, -2.0],
        [-4.6, 0.1, -4.0],
        [4.6, 0.1, -4.0],
        [-1.7, -0.8, -2.8],
        [1.7, -0.8, -2.8]
      ];
      const smokeColors = [0xf05d5d, 0xf0f1e6, 0x57d6ec, 0xf0c46f, 0xf05d5d, 0x57d6ec, 0xf0f1e6];
      offsets.forEach((offset, i) => {
        const jet = this._makeFlypastJet(colors[i], smokeColors[i]);
        jet.position.set(offset[0], offset[1], offset[2]);
        formation.add(jet);
        const trail = this._createTrail(smokeColors[i]);
        this.flightGroup.add(trail.line);
        this.flightGroup.add(trail.puffs);
        this._flight.jets.push({
          obj: jet,
          offset: new THREE.Vector3(offset[0], offset[1], offset[2]),
          trail,
          worldPos: new THREE.Vector3(),
          history: []
        });
      });
      formation.visible = false;
      this.flightFormation = formation;
      this._flight.group = formation;

      const ambient = new THREE.Group();
      ambient.visible = true;
      const makeBird = (x, y, z, s) => {
        const b = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: 0x0a171a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, toneMapped: false });
        const wingGeo = new THREE.BufferGeometry();
        wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0.25, -0.2, 0, 0, 0.2, 1, 0, 0], 3));
        const w = new THREE.Mesh(wingGeo, mat);
        w.position.set(0, 0, 0);
        b.add(w);
        b.position.set(x, y, z);
        b.scale.setScalar(s);
        b.userData.phase = Math.random() * TAU;
        return b;
      };
      for (let i = 0; i < 3; i++) {
        ambient.add(makeBird(80 + i * 22, 26 + i * 2, -38 - i * 10, 0.7));
      }
      this.flightMarkerGroup.add(ambient);
      this.ambientBirds = ambient;
    }

    _makeFlypastJet(bodyColor, smokeColor) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.54, 4.6, 8),
        new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.4, roughness: 0.4, emissive: bodyColor, emissiveIntensity: 0.05 })
      );
      body.rotation.x = Math.PI / 2;
      body.scale.y = 0.7;
      g.add(body);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.6, 8), new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.4, roughness: 0.4 }));
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 3.0;
      g.add(nose);
      const wingGeo = this._flyWingShape([[0.3, 1.2], [4.1, -0.7], [3.9, -1.2], [0.3, -1.6]]);
      const wing = new THREE.Mesh(wingGeo, new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide }));
      wing.position.y = 0.1;
      g.add(wing);
      const wingL = wing.clone();
      wingL.scale.x = -1;
      g.add(wingL);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 1.1), new THREE.MeshStandardMaterial({ color: 0xf0f5f1, metalness: 0.3, roughness: 0.5 }));
      fin.position.set(0, 0.5, -1.7);
      g.add(fin);
      const exhaust = new THREE.Mesh(
        new THREE.CircleGeometry(0.2, 8),
        new THREE.MeshBasicMaterial({ color: smokeColor, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      );
      exhaust.position.z = -2.35;
      exhaust.rotation.y = Math.PI;
      g.add(exhaust);
      const wingLightL = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 5, 4),
        new THREE.MeshBasicMaterial({ color: 0xff6b64, toneMapped: false })
      );
      wingLightL.position.set(-4.1, 0.12, -0.7);
      g.add(wingLightL);
      const wingLightR = wingLightL.clone();
      wingLightR.material = new THREE.MeshBasicMaterial({ color: 0x7dffd1, toneMapped: false });
      wingLightR.position.x = 4.1;
      g.add(wingLightR);
      // 与静态歼击机同一真实尺度：翼展约 13 m → 2.7 u
      g.scale.setScalar(0.33);
      return g;
    }

    _createTrail(color) {
      const max = 72;
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(max * 3);
      const colors = new Float32Array(max * 3);
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const line = new THREE.Line(geometry, mat);
      line.frustumCulled = false;
      line.visible = false;

      const puffGeo = new THREE.BufferGeometry();
      const puffPositions = new Float32Array(max * 3);
      const puffColors = new Float32Array(max * 3);
      puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPositions, 3));
      puffGeo.setAttribute('color', new THREE.BufferAttribute(puffColors, 3));
      const puffMat = new THREE.PointsMaterial({
        map: this.tex.glow,
        vertexColors: true,
        size: 1.45,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const puffs = new THREE.Points(puffGeo, puffMat);
      puffs.frustumCulled = false;
      puffs.visible = false;
      return {
        line,
        puffs,
        puffGeo,
        puffPositions,
        puffColors,
        geometry,
        positions,
        colors,
        max,
        baseColor: new THREE.Color(color)
      };
    }

    /* ======================================================================
       Hotspot registration / visual state
       ====================================================================== */
    _registerHotspot(data, root, visual, opts) {
      const hs = {
        data,
        root,
        visual,
        glowMats: opts.glowMats || [],
        glow: 0,
        targetGlow: 0,
        filtered: false,
        hitMesh: null,
        aura: null,
        auraMat: null,
        marker: null,
        markerMat: null,
        beam: null,
        beamMat: null,
        labelEl: null,
        labelHeight: data.labelHeight,
        focusHeight: opts.focusHeight || 2,
        scaleStrength: opts.scaleStrength || 0.02,
        lift: !!opts.lift,
        baseScale: visual.scale.x || 1,
        baseY: visual.position.y || 0,
        always: data.id === 'flight',
        index: this.hotspots.length
      };

      const hitGeo = new THREE.BoxGeometry(opts.hit.w, opts.hit.h, opts.hit.d);
      const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = opts.hit.y;
      hit.userData.hotspotId = data.id;
      hit.userData.hotspot = hs;
      root.add(hit);
      hs.hitMesh = hit;
      this.pickMeshes.push(hit);

      // corner-bracket hologram, shown on hover / selection
      const bracketPositions = [];
      const minY = Math.max(0.45, opts.hit.y - opts.hit.h / 2);
      const maxY = minY + opts.hit.h;
      const hw = opts.hit.w / 2;
      const hd = opts.hit.d / 2;
      const cornerLen = Math.min(5.2, Math.max(2.2, Math.min(opts.hit.w, opts.hit.d) * 0.22));
      const vertLen = Math.min(4.2, (maxY - minY) * 0.28);
      const pushSeg = (x1, y1, z1, x2, y2, z2) => {
        bracketPositions.push(x1, y1, z1, x2, y2, z2);
      };
      [-1, 1].forEach((sx) => {
        [-1, 1].forEach((sz) => {
          const x = sx * hw;
          const z = sz * hd;
          [minY, maxY].forEach((y) => {
            pushSeg(x, y, z, x - sx * cornerLen, y, z);
            pushSeg(x, y, z, x, y, z - sz * cornerLen);
          });
          pushSeg(x, minY, z, x, minY + vertLen, z);
          pushSeg(x, maxY, z, x, maxY - vertLen, z);
        });
      });
      const bracketGeo = new THREE.BufferGeometry();
      bracketGeo.setAttribute('position', new THREE.Float32BufferAttribute(bracketPositions, 3));
      const bracketMat = new THREE.LineBasicMaterial({
        color: data.accent,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false
      });
      const brackets = new THREE.LineSegments(bracketGeo, bracketMat);
      brackets.visible = false;
      root.add(brackets);
      hs.brackets = brackets;
      hs.bracketMat = bracketMat;

      if (opts.auraSize) {
        const haloSize = Math.max(opts.hit.w, opts.hit.d) * 0.95;
        const haloMat = new THREE.MeshBasicMaterial({
          map: this.tex.aura,
          color: data.accent,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          toneMapped: false
        });
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(haloSize, haloSize), haloMat);
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = opts.haloY != null ? opts.haloY : Math.max(4.2, data.labelHeight - 2.4);
        halo.visible = false;
        root.add(halo);
        hs.halo = halo;
        hs.haloMat = haloMat;

        const auraMat = new THREE.MeshBasicMaterial({
          map: this.tex.aura,
          color: data.accent,
          transparent: true,
          opacity: opts.auraOpacity == null ? 0.25 : opts.auraOpacity,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          toneMapped: false
        });
        const aura = new THREE.Mesh(new THREE.PlaneGeometry(opts.auraSize, opts.auraSize), auraMat);
        aura.rotation.x = -Math.PI / 2;
        aura.position.y = opts.auraY || 0.28;
        aura.userData.baseOpacity = auraMat.opacity;
        root.add(aura);
        hs.aura = aura;
        hs.auraMat = auraMat;
        this.rotators.push({ obj: aura, axis: 'z', speed: 0.02 + this.hotspots.length * 0.001 });
      }

      const markerMat = new THREE.SpriteMaterial({
        map: this.tex.marker,
        color: data.accent,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      });
      const marker = new THREE.Sprite(markerMat);
      marker.position.y = opts.markerY || data.labelHeight;
      marker.scale.set(2.7, 2.7, 1);
      root.add(marker);
      hs.marker = marker;
      hs.markerMat = markerMat;
      hs.markerBaseY = marker.position.y;

      const hoverGlowMat = new THREE.SpriteMaterial({
        map: this.tex.glow,
        color: data.accent,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      });
      const hoverGlow = new THREE.Sprite(hoverGlowMat);
      hoverGlow.position.y = opts.markerY || data.labelHeight;
      hoverGlow.scale.set(10, 10, 1);
      hoverGlow.visible = false;
      root.add(hoverGlow);
      hs.hoverGlow = hoverGlow;
      hs.hoverGlowMat = hoverGlowMat;
      if (hoverGlow.parent) hoverGlow.parent.remove(hoverGlow);
      hs.hoverGlow = null;
      hs.hoverGlowMat = null;
      if (hs.halo && hs.halo.parent) hs.halo.parent.remove(hs.halo);
      hs.halo = null;
      hs.haloMat = null;

      if (false && opts.beam) {
        const beamMat = new THREE.SpriteMaterial({
          map: this.tex.beam,
          color: data.accent,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false
        });
        const beam = new THREE.Sprite(beamMat);
        beam.scale.set(opts.beam.width, opts.beam.height, 1);
        beam.position.y = opts.beam.y != null ? opts.beam.y : opts.beam.height * 0.5 + 0.4;
        root.add(beam);
        hs.beam = beam;
        hs.beamMat = beamMat;
      }

      root.userData.hotspotId = data.id;
      this.hotspots.push(hs);
      this.byId.set(data.id, hs);
      return hs;
    }

    /* ======================================================================
       Labels / filtering
       ====================================================================== */
    _createLabels() {
      if (!this.labelLayer) return;
      this.hotspots.forEach((hs) => {
        const dataIndex = Math.max(0, this.data.points.findIndex((p) => p.id === hs.data.id));
        const el = document.createElement('div');
        el.className = 'world-label';
        if (hs.data.id === 'flight') el.classList.add('is-always');
        el.style.setProperty('--wl-accent', hs.data.accent);
        el.dataset.id = hs.data.id;
        el.classList.add('wl-cat-' + hs.data.category);
        el.innerHTML = `
          <span class="wl-target" aria-hidden="true"><i></i></span>
          <span class="wl-body">
            <i class="wl-dot"></i>
            <span class="wl-no">${String(dataIndex + 1).padStart(2, '0')}</span>
            <span class="wl-name">${hs.data.name}</span>
          </span>`;
        el.addEventListener('pointerdown', (e) => e.stopPropagation());
        el.addEventListener('pointerenter', (e) => {
          if (e.pointerType !== 'mouse') return;
          this.mouseX = e.clientX;
          this.mouseY = e.clientY;
          this._setHover(hs.data.id);
        });
        el.addEventListener('pointerleave', (e) => {
          if (e.pointerType !== 'mouse') return;
          this._setHover(null);
        });
        el.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.onPick(hs.data.id, { pointerType: 'label' });
        });
        this.labelLayer.appendChild(el);
        hs.labelEl = el;
        hs.labelWidth = hs.data.id === 'flight' ? 118 : 44;
      });
    }

    setActive(id) {
      this.wake();
      this.activeId = id || null;
      if (this._flight.active && this._flight.cameraFollow && id !== 'flight') {
        this._flight.cameraFollow = false;
      }
      this._syncLabelClasses();
      this._syncFlightMarker();
    }

    _syncFlightMarker() {
      const hs = this.byId.get('flight');
      if (!hs) return;
      const show = this.mode === '3d' && !this._flight.active && !hs.filtered && (
        !this.activeId || this.activeId === 'flight' || this.hoverId === 'flight'
      );
      if (hs.flightRings) hs.flightRings.forEach((ring) => { ring.visible = show; });
      if (hs.flightCore) hs.flightCore.visible = show;
      if (hs.flightBeam) hs.flightBeam.visible = false;
      if (hs.marker) hs.marker.visible = show && this.mode === '3d' && !hs.filtered;
    }

    setFilter(fn) {
      this.filterFn = typeof fn === 'function' ? fn : null;
      this._applyFilter();
    }

    _applyFilter() {
      this.hotspots.forEach((hs) => {
        const show = !this.filterFn || this.filterFn(hs.data);
        hs.filtered = !show;
        hs.hitMesh.visible = show;
        if (hs.marker) hs.marker.visible = show && this.mode === '3d';
        if (hs.labelEl) {
          hs.labelEl.classList.toggle('is-dimmed', !show);
        }
        if (!show) {
          hs.targetGlow = 0;
        }
      });
      this._syncFlightMarker();
    }

    setHoverEnabled(enabled) {
      this.hoverEnabled = !!enabled;
      if (!this.hoverEnabled) this._setHover(null);
    }

    _syncLabelClasses() {
      this.hotspots.forEach((hs) => {
        if (!hs.labelEl) return;
        const isActive = hs.data.id === this.activeId;
        const isHover = hs.data.id === this.hoverId;
        hs.labelEl.classList.toggle('is-active', isActive);
        hs.labelEl.classList.toggle('is-hovered', isHover);
        hs.labelEl.classList.toggle('is-always', hs.always && !hs.filtered);
      });
    }

    /* ======================================================================
       Camera / view modes
       ====================================================================== */
    _renderOrbitCamera() {
      const o = this.orbit;
      const sp = Math.sin(o.phi);
      this.camera.position.set(
        o.target.x + o.radius * sp * Math.sin(o.theta),
        o.target.y + o.radius * Math.cos(o.phi),
        o.target.z + o.radius * sp * Math.cos(o.theta)
      );
      this.camera.lookAt(o.target);
      this.camera.updateProjectionMatrix();
      if (this._viewShift) {
        // 竖屏详情面板占据下半屏时，把镜头画面整体上移
        this.camera.projectionMatrix.elements[9] += this._viewShift;
        this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
      }
    }

    setViewShift(value) {
      this._viewShift = clamp(value || 0, -0.6, 0.6);
      this._renderOrbitCamera();
    }

    _isMapRotated() {
      return this.mode === '2d' && this._viewportAspect() < 0.88;
    }

    _baseHalfHeight() {
      const aspect = this._viewportAspect();
      if (this.mode === '2d') {
        if (this._isMapRotated()) {
          // 旋转后：世界 x（图幅长边）映射到屏幕纵向
          return Math.max(PLAN_W / 2 * 1.04, (PLAN_D / 2 * 1.08) / aspect);
        }
        return Math.max(PLAN_D / 2 * 1.08, (PLAN_W / 2 * 1.06) / aspect);
      }
      return Math.max(104, 136 / aspect);
    }

    _syncMapRotationClass() {
      if (!document.body) return;
      const rotated = this._isMapRotated();
      document.body.classList.toggle('map-rotated', rotated);
      if (this.ortho) {
        this.ortho.up.set(rotated ? 1 : 0, 0, rotated ? 0 : -1);
      }
    }

    _resizeOrtho(instant) {
      const aspect = this._viewportAspect();
      if (!this.mapState) {
        this.mapState = {
          zoom: 1,
          zoomGoal: 1,
          center: new THREE.Vector2(0, 0),
          centerGoal: new THREE.Vector2(0, 0)
        };
      }
      if (instant) {
        this.mapState.zoom = this.mapState.zoomGoal;
        this.mapState.center.copy(this.mapState.centerGoal);
      }
      const halfH = this._baseHalfHeight() * this.mapState.zoom;
      const halfW = halfH * aspect;
      this.ortho.left = -halfW;
      this.ortho.right = halfW;
      this.ortho.top = halfH;
      this.ortho.bottom = -halfH;
      this._syncMapRotationClass();
      this.ortho.position.set(this.mapState.center.x, 320, this.mapState.center.y);
      this.ortho.lookAt(this.mapState.center.x, 0, this.mapState.center.y);
      this.ortho.updateProjectionMatrix();
    }

    _updateCamera(dt) {
      if (this.mode === '3d') {
        const o = this.orbit;
        const intro = !this.reducedMotion && performance.now() - this._introStart < this.introDuration;
        const speed = intro ? (this.isHandheld ? 2.2 : 1.35) : 7.5;
        o.theta = damp(o.theta, o.goalTheta, speed, dt);
        o.phi = damp(o.phi, o.goalPhi, speed, dt);
        o.radius = damp(o.radius, o.goalRadius, speed * 0.9, dt);
        o.target.x = damp(o.target.x, o.goalTarget.x, speed, dt);
        o.target.y = damp(o.target.y, o.goalTarget.y, speed, dt);
        o.target.z = damp(o.target.z, o.goalTarget.z, speed, dt);
        this._renderOrbitCamera();
      } else {
        const m = this.mapState;
        m.zoom = damp(m.zoom, m.zoomGoal, 8, dt);
        m.center.x = damp(m.center.x, m.centerGoal.x, 8, dt);
        m.center.y = damp(m.center.y, m.centerGoal.y, 8, dt);
        if (!this._orthoDirty || Math.abs(this._lastMapZoom - m.zoom) > 0.0002) {
          const aspect = this._viewportAspect();
          const halfH = this._baseHalfHeight() * m.zoom;
          const halfW = halfH * aspect;
          this.ortho.left = -halfW;
          this.ortho.right = halfW;
          this.ortho.top = halfH;
          this.ortho.bottom = -halfH;
          this._syncMapRotationClass();
          this.ortho.position.set(m.center.x, 320, m.center.y);
          this.ortho.lookAt(m.center.x, 0, m.center.y);
          this.ortho.updateProjectionMatrix();
          this._lastMapZoom = m.zoom;
        } else {
          this.ortho.position.set(m.center.x, 320, m.center.y);
          this.ortho.lookAt(m.center.x, 0, m.center.y);
        }
      }
    }

    viewFlight() {
      this.wake();
      if (this.mode !== '3d') return;
      const t = this._flight.phase % 1;
      const p = this.flightPath ? this.flightPath.getPointAt(t) : new THREE.Vector3(0, 42, -6);
      this._flight.cameraFollow = true;
      this.orbit.goalTheta = -0.66;
      this.orbit.goalPhi = 1.3;
      this.orbit.goalRadius = 30;
      this.orbit.goalTarget.set(p.x, p.y + 0.9, p.z);
    }

    focusById(id, options) {
      this.wake();
      const hs = this.byId.get(id);
      if (!hs) return;
      const p = hs.data;
      const aspect = this._viewportAspect();
      const closeUp = p.category === 'aircraft' || p.category === 'defense';
      const focusScale = closeUp ? (aspect < 1.05 ? 1.15 : 1) : (p.category === 'pavilion' ? (aspect < 1.05 ? 1.25 : 1) : (aspect < 0.7 ? 1.95 : aspect < 1.05 ? 1.4 : 1));
      const cam = p.camera || {};
      if (this.mode === '3d') {
        this.orbit.goalTarget.set(
          hs.root.position.x,
          hs.root.position.y + hs.focusHeight * 0.45,
          hs.root.position.z
        );
        this.orbit.goalRadius = clamp((cam.radius || 100) * focusScale, 8, 460);
        this.orbit.goalPhi = cam.phi || 0.95;
        if (cam.theta != null) this.orbit.goalTheta = cam.theta;
        else this.orbit.goalTheta = p.category === 'pavilion' ? -0.6 : this.orbit.theta;
        this.orbit.goalPhi = clamp(this.orbit.goalPhi, 0.28, 1.28);
      } else {
        const zoom = this._isMapRotated() ? 0.5 : (aspect < 0.75 ? 0.68 : 0.56);
        this.mapState.centerGoal.set(hs.root.position.x, hs.root.position.z);
        this.mapState.zoomGoal = zoom;
      }
      this._lastInteract = performance.now();
    }

    resetView() {
      this.wake();
      this.activeId = null;
      this._syncLabelClasses();
      this._syncFlightMarker();
      if (this.mode === '3d') {
        const goals = this._defaultCameraGoals();
        this.orbit.goalTheta = goals.theta;
        this.orbit.goalPhi = goals.phi;
        this.orbit.goalRadius = goals.radius;
        this.orbit.goalTarget.copy(goals.target);
      } else {
        this.mapState.centerGoal.set(0, 0);
        this.mapState.zoomGoal = 1;
        this._resizeOrtho(true);
      }
    }

    setTheme(theme, immediate) {
      const next = theme === 'day' ? 'day' : 'night';
      if (this.theme === next && !immediate) return;
      this.theme = next;
      this.themeTarget = next === 'night' ? 1 : 0;
      this.themeAnimating = !immediate && Math.abs(this.themeProgress - this.themeTarget) > 0.002;
      if (immediate) {
        this.themeProgress = this.themeTarget;
        this._applyThemeEnv();
      }
      this._updateNightVisibility(this.theme === 'night');
      this.wake();
      return this.theme;
    }

    _applyThemeEnv() {
      if (!this.renderer) return;
      const t = clamp(this.themeProgress, 0, 1);
      const d = THEMES.day;
      const n = THEMES.night;
      const mix = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), t);
      const lerp = (a, b) => a + (b - a) * t;
      if (this.skyUniforms) {
        this.skyUniforms.uTop.value.copy(mix(d.skyTop, n.skyTop));
        this.skyUniforms.uHorizon.value.copy(mix(d.skyHorizon, n.skyHorizon));
        this.skyUniforms.uBottom.value.copy(mix(d.skyBottom, n.skyBottom));
        this.skyUniforms.uSun.value.copy(mix(d.sun, n.sun));
      }
      if (this.oceanUniforms) {
        this.oceanUniforms.uDeep.value.copy(mix(d.oceanDeep, n.oceanDeep));
        this.oceanUniforms.uShallow.value.copy(mix(d.oceanShallow, n.oceanShallow));
        this.oceanUniforms.uSun.value.copy(mix(d.oceanSun, n.oceanSun));
      }
      if (this.scene.fog) {
        this.scene.fog.color.copy(mix(d.fog, n.fog));
        this.scene.fog.density = lerp(d.fogDensity, n.fogDensity);
      }
      if (this.scene.background && this.scene.background.isColor) this.scene.background.copy(mix(d.background, n.background));
      if (this.hemi) {
        this.hemi.color.copy(mix(d.hemiSky, n.hemiSky));
        this.hemi.groundColor.copy(mix(d.hemiGround, n.hemiGround));
        this.hemi.intensity = lerp(d.hemi, n.hemi);
      }
      if (this.ambient) {
        this.ambient.color.copy(mix(d.ambient, n.ambient));
        this.ambient.intensity = lerp(d.ambientInt, n.ambientInt);
      }
      if (this.sun) {
        this.sun.color.copy(mix(d.sunColor, n.sunColor));
        this.sun.intensity = lerp(d.sunInt, n.sunInt);
      }
      if (this.fill) {
        this.fill.color.copy(mix(d.fill, n.fill));
        this.fill.intensity = lerp(d.fillInt, n.fillInt);
      }
      if (this.rim) {
        this.rim.color.copy(mix(d.rim, n.rim));
        this.rim.intensity = lerp(d.rimInt, n.rimInt);
      }
      if (this.stars) this.stars.material.opacity = lerp(d.stars, n.stars);
      if (this.sunSprite) {
        this.sunSprite.material.color.copy(mix(d.sunSprite, n.sunSprite));
        this.sunSprite.material.opacity = lerp(d.sunOpacity, n.sunOpacity);
        const s = lerp(d.sunScale, n.sunScale);
        this.sunSprite.scale.set(s, s, 1);
      }
      this.accentLights.forEach((light) => {
        light.intensity = light.userData.baseIntensity * lerp(d.accent, n.accent);
      });
      this.renderer.toneMappingExposure = lerp(d.exposure, n.exposure);
      const warmAccent = new THREE.Color(0xffc47d);
      this.hallAccentMats.forEach((item) => {
        item.mat.color.copy(item.baseColor).lerp(warmAccent, t);
        item.mat.opacity = item.baseOpacity + (Math.min(1, item.baseOpacity + 0.32) - item.baseOpacity) * t;
      });
      const warmGlass = new THREE.Color(0xffb46a);
      this.hallGlassMats.forEach((item) => {
        item.mat.emissive.copy(item.baseEmissive).lerp(warmGlass, t);
        item.mat.emissiveIntensity = item.baseIntensity + (0.62 - item.baseIntensity) * t;
      });
      this._updateNightVisibility(this.theme === 'night' && t > 0.35);
    }

    _updateNightVisibility(show) {
      if (this.nightGroup) this.nightGroup.visible = !!show;
      this.nightMeshes.forEach((o) => { o.visible = !!show; });
      this.navGroups.forEach((g) => { g.visible = !!show; });
      if (this.backgroundNav) this.backgroundNav.visible = !!show;
      if (this.runwayEdgeLights) this.runwayEdgeLights.material.opacity = show ? 0.9 : 0.18;
      if (this.runwayNightLights) this.runwayNightLights.visible = !!show;
      if (this.coastLights) this.coastLights.material.opacity = show ? 0.85 : 0.25;
      if (this.lampGlowPoints) this.lampGlowPoints.material.opacity = show ? 0.9 : 0.35;
      document.body.classList.toggle('is-night', !!show);
    }

    _updateTheme(dt) {
      if (!this.themeAnimating) return;
      this.themeProgress = damp(this.themeProgress, this.themeTarget, 5.2, dt);
      if (Math.abs(this.themeProgress - this.themeTarget) < 0.002) {
        this.themeProgress = this.themeTarget;
        this.themeAnimating = false;
      }
      this._applyThemeEnv();
    }
    setMode(mode, immediate, options) {
      this.wake();
      if (mode !== '2d' && mode !== '3d') return;
      this.mode = mode;
      this._setSceneMode(mode, immediate);
      const focusActive = !options || options.focusActive !== false;
      if (focusActive && this.activeId) {
        const hs = this.byId.get(this.activeId);
        if (hs) {
          this.focusById(this.activeId);
        }
      } else if (mode === '2d') {
        this.mapState.centerGoal.set(0, 0);
        this.mapState.zoomGoal = 1;
        this._resizeOrtho(true);
      } else {
        const goals = this._defaultCameraGoals();
        this.orbit.goalTheta = goals.theta;
        this.orbit.goalPhi = goals.phi;
        this.orbit.goalRadius = goals.radius;
        this.orbit.goalTarget.copy(goals.target);
      }
      this._syncLabelClasses();
      this._syncFlightMarker();
    }

    _setSceneMode(mode, immediate) {
      const is3d = mode === '3d';
      if (this.skyGroup) this.skyGroup.visible = is3d;
      if (this.sceneryGroup) this.sceneryGroup.visible = is3d;
      if (this.runwayGroup) this.runwayGroup.visible = is3d;
      if (this.mapTint) this.mapTint.visible = !is3d;
      if (this.blueprintGroup) this.blueprintGroup.visible = !is3d;
      if (this.planHallsGroup) this.planHallsGroup.visible = is3d;
      if (this.aircraftGroup) this.aircraftGroup.visible = is3d;
      if (this.detailGroup) this.detailGroup.visible = is3d;
      if (this.planMapMat) {
        if (is3d) this.planMapMat.color.setRGB(1.22, 1.22, 1.22);
        else this.planMapMat.color.setRGB(1, 1, 1);
      }
      if (this.flightMarkerGroup) this.flightMarkerGroup.visible = is3d;
      if (this.flightGroup) this.flightGroup.visible = is3d && this._flight.active;
      if (this.ambientBirds) this.ambientBirds.visible = is3d && !this._flight.active;
      if (this.particles3D) this.particles3D.visible = is3d;
      this.hotspots.forEach((hs) => {
        if (hs.marker) hs.marker.visible = is3d && !hs.filtered;
        if (hs.beam) hs.beam.visible = is3d;
        if (hs.flightRings) hs.flightRings.forEach((ring) => { ring.visible = is3d; });
        if (hs.flightCore) hs.flightCore.visible = is3d;
        if (hs.flightBeam) hs.flightBeam.visible = false;
      });
      if (this.scene) {
        this.scene.fog = is3d ? this.fog : null;
        this.scene.background = new THREE.Color(is3d ? 0x061219 : 0x06141b);
      }
      if (this.sun) {
        this.sun.intensity = is3d ? 1.02 : 1.32;
        this.hemi.intensity = is3d ? 0.3 : 0.68;
        this.ambient.intensity = is3d ? 0.22 : 0.54;
      }
      if (this.renderer) {
        this.renderer.shadowMap.enabled = is3d && !this.isMobile;
        if (is3d && !this.isMobile) this.renderer.shadowMap.needsUpdate = true;
      }
      if (this.sun) this.sun.castShadow = is3d && !this.isMobile;
      this.renderer.toneMappingExposure = is3d ? 0.98 : 1.02;
      if (!is3d) {
        this._resizeOrtho(true);
        this._resizeOrtho(false);
      } else {
        this._resizeOrtho(false);
      }
      this._applyFilter();
      this._syncLabelClasses();
      this._syncFlightMarker();
    }

    /* ======================================================================
       Flight performance
       ====================================================================== */
    startFlight() {
      this.wake();
      if (this._flight.active) return;
      this._flight.active = true;
      this._flight.phase = 0.16;
      this._flight.cameraFollow = false;
      this._flight.group.visible = this.mode === '3d';
      this._flight.trailsVisible = true;
      this.flightGroup.visible = this.mode === '3d';
      this.ambientBirds.visible = false;
      this.flightMarkerGroup.visible = false;
      this._flight.jets.forEach((j) => {
        j.history = [];
        j.trail.line.visible = false;
        j.trail.puffs.visible = false;
      });
      this.byId.get('flight').targetGlow = 0;
      this.hotspots.forEach((hs) => {
        if (hs.flightRings) hs.flightRings.forEach((ring) => { ring.visible = this.mode === '3d'; });
      });
      if (this._flight.beam) this._flight.beam.visible = true;
      this._syncFlightMarker();
    }

    stopFlight() {
      this.wake();
      if (!this._flight.active) return;
      const wasFollowing = this._flight.cameraFollow;
      this._flight.active = false;
      this._flight.cameraFollow = false;
      this.flightGroup.visible = false;
      this._flight.group.visible = false;
      this.ambientBirds.visible = this.mode === '3d';
      this.flightMarkerGroup.visible = this.mode === '3d';
      this._flight.jets.forEach((j) => {
        j.history = [];
        j.trail.line.visible = false;
        j.trail.puffs.visible = false;
      });
      if (wasFollowing) {
        const goals = this._defaultCameraGoals();
        this.orbit.goalTheta = goals.theta;
        this.orbit.goalPhi = goals.phi;
        this.orbit.goalRadius = goals.radius;
        this.orbit.goalTarget.copy(goals.target);
      }
      this._syncFlightMarker();
    }

    toggleFlight() {
      if (this._flight.active) {
        this.stopFlight();
        return false;
      }
      this.startFlight();
      return true;
    }

    isFlightActive() {
      return this._flight.active;
    }

    _updateFlight(dt) {
      if (!this.ambientBirds) return;
      if (!this._flight.active) {
        this.ambientBirds.visible = this.mode === '3d';
        this.ambientBirds.children.forEach((b) => {
          const t = this.time * 0.05 + b.userData.phase;
          b.position.x = 60 + Math.sin(t) * 55;
          b.position.z = -40 + Math.cos(t * 0.7) * 26;
          b.position.y = 28 + Math.sin(t * 1.3) * 2;
          b.rotation.y = Math.atan2(Math.cos(t), Math.sin(t)) + Math.PI;
        });
        return;
      }
      this._flight.phase += dt * 0.017;
      const t = this._flight.phase % 1;
      const pos = this.flightPath.getPointAt(t);
      const tangent = this.flightPath.getTangentAt(t).normalize();
      this.flightFormation.position.copy(pos);
      this.flightFormation.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      const bank = Math.sin(t * TAU * 2) * 0.1;
      this.flightFormation.rotateZ(bank);
      this._flight.group.visible = this.mode === '3d';
      this.flightGroup.visible = this.mode === '3d';

      if (this._flight.cameraFollow && this.mode === '3d') {
        this.orbit.goalTarget.set(pos.x, pos.y + 0.9, pos.z);
        this.orbit.goalPhi = 1.3;
        this.orbit.goalRadius = 30;
      }

      this._flight.jets.forEach((j, idx) => {
        j.obj.getWorldPosition(j.worldPos);
        if (j.history.length === 0) {
          for (let k = 0; k < j.trail.max; k++) j.history.push(j.worldPos.clone());
        }
        const last = j.history[j.history.length - 1];
        if (j.worldPos.distanceToSquared(last) > 0.36) {
          j.history.push(j.worldPos.clone());
          if (j.history.length > j.trail.max) j.history.shift();
        }
        this._updateTrail(j, idx);
      });
      this._flight.jets.forEach((j) => {
        if (j.trail.line.parent !== this.flightGroup) this.flightGroup.add(j.trail.line);
        if (j.trail.puffs.parent !== this.flightGroup) this.flightGroup.add(j.trail.puffs);
      });
    }

    _updateTrail(jet, idx) {
      const trail = jet.trail;
      const hist = jet.history;
      if (!this._flight.active || hist.length < 2) {
        trail.line.visible = false;
        trail.puffs.visible = false;
        return;
      }
      trail.line.visible = this.mode === '3d';
      trail.puffs.visible = this.mode === '3d';
      const max = trail.max;
      const positions = trail.positions;
      const colors = trail.colors;
      const puffPositions = trail.puffPositions;
      const puffColors = trail.puffColors;
      const base = trail.baseColor;
      for (let i = 0; i < max; i++) {
        const p = hist[Math.min(i, hist.length - 1)];
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        puffPositions[i * 3] = p.x;
        puffPositions[i * 3 + 1] = p.y;
        puffPositions[i * 3 + 2] = p.z;
        const fade = Math.pow(i / (max - 1), 1.25) * 0.82;
        colors[i * 3] = base.r * fade;
        colors[i * 3 + 1] = base.g * fade;
        colors[i * 3 + 2] = base.b * fade;
        puffColors[i * 3] = base.r * fade * 0.85;
        puffColors[i * 3 + 1] = base.g * fade * 0.85;
        puffColors[i * 3 + 2] = base.b * fade * 0.85;
      }
      trail.geometry.attributes.position.needsUpdate = true;
      trail.geometry.attributes.color.needsUpdate = true;
      trail.puffGeo.attributes.position.needsUpdate = true;
      trail.puffGeo.attributes.color.needsUpdate = true;
      trail.geometry.setDrawRange(0, max);
      trail.puffGeo.setDrawRange(0, max);
      trail.line.visible = this.mode === '3d';
      trail.puffs.visible = this.mode === '3d';
    }

    /* ======================================================================
       2D blueprint scene
       ====================================================================== */
    _buildBlueprintScene() {
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(1000, 1000),
        new THREE.MeshBasicMaterial({ map: this.tex.blueprintGrid, color: 0x8db9bf, toneMapped: false })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -1.8;
      this.blueprintGroup.add(floor);

      const boundaryMat = new THREE.LineBasicMaterial({ color: 0x4fbfce, transparent: true, opacity: 0.28, toneMapped: false });
      const pts = [
        new THREE.Vector3(-132, 0.15, -86), new THREE.Vector3(132, 0.15, -86),
        new THREE.Vector3(132, 0.15, -86), new THREE.Vector3(132, 0.15, 93),
        new THREE.Vector3(132, 0.15, 93), new THREE.Vector3(-132, 0.15, 93),
        new THREE.Vector3(-132, 0.15, 93), new THREE.Vector3(-132, 0.15, -86)
      ];
      const boundary = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), boundaryMat);
      this.blueprintGroup.add(boundary);

      const cornerMat = new THREE.LineBasicMaterial({ color: 0x8ff5ff, transparent: true, opacity: 0.65, toneMapped: false });
      const cornerPts = [];
      const corners = [[-132, -86], [132, -86], [132, 93], [-132, 93]];
      corners.forEach((c) => {
        const sx = c[0] < 0 ? 1 : -1;
        const sz = c[1] < 0 ? 1 : -1;
        cornerPts.push(new THREE.Vector3(c[0], 0.2, c[1]), new THREE.Vector3(c[0] + sx * 13, 0.2, c[1]));
        cornerPts.push(new THREE.Vector3(c[0], 0.2, c[1]), new THREE.Vector3(c[0], 0.2, c[1] + sz * 13));
      });
      this.blueprintGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cornerPts), cornerMat));

      const dashMat = new THREE.LineDashedMaterial({
        color: 0x68e6ef,
        transparent: true,
        opacity: 0.62,
        dashSize: 5,
        gapSize: 3.3,
        toneMapped: false
      });
      const route = this._makeRouteLine([
        new THREE.Vector3(0, 0.32, 78),
        new THREE.Vector3(0, 0.32, 30),
        new THREE.Vector3(0, 0.32, -40),
        new THREE.Vector3(0, 0.32, -76)
      ], dashMat);
      this.blueprintGroup.add(route);
      const cross = this._makeRouteLine([
        new THREE.Vector3(-70, 0.32, 21),
        new THREE.Vector3(0, 0.32, 21),
        new THREE.Vector3(70, 0.32, 21)
      ], dashMat);
      this.blueprintGroup.add(cross);
      const cross2 = this._makeRouteLine([
        new THREE.Vector3(-70, 0.32, -33),
        new THREE.Vector3(0, 0.32, -33),
        new THREE.Vector3(70, 0.32, -33)
      ], dashMat);
      this.blueprintGroup.add(cross2);

      const pulse = new THREE.Mesh(
        new THREE.CircleGeometry(1.1, 20),
        new THREE.MeshBasicMaterial({ color: 0xffd893, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      );
      pulse.rotation.x = -Math.PI / 2;
      pulse.position.set(0, 0.45, 70);
      this.blueprintGroup.add(pulse);
      this.tourPulse = pulse;
      this.tourPulseT = 0;

      const north = new THREE.Group();
      north.position.set(120, 0.3, 82);
      const nMat = new THREE.MeshBasicMaterial({ color: 0x70ecf2, transparent: true, opacity: 0.5, toneMapped: false });
      const n1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 13), nMat);
      north.add(n1);
      const n2 = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.02, 0.4), nMat);
      north.add(n2);
      this.blueprintGroup.add(north);
    }

    _makeRouteLine(points, mat) {
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      return line;
    }

    /* ======================================================================
       Interaction
       ====================================================================== */
    _bindEvents() {
      this._onPointerDown = this._onPointerDown.bind(this);
      this._onPointerMove = this._onPointerMove.bind(this);
      this._onPointerUp = this._onPointerUp.bind(this);
      this._onPointerLeave = this._onPointerLeave.bind(this);
      this._onWheel = this._onWheel.bind(this);
      this._onResize = this._onResize.bind(this);

      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerup', this._onPointerUp);
      this.canvas.addEventListener('pointercancel', this._onPointerUp);
      this.canvas.addEventListener('pointerleave', this._onPointerLeave);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
      this._onVisibility = () => { if (!document.hidden) this.wake(); };
      document.addEventListener('visibilitychange', this._onVisibility);
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('resize', this._onResize);
      window.addEventListener('orientationchange', this._onResize);
    }

    _pointerPos(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        nx: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        ny: -((e.clientY - rect.top) / rect.height) * 2 + 1
      };
    }

    _onPointerDown(e) {
      if (!this.ready) return;
      this.wake();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this._flight.active) this._flight.cameraFollow = false;
      this._lastInteract = performance.now();
      const p = this._pointerPos(e);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      this._setHover(null);
      if (this.pointers.size === 1) {
        this.dragging = true;
        this.dragState = {
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          moved: false,
          time: performance.now()
        };
        this.tapCandidate = e;
        document.body.classList.add('dragging');
      } else if (this.pointers.size === 2) {
        this.tapCandidate = null;
        this.dragState = null;
        const arr = Array.from(this.pointers.values());
        this.pinch = {
          distance: Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y)
        };
      }
    }

    _onPointerMove(e) {
      if (!this.ready) return;
      const isMouse = e.pointerType === 'mouse';
      if (isMouse) {
        this.mouseInside = true;
        this.mouseX = e.clientX;
        this.mouseY = e.clientY;
      }
      const tracked = this.pointers.get(e.pointerId);
      if (!tracked) {
        if (isMouse) this._updateMousePointer(e);
        return;
      }
      tracked.x = e.clientX;
      tracked.y = e.clientY;

      if (this.pointers.size === 2) {
        const arr = Array.from(this.pointers.values());
        const dist = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
        if (this.pinch && this.pinch.distance > 0) {
          const ratio = dist / this.pinch.distance;
          if (this.mode === '3d') {
            this.orbit.goalRadius = clamp(this.orbit.goalRadius / ratio, 10, 900);
          } else {
            this.mapState.zoomGoal = clamp(this.mapState.zoomGoal / ratio, 0.42, 2.5);
          }
          this.pinch.distance = dist;
        }
        return;
      }

      if (!this.dragState || this.dragState.id !== e.pointerId) return;
      const d = this.dragState;
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      if (Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) > 7) {
        d.moved = true;
      }
      if (!d.moved) return;
      this._setHover(null);
      if (this.mode === '3d') {
        this.orbit.goalTheta -= dx * 0.0046;
        this.orbit.goalPhi = clamp(this.orbit.goalPhi - dy * 0.0036, 0.24, 1.3);
      } else {
        const ppu = (this.ortho.top - this.ortho.bottom) / window.innerHeight;
        if (this._isMapRotated()) {
          this.mapState.centerGoal.x = clamp(this.mapState.centerGoal.x + dy * ppu, -150, 150);
          this.mapState.centerGoal.y = clamp(this.mapState.centerGoal.y - dx * ppu, -72, 72);
        } else {
          this.mapState.centerGoal.x = clamp(this.mapState.centerGoal.x - dx * ppu, -150, 150);
          this.mapState.centerGoal.y = clamp(this.mapState.centerGoal.y - dy * ppu, -72, 72);
        }
      }
      this._lastInteract = performance.now();
    }

    _updateMousePointer(e) {
      this._lastInteract = performance.now();
      this.wake();
      const p = this._pointerPos(e);
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.mouseNX = p.nx;
      this.mouseNY = p.ny;
      this._mouseDirty = true;
    }

    _onPointerUp(e) {
      if (!this.ready) return;
      const wasSingle = this.pointers.size === 1;
      const d = this.dragState;
      const isTap = wasSingle && !this.pinch && d && !d.moved && (performance.now() - d.time < 650);
      if (isTap && e.pointerType === 'mouse') {
        this._updateMousePointer(e);
      }
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        this.dragging = false;
        this.pinch = null;
        document.body.classList.remove('dragging');
      } else if (this.pointers.size === 1) {
        const remaining = Array.from(this.pointers.values())[0];
        this.dragState = {
          id: Array.from(this.pointers.keys())[0],
          startX: remaining.x,
          startY: remaining.y,
          lastX: remaining.x,
          lastY: remaining.y,
          moved: true,
          time: performance.now()
        };
        this.pinch = null;
      }
      if (isTap) {
        const id = this._pickAt(e.clientX, e.clientY);
        this.dragState = null;
        this.tapCandidate = null;
        this.onPick(id, { pointerType: e.pointerType });
      } else if (this.pointers.size === 0) {
        this.dragState = null;
        this.tapCandidate = null;
      }
    }

    _onPointerLeave(e) {
      if (e.pointerType !== 'mouse') return;
      if (this.pointers.size > 0) return;
      this.mouseInside = false;
      this._mouseDirty = false;
      this._setHover(null);
    }

    _onWheel(e) {
      e.preventDefault();
      if (!this.ready) return;
      this.wake();
      if (this._flight.active) this._flight.cameraFollow = false;
      this._lastInteract = performance.now();
      const delta = e.deltaY;
      if (this.mode === '3d') {
        this.orbit.goalRadius = clamp(this.orbit.goalRadius * Math.exp(delta * 0.00085), 10, 900);
      } else {
        this.mapState.zoomGoal = clamp(this.mapState.zoomGoal * Math.exp(delta * 0.0009), 0.42, 2.5);
      }
    }

    _onResize() {
      this.wake();
      if (!this.renderer) return;
      const aspect = this._viewportAspect();
      const oldBase = this._baseRadius();
      this.fov = aspect < 0.8 ? 52 : aspect < 1.15 ? 46 : 42;
      this.camera.fov = this.fov;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.25 : 1.75));
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this._resizeOrtho(false);
      if (!this.activeId && this.mode === '3d') {
        const goals = this._defaultCameraGoals();
        this.orbit.goalRadius = goals.radius;
        this.orbit.goalPhi = goals.phi;
        this.orbit.goalTheta = goals.theta;
        this.orbit.goalTarget.copy(goals.target);
      }
      this.debugResize = { oldBase, newBase: this._baseRadius() };
    }

    _pickAt(clientX, clientY) {
      if (!this.renderer) return null;
      const rect = this.canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((clientY - rect.top) / rect.height) * 2 + 1;
      this._pointerNdc.set(x, y);
      const cam = this.mode === '3d' ? this.camera : this.ortho;
      this._raycaster.setFromCamera(this._pointerNdc, cam);
      const hits = this._raycaster.intersectObjects(this.pickMeshes, false);
      for (let i = 0; i < hits.length; i++) {
        const mesh = hits[i].object;
        if (!mesh.visible) continue;
        const id = mesh.userData.hotspotId;
        if (id) {
          const hs = this.byId.get(id);
          if (!hs || hs.filtered) continue;
          return id;
        }
      }
      return null;
    }

    _setHover(id) {
      this.wake();
      if (this.hoverId === id) return;
      this.hoverId = id;
      this._syncLabelClasses();
      this._syncFlightMarker();
      document.body.classList.toggle('can-pick', !!id);
      this.onHover(id, { x: this.mouseX, y: this.mouseY });
    }

    _pickHover() {
      if (!this.ready || !this.hoverEnabled || !this.mouseInside || this.dragging) return;
      const id = this._pickAt(this.mouseX, this.mouseY);
      this._setHover(id);
    }

    /* ======================================================================
       Labels positioning
       ====================================================================== */
    _updateLabels() {
      if (!this.labelLayer || !this.ready) return;
      const cam = this.mode === '3d' ? this.camera : this.ortho;
      const width = window.innerWidth;
      const height = window.innerHeight;
      const visible = [];
      this.hotspots.forEach((hs) => {
        const el = hs.labelEl;
        if (!el) return;
        const isActive = hs.data.id === this.activeId;
        const isHover = hs.data.id === this.hoverId;
        const showPins = this.mode === '3d';
        const show = !hs.filtered && !(this._flight.active && hs.data.id === 'flight') && (
          this.mode === '2d' || showPins || isActive || isHover ||
          (hs.always && this.mode === '3d')
        );
        if (!show) {
          el.classList.add('is-offscreen');
          return;
        }
        const yOffset = hs.lift ? hs.glow * 0.6 : 0;
        this._tmpVec.set(hs.root.position.x, hs.root.position.y + hs.labelHeight + yOffset, hs.root.position.z);
        this._tmpVec.project(cam);
        const x = (this._tmpVec.x * 0.5 + 0.5) * width;
        const y = (-this._tmpVec.y * 0.5 + 0.5) * height;
        if (this._tmpVec.z > 1 || this._tmpVec.z < -1 || x < -110 || x > width + 110 || y < -40 || y > height + 80) {
          el.classList.add('is-offscreen');
          el._lx = null;
          el._ly = null;
          return;
        }
        el.classList.remove('is-offscreen');
        const tx = String(Math.round(x));
        const ty = String(Math.round(y));
        if (el._lx !== tx || el._ly !== ty) {
          el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
          el._lx = tx;
          el._ly = ty;
        }
        el.classList.toggle('is-active', isActive);
        el.classList.toggle('is-hovered', isHover);
        const z = isActive ? 5 : isHover ? 4 : 1;
        if (el._lz !== z) {
          el.style.zIndex = z;
          el._lz = z;
        }
        if (this.mode === '2d') {
          visible.push({ el, x, y, active: isActive, hovered: isHover, width: hs.labelWidth });
        } else {
          const fixedShift = ({ hall2: 54, hall4: 54, hall6: 54, hall9: 56, hall10: 76, hall11: 56 })[hs.data.id] || 0;
          const shiftValue = fixedShift + 'px';
          if (el._l3shift !== shiftValue) {
            el.style.setProperty('--wl-shift', shiftValue);
            el._l3shift = shiftValue;
          }
        }
      });
      if (this.mode === '2d' && visible.length) {
        const placed = [];
        visible.sort((a, b) => {
          if (a.active !== b.active) return a.active ? -1 : 1;
          if (a.hovered !== b.hovered) return a.hovered ? -1 : 1;
          return a.y - b.y;
        });
        visible.forEach((v) => {
          let shift = 0;
          const w = v.width;
          let box = { left: v.x - w / 2 - 3, right: v.x + w / 2 + 3, top: v.y - 29, bottom: v.y - 8 };
          let tries = 0;
          while (tries < 4 && placed.some((b) => !(box.right < b.left || box.left > b.right || box.bottom < b.top || box.top > b.bottom))) {
            shift += 19;
            box = { left: box.left, right: box.right, top: box.top - 19, bottom: box.bottom - 19 };
            tries++;
          }
          if (box.top < 112) {
            const push = 112 - box.top;
            shift -= push;
            box = { left: box.left, right: box.right, top: box.top + push, bottom: box.bottom + push };
          }
          if (box.bottom > height - 86) {
            const push = box.bottom - (height - 86);
            shift += push;
            box = { left: box.left, right: box.right, top: box.top - push, bottom: box.bottom - push };
          }
          const shiftValue = Math.round(shift) + 'px';
          if (v.el._lshift !== shiftValue) {
            v.el.style.setProperty('--wl-shift', shiftValue);
            v.el._lshift = shiftValue;
          }
          placed.push(box);
        });
      }
    }

    /* ======================================================================
       Animation
       ====================================================================== */
    _updateGlow(dt) {
      this.hotspots.forEach((hs) => {
        const hovered = hs.data.id === this.hoverId;
        const active = hs.data.id === this.activeId;
        hs.targetGlow = hs.filtered ? 0 : (hovered || active) ? 1 : 0;
        hs.glow = damp(hs.glow, hs.targetGlow, hovered ? 11 : 7, dt);
        const g = hs.glow;
        hs.glowMats.forEach((gm) => {
          if (gm.prop === 'opacity') {
            gm.mat.opacity = clamp(gm.base + g * gm.range, 0, 1);
          } else if (gm.prop === 'emissiveIntensity') {
            let nextIntensity = gm.base + g * gm.range;
            if (gm.mat.userData && gm.mat.userData.nightGlass && this.themeProgress > 0.01) {
              nextIntensity = nextIntensity + (0.62 - nextIntensity) * this.themeProgress;
            }
            gm.mat.emissiveIntensity = nextIntensity;
          }
        });
        if (hs.visual) {
          const scale = hs.baseScale * (1 + g * hs.scaleStrength);
          hs.visual.scale.setScalar(scale);
          if (hs.lift) {
            const bob = Math.sin(this.time * 1.4 + hs.index) * 0.025;
            hs.visual.position.y = hs.baseY + g * 0.52 + bob;
          }
        }
        if (hs.roofParts) {
          const roofLift = hs.data.id === this.activeId ? g * 0.85 : 0;
          hs.roofParts.forEach((part) => {
            part.position.y = (part.userData.baseY || 0) + roofLift;
          });
        }
        if (hs.auraMat) {
          const base = hs.aura.userData.baseOpacity || 0.25;
          hs.auraMat.opacity = base + g * (hs.activeId === hs.data.id ? 0.22 : 0.14);
          if (hs.aura) {
            const s = 1 + Math.sin(this.time * 1.1 + hs.index) * 0.015 + g * 0.045;
            hs.aura.scale.set(s, s, 1);
          }
        }
        if (hs.markerMat) {
          const pulse = 1 + Math.sin(this.time * 2 + hs.index * 0.6) * 0.08 + g * 0.55;
          hs.marker.scale.set(2.7 * pulse, 2.7 * pulse, 1);
          hs.markerMat.opacity = 0.6 + g * 0.38 + Math.sin(this.time * 1.7 + hs.index) * 0.08;
          hs.marker.position.y = hs.markerBaseY + Math.sin(this.time * 1.1 + hs.index) * 0.22;
        }
        if (hs.hoverGlow) {
          const show = g > 0.02;
          hs.hoverGlow.visible = show;
          if (show) {
            const glowPulse = 1 + Math.sin(this.time * 1.8 + hs.index) * 0.1;
            hs.hoverGlow.scale.set(5.6 * glowPulse, 5.6 * glowPulse, 1);
            hs.hoverGlowMat.opacity = g * 0.18;
            hs.hoverGlow.position.y = hs.markerBaseY - 0.6;
          }
        }
        if (hs.beamMat) {
          hs.beamMat.opacity = g * 0.82;
        }
        if (hs.brackets) {
          const show = g > 0.035 && !hs.filtered;
          hs.brackets.visible = show;
          hs.bracketMat.opacity = show ? (0.62 + Math.sin(this.time * 2.2 + hs.index) * 0.14) * g : 0;
        }
        if (hs.halo) {
          const show = g > 0.03 && !hs.filtered;
          hs.halo.visible = show;
          hs.haloMat.opacity = show ? (0.5 + Math.sin(this.time * 1.6 + hs.index) * 0.12) * g : 0;
          hs.halo.rotation.z = this.time * 0.22 + hs.index;
          const hsScale = 1 + Math.sin(this.time * 1.3 + hs.index) * 0.025;
          hs.halo.scale.set(hsScale, hsScale, 1);
        }
      });

      if (this.hoverLight) {
        let strongest = null;
        this.hotspots.forEach((hs) => {
          if (!hs.filtered && (hs.glow > (strongest ? strongest.glow : 0.04))) strongest = hs;
        });
        if (strongest) {
          this.hoverLight.color.set(strongest.data.accent);
          this.hoverLight.position.set(
            strongest.root.position.x,
            strongest.root.position.y + Math.max(3.5, strongest.labelHeight * 0.55),
            strongest.root.position.z
          );
          this.hoverLight.intensity = strongest.glow * 3.1;
          this.hoverLight.distance = strongest.data.category === 'pavilion' ? 58 : 34;
        } else {
          this.hoverLight.intensity = 0;
        }
      }
    }

    _updateWorldAnimations(dt) {
      this.skyUniforms.uTime.value = this.time;
      this.oceanUniforms.uTime.value = this.time;
      if (this.stars) this.stars.material.opacity = this.themeProgress * (0.38 + Math.sin(this.time * 0.4) * 0.05);

      if (this.particles3D) {
        this.particles3D.rotation.y = this.time * 0.006;
        this.particles3D.position.y = Math.sin(this.time * 0.22) * 0.8;
      }
      if (this.groundGrid) {
        this.groundGrid.material.opacity = 0.25 + Math.sin(this.time * 0.5) * 0.055;
      }
      if (this.centralRing) {
        const d = this.centralRing.userData;
        d.ringA.rotation.z = this.time * 0.17;
        d.ringB.rotation.z = -this.time * 0.13;
        d.core.rotation.x = this.time * 0.45;
        d.core.rotation.y = this.time * 0.3;
        d.glow.material.opacity = 0.34 + Math.sin(this.time * 1.2) * 0.08;
        d.spark.rotation.y = this.time * 0.05;
      }
      if (this.controlTower) {
        this.controlTower.userData.radar.rotation.y = this.time * 0.55;
        this.controlTower.userData.beacon.material.color.setHex(
          Math.sin(this.time * 3.2) > 0 ? 0xff5c4f : 0x561b17
        );
      }
      if (this.radarGroupHQ) {
        this.radarGroupHQ.rotation.y = 0.7 + Math.sin(this.time * 0.28) * 0.35;
      }
      if (this.navBeacons.length) {
        this.navBeacons.forEach((b) => {
          b.mats.forEach((m) => { m.opacity = 1; });
          b.glows.forEach((g) => { g.material.opacity = 0.6; });
        });
      }
      this.pulseMats.forEach((p) => {
        p.mat.opacity = clamp(p.base + Math.sin(this.time * 1.7 * p.speed + p.phase) * 0.28, 0.08, 1);
      });
      this.rotators.forEach((r) => {
        if (r.obj) {
          if (r.axis === 'y') r.obj.rotation.y += r.speed * dt;
          else if (r.axis === 'z') r.obj.rotation.z += r.speed * dt;
          else r.obj.rotation.x += r.speed * dt;
        }
      });
      this.spinners.forEach((s) => {
        if (!s || !s.obj) return;
        if (s.axis === 'y') s.obj.rotation.y += (s.speed || 2) * dt;
        else if (s.axis === 'z') s.obj.rotation.z += (s.speed || 2) * dt;
        else if (s.axis === 'x') s.obj.rotation.x += (s.speed || 2) * dt;
      });
      this.flags.forEach((flag, idx) => {
        const cloth = flag.userData.cloth;
        const geo = cloth.geometry;
        const pos = geo.attributes.position;
        const base = flag.userData.base;
        const phase = flag.userData.phase;
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3];
          const y = base[i * 3 + 1];
          const wave = Math.sin(x * 2.4 - this.time * 3.2 + phase + idx) * 0.16 * (0.25 + x / 3.1);
          const wave2 = Math.cos(y * 1.4 + this.time * 2.1 + phase) * 0.05 * (x / 3.1);
          pos.setZ(i, wave + wave2);
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
      });
      if (this.tourPulse && this.mode === '2d') {
        this.tourPulseT = (this.tourPulseT + dt * 0.09) % 1;
        const pts = [
          [0, 78], [0, 30], [0, -40], [0, -76]
        ];
        const t = this.tourPulseT * 3;
        const seg = Math.min(2, Math.floor(t));
        const f = t - seg;
        this.tourPulse.position.x = lerp(pts[seg][0], pts[seg + 1][0], f);
        this.tourPulse.position.z = lerp(pts[seg][1], pts[seg + 1][1], f);
        this.tourPulse.material.opacity = 0.55 + Math.sin(this.time * 3) * 0.25;
      }
      if (this._flight.active) {
        this._flight.jets.forEach((j, idx) => {
          if (!j.trail) return;
          if (j.trail.line && j.trail.line.material) {
            j.trail.line.material.opacity = 0.72 + Math.sin(this.time * 0.9 + idx) * 0.06;
          }
        });
        const flightHs = this.byId.get('flight');
        if (flightHs && flightHs.flightRings) {
          flightHs.flightRings.forEach((ring, i) => {
            ring.rotation.x += dt * (0.2 + i * 0.07);
            ring.rotation.y += dt * (0.15 + i * 0.04);
            ring.material.opacity = 0.25 + Math.sin(this.time * 1.6 + i) * 0.1;
          });
        }
      }
      if (this.byId.get('flight')) {
        const fh = this.byId.get('flight');
        if (fh.flightRings && !this._flight.active) {
          fh.flightRings.forEach((ring, i) => {
            ring.rotation.x += dt * (0.12 + i * 0.04);
            ring.rotation.y += dt * (0.08 + i * 0.03);
          });
        }
      }
    }

    _updateFlightUI() {
      if (!this._flight.active) {
        if (this.byId.get('flight')) {
          const fh = this.byId.get('flight');
          if (fh.flightRings) fh.flightRings.forEach((r) => { r.visible = this.mode === '3d'; });
        }
      }
    }

    _updateCameraInfo(now) {
      if (now - this._lastInfo < 90) return;
      this._lastInfo = now;
      let bearing;
      let elevation;
      if (this.mode === '3d') {
        bearing = ((-this.orbit.theta * DEG) % 360 + 360) % 360;
        elevation = 90 - this.orbit.phi * DEG;
        this._needleAngle = this._compassNeedleAngle();
      } else {
        bearing = this._isMapRotated() ? 90 : 0;
        elevation = 90;
        this._needleAngle = this._isMapRotated() ? -90 : 0;
      }
      let pixelsPerMeter = 0;
      if (this.mode === '3d') {
        const dist = this.camera.position.distanceTo(this.orbit.target);
        const worldHeight = 2 * dist * Math.tan((this.fov * 0.5) / DEG);
        if (worldHeight > 0.001) pixelsPerMeter = window.innerHeight / (worldHeight * METERS_PER_UNIT);
      } else {
        const worldHeight = this.ortho.top - this.ortho.bottom;
        if (worldHeight > 0.001) pixelsPerMeter = window.innerHeight / (worldHeight * METERS_PER_UNIT);
      }
      this.onFrame({
        mode: this.mode,
        bearing,
        elevation,
        needle: this._needleAngle,
        pixelsPerMeter
      });
    }

    _compassNeedleAngle() {
      const north = this._tmpVec2.set(0, 0, -1);
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
      return Math.atan2(north.dot(right), north.dot(up)) * DEG;
    }

    wake() {
      this._lastInteract = performance.now();
      if (!this.ready) return;
      if (this._idle || !this._raf) {
        this._idle = false;
        document.body.classList.remove('is-idle');
        this._lastFrameAt = 0;
        this._clock.getDelta();
        if (!this._raf) this._loop();
      }
    }

    _loop() {
      if (this._idle) return;
      this._raf = requestAnimationFrame(this._loop);
      if (document.hidden) return;
      if (!this.ready) return;

      const now = performance.now();
      if (this.isMobile && now - this._lastFrameAt < 32) return;
      this._lastFrameAt = now;

      const dt = Math.min(this._clock.getDelta(), 0.05);
      this.time += dt;
      this.frame += 1;
      if (this.frame === 4 && this.renderer) {
        this.renderer.shadowMap.autoUpdate = false;
      }
      this._updateTheme(dt);
      this._updateCamera(dt);
      this._updateGlow(dt);
      this._updateWorldAnimations(dt);
      this._updateFlight(dt);
      this._updateLabels();
      if (this.mouseInside && this.hoverEnabled && !this.dragging && (this._mouseDirty || this.frame % 14 === 0)) {
        this._pickHover();
        this._mouseDirty = false;
      }
      this._updateCameraInfo(now);
      this.renderer.render(this.scene, this.mode === '3d' ? this.camera : this.ortho);

      const o = this.orbit;
      const camSettled = o && Math.abs(o.theta - o.goalTheta) < 0.0015 &&
        Math.abs(o.phi - o.goalPhi) < 0.0015 &&
        Math.abs(o.radius - o.goalRadius) < 0.08 &&
        o.target.distanceTo(o.goalTarget) < 0.02;
      const m = this.mapState;
      const mapSettled = m && Math.abs(m.zoom - m.zoomGoal) < 0.001 &&
        m.center.distanceTo(m.centerGoal) < 0.03;
      const settled = this.mode === '3d' ? camSettled : mapSettled;
      const busy = this.dragging || this.pointers.size > 0 || this._flight.active ||
        now - this._introStart < this.introDuration || this.themeAnimating;
      if (!busy && settled && now - this._lastInteract > 1200) {
        this._idle = true;
        document.body.classList.add('is-idle');
        if (this._raf) cancelAnimationFrame(this._raf);
        this._raf = null;
      }
    }
  }

  window.AirshowWorld = AirshowWorld;
})();
