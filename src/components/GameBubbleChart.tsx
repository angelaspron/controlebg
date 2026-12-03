import { useMemo, useState } from 'react';
import { Clock, Dices, Heart, CircleDot, Sparkles } from 'lucide-react';
import type { GameData, LudopediaMatch } from '../types';
import { formatPlayDuration } from '../services/ludopediaService';
import { PLAY_MONTH_OPTIONS } from '../utils/playerInteractionsUtils';
import {
  aggregateGameBubbles,
  packGameBubbles,
  type BubbleLayoutShape,
  type BubbleMetric,
  type PackedGameBubble,
} from '../utils/gameBubbleChartUtils';
import '../components.css';

export interface GameBubbleChartProps {
  matches: LudopediaMatch[];
  games?: GameData[];
  title?: string;
  subtitle?: string;
  /** Quando true, exibe seletores de Ano/Geral e Mês diretamente no card */
  showPeriodFilters?: boolean;
  yearFilter?: string;
  availableYears?: string[];
  onYearFilterChange?: (year: string) => void;
  monthFilter?: string;
  onMonthFilterChange?: (month: string) => void;
  /** Rótulo de filtro ativo quando os filtros ficam no componente pai */
  activeScopeLabel?: string;
  /** Callback ao clicar em um círculo de jogo */
  onSelectBubble?: (bubble: PackedGameBubble) => void;
  className?: string;
}

export function GameBubbleChart({
  matches,
  games = [],
  title = 'Mosaico de Jogos Jogados',
  subtitle,
  showPeriodFilters = false,
  yearFilter = 'todos',
  availableYears = [],
  onYearFilterChange,
  monthFilter = 'todos',
  onMonthFilterChange,
  activeScopeLabel,
  onSelectBubble,
  className = '',
}: GameBubbleChartProps) {
  const [metric, setMetric] = useState<BubbleMetric>('plays');
  const [shape, setShape] = useState<BubbleLayoutShape>('heart');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const aggregated = useMemo(
    () =>
      aggregateGameBubbles({
        matches,
        games,
        yearFilter,
        monthFilter,
      }),
    [matches, games, yearFilter, monthFilter]
  );

  const layout = useMemo(
    () =>
      packGameBubbles({
        items: aggregated.items,
        metric,
        shape,
      }),
    [aggregated.items, metric, shape]
  );

  const hoveredBubble = useMemo(
    () => layout.bubbles.find(b => b.gameKey === hoveredKey) || null,
    [layout.bubbles, hoveredKey]
  );

  const computedScopeLabel = useMemo(() => {
    if (activeScopeLabel) return activeScopeLabel;
    const monthObj = PLAY_MONTH_OPTIONS.find(m => m.value === monthFilter);
    if (yearFilter === 'todos' && monthFilter === 'todos') return 'Geral';
    if (yearFilter === 'todos' && monthObj) return `${monthObj.label} (Geral)`;
    if (monthObj) return `${monthObj.label} / ${yearFilter}`;
    return yearFilter;
  }, [activeScopeLabel, yearFilter, monthFilter]);

  const resolvedSubtitle =
    subtitle ||
    (metric === 'plays'
      ? 'Tamanho proporcional à quantidade de partidas registradas no filtro.'
      : 'Tamanho proporcional ao tempo total jogado registrado no filtro.');

  const { minX, minY, width, height } = layout.bounds;
  const maxStageWidth = Math.min(720, Math.max(360, Math.round(width * 1.15)));

  const handleImageError = (gameKey: string) => {
    setFailedImages(prev => (prev[gameKey] ? prev : { ...prev, [gameKey]: true }));
  };

  const activeMetricTotal = metric === 'plays' ? layout.totalPlays : layout.totalMinutes;

  return (
    <div className={`glass-panel game-bubble-card ${className}`.trim()}>
      {/* Cabeçalho com Título, Filtros e Alternadores */}
      <div className="game-bubble-header">
        <div className="game-bubble-title-group">
          <div className="game-bubble-title-row">
            <h3 className="game-bubble-title">
              <Sparkles size={18} color="#f59e0b" />
              <span>{title}</span>
            </h3>
            <span className="game-bubble-scope-badge">{computedScopeLabel}</span>
          </div>
          <p className="game-bubble-subtitle">{resolvedSubtitle}</p>
        </div>

        <div className="game-bubble-controls">
          {showPeriodFilters && (
            <div className="game-bubble-period-filters">
              {onYearFilterChange && (
                <select
                  className="search-input game-bubble-select"
                  value={yearFilter}
                  onChange={e => onYearFilterChange(e.target.value)}
                  aria-label="Filtrar mosaico por ano ou geral"
                >
                  <option value="todos">Geral (Todos)</option>
                  {availableYears.map(yr => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              )}

              {onMonthFilterChange && (
                <select
                  className="search-input game-bubble-select"
                  value={monthFilter}
                  onChange={e => onMonthFilterChange(e.target.value)}
                  aria-label="Filtrar mosaico por mês"
                >
                  <option value="todos">Todos os Meses</option>
                  {PLAY_MONTH_OPTIONS.map(mo => (
                    <option key={mo.value} value={mo.value}>
                      {mo.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Alternador Partidas vs Tempo */}
          <div className="retro-mini-toggle" role="group" aria-label="Critério do tamanho dos círculos">
            <button
              type="button"
              className={metric === 'plays' ? 'active' : ''}
              onClick={() => setMetric('plays')}
              title="Tamanho do círculo pela quantidade de partidas"
            >
              Partidas
            </button>
            <button
              type="button"
              className={metric === 'hours' ? 'active' : ''}
              onClick={() => setMetric('hours')}
              title="Tamanho do círculo pelo tempo total jogado"
            >
              Tempo
            </button>
          </div>

          {/* Alternador Formato Coração vs Circular */}
          <div className="retro-mini-toggle" role="group" aria-label="Formato do agrupamento">
            <button
              type="button"
              className={shape === 'heart' ? 'active' : ''}
              onClick={() => setShape('heart')}
              title="Agrupamento em formato de coração"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <Heart size={12} />
              <span>Coração</span>
            </button>
            <button
              type="button"
              className={shape === 'cluster' ? 'active' : ''}
              onClick={() => setShape('cluster')}
              title="Agrupamento circular compacto"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <CircleDot size={12} />
              <span>Circular</span>
            </button>
          </div>
        </div>
      </div>

      {/* Palco do Gráfico */}
      <div className="game-bubble-stage">
        {layout.bubbles.length === 0 ? (
          <div className="game-bubble-empty">
            {metric === 'hours' && aggregated.items.length > 0 ? (
              <>
                <Clock size={38} color="#38bdf8" style={{ opacity: 0.75 }} />
                <p>Nenhuma partida neste filtro possui duração cadastrada na Ludopedia.</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem' }}
                  onClick={() => setMetric('plays')}
                >
                  Alternar para Quantidade de Partidas
                </button>
              </>
            ) : (
              <>
                <Dices size={38} color="var(--text-muted)" style={{ opacity: 0.55 }} />
                <p>Nenhuma partida encontrada para o filtro selecionado ({computedScopeLabel}).</p>
              </>
            )}
          </div>
        ) : (
          <>
            <div
              className="game-bubble-canvas"
              style={{
                maxWidth: `${maxStageWidth}px`,
                aspectRatio: `${width} / ${height}`,
              }}
              onMouseLeave={() => setHoveredKey(null)}
            >
              {layout.bubbles.map(bubble => {
                const leftPct = ((bubble.cx - bubble.r - minX) / width) * 100;
                const topPct = ((bubble.cy - bubble.r - minY) / height) * 100;
                const widthPct = ((bubble.r * 2) / width) * 100;
                const heightPct = ((bubble.r * 2) / height) * 100;
                const isHovered = hoveredKey === bubble.gameKey;
                const showFallbackImg = !bubble.coverImage || failedImages[bubble.gameKey];
                const initials = bubble.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map(w => w[0])
                  .join('')
                  .toUpperCase();

                return (
                  <button
                    key={bubble.gameKey}
                    type="button"
                    className={`game-bubble-node rank-${bubble.rank <= 3 ? bubble.rank : 'other'} ${isHovered ? 'hovered' : ''} ${onSelectBubble ? 'clickable' : ''}`}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${widthPct}%`,
                      height: `${heightPct}%`,
                    }}
                    onMouseEnter={() => setHoveredKey(bubble.gameKey)}
                    onFocus={() => setHoveredKey(bubble.gameKey)}
                    onBlur={() => setHoveredKey(prev => (prev === bubble.gameKey ? null : prev))}
                    onClick={() => onSelectBubble?.(bubble)}
                    aria-label={`${bubble.rank}º ${bubble.name}: ${bubble.playCount} ${bubble.playCount === 1 ? 'partida' : 'partidas'}, ${formatPlayDuration(bubble.totalMinutes)}`}
                    title={`${bubble.name} • ${bubble.playCount}x • ${formatPlayDuration(bubble.totalMinutes)}`}
                  >
                    {showFallbackImg ? (
                      <span className="game-bubble-fallback">
                        <span className="game-bubble-fallback-initials">{initials || '?'}</span>
                      </span>
                    ) : (
                      <img
                        src={bubble.coverImage}
                        alt={bubble.name}
                        loading="lazy"
                        onError={() => handleImageError(bubble.gameKey)}
                      />
                    )}
                  </button>
                );
              })}

              {/* Tooltip Flutuante no Hover */}
              {hoveredBubble && (() => {
                const centerXRatio = (hoveredBubble.cx - minX) / width;
                const centerYRatio = (hoveredBubble.cy - minY) / height;
                const isTopHalf = centerYRatio < 0.45;
                const sharePct =
                  activeMetricTotal > 0
                    ? Math.round((hoveredBubble.value / activeMetricTotal) * 100)
                    : 0;

                return (
                  <div
                    className={`game-bubble-tooltip ${isTopHalf ? 'below' : 'above'}`}
                    style={{
                      left: `${Math.min(82, Math.max(18, centerXRatio * 100))}%`,
                      top: `${Math.min(88, Math.max(12, centerYRatio * 100))}%`,
                    }}
                    role="status"
                  >
                    <div className="game-bubble-tooltip-head">
                      <span className="game-bubble-tooltip-rank">#{hoveredBubble.rank}</span>
                      <strong className="game-bubble-tooltip-name">{hoveredBubble.name}</strong>
                    </div>
                    <div className="game-bubble-tooltip-stats">
                      <span>
                        <Dices size={12} color="#10b981" />
                        <strong>{hoveredBubble.playCount}</strong>{' '}
                        {hoveredBubble.playCount === 1 ? 'partida' : 'partidas'}
                      </span>
                      <span>
                        <Clock size={12} color="#38bdf8" />
                        <strong>{formatPlayDuration(hoveredBubble.totalMinutes)}</strong>
                      </span>
                      {sharePct > 0 && (
                        <span className="game-bubble-tooltip-share">{sharePct}% do total</span>
                      )}
                    </div>
                    {onSelectBubble && (
                      <div className="game-bubble-tooltip-hint">Clique para ver as partidas</div>
                    )}
                  </div>
                );
              })()}
            </div>
          </>
        )}
      </div>

      {/* Rodapé com Resumo + Top 3 */}
      {layout.bubbles.length > 0 && (
        <div className="game-bubble-footer">
          <div className="game-bubble-summary-pills">
            <span className="game-bubble-stat-pill">
              <strong>{layout.bubbles.length}</strong>{' '}
              {layout.bubbles.length === 1 ? 'jogo' : 'jogos'}
              {aggregated.items.length > layout.bubbles.length && metric === 'plays'
                ? ` (top ${layout.bubbles.length})`
                : ''}
            </span>
            <span className="game-bubble-stat-pill">
              <strong>{layout.totalPlays}</strong>{' '}
              {layout.totalPlays === 1 ? 'partida' : 'partidas'}
            </span>
            <span className="game-bubble-stat-pill">
              <strong>{formatPlayDuration(layout.totalMinutes)}</strong> totais
            </span>
            {metric === 'hours' && layout.excludedZeroDurationCount > 0 && (
              <span className="game-bubble-muted-note">
                +{layout.excludedZeroDurationCount}{' '}
                {layout.excludedZeroDurationCount === 1
                  ? 'jogo sem duração informada'
                  : 'jogos sem duração informada'}
              </span>
            )}
          </div>

          <div className="game-bubble-top-strip">
            {layout.bubbles.slice(0, 3).map(b => (
              <button
                key={`top-${b.gameKey}`}
                type="button"
                className="game-bubble-top-chip"
                onMouseEnter={() => setHoveredKey(b.gameKey)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => onSelectBubble?.(b)}
              >
                <span className={`game-bubble-top-dot rank-${b.rank}`}>{b.rank}º</span>
                <span className="game-bubble-top-name">{b.name}</span>
                <strong className="game-bubble-top-val">
                  {metric === 'plays'
                    ? `${b.playCount}x`
                    : formatPlayDuration(b.totalMinutes)}
                </strong>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
