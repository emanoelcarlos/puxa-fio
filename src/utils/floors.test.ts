import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../constants/editor';
import {
  addProjectFloor,
  deleteProjectFloor,
  getProjectFloors,
  renameProjectFloor,
  switchProjectFloor,
} from './floors';
import { normalizeConduit, normalizeSymbol, normalizeText, normalizeWall } from './normalize';
import { computeScheduleAndBom } from './schedule';

describe('multi-floor utilities and consolidated schedule', () => {
  it('adds, switches, renames, and deletes floors while keeping each floor isolated', () => {
    const base = {
      ...EMPTY_PROJECT_STATE,
      walls: [normalizeWall({ id: 'w_ground', x1: 0, y1: 0, x2: 180, y2: 0 })],
      symbols: [
        normalizeSymbol({ id: 's_ground', type: 'light_ceiling', x: 60, y: 60, circuit: 'C1', power: 100 }),
      ],
      texts: [normalizeText({ id: 't_ground', x: 60, y: 60, label: 'SALA', area: '10,0 m²' })],
    };

    // Add 1st floor (auto-named '1º Pavimento')
    const withUpper = addProjectFloor(base);
    expect(getProjectFloors(withUpper)).toHaveLength(2);
    expect(withUpper.floors?.[1].name).toBe('1º Pavimento');
    expect(withUpper.symbols).toHaveLength(0);

    // Populate upper floor
    const upperId = withUpper.activeFloorId!;
    const groundId = withUpper.floors![0].id;
    const populatedUpper = {
      ...withUpper,
      symbols: [
        normalizeSymbol({ id: 's_upper', type: 'outlet_low', x: 60, y: 60, circuit: 'C2', power: 200 }),
      ],
      conduits: [
        normalizeConduit({ id: 'c_upper', x1: 0, y1: 0, x2: 120, y2: 0, cx: 60, cy: 0, wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 } }),
      ],
      texts: [normalizeText({ id: 't_upper', x: 60, y: 60, label: 'QUARTO', area: '12,0 m²' })],
    };

    // Switch back to ground floor -> ground elements restored, upper elements preserved
    const backToGround = switchProjectFloor(populatedUpper, groundId);
    expect(backToGround.activeFloorId).toBe(groundId);
    expect(backToGround.symbols.map((s) => s.id)).toEqual(['s_ground']);
    expect(backToGround.floors?.find((f) => f.id === upperId)?.symbols.map((s) => s.id)).toEqual(['s_upper']);

    // Active floor schedule vs consolidated whole-building schedule
    const activeSched = computeScheduleAndBom(backToGround, 'active');
    expect(activeSched.totalVA).toBe(100);
    expect(activeSched.lights).toBe(1);
    expect(activeSched.outlets).toBe(0);

    const allSched = computeScheduleAndBom(backToGround, 'all');
    expect(allSched.totalVA).toBe(300);
    expect(allSched.lights).toBe(1);
    expect(allSched.outlets).toBe(1);
    expect(allSched.conduitHorizontalMeters).toBeCloseTo(2.0, 2);
    expect(allSched.conduitMeters).toBeCloseTo(2.2, 2); // 2.0m + 10% default margin
    expect(Object.keys(allSched.circuits).sort()).toEqual(['C1', 'C2']);
    expect(Object.keys(allSched.bomByRoomMap)).toEqual(
      expect.arrayContaining(['TÉRREO — SALA', '1º PAVIMENTO — QUARTO'])
    );

    // Rename upper floor
    const renamed = renameProjectFloor(backToGround, upperId, 'Pavimento Superior');
    expect(renamed.floors?.find((f) => f.id === upperId)?.name).toBe('Pavimento Superior');

    // Delete upper floor -> 1 floor remains; cannot delete the last remaining floor
    const afterDelete = deleteProjectFloor(renamed, upperId);
    expect(getProjectFloors(afterDelete)).toHaveLength(1);
    expect(getProjectFloors(deleteProjectFloor(afterDelete, groundId))).toHaveLength(1);
  });
});
