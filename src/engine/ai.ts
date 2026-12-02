import {
  applyMove,
  getAllLegalMoves,
  getTileType,
  isKingInCheck,
} from './rules';
import type { Color, EvalResult, GameState, Move, PieceDefinition, VariantDefinition } from './types';

export interface AiLevelConfig {
  level: number;
  name: string;
  tier: 'Iniciación' | 'Aficionado' | 'Club' | 'Maestro' | 'Gran Maestro';
  maxDepth: number;
  timeBudgetMs: number;
  noiseCp: number;
  quiescence: boolean;
  blunderRate: number;
  description: string;
}

export const AI_LEVELS: AiLevelConfig[] = [
  { level: 1, name: 'Aprendiz Errático', tier: 'Iniciación', maxDepth: 1, timeBudgetMs: 40, noiseCp: 420, quiescence: false, blunderRate: 0.45, description: 'Movimientos exploratorios con frecuentes descuidos tácticos.' },
  { level: 2, name: 'Novato Curioso', tier: 'Iniciación', maxDepth: 1, timeBudgetMs: 50, noiseCp: 280, quiescence: false, blunderRate: 0.30, description: 'Busca capturas evidentes pero ignora amenazas.' },
  { level: 3, name: 'Aficionado Inicial', tier: 'Iniciación', maxDepth: 1, timeBudgetMs: 60, noiseCp: 160, quiescence: false, blunderRate: 0.15, description: 'Evalúa material básico en cada turno.' },
  { level: 4, name: 'Jugador Casual', tier: 'Aficionado', maxDepth: 1, timeBudgetMs: 80, noiseCp: 85, quiescence: false, blunderRate: 0.05, description: 'Controla el centro y evita entregas directas.' },
  { level: 5, name: 'Táctico Básico', tier: 'Aficionado', maxDepth: 2, timeBudgetMs: 110, noiseCp: 65, quiescence: false, blunderRate: 0, description: 'Calcula respuestas inmediatas a 2 medios turnos.' },
  { level: 6, name: 'Estratega de Club', tier: 'Club', maxDepth: 2, timeBudgetMs: 150, noiseCp: 40, quiescence: false, blunderRate: 0, description: 'Valora casillas especiales, portales y desarrollo.' },
  { level: 7, name: 'Competidor Activo', tier: 'Club', maxDepth: 2, timeBudgetMs: 200, noiseCp: 20, quiescence: true, blunderRate: 0, description: 'Verifica intercambios tácticos tras cada captura.' },
  { level: 8, name: 'Maestro Local', tier: 'Club', maxDepth: 2, timeBudgetMs: 260, noiseCp: 0, quiescence: true, blunderRate: 0, description: 'Juego limpio sin ruido aleatorio y buena defensa.' },
  { level: 9, name: 'Aspirante FIDE', tier: 'Maestro', maxDepth: 3, timeBudgetMs: 360, noiseCp: 0, quiescence: true, blunderRate: 0, description: 'Profundidad 3 con ordenamiento avanzado de amenazas.' },
  { level: 10, name: 'Candidato a Maestro', tier: 'Maestro', maxDepth: 3, timeBudgetMs: 500, noiseCp: 0, quiescence: true, blunderRate: 0, description: 'Tabla de transposición para cálculos tácticos sólidos.' },
  { level: 11, name: 'Maestro FIDE', tier: 'Maestro', maxDepth: 4, timeBudgetMs: 650, noiseCp: 0, quiescence: true, blunderRate: 0, description: 'Profundización iterativa hasta 4 plys con heurística killer.' },
  { level: 12, name: 'Maestro Internacional', tier: 'Maestro', maxDepth: 4, timeBudgetMs: 850, noiseCp: 0, quiescence: true, blunderRate: 0, description: 'Presión posicional y dominio de zonas de promoción.' },
  { level: 13, name: 'Gran Maestro', tier: 'Gran Maestro', maxDepth: 5, timeBudgetMs: 1100, noiseCp: 0, quiescence: true, blunderRate: 0, description: 'Búsqueda profunda de combinaciones y habilidades especiales.' },
  { level: 14, name: 'Super Gran Maestro', tier: 'Gran Maestro', maxDepth: 5, timeBudgetMs: 1450, noiseCp: 0, quiescence: true, blunderRate: 0, description: 'Evaluación aguda de seguridad real y sacrificio posicional.' },
  { level: 15, name: 'Kronos Supremo', tier: 'Gran Maestro', maxDepth: 6, timeBudgetMs: 1850, noiseCp: 0, quiescence: true, blunderRate: 0, description: 'Máxima capacidad táctica adaptable a cualquier tablero y regla.' },
];

const piecePowerCache = new Map<string, number>();

export function estimateDynamicPieceValue(def: PieceDefinition, variant: VariantDefinition): number {
  if (def.isRoyal) return 20000;
  const blkSig = def.blocks
    .map((b) => `${b.kind}:${b.directions}:${b.maxRange}:${b.afterCaptureEffect || ''}:${b.specialAbilityEffect || ''}:${b.enabled !== false}`)
    .join('|');
  const cacheKey = `${variant.id}:${def.id}:${blkSig}:${def.abilities.join(',')}:${def.useCustomJs}`;
  const cached = piecePowerCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let val = def.baseValue || 200;
  const abilityWeights: Record<string, number> = {
    atomic_explode: 160,
    freeze_target: 120,
    freeze_aura: 200,
    shield_armor: 150,
    push_back: 100,
    ranged_shot: 240,
    swap_ally: 90,
    phase_allies: 110,
    convert_enemy: 210,
    summon_pawn: 130,
  };
  for (const ab of def.abilities) {
    val += abilityWeights[ab] || 80;
  }
  const scale = (variant.width + variant.height) / 16;
  for (const b of def.blocks) {
    if (b.enabled === false) continue;
    if (b.kind === 'slide' || b.kind === 'nightrider' || b.kind === 'trample') {
      val += (b.maxRange === 0 ? 90 : b.maxRange * 20) * scale;
    } else if (b.kind === 'cannon_hop' || b.kind === 'grasshopper' || b.kind === 'diagonal_hop' || b.kind === 'crooked_slide') {
      val += 70 * scale;
    } else if (b.kind === 'after_capture') {
      val += b.afterCaptureEffect === 'extra_turn' || b.afterCaptureEffect === 'explode_area' ? 190 : 120;
    } else if (b.kind === 'special_ability') {
      val += b.specialAbilityEffect === 'ranged_shot' || b.specialAbilityEffect === 'phoenix_rebirth' ? 190 : 120;
    }
  }

  const finalVal = Math.round(val);
  piecePowerCache.set(cacheKey, finalVal);
  return finalVal;
}

function evaluateBoard(state: GameState, perspective: Color): number {
  if (state.status !== 'playing') {
    if (state.winner === perspective) return 900000 - state.history.length * 10;
    if (state.winner !== null) return -900000 + state.history.length * 10;
    return 0;
  }

  const { variant } = state;
  const centerR = (variant.height - 1) / 2;
  const centerC = (variant.width - 1) / 2;
  let score = 0;

  // Reserves (Crazyhouse)
  for (const dId of state.reserves[perspective]) {
    const def = variant.pieces[dId];
    if (def) score += estimateDynamicPieceValue(def, variant) * 0.75;
  }
  const opp: Color = perspective === 'w' ? 'b' : 'w';
  for (const dId of state.reserves[opp]) {
    const def = variant.pieces[dId];
    if (def) score -= estimateDynamicPieceValue(def, variant) * 0.75;
  }

  // Three-check bonus
  if (variant.rules.victoryMode === 'three_check') {
    score += (state.checksCount[perspective] - state.checksCount[opp]) * 260;
  }

  for (let r = 0; r < variant.height; r++) {
    for (let c = 0; c < variant.width; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const def = variant.pieces[p.defId];
      if (!def) continue;

      let pScore = estimateDynamicPieceValue(def, variant);
      if (p.shield > 0) pScore += 120 * p.shield;
      if (p.frozenTurns > 0) pScore -= Math.min(220, pScore * 0.35);

      // Center control bonus
      const distCenter = Math.abs(r - centerR) + Math.abs(c - centerC);
      const maxDist = centerR + centerC || 1;
      const centerBonus = (1 - distCenter / maxDist) * (def.isRoyal ? 15 : 42);
      pScore += centerBonus;

      // Pawn advancement & promotion awareness
      if (def.id === 'pawn') {
        const advance = p.color === 'w' ? variant.height - 1 - r : r;
        pScore += advance * 14;
      }

      // Special tile awareness
      const tile = getTileType(variant, r, c);
      if (tile === 'sanctuary') pScore += 65;
      if (tile === 'boost') pScore += 45;
      if (tile === 'hill') {
        pScore += def.isRoyal && variant.rules.victoryMode === 'king_of_the_hill' ? 2000 : 80;
      }
      if (tile === 'trap' && !def.isRoyal) pScore -= 90;

      // King of the hill proximity
      if (def.isRoyal && variant.rules.victoryMode === 'king_of_the_hill') {
        pScore += centerBonus * 3;
      }

      score += p.color === perspective ? pScore : -pScore;
    }
  }

  if (isKingInCheck(state, opp)) score += 55;
  if (isKingInCheck(state, perspective)) score -= 55;

  return score;
}

function scoreMoveOrdering(state: GameState, move: Move, killer?: Move): number {
  let s = 0;
  if (killer && killer.from[0] === move.from[0] && killer.from[1] === move.from[1] && killer.to[0] === move.to[0] && killer.to[1] === move.to[1]) {
    s += 5000;
  }
  const target = state.board[move.to[0]]?.[move.to[1]];
  if (target) {
    const victimDef = state.variant.pieces[target.defId];
    const attacker = move.from[0] >= 0 ? state.board[move.from[0]][move.from[1]] : null;
    const attackerDef = attacker ? state.variant.pieces[attacker.defId] : null;
    const victimVal = victimDef ? estimateDynamicPieceValue(victimDef, state.variant) : 100;
    const attackerVal = attackerDef ? estimateDynamicPieceValue(attackerDef, state.variant) : 100;
    s += 10000 + victimVal * 10 - attackerVal;
  }
  if (move.promotionDefId) s += 8000;
  if (move.action === 'ranged_shot') s += 6500;
  if (move.action === 'portal') s += 400;
  const tile = getTileType(state.variant, move.to[0], move.to[1]);
  if (tile === 'hill') s += 700;
  if (tile === 'sanctuary') s += 200;
  if (tile === 'trap') s -= 500;
  return s;
}

function boardSignature(state: GameState): string {
  let out = state.turn + ':';
  for (let r = 0; r < state.variant.height; r++) {
    for (let c = 0; c < state.variant.width; c++) {
      const p = state.board[r][c];
      out += p ? `${p.color}${p.defId[0]}${p.frozenTurns}${p.shield}` : '.';
    }
  }
  return out;
}

export function chooseAiMove(state: GameState, levelNumber: number): { move: Move | null; evalCp: number; depthReached: number } {
  const cfg = AI_LEVELS[Math.max(0, Math.min(AI_LEVELS.length - 1, levelNumber - 1))];
  const legal = getAllLegalMoves(state, state.turn);
  if (legal.length === 0) return { move: null, evalCp: 0, depthReached: 0 };

  // Occasional blunder at lowest levels
  if (cfg.blunderRate > 0 && Math.random() < cfg.blunderRate) {
    const captures = legal.filter((m) => m.action === 'capture' || m.action === 'ranged_shot');
    const pool = captures.length > 0 && Math.random() < 0.35 ? captures : legal;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    return { move: pick, evalCp: 0, depthReached: 1 };
  }

  const deadline = performance.now() + cfg.timeBudgetMs;
  const tt = new Map<string, { depth: number; score: number }>();
  const killers = new Map<number, Move>();
  let aborted = false;

  const quiescence = (st: GameState, alpha: number, beta: number, qDepth: number): number => {
    if (performance.now() > deadline) {
      aborted = true;
      return evaluateBoard(st, st.turn);
    }
    const standPat = evaluateBoard(st, st.turn);
    if (qDepth <= 0 || st.status !== 'playing') return standPat;
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;

    const tactical = getAllLegalMoves(st, st.turn)
      .filter((m) => m.action === 'capture' || m.action === 'en_passant' || m.action === 'ranged_shot' || Boolean(m.promotionDefId))
      .sort((a, b) => scoreMoveOrdering(st, b) - scoreMoveOrdering(st, a))
      .slice(0, 12);

    for (const m of tactical) {
      const child = applyMove(st, m);
      const sameTurn = child.turn === st.turn;
      const score = sameTurn
        ? quiescence(child, alpha, beta, qDepth - 1)
        : -quiescence(child, -beta, -alpha, qDepth - 1);
      if (aborted) break;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  };

  const negamax = (st: GameState, depth: number, alpha: number, beta: number, ply: number): number => {
    if (performance.now() > deadline) {
      aborted = true;
      return evaluateBoard(st, st.turn);
    }
    if (st.status !== 'playing') {
      return evaluateBoard(st, st.turn);
    }
    if (depth <= 0) {
      return cfg.quiescence ? quiescence(st, alpha, beta, 2) : evaluateBoard(st, st.turn);
    }

    const sig = boardSignature(st);
    const cached = tt.get(sig);
    if (cached && cached.depth >= depth) {
      return cached.score;
    }

    const killer = killers.get(ply);
    const moves = getAllLegalMoves(st, st.turn).sort(
      (a, b) => scoreMoveOrdering(st, b, killer) - scoreMoveOrdering(st, a, killer)
    );
    if (moves.length === 0) return evaluateBoard(st, st.turn);

    // Beam limit on very large 12x12 boards at deep plies to preserve responsiveness
    const branchCap = moves.length > 48 && depth >= 3 ? 36 : moves.length;
    let best = -Infinity;

    for (let i = 0; i < branchCap; i++) {
      const m = moves[i];
      const next = applyMove(st, m);
      const sameTurn = next.turn === st.turn;
      const score = sameTurn
        ? negamax(next, depth - 1, alpha, beta, ply + 1)
        : -negamax(next, depth - 1, -beta, -alpha, ply + 1);
      if (aborted) break;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (m.action !== 'capture') killers.set(ply, m);
        break;
      }
    }

    if (!aborted) {
      if (tt.size > 12000) tt.clear();
      tt.set(sig, { depth, score: best });
    }
    return best;
  };

  let bestMove = legal[0];
  let bestScore = -Infinity;
  let depthReached = 1;

  const orderedRoot = [...legal].sort((a, b) => scoreMoveOrdering(state, b) - scoreMoveOrdering(state, a));

  for (let d = 1; d <= cfg.maxDepth; d++) {
    let iterBestMove = orderedRoot[0];
    let iterBestScore = -Infinity;
    aborted = false;

    for (const m of orderedRoot) {
      const child = applyMove(state, m);
      const sameTurn = child.turn === state.turn;
      let score = sameTurn
        ? negamax(child, d - 1, -Infinity, Infinity, 1)
        : -negamax(child, d - 1, -Infinity, Infinity, 1);
      if (aborted) break;
      if (cfg.noiseCp > 0) {
        score += (Math.random() - 0.5) * 2 * cfg.noiseCp;
      }
      if (score > iterBestScore) {
        iterBestScore = score;
        iterBestMove = m;
      }
    }

    if (!aborted) {
      bestMove = iterBestMove;
      bestScore = iterBestScore;
      depthReached = d;
    } else {
      break;
    }
  }

  return { move: bestMove, evalCp: Math.round(bestScore), depthReached };
}

export function evaluatePositionRealtime(state: GameState, maxDepth = 2): EvalResult {
  if (state.status !== 'playing') {
    if (state.winner === 'w') {
      return { whiteCp: 100000, mateIn: 0, whiteWinPct: 100, label: '1-0' };
    }
    if (state.winner === 'b') {
      return { whiteCp: -100000, mateIn: 0, whiteWinPct: 0, label: '0-1' };
    }
    return { whiteCp: 0, whiteWinPct: 50, label: '½-½' };
  }

  const deadline = performance.now() + 55;
  let aborted = false;

  const quiescenceEval = (st: GameState, alpha: number, beta: number, qDepth: number): number => {
    if (performance.now() > deadline) {
      aborted = true;
      return evaluateBoard(st, st.turn);
    }
    const standPat = evaluateBoard(st, st.turn);
    if (qDepth <= 0 || st.status !== 'playing') return standPat;
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;

    const tactical = getAllLegalMoves(st, st.turn)
      .filter((m) => m.action === 'capture' || m.action === 'en_passant' || Boolean(m.promotionDefId))
      .sort((a, b) => scoreMoveOrdering(st, b) - scoreMoveOrdering(st, a))
      .slice(0, 8);

    for (const m of tactical) {
      const child = applyMove(st, m);
      const score = -quiescenceEval(child, -beta, -alpha, qDepth - 1);
      if (aborted) break;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  };

  const search = (st: GameState, depth: number, alpha: number, beta: number): number => {
    if (performance.now() > deadline) {
      aborted = true;
      return evaluateBoard(st, st.turn);
    }
    if (st.status !== 'playing') return evaluateBoard(st, st.turn);
    if (depth <= 0) return quiescenceEval(st, alpha, beta, 1);

    const moves = getAllLegalMoves(st, st.turn)
      .sort((a, b) => scoreMoveOrdering(st, b) - scoreMoveOrdering(st, a))
      .slice(0, 32);

    if (moves.length === 0) return evaluateBoard(st, st.turn);

    let best = -Infinity;
    for (const m of moves) {
      const next = applyMove(st, m);
      const score = -search(next, depth - 1, -beta, -alpha);
      if (aborted) break;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best === -Infinity ? evaluateBoard(st, st.turn) : best;
  };

  let turnScore = evaluateBoard(state, state.turn);
  for (let d = 1; d <= maxDepth; d++) {
    aborted = false;
    const sc = search(state, d, -Infinity, Infinity);
    if (!aborted && Number.isFinite(sc)) {
      turnScore = sc;
    } else {
      break;
    }
  }

  const whiteCp = Math.round(state.turn === 'w' ? turnScore : -turnScore);

  if (Math.abs(whiteCp) > 500000) {
    const matePlies = Math.max(1, Math.round((900000 - Math.abs(whiteCp)) / 10) - state.history.length);
    const mateMoves = Math.max(1, Math.ceil(matePlies / 2));
    return {
      whiteCp,
      mateIn: whiteCp > 0 ? mateMoves : -mateMoves,
      whiteWinPct: whiteCp > 0 ? 100 : 0,
      label: whiteCp > 0 ? `+M${mateMoves}` : `-M${mateMoves}`,
    };
  }

  const rawPct = 50 + 50 * (2 / (1 + Math.exp(-0.0038 * whiteCp)) - 1);
  const whiteWinPct = Math.max(4, Math.min(96, Math.round(rawPct)));
  const pawns = whiteCp / 100;
  const label = Math.abs(pawns) < 0.05 ? '0.0' : pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);

  return { whiteCp, whiteWinPct, label };
}

