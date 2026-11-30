import type { LudopediaMatch, LudopediaMatchPlayer, LudopediaMeProfile } from '../types/index.ts';
import { evaluateMatchUserVictory, identifyUserPlayerInMatch } from './retrospectiveUtils.ts';

export const PLAY_MONTH_OPTIONS: { value: string; label: string }[] = [
  { value: '01', label: 'Janeiro' },
  { value: '02', label: 'Fevereiro' },
  { value: '03', label: 'Março' },
  { value: '04', label: 'Abril' },
  { value: '05', label: 'Maio' },
  { value: '06', label: 'Junho' },
  { value: '07', label: 'Julho' },
  { value: '08', label: 'Agosto' },
  { value: '09', label: 'Setembro' },
  { value: '10', label: 'Outubro' },
  { value: '11', label: 'Novembro' },
  { value: '12', label: 'Dezembro' },
];

export function extractAvailableMatchYears(matches: LudopediaMatch[]): string[] {
  const years = new Set<string>();
  for (const m of matches) {
    const match = String(m.dt_partida || '').trim().match(/^(\d{4})-/);
    if (match) years.add(match[1]);
  }
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

export function matchesYearAndMonth(
  dtPartida: string | null | undefined,
  selectedYear: string,
  selectedMonth: string
): boolean {
  if (selectedYear === 'todos' && selectedMonth === 'todos') return true;
  const clean = String(dtPartida || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-/);
  if (!match) return false;
  if (selectedYear !== 'todos' && match[1] !== selectedYear) return false;
  if (selectedMonth !== 'todos' && match[2] !== selectedMonth) return false;
  return true;
}

export interface PlayerGameInteraction {
  gameKey: string;
  gameId?: number;
  name: string;
  thumb?: string;
  link?: string;
  plays: number;
  minutes: number;
  playerWins: number;
  userWins: number;
  bestPlayerScore: number | null;
  lastPlayedAt?: string;
  expansions: string[];
}

export interface PlayerMatchInteractionRow {
  match: LudopediaMatch;
  playerEntry: LudopediaMatchPlayer;
  userEntry: LudopediaMatchPlayer | null;
  hasMarkedWinner: boolean;
  playerWon: boolean;
  userWon: boolean;
}

export interface PlayerInteractionsSummary {
  playerName: string;
  thumb?: string;
  ludoUserId?: number;
  isSelf: boolean;
  totalPlays: number;
  matchRecordsCount: number;
  totalMinutes: number;
  matchesWithDuration: number;
  avgMinutes: number;
  presencialCount: number;
  digitalCount: number;
  firstMatchDate?: string;
  lastMatchDate?: string;
  uniqueGamesCount: number;
  playerWins: number;
  playerWinRatePct: number;
  userWinsTogether: number;
  userWinRatePct: number;
  otherWinnersCount: number;
  matchesWithWinnerCount: number;
  playerScoresCount: number;
  avgPlayerScore: number | null;
  bestPlayerScore: number | null;
  observationsCount: number;
  gamesBreakdown: PlayerGameInteraction[];
  groupsBreakdown: { name: string; plays: number }[];
  coPlayersTogether: { name: string; thumb?: string; plays: number; wins: number }[];
  expansionsPlayed: { name: string; plays: number }[];
  rows: PlayerMatchInteractionRow[];
}

function normalizeName(name?: string | null): string {
  return String(name || '').trim().toLowerCase();
}

function isPlayerWinner(p: Pick<LudopediaMatchPlayer, 'fl_vencedor'>): boolean {
  return Number(p.fl_vencedor) === 1;
}

function findTargetPlayerInMatch(
  match: LudopediaMatch,
  targetName: string
): LudopediaMatchPlayer | null {
  const normTarget = normalizeName(targetName);
  if (!normTarget) return null;
  const players = Array.isArray(match.jogadores) ? match.jogadores : [];
  return players.find(p => normalizeName(p.nome) === normTarget) || null;
}

/**
 * Agrega todas as interações, estatísticas de confronto direto, jogos, grupos,
 * pontuações e histórico completo de partidas com um determinado jogador.
 */
export function computePlayerInteractions(params: {
  playerName: string;
  allMatches: LudopediaMatch[];
  me?: LudopediaMeProfile | null;
  fallbackUsername?: string;
}): PlayerInteractionsSummary {
  const { playerName, allMatches, me, fallbackUsername } = params;
  const cleanTargetName = playerName.trim();
  const normTarget = normalizeName(cleanTargetName);

  const isSelf =
    Boolean(me?.usuario && normalizeName(me.usuario) === normTarget) ||
    Boolean(fallbackUsername && normalizeName(fallbackUsername) === normTarget);

  let thumb: string | undefined;
  let ludoUserId: number | undefined;
  let totalPlays = 0;
  let totalMinutes = 0;
  let matchesWithDuration = 0;
  let presencialCount = 0;
  let digitalCount = 0;
  let firstMatchDate: string | undefined;
  let lastMatchDate: string | undefined;

  let playerWins = 0;
  let userWinsTogether = 0;
  let otherWinnersCount = 0;
  let matchesWithWinnerCount = 0;

  let playerScoreSum = 0;
  let playerScoresCount = 0;
  let bestPlayerScore: number | null = null;
  let observationsCount = 0;

  const gamesMap = new Map<string, PlayerGameInteraction>();
  const groupsMap = new Map<string, number>();
  const coPlayersMap = new Map<string, { name: string; thumb?: string; plays: number; wins: number }>();
  const expansionsMap = new Map<string, number>();
  const rows: PlayerMatchInteractionRow[] = [];

  const sortedMatches = [...allMatches].sort((a, b) =>
    String(b.dt_partida || '').localeCompare(String(a.dt_partida || ''))
  );

  for (const match of sortedMatches) {
    const playerEntry = findTargetPlayerInMatch(match, cleanTargetName);
    if (!playerEntry) continue;

    if (!thumb && playerEntry.thumb) thumb = playerEntry.thumb;
    if (!ludoUserId && playerEntry.id_usuario) ludoUserId = Number(playerEntry.id_usuario);

    const pCount = Math.max(1, Number(match.qt_partidas || 1));
    const dur = Math.max(0, Number(match.duracao || 0));

    totalPlays += pCount;
    if (dur > 0) {
      totalMinutes += dur;
      matchesWithDuration++;
    }

    if (match.fl_digital === 1) digitalCount += pCount;
    else presencialCount += pCount;

    if (match.dt_partida) {
      if (!firstMatchDate || match.dt_partida < firstMatchDate) firstMatchDate = match.dt_partida;
      if (!lastMatchDate || match.dt_partida > lastMatchDate) lastMatchDate = match.dt_partida;
    }

    const userEntry = identifyUserPlayerInMatch(match, me, fallbackUsername);
    const victoryEval = evaluateMatchUserVictory(match, me, fallbackUsername);
    const playerWon = isPlayerWinner(playerEntry);
    const userWon = !isSelf && victoryEval.userWon;

    if (victoryEval.hasMarkedWinner) {
      matchesWithWinnerCount += pCount;
      if (playerWon) playerWins += pCount;
      if (!isSelf && userWon) userWinsTogether += pCount;
      if (!playerWon && !userWon) {
        otherWinnersCount += pCount;
      }
    }

    if (playerEntry.vl_pontos !== null && playerEntry.vl_pontos !== undefined) {
      const pts = Number(playerEntry.vl_pontos);
      if (Number.isFinite(pts)) {
        playerScoreSum += pts;
        playerScoresCount++;
        if (bestPlayerScore === null || pts > bestPlayerScore) {
          bestPlayerScore = pts;
        }
      }
    }

    if (playerEntry.observacao?.trim() || match.descricao?.trim()) {
      observationsCount++;
    }

    // Jogo
    const gKey = match.jogo?.id_jogo
      ? `id:${match.jogo.id_jogo}`
      : `name:${normalizeName(match.jogo?.nm_jogo || 'desconhecido')}`;
    const existingGame = gamesMap.get(gKey) || {
      gameKey: gKey,
      gameId: match.jogo?.id_jogo,
      name: match.jogo?.nm_jogo || 'Jogo Desconhecido',
      thumb: match.jogo?.thumb,
      link: match.jogo?.link,
      plays: 0,
      minutes: 0,
      playerWins: 0,
      userWins: 0,
      bestPlayerScore: null,
      lastPlayedAt: undefined,
      expansions: [],
    };
    existingGame.plays += pCount;
    existingGame.minutes += dur;
    if (!existingGame.thumb && match.jogo?.thumb) existingGame.thumb = match.jogo.thumb;
    if (playerWon) existingGame.playerWins += pCount;
    if (userWon) existingGame.userWins += pCount;
    if (playerEntry.vl_pontos !== null && playerEntry.vl_pontos !== undefined) {
      const pts = Number(playerEntry.vl_pontos);
      if (Number.isFinite(pts) && (existingGame.bestPlayerScore === null || pts > existingGame.bestPlayerScore)) {
        existingGame.bestPlayerScore = pts;
      }
    }
    if (match.dt_partida && (!existingGame.lastPlayedAt || match.dt_partida > existingGame.lastPlayedAt)) {
      existingGame.lastPlayedAt = match.dt_partida;
    }
    if (Array.isArray(match.expansoes)) {
      for (const exp of match.expansoes) {
        const expName = exp.nm_jogo?.trim();
        if (expName) {
          if (!existingGame.expansions.includes(expName)) {
            existingGame.expansions.push(expName);
          }
          expansionsMap.set(expName, (expansionsMap.get(expName) || 0) + pCount);
        }
      }
    }
    gamesMap.set(gKey, existingGame);

    // Grupo / Local
    if (match.grupo?.nm_grupo) {
      const grp = match.grupo.nm_grupo.trim();
      if (grp) groupsMap.set(grp, (groupsMap.get(grp) || 0) + pCount);
    }

    // Outros participantes nas mesmas mesas
    const players = Array.isArray(match.jogadores) ? match.jogadores : [];
    const seenCo = new Set<string>();
    for (const other of players) {
      const otherName = other.nome?.trim();
      if (!otherName) continue;
      const otherNorm = normalizeName(otherName);
      if (otherNorm === normTarget) continue;
      if (seenCo.has(otherNorm)) continue;
      seenCo.add(otherNorm);

      const cur = coPlayersMap.get(otherNorm) || {
        name: otherName,
        thumb: other.thumb,
        plays: 0,
        wins: 0,
      };
      cur.plays += pCount;
      if (!cur.thumb && other.thumb) cur.thumb = other.thumb;
      if (isPlayerWinner(other)) cur.wins += pCount;
      coPlayersMap.set(otherNorm, cur);
    }

    rows.push({
      match,
      playerEntry,
      userEntry,
      hasMarkedWinner: victoryEval.hasMarkedWinner,
      playerWon,
      userWon,
    });
  }

  const gamesBreakdown = Array.from(gamesMap.values()).sort(
    (a, b) => b.plays - a.plays || b.minutes - a.minutes || a.name.localeCompare(b.name)
  );

  const groupsBreakdown = Array.from(groupsMap.entries())
    .map(([name, plays]) => ({ name, plays }))
    .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name));

  const coPlayersTogether = Array.from(coPlayersMap.values()).sort(
    (a, b) => b.plays - a.plays || b.wins - a.wins || a.name.localeCompare(b.name)
  );

  const expansionsPlayed = Array.from(expansionsMap.entries())
    .map(([name, plays]) => ({ name, plays }))
    .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name));

  return {
    playerName: rows[0]?.playerEntry.nome?.trim() || cleanTargetName,
    thumb,
    ludoUserId,
    isSelf,
    totalPlays,
    matchRecordsCount: rows.length,
    totalMinutes,
    matchesWithDuration,
    avgMinutes: matchesWithDuration > 0 ? Math.round(totalMinutes / matchesWithDuration) : 0,
    presencialCount,
    digitalCount,
    firstMatchDate,
    lastMatchDate,
    uniqueGamesCount: gamesBreakdown.length,
    playerWins,
    playerWinRatePct: totalPlays > 0 ? Math.round((playerWins / totalPlays) * 100) : 0,
    userWinsTogether,
    userWinRatePct: totalPlays > 0 ? Math.round((userWinsTogether / totalPlays) * 100) : 0,
    otherWinnersCount,
    matchesWithWinnerCount,
    playerScoresCount,
    avgPlayerScore: playerScoresCount > 0 ? Math.round((playerScoreSum / playerScoresCount) * 10) / 10 : null,
    bestPlayerScore,
    observationsCount,
    gamesBreakdown,
    groupsBreakdown,
    coPlayersTogether,
    expansionsPlayed,
    rows,
  };
}
