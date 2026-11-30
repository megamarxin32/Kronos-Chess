import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  History,
  Play,
  RotateCcw,
} from 'lucide-react';
import { estimateDynamicPieceValue } from '../engine/ai';
import type { GameState } from '../engine/types';

interface Props {
  snapshots: GameState[];
  viewPly: number;
  onSelectPly: (ply: number) => void;
  onBranchFromPly: (ply: number) => void;
  lastEval: { cp: number; depth: number } | null;
}

export const MoveHistoryPanel: React.FC<Props> = ({
  snapshots,
  viewPly,
  onSelectPly,
  onBranchFromPly,
  lastEval,
}) => {
  const liveState = snapshots[snapshots.length - 1];
  const viewedState = snapshots[viewPly] || liveState;
  const livePly = liveState.history.length;
  const isInspectingPast = viewPly < livePly;
  const [copiedSan, setCopiedSan] = useState(false);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [viewPly, livePly]);

  // Compute material balance on the currently viewed board
  const material = useMemo(() => {
    let wPts = 0;
    let bPts = 0;
    const capturedByW: string[] = [];
    const capturedByB: string[] = [];

    for (let r = 0; r < viewedState.variant.height; r++) {
      for (let c = 0; c < viewedState.variant.width; c++) {
        const p = viewedState.board[r]?.[c];
        if (!p) continue;
        const def = viewedState.variant.pieces[p.defId];
        if (!def || def.isRoyal) continue;
        const val = estimateDynamicPieceValue(def, viewedState.variant);
        if (p.color === 'w') wPts += val;
        else bPts += val;
      }
    }

    for (let i = 0; i < viewPly; i++) {
      const h = liveState.history[i];
      if (h?.move.capturedDefId) {
        const code = viewedState.variant.pieces[h.move.capturedDefId]?.code || '?';
        if (h.color === 'w') capturedByW.push(code);
        else capturedByB.push(code);
      }
    }

    return {
      diffPawns: Math.round((wPts - bPts) / 100),
      capturedByW,
      capturedByB,
    };
  }, [viewedState, viewPly, liveState.history]);

  const movePairs = useMemo(() => {
    const pairs: {
      turnNum: number;
      white?: { ply: number; san: string };
      black?: { ply: number; san: string };
    }[] = [];
    for (let i = 0; i < liveState.history.length; i += 2) {
      pairs.push({
        turnNum: Math.floor(i / 2) + 1,
        white: { ply: i + 1, san: liveState.history[i].move.notation },
        black: liveState.history[i + 1]
          ? { ply: i + 2, san: liveState.history[i + 1].move.notation }
          : undefined,
      });
    }
    return pairs;
  }, [liveState.history]);

  const handleCopySan = () => {
    const pgnText = movePairs
      .map((p) => `${p.turnNum}. ${p.white?.san || ''}${p.black ? ` ${p.black.san}` : ''}`)
      .join(' ');
    navigator.clipboard?.writeText(pgnText).catch(() => {});
    setCopiedSan(true);
    window.setTimeout(() => setCopiedSan(false), 1800);
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[var(--accent-text)]" />
          <h3 className="text-sm font-semibold">Historial de Jugadas (SAN)</h3>
        </div>
        <button
          type="button"
          onClick={handleCopySan}
          disabled={livePly === 0}
          className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors"
          title="Copiar notación SAN completa"
        >
          {copiedSan ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copiedSan ? 'Copiado' : 'Copiar'}
        </button>
      </div>

      {/* Transport Navigation Controls */}
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-[var(--bg-canvas)] p-1">
        <button
          type="button"
          onClick={() => onSelectPly(0)}
          disabled={viewPly === 0}
          title="Ir al inicio (Inicio)"
          className="flex items-center justify-center rounded-md py-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 transition-colors"
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(Math.max(0, viewPly - 1))}
          disabled={viewPly === 0}
          title="Jugada anterior (←)"
          className="flex items-center justify-center rounded-md py-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(Math.min(livePly, viewPly + 1))}
          disabled={viewPly >= livePly}
          title="Jugada siguiente (→)"
          className="flex items-center justify-center rounded-md py-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectPly(livePly)}
          disabled={viewPly >= livePly}
          title="Ir al turno actual (Fin)"
          className="flex items-center justify-center rounded-md py-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 transition-colors"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
      </div>

      {/* Inspection mode notice */}
      {isInspectingPast && (
        <div className="rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] p-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between font-medium">
            <span>
              Inspeccionando jugada <span className="font-mono-tabular">{viewPly}/{livePly}</span>
            </span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onSelectPly(livePly)}
              className="flex-1 flex items-center justify-center gap-1 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white py-1 text-[11px] font-semibold"
            >
              <Play className="w-3 h-3" />
              Volver al actual
            </button>
            <button
              type="button"
              onClick={() => onBranchFromPly(viewPly)}
              className="flex-1 flex items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-black/5 dark:hover:bg-white/5 py-1 text-[11px] font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              Seguir desde aquí
            </button>
          </div>
        </div>
      )}

      {/* Material & Eval Summary */}
      <div className="flex items-center justify-between text-xs rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
        <span className="text-[var(--text-muted)]">Ventaja material</span>
        <span className="font-mono-tabular font-semibold">
          {material.diffPawns > 0
            ? `Blancas +${material.diffPawns}`
            : material.diffPawns < 0
              ? `Negras +${Math.abs(material.diffPawns)}`
              : 'Igualado'}
        </span>
      </div>

      {lastEval && (
        <div className="flex items-center justify-between text-xs rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
          <span className="text-[var(--text-muted)]">Evaluación IA</span>
          <span className="font-mono-tabular font-medium">
            {lastEval.cp > 0 ? `+${(lastEval.cp / 100).toFixed(2)}` : (lastEval.cp / 100).toFixed(2)} · Prof. {lastEval.depth}
          </span>
        </div>
      )}

      {/* SAN Moves Table */}
      <div className="max-h-[260px] overflow-y-auto rounded-lg bg-[var(--bg-canvas)] p-2 font-mono-tabular text-xs space-y-0.5">
        {movePairs.length === 0 ? (
          <p className="text-[var(--text-muted)] font-sans py-6 text-center">
            Realiza el primer movimiento para registrar la notación SAN.
          </p>
        ) : (
          movePairs.map((pair) => (
            <div
              key={pair.turnNum}
              className="grid grid-cols-12 items-center gap-1 py-0.5 border-b border-[var(--border-subtle)] last:border-0"
            >
              <span className="col-span-2 text-[var(--text-muted)] pl-1">{pair.turnNum}.</span>
              {pair.white && (
                <button
                  ref={viewPly === pair.white.ply ? activeRef : undefined}
                  type="button"
                  onClick={() => onSelectPly(pair.white!.ply)}
                  className={`col-span-5 text-left rounded px-2 py-1 transition-colors ${
                    viewPly === pair.white.ply
                      ? 'bg-[var(--accent-primary)] text-white font-semibold'
                      : 'hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {pair.white.san}
                </button>
              )}
              {pair.black ? (
                <button
                  ref={viewPly === pair.black.ply ? activeRef : undefined}
                  type="button"
                  onClick={() => onSelectPly(pair.black!.ply)}
                  className={`col-span-5 text-left rounded px-2 py-1 transition-colors ${
                    viewPly === pair.black.ply
                      ? 'bg-[var(--accent-primary)] text-white font-semibold'
                      : 'hover:bg-black/5 dark:hover:bg-white/10 text-[var(--text-muted)]'
                  }`}
                >
                  {pair.black.san}
                </button>
              ) : (
                <span className="col-span-5" />
              )}
            </div>
          ))
        )}
      </div>

      {/* Captured Pieces */}
      {(material.capturedByW.length > 0 || material.capturedByB.length > 0) && (
        <div className="border-t border-[var(--border-subtle)] pt-2.5 space-y-1 text-[11px] font-mono-tabular text-[var(--text-muted)]">
          {material.capturedByW.length > 0 && (
            <div className="flex items-center justify-between">
              <span>Capturas Blancas:</span>
              <span className="text-[var(--text-primary)]">{material.capturedByW.join(' ')}</span>
            </div>
          )}
          {material.capturedByB.length > 0 && (
            <div className="flex items-center justify-between">
              <span>Capturas Negras:</span>
              <span className="text-[var(--text-primary)]">{material.capturedByB.join(' ')}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
