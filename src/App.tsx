import { useState, useMemo, useEffect, useCallback } from 'react';
import { Dices, Upload, Trash2, Search, Plus, Settings, DownloadCloud, FileSpreadsheet, PieChart, FileJson, Eye, EyeOff, Zap, X, Layers, Cloud, Sparkles, SlidersHorizontal, Menu, Compass } from 'lucide-react';
import { useAuth } from './contexts/AuthContext';
import { useCollection } from './hooks/useCollection';
import { useSleeveStock } from './hooks/useSleeveStock';
import { VirtualGameGrid } from './components/VirtualGameGrid';
import { AddGameModal } from './components/AddGameModal';
import { EditGameModal } from './components/EditGameModal';
import { GameDetailsModal } from './components/GameDetailsModal';
import { SettingsModal } from './components/SettingsModal';
import { BGGImportModal } from './components/BGGImportModal';
import { LudoImportModal } from './components/LudoImportModal';
import { ReportsModal } from './components/ReportsModal';
import { PlaysReportModal } from './components/PlaysReportModal';
import { HelpModal } from './components/HelpModal';
import { PlayedStatusChart } from './components/PlayedStatusChart';
import { SleevesStockTab } from './components/SleevesStockTab';
import { RetrospectivaTab } from './components/RetrospectivaTab';
import { RetrospectivaBetaTab } from './components/RetrospectivaBetaTab';
import { PlaysTab } from './components/PlaysTab';
import { PlayerProgressBadge } from './components/PlayerProgressBadge';
import { useLudopediaPlays } from './hooks/useLudopediaPlays';
import { WhoGoesModal } from './components/WhoGoesModal';
import type { GameData } from './types';
import { isGameInCollection } from './utils/sleeveUtils';
import { LoginScreen } from './components/LoginScreen';
import { ThemeToggle } from './components/ThemeToggle';
import './index.css';
import './components.css';

function App() {
  const { user, username: authUsername, loading: authLoading, signOut } = useAuth();

  const { 
    games, 
    columnMapping, 
    setColumnMapping, 
    isLoading, 
    ludoToken, 
    setLudoToken, 
    bggToken,
    setBggToken, 
    processExcelUpload, 
    fetchBGGCollection, 
    fetchLudoCollection, 
    syncPlayCounts,
    clearCollection, 
    exportToExcel, 
    exportToJson, 
    processJsonUpload, 
    addGame, 
    editGame, 
    deleteGame,
    updateGamesParallel,
    fetchBGGDataForGames, 
    fetchLudoDataForGames, 
    fetchComparaDataForGames,
    fetchSleevesForGames,
    enrichGamesMetadata,
    patchGamesBatch,
    isBatchUpdating,
    batchProgress,
    updatingGameIds,
    cancelBatchUpdate,
  } = useCollection(user);

  const {
    stock: sleeveStock,
    addStockItem,
    updateStockItem,
    deleteStockItem,
    adjustQuantity,
    deductStockBatch,
    setStock: setSleeveStock,
  } = useSleeveStock(user);

  const [activeMainTab, setActiveMainTab] = useState<'collection' | 'sleeves' | 'plays' | 'retrospective' | 'retrospective-beta'>('collection');

  const {
    matches: ludoMatches,
    meProfile: ludoMeProfile,
    isLoading: isLoadingLudoPlays,
    loadingProgress: ludoPlaysProgress,
    error: ludoPlaysError,
    lastSyncedAt: ludoPlaysLastSyncedAt,
    syncPlays: syncLudoPlays,
  } = useLudopediaPlays({
    userId: user?.id,
    ludoToken,
    onSyncPlayCounts: syncPlayCounts,
  });

  const totalPlaysBadgeCount = useMemo(
    () => ludoMatches.reduce((acc, m) => acc + Math.max(1, Number(m.qt_partidas || 1)), 0),
    [ludoMatches]
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [typeFilter, setTypeFilter] = useState('Todos');
  const [playedFilter, setPlayedFilter] = useState<'Todos' | 'Jogados' | 'Não Jogados'>('Todos');
  const [sealedFilter, setSealedFilter] = useState<'Todos' | 'Lacrados' | 'Abertos'>('Todos');
  const [rankFilter, setRankFilter] = useState('Todos');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isBGGModalOpen, setIsBGGModalOpen] = useState(false);
  const [isLudoModalOpen, setIsLudoModalOpen] = useState(false);
  const [isReportsModalOpen, setIsReportsModalOpen] = useState(false);
  const [isPlaysReportOpen, setIsPlaysReportOpen] = useState(false);
  const [isWhoGoesOpen, setIsWhoGoesOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<GameData | null>(null);
  const [viewingGame, setViewingGame] = useState<GameData | null>(null);
  
  // Mantém os dados da modal de detalhes sempre em sincronia com o estado global da coleção
  const activeViewingGame = useMemo(() => {
    if (!viewingGame) return null;
    return games.find(g => g.id === viewingGame.id) || viewingGame;
  }, [viewingGame, games]);
  const [selectedGameIds, setSelectedGameIds] = useState<Set<string>>(new Set());
  const [showFinancials, setShowFinancials] = useState(true);
  const username = authUsername || (user?.email ? user.email.split('@')[0] : '');
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isMobileHeaderMenuOpen, setIsMobileHeaderMenuOpen] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  const activeFiltersCount = [
    statusFilter !== 'Todos',
    typeFilter !== 'Todos',
    playedFilter !== 'Todos',
    sealedFilter !== 'Todos',
    rankFilter !== 'Todos',
    sortBy !== 'name' || sortOrder !== 'asc',
  ].filter(Boolean).length;

  const handleLogout = async () => {
    try {
      localStorage.removeItem('boardgame_manager_username');
    } catch {}
    await signOut();
  };

  useEffect(() => {
    if (username) {
      try {
        if (!localStorage.getItem('boardgame_manager_help_seen')) {
          setIsHelpModalOpen(true);
          localStorage.setItem('boardgame_manager_help_seen', 'true');
        }
      } catch {}
    }
  }, [username]);

  // Callbacks estáveis para isolar re-renderizações na grade
  const toggleSelection = useCallback((id: string) => {
    setSelectedGameIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleEditGame = useCallback((game: GameData) => {
    setEditingGame(game);
  }, []);

  const handleClickDetails = useCallback((game: GameData) => {
    setViewingGame(game);
  }, []);

  const selectAll = () => {
    setSelectedGameIds(new Set(filteredGames.map(g => g.id)));
  };

  const deselectAll = () => {
    setSelectedGameIds(new Set());
  };

  const handleUpdateSelected = async (api: 'parallel' | 'bgg' | 'ludo' | 'compara') => {
    if (selectedGameIds.size === 0) return;
    const selectedGames = games.filter(g => selectedGameIds.has(g.id));
    if (api === 'parallel') {
      await updateGamesParallel(selectedGames);
    } else if (api === 'bgg') {
      await fetchBGGDataForGames(selectedGames);
    } else if (api === 'ludo') {
      await fetchLudoDataForGames(selectedGames);
    } else if (api === 'compara') {
      await fetchComparaDataForGames(selectedGames);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      // Reset input so the same file can be re-uploaded
      e.target.value = '';
      try {
        await processExcelUpload(file);
      } catch (error) {
        alert('Erro ao processar arquivo. Certifique-se de que é uma planilha válida.');
      }
    }
  };

  const handleJsonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      e.target.value = '';
      try {
        await processJsonUpload(file, setSleeveStock);
      } catch (error) {
        alert('Erro ao processar arquivo. Certifique-se de que é um JSON válido exportado pelo sistema.');
      }
    }
  };

  // Helper para normalizar o tipo
  const normalizeType = (typeStr?: string) => {
    const lower = String(typeStr || '').toLowerCase().trim();
    if (lower.includes('expans') || lower.includes('expansion')) return 'Expansão';
    if (lower.includes('promo')) return 'Promo';
    if (lower.includes('base') || lower.includes('jogo base')) return 'Base';
    if (lower.includes('acess') || lower.includes('accessory') || lower.includes('acessório')) return 'Acessório';
    return typeStr || 'Outros';
  };

  // Extrair lista de status únicos
  const availableStatuses = useMemo(() => {
    const statuses = new Set(games.map(g => g.status));
    return ['Todos', ...Array.from(statuses)];
  }, [games]);

  // Extrair lista de tipos únicos
  const availableTypes = useMemo(() => {
    const types = new Set(games.map(g => normalizeType(g.type)));
    return ['Todos', ...Array.from(types)];
  }, [games]);

  // Filtrar e ordenar jogos
  const filteredGames = useMemo(() => {
    const filtered = games.filter(game => {
      const matchesSearch = String(game.name || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === 'Todos' || game.status === statusFilter;
      const gameNormalizedType = normalizeType(game.type);
      const matchesType = typeFilter === 'Todos' || gameNormalizedType === typeFilter;
      
      let matchesRank = true;
      if (rankFilter === 'Top 100') matchesRank = game.rank ? game.rank <= 100 : false;
      else if (rankFilter === 'Top 500') matchesRank = game.rank ? game.rank <= 500 : false;
      else if (rankFilter === 'Top 1000') matchesRank = game.rank ? game.rank <= 1000 : false;
      else if (rankFilter === 'Com Ranking') matchesRank = !!game.rank;

      const matchesPlayed = 
        playedFilter === 'Todos' ||
        (playedFilter === 'Jogados' && Boolean(game.isPlayed)) ||
        (playedFilter === 'Não Jogados' && !game.isPlayed);

      const matchesSealed =
        sealedFilter === 'Todos' ||
        (sealedFilter === 'Lacrados' && Boolean(game.isSealed)) ||
        (sealedFilter === 'Abertos' && !game.isSealed);

      return matchesSearch && matchesStatus && matchesType && matchesRank && matchesPlayed && matchesSealed;
    });

    return filtered.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'name':
          comparison = String(a.name || '').localeCompare(String(b.name || ''));
          break;
        case 'added_date':
          // Extrair timestamp do ID (ex: bgg-123-171829123-0 ou local-0-171829123)
          const getTime = (id: string) => {
            const parts = id.split('-');
            const timestampPart = parts.length >= 3 ? parts[parts.length - 2] : '0';
            return parseInt(timestampPart) || 0;
          };
          comparison = getTime(a.id) - getTime(b.id);
          break;
        case 'weight':
          comparison = (a.weight || 0) - (b.weight || 0);
          break;
        case 'spend':
          const spendA = typeof a.spend === 'string' ? parseFloat(String(a.spend).replace(',', '.')) : Number(a.spend);
          const spendB = typeof b.spend === 'string' ? parseFloat(String(b.spend).replace(',', '.')) : Number(b.spend);
          comparison = (isNaN(spendA) ? 0 : spendA) - (isNaN(spendB) ? 0 : spendB);
          break;
        case 'value':
          const valA = typeof a.value === 'string' ? parseFloat(String(a.value).replace(',', '.')) : Number(a.value);
          const valB = typeof b.value === 'string' ? parseFloat(String(b.value).replace(',', '.')) : Number(b.value);
          comparison = (isNaN(valA) ? 0 : valA) - (isNaN(valB) ? 0 : valB);
          break;
        case 'rank':
          comparison = (a.rank || 999999) - (b.rank || 999999);
          break;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
  }, [games, searchTerm, statusFilter, typeFilter, rankFilter, playedFilter, sealedFilter, sortBy, sortOrder]);

  useEffect(() => {
    // Limpar seleção quando a lista muda
    setSelectedGameIds(new Set());
  }, [filteredGames]);

  // Totais financeiros
  const totals = useMemo(() => {
    return games.reduce((acc, game) => {
      const spendNum = typeof game.spend === 'string' ? parseFloat(String(game.spend).replace(',', '.')) : Number(game.spend);
      const valueNum = typeof game.value === 'string' ? parseFloat(String(game.value).replace(',', '.')) : Number(game.value);
      const soldNum = typeof game.soldValue === 'string' ? parseFloat(String(game.soldValue).replace(',', '.')) : Number(game.soldValue);

      const isOwned = String(game.status || '').toLowerCase().includes('coleção') || String(game.status || '').toLowerCase().includes('sim');
      const isSold = String(game.status || '').toLowerCase().includes('vendido');

      if (!isNaN(spendNum)) acc.totalGasto += spendNum;

      if (isOwned) {
        acc.totalInCollection += 1;
        if (!isNaN(valueNum)) acc.valorColecao += valueNum;
      }
      
      if (isSold) {
        acc.totalSold += 1;
        if (!isNaN(soldNum)) acc.totalVendido += soldNum;
        if (!isNaN(spendNum)) acc.gastoVendido += spendNum;
      }
      return acc;
    }, { totalGasto: 0, valorColecao: 0, totalVendido: 0, totalInCollection: 0, totalSold: 0, gastoVendido: 0 });
  }, [games]);

  if (authLoading || (isLoading && user)) {
    return (
      <div className="app-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--bg-color)' }}>
        <div className="glass-panel animate-fade-in" style={{ textAlign: 'center', padding: '2.5rem 3rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', borderRadius: '16px' }}>
          <Dices size={40} color="var(--primary-color, #6366f1)" style={{ animation: 'spin 2s linear infinite' }} />
          <div>
            <h3 style={{ margin: '0 0 0.25rem 0', color: '#fff' }}>Carregando sua coleção...</h3>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.85rem' }}>Sincronizando dados com o Supabase Cloud</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <>
    {isBatchUpdating && batchProgress && (
      <div className="glass-panel animate-fade-in batch-progress-toast" style={{
        position: 'fixed', 
        bottom: '2rem', 
        right: '2rem', 
        zIndex: 9999, 
        padding: '1.25rem 1.5rem', 
        width: 'min(450px, calc(100vw - 2rem))',
        boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
        border: '1px solid rgba(99, 102, 241, 0.4)',
        background: 'rgba(15, 23, 42, 0.94)',
        backdropFilter: 'blur(16px)',
        borderRadius: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
            <Dices size={24} color="var(--accent)" style={{ animation: 'spin 3s linear infinite', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {batchProgress.currentGameName}
              </h3>
              <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.78rem' }}>
                {batchProgress.activeApi} • {batchProgress.current}/{batchProgress.total} ({batchProgress.percentage}%)
              </p>
            </div>
          </div>
          <button 
            onClick={cancelBatchUpdate}
            className="btn"
            style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', borderColor: 'rgba(239, 68, 68, 0.4)', color: '#f87171', flexShrink: 0 }}
          >
            <X size={13} /> Cancelar
          </button>
        </div>

        <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
          <div style={{
            width: `${batchProgress.percentage}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #6366f1, #ec4899)',
            borderRadius: '3px',
            transition: 'width 0.3s ease'
          }} />
        </div>
      </div>
    )}
    <div className="app-container animate-fade-in">
      <header className="header glass-panel header-panel">
        <div className="header-top-row">
          <div className="header-logo-wrap">
            <img src="/logo.png" alt="Boardgame Manager Logo" className="app-logo" />
          </div>
          
          <div className="header-user-controls">
            <PlayerProgressBadge
              matches={ludoMatches}
              ludoToken={ludoToken}
              isLoading={isLoadingLudoPlays}
              onOpenSettings={() => setIsSettingsModalOpen(true)}
            />
            <span 
              className="cloud-badge"
              title="Coleção e estoque sincronizados na nuvem Supabase (ControleBG)" 
            >
              <Cloud size={14} /> <span className="cloud-badge-text">Nuvem Conectada</span>
            </span>
            <span className="header-username" style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Olá, <strong>{username}</strong>
            </span>
            <ThemeToggle />
            <button className="btn" onClick={handleLogout} style={{ padding: '0.4rem 0.7rem', fontSize: '0.8rem', borderColor: 'rgba(239, 68, 68, 0.3)', color: '#ef4444' }}>
              Sair
            </button>
          </div>
        </div>

        {/* Barra rápida exclusiva para mobile (< 768px) */}
        <div className="header-mobile-bar">
          <button className="btn btn-primary" onClick={() => setIsAddModalOpen(true)} title="Adicionar um novo jogo manualmente à coleção">
            <Plus size={15} /> Novo Jogo
          </button>
          <button className="btn" onClick={() => setIsWhoGoesOpen(true)} title="Sortear quem começa a partida (Quem vai ?)">
            <Dices size={15} /> Quem vai ?
          </button>
          <button
            type="button"
            className="btn header-mobile-menu-btn"
            onClick={() => setIsMobileHeaderMenuOpen(prev => !prev)}
            aria-expanded={isMobileHeaderMenuOpen}
            aria-label="Abrir menu de ações"
            style={isMobileHeaderMenuOpen ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
          >
            {isMobileHeaderMenuOpen ? <X size={16} /> : <Menu size={16} />}
            <span>{isMobileHeaderMenuOpen ? 'Fechar' : 'Menu'}</span>
          </button>
        </div>
        
        <div className={`header-actions ${isMobileHeaderMenuOpen ? 'mobile-open' : ''}`}>
          {/* Ações Básicas */}
          <div className="header-actions-group">
            <button className="btn btn-primary header-desktop-only" onClick={() => setIsAddModalOpen(true)} title="Adicionar um novo jogo manualmente à coleção" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}>
              <Plus size={16} /> Novo Jogo
            </button>
            <button className="btn header-desktop-only" onClick={() => setIsWhoGoesOpen(true)} title="Sortear quem começa a partida (Quem vai ?)" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}>
              <Dices size={16} /> Quem vai ?
            </button>
            <button className="btn" onClick={() => { setIsReportsModalOpen(true); setIsMobileHeaderMenuOpen(false); }} title="Visualizar gráficos e estatísticas da sua coleção" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem', background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' }}>
              <PieChart size={16} /> Estatísticas
            </button>
            <button className="btn" onClick={() => { setIsSettingsModalOpen(true); setIsMobileHeaderMenuOpen(false); }} title="Ajustar configurações e mapeamento de colunas" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}>
              <Settings size={16} /> Configurações
            </button>
          </div>

          <div style={{width: '1px', height: '24px', background: 'rgba(255,255,255,0.1)', margin: '0 0.35rem'}} className="divider" />

          {/* Importações */}
          <div className="header-actions-group">
            <button className="btn" onClick={() => { setIsBGGModalOpen(true); setIsMobileHeaderMenuOpen(false); }} title="Importar do BGG" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}>
              <DownloadCloud size={16} /> BGG
            </button>
            <button className="btn" onClick={() => { setIsLudoModalOpen(true); setIsMobileHeaderMenuOpen(false); }} title="Importar da Ludopedia" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}>
              <DownloadCloud size={16} /> Ludopedia
            </button>
            <button className="btn" onClick={() => { document.getElementById('excel-upload')?.click(); setIsMobileHeaderMenuOpen(false); }} title="Importar do Excel" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}>
              <Upload size={16} /> Excel
            </button>
            <input id="excel-upload" type="file" accept=".xlsx, .xls, .csv" onChange={handleFileUpload} style={{display: 'none'}} />
            <button className="btn" onClick={() => { document.getElementById('json-upload')?.click(); setIsMobileHeaderMenuOpen(false); }} title="Importar JSON" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}>
              <FileJson size={16} /> JSON
            </button>
            <input id="json-upload" type="file" accept=".json" onChange={handleJsonUpload} style={{display: 'none'}} />
          </div>

          {games.length > 0 && (
            <>
              <div style={{width: '1px', height: '24px', background: 'rgba(255,255,255,0.1)', margin: '0 0.35rem'}} className="divider" />
              
              {/* Exportações & Danger */}
              <div className="header-actions-group">
                <button className="btn" onClick={() => { exportToExcel(sleeveStock); setIsMobileHeaderMenuOpen(false); }} title="Exportar para Excel" style={{padding: '0.5rem 0.75rem', fontSize: '0.85rem'}}>
                  <FileSpreadsheet size={16} /> <span className="header-mobile-only-label">Exp. Excel</span>
                </button>
                <button className="btn" onClick={() => { exportToJson(sleeveStock); setIsMobileHeaderMenuOpen(false); }} title="Exportar Backup JSON" style={{padding: '0.5rem 0.75rem', fontSize: '0.85rem'}}>
                  <FileJson size={16} /> <span className="header-mobile-only-label">Backup JSON</span>
                </button>
                <button className="btn" onClick={() => { clearCollection(); setIsMobileHeaderMenuOpen(false); }} title="Limpar Coleção Local" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)', marginLeft: '0.25rem' }}>
                  <Trash2 size={16} /> <span className="header-mobile-only-label">Limpar Tudo</span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Navegação por Abas: Coleção de Jogos, Estoque de Sleeves & Retrospectiva */}
      <div className="main-tab-nav animate-fade-in">
        <button
          className={`main-tab-btn ${activeMainTab === 'collection' ? 'active' : ''}`}
          onClick={() => setActiveMainTab('collection')}
        >
          <Dices size={18} />
          <span>Coleção de Jogos</span>
          <span className="tab-badge">{games.length}</span>
        </button>
        <button
          className={`main-tab-btn ${activeMainTab === 'sleeves' ? 'active' : ''}`}
          onClick={() => setActiveMainTab('sleeves')}
        >
          <Layers size={18} />
          <span>Estoque de Sleeves</span>
          <span className="tab-badge">
            {sleeveStock.reduce((acc, s) => acc + (Number(s.quantity) || 0), 0)}
          </span>
        </button>
        <button
          className={`main-tab-btn ${activeMainTab === 'plays' ? 'active' : ''}`}
          onClick={() => setActiveMainTab('plays')}
        >
          <Dices size={18} />
          <span>Partidas</span>
          <span className="tab-badge">{totalPlaysBadgeCount}</span>
        </button>
        <button
          className={`main-tab-btn ${activeMainTab === 'retrospective' ? 'active' : ''}`}
          onClick={() => setActiveMainTab('retrospective')}
        >
          <Sparkles size={18} />
          <span>Retrospectiva</span>
          <span className="tab-badge">{new Date().getFullYear()}</span>
        </button>
        <button
          className={`main-tab-btn ${activeMainTab === 'retrospective-beta' ? 'active' : ''}`}
          onClick={() => setActiveMainTab('retrospective-beta')}
        >
          <Compass size={18} />
          <span>Retrospectiva</span>
          <span className="tab-badge">Beta</span>
        </button>
      </div>

      <main>
        {activeMainTab === 'retrospective-beta' ? (
          <RetrospectivaBetaTab
            userId={user?.id}
            username={username}
            games={games}
            ludoToken={ludoToken}
            isBatchUpdating={isBatchUpdating}
            onBackToCollection={() => setActiveMainTab('collection')}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
            onClickGameDetails={handleClickDetails}
            onSyncPlayCounts={syncPlayCounts}
            onPatchGamesBatch={patchGamesBatch}
            onFetchSleeves={fetchSleevesForGames}
            onEnrichMetadata={(targetGames) => enrichGamesMetadata(targetGames, { includeLudopedia: true })}
          />
        ) : activeMainTab === 'retrospective' ? (
          <RetrospectivaTab
            userId={user?.id}
            username={username}
            games={games}
            ludoToken={ludoToken}
            isBatchUpdating={isBatchUpdating}
            batchProgress={batchProgress}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
            onClickGameDetails={handleClickDetails}
            onSyncPlayCounts={syncPlayCounts}
            onPatchGamesBatch={patchGamesBatch}
            onEnrichMetadata={(targetGames) => enrichGamesMetadata(targetGames, { includeLudopedia: true })}
          />
        ) : activeMainTab === 'plays' ? (
          <PlaysTab
            matches={ludoMatches}
            games={games}
            meProfile={ludoMeProfile}
            username={username}
            ludoToken={ludoToken}
            isLoading={isLoadingLudoPlays}
            loadingProgress={ludoPlaysProgress}
            error={ludoPlaysError}
            lastSyncedAt={ludoPlaysLastSyncedAt}
            onSyncPlays={syncLudoPlays}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
            onClickGameDetails={handleClickDetails}
          />
        ) : activeMainTab === 'sleeves' ? (
          <SleevesStockTab
            games={games.filter(isGameInCollection)}
            stock={sleeveStock}
            onAddStockItem={addStockItem}
            onUpdateStockItem={updateStockItem}
            onDeleteStockItem={deleteStockItem}
            onAdjustQuantity={adjustQuantity}
            onClickGameDetails={handleClickDetails}
            onFetchSleeves={fetchSleevesForGames}
            isFetchingSleeves={isBatchUpdating}
            fetchProgress={batchProgress}
            onCancelFetchSleeves={cancelBatchUpdate}
            onDeductSleeveStock={deductStockBatch}
            onUpdateGameSleeves={(gameId, cardSleeves, extraUpdates) => {
              const updates: Partial<GameData> = { ...extraUpdates };
              if (cardSleeves !== undefined) {
                updates.cardSleeves = cardSleeves;
              }
              editGame(gameId, updates);
            }}
          />
        ) : games.length === 0 ? (
          <div className="glass-panel" style={{textAlign: 'center', padding: '6rem 2rem'}}>
            <Dices size={64} color="var(--text-muted)" style={{opacity: 0.5, margin: '0 auto 1.5rem'}} />
            <h2 style={{fontSize: '1.5rem', marginBottom: '0.5rem'}}>Sua Coleção está Vazia</h2>
            <p style={{color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto 2rem'}}>
              Faça o upload da sua planilha Excel contendo os dados da sua coleção para começar. As colunas esperadas são: <strong>jogos</strong>, <strong>status</strong>, <strong>tipo</strong>, <strong>valor</strong> (pago) e opcionalmente <strong>valor mercado</strong>.
            </p>
            <label className="btn btn-primary" style={{cursor: 'pointer', fontSize: '1.1rem', padding: '1rem 2rem'}}>
              <Upload size={20} />
              Selecione o Arquivo Excel
              <input type="file" accept=".xlsx, .xls, .csv" onChange={handleFileUpload} style={{display: 'none'}} />
            </label>
          </div>
        ) : (
          <>
            {/* Painel de Resumo Financeiro Refatorado com CSS Grid (5 colunas desktop) */}
            <div className="glass-panel financial-summary-grid">
              <button 
                onClick={() => setShowFinancials(!showFinancials)} 
                className="btn" 
                style={{position: 'absolute', top: '0.75rem', right: '1rem', padding: '0.5rem', background: 'transparent', border: 'none', boxShadow: 'none'}}
                title={showFinancials ? "Ocultar Totais Financeiros" : "Exibir Totais Financeiros"}
              >
                {showFinancials ? <EyeOff size={20} color="var(--text-muted)" /> : <Eye size={20} color="var(--text-muted)" />}
              </button>
              
              <div className="stat-box">
                <div style={{color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '0.5rem'}}>Total de Jogos</div>
                <div style={{fontSize: '2rem', fontWeight: 700}}>{games.length}</div>
                <div style={{fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem', display: 'flex', justifyContent: 'space-between'}}>
                  <span>Coleção: <strong style={{color: 'var(--text-main)'}}>{totals.totalInCollection}</strong></span>
                  <span>Vendido: <strong style={{color: 'var(--text-main)'}}>{totals.totalSold}</strong></span>
                </div>
              </div>

              <div className="stat-box">
                <div style={{color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '0.5rem'}}>Total Gasto</div>
                <div style={{fontSize: '2rem', fontWeight: 700, color: '#f87171'}}>
                  {showFinancials ? totals.totalGasto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'R$ •••••'}
                </div>
              </div>

              <div className="stat-box">
                <div style={{color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '0.5rem'}}>Valor da Coleção</div>
                <div style={{fontSize: '2rem', fontWeight: 700, color: '#34d399'}}>
                  {showFinancials ? totals.valorColecao.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'R$ •••••'}
                </div>
              </div>

              <div className="stat-box">
                <div style={{color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '0.5rem'}}>Valor Vendido</div>
                <div style={{fontSize: '2rem', fontWeight: 700, color: '#60a5fa'}}>
                  {showFinancials ? totals.totalVendido.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'R$ •••••'}
                </div>
              </div>

              <div className="stat-box">
                <div style={{color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '0.5rem'}}>Lucro (Vendidos)</div>
                <div style={{fontSize: '2rem', fontWeight: 700, color: (totals.totalVendido - totals.gastoVendido) >= 0 ? '#10b981' : '#ef4444'}}>
                  {showFinancials ? (totals.totalVendido - totals.gastoVendido).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'R$ •••••'}
                </div>
              </div>
            </div>

            {/* Dashboard Analítico: Rastreamento de Partidas (Base vs Expansões x Jogado vs Não Jogado) */}
            <PlayedStatusChart 
              games={filteredGames} 
              onOpenPlaysReport={() => setIsPlaysReportOpen(true)}
            />

            {selectedGameIds.size > 0 && (
              <div className="glass-panel" style={{padding: '1rem', marginBottom: '2rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap'}}>
                <span style={{fontWeight: 'bold', marginRight: '0.5rem'}}>{selectedGameIds.size} jogos selecionados</span>
                <button 
                  className="btn btn-primary" 
                  onClick={() => handleUpdateSelected('parallel')}
                  title="Atualizar via BGG, Ludopedia e Compara Jogos simultaneamente em paralelo"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #a855f7)', borderColor: 'transparent' }}
                  disabled={isBatchUpdating}
                >
                  <Zap size={18} /> Atualização Paralela Completa
                </button>
                <button className="btn" onClick={() => handleUpdateSelected('bgg')} disabled={isBatchUpdating}>
                  <DownloadCloud size={16} /> BGG
                </button>
                <button className="btn" onClick={() => handleUpdateSelected('ludo')} disabled={isBatchUpdating}>
                  <DownloadCloud size={16} /> Ludopedia
                </button>
                <button className="btn" onClick={() => handleUpdateSelected('compara')} disabled={isBatchUpdating}>
                  <DownloadCloud size={16} /> Compara Jogos
                </button>
              </div>
            )}

            <div className="filters-bar glass-panel">
              <div className="filters-mobile-top">
                <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem', flexGrow: 1, position: 'relative', minWidth: 0}}>
                  <Search size={18} color="var(--text-muted)" style={{position: 'absolute', left: '0.85rem', pointerEvents: 'none'}} />
                  <input
                    type="text"
                    className="search-input"
                    placeholder="Buscar jogo pelo nome..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    style={{paddingLeft: '2.4rem', width: '100%'}}
                  />
                </div>
                <button
                  type="button"
                  className="btn filters-mobile-toggle"
                  onClick={() => setIsMobileFiltersOpen(v => !v)}
                  style={isMobileFiltersOpen || activeFiltersCount > 0 ? { borderColor: 'var(--accent)', color: '#a5b4fc' } : undefined}
                >
                  <SlidersHorizontal size={15} />
                  <span>Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
                </button>
              </div>

              <div className={`filters-collapsible ${isMobileFiltersOpen ? 'mobile-open' : ''}`}>
                <div className="filters-selection-btns">
                  <button className="btn" onClick={selectAll} style={{fontSize: '0.9rem'}}>Selecionar Todos</button>
                  <button className="btn" onClick={deselectAll} style={{fontSize: '0.9rem'}}>Limpar Seleção</button>
                </div>
                <div className="filters-dropdowns-grid">
                  <select
                    className="search-input"
                    style={{minWidth: '130px'}}
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                  >
                    {availableStatuses.map(status => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                  <select
                    className="search-input"
                    style={{minWidth: '130px'}}
                    value={typeFilter}
                    onChange={e => setTypeFilter(e.target.value)}
                  >
                    {availableTypes.map(t => (
                      <option key={t} value={t}>{t === 'Todos' ? 'Tipo: Todos' : t}</option>
                    ))}
                  </select>
                  <select
                    className="search-input"
                    style={{minWidth: '140px'}}
                    value={playedFilter}
                    onChange={e => setPlayedFilter(e.target.value as 'Todos' | 'Jogados' | 'Não Jogados')}
                  >
                    <option value="Todos">Partidas: Todos</option>
                    <option value="Jogados">Jogados</option>
                    <option value="Não Jogados">Não Jogados</option>
                  </select>
                  <select
                    className="search-input"
                    style={{minWidth: '140px'}}
                    value={sealedFilter}
                    onChange={e => setSealedFilter(e.target.value as 'Todos' | 'Lacrados' | 'Abertos')}
                  >
                    <option value="Todos">Lacre: Todos</option>
                    <option value="Lacrados">📦 Lacrados</option>
                    <option value="Abertos">Abertos</option>
                  </select>
                  <select
                    className="search-input"
                    style={{minWidth: '130px'}}
                    value={rankFilter}
                    onChange={e => setRankFilter(e.target.value)}
                  >
                    <option value="Todos">Rank: Todos</option>
                    <option value="Top 100">Top 100</option>
                    <option value="Top 500">Top 500</option>
                    <option value="Top 1000">Top 1000</option>
                    <option value="Com Ranking">Com Ranking</option>
                  </select>
                  <select
                    className="search-input"
                    style={{minWidth: '150px'}}
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value)}
                  >
                    <option value="name">Nome</option>
                    <option value="rank">Ranking</option>
                    <option value="added_date">Data de Adição</option>
                    <option value="weight">Peso (Complexidade)</option>
                    <option value="spend">Preço Pago</option>
                    <option value="value">Valor Mercado</option>
                  </select>
                  <select
                    className="search-input"
                    style={{minWidth: '100px'}}
                    value={sortOrder}
                    onChange={e => setSortOrder(e.target.value as 'asc' | 'desc')}
                  >
                    <option value="asc">Crescente</option>
                    <option value="desc">Decrescente</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Renderização Virtualizada de Alta Performance */}
            <VirtualGameGrid
              games={filteredGames}
              selectedGameIds={selectedGameIds}
              updatingGameIds={updatingGameIds}
              onEditGame={handleEditGame}
              onClickDetails={handleClickDetails}
              onRefreshGame={(game) => updateGamesParallel([game])}
              onToggleSelect={toggleSelection}
            />

            {filteredGames.length === 0 && (
              <div className="glass-panel" style={{textAlign: 'center', padding: '3rem', color: 'var(--text-muted)'}}>
                Nenhum jogo encontrado com os filtros atuais.
              </div>
            )}
          </>
        )}
      </main>
    </div>

    {/* Modais fora do container animado para que position:fixed funcione em relação ao viewport */}
    <GameDetailsModal
      game={activeViewingGame}
      isOpen={activeViewingGame !== null}
      onClose={() => setViewingGame(null)}
      onEdit={setEditingGame}
      onRefresh={(game) => updateGamesParallel([game])}
      onSaveSleeveInfo={(id, info) => editGame(id, info)}
      isUpdating={activeViewingGame ? updatingGameIds.has(activeViewingGame.id) : false}
      sleeveStock={sleeveStock}
      onDeductSleeveStock={deductStockBatch}
    />

    <AddGameModal
      isOpen={isAddModalOpen}
      onClose={() => setIsAddModalOpen(false)}
      onAdd={addGame}
      ludoToken={ludoToken}
      bggToken={bggToken}
    />

    <EditGameModal
      game={editingGame}
      isOpen={editingGame !== null}
      onClose={() => setEditingGame(null)}
      onSave={editGame}
      onDelete={deleteGame}
      onRefreshBGG={(game) => updateGamesParallel([game])}
      onRefreshLudo={(game) => fetchLudoDataForGames([game])}
      bggToken={bggToken}
      ludoToken={ludoToken}
      sleeveStock={sleeveStock}
      onDeductSleeveStock={deductStockBatch}
    />

    <SettingsModal
      isOpen={isSettingsModalOpen}
      onClose={() => setIsSettingsModalOpen(false)}
      mapping={columnMapping}
      onSave={setColumnMapping}
      ludoToken={ludoToken}
      setLudoToken={setLudoToken}
      bggToken={bggToken}
      setBggToken={setBggToken}
      onOpenHelp={() => {
        setIsSettingsModalOpen(false);
        setIsHelpModalOpen(true);
      }}
    />

    <BGGImportModal
      isOpen={isBGGModalOpen}
      onClose={() => setIsBGGModalOpen(false)}
      onImport={fetchBGGCollection}
    />

    <LudoImportModal
      isOpen={isLudoModalOpen}
      onClose={() => setIsLudoModalOpen(false)}
      onImport={fetchLudoCollection}
      hasToken={!!ludoToken}
    />

    <ReportsModal
      isOpen={isReportsModalOpen}
      onClose={() => setIsReportsModalOpen(false)}
      games={games}
      onOpenPlaysReport={() => {
        setIsReportsModalOpen(false);
        setIsPlaysReportOpen(true);
      }}
    />

    <PlaysReportModal
      isOpen={isPlaysReportOpen}
      onClose={() => setIsPlaysReportOpen(false)}
      ludoToken={ludoToken}
      username={username}
      onOpenSettings={() => {
        setIsPlaysReportOpen(false);
        setIsSettingsModalOpen(true);
      }}
      games={games}
      onSyncPlayCounts={syncPlayCounts}
    />

    <HelpModal
      isOpen={isHelpModalOpen}
      onClose={() => setIsHelpModalOpen(false)}
    />

    <WhoGoesModal
      isOpen={isWhoGoesOpen}
      onClose={() => setIsWhoGoesOpen(false)}
    />
  </>
  );
}


export default App;

