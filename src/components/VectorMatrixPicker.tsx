import React from 'react';
import { StudioTooltip } from './StudioTooltip';

interface Props {
  vectors: [number, number][];
  onChange: (next: [number, number][]) => void;
}

export const VectorMatrixPicker: React.FC<Props> = ({ vectors, onChange }) => {
  const hasVec = (dr: number, dc: number) =>
    vectors.some(([vr, vc]) => vr === dr && vc === dc);

  const toggleVec = (dr: number, dc: number) => {
    if (dr === 0 && dc === 0) return;
    if (hasVec(dr, dc)) {
      onChange(vectors.filter(([vr, vc]) => vr !== dr || vc !== dc));
    } else {
      onChange([...vectors, [dr, dc]]);
    }
  };

  const applyPattern = (pts: [number, number][]) => {
    onChange(pts);
  };

  return (
    <div className="mt-2 rounded-lg bg-black/25 p-2.5 text-white border border-white/15 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-white/90">
          Matriz de Vectores 5×5 ({vectors.length} activos)
        </span>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => applyPattern([[-2, 0], [2, 0], [0, -2], [0, 2]])}
            className="rounded bg-white/15 hover:bg-white/25 px-1.5 py-0.5 text-[10px]"
          >
            Cruz 2
          </button>
          <button
            type="button"
            onClick={() =>
              applyPattern([
                [-2, -1], [-2, 1], [-1, -2], [-1, 2],
                [1, -2], [1, 2], [2, -1], [2, 1],
              ])
            }
            className="rounded bg-white/15 hover:bg-white/25 px-1.5 py-0.5 text-[10px]"
          >
            Caballo L
          </button>
          <button
            type="button"
            onClick={() => applyPattern([[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1]])}
            className="rounded bg-white/15 hover:bg-white/25 px-1.5 py-0.5 text-[10px]"
          >
            Frente 5
          </button>
          <button
            type="button"
            onClick={() => applyPattern([])}
            className="rounded bg-rose-500/30 hover:bg-rose-500/50 px-1.5 py-0.5 text-[10px]"
          >
            Vaciar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-5 grid-rows-5 gap-1 w-36 mx-auto">
        {[-2, -1, 0, 1, 2].map((dr) =>
          [-2, -1, 0, 1, 2].map((dc) => {
            const isCenter = dr === 0 && dc === 0;
            const active = hasVec(dr, dc);
            return (
              <StudioTooltip
                key={`${dr},${dc}`}
                title={isCenter ? 'Origen de la pieza' : `Vector (${dr}, ${dc})`}
                description={
                  isCenter
                    ? 'Casilla actual desde donde parte el desplazamiento.'
                    : `Activa o desactiva el vector relativo fila ${dr >= 0 ? `+${dr}` : dr}, col ${dc >= 0 ? `+${dc}` : dc}.`
                }
              >
                <button
                  type="button"
                  disabled={isCenter}
                  onClick={() => toggleVec(dr, dc)}
                  className={`w-6 h-6 aspect-square rounded text-[10px] font-mono-tabular flex items-center justify-center transition-colors ${
                    isCenter
                      ? 'bg-amber-400 text-stone-950 font-bold cursor-default'
                      : active
                        ? 'bg-emerald-400 text-stone-950 font-bold shadow-sm'
                        : 'bg-white/10 hover:bg-white/25 text-white/70'
                  }`}
                >
                  {isCenter ? '★' : active ? '●' : '·'}
                </button>
              </StudioTooltip>
            );
          })
        )}
      </div>
    </div>
  );
};
