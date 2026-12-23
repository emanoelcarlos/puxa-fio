export type PdfPaperSize = 'A4' | 'A3' | 'A2' | 'A1';
export type PdfOrientation = 'landscape' | 'portrait';
export type PdfTechnicalScale = 'fit' | '1:50' | '1:75' | '1:100';

export interface PdfRasterPage {
  widthMm: number;
  heightMm: number;
  jpegBytes: Uint8Array;
  pixelWidth: number;
  pixelHeight: number;
}

const PAPER_PORTRAIT_MM: Record<PdfPaperSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  A2: { width: 420, height: 594 },
  A1: { width: 594, height: 841 },
};

export const MM_TO_PT = 72 / 25.4;

export function getPaperDimensionsMm(
  paper: PdfPaperSize,
  orientation: PdfOrientation
): { widthMm: number; heightMm: number } {
  const base = PAPER_PORTRAIT_MM[paper] || PAPER_PORTRAIT_MM.A3;
  return orientation === 'landscape'
    ? { widthMm: base.height, heightMm: base.width }
    : { widthMm: base.width, heightMm: base.height };
}

// ABNT NBR 10068 standard margins (mm): 25mm left binding margin, 7mm (A4/A3) or 10mm (A2/A1) others
export function getAbntMarginsMm(paper: PdfPaperSize): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const other = paper === 'A1' || paper === 'A2' ? 10 : 7;
  return { left: 25, right: other, top: other, bottom: other };
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

/**
 * Generates a spec-compliant multi-page PDF 1.4 binary embedding high-resolution JPEG raster pages
 * at exact physical millimeter dimensions.
 */
export function buildMultiPagePdfBytes(pages: PdfRasterPage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error('Cannot build PDF with zero pages');
  }

  // Object layout:
  // 1: Catalog
  // 2: Pages tree
  // For each page i (0..N-1):
  //   pageObjId    = 3 + i * 3
  //   contentObjId = 4 + i * 3
  //   imageObjId   = 5 + i * 3
  const objects: Array<{ id: number; parts: Uint8Array[] }> = [];
  const pageObjIds: number[] = [];

  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(3 + i * 3);
  }

  objects.push({
    id: 1,
    parts: [asciiBytes('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')],
  });

  objects.push({
    id: 2,
    parts: [
      asciiBytes(
        `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`
      ),
    ],
  });

  pages.forEach((page, i) => {
    const pageObjId = 3 + i * 3;
    const contentObjId = 4 + i * 3;
    const imageObjId = 5 + i * 3;
    const imgName = `/Im${i + 1}`;
    const wPt = (page.widthMm * MM_TO_PT).toFixed(2);
    const hPt = (page.heightMm * MM_TO_PT).toFixed(2);

    objects.push({
      id: pageObjId,
      parts: [
        asciiBytes(
          `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << ${imgName} ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
        ),
      ],
    });

    const contentStream = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n${imgName} Do\nQ\n`;
    objects.push({
      id: contentObjId,
      parts: [
        asciiBytes(
          `${contentObjId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
        ),
      ],
    });

    objects.push({
      id: imageObjId,
      parts: [
        asciiBytes(
          `${imageObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.pixelWidth} /Height ${page.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
        ),
        page.jpegBytes,
        asciiBytes('\nendstream\nendobj\n'),
      ],
    });
  });

  const chunks: Uint8Array[] = [];
  // Standard PDF 1.4 header + binary comment marker
  const header = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]);
  chunks.push(header);

  let byteOffset = header.length;
  const offsets: number[] = [0]; // index 0 is free object 0

  for (const obj of objects) {
    offsets.push(byteOffset);
    for (const part of obj.parts) {
      chunks.push(part);
      byteOffset += part.length;
    }
  }

  const xrefOffset = byteOffset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(asciiBytes(xrefLines.join('') + trailer));

  return concatChunks(chunks);
}
