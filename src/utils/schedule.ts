import { PIXELS_PER_METER, UNASSIGNED_ROOM } from '../constants/editor';
import { SYMBOL_CATALOG } from '../constants/symbolCatalog';
import type { CircuitSummary, ProjectSchedule } from '../types/editor';
import type { ProjectDocument, RoomTextItem, SymbolItem } from '../types/project';
import { getDefaultSectionsForSwitch, isMultiSwitchSymbol, isOutletSymbol } from './normalize';

const SWITCH_SECTION_NAMES: Record<string, string> = {
  simple: 'Simples',
  parallel: 'Paralelo',
  inter: 'Intermediário',
  bipolar: 'Bipolar',
};

export function circuitTagMatches(tag: string | undefined, circuitKey: string): boolean {
  const target = circuitKey.trim().toUpperCase();
  if (!tag || !target) return false;
  return tag
    .toUpperCase()
    .split(/[/,;\s]+/)
    .some((token) => token.trim() === target);
}

export function getAutoSymbolRoomName(symbol: SymbolItem, texts: RoomTextItem[]): string {
  if (!texts || texts.length === 0) return UNASSIGNED_ROOM;
  let bestRoom = UNASSIGNED_ROOM;
  let bestDist = Infinity;

  for (const t of texts) {
    const d = Math.hypot(symbol.x - t.x, symbol.y - t.y);
    if (d < bestDist) {
      bestDist = d;
      bestRoom = String(t.label || 'AMBIENTE').trim().toUpperCase();
    }
  }

  return bestRoom;
}

export function getSymbolRoomName(symbol: SymbolItem, texts: RoomTextItem[]): string {
  if (symbol.customRoom && String(symbol.customRoom).trim()) {
    return String(symbol.customRoom).trim().toUpperCase();
  }
  return getAutoSymbolRoomName(symbol, texts);
}

export function getBomItemLabel(symbol: SymbolItem): string | null {
  const meta = SYMBOL_CATALOG[symbol.type];
  if (!meta || meta.isArch) return null;

  if (isMultiSwitchSymbol(symbol.type)) {
    const secs =
      Array.isArray(symbol.sections) && symbol.sections.length > 0
        ? symbol.sections
        : getDefaultSectionsForSwitch(symbol.type);

    const counts: Record<string, number> = {};
    for (const sec of secs) {
      const label = SWITCH_SECTION_NAMES[sec] || String(sec);
      counts[label] = (counts[label] || 0) + 1;
    }

    const breakdown = Object.entries(counts)
      .map(([label, qty]) => `${qty} ${label}`)
      .join(', ');
    return `${meta.name} (${breakdown})`;
  }

  return meta.name;
}

export function computeScheduleAndBom(doc: ProjectDocument): ProjectSchedule {
  let totalVA = 0;
  let lights = 0;
  let outlets = 0;
  const circuits: Record<string, CircuitSummary> = {};
  const bom: Record<string, number> = {};
  const bomByRoomMap: Record<string, Record<string, number>> = {};

  for (const t of doc.texts) {
    const roomName = String(t.label || 'AMBIENTE').trim().toUpperCase();
    if (roomName && !bomByRoomMap[roomName]) {
      bomByRoomMap[roomName] = {};
    }
  }

  for (const s of doc.symbols) {
    const meta = SYMBOL_CATALOG[s.type];
    if (!meta) continue;

    const bomLabel = getBomItemLabel(s);
    if (bomLabel) {
      bom[bomLabel] = (bom[bomLabel] || 0) + 1;
      const roomName = getSymbolRoomName(s, doc.texts);
      if (!bomByRoomMap[roomName]) bomByRoomMap[roomName] = {};
      bomByRoomMap[roomName][bomLabel] = (bomByRoomMap[roomName][bomLabel] || 0) + 1;
    }

    const power = Number(s.power) || 0;
    totalVA += power;
    if (s.type.startsWith('light_')) lights++;
    if (isOutletSymbol(s.type) || s.type === 'switch_outlet' || s.type === 'ac_point') outlets++;
    if (power > 0 && s.circuit) {
      if (!circuits[s.circuit]) circuits[s.circuit] = { points: 0, va: 0 };
      circuits[s.circuit].points += 1;
      circuits[s.circuit].va += power;
    }
  }

  let conduitMeters = 0;
  for (const c of doc.conduits) {
    conduitMeters += Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / PIXELS_PER_METER;
  }

  return { totalVA, lights, outlets, conduitMeters, circuits, bom, bomByRoomMap };
}
