import type { ViewportState } from '../types/editor';
import type { ProjectDocument } from '../types/project';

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

export function exportCanvasPng(canvas: HTMLCanvasElement, onDone: () => void): void {
  canvas.toBlob((blob) => {
    if (blob) downloadBlob(blob, 'electrical-floor-plan.png');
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
    'electrical-floor-plan.svg'
  );
}

export function exportProjectJson(doc: ProjectDocument): void {
  downloadBlob(
    new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }),
    'puxafio-project.json'
  );
}
