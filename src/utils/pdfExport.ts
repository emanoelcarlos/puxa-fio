import { renderScene } from '../canvas/renderScene';
import { DEFAULT_TITLE_BLOCK, PIXELS_PER_METER } from '../constants/editor';
import type { CanvasInteractionState } from '../types/editor';
import type { ProjectDocument } from '../types/project';
import {
  computeLegendLayout,
  downloadBlob,
  drawBrandLogoOnCanvas,
  drawLegendBand,
  getUsedSymbolTypes,
} from './export';
import { getProjectFloors, switchProjectFloor } from './floors';
import {
  buildMultiPagePdfBytes,
  dataUrlToBytes,
  getAbntMarginsMm,
  getPaperDimensionsMm,
  type PdfOrientation,
  type PdfPaperSize,
  type PdfRasterPage,
  type PdfTechnicalScale,
} from './pdfWriter';
import { computeScheduleAndBom } from './schedule';

export interface TechnicalPdfOptions {
  paperSize: PdfPaperSize;
  orientation: PdfOrientation;
  scale: PdfTechnicalScale;
  includeAllFloors: boolean;
  includeLegend: boolean;
  includeCircuits: boolean;
  includeTitleBlock: boolean;
}

export const DEFAULT_TECHNICAL_PDF_OPTIONS: TechnicalPdfOptions = {
  paperSize: 'A3',
  orientation: 'landscape',
  scale: 'fit',
  includeAllFloors: true,
  includeLegend: true,
  includeCircuits: true,
  includeTitleBlock: true,
};

export interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function computeFloorWorldBounds(doc: ProjectDocument): WorldBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const w of doc.walls) {
    include(w.x1, w.y1);
    include(w.x2, w.y2);
  }
  for (const s of doc.symbols) {
    include(s.x - 24, s.y - 24);
    include(s.x + 24, s.y + 24);
  }
  for (const c of doc.conduits) {
    include(c.x1, c.y1);
    include(c.cx, c.cy);
    include(c.x2, c.y2);
  }
  for (const t of doc.texts) {
    include(t.x - 40, t.y - 16);
    include(t.x + 40, t.y + 16);
    if (Array.isArray(t.polygon)) {
      for (const pt of t.polygon) include(pt.x, pt.y);
    }
  }
  for (const img of doc.images) {
    include(img.x, img.y);
    include(img.x + img.width, img.y + img.height);
  }
  for (const dim of doc.dimensions || []) {
    include(dim.x1, dim.y1);
    include(dim.x2, dim.y2);
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 600, maxY: 400 };
  }

  const pad = 40;
  return {
    minX: minX - pad,
    minY: minY - pad,
    maxX: maxX + pad,
    maxY: maxY + pad,
  };
}

export function computeSheetScalePxPerWorldPx(
  bounds: WorldBounds,
  drawablePxW: number,
  drawablePxH: number,
  sheetPxPerMm: number,
  technicalScale: PdfTechnicalScale
): { scale: number; scaleLabel: string } {
  const worldW = Math.max(1, bounds.maxX - bounds.minX);
  const worldH = Math.max(1, bounds.maxY - bounds.minY);

  if (technicalScale !== 'fit') {
    const denom = parseInt(technicalScale.split(':')[1] || '50', 10) || 50;
    // 1 real meter = (1000 / denom) mm on paper; 1 real meter = PIXELS_PER_METER world px
    const pxPerMeterOnSheet = (1000 / denom) * sheetPxPerMm;
    return {
      scale: pxPerMeterOnSheet / PIXELS_PER_METER,
      scaleLabel: technicalScale,
    };
  }

  const fitScale = Math.min(drawablePxW / worldW, drawablePxH / worldH) * 0.94;
  // Derive approximate technical scale denominator for display on title block
  const mmPerWorldMeter = (fitScale * PIXELS_PER_METER) / Math.max(0.001, sheetPxPerMm);
  const approxDenom = Math.max(10, Math.round(1000 / Math.max(0.1, mmPerWorldMeter) / 5) * 5);
  return {
    scale: Math.max(0.1, fitScale),
    scaleLabel: `~1:${approxDenom} (ajustada)`,
  };
}

function createEmptyInteraction(): CanvasInteractionState {
  return {
    tool: 'select',
    selectedItems: [],
    isPanning: false,
    isDragging: false,
    dragHandle: { type: 'move' },
    isDrawing: false,
    isMarquee: false,
    spacePressed: false,
    dragStartScreen: { x: 0, y: 0 },
    dragStartWorld: { x: 0, y: 0 },
    dragSnapshot: null,
    drawStart: null,
    mouseWorld: { x: 0, y: 0 },
    rulerStart: null,
    rulerEnd: null,
    rulerMeasuring: false,
    areaStart: null,
    areaEnd: null,
    areaMeasuring: false,
    marqueeStart: { x: 0, y: 0 },
    marqueeEnd: { x: 0, y: 0 },
    snapTarget: null,
    smartGuides: [],
    calibration: null,
  };
}

function drawAbntTitleBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  doc: ProjectDocument,
  floorName: string,
  pageIndex: number,
  totalPages: number,
  scaleLabel: string
): void {
  const tb = { ...DEFAULT_TITLE_BLOCK, ...(doc.titleBlock || {}) };
  const dateStr = tb.date.trim() || new Date().toLocaleDateString('pt-BR');
  const displayScale = tb.scale.trim() || scaleLabel;

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);

  // Horizontal splits: top brand/project (42%), middle client/address (29%), bottom eng/meta (29%)
  const r1 = y + Math.round(h * 0.42);
  const r2 = y + Math.round(h * 0.71);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, r1);
  ctx.lineTo(x + w, r1);
  ctx.moveTo(x, r2);
  ctx.lineTo(x + w, r2);
  ctx.stroke();

  // Brand + Project title
  drawBrandLogoOnCanvas(ctx, x + 10, y + 10, 28);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 15px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText((doc.projectName || 'Projeto Elétrico').slice(0, 38), x + 46, y + 23);
  ctx.fillStyle = '#475569';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText(`PLANTA ELÉTRICA — ${floorName.toUpperCase()}`, x + 46, y + 39);

  // Middle row: Client | Address
  const midSplit = x + Math.round(w * 0.46);
  ctx.beginPath();
  ctx.moveTo(midSplit, r1);
  ctx.lineTo(midSplit, r2);
  ctx.stroke();

  const drawCell = (cx: number, cy: number, label: string, val: string) => {
    ctx.fillStyle = '#64748b';
    ctx.font = '700 8.5px Inter, system-ui, sans-serif';
    ctx.fillText(label, cx + 8, cy + 12);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.fillText((val || '—').slice(0, 34), cx + 8, cy + 27);
  };

  drawCell(x, r1, 'CLIENTE', tb.client);
  drawCell(midSplit, r1, 'OBRA / ENDEREÇO', tb.address);

  // Bottom row: Resp Técnico | Escala | Data | Folha
  const c1 = x + Math.round(w * 0.46);
  const c2 = x + Math.round(w * 0.68);
  const c3 = x + Math.round(w * 0.85);
  ctx.beginPath();
  ctx.moveTo(c1, r2);
  ctx.lineTo(c1, y + h);
  ctx.moveTo(c2, r2);
  ctx.lineTo(c2, y + h);
  ctx.moveTo(c3, r2);
  ctx.lineTo(c3, y + h);
  ctx.stroke();

  const engText = [tb.engineer.trim(), tb.crea.trim()].filter(Boolean).join(' • ') || '—';
  drawCell(x, r2, 'RESPONSÁVEL TÉCNICO / CREA-CFT', engText);
  drawCell(c1, r2, 'ESCALA', displayScale);
  drawCell(c2, r2, 'DATA', dateStr);
  drawCell(c3, r2, 'FOLHA', `${pageIndex + 1}/${totalPages}`);

  ctx.restore();
}

function drawCircuitsCompactBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  doc: ProjectDocument
): void {
  const schedule = computeScheduleAndBom(doc, 'active');
  const keys = Object.keys(schedule.circuits).sort();

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(x, y, w, 24);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 24);
  ctx.lineTo(x + w, y + 24);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 10.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    `QUADRO DE CARGAS (${schedule.totalVA} VA | ${schedule.totalWatts} W | Geral ${schedule.mainSupply.mainBreakerPoles}P ${schedule.mainSupply.mainBreakerAmps}A)`,
    x + 8,
    y + 15.5
  );

  let rowY = y + 38;
  ctx.fillStyle = '#64748b';
  ctx.font = '700 9px "JetBrains Mono", monospace';
  ctx.fillText('CIRC', x + 8, rowY);
  ctx.fillText('V', x + 52, rowY);
  ctx.fillText('FASE', x + 88, rowY);
  ctx.fillText('VA', x + 130, rowY);
  ctx.fillText('I (A)', x + 185, rowY);
  ctx.fillText('DISJ / CABO', x + 235, rowY);
  rowY += 15;

  const maxRows = Math.max(1, Math.floor((y + h - rowY - 6) / 14));
  const shown = keys.slice(0, maxRows);
  for (const ck of shown) {
    const c = schedule.circuits[ck];
    ctx.fillStyle = '#EA580C';
    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.fillText(ck, x + 8, rowY);
    ctx.fillStyle = '#0f172a';
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.fillText(`${c.voltage}V`, x + 52, rowY);
    ctx.fillText(c.phase, x + 88, rowY);
    ctx.fillText(String(c.va), x + 130, rowY);
    ctx.fillText(c.currentAmps.toFixed(1), x + 185, rowY);
    ctx.fillText(
      `${c.poles}P ${c.curve}${c.suggestedBreakerAmps}A / ${c.suggestedGauge}${c.drProtected ? ' DR' : ''}`,
      x + 235,
      rowY
    );
    rowY += 14;
  }

  if (keys.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '400 10px Inter, system-ui, sans-serif';
    ctx.fillText('Nenhum circuito definido neste pavimento.', x + 8, rowY);
  }
  ctx.restore();
}

export function renderFloorPdfSheet(
  floorDoc: ProjectDocument,
  floorName: string,
  pageIndex: number,
  totalPages: number,
  options: TechnicalPdfOptions,
  imageCache: Record<string, HTMLImageElement> = {}
): PdfRasterPage {
  const { widthMm, heightMm } = getPaperDimensionsMm(options.paperSize, options.orientation);
  const marginsMm = getAbntMarginsMm(options.paperSize);

  const longSidePx = 2200;
  const pxPerMm = longSidePx / Math.max(widthMm, heightMm);
  const pixelWidth = Math.round(widthMm * pxPerMm);
  const pixelHeight = Math.round(heightMm * pxPerMm);

  const canvas = document.createElement('canvas');
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for PDF sheet');
  }

  // White paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pixelWidth, pixelHeight);

  // ABNT drawing frame
  const fx = Math.round(marginsMm.left * pxPerMm);
  const fy = Math.round(marginsMm.top * pxPerMm);
  const fw = pixelWidth - fx - Math.round(marginsMm.right * pxPerMm);
  const fh = pixelHeight - fy - Math.round(marginsMm.bottom * pxPerMm);

  // Reserve bottom strip for title block / circuits / legend
  const bottomBlockH =
    options.includeTitleBlock || options.includeCircuits || options.includeLegend
      ? Math.min(Math.round(fh * 0.25), 220)
      : 0;
  const drawAreaH = fh - bottomBlockH;

  // Render floor plan scene inside the drawing viewport
  const bounds = computeFloorWorldBounds(floorDoc);
  const { scale, scaleLabel } = computeSheetScalePxPerWorldPx(
    bounds,
    fw - 24,
    drawAreaH - 36,
    pxPerMm,
    options.scale
  );

  const worldCenterX = (bounds.minX + bounds.maxX) / 2;
  const worldCenterY = (bounds.minY + bounds.maxY) / 2;
  const viewOffsetX = fx + fw / 2 - worldCenterX * scale;
  const viewOffsetY = fy + drawAreaH / 2 - worldCenterY * scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(fx + 1, fy + 1, fw - 2, drawAreaH - 2);
  ctx.clip();

  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  ctx.scale(1 / dpr, 1 / dpr);

  renderScene(
    ctx,
    pixelWidth,
    pixelHeight,
    floorDoc,
    { scale, offsetX: viewOffsetX, offsetY: viewOffsetY },
    createEmptyInteraction(),
    false,
    { current: imageCache },
    undefined,
    null
  );
  ctx.restore();

  // Floor badge top-left inside frame
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(fx + 10, fy + 10, 220, 26);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(fx + 10, fy + 10, 220, 26);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(
    `${floorName.toUpperCase()}  |  ${options.paperSize} ${options.scale === 'fit' ? 'AJUST.' : options.scale}`,
    fx + 18,
    fy + 27
  );
  ctx.restore();

  // Bottom technical strip inside frame
  if (bottomBlockH > 0) {
    const stripY = fy + drawAreaH;
    const tbW = options.includeTitleBlock ? Math.min(540, Math.round(fw * 0.36)) : 0;
    const leftW = fw - tbW;

    if (options.includeTitleBlock) {
      drawAbntTitleBlock(
        ctx,
        fx + fw - tbW,
        stripY,
        tbW,
        bottomBlockH,
        floorDoc,
        floorName,
        pageIndex,
        totalPages,
        scaleLabel
      );
    }

    if (leftW > 200) {
      if (options.includeCircuits && options.includeLegend) {
        const circuitsW = Math.round(leftW * 0.45);
        const legendW = leftW - circuitsW;
        drawCircuitsCompactBox(ctx, fx, stripY, circuitsW, bottomBlockH, floorDoc);
        const used = getUsedSymbolTypes(floorDoc);
        const legendLayout = computeLegendLayout(legendW, used);
        ctx.save();
        ctx.beginPath();
        ctx.rect(fx + circuitsW, stripY, legendW, bottomBlockH);
        ctx.clip();
        ctx.translate(fx + circuitsW, 0);
        drawLegendBand(ctx, stripY, legendW, used, legendLayout, false);
        ctx.restore();
      } else if (options.includeCircuits) {
        drawCircuitsCompactBox(ctx, fx, stripY, leftW, bottomBlockH, floorDoc);
      } else if (options.includeLegend) {
        const used = getUsedSymbolTypes(floorDoc);
        const legendLayout = computeLegendLayout(leftW, used);
        ctx.save();
        ctx.beginPath();
        ctx.rect(fx, stripY, leftW, bottomBlockH);
        ctx.clip();
        ctx.translate(fx, 0);
        drawLegendBand(ctx, stripY, leftW, used, legendLayout, false);
        ctx.restore();
      }
    }
  }

  // Outer ABNT drawing frame border (drawn last so it stays crisp over everything)
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(fx, fy, fw, fh);

  // Concise technical responsibility note in the bottom margin
  ctx.save();
  ctx.fillStyle = '#64748b';
  ctx.font = '500 9.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    'Nota técnica: projeto auxiliar gerado no PuxaFio (NBR 5410/5444). Requer validação e ART/TRT de profissional habilitado (CREA/CFT).',
    fx,
    Math.min(pixelHeight - 6, fy + fh + 16)
  );
  ctx.restore();

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return {
    widthMm,
    heightMm,
    jpegBytes: dataUrlToBytes(jpegDataUrl),
    pixelWidth,
    pixelHeight,
  };
}

export function buildTechnicalPdfBytes(
  doc: ProjectDocument,
  options: TechnicalPdfOptions,
  imageCache: Record<string, HTMLImageElement> = {}
): { bytes: Uint8Array; pageCount: number } {
  const floors = getProjectFloors(doc);
  const targetFloors =
    options.includeAllFloors && floors.length > 1
      ? floors
      : [floors.find((f) => f.id === doc.activeFloorId) || floors[0]];

  const pages: PdfRasterPage[] = targetFloors.map((floor, idx) => {
    const floorDoc =
      floors.length > 1 ? switchProjectFloor(doc, floor.id) : doc;
    return renderFloorPdfSheet(
      floorDoc,
      floor.name,
      idx,
      targetFloors.length,
      options,
      imageCache
    );
  });

  return {
    bytes: buildMultiPagePdfBytes(pages),
    pageCount: pages.length,
  };
}

export function exportProjectPdf(
  doc: ProjectDocument,
  options: TechnicalPdfOptions,
  imageCache: Record<string, HTMLImageElement> = {}
): { pageCount: number } {
  const { bytes, pageCount } = buildTechnicalPdfBytes(doc, options, imageCache);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  downloadBlob(new Blob([buffer], { type: 'application/pdf' }), 'planta-eletrica-puxafio.pdf');
  return { pageCount };
}
