import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Copy,
  Dices,
  Download,
  Gauge,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { estimateDynamicPieceValue } from '../engine/ai';
import { compileBlocksToJs, evaluatePieceJs, SANDBOX_CODE_VARIABLES, validateJsSyntax } from '../engine/jsSandbox';
import {
  ABILITY_CATALOG,
  AFTER_CAPTURE_CATALOG,
  MOVEMENT_PRESETS,
  SPECIAL_ABILITY_BLOCK_CATALOG,
} from '../engine/presets';
import { createInitialGameState, getLegalMovesForPiece } from '../engine/rules';
import type {
  AbilityId,
  MovementBlock,
  PieceDefinition,
  PieceGlyph,
  SpecialTileType,
  VariantDefinition,
} from '../engine/types';
import { type BoardThemeId, type PieceStyleId } from '../utils/themes';
import { ChessBoard } from './ChessBoard';
import { ChessPieceSvg } from './ChessPieceSvg';
import { ScratchBlockWorkspace } from './ScratchBlockWorkspace';
import { StudioTooltip } from './StudioTooltip';

interface Props {
  variant: VariantDefinition;
  onUpdateVariant: (updated: VariantDefinition) => void;
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  onJumpToBoardEditor: () => void;
}

const GLYPHS: { id: PieceGlyph; label: string }[] = [
  { id: 'king', label: 'Rey' },
  { id: 'queen', label: 'Dama' },
  { id: 'rook', label: 'Torre' },
  { id: 'bishop', label: 'Alfil' },
  { id: 'knight', label: 'Caballo' },
  { id: 'pawn', label: 'Peón' },
  { id: 'archbishop', label: 'Arzobispo' },
  { id: 'chancellor', label: 'Canciller' },
  { id: 'cannon', label: 'Cañón' },
  { id: 'camel', label: 'Camello' },
  { id: 'dragon', label: 'Dragón' },
  { id: 'wizard', label: 'Mago' },
  { id: 'assassin', label: 'Asesino' },
  { id: 'sentinel', label: 'Centinela' },
  { id: 'valkyrie', label: 'Valquiria' },
  { id: 'golem', label: 'Gólem' },
  { id: 'phoenix', label: 'Fénix' },
  { id: 'chronos', label: 'Cronos' },
  { id: 'paladin', label: 'Paladín' },
  { id: 'sniper', label: 'Francotirador' },
  { id: 'titan', label: 'Titán' },
  { id: 'pegasus', label: 'Pegaso' },
  { id: 'hydra', label: 'Hidra' },
  { id: 'necromancer', label: 'Nigromante' },
  { id: 'samurai', label: 'Samurái' },
  { id: 'sphinx', label: 'Esfinge' },
  { id: 'jester', label: 'Bufón' },
  { id: 'monolith', label: 'Monolito' },
  { id: 'spider', label: 'Arácnido' },
  { id: 'griffin', label: 'Grifo' },
];

type EditorTab = 'presets' | 'blocks' | 'code';
type TestBrush = 'move_piece' | 'enemy' | 'ally' | 'void' | 'portal' | 'sanctuary' | 'clear';

export const PieceStudioView: React.FC<Props> = ({
  variant,
  onUpdateVariant,
  themeId,
  pieceStyle,
  onJumpToBoardEditor,
}) => {
  const pieceKeys = Object.keys(variant.pieces);
  const [selectedPieceId, setSelectedPieceId] = useState<string>(pieceKeys[0] || 'queen');
  const [activeTab, setActiveTab] = useState<EditorTab>('blocks');
  const [draftPiece, setDraftPiece] = useState<PieceDefinition>(() =>
    JSON.parse(JSON.stringify(variant.pieces[pieceKeys[0] || 'queen']))
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [pieceFilter, setPieceFilter] = useState('');
  const [presetFilter, setPresetFilter] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const keys = Object.keys(variant.pieces);
    if (!variant.pieces[selectedPieceId]) {
      const nextId = keys[0] || 'queen';
      setSelectedPieceId(nextId);
      if (variant.pieces[nextId]) {
        setDraftPiece(JSON.parse(JSON.stringify(variant.pieces[nextId])));
      }
    }
  }, [variant.id, variant.pieces, selectedPieceId]);

  // Interactive 7x7 test sandbox state
  const [testBrush, setTestBrush] = useState<TestBrush>('move_piece');
  const [piecePos, setPiecePos] = useState<[number, number]>([3, 3]);
  const [dummyEnemies, setDummyEnemies] = useState<[number, number][]>([
    [1, 3],
    [1, 5],
    [3, 5],
    [5, 2],
  ]);
  const [dummyAllies, setDummyAllies] = useState<[number, number][]>([[4, 3]]);
  const [testTiles, setTestTiles] = useState<Record<string, SpecialTileType>>({});

  const selectPiece = (id: string) => {
    setSelectedPieceId(id);
    setDraftPiece(JSON.parse(JSON.stringify(variant.pieces[id])));
    setSavedNotice(null);
  };

  const createNewPiece = () => {
    const newId = `custom_${Date.now().toString(36).slice(-5)}`;
    const base: PieceDefinition = {
      id: newId,
      name: 'Pieza Nueva',
      code: 'V',
      glyph: 'chronos',
      isRoyal: false,
      baseValue: 450,
      description: 'Pieza personalizada diseñada en el estudio.',
      presetIds: ['leap_knight'],
      blocks: [
        {
          id: `b_${Date.now()}`,
          kind: 'leap',
          directions: 'knight_l',
          maxRange: 1,
          condition: 'always',
          label: 'Salto L (2,1)',
        },
      ],
      abilities: [],
      jsCode: '',
      useCustomJs: false,
      canPromoteTo: true,
    };
    base.jsCode = compileBlocksToJs(base);
    const nextPieces = { ...variant.pieces, [newId]: base };
    onUpdateVariant({ ...variant, pieces: nextPieces });
    setSelectedPieceId(newId);
    setDraftPiece(base);
  };

  const duplicateCurrentPiece = () => {
    const newId = `dup_${Date.now().toString(36).slice(-5)}`;
    const copy: PieceDefinition = {
      ...JSON.parse(JSON.stringify(draftPiece)),
      id: newId,
      name: `${draftPiece.name} (Copia)`,
      isRoyal: false,
    };
    const nextPieces = { ...variant.pieces, [newId]: copy };
    onUpdateVariant({ ...variant, pieces: nextPieces });
    setSelectedPieceId(newId);
    setDraftPiece(copy);
    setSavedNotice('Pieza duplicada.');
    window.setTimeout(() => setSavedNotice(null), 2200);
  };

  const exportPieceJson = () => {
    const blob = new Blob([JSON.stringify(draftPiece, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draftPiece.name.toLowerCase().replace(/[^a-z0-9]+/gi, '_') || 'pieza'}.piece.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importPieceJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PieceDefinition;
        if (!parsed || typeof parsed.name !== 'string' || !Array.isArray(parsed.blocks)) {
          setSavedNotice('Archivo de pieza inválido.');
          return;
        }
        const newId = `imp_${Date.now().toString(36).slice(-5)}`;
        const clean: PieceDefinition = {
          ...parsed,
          id: newId,
          code: (parsed.code || 'X').toUpperCase().slice(0, 2),
          abilities: Array.isArray(parsed.abilities) ? parsed.abilities : [],
          presetIds: Array.isArray(parsed.presetIds) ? parsed.presetIds : [],
        };
        onUpdateVariant({ ...variant, pieces: { ...variant.pieces, [newId]: clean } });
        setSelectedPieceId(newId);
        setDraftPiece(clean);
        setSavedNotice('Pieza importada correctamente.');
      } catch {
        setSavedNotice('No se pudo leer el JSON de la pieza.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const syncFromBlocks = (next: PieceDefinition): PieceDefinition => {
    const jsCode = compileBlocksToJs(next);
    return { ...next, jsCode, useCustomJs: false };
  };

  const handleTogglePreset = (presetId: string) => {
    const preset = MOVEMENT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const has = draftPiece.presetIds.includes(presetId);
    let nextPresetIds: string[];
    let nextBlocks: MovementBlock[];
    if (has) {
      nextPresetIds = draftPiece.presetIds.filter((id) => id !== presetId);
      nextBlocks = draftPiece.blocks.filter((b) => b.label !== preset.block.label);
    } else {
      nextPresetIds = [...draftPiece.presetIds, presetId];
      nextBlocks = [
        ...draftPiece.blocks,
        { ...preset.block, id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` },
      ];
    }
    setDraftPiece(syncFromBlocks({ ...draftPiece, presetIds: nextPresetIds, blocks: nextBlocks }));
  };

  const handleToggleAbility = (abId: AbilityId) => {
    const exists = draftPiece.abilities.includes(abId);
    const nextAbilities = exists
      ? draftPiece.abilities.filter((a) => a !== abId)
      : [...draftPiece.abilities, abId];
    const updated = { ...draftPiece, abilities: nextAbilities };
    setDraftPiece(draftPiece.useCustomJs ? updated : syncFromBlocks(updated));
  };

  const handleChangeBlocks = (nextBlocks: MovementBlock[]) => {
    setDraftPiece(syncFromBlocks({ ...draftPiece, blocks: nextBlocks }));
  };

  const handleInsertJsSnippet = (snippet: string) => {
    setActiveTab('code');
    const cur = draftPiece.jsCode;
    const el = jsTextareaRef.current;
    let updatedCode = cur;
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      updatedCode = cur.slice(0, start) + snippet + cur.slice(end);
    } else {
      const insertAt = cur.lastIndexOf('}');
      updatedCode =
        insertAt > 0
          ? `${cur.slice(0, insertAt)}  // Variable: ${snippet}\n${cur.slice(insertAt)}`
          : `${cur}\n${snippet}`;
    }
    setDraftPiece({ ...draftPiece, jsCode: updatedCode, useCustomJs: true });
  };

  const generateRandomPiece = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const m1 = pick(MOVEMENT_PRESETS.filter((p) => p.block.kind !== 'after_capture' && p.block.kind !== 'special_ability'));
    const m2 = pick(MOVEMENT_PRESETS.filter((p) => p.id !== m1.id && p.block.kind !== 'after_capture' && p.block.kind !== 'special_ability'));
    const ac = pick(AFTER_CAPTURE_CATALOG);
    const sp = pick(SPECIAL_ABILITY_BLOCK_CATALOG);
    const glyph = pick(GLYPHS.filter((g) => g.id !== 'king' && g.id !== 'pawn'));
    const randCode = String.fromCharCode(65 + Math.floor(Math.random() * 26));
    const blocks: MovementBlock[] = [
      { ...m1.block, id: `rnd_${Date.now()}_1`, enabled: true },
      { ...m2.block, id: `rnd_${Date.now()}_2`, enabled: true },
      {
        id: `rnd_${Date.now()}_3`,
        kind: 'after_capture',
        directions: 'omnidirectional',
        maxRange: 1,
        condition: 'always',
        afterCaptureEffect: ac.id,
        effectRadius: 1,
        effectDuration: 2,
        effectTarget: 'non_royal',
        effectSpawnDefId: 'pawn',
        effectTileType: 'trap',
        valueLimit: 350,
        label: `Al comer: ${ac.name}`,
        enabled: true,
      },
      {
        id: `rnd_${Date.now()}_4`,
        kind: 'special_ability',
        directions: 'orthogonal',
        maxRange: 3,
        condition: 'always',
        specialAbilityEffect: sp.id,
        effectDuration: 1,
        effectSpawnDefId: 'pawn',
        label: `Habilidad: ${sp.name}`,
        enabled: true,
      },
    ];
    const newId = `rnd_${Date.now().toString(36).slice(-5)}`;
    const nextDef: PieceDefinition = {
      id: newId,
      name: `${glyph.label} Místico`,
      code: randCode,
      glyph: glyph.id,
      isRoyal: false,
      baseValue: Math.min(1200, Math.round((m1.suggestedValue + m2.suggestedValue) * 0.65 + ac.powerBonus * 0.5)),
      description: `Pieza generada procedimentalmente: ${m1.name} + ${ac.name} + ${sp.name}.`,
      presetIds: [m1.id, m2.id],
      blocks,
      abilities: [],
      jsCode: '',
      useCustomJs: false,
      canPromoteTo: true,
    };
    nextDef.jsCode = compileBlocksToJs(nextDef);
    onUpdateVariant({ ...variant, pieces: { ...variant.pieces, [newId]: nextDef } });
    setSelectedPieceId(newId);
    setDraftPiece(nextDef);
    setSavedNotice('Pieza aleatoria balanceada creada.');
    window.setTimeout(() => setSavedNotice(null), 2400);
  };

  const jsValidation = useMemo(() => validateJsSyntax(draftPiece.jsCode), [draftPiece.jsCode]);
  const estimatedPower = useMemo(
    () => estimateDynamicPieceValue(draftPiece, variant),
    [draftPiece, variant]
  );

  // Build simulated 7x7 GameState for live piece testing
  const { testState, legalMoves, sandboxError } = useMemo(() => {
    const simVariant: VariantDefinition = {
      ...variant,
      id: 'sandbox_7x7',
      width: 7,
      height: 7,
      pieces: { ...variant.pieces, [draftPiece.id]: draftPiece },
      initialBoard: Array.from({ length: 7 }, () => Array.from({ length: 7 }, () => null)),
      specialTiles: Array.from({ length: 7 }, (_, r) =>
        Array.from({ length: 7 }, (_, c) => {
          const t = testTiles[`${r},${c}`];
          if (!t) return null;
          return t === 'portal' ? { type: 'portal', pairId: 'A' } : { type: t };
        })
      ),
      startZones: { w: [], b: [] },
      promotionZones: { w: [], b: [], promotePool: [] },
      rules: { ...variant.rules, victoryMode: 'elimination', allowCastling: false },
    };

    simVariant.initialBoard[piecePos[0]][piecePos[1]] = { defId: draftPiece.id, color: 'w' };
    for (const [er, ec] of dummyEnemies) {
      if (er !== piecePos[0] || ec !== piecePos[1]) {
        simVariant.initialBoard[er][ec] = { defId: 'pawn', color: 'b' };
      }
    }
    for (const [ar, ac] of dummyAllies) {
      if (ar !== piecePos[0] || ac !== piecePos[1]) {
        simVariant.initialBoard[ar][ac] = { defId: 'pawn', color: 'w' };
      }
    }

    const st = createInitialGameState(simVariant);
    let errMsg: string | undefined;
    if (draftPiece.useCustomJs && jsValidation.valid) {
      const check = evaluatePieceJs(draftPiece.jsCode, {
        row: piecePos[0],
        col: piecePos[1],
        width: 7,
        height: 7,
        color: 'w',
        hasMoved: false,
        turnNumber: 1,
        enemyCount: dummyEnemies.length,
        allyCount: dummyAllies.length + 1,
        capturedCount: 0,
        materialDiff: (dummyAllies.length - dummyEnemies.length) * 100,
        onBackRank: piecePos[0] === 0,
        onCenter: Math.abs(piecePos[0] - 3) <= 1 && Math.abs(piecePos[1] - 3) <= 1,
        onEdge: piecePos[0] === 0 || piecePos[1] === 0 || piecePos[0] === 6 || piecePos[1] === 6,
        tileType: testTiles[`${piecePos[0]},${piecePos[1]}`] || 'normal',
        royalRow: -1,
        royalCol: -1,
        distance: (r1, c1, r2, c2) => Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)),
        hasShield: (r, c) => Boolean(st.board[r]?.[c]?.shield),
        isFrozen: (r, c) => Boolean(st.board[r]?.[c]?.frozenTurns),
        pieceValue: (r, c) => {
          const p = st.board[r]?.[c];
          return p ? simVariant.pieces[p.defId]?.baseValue || 100 : 0;
        },
        inBounds: (r, c) => r >= 0 && r < 7 && c >= 0 && c < 7,
        isEmpty: (r, c) => st.board[r]?.[c] === null && testTiles[`${r},${c}`] !== 'void',
        isEnemy: (r, c) => st.board[r]?.[c]?.color === 'b',
        isAlly: (r, c) => st.board[r]?.[c]?.color === 'w',
        isVoid: (r, c) => testTiles[`${r},${c}`] === 'void',
        isSanctuary: (r, c) => testTiles[`${r},${c}`] === 'sanctuary',
        tileAt: (r, c) => testTiles[`${r},${c}`] || 'normal',
        pieceAt: (r, c) => {
          const p = st.board[r]?.[c];
          return p ? { defId: p.defId, color: p.color, isRoyal: false } : null;
        },
        addMoveTo: () => {},
      });
      errMsg = check.error;
    } else if (!jsValidation.valid) {
      errMsg = jsValidation.error;
    }

    const moves = getLegalMovesForPiece(st, piecePos[0], piecePos[1]);
    return { testState: st, legalMoves: moves, sandboxError: errMsg };
  }, [variant, draftPiece, piecePos, dummyEnemies, dummyAllies, testTiles, jsValidation]);

  const handleTestBoardClick = (r: number, c: number) => {
    if (testBrush === 'move_piece') {
      setDummyEnemies((prev) => prev.filter(([er, ec]) => er !== r || ec !== c));
      setDummyAllies((prev) => prev.filter(([ar, ac]) => ar !== r || ac !== c));
      setPiecePos([r, c]);
    } else if (testBrush === 'enemy') {
      if (r === piecePos[0] && c === piecePos[1]) return;
      setDummyAllies((prev) => prev.filter(([ar, ac]) => ar !== r || ac !== c));
      setDummyEnemies((prev) =>
        prev.some(([er, ec]) => er === r && ec === c)
          ? prev.filter(([er, ec]) => er !== r || ec !== c)
          : [...prev, [r, c]]
      );
    } else if (testBrush === 'ally') {
      if (r === piecePos[0] && c === piecePos[1]) return;
      setDummyEnemies((prev) => prev.filter(([er, ec]) => er !== r || ec !== c));
      setDummyAllies((prev) =>
        prev.some(([ar, ac]) => ar === r && ac === c)
          ? prev.filter(([ar, ac]) => ar !== r || ac !== c)
          : [...prev, [r, c]]
      );
    } else if (testBrush === 'clear') {
      setDummyEnemies((prev) => prev.filter(([er, ec]) => er !== r || ec !== c));
      setDummyAllies((prev) => prev.filter(([ar, ac]) => ar !== r || ac !== c));
      setTestTiles((prev) => {
        const copy = { ...prev };
        delete copy[`${r},${c}`];
        return copy;
      });
    } else {
      setTestTiles((prev) => ({
        ...prev,
        [`${r},${c}`]: prev[`${r},${c}`] === testBrush ? 'normal' : testBrush,
      }));
    }
  };

  const handleSavePiece = () => {
    const cleanCode = (draftPiece.code || 'X').toUpperCase().slice(0, 2);
    const updatedPiece = { ...draftPiece, code: cleanCode };
    onUpdateVariant({
      ...variant,
      pieces: { ...variant.pieces, [updatedPiece.id]: updatedPiece },
    });
    setDraftPiece(updatedPiece);
    setSavedNotice('Pieza guardada en la variante activa.');
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-balance">
            Estudio de Piezas y Reglas
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Modifica movimientos y habilidades mediante presets combinables, bloques lógicos o código JavaScript sincronizado.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-500 flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              {savedNotice}
            </span>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={importPieceJson}
            className="hidden"
          />
          <StudioTooltip
            title="Importar Pieza (.piece.json)"
            description="Carga una definición de pieza exportada previamente desde un archivo JSON en tu equipo y la añade al catálogo de esta variante."
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Exportar Pieza a JSON"
            description="Descarga la configuración completa de esta pieza (movimientos, bloques, habilidades y código JS) para reutilizarla o compartirla."
          >
            <button
              type="button"
              onClick={exportPieceJson}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Duplicar Pieza"
            description="Crea una copia editable exacta de la pieza seleccionada para experimentar con variantes de sus reglas sin alterar la original."
          >
            <button
              type="button"
              onClick={duplicateCurrentPiece}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicar
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Guardar Pieza en Variante"
            description="Aplica todos los cambios de silueta, presets, bloques o código JavaScript de esta pieza dentro de la variante activa."
          >
            <button
              type="button"
              onClick={handleSavePiece}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Guardar Pieza
            </button>
          </StudioTooltip>
          <StudioTooltip
            title="Colocar en Tablero"
            description="Guarda los cambios actuales de la pieza y abre el Editor de Tablero para situarla en las casillas iniciales."
          >
            <button
              type="button"
              onClick={() => {
                handleSavePiece();
                onJumpToBoardEditor();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap"
            >
              Colocar en Tablero
            </button>
          </StudioTooltip>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Roster & Identity */}
        <div className="lg:col-span-3 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between gap-1.5">
            <h3 className="text-xs font-semibold text-[var(--text-muted)]">Piezas ({pieceKeys.length})</h3>
            <div className="flex items-center gap-1">
              <StudioTooltip
                title="Generar Pieza Aleatoria Balanceada"
                description="Crea automáticamente una nueva pieza combinando movimientos híbridos, efecto Después de Comer y Habilidad Especial."
              >
                <button
                  type="button"
                  onClick={generateRandomPiece}
                  className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-2 py-1 text-xs font-medium transition-colors"
                >
                  <Dices className="w-3.5 h-3.5" />
                  Azar
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Crear Pieza Nueva"
                description="Genera una pieza personalizada en blanco desde cero para definir su icono, código algebraico, movimientos y habilidades."
              >
                <button
                  type="button"
                  onClick={createNewPiece}
                  className="flex items-center gap-1 rounded-md bg-[var(--accent-soft)] text-[var(--accent-text)] hover:opacity-90 px-2 py-1 text-xs font-medium transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nueva
                </button>
              </StudioTooltip>
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={pieceFilter}
              onChange={(e) => setPieceFilter(e.target.value)}
              placeholder="Buscar pieza..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-7 pr-2.5 py-1 text-xs"
            />
          </div>

          <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
            {Object.values(variant.pieces)
              .filter((p) => {
                const q = pieceFilter.trim().toLowerCase();
                return !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q);
              })
              .map((p) => (
              <StudioTooltip
                key={p.id}
                title={`Editar ${p.name} (${p.code})`}
                description={`${p.description} · Haz clic para inspeccionar o modificar sus movimientos y probarla en el tablero 7×7.`}
                className="block w-full"
              >
                <button
                  type="button"
                  onClick={() => selectPiece(p.id)}
                  className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    selectedPieceId === p.id
                      ? 'bg-[var(--accent-soft)] border border-[var(--accent-primary)] text-[var(--text-primary)]'
                      : 'border border-transparent hover:bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                  }`}
                >
                  <div className="w-7 h-7 shrink-0">
                    <ChessPieceSvg glyph={p.glyph} color="w" styleId={pieceStyle} code={p.code} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-[var(--text-primary)] truncate">{p.name}</div>
                    <div className="text-[11px] font-mono-tabular">
                      {p.code} · {p.isRoyal ? 'Real' : `${p.baseValue} pts`}
                    </div>
                  </div>
                </button>
              </StudioTooltip>
            ))}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Nombre</label>
                <input
                  type="text"
                  value={draftPiece.name}
                  onChange={(e) => setDraftPiece({ ...draftPiece, name: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Código</label>
                <input
                  type="text"
                  maxLength={2}
                  value={draftPiece.code}
                  onChange={(e) => setDraftPiece({ ...draftPiece, code: e.target.value.toUpperCase() })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-mono-tabular text-center"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] text-[var(--text-muted)]">
                  Silueta / Icono ({GLYPHS.length} disponibles)
                </label>
                <span className="text-[11px] font-medium text-[var(--accent-text)]">
                  {GLYPHS.find((g) => g.id === draftPiece.glyph)?.label || draftPiece.glyph}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1 max-h-36 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5">
                {GLYPHS.map((g) => {
                  const selectedGlyph = draftPiece.glyph === g.id;
                  return (
                    <StudioTooltip
                      key={g.id}
                      title={`Icono: ${g.label}`}
                      description={`Asigna la silueta predefinida "${g.label}" a esta pieza en todos los tableros y temas visuales.`}
                      className="block w-full"
                    >
                      <button
                        type="button"
                        onClick={() => setDraftPiece({ ...draftPiece, glyph: g.id })}
                        className={`w-full aspect-square flex items-center justify-center rounded-md border p-1 transition-colors ${
                          selectedGlyph
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                            : 'border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]'
                        }`}
                      >
                        <ChessPieceSvg glyph={g.id} color="w" styleId={pieceStyle} />
                      </button>
                    </StudioTooltip>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[var(--text-muted)] mb-1">
                <span>Valor IA Base</span>
                <span className="font-mono-tabular">{draftPiece.isRoyal ? 'Real (Rey)' : `${draftPiece.baseValue} cp`}</span>
              </div>
              <input
                type="range"
                min={50}
                max={1500}
                step={25}
                disabled={draftPiece.isRoyal}
                value={draftPiece.isRoyal ? 1500 : draftPiece.baseValue}
                onChange={(e) => setDraftPiece({ ...draftPiece, baseValue: Number(e.target.value) })}
                className="w-full accent-[var(--accent-primary)]"
              />
              {!draftPiece.isRoyal && (
                <div className="mt-1.5 flex items-center justify-between rounded-md bg-[var(--bg-canvas)] px-2 py-1 text-[11px]">
                  <span className="flex items-center gap-1 text-[var(--text-muted)]">
                    <Gauge className="w-3 h-3 text-[var(--accent-text)]" />
                    Poder est.: <strong className="font-mono-tabular text-[var(--text-primary)]">{estimatedPower} cp</strong>
                  </span>
                  <StudioTooltip
                    title="Auto-ajustar Valor IA"
                    description="Calcula el valor equilibrado según la movilidad, alcances y bloques Scratch activos de esta pieza."
                  >
                    <button
                      type="button"
                      onClick={() => setDraftPiece({ ...draftPiece, baseValue: Math.max(50, Math.min(1500, estimatedPower)) })}
                      className="text-[10px] font-semibold text-[var(--accent-text)] hover:underline"
                    >
                      Aplicar
                    </button>
                  </StudioTooltip>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftPiece.isRoyal}
                  onChange={(e) => setDraftPiece({ ...draftPiece, isRoyal: e.target.checked })}
                  className="accent-[var(--accent-primary)]"
                />
                Pieza Real (objetivo de jaque / regicidio)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftPiece.canPromoteTo}
                  onChange={(e) => setDraftPiece({ ...draftPiece, canPromoteTo: e.target.checked })}
                  className="accent-[var(--accent-primary)]"
                />
                Elegible para promoción
              </label>
            </div>
          </div>
        </div>

        {/* Center Triple Synchronized Editor */}
        <div className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] p-1">
              <StudioTooltip
                title="Pestaña Presets"
                description="Combina módulos de movimiento preestablecidos (28 opciones) y habilidades tácticas especiales con un solo clic."
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('presets')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    activeTab === 'presets' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Presets
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Pestaña Bloques Scratch"
                description="Construye reglas con bloques encajables estilo Scratch incluyendo Movimiento, Avanzados, Después de Comer (16 opciones) y Habilidades Especiales (16 opciones)."
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('blocks')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    activeTab === 'blocks' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Bloques Scratch
                </button>
              </StudioTooltip>
              <StudioTooltip
                title="Pestaña Código JS"
                description="Edita directamente la lógica de movimiento de la pieza en un sandbox JavaScript seguro y en tiempo real."
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('code')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    activeTab === 'code' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  Código JS
                </button>
              </StudioTooltip>
            </div>

            {draftPiece.useCustomJs && (
              <StudioTooltip
                title="Resincronizar Código con Bloques"
                description="Descarta las ediciones manuales en JavaScript y regenera automáticamente el código a partir de los bloques visuales actuales."
              >
                <button
                  type="button"
                  onClick={() => setDraftPiece(syncFromBlocks(draftPiece))}
                  className="flex items-center gap-1 text-[11px] text-[var(--accent-text)] hover:underline whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  Resincronizar
                </button>
              </StudioTooltip>
            )}
          </div>

          {activeTab === 'presets' && (
            <div className="space-y-4 max-h-[560px] overflow-y-auto pr-1">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={presetFilter}
                  onChange={(e) => setPresetFilter(e.target.value)}
                  placeholder="Filtrar presets o habilidades..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-7 pr-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[var(--text-muted)] mb-2">
                  Módulos de Movimiento y Efectos Combinables ({MOVEMENT_PRESETS.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MOVEMENT_PRESETS.filter((preset) => {
                    const q = presetFilter.trim().toLowerCase();
                    return !q || preset.name.toLowerCase().includes(q) || preset.description.toLowerCase().includes(q);
                  }).map((preset) => {
                    const active = draftPiece.presetIds.includes(preset.id);
                    return (
                      <StudioTooltip
                        key={preset.id}
                        title={preset.name}
                        description={`${preset.description} · Haz clic para ${active ? 'quitar' : 'añadir'} este módulo a los bloques Scratch de la pieza.`}
                        className="block w-full"
                      >
                        <button
                          type="button"
                          onClick={() => handleTogglePreset(preset.id)}
                          className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span>{preset.name}</span>
                            <span className="text-[11px] text-[var(--accent-text)]">{active ? 'Activo' : '+'}</span>
                          </div>
                          <p className="mt-1 text-[11px] text-[var(--text-muted)] leading-snug">
                            {preset.description}
                          </p>
                        </button>
                      </StudioTooltip>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-3">
                <h4 className="text-xs font-semibold text-[var(--text-muted)] mb-2">
                  Habilidades Tácticas Clásicas
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ABILITY_CATALOG.filter((ab) => {
                    const q = presetFilter.trim().toLowerCase();
                    return !q || ab.name.toLowerCase().includes(q) || ab.description.toLowerCase().includes(q);
                  }).map((ab) => {
                    const active = draftPiece.abilities.includes(ab.id);
                    return (
                      <StudioTooltip
                        key={ab.id}
                        title={`Habilidad: ${ab.name}`}
                        description={`${ab.description} (${ab.category}, +${ab.powerBonus} cp de valor táctico).`}
                        className="block w-full"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleAbility(ab.id)}
                          className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span>{ab.name}</span>
                            <span className="text-[11px] text-[var(--text-muted)]">{ab.category}</span>
                          </div>
                          <p className="mt-1 text-[11px] text-[var(--text-muted)] leading-snug">
                            {ab.description}
                          </p>
                        </button>
                      </StudioTooltip>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'blocks' && (
            <ScratchBlockWorkspace
              piece={draftPiece}
              allPieces={variant.pieces}
              onChangeBlocks={handleChangeBlocks}
              onInsertJsSnippet={handleInsertJsSnippet}
            />
          )}

          {activeTab === 'code' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-muted)]">
                  Sandbox seguro JS · {draftPiece.useCustomJs ? 'Modo Código Personalizado' : 'Sincronizado con Bloques'}
                </span>
                {sandboxError ? (
                  <span className="flex items-center gap-1 text-rose-400">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Error
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-emerald-500">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Válido ({legalMoves.length} jugadas)
                  </span>
                )}
              </div>

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 space-y-1.5">
                <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Variables y Funciones Rápidas (clic para insertar)
                </div>
                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                  {SANDBOX_CODE_VARIABLES.map((v) => (
                    <StudioTooltip key={v.name} title={v.name} description={v.description}>
                      <button
                        type="button"
                        onClick={() => handleInsertJsSnippet(v.snippet)}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] px-2 py-0.5 text-[10px] font-mono-tabular text-[var(--accent-text)] transition-colors"
                      >
                        {v.name}
                      </button>
                    </StudioTooltip>
                  ))}
                </div>
              </div>

              <textarea
                ref={jsTextareaRef}
                value={draftPiece.jsCode}
                onChange={(e) =>
                  setDraftPiece({
                    ...draftPiece,
                    jsCode: e.target.value,
                    useCustomJs: true,
                  })
                }
                spellCheck={false}
                rows={14}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#0D1014] text-stone-100 p-3 font-mono-tabular text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />

              {sandboxError && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300 font-mono-tabular">
                  {sandboxError}
                </div>
              )}

              <div className="rounded-lg bg-[var(--bg-canvas)] p-2.5 text-[11px] text-[var(--text-muted)] space-y-1">
                <div className="font-semibold text-[var(--text-primary)]">API rápida del contexto (ctx):</div>
                <div className="font-mono-tabular">
                  ctx.addSlide · ctx.addLeap · ctx.addStep · ctx.addHop · ctx.addGrasshopper · ctx.addNightrider · ctx.addRanged · ctx.addSwap · ctx.addTrample
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Live 7x7 Test Sandbox */}
        <div className="lg:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Tablero de Prueba en Vivo (7×7)</h3>
            <span className="font-mono-tabular text-xs text-[var(--accent-text)]">
              {legalMoves.length} alcances
            </span>
          </div>

          <div className="flex flex-wrap gap-1 rounded-lg bg-[var(--bg-canvas)] p-1">
            {(
              [
                ['move_piece', 'Mover Pieza', 'Haz clic en el tablero 7×7 para recolocar la pieza que estás probando y calcular su alcance desde esa casilla.'],
                ['enemy', 'Enemigo', 'Coloca o quita peones enemigos de prueba para comprobar capturas, bloqueos, disparos o explosiones.'],
                ['ally', 'Aliado', 'Añade piezas aliadas para verificar bloqueos normales, pasos etéreos o intercambios de posición.'],
                ['void', 'Abismo', 'Pinta casillas bloqueadas intransitables para probar saltos por encima del vacío.'],
                ['sanctuary', 'Santuario', 'Pinta casillas protectoras donde las piezas quedan inmunes a capturas y ataques a distancia.'],
                ['clear', 'Limpiar', 'Borra cualquier enemigo, aliado o casilla especial en la celda que pulses en el tablero de prueba.'],
              ] as [TestBrush, string, string][]
            ).map(([id, label, desc]) => (
              <StudioTooltip
                key={id}
                title={`Herramienta de Prueba: ${label}`}
                description={desc}
              >
                <button
                  type="button"
                  onClick={() => setTestBrush(id)}
                  className={`px-2 py-1 text-[11px] rounded-md font-medium transition-colors ${
                    testBrush === id ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              </StudioTooltip>
            ))}
          </div>

          <div className="flex justify-center">
            <ChessBoard
              mode="play"
              gameState={testState}
              themeId={themeId}
              pieceStyle={pieceStyle}
              selectedSquare={piecePos}
              legalMovesForSelected={legalMoves}
              onSquareClick={handleTestBoardClick}
            />
          </div>

          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            Selecciona una herramienta arriba y haz clic en cualquier casilla del tablero 7×7 para mover tu pieza, añadir obstáculos o verificar capturas y habilidades en tiempo real.
            {testTiles && Object.keys(testTiles).length > 0 && ` · Casillas especiales activas: ${Object.keys(testTiles).length}`}
          </p>
        </div>
      </div>
    </div>
  );
};
