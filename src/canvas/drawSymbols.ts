import { PIXELS_PER_METER } from '../constants/editor';
import type { SwitchSectionType, SymbolItem } from '../types/project';
import { getDefaultSectionsForSwitch } from '../utils/normalize';

type OutletFillMode = 'empty' | 'half' | 'full';

export function drawOutletTriangleAt(
  ctx: CanvasRenderingContext2D,
  yOffset: number,
  fillMode: OutletFillMode,
  fg: string,
  bg: string,
  stemLen = 8
): void {
  ctx.save();
  ctx.translate(0, yOffset);
  if (stemLen > 0) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -stemLen);
    ctx.stroke();
  }

  const baseY = -stemLen;
  const tipY = baseY - 12;
  const halfW = 7;

  ctx.beginPath();
  ctx.moveTo(-halfW, baseY);
  ctx.lineTo(halfW, baseY);
  ctx.lineTo(0, tipY);
  ctx.closePath();
  ctx.fillStyle = fillMode === 'full' ? fg : bg;
  ctx.fill();

  if (fillMode === 'half') {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = fg;
    ctx.fillRect(0, tipY, halfW, baseY - tipY);
    ctx.restore();
  }

  ctx.strokeStyle = fg;
  ctx.stroke();
  ctx.restore();
}

export function drawSwitchBodyAt(
  ctx: CanvasRenderingContext2D,
  cy: number,
  r: number,
  sections: SwitchSectionType[],
  fg: string,
  bg: string
): void {
  const secs: SwitchSectionType[] = Array.isArray(sections) && sections.length > 0 ? sections : ['simple'];
  const n = secs.length;

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, cy, r, 0, Math.PI * 2);
  ctx.fill();

  secs.forEach((sec, idx) => {
    const startA = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    const endA = -Math.PI / 2 + ((idx + 1) * 2 * Math.PI) / n;

    if (sec === 'parallel') {
      ctx.save();
      ctx.beginPath();
      if (n > 1) ctx.moveTo(0, cy);
      ctx.arc(0, cy, r, startA, endA);
      ctx.closePath();
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.restore();
    } else if (sec === 'inter') {
      ctx.save();
      ctx.beginPath();
      if (n > 1) ctx.moveTo(0, cy);
      ctx.arc(0, cy, r, startA, endA);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = fg;
      ctx.fillRect(-r, cy - r, r, r * 2);
      ctx.restore();
    } else if (sec === 'bipolar') {
      const midA = (startA + endA) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(midA) * (r * 0.25), cy + Math.sin(midA) * (r * 0.25));
      ctx.lineTo(Math.cos(midA) * (r + 3), cy + Math.sin(midA) * (r + 3));
      ctx.stroke();
    }
  });

  if (n > 1) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      ctx.moveTo(0, cy);
      ctx.lineTo(Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawSymbolShape(
  ctx: CanvasRenderingContext2D,
  item: SymbolItem,
  scale: number,
  fg: string,
  bg: string
): void {
  ctx.strokeStyle = fg;
  ctx.fillStyle = fg;
  ctx.lineWidth = 1.6;

  switch (item.type) {
    case 'door': {
      const r = (Math.max(0.3, item.widthMeters || 0.8) * PIXELS_PER_METER) / scale;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    case 'window': {
      const halfW = ((item.widthMeters || 1.2) * PIXELS_PER_METER) / (2 * scale);
      ctx.fillStyle = bg;
      ctx.fillRect(-halfW, -4, halfW * 2, 8);
      ctx.strokeRect(-halfW, -4, halfW * 2, 8);
      ctx.beginPath();
      ctx.moveTo(-halfW, 0);
      ctx.lineTo(halfW, 0);
      ctx.stroke();
      break;
    }

    case 'light_ceiling':
    case 'light_recessed':
    case 'light_spot': {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7.8, -7.8);
      ctx.lineTo(7.8, 7.8);
      ctx.moveTo(7.8, -7.8);
      ctx.lineTo(-7.8, 7.8);
      ctx.stroke();
      if (item.type === 'light_recessed') {
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'light_wall': {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(18, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12.5, -5.5);
      ctx.lineTo(23.5, 5.5);
      ctx.moveTo(23.5, -5.5);
      ctx.lineTo(12.5, 5.5);
      ctx.stroke();
      break;
    }

    case 'light_tubular':
    case 'light_tubular_emb':
    case 'light_emergency': {
      ctx.fillStyle = bg;
      ctx.fillRect(-18, -6, 36, 12);
      ctx.strokeRect(-18, -6, 36, 12);
      if (item.type === 'light_emergency') {
        ctx.fillStyle = fg;
        ctx.fillRect(-18, -6, 18, 12);
      }
      break;
    }

    case 'switch_simple':
    case 'switch_bipolar':
    case 'switch_parallel':
    case 'switch_inter':
    case 'switch_double':
    case 'switch_triple': {
      const secs =
        Array.isArray(item.sections) && item.sections.length > 0
          ? item.sections
          : getDefaultSectionsForSwitch(item.type);
      drawSwitchBodyAt(ctx, -7, 7, secs, fg, bg);
      break;
    }

    case 'dimmer':
    case 'push_minuteria':
    case 'push_bell':
    case 'push_bell_floor':
    case 'sensor_presence': {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, -7, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (item.type === 'push_bell' || item.type === 'push_bell_floor') {
        ctx.beginPath();
        ctx.arc(0, -7, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'switch_outlet': {
      const secs: SwitchSectionType[] =
        Array.isArray(item.sections) && item.sections.length > 0 ? item.sections : ['simple'];
      drawSwitchBodyAt(ctx, 0, 7, secs, fg, bg);
      drawOutletTriangleAt(ctx, -7, 'empty', fg, bg, 4);
      break;
    }

    case 'outlet_low':
    case 'outlet_mid':
    case 'outlet_high':
    case 'outlet_double':
    case 'outlet_triple':
    case 'outlet_floor':
    case 'outlet_tue':
    case 'ac_point':
    case 'internet_point':
    case 'tv_point':
    case 'tel_ext':
    case 'tel_int': {
      const fillMode: OutletFillMode = ['outlet_high', 'outlet_tue', 'ac_point', 'tel_ext'].includes(item.type)
        ? 'full'
        : item.type === 'outlet_mid'
          ? 'half'
          : 'empty';

      if (item.type === 'outlet_double') {
        drawOutletTriangleAt(ctx, 0, fillMode, fg, bg, 8);
        drawOutletTriangleAt(ctx, -20, fillMode, fg, bg, 0);
      } else if (item.type === 'outlet_triple') {
        drawOutletTriangleAt(ctx, 0, fillMode, fg, bg, 8);
        drawOutletTriangleAt(ctx, -20, fillMode, fg, bg, 0);
        drawOutletTriangleAt(ctx, -32, fillMode, fg, bg, 0);
      } else {
        drawOutletTriangleAt(ctx, 0, fillMode, fg, bg, 8);
      }
      break;
    }

    case 'qdc':
    case 'qdc_aparente':
    case 'qglf_embutido':
    case 'qglf_aparente':
    case 'meter_kwh': {
      ctx.fillStyle = bg;
      ctx.fillRect(-14, -7, 28, 14);
      ctx.strokeRect(-14, -7, 28, 14);
      if (item.type === 'qdc' || item.type === 'qglf_embutido') {
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-14, -7);
        ctx.lineTo(14, 7);
        ctx.lineTo(-14, 7);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    default: {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
