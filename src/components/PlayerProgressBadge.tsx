import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Dices, Layers, Settings } from 'lucide-react';
import type { LudopediaMatch } from '../types';
import { computePlayXpProgressionFromMatches } from '../utils/playsUtils';
import { formatPtBrNumber } from '../utils/retrospectiveBetaUtils';

interface PlayerProgressBadgeProps {
  matches: LudopediaMatch[];
  ludoToken: string;
  isLoading?: boolean;
  onOpenSettings?: () => void;
}

export function PlayerProgressBadge({
  matches,
  ludoToken,
  isLoading = false,
  onOpenSettings,
}: PlayerProgressBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const progression = useMemo(
    () => computePlayXpProgressionFromMatches(matches),
    [matches]
  );

  // Fechar ao clicar fora ou pressionar Escape
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const roundedHours = Math.round(progression.totalHours * 10) / 10;
  const hoursHasDecimals = Math.abs(roundedHours - Math.round(roundedHours)) > 0.01;
  const hoursLabel = hoursHasDecimals
    ? formatPtBrNumber(roundedHours, 1)
    : formatPtBrNumber(Math.round(roundedHours));
  const hoursUnit = Math.round(roundedHours) === 1 && !hoursHasDecimals ? 'hora' : 'horas';

  return (
    <div className="xp-pill-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`xp-pill-btn ${isOpen ? 'open' : ''}`}
        onClick={() => setIsOpen(v => !v)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title="Ver progressão de XP e Nível (regra RPG da Retrospectiva Alpha)"
      >
        <span className="xp-pill-icon">
          <Dices size={14} />
        </span>
        <span className="xp-pill-level">Nível {progression.level}</span>
        <span className="xp-pill-xp">{formatPtBrNumber(progression.xpTotal)} XP</span>
        {isOpen ? <ChevronUp size={14} className="xp-pill-chevron" /> : <ChevronDown size={14} className="xp-pill-chevron" />}
      </button>

      {isOpen && (
        <div className="xp-popover-card animate-fade-in" role="dialog" aria-label="Progressão de XP e Nível">
          {/* Topo: Hexágono + Nível + XP Total */}
          <div className="xp-popover-top">
            <div className="xp-popover-identity">
              <div className="xp-hex-badge" aria-hidden="true">
                <svg viewBox="0 0 64 72" width="52" height="58">
                  <polygon
                    points="32,3 60,19 60,53 32,69 4,53 4,19"
                    fill="rgba(245, 196, 81, 0.08)"
                    stroke="#d4a03c"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                </svg>
                <Dices size={20} className="xp-hex-icon" />
              </div>
              <div>
                <div className="xp-popover-kicker">Progressão</div>
                <div className="xp-popover-level">Nível {progression.level}</div>
              </div>
            </div>

            <div className="xp-popover-total">
              <strong>{formatPtBrNumber(progression.xpTotal)}</strong>
              <span>XP total</span>
            </div>
          </div>

          {/* Barra de Progresso até o próximo nível */}
          <div className="xp-progress-block">
            <div className="xp-progress-labels">
              <span>
                <strong>{formatPtBrNumber(progression.xpToNextLevel)} XP</strong> para o nível {progression.level + 1}
              </span>
              <span className="xp-progress-ratio">
                {formatPtBrNumber(progression.xpInCurrentLevel)} / {formatPtBrNumber(progression.xpPerLevel)} XP
              </span>
            </div>
            <div className="xp-progress-track">
              <div
                className="xp-progress-fill"
                style={{ width: `${Math.max(progression.xpInCurrentLevel > 0 ? 3 : 0, progression.progressPct)}%` }}
              />
            </div>
          </div>

          {/* Cards de Detalhamento da Regra RPG */}
          <div className="xp-breakdown-grid">
            <div className="xp-breakdown-card">
              <div className="xp-breakdown-head">
                <Dices size={14} className="xp-breakdown-icon" />
                <strong>
                  {formatPtBrNumber(progression.totalPlays)}{' '}
                  {progression.totalPlays === 1 ? 'partida' : 'partidas'}
                </strong>
              </div>
              <div className="xp-breakdown-rule">+100 XP por partida</div>
              <div className="xp-breakdown-val">{formatPtBrNumber(progression.playsXp)} XP</div>
            </div>

            <div className="xp-breakdown-card">
              <div className="xp-breakdown-head">
                <Clock size={14} className="xp-breakdown-icon" />
                <strong>
                  {hoursLabel} {hoursUnit}
                </strong>
              </div>
              <div className="xp-breakdown-rule">+25 XP por hora</div>
              <div className="xp-breakdown-val">{formatPtBrNumber(progression.hoursXp)} XP</div>
            </div>

            <div className="xp-breakdown-card">
              <div className="xp-breakdown-head">
                <Layers size={14} className="xp-breakdown-icon" />
                <strong>
                  {formatPtBrNumber(progression.uniqueGamesCount)}{' '}
                  {progression.uniqueGamesCount === 1 ? 'jogo diferente' : 'jogos diferentes'}
                </strong>
              </div>
              <div className="xp-breakdown-rule">+40 XP por jogo diferente</div>
              <div className="xp-breakdown-val">{formatPtBrNumber(progression.uniqueGamesXp)} XP</div>
            </div>
          </div>

          {!ludoToken && onOpenSettings && (
            <div className="xp-popover-notice">
              <span>Configure seu token da Ludopedia para sincronizar suas partidas.</span>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '0.32rem 0.65rem', fontSize: '0.74rem' }}
                onClick={() => {
                  setIsOpen(false);
                  onOpenSettings();
                }}
              >
                <Settings size={12} /> Configurar
              </button>
            </div>
          )}

          {ludoToken && isLoading && matches.length === 0 && (
            <div className="xp-popover-notice">
              <span>Sincronizando histórico de partidas da Ludopedia...</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
