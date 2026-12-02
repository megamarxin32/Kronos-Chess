import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eraser,
  FlipVertical,
  Globe,
  Layers,
  Play,
  Redo2,
  Rows3,
  Scale,
  Search,
  Shuffle,
  Sparkles,
  Swords,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import { estimateDynamicPieceValue } from '../engine/ai';
import { BOARD_CONFIG_PRESETS } from '../engine/presets';
import type {
  Color,
  SpecialTileType,
  VariantDefinition,
  VictoryMode,
} from '../engine/types';
import { type BoardThemeId, type PieceStyleId, SPECIAL_TILE_META } from '../utils/themes';
import { ChessBoard } from './ChessBoard';
import { ChessPieceSvg } from './ChessPieceSvg';
import { StudioTooltip } from './StudioTooltip';

interface Props {
  variant: VariantDefinition;
  onUpdateVariant: (v: VariantDefinition) => void;
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  onTestAgainstAi: (v: VariantDefinition) => void;
  onSavePersonal: (v: VariantDefinition) => void;
  onPublishCommunity: (v: VariantDefinition) => Promise<boolean>;
  onHostMultiplayer: (v: VariantDefinition) => void;
}

type BrushMode =
  | { kind: 'piece'; defId: string; color: Color }
  | { kind: 'erase_piece' }
  | { kind: 'start_zone'; color: Color }
  | { kind: 'promo_zone'; color: Color }
  | { kind: 'special_tile'; tileType: SpecialTileType; pairId?: string };

type SymmetryMode = 'none' | 'mirror_v' | 'mirror_h' | 'radial_4';

export const BoardEditorView: React.FC<Props> = ({
  variant,
  onUpdateVariant,
  themeId,
  pieceStyle,
  onTestAgainstAi,
  onSavePersonal,
  onPublishCommunity,
  onHostMultiplayer,
}) => {
  const [brushColor, setBrushColor] = useState<Color>('w');
  const [portalPair, setPortalPair] = useState<'A' | 'B' | 'C'>('A');
  const [symmetry, setSymmetry] = useState<SymmetryMode>('none');
  const [pieceSearch, setPieceSearch] = useState('');
  const [brush, setBrush] = useState<BrushMode>({
    kind: 'piece',
    defId: 'queen',
    color: 'w',
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [selectedQuickConfig, setSelectedQuickConfig] = useState<string>(BOARD_CONFIG_PRESETS[0].id);
  const [past, setPast] = useState<VariantDefinition[]>([]);
  const [future, setFuture] = useState<VariantDefinition[]>([]);
  const importRef = useRef<HTMLInputElement | null>(null);

  const balanceAudit = useMemo(() => {
    let whiteMaterial = 0;
    let blackMaterial = 0;
    let whiteCount = 0;
    let blackCount = 0;
    let whiteRoyals = 0;
    let blackRoyals = 0;
    const portalCounts: Record<string, number> = {};
    let specialCount = 0;

    for (let r = 0; r < variant.height; r++) {
      for (let c = 0; c < variant.width; c++) {
        const slot = variant.initialBoard[r]?.[c];
        if (slot) {
          const def = variant.pieces[slot.defId];
          const val = def ? (def.isRoyal ? 0 : estimateDynamicPieceValue(def, variant)) : 100;
          if (slot.color === 'w') {
            whiteMaterial += val;
            whiteCount++;
            if (def?.isRoyal) whiteRoyals++;
          } else {
            blackMaterial += val;
            blackCount++;
            if (def?.isRoyal) blackRoyals++;
          }
        }
        const tile = variant.specialTiles[r]?.[c];
        if (tile && tile.type !== 'normal') {
          specialCount++;
          if (tile.type === 'portal') {
            const pid = tile.pairId || 'A';
            portalCounts[pid] = (portalCounts[pid] || 0) + 1;
          }
        }
      }
    }

    const totalMat = whiteMaterial + blackMaterial;
    const whitePct = totalMat > 0 ? Math.round((whiteMaterial / totalMat) * 100) : 50;
    const diff = whiteMaterial - blackMaterial;
    const warnings: string[] = [];
    if (whiteRoyals === 0 || blackRoyals === 0) {
      warnings.push('Falta pieza real (Rey) en uno o ambos bandos.');
    }
    if (whiteRoyals > 1 || blackRoyals > 1) {
      warnings.push('Múltiples piezas reales activas.');
    }
    for (const [pid, cnt] of Object.entries(portalCounts)) {
      if (cnt === 1) warnings.push(`Portal ${pid} sin pareja (necesita ≥2 casillas).`);
    }
    if (
      (variant.promotionZones.w.length === 0 || variant.promotionZones.b.length === 0) &&
      variant.promotionZones.promotePool.length > 0
    ) {
      warnings.push('Sin zona de promoción marcada en algún bando.');
    }

    return {
      whiteMaterial,
      blackMaterial,
      whiteCount,
      blackCount,
      whiteRoyals,
      blackRoyals,
      specialCount,
      whitePct,
      diff,
      warnings,
    };
  }, [variant]);

  const filteredPieces = useMemo(() => {
    const q = pieceSearch.trim().toLowerCase();
    const list = Object.values(variant.pieces);
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [variant.pieces, pieceSearch]);

  const commitVariant = (next: VariantDefinition) => {
    setPast((prev) => [...prev.slice(-29), JSON.parse(JSON.stringify(variant))]);
    setFuture([]);
    onUpdateVariant(next);
  };

  const handleUndo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [JSON.parse(JSON.stringify(variant)), ...f.slice(0, 29)]);
    onUpdateVariant(prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-29), JSON.parse(JSON.stringify(variant))]);
    onUpdateVariant(next);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const showNotice = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3000);
  };

  const exportVariantJson = () => {
    const blob = new Blob([JSON.stringify(variant, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${variant.title.toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'variante'}.kronos.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Archivo .kronos.json exportado.');
  };

  const importVariantJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as VariantDefinition;
        if (
          !parsed ||
          typeof parsed.title !== 'string' ||
          typeof parsed.width !== 'number' ||
          typeof parsed.height !== 'number' ||
          !Array.isArray(parsed.initialBoard) ||
          !parsed.pieces
        ) {
          showNotice('Archivo .kronos.json inválido.');
          return;
        }
        const imported: VariantDefinition = {
          ...parsed,
          id: `imp_${Date.now().toString(36)}`,
          width: Math.max(4, Math.min(12, parsed.width)),
          height: Math.max(4, Math.min(12, parsed.height)),
        };
        commitVariant(imported);
        showNotice(`Variante "${imported.title}" importada.`);
      } catch {
        showNotice('No se pudo leer el archivo JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const resizeBoard = (newW: number, newH: number) => {
    const w = Math.max(4, Math.min(12, newW));
    const h = Math.max(4, Math.min(12, newH));

    const nextBoard = Array.from({ length: h }, (_, r) =>
      Array.from({ length: w }, (_, c) => variant.initialBoard[r]?.[c] || null)
    );
    const nextTiles = Array.from({ length: h }, (_, r) =>
      Array.from({ length: w }, (_, c) => variant.specialTiles[r]?.[c] || null)
    );
    const filterCoords = (list: [number, number][]) =>
      list.filter(([r, c]) => r < h && c < w);

    commitVariant({
      ...variant,
      width: w,
      height: h,
      initialBoard: nextBoard,
      specialTiles: nextTiles,
      startZones: {
        w: filterCoords(variant.startZones.w),
        b: filterCoords(variant.startZones.b),
      },
      promotionZones: {
        ...variant.promotionZones,
        w: filterCoords(variant.promotionZones.w),
        b: filterCoords(variant.promotionZones.b),
      },
    });
  };

  const toggleCoordInList = (list: [number, number][], r: number, c: number): [number, number][] => {
    const exists = list.some(([lr, lc]) => lr === r && lc === c);
    return exists ? list.filter(([lr, lc]) => lr !== r || lc !== c) : [...list, [r, c]];
  };

  const getSymmetryTargets = (r: number, c: number, baseColor: Color): Array<{ r: number; c: number; color: Color }> => {
    const h = variant.height;
    const w = variant.width;
    const oppColor: Color = baseColor === 'w' ? 'b' : 'w';
    const raw: Array<{ r: number; c: number; color: Color }> = [{ r, c, color: baseColor }];

    if (symmetry === 'mirror_v') {
      raw.push({ r: h - 1 - r, c, color: oppColor });
    } else if (symmetry === 'mirror_h') {
      raw.push({ r, c: w - 1 - c, color: baseColor });
    } else if (symmetry === 'radial_4') {
      raw.push({ r, c: w - 1 - c, color: baseColor });
      raw.push({ r: h - 1 - r, c, color: oppColor });
      raw.push({ r: h - 1 - r, c: w - 1 - c, color: oppColor });
    }

    const seen = new Set<string>();
    const deduped: Array<{ r: number; c: number; color: Color }> = [];
    for (const t of raw) {
      if (t.r < 0 || t.r >= h || t.c < 0 || t.c >= w) continue;
      const key = `${t.r},${t.c}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(t);
      }
    }
    return deduped;
  };

  const handleCellAction = (r: number, c: number) => {
    if (brush.kind === 'piece') {
      const targets = getSymmetryTargets(r, c, brushColor);
      const nextBoard = variant.initialBoard.map((row) => [...row]);
      for (const t of targets) {
        nextBoard[t.r][t.c] = { defId: brush.defId, color: t.color };
      }
      commitVariant({ ...variant, initialBoard: nextBoard });
    } else if (brush.kind === 'erase_piece') {
      const targets = getSymmetryTargets(r, c, brushColor);
      const nextBoard = variant.initialBoard.map((row) => [...row]);
      for (const t of targets) {
        nextBoard[t.r][t.c] = null;
      }
      commitVariant({ ...variant, initialBoard: nextBoard });
    } else if (brush.kind === 'start_zone') {
      const targets = getSymmetryTargets(r, c, brush.color);
      let nextW = [...variant.startZones.w];
      let nextB = [...variant.startZones.b];
      for (const t of targets) {
        if (t.color === 'w') nextW = toggleCoordInList(nextW, t.r, t.c);
        else nextB = toggleCoordInList(nextB, t.r, t.c);
      }
      commitVariant({
        ...variant,
        startZones: { w: nextW, b: nextB },
      });
    } else if (brush.kind === 'promo_zone') {
      const targets = getSymmetryTargets(r, c, brush.color);
      let nextW = [...variant.promotionZones.w];
      let nextB = [...variant.promotionZones.b];
      for (const t of targets) {
        if (t.color === 'w') nextW = toggleCoordInList(nextW, t.r, t.c);
        else nextB = toggleCoordInList(nextB, t.r, t.c);
      }
      commitVariant({
        ...variant,
        promotionZones: { ...variant.promotionZones, w: nextW, b: nextB },
      });
    } else if (brush.kind === 'special_tile') {
      const targets = getSymmetryTargets(r, c, brushColor);
      const nextTiles = variant.specialTiles.map((row) => [...row]);
      for (const t of targets) {
        nextTiles[t.r][t.c] =
          brush.tileType === 'normal'
            ? null
            : brush.tileType === 'portal'
              ? { type: 'portal' as const, pairId: portalPair }
              : { type: brush.tileType };
      }
      commitVariant({ ...variant, specialTiles: nextTiles });
    }
  };

  const handleMirrorWhiteToBlack = () => {
    const nextBoard = variant.initialBoard.map((row) => [...row]);
    const h = variant.height;
    for (let r = Math.floor(h / 2); r < h; r++) {
      for (let c = 0; c < variant.width; c++) {
        const piece = variant.initialBoard[r][c];
        if (piece && piece.color === 'w') {
          nextBoard[h - 1 - r][c] = { defId: piece.defId, color: 'b' };
        }
      }
    }
    commitVariant({ ...variant, initialBoard: nextBoard });
    showNotice('Piezas blancas espejadas en el bando negro.');
  };

  const handleShuffle960 = () => {
    const w = variant.width;
    const h = variant.height;
    const whiteRank = [...(variant.initialBoard[h - 1] || [])];
    const indices: number[] = [];
    const piecesToShuffle: string[] = [];

    for (let c = 0; c < w; c++) {
      if (whiteRank[c]) {
        indices.push(c);
        piecesToShuffle.push(whiteRank[c]!.defId);
      }
    }

    if (piecesToShuffle.length < 2) {
      const fallbackPool = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
      for (let c = 0; c < w; c++) {
        indices.push(c);
        piecesToShuffle.push(fallbackPool[c % fallbackPool.length]);
      }
    }

    for (let i = piecesToShuffle.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [piecesToShuffle[i], piecesToShuffle[j]] = [piecesToShuffle[j], piecesToShuffle[i]];
    }

    const nextBoard = variant.initialBoard.map((row) => [...row]);
    indices.forEach((colIdx, idx) => {
      const defId = piecesToShuffle[idx];
      nextBoard[h - 1][colIdx] = { defId, color: 'w' };
      nextBoard[0][colIdx] = { defId, color: 'b' };
    });

    commitVariant({ ...variant, initialBoard: nextBoard });
    showNotice('Primera fila mezclada simétricamente (estilo Chess960).');
  };

  const handleGenerateTerrain = () => {
    const h = variant.height;
    const w = variant.width;
    const nextTiles = Array.from({ length: h }, () =>
      Array.from({ length: w }, () => null as VariantDefinition['specialTiles'][number][number])
    );

    const midMin = Math.max(1, Math.floor(h * 0.25));
    const types: SpecialTileType[] = ['boost', 'ice', 'heal', 'trap', 'sanctuary', 'void'];

    for (let r = midMin; r <= Math.floor((h - 1) / 2); r++) {
      for (let c = 0; c < Math.ceil(w / 2); c++) {
        if (Math.random() < 0.22) {
          const tType = types[Math.floor(Math.random() * types.length)];
          const targets = [
            [r, c],
            [r, w - 1 - c],
            [h - 1 - r, c],
            [h - 1 - r, w - 1 - c],
          ];
          for (const [tr, tc] of targets) {
            if (!variant.initialBoard[tr]?.[tc]) {
              nextTiles[tr][tc] = { type: tType };
            }
          }
        }
      }
    }

    if (w >= 6 && h >= 6) {
      const pr = Math.floor(h / 2);
      nextTiles[pr][0] = { type: 'portal', pairId: 'A' };
      nextTiles[h - 1 - pr][w - 1] = { type: 'portal', pairId: 'A' };
    }

    commitVariant({ ...variant, specialTiles: nextTiles });
    showNotice('Terreno simétrico procedural generado.');
  };

  const handleFillRowWithBrush = () => {
    const h = variant.height;
    if (brush.kind === 'piece') {
      const targetRow = brushColor === 'w' ? (h >= 6 ? h - 2 : h - 1) : (h >= 6 ? 1 : 0);
      const nextBoard = variant.initialBoard.map((row, rr) =>
        rr === targetRow
          ? row.map(() => ({ defId: brush.defId, color: brushColor }))
          : row
      );
      commitVariant({ ...variant, initialBoard: nextBoard });
      showNotice(`Fila ${h - targetRow} rellenada con ${variant.pieces[brush.defId]?.name || brush.defId}.`);
    } else if (brush.kind === 'special_tile') {
      const midRow = Math.floor(h / 2);
      const nextTiles = variant.specialTiles.map((row, rr) =>
        rr === midRow
          ? row.map(() =>
              brush.tileType === 'normal'
                ? null
                : brush.tileType === 'portal'
                  ? { type: 'portal' as const, pairId: portalPair }
                  : { type: brush.tileType }
            )
          : row
      );
      commitVariant({ ...variant, specialTiles: nextTiles });
      showNotice(`Fila central rellenada con casillas especiales.`);
    } else {
      showNotice('Selecciona una pieza o casilla especial para rellenar una fila.');
    }
  };

  const handleClearSpecialTilesOnly = () => {
    const nextTiles = Array.from({ length: variant.height }, () =>
      Array.from({ length: variant.width }, () => null)
    );
    commitVariant({ ...variant, specialTiles: nextTiles });
    showNotice('Casillas especiales limpiadas.');
  };

  const handleClearBoard = () => {
    const nextBoard = Array.from({ length: variant.height }, () =>
      Array.from({ length: variant.width }, () => null)
    );
    const nextTiles = Array.from({ length: variant.height }, () =>
      Array.from({ length: variant.width }, () => null)
    );
    commitVariant({ ...variant, initialBoard: nextBoard, specialTiles: nextTiles });
    showNotice('Tablero limpiado.');
  };

  const togglePromotePoolPiece = (defId: string) => {
    const pool = variant.promotionZones.promotePool;
    const nextPool = pool.includes(defId) ? pool.filter((id) => id !== defId) : [...pool, defId];
    onUpdateVariant({
      ...variant,
      promotionZones: { ...variant.promotionZones, promotePool: nextPool },
    });
  };

  const handlePublish = async () => {
    setPublishing(true);
    const ok = await onPublishCommunity(variant);
    setPublishing(false);
    if (ok) showNotice('Variante publicada en la galería comunitaria.');
    else showNotice('Error al publicar. Revisa el título.');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-5 space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-balance">
            Editor de Tablero y Reglas ({variant.width}×{variant.height})
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Configura dimensiones 4×4 a 12×12, coloca piezas creadas, define zonas y pinta casillas especiales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusMsg && (
            <span className="text-xs font-medium text-emerald-500 flex items-center gap-1 mr-2">
              <CheckCircle2 className="w-4 h-4" />
              {statusMsg}
            </span>
          )}
          <input
            ref={importRef}
            type="file"
            accept=".json,.kronos.json"
            onChange={importVariantJson}
            className="hidden"
          />
          <StudioTooltip
            title="Importar Variante (.kronos.json)"
            description="Carga un archivo de variante completo desde tu dispositivo, restaurando dimensiones, piezas, zonas y casillas especiales."
          >
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Exportar Variante (.kronos.json)"
            description="Descarga toda esta variante en formato JSON para guardarla como respaldo local o enviarla a otros jugadores."
          >
            <button
              type="button"
              onClick={exportVariantJson}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Guardar en Biblioteca Personal"
            description="Almacena esta variante en tu colección local y la marca para sincronizarse en el respaldo automático cada 2 horas."
          >
            <button
              type="button"
              onClick={() => {
                onSavePersonal(variant);
                showNotice('Variante guardada en tu biblioteca.');
              }}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Guardar
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Publicar en la Comunidad"
            description="Comparte públicamente este tablero y sus piezas personalizadas para que cualquier jugador pueda probarlos o clonarlos."
          >
            <button
              type="button"
              disabled={publishing}
              onClick={handlePublish}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium whitespace-nowrap disabled:opacity-50"
            >
              <Globe className="w-3.5 h-3.5 text-sky-400" />
              {publishing ? 'Publicando...' : 'Publicar'}
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Crear Sala Multijugador"
            description="Abre directamente una sala en línea con esta variante personalizada y genera un código de invitación único para tus amigos."
          >
            <button
              type="button"
              onClick={() => onHostMultiplayer(variant)}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--accent-primary)] text-[var(--accent-text)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <Swords className="w-3.5 h-3.5" />
              Crear Sala
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Probar contra Inteligencia Artificial"
            description="Lleva inmediatamente tu tablero al modo de juego para testear las reglas y piezas frente a los 15 niveles de IA."
          >
            <button
              type="button"
              onClick={() => onTestAgainstAi(variant)}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Probar vs IA
            </button>
          </StudioTooltip>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Palette: Pieces, Zones, Special Tiles */}
        <aside className="order-2 lg:order-1 lg:col-span-3 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Color de Pincel</span>
            <div className="flex gap-1 rounded-lg bg-[var(--bg-canvas)] p-0.5">
              <StudioTooltip
                title="Pincel Bando Blanco"
                description="Configura el pincel para colocar piezas blancas al hacer clic o arrastrar sobre el tablero."
              >
                <button
                  type="button"
                  onClick={() => {
                    setBrushColor('w');
                    if (brush.kind === 'piece') setBrush({ ...brush, color: 'w' });
                  }}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                    brushColor === 'w' ? 'bg-stone-100 text-stone-900' : 'text-[var(--text-muted)]'
                  }`}
                >
                  Blancas
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Pincel Bando Negro"
                description="Configura el pincel para colocar piezas negras al hacer clic o arrastrar sobre el tablero."
              >
                <button
                  type="button"
                  onClick={() => {
                    setBrushColor('b');
                    if (brush.kind === 'piece') setBrush({ ...brush, color: 'b' });
                  }}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                    brushColor === 'b' ? 'bg-stone-800 text-stone-100' : 'text-[var(--text-muted)]'
                  }`}
                >
                  Negras
                </button>
              </StudioTooltip>
            </div>
          </div>

          {/* Pieces Grid + Search */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Piezas ({filteredPieces.length})
              </span>
              <StudioTooltip
                title="Borrador de Piezas"
                description="Activa la goma para retirar piezas individuales del tablero sin alterar las casillas especiales subyacentes."
              >
                <button
                  type="button"
                  onClick={() => setBrush({ kind: 'erase_piece' })}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    brush.kind === 'erase_piece'
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Eraser className="w-3 h-3" />
                  Borrar
                </button>
              </StudioTooltip>
            </div>
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={pieceSearch}
                onChange={(e) => setPieceSearch(e.target.value)}
                placeholder="Buscar pieza o código..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-7 pr-2.5 py-1 text-[11px]"
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5 max-h-52 overflow-y-auto pr-1">
              {filteredPieces.map((p) => {
                const active = brush.kind === 'piece' && brush.defId === p.id;
                return (
                  <StudioTooltip
                    key={p.id}
                    title={`Colocar ${p.name} (${p.code})`}
                    description={`${p.description} · Selecciona este pincel para situar la pieza en el tablero inicial.`}
                    className="block w-full"
                  >
                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'piece', defId: p.id, color: brushColor })}
                      className={`w-full flex flex-col items-center gap-0.5 rounded-lg border p-1.5 transition-colors ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50'
                      }`}
                    >
                      <div className="w-7 h-7">
                        <ChessPieceSvg glyph={p.glyph} color={brushColor} styleId={pieceStyle} code={p.code} />
                      </div>
                      <span className="text-[10px] truncate w-full text-center">{p.name}</span>
                    </button>
                  </StudioTooltip>
                );
              })}
            </div>
          </div>

          {/* Special Tiles */}
          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">Casillas Especiales</span>
              {brush.kind === 'special_tile' && brush.tileType === 'portal' && (
                <select
                  value={portalPair}
                  onChange={(e) => setPortalPair(e.target.value as 'A' | 'B' | 'C')}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px]"
                >
                  <option value="A">Par A</option>
                  <option value="B">Par B</option>
                  <option value="C">Par C</option>
                </select>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {Object.values(SPECIAL_TILE_META).map((meta) => {
                const active = brush.kind === 'special_tile' && brush.tileType === meta.type;
                return (
                  <StudioTooltip
                    key={meta.type}
                    title={`Casilla: ${meta.name}`}
                    description={meta.description}
                    className="block w-full"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setBrush({
                          kind: 'special_tile',
                          tileType: meta.type as SpecialTileType,
                          pairId: portalPair,
                        })
                      }
                      className={`w-full flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] transition-colors ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                      }`}
                    >
                      <span style={{ color: meta.badgeColor || '#9AA2B1' }}>{meta.shortLabel || '□'}</span>
                      <span className="truncate">{meta.name}</span>
                    </button>
                  </StudioTooltip>
                );
              })}
            </div>
          </div>

          {/* Start & Promotion Zones */}
          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
            <span className="block text-xs font-medium text-[var(--text-muted)]">
              Zonas de Inicio y Promoción
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <StudioTooltip
                title="Zona de Inicio (Blancas)"
                description="Marca o desmarca casillas donde se permite desplegar piezas blancas de reserva o iniciar formación."
                className="block w-full"
              >
                <button
                  type="button"
                  onClick={() => setBrush({ kind: 'start_zone', color: 'w' })}
                  className={`w-full rounded-lg border px-2 py-1.5 text-[11px] text-left ${
                    brush.kind === 'start_zone' && brush.color === 'w'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  Inicio Blancas
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Zona de Inicio (Negras)"
                description="Marca o desmarca casillas reservadas para la zona inicial del bando negro."
                className="block w-full"
              >
                <button
                  type="button"
                  onClick={() => setBrush({ kind: 'start_zone', color: 'b' })}
                  className={`w-full rounded-lg border px-2 py-1.5 text-[11px] text-left ${
                    brush.kind === 'start_zone' && brush.color === 'b'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  Inicio Negras
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Zona de Promoción (Blancas)"
                description="Define qué casillas activan la coronación cuando un peón blanco las alcanza."
                className="block w-full"
              >
                <button
                  type="button"
                  onClick={() => setBrush({ kind: 'promo_zone', color: 'w' })}
                  className={`w-full rounded-lg border px-2 py-1.5 text-[11px] text-left ${
                    brush.kind === 'promo_zone' && brush.color === 'w'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  ★ Promoción (B)
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Zona de Promoción (Negras)"
                description="Define qué casillas activan la coronación cuando un peón negro las alcanza."
                className="block w-full"
              >
                <button
                  type="button"
                  onClick={() => setBrush({ kind: 'promo_zone', color: 'b' })}
                  className={`w-full rounded-lg border px-2 py-1.5 text-[11px] text-left ${
                    brush.kind === 'promo_zone' && brush.color === 'b'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  ★ Promoción (N)
                </button>
              </StudioTooltip>
            </div>
          </div>
        </aside>

        {/* Center Board Canvas (First on Mobile!) */}
        <section className="order-1 lg:order-2 lg:col-span-6 flex flex-col items-center space-y-3">
          <div className="w-full max-w-[720px] flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <label className="flex items-center gap-1.5">
                <span className="text-[var(--text-muted)]">Col:</span>
                <select
                  value={variant.width}
                  onChange={(e) => resizeBoard(Number(e.target.value), variant.height)}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono-tabular"
                >
                  {[4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                <span className="text-[var(--text-muted)]">Fil:</span>
                <select
                  value={variant.height}
                  onChange={(e) => resizeBoard(variant.width, Number(e.target.value))}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono-tabular"
                >
                  {[4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <StudioTooltip
                title="Simetría en Vivo"
                description="Al pintar una casilla, replica automáticamente el trazo de forma vertical, horizontal o radial de 4 esquinas."
              >
                <label className="flex items-center gap-1.5">
                  <span className="text-[var(--text-muted)]">Simetría:</span>
                  <select
                    value={symmetry}
                    onChange={(e) => setSymmetry(e.target.value as SymmetryMode)}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                  >
                    <option value="none">Ninguna</option>
                    <option value="mirror_v">Vertical (B/N)</option>
                    <option value="mirror_h">Horizontal (I/D)</option>
                    <option value="radial_4">Radial 4x</option>
                  </select>
                </label>
              </StudioTooltip>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <StudioTooltip
                title="Deshacer Cambio (Ctrl+Z)"
                description="Revierte la última colocación de pieza, pintura de casilla especial o cambio de tamaño en el editor."
              >
                <button
                  type="button"
                  disabled={past.length === 0}
                  onClick={handleUndo}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] disabled:opacity-35 px-2 py-1.5 text-xs"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Rehacer Cambio (Ctrl+Y)"
                description="Vuelve a aplicar un cambio que acabas de deshacer en el historial de edición del tablero."
              >
                <button
                  type="button"
                  disabled={future.length === 0}
                  onClick={handleRedo}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] disabled:opacity-35 px-2 py-1.5 text-xs"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Espejar Piezas a Negras"
                description="Copia simétricamente la formación de tus piezas blancas en la mitad inferior hacia el campo negro superior."
              >
                <button
                  type="button"
                  onClick={handleMirrorWhiteToBlack}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs"
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Espejar</span>
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Barajar 1ª Fila (Chess960)"
                description="Mezcla aleatoriamente las piezas mayores de la primera fila y refleja el orden exacto en el bando negro."
              >
                <button
                  type="button"
                  onClick={handleShuffle960}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs"
                >
                  <Shuffle className="w-3.5 h-3.5 text-sky-400" />
                  <span>960</span>
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Generar Terreno Procedural"
                description="Coloca de forma simétrica un patrón táctico de casillas especiales y portales en la zona central sin pisar piezas."
              >
                <button
                  type="button"
                  onClick={handleGenerateTerrain}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs"
                >
                  <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Terreno</span>
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Rellenar Fila con Pincel"
                description="Llena automáticamente una fila completa con la pieza o casilla especial seleccionada en el pincel activo."
              >
                <button
                  type="button"
                  onClick={handleFillRowWithBrush}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs"
                >
                  <Rows3 className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Rellenar Fila</span>
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Limpiar Solo Casillas Especiales"
                description="Elimina únicamente portales, vacíos, hielo e impulso del tablero conservando intactas todas las piezas colocadas."
              >
                <button
                  type="button"
                  onClick={handleClearSpecialTilesOnly}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:text-amber-400 px-2 py-1.5 text-xs"
                >
                  <Layers className="w-3.5 h-3.5" />
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Limpiar Tablero Completo"
                description="Vacía todas las piezas y casillas especiales del tablero actual dejando una cuadrícula limpia (se puede deshacer)."
              >
                <button
                  type="button"
                  onClick={handleClearBoard}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:text-rose-400 px-2.5 py-1.5 text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Limpiar</span>
                </button>
              </StudioTooltip>
            </div>
          </div>

          <ChessBoard
            mode="editor"
            variant={variant}
            themeId={themeId}
            pieceStyle={pieceStyle}
            onEditorCellAction={handleCellAction}
          />

          <p className="text-xs text-[var(--text-muted)] text-center px-2">
            Toca, haz clic o arrastra sobre el tablero para aplicar el pincel activo. Las líneas punteadas marcan zonas de inicio y ★ marca casillas de promoción.
          </p>
        </section>

        {/* Right Variant Metadata & Rules */}
        <aside className="order-3 lg:col-span-3 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h3 className="text-sm font-semibold">Detalles y Reglas de Variante</h3>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Nombre de la Variante</label>
              <input
                type="text"
                maxLength={80}
                value={variant.title}
                onChange={(e) => onUpdateVariant({ ...variant, title: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Descripción</label>
              <textarea
                rows={3}
                maxLength={300}
                value={variant.description}
                onChange={(e) => onUpdateVariant({ ...variant, description: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Categoría</label>
              <select
                value={variant.category}
                onChange={(e) =>
                  onUpdateVariant({
                    ...variant,
                    category: e.target.value as VariantDefinition['category'],
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
              >
                <option value="Clásico">Clásico</option>
                <option value="Histórico">Histórico</option>
                <option value="Táctico">Táctico</option>
                <option value="Fantasía">Fantasía</option>
                <option value="Comunidad">Comunidad</option>
              </select>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3">
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Condición de Victoria</label>
              <select
                value={variant.rules.victoryMode}
                onChange={(e) =>
                  onUpdateVariant({
                    ...variant,
                    rules: { ...variant.rules, victoryMode: e.target.value as VictoryMode },
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
              >
                <option value="checkmate">Jaque Mate Clásico</option>
                <option value="king_of_the_hill">Colina del Rey + Mate</option>
                <option value="three_check">Tres Jaques</option>
                <option value="regicide">Regicidio Directo (Atómico)</option>
                <option value="elimination">Eliminación Total</option>
              </select>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={variant.rules.allowCastling}
                  onChange={(e) =>
                    onUpdateVariant({
                      ...variant,
                      rules: { ...variant.rules, allowCastling: e.target.checked },
                    })
                  }
                  className="accent-[var(--accent-primary)]"
                />
                Permitir enroque
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={variant.rules.allowEnPassant}
                  onChange={(e) =>
                    onUpdateVariant({
                      ...variant,
                      rules: { ...variant.rules, allowEnPassant: e.target.checked },
                    })
                  }
                  className="accent-[var(--accent-primary)]"
                />
                Captura al paso
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={variant.rules.allowDrops}
                  onChange={(e) =>
                    onUpdateVariant({
                      ...variant,
                      rules: { ...variant.rules, allowDrops: e.target.checked },
                    })
                  }
                  className="accent-[var(--accent-primary)]"
                />
                Reserva desplegable (Crazyhouse)
              </label>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
              <span className="block text-[11px] text-[var(--text-muted)]">
                Configuraciones Rápidas de Tablero ({BOARD_CONFIG_PRESETS.length})
              </span>
              <div className="flex gap-1.5">
                <select
                  value={selectedQuickConfig}
                  onChange={(e) => setSelectedQuickConfig(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
                >
                  {BOARD_CONFIG_PRESETS.map((cfg) => (
                    <option key={cfg.id} value={cfg.id}>
                      {cfg.name}
                    </option>
                  ))}
                </select>
                <StudioTooltip
                  title="Aplicar Configuración de Tablero"
                  description={
                    BOARD_CONFIG_PRESETS.find((c) => c.id === selectedQuickConfig)?.description ||
                    'Aplica esta plantilla rápida de tablero, zonas y reglas sobre la variante activa.'
                  }
                >
                  <button
                    type="button"
                    onClick={() => {
                      const found = BOARD_CONFIG_PRESETS.find((c) => c.id === selectedQuickConfig);
                      if (found) {
                        commitVariant(found.apply(variant));
                        showNotice(`Aplicada: ${found.name}`);
                      }
                    }}
                    className="rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-primary)]/40 hover:border-[var(--accent-primary)] px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                  >
                    Aplicar
                  </button>
                </StudioTooltip>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                {BOARD_CONFIG_PRESETS.find((c) => c.id === selectedQuickConfig)?.description}
              </p>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3">
              <span className="block text-[11px] text-[var(--text-muted)] mb-1.5">
                Piezas elegibles al promocionar
              </span>
              <div className="flex flex-wrap gap-1">
                {Object.values(variant.pieces)
                  .filter((p) => !p.isRoyal && p.id !== 'pawn')
                  .map((p) => {
                    const active = variant.promotionZones.promotePool.includes(p.id);
                    return (
                      <StudioTooltip
                        key={p.id}
                        title={`Promoción: ${p.name}`}
                        description={`${
                          active ? 'Activa' : 'Inactiva'
                        }: permite o bloquea que los peones coronen en ${p.name} al alcanzar la zona de promoción.`}
                      >
                        <button
                          type="button"
                          onClick={() => togglePromotePoolPiece(p.id)}
                          className={`rounded-md border px-2 py-1 text-[11px] ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                          }`}
                        >
                          {p.name}
                        </button>
                      </StudioTooltip>
                    );
                  })}
              </div>
            </div>

            {/* Live Material & Rules Balance Audit */}
            <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  Auditoría de Balance
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                  {balanceAudit.diff === 0
                    ? 'Simétrico (0 cp)'
                    : balanceAudit.diff > 0
                      ? `+${balanceAudit.diff} cp Blancas`
                      : `+${Math.abs(balanceAudit.diff)} cp Negras`}
                </span>
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden bg-stone-800 flex border border-[var(--border-subtle)]">
                <div
                  className="bg-stone-100 transition-all duration-300"
                  style={{ width: `${balanceAudit.whitePct}%` }}
                />
                <div
                  className="bg-stone-700 transition-all duration-300"
                  style={{ width: `${100 - balanceAudit.whitePct}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-mono-tabular text-[var(--text-muted)]">
                <span>B: {balanceAudit.whiteCount} pzas · {balanceAudit.whiteMaterial} cp</span>
                <span>N: {balanceAudit.blackCount} pzas · {balanceAudit.blackMaterial} cp</span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                <span>Reyes: B({balanceAudit.whiteRoyals}) / N({balanceAudit.blackRoyals})</span>
                <span>Especiales: {balanceAudit.specialCount}</span>
              </div>
              {balanceAudit.warnings.length > 0 ? (
                <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                  {balanceAudit.warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tablero jugable y validado.</span>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
