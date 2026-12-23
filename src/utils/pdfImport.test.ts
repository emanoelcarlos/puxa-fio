import { describe, expect, it } from 'vitest';
import { computePdfRenderScale, isPdfFile } from './pdfImport';

describe('pdfImport utilities (PF-27)', () => {
  it('detects PDF files by MIME type or .pdf extension', () => {
    expect(isPdfFile({ name: 'planta.pdf', type: 'application/pdf' })).toBe(true);
    expect(isPdfFile({ name: 'PLANTA_BAIXA.PDF', type: '' })).toBe(true);
    expect(isPdfFile({ name: 'planta.png', type: 'image/png' })).toBe(false);
    expect(isPdfFile(null)).toBe(false);
  });

  it('computes bounded render scale targeting crisp resolution for architectural sheets', () => {
    // Standard A4 portrait (595 x 842 pt) targeting 1800px -> ~2.138x
    expect(computePdfRenderScale(595, 842, 1800)).toBeCloseTo(1800 / 842, 3);
    // Tiny page clamped at 4x max
    expect(computePdfRenderScale(100, 100, 1800)).toBe(4);
    // Huge A0 sheet (3370 pt) clamped cleanly above 0.5x
    expect(computePdfRenderScale(3370, 2384, 1800)).toBeCloseTo(1800 / 3370, 3);
  });
});
