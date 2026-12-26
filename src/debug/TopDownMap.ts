import {
  ISLAND_LAMPS,
  ISLAND_PATHS,
  ISLAND_SHORTCUT_GATES,
  ISLAND_STRUCTURES,
  ISLAND_ZONES,
  sampleIslandHeight,
  WATER_LEVEL_Y,
} from '../world/islandLayout';
import type { IslandState } from '../world/IslandState';

const MAP_EXTENT_M = 66;

/**
 * Renders an accurate, data-driven top-down map of Hollowmere Island onto a 2D canvas.
 * The terrain elevation backdrop is baked once into an offscreen canvas so live player
 * tracking costs virtually zero CPU time per frame.
 */
export class TopDownMap {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly backdrop: HTMLCanvasElement;
  private readonly size = 560;
  private visible = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.container.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'map-card';

    const title = document.createElement('div');
    title.className = 'map-title';
    title.textContent = 'HOLLOWMERE ISLAND — TOP-DOWN MAP (M to close)';
    card.appendChild(title);

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.canvas.className = 'map-canvas';
    this.ctx = this.canvas.getContext('2d');
    card.appendChild(this.canvas);

    const legend = document.createElement('div');
    legend.className = 'map-legend';
    legend.textContent =
      '1–6 Teleport  ·  Red bar = Fog barrier  ·  Gold dashed = Shortcut  ·  Amber dot = Lit lamp  ·  North ↑';
    card.appendChild(legend);

    this.container.appendChild(card);

    this.backdrop = document.createElement('canvas');
    this.backdrop.width = this.size;
    this.backdrop.height = this.size;
    this.bakeTerrainBackdrop();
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
  ): void {
    if (!this.visible || !this.ctx) return;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, this.size, this.size);
    ctx.drawImage(this.backdrop, 0, 0);

    // Draw paths.
    for (const path of ISLAND_PATHS) {
      ctx.save();
      ctx.beginPath();
      path.waypoints.forEach((wp, idx) => {
        const p = this.worldToMap(wp.x, wp.z);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      if (path.category === 'shortcut' && path.shortcutId) {
        const open = state.isShortcutOpen(path.shortcutId);
        ctx.strokeStyle = open ? '#f7c982' : 'rgba(220, 120, 90, 0.85)';
        ctx.lineWidth = open ? 4 : 3;
        ctx.setLineDash([7, 6]);
      } else if (path.category === 'loop-return') {
        ctx.strokeStyle = 'rgba(235, 224, 198, 0.65)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([6, 4]);
      } else {
        ctx.strokeStyle = '#d6c19e';
        ctx.lineWidth = 5;
      }
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // Draw structure footprints.
    for (const s of ISLAND_STRUCTURES) {
      const p = this.worldToMap(s.position.x, s.position.z);
      const scale = this.size / (MAP_EXTENT_M * 2);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-s.yawRad);
      ctx.fillStyle = s.kind === 'lighthouse' ? '#f5efe1' : 'rgba(42, 50, 58, 0.78)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      const w = Math.max(4, s.size.x * scale);
      const d = Math.max(4, s.size.z * scale);
      ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
      ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
      ctx.restore();
    }

    // Draw fog barriers.
    for (const zone of ISLAND_ZONES) {
      if (!zone.barrier) continue;
      const open = state.isBarrierOpen(zone.id);
      const p = this.worldToMap(zone.barrier.position.x, zone.barrier.position.z);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-zone.barrier.yawRad);
      ctx.strokeStyle = open ? 'rgba(130, 210, 160, 0.55)' : '#e65f50';
      ctx.lineWidth = open ? 2 : 5;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Draw shortcut gates.
    for (const gate of ISLAND_SHORTCUT_GATES) {
      const open = state.isShortcutOpen(gate.id);
      const p = this.worldToMap(gate.position.x, gate.position.z);
      ctx.save();
      ctx.fillStyle = open ? '#7fd696' : '#e68c50';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw lamps L1..L5.
    for (const lamp of ISLAND_LAMPS) {
      const lit = state.isLampLit(lamp.id);
      const p = this.worldToMap(lamp.position.x, lamp.position.z);
      ctx.save();
      ctx.fillStyle = lit ? '#ffcb57' : '#8594a1';
      ctx.strokeStyle = lit ? '#fff5d1' : '#2a333b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, lit ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.fillStyle = '#fff';
      ctx.fillText(lamp.id, p.x + 8, p.y + 3);
      ctx.restore();
    }

    // Draw zone labels.
    ctx.font = 'bold 12px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const zone of ISLAND_ZONES) {
      const p = this.worldToMap(zone.center.x, zone.center.z);
      ctx.fillStyle = 'rgba(15, 22, 28, 0.72)';
      const text = `${zone.index}. ${zone.name}`;
      const metrics = ctx.measureText(text);
      ctx.fillRect(p.x - metrics.width * 0.5 - 5, p.y - 24, metrics.width + 10, 17);
      ctx.fillStyle = zone.color;
      ctx.fillText(text, p.x, p.y - 11);
    }

    // Draw player directional marker.
    const pp = this.worldToMap(playerPos.x, playerPos.z);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    // In canvas (+X east, +Y south), yaw=0 faces north (-Z -> -Y on canvas).
    ctx.rotate(-playerYawRad);
    ctx.fillStyle = '#f7c982';
    ctx.strokeStyle = '#141a21';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Scale bar (20 m) and coordinates readout.
    ctx.fillStyle = 'rgba(15, 22, 28, 0.78)';
    ctx.fillRect(10, this.size - 34, 210, 24);
    ctx.fillStyle = '#edf2f6';
    ctx.textAlign = 'left';
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillText(
      `Mira: (${playerPos.x.toFixed(1)}, ${playerPos.y.toFixed(1)}, ${playerPos.z.toFixed(1)}) m`,
      18,
      this.size - 18,
    );

    const barPx = (20 / (MAP_EXTENT_M * 2)) * this.size;
    ctx.strokeStyle = '#edf2f6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.size - 20 - barPx, this.size - 16);
    ctx.lineTo(this.size - 20, this.size - 16);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText('20 m', this.size - 20, this.size - 22);
  }

  dispose(): void {
    this.container.innerHTML = '';
  }

  private worldToMap(wx: number, wz: number): { x: number; y: number } {
    const scale = this.size / (MAP_EXTENT_M * 2);
    return {
      x: (wx + MAP_EXTENT_M) * scale,
      y: (wz + MAP_EXTENT_M) * scale,
    };
  }

  private bakeTerrainBackdrop(): void {
    const bctx = this.backdrop.getContext('2d');
    if (!bctx) return;
    const step = 2;
    const scale = (MAP_EXTENT_M * 2) / this.size;

    for (let py = 0; py < this.size; py += step) {
      const wz = py * scale - MAP_EXTENT_M;
      for (let px = 0; px < this.size; px += step) {
        const wx = px * scale - MAP_EXTENT_M;
        const h = sampleIslandHeight(wx, wz);

        if (h < WATER_LEVEL_Y - 0.65) {
          bctx.fillStyle = '#294c5c';
        } else if (h < WATER_LEVEL_Y) {
          bctx.fillStyle = '#3b6d7f';
        } else if (h < 0.35) {
          bctx.fillStyle = '#a79b7e';
        } else if (h < 3.0) {
          bctx.fillStyle = '#5e7951';
        } else if (h < 7.0) {
          bctx.fillStyle = '#6f8564';
        } else if (h < 10.5) {
          bctx.fillStyle = '#7c817d';
        } else {
          bctx.fillStyle = '#9aa09a';
        }
        bctx.fillRect(px, py, step, step);
      }
    }
  }
}
