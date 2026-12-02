import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Cpu,
  Eye,
  FileText,
  FlipVertical2,
  Lightbulb,
  Palette,
  RotateCcw,
  Sparkles,
  Swords,
  Undo2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AI_LEVELS, chooseAiMove, evaluatePositionRealtime } from '../engine/ai';
import type { PgnHeaders, PgnParseResult } from '../engine/pgn';
import {
  applyMove,
  createInitialGameState,
  findRoyalSquare,
  getAttackedSquaresSet,
  getDropMoves,
  getLegalMovesForPiece,
  isKingInCheck,
} from '../engine/rules';
import type { Color, EvalResult, GameState, Move, VariantDefinition } from '../engine/types';
import { soundFx } from '../utils/sound';
import {
  BOARD_THEMES,
  type BoardThemeId,
  PIECE_STYLES,
  type PieceStyleId,
  SPECIAL_SKINS,
  SPECIAL_TILE_META,
} from '../utils/themes';
import { ChessBoard } from './ChessBoard';
import { ChessPieceSvg } from './ChessPieceSvg';
import { EvalBar } from './EvalBar';
import { MoveHistoryPanel } from './MoveHistoryPanel';
import { PgnImportModal } from './PgnImportModal';

interface Props {
  variant: VariantDefinition;
  allVariants: VariantDefinition[];
  onSelectVariant: (v: VariantDefinition) => void;
  themeId: BoardThemeId;
  onChangeTheme: (id: BoardThemeId) => void;
  pieceStyle: PieceStyleId;
  onChangePieceStyle: (id: PieceStyleId) => void;
  darkUi: boolean;
  onToggleDarkUi: () => void;
  onOpenStudio: () => void;
  onHostMultiplayer: (v: VariantDefinition) => void;
  onActivityChange?: (inMatch: boolean) => void;
}

type ArenaMode = 'human_vs_ai' | 'ai_vs_ai' | 'local_2p';

export const PlayArenaView: React.FC<Props> = ({
  variant,
  allVariants,
  onSelectVariant,
  themeId,
  onChangeTheme,
  pieceStyle,
  onChangePieceStyle,
  darkUi,
  onToggleDarkUi,
  onOpenStudio,
  onHostMultiplayer,
  onActivityChange,
}) => {
  const [snapshots, setSnapshots] = useState<GameState[]>(() => [createInitialGameState(variant)]);
  const [viewPly, setViewPly] = useState<number>(0);
  const [arenaMode, setArenaMode] = useState<ArenaMode>('human_vs_ai');
  const [humanColor, setHumanColor] = useState<Color>('w');
  const [aiLevelWhite, setAiLevelWhite] = useState<number>(6);
  const [aiLevelBlack, setAiLevelBlack] = useState<number>(6);
  const [selectedSquare, setSelectedSquare] = useState<[number, number] | null>(null);
  const [selectedDropDef, setSelectedDropDef] = useState<string | null>(null);
  const [pendingPromotions, setPendingPromotions] = useState<Move[] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [showCoords, setShowCoords] = useState(true);
  const [showThreats, setShowThreats] = useState(false);
  const [suggestedMove, setSuggestedMove] = useState<Move | null>(null);
  const [muted, setMuted] = useState(soundFx.muted);
  const [aiThinking, setAiThinking] = useState(false);
  const [lastEval, setLastEval] = useState<{ cp: number; depth: number } | null>(null);
  const [realtimeEval, setRealtimeEval] = useState<EvalResult>({
    whiteCp: 0,
    whiteWinPct: 50,
    label: '0.0',
  });
  const [evalAnalyzing, setEvalAnalyzing] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showPgnModal, setShowPgnModal] = useState(false);
  const [pgnMeta, setPgnMeta] = useState<{ headers: PgnHeaders; notice?: string } | null>(null);
  const aiTimerRef = useRef<number | null>(null);
  const pendingPgnResetRef = useRef<{
    snapshots: GameState[];
    headers: PgnHeaders;
    notice?: string;
  } | null>(null);

  const liveState = snapshots[snapshots.length - 1];
  const livePly = snapshots.length - 1;
  const viewedState = snapshots[viewPly] || liveState;
  const isInspectingPast = viewPly < livePly;

  // Report active match status to global presence
  useEffect(() => {
    const inMatch = liveState.status === 'playing' && liveState.history.length > 0;
    onActivityChange?.(inMatch);
    return () => {
      onActivityChange?.(false);
    };
  }, [liveState.status, liveState.history.length, onActivityChange]);

  // Recompute real-time evaluation whenever viewed board position changes
  useEffect(() => {
    setEvalAnalyzing(true);
    const timer = window.setTimeout(() => {
      const res = evaluatePositionRealtime(viewedState, 2);
      setRealtimeEval(res);
      setEvalAnalyzing(false);
    }, 15);
    return () => window.clearTimeout(timer);
  }, [viewedState]);

  // Reset when variant changes (unless triggered by PGN auto-switch to classic chess)
  useEffect(() => {
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    const pending = pendingPgnResetRef.current;
    if (pending) {
      pendingPgnResetRef.current = null;
      setSnapshots(pending.snapshots);
      setViewPly(0);
      setArenaMode('local_2p');
      setPgnMeta({ headers: pending.headers, notice: pending.notice });
    } else {
      setSnapshots([createInitialGameState(variant)]);
      setViewPly(0);
      setPgnMeta(null);
    }
    setSelectedSquare(null);
    setSelectedDropDef(null);
    setPendingPromotions(null);
    setSuggestedMove(null);
    setLastEval(null);
    setAiThinking(false);
  }, [variant]);

  const executeMove = (move: Move) => {
    setSnapshots((prev) => {
      const current = prev[prev.length - 1];
      const next = applyMove(current, move);
      const updated = [...prev, next];
      setViewPly(updated.length - 1);

      if (next.status !== 'playing') {
        soundFx.playVictory();
      } else if (isKingInCheck(next, next.turn)) {
        soundFx.playCheck();
      } else if (move.action === 'portal' || move.action === 'ranged_shot' || move.action === 'swap') {
        soundFx.playSpecial();
      } else if (move.action === 'capture' || move.action === 'en_passant') {
        soundFx.playCapture();
      } else {
        soundFx.playMove();
      }
      return updated;
    });

    setSelectedSquare(null);
    setSelectedDropDef(null);
    setPendingPromotions(null);
    setSuggestedMove(null);
  };

  // AI turn trigger (only runs when live and not paused in inspection? Wait: runs on liveState)
  useEffect(() => {
    if (liveState.status !== 'playing') return;
    const isAiTurn =
      arenaMode === 'ai_vs_ai' ||
      (arenaMode === 'human_vs_ai' && liveState.turn !== humanColor);

    if (!isAiTurn) return;

    setAiThinking(true);
    const level = liveState.turn === 'w' ? aiLevelWhite : aiLevelBlack;
    const delay = arenaMode === 'ai_vs_ai' ? 350 : 280;

    aiTimerRef.current = window.setTimeout(() => {
      const res = chooseAiMove(liveState, level);
      setAiThinking(false);
      if (res.move) {
        setLastEval({ cp: res.evalCp, depth: res.depthReached });
        executeMove(res.move);
      }
    }, delay);

    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [liveState, arenaMode, humanColor, aiLevelWhite, aiLevelBlack]);

  const handleUndo = () => {
    if (livePly === 0 || aiThinking) return;
    const stepsBack = arenaMode === 'human_vs_ai' && livePly >= 2 ? 2 : 1;
    const targetLen = Math.max(1, snapshots.length - stepsBack);
    setSnapshots((prev) => prev.slice(0, targetLen));
    setViewPly(targetLen - 1);
    setSelectedSquare(null);
    setSelectedDropDef(null);
    setSuggestedMove(null);
  };

  const handleRestart = () => {
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    setAiThinking(false);
    setSnapshots([createInitialGameState(variant)]);
    setViewPly(0);
    setSelectedSquare(null);
    setSelectedDropDef(null);
    setPendingPromotions(null);
    setSuggestedMove(null);
    setLastEval(null);
    setPgnMeta(null);
  };

  const handleBranchFromPly = (ply: number) => {
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    setAiThinking(false);
    setSnapshots((prev) => prev.slice(0, ply + 1));
    setViewPly(ply);
    setSelectedSquare(null);
    setSelectedDropDef(null);
    setSuggestedMove(null);
  };

  const handleSelectPly = (ply: number) => {
    setViewPly(Math.max(0, Math.min(livePly, ply)));
    setSelectedSquare(null);
    setSuggestedMove(null);
  };

  const handleSuggestMove = () => {
    if (viewedState.status !== 'playing' || aiThinking) return;
    const res = chooseAiMove(viewedState, 10);
    if (res.move) {
      setSuggestedMove(res.move);
      const whiteCp = viewedState.turn === 'w' ? res.evalCp : -res.evalCp;
      const pawns = whiteCp / 100;
      const label = Math.abs(pawns) < 0.05 ? '0.0' : pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
      const rawPct = 50 + 50 * (2 / (1 + Math.exp(-0.0038 * whiteCp)) - 1);
      setRealtimeEval({
        whiteCp,
        whiteWinPct: Math.max(4, Math.min(96, Math.round(rawPct))),
        label,
      });
      setLastEval({ cp: whiteCp, depth: res.depthReached });
    }
  };

  const handlePgnImportSuccess = (result: PgnParseResult) => {
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    setAiThinking(false);
    setSelectedSquare(null);
    setSelectedDropDef(null);
    setPendingPromotions(null);
    setSuggestedMove(null);

    if (result.usedClassicFallback && result.classicVariant) {
      pendingPgnResetRef.current = {
        snapshots: result.snapshots,
        headers: result.headers,
        notice: result.warning,
      };
      onSelectVariant(result.classicVariant);
    } else {
      setSnapshots(result.snapshots);
      setViewPly(0);
      setArenaMode('local_2p');
      setPgnMeta({ headers: result.headers, notice: result.warning });
    }
  };

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  // QoL Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setViewPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setViewPly((p) => Math.min(livePly, p + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setViewPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setViewPly(livePly);
      } else if (e.key.toLowerCase() === 'f') {
        setFlipped((f) => !f);
      } else if (e.key.toLowerCase() === 'm') {
        soundFx.muted = !soundFx.muted;
        setMuted(soundFx.muted);
      } else if (e.key.toLowerCase() === 'z' && !e.metaKey && !e.ctrlKey) {
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [livePly, aiThinking]);

  const legalMovesForSelected = useMemo(() => {
    if (isInspectingPast || liveState.status !== 'playing' || aiThinking) return [];
    if (arenaMode === 'ai_vs_ai') return [];
    if (arenaMode === 'human_vs_ai' && liveState.turn !== humanColor) return [];

    if (selectedDropDef) {
      return getDropMoves(liveState, liveState.turn).filter((m) => m.dropDefId === selectedDropDef);
    }
    if (!selectedSquare) return [];
    return getLegalMovesForPiece(liveState, selectedSquare[0], selectedSquare[1]);
  }, [isInspectingPast, liveState, selectedSquare, selectedDropDef, arenaMode, humanColor, aiThinking]);

  const checkedSquare = useMemo(() => {
    if (viewedState.status !== 'playing') return null;
    if (!isKingInCheck(viewedState, viewedState.turn)) return null;
    return findRoyalSquare(viewedState, viewedState.turn);
  }, [viewedState]);

  const threatSquares = useMemo(() => {
    if (!showThreats || viewedState.status !== 'playing') return null;
    const opp: Color = viewedState.turn === 'w' ? 'b' : 'w';
    return getAttackedSquaresSet(viewedState, opp);
  }, [showThreats, viewedState]);

  const handleSquareClick = (r: number, c: number) => {
    if (isInspectingPast || liveState.status !== 'playing' || aiThinking) return;
    if (arenaMode === 'ai_vs_ai') return;
    if (arenaMode === 'human_vs_ai' && liveState.turn !== humanColor) return;

    const matchingMoves = legalMovesForSelected.filter((m) => m.to[0] === r && m.to[1] === c);
    if (matchingMoves.length > 0) {
      if (matchingMoves.length > 1 && matchingMoves.some((m) => m.promotionDefId)) {
        setPendingPromotions(matchingMoves);
      } else {
        executeMove(matchingMoves[0]);
      }
      return;
    }

    const clickedPiece = liveState.board[r]?.[c];
    if (clickedPiece && clickedPiece.color === liveState.turn) {
      if (selectedSquare?.[0] === r && selectedSquare?.[1] === c) {
        setSelectedSquare(null);
      } else {
        setSelectedSquare([r, c]);
        setSelectedDropDef(null);
      }
    } else {
      setSelectedSquare(null);
      setSelectedDropDef(null);
    }
  };

  const usedTileTypes = useMemo(() => {
    const set = new Set<string>();
    for (const row of variant.specialTiles) {
      for (const t of row) {
        if (t && t.type !== 'normal') set.add(t.type);
      }
    }
    return Array.from(set);
  }, [variant]);

  const activeAiConfig = AI_LEVELS[(liveState.turn === 'w' ? aiLevelWhite : aiLevelBlack) - 1];

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Left Control Rail */}
        <aside className="order-2 lg:order-1 lg:col-span-3 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Variante Activa
            </label>
            <select
              value={variant.id}
              onChange={(e) => {
                const found = allVariants.find((v) => v.id === e.target.value);
                if (found) onSelectVariant(found);
              }}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
            >
              {allVariants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title} ({v.width}×{v.height})
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-[var(--text-muted)] leading-relaxed">
              {variant.description}
            </p>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <span className="block text-xs font-medium text-[var(--text-muted)] mb-2">
              Modo de Prueba
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--bg-canvas)] p-1">
              <button
                type="button"
                onClick={() => setArenaMode('human_vs_ai')}
                className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  arenaMode === 'human_vs_ai'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                vs IA
              </button>
              <button
                type="button"
                onClick={() => setArenaMode('ai_vs_ai')}
                className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  arenaMode === 'ai_vs_ai'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                IA vs IA
              </button>
              <button
                type="button"
                onClick={() => setArenaMode('local_2p')}
                className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  arenaMode === 'local_2p'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Local
              </button>
            </div>
          </div>

          {arenaMode !== 'local_2p' && (
            <div className="border-t border-[var(--border-subtle)] pt-3 space-y-3">
              {arenaMode === 'human_vs_ai' && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-muted)]">Tu bando</span>
                  <div className="flex gap-1 rounded-lg bg-[var(--bg-canvas)] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setHumanColor('w');
                        setFlipped(false);
                      }}
                      className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                        humanColor === 'w'
                          ? 'bg-[#F6F1E7] text-[#1D1814] shadow-sm'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      Blancas
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHumanColor('b');
                        setFlipped(true);
                      }}
                      className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                        humanColor === 'b'
                          ? 'bg-[#1E2229] text-[#F3EFEA] shadow-sm'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      Negras
                    </button>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--text-muted)]">
                    {arenaMode === 'ai_vs_ai' ? 'Nivel IA Negras' : 'Dificultad IA (1–15)'}
                  </span>
                  <span className="font-mono-tabular font-semibold text-[var(--accent-text)]">
                    Nivel {humanColor === 'w' || arenaMode === 'ai_vs_ai' ? aiLevelBlack : aiLevelWhite}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={15}
                  value={humanColor === 'w' || arenaMode === 'ai_vs_ai' ? aiLevelBlack : aiLevelWhite}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (arenaMode === 'ai_vs_ai') setAiLevelBlack(val);
                    else if (humanColor === 'w') setAiLevelBlack(val);
                    else setAiLevelWhite(val);
                  }}
                  className="w-full accent-[var(--accent-primary)] cursor-pointer"
                />
                <div className="mt-1 text-xs text-[var(--text-muted)]">
                  <span className="font-medium text-[var(--text-primary)]">
                    {AI_LEVELS[(humanColor === 'w' || arenaMode === 'ai_vs_ai' ? aiLevelBlack : aiLevelWhite) - 1].name}
                  </span>{' '}
                  ·{' '}
                  {AI_LEVELS[(humanColor === 'w' || arenaMode === 'ai_vs_ai' ? aiLevelBlack : aiLevelWhite) - 1].tier}
                </div>
              </div>

              {arenaMode === 'ai_vs_ai' && (
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[var(--text-muted)]">Nivel IA Blancas</span>
                    <span className="font-mono-tabular font-semibold text-[var(--accent-text)]">
                      Nivel {aiLevelWhite}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    value={aiLevelWhite}
                    onChange={(e) => setAiLevelWhite(Number(e.target.value))}
                    className="w-full accent-[var(--accent-primary)] cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}

          {/* Theme & Piece Style Swatches */}
          <div className="border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => setShowAppearance(!showAppearance)}
              className="flex w-full items-center justify-between text-xs font-medium text-[var(--text-primary)] hover:text-[var(--accent-text)] transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Temas y Piezas
              </span>
              <span className="text-[var(--text-muted)]">{showAppearance ? 'Ocultar' : 'Cambiar'}</span>
            </button>

            {showAppearance && (
              <div className="mt-3 space-y-3">
                <div>
                  <span className="block text-[11px] font-semibold text-[var(--accent-text)] mb-1.5">
                    Skins Especiales (Tablero + Piezas)
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {SPECIAL_SKINS.map((skin) => {
                      const active = themeId === skin.themeId && pieceStyle === skin.pieceStyle;
                      return (
                        <button
                          key={skin.id}
                          type="button"
                          onClick={() => {
                            onChangeTheme(skin.themeId);
                            onChangePieceStyle(skin.pieceStyle);
                          }}
                          className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50'
                          }`}
                        >
                          <div className="relative grid grid-cols-2 w-6 h-6 rounded overflow-hidden shrink-0 border border-black/20">
                            <span style={{ backgroundColor: skin.lightSquare }} />
                            <span style={{ backgroundColor: skin.darkSquare }} />
                            <span style={{ backgroundColor: skin.darkSquare }} />
                            <span style={{ backgroundColor: skin.lightSquare }} />
                            <span className="absolute inset-0 flex items-center justify-center p-0.5">
                              <ChessPieceSvg glyph="king" color="w" styleId={skin.pieceStyle} />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold truncate">{skin.name}</div>
                            <div className="text-[10px] text-[var(--text-muted)] truncate">{skin.subtitle}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] text-[var(--text-muted)] mb-1">Temas Clásicos</span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {Object.values(BOARD_THEMES)
                      .filter((t) => !t.isSpecialSkin)
                      .map((t) => {
                        const active = themeId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onChangeTheme(t.id)}
                            className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                              active
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50'
                            }`}
                          >
                            <div className="grid grid-cols-2 w-5 h-5 rounded overflow-hidden shrink-0 border border-black/20">
                              <span style={{ backgroundColor: t.lightSquare }} />
                              <span style={{ backgroundColor: t.darkSquare }} />
                              <span style={{ backgroundColor: t.darkSquare }} />
                              <span style={{ backgroundColor: t.lightSquare }} />
                            </div>
                            <span className="font-medium truncate flex-1">{t.name}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">Estilo de Piezas</label>
                  <select
                    value={pieceStyle}
                    onChange={(e) => onChangePieceStyle(e.target.value as PieceStyleId)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                  >
                    {PIECE_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="flex items-center gap-2 text-[var(--text-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showCoords}
                      onChange={(e) => setShowCoords(e.target.checked)}
                      className="accent-[var(--accent-primary)]"
                    />
                    Coordenadas
                  </label>
                  <button
                    type="button"
                    onClick={onToggleDarkUi}
                    className="rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium"
                  >
                    {darkUi ? 'Modo Claro' : 'Modo Oscuro'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowPgnModal(true)}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] hover:border-[var(--accent-primary)] px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Importar Partida PGN
            </button>
            <button
              type="button"
              onClick={() => onHostMultiplayer(variant)}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Swords className="w-3.5 h-3.5" />
              Invitar Amigo en Línea
            </button>
            <button
              type="button"
              onClick={onOpenStudio}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] hover:bg-black/5 dark:hover:bg-white/5 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Editar en el Estudio
            </button>
          </div>
        </aside>

        {/* Center Board Canvas + Evaluation Bar (First on Mobile!) */}
        <section className="order-1 lg:order-2 lg:col-span-6 flex flex-col items-center">
          {/* PGN Metadata Banner if imported */}
          {pgnMeta && (
            <div className="w-full max-w-[720px] mb-2.5 rounded-xl border border-[var(--accent-primary)]/35 bg-[var(--bg-surface)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold truncate">
                  {pgnMeta.headers.White || 'Blancas'} vs {pgnMeta.headers.Black || 'Negras'}
                  {pgnMeta.headers.Result ? ` (${pgnMeta.headers.Result})` : ''}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {pgnMeta.notice || pgnMeta.headers.Event || 'Partida PGN en modo análisis con IA'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleRestart}
                className="text-[11px] text-[var(--accent-text)] hover:underline shrink-0"
              >
                Cerrar PGN
              </button>
            </div>
          )}

          {/* Turn & QoL Header */}
          <div className="w-full max-w-[720px] flex flex-wrap items-center justify-between gap-2 mb-3 px-1">
            <div className="flex items-center gap-2.5 text-sm">
              <span
                className={`inline-block w-3 h-3 rounded-sm border ${
                  viewedState.turn === 'w'
                    ? 'bg-[#F6F1E7] border-stone-400'
                    : 'bg-[#1E2229] border-stone-500'
                }`}
              />
              <span className="font-semibold">
                {viewedState.status === 'playing'
                  ? `Turno de ${viewedState.turn === 'w' ? 'Blancas' : 'Negras'}`
                  : viewedState.winReason || 'Partida Finalizada'}
              </span>
              {aiThinking && (
                <span className="text-xs text-[var(--accent-text)] font-medium">
                  · Calculando ({activeAiConfig.name})...
                </span>
              )}
              {checkedSquare && viewedState.status === 'playing' && (
                <span className="text-xs font-semibold text-rose-500">· ¡Jaque!</span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowPgnModal(true)}
                title="Importar partida en formato PGN"
                className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <FileText className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleSuggestMove}
                disabled={viewedState.status !== 'playing' || aiThinking}
                title="Analizar posición y sugerir jugada (IA Prof. 10)"
                className={`p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 transition-colors ${
                  suggestedMove ? 'text-emerald-400 border-emerald-500/40' : ''
                }`}
              >
                <Lightbulb className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowThreats(!showThreats)}
                title="Mostrar casillas amenazadas por el rival"
                className={`p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${
                  showThreats ? 'text-rose-400 border-rose-500/40' : ''
                }`}
              >
                <Eye className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={livePly === 0 || aiThinking}
                title="Deshacer jugada (Z)"
                className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 transition-colors"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setFlipped(!flipped)}
                title="Voltear tablero (F)"
                className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <FlipVertical2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleMute}
                title={muted ? 'Activar sonido (M)' : 'Silenciar (M)'}
                className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleRestart}
                title="Reiniciar partida"
                className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {suggestedMove && (
            <div className="w-full max-w-[720px] mb-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs flex items-center justify-between">
              <span>
                Sugerencia IA (Eval {realtimeEval.label}):{' '}
                <strong className="font-mono-tabular">{suggestedMove.notation}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (isInspectingPast) {
                    const branched = snapshots.slice(0, viewPly + 1);
                    const next = applyMove(branched[branched.length - 1], suggestedMove);
                    const updated = [...branched, next];
                    setSnapshots(updated);
                    setViewPly(updated.length - 1);
                    setSuggestedMove(null);
                  } else {
                    executeMove(suggestedMove);
                  }
                }}
                className="text-emerald-400 font-semibold hover:underline"
              >
                {isInspectingPast ? 'Ramificar y aplicar' : 'Aplicar jugada'}
              </button>
            </div>
          )}

          <div className="relative w-full flex flex-col sm:flex-row items-center sm:items-start justify-center gap-3">
            <EvalBar
              evalResult={realtimeEval}
              flipped={flipped}
              analyzing={evalAnalyzing}
            />

            <div className="relative w-full flex justify-center">
              <ChessBoard
                mode="play"
                gameState={viewedState}
                themeId={themeId}
                pieceStyle={pieceStyle}
                flipped={flipped}
                showCoords={showCoords}
                legalMovesForSelected={legalMovesForSelected}
                selectedSquare={selectedSquare}
                checkedSquare={checkedSquare}
                suggestedMove={suggestedMove}
                threatSquares={threatSquares}
                onSquareClick={handleSquareClick}
              />

            {pendingPromotions && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 rounded-xl p-3">
                <div className="max-w-[92vw] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 shadow-2xl">
                  <p className="text-sm font-semibold mb-3 text-center">Elige pieza de promoción</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {pendingPromotions.map((m) => {
                      const def = m.promotionDefId ? liveState.variant.pieces[m.promotionDefId] : null;
                      if (!def) return null;
                      return (
                        <button
                          key={m.promotionDefId}
                          type="button"
                          onClick={() => executeMove(m)}
                          className="flex flex-col items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] p-2.5 w-16 transition-colors"
                        >
                          <div className="w-9 h-9">
                            <ChessPieceSvg
                              glyph={def.glyph}
                              color={liveState.turn}
                              styleId={pieceStyle}
                              code={def.code}
                            />
                          </div>
                          <span className="text-[11px] truncate max-w-full">{def.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {!isInspectingPast && liveState.status !== 'playing' && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 rounded-xl p-4">
                <div className="w-full max-w-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-center shadow-2xl">
                  <p className="text-xs font-medium text-[var(--accent-text)] mb-1">Partida Finalizada</p>
                  <h3 className="font-display text-2xl font-semibold mb-1">
                    {liveState.winner === 'w'
                      ? 'Victoria de Blancas'
                      : liveState.winner === 'b'
                        ? 'Victoria de Negras'
                        : 'Empate'}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mb-4">
                    {liveState.winReason} · {liveState.history.length} jugadas
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setViewPly(Math.max(0, livePly - 1))}
                      className="flex-1 rounded-lg border border-[var(--border-subtle)] py-2 text-xs font-medium"
                    >
                      Revisar
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="flex-1 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white py-2 text-xs font-semibold transition-colors"
                    >
                      Jugar de Nuevo
                    </button>
                  </div>
                </div>
              </div>
            )}
            </div>
          </div>

          <p className="mt-2 text-[11px] text-[var(--text-muted)] text-center">
            Atajos: ← / → navegar historial · F voltear · Z deshacer · M silenciar
          </p>

          {/* Crazyhouse Drop Reserve Bar */}
          {variant.rules.allowDrops && !isInspectingPast && (
            <div className="w-full max-w-[720px] mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-2">
                <span>Reserva para desplegar (turno de {liveState.turn === 'w' ? 'Blancas' : 'Negras'})</span>
                {selectedDropDef && (
                  <button
                    type="button"
                    onClick={() => setSelectedDropDef(null)}
                    className="text-[var(--accent-text)] hover:underline"
                  >
                    Cancelar despliegue
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {liveState.reserves[liveState.turn].length === 0 ? (
                  <span className="text-xs text-[var(--text-muted)]">Sin piezas capturadas en reserva aún.</span>
                ) : (
                  Array.from(new Set(liveState.reserves[liveState.turn])).map((defId) => {
                    const count = liveState.reserves[liveState.turn].filter((d) => d === defId).length;
                    const def = variant.pieces[defId];
                    if (!def) return null;
                    return (
                      <button
                        key={defId}
                        type="button"
                        onClick={() => {
                          setSelectedSquare(null);
                          setSelectedDropDef(selectedDropDef === defId ? null : defId);
                        }}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                          selectedDropDef === defId
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                        }`}
                      >
                        <div className="w-5 h-5">
                          <ChessPieceSvg glyph={def.glyph} color={liveState.turn} styleId={pieceStyle} code={def.code} />
                        </div>
                        <span>{def.name}</span>
                        <span className="font-mono-tabular text-[var(--text-muted)]">×{count}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right History (SAN) & Special Tiles */}
        <aside className="order-3 lg:col-span-3 space-y-4">
          <MoveHistoryPanel
            snapshots={snapshots}
            viewPly={viewPly}
            onSelectPly={handleSelectPly}
            onBranchFromPly={handleBranchFromPly}
            lastEval={lastEval}
          />

          {variant.rules.victoryMode === 'three_check' && (
            <div className="flex items-center justify-between text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
              <span>Jaques dados</span>
              <span className="font-mono-tabular font-semibold">
                Blancas {viewedState.checksCount.w} · Negras {viewedState.checksCount.b}
              </span>
            </div>
          )}

          {usedTileTypes.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h4 className="text-xs font-medium text-[var(--text-muted)] mb-2">
                Casillas Especiales Activas
              </h4>
              <div className="space-y-2">
                {usedTileTypes.map((type) => {
                  const meta = SPECIAL_TILE_META[type];
                  if (!meta) return null;
                  return (
                    <div key={type} className="text-xs">
                      <div className="flex items-center gap-1.5 font-medium">
                        <span style={{ color: meta.badgeColor }}>{meta.shortLabel}</span>
                        <span>{meta.name}</span>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                        {meta.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      {showPgnModal && (
        <PgnImportModal
          activeVariant={variant}
          onClose={() => setShowPgnModal(false)}
          onImportSuccess={handlePgnImportSuccess}
        />
      )}
    </div>
  );
};
