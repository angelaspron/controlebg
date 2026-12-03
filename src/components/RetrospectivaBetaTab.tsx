import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  Calendar,
  Eye,
  EyeOff,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Sparkles,
} from 'lucide-react';
import type {
  GameData,
  LudopediaMatch,
  LudopediaMeProfile,
  LudopediaWishlistItem,
  RetrospectiveDrilldownData,
} from '../types';
import {
  fetchAllLudopediaPlays,
  fetchLudopediaMe,
  fetchLudopediaShelfSnapshot,
  fetchLudopediaUserRatings,
  fetchLudopediaWishlist,
  formatPlayDuration,
  type LudopediaShelfSnapshotItem,
  type LudopediaUserRating,
} from '../services/ludopediaService';
import {
  findCollectionGameForMatch,
  getAvailableRetrospectiveYears,
  parseNumericPrice,
} from '../utils/retrospectiveUtils';
import {
  computeRetrospectiveBetaData,
  formatHoursMinutesPt,
  formatPtBrNumber,
  type BetaCompanionStat,
} from '../utils/retrospectiveBetaUtils';
import { normalizeGameName } from '../utils/nameMatcher';
import { extractAvailableMatchYears } from '../utils/playerInteractionsUtils';
import { RetrospectiveDrilldownModal } from './RetrospectiveDrilldownModal';
import { CollectionDatesModal } from './CollectionDatesModal';
import { GameBubbleChart } from './GameBubbleChart';
import { MeepleIcon } from './MeepleIcon';
import './retrospectivaBeta.css';

interface RetrospectivaBetaTabProps {
  userId?: string;
  username: string;
  games: GameData[];
  ludoToken: string;
  isBatchUpdating: boolean;
  onBackToCollection: () => void;
  onOpenSettings: () => void;
  onClickGameDetails: (game: GameData) => void;
  onSyncPlayCounts: (countsByLudoId: Record<string, number>, countsByName: Record<string, number>) => void;
  onPatchGamesBatch: (updatesById: Record<string, Partial<GameData>>) => void;
  onFetchSleeves?: (targetGames: GameData[]) => Promise<void>;
  onEnrichMetadata?: (targetGames: GameData[]) => Promise<number>;
}

interface RetroCachePayload {
  updatedAt: string;
  me: LudopediaMeProfile | null;
  matches: LudopediaMatch[];
  wishlist: LudopediaWishlistItem[];
}

interface RetroBetaExtraPayload {
  updatedAt: string;
  ratings: LudopediaUserRating[];
  shelfSnapshot: LudopediaShelfSnapshotItem[];
}

const getRetroCacheKey = (userId?: string) =>
  userId ? `boardgame_manager_retro_cache_${userId}` : 'boardgame_manager_retro_cache';

const getBetaExtraCacheKey = (userId?: string) =>
  userId ? `boardgame_manager_retro_beta_extra_${userId}` : 'boardgame_manager_retro_beta_extra';

type CoverThemeId = 'controle' | 'euro' | 'arcade';
const BETA_THEME_STORAGE_KEY = 'boardgame_manager_retro_beta_theme';

// Traçados vetoriais locais (0..240 x 0..340) para compor os dígitos gigantes no Hero
const DIGIT_SVG_PATHS: Record<string, string> = {
  '0': 'M 120 12 C 198 12 220 90 220 170 C 220 250 198 328 120 328 C 42 328 20 250 20 170 C 20 90 42 12 120 12 Z',
  '1': 'M 55 75 L 125 18 L 125 322 M 55 322 L 195 322',
  '2': 'M 26 90 C 26 30 82 14 132 14 C 186 14 218 48 218 96 C 218 156 154 202 26 322 L 222 322',
  '3': 'M 34 52 C 62 18 106 14 138 14 C 192 14 216 48 216 90 C 216 134 178 158 116 164 C 184 170 222 200 222 254 C 222 302 182 326 124 326 C 76 326 38 306 24 276',
  '4': 'M 164 322 L 164 18 L 22 224 L 222 224',
  '5': 'M 208 18 L 48 18 L 36 146 C 68 128 100 122 136 124 C 192 128 222 168 222 226 C 222 288 178 326 116 326 C 68 326 36 306 22 278',
  '6': 'M 194 48 C 174 20 144 14 116 14 C 50 14 22 84 22 184 C 22 276 58 326 124 326 C 186 326 222 278 222 224 C 222 168 182 134 124 134 C 68 134 34 168 26 214',
  '7': 'M 28 18 L 218 18 L 94 322',
  '8': 'M 122 162 C 62 154 34 122 34 82 C 34 38 72 14 122 14 C 172 14 210 38 210 82 C 210 122 182 154 122 162 C 52 170 22 208 22 254 C 22 300 64 326 122 326 C 180 326 222 300 222 254 C 222 208 192 170 122 162',
  '9': 'M 46 292 C 66 320 96 326 124 326 C 190 326 218 256 218 156 C 218 64 182 14 116 14 C 54 14 18 62 18 116 C 18 172 58 206 116 206 C 172 206 206 172 214 126',
  'B': 'M 38 18 L 38 322 L 146 322 C 194 322 218 290 218 244 C 218 202 190 172 144 168 C 184 162 208 132 208 90 C 208 44 180 18 134 18 Z M 38 168 L 144 168',
  'G': 'M 204 68 C 182 28 148 14 112 14 C 50 14 22 78 22 170 C 22 262 54 326 120 326 C 180 326 216 278 216 214 L 216 178 L 126 178',
};

const CARD_SUITS = ['♠', '◆', '♣', '♥'];

interface TilePoint {
  xPct: number;
  yPct: number;
}

function HeroDigitMosaic({
  digits,
  covers,
  isPaused,
  prefersReducedMotion,
}: {
  digits: [string, string];
  covers: string[];
  isPaused: boolean;
  prefersReducedMotion: boolean;
}) {
  const leftPathRef = useRef<SVGPathElement | null>(null);
  const rightPathRef = useRef<SVGPathElement | null>(null);
  const [tilePositions, setTilePositions] = useState<TilePoint[]>([]);
  const phaseRef = useRef(0);

  const tilesPerDigit = 14;
  const totalTiles = tilesPerDigit * 2;

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const computeFrame = (phase: number) => {
      const leftEl = leftPathRef.current;
      const rightEl = rightPathRef.current;
      if (!leftEl || !rightEl) return;

      const leftLen = leftEl.getTotalLength();
      const rightLen = rightEl.getTotalLength();
      const next: TilePoint[] = [];

      for (let i = 0; i < tilesPerDigit; i++) {
        const t = ((i / tilesPerDigit) + phase) % 1;
        const pt = leftEl.getPointAtLength(t * leftLen);
        next.push({
          xPct: ((pt.x + 70) / 720) * 100,
          yPct: ((pt.y + 42) / 425) * 100,
        });
      }

      for (let i = 0; i < tilesPerDigit; i++) {
        const t = ((i / tilesPerDigit) + phase * 0.92 + 0.17) % 1;
        const pt = rightEl.getPointAtLength(t * rightLen);
        next.push({
          xPct: ((pt.x + 395) / 720) * 100,
          yPct: ((pt.y + 42) / 425) * 100,
        });
      }

      setTilePositions(next);
    };

    computeFrame(phaseRef.current);

    if (isPaused || prefersReducedMotion) {
      return;
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      phaseRef.current = (phaseRef.current + dt * 0.045) % 1;
      computeFrame(phaseRef.current);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [digits, isPaused, prefersReducedMotion]);

  const leftPathD = DIGIT_SVG_PATHS[digits[0]] || DIGIT_SVG_PATHS['2'];
  const rightPathD = DIGIT_SVG_PATHS[digits[1]] || DIGIT_SVG_PATHS['6'];

  return (
    <div className="rb-ribbon-stage" aria-hidden="true">
      <svg className="rb-ribbon-svg-guide" viewBox="0 0 720 425" fill="none">
        <g transform="translate(70, 42)">
          <path ref={leftPathRef} d={leftPathD} stroke="#f8f2df" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g transform="translate(395, 42)">
          <path ref={rightPathRef} d={rightPathD} stroke="#f8f2df" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>

      {Array.from({ length: totalTiles }).map((_, idx) => {
        const pos = tilePositions[idx];
        const cover = covers.length > 0 ? covers[idx % covers.length] : undefined;
        return (
          <div
            key={idx}
            className="rb-ribbon-tile"
            style={{
              left: `${pos ? pos.xPct : 50}%`,
              top: `${pos ? pos.yPct : 50}%`,
              opacity: pos ? 1 : 0,
              zIndex: (idx % 5) + 1,
            }}
          >
            {cover ? (
              <img src={cover} alt="" loading="lazy" />
            ) : (
              <div className="rb-ribbon-tile-fallback">BG</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function RetrospectivaBetaTab({
  userId,
  username,
  games,
  ludoToken,
  isBatchUpdating,
  onBackToCollection,
  onOpenSettings,
  onClickGameDetails,
  onSyncPlayCounts,
  onPatchGamesBatch,
  onFetchSleeves,
  onEnrichMetadata,
}: RetrospectivaBetaTabProps) {
  const [matches, setMatches] = useState<LudopediaMatch[]>([]);
  const [meProfile, setMeProfile] = useState<LudopediaMeProfile | null>(null);
  const [wishlistItems, setWishlistItems] = useState<LudopediaWishlistItem[]>([]);
  const [ludoRatings, setLudoRatings] = useState<LudopediaUserRating[]>([]);
  const [shelfSnapshot, setShelfSnapshot] = useState<LudopediaShelfSnapshotItem[]>([]);

  const [isLoadingPlays, setIsLoadingPlays] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [playsError, setPlaysError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [selectedYear, setSelectedYear] = useState<number | 'all'>(() => new Date().getFullYear());
  const [bubbleYear, setBubbleYear] = useState<string>(() => String(new Date().getFullYear()));
  const [bubbleMonth, setBubbleMonth] = useState<string>('todos');

  useEffect(() => {
    setBubbleYear(selectedYear === 'all' ? 'todos' : String(selectedYear));
  }, [selectedYear]);

  const bubbleAvailableYears = useMemo(() => extractAvailableMatchYears(matches), [matches]);
  const [coverTheme, setCoverTheme] = useState<CoverThemeId>(() => {
    try {
      const saved = localStorage.getItem(BETA_THEME_STORAGE_KEY);
      if (saved === 'controle' || saved === 'euro' || saved === 'arcade') return saved;
    } catch {}
    return 'controle';
  });
  const [showFinancials, setShowFinancials] = useState(true);
  const [showPlayersPrivacy, setShowPlayersPrivacy] = useState(true);
  const [isRibbonPaused, setIsRibbonPaused] = useState(false);
  const [showAllDebuts, setShowAllDebuts] = useState(false);
  const [activeNavChapter, setActiveNavChapter] = useState<string>('ritmo');

  // Galeria curva (#rb-jogos)
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [hoveredGalleryIndex, setHoveredGalleryIndex] = useState<number | null>(null);
  const [isGalleryPaused, setIsGalleryPaused] = useState(false);
  const [isGalleryVisible, setIsGalleryVisible] = useState(false);
  const dragStartXRef = useRef<number | null>(null);
  const gallerySectionRef = useRef<HTMLElement | null>(null);

  // Override manual para os 4 beats de cartas
  const [manualCardBeat, setManualCardBeat] = useState<number | null>(null);

  // Reduced motion
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  // Scrollytelling progress (0..1)
  const ritmoRunwayRef = useRef<HTMLDivElement | null>(null);
  const cartasRunwayRef = useRef<HTMLDivElement | null>(null);
  const tempoRunwayRef = useRef<HTMLDivElement | null>(null);
  const mesaRunwayRef = useRef<HTMLDivElement | null>(null);

  const [scrollProgress, setScrollProgress] = useState({
    ritmo: 0,
    cartas: 0,
    tempo: 0,
    mesa: 0,
  });

  // Modais de drilldown e datas
  const [drilldown, setDrilldown] = useState<RetrospectiveDrilldownData | null>(null);
  const [isDatesModalOpen, setIsDatesModalOpen] = useState(false);

  // Reduced motion listener
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mql.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);

  // Carregar cache local compartilhado + extra beta
  useEffect(() => {
    try {
      const raw = localStorage.getItem(getRetroCacheKey(userId));
      if (raw) {
        const parsed = JSON.parse(raw) as RetroCachePayload;
        if (Array.isArray(parsed.matches)) setMatches(parsed.matches);
        if (parsed.me) setMeProfile(parsed.me);
        if (Array.isArray(parsed.wishlist)) setWishlistItems(parsed.wishlist);
        if (parsed.updatedAt) setLastSyncedAt(parsed.updatedAt);
      }
      const extraRaw = localStorage.getItem(getBetaExtraCacheKey(userId));
      if (extraRaw) {
        const parsedExtra = JSON.parse(extraRaw) as RetroBetaExtraPayload;
        if (Array.isArray(parsedExtra.ratings)) setLudoRatings(parsedExtra.ratings);
        if (Array.isArray(parsedExtra.shelfSnapshot)) setShelfSnapshot(parsedExtra.shelfSnapshot);
      }
    } catch {}
  }, [userId]);

  const syncLudopediaData = useCallback(
    async (force = false) => {
      if (!ludoToken) return;
      if (!force && matches.length > 0 && meProfile && ludoRatings.length > 0) return;

      setIsLoadingPlays(true);
      setPlaysError(null);
      setLoadingProgress(null);

      try {
        const shouldFetchPlays = force || matches.length === 0 || !meProfile;

        const [meRes, playsRes, wishlistRes, ratingsRes, snapshotRes] = await Promise.all([
          shouldFetchPlays ? fetchLudopediaMe(ludoToken).catch(() => meProfile) : Promise.resolve(meProfile),
          shouldFetchPlays
            ? fetchAllLudopediaPlays(ludoToken, (loaded, total) => {
                setLoadingProgress({ loaded, total });
              })
            : Promise.resolve({ partidas: matches, summary: null }),
          shouldFetchPlays ? fetchLudopediaWishlist(ludoToken).catch(() => wishlistItems) : Promise.resolve(wishlistItems),
          force || ludoRatings.length === 0
            ? fetchLudopediaUserRatings(ludoToken).catch(() => ludoRatings)
            : Promise.resolve(ludoRatings),
          games.length === 0 && (force || shelfSnapshot.length === 0)
            ? fetchLudopediaShelfSnapshot(ludoToken).catch(() => shelfSnapshot)
            : Promise.resolve(shelfSnapshot),
        ]);

        const fetchedMatches = playsRes.partidas || [];
        setMeProfile(meRes);
        setMatches(fetchedMatches);
        setWishlistItems(wishlistRes);
        setLudoRatings(ratingsRes);
        setShelfSnapshot(snapshotRes);

        const nowIso = new Date().toISOString();
        setLastSyncedAt(nowIso);

        try {
          const payload: RetroCachePayload = {
            updatedAt: nowIso,
            me: meRes,
            matches: fetchedMatches,
            wishlist: wishlistRes,
          };
          localStorage.setItem(getRetroCacheKey(userId), JSON.stringify(payload));

          const extraPayload: RetroBetaExtraPayload = {
            updatedAt: nowIso,
            ratings: ratingsRes,
            shelfSnapshot: snapshotRes,
          };
          localStorage.setItem(getBetaExtraCacheKey(userId), JSON.stringify(extraPayload));
        } catch {}

        if (shouldFetchPlays && fetchedMatches.length > 0) {
          const countsByLudoId: Record<string, number> = {};
          const countsByName: Record<string, number> = {};
          for (const m of fetchedMatches) {
            const pCount = Math.max(1, Number(m.qt_partidas || 1));
            if (m.jogo?.id_jogo) {
              const gid = String(m.jogo.id_jogo);
              countsByLudoId[gid] = (countsByLudoId[gid] || 0) + pCount;
            }
            if (m.jogo?.nm_jogo) {
              const norm = normalizeGameName(m.jogo.nm_jogo);
              if (norm) countsByName[norm] = (countsByName[norm] || 0) + pCount;
            }
            if (Array.isArray(m.expansoes)) {
              for (const exp of m.expansoes) {
                if (exp.id_jogo) {
                  countsByLudoId[String(exp.id_jogo)] = (countsByLudoId[String(exp.id_jogo)] || 0) + pCount;
                }
                if (exp.nm_jogo) {
                  const eNorm = normalizeGameName(exp.nm_jogo);
                  if (eNorm) countsByName[eNorm] = (countsByName[eNorm] || 0) + pCount;
                }
              }
            }
          }
          onSyncPlayCounts(countsByLudoId, countsByName);
        }
      } catch (err: any) {
        console.error('Erro ao carregar dados da Retrospectiva Beta:', err);
        setPlaysError(err?.message || 'Erro ao sincronizar dados da Ludopedia.');
      } finally {
        setIsLoadingPlays(false);
        setLoadingProgress(null);
      }
    },
    [games.length, ludoRatings, ludoToken, matches, meProfile, onSyncPlayCounts, shelfSnapshot, userId, wishlistItems]
  );

  useEffect(() => {
    if (ludoToken && !isLoadingPlays && !playsError && (matches.length === 0 || ludoRatings.length === 0)) {
      syncLudopediaData(false);
    }
  }, [ludoToken, matches.length, ludoRatings.length, isLoadingPlays, playsError, syncLudopediaData]);

  const effectiveSourceGames = useMemo(
    () => (games.length > 0 ? games : []),
    [games]
  );

  const availableYears = useMemo(
    () => getAvailableRetrospectiveYears(effectiveSourceGames, matches),
    [effectiveSourceGames, matches]
  );

  useEffect(() => {
    if (selectedYear !== 'all' && availableYears.length > 0 && !availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  const beta = useMemo(
    () =>
      computeRetrospectiveBetaData({
        year: selectedYear,
        games,
        allMatches: matches,
        me: meProfile,
        fallbackUsername: username,
        wishlistItems,
        ludoRatings,
        shelfSnapshot,
      }),
    [selectedYear, games, matches, meProfile, username, wishlistItems, ludoRatings, shelfSnapshot]
  );

  // Reset índice da galeria ao trocar de ano
  useEffect(() => {
    setGalleryIndex(0);
    setHoveredGalleryIndex(null);
    setManualCardBeat(null);
  }, [selectedYear, beta.galleryGames.length]);

  // Scrollytelling progress listener
  useEffect(() => {
    if (prefersReducedMotion) {
      setScrollProgress({ ritmo: 1, cartas: 1, tempo: 1, mesa: 1 });
      return;
    }

    let rafPending = false;
    const calcProgress = (el: HTMLDivElement | null): number => {
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const travel = el.offsetHeight - window.innerHeight;
      if (travel <= 20) {
        return rect.top < window.innerHeight * 0.55 ? 1 : 0;
      }
      return Math.max(0, Math.min(1, -rect.top / travel));
    };

    const update = () => {
      rafPending = false;
      setScrollProgress({
        ritmo: calcProgress(ritmoRunwayRef.current),
        cartas: calcProgress(cartasRunwayRef.current),
        tempo: calcProgress(tempoRunwayRef.current),
        mesa: calcProgress(mesaRunwayRef.current),
      });
    };

    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [prefersReducedMotion]);

  // Active chapter underline observer
  useEffect(() => {
    const ids = ['rb-ritmo', 'rb-jogos', 'rb-cartas', 'rb-tempo', 'rb-mesa', 'rb-estante'];
    const els = ids.map(id => document.getElementById(id)).filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const obs = new IntersectionObserver(
      entries => {
        const visible = entries
          .filter(e => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) {
          const short = visible.target.id.replace('rb-', '');
          setActiveNavChapter(short === 'tempo' ? 'cartas' : short);
        }
      },
      { threshold: [0.15, 0.4, 0.7] }
    );
    els.forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  // Visibilidade da galeria (#rb-jogos) para auto-rotação
  useEffect(() => {
    const el = gallerySectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      entries => {
        setIsGalleryVisible(entries.some(e => e.isIntersecting));
      },
      { threshold: 0.25 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Auto-avanço da galeria curva
  useEffect(() => {
    if (
      prefersReducedMotion ||
      isGalleryPaused ||
      !isGalleryVisible ||
      hoveredGalleryIndex !== null ||
      beta.galleryGames.length <= 1
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setGalleryIndex(prev => (prev + 1) % beta.galleryGames.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [beta.galleryGames.length, hoveredGalleryIndex, isGalleryPaused, isGalleryVisible, prefersReducedMotion]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const displayName = meProfile?.usuario || username || 'Sua Coleção';

  // Helpers de Drilldown
  const openGamesDrilldown = (title: string, subtitle: string, list: GameData[], accentColor = '#1e21bb') => {
    setDrilldown({ kind: 'games', title, subtitle, games: list, accentColor });
  };

  const openMatchesDrilldown = (
    title: string,
    subtitle: string,
    list: LudopediaMatch[],
    accentColor = '#ff663b',
    playerHeader?: RetrospectiveDrilldownData['playerHeader']
  ) => {
    setDrilldown({ kind: 'matches', title, subtitle, matches: list, accentColor, playerHeader });
  };

  const handleClickCompanion = (comp: BetaCompanionStat) => {
    const gm = new Map<string, { name: string; count: number; thumb?: string }>();
    for (const m of comp.matches) {
      const gn = m.jogo?.nm_jogo || 'Jogo';
      const cur = gm.get(gn) || { name: gn, count: 0, thumb: m.jogo?.thumb };
      cur.count += Math.max(1, Number(m.qt_partidas || 1));
      gm.set(gn, cur);
    }
    openMatchesDrilldown(
      `Partidas com ${comp.name}`,
      `${comp.playCount} partidas juntos • ${comp.uniqueGamesCount} jogos diferentes`,
      comp.matches,
      '#153326',
      {
        name: comp.name,
        thumb: comp.thumb,
        totalPlays: comp.playCount,
        totalHours: comp.totalMinutes / 60,
        userWinsWithPlayer: 0,
        playerWins: 0,
        topGames: Array.from(gm.values()).sort((a, b) => b.count - a.count).slice(0, 5),
      }
    );
  };

  // ======================================================
  // Estados derivados para as cenas scrollytelling
  // ======================================================

  // #ritmo
  const ritmoSettled = prefersReducedMotion || scrollProgress.ritmo >= 0.85;
  const activeRitmoMonthIdx = Math.min(11, Math.floor((scrollProgress.ritmo / 0.85) * 12));
  const activeRitmoMonth = beta.calendarMonths[activeRitmoMonthIdx] || beta.calendarMonths[11];

  // #jogos (galeria curva)
  const galleryCount = beta.galleryGames.length;
  const safeGalleryIdx = galleryCount > 0 ? galleryIndex % galleryCount : 0;
  const activeGalleryGame = beta.galleryGames[safeGalleryIdx] || null;
  const stepGallery = (delta: number) => {
    if (galleryCount <= 1) return;
    setGalleryIndex(prev => (prev + delta + galleryCount) % galleryCount);
  };

  // #cartas (4 beats)
  const autoCardBeat = Math.min(3, Math.floor(scrollProgress.cartas * 3.99));
  const activeCardBeat = manualCardBeat ?? autoCardBeat;
  const cardMetricReadout = useMemo(() => {
    switch (activeCardBeat) {
      case 0:
        return { value: formatPtBrNumber(beta.cardScale.totalCards), label: 'cartas estimadas' };
      case 1:
        return {
          value: `${formatPtBrNumber(beta.cardScale.stackHeightMeters, 2)} m`,
          label: 'empilhadas, a 0,30 mm por carta',
        };
      case 2:
        return {
          value: `${formatPtBrNumber(beta.cardScale.lineLengthMeters, 2)} m`,
          label: 'em fila, pelo lado mais comprido',
        };
      default:
        return {
          value: `${formatPtBrNumber(beta.cardScale.areaSquareMeters, 1)} m²`,
          label: 'abertas lado a lado',
        };
    }
  }, [activeCardBeat, beta.cardScale]);

  // #tempo (relógio 24h)
  const tempoP = prefersReducedMotion ? 1 : Math.max(0.05, scrollProgress.tempo);
  const scrubbedMinutes = Math.round(beta.timeStats.totalMinutes * tempoP);
  const scrubbedClockText = formatHoursMinutesPt(scrubbedMinutes).text;
  const hourAngleDeg = tempoP * beta.timeStats.clockTurns * 360;
  const minuteAngleDeg = hourAngleDeg * 24;

  // #mesa (órbita e estações)
  const mesaP = prefersReducedMotion ? 1 : scrollProgress.mesa;
  const orbitAngleDeg = mesaP * 360;
  const activeMesaStation = prefersReducedMotion ? 3 : Math.min(3, Math.floor(mesaP * 4));

  const formatBRL = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

  const visibleDebuts = showAllDebuts ? beta.debutsChronological : beta.debutsChronological.slice(0, 8);
  const missingDesignersCount = beta.effectiveGames.filter(
    g => (!g.designers || g.designers.length === 0) && (g.bggId || g.ludoId)
  ).length;

  return (
    <div className="rb-root" data-rb-theme={coverTheme}>
      {/* ======================================================
          STICKY TOP RAIL
         ====================================================== */}
      <header className="rb-rail">
        <div className="rb-rail-left">
          <button type="button" className="rb-rail-back" onClick={onBackToCollection}>
            <MeepleIcon size={16} className="rb-brand-meeple" />
            <ArrowUpLeft size={14} />
            <span>Controle BG</span>
          </button>
          <span className="rb-beta-tag">Beta</span>
        </div>

        <nav className="rb-rail-nav" aria-label="Capítulos da retrospectiva">
          {[
            { id: 'ritmo', label: 'Ritmo' },
            { id: 'jogos', label: 'Jogos' },
            { id: 'cartas', label: 'Cartas' },
            { id: 'mesa', label: 'Mesa' },
            { id: 'estante', label: 'Estante' },
          ].map(ch => (
            <button
              key={ch.id}
              type="button"
              className={`rb-rail-link ${activeNavChapter === ch.id ? 'active' : ''}`}
              onClick={() => scrollToSection(`rb-${ch.id}`)}
            >
              {ch.label}
            </button>
          ))}
        </nav>

        <div className="rb-rail-right">
          <select
            aria-label="Estilo visual e fontes de capa"
            className="rb-select theme-select"
            value={coverTheme}
            onChange={e => {
              const next = e.target.value as CoverThemeId;
              setCoverTheme(next);
              try {
                localStorage.setItem(BETA_THEME_STORAGE_KEY, next);
              } catch {}
            }}
            title="Alternar paleta e fonte inspirada em capas de jogos"
          >
            <option value="controle">Controle BG · Cinzel</option>
            <option value="euro">Euro Clássico · Fraunces</option>
            <option value="arcade">Caixa Arcade · Syne</option>
          </select>

          {ludoToken && (
            <button
              type="button"
              className="rb-rail-icon-btn"
              onClick={() => syncLudopediaData(true)}
              disabled={isLoadingPlays}
              title={
                lastSyncedAt
                  ? `Última sincronização Ludopedia: ${new Date(lastSyncedAt).toLocaleString('pt-BR')}`
                  : 'Sincronizar partidas e notas da Ludopedia'
              }
            >
              <RefreshCw size={13} className={isLoadingPlays ? 'animate-spin' : ''} />
              <span className="rb-rail-icon-label">{isLoadingPlays ? 'Sincronizando...' : 'Sincronizar'}</span>
            </button>
          )}

          <button
            type="button"
            className="rb-rail-icon-btn"
            onClick={() => setIsDatesModalOpen(true)}
            title="Organizar datas de entrada e venda da estante"
          >
            <Calendar size={13} />
            <span className="rb-rail-icon-label">Datas</span>
          </button>

          <button
            type="button"
            className="rb-rail-icon-btn"
            onClick={() => setShowFinancials(v => !v)}
            title={showFinancials ? 'Ocultar valores financeiros' : 'Mostrar valores financeiros'}
          >
            {showFinancials ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>

          <select
            id="rb-year"
            aria-label="Ano das partidas"
            className="rb-select"
            value={selectedYear === 'all' ? 'all' : String(selectedYear)}
            onChange={e => {
              const v = e.target.value;
              setSelectedYear(v === 'all' ? 'all' : Number(v));
            }}
          >
            {availableYears.map(y => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
            <option value="all">Todos</option>
          </select>
        </div>
      </header>

      {/* ======================================================
          SECTION 1: HERO (#rb-abertura)
         ====================================================== */}
      <section id="rb-abertura" className="rb-hero">
        <div className="rb-hero-copy">
          <p className="rb-eyebrow">
            <MeepleIcon size={14} className="rb-brand-meeple" />
            <span>CONTROLE BG · RETROSPECTIVA {beta.yearLabel}</span>
          </p>

          <h1 className="rb-hero-title">
            {selectedYear === 'all' ? (
              <>
                Sua estante
                <br />
                em jogo<span className="rb-hero-dot">.</span>
              </>
            ) : (
              <>
                Sua mesa
                <br />
                em jogo<span className="rb-hero-dot">.</span>
              </>
            )}
          </h1>

          <p className="rb-hero-pitch">
            {beta.base.totalPlays > 0
              ? `${formatPtBrNumber(beta.base.totalPlays)} partidas, ${formatPtBrNumber(beta.base.uniqueGamesPlayedCount)} títulos diferentes e ${formatPtBrNumber(beta.base.shelfEndCount)} itens na estante — direto da sua Ludopedia.`
              : `Suas partidas, sleeves, notas e caixas da Ludopedia reunidos no visual de capa do Controle BG.`}
          </p>

          {meProfile && (
            <div className="rb-hero-userline">
              {meProfile.thumb && <img src={meProfile.thumb} alt={meProfile.usuario} className="rb-hero-avatar" />}
              <span>
                Perfil Ludopedia: <strong>@{meProfile.usuario}</strong> · {displayName}
              </span>
            </div>
          )}

          <div className="rb-hero-actions">
            <button type="button" className="rb-start" onClick={() => scrollToSection('rb-ritmo')}>
              <span>Ver retrospectiva</span>
              <ArrowDown size={16} />
            </button>

            {!ludoToken && (
              <button type="button" className="rb-start" onClick={onOpenSettings}>
                <Settings size={15} />
                <span>Conectar Ludopedia</span>
              </button>
            )}
          </div>
        </div>

        <div className="rb-hero-art">
          <HeroDigitMosaic
            digits={beta.heroDigits}
            covers={beta.heroCovers}
            isPaused={isRibbonPaused}
            prefersReducedMotion={prefersReducedMotion}
          />
          <button
            type="button"
            className="rb-ribbon-toggle"
            onClick={() => setIsRibbonPaused(v => !v)}
          >
            {isRibbonPaused ? 'Retomar capas' : 'Pausar capas'}
          </button>
        </div>
      </section>

      {/* Notice Banner (Carregando / Sem token / Ano vazio) */}
      {(!ludoToken || isLoadingPlays || playsError || beta.base.totalPlays === 0) && (
        <div id="rb-notice" className="rb-notice">
          {!ludoToken ? (
            <>
              <p>
                Configure o seu <strong>Access Token da Ludopedia</strong> nas Configurações para carregar partidas,
                durações, notas pessoais e companhias diretamente da sua conta.
              </p>
              <div className="rb-notice-actions">
                <button type="button" className="rb-btn-sharp" onClick={onOpenSettings}>
                  <Settings size={14} /> Configurar Token da Ludopedia
                </button>
              </div>
            </>
          ) : isLoadingPlays ? (
            <p>
              Sincronizando dados da Ludopedia…{' '}
              {loadingProgress && loadingProgress.total > 0
                ? `${loadingProgress.loaded} de ${loadingProgress.total} partidas carregadas.`
                : 'Consultando perfil, partidas e notas cadastradas.'}
            </p>
          ) : playsError ? (
            <>
              <p>Não foi possível sincronizar a Ludopedia: {playsError}</p>
              <div className="rb-notice-actions">
                <button type="button" className="rb-btn-sharp" onClick={() => syncLudopediaData(true)}>
                  <RefreshCw size={14} /> Tentar novamente
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Sem partidas registradas em <strong>{beta.yearLabel}</strong>. Escolha outro ano no seletor acima ou
                sincronize novas partidas da Ludopedia.
              </p>
              <div className="rb-notice-actions">
                {availableYears.filter(y => y !== selectedYear).slice(0, 3).map(y => (
                  <button key={y} type="button" className="rb-btn-sharp" onClick={() => setSelectedYear(y)}>
                    Ver {y}
                  </button>
                ))}
                <button type="button" className="rb-btn-sharp" onClick={() => setSelectedYear('all')}>
                  Ver Todos
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ======================================================
          SECTION 2: #rb-ritmo (O ritmo da mesa)
         ====================================================== */}
      <section id="rb-ritmo" className="rb-section">
        <div ref={ritmoRunwayRef} className="rb-runway" style={{ ['--rb-travel' as any]: '125svh' }}>
          <div className="rb-stage rb-stage--ritmo">
            <header className="rb-stage-header">
              <p className="rb-eyebrow">{selectedYear === 'all' ? 'HISTÓRICO DA MESA' : 'PARTIDAS DO ANO'}</p>
              <h2 className="rb-stage-title">O ritmo da mesa</h2>
            </header>

            <div className="rb-calendar-board">
              {beta.calendarMonths.map(month => {
                const isCurrent = !ritmoSettled && month.monthIndex === activeRitmoMonthIdx;
                const isFuture = !ritmoSettled && month.monthIndex > activeRitmoMonthIdx;
                return (
                  <div
                    key={month.monthIndex}
                    className={`rb-calendar-month ${isFuture ? 'dimmed' : ''}`}
                    data-current={isCurrent ? 'true' : undefined}
                  >
                    <div className="rb-month-head">
                      <span>{month.shortLabel}</span>
                      <span className="rb-month-count">{month.playCount}</span>
                    </div>
                    <div className="rb-month-days">
                      {month.days.map((day, dIdx) => (
                        <button
                          key={day.dateStr}
                          type="button"
                          disabled={day.playCount === 0}
                          title={day.tooltip}
                          data-intensity={day.intensity}
                          className="rb-day-sq"
                          style={dIdx === 0 ? { gridColumnStart: month.firstWeekdayOffset + 1 } : undefined}
                          onClick={() => {
                            if (day.matches.length > 0) {
                              openMatchesDrilldown(
                                `Partidas de ${day.dayNumber} de ${month.fullName} de ${beta.calendarYear}`,
                                `${day.playCount} ${day.playCount === 1 ? 'partida' : 'partidas'} • ${formatPlayDuration(day.totalMinutes)}`,
                                day.matches,
                                '#1e21bb'
                              );
                            }
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rb-ritmo-counter-row">
              <div className="rb-ritmo-legend">
                <span>menos</span>
                <span className="rb-ritmo-legend-dot" style={{ background: 'rgba(255,255,255,0.12)' }} />
                <span className="rb-ritmo-legend-dot" style={{ background: '#7f78ff' }} />
                <span className="rb-ritmo-legend-dot" style={{ background: '#f8f2df' }} />
                <span className="rb-ritmo-legend-dot" style={{ background: '#ffaa70' }} />
                <span className="rb-ritmo-legend-dot" style={{ background: '#ff663b' }} />
                <span>mais</span>
              </div>

              <div className="rb-stage-counter">
                <div className="rb-stage-counter-kicker">
                  {ritmoSettled
                    ? `TOTAL EM ${beta.calendarYear}`
                    : `Até ${activeRitmoMonth.fullName}`}
                </div>
                <div className="rb-stage-counter-val">
                  {ritmoSettled
                    ? `${formatPtBrNumber(beta.base.totalPlays)} ${beta.base.totalPlays === 1 ? 'partida registrada' : 'partidas registradas'} em ${beta.yearLabel}`
                    : `${formatPtBrNumber(activeRitmoMonth.cumulativePlays)} ${activeRitmoMonth.cumulativePlays === 1 ? 'partida acumulada' : 'partidas acumuladas'}`}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rb-foot rb-foot--ritmo">
          {beta.topMultiGameDay && (
            <div className="rb-findings single">
              <article
                className="rb-finding"
                style={{ cursor: 'pointer' }}
                onClick={() =>
                  openMatchesDrilldown(
                    `Jogos de ${beta.topMultiGameDay!.formattedDate}`,
                    `${beta.topMultiGameDay!.distinctGamesCount} jogos diferentes na mesma data`,
                    beta.topMultiGameDay!.matches,
                    '#1e21bb'
                  )
                }
              >
                <h3>UMA MESA, VÁRIOS MUNDOS</h3>
                <div className="rb-finding-val">
                  {beta.topMultiGameDay.distinctGamesCount}{' '}
                  {beta.topMultiGameDay.distinctGamesCount === 1 ? 'jogo diferente' : 'jogos diferentes'}
                </div>
                <p>
                  Em {beta.topMultiGameDay.formattedDate}, passaram pela mesa{' '}
                  {beta.topMultiGameDay.gameNames.slice(0, 5).join(', ')}
                  {beta.topMultiGameDay.gameNames.length > 5
                    ? ` e mais ${beta.topMultiGameDay.gameNames.length - 5}`
                    : ''}
                  . Ao todo, {beta.multiGameDaysCount} de {beta.base.uniqueDaysCount} dias tiveram mais de um título.
                </p>
              </article>
            </div>
          )}

          <dl className="rb-figures">
            <div className="rb-figure-item">
              <dd>{formatPtBrNumber(beta.base.uniqueDaysCount)}</dd>
              <dt>dias de jogo</dt>
            </div>
            <div className="rb-figure-item">
              <dd>{formatPtBrNumber(beta.base.uniqueGamesPlayedCount)}</dd>
              <dt>jogos diferentes</dt>
            </div>
          </dl>

          {beta.base.busiestDay && (
            <p className="rb-caption">
              O dia mais movimentado foi{' '}
              <strong>{beta.base.busiestDay.formattedDate}</strong>, com{' '}
              <strong>
                {beta.base.busiestDay.count}{' '}
                {beta.base.busiestDay.count === 1 ? 'partida' : 'partidas'}
              </strong>
              .
            </p>
          )}

          <div className="rb-week-summary">
            <h3>Por dia da semana</h3>
            <ul className="rb-bars">
              {beta.weekdayBars.map(bar => {
                const heightPct = bar.playCount > 0 ? Math.max(8, Math.round(bar.ratio * 100)) : 2;
                return (
                  <li key={bar.dayIndex} className="rb-bar-col">
                    <button
                      type="button"
                      className="rb-bar-btn"
                      disabled={bar.playCount === 0}
                      title={`${bar.fullLabel}: ${bar.playCount} partidas`}
                      onClick={() =>
                        openMatchesDrilldown(
                          `Partidas de ${bar.fullLabel} (${beta.yearLabel})`,
                          `${bar.playCount} partidas registradas`,
                          bar.matches,
                          '#1e21bb'
                        )
                      }
                    >
                      <span className="rb-bar-count">{bar.playCount}</span>
                      <div className="rb-bar-fill" style={{ height: `${heightPct}%` }} />
                      <span className="rb-bar-lbl">{bar.shortLabel}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* ======================================================
          SECTION 3: #rb-jogos (As caixas que abriram)
         ====================================================== */}
      <section id="rb-jogos" ref={gallerySectionRef} className="rb-section">
        <div className="rb-stage rb-stage--jogos" style={{ position: 'relative', top: 0 }}>
          <header className="rb-stage-header">
            <p className="rb-eyebrow">CAIXAS QUE RODARAM</p>
            <h2 className="rb-stage-title">As caixas que abriram</h2>
          </header>

          {beta.galleryGames.length === 0 ? (
            <div style={{ padding: '3rem 0', fontSize: '1.1rem', fontWeight: 700 }}>
              Nenhuma partida registrada neste período para montar a galeria de caixas.
            </div>
          ) : (
            <div className="rb-gallery">
              <div
                className="rb-gallery-viewport"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'ArrowLeft') stepGallery(-1);
                  else if (e.key === 'ArrowRight') stepGallery(1);
                }}
                onPointerDown={e => {
                  dragStartXRef.current = e.clientX;
                }}
                onPointerUp={e => {
                  if (dragStartXRef.current !== null) {
                    const dx = e.clientX - dragStartXRef.current;
                    dragStartXRef.current = null;
                    if (Math.abs(dx) > 38) {
                      stepGallery(dx < 0 ? 1 : -1);
                    }
                  }
                }}
              >
                {beta.galleryGames.map((item, idx) => {
                  let diff = idx - safeGalleryIdx;
                  if (galleryCount > 2) {
                    if (diff > galleryCount / 2) diff -= galleryCount;
                    if (diff < -galleryCount / 2) diff += galleryCount;
                  }
                  const absDiff = Math.abs(diff);
                  const isHovered = hoveredGalleryIndex === idx;
                  const xOffset = diff * 140;
                  const yOffset = Math.pow(absDiff, 1.4) * 15 - (isHovered ? 12 : 0);
                  const rotateDeg = diff * 5.2;
                  const scale = isHovered
                    ? 1.14
                    : diff === 0
                      ? 1.06
                      : Math.max(0.75, 1 - absDiff * 0.08);
                  const zIndex = isHovered ? 40 : 25 - Math.round(absDiff * 3);
                  const opacity = absDiff > 3.6 ? 0 : Math.max(0.35, 1 - absDiff * 0.14);

                  return (
                    <button
                      key={item.gameKey}
                      type="button"
                      className="rb-gallery-photo"
                      onMouseEnter={() => setHoveredGalleryIndex(idx)}
                      onMouseLeave={() => setHoveredGalleryIndex(null)}
                      onClick={() => {
                        if (idx !== safeGalleryIdx) {
                          setGalleryIndex(idx);
                        } else {
                          openMatchesDrilldown(
                            item.name,
                            `${item.playCount} ${item.playCount === 1 ? 'partida' : 'partidas'} em ${beta.yearLabel}`,
                            item.matches,
                            '#ff663b'
                          );
                        }
                      }}
                      style={{
                        transform: `translate(${xOffset}px, ${yOffset}px) rotate(${rotateDeg}deg) scale(${scale})`,
                        zIndex,
                        opacity,
                        pointerEvents: opacity < 0.2 ? 'none' : 'auto',
                      }}
                      title={`${item.name} · ${item.playCount} partidas`}
                    >
                      <div className="rb-gallery-photo-imgwrap">
                        {item.highResCover ? (
                          <img src={item.highResCover} alt={item.name} loading="lazy" />
                        ) : (
                          <div className="rb-cover-placeholder">{item.name}</div>
                        )}
                      </div>
                      <div className="rb-gallery-photo-caption">{item.name}</div>
                    </button>
                  );
                })}
              </div>

              {activeGalleryGame && (
                <div className="rb-gallery-dock">
                  <div>
                    <div className="rb-gallery-rank">{safeGalleryIdx + 1}º NO RANKING</div>
                    <div className="rb-gallery-active-title">{activeGalleryGame.name}</div>
                    <div className="rb-gallery-active-plays">
                      {activeGalleryGame.playCount}{' '}
                      {activeGalleryGame.playCount === 1 ? 'partida' : 'partidas'}
                      {activeGalleryGame.totalMinutes > 0
                        ? ` · ${formatHoursMinutesPt(activeGalleryGame.totalMinutes).text}`
                        : ''}
                    </div>
                  </div>

                  <div className="rb-gallery-controls">
                    <button
                      type="button"
                      aria-label="Capa anterior"
                      onClick={() => stepGallery(-1)}
                    >
                      <ArrowLeft size={18} />
                    </button>
                    <button
                      type="button"
                      aria-label={isGalleryPaused ? 'Retomar movimento' : 'Pausar movimento'}
                      onClick={() => setIsGalleryPaused(v => !v)}
                    >
                      {isGalleryPaused ? <Play size={16} /> : <Pause size={16} />}
                    </button>
                    <button
                      type="button"
                      aria-label="Próxima capa"
                      onClick={() => stepGallery(1)}
                    >
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="rb-foot rb-foot--jogos">
          {/* Mosaico de Bolhas dos Jogos Jogados */}
          {matches.length > 0 && (
            <GameBubbleChart
              className="rb-bubble-dark-card"
              matches={matches}
              games={beta.effectiveGames}
              title="Mosaico de Jogos Jogados"
              showPeriodFilters={true}
              yearFilter={bubbleYear}
              availableYears={bubbleAvailableYears}
              onYearFilterChange={setBubbleYear}
              monthFilter={bubbleMonth}
              onMonthFilterChange={setBubbleMonth}
              onSelectBubble={bubble =>
                openMatchesDrilldown(
                  bubble.name,
                  `${bubble.playCount} ${bubble.playCount === 1 ? 'partida' : 'partidas'} • ${formatPlayDuration(bubble.totalMinutes)}`,
                  bubble.matches,
                  '#ff663b'
                )
              }
            />
          )}

          <div className="rb-findings">
            <article
              className="rb-finding"
              style={beta.comeback ? { cursor: 'pointer' } : undefined}
              onClick={() => {
                if (beta.comeback) {
                  openMatchesDrilldown(
                    `Retorno de ${beta.comeback.gameName}`,
                    `Voltou em ${beta.comeback.returnDateFormatted} após ${beta.comeback.gapDays} dias`,
                    beta.comeback.matches,
                    '#ff663b'
                  );
                }
              }}
            >
              <h3>A VOLTA MAIS ESPERADA</h3>
              {beta.comeback ? (
                <>
                  <div className="rb-finding-val">{beta.comeback.gameName}</div>
                  <p>
                    Voltou em {beta.comeback.returnDateFormatted}, depois de{' '}
                    <strong>{formatPtBrNumber(beta.comeback.gapDays)} dias</strong> entre duas partidas
                    registradas.
                  </p>
                </>
              ) : (
                <>
                  <div className="rb-finding-val">Sem retornos longos</div>
                  <p>
                    Ainda não há partidas anteriores registradas para medir intervalos longos entre sessões em{' '}
                    {beta.yearLabel}.
                  </p>
                </>
              )}
            </article>

            <article className="rb-finding">
              <h3>ALÉM DA CAIXA BASE</h3>
              <div className="rb-finding-val">{formatPtBrNumber(beta.playsWithExpansionPct, 1)}%</div>
              <p>
                {formatPtBrNumber(beta.playsWithExpansionCount)} das {formatPtBrNumber(beta.base.totalPlays)} partidas
                tiveram pelo menos uma expansão registrada.
              </p>
            </article>
          </div>

          {/* Estreias registradas */}
          <div>
            <div className="rb-hand-head">
              <div>
                <h3>
                  {formatPtBrNumber(beta.debutsChronological.length)}{' '}
                  {beta.debutsChronological.length === 1 ? 'estreia registrada' : 'estreias registradas'}
                </h3>
                <p>
                  Primeira partida de cada jogo no histórico disponível.{' '}
                  {beta.base.uniqueGamesPlayedCount > 0
                    ? `${formatPtBrNumber((beta.debutsChronological.length / beta.base.uniqueGamesPlayedCount) * 100, 1)}% dos jogos do ano.`
                    : ''}
                </p>
              </div>
              {beta.debutsChronological.length > 8 && (
                <button
                  type="button"
                  className="rb-btn-sharp"
                  onClick={() => setShowAllDebuts(v => !v)}
                >
                  {showAllDebuts
                    ? 'Mostrar 8 primeiros'
                    : `Ver todas (${beta.debutsChronological.length})`}
                </button>
              )}
            </div>

            {visibleDebuts.length > 0 && (
              <div className="rb-hand-grid" style={{ marginTop: '1.35rem' }}>
                {visibleDebuts.map(d => (
                  <button
                    key={d.gameKey}
                    type="button"
                    className="rb-hand-card"
                    onClick={() =>
                      openMatchesDrilldown(
                        d.name,
                        `Estreia em ${d.formattedFirstDate} · ${d.playCount}x em ${beta.yearLabel}`,
                        d.matches,
                        '#ff663b'
                      )
                    }
                  >
                    <div className="rb-cover">
                      {d.highResCover ? (
                        <img src={d.highResCover} alt={d.name} loading="lazy" />
                      ) : (
                        <div className="rb-cover-placeholder">{d.name}</div>
                      )}
                    </div>
                    <div className="rb-hand-title">{d.name}</div>
                    <div className="rb-hand-meta">{d.formattedFirstDate}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mecânicas em jogo + Expansões usadas */}
          <div className="rb-split">
            <div className="rb-list-block">
              <h3>Mecânicas em jogo</h3>
              {beta.playedMechanics.length === 0 ? (
                <p className="rb-caption">
                  Nenhuma mecânica encontrada nos jogos jogados em {beta.yearLabel}.
                </p>
              ) : (
                <ul className="rb-hairline-list">
                  {beta.playedMechanics.map(mech => (
                    <li key={mech.name}>
                      <button
                        type="button"
                        className="rb-hairline-row clickable"
                        onClick={() =>
                          openGamesDrilldown(
                            `Mecânica em jogo: ${mech.name}`,
                            `${mech.count} jogos diferentes jogados em ${beta.yearLabel}`,
                            mech.games,
                            '#ff663b'
                          )
                        }
                      >
                        <span>{mech.name}</span>
                        <span className="rb-hairline-val">{mech.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rb-list-block">
              <h3>Expansões usadas</h3>
              {beta.expansionsUsed.length === 0 ? (
                <p className="rb-caption">
                  Nenhuma expansão registrada nas partidas de {beta.yearLabel}.
                </p>
              ) : (
                <ul className="rb-hairline-list">
                  {beta.expansionsUsed.map(exp => (
                    <li key={`${exp.name}-${exp.baseGameName}`}>
                      <button
                        type="button"
                        className="rb-hairline-row clickable"
                        onClick={() =>
                          openMatchesDrilldown(
                            `Expansão: ${exp.name}`,
                            `Jogada com ${exp.baseGameName} (${exp.count}×)`,
                            exp.matches,
                            '#ff663b'
                          )
                        }
                      >
                        <span>
                          {exp.name}
                          <span className="rb-hairline-sub">Com {exp.baseGameName}</span>
                        </span>
                        <span className="rb-hairline-val">{exp.count}×</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================
          SECTION 4: #rb-cartas (Cartas em escala)
         ====================================================== */}
      <section id="rb-cartas" className="rb-section">
        <div ref={cartasRunwayRef} className="rb-runway" style={{ ['--rb-travel' as any]: '105svh' }}>
          <div className="rb-stage rb-stage--cartas">
            <header className="rb-stage-header">
              <p className="rb-eyebrow">SLEEVES &amp; COMPONENTES</p>
              <h2 className="rb-stage-title">
                Cartas
                <br />
                em escala.
              </h2>
              <p className="rb-stage-sub">Estimativa das cartas dos jogos físicos, somadas por partida.</p>
            </header>

            <div className="rb-card-cinema-body">
              <div className="rb-card-rig" aria-hidden="true">
                {Array.from({ length: 21 }).map((_, idx) => {
                  const isOrange = idx % 2 === 1;
                  const suit = CARD_SUITS[idx % CARD_SUITS.length];
                  let tx = 0;
                  let ty = 0;
                  let rot = 0;
                  let scale = 1;

                  if (activeCardBeat === 0) {
                    tx = (idx - 10) * 1.6;
                    ty = -(idx * 1.1);
                    rot = ((idx % 5) - 2) * 0.8;
                  } else if (activeCardBeat === 1) {
                    const angle = (idx - 10) * 4.8;
                    const rad = (angle * Math.PI) / 180;
                    tx = Math.sin(rad) * 145;
                    ty = -Math.cos(rad) * 42 + 40;
                    rot = angle;
                  } else if (activeCardBeat === 2) {
                    tx = (idx - 10) * 28;
                    ty = 0;
                    rot = 0;
                    scale = 0.84;
                  } else {
                    const row = Math.floor(idx / 7);
                    const col = idx % 7;
                    tx = (col - 3) * 74 + (row === 1 ? 18 : 0);
                    ty = (row - 1) * 74;
                    rot = 0;
                    scale = 0.7;
                  }

                  return (
                    <div
                      key={idx}
                      className={`rb-scene-card ${isOrange ? 'orange' : 'cream'}`}
                      style={{
                        transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${scale})`,
                        zIndex: idx + 1,
                      }}
                    >
                      <span className="rb-scene-card-corner">{suit}</span>
                      <span className="rb-scene-card-center">{suit}</span>
                      <span className="rb-scene-card-corner bottom">{suit}</span>
                    </div>
                  );
                })}
              </div>

              <div className="rb-film-bottom">
                <div className="rb-beat-pills">
                  {['1. Baralho', '2. Pilha', '3. Fila', '4. Abertas'].map((lbl, bIdx) => (
                    <button
                      key={lbl}
                      type="button"
                      className={`rb-beat-pill ${activeCardBeat === bIdx ? 'active' : ''}`}
                      onClick={() => setManualCardBeat(prev => (prev === bIdx ? null : bIdx))}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="rb-film-metrics">
                  <strong>{cardMetricReadout.value}</strong>
                  <span>{cardMetricReadout.label}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rb-foot rb-foot--cartas">
          {beta.cardScale.topContributor ? (
            <p className="rb-card-leader">
              {beta.cardScale.topContributor.name} foi o maior contribuinte. Foram cerca de{' '}
              {formatPtBrNumber(beta.cardScale.topContributor.cards)} cartas,{' '}
              {beta.cardScale.topContributor.pct}% da estimativa.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', alignItems: 'flex-start' }}>
              <p className="rb-card-leader">
                Ainda não há contagem de cartas vinculada aos jogos físicos jogados em {beta.yearLabel}.
              </p>
              {onFetchSleeves && beta.cardScale.missingCardGames.length > 0 && (
                <button
                  type="button"
                  className="rb-btn-sharp"
                  disabled={isBatchUpdating}
                  onClick={() => onFetchSleeves(beta.cardScale.missingCardGames)}
                >
                  <Sparkles size={14} />
                  <span>
                    {isBatchUpdating
                      ? 'Buscando dados de cartas...'
                      : `Buscar contagem de cartas (${beta.cardScale.missingCardGames.length} jogos)`}
                  </span>
                </button>
              )}
            </div>
          )}

          <p className="rb-caption">
            Um baralho por partida e por jogo ou expansão registrada. Há fichas de cartas para{' '}
            <strong>{formatPtBrNumber(beta.cardScale.physicalPlaysWithCardData)}</strong> de{' '}
            <strong>{formatPtBrNumber(beta.cardScale.physicalPlaysTotal)}</strong> partidas físicas.
          </p>
        </div>
      </section>

      {/* ======================================================
          SECTION 5: #rb-tempo (Se a mesa virasse relógio)
         ====================================================== */}
      <section id="rb-tempo" className="rb-section">
        <div ref={tempoRunwayRef} className="rb-runway" style={{ ['--rb-travel' as any]: '92svh' }}>
          <div className="rb-stage rb-stage--tempo">
            <header className="rb-stage-header">
              <p className="rb-eyebrow">RELÓGIO DE PARTIDAS</p>
              <h2 className="rb-stage-title">
                Se a mesa
                <br />
                virasse relógio.
              </h2>
            </header>

            <div className="rb-tempo-body">
              <svg className="rb-clock-svg" viewBox="0 0 320 320" aria-hidden="true">
                <defs>
                  <radialGradient id="rbClockGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="var(--rb-accent)" stopOpacity="0.28" />
                    <stop offset="68%" stopColor="var(--rb-tempo-bg)" stopOpacity="0.92" />
                    <stop offset="100%" stopColor="var(--rb-tempo-bg)" stopOpacity="1" />
                  </radialGradient>
                </defs>

                {/* Mostrador */}
                <circle
                  cx="160"
                  cy="160"
                  r="146"
                  fill="url(#rbClockGlow)"
                  stroke="currentColor"
                  strokeOpacity="0.35"
                  strokeWidth="2"
                />
                <circle
                  cx="160"
                  cy="160"
                  r="134"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />

                {/* Arco de progresso do ciclo de 24h */}
                <circle
                  cx="160"
                  cy="160"
                  r="146"
                  fill="none"
                  stroke="var(--rb-accent)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  transform="rotate(-90 160 160)"
                  strokeDasharray={2 * Math.PI * 146}
                  strokeDashoffset={
                    2 *
                    Math.PI *
                    146 *
                    (1 - Math.min(1, (tempoP * beta.timeStats.clockTurns) % 1 || (tempoP * beta.timeStats.clockTurns >= 1 ? 1 : 0)))
                  }
                  opacity="0.85"
                />

                {/* 24 marcações horárias */}
                {Array.from({ length: 24 }).map((_, i) => {
                  const isMajor = i % 6 === 0;
                  return (
                    <line
                      key={i}
                      x1="160"
                      y1={isMajor ? 18 : 20}
                      x2="160"
                      y2={isMajor ? 34 : 28}
                      stroke="currentColor"
                      strokeOpacity={isMajor ? 0.92 : 0.35}
                      strokeWidth={isMajor ? 2.5 : 1.4}
                      transform={`rotate(${i * 15} 160 160)`}
                    />
                  );
                })}

                {/* Números cardinais 24h */}
                <text x="160" y="52" textAnchor="middle" fill="currentColor" fontSize="11" fontWeight="800" opacity="0.78">00</text>
                <text x="272" y="164" textAnchor="middle" fill="currentColor" fontSize="11" fontWeight="800" opacity="0.78">06</text>
                <text x="160" y="276" textAnchor="middle" fill="currentColor" fontSize="11" fontWeight="800" opacity="0.78">12</text>
                <text x="48" y="164" textAnchor="middle" fill="currentColor" fontSize="11" fontWeight="800" opacity="0.78">18</text>

                {/* Ponteiro das horas (espada larga dourada/principal) */}
                <g transform={`rotate(${hourAngleDeg} 160 160)`}>
                  <polygon
                    points="160,72 166.5,160 160,176 153.5,160"
                    fill="currentColor"
                  />
                </g>

                {/* Ponteiro dos minutos (agulha longa de destaque) */}
                <g transform={`rotate(${minuteAngleDeg} 160 160)`}>
                  <polygon
                    points="160,34 163.5,160 160,184 156.5,160"
                    fill="var(--rb-accent)"
                  />
                </g>

                {/* Pino central */}
                <circle cx="160" cy="160" r="9" fill="var(--rb-accent)" stroke="currentColor" strokeWidth="2.5" />
                <circle cx="160" cy="160" r="3" fill="var(--rb-tempo-bg)" />
              </svg>

              <div className="rb-film-metrics">
                <strong data-clock="true">{scrubbedClockText}</strong>
                <span>de jogo acumuladas</span>
              </div>
            </div>
          </div>
        </div>

        <div className="rb-foot rb-foot--tempo">
          <div className="rb-time-records">
            <div>
              {beta.timeStats.longestPlay ? (
                <button
                  type="button"
                  className="rb-longest-play"
                  onClick={() =>
                    openMatchesDrilldown(
                      `Partida mais longa (${beta.yearLabel})`,
                      `${beta.timeStats.longestPlay!.gameName} — ${formatHoursMinutesPt(beta.timeStats.longestPlay!.durationMinutes).text}`,
                      [beta.timeStats.longestPlay!.match],
                      '#15132d'
                    )
                  }
                >
                  <span className="rb-longest-play-kicker">Partida mais longa</span>
                  <strong>{formatHoursMinutesPt(beta.timeStats.longestPlay.durationMinutes).text}</strong>
                  <span className="rb-longest-play-game">{beta.timeStats.longestPlay.gameName}</span>
                  <span className="rb-longest-play-date">{beta.timeStats.longestPlay.formattedDate}</span>
                </button>
              ) : (
                <div className="rb-longest-play">
                  <span className="rb-longest-play-kicker">Partida mais longa</span>
                  <strong>—</strong>
                  <span className="rb-longest-play-date">Nenhuma partida com duração informada.</span>
                </div>
              )}
            </div>

            <div className="rb-list-block">
              <h3>Mais jogados por tempo</h3>
              {beta.timeStats.topByTime.length === 0 ? (
                <p className="rb-caption">Sem registros com duração cadastrada em {beta.yearLabel}.</p>
              ) : (
                <ul className="rb-hairline-list">
                  {beta.timeStats.topByTime.map(g => (
                    <li key={g.gameKey}>
                      <button
                        type="button"
                        className="rb-hairline-row clickable"
                        onClick={() =>
                          openMatchesDrilldown(
                            g.name,
                            `${formatHoursMinutesPt(g.totalMinutes).text} em ${g.playCount} ${g.playCount === 1 ? 'partida' : 'partidas'}`,
                            g.matches,
                            '#15132d'
                          )
                        }
                      >
                        <span>{g.name}</span>
                        <span className="rb-hairline-val">{formatHoursMinutesPt(g.totalMinutes).text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <dl className="rb-figures">
            <div className="rb-figure-item">
              <dd>
                {beta.timeStats.continuousDays}d {beta.timeStats.continuousHours}h {beta.timeStats.continuousMins}min
              </dd>
              <dt>jogando direto, sem intervalos</dt>
            </div>
            <div className="rb-figure-item">
              <dd>{formatPtBrNumber(beta.timeStats.twoHourNights, 2)}</dd>
              <dt>noites de jogo de duas horas, aproximadamente</dt>
            </div>
            <div className="rb-figure-item">
              <dd>{formatPtBrNumber(beta.timeStats.eightHourDays, 2)}</dd>
              <dt>jornadas de oito horas, aproximadamente</dt>
            </div>
          </dl>

          <p className="rb-caption">
            Tempo somado dos {formatPtBrNumber(beta.timeStats.matchesWithDurationCount)} registros com duração. Na
            cena, uma volta do relógio equivale a um dia de jogo.
          </p>
        </div>
      </section>

      {/* ======================================================
          SECTION 6: #rb-mesa (Do outro lado da mesa)
         ====================================================== */}
      <section id="rb-mesa" className="rb-section">
        <div ref={mesaRunwayRef} className="rb-runway" style={{ ['--rb-travel' as any]: '125svh' }}>
          <div className="rb-stage rb-stage--mesa">
            <header className="rb-stage-header">
              <p className="rb-eyebrow">TROFÉUS &amp; PARCERIAS</p>
              <h2 className="rb-stage-title">Do outro lado da mesa</h2>
            </header>

            <div className="rb-table-sequence">
              <div className="rb-table-board" aria-hidden="true">
                <div className="rb-table-inner-ring" />
                <div className="rb-table-orbit" style={{ transform: `rotate(${orbitAngleDeg}deg)` }}>
                  <div className="rb-table-meeple">
                    <MeepleIcon size={32} />
                  </div>
                </div>
              </div>

              <div className="rb-table-stations">
                <div
                  className={`rb-station ${activeMesaStation >= 0 ? 'active' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() =>
                    openMatchesDrilldown(
                      `Suas Vitórias (${beta.yearLabel})`,
                      `${beta.base.winStats.userWinsCount} vitórias em ${beta.base.winStats.matchesWithWinnerCount} partidas com vencedor`,
                      beta.base.winStats.wonMatches,
                      '#153326'
                    )
                  }
                >
                  <div className="rb-station-kicker">RESULTADOS</div>
                  <div className="rb-station-val">{beta.base.winStats.winRatePct}%</div>
                  <div className="rb-station-desc">
                    {formatPtBrNumber(beta.base.winStats.userWinsCount)} vitórias em{' '}
                    {formatPtBrNumber(beta.base.winStats.matchesWithWinnerCount)} partidas com vencedor
                  </div>
                </div>

                <div
                  className={`rb-station ${activeMesaStation >= 1 ? 'active' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() =>
                    openMatchesDrilldown(
                      `Modo Solo (${beta.yearLabel})`,
                      `${beta.soloCount} ${beta.soloCount === 1 ? 'partida solo' : 'partidas solo'}`,
                      beta.soloMatches,
                      '#153326'
                    )
                  }
                >
                  <div className="rb-station-kicker">MODO SOLO</div>
                  <div className="rb-station-val">{formatPtBrNumber(beta.soloCount)}</div>
                  <div className="rb-station-desc">
                    {beta.soloCount === 1 ? 'partida solo' : 'partidas solo'}
                  </div>
                </div>

                <div
                  className={`rb-station ${activeMesaStation >= 2 ? 'active' : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() =>
                    openMatchesDrilldown(
                      `Modo Digital (${beta.yearLabel})`,
                      `${beta.base.digitalCount} ${beta.base.digitalCount === 1 ? 'partida digital' : 'partidas digitais'}`,
                      beta.base.digitalMatches,
                      '#153326'
                    )
                  }
                >
                  <div className="rb-station-kicker">MODO DIGITAL</div>
                  <div className="rb-station-val">{formatPtBrNumber(beta.base.digitalCount)}</div>
                  <div className="rb-station-desc">
                    {beta.base.digitalCount === 1 ? 'partida digital' : 'partidas digitais'}
                  </div>
                </div>

                <div className={`rb-station ${activeMesaStation >= 3 ? 'active' : ''}`}>
                  <div className="rb-station-kicker">COMPANHIAS DE MESA</div>
                  <div className="rb-station-val">{formatPtBrNumber(beta.base.coPlayers.length)}</div>
                  <div className="rb-station-desc">
                    {beta.base.coPlayers.length === 1
                      ? 'pessoa diferente ao longo do ano'
                      : 'pessoas diferentes ao longo do ano'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rb-foot rb-foot--mesa">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <h3 className="rb-companion-heading" style={{ flex: 1 }}>
              Quem mais voltou à mesa
            </h3>
            <button
              type="button"
              className="rb-btn-sharp"
              onClick={() => setShowPlayersPrivacy(v => !v)}
              title={showPlayersPrivacy ? 'Ocultar nomes de jogadores' : 'Mostrar nomes de jogadores'}
            >
              {showPlayersPrivacy ? <EyeOff size={14} /> : <Eye size={14} />}
              <span>{showPlayersPrivacy ? 'Ocultar nomes' : 'Mostrar nomes'}</span>
            </button>
          </div>

          <div className="rb-companion-stadium">
            {beta.topCompanions.length === 0 ? (
              <p className="rb-caption" style={{ textAlign: 'center' }}>
                Nenhuma companhia registrada nas partidas de {beta.yearLabel}.
              </p>
            ) : (
              <div className="rb-companion-roster">
                {beta.topCompanions.map((comp, idx) => {
                  const isMostVaried = comp.key === beta.mostVariedCompanionKey;
                  const displayCompName = showPlayersPrivacy ? comp.name : `Jogador #${idx + 1}`;
                  return (
                    <button
                      key={comp.key}
                      type="button"
                      className={`rb-seat ${isMostVaried ? 'highlight' : ''}`}
                      onClick={() => handleClickCompanion(comp)}
                    >
                      <div className="rb-seat-token">{idx + 1}</div>
                      <div style={{ minWidth: 0 }}>
                        <div className="rb-seat-name">{displayCompName}</div>
                        <div className="rb-seat-meta">
                          {comp.playCount} {comp.playCount === 1 ? 'partida' : 'partidas'} ·{' '}
                          {comp.uniqueGamesCount}{' '}
                          {comp.uniqueGamesCount === 1 ? 'jogo diferente' : 'jogos diferentes'}
                        </div>
                        {isMostVaried && <span className="rb-seat-badge">Repertório mais variado</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ======================================================
          SECTION 7: #rb-estante (Da mesa à estante)
         ====================================================== */}
      <section id="rb-estante" className="rb-section">
        <div className="rb-stage rb-stage--estante" style={{ position: 'relative', top: 0 }}>
          <header className="rb-stage-header">
            <p className="rb-eyebrow">PATRIMÔNIO &amp; COLEÇÃO · {beta.yearLabel}</p>
            <h2 className="rb-stage-title">Da mesa à estante</h2>
          </header>

          <div className="rb-shelf-rig">
            <div className="rb-shelf-rows">
              {[beta.shelfSpines.slice(0, 8), beta.shelfSpines.slice(8, 16)].map((rowSpines, rIdx) => (
                <div key={rIdx} className="rb-shelf-row">
                  {rowSpines.length === 0 ? (
                    <div style={{ fontSize: '0.82rem', opacity: 0.65, paddingBottom: '0.6rem' }}>
                      Prateleira vazia
                    </div>
                  ) : (
                    rowSpines.map(sp => (
                      <button
                        key={sp.id}
                        type="button"
                        className={`rb-spine ${sp.colorVariant}`}
                        style={{ height: `${sp.heightPct}%`, maxWidth: `${sp.widthPx}px` }}
                        title={sp.name}
                        onClick={() => onClickGameDetails(sp.game)}
                      >
                        <span className="rb-spine-band">{sp.name}</span>
                      </button>
                    ))
                  )}
                </div>
              ))}
            </div>

            <dl className="rb-figures">
              <div className="rb-figure-item">
                <dd>{formatPtBrNumber(beta.base.shelfEndCount)}</dd>
                <dt>{selectedYear === 'all' ? 'itens na estante hoje' : `itens na estante (${selectedYear})`}</dt>
              </div>
              <div className="rb-figure-item">
                <dd>{formatPtBrNumber(beta.base.enteredGames.length)}</dd>
                <dt>entradas com data no ano</dt>
              </div>
              <div className="rb-figure-item">
                <dd>{formatPtBrNumber(beta.base.leftGames.length)}</dd>
                <dt>vendas com data no ano</dt>
              </div>
            </dl>
          </div>
        </div>

        <div className="rb-foot rb-foot--estante">
          <dl className="rb-figures">
            <div className="rb-figure-item">
              <dd>{formatPtBrNumber(beta.unplayedBaseCount)}</dd>
              <dt>jogos base marcados como não jogados</dt>
            </div>
            <div className="rb-figure-item">
              <dd>{formatPtBrNumber(beta.sleevedCount)}</dd>
              <dt>itens marcados como sleevados</dt>
            </div>
            <div className="rb-figure-item">
              <dd>{beta.avgRating !== null ? formatPtBrNumber(beta.avgRating, 1) : '—'}</dd>
              <dt>
                {beta.ratedCount > 0
                  ? `média das ${formatPtBrNumber(beta.ratedCount)} notas cadastradas`
                  : 'nenhuma nota cadastrada na Ludopedia'}
              </dt>
            </div>
          </dl>

          {/* Valores de dono (Só você) */}
          <div className="rb-shelf-finance">
            <div className="rb-shelf-finance-head">
              <span>Valores de {beta.yearLabel} · Só você</span>
              <button
                type="button"
                className="rb-btn-sharp"
                onClick={() => setShowFinancials(v => !v)}
              >
                {showFinancials ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>{showFinancials ? 'Ocultar valores' : 'Mostrar valores'}</span>
              </button>
            </div>
            <dl className="rb-figures">
              <div
                className="rb-figure-item"
                style={{ cursor: 'pointer' }}
                onClick={() =>
                  openGamesDrilldown(
                    `Entradas de ${beta.yearLabel}`,
                    `${beta.base.enteredGames.length} itens que entraram no período`,
                    [...beta.base.enteredGames].sort((a, b) => parseNumericPrice(b.spend) - parseNumericPrice(a.spend)),
                    '#1b1540'
                  )
                }
              >
                <dd>{showFinancials ? formatBRL(beta.base.totalInvested) : 'R$ •••••'}</dd>
                <dt>Gasto nas entradas</dt>
              </div>
              <div
                className="rb-figure-item"
                style={{ cursor: 'pointer' }}
                onClick={() =>
                  openGamesDrilldown(
                    `Saídas de ${beta.yearLabel}`,
                    `${beta.base.leftGames.length} itens vendidos no período`,
                    beta.base.leftGames,
                    '#1b1540'
                  )
                }
              >
                <dd>{showFinancials ? formatBRL(beta.base.soldRevenue) : 'R$ •••••'}</dd>
                <dt>Receita das vendas</dt>
              </div>
            </dl>
          </div>

          <div className="rb-findings">
            <article className="rb-finding">
              <h3>DA ESTANTE PARA A MESA</h3>
              <div className="rb-finding-val">
                {formatPtBrNumber(beta.ownedBasePlayedCount)} de {formatPtBrNumber(beta.ownedBaseComparableCount)}
              </div>
              <p>
                Jogos-base da estante atual que apareceram no histórico de {beta.yearLabel}
                {beta.ownedBaseUsedLudoFilter ? ', dentre os que têm vínculo com a Ludopedia.' : '.'}
              </p>
            </article>

            <article
              className="rb-finding"
              style={beta.leftOutFavorite?.game ? { cursor: 'pointer' } : undefined}
              onClick={() => {
                if (beta.leftOutFavorite?.game) {
                  onClickGameDetails(beta.leftOutFavorite.game);
                }
              }}
            >
              <h3>UM FAVORITO FICOU DE FORA</h3>
              {beta.leftOutFavorite ? (
                <>
                  <div className="rb-finding-val">{beta.leftOutFavorite.name}</div>
                  <p>
                    Nota {formatPtBrNumber(beta.leftOutFavorite.rating, 1)},{' '}
                    {beta.leftOutFavorite.hadPriorYearPlays
                      ? `com partidas em anos anteriores e nenhuma registrada em ${beta.yearLabel}.`
                      : `na sua estante e ainda sem partida registrada em ${beta.yearLabel}.`}
                  </p>
                </>
              ) : (
                <>
                  <div className="rb-finding-val">Todos em dia</div>
                  <p>Seus jogos mais bem avaliados na estante já foram para a mesa em {beta.yearLabel}.</p>
                </>
              )}
            </article>
          </div>

          {/* Grade de favoritos / Nota 10 */}
          {beta.topRatedGames.length > 0 && (
            <div>
              <div className="rb-hand-head">
                <div>
                  <h3>Favoritos da estante</h3>
                  <p>As maiores notas pessoais cadastradas na sua coleção (Ludopedia).</p>
                </div>
              </div>
              <div className="rb-hand-grid" style={{ marginTop: '1.35rem' }}>
                {beta.topRatedGames.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="rb-hand-card"
                    onClick={() => {
                      if (item.collectionGame) {
                        onClickGameDetails(item.collectionGame);
                      } else {
                        const matched = findCollectionGameForMatch(
                          { id_jogo: item.ludoId ? Number(item.ludoId) : undefined, nm_jogo: item.name },
                          beta.effectiveGames
                        );
                        if (matched) onClickGameDetails(matched);
                      }
                    }}
                  >
                    <div className="rb-cover" style={{ boxShadow: '0.3rem 0.4rem #1b1540' }}>
                      {item.thumb ? (
                        <img src={item.thumb} alt={item.name} loading="lazy" />
                      ) : (
                        <div className="rb-cover-placeholder">{item.name}</div>
                      )}
                    </div>
                    <div className="rb-hand-title">{item.name}</div>
                    <div className="rb-hand-meta">Nota {formatPtBrNumber(item.rating, 1)}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Mecânicas na estante + Designers na estante */}
          <div className="rb-split">
            <div className="rb-list-block">
              <h3>Mecânicas na estante</h3>
              {beta.shelfMechanics.length === 0 ? (
                <p className="rb-caption">Nenhuma mecânica catalogada nos jogos da coleção.</p>
              ) : (
                <ul className="rb-hairline-list">
                  {beta.shelfMechanics.map(m => (
                    <li key={m.name}>
                      <button
                        type="button"
                        className="rb-hairline-row clickable"
                        onClick={() =>
                          openGamesDrilldown(
                            `Mecânica na estante: ${m.name}`,
                            `${m.count} jogos na coleção atual`,
                            m.games,
                            '#1b1540'
                          )
                        }
                      >
                        <span>{m.name}</span>
                        <span className="rb-hairline-val">{m.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rb-list-block">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.85rem' }}>
                <h3 style={{ margin: 0 }}>Designers na estante</h3>
                {onEnrichMetadata && missingDesignersCount > 0 && (
                  <button
                    type="button"
                    className="rb-btn-sharp"
                    disabled={isBatchUpdating}
                    style={{ padding: '0.25rem 0.6rem', fontSize: '0.72rem' }}
                    onClick={() =>
                      onEnrichMetadata(
                        beta.effectiveGames.filter(g => (!g.designers || g.designers.length === 0) && (g.bggId || g.ludoId))
                      )
                    }
                  >
                    Completar ({missingDesignersCount})
                  </button>
                )}
              </div>
              {beta.shelfDesigners.length === 0 ? (
                <p className="rb-caption">Designers ainda não carregados nas fichas dos jogos.</p>
              ) : (
                <ul className="rb-hairline-list">
                  {beta.shelfDesigners.map(d => (
                    <li key={d.name}>
                      <button
                        type="button"
                        className="rb-hairline-row clickable"
                        onClick={() =>
                          openGamesDrilldown(
                            `Designer: ${d.name}`,
                            `${d.count} jogos na coleção atual`,
                            d.games,
                            '#1b1540'
                          )
                        }
                      >
                        <span>{d.name}</span>
                        <span className="rb-hairline-val">{d.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================
          FOOTER
         ====================================================== */}
      <footer className="rb-footer">
        <button type="button" onClick={onBackToCollection}>
          <MeepleIcon size={16} className="rb-brand-meeple" />
          <span>Voltar ao Controle BG</span>
        </button>
        <button type="button" onClick={() => scrollToSection('rb-abertura')}>
          <span>Voltar ao início</span>
          <ArrowUp size={15} />
        </button>
      </footer>

      {/* Modais compartilhados de Drill-Down e Datas */}
      <RetrospectiveDrilldownModal
        data={drilldown}
        allGames={beta.effectiveGames}
        allBadges={beta.base.allBadges}
        showFinancials={showFinancials}
        onClose={() => setDrilldown(null)}
        onOpenGameDetails={game => onClickGameDetails(game)}
      />

      <CollectionDatesModal
        isOpen={isDatesModalOpen}
        onClose={() => setIsDatesModalOpen(false)}
        games={games}
        defaultYear={selectedYear === 'all' ? new Date().getFullYear() : selectedYear}
        onApplyBatchPatches={onPatchGamesBatch}
      />
    </div>
  );
}
