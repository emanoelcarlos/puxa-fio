import { UNASSIGNED_ROOM } from '../constants/editor';
import type { ViewportState } from '../types/editor';
import type { ProjectDocument } from '../types/project';
import { getConduitLabelPos } from './geometry';
import { computeScheduleAndBom } from './schedule';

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

interface ExportPngOptions {
  doc?: ProjectDocument;
  includeBom?: boolean;
  bomByRoom?: boolean;
  isDark?: boolean;
}

function buildBomCanvas(
  sourceCanvas: HTMLCanvasElement,
  doc: ProjectDocument,
  bomByRoom: boolean,
  isDark: boolean
): HTMLCanvasElement {
  const schedule = computeScheduleAndBom(doc);
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const panelWidth = Math.round(360 * dpr);
  const pad = Math.round(20 * dpr);
  const lineH = Math.round(20 * dpr);
  const sectionGap = Math.round(16 * dpr);

  const circuitKeys = Object.keys(schedule.circuits).sort();
  const bomRows: Array<{ text: string; qty?: string; isHeading?: boolean }> = [];

  if (bomByRoom) {
    const rooms = Object.keys(schedule.bomByRoomMap).filter(
      (r) => Object.keys(schedule.bomByRoomMap[r]).length > 0 || r !== UNASSIGNED_ROOM
    );
    for (const room of rooms) {
      const items = Object.entries(schedule.bomByRoomMap[room]);
      if (items.length === 0) continue;
      bomRows.push({ text: room, isHeading: true });
      for (const [name, qty] of items) {
        bomRows.push({ text: name, qty: `${qty}x` });
      }
    }
  } else {
    for (const [name, qty] of Object.entries(schedule.bom)) {
      bomRows.push({ text: name, qty: `${qty}x` });
    }
  }

  const requiredPanelHeight =
    pad * 2 +
    Math.round(78 * dpr) + // Title + summary block
    sectionGap +
    Math.round(24 * dpr) + // Circuits heading
    Math.max(1, circuitKeys.length + 1) * lineH +
    sectionGap +
    Math.round(24 * dpr) + // BOM heading
    Math.max(1, bomRows.length) * lineH +
    pad;

  const outWidth = sourceCanvas.width + panelWidth;
  const outHeight = Math.max(sourceCanvas.height, requiredPanelHeight);

  const out = document.createElement('canvas');
  out.width = outWidth;
  out.height = outHeight;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  const bgMain = isDark ? '#020617' : '#f8fafc';
  const bgPanel = isDark ? '#0f172a' : '#ffffff';
  const borderCol = isDark ? '#1e293b' : '#e2e8f0';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';
  const accent = isDark ? '#FB923C' : '#C2410C';

  // Background + floor plan image
  ctx.fillStyle = bgMain;
  ctx.fillRect(0, 0, outWidth, outHeight);
  ctx.drawImage(sourceCanvas, 0, 0);

  // Side BOM & Load Schedule panel
  const px = sourceCanvas.width;
  ctx.fillStyle = bgPanel;
  ctx.fillRect(px, 0, panelWidth, outHeight);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = Math.max(1, dpr);
  ctx.beginPath();
  ctx.moveTo(px, 0);
  ctx.lineTo(px, outHeight);
  ctx.stroke();

  const innerX = px + pad;
  const innerRight = outWidth - pad;
  const maxTextW = panelWidth - pad * 2 - Math.round(48 * dpr);
  let y = pad + Math.round(16 * dpr);

  const drawClippedText = (text: string, x: number, baselineY: number, maxW: number) => {
    let display = text;
    while (display.length > 3 && ctx.measureText(display).width > maxW) {
      display = `${display.slice(0, -4)}...`;
    }
    ctx.fillText(display, x, baselineY);
  };

  // Header
  ctx.fillStyle = textPrimary;
  ctx.font = `700 ${Math.round(14 * dpr)}px Inter, system-ui, sans-serif`;
  drawClippedText(doc.projectName || 'Projeto Elétrico', innerX, y, panelWidth - pad * 2);
  y += Math.round(18 * dpr);

  ctx.fillStyle = accent;
  ctx.font = `700 ${Math.round(11 * dpr)}px "JetBrains Mono", monospace`;
  ctx.fillText(
    `Total: ${schedule.totalVA} VA  |  Luz: ${schedule.lights}  |  Tomadas: ${schedule.outlets}`,
    innerX,
    y
  );
  y += Math.round(16 * dpr);

  ctx.fillStyle = textMuted;
  ctx.font = `500 ${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
  ctx.fillText(`Eletrodutos: ${schedule.conduitMeters.toFixed(1)} m`, innerX, y);
  y += Math.round(14 * dpr);

  ctx.strokeStyle = borderCol;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerRight, y);
  ctx.stroke();
  y += sectionGap + Math.round(6 * dpr);

  // Circuits section
  ctx.fillStyle = textMuted;
  ctx.font = `700 ${Math.round(10 * dpr)}px Inter, system-ui, sans-serif`;
  ctx.fillText('CIRCUITOS (QUADRO)', innerX, y);
  y += lineH;

  if (circuitKeys.length === 0) {
    ctx.fillStyle = textMuted;
    ctx.font = `400 ${Math.round(11 * dpr)}px Inter, system-ui, sans-serif`;
    ctx.fillText('Nenhum circuito definido.', innerX, y);
    y += lineH;
  } else {
    ctx.fillStyle = textMuted;
    ctx.font = `600 ${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
    ctx.fillText('CIRC', innerX, y);
    ctx.fillText('PTS', innerX + Math.round(64 * dpr), y);
    ctx.textAlign = 'right';
    ctx.fillText('POTÊNCIA', innerRight - Math.round(74 * dpr), y);
    ctx.fillText('I (127V)', innerRight, y);
    ctx.textAlign = 'left';
    y += lineH;

    for (const key of circuitKeys) {
      const c = schedule.circuits[key];
      ctx.font = `700 ${Math.round(10.5 * dpr)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = accent;
      ctx.fillText(key, innerX, y);
      ctx.fillStyle = textPrimary;
      ctx.font = `400 ${Math.round(10.5 * dpr)}px "JetBrains Mono", monospace`;
      ctx.fillText(String(c.points), innerX + Math.round(64 * dpr), y);
      ctx.textAlign = 'right';
      ctx.fillText(`${c.va} VA`, innerRight - Math.round(74 * dpr), y);
      ctx.fillText(`${(c.va / 127).toFixed(1)} A`, innerRight, y);
      ctx.textAlign = 'left';
      y += lineH;
    }
  }

  y += sectionGap;
  ctx.strokeStyle = borderCol;
  ctx.beginPath();
  ctx.moveTo(innerX, y - Math.round(10 * dpr));
  ctx.lineTo(innerRight, y - Math.round(10 * dpr));
  ctx.stroke();

  // Bill of Materials section
  ctx.fillStyle = textMuted;
  ctx.font = `700 ${Math.round(10 * dpr)}px Inter, system-ui, sans-serif`;
  ctx.fillText('LISTA DE MATERIAIS', innerX, y);
  y += lineH;

  if (bomRows.length === 0) {
    ctx.fillStyle = textMuted;
    ctx.font = `400 ${Math.round(11 * dpr)}px Inter, system-ui, sans-serif`;
    ctx.fillText('Nenhum componente elétrico na planta.', innerX, y);
  } else {
    for (const row of bomRows) {
      if (row.isHeading) {
        ctx.fillStyle = accent;
        ctx.font = `700 ${Math.round(10 * dpr)}px Inter, system-ui, sans-serif`;
        drawClippedText(row.text, innerX, y, panelWidth - pad * 2);
      } else {
        ctx.fillStyle = textPrimary;
        ctx.font = `400 ${Math.round(11 * dpr)}px Inter, system-ui, sans-serif`;
        drawClippedText(row.text, innerX, y, maxTextW);
        if (row.qty) {
          ctx.fillStyle = accent;
          ctx.font = `700 ${Math.round(11 * dpr)}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'right';
          ctx.fillText(row.qty, innerRight, y);
          ctx.textAlign = 'left';
        }
      }
      y += lineH;
    }
  }

  return out;
}

export function exportCanvasPng(
  canvas: HTMLCanvasElement,
  onDone: () => void,
  options?: ExportPngOptions
): void {
  const targetCanvas =
    options?.includeBom && options.doc
      ? buildBomCanvas(canvas, options.doc, Boolean(options.bomByRoom), Boolean(options.isDark))
      : canvas;

  targetCanvas.toBlob((blob) => {
    if (blob) downloadBlob(blob, 'planta-eletrica.png');
    onDone();
  });
}

export function exportProjectSvg(
  doc: ProjectDocument,
  view: ViewportState,
  width: number,
  height: number
): void {
  const w = width || 1000;
  const h = height || 700;

  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="background:#ffffff;font-family:monospace">`,
    `<g transform="translate(${view.offsetX},${view.offsetY}) scale(${view.scale})">`,
  ];

  for (const wall of doc.walls) {
    lines.push(
      `<line x1="${wall.x1}" y1="${wall.y1}" x2="${wall.x2}" y2="${wall.y2}" stroke="#0f172a" stroke-width="${wall.thickness || 8}"/>`
    );
  }
  for (const conduit of doc.conduits) {
    lines.push(
      `<path d="M ${conduit.x1} ${conduit.y1} Q ${conduit.cx} ${conduit.cy} ${conduit.x2} ${conduit.y2}" fill="none" stroke="#0284c7" stroke-width="1.8"/>`
    );
    const labelPos = getConduitLabelPos(conduit);
    if (conduit.circuit && labelPos) {
      lines.push(
        `<text x="${labelPos.x}" y="${labelPos.y}" font-size="9.5" font-weight="600" fill="#0284c7">${escapeXml(conduit.circuit)}</text>`
      );
    }
  }
  for (const sym of doc.symbols) {
    lines.push(
      `<circle cx="${sym.x}" cy="${sym.y}" r="8" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>`
    );
  }
  for (const text of doc.texts) {
    lines.push(
      `<text x="${text.x}" y="${text.y}" text-anchor="middle" font-size="11" font-weight="bold" fill="#0f172a">${escapeXml(text.label)}</text>`
    );
  }

  lines.push('</g></svg>');

  downloadBlob(
    new Blob([lines.join('')], { type: 'image/svg+xml;charset=utf-8' }),
    'planta-eletrica.svg'
  );
}

export function exportProjectJson(doc: ProjectDocument): void {
  downloadBlob(
    new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }),
    'puxafio-projeto.json'
  );
}
