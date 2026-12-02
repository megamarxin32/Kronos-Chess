import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Braces,
  Copy,
  Eye,
  EyeOff,
  Flame,
  GripVertical,
  Move,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { SANDBOX_CODE_VARIABLES } from '../engine/jsSandbox';
import { AFTER_CAPTURE_CATALOG, SPECIAL_ABILITY_BLOCK_CATALOG } from '../engine/presets';
import type {
  AfterCaptureEffectId,
  BlockCondition,
  BlockKind,
  DirectionGroup,
  EffectTargetFilter,
  MovementBlock,
  PieceDefinition,
  SpecialAbilityBlockId,
  SpecialTileType,
} from '../engine/types';
import { StudioTooltip } from './StudioTooltip';
import { VectorMatrixPicker } from './VectorMatrixPicker';

interface Props {
  piece: PieceDefinition;
  allPieces: Record<string, PieceDefinition>;
  onChangeBlocks: (blocks: MovementBlock[]) => void;
  onInsertJsSnippet: (snippet: string) => void;
}

type ScratchCategory = 'movimiento' | 'avanzados' | 'despues_comer' | 'habilidad' | 'variables';

interface PaletteTemplate {
  key: string;
  category: Exclude<ScratchCategory, 'variables'>;
  title: string;
  subtitle: string;
  block: Omit<MovementBlock, 'id'>;
}

const MOVEMENT_TEMPLATES: PaletteTemplate[] = [
  {
    key: 'slide',
    category: 'movimiento',
    title: 'Deslizar en línea',
    subtitle: 'Torre / Alfil / Dama',
    block: { kind: 'slide', directions: 'orthogonal', maxRange: 0, condition: 'always', label: 'Deslizar' },
  },
  {
    key: 'leap',
    category: 'movimiento',
    title: 'Saltar obstáculo',
    subtitle: 'Caballo, Camello, Cebra o 5×5',
    block: { kind: 'leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Saltar' },
  },
  {
    key: 'step',
    category: 'movimiento',
    title: 'Paso corto (1 casilla)',
    subtitle: 'Movimiento estilo Rey',
    block: { kind: 'step', directions: 'omnidirectional', maxRange: 1, condition: 'always', label: 'Paso Corto' },
  },
  {
    key: 'nightrider',
    category: 'movimiento',
    title: 'Jinete Nocturno',
    subtitle: 'Encadena saltos en L',
    block: { kind: 'nightrider', directions: 'knight_l', maxRange: 0, condition: 'always', label: 'Jinete Nocturno' },
  },
  {
    key: 'cannon_hop',
    category: 'movimiento',
    title: 'Cañón (Salta 1 para comer)',
    subtitle: 'Estilo Xiangqi',
    block: { kind: 'cannon_hop', directions: 'orthogonal', maxRange: 0, condition: 'always', label: 'Cañón' },
  },
  {
    key: 'grasshopper',
    category: 'movimiento',
    title: 'Saltamontes',
    subtitle: 'Aterriza justo tras 1 pieza',
    block: { kind: 'grasshopper', directions: 'omnidirectional', maxRange: 0, condition: 'always', label: 'Saltamontes' },
  },
  {
    key: 'pawn_march',
    category: 'movimiento',
    title: 'Marcha de Peón',
    subtitle: 'Avanza 1/2 y come diagonal',
    block: { kind: 'pawn_march', directions: 'forward', maxRange: 1, condition: 'always', label: 'Marcha Peón' },
  },
  {
    key: 'berolina',
    category: 'movimiento',
    title: 'Peón Berolina',
    subtitle: 'Avanza diagonal, come recto',
    block: { kind: 'berolina', directions: 'forward_diagonal', maxRange: 1, condition: 'always', label: 'Berolina' },
  },
  {
    key: 'ranged_strike',
    category: 'movimiento',
    title: 'Disparo a Distancia ⚡',
    subtitle: 'Elimina sin moverse',
    block: { kind: 'ranged_strike', directions: 'orthogonal', maxRange: 3, condition: 'always', label: 'Disparo' },
  },
  {
    key: 'swap_ally',
    category: 'movimiento',
    title: 'Intercambio con Aliado ⇄',
    subtitle: 'Transposición táctica',
    block: { kind: 'swap_ally', directions: 'omnidirectional', maxRange: 2, condition: 'always', label: 'Intercambio' },
  },
];

const ADVANCED_TEMPLATES: PaletteTemplate[] = [
  {
    key: 'trample',
    category: 'avanzados',
    title: 'Embestida Arrolladora',
    subtitle: 'Salta sobre 1 enemigo y continúa',
    block: { kind: 'trample', directions: 'orthogonal', maxRange: 4, condition: 'always', label: 'Embestida' },
  },
  {
    key: 'crooked_slide',
    category: 'avanzados',
    title: 'Deslizamiento Zigzag',
    subtitle: 'Alterna diagonal izq/der',
    block: { kind: 'crooked_slide', directions: 'forward', maxRange: 4, condition: 'always', label: 'Zigzag Frontal' },
  },
  {
    key: 'edge_slide',
    category: 'avanzados',
    title: 'Corredor de Borde',
    subtitle: 'Solo si toca el borde exterior',
    block: { kind: 'edge_slide', directions: 'orthogonal', maxRange: 6, condition: 'always', label: 'Borde Rápido' },
  },
  {
    key: 'royal_escort',
    category: 'avanzados',
    title: 'Escolta Real',
    subtitle: 'Se activa cerca de tu Rey',
    block: { kind: 'royal_escort', directions: 'omnidirectional', maxRange: 2, condition: 'always', label: 'Escolta Real' },
  },
  {
    key: 'conditional_leap',
    category: 'avanzados',
    title: 'Salto de Emergencia',
    subtitle: 'En centro o desventaja material',
    block: { kind: 'conditional_leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Salto Emergencia' },
  },
  {
    key: 'diagonal_hop',
    category: 'avanzados',
    title: 'Salto sobre Obstáculo Diagonal',
    subtitle: 'Salta 1 pieza en diagonal',
    block: { kind: 'diagonal_hop', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Salto Diagonal' },
  },
  {
    key: 'custom_5x5',
    category: 'avanzados',
    title: 'Patrón Vectorial 5×5',
    subtitle: 'Cuadrícula libre de vectores',
    block: {
      kind: 'leap',
      directions: 'custom',
      customVectors: [[-2, 0], [2, 0], [0, -2], [0, 2]],
      maxRange: 1,
      condition: 'always',
      label: 'Vectores 5×5',
    },
  },
];

const CATEGORY_META: Record<
  ScratchCategory,
  { label: string; color: string; bg: string; border: string; icon: React.ReactNode; desc: string }
> = {
  movimiento: {
    label: 'Movimiento',
    color: '#4C97FF',
    bg: 'bg-[#2563EB]',
    border: 'border-[#60A5FA]',
    icon: <Move className="w-3.5 h-3.5" />,
    desc: 'Bloques azules de desplazamiento básico, saltos, deslizamientos y disparos.',
  },
  avanzados: {
    label: 'Avanzados',
    color: '#0FBD8C',
    bg: 'bg-[#059669]',
    border: 'border-[#34D399]',
    icon: <Sparkles className="w-3.5 h-3.5" />,
    desc: 'Bloques especiales de patrón zigzag, embestida, borde, escolta real y cuadrícula 5×5.',
  },
  despues_comer: {
    label: 'Después de Comer (16)',
    color: '#EC4899',
    bg: 'bg-[#DB2777]',
    border: 'border-[#F472B6]',
    icon: <Flame className="w-3.5 h-3.5" />,
    desc: '16 efectos reactivos que se disparan automáticamente cuando esta pieza captura a un rival.',
  },
  habilidad: {
    label: 'Habilidad Especial (16)',
    color: '#8B5CF6',
    bg: 'bg-[#7C3AED]',
    border: 'border-[#A78BFA]',
    icon: <Zap className="w-3.5 h-3.5" />,
    desc: '16 habilidades pasivas y activas configurables por cargas, alcance o tipo de refuerzo.',
  },
  variables: {
    label: 'Variables JS',
    color: '#D97706',
    bg: 'bg-[#D97706]',
    border: 'border-[#FBBF24]',
    icon: <Braces className="w-3.5 h-3.5" />,
    desc: 'Variables de contexto en vivo (ctx.*) listas para usar en la pestaña Código JS.',
  },
};

function getBlockTheme(kind: BlockKind): { bg: string; border: string; notch: string; catLabel: string } {
  if (kind === 'after_capture') {
    return {
      bg: '#BE185D',
      border: '#F472B6',
      notch: '#9D174D',
      catLabel: 'Después de Comer',
    };
  }
  if (kind === 'special_ability') {
    return {
      bg: '#6D28D9',
      border: '#A78BFA',
      notch: '#5B21B6',
      catLabel: 'Habilidad Especial',
    };
  }
  if (
    kind === 'trample' ||
    kind === 'crooked_slide' ||
    kind === 'edge_slide' ||
    kind === 'royal_escort' ||
    kind === 'conditional_leap' ||
    kind === 'diagonal_hop'
  ) {
    return {
      bg: '#047857',
      border: '#34D399',
      notch: '#065F46',
      catLabel: 'Avanzado',
    };
  }
  return {
    bg: '#1D4ED8',
    border: '#60A5FA',
    notch: '#1E40AF',
    catLabel: 'Movimiento',
  };
}

export const ScratchBlockWorkspace: React.FC<Props> = ({
  piece,
  allPieces,
  onChangeBlocks,
  onInsertJsSnippet,
}) => {
  const [activeCategory, setActiveCategory] = useState<ScratchCategory>('movimiento');
  const [paletteQuery, setPaletteQuery] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const nonRoyalPieces = useMemo(
    () => Object.values(allPieces).filter((p) => !p.isRoyal),
    [allPieces]
  );

  const appendBlock = (template: Omit<MovementBlock, 'id'>) => {
    const newBlk: MovementBlock = {
      ...JSON.parse(JSON.stringify(template)),
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      enabled: true,
    };
    onChangeBlocks([...piece.blocks, newBlk]);
  };

  const updateBlock = (idx: number, patch: Partial<MovementBlock>) => {
    const next = piece.blocks.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    onChangeBlocks(next);
  };

  const removeBlock = (idx: number) => {
    onChangeBlocks(piece.blocks.filter((_, i) => i !== idx));
  };

  const duplicateBlock = (idx: number) => {
    const target = piece.blocks[idx];
    if (!target) return;
    const copy: MovementBlock = {
      ...JSON.parse(JSON.stringify(target)),
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    const next = [...piece.blocks];
    next.splice(idx + 1, 0, copy);
    onChangeBlocks(next);
  };

  const moveBlock = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= piece.blocks.length || fromIdx === toIdx) return;
    const next = [...piece.blocks];
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    onChangeBlocks(next);
  };

  const filteredAfterCapture = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return AFTER_CAPTURE_CATALOG;
    return AFTER_CAPTURE_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [paletteQuery]);

  const filteredSpecialAbilities = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return SPECIAL_ABILITY_BLOCK_CATALOG;
    return SPECIAL_ABILITY_BLOCK_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [paletteQuery]);

  const filteredMovement = useMemo(() => {
    const src = activeCategory === 'avanzados' ? ADVANCED_TEMPLATES : MOVEMENT_TEMPLATES;
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return src;
    return src.filter(
      (t) => t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q)
    );
  }, [activeCategory, paletteQuery]);

  const handleWorkspaceDrop = (e: React.DragEvent, targetIdx?: number) => {
    e.preventDefault();
    const payload = e.dataTransfer.getData('application/x-kronos-template');
    if (payload) {
      try {
        const parsed = JSON.parse(payload) as Omit<MovementBlock, 'id'>;
        const newBlk: MovementBlock = {
          ...parsed,
          id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          enabled: true,
        };
        if (targetIdx !== undefined) {
          const next = [...piece.blocks];
          next.splice(targetIdx, 0, newBlk);
          onChangeBlocks(next);
        } else {
          onChangeBlocks([...piece.blocks, newBlk]);
        }
      } catch {
        // ignore invalid drop
      }
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }

    if (dragIndex !== null && targetIdx !== undefined && dragIndex !== targetIdx) {
      moveBlock(dragIndex, targetIdx);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  return (
    <div className="space-y-3">
      {/* Scratch Category Selector Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[var(--bg-canvas)] p-1.5 border border-[var(--border-subtle)]">
        {(Object.keys(CATEGORY_META) as ScratchCategory[]).map((cat) => {
          const meta = CATEGORY_META[cat];
          const active = activeCategory === cat;
          return (
            <StudioTooltip key={cat} title={meta.label} description={meta.desc}>
              <button
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap ${
                  active ? `${meta.bg} text-white shadow-sm` : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                  style={{ backgroundColor: meta.color }}
                />
                {meta.icon}
                <span>{meta.label}</span>
              </button>
            </StudioTooltip>
          );
        })}
      </div>

      {/* Scratch Palette Box */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">
            Paleta Scratch · Haz clic o arrastra un bloque a la pila
          </span>
          <div className="relative flex-1 max-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
              placeholder="Filtrar bloques..."
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-7 pr-2 py-1 text-[11px]"
            />
          </div>
        </div>

        <div className="max-h-44 overflow-y-auto pr-1">
          {(activeCategory === 'movimiento' || activeCategory === 'avanzados') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {filteredMovement.map((tpl) => {
                const bg = activeCategory === 'avanzados' ? '#047857' : '#1D4ED8';
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-kronos-template', JSON.stringify(tpl.block));
                    }}
                    onClick={() => appendBlock(tpl.block)}
                    style={{ backgroundColor: bg }}
                    className="group flex items-center justify-between gap-2 rounded-lg border border-white/20 px-2.5 py-2 text-left text-white shadow-sm hover:brightness-110 transition-all cursor-grab active:cursor-grabbing"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold truncate">{tpl.title}</div>
                      <div className="text-[10px] text-white/80 truncate">{tpl.subtitle}</div>
                    </div>
                    <Plus className="w-3.5 h-3.5 shrink-0 opacity-80 group-hover:opacity-100" />
                  </button>
                );
              })}
            </div>
          )}

          {activeCategory === 'despues_comer' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {filteredAfterCapture.map((opt) => {
                const tpl: Omit<MovementBlock, 'id'> = {
                  kind: 'after_capture',
                  directions: 'omnidirectional',
                  maxRange: 1,
                  condition: 'always',
                  afterCaptureEffect: opt.id,
                  effectRadius: 1,
                  effectDuration: 2,
                  effectTarget: 'non_royal',
                  effectSpawnDefId: 'pawn',
                  effectTileType: opt.id === 'sanctify_square' ? 'sanctuary' : 'trap',
                  valueLimit: 400,
                  label: `Al comer: ${opt.name}`,
                };
                return (
                  <StudioTooltip key={opt.id} title={`Después de comer: ${opt.name}`} description={opt.description} className="block w-full">
                    <button
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-kronos-template', JSON.stringify(tpl));
                      }}
                      onClick={() => appendBlock(tpl)}
                      className="w-full group flex items-center justify-between gap-2 rounded-lg border border-pink-300/30 bg-[#BE185D] px-2.5 py-2 text-left text-white shadow-sm hover:brightness-110 transition-all cursor-grab active:cursor-grabbing"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold truncate">{opt.name}</div>
                        <div className="text-[10px] text-pink-100/85 truncate">{opt.category} · +{opt.powerBonus} cp</div>
                      </div>
                      <Plus className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    </button>
                  </StudioTooltip>
                );
              })}
            </div>
          )}

          {activeCategory === 'habilidad' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {filteredSpecialAbilities.map((opt) => {
                const tpl: Omit<MovementBlock, 'id'> = {
                  kind: 'special_ability',
                  directions: 'orthogonal',
                  maxRange: opt.id === 'ranged_shot' ? 3 : opt.id === 'trample_enemies' ? 4 : 2,
                  condition: 'always',
                  specialAbilityEffect: opt.id,
                  effectDuration: opt.id === 'shield_armor' ? 1 : 2,
                  effectSpawnDefId: 'pawn',
                  label: `Habilidad: ${opt.name}`,
                };
                return (
                  <StudioTooltip key={opt.id} title={`Habilidad: ${opt.name}`} description={opt.description} className="block w-full">
                    <button
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-kronos-template', JSON.stringify(tpl));
                      }}
                      onClick={() => appendBlock(tpl)}
                      className="w-full group flex items-center justify-between gap-2 rounded-lg border border-violet-300/30 bg-[#6D28D9] px-2.5 py-2 text-left text-white shadow-sm hover:brightness-110 transition-all cursor-grab active:cursor-grabbing"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold truncate">{opt.name}</div>
                        <div className="text-[10px] text-violet-100/85 truncate">{opt.category} · +{opt.powerBonus} cp</div>
                      </div>
                      <Plus className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    </button>
                  </StudioTooltip>
                );
              })}
            </div>
          )}

          {activeCategory === 'variables' && (
            <div className="flex flex-wrap gap-1.5">
              {SANDBOX_CODE_VARIABLES.map((v) => (
                <StudioTooltip key={v.name} title={v.name} description={`${v.description} · Haz clic para insertarlo en el editor de Código JS.`}>
                  <button
                    type="button"
                    onClick={() => onInsertJsSnippet(v.snippet)}
                    className="rounded-full bg-[#B45309] hover:bg-[#D97706] border border-amber-300/40 text-white px-3 py-1 text-[11px] font-mono-tabular font-semibold shadow-sm transition-colors"
                  >
                    ({v.name})
                  </button>
                </StudioTooltip>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Scratch Workspace Assembly Stack */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => handleWorkspaceDrop(e)}
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 max-h-[380px] overflow-y-auto space-y-0"
      >
        {/* Scratch Hat Event Block */}
        <div className="relative select-none">
          <div className="inline-flex items-center gap-2 rounded-t-2xl rounded-br-xl bg-[#D97706] border border-amber-300/50 px-3.5 py-2 text-xs font-bold text-white shadow">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-200" />
            <span>Cuando se mueva</span>
            <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-semibold">
              {piece.name || 'Pieza'}
            </span>
            <span className="text-amber-100/80 text-[10px] font-normal">
              ({piece.blocks.filter((b) => b.enabled !== false).length} bloques activos)
            </span>
          </div>
          {/* Connector notch tab */}
          <div className="ml-6 w-7 h-1.5 bg-[#B45309] rounded-b-sm" />
        </div>

        {piece.blocks.length === 0 ? (
          <div className="mt-1 rounded-xl border-2 border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
            Arrastra o haz clic en cualquier bloque azul, fucsia (&ldquo;Después de Comer&rdquo;) o violeta (&ldquo;Habilidad Especial&rdquo;) de la paleta superior para encajarlo aquí.
          </div>
        ) : (
          <div className="space-y-0">
            {piece.blocks.map((blk, idx) => {
              const theme = getBlockTheme(blk.kind);
              const isPaused = blk.enabled === false;
              const isAfterCapture = blk.kind === 'after_capture';
              const isSpecialAbility = blk.kind === 'special_ability';
              const acMeta = isAfterCapture
                ? AFTER_CAPTURE_CATALOG.find((a) => a.id === blk.afterCaptureEffect) || AFTER_CAPTURE_CATALOG[0]
                : null;
              const saMeta = isSpecialAbility
                ? SPECIAL_ABILITY_BLOCK_CATALOG.find((a) => a.id === blk.specialAbilityEffect) ||
                  SPECIAL_ABILITY_BLOCK_CATALOG[0]
                : null;

              const needsDirections =
                (!isAfterCapture && !isSpecialAbility && blk.kind !== 'pawn_march' && blk.kind !== 'berolina' && blk.kind !== 'crooked_slide' && blk.kind !== 'edge_slide' && blk.kind !== 'royal_escort') ||
                (isSpecialAbility && saMeta?.supportsDirections);

              const needsRange =
                (!isAfterCapture && !isSpecialAbility && blk.kind !== 'pawn_march' && blk.kind !== 'berolina' && blk.kind !== 'leap' && blk.kind !== 'step') ||
                (isSpecialAbility && saMeta?.supportsRange);

              return (
                <div
                  key={blk.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDrop={(e) => {
                    e.stopPropagation();
                    handleWorkspaceDrop(e, idx);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`relative transition-all ${
                    dragOverIndex === idx ? 'ring-2 ring-amber-400 rounded-xl' : ''
                  } ${isPaused ? 'opacity-50 grayscale-[40%]' : ''}`}
                >
                  {/* Puzzle Block Body */}
                  <div
                    style={{
                      backgroundColor: theme.bg,
                      borderColor: theme.border,
                    }}
                    className="relative rounded-xl border px-3 py-2.5 text-white shadow-md"
                  >
                    {/* Header Row: Grip + Category Tag + Quick Actions */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-white/70 cursor-grab shrink-0" />
                        <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                          {theme.catLabel}
                        </span>
                        <span className="text-[11px] font-semibold truncate text-white/95">
                          #{idx + 1}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <StudioTooltip title="Subir bloque" description="Mueve este bloque una posición hacia arriba en la secuencia Scratch.">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBlock(idx, idx - 1)}
                            className="p-1 rounded hover:bg-white/20 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                        </StudioTooltip>
                        <StudioTooltip title="Bajar bloque" description="Mueve este bloque una posición hacia abajo en la secuencia Scratch.">
                          <button
                            type="button"
                            disabled={idx === piece.blocks.length - 1}
                            onClick={() => moveBlock(idx, idx + 1)}
                            className="p-1 rounded hover:bg-white/20 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </StudioTooltip>
                        <StudioTooltip title={isPaused ? 'Activar bloque' : 'Pausar bloque'} description="Activa o desactiva temporalmente este bloque sin eliminarlo.">
                          <button
                            type="button"
                            onClick={() => updateBlock(idx, { enabled: isPaused })}
                            className="p-1 rounded hover:bg-white/20"
                          >
                            {isPaused ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                        </StudioTooltip>
                        <StudioTooltip title="Duplicar bloque" description="Inserta una copia exacta de este bloque justo debajo.">
                          <button
                            type="button"
                            onClick={() => duplicateBlock(idx)}
                            className="p-1 rounded hover:bg-white/20"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </StudioTooltip>
                        <StudioTooltip title="Eliminar bloque" description="Elimina este bloque de la pieza y recompila el código JS.">
                          <button
                            type="button"
                            onClick={() => removeBlock(idx)}
                            className="p-1 rounded hover:bg-rose-500/50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </StudioTooltip>
                      </div>
                    </div>

                    {/* Scratch Inline Sentence Slots */}
                    {isAfterCapture ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                        <span>Al capturar ejecutar</span>
                        <select
                          value={blk.afterCaptureEffect || 'gain_shield'}
                          onChange={(e) => {
                            const eff = e.target.value as AfterCaptureEffectId;
                            const found = AFTER_CAPTURE_CATALOG.find((a) => a.id === eff);
                            updateBlock(idx, {
                              afterCaptureEffect: eff,
                              label: `Al comer: ${found?.name || eff}`,
                            });
                          }}
                          className="max-w-full rounded-full bg-white text-stone-900 font-semibold px-2.5 py-0.5 text-[11px] focus:outline-none"
                        >
                          {AFTER_CAPTURE_CATALOG.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.name}
                            </option>
                          ))}
                        </select>

                        {acMeta?.supportsRadius && (
                          <>
                            <span>radio</span>
                            <select
                              value={blk.effectRadius ?? 1}
                              onChange={(e) => updateBlock(idx, { effectRadius: Number(e.target.value) })}
                              className="rounded-full bg-white text-stone-900 font-mono-tabular font-semibold px-2 py-0.5 text-[11px]"
                            >
                              <option value={1}>1 (3×3)</option>
                              <option value={2}>2 (5×5)</option>
                              <option value={3}>3 (7×7)</option>
                            </select>
                          </>
                        )}

                        {acMeta?.supportsDuration && (
                          <>
                            <span>{blk.afterCaptureEffect === 'gain_shield' ? 'cargas +' : blk.afterCaptureEffect === 'strip_shields' ? 'quitar' : 'turnos'}</span>
                            <select
                              value={blk.effectDuration ?? 2}
                              onChange={(e) => updateBlock(idx, { effectDuration: Number(e.target.value) })}
                              className="rounded-full bg-white text-stone-900 font-mono-tabular font-semibold px-2 py-0.5 text-[11px]"
                            >
                              <option value={1}>1</option>
                              <option value={2}>2</option>
                              <option value={3}>3</option>
                              <option value={4}>4</option>
                            </select>
                          </>
                        )}

                        {acMeta?.supportsTarget && (
                          <>
                            <span>afecta a</span>
                            <select
                              value={blk.effectTarget || 'non_royal'}
                              onChange={(e) => updateBlock(idx, { effectTarget: e.target.value as EffectTargetFilter })}
                              className="rounded-full bg-white text-stone-900 font-semibold px-2 py-0.5 text-[11px]"
                            >
                              <option value="non_royal">No reales</option>
                              <option value="enemies">Solo enemigos</option>
                              <option value="allies">Solo aliados</option>
                              <option value="all">Todas (incl. Rey)</option>
                            </select>
                          </>
                        )}

                        {acMeta?.supportsSpawnPiece && (
                          <>
                            <span>pieza</span>
                            <select
                              value={blk.effectSpawnDefId || 'pawn'}
                              onChange={(e) => updateBlock(idx, { effectSpawnDefId: e.target.value })}
                              className="rounded-full bg-white text-stone-900 font-semibold px-2 py-0.5 text-[11px]"
                            >
                              {blk.afterCaptureEffect === 'morph_captured' && (
                                <option value="captured">La pieza comida</option>
                              )}
                              {nonRoyalPieces.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          </>
                        )}

                        {acMeta?.supportsTileType && (
                          <>
                            <span>casilla</span>
                            <select
                              value={blk.effectTileType || 'trap'}
                              onChange={(e) => updateBlock(idx, { effectTileType: e.target.value as SpecialTileType })}
                              className="rounded-full bg-white text-stone-900 font-semibold px-2 py-0.5 text-[11px]"
                            >
                              <option value="trap">Trampa</option>
                              <option value="ice">Hielo</option>
                              <option value="sanctuary">Santuario</option>
                              <option value="heal">Forja Escudo</option>
                              <option value="boost">Impulsor</option>
                            </select>
                          </>
                        )}

                        {acMeta?.supportsValueLimit && (
                          <>
                            <span>valor máx</span>
                            <select
                              value={blk.valueLimit ?? 400}
                              onChange={(e) => updateBlock(idx, { valueLimit: Number(e.target.value) })}
                              className="rounded-full bg-white text-stone-900 font-mono-tabular font-semibold px-2 py-0.5 text-[11px]"
                            >
                              <option value={150}>150 cp (Peones)</option>
                              <option value={350}>350 cp (Menores)</option>
                              <option value={600}>600 cp (Torres/Híbr.)</option>
                              <option value={950}>950 cp (Cualquiera)</option>
                            </select>
                          </>
                        )}
                      </div>
                    ) : isSpecialAbility ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                        <span>Activar habilidad</span>
                        <select
                          value={blk.specialAbilityEffect || 'shield_armor'}
                          onChange={(e) => {
                            const eff = e.target.value as SpecialAbilityBlockId;
                            const found = SPECIAL_ABILITY_BLOCK_CATALOG.find((a) => a.id === eff);
                            updateBlock(idx, {
                              specialAbilityEffect: eff,
                              label: `Habilidad: ${found?.name || eff}`,
                            });
                          }}
                          className="max-w-full rounded-full bg-white text-stone-900 font-semibold px-2.5 py-0.5 text-[11px] focus:outline-none"
                        >
                          {SPECIAL_ABILITY_BLOCK_CATALOG.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.name}
                            </option>
                          ))}
                        </select>

                        {saMeta?.supportsRange && (
                          <>
                            <span>alcance</span>
                            <input
                              type="number"
                              min={1}
                              max={8}
                              value={blk.maxRange || 3}
                              onChange={(e) =>
                                updateBlock(idx, { maxRange: Math.max(1, Math.min(8, Number(e.target.value))) })
                              }
                              className="w-12 rounded-full bg-white text-stone-900 font-mono-tabular font-bold px-2 py-0.5 text-center text-[11px]"
                            />
                          </>
                        )}

                        {saMeta?.supportsDirections && (
                          <>
                            <span>dirección</span>
                            <select
                              value={blk.directions}
                              onChange={(e) => updateBlock(idx, { directions: e.target.value as DirectionGroup })}
                              className="rounded-full bg-white text-stone-900 font-semibold px-2 py-0.5 text-[11px]"
                            >
                              <option value="orthogonal">Ortogonal</option>
                              <option value="diagonal">Diagonal</option>
                              <option value="omnidirectional">8 Direcciones</option>
                            </select>
                          </>
                        )}

                        {saMeta?.supportsDuration && (
                          <>
                            <span>{blk.specialAbilityEffect === 'shield_armor' ? 'cargas' : 'turnos cong.'}</span>
                            <select
                              value={blk.effectDuration ?? 1}
                              onChange={(e) => updateBlock(idx, { effectDuration: Number(e.target.value) })}
                              className="rounded-full bg-white text-stone-900 font-mono-tabular font-semibold px-2 py-0.5 text-[11px]"
                            >
                              <option value={1}>1</option>
                              <option value={2}>2</option>
                              <option value={3}>3</option>
                            </select>
                          </>
                        )}

                        {saMeta?.supportsSpawnPiece && (
                          <>
                            <span>invoca</span>
                            <select
                              value={blk.effectSpawnDefId || 'pawn'}
                              onChange={(e) => updateBlock(idx, { effectSpawnDefId: e.target.value })}
                              className="rounded-full bg-white text-stone-900 font-semibold px-2 py-0.5 text-[11px]"
                            >
                              {nonRoyalPieces.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                          <span>Mover como</span>
                          <select
                            value={blk.kind}
                            onChange={(e) => updateBlock(idx, { kind: e.target.value as BlockKind })}
                            className="max-w-full rounded-full bg-white text-stone-900 font-semibold px-2.5 py-0.5 text-[11px]"
                          >
                            <option value="slide">Deslizar (Slide)</option>
                            <option value="leap">Saltar (Leap)</option>
                            <option value="step">Paso corto (Step)</option>
                            <option value="nightrider">Jinete Nocturno</option>
                            <option value="cannon_hop">Cañón (Salto 1)</option>
                            <option value="grasshopper">Saltamontes</option>
                            <option value="diagonal_hop">Salto Diagonal</option>
                            <option value="pawn_march">Marcha de Peón</option>
                            <option value="berolina">Peón Berolina</option>
                            <option value="ranged_strike">Disparo a Distancia</option>
                            <option value="swap_ally">Intercambio Aliado</option>
                            <option value="trample">Embestida (Salta 1 rival)</option>
                            <option value="crooked_slide">Zigzag (Crooked)</option>
                            <option value="edge_slide">Corredor de Bordes</option>
                            <option value="royal_escort">Escolta Real</option>
                            <option value="conditional_leap">Salto de Emergencia</option>
                          </select>

                          {needsDirections && (
                            <>
                              <span>en</span>
                              <select
                                value={blk.directions}
                                onChange={(e) => updateBlock(idx, { directions: e.target.value as DirectionGroup })}
                                className="max-w-full rounded-full bg-white text-stone-900 font-semibold px-2.5 py-0.5 text-[11px]"
                              >
                                <option value="orthogonal">Ortogonal (+)</option>
                                <option value="diagonal">Diagonal (×)</option>
                                <option value="omnidirectional">8 Direcciones</option>
                                <option value="forward">Hacia adelante</option>
                                <option value="backward">Hacia atrás</option>
                                <option value="sideways">Lateral</option>
                                <option value="forward_diagonal">Diagonal frontal</option>
                                <option value="knight_l">Caballo (2,1)</option>
                                <option value="camel_31">Camello (3,1)</option>
                                <option value="zebra_32">Cebra (3,2)</option>
                                <option value="giraffe_41">Jirafa (4,1)</option>
                                <option value="custom">Matriz 5×5 Custom</option>
                              </select>
                            </>
                          )}

                          {needsRange && (
                            <>
                              <span>alcance</span>
                              <input
                                type="number"
                                min={0}
                                max={12}
                                value={blk.maxRange}
                                onChange={(e) =>
                                  updateBlock(idx, {
                                    maxRange: Math.max(0, Math.min(12, Number(e.target.value))),
                                  })
                                }
                                title="0 = ilimitado"
                                className="w-12 rounded-full bg-white text-stone-900 font-mono-tabular font-bold px-2 py-0.5 text-center text-[11px]"
                              />
                            </>
                          )}

                          <span>si</span>
                          <select
                            value={blk.condition}
                            onChange={(e) => updateBlock(idx, { condition: e.target.value as BlockCondition })}
                            className="rounded-full bg-white text-stone-900 font-semibold px-2 py-0.5 text-[11px]"
                          >
                            <option value="always">Siempre</option>
                            <option value="empty_only">Casilla vacía</option>
                            <option value="capture_only">Solo captura</option>
                            <option value="first_move_only">Primer movimiento</option>
                            <option value="on_special_tile">En casilla especial</option>
                            <option value="after_move_3">Turno &gt;= 3</option>
                            <option value="low_material">En desventaja material</option>
                            <option value="enemy_adjacent">Enemigo adyacente</option>
                          </select>
                        </div>

                        {blk.directions === 'custom' && (
                          <VectorMatrixPicker
                            vectors={blk.customVectors || []}
                            onChange={(vecs) => updateBlock(idx, { customVectors: vecs })}
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Interlocking Puzzle Notch Connector between blocks */}
                  <div className="ml-6 w-7 h-1.5 rounded-b-sm" style={{ backgroundColor: theme.notch }} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
