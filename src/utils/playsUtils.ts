import type { GameData, LudopediaMatch, LudopediaMeProfile } from '../types/index.ts';
import { matchesYearAndMonth } from './playerInteractionsUtils.ts';
import { evaluateMatchUserVictory, findCollectionGameForMatch } from './retrospectiveUtils.ts';
import { normalizeGameName } from './nameMatcher.ts';

export type SessionGroupingMode = 'none' | 'day' | 'week' | 'month';

export interface PlayXpProgression {
  totalPlays: number;
  totalMinutes: number;
  totalHours: number;
  uniqueGamesCount: number;
  playsXp: number;
  hoursXp: number;
  uniqueGamesXp: number;
  xpTotal: number;
  level: number;
  xpPerLevel: number;
  xpInCurrentLevel: number;
  xpToNextLevel: number;
  progressPct: number;
}

export interface PlaysTabFilters {
  searchTerm: string;
  selectedYear: string;
  selectedMonth: string;
  dateStart: string;
  dateEnd: string;
  selectedGameKey: string;
}

export interface PlaySessionGroup {
  key: string;
  label: string;
  sublabel: string;
  matches: LudopediaMatch[];
  totalPlays: number;
  totalMinutes: number;
  uniqueGamesCount: number;
}

export interface ScoreExtremeStat {
  value: number;
  playerName: string;
  gameName: string;
}

export interface PlaysTabStats {
  totalPlays: number;
  totalMinutes: number;
  uniqueGamesCount: number;
  uniqueDaysCount: number;
  matchesWithWinner: number;
  userWins: number;
  winRatePct: number | null;
  maxScore: ScoreExtremeStat | null;
  minScore: ScoreExtremeStat | null;
}

const WEEKDAY_NAMES_PT = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const XP_PER_PLAY = 100;
export const XP_PER_HOUR = 25;
export const XP_PER_UNIQUE_GAME = 40;
export const XP_PER_LEVEL = 500;

export function resolvePlayGameKey(jogo: LudopediaMatch['jogo'] | undefined): string {
  if (jogo?.id_jogo) return `id:${jogo.id_jogo}`;
  const norm = normalizeGameName(jogo?.nm_jogo || '');
  return norm ? `name:${norm}` : 'name:desconhecido';
}

/**
 * Calcula XP e Nível seguindo exatamente a regra da Ficha RPG da Retrospectiva Alpha:
 * +100 XP por partida, +25 XP por hora jogada, +40 XP por jogo diferente (500 XP por nível).
 */
export function computeRpgXpBreakdown(params: {
  totalPlays: number;
  totalHours: number;
  uniqueGamesCount: number;
  totalMinutes?: number;
}): PlayXpProgression {
  const { totalPlays, totalHours, uniqueGamesCount } = params;
  const totalMinutes =
    params.totalMinutes !== undefined ? params.totalMinutes : Math.round(totalHours * 60);

  const playsXp = totalPlays * XP_PER_PLAY;
  const uniqueGamesXp = uniqueGamesCount * XP_PER_UNIQUE_GAME;
  const xpTotal = Math.max(0, Math.round(playsXp + totalHours * XP_PER_HOUR + uniqueGamesXp));
  const hoursXp = Math.max(0, xpTotal - playsXp - uniqueGamesXp);
  const level = Math.max(1, Math.floor(xpTotal / XP_PER_LEVEL) + 1);
  const xpInCurrentLevel = xpTotal % XP_PER_LEVEL;
  const xpToNextLevel = XP_PER_LEVEL - xpInCurrentLevel;
  const progressPct = Math.min(100, Math.max(0, Math.round((xpInCurrentLevel / XP_PER_LEVEL) * 100)));

  return {
    totalPlays,
    totalMinutes,
    totalHours,
    uniqueGamesCount,
    playsXp,
    hoursXp,
    uniqueGamesXp,
    xpTotal,
    level,
    xpPerLevel: XP_PER_LEVEL,
    xpInCurrentLevel,
    xpToNextLevel,
    progressPct,
  };
}

/**
 * Calcula progressão global de XP e Nível a partir de todas as partidas da Ludopedia.
 */
export function computePlayXpProgressionFromMatches(matches: LudopediaMatch[]): PlayXpProgression {
  let totalPlays = 0;
  let totalMinutes = 0;
  const uniqueGames = new Set<string>();

  for (const m of matches) {
    const pCount = Math.max(1, Number(m.qt_partidas || 1));
    const dur = Math.max(0, Number(m.duracao || 0));
    totalPlays += pCount;
    totalMinutes += dur;
    uniqueGames.add(resolvePlayGameKey(m.jogo));
  }

  return computeRpgXpBreakdown({
    totalPlays,
    totalHours: totalMinutes / 60,
    totalMinutes,
    uniqueGamesCount: uniqueGames.size,
  });
}

/**
 * Extrai a lista de jogos únicos presentes nas partidas para o filtro "Filtrar jogo".
 */
export function extractAvailablePlayGames(
  matches: LudopediaMatch[],
  games: GameData[] = []
): { key: string; name: string }[] {
  const map = new Map<string, string>();
  for (const m of matches) {
    if (!m.jogo?.nm_jogo && !m.jogo?.id_jogo) continue;
    const key = resolvePlayGameKey(m.jogo);
    if (!map.has(key)) {
      const col = findCollectionGameForMatch(m.jogo, games);
      map.set(key, col?.namePt || col?.name || m.jogo?.nm_jogo || 'Jogo Desconhecido');
    }
  }
  return Array.from(map.entries())
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Filtra partidas para a aba Partidas e ordena da mais recente para a mais antiga.
 */
export function filterMatchesForTab(
  matches: LudopediaMatch[],
  games: GameData[],
  filters: PlaysTabFilters
): LudopediaMatch[] {
  const term = filters.searchTerm.trim().toLowerCase();

  const filtered = matches.filter(m => {
    // 1. Busca por jogo ou jogador
    if (term) {
      const col = findCollectionGameForMatch(m.jogo, games);
      const gameMatch =
        (m.jogo?.nm_jogo || '').toLowerCase().includes(term) ||
        (m.jogo?.nm_original || '').toLowerCase().includes(term) ||
        (col?.name || '').toLowerCase().includes(term) ||
        (col?.namePt || '').toLowerCase().includes(term);

      const expMatch =
        Array.isArray(m.expansoes) &&
        m.expansoes.some(exp => (exp.nm_jogo || '').toLowerCase().includes(term));

      const playerMatch =
        Array.isArray(m.jogadores) &&
        m.jogadores.some(j => (j.nome || '').toLowerCase().includes(term));

      const groupMatch = (m.grupo?.nm_grupo || '').toLowerCase().includes(term);
      const descMatch = (m.descricao || '').toLowerCase().includes(term);

      if (!gameMatch && !expMatch && !playerMatch && !groupMatch && !descMatch) {
        return false;
      }
    }

    // 2. Filtro por jogo específico
    if (filters.selectedGameKey !== 'todos') {
      if (resolvePlayGameKey(m.jogo) !== filters.selectedGameKey) {
        return false;
      }
    }

    // 3. Ano e Mês
    if (!matchesYearAndMonth(m.dt_partida, filters.selectedYear, filters.selectedMonth)) {
      return false;
    }

    // 4. Intervalo De / Até (YYYY-MM-DD)
    if (filters.dateStart) {
      if (!m.dt_partida || m.dt_partida < filters.dateStart) return false;
    }
    if (filters.dateEnd) {
      if (!m.dt_partida || m.dt_partida > filters.dateEnd) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => {
    const cmpDate = String(b.dt_partida || '').localeCompare(String(a.dt_partida || ''));
    if (cmpDate !== 0) return cmpDate;
    return Number(b.id_partida || 0) - Number(a.id_partida || 0);
  });
}

function parseIsoDateLocal(iso: string): Date | null {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatBrDate(dt: Date): string {
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function toIsoDate(dt: Date): string {
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Agrupa partidas em sessões por Dia, Semana ou Mês (mantendo ordem decrescente).
 */
export function groupMatchesBySession(
  matches: LudopediaMatch[],
  mode: SessionGroupingMode
): PlaySessionGroup[] {
  if (mode === 'none') {
    const uniqueGames = new Set(matches.map(m => resolvePlayGameKey(m.jogo)));
    return [
      {
        key: 'all',
        label: 'Todas as Partidas',
        sublabel: '',
        matches,
        totalPlays: matches.reduce((acc, m) => acc + Math.max(1, Number(m.qt_partidas || 1)), 0),
        totalMinutes: matches.reduce((acc, m) => acc + Math.max(0, Number(m.duracao || 0)), 0),
        uniqueGamesCount: uniqueGames.size,
      },
    ];
  }

  const groupMap = new Map<
    string,
    {
      key: string;
      sortKey: string;
      label: string;
      sublabel: string;
      matches: LudopediaMatch[];
      totalPlays: number;
      totalMinutes: number;
      gameKeys: Set<string>;
    }
  >();

  for (const m of matches) {
    const dt = parseIsoDateLocal(m.dt_partida);
    let key = 'sem-data';
    let sortKey = '0000-00-00';
    let label = 'Sem data informada';
    let sublabel = 'Partidas sem data';

    if (dt) {
      if (mode === 'day') {
        key = toIsoDate(dt);
        sortKey = key;
        label = formatBrDate(dt);
        sublabel = WEEKDAY_NAMES_PT[dt.getDay()] || '';
      } else if (mode === 'week') {
        // Segunda-feira como início da semana
        const dayOffset = (dt.getDay() + 6) % 7;
        const start = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - dayOffset);
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
        key = toIsoDate(start);
        sortKey = key;
        label = `Semana de ${formatBrDate(start)} a ${formatBrDate(end)}`;
        sublabel = `${MONTH_NAMES_PT[start.getMonth()]} ${start.getFullYear()}`;
      } else if (mode === 'month') {
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        key = `${dt.getFullYear()}-${mm}`;
        sortKey = key;
        label = `${MONTH_NAMES_PT[dt.getMonth()]} de ${dt.getFullYear()}`;
        sublabel = 'Sessão mensal';
      }
    }

    const existing = groupMap.get(key) || {
      key,
      sortKey,
      label,
      sublabel,
      matches: [],
      totalPlays: 0,
      totalMinutes: 0,
      gameKeys: new Set<string>(),
    };

    existing.matches.push(m);
    existing.totalPlays += Math.max(1, Number(m.qt_partidas || 1));
    existing.totalMinutes += Math.max(0, Number(m.duracao || 0));
    existing.gameKeys.add(resolvePlayGameKey(m.jogo));
    groupMap.set(key, existing);
  }

  return Array.from(groupMap.values())
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .map(g => ({
      key: g.key,
      label: g.label,
      sublabel: g.sublabel,
      matches: g.matches,
      totalPlays: g.totalPlays,
      totalMinutes: g.totalMinutes,
      uniqueGamesCount: g.gameKeys.size,
    }));
}

function parseNumericScore(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(',', '.');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Calcula estatísticas das partidas filtradas:
 * maior pontuação, menor pontuação, % de vitórias, tempo total e quantidade de partidas.
 */
export function computePlaysTabStats(params: {
  matches: LudopediaMatch[];
  games?: GameData[];
  me?: LudopediaMeProfile | null;
  fallbackUsername?: string;
}): PlaysTabStats {
  const { matches, games = [], me, fallbackUsername } = params;

  let totalPlays = 0;
  let totalMinutes = 0;
  const uniqueDays = new Set<string>();
  const uniqueGames = new Set<string>();

  let matchesWithWinner = 0;
  let userWins = 0;
  let maxScore: ScoreExtremeStat | null = null;
  let minScore: ScoreExtremeStat | null = null;

  for (const m of matches) {
    const pCount = Math.max(1, Number(m.qt_partidas || 1));
    totalPlays += pCount;
    totalMinutes += Math.max(0, Number(m.duracao || 0));
    if (m.dt_partida) uniqueDays.add(m.dt_partida);
    uniqueGames.add(resolvePlayGameKey(m.jogo));

    const victory = evaluateMatchUserVictory(m, me, fallbackUsername);
    if (victory.hasMarkedWinner) {
      matchesWithWinner += pCount;
      if (victory.userWon) userWins += pCount;
    }

    const col = findCollectionGameForMatch(m.jogo, games);
    const gameName = col?.namePt || col?.name || m.jogo?.nm_jogo || 'Jogo';
    const players = Array.isArray(m.jogadores) ? m.jogadores : [];
    for (const p of players) {
      const score = parseNumericScore(p.vl_pontos);
      if (score === null) continue;
      const playerName = (p.nome || 'Jogador').trim();
      if (!maxScore || score > maxScore.value) {
        maxScore = { value: score, playerName, gameName };
      }
      if (!minScore || score < minScore.value) {
        minScore = { value: score, playerName, gameName };
      }
    }
  }

  const winRatePct =
    matchesWithWinner > 0 ? Math.round((userWins / matchesWithWinner) * 100) : null;

  return {
    totalPlays,
    totalMinutes,
    uniqueGamesCount: uniqueGames.size,
    uniqueDaysCount: uniqueDays.size,
    matchesWithWinner,
    userWins,
    winRatePct,
    maxScore,
    minScore,
  };
}
