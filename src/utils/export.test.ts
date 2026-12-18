import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../constants/editor';
import { createDefaultExampleProject } from '../constants/exampleProject';
import { computeBomFooterLayout } from './export';
import { computeScheduleAndBom } from './schedule';

const approxMeasure = (value: string) => value.length * 7.2;

describe('computeBomFooterLayout', () => {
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
      .map((b) => b.heading);
    expect(renderedRooms).toHaveLength(8);
    expect(layout.columns.every((col) => col.blocks.length >= 2)).toBe(true);
  });

  it('splits flat BOM across columns next to circuits and adapts to narrow mobile width', () => {
    const doc = createDefaultExampleProject();
    const schedule = computeScheduleAndBom(doc);

    const desktopLayout = computeBomFooterLayout(1100, schedule, false, approxMeasure);
    expect(desktopLayout.colCount).toBeGreaterThanOrEqual(2);
    expect(desktopLayout.columns[0].blocks).toHaveLength(1);
    expect(desktopLayout.columns[0].blocks[0].type).toBe('circuits');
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
});
