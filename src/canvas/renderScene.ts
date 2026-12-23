import type { MutableRefObject } from 'react';
import { PIXELS_PER_METER } from '../constants/editor';
import { SYMBOL_CATALOG } from '../constants/symbolCatalog';
import type { CanvasInteractionState, ViewportState } from '../types/editor';
import type {
  ConduitItem,
  DimensionItem,
  ElementKind,
  ProjectDocument,
  ReferenceImageItem,
  RoomTextItem,
  SymbolItem,
  WallItem,
} from '../types/project';
import {
  findWallJunctionPoints,
  formatMeters,
  getAllLayeredItems,
  getConduitLabelPos,
  getDimensionLinePoints,
  getRotateHandlePos,
  getSymbolLabelPos,
  getSymbolLabelText,
  getSymbolScale,
  getWallDoorCuts,
  isLayeredItemVisible,
} from '../utils/geometry';
import { circuitTagMatches, computeConduitFill } from '../utils/schedule';
import { drawSymbolShape } from './drawSymbols';

function drawGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  gridStepMeters: number,
  view: ViewportState,
  isDark: boolean
): void {
  const stepPx = (gridStepMeters || 0.25) * PIXELS_PER_METER * view.scale;
  if (stepPx < 6) return;

  const startX = ((view.offsetX % stepPx) + stepPx) % stepPx;
  const startY = ((view.offsetY % stepPx) + stepPx) % stepPx;

  ctx.strokeStyle = isDark ? 'rgba(51, 65, 85, 0.35)' : 'rgba(203, 213, 225, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = startX; x < width; x += stepPx) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = startY; y < height; y += stepPx) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
}

function drawImageItem(
  ctx: CanvasRenderingContext2D,
  item: ReferenceImageItem,
  selected: boolean,
  imageCache: MutableRefObject<Record<string, HTMLImageElement>>,
  onImageLoaded?: () => void
): void {
  let cached = imageCache.current[item.id];
  if (!cached && item.src) {
    cached = new Image();
    cached.onload = () => onImageLoaded?.();
    cached.src = item.src;
    imageCache.current[item.id] = cached;
  }

  ctx.save();
  ctx.globalAlpha = item.opacity ?? 0.65;
  if (cached && cached.complete && cached.naturalWidth > 0) {
    ctx.drawImage(cached, item.x, item.y, item.width, item.height);
  } else {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.fillRect(item.x, item.y, item.width, item.height);
  }
  ctx.globalAlpha = 1;

  if (selected) {
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(item.x, item.y, item.width, item.height);
    ctx.setLineDash([]);
    if (!item.locked) {
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(item.x + item.width - 5, item.y + item.height - 5, 10, 10);
    }
  }
  ctx.restore();
}

function drawLockBadge(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Mini padlock glyph
  ctx.strokeStyle = '#fbbf24';
  ctx.fillStyle = '#fbbf24';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -1.6, 2.1, Math.PI, 0);
  ctx.stroke();
  ctx.fillRect(-3, -1.5, 6, 4.8);
  ctx.restore();
}

function drawWallItem(
  ctx: CanvasRenderingContext2D,
  item: WallItem,
  allWalls: WallItem[],
  symbols: SymbolItem[],
  globalSymbolScale: number,
  selected: boolean,
  isDark: boolean
): void {
  const dx = item.x2 - item.x1;
  const dy = item.y2 - item.y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;

  const ux = dx / len;
  const uy = dy / len;
  const cuts = getWallDoorCuts(item, symbols, globalSymbolScale, allWalls);

  ctx.save();
  const selColor = item.locked ? '#f59e0b' : '#EA580C';
  ctx.strokeStyle = selected ? selColor : item.color || (isDark ? '#e2e8f0' : '#0f172a');
  ctx.lineWidth = item.thickness || 8;
  ctx.lineCap = 'square';

  let cursor = 0;
  for (const [cs, ce] of cuts) {
    if (cs > cursor) {
      ctx.beginPath();
      ctx.moveTo(item.x1 + ux * cursor, item.y1 + uy * cursor);
      ctx.lineTo(item.x1 + ux * cs, item.y1 + uy * cs);
      ctx.stroke();
    }
    cursor = Math.max(cursor, ce);
  }
  if (cursor < len) {
    ctx.beginPath();
    ctx.moveTo(item.x1 + ux * cursor, item.y1 + uy * cursor);
    ctx.lineTo(item.x2, item.y2);
    ctx.stroke();
  }

  if (selected) {
    if (item.locked) {
      drawLockBadge(ctx, (item.x1 + item.x2) / 2, (item.y1 + item.y2) / 2);
    } else {
      ctx.fillStyle = '#EA580C';
      [
        { x: item.x1, y: item.y1 },
        { x: item.x2, y: item.y2 },
      ].forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
  ctx.restore();
}

function drawConduitItem(
  ctx: CanvasRenderingContext2D,
  item: ConduitItem,
  selected: boolean,
  isDark: boolean
): void {
  ctx.save();
  const fillInfo = computeConduitFill(item);
  const strokeColor = selected
    ? '#EA580C'
    : fillInfo.isOverfilled
      ? '#d97706'
      : item.color || (isDark ? '#38bdf8' : '#0284c7');
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = selected ? 2.4 : fillInfo.isOverfilled ? 2.1 : 1.7;

  if (item.style === 'wall') ctx.setLineDash([7, 5]);
  else if (item.style === 'apparent') ctx.setLineDash([10, 3, 2, 3]);

  ctx.beginPath();
  ctx.moveTo(item.x1, item.y1);
  ctx.quadraticCurveTo(item.cx, item.cy, item.x2, item.y2);
  ctx.stroke();
  ctx.setLineDash([]);

  const mx = 0.25 * item.x1 + 0.5 * item.cx + 0.25 * item.x2;
  const my = 0.25 * item.y1 + 0.5 * item.cy + 0.25 * item.y2;
  const angle = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
  const w = item.wires;
  const total = w.phase + w.neutral + w.ground + w.returnW;

  if (total > 0) {
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(angle);
    let offset = -((total - 1) * 4) / 2;
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = strokeColor;

    for (let i = 0; i < w.phase; i++) {
      ctx.beginPath();
      ctx.moveTo(offset, -7);
      ctx.lineTo(offset, 7);
      ctx.stroke();
      offset += 4;
    }
    for (let i = 0; i < w.neutral; i++) {
      ctx.beginPath();
      ctx.moveTo(offset, -7);
      ctx.lineTo(offset, 7);
      ctx.moveTo(offset, -7);
      ctx.lineTo(offset + 3.5, -7);
      ctx.stroke();
      offset += 4.5;
    }
    for (let i = 0; i < w.ground; i++) {
      ctx.beginPath();
      ctx.moveTo(offset, -7);
      ctx.lineTo(offset, 7);
      ctx.moveTo(offset - 2.5, -7);
      ctx.lineTo(offset + 2.5, -7);
      ctx.stroke();
      offset += 4.5;
    }
    for (let i = 0; i < w.returnW; i++) {
      ctx.beginPath();
      ctx.moveTo(offset, -7);
      ctx.lineTo(offset, 0);
      ctx.stroke();
      offset += 4;
    }
    ctx.restore();
  }

  const labelPos = getConduitLabelPos(item);
  const diameterTag = item.diameterMm && item.diameterMm > 20 ? ` Ø${item.diameterMm}` : '';
  const displayLabel = item.circuit ? `${item.circuit}${diameterTag}` : diameterTag.trim();
  if (displayLabel && labelPos) {
    ctx.save();
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = strokeColor;
    ctx.fillText(displayLabel, labelPos.x, labelPos.y);
    if (selected) {
      const w = ctx.measureText(displayLabel).width;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.strokeRect(labelPos.x - 2, labelPos.y - 9.5, w + 4, 12.5);
    }
    ctx.restore();
  }

  if (selected) {
    if (item.locked) {
      drawLockBadge(ctx, mx, my);
    } else {
      ctx.fillStyle = '#EA580C';
      [
        { x: item.x1, y: item.y1 },
        { x: item.x2, y: item.y2 },
      ].forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(item.cx, item.cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSymbolItem(
  ctx: CanvasRenderingContext2D,
  item: SymbolItem,
  globalScale: number,
  selected: boolean,
  isDark: boolean
): void {
  const sc = getSymbolScale(item, globalScale);
  const fg = selected ? '#EA580C' : isDark ? '#f8fafc' : '#0f172a';
  const bg = isDark ? '#020617' : '#ffffff';

  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(((item.rotation || 0) * Math.PI) / 180);
  ctx.scale((item.flipX ? -1 : 1) * sc, (item.flipY ? -1 : 1) * sc);
  drawSymbolShape(ctx, item, sc, fg, bg);
  ctx.restore();

  const labelText = getSymbolLabelText(item);
  if (labelText) {
    const pos = getSymbolLabelPos(item, globalScale);
    if (pos) {
      ctx.save();
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = selected ? '#EA580C' : isDark ? '#cbd5e1' : '#1e293b';
      ctx.fillText(labelText, pos.x, pos.y);
      if (selected) {
        const w = ctx.measureText(labelText).width;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(pos.x - 2, pos.y - 10, w + 4, 13);
      }
      ctx.restore();
    }
  }

  if (selected) {
    ctx.save();
    ctx.strokeStyle = item.locked ? '#f59e0b' : '#EA580C';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(item.x, item.y, 18 * sc + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (item.locked) {
      drawLockBadge(ctx, item.x + 14 * sc + 6, item.y - 14 * sc - 4);
    } else {
      const rh = getRotateHandlePos(item, globalScale);
      ctx.beginPath();
      ctx.moveTo(item.x, item.y);
      ctx.lineTo(rh.x, rh.y);
      ctx.strokeStyle = '#10b981';
      ctx.stroke();

      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(rh.x, rh.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawRoomTextItem(
  ctx: CanvasRenderingContext2D,
  item: RoomTextItem,
  selected: boolean,
  isDark: boolean
): void {
  ctx.save();

  if (Array.isArray(item.polygon) && item.polygon.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(item.polygon[0].x, item.polygon[0].y);
    for (let i = 1; i < item.polygon.length; i++) {
      ctx.lineTo(item.polygon[i].x, item.polygon[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = selected
      ? 'rgba(234, 88, 12, 0.08)'
      : isDark
        ? 'rgba(148, 163, 184, 0.07)'
        : 'rgba(15, 23, 42, 0.04)';
    ctx.fill();
    ctx.strokeStyle = selected
      ? '#EA580C'
      : isDark
        ? 'rgba(148, 163, 184, 0.35)'
        : 'rgba(100, 116, 139, 0.4)';
    ctx.lineWidth = selected ? 1.5 : 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.textAlign = 'center';
  ctx.font = '700 11px Inter, sans-serif';
  ctx.fillStyle = selected ? '#EA580C' : item.color || (isDark ? '#e2e8f0' : '#0f172a');
  ctx.fillText(String(item.label || 'AMBIENTE').toUpperCase(), item.x, item.y);
  if (item.area) {
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
    ctx.fillText(item.area, item.x, item.y + 13);
  }
  if (selected) {
    ctx.strokeStyle = item.locked ? '#f59e0b' : '#EA580C';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(item.x - 54, item.y - 13, 108, item.area ? 31 : 18);
    ctx.setLineDash([]);
    if (item.locked) {
      drawLockBadge(ctx, item.x + 54, item.y - 13);
    }
  }
  ctx.restore();
}

function drawDimensionItem(
  ctx: CanvasRenderingContext2D,
  item: DimensionItem,
  selected: boolean,
  isDark: boolean
): void {
  const geom = getDimensionLinePoints(item);
  if (geom.lengthPx < 1) return;

  const strokeColor = selected
    ? item.locked
      ? '#f59e0b'
      : '#EA580C'
    : item.color || (isDark ? '#94a3b8' : '#475569');
  const extSign = item.offsetPx >= 0 ? 1 : -1;
  const overshoot = 5 * extSign;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = selected ? 1.5 : 1.1;

  // Extension lines from anchor points to offset dimension line
  ctx.beginPath();
  ctx.moveTo(item.x1, item.y1);
  ctx.lineTo(geom.a.x + geom.nx * overshoot, geom.a.y + geom.ny * overshoot);
  ctx.moveTo(item.x2, item.y2);
  ctx.lineTo(geom.b.x + geom.nx * overshoot, geom.b.y + geom.ny * overshoot);
  ctx.stroke();

  // Main dimension line
  ctx.beginPath();
  ctx.moveTo(geom.a.x, geom.a.y);
  ctx.lineTo(geom.b.x, geom.b.y);
  ctx.stroke();

  // Architectural 45° tick marks at endpoints
  const tickLen = 4.5;
  const tickAngle = geom.angleRad + Math.PI / 4;
  const tx = Math.cos(tickAngle) * tickLen;
  const ty = Math.sin(tickAngle) * tickLen;
  ctx.lineWidth = selected ? 1.9 : 1.5;
  ctx.beginPath();
  ctx.moveTo(geom.a.x - tx, geom.a.y - ty);
  ctx.lineTo(geom.a.x + tx, geom.a.y + ty);
  ctx.moveTo(geom.b.x - tx, geom.b.y - ty);
  ctx.lineTo(geom.b.x + tx, geom.b.y + ty);
  ctx.stroke();

  // Rotated upright dimension label
  const label =
    item.customLabel && item.customLabel.trim()
      ? item.customLabel.trim()
      : `${formatMeters(geom.lengthMeters).replace('.', ',')} m`;
  let textAngle = geom.angleRad;
  if (textAngle > Math.PI / 2 || textAngle <= -Math.PI / 2) {
    textAngle += Math.PI;
  }

  ctx.save();
  ctx.translate(geom.mid.x, geom.mid.y);
  ctx.rotate(textAngle);
  ctx.font = '600 9.5px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = isDark ? '#020617' : '#f8fafc';
  ctx.fillRect(-tw / 2 - 3, -12, tw + 6, 12);
  ctx.textAlign = 'center';
  ctx.fillStyle = selected ? strokeColor : isDark ? '#e2e8f0' : '#0f172a';
  ctx.fillText(label, 0, -3);
  ctx.restore();

  if (selected) {
    if (item.locked) {
      drawLockBadge(ctx, geom.mid.x, geom.mid.y);
    } else {
      ctx.fillStyle = '#EA580C';
      [
        { x: item.x1, y: item.y1 },
        { x: item.x2, y: item.y2 },
      ].forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
  ctx.restore();
}

function drawOverlays(
  ctx: CanvasRenderingContext2D,
  view: ViewportState,
  interaction: CanvasInteractionState
): void {
  if (interaction.isDrawing && interaction.drawStart) {
    const p1 = interaction.drawStart;
    const p2 = interaction.mouseWorld;
    ctx.save();
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = interaction.tool === 'wall' ? 8 : 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const distM = formatMeters(Math.hypot(p2.x - p1.x, p2.y - p1.y) / PIXELS_PER_METER);
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#EA580C';
    ctx.fillText(`${distM} m`, (p1.x + p2.x) / 2 + 8, (p1.y + p2.y) / 2 - 8);
    ctx.restore();
  }

  if (interaction.tool === 'ruler' && interaction.rulerStart && interaction.rulerEnd) {
    const p1 = interaction.rulerStart;
    const p2 = interaction.rulerEnd;
    const dxPx = p2.x - p1.x;
    const dyPx = p2.y - p1.y;
    const distM = formatMeters(Math.hypot(dxPx, dyPx) / PIXELS_PER_METER);
    const dxM = formatMeters(Math.abs(dxPx) / PIXELS_PER_METER);
    const dyM = formatMeters(Math.abs(dyPx) / PIXELS_PER_METER);
    const inv = 1 / view.scale;

    ctx.save();
    if (Math.abs(dxPx) > 4 && Math.abs(dyPx) > 4) {
      ctx.strokeStyle = 'rgba(16,185,129,0.45)';
      ctx.lineWidth = 1.2 * inv;
      ctx.setLineDash([4 * inv, 4 * inv]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.2 * inv;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    [p1, p2].forEach((pt) => {
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4.5 * inv, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.2 * inv;
      ctx.stroke();
    });

    ctx.translate((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
    ctx.scale(inv, inv);
    const sub = Math.abs(dxPx) > 4 && Math.abs(dyPx) > 4 ? `ΔX: ${dxM}m  ΔY: ${dyM}m` : '';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    const mw = ctx.measureText(`${distM} m`).width;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    const sw = sub ? ctx.measureText(sub).width : 0;
    const bw = Math.max(mw, sw) + 18;
    const bh = sub ? 38 : 24;
    const by = -bh - 10;

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, by, bw, bh, 7);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#34d399';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(`${distM} m`, 0, by + 16);
    if (sub) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(sub, 0, by + 30);
    }
    ctx.restore();
  }

  if (interaction.tool === 'area' && interaction.areaStart && interaction.areaEnd) {
    const p1 = interaction.areaStart;
    const p2 = interaction.areaEnd;
    const rx = Math.min(p1.x, p2.x);
    const ry = Math.min(p1.y, p2.y);
    const rw = Math.abs(p2.x - p1.x);
    const rh = Math.abs(p2.y - p1.y);
    const inv = 1 / view.scale;
    const areaM2 = formatMeters((rw / PIXELS_PER_METER) * (rh / PIXELS_PER_METER));

    ctx.save();
    ctx.fillStyle = 'rgba(14,165,233,0.16)';
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 2.2 * inv;
    if (interaction.areaMeasuring) ctx.setLineDash([5 * inv, 4 * inv]);
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);

    if (rw > 8 || rh > 8) {
      ctx.translate(rx + rw / 2, ry + rh / 2);
      ctx.scale(inv, inv);
      const label = `Área: ${areaM2} m²`;
      ctx.font = '700 12px "JetBrains Mono", monospace';
      const tw = ctx.measureText(label).width + 20;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -14, tw, 28, 7);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(label, 0, 4);
    }
    ctx.restore();
  }

  if (interaction.isMarquee) {
    const x = Math.min(interaction.marqueeStart.x, interaction.marqueeEnd.x);
    const y = Math.min(interaction.marqueeStart.y, interaction.marqueeEnd.y);
    const w = Math.abs(interaction.marqueeEnd.x - interaction.marqueeStart.x);
    const h = Math.abs(interaction.marqueeEnd.y - interaction.marqueeStart.y);
    const inv = 1 / view.scale;
    ctx.save();
    ctx.fillStyle = 'rgba(234,88,12,0.12)';
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 1.4 * inv;
    ctx.setLineDash([5 * inv, 3 * inv]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  if (interaction.snapTarget) {
    const pt = interaction.snapTarget;
    const inv = 1 / view.scale;
    ctx.save();
    ctx.strokeStyle = '#10b981';
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.lineWidth = 1.8 * inv;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 13 * inv, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3 * inv, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (interaction.smartGuides.length > 0) {
    const inv = 1 / view.scale;
    ctx.save();
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 1.1 * inv;
    ctx.setLineDash([4 * inv, 3 * inv]);
    for (const g of interaction.smartGuides) {
      ctx.beginPath();
      if (g.axis === 'x') {
        ctx.moveTo(g.coord, g.from - 16 * inv);
        ctx.lineTo(g.coord, g.to + 16 * inv);
      } else {
        ctx.moveTo(g.from - 16 * inv, g.coord);
        ctx.lineTo(g.to + 16 * inv, g.coord);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  if (interaction.calibration && interaction.calibration.p1) {
    const p1 = interaction.calibration.p1;
    const p2 = interaction.calibration.p2 || interaction.mouseWorld;
    const inv = 1 / view.scale;
    const distM = formatMeters(Math.hypot(p2.x - p1.x, p2.y - p1.y) / PIXELS_PER_METER);

    ctx.save();
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 2.2 * inv;
    if (!interaction.calibration.p2) ctx.setLineDash([6 * inv, 4 * inv]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const pts = interaction.calibration.p2 ? [p1, p2] : [p1];
    pts.forEach((pt, idx) => {
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5 * inv, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 * inv;
      ctx.stroke();

      ctx.save();
      ctx.translate(pt.x, pt.y - 12 * inv);
      ctx.scale(inv, inv);
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#EA580C';
      ctx.fillText(`P${idx + 1}`, 0, 0);
      ctx.restore();
    });

    if (Math.hypot(p2.x - p1.x, p2.y - p1.y) > 4) {
      ctx.save();
      ctx.translate((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
      ctx.scale(inv, inv);
      const label = `${distM} m`;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      const tw = ctx.measureText(label).width + 16;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#EA580C';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -28, tw, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FB923C';
      ctx.fillText(label, 0, -13);
      ctx.restore();
    }

    ctx.restore();
  }
}

export function renderScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  doc: ProjectDocument,
  view: ViewportState,
  interaction: CanvasInteractionState,
  isDark: boolean,
  imageCache: MutableRefObject<Record<string, HTMLImageElement>>,
  onImageLoaded?: () => void,
  highlightedCircuit: string | null = null
): void {
  const dpr = window.devicePixelRatio || 1;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = isDark ? '#020617' : '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  drawGrid(ctx, width, height, doc.gridStepMeters, view, isDark);

  ctx.save();
  ctx.translate(view.offsetX, view.offsetY);
  ctx.scale(view.scale, view.scale);

  const selectedSet = new Set(interaction.selectedItems.map((i) => `${i.kind}:${i.id}`));
  const isSelected = (id: string, kind: ElementKind) => selectedSet.has(`${kind}:${id}`);

  if (doc.layerVisibility?.architecture !== false && doc.walls.length >= 2) {
    const junctions = findWallJunctionPoints(doc.walls);
    if (junctions.length > 0) {
      ctx.save();
      if (highlightedCircuit) ctx.globalAlpha = 0.5;
      for (const j of junctions) {
        const half = j.thickness / 2;
        ctx.fillStyle = j.color || (isDark ? '#e2e8f0' : '#0f172a');
        ctx.fillRect(j.x - half, j.y - half, j.thickness, j.thickness);
      }
      ctx.restore();
    }
  }

  for (const entry of getAllLayeredItems(doc)) {
    if (!isLayeredItemVisible(entry, doc.layerVisibility)) continue;
    const selected = isSelected(entry.item.id, entry.kind);
    let dimAlpha = 1;
    let isCircuitHighlight = false;

    if (highlightedCircuit) {
      if (entry.kind === 'symbol') {
        isCircuitHighlight = circuitTagMatches(entry.item.circuit, highlightedCircuit);
        const isArch = Boolean(SYMBOL_CATALOG[entry.item.type]?.isArch);
        dimAlpha = isCircuitHighlight ? 1 : isArch ? 0.45 : 0.16;
      } else if (entry.kind === 'conduit') {
        isCircuitHighlight = circuitTagMatches(entry.item.circuit, highlightedCircuit);
        dimAlpha = isCircuitHighlight ? 1 : 0.14;
      } else if (entry.kind === 'wall' || entry.kind === 'text') {
        dimAlpha = 0.5;
      } else {
        dimAlpha = 0.4;
      }
    }

    ctx.save();
    if (dimAlpha < 1) ctx.globalAlpha = dimAlpha;

    switch (entry.kind) {
      case 'image':
        drawImageItem(ctx, entry.item, selected, imageCache, onImageLoaded);
        break;
      case 'wall':
        drawWallItem(ctx, entry.item, doc.walls, doc.symbols, doc.globalSymbolScale, selected, isDark);
        break;
      case 'conduit':
        drawConduitItem(ctx, entry.item, selected || isCircuitHighlight, isDark);
        break;
      case 'symbol':
        if (isCircuitHighlight) {
          const sc = getSymbolScale(entry.item, doc.globalSymbolScale);
          ctx.save();
          ctx.fillStyle = 'rgba(234, 88, 12, 0.16)';
          ctx.beginPath();
          ctx.arc(entry.item.x, entry.item.y, 18 * sc + 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        drawSymbolItem(ctx, entry.item, doc.globalSymbolScale, selected, isDark);
        break;
      case 'text':
        drawRoomTextItem(ctx, entry.item, selected, isDark);
        break;
      case 'dimension':
        drawDimensionItem(ctx, entry.item, selected, isDark);
        break;
    }

    ctx.restore();
  }

  drawOverlays(ctx, view, interaction);

  ctx.restore();
  ctx.restore();
}
