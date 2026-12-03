import type { GameData, LudopediaMatch, LudopediaMeProfile, LudopediaWishlistItem } from '../types/index.ts';
import type { LudopediaShelfSnapshotItem, LudopediaUserRating } from '../services/ludopediaService.ts';
import { normalizeGameName } from './nameMatcher.ts';
import { isGameInCollection } from './sleeveUtils.ts';
import {
  computeRetrospectiveData,
  extractYearFromIsoDate,
  findCollectionGameForMatch,
  formatPtBrDayMonthLong,
  getGameMechanicsPt,
  isGameBaseType,
  isGameOwnedStatus,
  type PlayedGameStat,
  type RetrospectiveSummary,
} from './retrospectiveUtils.ts';

export const BETA_MONTH_UPPER = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
export const BETA_MONTH_FULL_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
export const BETA_WEEKDAY_SUNDAY_FIRST = [
  { dayIndex: 0, shortLabel: 'Dom', fullLabel: 'domingo' },
  { dayIndex: 1, shortLabel: 'Seg', fullLabel: 'segunda-feira' },
  { dayIndex: 2, shortLabel: 'Ter', fullLabel: 'terça-feira' },
  { dayIndex: 3, shortLabel: 'Qua', fullLabel: 'quarta-feira' },
  { dayIndex: 4, shortLabel: 'Qui', fullLabel: 'quinta-feira' },
  { dayIndex: 5, shortLabel: 'Sex', fullLabel: 'sexta-feira' },
  { dayIndex: 6, shortLabel: 'Sáb', fullLabel: 'sábado' },
];

export interface BetaCalendarDay {
  dateStr: string;
  dayNumber: number;
  playCount: number;
  totalMinutes: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  matches: LudopediaMatch[];
  tooltip: string;
}

export interface BetaCalendarMonth {
  monthIndex: number;
  shortLabel: string;
  fullName: string;
  playCount: number;
  cumulativePlays: number;
  firstWeekdayOffset: number; // 0 = Domingo .. 6 = Sábado
  days: BetaCalendarDay[];
  matches: LudopediaMatch[];
}

export interface BetaWeekdayBar {
  dayIndex: number;
  shortLabel: string;
  fullLabel: string;
  playCount: number;
  ratio: number;
  matches: LudopediaMatch[];
}

export interface BetaComebackFinding {
  gameName: string;
  returnDateStr: string;
  returnDateFormatted: string;
  prevDateFormatted: string;
  gapDays: number;
  thumb?: string;
  matches: LudopediaMatch[];
}

export interface BetaExpansionUsage {
  name: string;
  baseGameName: string;
  count: number;
  thumb?: string;
  matches: LudopediaMatch[];
}

export interface BetaCardScaleStats {
  totalCards: number;
  stackHeightMeters: number;
  lineLengthMeters: number;
  areaSquareMeters: number;
  physicalPlaysTotal: number;
  physicalPlaysWithCardData: number;
  topContributor: {
    name: string;
    cards: number;
    pct: number;
  } | null;
  missingCardGames: GameData[];
}

export interface BetaTimeStats {
  totalMinutes: number;
  totalHoursInt: number;
  remMinutes: number;
  clockTurns: number;
  continuousDays: number;
  continuousHours: number;
  continuousMins: number;
  twoHourNights: number;
  eightHourDays: number;
  matchesWithDurationCount: number;
  longestPlay: {
    gameName: string;
    durationMinutes: number;
    hoursInt: number;
    remMins: number;
    formattedDate: string;
    thumb?: string;
    match: LudopediaMatch;
  } | null;
  topByTime: PlayedGameStat[];
}

export interface BetaCompanionStat {
  key: string;
  name: string;
  thumb?: string;
  playCount: number;
  uniqueGamesCount: number;
  totalMinutes: number;
  matches: LudopediaMatch[];
}

export interface BetaRatedGameItem {
  id: string;
  ludoId?: string;
  name: string;
  rating: number;
  thumb?: string;
  collectionGame?: GameData;
}

export interface BetaShelfSpine {
  id: string;
  name: string;
  colorVariant: 'coral' | 'indigo' | 'forest' | 'mustard';
  heightPct: number;
  widthPx: number;
  game: GameData;
}

export interface RetrospectiveBetaSummary {
  base: RetrospectiveSummary;
  effectiveGames: GameData[];
  yearLabel: string;
  heroDigits: [string, string];
  heroCovers: string[];

  // #ritmo
  calendarMonths: BetaCalendarMonth[];
  calendarYear: number;
  multiGameDaysCount: number;
  topMultiGameDay: {
    dateStr: string;
    formattedDate: string;
    distinctGamesCount: number;
    gameNames: string[];
    totalPlays: number;
    matches: LudopediaMatch[];
  } | null;
  weekdayBars: BetaWeekdayBar[];

  // #jogos
  galleryGames: (PlayedGameStat & { highResCover?: string })[];
  comeback: BetaComebackFinding | null;
  playsWithExpansionCount: number;
  playsWithExpansionPct: number;
  expansionsUsed: BetaExpansionUsage[];
  debutsChronological: (PlayedGameStat & { formattedFirstDate: string; highResCover?: string })[];
  playedMechanics: { name: string; count: number; games: GameData[] }[];

  // #cartas
  cardScale: BetaCardScaleStats;

  // #tempo
  timeStats: BetaTimeStats;

  // #mesa
  soloCount: number;
  soloMatches: LudopediaMatch[];
  topCompanions: BetaCompanionStat[];
  mostVariedCompanionKey: string | null;

  // #estante
  ownedGamesCount: number;
  unplayedBaseCount: number;
  sleevedCount: number;
  avgRating: number | null;
  ratedCount: number;
  ownedBasePlayedCount: number;
  ownedBaseComparableCount: number;
  ownedBaseUsedLudoFilter: boolean;
  leftOutFavorite: {
    name: string;
    rating: number;
    hadPriorYearPlays: boolean;
    game?: GameData;
  } | null;
  topRatedGames: BetaRatedGameItem[];
  shelfMechanics: { name: string; count: number; games: GameData[] }[];
  shelfDesigners: { name: string; count: number; games: GameData[] }[];
  shelfSpines: BetaShelfSpine[];
}

function resolveMatchGameKey(jogo?: { id_jogo?: number; nm_jogo?: string }): string {
  if (!jogo) return 'unknown';
  if (jogo.id_jogo) return `id:${jogo.id_jogo}`;
  return `name:${normalizeGameName(jogo.nm_jogo || 'desconhecido')}`;
}

export function formatPtBrNumber(value: number, maxFractionDigits = 0): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  });
}

export function formatHoursMinutesPt(totalMinutes: number): { hoursInt: number; remMins: number; text: string } {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hoursInt = Math.floor(safe / 60);
  const remMins = safe % 60;
  if (hoursInt > 0 && remMins > 0) return { hoursInt, remMins, text: `${hoursInt} h ${remMins} min` };
  if (hoursInt > 0) return { hoursInt, remMins: 0, text: `${hoursInt} h` };
  return { hoursInt: 0, remMins, text: `${remMins} min` };
}

/**
 * Converte snapshot da Ludopedia em GameData apenas quando a coleção local estiver vazia.
 */
export function mapShelfSnapshotToGames(items: LudopediaShelfSnapshotItem[]): GameData[] {
  return items.map((it, idx) => ({
    id: `ludo-snap-${it.ludoId}-${idx}`,
    ludoId: it.ludoId,
    name: it.name,
    status: it.status,
    spend: it.spend,
    type: it.type,
    value: 0,
    yearPublished: it.yearPublished,
    thumbnail: it.thumbnail,
    ludoRating: it.ludoRating,
    isPlayed: it.isPlayed,
    playCount: it.playCount,
  }));
}

/**
 * Calcula todos os dados da Retrospectiva Beta a partir da API Ludopedia + coleção local.
 */
export function computeRetrospectiveBetaData(params: {
  year: number | 'all';
  games: GameData[];
  allMatches: LudopediaMatch[];
  me?: LudopediaMeProfile | null;
  fallbackUsername?: string;
  wishlistItems?: LudopediaWishlistItem[];
  ludoRatings?: LudopediaUserRating[];
  shelfSnapshot?: LudopediaShelfSnapshotItem[];
  referenceDate?: Date;
}): RetrospectiveBetaSummary {
  const {
    year,
    games,
    allMatches,
    me,
    fallbackUsername,
    wishlistItems = [],
    ludoRatings = [],
    shelfSnapshot = [],
    referenceDate = new Date(),
  } = params;

  const effectiveGames = games.length > 0 ? games : mapShelfSnapshotToGames(shelfSnapshot);

  // Enriquecer notas pessoais vindas de /colecao?lista=notas sem mutar o estado original
  const ratingByLudoId = new Map<string, LudopediaUserRating>();
  const ratingByName = new Map<string, LudopediaUserRating>();
  for (const r of ludoRatings) {
    if (r.ludoId) ratingByLudoId.set(r.ludoId, r);
    const norm = normalizeGameName(r.name);
    if (norm) ratingByName.set(norm, r);
  }

  const getPersonalRating = (g: GameData): number | undefined => {
    if (g.ludoRating && Number(g.ludoRating) > 0) return Number(g.ludoRating);
    if (g.ludoId && ratingByLudoId.has(String(g.ludoId))) {
      return ratingByLudoId.get(String(g.ludoId))!.rating;
    }
    const normName = normalizeGameName(g.namePt || g.name);
    if (normName && ratingByName.has(normName)) return ratingByName.get(normName)!.rating;
    const normMain = normalizeGameName(g.name);
    if (normMain && ratingByName.has(normMain)) return ratingByName.get(normMain)!.rating;
    return undefined;
  };

  const base = computeRetrospectiveData({
    year,
    games: effectiveGames,
    allMatches,
    me,
    fallbackUsername,
    wishlistItems,
    referenceDate,
  });

  const isAllYears = year === 'all';
  const yearLabel = isAllYears ? 'GERAL' : String(year);
  const heroDigits: [string, string] = isAllYears
    ? ['B', 'G']
    : [String(year).slice(-2, -1) || '2', String(year).slice(-1) || '6'];

  // Capas para o mosaico do Hero: priorizar jogos mais jogados do ano, depois novidades e coleção
  const heroCoverPool: string[] = [];
  const pushCover = (url?: string) => {
    if (url && url.trim() && !heroCoverPool.includes(url)) {
      heroCoverPool.push(url.trim());
    }
  };
  for (const pg of base.mostPlayedGames) {
    pushCover(pg.collectionGame?.image || pg.collectionGame?.thumbnail || pg.thumb);
  }
  for (const g of base.enteredGames) {
    pushCover(g.image || g.thumbnail);
  }
  for (const g of effectiveGames) {
    if (heroCoverPool.length >= 32) break;
    pushCover(g.image || g.thumbnail);
  }

  // ======================================================
  // 1. #ritmo: Calendário 12 meses (Dom..Sáb) + Dias múltiplos + Dia da semana
  // ======================================================
  const calendarYear = base.calendarYear;
  const dayDataMap = new Map<
    string,
    {
      playCount: number;
      totalMinutes: number;
      matches: LudopediaMatch[];
      gameNamesByKey: Map<string, string>;
    }
  >();

  for (const m of base.yearMatches) {
    if (!m.dt_partida) continue;
    const pCount = Math.max(1, Number(m.qt_partidas || 1));
    const dur = Math.max(0, Number(m.duracao || 0));
    const entry = dayDataMap.get(m.dt_partida) || {
      playCount: 0,
      totalMinutes: 0,
      matches: [],
      gameNamesByKey: new Map<string, string>(),
    };
    entry.playCount += pCount;
    entry.totalMinutes += dur;
    entry.matches.push(m);
    const gKey = resolveMatchGameKey(m.jogo);
    if (!entry.gameNamesByKey.has(gKey)) {
      entry.gameNamesByKey.set(gKey, m.jogo?.nm_jogo || 'Jogo');
    }
    dayDataMap.set(m.dt_partida, entry);
  }

  let maxCalendarDayPlays = 1;
  for (const [dateStr, info] of dayDataMap.entries()) {
    if (extractYearFromIsoDate(dateStr) === calendarYear) {
      if (info.playCount > maxCalendarDayPlays) maxCalendarDayPlays = info.playCount;
    }
  }

  let runningCumulative = 0;
  const calendarMonths: BetaCalendarMonth[] = [];

  for (let monthIdx = 0; monthIdx < 12; monthIdx++) {
    const daysInMonth = new Date(calendarYear, monthIdx + 1, 0).getDate();
    const firstWeekdayOffset = new Date(calendarYear, monthIdx, 1).getDay();
    const days: BetaCalendarDay[] = [];
    const monthMatches: LudopediaMatch[] = [];
    let monthPlayCount = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(monthIdx + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${calendarYear}-${mm}-${dd}`;
      const info = dayDataMap.get(dateStr);
      const count = info?.playCount || 0;
      const mins = info?.totalMinutes || 0;
      monthPlayCount += count;
      if (info?.matches?.length) {
        monthMatches.push(...info.matches);
      }

      let intensity: 0 | 1 | 2 | 3 | 4 = 0;
      if (count > 0) {
        if (maxCalendarDayPlays <= 1) {
          intensity = 4;
        } else {
          const ratio = count / maxCalendarDayPlays;
          if (count === 1 && ratio <= 0.25) intensity = 1;
          else if (ratio <= 0.45) intensity = 2;
          else if (ratio <= 0.75) intensity = 3;
          else intensity = 4;
        }
      }

      const dateText = `${d} de ${BETA_MONTH_FULL_PT[monthIdx]}`;
      const tooltip =
        count > 0
          ? `${dateText} · ${count} ${count === 1 ? 'partida' : 'partidas'}`
          : `${dateText} · sem partidas`;

      days.push({
        dateStr,
        dayNumber: d,
        playCount: count,
        totalMinutes: mins,
        intensity,
        matches: info?.matches || [],
        tooltip,
      });
    }

    // Se for modo 'all', contabiliza o mês selecionado pelas partidas de yearMatches caso o calendário seja apenas do último ano
    runningCumulative += monthPlayCount;
    calendarMonths.push({
      monthIndex: monthIdx,
      shortLabel: BETA_MONTH_UPPER[monthIdx],
      fullName: BETA_MONTH_FULL_PT[monthIdx],
      playCount: monthPlayCount,
      cumulativePlays: runningCumulative,
      firstWeekdayOffset,
      days,
      matches: monthMatches,
    });
  }

  // Dias com múltiplos títulos ("UMA MESA, VÁRIOS MUNDOS")
  let multiGameDaysCount = 0;
  let topMultiGameDay: RetrospectiveBetaSummary['topMultiGameDay'] = null;
  for (const [dateStr, info] of dayDataMap.entries()) {
    const distinctGamesCount = info.gameNamesByKey.size;
    if (distinctGamesCount >= 2) multiGameDaysCount++;
    if (
      !topMultiGameDay ||
      distinctGamesCount > topMultiGameDay.distinctGamesCount ||
      (distinctGamesCount === topMultiGameDay.distinctGamesCount && info.playCount > topMultiGameDay.totalPlays)
    ) {
      topMultiGameDay = {
        dateStr,
        formattedDate: formatPtBrDayMonthLong(dateStr),
        distinctGamesCount,
        gameNames: Array.from(info.gameNamesByKey.values()),
        totalPlays: info.playCount,
        matches: info.matches,
      };
    }
  }

  // Barras por dia da semana (Dom -> Sáb)
  const weekdayBuckets: { playCount: number; matches: LudopediaMatch[] }[] = Array.from({ length: 7 }, () => ({
    playCount: 0,
    matches: [],
  }));
  for (const m of base.yearMatches) {
    if (!m.dt_partida) continue;
    const parts = m.dt_partida.split('-').map(Number);
    if (parts.length !== 3) continue;
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    const idx = dt.getDay(); // 0=Dom..6=Sáb
    const pCount = Math.max(1, Number(m.qt_partidas || 1));
    weekdayBuckets[idx].playCount += pCount;
    weekdayBuckets[idx].matches.push(m);
  }
  const maxWeekdayCount = Math.max(1, ...weekdayBuckets.map(b => b.playCount));
  const weekdayBars: BetaWeekdayBar[] = BETA_WEEKDAY_SUNDAY_FIRST.map(meta => ({
    dayIndex: meta.dayIndex,
    shortLabel: meta.shortLabel,
    fullLabel: meta.fullLabel,
    playCount: weekdayBuckets[meta.dayIndex].playCount,
    ratio: weekdayBuckets[meta.dayIndex].playCount / maxWeekdayCount,
    matches: weekdayBuckets[meta.dayIndex].matches,
  }));

  // ======================================================
  // 2. #jogos: Galeria, Volta Mais Esperada, Expansões, Estreias, Mecânicas
  // ======================================================
  const galleryGames = base.mostPlayedGames.slice(0, 10).map(item => ({
    ...item,
    highResCover: item.collectionGame?.image || item.collectionGame?.thumbnail || item.thumb,
  }));

  // A volta mais esperada: maior intervalo em dias até uma partida do período selecionado
  let comeback: BetaComebackFinding | null = null;
  const sortedMatchesAsc = [...allMatches]
    .filter(m => Boolean(m.dt_partida && /^\d{4}-\d{2}-\d{2}$/.test(m.dt_partida)))
    .sort((a, b) => a.dt_partida.localeCompare(b.dt_partida));

  const lastDateByGame = new Map<string, { dateStr: string; ms: number }>();
  for (const m of sortedMatchesAsc) {
    const gKey = resolveMatchGameKey(m.jogo);
    const [yy, mm, dd] = m.dt_partida.split('-').map(Number);
    const currMs = Date.UTC(yy, mm - 1, dd);
    const prev = lastDateByGame.get(gKey);
    const mYear = yy;
    const inScope = isAllYears || mYear === year;

    if (prev && inScope) {
      const gapDays = Math.round((currMs - prev.ms) / 86400000);
      if (gapDays > 0 && (!comeback || gapDays > comeback.gapDays)) {
        comeback = {
          gameName: m.jogo?.nm_jogo || 'Jogo',
          returnDateStr: m.dt_partida,
          returnDateFormatted: formatPtBrDayMonthLong(m.dt_partida),
          prevDateFormatted: formatPtBrDayMonthLong(prev.dateStr),
          gapDays,
          thumb: m.jogo?.thumb,
          matches: [m],
        };
      }
    }
    lastDateByGame.set(gKey, { dateStr: m.dt_partida, ms: currMs });
  }

  // Expansões usadas (detalhadas com o jogo base)
  let playsWithExpansionCount = 0;
  const expansionUsageMap = new Map<string, BetaExpansionUsage>();

  for (const m of base.yearMatches) {
    const pCount = Math.max(1, Number(m.qt_partidas || 1));
    const exps = Array.isArray(m.expansoes) ? m.expansoes : [];
    if (exps.length > 0) {
      playsWithExpansionCount += pCount;
      const baseGameName = m.jogo?.nm_jogo || 'Jogo Base';
      for (const exp of exps) {
        const expName = (exp.nm_jogo || 'Expansão sem título cadastrado').trim();
        const key = `${exp.id_jogo || normalizeGameName(expName)}::${normalizeGameName(baseGameName)}`;
        const cur = expansionUsageMap.get(key);
        if (cur) {
          cur.count += pCount;
          cur.matches.push(m);
        } else {
          expansionUsageMap.set(key, {
            name: expName,
            baseGameName,
            count: pCount,
            thumb: exp.thumb,
            matches: [m],
          });
        }
      }
    }
  }

  const playsWithExpansionPct =
    base.totalPlays > 0 ? (playsWithExpansionCount / base.totalPlays) * 100 : 0;
  const expansionsUsed = Array.from(expansionUsageMap.values())
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 10);

  // Estreias em ordem cronológica (como na referência: 2 de janeiro, 9 de janeiro...)
  const debutsChronological = [...base.debuts]
    .sort((a, b) => String(a.firstPlayDate || '').localeCompare(String(b.firstPlayDate || '')) || b.playCount - a.playCount)
    .map(d => ({
      ...d,
      formattedFirstDate: d.firstPlayDate ? formatPtBrDayMonthLong(d.firstPlayDate) : '',
      highResCover: d.collectionGame?.image || d.collectionGame?.thumbnail || d.thumb,
    }));

  // Mecânicas em jogo (entre os jogos diferentes jogados no período)
  const playedMechMap = new Map<string, { name: string; gamesMap: Map<string, GameData> }>();
  for (const pg of base.uniqueGamesPlayedList) {
    const colGame =
      pg.collectionGame ||
      findCollectionGameForMatch(
        { id_jogo: pg.ludoId ? Number(pg.ludoId) : undefined, nm_jogo: pg.name },
        effectiveGames
      );
    if (!colGame) continue;
    for (const mech of getGameMechanicsPt(colGame)) {
      const mKey = mech.toLowerCase();
      const entry = playedMechMap.get(mKey) || { name: mech, gamesMap: new Map<string, GameData>() };
      entry.gamesMap.set(colGame.id, colGame);
      playedMechMap.set(mKey, entry);
    }
  }
  const playedMechanics = Array.from(playedMechMap.values())
    .map(entry => ({
      name: entry.name,
      count: entry.gamesMap.size,
      games: Array.from(entry.gamesMap.values()),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 6);

  // ======================================================
  // 3. #cartas: Cartas em escala (partidas físicas + cardSleeves)
  // ======================================================
  const physicalMatches = base.yearMatches.filter(m => m.fl_digital !== 1);
  let physicalPlaysTotal = 0;
  let physicalPlaysWithCardData = 0;
  let totalCards = 0;
  let totalLengthMm = 0;
  let totalAreaMm2 = 0;
  const cardContributorMap = new Map<string, { name: string; cards: number }>();
  const missingCardGamesMap = new Map<string, GameData>();

  const measureGameCards = (game?: GameData) => {
    if (!game) return { hasData: false, cards: 0, lengthMm: 0, areaMm2: 0 };
    if (game.noCards) return { hasData: true, cards: 0, lengthMm: 0, areaMm2: 0 };
    const sets = game.cardSleeves?.sets;
    if (!Array.isArray(sets) || sets.length === 0) {
      return { hasData: false, cards: 0, lengthMm: 0, areaMm2: 0 };
    }
    let cards = 0;
    let lengthMm = 0;
    let areaMm2 = 0;
    for (const s of sets) {
      const qty = Math.max(0, Number(s.quantity || 0));
      if (qty <= 0) continue;
      const w = s.width && s.width > 0 ? s.width : 63.5;
      const h = s.height && s.height > 0 ? s.height : 88;
      cards += qty;
      lengthMm += qty * Math.max(w, h);
      areaMm2 += qty * w * h;
    }
    return { hasData: true, cards, lengthMm, areaMm2 };
  };

  for (const m of physicalMatches) {
    const pCount = Math.max(1, Number(m.qt_partidas || 1));
    physicalPlaysTotal += pCount;

    const baseCol = findCollectionGameForMatch(m.jogo, effectiveGames);
    const baseMetrics = measureGameCards(baseCol);
    if (baseCol && !baseMetrics.hasData) {
      missingCardGamesMap.set(baseCol.id, baseCol);
    }

    let matchHasAnyCardData = baseMetrics.hasData;
    let matchCards = baseMetrics.cards;
    let matchLengthMm = baseMetrics.lengthMm;
    let matchAreaMm2 = baseMetrics.areaMm2;

    if (Array.isArray(m.expansoes)) {
      for (const exp of m.expansoes) {
        const expCol = findCollectionGameForMatch(exp, effectiveGames);
        const expMetrics = measureGameCards(expCol);
        if (expMetrics.hasData) {
          matchHasAnyCardData = true;
          matchCards += expMetrics.cards;
          matchLengthMm += expMetrics.lengthMm;
          matchAreaMm2 += expMetrics.areaMm2;
        }
      }
    }

    if (matchHasAnyCardData) {
      physicalPlaysWithCardData += pCount;
      const addedCards = matchCards * pCount;
      totalCards += addedCards;
      totalLengthMm += matchLengthMm * pCount;
      totalAreaMm2 += matchAreaMm2 * pCount;

      if (addedCards > 0) {
        const contribName = m.jogo?.nm_jogo || baseCol?.name || 'Jogo';
        const contribKey = resolveMatchGameKey(m.jogo);
        const cur = cardContributorMap.get(contribKey) || { name: contribName, cards: 0 };
        cur.cards += addedCards;
        cardContributorMap.set(contribKey, cur);
      }
    }
  }

  const sortedContributors = Array.from(cardContributorMap.values()).sort((a, b) => b.cards - a.cards);
  const topContribRaw = sortedContributors[0] || null;
  const topContributor =
    topContribRaw && totalCards > 0
      ? {
          name: topContribRaw.name,
          cards: topContribRaw.cards,
          pct: Math.round((topContribRaw.cards / totalCards) * 100),
        }
      : null;

  const cardScale: BetaCardScaleStats = {
    totalCards,
    stackHeightMeters: totalCards * 0.0003, // 0,30 mm por carta
    lineLengthMeters: totalLengthMm / 1000,
    areaSquareMeters: totalAreaMm2 / 1_000_000,
    physicalPlaysTotal,
    physicalPlaysWithCardData,
    topContributor,
    missingCardGames: Array.from(missingCardGamesMap.values()),
  };

  // ======================================================
  // 4. #tempo: Tempo à mesa
  // ======================================================
  const totalMinutes = Math.max(0, Math.round(base.totalMinutes));
  const totalHoursInt = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  const continuousDays = Math.floor(totalMinutes / 1440);
  const continuousHours = Math.floor((totalMinutes % 1440) / 60);
  const continuousMins = totalMinutes % 60;

  let longestPlay: BetaTimeStats['longestPlay'] = null;
  if (base.longestMatch && Number(base.longestMatch.duracao || 0) > 0) {
    const dur = Math.round(Number(base.longestMatch.duracao));
    longestPlay = {
      gameName: base.longestMatch.jogo?.nm_jogo || 'Jogo',
      durationMinutes: dur,
      hoursInt: Math.floor(dur / 60),
      remMins: dur % 60,
      formattedDate: base.longestMatch.dt_partida
        ? formatPtBrDayMonthLong(base.longestMatch.dt_partida)
        : 'Data não informada',
      thumb: base.longestMatch.jogo?.thumb,
      match: base.longestMatch,
    };
  }

  const timeStats: BetaTimeStats = {
    totalMinutes,
    totalHoursInt,
    remMinutes,
    clockTurns: totalMinutes / 1440,
    continuousDays,
    continuousHours,
    continuousMins,
    twoHourNights: totalMinutes / 120,
    eightHourDays: totalMinutes / 480,
    matchesWithDurationCount: base.yearMatches.filter(m => Number(m.duracao || 0) > 0).length,
    longestPlay,
    topByTime: base.mostPlayedByHours.filter(g => g.totalMinutes > 0).slice(0, 6),
  };

  // ======================================================
  // 5. #mesa: Companhias e Resultados (Solo, Digital, Vitorias, Top 6)
  // ======================================================
  let soloCount = 0;
  const soloMatches: LudopediaMatch[] = [];
  for (const m of base.yearMatches) {
    if (Array.isArray(m.jogadores) && m.jogadores.length === 1) {
      soloCount += Math.max(1, Number(m.qt_partidas || 1));
      soloMatches.push(m);
    }
  }

  const topCompanions: BetaCompanionStat[] = base.coPlayers.slice(0, 6).map(cp => {
    const distinctKeys = new Set<string>();
    for (const m of cp.matches) {
      distinctKeys.add(resolveMatchGameKey(m.jogo));
    }
    return {
      key: cp.key,
      name: cp.name,
      thumb: cp.thumb,
      playCount: cp.playCount,
      uniqueGamesCount: distinctKeys.size,
      totalMinutes: cp.totalMinutes,
      matches: cp.matches,
    };
  });

  let mostVariedCompanionKey: string | null = null;
  let maxUniqueGamesWithCompanion = 0;
  for (const comp of topCompanions) {
    if (comp.uniqueGamesCount > maxUniqueGamesWithCompanion) {
      maxUniqueGamesWithCompanion = comp.uniqueGamesCount;
      mostVariedCompanionKey = comp.key;
    }
  }

  // ======================================================
  // 6. #estante: Movimentações, Notas, Favorito fora, Mecânicas & Designers
  // ======================================================
  const ownedGames = effectiveGames.filter(g => isGameOwnedStatus(g) && isGameInCollection(g));
  const ownedBaseGames = ownedGames.filter(isGameBaseType);
  const unplayedBaseCount = ownedBaseGames.filter(g => !g.isPlayed).length;
  const sleevedCount = ownedGames.filter(
    g => Boolean(g.isSleeved) || g.sleeveStatus === 'full' || g.sleeveStatus === 'partial'
  ).length;

  // Notas cadastradas (coleção + notas Ludopedia dedupadas)
  const ratedItemMap = new Map<string, BetaRatedGameItem>();
  for (const g of ownedGames) {
    const rating = getPersonalRating(g);
    if (rating && rating > 0) {
      const key = g.ludoId ? `id:${g.ludoId}` : `name:${normalizeGameName(g.namePt || g.name)}`;
      ratedItemMap.set(key, {
        id: g.id,
        ludoId: g.ludoId,
        name: g.namePt || g.name,
        rating,
        thumb: g.image || g.thumbnail,
        collectionGame: g,
      });
    }
  }
  // Incluir outras notas da Ludopedia (caso existam notas em jogos que saíram ou não têm vínculo local)
  for (const r of ludoRatings) {
    const key = r.ludoId ? `id:${r.ludoId}` : `name:${normalizeGameName(r.name)}`;
    if (!ratedItemMap.has(key)) {
      const byNameKey = `name:${normalizeGameName(r.name)}`;
      if (!ratedItemMap.has(byNameKey)) {
        ratedItemMap.set(key, {
          id: `ludo-rate-${r.ludoId}`,
          ludoId: r.ludoId,
          name: r.name,
          rating: r.rating,
          thumb: r.thumb,
        });
      }
    }
  }

  const allRatedItems = Array.from(ratedItemMap.values());
  const ratedCount = allRatedItems.length;
  const avgRating =
    ratedCount > 0 ? allRatedItems.reduce((sum, item) => sum + item.rating, 0) / ratedCount : null;

  // Para a grade visual de favoritos na estante, priorizar jogos na estante com maior nota
  const ownedRatedItems = ownedGames
    .map(g => ({
      id: g.id,
      ludoId: g.ludoId,
      name: g.namePt || g.name,
      rating: getPersonalRating(g) || 0,
      thumb: g.image || g.thumbnail,
      collectionGame: g,
    }))
    .filter(item => item.rating > 0)
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));

  const topRatedGames = (ownedRatedItems.length > 0 ? ownedRatedItems : allRatedItems)
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name))
    .slice(0, 8);

  // Da estante para a mesa
  const playedLudoIdsInYear = new Set<string>();
  const playedNamesInYear = new Set<string>();
  for (const m of base.yearMatches) {
    if (m.jogo?.id_jogo) playedLudoIdsInYear.add(String(m.jogo.id_jogo));
    if (m.jogo?.nm_jogo) playedNamesInYear.add(normalizeGameName(m.jogo.nm_jogo));
    if (m.jogo?.nm_original) playedNamesInYear.add(normalizeGameName(m.jogo.nm_original));
  }

  const ownedBaseWithLudo = ownedBaseGames.filter(g => Boolean(g.ludoId));
  const ownedBaseUsedLudoFilter = ownedBaseWithLudo.length > 0;
  const comparableOwnedBase = ownedBaseUsedLudoFilter ? ownedBaseWithLudo : ownedBaseGames;

  const isGamePlayedInSelectedYear = (g: GameData) => {
    if (g.ludoId && playedLudoIdsInYear.has(String(g.ludoId))) return true;
    if (playedNamesInYear.has(normalizeGameName(g.name))) return true;
    if (g.namePt && playedNamesInYear.has(normalizeGameName(g.namePt))) return true;
    return false;
  };

  const ownedBasePlayedCount = comparableOwnedBase.filter(isGamePlayedInSelectedYear).length;
  const ownedBaseComparableCount = comparableOwnedBase.length;

  // Um favorito ficou de fora (nota alta na estante sem partidas no ano selecionado)
  const playedOutsideSelectedYearKeys = new Set<string>();
  for (const m of allMatches) {
    const mYear = extractYearFromIsoDate(m.dt_partida);
    if (mYear && (isAllYears || mYear !== year)) {
      if (m.jogo?.id_jogo) playedOutsideSelectedYearKeys.add(`id:${m.jogo.id_jogo}`);
      if (m.jogo?.nm_jogo) playedOutsideSelectedYearKeys.add(`name:${normalizeGameName(m.jogo.nm_jogo)}`);
    }
  }

  const unplayedThisYearRated = ownedRatedItems.filter(item => {
    if (!item.collectionGame) return false;
    return !isGamePlayedInSelectedYear(item.collectionGame);
  });

  const priorYearFavorite = unplayedThisYearRated.find(item => {
    const hasIdPrior = item.ludoId && playedOutsideSelectedYearKeys.has(`id:${item.ludoId}`);
    const hasNamePrior = playedOutsideSelectedYearKeys.has(`name:${normalizeGameName(item.name)}`);
    return Boolean(hasIdPrior || hasNamePrior);
  });

  const fallbackFavorite = unplayedThisYearRated[0];
  const leftOutFavorite = priorYearFavorite
    ? {
        name: priorYearFavorite.name,
        rating: priorYearFavorite.rating,
        hadPriorYearPlays: true,
        game: priorYearFavorite.collectionGame,
      }
    : fallbackFavorite
      ? {
          name: fallbackFavorite.name,
          rating: fallbackFavorite.rating,
          hadPriorYearPlays: false,
          game: fallbackFavorite.collectionGame,
        }
      : null;

  // Mecânicas na estante & Designers na estante (Top 6)
  const shelfMechMap = new Map<string, { name: string; gamesMap: Map<string, GameData> }>();
  const shelfDesignerMap = new Map<string, { name: string; gamesMap: Map<string, GameData> }>();
  for (const g of ownedGames) {
    for (const mech of getGameMechanicsPt(g)) {
      const mKey = mech.toLowerCase();
      const entry = shelfMechMap.get(mKey) || { name: mech, gamesMap: new Map<string, GameData>() };
      entry.gamesMap.set(g.id, g);
      shelfMechMap.set(mKey, entry);
    }
    for (const des of g.designers || []) {
      const clean = des.trim();
      if (!clean) continue;
      const dKey = clean.toLowerCase();
      const entry = shelfDesignerMap.get(dKey) || { name: clean, gamesMap: new Map<string, GameData>() };
      entry.gamesMap.set(g.id, g);
      shelfDesignerMap.set(dKey, entry);
    }
  }

  const shelfMechanics = Array.from(shelfMechMap.values())
    .map(entry => ({
      name: entry.name,
      count: entry.gamesMap.size,
      games: Array.from(entry.gamesMap.values()),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 6);

  const shelfDesigners = Array.from(shelfDesignerMap.values())
    .map(entry => ({
      name: entry.name,
      count: entry.gamesMap.size,
      games: Array.from(entry.gamesMap.values()),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 6);

  // Lombadas da estante visual (16 caixas em 2 prateleiras de 8)
  const SPINE_COLORS: BetaShelfSpine['colorVariant'][] = ['coral', 'indigo', 'forest', 'mustard'];
  const spineSource = [...ownedGames]
    .sort((a, b) => (getPersonalRating(b) || 0) - (getPersonalRating(a) || 0) || a.name.localeCompare(b.name))
    .slice(0, 16);

  const shelfSpines: BetaShelfSpine[] = spineSource.map((g, idx) => {
    const hash = Array.from(g.name || '').reduce((acc, ch) => acc + ch.charCodeAt(0), idx * 17);
    const heightPct = 72 + (hash % 26); // 72%..97%
    const widthPx = 42 + (hash % 18); // 42px..59px
    return {
      id: g.id,
      name: g.namePt || g.name,
      colorVariant: SPINE_COLORS[idx % SPINE_COLORS.length],
      heightPct,
      widthPx,
      game: g,
    };
  });

  return {
    base,
    effectiveGames,
    yearLabel,
    heroDigits,
    heroCovers: heroCoverPool.slice(0, 32),

    calendarMonths,
    calendarYear,
    multiGameDaysCount,
    topMultiGameDay,
    weekdayBars,

    galleryGames,
    comeback,
    playsWithExpansionCount,
    playsWithExpansionPct,
    expansionsUsed,
    debutsChronological,
    playedMechanics,

    cardScale,
    timeStats,

    soloCount,
    soloMatches,
    topCompanions,
    mostVariedCompanionKey,

    ownedGamesCount: ownedGames.length,
    unplayedBaseCount,
    sleevedCount,
    avgRating,
    ratedCount,
    ownedBasePlayedCount,
    ownedBaseComparableCount,
    ownedBaseUsedLudoFilter,
    leftOutFavorite,
    topRatedGames,
    shelfMechanics,
    shelfDesigners,
    shelfSpines,
  };
}
