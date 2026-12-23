import { SYMBOL_CATALOG } from '../constants/symbolCatalog';
import type { ProjectDocument } from '../types/project';
import { downloadBlob } from './export';
import { getProjectFloors } from './floors';
import { isMultiSwitchSymbol, isOutletSymbol } from './normalize';
import { buildMultiPagePdfBytes, dataUrlToBytes, getPaperDimensionsMm } from './pdfWriter';
import { computeScheduleAndBom, formatConduitSpecLabel, type ScheduleScope } from './schedule';
import { buildSingleLineModel } from './singleLine';

export type CommercialBomCategory =
  | 'protection'
  | 'boxes_plates'
  | 'devices'
  | 'conduits'
  | 'cables';

export const COMMERCIAL_CATEGORY_LABELS: Record<CommercialBomCategory, string> = {
  protection: 'Proteção & QDC',
  boxes_plates: 'Caixas & Acabamentos',
  devices: 'Pontos & Dispositivos',
  conduits: 'Eletrodutos',
  cables: 'Cabos Flexíveis',
};

export interface CommercialBomItem {
  key: string;
  category: CommercialBomCategory;
  name: string;
  unit: 'un' | 'm';
  quantity: number;
  referenceUnitPriceBrl: number;
}

export interface BudgetLineItem extends CommercialBomItem {
  unitPriceBrl: number;
  subtotalBrl: number;
}

export interface ProjectBudgetSummary {
  items: BudgetLineItem[];
  totalBrl: number;
  pricedCount: number;
}

const CEILING_BOX_TYPES = new Set([
  'light_ceiling',
  'light_recessed',
  'light_tubular',
  'light_tubular_emb',
  'light_spot',
  'box_ceiling',
  'sensor_presence',
]);

const BOX_4X4_TYPES = new Set(['box_wall', 'box_floor', 'outlet_floor']);

const CABLE_REF_PRICES_PER_M: Record<string, number> = {
  '1,5mm²': 1.6,
  '2,5mm²': 2.5,
  '4,0mm²': 4.2,
  '6,0mm²': 6.4,
  '10,0mm²': 11.5,
  '16,0mm²': 18.0,
};

function getBreakerReferencePrice(poles: 1 | 2 | 3, amps: number): number {
  const base = poles === 1 ? 14 : poles === 2 ? 42 : 78;
  return amps >= 40 ? Math.round(base * 1.4) : base;
}

export function formatBrl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `R$ ${safe.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function computeCommercialBom(
  doc: ProjectDocument,
  scope: ScheduleScope = 'all'
): CommercialBomItem[] {
  const schedule = computeScheduleAndBom(doc, scope);
  const singleLine = buildSingleLineModel(doc, scope);
  const floors = getProjectFloors(doc);
  const slices =
    scope === 'all' && floors.length > 1 ? floors : [{ symbols: doc.symbols }];

  const items: CommercialBomItem[] = [];

  // 1. Protection & QDC devices inferred from Single-Line Model
  if (singleLine.allCircuits.length > 0) {
    items.push({
      key: `prot_main_${singleLine.mainBreakerPoles}p_${singleLine.mainBreakerAmps}a`,
      category: 'protection',
      name: `Disjuntor DIN ${singleLine.mainBreakerPoles}P ${singleLine.mainBreakerAmps}A (Geral)`,
      unit: 'un',
      quantity: 1,
      referenceUnitPriceBrl: getBreakerReferencePrice(
        singleLine.mainBreakerPoles,
        singleLine.mainBreakerAmps
      ),
    });

    items.push({
      key: 'prot_dps_275v_20ka',
      category: 'protection',
      name: 'DPS Classe II 275V 20kA',
      unit: 'un',
      quantity: singleLine.dpsCount,
      referenceUnitPriceBrl: 45,
    });

    if (singleLine.drCircuits.length > 0) {
      items.push({
        key: `prot_idr_${singleLine.idrPoles}p_${singleLine.idrAmps}a`,
        category: 'protection',
        name: `Interruptor Diferencial (IDR) ${singleLine.idrPoles}P ${singleLine.idrAmps}A 30mA`,
        unit: 'un',
        quantity: 1,
        referenceUnitPriceBrl: singleLine.idrPoles === 4 ? 195 : 135,
      });
    }

    const breakerCounts = new Map<
      string,
      { name: string; count: number; poles: 1 | 2 | 3; amps: number }
    >();
    for (const c of singleLine.allCircuits) {
      const bKey = `prot_brk_${c.poles}p_${c.curve}_${c.breakerAmps}a`;
      const existing = breakerCounts.get(bKey);
      if (existing) {
        existing.count += 1;
      } else {
        breakerCounts.set(bKey, {
          name: `Disjuntor DIN ${c.poles}P Curva ${c.curve} ${c.breakerAmps}A`,
          count: 1,
          poles: c.poles,
          amps: c.breakerAmps,
        });
      }
    }
    for (const [bKey, info] of breakerCounts.entries()) {
      items.push({
        key: bKey,
        category: 'protection',
        name: info.name,
        unit: 'un',
        quantity: info.count,
        referenceUnitPriceBrl: getBreakerReferencePrice(info.poles, info.amps),
      });
    }
  }

  // 2. Boxes & Plates inferred from installed symbols
  let octagonalCeilingBoxes = 0;
  let boxes4x2 = 0;
  let boxes4x4 = 0;
  let plates4x2 = 0;

  for (const slice of slices) {
    for (const s of slice.symbols) {
      const meta = SYMBOL_CATALOG[s.type];
      if (!meta || meta.isArch || meta.category === 'protection') continue;

      if (CEILING_BOX_TYPES.has(s.type)) {
        octagonalCeilingBoxes += 1;
      } else if (BOX_4X4_TYPES.has(s.type)) {
        boxes4x4 += 1;
      } else if (isMultiSwitchSymbol(s.type) && (s.sections?.length || 1) >= 4) {
        boxes4x4 += 1;
      } else if (
        isOutletSymbol(s.type) ||
        isMultiSwitchSymbol(s.type) ||
        s.type === 'dimmer' ||
        s.type === 'push_bell' ||
        s.type === 'push_minuteria' ||
        s.type === 'intercom' ||
        s.type === 'internet_point' ||
        s.type === 'tv_point' ||
        s.type === 'tel_ext' ||
        s.type === 'tel_int' ||
        s.type === 'light_wall' ||
        s.type === 'ac_point'
      ) {
        boxes4x2 += 1;
        if (s.type !== 'light_wall') {
          plates4x2 += 1;
        }
      }
    }
  }

  if (octagonalCeilingBoxes > 0) {
    items.push({
      key: 'box_octogonal_4x4',
      category: 'boxes_plates',
      name: 'Caixa Octogonal de Teto 4×4"',
      unit: 'un',
      quantity: octagonalCeilingBoxes,
      referenceUnitPriceBrl: 4.5,
    });
  }
  if (boxes4x2 > 0) {
    items.push({
      key: 'box_embutir_4x2',
      category: 'boxes_plates',
      name: 'Caixa de Embutir 4×2" (PVC)',
      unit: 'un',
      quantity: boxes4x2,
      referenceUnitPriceBrl: 2.8,
    });
  }
  if (boxes4x4 > 0) {
    items.push({
      key: 'box_embutir_4x4',
      category: 'boxes_plates',
      name: 'Caixa de Embutir 4×4" (PVC)',
      unit: 'un',
      quantity: boxes4x4,
      referenceUnitPriceBrl: 6.5,
    });
  }
  if (plates4x2 > 0) {
    items.push({
      key: 'plate_espelho_4x2',
      category: 'boxes_plates',
      name: 'Suporte + Placa / Espelho 4×2"',
      unit: 'un',
      quantity: plates4x2,
      referenceUnitPriceBrl: 7.5,
    });
  }

  // 3. Devices from BOM
  for (const [label, qty] of Object.entries(schedule.bom)) {
    const cleanKey = `dev_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const refPrice = label.includes('Quadro')
      ? 140
      : label.includes('Tomada')
        ? 18
        : label.includes('Interruptor')
          ? 22
          : label.includes('Luminária') || label.includes('Ponto de Luz')
            ? 35
            : 25;
    items.push({
      key: cleanKey,
      category: 'devices',
      name: label,
      unit: 'un',
      quantity: qty,
      referenceUnitPriceBrl: refPrice,
    });
  }

  // 4. Conduits by type & diameter (rounded up to whole meters for purchasing)
  for (const entry of schedule.conduitBreakdown) {
    const meters = Math.ceil(entry.meters);
    if (meters <= 0) continue;
    const refPrice =
      entry.material === 'rigid'
        ? entry.diameterMm === 32
          ? 9.5
          : entry.diameterMm === 25
            ? 6.5
            : 4.5
        : entry.diameterMm === 32
          ? 4.8
          : entry.diameterMm === 25
            ? 3.2
            : 2.1;
    items.push({
      key: `cond_${entry.material}_${entry.diameterMm}`,
      category: 'conduits',
      name: formatConduitSpecLabel(entry.material, entry.diameterMm),
      unit: 'm',
      quantity: meters,
      referenceUnitPriceBrl: refPrice,
    });
  }

  // 5. Cables by gauge (rounded up to whole meters)
  for (const cable of schedule.cables) {
    const meters = Math.ceil(cable.totalMeters);
    if (meters <= 0) continue;
    items.push({
      key: `cable_${cable.gauge.replace(/[^0-9,]/g, '')}`,
      category: 'cables',
      name: `Cabo Flexível 750V ${cable.gauge}`,
      unit: 'm',
      quantity: meters,
      referenceUnitPriceBrl: CABLE_REF_PRICES_PER_M[cable.gauge] ?? 3.5,
    });
  }

  return items;
}

export function computeProjectBudget(
  doc: ProjectDocument,
  scope: ScheduleScope = 'all'
): ProjectBudgetSummary {
  const bom = computeCommercialBom(doc, scope);
  const priceMap = doc.unitPricesBrl || {};

  let totalBrl = 0;
  let pricedCount = 0;

  const items: BudgetLineItem[] = bom.map((item) => {
    const raw = priceMap[item.key];
    const unitPriceBrl = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
    const subtotalBrl = Math.round(unitPriceBrl * item.quantity * 100) / 100;
    if (unitPriceBrl > 0) pricedCount += 1;
    totalBrl += subtotalBrl;
    return {
      ...item,
      unitPriceBrl,
      subtotalBrl,
    };
  });

  return {
    items,
    totalBrl: Math.round(totalBrl * 100) / 100,
    pricedCount,
  };
}

function escapeCsvCell(value: string | number): string {
  const s = String(value);
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildBudgetCsvContent(
  doc: ProjectDocument,
  scope: ScheduleScope = 'all'
): string {
  const budget = computeProjectBudget(doc, scope);
  const rows: string[] = [];
  const pushRow = (...cells: Array<string | number>) => {
    rows.push(cells.map(escapeCsvCell).join(';'));
  };

  pushRow('ORÇAMENTO ESTIMADO DE MATERIAIS ELÉTRICOS — PUXAFIO');
  pushRow('Projeto', doc.projectName || 'Projeto Elétrico');
  pushRow('Data', new Date().toLocaleDateString('pt-BR'));
  pushRow('');
  pushRow('Categoria', 'Material', 'Unidade', 'Quantidade', 'Preço Unit. (R$)', 'Subtotal (R$)');

  for (const item of budget.items) {
    pushRow(
      COMMERCIAL_CATEGORY_LABELS[item.category],
      item.name,
      item.unit,
      item.quantity,
      item.unitPriceBrl.toFixed(2).replace('.', ','),
      item.subtotalBrl.toFixed(2).replace('.', ',')
    );
  }

  pushRow('');
  pushRow('TOTAL ESTIMADO', '', '', '', '', budget.totalBrl.toFixed(2).replace('.', ','));

  return `\uFEFF${rows.join('\r\n')}`;
}

export function exportBudgetCsv(doc: ProjectDocument, scope: ScheduleScope = 'all'): void {
  const csv = buildBudgetCsvContent(doc, scope);
  downloadBlob(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    'orcamento-eletrico-puxafio.csv'
  );
}

export function exportBudgetPdf(doc: ProjectDocument, scope: ScheduleScope = 'all'): void {
  const budget = computeProjectBudget(doc, scope);
  const { widthMm, heightMm } = getPaperDimensionsMm('A4', 'portrait');
  const pageW = 1240;
  const pageH = Math.round((heightMm / widthMm) * pageW);
  const pad = 64;
  const rowH = 30;

  const pages: Array<{ widthMm: number; heightMm: number; jpegBytes: Uint8Array; pixelWidth: number; pixelHeight: number }> = [];
  const itemsPerFirstPage = 38;
  const itemsPerNextPage = 44;

  const chunks: BudgetLineItem[][] = [];
  if (budget.items.length === 0) {
    chunks.push([]);
  } else {
    chunks.push(budget.items.slice(0, itemsPerFirstPage));
    let idx = itemsPerFirstPage;
    while (idx < budget.items.length) {
      chunks.push(budget.items.slice(idx, idx + itemsPerNextPage));
      idx += itemsPerNextPage;
    }
  }

  chunks.forEach((chunk, pageIdx) => {
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);

    let y = pad;
    if (pageIdx === 0) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 24px Inter, system-ui, sans-serif';
      ctx.fillText(`Orçamento Elétrico — ${doc.projectName || 'Projeto Elétrico'}`, pad, y + 20);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 13px "JetBrains Mono", monospace';
      ctx.fillText(
        `Gerado em ${new Date().toLocaleDateString('pt-BR')}  |  PuxaFio NBR  |  Total: ${formatBrl(budget.totalBrl)}`,
        pad,
        y + 44
      );
      y += 72;
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      ctx.fillText(
        `${doc.projectName || 'Projeto Elétrico'} — Continuação (Página ${pageIdx + 1}/${chunks.length})`,
        pad,
        y + 14
      );
      y += 38;
    }

    // Table header
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(pad, y, pageW - pad * 2, 32);
    ctx.fillStyle = '#475569';
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MATERIAL', pad + 10, y + 20);
    ctx.textAlign = 'right';
    ctx.fillText('QTD', pageW - pad - 270, y + 20);
    ctx.fillText('UNITÁRIO', pageW - pad - 140, y + 20);
    ctx.fillText('SUBTOTAL', pageW - pad - 10, y + 20);
    ctx.textAlign = 'left';
    y += 38;

    for (const item of chunk) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '500 13px Inter, system-ui, sans-serif';
      ctx.fillText(item.name.slice(0, 62), pad + 10, y + 16);
      ctx.font = '500 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${item.quantity} ${item.unit}`, pageW - pad - 270, y + 16);
      ctx.fillText(formatBrl(item.unitPriceBrl), pageW - pad - 140, y + 16);
      ctx.fillStyle = '#C2410C';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(formatBrl(item.subtotalBrl), pageW - pad - 10, y + 16);
      ctx.textAlign = 'left';

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, y + rowH - 4);
      ctx.lineTo(pageW - pad, y + rowH - 4);
      ctx.stroke();
      y += rowH;
    }

    if (pageIdx === chunks.length - 1) {
      y += 14;
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 16px Inter, system-ui, sans-serif';
      ctx.fillText('TOTAL ESTIMADO DE MATERIAIS', pad + 10, y + 18);
      ctx.fillStyle = '#EA580C';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(formatBrl(budget.totalBrl), pageW - pad - 10, y + 18);
      ctx.textAlign = 'left';
    }

    // Technical disclaimer footer on every budget PDF page
    ctx.fillStyle = '#64748b';
    ctx.font = '400 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      'Estimativa auxiliar gerada no PuxaFio. Quantitativos e dimensionamento elétrico devem ser revisados por profissional habilitado (CREA/CFT).',
      pad,
      pageH - 28
    );

    pages.push({
      widthMm,
      heightMm,
      jpegBytes: dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92)),
      pixelWidth: pageW,
      pixelHeight: pageH,
    });
  });

  const pdfBytes = buildMultiPagePdfBytes(pages);
  const buffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength
  ) as ArrayBuffer;
  downloadBlob(new Blob([buffer], { type: 'application/pdf' }), 'orcamento-eletrico-puxafio.pdf');
}
