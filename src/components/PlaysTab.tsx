import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Clock,
  Dices,
  Home,
  Monitor,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trophy,
  Users,
} from 'lucide-react';
import type { GameData, LudopediaMatch, LudopediaMeProfile } from '../types';
import { formatMatchDate, formatPlayDuration } from '../services/ludopediaService';
import { extractAvailableMatchYears, PLAY_MONTH_OPTIONS } from '../utils/playerInteractionsUtils';
import { findCollectionGameForMatch } from '../utils/retrospectiveUtils';
import {
  computePlaysTabStats,
  extractAvailablePlayGames,
  filterMatchesForTab,
  groupMatchesBySession,
  type SessionGroupingMode,
} from '../utils/playsUtils';

interface PlaysTabProps {
  matches: LudopediaMatch[];
  games: GameData[];
  meProfile?: LudopediaMeProfile | null;
  username?: string;
  ludoToken: string;
  isLoading: boolean;
  loadingProgress: { loaded: number; total: number } | null;
  error: string | null;
  lastSyncedAt: string | null;
  onSyncPlays: (force?: boolean) => void;
  onOpenSettings: () => void;
  onClickGameDetails?: (game: GameData) => void;
}

export function PlaysTab({
  matches,
  games,
  meProfile,
  username,
  ludoToken,
  isLoading,
  loadingProgress,
  error,
  lastSyncedAt,
  onSyncPlays,
  onOpenSettings,
  onClickGameDetails,
}: PlaysTabProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState<string>('todos');
  const [selectedMonth, setSelectedMonth] = useState<string>('todos');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [sessionMode, setSessionMode] = useState<SessionGroupingMode>('none');
  const [selectedGameKey, setSelectedGameKey] = useState<string>('todos');
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  const availableYears = useMemo(() => extractAvailableMatchYears(matches), [matches]);
  const availableGames = useMemo(() => extractAvailablePlayGames(matches, games), [matches, games]);

  const filteredMatches = useMemo(
    () =>
      filterMatchesForTab(matches, games, {
        searchTerm,
        selectedYear,
        selectedMonth,
        dateStart,
        dateEnd,
        selectedGameKey,
      }),
    [matches, games, searchTerm, selectedYear, selectedMonth, dateStart, dateEnd, selectedGameKey]
  );

  const sessionGroups = useMemo(
    () => groupMatchesBySession(filteredMatches, sessionMode),
    [filteredMatches, sessionMode]
  );

  const stats = useMemo(
    () =>
      computePlaysTabStats({
        matches: filteredMatches,
        games,
        me: meProfile,
        fallbackUsername: username,
      }),
    [filteredMatches, games, meProfile, username]
  );

  const activeFiltersCount = [
    selectedYear !== 'todos',
    selectedMonth !== 'todos',
    Boolean(dateStart),
    Boolean(dateEnd),
    sessionMode !== 'none',
    selectedGameKey !== 'todos',
  ].filter(Boolean).length;

  const hasAnyFilter = Boolean(searchTerm.trim()) || activeFiltersCount > 0;

  const clearFilters = () => {
    setSearchTerm('');
    setSelectedYear('todos');
    setSelectedMonth('todos');
    setDateStart('');
    setDateEnd('');
    setSessionMode('none');
    setSelectedGameKey('todos');
  };

  if (!ludoToken && matches.length === 0) {
    return (
      <div className="glass-panel" style={{ textAlign: 'center', padding: '4rem 1.5rem' }}>
        <AlertCircle size={52} color="#f59e0b" style={{ marginBottom: '1rem', opacity: 0.9 }} />
        <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.35rem' }}>Token da Ludopedia Não Configurado</h2>
        <p style={{ color: 'var(--text-muted)', maxWidth: '520px', margin: '0 auto 1.5rem', lineHeight: 1.5 }}>
          Configure o seu <strong>Access Token</strong> da Ludopedia nas Configurações para carregar todas as suas partidas em cards com jogadores, pontuações e vitórias.
        </p>
        <button type="button" className="btn btn-primary" onClick={onOpenSettings}>
          Ir para Configurações
        </button>
      </div>
    );
  }

  if (isLoading && matches.length === 0) {
    return (
      <div className="glass-panel" style={{ textAlign: 'center', padding: '4rem 1.5rem' }}>
        <Dices size={46} color="#10b981" style={{ animation: 'spin 2s linear infinite', marginBottom: '1rem' }} />
        <h3 style={{ margin: '0 0 0.4rem' }}>Carregando suas partidas da Ludopedia...</h3>
        <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.9rem' }}>
          {loadingProgress && loadingProgress.total > 0
            ? `Baixando ${loadingProgress.loaded} de ${loadingProgress.total} partidas...`
            : 'Conectando à API da Ludopedia...'}
        </p>
      </div>
    );
  }

  if (error && matches.length === 0) {
    return (
      <div className="glass-panel" style={{ textAlign: 'center', padding: '4rem 1.5rem' }}>
        <AlertCircle size={46} color="#ef4444" style={{ marginBottom: '1rem' }} />
        <h3 style={{ color: '#f87171', margin: '0 0 0.4rem' }}>Erro ao carregar partidas</h3>
        <p style={{ color: 'var(--text-muted)', maxWidth: '480px', margin: '0 auto 1.25rem' }}>{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => onSyncPlays(true)}>
          Tentar Novamente
        </button>
      </div>
    );
  }

  const renderMatchCard = (match: LudopediaMatch) => {
    const colGame = findCollectionGameForMatch(match.jogo, games);
    const coverSrc = colGame?.image || colGame?.thumbnail || match.jogo?.thumb;
    const gameTitle = colGame?.namePt || colGame?.name || match.jogo?.nm_jogo || 'Jogo Desconhecido';
    const players = Array.isArray(match.jogadores) ? match.jogadores : [];
    const expansions = Array.isArray(match.expansoes) ? match.expansoes : [];
    const qty = Math.max(1, Number(match.qt_partidas || 1));
    const formattedDate = formatMatchDate(match.dt_partida);
    const formattedDuration = formatPlayDuration(match.duracao);

    return (
      <article key={`play-card-${match.id_partida}`} className="glass-panel game-card play-match-card">
        {/* Foto do Jogo */}
        <div
          className="game-card-image"
          style={colGame && onClickGameDetails ? { cursor: 'pointer' } : undefined}
          onClick={() => {
            if (colGame && onClickGameDetails) onClickGameDetails(colGame);
          }}
          title={colGame ? `Abrir detalhes de ${gameTitle}` : gameTitle}
        >
          {coverSrc ? (
            <img
              src={coverSrc}
              alt={gameTitle}
              loading="lazy"
              decoding="async"
              onError={e => {
                (e.currentTarget as HTMLElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="placeholder-img">
              <Dices size={46} opacity={0.22} />
            </div>
          )}

          {/* Badge de Data (canto superior direito) */}
          <div className="status-badge play-card-date-badge">
            <Calendar size={11} />
            <span>{formattedDate}</span>
          </div>

          {/* Badge de Duração / Quantidade (canto superior esquerdo) */}
          <div className="play-card-top-left-badges">
            <span className="play-card-duration-badge">
              <Clock size={11} />
              <span>{formattedDuration}</span>
            </span>
            {qty > 1 && <span className="play-card-qty-badge">{qty}x</span>}
          </div>
        </div>

        {/* Conteúdo do Card */}
        <div className="game-card-content">
          <div className="play-card-title-row">
            <h3
              className={`game-title ${colGame && onClickGameDetails ? 'play-card-title-clickable' : ''}`}
              title={gameTitle}
              onClick={() => {
                if (colGame && onClickGameDetails) onClickGameDetails(colGame);
              }}
            >
              {gameTitle}
            </h3>
          </div>

          {/* Metadados da Partida */}
          <div className="game-meta">
            <span className={`play-card-modality ${match.fl_digital === 1 ? 'digital' : 'presencial'}`}>
              {match.fl_digital === 1 ? <Monitor size={11} /> : <Home size={11} />}
              {match.fl_digital === 1 ? 'Digital' : 'Presencial'}
            </span>
            <span className="play-card-meta-item">
              <Calendar size={12} /> {formattedDate}
            </span>
            <span className="play-card-meta-item">
              <Clock size={12} /> {formattedDuration}
            </span>
          </div>

          {expansions.length > 0 && (
            <div className="play-card-expansions">
              {expansions.map(exp => (
                <span key={`p-exp-${match.id_partida}-${exp.id_jogo}-${exp.nm_jogo}`} className="play-card-exp-chip">
                  + {exp.nm_jogo}
                </span>
              ))}
            </div>
          )}

          {/* Jogadores, Pontuação e Troféu do Vencedor */}
          <div className="play-card-players-box">
            <div className="play-card-players-header">
              <span>
                <Users size={12} /> Jogadores ({players.length})
              </span>
              <span>Pontuação</span>
            </div>

            {players.length === 0 ? (
              <div className="play-card-no-players">Nenhum jogador registrado</div>
            ) : (
              <div className="play-card-players-list">
                {players.map((j, idx) => {
                  const isWinner = Number(j.fl_vencedor) === 1;
                  const hasScore = j.vl_pontos !== null && j.vl_pontos !== undefined && String(j.vl_pontos) !== '';
                  return (
                    <div
                      key={`p-row-${match.id_partida}-${j.id_partida_jogador}-${idx}`}
                      className={`play-card-player-row ${isWinner ? 'winner' : ''}`}
                    >
                      <span className="play-card-player-name">
                        <span className="play-card-player-text" title={j.nome}>
                          {j.nome}
                        </span>
                        {isWinner && (
                          <span title="Vencedor da partida" className="play-card-winner-trophy">
                            <Trophy size={13} />
                          </span>
                        )}
                      </span>
                      <span className="play-card-player-score">
                        {hasScore ? `${j.vl_pontos} pts` : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {(match.grupo?.nm_grupo || match.descricao) && (
            <div className="play-card-footnote">
              {match.grupo?.nm_grupo && (
                <span className="play-card-group-tag">🏷️ {match.grupo.nm_grupo}</span>
              )}
              {match.descricao && (
                <p className="play-card-notes" title={match.descricao}>
                  "{match.descricao}"
                </p>
              )}
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="plays-tab-container animate-fade-in">
      {/* Painel Unificado de Estatísticas + Busca + Filtros */}
      <div className="glass-panel plays-tab-panel">
        {/* 5 Campos de Estatísticas das Jogatinas */}
        <div className="plays-tab-stats-grid">
          <div
            className="plays-tab-stat-box emerald"
            title={
              stats.maxScore
                ? `${stats.maxScore.value} pts por ${stats.maxScore.playerName} em ${stats.maxScore.gameName}`
                : 'Sem pontuações registradas no filtro atual'
            }
          >
            <div className="plays-tab-stat-head">
              <ArrowUpRight size={14} />
              <span>Maior Pontuação</span>
            </div>
            <strong className="plays-tab-stat-value">
              {stats.maxScore !== null ? `${stats.maxScore.value} pts` : '—'}
            </strong>
            <span className="plays-tab-stat-sub">
              {stats.maxScore
                ? `${stats.maxScore.playerName} · ${stats.maxScore.gameName}`
                : 'Sem placar'}
            </span>
          </div>

          <div
            className="plays-tab-stat-box rose"
            title={
              stats.minScore
                ? `${stats.minScore.value} pts por ${stats.minScore.playerName} em ${stats.minScore.gameName}`
                : 'Sem pontuações registradas no filtro atual'
            }
          >
            <div className="plays-tab-stat-head">
              <ArrowDownRight size={14} />
              <span>Menor Pontuação</span>
            </div>
            <strong className="plays-tab-stat-value">
              {stats.minScore !== null ? `${stats.minScore.value} pts` : '—'}
            </strong>
            <span className="plays-tab-stat-sub">
              {stats.minScore
                ? `${stats.minScore.playerName} · ${stats.minScore.gameName}`
                : 'Sem placar'}
            </span>
          </div>

          <div className="plays-tab-stat-box amber">
            <div className="plays-tab-stat-head">
              <Trophy size={14} />
              <span>% de Vitórias</span>
            </div>
            <strong className="plays-tab-stat-value">
              {stats.winRatePct !== null ? `${stats.winRatePct}%` : '—'}
            </strong>
            <span className="plays-tab-stat-sub">
              {stats.matchesWithWinner > 0
                ? `${stats.userWins} de ${stats.matchesWithWinner} com vencedor`
                : 'Sem vencedor marcado'}
            </span>
          </div>

          <div className="plays-tab-stat-box sky">
            <div className="plays-tab-stat-head">
              <Clock size={14} />
              <span>Tempo Total de Jogatina</span>
            </div>
            <strong className="plays-tab-stat-value">{formatPlayDuration(stats.totalMinutes)}</strong>
            <span className="plays-tab-stat-sub">
              {stats.uniqueDaysCount} {stats.uniqueDaysCount === 1 ? 'dia de jogo' : 'dias de jogo'}
            </span>
          </div>

          <div className="plays-tab-stat-box violet">
            <div className="plays-tab-stat-head">
              <Dices size={14} />
              <span>Quantidade de Partidas</span>
            </div>
            <strong className="plays-tab-stat-value">{stats.totalPlays}</strong>
            <span className="plays-tab-stat-sub">
              {stats.uniqueGamesCount} {stats.uniqueGamesCount === 1 ? 'jogo' : 'jogos'} · {filteredMatches.length}/{matches.length} reg.
            </span>
          </div>
        </div>

        {/* Linha de Busca + Botão Discreto Limpar Filtros + Sincronizar */}
        <div className="plays-tab-search-row">
          <div className="plays-tab-search-wrap">
            <Search size={16} color="var(--text-muted)" className="plays-tab-search-icon" />
            <input
              type="text"
              className="search-input plays-tab-search-input"
              placeholder="Buscar jogo ou jogador..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              aria-label="Buscar jogo ou jogador"
            />
          </div>

          <div className="plays-tab-quick-actions">
            <button
              type="button"
              className={`plays-tab-clear-discreet ${hasAnyFilter ? 'active' : ''}`}
              onClick={clearFilters}
              disabled={!hasAnyFilter}
              title={hasAnyFilter ? 'Limpar todos os filtros ativos' : 'Nenhum filtro ativo'}
            >
              <RotateCcw size={13} />
              <span>Limpar filtros</span>
            </button>

            {ludoToken && (
              <button
                type="button"
                className="btn plays-tab-sync-btn"
                onClick={() => onSyncPlays(true)}
                disabled={isLoading}
                title={
                  lastSyncedAt
                    ? `Última sincronização: ${new Date(lastSyncedAt).toLocaleString('pt-BR')}`
                    : 'Sincronizar partidas da Ludopedia'
                }
              >
                <RefreshCw size={14} style={{ animation: isLoading ? 'spin 1s linear infinite' : 'none' }} />
                <span>{isLoading ? 'Sincronizando...' : 'Sincronizar'}</span>
              </button>
            )}

            <button
              type="button"
              className="btn filters-mobile-toggle"
              onClick={() => setIsMobileFiltersOpen(v => !v)}
              style={isMobileFiltersOpen || activeFiltersCount > 0 ? { borderColor: 'var(--accent)', color: '#a5b4fc' } : undefined}
            >
              <SlidersHorizontal size={14} />
              <span>Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
            </button>
          </div>
        </div>

        {/* Grade Organizada de Filtros */}
        <div className={`plays-tab-filters-controls ${isMobileFiltersOpen ? 'mobile-open' : ''}`}>
          {/* Ano */}
          <label className="plays-tab-filter-field">
            <span className="plays-tab-filter-label">Ano</span>
            <select
              className="search-input plays-tab-control"
              value={selectedYear}
              onChange={e => setSelectedYear(e.target.value)}
              aria-label="Filtrar por ano"
            >
              <option value="todos">Todos</option>
              {availableYears.map(yr => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </label>

          {/* Mês */}
          <label className="plays-tab-filter-field">
            <span className="plays-tab-filter-label">Mês</span>
            <select
              className="search-input plays-tab-control"
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              aria-label="Filtrar por mês"
            >
              <option value="todos">Todos</option>
              {PLAY_MONTH_OPTIONS.map(mo => (
                <option key={mo.value} value={mo.value}>
                  {mo.label}
                </option>
              ))}
            </select>
          </label>

          {/* De: dd/mm/aaaa */}
          <label className="plays-tab-filter-field">
            <span className="plays-tab-filter-label">De</span>
            <input
              type="date"
              className="search-input plays-tab-control plays-tab-date-input"
              value={dateStart}
              onChange={e => setDateStart(e.target.value)}
              aria-label="Data inicial"
            />
          </label>

          {/* Até: dd/mm/aaaa */}
          <label className="plays-tab-filter-field">
            <span className="plays-tab-filter-label">Até</span>
            <input
              type="date"
              className="search-input plays-tab-control plays-tab-date-input"
              value={dateEnd}
              onChange={e => setDateEnd(e.target.value)}
              aria-label="Data final"
            />
          </label>

          {/* Sessões (dia, semana, mês) */}
          <label className="plays-tab-filter-field">
            <span className="plays-tab-filter-label">Sessões</span>
            <select
              className="search-input plays-tab-control"
              value={sessionMode}
              onChange={e => setSessionMode(e.target.value as SessionGroupingMode)}
              aria-label="Agrupar sessões"
            >
              <option value="none">Todas (Cards)</option>
              <option value="day">Por Dia</option>
              <option value="week">Por Semana</option>
              <option value="month">Por Mês</option>
            </select>
          </label>

          {/* Filtrar jogo */}
          <label className="plays-tab-filter-field plays-tab-filter-field-game">
            <span className="plays-tab-filter-label">Filtrar jogo</span>
            <select
              className="search-input plays-tab-control"
              value={selectedGameKey}
              onChange={e => setSelectedGameKey(e.target.value)}
              aria-label="Filtrar jogo"
            >
              <option value="todos">Todos ({availableGames.length})</option>
              {availableGames.map(g => (
                <option key={g.key} value={g.key}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Grade de Cards de Partidas */}
      {filteredMatches.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', color: 'var(--text-muted)' }}>
          <Dices size={46} style={{ opacity: 0.35, marginBottom: '0.75rem' }} />
          <p style={{ margin: 0, fontSize: '1rem' }}>
            {matches.length === 0
              ? 'Nenhuma partida registrada na Ludopedia ainda.'
              : 'Nenhuma partida encontrada com os filtros selecionados.'}
          </p>
        </div>
      ) : sessionMode === 'none' ? (
        <div className="games-grid">
          {filteredMatches.map(renderMatchCard)}
        </div>
      ) : (
        <div className="play-sessions-list">
          {sessionGroups.map(group => (
            <section key={group.key} className="play-session-group">
              <div className="glass-panel play-session-header">
                <div className="play-session-header-title">
                  <Calendar size={16} color="#10b981" />
                  <div>
                    <h3>{group.label}</h3>
                    {group.sublabel && <span>{group.sublabel}</span>}
                  </div>
                </div>
                <div className="play-session-header-meta">
                  <span>
                    <strong>{group.totalPlays}</strong> {group.totalPlays === 1 ? 'partida' : 'partidas'}
                  </span>
                  <span>
                    <strong>{group.uniqueGamesCount}</strong> {group.uniqueGamesCount === 1 ? 'jogo' : 'jogos'}
                  </span>
                  <span>
                    <strong>{formatPlayDuration(group.totalMinutes)}</strong>
                  </span>
                </div>
              </div>
              <div className="games-grid">
                {group.matches.map(renderMatchCard)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
