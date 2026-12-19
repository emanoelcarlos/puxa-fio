import { PIXELS_PER_METER } from '../constants/editor';
import type { ConduitItem, SwitchSectionType, SymbolItem, WallItem } from '../types/project';
import { getWallDoorCuts } from './geometry';
import { getDefaultSectionsForSwitch } from './normalize';

type OutletFillMode = 'empty' | 'half' | 'full';

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : Number(n.toFixed(2)).toString();
}

function renderOutletTriangleSvg(
  yOffset: number,
  fillMode: OutletFillMode,
  fg: string,
  bg: string,
  stemLen = 8
): string {
  const parts: string[] = [];
  if (stemLen > 0) {
    parts.push(`<line x1="0" y1="0" x2="0" y2="${fmt(-stemLen)}" stroke="${fg}" stroke-width="1.6"/>`);
  }

  const baseY = -stemLen;
  const tipY = baseY - 12;
  const halfW = 7;
  const polyPoints = `${fmt(-halfW)},${fmt(baseY)} ${fmt(halfW)},${fmt(baseY)} 0,${fmt(tipY)}`;

  parts.push(
    `<polygon points="${polyPoints}" fill="${fillMode === 'full' ? fg : bg}" stroke="none"/>`
  );

  if (fillMode === 'half') {
    const rightHalfPoints = `0,${fmt(baseY)} ${fmt(halfW)},${fmt(baseY)} 0,${fmt(tipY)}`;
    parts.push(`<polygon points="${rightHalfPoints}" fill="${fg}" stroke="none"/>`);
  }

  parts.push(`<polygon points="${polyPoints}" fill="none" stroke="${fg}" stroke-width="1.6"/>`);

  return yOffset === 0
    ? parts.join('')
    : `<g transform="translate(0 ${fmt(yOffset)})">${parts.join('')}</g>`;
}

function renderSwitchBodySvg(
  id: string,
  cy: number,
  r: number,
  sections: SwitchSectionType[],
  fg: string,
  bg: string
): string {
  const secs: SwitchSectionType[] =
    Array.isArray(sections) && sections.length > 0 ? sections : ['simple'];
  const n = secs.length;
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const parts: string[] = [];

  parts.push(`<circle cx="0" cy="${fmt(cy)}" r="${fmt(r)}" fill="${bg}" stroke="none"/>`);

  secs.forEach((sec, idx) => {
    const startA = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    const endA = -Math.PI / 2 + ((idx + 1) * 2 * Math.PI) / n;
    const sx = Math.cos(startA) * r;
    const sy = cy + Math.sin(startA) * r;
    const ex = Math.cos(endA) * r;
    const ey = cy + Math.sin(endA) * r;
    const largeArc = endA - startA > Math.PI ? 1 : 0;

    if (sec === 'parallel') {
      if (n === 1) {
        parts.push(`<circle cx="0" cy="${fmt(cy)}" r="${fmt(r)}" fill="${fg}" stroke="none"/>`);
      } else {
        parts.push(
          `<path d="M 0 ${fmt(cy)} L ${fmt(sx)} ${fmt(sy)} A ${fmt(r)} ${fmt(r)} 0 ${largeArc} 1 ${fmt(ex)} ${fmt(ey)} Z" fill="${fg}" stroke="none"/>`
        );
      }
    } else if (sec === 'inter') {
      if (n === 1) {
        parts.push(
          `<path d="M 0 ${fmt(cy - r)} A ${fmt(r)} ${fmt(r)} 0 0 0 0 ${fmt(cy + r)} Z" fill="${fg}" stroke="none"/>`
        );
      } else {
        const clipId = `sw-clip-${safeId}-${idx}`;
        parts.push(
          `<defs><clipPath id="${clipId}"><path d="M 0 ${fmt(cy)} L ${fmt(sx)} ${fmt(sy)} A ${fmt(r)} ${fmt(r)} 0 ${largeArc} 1 ${fmt(ex)} ${fmt(ey)} Z"/></clipPath></defs>`,
          `<rect x="${fmt(-r)}" y="${fmt(cy - r)}" width="${fmt(r)}" height="${fmt(r * 2)}" fill="${fg}" clip-path="url(#${clipId})"/>`
        );
      }
    } else if (sec === 'bipolar') {
      const midA = (startA + endA) / 2;
      parts.push(
        `<line x1="${fmt(Math.cos(midA) * (r * 0.25))}" y1="${fmt(cy + Math.sin(midA) * (r * 0.25))}" x2="${fmt(Math.cos(midA) * (r + 3))}" y2="${fmt(cy + Math.sin(midA) * (r + 3))}" stroke="${fg}" stroke-width="1.6"/>`
      );
    }
  });

  if (n > 1) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      parts.push(
        `<line x1="0" y1="${fmt(cy)}" x2="${fmt(Math.cos(a) * r)}" y2="${fmt(cy + Math.sin(a) * r)}" stroke="${fg}" stroke-width="1.6"/>`
      );
    }
  }

  parts.push(`<circle cx="0" cy="${fmt(cy)}" r="${fmt(r)}" fill="none" stroke="${fg}" stroke-width="1.6"/>`);
  return parts.join('');
}

export function renderSymbolSvgShape(
  item: SymbolItem,
  scale: number,
  fg = '#0f172a',
  bg = '#ffffff'
): string {
  switch (item.type) {
    case 'door': {
      const r = (Math.max(0.3, item.widthMeters || 0.8) * PIXELS_PER_METER) / scale;
      return [
        `<line x1="0" y1="0" x2="0" y2="${fmt(-r)}" stroke="${fg}" stroke-width="2"/>`,
        `<path d="M 0 ${fmt(-r)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(r)} 0" fill="none" stroke="${fg}" stroke-width="1.1" stroke-dasharray="3 3"/>`,
      ].join('');
    }

    case 'window': {
      const halfW = ((item.widthMeters || 1.2) * PIXELS_PER_METER) / (2 * scale);
      return [
        `<rect x="${fmt(-halfW)}" y="-4" width="${fmt(halfW * 2)}" height="8" fill="${bg}" stroke="${fg}" stroke-width="1.6"/>`,
        `<line x1="${fmt(-halfW)}" y1="0" x2="${fmt(halfW)}" y2="0" stroke="${fg}" stroke-width="1.6"/>`,
      ].join('');
    }

    case 'light_ceiling':
    case 'light_recessed':
    case 'light_spot': {
      const parts = [
        `<circle cx="0" cy="0" r="11" fill="${bg}" stroke="${fg}" stroke-width="1.6"/>`,
        `<line x1="-7.8" y1="-7.8" x2="7.8" y2="7.8" stroke="${fg}" stroke-width="1.6"/>`,
        `<line x1="7.8" y1="-7.8" x2="-7.8" y2="7.8" stroke="${fg}" stroke-width="1.6"/>`,
      ];
      if (item.type === 'light_recessed') {
        parts.push(`<circle cx="0" cy="0" r="14" fill="none" stroke="${fg}" stroke-width="1.6"/>`);
      }
      return parts.join('');
    }

    case 'light_wall':
      return [
        `<line x1="0" y1="0" x2="10" y2="0" stroke="${fg}" stroke-width="1.6"/>`,
        `<circle cx="18" cy="0" r="8" fill="${bg}" stroke="${fg}" stroke-width="1.6"/>`,
        `<line x1="12.5" y1="-5.5" x2="23.5" y2="5.5" stroke="${fg}" stroke-width="1.6"/>`,
        `<line x1="23.5" y1="-5.5" x2="12.5" y2="5.5" stroke="${fg}" stroke-width="1.6"/>`,
      ].join('');

    case 'light_tubular':
    case 'light_tubular_emb':
    case 'light_emergency': {
      const parts = [
        `<rect x="-18" y="-6" width="36" height="12" fill="${bg}" stroke="${fg}" stroke-width="1.6"/>`,
      ];
      if (item.type === 'light_emergency') {
        parts.push(`<rect x="-18" y="-6" width="18" height="12" fill="${fg}" stroke="none"/>`);
      }
      return parts.join('');
    }

    case 'switch_simple':
    case 'switch_bipolar':
    case 'switch_parallel':
    case 'switch_inter':
    case 'switch_double':
    case 'switch_triple': {
      const secs =
        Array.isArray(item.sections) && item.sections.length > 0
          ? item.sections
          : getDefaultSectionsForSwitch(item.type);
      return renderSwitchBodySvg(item.id, -7, 7, secs, fg, bg);
    }

    case 'dimmer':
    case 'push_minuteria':
    case 'push_bell':
    case 'push_bell_floor':
    case 'sensor_presence': {
      const parts = [
        `<circle cx="0" cy="-7" r="7" fill="${bg}" stroke="${fg}" stroke-width="1.6"/>`,
      ];
      if (item.type === 'push_bell' || item.type === 'push_bell_floor') {
        parts.push(`<circle cx="0" cy="-7" r="3" fill="${fg}" stroke="none"/>`);
      }
      return parts.join('');
    }

    case 'switch_outlet': {
      const secs: SwitchSectionType[] =
        Array.isArray(item.sections) && item.sections.length > 0 ? item.sections : ['simple'];
      return (
        renderSwitchBodySvg(item.id, 0, 7, secs, fg, bg) +
        renderOutletTriangleSvg(-7, 'empty', fg, bg, 4)
      );
    }

    case 'outlet_low':
    case 'outlet_mid':
    case 'outlet_high':
    case 'outlet_double':
    case 'outlet_triple':
    case 'outlet_floor':
    case 'outlet_tue':
    case 'ac_point':
    case 'internet_point':
    case 'tv_point':
    case 'tel_ext':
    case 'tel_int': {
      const fillMode: OutletFillMode = ['outlet_high', 'outlet_tue', 'ac_point', 'tel_ext'].includes(
        item.type
      )
        ? 'full'
        : item.type === 'outlet_mid'
          ? 'half'
          : 'empty';

      if (item.type === 'outlet_double') {
        return (
          renderOutletTriangleSvg(0, fillMode, fg, bg, 8) +
          renderOutletTriangleSvg(-20, fillMode, fg, bg, 0)
        );
      }
      if (item.type === 'outlet_triple') {
        return (
          renderOutletTriangleSvg(0, fillMode, fg, bg, 8) +
          renderOutletTriangleSvg(-20, fillMode, fg, bg, 0) +
          renderOutletTriangleSvg(-32, fillMode, fg, bg, 0)
        );
      }
      return renderOutletTriangleSvg(0, fillMode, fg, bg, 8);
    }

    case 'qdc':
    case 'qdc_aparente':
    case 'qglf_embutido':
    case 'qglf_aparente':
    case 'meter_kwh': {
      const parts = [
        `<rect x="-14" y="-7" width="28" height="14" fill="${bg}" stroke="${fg}" stroke-width="1.6"/>`,
      ];
      if (item.type === 'qdc' || item.type === 'qglf_embutido') {
        parts.push(`<polygon points="-14,-7 14,7 -14,7" fill="${fg}" stroke="none"/>`);
      }
      return parts.join('');
    }

    default:
      return `<circle cx="0" cy="0" r="9" fill="${bg}" stroke="${fg}" stroke-width="1.6"/>`;
  }
}

export function renderWallSegmentsSvg(
  wall: WallItem,
  allWalls: WallItem[],
  symbols: SymbolItem[],
  globalSymbolScale: number
): string {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return '';

  const ux = dx / len;
  const uy = dy / len;
  const cuts = getWallDoorCuts(wall, symbols, globalSymbolScale, allWalls);
  const stroke = wall.color || '#0f172a';
  const strokeWidth = wall.thickness || 8;
  const segments: string[] = [];

  let cursor = 0;
  for (const [cs, ce] of cuts) {
    if (cs > cursor) {
      segments.push(
        `<line x1="${fmt(wall.x1 + ux * cursor)}" y1="${fmt(wall.y1 + uy * cursor)}" x2="${fmt(wall.x1 + ux * cs)}" y2="${fmt(wall.y1 + uy * cs)}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="square"/>`
      );
    }
    cursor = Math.max(cursor, ce);
  }
  if (cursor < len) {
    segments.push(
      `<line x1="${fmt(wall.x1 + ux * cursor)}" y1="${fmt(wall.y1 + uy * cursor)}" x2="${fmt(wall.x2)}" y2="${fmt(wall.y2)}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="square"/>`
    );
  }

  return segments.join('');
}

export function renderConduitTicksSvg(conduit: ConduitItem, strokeColor: string): string {
  const w = conduit.wires;
  const total = w.phase + w.neutral + w.ground + w.returnW;
  if (total <= 0) return '';

  const mx = 0.25 * conduit.x1 + 0.5 * conduit.cx + 0.25 * conduit.x2;
  const my = 0.25 * conduit.y1 + 0.5 * conduit.cy + 0.25 * conduit.y2;
  const angleDeg = (Math.atan2(conduit.y2 - conduit.y1, conduit.x2 - conduit.x1) * 180) / Math.PI;

  const ticks: string[] = [];
  let offset = -((total - 1) * 4) / 2;

  for (let i = 0; i < w.phase; i++) {
    ticks.push(`<line x1="${fmt(offset)}" y1="-7" x2="${fmt(offset)}" y2="7"/>`);
    offset += 4;
  }
  for (let i = 0; i < w.neutral; i++) {
    ticks.push(
      `<line x1="${fmt(offset)}" y1="-7" x2="${fmt(offset)}" y2="7"/>`,
      `<line x1="${fmt(offset)}" y1="-7" x2="${fmt(offset + 3.5)}" y2="-7"/>`
    );
    offset += 4.5;
  }
  for (let i = 0; i < w.ground; i++) {
    ticks.push(
      `<line x1="${fmt(offset)}" y1="-7" x2="${fmt(offset)}" y2="7"/>`,
      `<line x1="${fmt(offset - 2.5)}" y1="-7" x2="${fmt(offset + 2.5)}" y2="-7"/>`
    );
    offset += 4.5;
  }
  for (let i = 0; i < w.returnW; i++) {
    ticks.push(`<line x1="${fmt(offset)}" y1="-7" x2="${fmt(offset)}" y2="0"/>`);
    offset += 4;
  }

  return `<g data-conduit-wires="${conduit.id}" transform="translate(${fmt(mx)} ${fmt(my)}) rotate(${fmt(angleDeg)})" stroke="${strokeColor}" stroke-width="1.3" fill="none">${ticks.join('')}</g>`;
}
