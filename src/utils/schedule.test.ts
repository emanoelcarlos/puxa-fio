import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE, PIXELS_PER_METER, UNASSIGNED_ROOM } from '../constants/editor';
import {
  circuitTagMatches,
  computeConduitFill,
  computeConduitVerticalMeters,
  computeRoomNbrMinimums,
  computeScheduleAndBom,
  computeVoltageDropPercent,
  formatConduitSpecLabel,
  getAutoSymbolRoomName,
  getBomItemLabel,
  getGroupingCorrectionFactor,
  getSymbolMountingHeightMeters,
  getSymbolRoomName,
  parseRoomAreaM2,
  suggestConduitWires,
} from './schedule';
import { normalizeConduit, normalizeSymbol, normalizeText } from './normalize';

describe('schedule and BOM utilities', () => {
  it('assigns symbols to the nearest room label unless customRoom is set', () => {
    const texts = [
      normalizeText({ id: 't1', x: 0, y: 0, label: 'Living Room' }),
      normalizeText({ id: 't2', x: 300, y: 0, label: 'Kitchen' }),
    ];

    const nearLiving = normalizeSymbol({ type: 'light_ceiling', x: 40, y: 10 });
    expect(getAutoSymbolRoomName(nearLiving, texts)).toBe('LIVING ROOM');
    expect(getSymbolRoomName(nearLiving, texts)).toBe('LIVING ROOM');

    const overridden = normalizeSymbol({
      type: 'light_ceiling',
      x: 40,
      y: 10,
      customRoom: 'Hallway',
    });
    expect(getSymbolRoomName(overridden, texts)).toBe('HALLWAY');

    expect(getAutoSymbolRoomName(nearLiving, [])).toBe(UNASSIGNED_ROOM);
  });

  it('builds detailed BOM labels for multi-gang switches and excludes architectural symbols', () => {
    const door = normalizeSymbol({ type: 'door' });
    expect(getBomItemLabel(door)).toBeNull();

    const doubleSwitch = normalizeSymbol({
      type: 'switch_double',
      sections: ['simple', 'parallel'],
    });
    expect(getBomItemLabel(doubleSwitch)).toBe('Interruptor Múltiplo (2 Seções) (1 Simples, 1 Paralelo)');
  });

  it('calculates total VA, counts, conduit length, circuits, and room BOM', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      cableMarginPercent: 0,
      texts: [normalizeText({ id: 't1', x: 100, y: 100, label: 'Bedroom' })],
      symbols: [
        normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 100, y: 100, circuit: 'C1', power: 100 }),
        normalizeSymbol({ id: 's2', type: 'outlet_low', x: 110, y: 100, circuit: 'C2', power: 200 }),
        normalizeSymbol({ id: 's3', type: 'outlet_low', x: 120, y: 100, circuit: 'C2', power: 100 }),
        normalizeSymbol({ id: 'd1', type: 'door', x: 0, y: 0 }),
      ],
      conduits: [
        normalizeConduit({
          id: 'c1',
          x1: 0,
          y1: 0,
          x2: PIXELS_PER_METER * 3,
          y2: PIXELS_PER_METER * 4, // 3-4-5 triangle => 5 meters straight
          cx: PIXELS_PER_METER * 1.5,
          cy: PIXELS_PER_METER * 2,
          gauge: '2,5mm²',
          wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
        }),
      ],
    };

    const schedule = computeScheduleAndBom(doc);

    expect(schedule.totalVA).toBe(400);
    expect(schedule.lights).toBe(1);
    expect(schedule.outlets).toBe(2);
    expect(schedule.conduitMeters).toBeCloseTo(5, 3);
    expect(schedule.cables).toHaveLength(1);
    expect(schedule.cables[0].gauge).toBe('2,5mm²');
    expect(schedule.cables[0].phaseMeters).toBeCloseTo(5, 3);
    expect(schedule.cables[0].totalMeters).toBeCloseTo(15, 3);
    expect(schedule.circuits.C1).toMatchObject({
      points: 1,
      va: 100,
      voltage: 127,
      suggestedBreakerAmps: 10,
      suggestedGauge: '1,5mm²',
      overloadWarning: null,
    });
    expect(schedule.circuits.C2).toMatchObject({
      points: 2,
      va: 300,
      voltage: 127,
      suggestedBreakerAmps: 16,
      suggestedGauge: '2,5mm²',
      overloadWarning: null,
    });
    expect(schedule.bom).toEqual({
      'Ponto de Luz no Teto': 1,
      'Tomada Simples Baixa (0,30m)': 2,
    });
    expect(schedule.bomByRoomMap['BEDROOM']).toEqual({
      'Ponto de Luz no Teto': 1,
      'Tomada Simples Baixa (0,30m)': 2,
    });
  });

  it('matches single and compound circuit tags for circuit highlighting', () => {
    expect(circuitTagMatches('C1', 'C1')).toBe(true);
    expect(circuitTagMatches('C1/C3', 'C3')).toBe(true);
    expect(circuitTagMatches('c1, c5', 'C5')).toBe(true);
    expect(circuitTagMatches('C10', 'C1')).toBe(false);
    expect(circuitTagMatches(undefined, 'C1')).toBe(false);
  });

  it('supports per-circuit 127V/220V voltages, breaker/gauge suggestions, and overload warnings', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      defaultVoltage: 127 as const,
      circuitVoltages: { C5: 220 as const },
      symbols: [
        normalizeSymbol({ id: 'sh1', type: 'outlet_tue', x: 10, y: 10, circuit: 'C5', power: 5500 }),
        normalizeSymbol({ id: 'o1', type: 'outlet_mid', x: 20, y: 10, circuit: 'C3', power: 1500 }),
        normalizeSymbol({ id: 'o2', type: 'outlet_mid', x: 30, y: 10, circuit: 'C3', power: 1500 }),
      ],
    };

    const schedule = computeScheduleAndBom(doc);

    // 5500VA at 220V = 25.0A -> 25A breaker, 4,0mm², dedicated circuit (no shared overload warning)
    expect(schedule.circuits.C5.voltage).toBe(220);
    expect(schedule.circuits.C5.currentAmps).toBeCloseTo(25, 2);
    expect(schedule.circuits.C5.suggestedBreakerAmps).toBe(25);
    expect(schedule.circuits.C5.suggestedGauge).toBe('4,0mm²');
    expect(schedule.circuits.C5.overloadWarning).toBeNull();

    // 3000VA shared across 2 outlets at 127V = 23.6A -> triggers >20A shared warning
    expect(schedule.circuits.C3.voltage).toBe(127);
    expect(schedule.circuits.C3.suggestedBreakerAmps).toBe(25);
    expect(schedule.circuits.C3.overloadWarning).toMatch(/acima de 20 A/i);
  });

  it('parses room areas and checks NBR 5410 minimum lighting and TUG compliance per room', () => {
    expect(parseRoomAreaM2('10,5 m²')).toBe(10.5);
    expect(parseRoomAreaM2('6.0m²')).toBe(6);
    expect(parseRoomAreaM2('sem área')).toBeNull();

    // NBR 5410 lighting rule: <=6m² => 100VA; 10m² => 100 + 60 = 160VA
    expect(computeRoomNbrMinimums('BANHEIRO', 5)).toEqual({
      requiredLightingVA: 100,
      requiredTugCount: 1,
    });
    expect(computeRoomNbrMinimums('SALA DE ESTAR', 10)).toEqual({
      requiredLightingVA: 160,
      requiredTugCount: 3,
    });

    const doc = {
      ...EMPTY_PROJECT_STATE,
      texts: [
        normalizeText({ id: 't1', x: 50, y: 50, label: 'BANHEIRO', area: '5,0 m²' }),
        normalizeText({ id: 't2', x: 300, y: 50, label: 'SALA DE ESTAR', area: '10,0 m²' }),
      ],
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 50, y: 50, power: 100, customRoom: 'BANHEIRO' }),
        normalizeSymbol({ id: 'o1', type: 'outlet_mid', x: 60, y: 50, power: 600, customRoom: 'BANHEIRO' }),
        normalizeSymbol({ id: 'l2', type: 'light_ceiling', x: 300, y: 50, power: 100, customRoom: 'SALA DE ESTAR' }),
      ],
    };

    const schedule = computeScheduleAndBom(doc);
    expect(schedule.roomCompliance).toHaveLength(2);
    expect(schedule.roomCompliance[0]).toMatchObject({
      room: 'BANHEIRO',
      isCompliant: true,
      lightingOk: true,
      tugOk: true,
    });
    expect(schedule.roomCompliance[1]).toMatchObject({
      room: 'SALA DE ESTAR',
      isCompliant: false,
      lightingOk: false,
      tugOk: false,
      installedLightingVA: 100,
      requiredLightingVA: 160,
    });
  });

  it('adds vertical conduit drops/rises based on ceiling height, mounting heights, and technical margin (PF-21)', () => {
    const ceilingLight = normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0 });
    const lowOutlet = normalizeSymbol({ id: 'o1', type: 'outlet_low', x: PIXELS_PER_METER * 2, y: 0 });
    const wallSwitch = normalizeSymbol({ id: 'sw1', type: 'switch_simple', x: PIXELS_PER_METER * 2, y: PIXELS_PER_METER });

    expect(getSymbolMountingHeightMeters(ceilingLight, 2.8)).toBe(2.8);
    expect(getSymbolMountingHeightMeters(lowOutlet, 2.8)).toBe(0.3);
    expect(getSymbolMountingHeightMeters(wallSwitch, 2.8)).toBe(1.1);

    const ceilingRun = normalizeConduit({
      id: 'c_ceil',
      x1: 0,
      y1: 0,
      x2: PIXELS_PER_METER * 2,
      y2: 0,
      cx: PIXELS_PER_METER,
      cy: 0,
      style: 'ceiling',
      startSymbolId: 'l1',
      endSymbolId: 'o1',
      gauge: '2,5mm²',
      wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
    });

    // Ceiling light (0m drop) -> low outlet (2.8 - 0.3 = 2.5m drop)
    expect(computeConduitVerticalMeters(ceilingRun, [ceilingLight, lowOutlet], 2.8)).toBeCloseTo(2.5, 4);

    // Wall run between switch (1.1m) and low outlet (0.3m) -> |1.1 - 0.3| = 0.8m vertical delta
    const wallRun = normalizeConduit({
      id: 'c_wall',
      x1: PIXELS_PER_METER * 2,
      y1: 0,
      x2: PIXELS_PER_METER * 2,
      y2: PIXELS_PER_METER,
      cx: PIXELS_PER_METER * 2,
      cy: PIXELS_PER_METER * 0.5,
      style: 'wall',
      startSymbolId: 'o1',
      endSymbolId: 'sw1',
      gauge: '1,5mm²',
      wires: { phase: 1, neutral: 0, ground: 0, returnW: 1 },
    });
    expect(computeConduitVerticalMeters(wallRun, [lowOutlet, wallSwitch], 2.8)).toBeCloseTo(0.8, 4);

    const doc = {
      ...EMPTY_PROJECT_STATE,
      ceilingHeightMeters: 2.8,
      cableMarginPercent: 10,
      symbols: [ceilingLight, lowOutlet, wallSwitch],
      conduits: [ceilingRun, wallRun],
    };

    const schedule = computeScheduleAndBom(doc);
    // Horizontal: 2.0 + 1.0 = 3.0m; Vertical: 2.5 + 0.8 = 3.3m; Subtotal: 6.3m; +10% margin = 6.93m
    expect(schedule.conduitHorizontalMeters).toBeCloseTo(3.0, 3);
    expect(schedule.conduitVerticalMeters).toBeCloseTo(3.3, 3);
    expect(schedule.conduitMarginMeters).toBeCloseTo(0.63, 3);
    expect(schedule.conduitMeters).toBeCloseTo(6.93, 3);

    const cable25 = schedule.cables.find((c) => c.gauge === '2,5mm²');
    // ceilingRun effective = (2.0 + 2.5) * 1.1 = 4.95m; 3 conductors => 14.85m total
    expect(cable25?.phaseMeters).toBeCloseTo(4.95, 3);
    expect(cable25?.totalMeters).toBeCloseTo(14.85, 3);
  });

  it('computes conduit fill rate per NBR 5410, flags overfilled conduits, and groups breakdown by type/diameter (PF-22)', () => {
    const okConduit = normalizeConduit({
      id: 'c_ok',
      x1: 0,
      y1: 0,
      x2: PIXELS_PER_METER * 3,
      y2: 0,
      cx: PIXELS_PER_METER * 1.5,
      cy: 0,
      material: 'corrugated',
      diameterMm: 20,
      gauge: '2,5mm²',
      wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 }, // 3 wires of 2.5mm² -> ~17% <= 40%
    });

    const packedConduit = normalizeConduit({
      id: 'c_packed',
      x1: 0,
      y1: 60,
      x2: PIXELS_PER_METER * 2,
      y2: 60,
      cx: PIXELS_PER_METER,
      cy: 60,
      material: 'rigid',
      diameterMm: 20,
      gauge: '6,0mm²',
      wires: { phase: 3, neutral: 1, ground: 1, returnW: 0 }, // 5 wires of 6.0mm² in Ø20mm rigid -> >40%
    });

    const okFill = computeConduitFill(okConduit);
    expect(okFill.isOverfilled).toBe(false);
    expect(okFill.maxFillPercent).toBe(40);
    expect(okFill.fillPercent).toBeLessThan(25);

    const packedFill = computeConduitFill(packedConduit);
    expect(packedFill.isOverfilled).toBe(true);
    expect(packedFill.recommendedDiameterMm).toBe(25);

    const schedule = computeScheduleAndBom({
      ...EMPTY_PROJECT_STATE,
      cableMarginPercent: 0,
      conduits: [okConduit, packedConduit],
    });

    expect(schedule.overfilledConduitIds).toEqual(['c_packed']);
    expect(schedule.conduitBreakdown).toHaveLength(2);
    expect(formatConduitSpecLabel('corrugated', 20)).toBe('Eletroduto Corrugado Ø 20 mm (3/4")');
    expect(formatConduitSpecLabel('rigid', 25)).toBe('Eletroduto Rígido PVC Ø 25 mm (1")');
  });

  it('audits orphan switch/light commands, undersized conduit gauge, and unconnected points (PF-23)', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0, circuit: 'C1', power: 100, command: 'a' }),
        normalizeSymbol({ id: 'l_orphan', type: 'light_ceiling', x: 60, y: 0, circuit: 'C1', power: 100, command: 'z' }),
        normalizeSymbol({ id: 'sw_ok', type: 'switch_simple', x: 0, y: 120, circuit: 'C1', command: 'a' }),
        normalizeSymbol({ id: 'sw_orphan', type: 'switch_simple', x: 200, y: 200, circuit: 'C1', command: 'x' }),
        normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 120, y: 0, circuit: 'C2', power: 600 }),
      ],
      conduits: [
        normalizeConduit({
          id: 'c_ok',
          x1: 0,
          y1: 0,
          x2: 0,
          y2: 120,
          cx: 0,
          cy: 60,
          circuit: 'C1',
          gauge: '1,5mm²',
          startSymbolId: 'l1',
          endSymbolId: 'sw_ok',
          wires: { phase: 1, neutral: 0, ground: 0, returnW: 1 },
        }),
        normalizeConduit({
          id: 'c_undersized',
          x1: 0,
          y1: 0,
          x2: 120,
          y2: 0,
          cx: 60,
          cy: 0,
          circuit: 'C2', // C2 requires min 2,5mm²
          gauge: '1,5mm²',
          startSymbolId: 'l1',
          endSymbolId: 'o1',
          wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
        }),
      ],
    };

    const schedule = computeScheduleAndBom(doc);
    const kinds = schedule.auditIssues.map((i) => i.kind);
    expect(kinds).toContain('orphan-switch-command');
    expect(kinds).toContain('orphan-light-command');
    expect(kinds).toContain('conduit-gauge-undersized');
    expect(kinds).toContain('unconnected-point');

    const gaugeIssue = schedule.auditIssues.find((i) => i.kind === 'conduit-gauge-undersized');
    expect(gaugeIssue?.severity).toBe('error');
    expect(gaugeIssue?.targets).toEqual([{ id: 'c_undersized', kind: 'conduit' }]);

    const unconnectedIssue = schedule.auditIssues.find((i) => i.kind === 'unconnected-point');
    expect(unconnectedIssue?.targets).toEqual(
      expect.arrayContaining([
        { id: 'l_orphan', kind: 'symbol' },
        { id: 'sw_orphan', kind: 'symbol' },
      ])
    );
  });

  it('tracks circuit metadata (description, curve, poles, DR) and flags wet-area circuits without DR and shared TUE > 10A (PF-24)', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      defaultVoltage: 127 as const,
      circuitVoltages: { C4: 220 as const },
      circuitMeta: {
        C3: { description: 'Cozinha', curve: 'B' as const, poles: 1 as const, drProtected: false },
      },
      texts: [
        normalizeText({ id: 't_kit', x: 50, y: 50, label: 'COZINHA' }),
        normalizeText({ id: 't_bed', x: 300, y: 50, label: 'QUARTO' }),
      ],
      symbols: [
        // Shared >10A TUE (1500VA / 127V = 11.8A) in wet area without DR
        normalizeSymbol({ id: 'o1', type: 'outlet_tue', x: 50, y: 50, circuit: 'C3', power: 1500 }),
        normalizeSymbol({ id: 'o2', type: 'outlet_mid', x: 60, y: 50, circuit: 'C3', power: 600 }),
        // AC point on 220V defaults to Curve C and 2P
        normalizeSymbol({ id: 'ac1', type: 'ac_point', x: 300, y: 50, circuit: 'C4', power: 1500 }),
      ],
    };

    const schedule = computeScheduleAndBom(doc);
    expect(schedule.circuits.C3).toMatchObject({
      description: 'Cozinha',
      curve: 'B',
      poles: 1,
      drProtected: false,
      requiresDr: true,
      hasSharedHighPowerTue: true,
    });
    expect(schedule.circuits.C4).toMatchObject({
      curve: 'C',
      poles: 2,
      drProtected: false,
    });

    const kinds = schedule.auditIssues.map((i) => i.kind);
    expect(kinds).toContain('missing-dr-wet-area');
    expect(kinds).toContain('shared-tue-over-10a');

    // Enabling DR clears the missing-dr-wet-area issue
    const withDr = computeScheduleAndBom({
      ...doc,
      circuitMeta: { C3: { ...doc.circuitMeta.C3, drProtected: true } },
    });
    expect(withDr.auditIssues.map((i) => i.kind)).not.toContain('missing-dr-wet-area');
  });

  it('computes active watts, demand factor, main breaker/feeder, and R/S/T phase balancing (PF-25)', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      supplySystem: 'tri' as const,
      circuitVoltages: { C4: 220 as const, C5: 220 as const },
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0, circuit: 'C1', power: 1000 }), // FP 1.0 => 1000W
        normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 60, y: 0, circuit: 'C2', power: 1000 }), // FP 0.8 => 800W
        normalizeSymbol({ id: 'o2', type: 'outlet_low', x: 120, y: 0, circuit: 'C3', power: 1000 }), // FP 0.8 => 800W
        normalizeSymbol({ id: 'ac1', type: 'ac_point', x: 180, y: 0, circuit: 'C4', power: 2000 }), // FP 0.85 => 1700W
        normalizeSymbol({ id: 'sh1', type: 'outlet_tue', x: 240, y: 0, circuit: 'C5', power: 5500 }), // FP 1.0 => 5500W
      ],
    };

    const schedule = computeScheduleAndBom(doc);
    // Total VA = 10500; Total W = 1000 + 800 + 800 + 1700 + 5500 = 9800W
    expect(schedule.totalVA).toBe(10500);
    expect(schedule.totalWatts).toBe(9800);
    // Auto demand factor for 10500VA (<= 12000VA) = 0.58
    expect(schedule.mainSupply.demandFactor).toBe(0.58);
    expect(schedule.mainSupply.demandedVA).toBe(Math.round(10500 * 0.58));
    expect(schedule.mainSupply.mainBreakerPoles).toBe(3);
    expect(schedule.mainSupply.phases).toHaveLength(3);
    // Auto-balanced phases should sum to totalVA
    const phaseSum = schedule.mainSupply.phases.reduce((acc, p) => acc + p.va, 0);
    expect(phaseSum).toBe(10500);
    expect(schedule.mainSupply.imbalancePercent).toBeLessThan(35);

    // Switching to monophasic forces all circuits to phase R and 1P main breaker
    const mono = computeScheduleAndBom({ ...doc, supplySystem: 'mono' });
    expect(mono.mainSupply.mainBreakerPoles).toBe(1);
    expect(mono.mainSupply.phases).toHaveLength(1);
    expect(mono.mainSupply.phases[0]).toMatchObject({ phase: 'R', va: 10500 });
    expect(mono.mainSupply.mainBreakerAmps).toBeGreaterThanOrEqual(50);
  });

  it('computes voltage drop (ΔV% > 4%), grouping derating factor, and exact room polygon containment/perimeter (PF-26)', () => {
    // 1. Grouping factor per NBR 5410 Table 42
    expect(getGroupingCorrectionFactor(1)).toBe(1.0);
    expect(getGroupingCorrectionFactor(2)).toBe(0.8);
    expect(getGroupingCorrectionFactor(3)).toBe(0.7);
    expect(getGroupingCorrectionFactor(4)).toBe(0.65);

    // 2. Voltage drop formula: 25A @ 127V over 25m on 4.0mm² copper => (2 * 0.0217 * 25 * 25 / 4) / 127 = 5.34% > 4%
    const vd = computeVoltageDropPercent(25, 127, 25, 4.0);
    expect(vd).toBeGreaterThan(4.0);

    // 3. Narrow rectangular kitchen polygon (2m x 6m = 12m², real perimeter = 16m -> ceil(16/3.5) = 5 TUGs vs square approx 4 TUGs!)
    const kitchenPoly = [
      { x: 0, y: 0 },
      { x: PIXELS_PER_METER * 6, y: 0 },
      { x: PIXELS_PER_METER * 6, y: PIXELS_PER_METER * 2 },
      { x: 0, y: PIXELS_PER_METER * 2 },
    ];
    const bedroomPoly = [
      { x: 0, y: PIXELS_PER_METER * 2 },
      { x: PIXELS_PER_METER * 6, y: PIXELS_PER_METER * 2 },
      { x: PIXELS_PER_METER * 6, y: PIXELS_PER_METER * 5 },
      { x: 0, y: PIXELS_PER_METER * 5 },
    ];

    const doc = {
      ...EMPTY_PROJECT_STATE,
      defaultVoltage: 127 as const,
      texts: [
        normalizeText({
          id: 't_kit',
          x: PIXELS_PER_METER * 3,
          y: PIXELS_PER_METER * 1,
          label: 'COZINHA',
          area: '12,0 m²',
          polygon: kitchenPoly,
        }),
        normalizeText({
          id: 't_bed',
          x: PIXELS_PER_METER * 3,
          y: PIXELS_PER_METER * 3.5,
          label: 'QUARTO',
          area: '18,0 m²',
          polygon: bedroomPoly,
        }),
      ],
      symbols: [
        normalizeSymbol({ id: 'qdc1', type: 'qdc', x: 0, y: 0, circuit: 'QDC', power: 0 }),
        // Symbol at far right inside kitchen polygon (closer to bedroom label? no, clearly inside kitchenPoly!)
        normalizeSymbol({
          id: 'o_far',
          type: 'outlet_tue',
          x: PIXELS_PER_METER * 25,
          y: 0,
          circuit: 'C3',
          power: 2540, // 20A @ 127V
        }),
        // Symbol inside kitchen polygon near shared corner
        normalizeSymbol({
          id: 'o_kit',
          type: 'outlet_mid',
          x: PIXELS_PER_METER * 5.5,
          y: PIXELS_PER_METER * 0.5,
          circuit: 'C2',
          power: 600,
        }),
        normalizeSymbol({
          id: 'l_kit',
          type: 'light_ceiling',
          x: PIXELS_PER_METER * 3,
          y: PIXELS_PER_METER * 1,
          circuit: 'C1',
          power: 160,
        }),
      ],
      conduits: [
        // 25m conduit from QDC to far TUE carrying 3 grouped circuits (C1/C2/C3 -> fg = 0.70)
        normalizeConduit({
          id: 'c_long',
          x1: 0,
          y1: 0,
          x2: PIXELS_PER_METER * 25,
          y2: 0,
          cx: PIXELS_PER_METER * 12.5,
          cy: 0,
          circuit: 'C1/C2/C3',
          gauge: '2,5mm²',
          startSymbolId: 'qdc1',
          endSymbolId: 'o_far',
          wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
        }),
      ],
    };

    const schedule = computeScheduleAndBom(doc);

    // Grouping factor 0.70 for 3 circuits bumps C3 (20A / 0.70 = 28.6A -> needs 4,0mm² instead of 2,5mm²)
    expect(schedule.circuits.C3.maxGroupedCircuits).toBe(3);
    expect(schedule.circuits.C3.groupingFactor).toBe(0.7);
    expect(schedule.circuits.C3.suggestedGauge).toBe('4,0mm²');
    expect(schedule.circuits.C3.estimatedDistanceMeters).toBeGreaterThanOrEqual(25);
    expect(schedule.circuits.C3.voltageDropPercent).toBeGreaterThan(4.0);
    expect(schedule.circuits.C3.voltageDropExceedsLimit).toBe(true);
    expect(schedule.auditIssues.map((i) => i.kind)).toContain('voltage-drop-exceeded');

    // Kitchen polygon computes exact area (12m²) and exact perimeter (16m -> 5 TUGs required!)
    const kitCompliance = schedule.roomCompliance.find((r) => r.room === 'COZINHA');
    expect(kitCompliance?.hasExactPolygon).toBe(true);
    expect(kitCompliance?.areaM2).toBeCloseTo(12, 2);
    expect(kitCompliance?.perimeterMeters).toBeCloseTo(16, 2);
    expect(kitCompliance?.requiredTugCount).toBe(5);
  });

  it('includes load circuits even when power is 0 VA while excluding zero-power panels, switches, and telecom', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 'tue1', type: 'outlet_tue', x: 10, y: 10, circuit: 'C3', power: 0 }),
        normalizeSymbol({ id: 'tue2', type: 'outlet_tue', x: 30, y: 10, circuit: 'C3', power: 0 }),
        normalizeSymbol({ id: 'ac1', type: 'ac_point', x: 50, y: 10, circuit: 'C4', power: 0 }),
        // Non-load items with 0 VA should NOT appear as power circuits
        normalizeSymbol({ id: 'qdc1', type: 'qdc', x: 70, y: 10, circuit: 'Quadro geral', power: 0 }),
        normalizeSymbol({ id: 'sw1', type: 'switch_simple', x: 90, y: 10, circuit: 'C1', power: 0 }),
        normalizeSymbol({ id: 'net1', type: 'internet_point', x: 110, y: 10, circuit: 'LOG', power: 0 }),
      ],
    };

    const schedule = computeScheduleAndBom(doc);
    expect(Object.keys(schedule.circuits).sort()).toEqual(['C3', 'C4']);
    expect(schedule.circuits.C3).toMatchObject({ points: 2, va: 0 });
    expect(schedule.circuits.C4).toMatchObject({ points: 1, va: 0 });
  });

  it('suggests conduit wires and gauge automatically from connected switches, lights, and circuits (PF-33)', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      defaultVoltage: 127 as const,
      circuitVoltages: { C3: 220 as const },
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 100, y: 100, circuit: 'C1', power: 100, command: 'a' }),
        normalizeSymbol({ id: 'sw1', type: 'switch_double', x: 100, y: 200, circuit: 'C1', power: 0, command: 'a,b' }),
        normalizeSymbol({ id: 'tue1', type: 'outlet_tue', x: 300, y: 100, circuit: 'C3', power: 4400 }),
        normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 400, y: 100, circuit: 'C2', power: 600 }),
      ],
    };

    const swConduit = normalizeConduit({
      id: 'c_sw',
      x1: 100,
      y1: 100,
      x2: 100,
      y2: 200,
      cx: 100,
      cy: 150,
      circuit: 'C1',
      startSymbolId: 'l1',
      endSymbolId: 'sw1',
    });
    const swSug = suggestConduitWires(swConduit, doc);
    expect(swSug.wires).toEqual({ phase: 1, neutral: 0, ground: 0, returnW: 2 });
    expect(swSug.gauge).toBe('1,5mm²');

    const tueConduit = normalizeConduit({
      id: 'c_tue',
      x1: 0,
      y1: 100,
      x2: 300,
      y2: 100,
      cx: 150,
      cy: 100,
      circuit: 'C3',
      endSymbolId: 'tue1',
    });
    const tueSug = suggestConduitWires(tueConduit, doc);
    expect(tueSug.wires).toEqual({ phase: 2, neutral: 0, ground: 1, returnW: 0 });
    expect(tueSug.gauge).toBe('2,5mm²');

    const sharedConduit = normalizeConduit({
      id: 'c_shared',
      x1: 0,
      y1: 0,
      x2: 300,
      y2: 100,
      cx: 150,
      cy: 50,
      circuit: 'C2/C3',
    });
    const sharedSug = suggestConduitWires(sharedConduit, doc);
    expect(sharedSug.wires).toEqual({ phase: 3, neutral: 1, ground: 1, returnW: 0 });
  });
});
