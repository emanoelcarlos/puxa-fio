import { PIXELS_PER_METER } from '../constants/editor';
import { SYMBOL_CATALOG } from '../constants/symbolCatalog';
import type { ProjectDocument, SymbolItem, WallItem } from '../types/project';
import { downloadBlob } from './export';
import {
  formatMeters,
  getConduitLabelPos,
  getDimensionLinePoints,
  getSymbolLabelPos,
  getSymbolLabelText,
  isLayeredItemVisible,
  getAllLayeredItems,
} from './geometry';
import { uid } from './id';
import { normalizeWall } from './normalize';

export const DXF_LAYERS = {
  WALLS: 'ARQ_PAREDES',
  LIGHTING: 'ELE_ILUMINACAO',
  OUTLETS: 'ELE_TOMADAS',
  CONDUITS: 'ELE_ELETRODUTOS',
  TEXTS: 'TEXTOS',
  DIMENSIONS: 'COTAS',
} as const;

export function isDxfFile(file: Pick<File, 'name' | 'type'>): boolean {
  return file.name.toLowerCase().endsWith('.dxf') || file.type === 'application/dxf';
}

function fmtCoord(v: number): string {
  return Number.isFinite(v) ? v.toFixed(4) : '0.0000';
}

function toCadX(px: number): number {
  return px / PIXELS_PER_METER;
}

function toCadY(px: number): number {
  return -px / PIXELS_PER_METER;
}

function cleanDxfText(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim();
}

function getSymbolDxfLayer(sym: SymbolItem): string {
  const cat = SYMBOL_CATALOG[sym.type]?.category;
  if (cat === 'architecture') return DXF_LAYERS.WALLS;
  if (cat === 'lighting' || cat === 'switches') return DXF_LAYERS.LIGHTING;
  return DXF_LAYERS.OUTLETS;
}

export function buildProjectDxfContent(doc: ProjectDocument): string {
  const lines: string[] = [];
  const push = (code: number, value: string | number) => {
    lines.push(String(code), String(value));
  };

  // HEADER (AutoCAD R12 AC1009, meters INSUNITS=6)
  push(0, 'SECTION');
  push(2, 'HEADER');
  push(9, '$ACADVER');
  push(1, 'AC1009');
  push(9, '$INSUNITS');
  push(70, 6);
  push(0, 'ENDSEC');

  // TABLES -> LAYER
  const layerDefs: Array<[string, number]> = [
    [DXF_LAYERS.WALLS, 7],
    [DXF_LAYERS.LIGHTING, 2],
    [DXF_LAYERS.OUTLETS, 1],
    [DXF_LAYERS.CONDUITS, 5],
    [DXF_LAYERS.TEXTS, 3],
    [DXF_LAYERS.DIMENSIONS, 8],
  ];

  push(0, 'SECTION');
  push(2, 'TABLES');
  push(0, 'TABLE');
  push(2, 'LAYER');
  push(70, layerDefs.length);
  for (const [name, color] of layerDefs) {
    push(0, 'LAYER');
    push(2, name);
    push(70, 0);
    push(62, color);
    push(6, 'CONTINUOUS');
  }
  push(0, 'ENDTAB');
  push(0, 'ENDSEC');

  const emitLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    push(0, 'LINE');
    push(8, layer);
    push(10, fmtCoord(x1));
    push(20, fmtCoord(y1));
    push(30, '0.0000');
    push(11, fmtCoord(x2));
    push(21, fmtCoord(y2));
    push(31, '0.0000');
  };

  const emitCircle = (layer: string, cx: number, cy: number, radius: number) => {
    push(0, 'CIRCLE');
    push(8, layer);
    push(10, fmtCoord(cx));
    push(20, fmtCoord(cy));
    push(30, '0.0000');
    push(40, fmtCoord(radius));
  };

  const emitText = (layer: string, x: number, y: number, height: number, text: string, rotationDeg = 0) => {
    const cleaned = cleanDxfText(text);
    if (!cleaned) return;
    push(0, 'TEXT');
    push(8, layer);
    push(10, fmtCoord(x));
    push(20, fmtCoord(y));
    push(30, '0.0000');
    push(40, fmtCoord(height));
    push(1, cleaned);
    if (Math.abs(rotationDeg) > 0.1) {
      push(50, fmtCoord(rotationDeg));
    }
  };

  // ENTITIES
  push(0, 'SECTION');
  push(2, 'ENTITIES');

  for (const entry of getAllLayeredItems(doc)) {
    if (!isLayeredItemVisible(entry, doc.layerVisibility)) continue;

    switch (entry.kind) {
      case 'wall': {
        const w = entry.item;
        emitLine(DXF_LAYERS.WALLS, toCadX(w.x1), toCadY(w.y1), toCadX(w.x2), toCadY(w.y2));
        break;
      }

      case 'conduit': {
        const c = entry.item;
        const segs = 12;
        let prevX = c.x1;
        let prevY = c.y1;
        for (let i = 1; i <= segs; i++) {
          const t = i / segs;
          const inv = 1 - t;
          const nx = inv * inv * c.x1 + 2 * inv * t * c.cx + t * t * c.x2;
          const ny = inv * inv * c.y1 + 2 * inv * t * c.cy + t * t * c.y2;
          emitLine(DXF_LAYERS.CONDUITS, toCadX(prevX), toCadY(prevY), toCadX(nx), toCadY(ny));
          prevX = nx;
          prevY = ny;
        }
        const labelPos = getConduitLabelPos(c);
        if (c.circuit && labelPos) {
          emitText(DXF_LAYERS.CONDUITS, toCadX(labelPos.x), toCadY(labelPos.y), 0.14, c.circuit);
        }
        break;
      }

      case 'symbol': {
        const sym = entry.item;
        const layer = getSymbolDxfLayer(sym);
        const cx = toCadX(sym.x);
        const cy = toCadY(sym.y);
        const radius = SYMBOL_CATALOG[sym.type]?.isArch ? 0.12 : 0.16;
        emitCircle(layer, cx, cy, radius);

        const labelText = getSymbolLabelText(sym);
        const labelPos = getSymbolLabelPos(sym, doc.globalSymbolScale);
        if (labelText && labelPos) {
          emitText(layer, toCadX(labelPos.x), toCadY(labelPos.y), 0.14, labelText);
        }
        break;
      }

      case 'text': {
        const t = entry.item;
        emitText(DXF_LAYERS.TEXTS, toCadX(t.x), toCadY(t.y), 0.2, String(t.label || 'AMBIENTE').toUpperCase());
        if (t.area) {
          emitText(DXF_LAYERS.TEXTS, toCadX(t.x), toCadY(t.y + 14), 0.14, t.area);
        }
        if (Array.isArray(t.polygon) && t.polygon.length >= 3) {
          for (let i = 0; i < t.polygon.length; i++) {
            const a = t.polygon[i];
            const b = t.polygon[(i + 1) % t.polygon.length];
            emitLine(DXF_LAYERS.TEXTS, toCadX(a.x), toCadY(a.y), toCadX(b.x), toCadY(b.y));
          }
        }
        break;
      }

      case 'dimension': {
        const dim = entry.item;
        const geom = getDimensionLinePoints(dim);
        if (geom.lengthPx < 1) break;
        emitLine(DXF_LAYERS.DIMENSIONS, toCadX(dim.x1), toCadY(dim.y1), toCadX(geom.a.x), toCadY(geom.a.y));
        emitLine(DXF_LAYERS.DIMENSIONS, toCadX(dim.x2), toCadY(dim.y2), toCadX(geom.b.x), toCadY(geom.b.y));
        emitLine(DXF_LAYERS.DIMENSIONS, toCadX(geom.a.x), toCadY(geom.a.y), toCadX(geom.b.x), toCadY(geom.b.y));
        const label =
          dim.customLabel && dim.customLabel.trim()
            ? dim.customLabel.trim()
            : `${formatMeters(geom.lengthMeters).replace('.', ',')} m`;
        emitText(DXF_LAYERS.DIMENSIONS, toCadX(geom.mid.x), toCadY(geom.mid.y), 0.15, label);
        break;
      }

      case 'image':
        break;
    }
  }

  push(0, 'ENDSEC');
  push(0, 'EOF');

  return `${lines.join('\r\n')}\r\n`;
}

export function exportProjectDxf(doc: ProjectDocument): void {
  const content = buildProjectDxfContent(doc);
  downloadBlob(new Blob([content], { type: 'application/dxf;charset=utf-8' }), 'planta-eletrica-puxafio.dxf');
}

interface RawSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function parseDxfToWalls(dxfContent: string): WallItem[] {
  const rawLines = dxfContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const pairs: Array<[number, string]> = [];
  for (let i = 0; i + 1 < rawLines.length; i += 2) {
    const code = parseInt(rawLines[i].trim(), 10);
    if (Number.isNaN(code)) continue;
    pairs.push([code, rawLines[i + 1].trim()]);
  }

  // Detect $INSUNITS from HEADER if present (4=mm, 5=cm, 6=m)
  let insUnits: number | null = null;
  let section = '';
  let inEntities = false;
  const segments: RawSegment[] = [];

  for (let i = 0; i < pairs.length; i++) {
    const [code, val] = pairs[i];

    if (code === 0 && val === 'SECTION') {
      const next = pairs[i + 1];
      if (next && next[0] === 2) {
        section = next[1].toUpperCase();
        inEntities = section === 'ENTITIES';
        i++;
      }
      continue;
    }
    if (code === 0 && val === 'ENDSEC') {
      section = '';
      inEntities = false;
      continue;
    }

    if (section === 'HEADER' && code === 9 && val === '$INSUNITS') {
      const next = pairs[i + 1];
      if (next && next[0] === 70) {
        insUnits = parseInt(next[1], 10);
        i++;
      }
      continue;
    }

    if (!inEntities) continue;

    if (code === 0 && val === 'LINE') {
      let x1 = 0;
      let y1 = 0;
      let x2 = 0;
      let y2 = 0;
      while (i + 1 < pairs.length && pairs[i + 1][0] !== 0) {
        i++;
        const [c, v] = pairs[i];
        if (c === 10) x1 = parseFloat(v) || 0;
        else if (c === 20) y1 = parseFloat(v) || 0;
        else if (c === 11) x2 = parseFloat(v) || 0;
        else if (c === 21) y2 = parseFloat(v) || 0;
      }
      segments.push({ x1, y1, x2, y2 });
    } else if (code === 0 && val === 'LWPOLYLINE') {
      const pts: Array<{ x: number; y: number }> = [];
      let closed = false;
      let pendingX: number | null = null;
      while (i + 1 < pairs.length && pairs[i + 1][0] !== 0) {
        i++;
        const [c, v] = pairs[i];
        if (c === 70) {
          closed = (parseInt(v, 10) & 1) === 1;
        } else if (c === 10) {
          pendingX = parseFloat(v) || 0;
        } else if (c === 20 && pendingX !== null) {
          pts.push({ x: pendingX, y: parseFloat(v) || 0 });
          pendingX = null;
        }
      }
      for (let k = 0; k + 1 < pts.length; k++) {
        segments.push({ x1: pts[k].x, y1: pts[k].y, x2: pts[k + 1].x, y2: pts[k + 1].y });
      }
      if (closed && pts.length >= 3) {
        segments.push({
          x1: pts[pts.length - 1].x,
          y1: pts[pts.length - 1].y,
          x2: pts[0].x,
          y2: pts[0].y,
        });
      }
    } else if (code === 0 && val === 'POLYLINE') {
      let closed = false;
      while (i + 1 < pairs.length && pairs[i + 1][0] !== 0) {
        i++;
        if (pairs[i][0] === 70) closed = (parseInt(pairs[i][1], 10) & 1) === 1;
      }
      const pts: Array<{ x: number; y: number }> = [];
      while (i + 1 < pairs.length) {
        const [nc, nv] = pairs[i + 1];
        if (nc === 0 && nv === 'VERTEX') {
          i++;
          let vx = 0;
          let vy = 0;
          while (i + 1 < pairs.length && pairs[i + 1][0] !== 0) {
            i++;
            if (pairs[i][0] === 10) vx = parseFloat(pairs[i][1]) || 0;
            else if (pairs[i][0] === 20) vy = parseFloat(pairs[i][1]) || 0;
          }
          pts.push({ x: vx, y: vy });
        } else if (nc === 0 && nv === 'SEQEND') {
          i++;
          break;
        } else {
          break;
        }
      }
      for (let k = 0; k + 1 < pts.length; k++) {
        segments.push({ x1: pts[k].x, y1: pts[k].y, x2: pts[k + 1].x, y2: pts[k + 1].y });
      }
      if (closed && pts.length >= 3) {
        segments.push({
          x1: pts[pts.length - 1].x,
          y1: pts[pts.length - 1].y,
          x2: pts[0].x,
          y2: pts[0].y,
        });
      }
    } else if (code === 0 && val === 'ARC') {
      let cx = 0;
      let cy = 0;
      let radius = 0;
      let startDeg = 0;
      let endDeg = 90;
      while (i + 1 < pairs.length && pairs[i + 1][0] !== 0) {
        i++;
        const [c, v] = pairs[i];
        if (c === 10) cx = parseFloat(v) || 0;
        else if (c === 20) cy = parseFloat(v) || 0;
        else if (c === 40) radius = parseFloat(v) || 0;
        else if (c === 50) startDeg = parseFloat(v) || 0;
        else if (c === 51) endDeg = parseFloat(v) || 0;
      }
      if (radius > 0) {
        let sweep = endDeg - startDeg;
        if (sweep <= 0) sweep += 360;
        const steps = Math.max(4, Math.min(24, Math.ceil(sweep / 15)));
        let prevX = cx + radius * Math.cos((startDeg * Math.PI) / 180);
        let prevY = cy + radius * Math.sin((startDeg * Math.PI) / 180);
        for (let s = 1; s <= steps; s++) {
          const deg = startDeg + (sweep * s) / steps;
          const nx = cx + radius * Math.cos((deg * Math.PI) / 180);
          const ny = cy + radius * Math.sin((deg * Math.PI) / 180);
          segments.push({ x1: prevX, y1: prevY, x2: nx, y2: ny });
          prevX = nx;
          prevY = ny;
        }
      }
    }
  }

  if (segments.length === 0) return [];

  // Compute raw CAD bounding box to determine unit scale if $INSUNITS is unset
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of segments) {
    minX = Math.min(minX, s.x1, s.x2);
    maxX = Math.max(maxX, s.x1, s.x2);
    minY = Math.min(minY, s.y1, s.y2);
    maxY = Math.max(maxY, s.y1, s.y2);
  }
  const span = Math.max(maxX - minX, maxY - minY);

  let unitsToMeters = 1;
  if (insUnits === 4) unitsToMeters = 0.001; // mm
  else if (insUnits === 5) unitsToMeters = 0.01; // cm
  else if (insUnits === 6) unitsToMeters = 1; // m
  else if (span > 500) unitsToMeters = 0.001; // auto mm
  else if (span > 80) unitsToMeters = 0.01; // auto cm

  const scaleToPx = unitsToMeters * PIXELS_PER_METER;
  const originOffset = 60;

  // Flip Y-axis from CAD Y-up to canvas Y-down, anchoring top-left at (60, 60)
  const walls: WallItem[] = [];
  for (const seg of segments) {
    const x1 = Math.round(((seg.x1 - minX) * scaleToPx + originOffset) * 100) / 100;
    const y1 = Math.round(((maxY - seg.y1) * scaleToPx + originOffset) * 100) / 100;
    const x2 = Math.round(((seg.x2 - minX) * scaleToPx + originOffset) * 100) / 100;
    const y2 = Math.round(((maxY - seg.y2) * scaleToPx + originOffset) * 100) / 100;
    if (Math.hypot(x2 - x1, y2 - y1) < 3) continue;
    walls.push(
      normalizeWall({
        id: uid('wall'),
        x1,
        y1,
        x2,
        y2,
        thickness: 8,
        color: '',
      })
    );
  }

  return walls;
}
