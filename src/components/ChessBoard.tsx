import React, { useState } from 'react';
import { Shield, Snowflake } from 'lucide-react';
import type {
  Color,
  GameState,
  Move,
  PieceDefinition,
  SpecialTileType,
  VariantDefinition,
} from '../engine/types';
import { BOARD_THEMES, type BoardThemeId, type PieceStyleId, SPECIAL_TILE_META } from '../utils/themes';
import { ChessPieceSvg } from './ChessPieceSvg';

interface PlayBoardProps {
  mode: 'play';
  gameState: GameState;
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  flipped?: boolean;
  showCoords?: boolean;
  legalMovesForSelected: Move[];
  selectedSquare: [number, number] | null;
  checkedSquare?: [number, number] | null;
  suggestedMove?: Move | null;
  threatSquares?: Set<string> | null;
  onSquareClick: (r: number, c: number) => void;
  onSelectPromotion?: (moves: Move[]) => void;
}

interface EditorBoardProps {
  mode: 'editor';
  variant: VariantDefinition;
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  flipped?: boolean;
  showCoords?: boolean;
  onEditorCellAction: (r: number, c: number) => void;
}

type ChessBoardProps = PlayBoardProps | EditorBoardProps;

export const ChessBoard: React.FC<ChessBoardProps> = (props) => {
  const theme = BOARD_THEMES[props.themeId] || BOARD_THEMES.slate_walnut;
  const [isDragging, setIsDragging] = useState(false);

  const variant: VariantDefinition =
    props.mode === 'play' ? props.gameState.variant : props.variant;
  const width = variant.width;
  const height = variant.height;
  const flipped = props.flipped ?? false;
  const showCoords = props.showCoords ?? true;

  const rowOrder = Array.from({ length: height }, (_, i) => (flipped ? height - 1 - i : i));
  const colOrder = Array.from({ length: width }, (_, i) => (flipped ? width - 1 - i : i));

  // Responsive max board container sizing so 4x4 up to 12x12 fit cleanly in viewport
  const maxDim = Math.max(width, height);
  const cellTarget = maxDim <= 6 ? 76 : maxDim <= 8 ? 66 : maxDim <= 10 ? 54 : 46;
  const boardMaxWidthPx = width * cellTarget;

  const isStartZone = (color: Color, r: number, c: number) =>
    variant.startZones[color]?.some(([zr, zc]) => zr === r && zc === c);

  const isPromoZone = (color: Color, r: number, c: number) =>
    variant.promotionZones[color]?.some(([zr, zc]) => zr === r && zc === c);

  const pattern = theme.boardPattern || 'none';
  const isPixelBoard = pattern === 'pixel';

  const getPatternSquareOverlay = (isLight: boolean): React.CSSProperties | undefined => {
    if (pattern === 'pixel') {
      return {
        boxShadow: isLight
          ? 'inset 2px 2px 0 rgba(255,255,255,0.28), inset -2px -2px 0 rgba(0,0,0,0.16)'
          : 'inset 2px 2px 0 rgba(255,255,255,0.12), inset -2px -2px 0 rgba(0,0,0,0.32)',
      };
    }
    if (pattern === 'blueprint') {
      return {
        backgroundImage:
          'linear-gradient(to right, rgba(125,211,252,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(125,211,252,0.12) 1px, transparent 1px), radial-gradient(circle at 50% 50%, rgba(56,189,248,0.08) 0%, transparent 65%)',
        backgroundSize: '12px 12px, 12px 12px, 100% 100%',
        boxShadow: isLight
          ? 'inset 0 0 0 0.5px rgba(186, 230, 253, 0.34)'
          : 'inset 0 0 0 0.5px rgba(56, 189, 248, 0.25)',
      };
    }
    if (pattern === 'jade') {
      return {
        backgroundImage: isLight
          ? 'linear-gradient(135deg, rgba(255,255,255,0.34) 0%, transparent 52%, rgba(229,185,75,0.14) 100%), linear-gradient(32deg, transparent 48%, rgba(229,185,75,0.22) 49.5%, rgba(229,185,75,0.22) 50.5%, transparent 52%)'
          : 'linear-gradient(135deg, rgba(255,255,255,0.09) 0%, transparent 58%, rgba(0,0,0,0.24) 100%), linear-gradient(148deg, transparent 47%, rgba(229,185,75,0.18) 49%, rgba(229,185,75,0.18) 50.2%, transparent 52%)',
        boxShadow: 'inset 0 0 0 0.6px rgba(229, 185, 75, 0.24)',
      };
    }
    if (pattern === 'parchment') {
      return {
        backgroundImage: isLight
          ? 'radial-gradient(circle at 50% 50%, rgba(255,248,230,0.3) 0%, rgba(200,62,43,0.05) 60%, rgba(120,76,42,0.14) 100%)'
          : 'repeating-linear-gradient(-45deg, rgba(36,21,11,0.14) 0px, rgba(36,21,11,0.14) 2px, transparent 2px, transparent 6px), radial-gradient(circle at 50% 50%, transparent 55%, rgba(200,62,43,0.1) 100%)',
        boxShadow: 'inset 0 0 0 0.6px rgba(74, 48, 28, 0.34), inset 0 0 0 2px rgba(200, 62, 43, 0.08)',
      };
    }
    if (pattern === 'circuit') {
      return {
        backgroundImage:
          'linear-gradient(90deg, rgba(45,212,191,0.1) 1px, transparent 1px), linear-gradient(rgba(245,158,11,0.08) 1px, transparent 1px), radial-gradient(circle at 14% 14%, rgba(245,158,11,0.22) 0, rgba(245,158,11,0.22) 1.5px, transparent 2px)',
        backgroundSize: '14px 14px, 14px 14px, 100% 100%',
        boxShadow: isLight
          ? 'inset 0 0 0 0.6px rgba(45, 212, 191, 0.24)'
          : 'inset 0 0 0 0.6px rgba(245, 158, 11, 0.16)',
      };
    }
    return undefined;
  };

  return (
    <div
      className={`relative select-none p-2 sm:p-3.5 shadow-xl transition-colors duration-200 ${
        isPixelBoard ? 'rounded-none' : 'rounded-xl'
      }`}
      style={{
        backgroundColor: theme.frameBg,
        border: `${isPixelBoard ? '3px' : '1px'} solid ${theme.frameBorder}`,
        boxShadow: isPixelBoard
          ? `0 0 0 2px #0E150B, 0 12px 24px rgba(0,0,0,0.45)`
          : undefined,
        width: '100%',
        maxWidth: `min(100%, ${Math.min(720, boardMaxWidthPx + 28)}px)`,
      }}
      onPointerLeave={() => setIsDragging(false)}
      onPointerUp={() => setIsDragging(false)}
      onPointerCancel={() => setIsDragging(false)}
    >
      <div
        className={`grid w-full overflow-hidden ${isPixelBoard ? 'rounded-none border border-[#1E2E19]' : 'rounded-lg'}`}
        style={{
          gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${height}, minmax(0, 1fr))`,
          aspectRatio: `${width} / ${height}`,
        }}
      >
        {rowOrder.map((r) =>
          colOrder.map((c) => {
            const isLight = (r + c) % 2 === 0;
            const tile = variant.specialTiles[r]?.[c];
            const tileType: SpecialTileType = tile?.type || 'normal';
            const tileMeta = SPECIAL_TILE_META[tileType];
            const isVoid = tileType === 'void';

            const bgBase = isVoid
              ? '#0B0D11'
              : isLight
                ? theme.lightSquare
                : theme.darkSquare;

            // Play mode data
            const playPiece = props.mode === 'play' ? props.gameState.board[r]?.[c] : null;
            const editorSlot = props.mode === 'editor' ? variant.initialBoard[r]?.[c] : null;
            const pieceDef: PieceDefinition | undefined = playPiece
              ? variant.pieces[playPiece.defId]
              : editorSlot
                ? variant.pieces[editorSlot.defId]
                : undefined;
            const pieceColor: Color | undefined = playPiece
              ? playPiece.color
              : editorSlot?.color;

            const isSelected =
              props.mode === 'play' &&
              props.selectedSquare?.[0] === r &&
              props.selectedSquare?.[1] === c;

            const isLastMove =
              props.mode === 'play' &&
              props.gameState.lastMove &&
              ((props.gameState.lastMove.from[0] === r && props.gameState.lastMove.from[1] === c) ||
                (props.gameState.lastMove.to[0] === r && props.gameState.lastMove.to[1] === c) ||
                (props.gameState.lastMove.portalExit?.[0] === r &&
                  props.gameState.lastMove.portalExit?.[1] === c));

            const isChecked =
              props.mode === 'play' &&
              props.checkedSquare?.[0] === r &&
              props.checkedSquare?.[1] === c;

            const matchingMoves =
              props.mode === 'play'
                ? props.legalMovesForSelected.filter((m) => m.to[0] === r && m.to[1] === c)
                : [];
            const isLegalTarget = matchingMoves.length > 0;
            const targetMove = matchingMoves[0];

            const isSuggestedFrom =
              props.mode === 'play' &&
              props.suggestedMove?.from[0] === r &&
              props.suggestedMove?.from[1] === c;
            const isSuggestedTo =
              props.mode === 'play' &&
              props.suggestedMove?.to[0] === r &&
              props.suggestedMove?.to[1] === c;
            const isThreatened =
              props.mode === 'play' &&
              Boolean(props.threatSquares?.has(`${r},${c}`));

            const showFileLabel =
              showCoords && r === (flipped ? 0 : height - 1);
            const showRankLabel =
              showCoords && c === (flipped ? width - 1 : 0);

            const editorStartW = props.mode === 'editor' && isStartZone('w', r, c);
            const editorStartB = props.mode === 'editor' && isStartZone('b', r, c);
            const editorPromoW = props.mode === 'editor' && isPromoZone('w', r, c);
            const editorPromoB = props.mode === 'editor' && isPromoZone('b', r, c);

            const patternStyle = !isVoid ? getPatternSquareOverlay(isLight) : undefined;

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-label={`Casilla ${String.fromCharCode(97 + c)}${height - r}`}
                onPointerDown={(e) => {
                  if (props.mode === 'editor') {
                    e.preventDefault();
                    setIsDragging(true);
                    props.onEditorCellAction(r, c);
                  }
                }}
                onPointerEnter={(e) => {
                  if (props.mode === 'editor' && isDragging && (e.buttons === 1 || e.pointerType === 'mouse')) {
                    props.onEditorCellAction(r, c);
                  }
                }}
                onClick={() => {
                  if (props.mode === 'play') {
                    props.onSquareClick(r, c);
                  }
                }}
                className="relative w-full h-full min-w-0 min-h-0 aspect-square overflow-hidden touch-manipulation flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-transform duration-150"
                style={{
                  backgroundColor: bgBase,
                  cursor: isVoid && props.mode === 'play' ? 'not-allowed' : 'pointer',
                  ...patternStyle,
                }}
              >
                {/* Special Tile Tint */}
                {tileType !== 'normal' && !isVoid && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: tileMeta.bgTint }}
                  />
                )}

                {/* Last move / Selected highlight */}
                {isLastMove && !isSelected && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: theme.highlightLastMove }}
                  />
                )}
                {isSelected && (
                  <div
                    className="pointer-events-none absolute inset-0 ring-2 ring-inset"
                    style={{
                      backgroundColor: theme.highlightSelected,
                      boxShadow: `inset 0 0 0 2px ${theme.accentHex}`,
                    }}
                  />
                )}
                {(isSuggestedFrom || isSuggestedTo) && (
                  <div
                    className="pointer-events-none absolute inset-0.5 rounded-sm ring-2 ring-emerald-400"
                    style={{
                      backgroundColor: isSuggestedTo
                        ? 'rgba(16, 185, 129, 0.32)'
                        : 'rgba(16, 185, 129, 0.16)',
                    }}
                  />
                )}
                {isThreatened && !isSelected && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: 'rgba(239, 68, 68, 0.16)' }}
                  />
                )}
                {isChecked && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(239,68,68,0.75) 0%, rgba(239,68,68,0.18) 70%, transparent 100%)',
                    }}
                  />
                )}

                {/* Editor Start / Promotion Zone Markers */}
                {props.mode === 'editor' && (
                  <>
                    {(editorStartW || editorStartB) && (
                      <div
                        className="pointer-events-none absolute inset-0.5 rounded-sm border border-dashed"
                        style={{
                          borderColor: editorStartW ? 'rgba(243,239,234,0.85)' : 'rgba(56,189,248,0.85)',
                        }}
                      />
                    )}
                    {(editorPromoW || editorPromoB) && (
                      <span
                        className="pointer-events-none absolute top-0.5 right-0.5 text-[9px] font-bold leading-none px-1 rounded"
                        style={{
                          backgroundColor: editorPromoW ? 'rgba(217,155,67,0.9)' : 'rgba(167,139,250,0.9)',
                          color: '#13161B',
                        }}
                      >
                        ★
                      </span>
                    )}
                  </>
                )}

                {/* Special Tile Icon Overlay */}
                {tileType !== 'normal' && (
                  <span
                    className="pointer-events-none absolute top-0.5 left-1 text-[10px] sm:text-xs font-bold leading-none opacity-85"
                    style={{ color: tileMeta.badgeColor }}
                    title={`${tileMeta.name}: ${tileMeta.description}`}
                  >
                    {tileMeta.shortLabel}
                    {tileType === 'portal' && tile?.pairId ? tile.pairId : ''}
                  </span>
                )}

                {/* Void Hatch */}
                {isVoid && (
                  <div
                    className="pointer-events-none absolute inset-1 rounded-sm opacity-30"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(45deg, #334155 0, #334155 2px, transparent 2px, transparent 6px)',
                    }}
                  />
                )}

                {/* Piece SVG */}
                {pieceDef && pieceColor && !isVoid && (
                  <div className="relative z-10 w-[84%] h-[84%] flex items-center justify-center animate-piece-pop">
                    <ChessPieceSvg
                      glyph={pieceDef.glyph}
                      color={pieceColor}
                      styleId={props.pieceStyle}
                      code={pieceDef.code}
                    />
                    {playPiece && playPiece.shield > 0 && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 rounded-full bg-indigo-500 text-white px-1 py-0.5 shadow flex items-center gap-0.5 text-[8px] font-bold leading-none"
                        title={`Escudo activo (${playPiece.shield})`}
                      >
                        <Shield className="w-2.5 h-2.5" />
                        {playPiece.shield > 1 && <span>{playPiece.shield}</span>}
                      </span>
                    )}
                    {playPiece && playPiece.frozenTurns > 0 && (
                      <span
                        className="absolute -top-0.5 -right-0.5 rounded-full bg-cyan-400 text-slate-950 p-0.5 shadow"
                        title="Congelada"
                      >
                        <Snowflake className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                )}

                {/* Legal Move Indicators */}
                {isLegalTarget && targetMove && (
                  <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                    {targetMove.action === 'ranged_shot' ? (
                      <div className="w-[78%] h-[78%] rounded-full border-2 border-rose-400 bg-rose-500/20 flex items-center justify-center">
                        <span className="text-[11px] font-bold text-rose-200">⚡</span>
                      </div>
                    ) : targetMove.action === 'swap' ? (
                      <div className="w-[78%] h-[78%] rounded-full border-2 border-sky-400 bg-sky-500/20" />
                    ) : playPiece || targetMove.action === 'en_passant' ? (
                      <div
                        className="w-[84%] h-[84%] rounded-full border-[3px]"
                        style={{ borderColor: theme.accentHex, opacity: 0.9 }}
                      />
                    ) : (
                      <div
                        className="w-[28%] h-[28%] rounded-full shadow-sm"
                        style={{
                          backgroundColor:
                            targetMove.action === 'portal' ? '#38BDF8' : theme.accentHex,
                          opacity: 0.88,
                        }}
                      />
                    )}
                  </div>
                )}

                {/* Coordinate Labels */}
                {showRankLabel && (
                  <span
                    className="pointer-events-none absolute top-0.5 left-1 font-mono-tabular text-[9px] font-semibold opacity-70"
                    style={{
                      color: isVoid
                        ? '#64748B'
                        : isLight
                          ? theme.darkSquare
                          : theme.lightSquare,
                    }}
                  >
                    {height - r}
                  </span>
                )}
                {showFileLabel && (
                  <span
                    className="pointer-events-none absolute bottom-0.5 right-1 font-mono-tabular text-[9px] font-semibold opacity-70"
                    style={{
                      color: isVoid
                        ? '#64748B'
                        : isLight
                          ? theme.darkSquare
                          : theme.lightSquare,
                    }}
                  >
                    {String.fromCharCode(97 + c)}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
