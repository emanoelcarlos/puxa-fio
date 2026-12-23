import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../constants/editor';
import { createDefaultExampleProject } from '../constants/exampleProject';
import {
  buildProjectSvgMarkup,
  buildScheduleCsvContent,
  computeBomFooterLayout,
  computeLegendLayout,
  drawBrandWatermarkBadge,
  drawLegendBand,
  drawTitleBlockBand,
  getUsedSymbolTypes,
} from './export';
import { computeScheduleAndBom } from './schedule';
import { normalizeDimension } from './normalize';

const approxMeasure = (value: string) => value.length * 7.2;

describe('export utilities', () => {
  it('distributes room blocks across multiple balanced columns on desktop widths', () => {
    const doc = createDefaultExampleProject();
    const schedule = computeScheduleAndBom(doc);

    const layout = computeBomFooterLayout(1100, schedule, true, approxMeasure);

    expect(layout.colCount).toBe(3);
    expect(layout.stackedHeader).toBe(false);
    expect(layout.columns[0].blocks[0].type).toBe('circuits');

    const renderedRooms = layout.columns
      .flatMap((col) => col.blocks)
      .filter((b) => b.type === 'bom-section')
      .filter((b) => b.isRoom)
      .map((b) => b.heading);
    expect(renderedRooms).toHaveLength(8);
    expect(layout.columns.every((col) => col.blocks.length >= 2)).toBe(true);
  });

  it('splits flat BOM across columns next to circuits and adapts to narrow mobile width', () => {
    const doc = createDefaultExampleProject();
    const schedule = computeScheduleAndBom(doc);

    const desktopLayout = computeBomFooterLayout(1100, schedule, false, approxMeasure);
    expect(desktopLayout.colCount).toBeGreaterThanOrEqual(2);
    expect(desktopLayout.columns[0].blocks[0].type).toBe('circuits');
    expect(desktopLayout.columns[0].blocks.some((b) => b.type === 'bom-section' && b.heading === 'CABEAMENTO ESTIMADO')).toBe(true);
    expect(desktopLayout.columns[1].blocks[0].type).toBe('bom-section');

    const mobileLayout = computeBomFooterLayout(375, schedule, true, approxMeasure);
    expect(mobileLayout.colCount).toBe(1);
    expect(mobileLayout.stackedHeader).toBe(true);
  });

  it('renders clean empty states when project has no circuits or components', () => {
    const schedule = computeScheduleAndBom(EMPTY_PROJECT_STATE);
    const layout = computeBomFooterLayout(1000, schedule, false, approxMeasure);

    const blockTypes = layout.columns.flatMap((col) => col.blocks.map((b) => b.type));
    expect(blockTypes).toContain('circuits');
    expect(blockTypes).toContain('empty-bom');
  });

  it('draws the PuxaFio logo badge on canvas exports and embeds it in SVG exports', () => {
    const fillText = vi.fn();
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc: vi.fn(),
      fillText,
      measureText: (t: string) => ({ width: t.length * 8 }),
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      textAlign: 'left',
    } as unknown as CanvasRenderingContext2D;

    drawBrandWatermarkBadge(mockCtx, 800, 600, false, true);
    expect(fillText).toHaveBeenCalledWith('Puxa', expect.any(Number), expect.any(Number));
    expect(fillText).toHaveBeenCalledWith('Fio', expect.any(Number), expect.any(Number));

    const doc = createDefaultExampleProject();
    const svg = buildProjectSvgMarkup(doc, { scale: 1, offsetX: 0, offsetY: 0 }, 1000, 700);
    expect(svg).toContain('id="puxafio-brand-badge"');
    expect(svg).toContain('Puxa<tspan fill="#EA580C">Fio</tspan>');
    expect(svg).toContain('fill="#1E293B"');
  });

  it('generates UTF-8 BOM CSV content with circuits, consolidated BOM, and room-by-room BOM', () => {
    const doc = createDefaultExampleProject();
    const csv = buildScheduleCsvContent(doc, 'both');

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('RESUMO ELÉTRICO');
    expect(csv).toContain('CIRCUITOS (QUADRO)');
    expect(csv).toContain('C1;127;8;800;6,3;10;1,5mm²');
    expect(csv).toContain('C5;220;1;5500;25,0;25;4,0mm²');
    expect(csv).toContain('CABEAMENTO ESTIMADO (METROS)');
    expect(csv).toContain('1,5mm²;');
    expect(csv).toContain('2,5mm²;');
    expect(csv).toContain('4,0mm²;');
    expect(csv).toContain('LISTA DE MATERIAIS (CONSOLIDADA)');
    expect(csv).toContain('Ponto de Luz no Teto;8');
    expect(csv).toContain('LISTA DE MATERIAIS (POR CÔMODO)');
    expect(csv).toContain('COZINHA;Ponto de Luz no Teto;1');
  });

  it('extracts unique electrical symbols for the NBR legend and renders legend + title block bands', () => {
    const doc = createDefaultExampleProject();
    doc.titleBlock = {
      client: 'Maria Silva',
      address: 'Rua das Flores, 120',
      engineer: 'Eng. João Costa',
      crea: 'CREA-SP 123456',
      scale: '1:50',
      date: '19/12/2026',
    };

    const used = getUsedSymbolTypes(doc);
    expect(used).toContain('light_ceiling');
    expect(used).toContain('outlet_low');
    expect(used).toContain('qdc');
    expect(used).not.toContain('door');
    expect(used).not.toContain('window');

    const legendLayout = computeLegendLayout(1100, used);
    expect(legendLayout.cols).toBe(4);
    expect(legendLayout.rows).toBe(Math.ceil(used.length / 4));

    const fillText = vi.fn();
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      rect: vi.fn(),
      roundRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc: vi.fn(),
      setLineDash: vi.fn(),
      fillText,
      measureText: (t: string) => ({ width: t.length * 7 }),
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    } as unknown as CanvasRenderingContext2D;

    drawLegendBand(mockCtx, 0, 1100, used, legendLayout, false);
    expect(fillText).toHaveBeenCalledWith('LEGENDA DE SIMBOLOGIA NBR 5444', expect.any(Number), expect.any(Number));
    expect(fillText).toHaveBeenCalledWith('Ponto de Luz no Teto', expect.any(Number), expect.any(Number));

    fillText.mockClear();
    drawTitleBlockBand(mockCtx, 0, 1100, doc, false);
    expect(fillText).toHaveBeenCalledWith('Maria Silva', expect.any(Number), expect.any(Number));
    expect(fillText).toHaveBeenCalledWith('Rua das Flores, 120', expect.any(Number), expect.any(Number));
    expect(fillText).toHaveBeenCalledWith('Eng. João Costa', expect.any(Number), expect.any(Number));
    expect(fillText).toHaveBeenCalledWith('CREA-SP 123456', expect.any(Number), expect.any(Number));
    expect(fillText).toHaveBeenCalledWith('19/12/2026', expect.any(Number), expect.any(Number));
    expect(fillText).toHaveBeenCalledWith('Puxa', expect.any(Number), expect.any(Number));
  });

  it('exports faithful NBR vector symbols, wall cuts, conduit ticks, and respects layerVisibility in SVG', () => {
    const doc = createDefaultExampleProject();
    doc.conduits[0] = { ...doc.conduits[0], style: 'wall' };
    doc.conduits[1] = { ...doc.conduits[1], style: 'apparent' };
    const svg = buildProjectSvgMarkup(doc, { scale: 1, offsetX: 0, offsetY: 0 }, 1200, 800);

    // Faithful symbol geometry instead of placeholder circles
    expect(svg).toContain('data-symbol-type="light_ceiling"');
    expect(svg).toContain('data-symbol-type="outlet_low"');
    expect(svg).toContain('data-symbol-type="door"');
    expect(svg).toContain('data-symbol-type="qdc"');
    // Outlet triangle polygon, door dashed swing arc, and QDC diagonal triangle
    expect(svg).toContain('<polygon points=');
    expect(svg).toContain('stroke-dasharray="3 3"');
    expect(svg).toContain('points="-14,-7 14,7 -14,7"');
    // Conduit NBR 5444 conductor ticks & dashed wall/apparent conduit styles
    expect(svg).toContain('data-conduit-wires=');
    expect(svg).toContain('stroke-dasharray="7 5"');
    expect(svg).toContain('stroke-dasharray="10 3 2 3"');
    // Symbol and room labels preserved
    expect(svg).toContain('100VA');
    expect(svg).toContain('SALA');

    // Respects layerVisibility when hiding lighting and conduits
    const hiddenDoc = {
      ...doc,
      layerVisibility: {
        ...doc.layerVisibility,
        lighting: false,
        conduits: false,
      },
    };
    const hiddenSvg = buildProjectSvgMarkup(hiddenDoc, { scale: 1, offsetX: 0, offsetY: 0 }, 1200, 800);
    expect(hiddenSvg).not.toContain('data-symbol-type="light_ceiling"');
    expect(hiddenSvg).not.toContain('data-conduit-wires=');
    expect(hiddenSvg).toContain('data-symbol-type="outlet_low"');
  });

  it('renders permanent dimensions in SVG export and respects the dimensions layer toggle (PF-31)', () => {
    const dim = normalizeDimension({
      id: 'dim_svg_1',
      x1: 60,
      y1: 100,
      x2: 240,
      y2: 100,
      offsetPx: 20,
    });
    const doc = {
      ...EMPTY_PROJECT_STATE,
      dimensions: [dim],
    };

    const svg = buildProjectSvgMarkup(doc, { scale: 1, offsetX: 0, offsetY: 0 }, 800, 600);
    expect(svg).toContain('data-dimension-id="dim_svg_1"');
    expect(svg).toContain('3,00 m');

    const hiddenSvg = buildProjectSvgMarkup(
      { ...doc, layerVisibility: { ...doc.layerVisibility, dimensions: false } },
      { scale: 1, offsetX: 0, offsetY: 0 },
      800,
      600
    );
    expect(hiddenSvg).not.toContain('data-dimension-id="dim_svg_1"');
  });
});
