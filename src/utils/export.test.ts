import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../constants/editor';
import { createDefaultExampleProject } from '../constants/exampleProject';
import {
  buildProjectSvgMarkup,
  buildScheduleCsvContent,
  computeBomFooterLayout,
  drawBrandWatermarkBadge,
} from './export';
import { computeScheduleAndBom } from './schedule';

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
});
