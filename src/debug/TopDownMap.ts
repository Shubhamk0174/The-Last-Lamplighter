import {
  BOARDWALK_POINTS,
  buildInstancedClusters,
  ISLAND_LAMPS,
  ISLAND_PATHS,
  ISLAND_STRUCTURES,
  ISLAND_ZONES,
  sampleIslandHeight,
  STEPPING_STONES,
  WATER_LEVEL_Y,
  type LampId,
} from '../world/islandLayout';
import type { IslandState } from '../world/IslandState';

const MAP_EXTENT_M = 66;
const BACKDROP_SIZE = 1024;
const TERRAIN_RES = 512;

export interface IslandMapOptions {
  onCloseRequested?: () => void;
}

export interface IslandMapRenderExtras {
  objectiveTarget?: { x: number; y: number; z: number };
  sunriseComplete?: boolean;
  showObjective?: boolean;
}

const LAMP_DISPLAY_NAMES: Record<LampId, string> = {
  L1: 'Aangan',
  L2: 'Bagicha',
  L3: 'Taal',
  L4: 'Aastha',
  L5: 'Usha',
};

const ZONE_LABEL_OFFSETS: Record<string, { dx: number; dy: number; label: string }> = {
  dock: { dx: -108, dy: 32, label: 'Harbour Dock' },
  village: { dx: -14, dy: 64, label: 'Village Square' },
  orchard: { dx: 0, dy: 108, label: 'Orchard' },
  marsh: { dx: 24, dy: 96, label: 'Sagar Taal' },
  chapel: { dx: 8, dy: -92, label: 'Aastha Chapel' },
  lighthouse: { dx: 4, dy: -98, label: 'Lighthouse Hill' },
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(
  c1: readonly [number, number, number],
  c2: readonly [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp01(t);
  return [
    Math.round(lerp(c1[0], c2[0], k)),
    Math.round(lerp(c1[1], c2[1], k)),
    Math.round(lerp(c1[2], c2[2], k)),
  ];
}

function seededGrain(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/**
 * Handcrafted nautical-parchment island chart of Sagar Deep for player navigation.
 * Terrain relief, bathymetry, contours, landmarks, trees, and compass rose are baked
 * once into an offscreen 1024×1024 canvas for crisp HiDPI rendering at zero frame cost.
 */
export class TopDownMap {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly backdrop: HTMLCanvasElement;
  private readonly lampChips = new Map<LampId, HTMLElement>();
  private readonly onCloseRequested: (() => void) | undefined;
  private visible = false;
  private lastLitMask = '';

  constructor(container: HTMLElement, options: IslandMapOptions = {}) {
    this.container = container;
    this.onCloseRequested = options.onCloseRequested;
    this.container.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'map-card';
    card.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    // Header: serif island name + clean close trigger.
    const header = document.createElement('div');
    header.className = 'map-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'map-title-group';
    const title = document.createElement('h2');
    title.className = 'map-title';
    title.textContent = 'The Last Lamplighter';
    const subtitle = document.createElement('span');
    subtitle.className = 'map-subtitle';
    subtitle.textContent = 'Coastal chart';
    titleGroup.append(title, subtitle);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'map-close-btn';
    closeBtn.setAttribute('aria-label', 'Close map');
    closeBtn.innerHTML = '<kbd>M</kbd> Close';
    closeBtn.addEventListener('click', () => {
      if (this.onCloseRequested) {
        this.onCloseRequested();
      } else {
        this.setVisible(false);
      }
    });

    header.append(titleGroup, closeBtn);
    card.appendChild(header);

    // Map canvas frame.
    const frame = document.createElement('div');
    frame.className = 'map-frame';

    this.canvas = document.createElement('canvas');
    this.canvas.width = BACKDROP_SIZE;
    this.canvas.height = BACKDROP_SIZE;
    this.canvas.className = 'map-canvas';
    this.ctx = this.canvas.getContext('2d');
    frame.appendChild(this.canvas);
    card.appendChild(frame);

    // Footer: 5 Great Lamps status strip + concise icon legend.
    const footer = document.createElement('div');
    footer.className = 'map-footer';

    const lampStrip = document.createElement('div');
    lampStrip.className = 'map-lamp-strip';
    lampStrip.setAttribute('aria-label', 'Five lamps');
    for (const lamp of ISLAND_LAMPS) {
      const chip = document.createElement('span');
      chip.className = 'map-lamp-chip';
      const flame = document.createElement('span');
      flame.className = 'map-lamp-flame';
      flame.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = LAMP_DISPLAY_NAMES[lamp.id];
      chip.append(flame, label);
      lampStrip.appendChild(chip);
      this.lampChips.set(lamp.id, chip);
    }

    const legend = document.createElement('div');
    legend.className = 'map-legend';
    legend.innerHTML = [
      '<span class="map-legend-item"><i class="map-sw-you"></i>You</span>',
      '<span class="map-legend-item"><i class="map-sw-obj"></i>Next stop</span>',
      '<span class="map-legend-item"><i class="map-sw-lit"></i>Lit lamp</span>',
      '<span class="map-legend-item"><i class="map-sw-unlit"></i>Unlit lamp</span>',
      '<span class="map-legend-item"><i class="map-sw-mist"></i>Mist gate</span>',
    ].join('');

    footer.append(lampStrip, legend);
    card.appendChild(footer);
    this.container.appendChild(card);

    this.container.addEventListener('click', () => {
      if (this.onCloseRequested) {
        this.onCloseRequested();
      } else {
        this.setVisible(false);
      }
    });

    this.backdrop = document.createElement('canvas');
    this.backdrop.width = BACKDROP_SIZE;
    this.backdrop.height = BACKDROP_SIZE;
    this.bakeChartBackdrop();
  }

  get isVisible(): boolean {
    return this.visible;
  }

  toggle(): void {
    this.setVisible(!this.visible);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.container.classList.toggle('hidden', !visible);
  }

  render(
    playerPos: { x: number; y: number; z: number },
    playerYawRad: number,
    state: IslandState,
    extras: IslandMapRenderExtras = {},
  ): void {
    if (!this.visible || !this.ctx) return;
    const ctx = this.ctx;

    // Sync the 5-lamp footer strip only when lamp states change.
    const litMask = ISLAND_LAMPS.map((l) => (state.isLampLit(l.id) ? '1' : '0')).join('');
    if (litMask !== this.lastLitMask) {
      this.lastLitMask = litMask;
      for (const lamp of ISLAND_LAMPS) {
        this.lampChips.get(lamp.id)?.classList.toggle('lit', state.isLampLit(lamp.id));
      }
    }

    ctx.clearRect(0, 0, BACKDROP_SIZE, BACKDROP_SIZE);
    ctx.drawImage(this.backdrop, 0, 0);

    // 1) Paths & unlockable shortcuts.
    for (const path of ISLAND_PATHS) {
      if (path.waypoints.length < 2) continue;
      ctx.save();
      ctx.beginPath();
      path.waypoints.forEach((wp, idx) => {
        const p = this.worldToMap(wp.x, wp.z);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (path.category === 'shortcut' && path.shortcutId) {
        const open = state.isShortcutOpen(path.shortcutId);
        if (open) {
          ctx.strokeStyle = 'rgba(72, 50, 28, 0.36)';
          ctx.lineWidth = 10;
          ctx.stroke();
          ctx.strokeStyle = '#e7d0a0';
          ctx.lineWidth = 5;
          ctx.setLineDash([12, 9]);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(218, 200, 166, 0.32)';
          ctx.lineWidth = 4;
          ctx.setLineDash([6, 12]);
          ctx.stroke();
        }
      } else if (path.category === 'loop-return') {
        ctx.strokeStyle = 'rgba(70, 54, 34, 0.25)';
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(232, 214, 178, 0.78)';
        ctx.lineWidth = 4.5;
        ctx.setLineDash([10, 8]);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(78, 56, 32, 0.42)';
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.strokeStyle = '#e7d4ae';
        ctx.lineWidth = 7.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2) Draw Harbour Ship (*kotia*) offshore before dawn or docked after sunrise.
    this.drawHarborShip(ctx, extras.sunriseComplete ? { x: 11.5, z: 57.5, yaw: -0.35 } : { x: 34, z: 60, yaw: -0.78 });

    // 3) Mist gates (soft pale misty bar while sealed; clear once opened).
    for (const zone of ISLAND_ZONES) {
      if (!zone.barrier || state.isBarrierOpen(zone.id)) continue;
      const p = this.worldToMap(zone.barrier.position.x, zone.barrier.position.z);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-zone.barrier.yawRad);
      const grad = ctx.createLinearGradient(-22, 0, 22, 0);
      grad.addColorStop(0, 'rgba(220, 236, 246, 0)');
      grad.addColorStop(0.5, 'rgba(226, 240, 248, 0.9)');
      grad.addColorStop(1, 'rgba(220, 236, 246, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(30, 52, 68, 0.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(-17, 0);
      ctx.lineTo(17, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 4) Lighthouse beacon aura once Usha Lamp (L5) is lit.
    if (state.isLampLit('L5')) {
      const lh = ISLAND_STRUCTURES.find((s) => s.id === 'lighthouse-tower');
      if (lh) {
        const lp = this.worldToMap(lh.position.x, lh.position.z);
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.0028);
        const aura = ctx.createRadialGradient(lp.x, lp.y, 4, lp.x, lp.y, 42 + pulse * 14);
        aura.addColorStop(0, 'rgba(255, 226, 130, 0.55)');
        aura.addColorStop(0.5, 'rgba(248, 196, 84, 0.16)');
        aura.addColorStop(1, 'rgba(248, 196, 84, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(lp.x, lp.y, 56, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5) Five Great Lamps (no dev L1..L5 codes, warm diya glow when lit).
    for (const lamp of ISLAND_LAMPS) {
      const lit = state.isLampLit(lamp.id);
      const p = this.worldToMap(lamp.position.x, lamp.position.z);
      ctx.save();
      if (lit) {
        const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 26);
        glow.addColorStop(0, 'rgba(255, 226, 128, 0.85)');
        glow.addColorStop(0.45, 'rgba(240, 168, 56, 0.34)');
        glow.addColorStop(1, 'rgba(240, 168, 56, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, lit ? 8.5 : 6.8, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ffcb57' : '#23323e';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = lit ? '#fff5d1' : '#b2bec4';
      ctx.stroke();
      if (lit) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#fff9e0';
        ctx.fill();
      }
      ctx.restore();
    }

    // 6) Active Objective Beacon (Jugnu's target diamond).
    if (extras.showObjective && extras.objectiveTarget) {
      const op = this.worldToMap(extras.objectiveTarget.x, extras.objectiveTarget.z);
      const t = 0.5 + 0.5 * Math.sin(performance.now() * 0.0045);
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.strokeStyle = `rgba(255, 224, 122, ${0.42 + t * 0.38})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + t * 8, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = '#f6cb64';
      ctx.strokeStyle = '#33200c';
      ctx.lineWidth = 2;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
    }

    // 7) Clean editorial serif zone names with subtle halo (zero pill rectangles!).
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 600 22px "Palatino Linotype", Georgia, serif';
    for (const zone of ISLAND_ZONES) {
      const cfg = ZONE_LABEL_OFFSETS[zone.id];
      if (!cfg) continue;
      const p = this.worldToMap(zone.center.x, zone.center.z);
      const lx = p.x + cfg.dx;
      const ly = p.y + cfg.dy;
      ctx.lineWidth = 5;
      ctx.strokeStyle = zone.id === 'dock' ? 'rgba(14, 28, 38, 0.84)' : 'rgba(28, 22, 14, 0.72)';
      ctx.lineJoin = 'round';
      ctx.strokeText(cfg.label, lx, ly);
      ctx.fillStyle = '#f4ead2';
      ctx.fillText(cfg.label, lx, ly);
    }
    ctx.restore();

    // 8) Meera's directional player pin.
    const pp = this.worldToMap(playerPos.x, playerPos.z);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(244, 193, 93, 0.22)';
    ctx.fill();
    // Canvas (+X east, +Y south), yaw=0 faces north (-Z -> -Y on canvas).
    ctx.rotate(-playerYawRad);
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 10);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fillStyle = '#f8cb63';
    ctx.strokeStyle = '#12212b';
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  dispose(): void {
    this.container.innerHTML = '';
  }

  private worldToMap(wx: number, wz: number): { x: number; y: number } {
    const scale = BACKDROP_SIZE / (MAP_EXTENT_M * 2);
    return {
      x: (wx + MAP_EXTENT_M) * scale,
      y: (wz + MAP_EXTENT_M) * scale,
    };
  }

  private bakeChartBackdrop(): void {
    const bctx = this.backdrop.getContext('2d');
    if (!bctx) return;

    // Step 1: High-res shaded-relief bathymetry + topographic contour ImageData pass.
    const terrainCanvas = document.createElement('canvas');
    terrainCanvas.width = TERRAIN_RES;
    terrainCanvas.height = TERRAIN_RES;
    const tctx = terrainCanvas.getContext('2d');
    if (!tctx) return;

    const heights = new Float32Array(TERRAIN_RES * TERRAIN_RES);
    const scale = (MAP_EXTENT_M * 2) / TERRAIN_RES;
    for (let py = 0; py < TERRAIN_RES; py += 1) {
      const wz = py * scale - MAP_EXTENT_M;
      for (let px = 0; px < TERRAIN_RES; px += 1) {
        const wx = px * scale - MAP_EXTENT_M;
        heights[py * TERRAIN_RES + px] = sampleIslandHeight(wx, wz);
      }
    }

    const img = tctx.createImageData(TERRAIN_RES, TERRAIN_RES);
    const data = img.data;

    const seaDeep: [number, number, number] = [28, 57, 74];
    const seaMid: [number, number, number] = [39, 79, 98];
    const seaShallow: [number, number, number] = [66, 118, 134];
    const seaShoal: [number, number, number] = [104, 152, 160];
    const sand: [number, number, number] = [219, 200, 158];
    const grassLow: [number, number, number] = [125, 148, 102];
    const grassHigh: [number, number, number] = [148, 166, 118];
    const rockLow: [number, number, number] = [166, 160, 141];
    const rockHigh: [number, number, number] = [198, 190, 168];
    const marshTint: [number, number, number] = [94, 130, 114];
    const foam: [number, number, number] = [235, 236, 224];

    for (let py = 0; py < TERRAIN_RES; py += 1) {
      const wz = py * scale - MAP_EXTENT_M;
      const pyN = Math.max(0, py - 1);
      const pyS = Math.min(TERRAIN_RES - 1, py + 1);
      for (let px = 0; px < TERRAIN_RES; px += 1) {
        const wx = px * scale - MAP_EXTENT_M;
        const idx = py * TERRAIN_RES + px;
        const h = heights[idx] ?? -2;
        const pxW = Math.max(0, px - 1);
        const pxE = Math.min(TERRAIN_RES - 1, px + 1);

        let rgb: [number, number, number];

        if (h < WATER_LEVEL_Y) {
          const depth = WATER_LEVEL_Y - h;
          if (depth < 0.22) {
            rgb = mixRgb(foam, seaShoal, depth / 0.22);
          } else if (depth < 0.85) {
            rgb = mixRgb(seaShoal, seaShallow, (depth - 0.22) / 0.63);
          } else if (depth < 2.2) {
            rgb = mixRgb(seaShallow, seaMid, (depth - 0.85) / 1.35);
          } else {
            rgb = mixRgb(seaMid, seaDeep, clamp01((depth - 2.2) / 2.2));
          }
          // Subtle bathymetry ring lines around coastline shoals.
          if (
            Math.abs(depth - 0.72) < 0.045 ||
            Math.abs(depth - 1.65) < 0.055 ||
            Math.abs(depth - 2.65) < 0.06
          ) {
            rgb = mixRgb(rgb, [196, 222, 226], 0.26);
          }
          // Subtle horizontal water engraving inside the marsh lake & central pond.
          if (Math.hypot(wx - 35, wz - 3) < 16 || Math.hypot(wx - 1.5, wz + 4.5) < 8) {
            rgb = mixRgb(rgb, [54, 108, 114], 0.35);
          }
        } else {
          if (h < 0.25) {
            rgb = mixRgb(foam, sand, clamp01((h - WATER_LEVEL_Y) / 0.6));
          } else if (h < 1.2) {
            rgb = mixRgb(sand, grassLow, (h - 0.25) / 0.95);
          } else if (h < 4.5) {
            rgb = mixRgb(grassLow, grassHigh, (h - 1.2) / 3.3);
          } else if (h < 8.0) {
            rgb = mixRgb(grassHigh, rockLow, (h - 4.5) / 3.5);
          } else {
            rgb = mixRgb(rockLow, rockHigh, clamp01((h - 8.0) / 4.2));
          }

          // Hint mossy dampness around Sagar Taal perimeter.
          const marshDist = Math.hypot(wx - 35, wz - 3);
          if (marshDist < 17 && h < 2.2) {
            rgb = mixRgb(rgb, marshTint, 0.38 * (1 - marshDist / 17));
          }

          // Classic cartographic northwest hillshade.
          const hE = heights[py * TERRAIN_RES + pxE] ?? h;
          const hW = heights[py * TERRAIN_RES + pxW] ?? h;
          const hS = heights[pyS * TERRAIN_RES + px] ?? h;
          const hN = heights[pyN * TERRAIN_RES + px] ?? h;
          const gx = (hE - hW) / (scale * 2);
          const gz = (hS - hN) / (scale * 2);
          const shade = clamp01(0.54 + (-gx * 0.62 - gz * 0.62) * 0.48);
          const factor = 0.78 + shade * 0.42;
          rgb = [
            Math.min(255, Math.round(rgb[0] * factor)),
            Math.min(255, Math.round(rgb[1] * factor)),
            Math.min(255, Math.round(rgb[2] * factor)),
          ];

          // Delicate topographic contour ink lines every 2.0 m.
          const interval = 2.0;
          const level = Math.floor(h / interval);
          const levelE = Math.floor(hE / interval);
          const levelS = Math.floor(hS / interval);
          if (level !== levelE || level !== levelS) {
            rgb = mixRgb(rgb, [74, 58, 40], 0.32);
          }
        }

        // Crisp dark-sepia shoreline ink edge where water meets land.
        const hE = heights[py * TERRAIN_RES + pxE] ?? h;
        const hS = heights[pyS * TERRAIN_RES + px] ?? h;
        if ((h >= WATER_LEVEL_Y) !== (hE >= WATER_LEVEL_Y) || (h >= WATER_LEVEL_Y) !== (hS >= WATER_LEVEL_Y)) {
          rgb = [52, 62, 60];
        }

        // Gentle parchment paper grain across entire chart.
        const g = seededGrain(px, py) * 5.5;
        const out = idx * 4;
        data[out] = Math.max(0, Math.min(255, Math.round(rgb[0] + g)));
        data[out + 1] = Math.max(0, Math.min(255, Math.round(rgb[1] + g)));
        data[out + 2] = Math.max(0, Math.min(255, Math.round(rgb[2] + g)));
        data[out + 3] = 255;
      }
    }

    tctx.putImageData(img, 0, 0);
    bctx.imageSmoothingEnabled = true;
    bctx.drawImage(terrainCanvas, 0, 0, BACKDROP_SIZE, BACKDROP_SIZE);

    // Step 2: Subtle nautical rhumb lines radiating from off-center rose points.
    bctx.save();
    bctx.strokeStyle = 'rgba(244, 232, 200, 0.08)';
    bctx.lineWidth = 1.1;
    const roseOrigin = { x: 118, y: BACKDROP_SIZE - 118 };
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      bctx.beginPath();
      bctx.moveTo(roseOrigin.x, roseOrigin.y);
      bctx.lineTo(roseOrigin.x + Math.cos(a) * 1400, roseOrigin.y + Math.sin(a) * 1400);
      bctx.stroke();
    }
    bctx.restore();

    // Step 3: Gentle cartographic sea wave ripples around outer open water.
    this.drawSeaWaves(bctx);

    // Step 4: Nature scatter (orchard trees, pines, dead marsh trees, cliff boulders).
    const clusters = buildInstancedClusters();
    for (const cluster of clusters) {
      if (cluster.kind === 'apple') {
        for (const inst of cluster.instances) {
          const p = this.worldToMap(inst.position.x, inst.position.z);
          this.drawAppleTree(bctx, p.x, p.y, 10.5 * inst.scale);
        }
      } else if (cluster.kind === 'pine') {
        for (const inst of cluster.instances) {
          const p = this.worldToMap(inst.position.x, inst.position.z);
          this.drawPineTree(bctx, p.x, p.y, 9.5 * inst.scale, inst.rotationY);
        }
      } else if (cluster.kind === 'marsh-tree') {
        for (const inst of cluster.instances) {
          const p = this.worldToMap(inst.position.x, inst.position.z);
          this.drawMarshTree(bctx, p.x, p.y, 9.5 * inst.scale, inst.rotationY);
        }
      } else if (cluster.kind === 'rock') {
        for (const inst of cluster.instances) {
          const p = this.worldToMap(inst.position.x, inst.position.z);
          this.drawRock(bctx, p.x, p.y, 7 * inst.scale);
        }
      }
    }

    // Step 5: Sagar Taal boardwalk planks & neutral stepping stones (no puzzle spoilers!).
    bctx.save();
    bctx.lineCap = 'round';
    bctx.lineJoin = 'round';
    bctx.beginPath();
    BOARDWALK_POINTS.forEach((pt, idx) => {
      const p = this.worldToMap(pt.x, pt.z);
      if (idx === 0) bctx.moveTo(p.x, p.y);
      else bctx.lineTo(p.x, p.y);
    });
    bctx.strokeStyle = '#4e351e';
    bctx.lineWidth = 11;
    bctx.stroke();
    bctx.strokeStyle = '#b98f60';
    bctx.lineWidth = 6.5;
    bctx.stroke();
    for (const st of STEPPING_STONES) {
      const p = this.worldToMap(st.x, st.z);
      bctx.fillStyle = '#c5bfb0';
      bctx.strokeStyle = '#4f4a3f';
      bctx.lineWidth = 1.6;
      bctx.beginPath();
      bctx.ellipse(p.x, p.y, 5.5, 4.4, 0.3, 0, Math.PI * 2);
      bctx.fill();
      bctx.stroke();
    }
    bctx.restore();

    // Step 6: Hand-illustrated landmarks.
    this.drawStructures(bctx);

    // Step 7: Soft vignette + fine sepia chart border + compass rose + 20 m scale rule.
    const vig = bctx.createRadialGradient(
      BACKDROP_SIZE * 0.5,
      BACKDROP_SIZE * 0.5,
      BACKDROP_SIZE * 0.34,
      BACKDROP_SIZE * 0.5,
      BACKDROP_SIZE * 0.5,
      BACKDROP_SIZE * 0.72,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8, 18, 28, 0.46)');
    bctx.fillStyle = vig;
    bctx.fillRect(0, 0, BACKDROP_SIZE, BACKDROP_SIZE);

    bctx.save();
    bctx.strokeStyle = 'rgba(232, 204, 148, 0.42)';
    bctx.lineWidth = 2;
    bctx.strokeRect(18, 18, BACKDROP_SIZE - 36, BACKDROP_SIZE - 36);
    bctx.strokeStyle = 'rgba(232, 204, 148, 0.22)';
    bctx.lineWidth = 1;
    bctx.strokeRect(26, 26, BACKDROP_SIZE - 52, BACKDROP_SIZE - 52);
    bctx.restore();

    this.drawCompassRose(bctx, 118, BACKDROP_SIZE - 118, 56);
    this.drawScaleBar(bctx, BACKDROP_SIZE - 56, BACKDROP_SIZE - 56);
  }

  private drawSeaWaves(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(210, 232, 236, 0.16)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    const spots: [number, number][] = [
      [-55, -52],
      [-48, -42],
      [48, -50],
      [54, -38],
      [-56, 26],
      [-46, 52],
      [52, 28],
      [46, 48],
      [18, -56],
      [-26, -58],
    ];
    for (const [wx, wz] of spots) {
      const p = this.worldToMap(wx, wz);
      for (let row = 0; row < 2; row += 1) {
        const y = p.y + row * 9;
        ctx.beginPath();
        ctx.moveTo(p.x - 16 + row * 6, y);
        ctx.quadraticCurveTo(p.x - 8 + row * 6, y - 4, p.x + row * 6, y);
        ctx.quadraticCurveTo(p.x + 8 + row * 6, y - 4, p.x + 16 + row * 6, y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawAppleTree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(26, 36, 20, 0.28)';
    ctx.beginPath();
    ctx.arc(x + 2, y + 3, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5f844c';
    ctx.strokeStyle = '#314426';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4745c';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.15, 2.0, 0, Math.PI * 2);
    ctx.arc(x + r * 0.28, y + r * 0.22, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPineTree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(18, 28, 18, 0.26)';
    ctx.beginPath();
    ctx.arc(2, 3, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b5d44';
    ctx.strokeStyle = '#203626';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.56;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawMarshTree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = '#3c342b';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = '#4e4135';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawRock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.save();
    ctx.fillStyle = '#8d877a';
    ctx.strokeStyle = '#4b463d';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawStructures(ctx: CanvasRenderingContext2D): void {
    const scale = BACKDROP_SIZE / (MAP_EXTENT_M * 2);

    for (const s of ISLAND_STRUCTURES) {
      if (s.kind === 'boardwalk' || s.kind === 'chapel-mirror' || s.kind === 'windmill-crank') continue;
      const p = this.worldToMap(s.position.x, s.position.z);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-s.yawRad);

      if (s.kind === 'pier') {
        const w = s.size.x * scale;
        const d = s.size.z * scale;
        ctx.fillStyle = '#8f6942';
        ctx.strokeStyle = '#3f2c18';
        ctx.lineWidth = 2;
        ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
        ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
        // Subtle timber plank lines.
        ctx.strokeStyle = 'rgba(58, 38, 18, 0.42)';
        ctx.lineWidth = 1;
        for (let py = -d * 0.42; py < d * 0.46; py += 7) {
          ctx.beginPath();
          ctx.moveTo(-w * 0.48, py);
          ctx.lineTo(w * 0.48, py);
          ctx.stroke();
        }
      } else if (s.kind === 'ferry' || s.kind === 'rowboat') {
        const w = s.size.x * scale * 0.9;
        const d = s.size.z * scale * 0.9;
        ctx.fillStyle = s.kind === 'ferry' ? '#9e6b43' : '#b28256';
        ctx.strokeStyle = '#332012';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -d * 0.55);
        ctx.quadraticCurveTo(w * 0.62, 0, 0, d * 0.55);
        ctx.quadraticCurveTo(-w * 0.62, 0, 0, -d * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (s.kind === 'well') {
        const r = Math.max(8, s.size.x * scale * 0.55);
        ctx.fillStyle = '#aba69a';
        ctx.strokeStyle = '#474238';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2d5c6c';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.kind === 'cottage' || s.kind === 'bakery' || s.kind === 'orchard-shed' || s.kind === 'keeper-cottage') {
        const w = s.size.x * scale * 0.85;
        const d = s.size.z * scale * 0.85;
        const roofA = s.kind === 'bakery' ? '#b8684b' : s.kind === 'orchard-shed' ? '#8c694a' : '#6f7e8a';
        const roofB = s.kind === 'bakery' ? '#8f4931' : s.kind === 'orchard-shed' ? '#664a30' : '#4e5a64';
        // Drop shadow.
        ctx.fillStyle = 'rgba(26, 20, 14, 0.34)';
        ctx.fillRect(-w * 0.5 + 3, -d * 0.5 + 4, w, d);
        // Pitched roof two-tone slopes.
        ctx.fillStyle = roofA;
        ctx.fillRect(-w * 0.5, -d * 0.5, w * 0.5, d);
        ctx.fillStyle = roofB;
        ctx.fillRect(0, -d * 0.5, w * 0.5, d);
        ctx.strokeStyle = '#2d231a';
        ctx.lineWidth = 2;
        ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
        // Roof ridge line.
        ctx.strokeStyle = 'rgba(244, 228, 198, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -d * 0.48);
        ctx.lineTo(0, d * 0.48);
        ctx.stroke();
      } else if (s.kind === 'windmill') {
        const r = Math.max(16, s.size.x * scale * 0.42);
        ctx.fillStyle = 'rgba(28, 22, 16, 0.3)';
        ctx.beginPath();
        ctx.arc(3, 4, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ddd0b6';
        ctx.strokeStyle = '#473623';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 4-vane cross sails.
        for (let i = 0; i < 4; i += 1) {
          ctx.save();
          ctx.rotate(i * Math.PI * 0.5 + 0.35);
          ctx.fillStyle = '#f5ead2';
          ctx.strokeStyle = '#5a4024';
          ctx.lineWidth = 1.4;
          ctx.fillRect(3, -3.5, r * 1.45, 7);
          ctx.strokeRect(3, -3.5, r * 1.45, 7);
          ctx.restore();
        }
        ctx.fillStyle = '#8b5e36';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.kind === 'chapel-ruins') {
        const w = s.size.x * scale * 0.85;
        const d = s.size.z * scale * 0.78;
        ctx.fillStyle = 'rgba(130, 128, 118, 0.55)';
        ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
        ctx.strokeStyle = '#44413a';
        ctx.lineWidth = 5;
        ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
        // Open arched south doorway gap.
        ctx.fillStyle = '#d4ccb8';
        ctx.fillRect(-8, d * 0.5 - 4, 16, 8);
        // Inner stone altar line.
        ctx.fillStyle = '#736f65';
        ctx.fillRect(-10, -d * 0.35, 20, 7);
      } else if (s.kind === 'lighthouse') {
        const r = Math.max(18, s.size.x * scale * 0.52);
        ctx.fillStyle = 'rgba(24, 20, 16, 0.38)';
        ctx.beginPath();
        ctx.arc(4, 5, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2ece0';
        ctx.strokeStyle = '#332820';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Classic coastal red beacon band.
        ctx.fillStyle = '#b9483b';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
        ctx.fill();
        // Lantern room dome.
        ctx.fillStyle = '#e7c676';
        ctx.strokeStyle = '#4a3518';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawHarborShip(ctx: CanvasRenderingContext2D, pose: { x: number; z: number; yaw: number }): void {
    const p = this.worldToMap(pose.x, pose.z);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-pose.yaw);
    ctx.fillStyle = 'rgba(10, 20, 28, 0.4)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 11, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wooden *kotia* hull.
    ctx.fillStyle = '#99643a';
    ctx.strokeStyle = '#2f1c0e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.quadraticCurveTo(13, -4, 9, 25);
    ctx.lineTo(-9, 25);
    ctx.quadraticCurveTo(-13, -4, 0, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Lateen cream sail silhouette.
    ctx.fillStyle = '#efe4ce';
    ctx.strokeStyle = '#6c5130';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-11, -6);
    ctx.quadraticCurveTo(2, -16, 13, 2);
    ctx.quadraticCurveTo(0, -2, -11, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawCompassRose(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle backing disc.
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(16, 32, 44, 0.56)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 204, 148, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner ring.
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(232, 204, 148, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 4 minor points (NE, SE, SW, NW).
    for (let i = 0; i < 4; i += 1) {
      ctx.save();
      ctx.rotate(Math.PI * 0.25 + i * Math.PI * 0.5);
      ctx.fillStyle = '#b49866';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.66);
      ctx.lineTo(5.5, 0);
      ctx.lineTo(-5.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4 cardinal points (North gilded ochre).
    for (let i = 0; i < 4; i += 1) {
      ctx.save();
      ctx.rotate(i * Math.PI * 0.5);
      ctx.fillStyle = i === 0 ? '#f0bf5a' : '#e6d8ba';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = i === 0 ? '#9c6c22' : '#7c6f59';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(-8, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.font = 'bold 16px "Palatino Linotype", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8d27d';
    ctx.fillText('N', 0, -r - 12);
    ctx.fillStyle = 'rgba(232, 218, 190, 0.72)';
    ctx.font = '600 12px "Palatino Linotype", Georgia, serif';
    ctx.fillText('S', 0, r + 12);
    ctx.fillText('E', r + 12, 0);
    ctx.fillText('W', -r - 12, 0);
    ctx.restore();
  }

  private drawScaleBar(ctx: CanvasRenderingContext2D, rightX: number, y: number): void {
    const barPx = (20 / (MAP_EXTENT_M * 2)) * BACKDROP_SIZE;
    const x0 = rightX - barPx;
    ctx.save();
    ctx.strokeStyle = '#e8d8b6';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(rightX, y);
    ctx.moveTo(x0, y - 6);
    ctx.lineTo(x0, y + 6);
    ctx.moveTo(x0 + barPx * 0.5, y - 4);
    ctx.lineTo(x0 + barPx * 0.5, y + 4);
    ctx.moveTo(rightX, y - 6);
    ctx.lineTo(rightX, y + 6);
    ctx.stroke();

    ctx.font = 'italic 15px "Palatino Linotype", Georgia, serif';
    ctx.fillStyle = '#efe2c4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('20 m', x0 + barPx * 0.5, y - 9);
    ctx.restore();
  }
}
