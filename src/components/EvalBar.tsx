import React from 'react';
import type { EvalResult } from '../engine/types';

interface Props {
  evalResult: EvalResult;
  flipped: boolean;
  analyzing?: boolean;
}

export const EvalBar: React.FC<Props> = ({ evalResult, flipped, analyzing }) => {
  const whitePct = evalResult.whiteWinPct;
  const blackPct = 100 - whitePct;
  const whiteFavored = evalResult.whiteCp >= 0;

  const statusText =
    evalResult.mateIn === 0
      ? evalResult.whiteCp > 0
        ? 'Victoria Blancas'
        : evalResult.whiteCp < 0
          ? 'Victoria Negras'
          : 'Tablas'
      : evalResult.mateIn !== undefined
        ? evalResult.mateIn > 0
          ? `Mate Blancas en ${evalResult.mateIn}`
          : `Mate Negras en ${Math.abs(evalResult.mateIn)}`
        : Math.abs(evalResult.whiteCp) < 35
          ? 'Posición Igualada'
          : evalResult.whiteCp > 0
            ? 'Ventaja Blancas'
            : 'Ventaja Negras';

  return (
    <div
      className="flex sm:flex-col items-center gap-2 shrink-0 select-none"
      title={`Evaluación en tiempo real: ${evalResult.label} (${statusText})`}
    >
      {/* Numeric Score Pill */}
      <div
        className={`w-12 rounded-md border px-1 py-1 text-center font-mono-tabular text-[11px] font-bold leading-none transition-colors ${
          whiteFavored
            ? 'bg-[#F4EFE6] text-[#1C1917] border-stone-400'
            : 'bg-[#1D2026] text-[#F4EFE6] border-stone-600'
        }`}
      >
        {evalResult.label}
      </div>

      {/* Vertical Advantage Bar (matches board height visually on desktop; compact horizontal on xs) */}
      <div className="hidden sm:flex relative w-7 h-[420px] md:h-[500px] flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[#1D2026] shadow-inner">
        {!flipped ? (
          <>
            <div
              className="w-full bg-[#1D2026] transition-[height] duration-300 ease-out"
              style={{ height: `${blackPct}%` }}
            />
            <div
              className="w-full bg-[#F4EFE6] transition-[height] duration-300 ease-out"
              style={{ height: `${whitePct}%` }}
            />
          </>
        ) : (
          <>
            <div
              className="w-full bg-[#F4EFE6] transition-[height] duration-300 ease-out"
              style={{ height: `${whitePct}%` }}
            />
            <div
              className="w-full bg-[#1D2026] transition-[height] duration-300 ease-out"
              style={{ height: `${blackPct}%` }}
            />
          </>
        )}

        {/* Center 50/50 equilibrium tick */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-[var(--accent-primary)]/70" />
      </div>

      {/* Horizontal compact bar on small screens */}
      <div className="flex sm:hidden relative flex-1 h-4 min-w-[160px] overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[#1D2026]">
        <div
          className="h-full bg-[#F4EFE6] transition-[width] duration-300 ease-out"
          style={{ width: `${whitePct}%` }}
        />
        <div
          className="h-full bg-[#1D2026] transition-[width] duration-300 ease-out"
          style={{ width: `${blackPct}%` }}
        />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] bg-[var(--accent-primary)]/80" />
      </div>

      {/* Status caption */}
      <span className="text-[10px] text-center font-medium text-[var(--text-muted)] max-w-[68px] leading-tight">
        {analyzing ? 'Analizando…' : statusText}
      </span>
    </div>
  );
};
