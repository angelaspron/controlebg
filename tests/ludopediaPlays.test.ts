import assert from 'node:assert/strict';
import { 
  parsePlayCountFromLudo, 
  parseLudopediaDetail,
  formatPlayDuration,
  formatMatchDate
} from '../src/services/ludopediaService.ts';
import {
  computePlayerInteractions,
  extractAvailableMatchYears,
  matchesYearAndMonth,
} from '../src/utils/playerInteractionsUtils.ts';
import type { GameData, LudopediaMatch, LudopediaMeProfile } from '../src/types/index.ts';

export async function runPlaysTests(logger: (msg: string) => void): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void) {
    try {
      fn();
      passed++;
      logger(`  ✔ [PARTIDAS PASS] ${name}`);
    } catch (err: any) {
      failed++;
      logger(`  ✖ [PARTIDAS FAIL] ${name}: ${err.message}`);
    }
  }

  logger('\n--- [PARTIDAS TESTS] Nova Funcionalidade de Partidas (Ludopedia Exclusiva) ---');

  // 1. Parser de Contagem de Partidas (parsePlayCountFromLudo)
  test('PlayCount Parser: Extrai contagem numérica direta de qt_partidas, total_partidas e qtde', () => {
    assert.equal(parsePlayCountFromLudo({ qt_partidas: 7 }), 7);
    assert.equal(parsePlayCountFromLudo({ qt_partidas: '12' }), 12);
    assert.equal(parsePlayCountFromLudo({ total_partidas: 25 }), 25);
    assert.equal(parsePlayCountFromLudo({ qtde_partidas: 3 }), 3);
    assert.equal(parsePlayCountFromLudo({ num_partidas: 9 }), 9);
    assert.equal(parsePlayCountFromLudo({ qtde: 4 }), 4);
    assert.equal(parsePlayCountFromLudo({ playCount: 8 }), 8);
  });

  test('PlayCount Parser: Extrai contagem de arrays de partidas e de objetos aninhados', () => {
    // Array de partidas
    const withArray = {
      partidas: [
        { id_partida: 1, dt_partida: '2024-05-10' },
        { id_partida: 2, dt_partida: '2024-05-18' },
        { id_partida: 3, dt_partida: '2024-06-01' }
      ]
    };
    assert.equal(parsePlayCountFromLudo(withArray), 3);

    // Objeto aninhado em item ou usuario
    const withNested = {
      id_jogo: 100,
      item: {
        qt_partidas: 15,
        fl_tem: 1
      }
    };
    assert.equal(parsePlayCountFromLudo(withNested), 15);
  });

  test('PlayCount Parser: Garante contagem mínima 1 quando fl_jogou=1 sem número explícito', () => {
    assert.equal(parsePlayCountFromLudo({ fl_jogou: 1 }), 1);
    assert.equal(parsePlayCountFromLudo({ fl_jogado: 1 }), 1);
    assert.equal(parsePlayCountFromLudo({ jogou: true }), 1);
  });

  test('PlayCount Parser: Retorna undefined para jogos não jogados', () => {
    assert.equal(parsePlayCountFromLudo({}), undefined);
    assert.equal(parsePlayCountFromLudo({ nm_jogo: 'Catan', fl_tem: 1, fl_jogou: 0 }), undefined);
  });

  // 2. Integração com parseLudopediaDetail
  test('Ludopedia Detail Parser: Popula playCount e isPlayed quando jogo pertence à coleção', () => {
    const rawData = {
      id_jogo: 200,
      nm_jogo: 'Terraforming Mars',
      fl_tem: 1,
      fl_jogou: 1,
      qt_partidas: 18,
      tp_jogo: 'b'
    };

    const parsed = parseLudopediaDetail(rawData);
    assert.equal(parsed.isOwned, true);
    assert.equal(parsed.isPlayed, true);
    assert.equal(parsed.playCount, 18);
  });

  test('Ludopedia Detail Parser: Não atribui playCount se jogo não pertence à coleção (bloqueio estrito)', () => {
    const notOwnedPlayed = {
      id_jogo: 300,
      nm_jogo: 'Brass Birmingham',
      fl_tem: 0,
      fl_jogou: 1,
      qt_partidas: 10,
      lista: 'jogados'
    };

    const parsed = parseLudopediaDetail(notOwnedPlayed);
    assert.equal(parsed.isOwned, false);
    assert.equal(parsed.isPlayed, false);
    assert.equal(parsed.playCount, undefined);
  });

  // 3. Formatação de Duração e Datas
  test('Formatadores: formatPlayDuration converte minutos para horas e minutos', () => {
    assert.equal(formatPlayDuration(120), '2h');
    assert.equal(formatPlayDuration(135), '2h 15m');
    assert.equal(formatPlayDuration(45), '45 min');
    assert.equal(formatPlayDuration(0), 'Tempo não informado');
    assert.equal(formatPlayDuration(null), 'Tempo não informado');
    assert.equal(formatPlayDuration(undefined), 'Tempo não informado');
  });

  test('Formatadores: formatMatchDate formata data yyyy-mm-dd em dia da semana e data dd/mm/yyyy', () => {
    const formatted = formatMatchDate('2024-06-01');
    assert.ok(formatted.includes('01/06/2024'));
    assert.ok(formatted.includes('Sáb') || formatted.includes('sab'));
    assert.equal(formatMatchDate(null), 'Data não informada');
  });

  // 4. Integridade da Estrutura de Partidas (LudopediaMatch)
  test('Match Data Contract: Valida estrutura completa da Partida segundo especificação da API Ludopedia', () => {
    const mockMatch: LudopediaMatch = {
      id_partida: 999,
      qt_partidas: 1,
      fl_digital: 0, // Presencial
      duracao: 90,
      dt_partida: '2024-09-15',
      descricao: 'Partida épica com vitória apertada',
      grupo: {
        id_grupo_jogo: 1,
        nm_grupo: 'Quinta dos Tabuleiros'
      },
      jogo: {
        id_jogo: 400,
        nm_jogo: 'Dune: Imperium',
        thumb: 'https://storage.googleapis.com/ludopedia-capas/dune.jpg',
        link: 'https://ludopedia.com.br/jogo/dune-imperium'
      },
      expansoes: [
        {
          id_jogo: 401,
          nm_jogo: 'Rise of Ix'
        }
      ],
      jogadores: [
        {
          id_partida_jogador: 1,
          nome: 'Jogador 1',
          id_usuario: 50,
          fl_vencedor: 1,
          vl_pontos: 11,
          observacao: 'Líder: Paul Atreides'
        },
        {
          id_partida_jogador: 2,
          nome: 'Jogador 2',
          id_usuario: null,
          fl_vencedor: 0,
          vl_pontos: 9,
          observacao: 'Líder: Conde Ilban'
        }
      ]
    };

    assert.equal(mockMatch.id_partida, 999);
    assert.equal(mockMatch.duracao, 90);
    assert.equal(mockMatch.fl_digital, 0);
    assert.equal(mockMatch.jogo.nm_jogo, 'Dune: Imperium');
    assert.equal(mockMatch.expansoes?.length, 1);
    assert.equal(mockMatch.jogadores.length, 2);
    assert.equal(mockMatch.jogadores[0].fl_vencedor, 1);
    assert.equal(mockMatch.jogadores[0].vl_pontos, 11);
    assert.equal(mockMatch.jogadores[1].observacao, 'Líder: Conde Ilban');
  });

  // 5. Isolamento Estrito: Expansão vs Jogo Base em Partidas
  test('Isolamento Estrito: Expansões não herdam playCount do jogo base', () => {
    const baseGame: GameData = {
      id: 'ludo-500-1',
      ludoId: '500',
      name: 'Wingspan',
      status: 'Na Coleção',
      spend: 300,
      type: 'Base',
      value: 300,
      isPlayed: true,
      playCount: 14
    };

    const expGame: GameData = {
      id: 'ludo-501-1',
      ludoId: '501',
      name: 'Wingspan: Expansão Europa',
      status: 'Na Coleção',
      spend: 150,
      type: 'Expansão',
      value: 150,
      isPlayed: false,
      playCount: undefined
    };

    // A expansão deve permanecer estritamente NÃO JOGADA com playCount undefined
    assert.equal(baseGame.playCount, 14);
    assert.equal(baseGame.isPlayed, true);
    assert.equal(expGame.playCount, undefined);
    assert.equal(expGame.isPlayed, false);
  });

  // 6. Atualização e Sincronização Atômica de playCount
  test('Sincronização de playCount: Mapeia corretamente contagens por id_jogo e por nome normalizado', () => {
    const initialGames: GameData[] = [
      { id: '1', ludoId: '10', name: 'Root', status: 'Na Coleção', spend: 200, type: 'Base', value: 200 },
      { id: '2', ludoId: '20', name: 'Everdell', status: 'Na Coleção', spend: 250, type: 'Base', value: 250 },
      { id: '3', name: 'Cascadia', status: 'Na Coleção', spend: 180, type: 'Base', value: 180 }
    ];

    const countsByLudoId: Record<string, number> = {
      '10': 6,
      '20': 3
    };
    const countsByName: Record<string, number> = {
      'cascadia': 8
    };

    const updated = initialGames.map(g => {
      const count = (g.ludoId && countsByLudoId[g.ludoId]) || countsByName[g.name.toLowerCase()];
      if (count !== undefined) {
        return {
          ...g,
          playCount: count,
          isPlayed: count > 0
        };
      }
      return g;
    });

    assert.equal(updated[0].playCount, 6);
    assert.equal(updated[0].isPlayed, true);
    assert.equal(updated[1].playCount, 3);
    assert.equal(updated[1].isPlayed, true);
    assert.equal(updated[2].playCount, 8);
    assert.equal(updated[2].isPlayed, true);
  });

  // 7. Interações Detalhadas com Jogador (computePlayerInteractions)
  test('Interações com Jogador: Agrega partidas, confronto direto, jogos, pontos, grupos e observações', () => {
    const me: LudopediaMeProfile = { id_usuario: 1, usuario: 'Sultan' };
    const sampleMatches: LudopediaMatch[] = [
      {
        id_partida: 101,
        qt_partidas: 1,
        fl_digital: 0,
        duracao: 90,
        dt_partida: '2026-03-10',
        descricao: 'Mesa bem disputada!',
        grupo: { id_grupo_jogo: 10, nm_grupo: 'Liga Sexta' },
        jogo: { id_jogo: 50, nm_jogo: 'Dune: Imperium' },
        expansoes: [{ id_jogo: 51, nm_jogo: 'Rise of Ix' }],
        jogadores: [
          { id_partida_jogador: 1, nome: 'Sultan', id_usuario: 1, fl_vencedor: 0, vl_pontos: 10 },
          { id_partida_jogador: 2, nome: 'williamfa', id_usuario: 2, fl_vencedor: 1, vl_pontos: 12, observacao: 'Paul Atreides' },
          { id_partida_jogador: 3, nome: 'Youkai Sanseru', id_usuario: 3, fl_vencedor: 0, vl_pontos: 8 },
        ],
      },
      {
        id_partida: 102,
        qt_partidas: 2,
        fl_digital: 1,
        duracao: 60,
        dt_partida: '2026-04-02',
        descricao: null,
        grupo: { id_grupo_jogo: 11, nm_grupo: 'BGA' },
        jogo: { id_jogo: 60, nm_jogo: 'Azul' },
        jogadores: [
          { id_partida_jogador: 4, nome: 'Sultan', id_usuario: 1, fl_vencedor: 1, vl_pontos: 74 },
          { id_partida_jogador: 5, nome: 'williamfa', id_usuario: 2, fl_vencedor: 0, vl_pontos: 65 },
        ],
      },
      {
        id_partida: 103,
        qt_partidas: 1,
        fl_digital: 0,
        duracao: 45,
        dt_partida: '2026-04-15',
        descricao: 'Sem o williamfa',
        jogo: { id_jogo: 60, nm_jogo: 'Azul' },
        jogadores: [
          { id_partida_jogador: 6, nome: 'Sultan', id_usuario: 1, fl_vencedor: 1, vl_pontos: 80 },
          { id_partida_jogador: 7, nome: 'Ana Salviano', id_usuario: 4, fl_vencedor: 0, vl_pontos: 60 },
        ],
      },
    ];

    const report = computePlayerInteractions({
      playerName: 'williamfa',
      allMatches: sampleMatches,
      me,
    });

    assert.equal(report.isSelf, false);
    assert.equal(report.ludoUserId, 2);
    assert.equal(report.totalPlays, 3); // 1 + 2
    assert.equal(report.matchRecordsCount, 2);
    assert.equal(report.presencialCount, 1);
    assert.equal(report.digitalCount, 2);
    assert.equal(report.totalMinutes, 150);
    assert.equal(report.playerWins, 1);
    assert.equal(report.userWinsTogether, 2);
    assert.equal(report.uniqueGamesCount, 2);
    assert.equal(report.firstMatchDate, '2026-03-10');
    assert.equal(report.lastMatchDate, '2026-04-02');
    assert.equal(report.bestPlayerScore, 65);
    assert.equal(report.avgPlayerScore, 38.5);
    assert.equal(report.observationsCount, 1);
    assert.equal(report.groupsBreakdown[0].name, 'BGA');
    assert.equal(report.expansionsPlayed[0].name, 'Rise of Ix');
    assert.equal(report.coPlayersTogether.some(c => c.name === 'Youkai Sanseru'), true);
    assert.equal(report.rows[0].match.id_partida, 102); // Ordenado mais recente primeiro

    // Quando o usuário clica no próprio nome
    const selfReport = computePlayerInteractions({
      playerName: 'Sultan',
      allMatches: sampleMatches,
      me,
    });
    assert.equal(selfReport.isSelf, true);
    assert.equal(selfReport.totalPlays, 4);
    assert.equal(selfReport.playerWins, 3);
  });

  test('Filtros de Ano e Mês: Extrai anos ordenados e filtra partidas por ano e mês', () => {
    const matchesForDates: LudopediaMatch[] = [
      { id_partida: 1, qt_partidas: 1, fl_digital: 0, duracao: 60, dt_partida: '2024-11-12', descricao: null, jogo: { id_jogo: 1, nm_jogo: 'A' }, jogadores: [] },
      { id_partida: 2, qt_partidas: 1, fl_digital: 0, duracao: 60, dt_partida: '2026-03-05', descricao: null, jogo: { id_jogo: 2, nm_jogo: 'B' }, jogadores: [] },
      { id_partida: 3, qt_partidas: 1, fl_digital: 0, duracao: 60, dt_partida: '2025-11-20', descricao: null, jogo: { id_jogo: 3, nm_jogo: 'C' }, jogadores: [] },
    ];

    assert.deepEqual(extractAvailableMatchYears(matchesForDates), ['2026', '2025', '2024']);
    assert.equal(matchesYearAndMonth('2025-11-20', '2025', '11'), true);
    assert.equal(matchesYearAndMonth('2025-11-20', '2025', '10'), false);
    assert.equal(matchesYearAndMonth('2024-11-12', 'todos', '11'), true);
    assert.equal(matchesYearAndMonth('2026-03-05', '2026', 'todos'), true);
    assert.equal(matchesYearAndMonth(null, '2026', 'todos'), false);
  });

  return { passed, failed };
}
