import type { GameData, LudopediaMatch } from '../types/index.ts';
import { matchesYearAndMonth } from './playerInteractionsUtils.ts';
import { findCollectionGameForMatch } from './retrospectiveUtils.ts';
import { normalizeGameName } from './nameMatcher.ts';

export type BubbleMetric = 'plays' | 'hours';
export type BubbleLayoutShape = 'heart' | 'cluster';

export interface GameBubbleItem {
  gameKey: string;
  ludoId?: string;
  name: string;
  coverImage?: string;
  thumb?: string;
  playCount: number;
  totalMinutes: number;
  matches: LudopediaMatch[];
  collectionGame?: GameData;
}

export interface PackedGameBubble extends GameBubbleItem {
  rank: number;
  value: number;
  cx: number;
  cy: number;
  r: number;
}

export interface PackedBubbleLayout {
  bubbles: PackedGameBubble[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
  totalPlays: number;
  totalMinutes: number;
  excludedZeroDurationCount: number;
}

function resolveBubbleGameKey(jogo: LudopediaMatch['jogo'] | undefined): string {
  if (jogo?.id_jogo) return `ludo:${jogo.id_jogo}`;
  const norm = normalizeGameName(jogo?.nm_jogo || '');
  return norm ? `name:${norm}` : 'name:desconhecido';
}

/**
 * Agrega partidas da Ludopedia por jogo, aplicando filtro opcional de ano e mês.
 */
export function aggregateGameBubbles(params: {
  matches: LudopediaMatch[];
  games?: GameData[];
  yearFilter?: string | number | 'all' | 'todos';
  monthFilter?: string | 'todos';
}): {
  items: GameBubbleItem[];
  totalPlays: number;
  totalMinutes: number;
} {
  const { matches, games = [], yearFilter = 'todos', monthFilter = 'todos' } = params;

  const normalizedYear =
    yearFilter === 'all' || yearFilter === 'todos' || yearFilter === undefined || yearFilter === null
      ? 'todos'
      : String(yearFilter);
  const normalizedMonth = monthFilter || 'todos';

  const map = new Map<string, GameBubbleItem>();
  let totalPlays = 0;
  let totalMinutes = 0;

  for (const m of matches) {
    if (!matchesYearAndMonth(m.dt_partida, normalizedYear, normalizedMonth)) {
      continue;
    }

    const pCount = Math.max(1, Number(m.qt_partidas || 1));
    const dur = Math.max(0, Number(m.duracao || 0));

    totalPlays += pCount;
    totalMinutes += dur;

    const gameKey = resolveBubbleGameKey(m.jogo);
    const existing = map.get(gameKey);

    if (existing) {
      existing.playCount += pCount;
      existing.totalMinutes += dur;
      existing.matches.push(m);
      if (!existing.thumb && m.jogo?.thumb) existing.thumb = m.jogo.thumb;
      if (!existing.coverImage && m.jogo?.thumb) existing.coverImage = m.jogo.thumb;
    } else {
      const collectionGame = findCollectionGameForMatch(m.jogo, games);
      const coverImage =
        collectionGame?.image ||
        collectionGame?.thumbnail ||
        m.jogo?.thumb ||
        undefined;

      map.set(gameKey, {
        gameKey,
        ludoId: m.jogo?.id_jogo ? String(m.jogo.id_jogo) : undefined,
        name: collectionGame?.namePt || collectionGame?.name || m.jogo?.nm_jogo || 'Jogo Desconhecido',
        coverImage,
        thumb: collectionGame?.thumbnail || m.jogo?.thumb,
        playCount: pCount,
        totalMinutes: dur,
        matches: [m],
        collectionGame,
      });
    }
  }

  const items = Array.from(map.values()).sort(
    (a, b) => b.playCount - a.playCount || b.totalMinutes - a.totalMinutes || a.name.localeCompare(b.name)
  );

  return { items, totalPlays, totalMinutes };
}

// Pré-calcula tabela de raios do contorno de coração (360 graus) centrada em (0, +2)
const HEART_RAY_BINS = 360;
const HEART_RADII_LUT: number[] = (() => {
  const lut = new Array<number>(HEART_RAY_BINS).fill(12);
  const samples = 1440;
  const raw: { angle: number; radius: number }[] = [];

  for (let s = 0; s < samples; s++) {
    const t = (s / samples) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    // y invertido para sistema SVG/tela (y positivo para baixo) e deslocado para centrar o miolo
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) - 2.0;
    let angle = Math.atan2(hy, hx);
    if (angle < 0) angle += Math.PI * 2;
    raw.push({ angle, radius: Math.hypot(hx, hy) });
  }

  raw.sort((a, b) => a.angle - b.angle);

  for (let b = 0; b < HEART_RAY_BINS; b++) {
    const targetAngle = (b / HEART_RAY_BINS) * Math.PI * 2;
    let bestDiff = Infinity;
    let bestR = 12;
    for (const pt of raw) {
      let diff = Math.abs(pt.angle - targetAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < bestDiff) {
        bestDiff = diff;
        bestR = pt.radius;
      }
    }
    lut[b] = Math.max(4, bestR);
  }

  return lut;
})();

function getHeartBoundaryRadius(cx: number, cy: number): number {
  let angle = Math.atan2(cy, cx);
  if (angle < 0) angle += Math.PI * 2;
  const idx = Math.floor((angle / (Math.PI * 2)) * HEART_RAY_BINS) % HEART_RAY_BINS;
  return HEART_RADII_LUT[idx] || 12;
}

function getRadiusRange(count: number): { minR: number; maxR: number; gap: number } {
  if (count <= 8) return { minR: 28, maxR: 64, gap: 4.5 };
  if (count <= 20) return { minR: 22, maxR: 58, gap: 4 };
  if (count <= 45) return { minR: 18, maxR: 54, gap: 3.5 };
  if (count <= 80) return { minR: 14, maxR: 48, gap: 3 };
  return { minR: 11, maxR: 44, gap: 2.5 };
}

function computeCircleRadius(
  val: number,
  minVal: number,
  maxVal: number,
  minR: number,
  maxR: number
): number {
  if (maxVal <= minVal) {
    return (minR + maxR) * 0.55;
  }
  const sqrtMin = Math.sqrt(Math.max(0, minVal));
  const sqrtMax = Math.sqrt(Math.max(0, maxVal));
  const sqrtVal = Math.sqrt(Math.max(0, val));
  const t = sqrtMax > sqrtMin ? (sqrtVal - sqrtMin) / (sqrtMax - sqrtMin) : 0.5;
  return minR + Math.pow(t, 0.92) * (maxR - minR);
}

/**
 * Empacota círculos de jogos sem sobreposição usando geometria tangente determinística.
 * Suporta formato 'heart' (coração, inspirado no mosaico de capas) e 'cluster' (circular).
 */
export function packGameBubbles(params: {
  items: GameBubbleItem[];
  metric: BubbleMetric;
  shape?: BubbleLayoutShape;
  maxItems?: number;
}): PackedBubbleLayout {
  const { items, metric, shape = 'heart', maxItems = 140 } = params;

  const totalPlays = items.reduce((acc, it) => acc + it.playCount, 0);
  const totalMinutes = items.reduce((acc, it) => acc + it.totalMinutes, 0);

  let excludedZeroDurationCount = 0;
  const eligible = items.filter(it => {
    if (metric === 'hours') {
      if (it.totalMinutes <= 0) {
        excludedZeroDurationCount++;
        return false;
      }
      return true;
    }
    return it.playCount > 0;
  });

  const sorted = [...eligible]
    .sort((a, b) => {
      const va = metric === 'hours' ? a.totalMinutes : a.playCount;
      const vb = metric === 'hours' ? b.totalMinutes : b.playCount;
      return vb - va || b.playCount - a.playCount || b.totalMinutes - a.totalMinutes || a.name.localeCompare(b.name);
    })
    .slice(0, maxItems);

  if (sorted.length === 0) {
    return {
      bubbles: [],
      bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100, width: 100, height: 100 },
      totalPlays,
      totalMinutes,
      excludedZeroDurationCount,
    };
  }

  const values = sorted.map(it => (metric === 'hours' ? it.totalMinutes : it.playCount));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const { minR, maxR, gap } = getRadiusRange(sorted.length);

  // Usar pontuação em formato de coração apenas quando há volume suficiente para formar a silhueta
  const useHeartScoring = shape === 'heart' && sorted.length >= 10;

  const scorePosition = (cx: number, cy: number): number => {
    const dist = Math.hypot(cx, cy);
    if (!useHeartScoring) return dist;
    const boundaryR = getHeartBoundaryRadius(cx, cy);
    return dist / boundaryR;
  };

  const placed: PackedGameBubble[] = [];

  const isValidPlacement = (cx: number, cy: number, r: number): boolean => {
    for (let k = 0; k < placed.length; k++) {
      const p = placed[k];
      const minDist = p.r + r + gap - 0.05;
      const dx = cx - p.cx;
      const dy = cy - p.cy;
      if (dx * dx + dy * dy < minDist * minDist) {
        return false;
      }
    }
    return true;
  };

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    const val = values[i];
    const r = computeCircleRadius(val, minVal, maxVal, minR, maxR);

    let bestX = 0;
    let bestY = 0;

    if (i === 0) {
      bestX = 0;
      bestY = 0;
    } else if (i === 1) {
      bestX = placed[0].r + r + gap;
      bestY = 0;
    } else {
      let bestScore = Infinity;

      // Testar pares de círculos já posicionados onde o novo círculo pode ser tangente a ambos
      for (let aIdx = 0; aIdx < placed.length; aIdx++) {
        const a = placed[aIdx];
        const d1 = a.r + r + gap;

        for (let bIdx = aIdx + 1; bIdx < placed.length; bIdx++) {
          const b = placed[bIdx];
          const d2 = b.r + r + gap;

          const dx = b.cx - a.cx;
          const dy = b.cy - a.cy;
          const distSq = dx * dx + dy * dy;
          const maxSpan = d1 + d2;
          if (distSq > maxSpan * maxSpan || distSq < 1e-6) continue;

          const dist = Math.sqrt(distSq);
          if (dist < Math.abs(d1 - d2)) continue;

          const proj = (d1 * d1 - d2 * d2 + distSq) / (2 * dist);
          const hSq = Math.max(0, d1 * d1 - proj * proj);
          const h = Math.sqrt(hSq);

          const ux = dx / dist;
          const uy = dy / dist;
          const px = a.cx + proj * ux;
          const py = a.cy + proj * uy;

          const c1x = px + h * uy;
          const c1y = py - h * ux;
          if (isValidPlacement(c1x, c1y, r)) {
            const sc = scorePosition(c1x, c1y);
            if (sc < bestScore) {
              bestScore = sc;
              bestX = c1x;
              bestY = c1y;
            }
          }

          const c2x = px - h * uy;
          const c2y = py + h * ux;
          if (isValidPlacement(c2x, c2y, r)) {
            const sc = scorePosition(c2x, c2y);
            if (sc < bestScore) {
              bestScore = sc;
              bestX = c2x;
              bestY = c2y;
            }
          }
        }
      }

      // Contingência angular caso nenhum par tangente tenha produzido candidato livre
      if (!Number.isFinite(bestScore)) {
        const angleSteps = 24;
        for (let aIdx = 0; aIdx < placed.length; aIdx++) {
          const a = placed[aIdx];
          const d = a.r + r + gap;
          for (let s = 0; s < angleSteps; s++) {
            const ang = (s / angleSteps) * Math.PI * 2;
            const cx = a.cx + Math.cos(ang) * d;
            const cy = a.cy + Math.sin(ang) * d;
            if (isValidPlacement(cx, cy, r)) {
              const sc = scorePosition(cx, cy);
              if (sc < bestScore) {
                bestScore = sc;
                bestX = cx;
                bestY = cy;
              }
            }
          }
        }
      }
    }

    placed.push({
      ...item,
      rank: i + 1,
      value: val,
      cx: bestX,
      cy: bestY,
      r,
    });
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const b of placed) {
    if (b.cx - b.r < minX) minX = b.cx - b.r;
    if (b.cy - b.r < minY) minY = b.cy - b.r;
    if (b.cx + b.r > maxX) maxX = b.cx + b.r;
    if (b.cy + b.r > maxY) maxY = b.cy + b.r;
  }

  const pad = Math.max(12, maxR * 0.25);
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;

  return {
    bubbles: placed,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    },
    totalPlays,
    totalMinutes,
    excludedZeroDurationCount,
  };
}
