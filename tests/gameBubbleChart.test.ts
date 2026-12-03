import assert from 'node:assert/strict';
import { aggregateGameBubbles, packGameBubbles } from '../src/utils/gameBubbleChartUtils.ts';
import type { GameData, LudopediaMatch } from '../src/types/index.ts';

function makeMatch(
  id: number,
  gameId: number,
  gameName: string,
  date: string,
  duration: number | null,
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
      thumb: `https://example.com/${gameId}.jpg`,
    },
    jogadores: [],
  };
}

export async function runGameBubbleChartTests(
  logger: (msg: string) => void
): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void) {
    try {
      fn();
      passed++;
      logger(`  ✔ [BUBBLE CHART PASS] ${name}`);
    } catch (err: any) {
      failed++;
      logger(`  ✖ [BUBBLE CHART FAIL] ${name}: ${err.message}`);
    }
  }

  logger('\n--- [BUBBLE CHART TESTS] Validação do Mosaico de Bolhas (Partidas & Tempo) ---');

  test('Agregação por filtros (Geral, Ano, Mês) e resolução de capa da coleção', () => {
    const games: GameData[] = [
      {
        id: 'g1',
        ludoId: '101',
        name: 'SETI',
        namePt: 'SETI: Em Busca de Vida Extraterrestre',
        status: 'Na Coleção',
        spend: 350,
        type: 'Base',
        value: 400,
        image: 'https://cdn.example.com/seti-hq.jpg',
      },
    ];

    const matches: LudopediaMatch[] = [
      makeMatch(1, 101, 'SETI', '2026-03-10', 140, 1),
      makeMatch(2, 101, 'SETI', '2026-03-22', 120, 2),
      makeMatch(3, 102, 'Heat', '2026-04-05', 60, 1),
      makeMatch(4, 103, 'Brass', '2025-11-15', 150, 1),
    ];

    const geral = aggregateGameBubbles({ matches, games, yearFilter: 'todos', monthFilter: 'todos' });
    assert.equal(geral.items.length, 3);
    assert.equal(geral.totalPlays, 5);
    assert.equal(geral.totalMinutes, 470);
    assert.equal(geral.items[0].name, 'SETI: Em Busca de Vida Extraterrestre');
    assert.equal(geral.items[0].coverImage, 'https://cdn.example.com/seti-hq.jpg');
    assert.equal(geral.items[0].playCount, 3);
    assert.equal(geral.items[0].totalMinutes, 260);

    const year2026 = aggregateGameBubbles({ matches, games, yearFilter: '2026', monthFilter: 'todos' });
    assert.equal(year2026.items.length, 2);
    assert.equal(year2026.totalPlays, 4);

    const march2026 = aggregateGameBubbles({ matches, games, yearFilter: '2026', monthFilter: '03' });
    assert.equal(march2026.items.length, 1);
    assert.equal(march2026.items[0].playCount, 3);

    const novAnyYear = aggregateGameBubbles({ matches, games, yearFilter: 'todos', monthFilter: '11' });
    assert.equal(novAnyYear.items.length, 1);
    assert.equal(novAnyYear.items[0].name, 'Brass');
  });

  test('Tamanho proporcional por quantidade de partidas vs tempo total jogado', () => {
    // Jogo A: 5 partidas rápidas (10 min cada = 50 min)
    // Jogo B: 1 partida longa (240 min)
    // Jogo C: 2 partidas sem duração registrada
    const matches: LudopediaMatch[] = [
      makeMatch(1, 201, 'Scout', '2026-02-01', 50, 5),
      makeMatch(2, 202, 'Twilight Imperium', '2026-02-02', 240, 1),
      makeMatch(3, 203, 'Coup', '2026-02-03', null, 2),
    ];

    const { items } = aggregateGameBubbles({ matches });

    const byPlays = packGameBubbles({ items, metric: 'plays', shape: 'cluster' });
    assert.equal(byPlays.bubbles.length, 3);
    assert.equal(byPlays.bubbles[0].name, 'Scout');
    assert.ok(byPlays.bubbles[0].r > byPlays.bubbles[1].r);
    assert.ok(byPlays.bubbles[1].r > byPlays.bubbles[2].r);

    const byHours = packGameBubbles({ items, metric: 'hours', shape: 'cluster' });
    assert.equal(byHours.bubbles.length, 2);
    assert.equal(byHours.excludedZeroDurationCount, 1);
    assert.equal(byHours.bubbles[0].name, 'Twilight Imperium');
    assert.ok(byHours.bubbles[0].r > byHours.bubbles[1].r);
  });

  test('Invariante geométrico: zero sobreposição entre círculos nos formatos Coração e Circular', () => {
    const matches: LudopediaMatch[] = [];
    for (let i = 1; i <= 32; i++) {
      matches.push(makeMatch(i, 1000 + i, `Jogo ${i}`, '2026-05-01', (33 - i) * 15, Math.max(1, Math.floor((34 - i) / 3))));
    }

    const { items } = aggregateGameBubbles({ matches });

    for (const shape of ['heart', 'cluster'] as const) {
      const layout = packGameBubbles({ items, metric: 'plays', shape });
      assert.equal(layout.bubbles.length, 32);
      assert.ok(layout.bounds.width > 0 && layout.bounds.height > 0);

      for (let i = 0; i < layout.bubbles.length; i++) {
        for (let j = i + 1; j < layout.bubbles.length; j++) {
          const a = layout.bubbles[i];
          const b = layout.bubbles[j];
          const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
          assert.ok(
            dist >= a.r + b.r - 0.1,
            `Sobreposição detectada em ${shape} entre ${a.name} e ${b.name}: dist=${dist.toFixed(2)} < ${(a.r + b.r).toFixed(2)}`
          );
        }
      }
    }
  });

  test('Casos extremos: lista vazia, jogo único e todas as partidas sem duração', () => {
    const emptyPack = packGameBubbles({ items: [], metric: 'plays' });
    assert.equal(emptyPack.bubbles.length, 0);

    const noDurMatches = [makeMatch(1, 301, 'Uno', '2026-01-10', 0, 3)];
    const agg = aggregateGameBubbles({ matches: noDurMatches });

    const singlePlays = packGameBubbles({ items: agg.items, metric: 'plays' });
    assert.equal(singlePlays.bubbles.length, 1);
    assert.equal(singlePlays.bubbles[0].cx, 0);
    assert.equal(singlePlays.bubbles[0].cy, 0);

    const noDurHours = packGameBubbles({ items: agg.items, metric: 'hours' });
    assert.equal(noDurHours.bubbles.length, 0);
    assert.equal(noDurHours.excludedZeroDurationCount, 1);
  });

  return { passed, failed };
}
