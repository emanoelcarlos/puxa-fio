import type { ProjectDocument } from '../types/project';
import { downloadBlob } from './export';
import { buildMultiPagePdfBytes, dataUrlToBytes, getPaperDimensionsMm } from './pdfWriter';
import { computeScheduleAndBom, type ScheduleScope } from './schedule';

export interface SingleLineCircuitBranch {
  key: string;
  description: string;
  voltage: 127 | 220;
  phase: string;
  va: number;
  watts: number;
  currentAmps: number;
  breakerAmps: number;
  curve: 'B' | 'C';
  poles: 1 | 2 | 3;
  gauge: string;
  drProtected: boolean;
  points: number;
}

export interface SingleLineModel {
  projectName: string;
  supplyLabel: string;
  supplySystem: 'mono' | 'bi' | 'tri';
  feederGauge: string;
  mainBreakerAmps: number;
  mainBreakerPoles: 1 | 2 | 3;
  dpsCount: number;
  totalVA: number;
  totalWatts: number;
  demandedVA: number;
  demandFactor: number;
  idrAmps: number;
  idrPoles: 2 | 4;
  directCircuits: SingleLineCircuitBranch[];
  drCircuits: SingleLineCircuitBranch[];
  allCircuits: SingleLineCircuitBranch[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function nextStandardIdrAmps(requiredAmps: number): number {
  const ratings = [25, 40, 63, 80, 100];
  for (const r of ratings) {
    if (r >= requiredAmps) return r;
  }
  return 100;
}

export function buildSingleLineModel(
  doc: ProjectDocument,
  scope: ScheduleScope = 'all'
): SingleLineModel {
  const schedule = computeScheduleAndBom(doc, scope);
  const ms = schedule.mainSupply;
  const supplyLabel =
    ms.supplySystem === 'mono'
      ? `Monofásico (${doc.defaultVoltage === 220 ? '220V' : '127V'})`
      : ms.supplySystem === 'bi'
        ? 'Bifásico (127/220V)'
        : 'Trifásico (127/220V)';

  const keys = Object.keys(schedule.circuits).sort();
  const allCircuits: SingleLineCircuitBranch[] = keys.map((key) => {
    const c = schedule.circuits[key];
    return {
      key,
      description: c.description || (c.isLightingOnly ? 'Iluminação' : 'Tomadas / Carga'),
      voltage: c.voltage,
      phase: c.phase,
      va: c.va,
      watts: c.watts,
      currentAmps: c.currentAmps,
      breakerAmps: c.suggestedBreakerAmps,
      curve: c.curve,
      poles: c.poles,
      gauge: c.suggestedGauge,
      drProtected: c.drProtected,
      points: c.points,
    };
  });

  const directCircuits = allCircuits.filter((c) => !c.drProtected);
  const drCircuits = allCircuits.filter((c) => c.drProtected);
  const idrAmps = nextStandardIdrAmps(ms.mainBreakerAmps);
  const idrPoles: 2 | 4 = ms.supplySystem === 'tri' ? 4 : 2;
  const dpsCount = ms.supplySystem === 'mono' ? 1 : ms.supplySystem === 'bi' ? 2 : 3;

  return {
    projectName: doc.projectName || 'Projeto Elétrico',
    supplyLabel,
    supplySystem: ms.supplySystem,
    feederGauge: ms.feederGauge,
    mainBreakerAmps: ms.mainBreakerAmps,
    mainBreakerPoles: ms.mainBreakerPoles,
    dpsCount,
    totalVA: schedule.totalVA,
    totalWatts: schedule.totalWatts,
    demandedVA: ms.demandedVA,
    demandFactor: ms.demandFactor,
    idrAmps,
    idrPoles,
    directCircuits,
    drCircuits,
    allCircuits,
  };
}

function drawBreakerSymbolSvg(x: number, y: number, poles: 1 | 2 | 3): string {
  // Standard NBR IEC 60617 breaker arc + pole slash ticks
  const ticks: string[] = [];
  for (let i = 0; i < poles; i++) {
    const tx = x + 10 + i * 5;
    ticks.push(`<line x1="${tx - 2}" y1="${y + 4}" x2="${tx + 2}" y2="${y - 4}" stroke="#0f172a" stroke-width="1.3" />`);
  }
  return `
    <line x1="${x - 8}" y1="${y}" x2="${x}" y2="${y}" stroke="#0f172a" stroke-width="1.6" />
    <path d="M ${x} ${y} Q ${x + 12} ${y - 11} ${x + 24} ${y}" fill="none" stroke="#0f172a" stroke-width="1.8" />
    <circle cx="${x}" cy="${y}" r="2" fill="#0f172a" />
    <circle cx="${x + 24}" cy="${y}" r="2" fill="#0f172a" />
    ${ticks.join('')}
  `;
}

export function buildSingleLineSvgMarkup(
  doc: ProjectDocument,
  scope: ScheduleScope = 'all'
): string {
  const model = buildSingleLineModel(doc, scope);
  const rowHeight = 46;
  const headerH = 74;
  const footerH = 44;
  const drHeaderGap = model.drCircuits.length > 0 ? 36 : 0;
  const totalBranchCount = Math.max(1, model.allCircuits.length);
  const bodyH = Math.max(220, totalBranchCount * rowHeight + drHeaderGap + 56);
  const svgW = 920;
  const svgH = headerH + bodyH + footerH;

  const qdcX = 165;
  const qdcY = headerH + 14;
  const qdcW = svgW - qdcX - 24;
  const qdcH = bodyH - 28;

  const feederY = qdcY + Math.min(92, Math.round(qdcH * 0.34));
  const mainBreakerX = qdcX + 46;
  const busX = mainBreakerX + 126;

  // Compute Y coordinates for direct circuits and DR-protected circuits
  const branchTopY = qdcY + 34;
  const parts: string[] = [];

  // Background & frame
  parts.push(`<rect width="${svgW}" height="${svgH}" fill="#ffffff" />`);
  parts.push(`<rect x="12" y="12" width="${svgW - 24}" height="${svgH - 24}" fill="none" stroke="#cbd5e1" stroke-width="1.2" rx="6" />`);

  // Header
  parts.push(`<rect x="12" y="12" width="${svgW - 24}" height="52" fill="#f8fafc" rx="6" />`);
  parts.push(`<line x1="12" y1="64" x2="${svgW - 12}" y2="64" stroke="#e2e8f0" stroke-width="1" />`);
  parts.push(`<text x="28" y="34" font-family="Inter, system-ui, sans-serif" font-size="14" font-weight="700" fill="#0f172a">DIAGRAMA UNIFILAR — QDC (${escapeXml(model.projectName)})</text>`);
  parts.push(
    `<text x="28" y="52" font-family="JetBrains Mono, monospace" font-size="10.5" fill="#475569">${escapeXml(model.supplyLabel)}  |  Instalada: ${model.totalVA} VA (${model.totalWatts} W)  |  Demandada: ${model.demandedVA} VA (Fd ${Math.round(model.demandFactor * 100)}%)</text>`
  );

  // QDC Dashed Enclosure
  parts.push(
    `<rect x="${qdcX}" y="${qdcY}" width="${qdcW}" height="${qdcH}" fill="#ffffff" stroke="#64748b" stroke-width="1.4" stroke-dasharray="6 4" rx="4" />`
  );
  parts.push(
    `<text x="${qdcX + 10}" y="${qdcY + 16}" font-family="JetBrains Mono, monospace" font-size="10" font-weight="700" fill="#EA580C">QDC — QUADRO DE DISTRIBUIÇÃO</text>`
  );

  // Incoming Feeder (Ramal de Entrada)
  parts.push(`<line x1="28" y1="${feederY}" x2="${mainBreakerX - 8}" y2="${feederY}" stroke="#0f172a" stroke-width="2.2" />`);
  parts.push(`<text x="30" y="${feederY - 12}" font-family="Inter, system-ui, sans-serif" font-size="10" font-weight="700" fill="#0f172a">RAMAL DE ENTRADA</text>`);
  parts.push(
    `<text x="30" y="${feederY + 14}" font-family="JetBrains Mono, monospace" font-size="9.5" fill="#475569">${model.mainBreakerPoles}F + N + T (${escapeXml(model.feederGauge)})</text>`
  );

  // Main Breaker (Disjuntor Geral)
  parts.push(drawBreakerSymbolSvg(mainBreakerX, feederY, model.mainBreakerPoles));
  parts.push(
    `<text x="${mainBreakerX + 12}" y="${feederY - 16}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" font-weight="700" fill="#EA580C">DG ${model.mainBreakerPoles}P ${model.mainBreakerAmps}A</text>`
  );
  parts.push(`<line x1="${mainBreakerX + 24}" y1="${feederY}" x2="${busX}" y2="${feederY}" stroke="#0f172a" stroke-width="2.2" />`);

  // DPS Branch going down to Ground (PE)
  const dpsX = mainBreakerX + 68;
  const dpsY = feederY + 34;
  parts.push(`<circle cx="${dpsX}" cy="${feederY}" r="2.6" fill="#0f172a" />`);
  parts.push(`<line x1="${dpsX}" y1="${feederY}" x2="${dpsX}" y2="${dpsY}" stroke="#0f172a" stroke-width="1.4" />`);
  parts.push(`<rect x="${dpsX - 18}" y="${dpsY}" width="36" height="22" fill="#fff7ed" stroke="#EA580C" stroke-width="1.4" rx="2" />`);
  parts.push(`<text x="${dpsX}" y="${dpsY + 14}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9" font-weight="700" fill="#C2410C">DPS</text>`);
  parts.push(
    `<text x="${dpsX}" y="${dpsY + 33}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#475569">${model.dpsCount}x 275V 20kA</text>`
  );
  // Ground PE symbol below DPS
  const peY = dpsY + 46;
  parts.push(`<line x1="${dpsX}" y1="${dpsY + 22}" x2="${dpsX}" y2="${peY}" stroke="#16a34a" stroke-width="1.4" />`);
  parts.push(`<line x1="${dpsX - 10}" y1="${peY}" x2="${dpsX + 10}" y2="${peY}" stroke="#16a34a" stroke-width="1.6" />`);
  parts.push(`<line x1="${dpsX - 6}" y1="${peY + 4}" x2="${dpsX + 6}" y2="${peY + 4}" stroke="#16a34a" stroke-width="1.4" />`);
  parts.push(`<line x1="${dpsX - 3}" y1="${peY + 8}" x2="${dpsX + 3}" y2="${peY + 8}" stroke="#16a34a" stroke-width="1.2" />`);
  parts.push(`<text x="${dpsX}" y="${peY + 20}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="700" fill="#15803d">BEP / PE</text>`);

  if (model.allCircuits.length === 0) {
    parts.push(
      `<text x="${busX + 30}" y="${feederY + 4}" font-family="Inter, system-ui, sans-serif" font-size="12" fill="#64748b">Nenhum circuito com potência cadastrado na planta.</text>`
    );
  } else {
    let curY = branchTopY + 12;
    const directYs: number[] = [];
    const drYs: number[] = [];

    const drawTerminalCircuit = (
      branch: SingleLineCircuitBranch,
      startX: number,
      y: number
    ) => {
      const brkX = startX + 36;
      const lineEndX = brkX + 128;

      parts.push(`<circle cx="${startX}" cy="${y}" r="2.3" fill="#0f172a" />`);
      parts.push(`<line x1="${startX}" y1="${y}" x2="${brkX - 8}" y2="${y}" stroke="#0f172a" stroke-width="1.5" />`);
      parts.push(drawBreakerSymbolSvg(brkX, y, branch.poles));
      parts.push(`<line x1="${brkX + 24}" y1="${y}" x2="${lineEndX}" y2="${y}" stroke="#0f172a" stroke-width="1.5" />`);
      // Output arrow
      parts.push(`<polygon points="${lineEndX},${y - 3.5} ${lineEndX + 8},${y} ${lineEndX},${y + 3.5}" fill="#0f172a" />`);

      // Breaker tag above breaker
      parts.push(
        `<text x="${brkX + 12}" y="${y - 12}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9" font-weight="700" fill="#0f172a">${branch.poles}P ${branch.curve}${branch.breakerAmps}A</text>`
      );
      // Gauge & voltage along wire
      parts.push(
        `<text x="${brkX + 76}" y="${y - 6}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#475569">${escapeXml(branch.gauge)} | ${branch.voltage}V (${escapeXml(branch.phase)})</text>`
      );

      // Right-hand circuit identification
      const textX = lineEndX + 16;
      parts.push(
        `<text x="${textX}" y="${y - 2}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="#C2410C">${escapeXml(branch.key)}</text>`
      );
      parts.push(
        `<text x="${textX + 36}" y="${y - 2}" font-family="Inter, system-ui, sans-serif" font-size="10.5" font-weight="600" fill="#0f172a">${escapeXml(branch.description.slice(0, 32))}</text>`
      );
      parts.push(
        `<text x="${textX + 36}" y="${y + 12}" font-family="JetBrains Mono, monospace" font-size="9" fill="#64748b">${branch.va} VA (${branch.watts} W) | ${branch.currentAmps.toFixed(1)} A | ${branch.points} pt${branch.points === 1 ? '' : 's'}</text>`
      );
    };

    for (const c of model.directCircuits) {
      directYs.push(curY);
      drawTerminalCircuit(c, busX, curY);
      curY += rowHeight;
    }

    let idrFeedY: number | null = null;
    if (model.drCircuits.length > 0) {
      if (model.directCircuits.length > 0) curY += 18;
      const drStartY = curY;
      const drSubBusX = busX + 120;

      for (const c of model.drCircuits) {
        drYs.push(curY);
        drawTerminalCircuit(c, drSubBusX, curY);
        curY += rowHeight;
      }

      const drEndY = drYs[drYs.length - 1];
      idrFeedY = Math.round((drStartY + drEndY) / 2);

      // Feeder from main busbar through IDR to DR sub-busbar
      parts.push(`<circle cx="${busX}" cy="${idrFeedY}" r="2.6" fill="#0f172a" />`);
      parts.push(`<line x1="${busX}" y1="${idrFeedY}" x2="${busX + 34}" y2="${idrFeedY}" stroke="#0f172a" stroke-width="1.8" />`);
      parts.push(`<rect x="${busX + 34}" y="${idrFeedY - 14}" width="52" height="28" fill="#ecfdf5" stroke="#059669" stroke-width="1.5" rx="3" />`);
      parts.push(`<text x="${busX + 60}" y="${idrFeedY - 2}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9" font-weight="700" fill="#047857">IDR ${model.idrAmps}A</text>`);
      parts.push(`<text x="${busX + 60}" y="${idrFeedY + 9}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#059669">${model.idrPoles}P 30mA</text>`);
      parts.push(`<line x1="${busX + 86}" y1="${idrFeedY}" x2="${drSubBusX}" y2="${idrFeedY}" stroke="#0f172a" stroke-width="1.8" />`);

      // DR Sub-busbar
      parts.push(`<line x1="${drSubBusX}" y1="${Math.min(drStartY, idrFeedY) - 8}" x2="${drSubBusX}" y2="${Math.max(drEndY, idrFeedY) + 8}" stroke="#059669" stroke-width="3" />`);
    }

    // Main vertical busbar spanning feederY, all direct circuits, and IDR feed
    const busPoints = [feederY, ...directYs];
    if (idrFeedY !== null) busPoints.push(idrFeedY);
    const busTop = Math.min(...busPoints) - 10;
    const busBottom = Math.max(...busPoints) + 10;
    parts.push(`<line x1="${busX}" y1="${busTop}" x2="${busX}" y2="${busBottom}" stroke="#0f172a" stroke-width="3.4" />`);
  }

  // Footer
  parts.push(`<line x1="12" y1="${svgH - footerH}" x2="${svgW - 12}" y2="${svgH - footerH}" stroke="#e2e8f0" stroke-width="1" />`);
  parts.push(
    `<text x="28" y="${svgH - 20}" font-family="JetBrains Mono, monospace" font-size="9.5" fill="#64748b">Diagrama auxiliar NBR 5410 / NBR IEC 60617 — Conferir dimensionamento com profissional habilitado</text>`
  );
  parts.push(
    `<text x="${svgW - 28}" y="${svgH - 20}" text-anchor="end" font-family="Space Grotesk, Inter, sans-serif" font-size="11" font-weight="700" fill="#0f172a">Puxa<tspan fill="#EA580C">Fio</tspan></text>`
  );

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">${parts.join('')}</svg>`;
}

export function exportSingleLineSvg(doc: ProjectDocument, scope: ScheduleScope = 'all'): void {
  const svg = buildSingleLineSvgMarkup(doc, scope);
  downloadBlob(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    'diagrama-unifilar-puxafio.svg'
  );
}

function renderSvgToCanvas(svgMarkup: string, scale = 2): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const w = Math.max(1, Math.round((img.naturalWidth || 920) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 480) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas 2D context unavailable'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load SVG into image'));
    };
    img.src = url;
  });
}

export async function exportSingleLinePng(
  doc: ProjectDocument,
  scope: ScheduleScope = 'all'
): Promise<void> {
  const svg = buildSingleLineSvgMarkup(doc, scope);
  const canvas = await renderSvgToCanvas(svg, 2);
  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'diagrama-unifilar-puxafio.png');
      resolve();
    }, 'image/png');
  });
}

export async function exportSingleLinePdf(
  doc: ProjectDocument,
  scope: ScheduleScope = 'all'
): Promise<void> {
  const svg = buildSingleLineSvgMarkup(doc, scope);
  const canvas = await renderSvgToCanvas(svg, 2);
  const { widthMm, heightMm } = getPaperDimensionsMm('A4', 'landscape');
  const jpegBytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.94));
  const pdfBytes = buildMultiPagePdfBytes([
    {
      widthMm,
      heightMm,
      jpegBytes,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
    },
  ]);
  const buffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength
  ) as ArrayBuffer;
  downloadBlob(new Blob([buffer], { type: 'application/pdf' }), 'diagrama-unifilar-puxafio.pdf');
}
