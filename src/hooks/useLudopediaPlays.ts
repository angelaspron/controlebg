import { useCallback, useEffect, useRef, useState } from 'react';
import type { LudopediaMatch, LudopediaMeProfile, LudopediaWishlistItem } from '../types';
import { fetchAllLudopediaPlays, fetchLudopediaMe } from '../services/ludopediaService';
import { normalizeGameName } from '../utils/nameMatcher';

interface RetroCachePayload {
  updatedAt: string;
  me: LudopediaMeProfile | null;
  matches: LudopediaMatch[];
  wishlist?: LudopediaWishlistItem[];
}

const getRetroCacheKey = (userId?: string) =>
  userId ? `boardgame_manager_retro_cache_${userId}` : 'boardgame_manager_retro_cache';

export function useLudopediaPlays(params: {
  userId?: string;
  ludoToken: string;
  onSyncPlayCounts?: (countsByLudoId: Record<string, number>, countsByName: Record<string, number>) => void;
}) {
  const { userId, ludoToken, onSyncPlayCounts } = params;

  const [matches, setMatches] = useState<LudopediaMatch[]>([]);
  const [meProfile, setMeProfile] = useState<LudopediaMeProfile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cacheHydrated, setCacheHydrated] = useState(false);
  const autoSyncedTokenRef = useRef<string | null>(null);

  // Carregar cache local ao montar / trocar de usuário
  useEffect(() => {
    setCacheHydrated(false);
    try {
      const raw = localStorage.getItem(getRetroCacheKey(userId));
      if (raw) {
        const parsed = JSON.parse(raw) as RetroCachePayload;
        if (Array.isArray(parsed.matches)) setMatches(parsed.matches);
        if (parsed.me) setMeProfile(parsed.me);
        if (parsed.updatedAt) setLastSyncedAt(parsed.updatedAt);
      } else {
        setMatches([]);
        setMeProfile(null);
        setLastSyncedAt(null);
      }
    } catch {
      // Ignora cache corrompido
    } finally {
      setCacheHydrated(true);
    }
  }, [userId]);

  const syncPlays = useCallback(
    async (force = false) => {
      if (!ludoToken) return;
      if (!force && matches.length > 0 && meProfile) return;

      setIsLoading(true);
      setError(null);
      setLoadingProgress(null);

      try {
        const [playsRes, meRes] = await Promise.all([
          fetchAllLudopediaPlays(ludoToken, (loaded, total) => {
            setLoadingProgress({ loaded, total });
          }),
          fetchLudopediaMe(ludoToken).catch(() => null),
        ]);

        const fetchedMatches = playsRes.partidas || [];
        setMatches(fetchedMatches);
        if (meRes) setMeProfile(meRes);

        const nowIso = new Date().toISOString();
        setLastSyncedAt(nowIso);

        try {
          const cacheKey = getRetroCacheKey(userId);
          let existingWishlist: LudopediaWishlistItem[] = [];
          const prevRaw = localStorage.getItem(cacheKey);
          if (prevRaw) {
            const prevParsed = JSON.parse(prevRaw) as RetroCachePayload;
            if (Array.isArray(prevParsed.wishlist)) existingWishlist = prevParsed.wishlist;
          }
          const payload: RetroCachePayload = {
            updatedAt: nowIso,
            me: meRes || meProfile,
            matches: fetchedMatches,
            wishlist: existingWishlist,
          };
          localStorage.setItem(cacheKey, JSON.stringify(payload));
        } catch {
          // Ignora limite de quota do localStorage
        }

        if (onSyncPlayCounts && fetchedMatches.length > 0) {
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
                  const eid = String(exp.id_jogo);
                  countsByLudoId[eid] = (countsByLudoId[eid] || 0) + pCount;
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
        console.error('Erro ao sincronizar partidas da Ludopedia:', err);
        setError(err?.message || 'Erro ao buscar histórico de partidas da Ludopedia.');
      } finally {
        setIsLoading(false);
        setLoadingProgress(null);
      }
    },
    [ludoToken, matches.length, meProfile, onSyncPlayCounts, userId]
  );

  // Auto-sincronizar na primeira abertura se houver token e o cache ainda estiver vazio
  useEffect(() => {
    if (!cacheHydrated || !ludoToken) return;
    if (matches.length === 0 && !isLoading && autoSyncedTokenRef.current !== ludoToken) {
      autoSyncedTokenRef.current = ludoToken;
      void syncPlays(false);
    }
  }, [cacheHydrated, ludoToken, matches.length, isLoading, syncPlays]);

  return {
    matches,
    meProfile,
    isLoading,
    loadingProgress,
    error,
    lastSyncedAt,
    syncPlays,
  };
}
