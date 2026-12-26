import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createScaleReference } from '../kit/showcaseAssets';
import { validateAssetBudgets } from '../kit/metrics';
import { ASSET_REGISTRY, getAssetDefinition } from '../registry';
import { ASSET_BATCHES, type AssetDefinition, type AssetHandle, type AssetStats } from '../types';

export type StudioCameraPreset = 'threeQuarter' | 'front' | 'side' | 'back' | 'top';
export type StudioMood = 'studio' | 'daylight' | 'dusk';

interface StudioDebugApi {
  readonly listAssets: () => string[];
  readonly getCurrentId: () => string | null;
  readonly selectAsset: (id: string) => void;
  readonly setCameraView: (preset: StudioCameraPreset) => void;
  readonly setMood: (mood: StudioMood) => void;
  readonly setScaleRefVisible: (visible: boolean) => void;
  readonly setWireframe: (enabled: boolean) => void;
  readonly setLit: (lit: boolean) => void;
  readonly getStats: () => AssetStats | null;
  readonly renderFourViewDataUrl: () => string;
}

declare global {
  interface Window {
    __ASSET_STUDIO__?: StudioDebugApi;
  }
}

export class AssetStudio {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly gridHelper: THREE.GridHelper;
  private readonly floorMesh: THREE.Mesh;
  private readonly scaleRef: AssetHandle;
  private readonly envRT: THREE.WebGLRenderTarget;

  private currentDef: AssetDefinition | null = null;
  private currentHandle: AssetHandle | null = null;
  private wireframe = false;
  private turntable = false;
  private lit = true;
  private scaleVisible = true;
  private currentView: StudioCameraPreset = 'threeQuarter';
  private rafId = 0;
  private lastTimeMs = 0;
  private disposed = false;

  private readonly sidebarEl: HTMLElement;
  private readonly metricsEl: HTMLElement;
  private readonly vpNameEl: HTMLElement;
  private readonly vpIdEl: HTMLElement;
  private readonly batchBadgeEl: HTMLElement;
  private readonly btnTurntable: HTMLButtonElement;
  private readonly btnScale: HTMLButtonElement;
  private readonly btnWireframe: HTMLButtonElement;
  private readonly btnLit: HTMLButtonElement;
  private readonly btnCapture: HTMLButtonElement;

  private readonly cleanupListeners: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.sidebarEl = mustGetEl('asset-sidebar');
    this.metricsEl = mustGetEl('metrics-panel');
    this.vpNameEl = mustGetEl('viewport-asset-name');
    this.vpIdEl = mustGetEl('viewport-asset-id');
    this.batchBadgeEl = mustGetEl('studio-batch-badge');
    this.btnTurntable = mustGetEl('btn-turntable') as HTMLButtonElement;
    this.btnScale = mustGetEl('btn-scale') as HTMLButtonElement;
    this.btnWireframe = mustGetEl('btn-wireframe') as HTMLButtonElement;
    this.btnLit = mustGetEl('btn-lit') as HTMLButtonElement;
    this.btnCapture = mustGetEl('btn-capture') as HTMLButtonElement;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // Lightweight procedural studio reflections so brass, iron, copper & glass read crisply.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.68;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 220);
    this.camera.position.set(4.5, 3.0, 5.2);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.6;
    this.controls.maxDistance = 42;
    this.controls.maxPolarAngle = Math.PI * 0.495;

    // 3-point studio lighting + crisp floor receiving shadows
    this.hemiLight = new THREE.HemisphereLight(0xdce8f4, 0x3b424c, 1.0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    this.keyLight.position.set(9, 14, 10);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 55;
    this.keyLight.shadow.camera.left = -14;
    this.keyLight.shadow.camera.right = 14;
    this.keyLight.shadow.camera.top = 14;
    this.keyLight.shadow.camera.bottom = -14;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x88b4d8, 0.9);
    this.rimLight.position.set(-10, 7, -9);
    this.scene.add(this.rimLight);

    const floorGeom = new THREE.PlaneGeometry(80, 80);
    floorGeom.rotateX(-Math.PI * 0.5);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x26313e,
      roughness: 0.94,
      metalness: 0.0,
    });
    this.floorMesh = new THREE.Mesh(floorGeom, floorMat);
    this.floorMesh.receiveShadow = true;
    this.floorMesh.position.y = -0.004;
    this.scene.add(this.floorMesh);

    this.gridHelper = new THREE.GridHelper(32, 32, 0x5c7187, 0x344354);
    this.gridHelper.position.y = 0.001;
    this.scene.add(this.gridHelper);

    this.scaleRef = createScaleReference();
    this.scaleRef.group.name = 'ScaleReference135cm';
    this.scene.add(this.scaleRef.group);

    this.setMood('studio');
    this.renderSidebar();
    this.bindControls();
    this.handleResize();

    const params = new URLSearchParams(window.location.search);
    const initialId = params.get('asset');
    const first = (initialId ? getAssetDefinition(initialId) : undefined) ?? ASSET_REGISTRY[0];
    if (first) {
      this.selectAsset(first.id);
    }

    this.exposeDebugApi();
    this.lastTimeMs = performance.now();
    this.loop(this.lastTimeMs);
  }

  selectAsset(id: string): void {
    const def = getAssetDefinition(id);
    if (!def) return;

    if (this.currentHandle) {
      this.currentHandle.dispose();
      this.currentHandle = null;
    }

    this.currentDef = def;
    const handle = def.create();
    this.currentHandle = handle;
    this.scene.add(handle.group);

    if (handle.setLit) {
      handle.setLit(this.lit);
    }
    this.applyWireframe(this.wireframe);
    this.updateScaleRefPlacement();
    this.setCameraView(this.currentView);

    this.vpNameEl.textContent = def.name;
    this.vpIdEl.textContent = `${def.id}  ·  Batch ${def.batch}  ·  ${handle.stats.bounds.width.toFixed(2)}×${handle.stats.bounds.height.toFixed(2)}×${handle.stats.bounds.depth.toFixed(2)} m`;
    const batchMeta = ASSET_BATCHES.find((b) => b.id === def.batch);
    if (batchMeta) this.batchBadgeEl.textContent = batchMeta.title;

    this.btnLit.disabled = !def.supportsLitToggle;
    this.btnLit.classList.toggle('active', Boolean(def.supportsLitToggle && this.lit));
    this.renderSidebar();
    this.renderMetrics();

    const url = new URL(window.location.href);
    url.searchParams.set('asset', def.id);
    window.history.replaceState({}, '', url);
  }

  setCameraView(preset: StudioCameraPreset): void {
    this.currentView = preset;
    const b = this.currentHandle?.stats.bounds ?? {
      width: 2,
      height: 2,
      depth: 2,
      minY: 0,
      maxY: 2,
      center: { x: 0, y: 1, z: 0 },
    };
    const radius = Math.max(b.width, b.height, b.depth, 1.2) * 0.5;
    const dist = THREE.MathUtils.clamp(radius * 3.75 + 1.35, 2.4, 38);
    const target = new THREE.Vector3(b.center.x, Math.max(b.height * 0.45, 0.35), b.center.z);

    switch (preset) {
      case 'front':
        this.camera.position.set(target.x, target.y + radius * 0.12, target.z + dist);
        break;
      case 'side':
        this.camera.position.set(target.x + dist, target.y + radius * 0.12, target.z);
        break;
      case 'back':
        this.camera.position.set(target.x, target.y + radius * 0.12, target.z - dist);
        break;
      case 'top':
        this.camera.position.set(target.x, target.y + dist * 1.15, target.z + 0.01);
        break;
      case 'threeQuarter':
      default:
        this.camera.position.set(
          target.x + dist * 0.72,
          target.y + dist * 0.48,
          target.z + dist * 0.76,
        );
        break;
    }
    this.controls.target.copy(target);
    this.controls.update();

    document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset['view'] === preset);
    });
  }

  setMood(mood: StudioMood): void {
    const floorMat = this.floorMesh.material as THREE.MeshStandardMaterial;
    if (mood === 'daylight') {
      this.scene.background = new THREE.Color(0xc5d8e6);
      this.hemiLight.color.setHex(0xeaf4fc);
      this.hemiLight.groundColor.setHex(0x6e7562);
      this.hemiLight.intensity = 1.3;
      this.keyLight.color.setHex(0xfff5e0);
      this.keyLight.intensity = 2.4;
      this.rimLight.intensity = 0.55;
      floorMat.color.setHex(0x7c8a79);
      this.scene.environmentIntensity = 0.72;
      this.renderer.toneMappingExposure = 1.04;
    } else if (mood === 'dusk') {
      this.scene.background = new THREE.Color(0x161f2d);
      this.hemiLight.color.setHex(0x526f9c);
      this.hemiLight.groundColor.setHex(0x1c1e28);
      this.hemiLight.intensity = 0.48;
      this.keyLight.color.setHex(0xffb470);
      this.keyLight.intensity = 0.95;
      this.rimLight.color.setHex(0x6d99d4);
      this.rimLight.intensity = 0.75;
      floorMat.color.setHex(0x1a212b);
      this.scene.environmentIntensity = 0.22;
      this.renderer.toneMappingExposure = 1.02;
    } else {
      this.scene.background = new THREE.Color(0x1f2833);
      this.hemiLight.color.setHex(0xdce8f4);
      this.hemiLight.groundColor.setHex(0x3a414c);
      this.hemiLight.intensity = 0.85;
      this.keyLight.color.setHex(0xfff0d4);
      this.keyLight.intensity = 2.0;
      this.rimLight.color.setHex(0x8ab8de);
      this.rimLight.intensity = 0.85;
      floorMat.color.setHex(0x2a3542);
      this.scene.environmentIntensity = 0.52;
      this.renderer.toneMappingExposure = 1.04;
    }

    document.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset['mood'] === mood);
    });
  }

  setWireframe(enabled: boolean): void {
    this.wireframe = enabled;
    this.applyWireframe(enabled);
    this.btnWireframe.classList.toggle('active', enabled);
  }

  setLit(lit: boolean): void {
    this.lit = lit;
    this.currentHandle?.setLit?.(lit);
    this.btnLit.classList.toggle('active', lit);
  }

  setScaleRefVisible(visible: boolean): void {
    this.scaleVisible = visible;
    this.updateScaleRefPlacement();
    this.btnScale.classList.toggle('active', visible);
  }

  /**
   * Renders a labeled 2×2 turnaround contact sheet (Front / Side / Back / 3/4)
   * straight from the live WebGL canvas so every batch can be verified pixel-for-pixel.
   */
  renderFourViewDataUrl(): string {
    const prevView = this.currentView;
    const prevPos = this.camera.position.clone();
    const prevTarget = this.controls.target.clone();
    const prevTurn = this.turntable;
    this.turntable = false;

    const tileW = 640;
    const tileH = 420;
    const sheet = document.createElement('canvas');
    sheet.width = tileW * 2;
    sheet.height = tileH * 2;
    const ctx = sheet.getContext('2d');
    if (!ctx) return '';

    const views: { preset: StudioCameraPreset; label: string; col: number; row: number }[] = [
      { preset: 'front', label: 'FRONT (+Z)', col: 0, row: 0 },
      { preset: 'side', label: 'SIDE (+X)', col: 1, row: 0 },
      { preset: 'back', label: 'BACK (-Z)', col: 0, row: 1 },
      { preset: 'threeQuarter', label: '3/4 HERO', col: 1, row: 1 },
    ];

    for (const v of views) {
      // Hide scale ref during orthographic side/front/back checks so it never occludes silhouettes.
      const showScaleInTile =
        this.scaleVisible &&
        this.currentDef?.id !== 'KIT_SCALE_REFERENCE' &&
        v.preset === 'threeQuarter';
      this.scaleRef.group.visible = showScaleInTile;
      this.setCameraView(v.preset);
      this.renderer.render(this.scene, this.camera);
      ctx.drawImage(this.canvas, v.col * tileW, v.row * tileH, tileW, tileH);

      // Subtle corner label & divider border
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(v.col * tileW + 1, v.row * tileH + 1, tileW - 2, tileH - 2);

      ctx.fillStyle = 'rgba(12,18,26,0.72)';
      ctx.fillRect(v.col * tileW + 12, v.row * tileH + 12, 130, 26);
      ctx.fillStyle = '#f4cb80';
      ctx.font = 'bold 13px ui-monospace, monospace';
      ctx.fillText(v.label, v.col * tileW + 22, v.row * tileH + 30);
    }

    // Bottom asset footer bar
    if (this.currentDef && this.currentHandle) {
      const s = this.currentHandle.stats;
      const footer = `${this.currentDef.id}  |  ${s.triangles.toLocaleString()} tris  |  ${s.drawCalls} calls  |  ${s.bounds.width.toFixed(2)}×${s.bounds.height.toFixed(2)}×${s.bounds.depth.toFixed(2)} m`;
      ctx.fillStyle = 'rgba(10,15,22,0.8)';
      ctx.fillRect(0, sheet.height - 32, sheet.width, 32);
      ctx.fillStyle = '#e6edf3';
      ctx.font = '600 13px ui-monospace, monospace';
      ctx.fillText(footer, 16, sheet.height - 11);
    }

    this.currentView = prevView;
    this.camera.position.copy(prevPos);
    this.controls.target.copy(prevTarget);
    this.controls.update();
    this.turntable = prevTurn;
    this.updateScaleRefPlacement();
    this.renderer.render(this.scene, this.camera);
    return sheet.toDataURL('image/png');
  }

  private updateScaleRefPlacement(): void {
    if (!this.currentHandle || this.currentDef?.id === 'KIT_SCALE_REFERENCE') {
      this.scaleRef.group.visible = false;
      return;
    }
    this.scaleRef.group.visible = this.scaleVisible;
    const offset = this.currentHandle.stats.bounds.width * 0.5 + 0.95;
    this.scaleRef.group.position.set(offset, 0, 0);
  }

  private applyWireframe(enabled: boolean): void {
    this.currentHandle?.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.wireframe = enabled;
        }
      }
    });
  }

  private renderSidebar(): void {
    this.sidebarEl.innerHTML = '';
    for (const batch of ASSET_BATCHES) {
      const items = ASSET_REGISTRY.filter((a) => a.batch === batch.id);
      const section = document.createElement('div');
      section.className = 'batch-group';

      const header = document.createElement('div');
      header.className = 'batch-title';
      header.innerHTML = `<span>${escapeHtml(batch.title)}</span><span class="batch-count">${items.length}</span>`;
      section.appendChild(header);

      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'batch-empty';
        empty.textContent = 'Planned — awaiting batch approval';
        section.appendChild(empty);
      } else {
        for (const item of items) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'asset-item' + (this.currentDef?.id === item.id ? ' active' : '');
          btn.innerHTML = `
            <div class="asset-item-top">
              <span class="asset-item-name">${escapeHtml(item.name)}</span>
              <span class="status-pill status-${item.status}">${item.status}</span>
            </div>
            <span class="asset-item-id">${escapeHtml(item.id)}</span>
          `;
          btn.addEventListener('click', () => {
            this.selectAsset(item.id);
          });
          section.appendChild(btn);
        }
      }
      this.sidebarEl.appendChild(section);
    }
  }

  private renderMetrics(): void {
    const def = this.currentDef;
    const handle = this.currentHandle;
    if (!def || !handle) return;

    const s = handle.stats;
    const issues = validateAssetBudgets(s, {
      triBudget: def.triBudget,
      maxDrawCalls: def.maxDrawCalls,
      targetHeightMeters: def.targetHeightMeters,
    });
    const triRatio = Math.min(100, Math.round((s.triangles / def.triBudget) * 100));
    const fillClass =
      s.triangles > def.triBudget ? 'over' : s.triangles > def.triBudget * 0.8 ? 'warn' : '';

    const refsHtml = def.referenceFiles.map((f) => `<li>${escapeHtml(f)}</li>`).join('');

    const issuesHtml =
      issues.length === 0
        ? `<li class="issue-item issue-clean">✓ All optimization &amp; grounding checks passed</li>`
        : issues
            .map(
              (iss) =>
                `<li class="issue-item ${iss.level === 'error' ? 'issue-err' : 'issue-warn'}">${escapeHtml(iss.message)}</li>`,
            )
            .join('');

    this.metricsEl.innerHTML = `
      <div class="inspector-section">
        <h2>Optimization Metrics</h2>
        <div class="stat-grid">
          <span class="stat-label">Triangles</span>
          <span class="stat-value ${s.triangles > def.triBudget ? 'stat-err' : 'stat-ok'}">${s.triangles.toLocaleString()} / ${def.triBudget.toLocaleString()}</span>
          <span class="stat-label">Vertices</span>
          <span class="stat-value">${s.vertices.toLocaleString()}</span>
          <span class="stat-label">Draw Calls</span>
          <span class="stat-value ${s.drawCalls > def.maxDrawCalls ? 'stat-warn' : 'stat-ok'}">${s.drawCalls} / ${def.maxDrawCalls}</span>
          <span class="stat-label">Unique Materials</span>
          <span class="stat-value">${s.uniqueMaterials}</span>
          <span class="stat-label">Unique Geometries</span>
          <span class="stat-value">${s.uniqueGeometries}</span>
          <span class="stat-label">Instanced Meshes</span>
          <span class="stat-value">${s.instancedMeshes}</span>
          <span class="stat-label">NaN Check</span>
          <span class="stat-value ${s.hasNaN ? 'stat-err' : 'stat-ok'}">${s.hasNaN ? 'FAIL' : 'PASS'}</span>
        </div>
        <div class="budget-bar" title="${triRatio}% of triangle budget">
          <div class="budget-fill ${fillClass}" style="width: ${triRatio}%"></div>
        </div>
      </div>

      <div class="inspector-section">
        <h2>Scale &amp; Grounding</h2>
        <div class="stat-grid">
          <span class="stat-label">Width (X)</span>
          <span class="stat-value">${s.bounds.width.toFixed(2)} m</span>
          <span class="stat-label">Height (Y)</span>
          <span class="stat-value">${s.bounds.height.toFixed(2)} m</span>
          <span class="stat-label">Depth (Z)</span>
          <span class="stat-value">${s.bounds.depth.toFixed(2)} m</span>
          <span class="stat-label">Target Height</span>
          <span class="stat-value">${def.targetHeightMeters.toFixed(2)} m</span>
          <span class="stat-label">Base minY</span>
          <span class="stat-value ${Math.abs(s.bounds.minY) > 0.08 ? 'stat-warn' : 'stat-ok'}">${s.bounds.minY.toFixed(3)} m</span>
          <span class="stat-label">Collider Hints</span>
          <span class="stat-value">${handle.colliders.length}</span>
        </div>
      </div>

      <div class="inspector-section">
        <h2>Validation</h2>
        <ul class="issue-list">${issuesHtml}</ul>
      </div>

      <div class="inspector-section">
        <h2>Reference Images</h2>
        <ul class="ref-list">${refsHtml}</ul>
      </div>

      <div class="inspector-section">
        <h2>Build Notes</h2>
        <p class="notes-text">${escapeHtml(def.notes)}</p>
      </div>

      <div class="inspector-section">
        <h2>Controls</h2>
        <div class="hint-line">
          Drag: Orbit · Scroll: Zoom · Right-drag: Pan<br/>
          1–5: Views · R: Turntable · S: Scale Ref<br/>
          W: Wireframe · L: Lit/Unlit
        </div>
      </div>
    `;
  }

  private bindControls(): void {
    const onViewClick = (e: Event): void => {
      const btn = e.currentTarget as HTMLButtonElement;
      const preset = btn.dataset['view'] as StudioCameraPreset | undefined;
      if (preset) this.setCameraView(preset);
    };
    document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
      btn.addEventListener('click', onViewClick);
      this.cleanupListeners.push(() => {
        btn.removeEventListener('click', onViewClick);
      });
    });

    const onMoodClick = (e: Event): void => {
      const btn = e.currentTarget as HTMLButtonElement;
      const mood = btn.dataset['mood'] as StudioMood | undefined;
      if (mood) this.setMood(mood);
    };
    document.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach((btn) => {
      btn.addEventListener('click', onMoodClick);
      this.cleanupListeners.push(() => {
        btn.removeEventListener('click', onMoodClick);
      });
    });

    const toggleTurn = (): void => {
      this.turntable = !this.turntable;
      this.btnTurntable.classList.toggle('active', this.turntable);
    };
    const toggleScale = (): void => {
      this.setScaleRefVisible(!this.scaleVisible);
    };
    const toggleWire = (): void => {
      this.setWireframe(!this.wireframe);
    };
    const toggleLit = (): void => {
      if (this.currentDef?.supportsLitToggle) this.setLit(!this.lit);
    };
    const onCapture = (): void => {
      const url = this.renderFourViewDataUrl();
      if (!url) return;
      const a = document.createElement('a');
      a.href = url;
      a.download = `${this.currentDef?.id ?? 'asset'}_turnaround.png`;
      a.click();
    };

    this.btnTurntable.addEventListener('click', toggleTurn);
    this.btnScale.addEventListener('click', toggleScale);
    this.btnWireframe.addEventListener('click', toggleWire);
    this.btnLit.addEventListener('click', toggleLit);
    this.btnCapture.addEventListener('click', onCapture);
    this.cleanupListeners.push(() => {
      this.btnTurntable.removeEventListener('click', toggleTurn);
      this.btnScale.removeEventListener('click', toggleScale);
      this.btnWireframe.removeEventListener('click', toggleWire);
      this.btnLit.removeEventListener('click', toggleLit);
      this.btnCapture.removeEventListener('click', onCapture);
    });

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      switch (e.key.toLowerCase()) {
        case '1':
          this.setCameraView('threeQuarter');
          break;
        case '2':
          this.setCameraView('front');
          break;
        case '3':
          this.setCameraView('side');
          break;
        case '4':
          this.setCameraView('back');
          break;
        case '5':
          this.setCameraView('top');
          break;
        case 'r':
          toggleTurn();
          break;
        case 's':
          toggleScale();
          break;
        case 'w':
          toggleWire();
          break;
        case 'l':
          toggleLit();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    this.cleanupListeners.push(() => {
      window.removeEventListener('keydown', onKeyDown);
    });

    const onResize = (): void => {
      this.handleResize();
    };
    window.addEventListener('resize', onResize);
    this.cleanupListeners.push(() => {
      window.removeEventListener('resize', onResize);
    });
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const width = Math.max(1, parent.clientWidth);
    const height = Math.max(1, parent.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private exposeDebugApi(): void {
    window.__ASSET_STUDIO__ = {
      listAssets: () => ASSET_REGISTRY.map((a) => a.id),
      getCurrentId: () => this.currentDef?.id ?? null,
      selectAsset: (id: string) => {
        this.selectAsset(id);
      },
      setCameraView: (preset: StudioCameraPreset) => {
        this.setCameraView(preset);
      },
      setMood: (mood: StudioMood) => {
        this.setMood(mood);
      },
      setScaleRefVisible: (visible: boolean) => {
        this.setScaleRefVisible(visible);
      },
      setWireframe: (enabled: boolean) => {
        this.setWireframe(enabled);
      },
      setLit: (lit: boolean) => {
        this.setLit(lit);
      },
      getStats: () => this.currentHandle?.stats ?? null,
      renderFourViewDataUrl: () => this.renderFourViewDataUrl(),
    };
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.1, Math.max(0, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;

    if (this.turntable && this.currentHandle) {
      this.currentHandle.group.rotation.y += dt * 0.55;
    }
    this.currentHandle?.update?.(dt);

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    for (const fn of this.cleanupListeners) fn();
    this.cleanupListeners.length = 0;

    this.currentHandle?.dispose();
    this.scaleRef.dispose();
    this.envRT.dispose();
    this.gridHelper.geometry.dispose();
    (this.gridHelper.material as THREE.Material).dispose();
    this.floorMesh.geometry.dispose();
    (this.floorMesh.material as THREE.Material).dispose();
    this.controls.dispose();
    this.renderer.dispose();
    delete window.__ASSET_STUDIO__;
  }
}

function mustGetEl(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required Asset Studio element: #${id}`);
  return el;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
