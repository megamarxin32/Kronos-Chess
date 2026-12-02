import {
  evaluatePieceJs,
  getVectorsForBlock,
  type SandboxBoardContext,
} from './jsSandbox';
import type {
  AfterCaptureEffectId,
  BlockCondition,
  Color,
  GameState,
  Move,
  MovementBlock,
  PieceDefinition,
  PieceInstance,
  SpecialAbilityBlockId,
  SpecialMoveAction,
  SpecialTileType,
  VariantDefinition,
} from './types';

let instanceSeq = 1;

function getInitialShieldCount(def?: PieceDefinition): number {
  if (!def) return 0;
  let shield = def.abilities.includes('shield_armor') ? 1 : 0;
  for (const b of def.blocks) {
    if (b.enabled !== false && b.kind === 'special_ability' && b.specialAbilityEffect === 'shield_armor') {
      shield = Math.max(shield, Math.max(1, Math.min(3, b.effectDuration ?? 1)));
    }
  }
  return shield;
}

function getSpecialAbilityBlocks(def: PieceDefinition | undefined, id: SpecialAbilityBlockId): MovementBlock[] {
  if (!def) return [];
  return def.blocks.filter(
    (b) => b.enabled !== false && b.kind === 'special_ability' && b.specialAbilityEffect === id
  );
}

function hasSpecialAbility(def: PieceDefinition | undefined, id: SpecialAbilityBlockId): boolean {
  if (!def) return false;
  if (getSpecialAbilityBlocks(def, id).length > 0) return true;
  if (id === 'phase_allies' && def.abilities.includes('phase_allies')) return true;
  if (id === 'shield_armor' && def.abilities.includes('shield_armor')) return true;
  if (id === 'ranged_shot' && def.abilities.includes('ranged_shot')) return true;
  if (id === 'swap_ally' && def.abilities.includes('swap_ally')) return true;
  if (id === 'summon_pawn' && def.abilities.includes('summon_pawn')) return true;
  return false;
}

function getAfterCaptureBlocks(def: PieceDefinition | undefined): MovementBlock[] {
  if (!def) return [];
  return def.blocks.filter((b) => b.enabled !== false && b.kind === 'after_capture' && b.afterCaptureEffect);
}

function computeBoardStats(state: GameState, color: Color) {
  let enemyCount = 0;
  let allyCount = 0;
  let myMat = 0;
  let oppMat = 0;
  let royalRow = -1;
  let royalCol = -1;
  for (let rr = 0; rr < state.variant.height; rr++) {
    for (let cc = 0; cc < state.variant.width; cc++) {
      const p = state.board[rr][cc];
      if (!p) continue;
      const def = state.variant.pieces[p.defId];
      const val = def?.isRoyal ? 0 : def?.baseValue || 100;
      if (p.color === color) {
        allyCount++;
        myMat += val;
        if (def?.isRoyal && royalRow === -1) {
          royalRow = rr;
          royalCol = cc;
        }
      } else {
        enemyCount++;
        oppMat += val;
      }
    }
  }
  return {
    enemyCount,
    allyCount,
    materialDiff: myMat - oppMat,
    royalRow,
    royalCol,
  };
}

export function createInitialGameState(variant: VariantDefinition): GameState {
  const board: (PieceInstance | null)[][] = Array.from({ length: variant.height }, (_, r) =>
    Array.from({ length: variant.width }, (_, c) => {
      const slot = variant.initialBoard[r]?.[c];
      if (!slot) return null;
      const def = variant.pieces[slot.defId];
      if (!def) return null;
      return {
        id: `p_${instanceSeq++}_${r}_${c}`,
        defId: slot.defId,
        color: slot.color,
        hasMoved: false,
        frozenTurns: 0,
        shield: getInitialShieldCount(def),
        captureCount: 0,
        rebirthUsed: false,
        extraTurnUsed: false,
      };
    })
  );

  return {
    variant,
    board,
    turn: 'w',
    moveNumber: 1,
    halfMoveClock: 0,
    checksCount: { w: 0, b: 0 },
    reserves: { w: [], b: [] },
    enPassantTarget: null,
    lastMove: null,
    history: [],
    status: 'playing',
    winner: null,
    winReason: null,
    extraTurnColor: null,
  };
}

export function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    board: state.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
    checksCount: { ...state.checksCount },
    reserves: { w: [...state.reserves.w], b: [...state.reserves.b] },
    enPassantTarget: state.enPassantTarget ? [...state.enPassantTarget] : null,
    history: [...state.history],
  };
}

function ensureMutableSpecialTiles(state: GameState) {
  state.variant = {
    ...state.variant,
    specialTiles: state.variant.specialTiles.map((row) =>
      row.map((cell) => (cell ? { ...cell } : null))
    ),
  };
}

export function coordToAlgebraic(row: number, col: number, height: number): string {
  const file = String.fromCharCode(97 + col);
  const rank = String(height - row);
  return `${file}${rank}`;
}

export function getTileType(variant: VariantDefinition, r: number, c: number): SpecialTileType {
  return variant.specialTiles[r]?.[c]?.type || 'normal';
}

function inBounds(variant: VariantDefinition, r: number, c: number): boolean {
  return r >= 0 && r < variant.height && c >= 0 && c < variant.width;
}

function isVoidTile(variant: VariantDefinition, r: number, c: number): boolean {
  return getTileType(variant, r, c) === 'void';
}

function isSanctuaryTile(variant: VariantDefinition, r: number, c: number): boolean {
  return getTileType(variant, r, c) === 'sanctuary';
}

function findPortalExit(
  variant: VariantDefinition,
  r: number,
  c: number
): [number, number] | undefined {
  const tile = variant.specialTiles[r]?.[c];
  if (!tile || tile.type !== 'portal' || !tile.pairId) return undefined;
  for (let rr = 0; rr < variant.height; rr++) {
    for (let cc = 0; cc < variant.width; cc++) {
      if (rr === r && cc === c) continue;
      const other = variant.specialTiles[rr]?.[cc];
      if (other?.type === 'portal' && other.pairId === tile.pairId) {
        return [rr, cc];
      }
    }
  }
  return undefined;
}

function isInPromotionZone(variant: VariantDefinition, color: Color, r: number, c: number): boolean {
  const zone = variant.promotionZones[color] || [];
  return zone.some(([zr, zc]) => zr === r && zc === c);
}

function checkBlockCondition(
  state: GameState,
  piece: PieceInstance,
  r: number,
  c: number,
  nr: number,
  nc: number,
  cond: BlockCondition,
  materialDiff = 0
): boolean {
  const target = state.board[nr][nc];
  if (cond === 'empty_only') return target === null;
  if (cond === 'capture_only') {
    return target !== null && target.color !== piece.color && !isSanctuaryTile(state.variant, nr, nc);
  }
  if (cond === 'first_move_only') return !piece.hasMoved;
  if (cond === 'on_special_tile') return getTileType(state.variant, r, c) !== 'normal';
  if (cond === 'after_move_3') return state.moveNumber >= 3;
  if (cond === 'low_material') return materialDiff < 0;
  if (cond === 'enemy_adjacent') {
    for (const [ar, ac] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const p = state.board[r + ar]?.[c + ac];
      if (p && p.color !== piece.color) return true;
    }
    return false;
  }
  return true;
}

export function getPseudoLegalMoves(state: GameState, r: number, c: number): Move[] {
  const piece = state.board[r]?.[c];
  if (!piece) return [];
  if (piece.frozenTurns > 0) return [];
  const def = state.variant.pieces[piece.defId];
  if (!def) return [];

  const moves: Move[] = [];
  const seen = new Set<string>();
  const { variant } = state;

  const addMove = (
    toRow: number,
    toCol: number,
    action: SpecialMoveAction,
    extra?: { promotionDefId?: string }
  ) => {
    if (!inBounds(variant, toRow, toCol) || isVoidTile(variant, toRow, toCol)) return;
    if (toRow === r && toCol === c) return;
    const target = state.board[toRow][toCol];
    if ((action === 'capture' || action === 'ranged_shot') && isSanctuaryTile(variant, toRow, toCol)) {
      return;
    }

  if (action === 'ranged_shot' && target) {
    const tDef = variant.pieces[target.defId];
    if (hasSpecialAbility(tDef, 'shadow_cloak') && Math.max(Math.abs(toRow - r), Math.abs(toCol - c)) > 2) {
      return;
    }
  }

    let portalExit: [number, number] | undefined;
    if (action === 'normal' || action === 'capture') {
      const exit = findPortalExit(variant, toRow, toCol);
      if (exit && state.board[exit[0]][exit[1]] === null) {
        portalExit = exit;
      }
    }

    const finalR = portalExit ? portalExit[0] : toRow;
    const finalC = portalExit ? portalExit[1] : toCol;
    const promoNeeded =
      !def.isRoyal &&
      def.id === 'pawn' &&
      isInPromotionZone(variant, piece.color, finalR, finalC) &&
      variant.promotionZones.promotePool.length > 0;

    const promoList = promoNeeded
      ? extra?.promotionDefId
        ? [extra.promotionDefId]
        : variant.promotionZones.promotePool
      : [undefined];

    for (const promoDefId of promoList) {
      const key = `${toRow},${toCol},${action},${promoDefId || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const fromAlg = coordToAlgebraic(r, c, variant.height);
      const toAlg = coordToAlgebraic(toRow, toCol, variant.height);
      const prefix = def.code === 'P' ? '' : def.code;
      const capMark = action === 'capture' || action === 'en_passant' ? 'x' : action === 'ranged_shot' ? '⚡' : '';
      const promoMark = promoDefId ? `=${variant.pieces[promoDefId]?.code || 'Q'}` : '';
      const notation =
        action === 'castle'
          ? toCol > c
            ? 'O-O'
            : 'O-O-O'
          : action === 'swap'
            ? `${prefix}${fromAlg}⇄${toAlg}`
            : `${prefix}${capMark ? (prefix ? capMark : `${fromAlg[0]}x`) : ''}${toAlg}${promoMark}`;

      moves.push({
        from: [r, c],
        to: [toRow, toCol],
        action: portalExit ? 'portal' : action,
        portalExit,
        promotionDefId: promoDefId,
        notation,
        capturedDefId: target?.defId,
      });
    }
  };

  const boardStats = computeBoardStats(state, piece.color);
  const onBackRank = isInPromotionZone(variant, piece.color, r, c);
  const onEdge = r === 0 || c === 0 || r === variant.height - 1 || c === variant.width - 1;
  const onCenter =
    Math.abs(r - (variant.height - 1) / 2) <= variant.height / 4 &&
    Math.abs(c - (variant.width - 1) / 2) <= variant.width / 4;

  if (def.useCustomJs && def.jsCode.trim().length > 0) {
    const ctx: SandboxBoardContext = {
      row: r,
      col: c,
      width: variant.width,
      height: variant.height,
      color: piece.color,
      hasMoved: piece.hasMoved,
      turnNumber: state.moveNumber,
      enemyCount: boardStats.enemyCount,
      allyCount: boardStats.allyCount,
      capturedCount: piece.captureCount || 0,
      materialDiff: boardStats.materialDiff,
      onBackRank,
      onCenter,
      onEdge,
      tileType: getTileType(variant, r, c),
      royalRow: boardStats.royalRow,
      royalCol: boardStats.royalCol,
      distance: (r1, c1, r2, c2) => Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)),
      hasShield: (rr, cc) => Boolean(inBounds(variant, rr, cc) && (state.board[rr][cc]?.shield || 0) > 0),
      isFrozen: (rr, cc) => Boolean(inBounds(variant, rr, cc) && (state.board[rr][cc]?.frozenTurns || 0) > 0),
      pieceValue: (rr, cc) => {
        if (!inBounds(variant, rr, cc)) return 0;
        const p = state.board[rr][cc];
        return p ? variant.pieces[p.defId]?.baseValue || 0 : 0;
      },
      inBounds: (rr, cc) => inBounds(variant, rr, cc),
      isEmpty: (rr, cc) => inBounds(variant, rr, cc) && !isVoidTile(variant, rr, cc) && state.board[rr][cc] === null,
      isEnemy: (rr, cc) =>
        inBounds(variant, rr, cc) && state.board[rr][cc] !== null && state.board[rr][cc]!.color !== piece.color,
      isAlly: (rr, cc) =>
        inBounds(variant, rr, cc) && state.board[rr][cc] !== null && state.board[rr][cc]!.color === piece.color,
      isVoid: (rr, cc) => !inBounds(variant, rr, cc) || isVoidTile(variant, rr, cc),
      isSanctuary: (rr, cc) => inBounds(variant, rr, cc) && isSanctuaryTile(variant, rr, cc),
      tileAt: (rr, cc) => (inBounds(variant, rr, cc) ? getTileType(variant, rr, cc) : 'void'),
      pieceAt: (rr, cc) => {
        if (!inBounds(variant, rr, cc)) return null;
        const p = state.board[rr][cc];
        if (!p) return null;
        return { defId: p.defId, color: p.color, isRoyal: Boolean(variant.pieces[p.defId]?.isRoyal) };
      },
      addMoveTo: (rr, cc, action = 'normal') => addMove(rr, cc, action),
    };
    const res = evaluatePieceJs(def.jsCode, ctx);
    for (const cm of res.moves) {
      addMove(cm.toRow, cm.toCol, cm.action);
    }
  } else {
    const canPhaseAllies = hasSpecialAbility(def, 'phase_allies');
    const canPhaseWalls = hasSpecialAbility(def, 'phase_walls');
    const dirSign = piece.color === 'w' ? -1 : 1;

    for (const block of def.blocks) {
      if (block.enabled === false) continue;
      if (block.kind === 'after_capture') continue;
      if (block.condition === 'first_move_only' && piece.hasMoved) continue;
      if (block.condition === 'on_special_tile' && getTileType(variant, r, c) === 'normal') continue;
      if (block.condition === 'after_move_3' && state.moveNumber < 3) continue;
      if (block.condition === 'low_material' && boardStats.materialDiff >= 0) continue;
      if (block.condition === 'enemy_adjacent') {
        let adj = false;
        for (const [ar, ac] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
          const p = state.board[r + ar]?.[c + ac];
          if (p && p.color !== piece.color) {
            adj = true;
            break;
          }
        }
        if (!adj) continue;
      }

      if (block.kind === 'special_ability') {
        const eff = block.specialAbilityEffect;
        if (eff === 'ranged_shot') {
          const vecs = getVectorsForBlock(
            { ...block, directions: block.directions || 'orthogonal' },
            piece.color
          );
          const limit = block.maxRange <= 0 ? 3 : block.maxRange;
          for (const [dr, dc] of vecs) {
            for (let step = 1; step <= limit; step++) {
              const nr = r + dr * step;
              const nc = c + dc * step;
              if (!inBounds(variant, nr, nc) || (!canPhaseWalls && isVoidTile(variant, nr, nc))) break;
              const target = state.board[nr][nc];
              if (target !== null) {
                if (target.color !== piece.color) addMove(nr, nc, 'ranged_shot');
                break;
              }
            }
          }
        } else if (eff === 'swap_ally') {
          const limit = block.maxRange <= 0 ? 2 : block.maxRange;
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
            for (let step = 1; step <= limit; step++) {
              const nr = r + dr * step;
              const nc = c + dc * step;
              if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
              const target = state.board[nr][nc];
              if (target !== null && target.color === piece.color) {
                addMove(nr, nc, 'swap');
              }
            }
          }
        } else if (eff === 'terrain_adapt' && getTileType(variant, r, c) !== 'normal') {
          for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) continue;
            const target = state.board[nr][nc];
            if (target === null) addMove(nr, nc, 'normal');
            else if (target.color !== piece.color) addMove(nr, nc, 'capture');
          }
        } else if (eff === 'sanctuary_warp') {
          for (let sr = 0; sr < variant.height; sr++) {
            for (let sc = 0; sc < variant.width; sc++) {
              if (sr === r && sc === c) continue;
              const tType = getTileType(variant, sr, sc);
              if ((tType === 'sanctuary' || tType === 'heal') && state.board[sr][sc] === null) {
                addMove(sr, sc, 'normal');
              }
            }
          }
        } else if (eff === 'trample_enemies') {
          const limit = block.maxRange <= 0 ? 4 : block.maxRange;
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            let jumpedEnemy = false;
            for (let step = 1; step <= limit; step++) {
              const nr = r + dr * step;
              const nc = c + dc * step;
              if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
              const target = state.board[nr][nc];
              if (target === null) {
                addMove(nr, nc, 'normal');
              } else if (target.color === piece.color) {
                break;
              } else {
                addMove(nr, nc, 'capture');
                if (!jumpedEnemy) jumpedEnemy = true;
                else break;
              }
            }
          }
        } else if (eff === 'twin_boost') {
          let hasTwin = false;
          for (const [ar, ac] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
            const adj = state.board[r + ar]?.[c + ac];
            if (adj && adj.color === piece.color && adj.defId === piece.defId) {
              hasTwin = true;
              break;
            }
          }
          if (hasTwin) {
            for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
              const nr = r + dr;
              const nc = c + dc;
              if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) continue;
              const target = state.board[nr][nc];
              if (target === null) addMove(nr, nc, 'normal');
              else if (target.color !== piece.color) addMove(nr, nc, 'capture');
            }
          }
        }
        continue;
      }

      if (block.kind === 'pawn_march') {
        const f = dirSign;
        if (inBounds(variant, r + f, c) && !isVoidTile(variant, r + f, c) && state.board[r + f][c] === null) {
          addMove(r + f, c, 'normal');
          if (
            !piece.hasMoved &&
            inBounds(variant, r + f * 2, c) &&
            !isVoidTile(variant, r + f * 2, c) &&
            state.board[r + f * 2][c] === null
          ) {
            addMove(r + f * 2, c, 'normal');
          }
        }
        for (const dc of [-1, 1]) {
          const nr = r + f;
          const nc = c + dc;
          if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) continue;
          const t = state.board[nr][nc];
          if (t && t.color !== piece.color) {
            addMove(nr, nc, 'capture');
          } else if (
            variant.rules.allowEnPassant &&
            state.enPassantTarget &&
            state.enPassantTarget[0] === nr &&
            state.enPassantTarget[1] === nc
          ) {
            addMove(nr, nc, 'en_passant');
          }
        }
        continue;
      }

      if (block.kind === 'berolina') {
        const f = dirSign;
        for (const dc of [-1, 1]) {
          const nr = r + f;
          const nc = c + dc;
          if (inBounds(variant, nr, nc) && !isVoidTile(variant, nr, nc) && state.board[nr][nc] === null) {
            addMove(nr, nc, 'normal');
            const nr2 = r + f * 2;
            const nc2 = c + dc * 2;
            if (!piece.hasMoved && inBounds(variant, nr2, nc2) && !isVoidTile(variant, nr2, nc2) && state.board[nr2][nc2] === null) {
              addMove(nr2, nc2, 'normal');
            }
          }
        }
        if (inBounds(variant, r + f, c) && state.board[r + f][c]?.color && state.board[r + f][c]!.color !== piece.color) {
          addMove(r + f, c, 'capture');
        }
        continue;
      }

      if (block.kind === 'edge_slide') {
        if (onEdge) {
          const limit = block.maxRange <= 0 ? Math.max(variant.width, variant.height) : block.maxRange;
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            for (let step = 1; step <= limit; step++) {
              const nr = r + dr * step;
              const nc = c + dc * step;
              if (!inBounds(variant, nr, nc) || (!canPhaseWalls && isVoidTile(variant, nr, nc))) break;
              if (isVoidTile(variant, nr, nc)) continue;
              const target = state.board[nr][nc];
              if (target === null) {
                if (block.condition !== 'capture_only') addMove(nr, nc, 'normal');
              } else if (target.color === piece.color) {
                if (!canPhaseAllies && !block.canJumpAllies) break;
              } else {
                if (block.condition !== 'empty_only') addMove(nr, nc, 'capture');
                break;
              }
            }
          }
        }
        continue;
      }

      if (block.kind === 'royal_escort') {
        if (boardStats.royalRow >= 0) {
          const dist = Math.max(Math.abs(r - boardStats.royalRow), Math.abs(c - boardStats.royalCol));
          const escortRad = block.maxRange <= 0 ? 2 : block.maxRange;
          if (dist <= escortRad) {
            for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
              const nr = r + dr;
              const nc = c + dc;
              if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) continue;
              if (!checkBlockCondition(state, piece, r, c, nr, nc, block.condition, boardStats.materialDiff)) continue;
              const target = state.board[nr][nc];
              if (target === null) addMove(nr, nc, 'normal');
              else if (target.color !== piece.color) addMove(nr, nc, 'capture');
            }
          }
        }
        continue;
      }

      if (block.kind === 'conditional_leap') {
        if (onCenter || boardStats.materialDiff < 0) {
          const vecs = getVectorsForBlock(
            { ...block, directions: block.directions === 'orthogonal' ? 'knight_l' : block.directions },
            piece.color
          );
          for (const [dr, dc] of vecs) {
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) continue;
            if (!checkBlockCondition(state, piece, r, c, nr, nc, block.condition, boardStats.materialDiff)) continue;
            const target = state.board[nr][nc];
            if (target === null) addMove(nr, nc, 'normal');
            else if (target.color !== piece.color) addMove(nr, nc, 'capture');
          }
        }
        continue;
      }

      if (block.kind === 'crooked_slide') {
        const limit = block.maxRange <= 0 ? 4 : block.maxRange;
        for (const side of [-1, 1]) {
          let cr = r;
          let cc = c;
          for (let step = 1; step <= limit; step++) {
            cr += dirSign;
            cc += step % 2 === 1 ? side : -side;
            if (!inBounds(variant, cr, cc) || isVoidTile(variant, cr, cc)) break;
            const target = state.board[cr][cc];
            if (target === null) {
              if (block.condition !== 'capture_only') addMove(cr, cc, 'normal');
            } else if (target.color === piece.color) {
              if (!canPhaseAllies && !block.canJumpAllies) break;
            } else {
              if (block.condition !== 'empty_only') addMove(cr, cc, 'capture');
              break;
            }
          }
        }
        continue;
      }

      const vectors = getVectorsForBlock(block, piece.color);

      if (block.kind === 'step' || block.kind === 'leap') {
        for (const [dr, dc] of vectors) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) continue;
          if (!checkBlockCondition(state, piece, r, c, nr, nc, block.condition, boardStats.materialDiff)) continue;
          const target = state.board[nr][nc];
          if (target === null) addMove(nr, nc, 'normal');
          else if (target.color !== piece.color) addMove(nr, nc, 'capture');
        }
      } else if (block.kind === 'slide' || block.kind === 'nightrider') {
        const limit = block.maxRange <= 0 ? Math.max(variant.width, variant.height) : block.maxRange;
        for (const [dr, dc] of vectors) {
          if (dr === 0 && dc === 0) continue;
          for (let step = 1; step <= limit; step++) {
            const nr = r + dr * step;
            const nc = c + dc * step;
            if (!inBounds(variant, nr, nc)) break;
            if (isVoidTile(variant, nr, nc)) {
              if (canPhaseWalls && block.kind === 'slide') continue;
              break;
            }
            const target = state.board[nr][nc];
            if (target === null) {
              if (block.condition !== 'capture_only') addMove(nr, nc, 'normal');
            } else if (target.color === piece.color) {
              if (!canPhaseAllies && !block.canJumpAllies) break;
            } else {
              if (block.condition !== 'empty_only') addMove(nr, nc, 'capture');
              break;
            }
          }
        }
      } else if (block.kind === 'trample') {
        const limit = block.maxRange <= 0 ? Math.max(variant.width, variant.height) : block.maxRange;
        for (const [dr, dc] of vectors) {
          if (dr === 0 && dc === 0) continue;
          let jumpedEnemy = false;
          for (let step = 1; step <= limit; step++) {
            const nr = r + dr * step;
            const nc = c + dc * step;
            if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
            const target = state.board[nr][nc];
            if (target === null) {
              if (block.condition !== 'capture_only') addMove(nr, nc, 'normal');
            } else if (target.color === piece.color) {
              if (!canPhaseAllies && !block.canJumpAllies) break;
            } else {
              if (block.condition !== 'empty_only') addMove(nr, nc, 'capture');
              if (!jumpedEnemy) jumpedEnemy = true;
              else break;
            }
          }
        }
      } else if (block.kind === 'cannon_hop') {
        const limit = block.maxRange <= 0 ? Math.max(variant.width, variant.height) : block.maxRange;
        for (const [dr, dc] of vectors) {
          let jumped = false;
          for (let step = 1; step <= limit; step++) {
            const nr = r + dr * step;
            const nc = c + dc * step;
            if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
            const target = state.board[nr][nc];
            if (!jumped) {
              if (target === null) addMove(nr, nc, 'normal');
              else jumped = true;
            } else if (target !== null) {
              if (target.color !== piece.color) addMove(nr, nc, 'capture');
              break;
            }
          }
        }
      } else if (block.kind === 'grasshopper' || block.kind === 'diagonal_hop') {
        const useVecs = block.kind === 'diagonal_hop' && block.directions === 'orthogonal'
          ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] as [number, number][]
          : vectors;
        const limit = block.maxRange <= 0 ? Math.max(variant.width, variant.height) : block.maxRange;
        for (const [dr, dc] of useVecs) {
          for (let step = 1; step < limit; step++) {
            const nr = r + dr * step;
            const nc = c + dc * step;
            if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
            if (state.board[nr][nc] !== null) {
              const lr = nr + dr;
              const lc = nc + dc;
              if (inBounds(variant, lr, lc) && !isVoidTile(variant, lr, lc)) {
                const landTarget = state.board[lr][lc];
                if (landTarget === null) addMove(lr, lc, 'normal');
                else if (landTarget.color !== piece.color) addMove(lr, lc, 'capture');
              }
              break;
            }
          }
        }
      } else if (block.kind === 'ranged_strike') {
        const limit = block.maxRange <= 0 ? 3 : block.maxRange;
        for (const [dr, dc] of vectors) {
          for (let step = 1; step <= limit; step++) {
            const nr = r + dr * step;
            const nc = c + dc * step;
            if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
            const target = state.board[nr][nc];
            if (target !== null) {
              if (target.color !== piece.color) addMove(nr, nc, 'ranged_shot');
              break;
            }
          }
        }
      } else if (block.kind === 'swap_ally') {
        const limit = block.maxRange <= 0 ? 2 : block.maxRange;
        for (const [dr, dc] of vectors) {
          for (let step = 1; step <= limit; step++) {
            const nr = r + dr * step;
            const nc = c + dc * step;
            if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
            const target = state.board[nr][nc];
            if (target !== null && target.color === piece.color) {
              addMove(nr, nc, 'swap');
            }
          }
        }
      }
    }

    // Extra legacy ability grants if not already in blocks
    if (
      def.abilities.includes('ranged_shot') &&
      !def.blocks.some((b) => b.enabled !== false && (b.kind === 'ranged_strike' || (b.kind === 'special_ability' && b.specialAbilityEffect === 'ranged_shot')))
    ) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        for (let step = 1; step <= 3; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
          const t = state.board[nr][nc];
          if (t !== null) {
            if (t.color !== piece.color) addMove(nr, nc, 'ranged_shot');
            break;
          }
        }
      }
    }
    if (
      def.abilities.includes('swap_ally') &&
      !def.blocks.some((b) => b.enabled !== false && (b.kind === 'swap_ally' || (b.kind === 'special_ability' && b.specialAbilityEffect === 'swap_ally')))
    ) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        for (let step = 1; step <= 2; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) break;
          const t = state.board[nr][nc];
          if (t !== null && t.color === piece.color) {
            addMove(nr, nc, 'swap');
          }
        }
      }
    }
  }

  // Special tile bonus: Boost tile grants orthogonal 1-2 extra leap or knight leap
  if (getTileType(variant, r, c) === 'boost') {
    for (const [dr, dc] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(variant, nr, nc) || isVoidTile(variant, nr, nc)) continue;
      const target = state.board[nr][nc];
      if (target === null) addMove(nr, nc, 'normal');
      else if (target.color !== piece.color) addMove(nr, nc, 'capture');
    }
  }

  // Castling support for royal pieces on back rank
  if (variant.rules.allowCastling && def.isRoyal && !piece.hasMoved) {
    // Kingside (right) and Queenside (left)
    for (const dir of [1, -1]) {
      let rookCol = -1;
      for (let cc = c + dir; cc >= 0 && cc < variant.width; cc += dir) {
        if (isVoidTile(variant, r, cc)) break;
        const p = state.board[r][cc];
        if (p) {
          if (p.color === piece.color && !p.hasMoved && p.defId === 'rook') {
            rookCol = cc;
          }
          break;
        }
      }
      if (rookCol !== -1 && Math.abs(rookCol - c) >= 3) {
        const targetCol = c + dir * 2;
        if (state.board[r][targetCol] === null && !isVoidTile(variant, r, targetCol)) {
          addMove(r, targetCol, 'castle');
        }
      }
    }
  }

  return moves;
}

export function isSquareAttackedBy(
  state: GameState,
  targetR: number,
  targetC: number,
  attackerColor: Color
): boolean {
  if (isSanctuaryTile(state.variant, targetR, targetC)) return false;
  for (let r = 0; r < state.variant.height; r++) {
    for (let c = 0; c < state.variant.width; c++) {
      const p = state.board[r][c];
      if (!p || p.color !== attackerColor || p.frozenTurns > 0) continue;
      const moves = getPseudoLegalMoves(state, r, c);
      if (
        moves.some(
          (m) =>
            m.to[0] === targetR &&
            m.to[1] === targetC &&
            m.action !== 'castle' &&
            m.action !== 'swap'
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

export function findRoyalSquare(state: GameState, color: Color): [number, number] | null {
  for (let r = 0; r < state.variant.height; r++) {
    for (let c = 0; c < state.variant.width; c++) {
      const p = state.board[r][c];
      if (p && p.color === color && state.variant.pieces[p.defId]?.isRoyal) {
        return [r, c];
      }
    }
  }
  return null;
}

export function isKingInCheck(state: GameState, color: Color): boolean {
  const royal = findRoyalSquare(state, color);
  if (!royal) return false;
  const opp: Color = color === 'w' ? 'b' : 'w';
  return isSquareAttackedBy(state, royal[0], royal[1], opp);
}

export function applyMoveUnchecked(state: GameState, move: Move): GameState {
  const next = cloneGameState(state);
  const { variant } = next;
  const opp: Color = state.turn === 'w' ? 'b' : 'w';

  const handlePhoenixRebirth = (captured: PieceInstance, capDef?: PieceDefinition) => {
    if (!capDef || capDef.isRoyal || captured.rebirthUsed || !hasSpecialAbility(capDef, 'phoenix_rebirth')) return;
    const zone = variant.startZones[captured.color] || [];
    for (const [zr, zc] of zone) {
      if (inBounds(variant, zr, zc) && !isVoidTile(variant, zr, zc) && next.board[zr][zc] === null) {
        next.board[zr][zc] = {
          ...captured,
          rebirthUsed: true,
          frozenTurns: 0,
          shield: getInitialShieldCount(capDef),
        };
        return;
      }
    }
    next.reserves[captured.color].push(captured.defId);
  };

  const applyAfterCaptureEffects = (
    attacker: PieceInstance,
    attackerDef: PieceDefinition | undefined,
    landR: number,
    landC: number,
    fr: number,
    fc: number,
    capturedDefId: string | null,
    capturedColor: Color | null
  ) => {
    if (!attackerDef || !capturedDefId) return;
    const blocks = getAfterCaptureBlocks(attackerDef);
    if (blocks.length === 0) return;

    let curR = landR;
    let curC = landC;

    for (const blk of blocks) {
      const eff = blk.afterCaptureEffect as AfterCaptureEffectId;
      const rad = Math.max(1, Math.min(3, blk.effectRadius ?? 1));
      const dur = Math.max(1, Math.min(4, blk.effectDuration ?? 2));
      const targetFilter = blk.effectTarget || 'non_royal';

      switch (eff) {
        case 'explode_area': {
          for (let dr = -rad; dr <= rad; dr++) {
            for (let dc = -rad; dc <= rad; dc++) {
              const ar = curR + dr;
              const ac = curC + dc;
              if (!inBounds(variant, ar, ac)) continue;
              const v = next.board[ar][ac];
              if (!v) continue;
              const vDef = variant.pieces[v.defId];
              if (targetFilter === 'enemies' && v.color === state.turn) continue;
              if (targetFilter === 'allies' && v.color !== state.turn) continue;
              if ((dr !== 0 || dc !== 0) && targetFilter !== 'all' && vDef?.isRoyal) continue;
              if (v.shield > 0) v.shield -= 1;
              else next.board[ar][ac] = null;
            }
          }
          break;
        }
        case 'convert_captured': {
          const maxCp = blk.valueLimit ?? 400;
          if (
            capturedColor === opp &&
            !variant.pieces[capturedDefId]?.isRoyal &&
            (variant.pieces[capturedDefId]?.baseValue || 0) <= maxCp
          ) {
            const spot: [number, number] | null =
              next.board[fr]?.[fc] === null
                ? [fr, fc]
                : (() => {
                    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                      const ar = curR + dr;
                      const ac = curC + dc;
                      if (inBounds(variant, ar, ac) && !isVoidTile(variant, ar, ac) && next.board[ar][ac] === null) {
                        return [ar, ac];
                      }
                    }
                    return null;
                  })();
            if (spot) {
              next.board[spot[0]][spot[1]] = {
                id: `p_${instanceSeq++}_conv`,
                defId: capturedDefId,
                color: state.turn,
                hasMoved: true,
                frozenTurns: 0,
                shield: 0,
              };
            }
          }
          break;
        }
        case 'gain_shield': {
          const pieceOnBoard = next.board[curR]?.[curC];
          if (pieceOnBoard) {
            pieceOnBoard.shield = Math.min(4, pieceOnBoard.shield + dur);
          }
          break;
        }
        case 'extra_turn': {
          const pieceOnBoard = next.board[curR]?.[curC];
          if (pieceOnBoard && !pieceOnBoard.extraTurnUsed) {
            pieceOnBoard.extraTurnUsed = true;
            next.extraTurnColor = state.turn;
          }
          break;
        }
        case 'freeze_neighbors': {
          for (let dr = -rad; dr <= rad; dr++) {
            for (let dc = -rad; dc <= rad; dc++) {
              if (dr === 0 && dc === 0) continue;
              const ar = curR + dr;
              const ac = curC + dc;
              if (!inBounds(variant, ar, ac)) continue;
              const adj = next.board[ar][ac];
              if (adj && adj.color === opp) {
                adj.frozenTurns = Math.max(adj.frozenTurns, dur);
              }
            }
          }
          break;
        }
        case 'seismic_push': {
          for (let dr = -rad; dr <= rad; dr++) {
            for (let dc = -rad; dc <= rad; dc++) {
              if (dr === 0 && dc === 0) continue;
              const ar = curR + dr;
              const ac = curC + dc;
              if (!inBounds(variant, ar, ac)) continue;
              const adj = next.board[ar][ac];
              if (adj && adj.color === opp && !variant.pieces[adj.defId]?.isRoyal && !hasSpecialAbility(variant.pieces[adj.defId], 'anchor_immune')) {
                const pr = ar + Math.sign(dr);
                const pc = ac + Math.sign(dc);
                if (inBounds(variant, pr, pc) && !isVoidTile(variant, pr, pc) && next.board[pr][pc] === null) {
                  next.board[pr][pc] = adj;
                  next.board[ar][ac] = null;
                }
              }
            }
          }
          break;
        }
        case 'morph_captured': {
          const pieceOnBoard = next.board[curR]?.[curC];
          const targetForm = blk.effectSpawnDefId && blk.effectSpawnDefId !== 'captured'
            ? blk.effectSpawnDefId
            : capturedDefId;
          if (pieceOnBoard && targetForm && variant.pieces[targetForm] && !variant.pieces[targetForm].isRoyal && !attackerDef.isRoyal) {
            pieceOnBoard.defId = targetForm;
          }
          break;
        }
        case 'heal_allies': {
          for (let dr = -rad; dr <= rad; dr++) {
            for (let dc = -rad; dc <= rad; dc++) {
              const ar = curR + dr;
              const ac = curC + dc;
              if (!inBounds(variant, ar, ac)) continue;
              const adj = next.board[ar][ac];
              if (adj && adj.color === state.turn) {
                adj.shield = Math.min(3, adj.shield + 1);
                adj.frozenTurns = 0;
              }
            }
          }
          break;
        }
        case 'lay_trap': {
          ensureMutableSpecialTiles(next);
          const tileToPlace: SpecialTileType = blk.effectTileType || 'trap';
          if (inBounds(next.variant, fr, fc)) {
            next.variant.specialTiles[fr][fc] = { type: tileToPlace };
          }
          break;
        }
        case 'summon_ally': {
          const spawnId = blk.effectSpawnDefId && variant.pieces[blk.effectSpawnDefId] ? blk.effectSpawnDefId : 'pawn';
          if (variant.pieces[spawnId] && next.board[fr]?.[fc] === null && !isVoidTile(variant, fr, fc)) {
            next.board[fr][fc] = {
              id: `p_${instanceSeq++}_ac_sum`,
              defId: spawnId,
              color: state.turn,
              hasMoved: true,
              frozenTurns: 0,
              shield: getInitialShieldCount(variant.pieces[spawnId]),
            };
          }
          break;
        }
        case 'retreat_origin': {
          const pieceOnBoard = next.board[curR]?.[curC];
          if (pieceOnBoard && (curR !== fr || curC !== fc) && next.board[fr]?.[fc] === null && !isVoidTile(variant, fr, fc)) {
            next.board[fr][fc] = pieceOnBoard;
            next.board[curR][curC] = null;
            curR = fr;
            curC = fc;
          }
          break;
        }
        case 'scorch_void': {
          ensureMutableSpecialTiles(next);
          if (inBounds(next.variant, fr, fc) && !next.board[fr][fc]) {
            next.variant.specialTiles[fr][fc] = { type: 'void' };
          }
          break;
        }
        case 'ricochet_leap': {
          const pieceOnBoard = next.board[curR]?.[curC];
          if (pieceOnBoard) {
            outer: for (let dr = -rad; dr <= rad; dr++) {
              for (let dc = -rad; dc <= rad; dc++) {
                if (dr === 0 && dc === 0) continue;
                const ar = curR + dr;
                const ac = curC + dc;
                if (
                  inBounds(variant, ar, ac) &&
                  !isVoidTile(variant, ar, ac) &&
                  next.board[ar][ac] === null &&
                  getTileType(variant, ar, ac) !== 'trap'
                ) {
                  next.board[ar][ac] = pieceOnBoard;
                  next.board[curR][curC] = null;
                  curR = ar;
                  curC = ac;
                  break outer;
                }
              }
            }
          }
          break;
        }
        case 'stockpile_reserve': {
          const reserveId = blk.effectSpawnDefId && variant.pieces[blk.effectSpawnDefId]
            ? blk.effectSpawnDefId
            : capturedDefId;
          if (reserveId && !variant.pieces[reserveId]?.isRoyal) {
            next.reserves[state.turn].push(reserveId);
          }
          break;
        }
        case 'strip_shields': {
          for (let dr = -rad; dr <= rad; dr++) {
            for (let dc = -rad; dc <= rad; dc++) {
              const ar = curR + dr;
              const ac = curC + dc;
              if (!inBounds(variant, ar, ac)) continue;
              const adj = next.board[ar][ac];
              if (adj && adj.color === opp && adj.shield > 0) {
                adj.shield = Math.max(0, adj.shield - dur);
              }
            }
          }
          break;
        }
        case 'sanctify_square': {
          ensureMutableSpecialTiles(next);
          const tileChoice: SpecialTileType = blk.effectTileType || 'sanctuary';
          if (inBounds(next.variant, curR, curC)) {
            next.variant.specialTiles[curR][curC] = { type: tileChoice };
          }
          break;
        }
      }
    }
  };

  // Decrement freeze counters for active player's pieces at end of turn later
  if (move.action === 'drop' && move.dropDefId) {
    const idx = next.reserves[state.turn].indexOf(move.dropDefId);
    if (idx >= 0) next.reserves[state.turn].splice(idx, 1);
    const def = variant.pieces[move.dropDefId];
    next.board[move.to[0]][move.to[1]] = {
      id: `p_${instanceSeq++}_drop`,
      defId: move.dropDefId,
      color: state.turn,
      hasMoved: true,
      frozenTurns: 0,
      shield: getInitialShieldCount(def),
    };
    next.enPassantTarget = null;
  } else {
    const [fr, fc] = move.from;
    const [tr, tc] = move.to;
    const moving = next.board[fr][fc];
    if (!moving) return next;
    const movingDef = variant.pieces[moving.defId];

    if (move.action === 'swap') {
      const ally = next.board[tr][tc];
      next.board[tr][tc] = { ...moving, hasMoved: true };
      next.board[fr][fc] = ally ? { ...ally, hasMoved: true } : null;
      next.enPassantTarget = null;
    } else if (move.action === 'ranged_shot') {
      const target = next.board[tr][tc];
      let killedDefId: string | null = null;
      let killedColor: Color | null = null;
      if (target) {
        const targetDef = variant.pieces[target.defId];
        if (target.shield > 0) {
          target.shield -= 1;
        } else {
          killedDefId = target.defId;
          killedColor = target.color;
          if (variant.rules.allowDrops && !targetDef?.isRoyal) {
            next.reserves[state.turn].push(target.defId);
          }
          next.board[tr][tc] = null;
          handlePhoenixRebirth(target, targetDef);
        }
        if (hasSpecialAbility(targetDef, 'thorns_retaliate')) {
          const thornsBlk = getSpecialAbilityBlocks(targetDef, 'thorns_retaliate')[0];
          moving.frozenTurns = Math.max(moving.frozenTurns, thornsBlk?.effectDuration || 2);
        }
      }
      moving.hasMoved = true;
      if (killedDefId) {
        moving.captureCount = (moving.captureCount || 0) + 1;
        applyAfterCaptureEffects(moving, movingDef, fr, fc, fr, fc, killedDefId, killedColor);
      }
      next.enPassantTarget = null;
    } else if (move.action === 'castle') {
      const dir = tc > fc ? 1 : -1;
      let rookCol = -1;
      for (let cc = fc + dir; cc >= 0 && cc < variant.width; cc += dir) {
        if (next.board[fr][cc]?.defId === 'rook') {
          rookCol = cc;
          break;
        }
      }
      next.board[fr][fc] = null;
      next.board[tr][tc] = { ...moving, hasMoved: true };
      if (rookCol !== -1) {
        const rook = next.board[fr][rookCol];
        next.board[fr][rookCol] = null;
        next.board[tr][tc - dir] = rook ? { ...rook, hasMoved: true } : null;
      }
      next.enPassantTarget = null;
    } else {
      let target = next.board[tr][tc];
      let capturedInstance: PieceInstance | null = target;
      let capturedColor: Color | null = target ? target.color : null;
      let capturedDefId: string | null = target ? target.defId : null;

      // En passant capture
      if (move.action === 'en_passant' && next.enPassantTarget) {
        const epDir = state.turn === 'w' ? 1 : -1;
        const capR = tr + epDir;
        const epPiece = next.board[capR]?.[tc];
        if (epPiece) {
          capturedInstance = epPiece;
          capturedColor = epPiece.color;
          capturedDefId = epPiece.defId;
          next.board[capR][tc] = null;
        }
      }

      // Shield absorption
      if (target && target.shield > 0) {
        target.shield -= 1;
        const tDef = variant.pieces[target.defId];
        if (hasSpecialAbility(tDef, 'thorns_retaliate')) {
          const thornsBlk = getSpecialAbilityBlocks(tDef, 'thorns_retaliate')[0];
          moving.frozenTurns = Math.max(moving.frozenTurns, thornsBlk?.effectDuration || 2);
        }
        moving.hasMoved = true;
        next.enPassantTarget = null;
      } else {
        if (capturedDefId && variant.rules.allowDrops && !variant.pieces[capturedDefId]?.isRoyal) {
          next.reserves[state.turn].push(capturedDefId);
        }

        next.board[fr][fc] = null;
        const destR = move.portalExit ? move.portalExit[0] : tr;
        const destC = move.portalExit ? move.portalExit[1] : tc;

        let finalDefId = moving.defId;
        if (move.promotionDefId && variant.pieces[move.promotionDefId]) {
          finalDefId = move.promotionDefId;
        }
        const finalDef = variant.pieces[finalDefId];

        const placed: PieceInstance = {
          ...moving,
          defId: finalDefId,
          hasMoved: true,
          captureCount: (moving.captureCount || 0) + (capturedDefId ? 1 : 0),
          shield: finalDefId !== moving.defId ? getInitialShieldCount(finalDef) : moving.shield,
        };

        // Ice sliding momentum (skipped if anchor_immune)
        let landR = destR;
        let landC = destC;
        if (getTileType(variant, destR, destC) === 'ice' && !capturedDefId && !hasSpecialAbility(finalDef, 'anchor_immune')) {
          const sdr = Math.sign(tr - fr);
          const sdc = Math.sign(tc - fc);
          if (Math.abs(tr - fr) <= 1 || Math.abs(tc - fc) <= 1 || Math.abs(tr - fr) === Math.abs(tc - fc)) {
            const sr = destR + sdr;
            const sc = destC + sdc;
            if (inBounds(variant, sr, sc) && !isVoidTile(variant, sr, sc) && next.board[sr][sc] === null) {
              landR = sr;
              landC = sc;
            }
          }
        }

        // Trap hazard (skipped if anchor_immune or royal)
        if (getTileType(variant, landR, landC) === 'trap' && !finalDef?.isRoyal && !hasSpecialAbility(finalDef, 'anchor_immune')) {
          if (placed.shield > 0) {
            placed.shield -= 1;
            next.board[landR][landC] = placed;
          } else {
            next.board[landR][landC] = null;
          }
        } else {
          if (getTileType(variant, landR, landC) === 'heal' && placed.shield === 0) {
            placed.shield = 1;
          }
          next.board[landR][landC] = placed;
        }

        if (capturedInstance && capturedDefId) {
          const capDef = variant.pieces[capturedDefId];
          if (hasSpecialAbility(capDef, 'thorns_retaliate') && next.board[landR][landC]) {
            const thornsBlk = getSpecialAbilityBlocks(capDef, 'thorns_retaliate')[0];
            next.board[landR][landC]!.frozenTurns = Math.max(
              next.board[landR][landC]!.frozenTurns,
              thornsBlk?.effectDuration || 2
            );
          }
          handlePhoenixRebirth(capturedInstance, capDef);
        }

        // Legacy Abilities & Special Ability Block resolution
        if (movingDef) {
          if (capturedDefId && movingDef.abilities.includes('atomic_explode')) {
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                const ar = landR + dr;
                const ac = landC + dc;
                if (!inBounds(variant, ar, ac)) continue;
                const victim = next.board[ar][ac];
                if (victim && ((dr === 0 && dc === 0) || !variant.pieces[victim.defId]?.isRoyal)) {
                  if (victim.shield > 0) victim.shield -= 1;
                  else next.board[ar][ac] = null;
                }
              }
            }
          }

          if (
            capturedDefId &&
            capturedColor === opp &&
            movingDef.abilities.includes('convert_enemy') &&
            (variant.pieces[capturedDefId]?.baseValue || 0) <= 350 &&
            next.board[fr][fc] === null
          ) {
            next.board[fr][fc] = {
              id: `p_${instanceSeq++}_conv`,
              defId: capturedDefId,
              color: state.turn,
              hasMoved: true,
              frozenTurns: 0,
              shield: 0,
            };
          }

          if (
            hasSpecialAbility(movingDef, 'summon_pawn') &&
            !moving.hasMoved &&
            Math.max(Math.abs(tr - fr), Math.abs(tc - fc)) >= 2 &&
            next.board[fr][fc] === null
          ) {
            const sumBlk = getSpecialAbilityBlocks(movingDef, 'summon_pawn')[0];
            const spawnId = sumBlk?.effectSpawnDefId && variant.pieces[sumBlk.effectSpawnDefId] ? sumBlk.effectSpawnDefId : 'pawn';
            if (variant.pieces[spawnId]) {
              next.board[fr][fc] = {
                id: `p_${instanceSeq++}_sum`,
                defId: spawnId,
                color: state.turn,
                hasMoved: true,
                frozenTurns: 0,
                shield: getInitialShieldCount(variant.pieces[spawnId]),
              };
            }
          }

          if (hasSpecialAbility(movingDef, 'bodyguard_aura')) {
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const ar = landR + dr;
                const ac = landC + dc;
                const adj = next.board[ar]?.[ac];
                if (adj && adj.color === state.turn && adj.shield === 0) {
                  adj.shield = 1;
                }
              }
            }
          }

          if (hasSpecialAbility(movingDef, 'haste_allies')) {
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const ar = landR + dr;
                const ac = landC + dc;
                const adj = next.board[ar]?.[ac];
                if (adj && adj.color === state.turn && adj.frozenTurns > 0) {
                  adj.frozenTurns = 0;
                }
              }
            }
          }

          if (movingDef.abilities.includes('freeze_aura') || movingDef.abilities.includes('freeze_target')) {
            let frozeOne = false;
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const ar = landR + dr;
                const ac = landC + dc;
                if (!inBounds(variant, ar, ac)) continue;
                const adj = next.board[ar][ac];
                if (adj && adj.color === opp) {
                  adj.frozenTurns = Math.max(adj.frozenTurns, 2);
                  frozeOne = true;
                  if (movingDef.abilities.includes('freeze_target') && !movingDef.abilities.includes('freeze_aura')) {
                    break;
                  }
                }
              }
              if (frozeOne && movingDef.abilities.includes('freeze_target') && !movingDef.abilities.includes('freeze_aura')) {
                break;
              }
            }
          }

          if (!capturedDefId && movingDef.abilities.includes('push_back')) {
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const ar = landR + dr;
                const ac = landC + dc;
                if (!inBounds(variant, ar, ac)) continue;
                const adj = next.board[ar][ac];
                if (adj && adj.color === opp && !variant.pieces[adj.defId]?.isRoyal && !hasSpecialAbility(variant.pieces[adj.defId], 'anchor_immune')) {
                  const pr = ar + dr;
                  const pc = ac + dc;
                  if (inBounds(variant, pr, pc) && !isVoidTile(variant, pr, pc) && next.board[pr][pc] === null) {
                    next.board[pr][pc] = adj;
                    next.board[ar][ac] = null;
                  }
                }
              }
            }
          }

          // New Scratch "Después de Comer" Blocks
          applyAfterCaptureEffects(placed, movingDef, landR, landC, fr, fc, capturedDefId, capturedColor);
        }

        // En passant tracking for 2-square pawn push
        if (moving.defId === 'pawn' && Math.abs(tr - fr) === 2 && fc === tc) {
          next.enPassantTarget = [(fr + tr) / 2, fc];
        } else {
          next.enPassantTarget = null;
        }
      }
    }
  }

  // Tick down frozen timers for the player who just finished moving
  for (let rr = 0; rr < next.variant.height; rr++) {
    for (let cc = 0; cc < next.variant.width; cc++) {
      const p = next.board[rr][cc];
      if (p && p.color === state.turn && p.frozenTurns > 0) {
        p.frozenTurns -= 1;
      }
    }
  }

  next.lastMove = move;
  next.history.push({ move, color: state.turn });
  if (next.extraTurnColor === state.turn) {
    next.turn = state.turn;
    next.extraTurnColor = null;
  } else {
    next.turn = opp;
    if (state.turn === 'b') next.moveNumber += 1;
  }

  return next;
}

export function getLegalMovesForPiece(state: GameState, r: number, c: number): Move[] {
  const piece = state.board[r]?.[c];
  if (!piece || piece.color !== state.turn) return [];
  const pseudo = getPseudoLegalMoves(state, r, c);
  const { victoryMode } = state.variant.rules;
  const requiresCheckFilter = victoryMode === 'checkmate' || victoryMode === 'three_check' || victoryMode === 'king_of_the_hill';

  if (!requiresCheckFilter) return pseudo;

  // If no royal piece exists on board, allow all pseudo moves
  if (!findRoyalSquare(state, piece.color)) return pseudo;

  return pseudo.filter((move) => {
    // Castling cannot pass through or start in check
    if (move.action === 'castle') {
      if (isKingInCheck(state, piece.color)) return false;
      const midC = (move.from[1] + move.to[1]) / 2;
      const opp: Color = piece.color === 'w' ? 'b' : 'w';
      if (isSquareAttackedBy(state, move.from[0], midC, opp)) return false;
    }
    const simulated = applyMoveUnchecked(state, move);
    return !isKingInCheck(simulated, piece.color);
  });
}

export function getDropMoves(state: GameState, color: Color): Move[] {
  if (!state.variant.rules.allowDrops) return [];
  const reserve = state.reserves[color];
  if (reserve.length === 0) return [];
  const uniqueDefs = Array.from(new Set(reserve));
  const moves: Move[] = [];
  const { variant } = state;
  const requiresCheckFilter = variant.rules.victoryMode === 'checkmate' || variant.rules.victoryMode === 'three_check';

  for (const defId of uniqueDefs) {
    const def = variant.pieces[defId];
    if (!def) continue;
    for (let r = 0; r < variant.height; r++) {
      for (let c = 0; c < variant.width; c++) {
        if (state.board[r][c] !== null || isVoidTile(variant, r, c)) continue;
        if (defId === 'pawn' && isInPromotionZone(variant, color, r, c)) continue;
        const move: Move = {
          from: [-1, -1],
          to: [r, c],
          dropDefId: defId,
          action: 'drop',
          notation: `${def.code}@${coordToAlgebraic(r, c, variant.height)}`,
        };
        if (requiresCheckFilter && findRoyalSquare(state, color)) {
          const sim = applyMoveUnchecked(state, move);
          if (isKingInCheck(sim, color)) continue;
        }
        moves.push(move);
      }
    }
  }
  return moves;
}

export function getAllLegalMoves(state: GameState, color: Color = state.turn): Move[] {
  if (state.status !== 'playing') return [];
  const tempState = state.turn === color ? state : { ...state, turn: color };
  const all: Move[] = [];
  for (let r = 0; r < state.variant.height; r++) {
    for (let c = 0; c < state.variant.width; c++) {
      const p = state.board[r][c];
      if (p && p.color === color) {
        all.push(...getLegalMovesForPiece(tempState, r, c));
      }
    }
  }
  all.push(...getDropMoves(tempState, color));
  return all;
}

export function getAttackedSquaresSet(state: GameState, attackerColor: Color): Set<string> {
  const attacked = new Set<string>();
  for (let r = 0; r < state.variant.height; r++) {
    for (let c = 0; c < state.variant.width; c++) {
      const p = state.board[r][c];
      if (!p || p.color !== attackerColor || p.frozenTurns > 0) continue;
      const moves = getPseudoLegalMoves(state, r, c);
      for (const m of moves) {
        if (m.action !== 'castle' && m.action !== 'swap') {
          attacked.add(`${m.to[0]},${m.to[1]}`);
        }
      }
    }
  }
  return attacked;
}

function formatDisambiguatedSan(state: GameState, move: Move): string {
  if (move.action === 'castle' || move.action === 'drop' || move.action === 'swap') {
    return move.notation;
  }
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const piece = state.board[fr]?.[fc];
  if (!piece) return move.notation;
  const def = state.variant.pieces[piece.defId];
  if (!def || def.id === 'pawn' || def.code === 'P') return move.notation;

  // Find other pieces of the same defId and color that can also reach [tr, tc]
  const rivals: [number, number][] = [];
  for (let r = 0; r < state.variant.height; r++) {
    for (let c = 0; c < state.variant.width; c++) {
      if (r === fr && c === fc) continue;
      const other = state.board[r][c];
      if (other && other.color === piece.color && other.defId === piece.defId) {
        const otherMoves = getPseudoLegalMoves(state, r, c);
        if (otherMoves.some((om) => om.to[0] === tr && om.to[1] === tc && om.action !== 'swap')) {
          rivals.push([r, c]);
        }
      }
    }
  }

  if (rivals.length === 0) return move.notation;

  const sameFile = rivals.some(([, oc]) => oc === fc);
  const sameRank = rivals.some(([or]) => or === fr);
  const fromAlg = coordToAlgebraic(fr, fc, state.variant.height);
  const disambig = !sameFile ? fromAlg[0] : !sameRank ? fromAlg.slice(1) : fromAlg;

  const toAlg = coordToAlgebraic(tr, tc, state.variant.height);
  const capMark =
    move.action === 'capture' || move.action === 'en_passant'
      ? 'x'
      : move.action === 'ranged_shot'
        ? '⚡'
        : '';
  const promoMark = move.promotionDefId ? `=${state.variant.pieces[move.promotionDefId]?.code || 'Q'}` : '';
  return `${def.code}${disambig}${capMark}${toAlg}${promoMark}`;
}

export function applyMove(state: GameState, move: Move): GameState {
  const mover = state.turn;
  const opp: Color = mover === 'w' ? 'b' : 'w';
  const san = formatDisambiguatedSan(state, move);
  const resolvedMove = san === move.notation ? move : { ...move, notation: san };
  const next = applyMoveUnchecked(state, resolvedMove);
  const { variant } = next;

  // Evaluate victory conditions
  const moverRoyal = findRoyalSquare(next, mover);
  const oppRoyal = findRoyalSquare(next, opp);

  // 1. Regicide / Royal piece captured (e.g. Atomic explosion or Regicide mode)
  if (!oppRoyal && moverRoyal) {
    next.status = 'victory_regicide';
    next.winner = mover;
    next.winReason = 'Pieza real eliminada';
    return next;
  }
  if (!moverRoyal && oppRoyal) {
    next.status = 'victory_regicide';
    next.winner = opp;
    next.winReason = 'Pieza real eliminada';
    return next;
  }

  // 2. King of the Hill
  if (variant.rules.victoryMode === 'king_of_the_hill' && moverRoyal) {
    if (getTileType(variant, moverRoyal[0], moverRoyal[1]) === 'hill') {
      next.status = 'victory_hill';
      next.winner = mover;
      next.winReason = 'El Rey conquistó la Colina Central';
      return next;
    }
  }

  // 3. Elimination check
  let oppCount = 0;
  let moverCount = 0;
  for (let r = 0; r < variant.height; r++) {
    for (let c = 0; c < variant.width; c++) {
      const p = next.board[r][c];
      if (p?.color === opp) oppCount++;
      if (p?.color === mover) moverCount++;
    }
  }
  if (oppCount === 0) {
    next.status = 'victory_elimination';
    next.winner = mover;
    next.winReason = 'Eliminación total del ejército rival';
    return next;
  }
  if (moverCount === 0) {
    next.status = 'victory_elimination';
    next.winner = opp;
    next.winReason = 'Eliminación total';
    return next;
  }

  // 4. Check & Three-Check
  const oppInCheck = isKingInCheck(next, opp);
  if (oppInCheck) {
    next.checksCount[mover] += 1;
    const lastHist = next.history[next.history.length - 1];
    if (lastHist) lastHist.move = { ...lastHist.move, notation: `${lastHist.move.notation}+` };
    if (variant.rules.victoryMode === 'three_check' && next.checksCount[mover] >= (variant.rules.checksToWin || 3)) {
      next.status = 'victory_checks';
      next.winner = mover;
      next.winReason = `Victoria por ${variant.rules.checksToWin || 3} jaques acumulados`;
      return next;
    }
  }

  // 5. Legal move availability (Checkmate / Stalemate)
  const nextTurnMoves = getAllLegalMoves(next, next.turn);
  if (nextTurnMoves.length === 0) {
    if (next.turn === mover) {
      // Fallback: if extra turn leaves mover with no legal moves, pass turn to opponent
      next.turn = opp;
      const oppFallback = getAllLegalMoves(next, opp);
      if (oppFallback.length === 0) {
        if (oppInCheck || variant.rules.victoryMode === 'elimination') {
          next.status = 'checkmate';
          next.winner = mover;
          next.winReason = oppInCheck ? 'Jaque mate' : 'Sin movimientos disponibles';
        } else {
          next.status = 'stalemate';
          next.winner = null;
          next.winReason = 'Tablas por ahogado';
        }
        return next;
      }
    } else {
      if (oppInCheck || variant.rules.victoryMode === 'elimination') {
        next.status = 'checkmate';
        next.winner = mover;
        next.winReason = oppInCheck ? 'Jaque mate' : 'Sin movimientos disponibles';
        const lastHist = next.history[next.history.length - 1];
        if (lastHist) lastHist.move = { ...lastHist.move, notation: lastHist.move.notation.replace(/\+$/, '') + '#' };
      } else {
        next.status = 'stalemate';
        next.winner = null;
        next.winReason = 'Tablas por ahogado';
      }
      return next;
    }
  }

  // 6. Max turns draw
  if (next.moveNumber > (variant.rules.maxTurns || 200)) {
    next.status = 'draw';
    next.winner = null;
    next.winReason = 'Límite máximo de turnos alcanzado';
  }

  return next;
}
