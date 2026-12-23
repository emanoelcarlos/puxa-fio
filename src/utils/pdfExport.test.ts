import { describe, expect, it } from 'vitest';
import { PIXELS_PER_METER } from '../constants/editor';
import { createDefaultExampleProject } from '../constants/exampleProject';
import {
  computeFloorWorldBounds,
  computeSheetScalePxPerWorldPx,
} from './pdfExport';
import {
  buildMultiPagePdfBytes,
  getAbntMarginsMm,
  getPaperDimensionsMm,
} from './pdfWriter';

describe('technical PDF writer and sheet scaling (PF-28)', () => {
  it('computes ABNT sheet dimensions and binding margins for A4..A1', () => {
    expect(getPaperDimensionsMm('A4', 'portrait')).toEqual({ widthMm: 210, heightMm: 297 });
    expect(getPaperDimensionsMm('A3', 'landscape')).toEqual({ widthMm: 420, heightMm: 297 });
    expect(getPaperDimensionsMm('A1', 'landscape')).toEqual({ widthMm: 841, heightMm: 594 });

    expect(getAbntMarginsMm('A4')).toEqual({ left: 25, right: 7, top: 7, bottom: 7 });
    expect(getAbntMarginsMm('A1')).toEqual({ left: 25, right: 10, top: 10, bottom: 10 });
  });

  it('computes exact physical technical scale (1:50, 1:100) and fit scale', () => {
    const doc = createDefaultExampleProject();
    const bounds = computeFloorWorldBounds(doc);
    expect(bounds.maxX).toBeGreaterThan(bounds.minX);
    expect(bounds.maxY).toBeGreaterThan(bounds.minY);

    // At 1:50 scale, 1m = 20mm on paper. With 5 px/mm -> 100 sheet px per meter -> 100/60 world scale
    const s50 = computeSheetScalePxPerWorldPx(bounds, 1800, 1200, 5, '1:50');
    expect(s50.scaleLabel).toBe('1:50');
    expect(s50.scale).toBeCloseTo((20 * 5) / PIXELS_PER_METER, 4);

    // At 1:100 scale, 1m = 10mm on paper -> half of 1:50
    const s100 = computeSheetScalePxPerWorldPx(bounds, 1800, 1200, 5, '1:100');
    expect(s100.scale).toBeCloseTo(s50.scale / 2, 4);

    const fit = computeSheetScalePxPerWorldPx(bounds, 1800, 1200, 5, 'fit');
    expect(fit.scale).toBeGreaterThan(0);
    expect(fit.scaleLabel).toContain('ajustada');
  });

  it('builds a valid multi-page PDF 1.4 binary with exact MediaBox dimensions and xref table', () => {
    const dummyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdfBytes = buildMultiPagePdfBytes([
      { widthMm: 420, heightMm: 297, jpegBytes: dummyJpeg, pixelWidth: 1600, pixelHeight: 1131 },
      { widthMm: 420, heightMm: 297, jpegBytes: dummyJpeg, pixelWidth: 1600, pixelHeight: 1131 },
    ]);

    const text = new TextDecoder('latin1').decode(pdfBytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('/Type /Catalog');
    expect(text).toContain('/Type /Pages /Kids [3 0 R 6 0 R] /Count 2');
    expect(text).toContain('/MediaBox [0 0 1190.55 841.89]');
    expect(text).toContain('/Im1 5 0 R');
    expect(text).toContain('/Im2 8 0 R');
    expect(text).toContain('xref\n0 9\n');
    expect(text.trim().endsWith('%%EOF')).toBe(true);
  });
});
