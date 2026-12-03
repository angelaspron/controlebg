import assert from 'node:assert/strict';
import {
  computePlaysTabStats,
  computePlayXpProgressionFromMatches,
  extractAvailablePlayGames,
  filterMatchesForTab,
  groupMatchesBySession,
} from '../src/utils/playsUtils.ts';
import type { GameData, LudopediaMatch, LudopediaMeProfile } from '../src/types/index.ts';

function makeMatch(
  id: number,
  gameId: number,
  gameName: string,
  date: string,
  duration: number | null,
  players: { name: string; winner?: boolean; score?: number | null }[] = [],
  qtPartidas = 1
): LudopediaMatch {
  return {
    id_partida: id,
    qt_partidas: qtPartidas,
    fl_digital: 0,
    duracao: duration,
    dt_partida: date,
    descricao: null,
    jogo: {
      id_jogo: gameId,
      nm_jogo: gameName,
    },
    jogadores: players.map((p, idx) => ({
      id_partida_jogador: id * 100 + idx,
      nome: p.name,
      fl_vencedor: p.winner ? 1 : 0,
      vl_pontos: p.score ?? null,
    })),
  };
}

export async function runPlaysTabTests(
  logger: (msg: string) => void
): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void) {
    try {
      fn();
      passed++;
      logger(`  ✔ [PARTIDAS TAB PASS] ${name}`);
    } catch (err: any) {
      failed++;
      logger(`  ✖ [PARTIDAS TAB FAIL] ${name}: ${err.message}`);
    }
  }

  logger('\n--- [PARTIDAS TAB TESTS] Validação de XP/Nível RPG, Filtros e Sessões ---');

  test('Regra de XP e Nível: +100/partida, +25/hora, +40/jogo diferente (500 XP por nível)', () => {
    const matches: LudopediaMatch[] = [
      makeMatch(1, 10, 'Brass', '2026-01-10', 120, [{ name: 'Sultan', winner: true, score: 145 }]),
      makeMatch(2, 20, 'Heat', '2026-02-15', 60, [{ name: 'Sultan', winner: false, score: 2 }], 2),
      makeMatch(3, 30, 'SETI', '2025-12-01', 150, [{ name: 'Ana', winner: true, score: 210 }]),
    ];

    const prog = computePlayXpProgressionFromMatches(matches);

    assert.equal(prog.totalPlays, 4);
    assert.equal(prog.uniqueGamesCount, 3);
    // 4*100 + (330/60)*25 + 3*40 = 400 + 137.5 + 120 = 657.5 -> 658
    assert.equal(prog.xpTotal, 658);
    assert.equal(prog.level, 2);
    assert.equal(prog.xpInCurrentLevel, 158);
    assert.equal(prog.xpToNextLevel, 342);
    assert.equal(prog.playsXp + prog.hoursXp + prog.uniqueGamesXp, prog.xpTotal);
  });

  test('Estatísticas de jogatina: maior/menor pontuação, % vitórias, tempo total e quantidade', () => {
    const me: LudopediaMeProfile = { id_usuario: 99, usuario: 'Sultan' };
    const matches: LudopediaMatch[] = [
      makeMatch(1, 10, 'Brass', '2026-01-10', 120, [
        { name: 'Sultan', winner: true, score: 162 },
        { name: 'Ana', winner: false, score: 140 },
      ]),
      makeMatch(2, 20, 'Flip 7', '2026-02-15', 30, [
        { name: 'Sultan', winner: false, score: 14 },
        { name: 'Ana', winner: true, score: 42 },
      ]),
      makeMatch(3, 30, 'SETI', '2026-03-01', 150, [
        { name: 'Sultan', winner: false, score: null },
      ]),
    ];

    const stats = computePlaysTabStats({ matches, me });
    assert.equal(stats.totalPlays, 3);
    assert.equal(stats.totalMinutes, 300);
    assert.equal(stats.maxScore?.value, 162);
    assert.equal(stats.minScore?.value, 14);
    assert.equal(stats.matchesWithWinner, 2);
    assert.equal(stats.userWins, 1);
    assert.equal(stats.winRatePct, 50);
  });

  test('Filtros da aba Partidas: busca por jogo/jogador, ano, mês, De/Até e jogo específico', () => {
    const games: GameData[] = [
      {
        id: 'col-1',
        ludoId: '10',
        name: 'Brass: Birmingham',
        status: 'Na Coleção',
        spend: 400,
        type: 'Base',
        value: 450,
      },
    ];

    const matches: LudopediaMatch[] = [
      makeMatch(1, 10, 'Brass: Birmingham', '2026-03-05', 120, [{ name: 'Carlos', winner: true, score: 155 }]),
      makeMatch(2, 20, 'Heat', '2026-03-18', 50, [{ name: 'Mariana', winner: true, score: 1 }]),
      makeMatch(3, 30, 'Arcs', '2026-04-02', 90, [{ name: 'Carlos', winner: false, score: 20 }]),
      makeMatch(4, 10, 'Brass: Birmingham', '2025-11-20', 130, [{ name: 'Ana', winner: true, score: 140 }]),
    ];

    const byPlayer = filterMatchesForTab(matches, games, {
      searchTerm: 'Carlos',
      selectedYear: 'todos',
      selectedMonth: 'todos',
      dateStart: '',
      dateEnd: '',
      selectedGameKey: 'todos',
    });
    assert.equal(byPlayer.length, 2);
    assert.equal(byPlayer[0].id_partida, 3); // mais recente primeiro

    const byRange = filterMatchesForTab(matches, games, {
      searchTerm: '',
      selectedYear: '2026',
      selectedMonth: '03',
      dateStart: '2026-03-01',
      dateEnd: '2026-03-10',
      selectedGameKey: 'todos',
    });
    assert.equal(byRange.length, 1);
    assert.equal(byRange[0].id_partida, 1);

    const availableGames = extractAvailablePlayGames(matches, games);
    assert.equal(availableGames.length, 3);

    const byGame = filterMatchesForTab(matches, games, {
      searchTerm: '',
      selectedYear: 'todos',
      selectedMonth: 'todos',
      dateStart: '',
      dateEnd: '',
      selectedGameKey: 'id:10',
    });
    assert.equal(byGame.length, 2);
  });

  test('Agrupamento de Sessões por Dia, Semana e Mês', () => {
    const matches: LudopediaMatch[] = [
      makeMatch(1, 10, 'Jogo A', '2026-03-02', 60), // segunda-feira
      makeMatch(2, 20, 'Jogo B', '2026-03-02', 45), // mesmo dia
      makeMatch(3, 30, 'Jogo C', '2026-03-04', 90), // mesma semana
      makeMatch(4, 10, 'Jogo A', '2026-03-20', 80), // mesmo mês, outra semana
      makeMatch(5, 20, 'Jogo B', '2026-02-11', 50), // outro mês
    ];

    const byDay = groupMatchesBySession(matches, 'day');
    assert.equal(byDay.length, 4);
    assert.equal(byDay[2].totalPlays, 2);
    assert.equal(byDay[2].totalMinutes, 105);

    const byWeek = groupMatchesBySession(matches, 'week');
    assert.equal(byWeek.length, 3);

    const byMonth = groupMatchesBySession(matches, 'month');
    assert.equal(byMonth.length, 2);
    assert.equal(byMonth[0].label, 'Março de 2026');
    assert.equal(byMonth[0].totalPlays, 4);
  });

  return { passed, failed };
}
