import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Trophy,
  Clock,
  Calendar,
  Dices,
  Users,
  Search,
  Home,
  Monitor,
  Sparkles,
  MessageSquare,
  Filter,
  MapPin,
  Layers,
  Award,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import type { LudopediaMatch, LudopediaMeProfile } from '../types';
import { formatMatchDate, formatPlayDuration } from '../services/ludopediaService';
import {
  PLAY_MONTH_OPTIONS,
  computePlayerInteractions,
  extractAvailableMatchYears,
  matchesYearAndMonth,
} from '../utils/playerInteractionsUtils';
import '../components.css';

interface PlayerInteractionsModalProps {
  playerName: string | null;
  allMatches: LudopediaMatch[];
  filteredMatches?: LudopediaMatch[];
  hasActiveParentFilters?: boolean;
  meProfile?: LudopediaMeProfile | null;
  fallbackUsername?: string;
  onClose: () => void;
  onSelectPlayer: (name: string) => void;
  onFilterInPlaysList?: (name: string) => void;
}

export function PlayerInteractionsModal({
  playerName,
  allMatches,
  filteredMatches,
  hasActiveParentFilters = false,
  meProfile,
  fallbackUsername,
  onClose,
  onSelectPlayer,
  onFilterInPlaysList,
}: PlayerInteractionsModalProps) {
  const [scope, setScope] = useState<'all' | 'filtered'>('all');
  const [activeSubTab, setActiveSubTab] = useState<'matches' | 'games' | 'context'>('matches');
  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('todos');
  const [monthFilter, setMonthFilter] = useState<string>('todos');
  const [gameFilter, setGameFilter] = useState<string>('todos');
  const [modalityFilter, setModalityFilter] = useState<'todos' | 'presencial' | 'digital'>('todos');
  const [outcomeFilter, setOutcomeFilter] = useState<'todos' | 'player_wins' | 'user_wins' | 'with_notes'>('todos');

  // Resetar filtros internos ao trocar de jogador
  useEffect(() => {
    setSearchTerm('');
    setYearFilter('todos');
    setMonthFilter('todos');
    setGameFilter('todos');
    setModalityFilter('todos');
    setOutcomeFilter('todos');
    setActiveSubTab('matches');
    setScope(hasActiveParentFilters ? 'filtered' : 'all');
  }, [playerName, hasActiveParentFilters]);

  // Fechar com Escape sem fechar o modal pai
  useEffect(() => {
    if (!playerName) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [playerName, onClose]);

  const sourceMatches = useMemo(() => {
    if (scope === 'filtered' && filteredMatches && hasActiveParentFilters) {
      return filteredMatches;
    }
    return allMatches;
  }, [scope, allMatches, filteredMatches, hasActiveParentFilters]);

  const data = useMemo(() => {
    if (!playerName) return null;
    return computePlayerInteractions({
      playerName,
      allMatches: sourceMatches,
      me: meProfile,
      fallbackUsername,
    });
  }, [playerName, sourceMatches, meProfile, fallbackUsername]);

  const availableYears = useMemo(() => {
    if (!data) return [];
    return extractAvailableMatchYears(data.rows.map(r => r.match));
  }, [data]);

  const visibleRows = useMemo(() => {
    if (!data) return [];
    const term = searchTerm.trim().toLowerCase();

    return data.rows.filter(row => {
      const m = row.match;
      if (!matchesYearAndMonth(m.dt_partida, yearFilter, monthFilter)) return false;
      if (gameFilter !== 'todos') {
        const gKey = m.jogo?.id_jogo
          ? `id:${m.jogo.id_jogo}`
          : `name:${(m.jogo?.nm_jogo || 'desconhecido').trim().toLowerCase()}`;
        if (gKey !== gameFilter) return false;
      }
      if (modalityFilter === 'presencial' && m.fl_digital === 1) return false;
      if (modalityFilter === 'digital' && m.fl_digital !== 1) return false;
      if (outcomeFilter === 'player_wins' && !row.playerWon) return false;
      if (outcomeFilter === 'user_wins' && !row.userWon) return false;
      if (outcomeFilter === 'with_notes' && !row.playerEntry.observacao?.trim() && !m.descricao?.trim()) {
        return false;
      }

      if (term) {
        const gMatch = (m.jogo?.nm_jogo || '').toLowerCase().includes(term);
        const expMatch = (m.expansoes || []).some(e => (e.nm_jogo || '').toLowerCase().includes(term));
        const grpMatch = (m.grupo?.nm_grupo || '').toLowerCase().includes(term);
        const descMatch = (m.descricao || '').toLowerCase().includes(term);
        const obsMatch = (m.jogadores || []).some(j =>
          (j.observacao || '').toLowerCase().includes(term) || (j.nome || '').toLowerCase().includes(term)
        );
        if (!gMatch && !expMatch && !grpMatch && !descMatch && !obsMatch) return false;
      }

      return true;
    });
  }, [data, yearFilter, monthFilter, gameFilter, modalityFilter, outcomeFilter, searchTerm]);

  if (!playerName || !data) return null;

  const formatShortDate = (dt?: string) => {
    if (!dt) return '—';
    const parts = dt.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dt;
  };

  const modalContent = (
    <div
      className="modal-overlay plays-modal-overlay player-interactions-overlay"
      style={{ zIndex: 10050 }}
      onClick={onClose}
    >
      <div
        className="glass-panel plays-modal-container player-interactions-container animate-fade-in"
        style={{ maxWidth: '1080px' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header do Jogador */}
        <div className="plays-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0, flex: '1 1 260px' }}>
            {data.thumb ? (
              <img
                src={data.thumb}
                alt={data.playerName}
                style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '2px solid rgba(139, 92, 246, 0.55)',
                  flexShrink: 0,
                }}
              />
            ) : (
              <div
                style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6366f1, #ec4899)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.25rem',
                  fontWeight: 800,
                  color: '#fff',
                  flexShrink: 0,
                }}
              >
                {data.playerName.charAt(0).toUpperCase()}
              </div>
            )}

            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#f8fafc', wordBreak: 'break-word' }}>
                  {data.playerName}
                </h2>
                {data.isSelf ? (
                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.18)',
                    color: '#34d399',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                  }}>
                    Você
                  </span>
                ) : data.ludoUserId ? (
                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'rgba(56, 189, 248, 0.16)',
                    color: '#38bdf8',
                    border: '1px solid rgba(56, 189, 248, 0.35)',
                  }}>
                    Usuário Ludopedia
                  </span>
                ) : (
                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'rgba(148, 163, 184, 0.15)',
                    color: 'var(--text-muted)',
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                  }}>
                    Convidado
                  </span>
                )}
              </div>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {data.totalPlays} {data.totalPlays === 1 ? 'partida' : 'partidas'} •{' '}
                {data.firstMatchDate && data.lastMatchDate
                  ? data.firstMatchDate === data.lastMatchDate
                    ? `Em ${formatShortDate(data.firstMatchDate)}`
                    : `De ${formatShortDate(data.firstMatchDate)} até ${formatShortDate(data.lastMatchDate)}`
                  : 'Sem datas registradas'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {hasActiveParentFilters && (
              <div className="retro-mini-toggle" title="Escolher entre todo o histórico ou apenas as partidas filtradas no relatório">
                <button
                  type="button"
                  className={scope === 'filtered' ? 'active' : ''}
                  onClick={() => setScope('filtered')}
                >
                  Filtro atual
                </button>
                <button
                  type="button"
                  className={scope === 'all' ? 'active' : ''}
                  onClick={() => setScope('all')}
                >
                  Histórico total
                </button>
              </div>
            )}

            {onFilterInPlaysList && (
              <button
                type="button"
                className="btn"
                onClick={() => onFilterInPlaysList(data.playerName)}
                style={{ padding: '0.4rem 0.75rem', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                title="Aplicar filtro deste jogador na lista principal de partidas"
              >
                <Filter size={13} color="#a5b4fc" />
                <span>Filtrar na Lista</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes do jogador"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={24} />
            </button>
          </div>
        </div>

        {/* Área Scrollable */}
        <div className="plays-modal-scrollable">
          {/* KPIs do Jogador */}
          <div className="plays-metrics-grid player-metrics-grid">
            <div style={{
              background: 'rgba(99, 102, 241, 0.1)',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              borderRadius: '10px',
              padding: '0.65rem 0.9rem',
            }}>
              <div style={{ fontSize: '0.73rem', color: '#a5b4fc', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Dices size={14} /> Partidas {data.isSelf ? 'Jogadas' : 'Juntos'}
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#818cf8', marginTop: '2px' }}>
                {data.totalPlays}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                {data.presencialCount} mesa • {data.digitalCount} online
              </div>
            </div>

            <div style={{
              background: 'rgba(56, 189, 248, 0.08)',
              border: '1px solid rgba(56, 189, 248, 0.22)',
              borderRadius: '10px',
              padding: '0.65rem 0.9rem',
            }}>
              <div style={{ fontSize: '0.73rem', color: '#7dd3fc', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={14} /> Tempo na Mesa
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#38bdf8', marginTop: '2px' }}>
                {formatPlayDuration(data.totalMinutes)}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                {data.avgMinutes > 0 ? `Média: ${data.avgMinutes} min/partida` : 'Sem durações'}
              </div>
            </div>

            <div style={{
              background: 'rgba(245, 158, 11, 0.09)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              borderRadius: '10px',
              padding: '0.65rem 0.9rem',
            }}>
              <div style={{ fontSize: '0.73rem', color: '#fcd34d', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Trophy size={14} /> Vitórias de {data.isSelf ? 'Você' : data.playerName}
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#f59e0b', marginTop: '2px' }}>
                {data.playerWins}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                {data.playerWinRatePct}% de aproveitamento
              </div>
            </div>

            {!data.isSelf ? (
              <div style={{
                background: 'rgba(16, 185, 129, 0.09)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                borderRadius: '10px',
                padding: '0.65rem 0.9rem',
              }}>
                <div style={{ fontSize: '0.73rem', color: '#6ee7b7', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Award size={14} /> Confronto Direto
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#10b981', marginTop: '3px' }}>
                  Você {data.userWinsTogether} × {data.playerWins} {data.playerName.split(' ')[0]}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {data.otherWinnersCount > 0
                    ? `${data.otherWinnersCount} vitórias de terceiros`
                    : `${data.userWinRatePct}% suas nessas mesas`}
                </div>
              </div>
            ) : (
              <div style={{
                background: 'rgba(16, 185, 129, 0.09)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                borderRadius: '10px',
                padding: '0.65rem 0.9rem',
              }}>
                <div style={{ fontSize: '0.73rem', color: '#6ee7b7', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <MessageSquare size={14} /> Notas & Registros
                </div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#10b981', marginTop: '2px' }}>
                  {data.observationsCount}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  partidas com observação
                </div>
              </div>
            )}

            <div style={{
              background: 'rgba(139, 92, 246, 0.09)',
              border: '1px solid rgba(139, 92, 246, 0.25)',
              borderRadius: '10px',
              padding: '0.65rem 0.9rem',
            }}>
              <div style={{ fontSize: '0.73rem', color: '#c4b5fd', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Sparkles size={14} /> Jogos & Pontos
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#a78bfa', marginTop: '2px' }}>
                {data.uniqueGamesCount} {data.uniqueGamesCount === 1 ? 'jogo' : 'jogos'}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                {data.playerScoresCount > 0
                  ? `Média ${data.avgPlayerScore} pts • Máx ${data.bestPlayerScore}`
                  : `${data.observationsCount} registros c/ notas`}
              </div>
            </div>
          </div>

          {/* Sub-abas */}
          <div className="plays-tabs-bar">
            <div className="tabs-buttons" style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setActiveSubTab('matches')}
                className="btn"
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.82rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: activeSubTab === 'matches' ? 'var(--accent)' : 'transparent',
                  color: activeSubTab === 'matches' ? '#fff' : 'var(--text-muted)',
                }}
              >
                <Dices size={14} />
                Partidas & Placar ({visibleRows.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('games')}
                className="btn"
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.82rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: activeSubTab === 'games' ? 'var(--accent)' : 'transparent',
                  color: activeSubTab === 'games' ? '#fff' : 'var(--text-muted)',
                }}
              >
                <Layers size={14} />
                Jogos Juntos ({data.gamesBreakdown.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('context')}
                className="btn"
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.82rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: activeSubTab === 'context' ? 'var(--accent)' : 'transparent',
                  color: activeSubTab === 'context' ? '#fff' : 'var(--text-muted)',
                }}
              >
                <Users size={14} />
                Grupos & Mesa ({data.coPlayersTogether.length})
              </button>
            </div>

            <div className="tab-counter" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {data.matchRecordsCount} {data.matchRecordsCount === 1 ? 'registro' : 'registros'} com {data.playerName}
            </div>
          </div>

          {/* Barra de Filtros da Sub-aba Partidas */}
          {activeSubTab === 'matches' && (
            <div className="plays-filters-bar">
              <div style={{ position: 'relative', flex: '1 1 200px', minWidth: '160px' }}>
                <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  className="search-input"
                  placeholder="Buscar jogo, observação, grupo ou jogador..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  style={{ paddingLeft: '2.2rem', width: '100%', height: '34px', fontSize: '0.82rem' }}
                />
              </div>

              <select
                className="search-input"
                style={{ minWidth: '105px', height: '34px', fontSize: '0.82rem' }}
                value={yearFilter}
                onChange={e => setYearFilter(e.target.value)}
                aria-label="Filtrar por ano"
              >
                <option value="todos">Todos Anos</option>
                {availableYears.map(yr => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>

              <select
                className="search-input"
                style={{ minWidth: '115px', height: '34px', fontSize: '0.82rem' }}
                value={monthFilter}
                onChange={e => setMonthFilter(e.target.value)}
                aria-label="Filtrar por mês"
              >
                <option value="todos">Todos Meses</option>
                {PLAY_MONTH_OPTIONS.map(mo => (
                  <option key={mo.value} value={mo.value}>{mo.label}</option>
                ))}
              </select>

              <select
                className="search-input"
                style={{ minWidth: '150px', height: '34px', fontSize: '0.82rem' }}
                value={gameFilter}
                onChange={e => setGameFilter(e.target.value)}
              >
                <option value="todos">Todos os Jogos ({data.gamesBreakdown.length})</option>
                {data.gamesBreakdown.map(g => (
                  <option key={g.gameKey} value={g.gameKey}>
                    {g.name} ({g.plays}x)
                  </option>
                ))}
              </select>

              <select
                className="search-input"
                style={{ minWidth: '125px', height: '34px', fontSize: '0.82rem' }}
                value={modalityFilter}
                onChange={e => setModalityFilter(e.target.value as any)}
              >
                <option value="todos">Mesa & Online</option>
                <option value="presencial">Presencial</option>
                <option value="digital">Digital</option>
              </select>

              <select
                className="search-input"
                style={{ minWidth: '150px', height: '34px', fontSize: '0.82rem' }}
                value={outcomeFilter}
                onChange={e => setOutcomeFilter(e.target.value as any)}
              >
                <option value="todos">Todos Resultados</option>
                <option value="player_wins">Vitórias de {data.playerName}</option>
                {!data.isSelf && <option value="user_wins">Suas Vitórias</option>}
                <option value="with_notes">Com Observações</option>
              </select>
            </div>
          )}

          {/* Conteúdo */}
          <div className="plays-content-area">
            {activeSubTab === 'matches' ? (
              visibleRows.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                  <Dices size={42} style={{ opacity: 0.35, marginBottom: '0.75rem' }} />
                  <p style={{ margin: 0 }}>Nenhuma interação encontrada para os filtros selecionados.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {visibleRows.map(row => {
                    const { match, playerEntry, playerWon, userWon } = row;
                    const players = Array.isArray(match.jogadores) ? match.jogadores : [];
                    return (
                      <div
                        key={`p-match-${match.id_partida}`}
                        className="glass-panel plays-match-card"
                        style={{
                          borderRadius: '12px',
                          background: 'rgba(30, 41, 59, 0.55)',
                          border: playerWon
                            ? '1px solid rgba(245, 158, 11, 0.35)'
                            : userWon
                              ? '1px solid rgba(16, 185, 129, 0.35)'
                              : '1px solid rgba(255, 255, 255, 0.08)',
                        }}
                      >
                        <div className="card-main-row" style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                        }}>
                          <div className="card-game-info" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: '1 1 240px' }}>
                            {match.jogo?.thumb ? (
                              <img
                                src={match.jogo.thumb}
                                alt={match.jogo.nm_jogo}
                                loading="lazy"
                                style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }}
                              />
                            ) : (
                              <div style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '8px',
                                background: 'rgba(255,255,255,0.06)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}>
                                <Dices size={22} color="var(--text-muted)" />
                              </div>
                            )}

                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#fff', wordBreak: 'break-word' }}>
                                  {match.jogo?.nm_jogo || 'Jogo Desconhecido'}
                                </h4>
                                {match.jogo?.link && (
                                  <a
                                    href={match.jogo.link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Abrir jogo na Ludopedia"
                                    style={{ color: 'var(--text-muted)', display: 'inline-flex' }}
                                  >
                                    <ExternalLink size={13} />
                                  </a>
                                )}
                                {match.qt_partidas > 1 && (
                                  <span style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: '5px',
                                    background: 'rgba(99, 102, 241, 0.2)',
                                    color: '#a5b4fc',
                                  }}>
                                    {match.qt_partidas}x partidas
                                  </span>
                                )}
                                {playerWon && (
                                  <span style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    padding: '1px 7px',
                                    borderRadius: '999px',
                                    background: 'rgba(245, 158, 11, 0.18)',
                                    color: '#fcd34d',
                                    border: '1px solid rgba(245, 158, 11, 0.35)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                  }}>
                                    <Trophy size={10} /> Vitória de {data.playerName}
                                  </span>
                                )}
                                {!data.isSelf && userWon && (
                                  <span style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    padding: '1px 7px',
                                    borderRadius: '999px',
                                    background: 'rgba(16, 185, 129, 0.18)',
                                    color: '#34d399',
                                    border: '1px solid rgba(16, 185, 129, 0.35)',
                                  }}>
                                    🏆 Você venceu
                                  </span>
                                )}
                              </div>

                              {Array.isArray(match.expansoes) && match.expansoes.length > 0 && (
                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '3px' }}>
                                  {match.expansoes.map(exp => (
                                    <span
                                      key={`p-exp-${match.id_partida}-${exp.id_jogo}`}
                                      style={{
                                        fontSize: '0.68rem',
                                        padding: '1px 5px',
                                        borderRadius: '4px',
                                        background: 'rgba(139, 92, 246, 0.16)',
                                        color: '#c4b5fd',
                                      }}
                                    >
                                      + {exp.nm_jogo}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Badges de Data, Duração, Modalidade, Grupo */}
                          <div className="card-meta-badges" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span className="retro-mini-pill">
                              <Calendar size={12} /> {formatMatchDate(match.dt_partida)}
                            </span>
                            <span className="retro-mini-pill" style={{ color: match.duracao ? '#38bdf8' : 'var(--text-muted)' }}>
                              <Clock size={12} /> {formatPlayDuration(match.duracao)}
                            </span>
                            <span className="retro-mini-pill" style={{ color: match.fl_digital === 1 ? '#ec4899' : '#10b981' }}>
                              {match.fl_digital === 1 ? <Monitor size={11} /> : <Home size={11} />}
                              {match.fl_digital === 1 ? 'Digital' : 'Presencial'}
                            </span>
                            {match.grupo?.nm_grupo && (
                              <span className="retro-mini-pill">
                                <MapPin size={11} /> {match.grupo.nm_grupo}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Observação específica do jogador selecionado */}
                        {playerEntry.observacao && (
                          <div className="player-obs-box" style={{
                            marginTop: '0.65rem',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '8px',
                            background: 'rgba(99, 102, 241, 0.1)',
                            border: '1px solid rgba(99, 102, 241, 0.25)',
                            fontSize: '0.8rem',
                            color: '#e0e7ff',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}>
                            <MessageSquare size={13} color="#a5b4fc" style={{ flexShrink: 0 }} />
                            <span>
                              <strong>Nota de {data.playerName}:</strong> {playerEntry.observacao}
                            </span>
                          </div>
                        )}

                        {/* Descrição geral da partida */}
                        {match.descricao && (
                          <div style={{
                            marginTop: '0.55rem',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '8px',
                            background: 'rgba(0, 0, 0, 0.22)',
                            borderLeft: '3px solid var(--accent)',
                            fontSize: '0.8rem',
                            color: 'var(--text-muted)',
                            fontStyle: 'italic',
                          }}>
                            "{match.descricao}"
                          </div>
                        )}

                        {/* Placar completo de todos os jogadores na partida */}
                        {players.length > 0 && (
                          <div style={{
                            marginTop: '0.75rem',
                            paddingTop: '0.65rem',
                            borderTop: '1px solid rgba(255, 255, 255, 0.07)',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))',
                            gap: '0.45rem',
                          }}>
                            {players.map((j, jIdx) => {
                              const isTarget = j.nome?.trim().toLowerCase() === data.playerName.toLowerCase();
                              const jWon = Number(j.fl_vencedor) === 1;
                              return (
                                <button
                                  key={`pm-${match.id_partida}-${j.id_partida_jogador}-${jIdx}`}
                                  type="button"
                                  className="plays-player-row player-chip-clickable"
                                  onClick={() => {
                                    if (!isTarget && j.nome?.trim()) {
                                      onSelectPlayer(j.nome.trim());
                                    }
                                  }}
                                  disabled={isTarget}
                                  title={isTarget ? data.playerName : `Ver interações com ${j.nome}`}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.45rem 0.65rem',
                                    borderRadius: '8px',
                                    background: isTarget
                                      ? 'rgba(99, 102, 241, 0.18)'
                                      : jWon
                                        ? 'rgba(245, 158, 11, 0.12)'
                                        : 'rgba(255, 255, 255, 0.03)',
                                    border: `1px solid ${
                                      isTarget
                                        ? 'rgba(99, 102, 241, 0.5)'
                                        : jWon
                                          ? 'rgba(245, 158, 11, 0.35)'
                                          : 'rgba(255, 255, 255, 0.06)'
                                    }`,
                                    cursor: isTarget ? 'default' : 'pointer',
                                    textAlign: 'left',
                                    fontFamily: 'inherit',
                                  }}
                                >
                                  <div style={{ minWidth: 0, flex: 1 }}>
                                    <div
                                      className="player-name"
                                      style={{
                                        fontSize: '0.82rem',
                                        fontWeight: isTarget || jWon ? 700 : 500,
                                        color: jWon ? '#fcd34d' : '#f8fafc',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      {j.nome}
                                    </div>
                                    {j.observacao && !isTarget && (
                                      <div style={{
                                        fontSize: '0.7rem',
                                        color: 'var(--text-muted)',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}>
                                        {j.observacao}
                                      </div>
                                    )}
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0, marginLeft: '6px' }}>
                                    {j.vl_pontos !== null && j.vl_pontos !== undefined && (
                                      <span className="player-pts-text" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#e2e8f0' }}>
                                        {j.vl_pontos} pts
                                      </span>
                                    )}
                                    {jWon && <Trophy size={14} color="#f59e0b" />}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : activeSubTab === 'games' ? (
              <div className="retro-drilldown-games-grid">
                {data.gamesBreakdown.map(g => {
                  const winRate = g.plays > 0 ? Math.round((g.playerWins / g.plays) * 100) : 0;
                  return (
                    <button
                      key={g.gameKey}
                      type="button"
                      className="retro-drilldown-game-card player-game-card-btn"
                      onClick={() => {
                        setGameFilter(g.gameKey);
                        setActiveSubTab('matches');
                      }}
                      title={`Clique para filtrar as partidas de ${g.name}`}
                      style={{ textAlign: 'left', fontFamily: 'inherit', width: '100%' }}
                    >
                      <div className="retro-drilldown-thumb">
                        {g.thumb ? (
                          <img src={g.thumb} alt={g.name} loading="lazy" />
                        ) : (
                          <Dices size={24} color="var(--text-muted)" />
                        )}
                      </div>
                      <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#f8fafc', lineHeight: 1.25 }}>
                            {g.name}
                          </h4>
                          <ChevronRight size={15} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          <span style={{ color: '#a5b4fc', fontWeight: 700 }}>
                            🎲 {g.plays} {g.plays === 1 ? 'partida' : 'partidas'}
                          </span>
                          <span>• ⏱ {formatPlayDuration(g.minutes)}</span>
                          <span style={{ color: '#fcd34d', fontWeight: 600 }}>
                            • 🏆 {g.playerWins} ({winRate}%)
                          </span>
                          {!data.isSelf && g.userWins > 0 && (
                            <span style={{ color: '#34d399', fontWeight: 600 }}>
                              • Você {g.userWins}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                          {g.bestPlayerScore !== null && (
                            <span>Recorde: <strong style={{ color: '#38bdf8' }}>{g.bestPlayerScore} pts</strong></span>
                          )}
                          {g.lastPlayedAt && (
                            <span>Última: {formatShortDate(g.lastPlayedAt)}</span>
                          )}
                        </div>

                        {g.expansions.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
                            {g.expansions.slice(0, 3).map(exp => (
                              <span
                                key={exp}
                                style={{
                                  fontSize: '0.67rem',
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  background: 'rgba(139, 92, 246, 0.16)',
                                  color: '#c4b5fd',
                                }}
                              >
                                + {exp}
                              </span>
                            ))}
                            {g.expansions.length > 3 && (
                              <span style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                                +{g.expansions.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Sub-aba Grupos & Outros Co-jogadores na Mesa */
              <div className="plays-charts-grid">
                <div className="glass-panel" style={{ padding: '1.15rem', background: 'rgba(255, 255, 255, 0.02)' }}>
                  <h3 style={{ fontSize: '1rem', margin: '0 0 0.85rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={17} color="#818cf8" />
                    Outros Jogadores nas Mesmas Partidas
                  </h3>
                  {data.coPlayersTogether.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
                      Vocês jogaram apenas em dupla ou sem outros participantes registrados.
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {data.coPlayersTogether.map(co => (
                        <button
                          key={co.name}
                          type="button"
                          onClick={() => onSelectPlayer(co.name)}
                          className="plays-player-row player-chip-clickable"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '10px',
                            background: 'rgba(255, 255, 255, 0.04)',
                            border: '1px solid rgba(255, 255, 255, 0.08)',
                            cursor: 'pointer',
                            textAlign: 'left',
                            fontFamily: 'inherit',
                            width: '100%',
                          }}
                          title={`Abrir interações com ${co.name}`}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                            {co.thumb ? (
                              <img src={co.thumb} alt={co.name} style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }} />
                            ) : (
                              <div style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                background: 'rgba(99, 102, 241, 0.25)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                color: '#c7d2fe',
                              }}>
                                {co.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <span className="player-name" style={{ fontSize: '0.88rem', fontWeight: 600, color: '#f8fafc' }}>
                              {co.name}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            <span>{co.plays} {co.plays === 1 ? 'mesa' : 'mesas'}</span>
                            <span style={{ color: '#fcd34d', fontWeight: 600 }}>🏆 {co.wins}</span>
                            <ChevronRight size={14} />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="glass-panel" style={{ padding: '1.15rem', background: 'rgba(255, 255, 255, 0.02)' }}>
                    <h3 style={{ fontSize: '1rem', margin: '0 0 0.85rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <MapPin size={17} color="#10b981" />
                      Grupos e Locais Frequentes
                    </h3>
                    {data.groupsBreakdown.length === 0 ? (
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
                        Nenhum grupo ou local registrado nas partidas com {data.playerName}.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {data.groupsBreakdown.map(grp => (
                          <div
                            key={grp.name}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '0.5rem 0.75rem',
                              borderRadius: '8px',
                              background: 'rgba(255, 255, 255, 0.04)',
                              border: '1px solid rgba(255, 255, 255, 0.07)',
                              fontSize: '0.85rem',
                            }}
                          >
                            <span>{grp.name}</span>
                            <strong style={{ color: '#34d399' }}>
                              {grp.plays} {grp.plays === 1 ? 'partida' : 'partidas'}
                            </strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {data.expansionsPlayed.length > 0 && (
                    <div className="glass-panel" style={{ padding: '1.15rem', background: 'rgba(255, 255, 255, 0.02)' }}>
                      <h3 style={{ fontSize: '1rem', margin: '0 0 0.85rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Sparkles size={17} color="#c084fc" />
                        Expansões Jogadas Juntos
                      </h3>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                        {data.expansionsPlayed.map(exp => (
                          <span
                            key={exp.name}
                            className="retro-trait-pill"
                            style={{ cursor: 'default' }}
                          >
                            <span>+ {exp.name}</span>
                            <strong>{exp.plays}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
