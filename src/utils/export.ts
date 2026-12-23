import { drawSymbolShape } from '../canvas/drawSymbols';
import { DEFAULT_TITLE_BLOCK, UNASSIGNED_ROOM } from '../constants/editor';
import { SYMBOL_CATALOG } from '../constants/symbolCatalog';
import type { ProjectSchedule, ViewportState } from '../types/editor';
import type { ProjectDocument } from '../types/project';
import {
  formatMeters,
  getAllLayeredItems,
  getConduitLabelPos,
  getDimensionLinePoints,
  getSymbolLabelPos,
  getSymbolLabelText,
  getSymbolScale,
  isLayeredItemVisible,
} from './geometry';
import { normalizeSymbol } from './normalize';
import { computeScheduleAndBom, formatConduitSpecLabel } from './schedule';
import {
  renderConduitTicksSvg,
  renderSymbolSvgShape,
  renderWallSegmentsSvg,
} from './svgSymbols';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function drawBrandLogoOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void {
  const scale = size / 48;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Rounded badge background
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(2, 2, 44, 44, 10);
  } else {
    ctx.rect(2, 2, 44, 44);
  }
  ctx.fill();

  // Orange P-shaped wire path
  ctx.strokeStyle = '#EA580C';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(16, 35);
  ctx.lineTo(16, 18);
  ctx.bezierCurveTo(16, 14.6863, 18.6863, 12, 22, 12);
  ctx.lineTo(29, 12);
  ctx.bezierCurveTo(32.3137, 12, 35, 14.6863, 35, 18);
  ctx.bezierCurveTo(35, 21.3137, 32.3137, 24, 29, 24);
  ctx.lineTo(21, 24);
  ctx.stroke();

  // White terminal node
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(16, 35, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawBrandWatermarkBadge(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  bottomY: number,
  isDark: boolean,
  withBorder = true
): void {
  const logoSize = 20;
  const padX = 10;
  const padY = 6;
  const gap = 7;

  ctx.save();
  ctx.font = '700 13px "Space Grotesk", Inter, system-ui, sans-serif';
  const puxaW = ctx.measureText('Puxa').width;
  const fioW = ctx.measureText('Fio').width;
  const badgeW = padX * 2 + logoSize + gap + puxaW + fioW;
  const badgeH = logoSize + padY * 2;
  const bx = rightX - badgeW;
  const by = bottomY - badgeH;

  if (withBorder) {
    ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
    ctx.strokeStyle = isDark ? '#334155' : '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(bx, by, badgeW, badgeH, 8);
    } else {
      ctx.rect(bx, by, badgeW, badgeH);
    }
    ctx.fill();
    ctx.stroke();
  }

  drawBrandLogoOnCanvas(ctx, bx + padX, by + padY, logoSize);

  const textY = by + padY + logoSize * 0.74;
  ctx.textAlign = 'left';
  ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
  ctx.fillText('Puxa', bx + padX + logoSize + gap, textY);
  ctx.fillStyle = '#EA580C';
  ctx.fillText('Fio', bx + padX + logoSize + gap + puxaW, textY);
  ctx.restore();
}

function buildBrandedPlanCanvas(
  sourceCanvas: HTMLCanvasElement,
  isDark: boolean
): HTMLCanvasElement {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const logicalW = Math.max(1, sourceCanvas.width / dpr);
  const logicalH = Math.max(1, sourceCanvas.height / dpr);

  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  ctx.drawImage(sourceCanvas, 0, 0);
  ctx.save();
  ctx.scale(dpr, dpr);
  drawBrandWatermarkBadge(ctx, logicalW - 14, logicalH - 14, isDark, true);
  ctx.restore();
  return out;
}

export interface ExportPngOptions {
  doc?: ProjectDocument;
  includeBom?: boolean;
  bomByRoom?: boolean;
  includeLegend?: boolean;
  includeTitleBlock?: boolean;
  isDark?: boolean;
}

export interface LegendBandLayout {
  pad: number;
  cols: number;
  rows: number;
  colGap: number;
  cellW: number;
  rowH: number;
  totalH: number;
}

export function getUsedSymbolTypes(doc: ProjectDocument): string[] {
  const present = new Set<string>();
  for (const sym of doc.symbols) {
    const meta = SYMBOL_CATALOG[sym.type];
    if (meta && !meta.isArch) {
      present.add(sym.type);
    }
  }
  return Object.keys(SYMBOL_CATALOG).filter((type) => present.has(type));
}

export function computeLegendLayout(
  logicalWidth: number,
  symbolTypes: string[]
): LegendBandLayout {
  const pad = logicalWidth < 560 ? 18 : 28;
  const colGap = 16;
  const minCellW = 220;
  const cols = Math.max(
    1,
    Math.min(4, Math.floor((logicalWidth - pad * 2 + colGap) / (minCellW + colGap)))
  );
  const cellW = (logicalWidth - pad * 2 - colGap * (cols - 1)) / cols;
  const rowH = 34;
  const rows = symbolTypes.length === 0 ? 1 : Math.ceil(symbolTypes.length / cols);
  const totalH = pad + 26 + rows * rowH + pad;
  return { pad, cols, rows, colGap, cellW, rowH, totalH };
}

export function getTitleBlockHeight(logicalWidth: number): number {
  const pad = logicalWidth < 560 ? 18 : 28;
  const compact = logicalWidth < 680;
  return pad + (compact ? 148 : 96) + pad;
}

export interface WrappedBomItem {
  lines: string[];
  qty: string;
}

export type FooterBlock =
  | { type: 'circuits'; circuitKeys: string[]; height: number }
  | { type: 'bom-section'; heading: string; isRoom: boolean; items: WrappedBomItem[]; height: number }
  | { type: 'empty-bom'; heading: string; message: string; height: number };

export interface FooterColumn {
  height: number;
  blocks: FooterBlock[];
}

export interface BomFooterLayout {
  pad: number;
  colGap: number;
  colCount: number;
  colW: number;
  lineH: number;
  blockGap: number;
  headerBarH: number;
  stackedHeader: boolean;
  footerH: number;
  columns: FooterColumn[];
}

function wrapText(
  text: string,
  maxWidth: number,
  measureWidth: (value: string) => number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(candidate) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function computeBomFooterLayout(
  logicalWidth: number,
  schedule: ProjectSchedule,
  bomByRoom: boolean,
  measureBodyText: (value: string) => number
): BomFooterLayout {
  const pad = logicalWidth < 560 ? 18 : 28;
  const colGap = 24;
  const lineH = 21;
  const blockGap = 16;
  const qtyReserve = 46;
  const minColW = 280;

  const maxCols = Math.max(
    1,
    Math.min(4, Math.floor((logicalWidth - pad * 2 + colGap) / (minColW + colGap)))
  );

  const circuitKeys = Object.keys(schedule.circuits).sort();
  const circuitsHeight =
    circuitKeys.length === 0 ? 28 + lineH + 8 : 28 + 24 + circuitKeys.length * 24 + 8;

  const circuitsBlock: FooterBlock = {
    type: 'circuits',
    circuitKeys,
    height: circuitsHeight,
  };

  let colCount = maxCols;
  if (bomByRoom) {
    const nonEmptyRooms = Object.keys(schedule.bomByRoomMap).filter(
      (r) => Object.keys(schedule.bomByRoomMap[r]).length > 0
    );
    colCount = Math.max(1, Math.min(maxCols, nonEmptyRooms.length + 1));
  } else {
    const flatCount = Object.keys(schedule.bom).length;
    const neededBomCols = flatCount === 0 ? 1 : Math.max(1, Math.ceil(flatCount / 8));
    colCount = Math.max(1, Math.min(maxCols, 1 + neededBomCols));
  }

  const colW = (logicalWidth - pad * 2 - colGap * (colCount - 1)) / colCount;
  const textMaxW = Math.max(120, colW - qtyReserve);

  const columns: FooterColumn[] = Array.from({ length: colCount }, () => ({
    height: 0,
    blocks: [],
  }));
  columns[0].blocks.push(circuitsBlock);
  columns[0].height += circuitsBlock.height + blockGap;

  const buildItemsBlock = (
    heading: string,
    isRoom: boolean,
    entries: Array<[string, number | string]>
  ): FooterBlock => {
    let height = 26;
    const items: WrappedBomItem[] = entries.map(([name, qty]) => {
      const lines = wrapText(name, textMaxW, measureBodyText);
      height += lines.length * lineH + 4;
      return { lines, qty: typeof qty === 'number' ? `${qty}x` : qty };
    });
    return { type: 'bom-section', heading, isRoom, items, height: height + 4 };
  };

  if (schedule.cables.length > 0) {
    const cableEntries: Array<[string, string]> = schedule.cables.map((c) => {
      const parts: string[] = [];
      if (c.phaseMeters > 0) parts.push(`F:${c.phaseMeters.toFixed(1)}m`);
      if (c.neutralMeters > 0) parts.push(`N:${c.neutralMeters.toFixed(1)}m`);
      if (c.groundMeters > 0) parts.push(`T:${c.groundMeters.toFixed(1)}m`);
      if (c.returnMeters > 0) parts.push(`R:${c.returnMeters.toFixed(1)}m`);
      return [`Cabo ${c.gauge} (${parts.join(' ')})`, `${c.totalMeters.toFixed(1)}m`];
    });
    const cablesBlock = buildItemsBlock('CABEAMENTO ESTIMADO', false, cableEntries);
    columns[0].blocks.push(cablesBlock);
    columns[0].height += cablesBlock.height + blockGap;
  }

  if (bomByRoom) {
    const rooms = Object.keys(schedule.bomByRoomMap).filter(
      (r) => Object.keys(schedule.bomByRoomMap[r]).length > 0 || r !== UNASSIGNED_ROOM
    );
    const roomEntries = rooms
      .map((room) => ({ room, items: Object.entries(schedule.bomByRoomMap[room]) }))
      .filter((entry) => entry.items.length > 0);

    if (roomEntries.length === 0) {
      const emptyBlock: FooterBlock = {
        type: 'empty-bom',
        heading: 'LISTA DE MATERIAIS',
        message: 'Nenhum componente elétrico na planta.',
        height: 28 + lineH + 8,
      };
      const targetCol = colCount > 1 ? 1 : 0;
      columns[targetCol].blocks.push(emptyBlock);
      columns[targetCol].height += emptyBlock.height + blockGap;
    } else {
      for (const entry of roomEntries) {
        const block = buildItemsBlock(entry.room, true, entry.items);
        let bestIdx = 0;
        let bestH = Infinity;
        columns.forEach((col, idx) => {
          if (col.height < bestH) {
            bestH = col.height;
            bestIdx = idx;
          }
        });
        columns[bestIdx].blocks.push(block);
        columns[bestIdx].height += block.height + blockGap;
      }
    }
  } else {
    const flatEntries = Object.entries(schedule.bom);
    if (flatEntries.length === 0) {
      const emptyBlock: FooterBlock = {
        type: 'empty-bom',
        heading: 'LISTA DE MATERIAIS',
        message: 'Nenhum componente elétrico na planta.',
        height: 28 + lineH + 8,
      };
      const targetCol = colCount > 1 ? 1 : 0;
      columns[targetCol].blocks.push(emptyBlock);
      columns[targetCol].height += emptyBlock.height + blockGap;
    } else if (colCount === 1) {
      const block = buildItemsBlock('LISTA DE MATERIAIS', false, flatEntries);
      columns[0].blocks.push(block);
      columns[0].height += block.height + blockGap;
    } else {
      const bomColCount = colCount - 1;
      const chunkSize = Math.ceil(flatEntries.length / bomColCount);
      for (let i = 0; i < bomColCount; i++) {
        const slice = flatEntries.slice(i * chunkSize, (i + 1) * chunkSize);
        if (slice.length === 0) continue;
        const heading = i === 0 ? 'LISTA DE MATERIAIS' : 'LISTA DE MATERIAIS (CONT.)';
        const block = buildItemsBlock(heading, false, slice);
        columns[i + 1].blocks.push(block);
        columns[i + 1].height += block.height + blockGap;
      }
    }
  }

  const stackedHeader = logicalWidth < 780;
  const headerBarH = stackedHeader ? 74 : 58;
  const bodyH = Math.max(...columns.map((c) => c.height));
  const brandStripH = 38;
  const footerH = pad + headerBarH + 22 + bodyH + brandStripH + pad;

  return {
    pad,
    colGap,
    colCount,
    colW,
    lineH,
    blockGap,
    headerBarH,
    stackedHeader,
    footerH,
    columns,
  };
}

function drawClippedCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  baselineY: number,
  maxW: number
): void {
  let display = text;
  while (display.length > 3 && ctx.measureText(display).width > maxW) {
    display = `${display.slice(0, -4)}...`;
  }
  ctx.fillText(display, x, baselineY);
}

export function drawLegendBand(
  ctx: CanvasRenderingContext2D,
  startY: number,
  logicalW: number,
  symbolTypes: string[],
  layout: LegendBandLayout,
  isDark: boolean
): void {
  const bgPanel = isDark ? '#0f172a' : '#ffffff';
  const bgCell = isDark ? '#1e293b' : '#f8fafc';
  const borderCol = isDark ? '#334155' : '#cbd5e1';
  const dividerCol = isDark ? '#1e293b' : '#e2e8f0';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';

  ctx.fillStyle = bgPanel;
  ctx.fillRect(0, startY, logicalW, layout.totalH);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, startY);
  ctx.lineTo(logicalW, startY);
  ctx.stroke();

  const { pad, cols, colGap, cellW, rowH } = layout;
  ctx.fillStyle = textMuted;
  ctx.font = '700 11.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LEGENDA DE SIMBOLOGIA NBR 5444', pad, startY + pad + 11);

  const gridTop = startY + pad + 26;
  if (symbolTypes.length === 0) {
    ctx.fillStyle = textMuted;
    ctx.font = '400 12.5px Inter, system-ui, sans-serif';
    ctx.fillText('Nenhum símbolo elétrico na planta.', pad, gridTop + 18);
    return;
  }

  symbolTypes.forEach((type, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = pad + col * (cellW + colGap);
    const cy = gridTop + row * rowH;

    ctx.fillStyle = bgCell;
    ctx.strokeStyle = dividerCol;
    ctx.lineWidth = 1;
    ctx.fillRect(cx, cy, cellW, rowH - 6);
    ctx.strokeRect(cx, cy, cellW, rowH - 6);

    const previewSym = normalizeSymbol({
      id: `legend_${type}`,
      type,
      x: 0,
      y: 0,
      scale: 1,
    });
    const iconScale = 0.62;
    ctx.save();
    ctx.translate(cx + 18, cy + (rowH - 6) / 2);
    ctx.scale(iconScale, iconScale);
    drawSymbolShape(ctx, previewSym, iconScale, textPrimary, bgCell);
    ctx.restore();

    ctx.fillStyle = textPrimary;
    ctx.font = '500 11.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    const label = SYMBOL_CATALOG[type]?.name || type;
    drawClippedCanvasText(ctx, label, cx + 38, cy + (rowH - 6) / 2 + 4, Math.max(40, cellW - 44));
  });
}

export function drawTitleBlockBand(
  ctx: CanvasRenderingContext2D,
  startY: number,
  logicalW: number,
  doc: ProjectDocument,
  isDark: boolean
): void {
  const pad = logicalW < 560 ? 18 : 28;
  const compact = logicalW < 680;
  const boxH = compact ? 148 : 96;
  const bandH = pad + boxH + pad;

  const bgPanel = isDark ? '#0f172a' : '#ffffff';
  const bgHeader = isDark ? '#1e293b' : '#f8fafc';
  const borderCol = isDark ? '#475569' : '#334155';
  const innerLine = isDark ? '#334155' : '#cbd5e1';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';
  const accent = isDark ? '#FB923C' : '#C2410C';

  ctx.fillStyle = bgPanel;
  ctx.fillRect(0, startY, logicalW, bandH);
  ctx.strokeStyle = innerLine;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, startY);
  ctx.lineTo(logicalW, startY);
  ctx.stroke();

  const bx = pad;
  const by = startY + pad;
  const bw = logicalW - pad * 2;
  const tb = { ...DEFAULT_TITLE_BLOCK, ...(doc.titleBlock || {}) };
  const dateText = tb.date.trim() || new Date().toLocaleDateString('pt-BR');
  const scaleText = tb.scale.trim() || '1:50';

  ctx.fillStyle = bgPanel;
  ctx.fillRect(bx, by, bw, boxH);

  const drawField = (
    fx: number,
    fy: number,
    fw: number,
    label: string,
    value: string,
    highlight = false
  ) => {
    ctx.fillStyle = textMuted;
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, fx + 8, fy + 13);

    ctx.fillStyle = highlight ? accent : textPrimary;
    ctx.font = highlight ? '700 12.5px Inter, system-ui, sans-serif' : '600 11.5px Inter, system-ui, sans-serif';
    drawClippedCanvasText(ctx, value || '—', fx + 8, fy + 30, Math.max(24, fw - 16));
  };

  if (compact) {
    const rowH = boxH / 4;
    ctx.fillStyle = bgHeader;
    ctx.fillRect(bx, by, bw, rowH);

    // Row 1: Project + Brand
    drawField(bx, by, bw - 108, 'PROJETO', doc.projectName || 'Projeto Elétrico', true);
    drawBrandWatermarkBadge(ctx, bx + bw - 6, by + rowH - 3, isDark, false);

    // Row 2: Client
    drawField(bx, by + rowH, bw, 'CLIENTE', tb.client);
    // Row 3: Address
    drawField(bx, by + rowH * 2, bw, 'OBRA / ENDEREÇO', tb.address);
    // Row 4: Engineer | CREA | Scale | Date
    const w1 = bw * 0.42;
    const w2 = bw * 0.24;
    const w3 = bw * 0.14;
    const w4 = bw - w1 - w2 - w3;
    drawField(bx, by + rowH * 3, w1, 'RESPONSÁVEL TÉCNICO', tb.engineer);
    drawField(bx + w1, by + rowH * 3, w2, 'CREA / CFT', tb.crea);
    drawField(bx + w1 + w2, by + rowH * 3, w3, 'ESCALA', scaleText);
    drawField(bx + w1 + w2 + w3, by + rowH * 3, w4, 'DATA', dateText);

    ctx.strokeStyle = innerLine;
    ctx.lineWidth = 1;
    for (let r = 1; r < 4; r++) {
      ctx.beginPath();
      ctx.moveTo(bx, by + rowH * r);
      ctx.lineTo(bx + bw, by + rowH * r);
      ctx.stroke();
    }
    [w1, w1 + w2, w1 + w2 + w3].forEach((vx) => {
      ctx.beginPath();
      ctx.moveTo(bx + vx, by + rowH * 3);
      ctx.lineTo(bx + vx, by + boxH);
      ctx.stroke();
    });
  } else {
    const brandW = 148;
    const mainW = bw - brandW;
    const halfH = boxH / 2;

    ctx.fillStyle = bgHeader;
    ctx.fillRect(bx, by, brandW, boxH);

    // Brand cell on left
    drawBrandLogoOnCanvas(ctx, bx + 14, by + 16, 26);
    ctx.textAlign = 'left';
    ctx.font = '700 15px "Space Grotesk", Inter, system-ui, sans-serif';
    const puxaW = ctx.measureText('Puxa').width;
    ctx.fillStyle = textPrimary;
    ctx.fillText('Puxa', bx + 48, by + 35);
    ctx.fillStyle = '#EA580C';
    ctx.fillText('Fio', bx + 48 + puxaW, by + 35);

    ctx.fillStyle = textMuted;
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillText('NBR 5410 / 5444', bx + 14, by + 62);
    ctx.fillText('PRANCHA ELÉTRICA', bx + 14, by + 78);

    // Top row: Project | Client | Address
    const c1 = mainW * 0.34;
    const c2 = mainW * 0.30;
    const c3 = mainW - c1 - c2;
    drawField(bx + brandW, by + 4, c1, 'PROJETO', doc.projectName || 'Projeto Elétrico', true);
    drawField(bx + brandW + c1, by + 4, c2, 'CLIENTE', tb.client);
    drawField(bx + brandW + c1 + c2, by + 4, c3, 'OBRA / ENDEREÇO', tb.address);

    // Bottom row: Engineer | CREA | Scale | Date
    const b1 = mainW * 0.42;
    const b2 = mainW * 0.24;
    const b3 = mainW * 0.14;
    const b4 = mainW - b1 - b2 - b3;
    drawField(bx + brandW, by + halfH + 4, b1, 'RESPONSÁVEL TÉCNICO', tb.engineer);
    drawField(bx + brandW + b1, by + halfH + 4, b2, 'CREA / CFT', tb.crea);
    drawField(bx + brandW + b1 + b2, by + halfH + 4, b3, 'ESCALA', scaleText);
    drawField(bx + brandW + b1 + b2 + b3, by + halfH + 4, b4, 'DATA', dateText);

    ctx.strokeStyle = innerLine;
    ctx.lineWidth = 1;
    // Vertical brand separator
    ctx.beginPath();
    ctx.moveTo(bx + brandW, by);
    ctx.lineTo(bx + brandW, by + boxH);
    // Horizontal middle divider
    ctx.moveTo(bx + brandW, by + halfH);
    ctx.lineTo(bx + bw, by + halfH);
    // Top row vertical dividers
    ctx.moveTo(bx + brandW + c1, by);
    ctx.lineTo(bx + brandW + c1, by + halfH);
    ctx.moveTo(bx + brandW + c1 + c2, by);
    ctx.lineTo(bx + brandW + c1 + c2, by + halfH);
    // Bottom row vertical dividers
    ctx.moveTo(bx + brandW + b1, by + halfH);
    ctx.lineTo(bx + brandW + b1, by + boxH);
    ctx.moveTo(bx + brandW + b1 + b2, by + halfH);
    ctx.lineTo(bx + brandW + b1 + b2, by + boxH);
    ctx.moveTo(bx + brandW + b1 + b2 + b3, by + halfH);
    ctx.lineTo(bx + brandW + b1 + b2 + b3, by + boxH);
    ctx.stroke();
  }

  // Outer technical border (ABNT double frame feel)
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(bx, by, bw, boxH);
}

function buildTechnicalSheetCanvas(
  sourceCanvas: HTMLCanvasElement,
  doc: ProjectDocument,
  options: {
    includeBom: boolean;
    bomByRoom: boolean;
    includeLegend: boolean;
    includeTitleBlock: boolean;
    isDark: boolean;
  }
): HTMLCanvasElement {
  const { includeBom, bomByRoom, includeLegend, includeTitleBlock, isDark } = options;
  const schedule = computeScheduleAndBom(doc);
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const logicalW = Math.max(320, sourceCanvas.width / dpr);
  const logicalH = Math.max(200, sourceCanvas.height / dpr);

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (mctx) mctx.font = '400 13px Inter, system-ui, sans-serif';
  const measureBodyText = (value: string) =>
    mctx ? mctx.measureText(value).width : value.length * 7.2;

  const symbolTypes = includeLegend ? getUsedSymbolTypes(doc) : [];
  const legendLayout = includeLegend ? computeLegendLayout(logicalW, symbolTypes) : null;
  const bomLayout = includeBom
    ? computeBomFooterLayout(logicalW, schedule, bomByRoom, measureBodyText)
    : null;
  const titleBlockH = includeTitleBlock ? getTitleBlockHeight(logicalW) : 0;

  // Omit duplicate signature strip inside BOM if title block is present
  const bomBandH = bomLayout ? (includeTitleBlock ? bomLayout.footerH - 38 : bomLayout.footerH) : 0;
  const standaloneBrandStripH = !includeBom && !includeTitleBlock ? 46 : 0;

  const totalW = logicalW;
  const totalH =
    logicalH + (legendLayout?.totalH || 0) + bomBandH + titleBlockH + standaloneBrandStripH;

  const out = document.createElement('canvas');
  out.width = Math.round(totalW * dpr);
  out.height = Math.round(totalH * dpr);
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  ctx.scale(dpr, dpr);

  const bgMain = isDark ? '#020617' : '#f8fafc';
  const bgPanel = isDark ? '#0f172a' : '#ffffff';
  const bgCard = isDark ? '#1e293b' : '#f8fafc';
  const borderCol = isDark ? '#334155' : '#cbd5e1';
  const dividerCol = isDark ? '#1e293b' : '#e2e8f0';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';
  const accent = isDark ? '#FB923C' : '#C2410C';

  // Background + floor plan image
  ctx.fillStyle = bgMain;
  ctx.fillRect(0, 0, totalW, totalH);
  ctx.drawImage(sourceCanvas, 0, 0, logicalW, logicalH);

  let cursorY = logicalH;

  // 1. Optional Automatic NBR Symbol Legend
  if (legendLayout) {
    drawLegendBand(ctx, cursorY, logicalW, symbolTypes, legendLayout, isDark);
    cursorY += legendLayout.totalH;
  }

  // 2. Optional Load Schedule + Bill of Materials
  if (bomLayout) {
    const fy = cursorY;
    ctx.fillStyle = bgPanel;
    ctx.fillRect(0, fy, totalW, bomBandH);
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, fy);
    ctx.lineTo(totalW, fy);
    ctx.stroke();

    const { pad, colGap, colW, lineH, blockGap, headerBarH, stackedHeader } = bomLayout;

    // Footer header bar
    ctx.fillStyle = bgCard;
    ctx.fillRect(pad, fy + pad, totalW - pad * 2, headerBarH);
    ctx.strokeStyle = dividerCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad, fy + pad, totalW - pad * 2, headerBarH);

    const drawClippedText = (text: string, x: number, baselineY: number, maxW: number) =>
      drawClippedCanvasText(ctx, text, x, baselineY, maxW);

    const title = doc.projectName || 'Projeto Elétrico';
    const summaryText = `Total: ${schedule.totalVA} VA   |   Luz: ${schedule.lights}   |   Tomadas: ${schedule.outlets}   |   Eletrodutos: ${schedule.conduitMeters.toFixed(1)} m`;

    if (stackedHeader) {
      ctx.fillStyle = textPrimary;
      ctx.font = '700 15px Inter, system-ui, sans-serif';
      drawClippedText(title, pad + 14, fy + pad + 26, totalW - pad * 2 - 28);

      ctx.fillStyle = accent;
      ctx.font = '700 12px "JetBrains Mono", monospace';
      drawClippedText(summaryText, pad + 14, fy + pad + 52, totalW - pad * 2 - 28);
    } else {
      ctx.fillStyle = accent;
      ctx.font = '700 13.5px "JetBrains Mono", monospace';
      const summaryWidth = ctx.measureText(summaryText).width;
      ctx.textAlign = 'right';
      ctx.fillText(summaryText, totalW - pad - 18, fy + pad + 34);
      ctx.textAlign = 'left';

      ctx.fillStyle = textPrimary;
      ctx.font = '700 16px Inter, system-ui, sans-serif';
      const titleMaxW = Math.max(160, totalW - pad * 2 - summaryWidth - 56);
      drawClippedText(title, pad + 18, fy + pad + 34, titleMaxW);
    }

    // Multi-column body
    const colsTop = fy + pad + headerBarH + 22;
    const colBottomY = fy + bomBandH - pad - (includeTitleBlock ? 0 : 38);
    bomLayout.columns.forEach((col, ci) => {
      const cx = pad + ci * (colW + colGap);
      let y = colsTop;

      if (ci > 0) {
        ctx.strokeStyle = dividerCol;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - colGap / 2, colsTop - 4);
        ctx.lineTo(cx - colGap / 2, colBottomY);
        ctx.stroke();
      }

      for (const block of col.blocks) {
        if (block.type === 'circuits') {
          ctx.fillStyle = textMuted;
          ctx.font = '700 11.5px Inter, system-ui, sans-serif';
          ctx.fillText('CIRCUITOS (QUADRO)', cx, y + 12);
          y += 28;

          if (block.circuitKeys.length === 0) {
            ctx.fillStyle = textMuted;
            ctx.font = '400 13px Inter, system-ui, sans-serif';
            ctx.fillText('Nenhum circuito definido.', cx, y);
            y += lineH + blockGap;
          } else {
            ctx.fillStyle = bgCard;
            ctx.fillRect(cx, y - 14, colW, 22);
            ctx.fillStyle = textMuted;
            ctx.font = '700 11px "JetBrains Mono", monospace';
            ctx.fillText('CIRC', cx + 6, y);
            ctx.fillText('V', cx + 52, y);
            ctx.textAlign = 'right';
            ctx.fillText('POTÊNCIA', cx + colW - 110, y);
            ctx.fillText('I / DISJ.', cx + colW - 6, y);
            ctx.textAlign = 'left';
            y += 24;

            for (const key of block.circuitKeys) {
              const c = schedule.circuits[key];
              ctx.fillStyle = accent;
              ctx.font = '700 12px "JetBrains Mono", monospace';
              ctx.fillText(key, cx + 6, y);
              ctx.fillStyle = textMuted;
              ctx.font = '500 11.5px "JetBrains Mono", monospace';
              ctx.fillText(`${c.voltage}V`, cx + 52, y);
              ctx.fillStyle = textPrimary;
              ctx.font = '400 12px "JetBrains Mono", monospace';
              ctx.textAlign = 'right';
              ctx.fillText(`${c.va} VA`, cx + colW - 110, y);
              ctx.fillText(`${c.currentAmps.toFixed(1)}A / ${c.suggestedBreakerAmps}A`, cx + colW - 6, y);
              ctx.textAlign = 'left';
              y += 24;
            }
            y += blockGap + 4;
          }
        } else if (block.type === 'empty-bom') {
          ctx.fillStyle = textMuted;
          ctx.font = '700 11.5px Inter, system-ui, sans-serif';
          ctx.fillText(block.heading, cx, y + 12);
          y += 28;
          ctx.fillStyle = textMuted;
          ctx.font = '400 13px Inter, system-ui, sans-serif';
          ctx.fillText(block.message, cx, y);
          y += lineH + blockGap;
        } else {
          ctx.fillStyle = block.isRoom ? accent : textMuted;
          ctx.font = '700 11.5px Inter, system-ui, sans-serif';
          drawClippedText(block.heading, cx, y + 12, colW);
          y += 26;

          for (const item of block.items) {
            ctx.fillStyle = textPrimary;
            ctx.font = '400 13px Inter, system-ui, sans-serif';
            item.lines.forEach((line, li) => {
              ctx.fillText(line, cx, y + li * lineH);
            });
            ctx.fillStyle = accent;
            ctx.font = '700 13px "JetBrains Mono", monospace';
            ctx.textAlign = 'right';
            ctx.fillText(item.qty, cx + colW, y);
            ctx.textAlign = 'left';
            y += item.lines.length * lineH + 4;
          }
          y += blockGap;
        }
      }
    });

    if (!includeTitleBlock) {
      const brandDividerY = fy + bomBandH - pad - 34;
      ctx.strokeStyle = dividerCol;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, brandDividerY);
      ctx.lineTo(totalW - pad, brandDividerY);
      ctx.stroke();

      ctx.fillStyle = textMuted;
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('Planta Elétrica Predial NBR 5410 / 5444', pad, brandDividerY + 23);

      drawBrandWatermarkBadge(ctx, totalW - pad, fy + bomBandH - pad + 4, isDark, false);
    }

    cursorY += bomBandH;
  }

  // 3. Optional ABNT Technical Title Block
  if (includeTitleBlock) {
    drawTitleBlockBand(ctx, cursorY, logicalW, doc, isDark);
    cursorY += titleBlockH;
  } else if (standaloneBrandStripH > 0) {
    const pad = logicalW < 560 ? 18 : 28;
    ctx.fillStyle = bgPanel;
    ctx.fillRect(0, cursorY, totalW, standaloneBrandStripH);
    ctx.strokeStyle = dividerCol;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, cursorY);
    ctx.lineTo(totalW - pad, cursorY);
    ctx.stroke();

    ctx.fillStyle = textMuted;
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('Planta Elétrica Predial NBR 5410 / 5444', pad, cursorY + 27);
    drawBrandWatermarkBadge(ctx, totalW - pad, cursorY + standaloneBrandStripH - 6, isDark, false);
  }

  return out;
}

export function buildExportPngCanvas(
  canvas: HTMLCanvasElement,
  options?: ExportPngOptions
): HTMLCanvasElement {
  if (
    options?.doc &&
    (options.includeBom || options.includeLegend || options.includeTitleBlock)
  ) {
    return buildTechnicalSheetCanvas(canvas, options.doc, {
      includeBom: Boolean(options.includeBom),
      bomByRoom: Boolean(options.bomByRoom),
      includeLegend: Boolean(options.includeLegend),
      includeTitleBlock: Boolean(options.includeTitleBlock),
      isDark: Boolean(options.isDark),
    });
  }
  return buildBrandedPlanCanvas(canvas, Boolean(options?.isDark));
}

export function exportCanvasPng(
  canvas: HTMLCanvasElement,
  onDone: () => void,
  options?: ExportPngOptions
): void {
  const targetCanvas = buildExportPngCanvas(canvas, options);

  targetCanvas.toBlob((blob) => {
    if (blob) downloadBlob(blob, 'planta-eletrica.png');
    onDone();
  });
}

export function buildProjectSvgMarkup(
  doc: ProjectDocument,
  view: ViewportState,
  width: number,
  height: number
): string {
  const w = width || 1000;
  const h = height || 700;

  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="background:#ffffff;font-family:'JetBrains Mono',monospace">`,
    `<g transform="translate(${view.offsetX},${view.offsetY}) scale(${view.scale})">`,
  ];

  for (const entry of getAllLayeredItems(doc)) {
    if (!isLayeredItemVisible(entry, doc.layerVisibility)) continue;

    switch (entry.kind) {
      case 'image': {
        const img = entry.item;
        if (img.src) {
          lines.push(
            `<image href="${escapeXml(img.src)}" x="${img.x}" y="${img.y}" width="${img.width}" height="${img.height}" opacity="${img.opacity ?? 0.65}"/>`
          );
        }
        break;
      }

      case 'wall': {
        const segs = renderWallSegmentsSvg(
          entry.item,
          doc.walls,
          doc.symbols,
          doc.globalSymbolScale
        );
        if (segs) lines.push(segs);
        break;
      }

      case 'conduit': {
        const conduit = entry.item;
        const strokeColor = conduit.color || '#0284c7';
        const dashAttr =
          conduit.style === 'wall'
            ? ' stroke-dasharray="7 5"'
            : conduit.style === 'apparent'
              ? ' stroke-dasharray="10 3 2 3"'
              : '';
        lines.push(
          `<path d="M ${conduit.x1} ${conduit.y1} Q ${conduit.cx} ${conduit.cy} ${conduit.x2} ${conduit.y2}" fill="none" stroke="${strokeColor}" stroke-width="1.8"${dashAttr}/>`
        );
        const ticks = renderConduitTicksSvg(conduit, strokeColor);
        if (ticks) lines.push(ticks);

        const labelPos = getConduitLabelPos(conduit);
        if (conduit.circuit && labelPos) {
          lines.push(
            `<text x="${labelPos.x}" y="${labelPos.y}" font-size="9.5" font-weight="600" fill="${strokeColor}">${escapeXml(conduit.circuit)}</text>`
          );
        }
        break;
      }

      case 'symbol': {
        const sym = entry.item;
        const sc = getSymbolScale(sym, doc.globalSymbolScale);
        const sx = (sym.flipX ? -1 : 1) * sc;
        const sy = (sym.flipY ? -1 : 1) * sc;
        const shapeMarkup = renderSymbolSvgShape(sym, sc, '#0f172a', '#ffffff');
        lines.push(
          `<g data-symbol-type="${escapeXml(sym.type)}" transform="translate(${sym.x} ${sym.y}) rotate(${sym.rotation || 0}) scale(${sx} ${sy})">${shapeMarkup}</g>`
        );
        const labelText = getSymbolLabelText(sym);
        if (labelText) {
          const pos = getSymbolLabelPos(sym, doc.globalSymbolScale);
          if (pos) {
            lines.push(
              `<text x="${pos.x}" y="${pos.y}" font-size="10" font-weight="600" fill="#1e293b">${escapeXml(labelText)}</text>`
            );
          }
        }
        break;
      }

      case 'text': {
        const text = entry.item;
        lines.push(
          `<text x="${text.x}" y="${text.y}" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="11" font-weight="700" fill="${text.color || '#0f172a'}">${escapeXml(String(text.label || 'AMBIENTE').toUpperCase())}</text>`
        );
        if (text.area) {
          lines.push(
            `<text x="${text.x}" y="${text.y + 13}" text-anchor="middle" font-size="9.5" font-weight="500" fill="#64748b">${escapeXml(text.area)}</text>`
          );
        }
        break;
      }

      case 'dimension': {
        const dim = entry.item;
        const geom = getDimensionLinePoints(dim);
        if (geom.lengthPx < 1) break;
        const stroke = dim.color || '#475569';
        const extSign = dim.offsetPx >= 0 ? 1 : -1;
        const overshoot = 5 * extSign;
        const tickAngle = geom.angleRad + Math.PI / 4;
        const tx = Math.cos(tickAngle) * 4.5;
        const ty = Math.sin(tickAngle) * 4.5;
        let deg = (geom.angleRad * 180) / Math.PI;
        if (deg > 90 || deg <= -90) deg += 180;
        const label =
          dim.customLabel && dim.customLabel.trim()
            ? dim.customLabel.trim()
            : `${formatMeters(geom.lengthMeters).replace('.', ',')} m`;

        lines.push(
          `<g data-dimension-id="${escapeXml(dim.id)}" stroke="${stroke}" stroke-width="1.1">`,
          `<line x1="${dim.x1}" y1="${dim.y1}" x2="${geom.a.x + geom.nx * overshoot}" y2="${geom.a.y + geom.ny * overshoot}"/>`,
          `<line x1="${dim.x2}" y1="${dim.y2}" x2="${geom.b.x + geom.nx * overshoot}" y2="${geom.b.y + geom.ny * overshoot}"/>`,
          `<line x1="${geom.a.x}" y1="${geom.a.y}" x2="${geom.b.x}" y2="${geom.b.y}"/>`,
          `<line x1="${geom.a.x - tx}" y1="${geom.a.y - ty}" x2="${geom.a.x + tx}" y2="${geom.a.y + ty}" stroke-width="1.5"/>`,
          `<line x1="${geom.b.x - tx}" y1="${geom.b.y - ty}" x2="${geom.b.x + tx}" y2="${geom.b.y + ty}" stroke-width="1.5"/>`,
          `<text x="${geom.mid.x}" y="${geom.mid.y - 3}" text-anchor="middle" transform="rotate(${deg.toFixed(1)} ${geom.mid.x} ${geom.mid.y})" font-size="9.5" font-weight="600" stroke="none" fill="#0f172a">${escapeXml(label)}</text>`,
          `</g>`
        );
        break;
      }
    }
  }

  lines.push('</g>');

  // PuxaFio vector brand badge in bottom-right corner
  const badgeW = 104;
  const badgeH = 30;
  const bx = Math.max(12, w - badgeW - 14);
  const by = Math.max(12, h - badgeH - 14);
  lines.push(
    `<g id="puxafio-brand-badge" transform="translate(${bx},${by})">`,
    `<rect x="0" y="0" width="${badgeW}" height="${badgeH}" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>`,
    `<g transform="translate(8,5) scale(0.4167)">`,
    `<rect x="2" y="2" width="44" height="44" rx="10" fill="#1E293B"/>`,
    `<path d="M16 35V18C16 14.6863 18.6863 12 22 12H29C32.3137 12 35 14.6863 35 18C35 21.3137 32.3137 24 29 24H21" fill="none" stroke="#EA580C" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<circle cx="16" cy="35" r="3" fill="#FFFFFF"/>`,
    `</g>`,
    `<text x="34" y="20" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="700" fill="#0f172a">Puxa<tspan fill="#EA580C">Fio</tspan></text>`,
    `</g>`,
    '</svg>'
  );

  return lines.join('');
}

export function exportProjectSvg(
  doc: ProjectDocument,
  view: ViewportState,
  width: number,
  height: number
): void {
  const svg = buildProjectSvgMarkup(doc, view, width, height);
  downloadBlob(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    'planta-eletrica.svg'
  );
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildScheduleCsvContent(
  doc: ProjectDocument,
  mode: 'both' | 'flat' | 'by-room' = 'both'
): string {
  const schedule = computeScheduleAndBom(doc);
  const rows: string[] = [];
  const pushRow = (...cells: Array<string | number>) => {
    rows.push(cells.map(escapeCsvCell).join(';'));
  };

  pushRow('RESUMO ELÉTRICO');
  pushRow('Projeto', doc.projectName || 'Projeto Elétrico');
  pushRow('Potência Total Aparente (VA)', schedule.totalVA);
  pushRow('Potência Total Ativa (W)', schedule.totalWatts);
  pushRow('Fator de Demanda (%)', `${Math.round(schedule.mainSupply.demandFactor * 100)}%`);
  pushRow('Potência Demandada (VA)', schedule.mainSupply.demandedVA);
  pushRow(
    'Padrão de Entrada',
    `${schedule.mainSupply.supplySystem === 'mono' ? 'Monofásico' : schedule.mainSupply.supplySystem === 'bi' ? 'Bifásico' : 'Trifásico'} | Geral ${schedule.mainSupply.mainBreakerPoles}P ${schedule.mainSupply.mainBreakerAmps}A | Ramal ${schedule.mainSupply.feederGauge}`
  );
  pushRow('Pontos de Iluminação', schedule.lights);
  pushRow('Pontos de Tomada / Carga', schedule.outlets);
  pushRow('Eletrodutos Horizontais (m)', schedule.conduitHorizontalMeters.toFixed(1).replace('.', ','));
  pushRow(
    `Descidas/Subidas Verticais (m) [pé-direito ${schedule.ceilingHeightMeters.toFixed(2).replace('.', ',')}m]`,
    schedule.conduitVerticalMeters.toFixed(1).replace('.', ',')
  );
  pushRow('Margem Técnica (%)', `${schedule.cableMarginPercent}%`);
  pushRow('Eletrodutos Total (m)', schedule.conduitMeters.toFixed(1).replace('.', ','));
  pushRow('');

  pushRow('CIRCUITOS (QUADRO)');
  pushRow(
    'Circuito',
    'Tensão (V)',
    'Pontos',
    'Potência (VA)',
    'Corrente (A)',
    'Disjuntor Sugerido (A)',
    'Bitola Mínima',
    'Curva',
    'Polos',
    'Fase',
    'Potência Ativa (W)',
    'DR (30mA)',
    'Descrição'
  );
  const circuitKeys = Object.keys(schedule.circuits).sort();
  if (circuitKeys.length === 0) {
    pushRow('Nenhum circuito definido');
  } else {
    for (const key of circuitKeys) {
      const c = schedule.circuits[key];
      pushRow(
        key,
        c.voltage,
        c.points,
        c.va,
        c.currentAmps.toFixed(1).replace('.', ','),
        c.suggestedBreakerAmps,
        c.suggestedGauge,
        c.curve,
        `${c.poles}P`,
        c.phase,
        c.watts,
        c.drProtected ? 'Sim' : 'Não',
        c.description
      );
    }
  }

  if (schedule.cables.length > 0) {
    pushRow('');
    pushRow('CABEAMENTO ESTIMADO (METROS)');
    pushRow('Bitola', 'Fase (m)', 'Neutro (m)', 'Terra (m)', 'Retorno (m)', 'Total (m)');
    for (const c of schedule.cables) {
      pushRow(
        c.gauge,
        c.phaseMeters.toFixed(1).replace('.', ','),
        c.neutralMeters.toFixed(1).replace('.', ','),
        c.groundMeters.toFixed(1).replace('.', ','),
        c.returnMeters.toFixed(1).replace('.', ','),
        c.totalMeters.toFixed(1).replace('.', ',')
      );
    }
  }

  if (schedule.conduitBreakdown.length > 0) {
    pushRow('');
    pushRow('ELETRODUTOS POR TIPO E DIÂMETRO');
    pushRow('Especificação', 'Metragem (m)');
    for (const entry of schedule.conduitBreakdown) {
      pushRow(
        formatConduitSpecLabel(entry.material, entry.diameterMm),
        entry.meters.toFixed(1).replace('.', ',')
      );
    }
  }

  if (mode === 'both' || mode === 'flat') {
    pushRow('');
    pushRow('LISTA DE MATERIAIS (CONSOLIDADA)');
    pushRow('Material', 'Quantidade');
    const bomEntries = Object.entries(schedule.bom);
    if (bomEntries.length === 0) {
      pushRow('Nenhum componente elétrico na planta');
    } else {
      for (const [name, qty] of bomEntries) {
        pushRow(name, qty);
      }
    }
  }

  if (mode === 'both' || mode === 'by-room') {
    pushRow('');
    pushRow('LISTA DE MATERIAIS (POR CÔMODO)');
    pushRow('Cômodo', 'Material', 'Quantidade');
    const rooms = Object.keys(schedule.bomByRoomMap).filter(
      (r) => Object.keys(schedule.bomByRoomMap[r]).length > 0 || r !== UNASSIGNED_ROOM
    );
    let added = 0;
    for (const room of rooms) {
      for (const [name, qty] of Object.entries(schedule.bomByRoomMap[room])) {
        pushRow(room, name, qty);
        added++;
      }
    }
    if (added === 0) {
      pushRow('Nenhum componente elétrico na planta');
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function exportProjectCsv(doc: ProjectDocument): void {
  const csv = buildScheduleCsvContent(doc, 'both');
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'lista-materiais-puxafio.csv');
}

export function exportProjectJson(doc: ProjectDocument): void {
  downloadBlob(
    new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }),
    'puxafio-projeto.json'
  );
}
