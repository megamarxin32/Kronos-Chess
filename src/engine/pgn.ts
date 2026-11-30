import { buildPresetVariants } from './presets';
import { applyMove, coordToAlgebraic, createInitialGameState, getAllLegalMoves } from './rules';
import type { GameState, Move, VariantDefinition } from './types';

export interface PgnHeaders {
  Event?: string;
  Site?: string;
  Date?: string;
  Round?: string;
  White?: string;
  Black?: string;
  Result?: string;
  [key: string]: string | undefined;
}

export interface PgnParseResult {
  ok: boolean;
  headers: PgnHeaders;
  snapshots: GameState[];
  pliesLoaded: number;
  usedClassicFallback: boolean;
  classicVariant?: VariantDefinition;
  error?: string;
  warning?: string;
}

export interface SamplePgnGame {
  id: string;
  title: string;
  subtitle: string;
  pgn: string;
}

export const SAMPLE_PGN_GAMES: SamplePgnGame[] = [
  {
    id: 'opera_game',
    title: 'La Partida de la Ópera (1858)',
    subtitle: 'Paul Morphy vs Duque de Brunswick y Conde Isouard',
    pgn: `[Event "Ópera de París"]
[Site "París FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duque Karl / Conde Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'immortal_game',
    title: 'La Inmortal (1851)',
    subtitle: 'Adolf Anderssen vs Lionel Kieseritzky',
    pgn: `[Event "Partida Amistosa Londres"]
[Site "Londres ENG"]
[Date "1851.06.21"]
[White "Adolf Anderssen"]
[Black "Lionel Kieseritzky"]
[Result "1-0"]

1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0`,
  },
  {
    id: 'game_of_century',
    title: 'El Juego del Siglo (1956)',
    subtitle: 'Donald Byrne vs Bobby Fischer',
    pgn: `[Event "Trofeo Rosenwald"]
[Site "Nueva York USA"]
[Date "1956.10.17"]
[White "Donald Byrne"]
[Black "Robert James Fischer"]
[Result "0-1"]

1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1 26. h3 Rxa2 27. Kh2 Nxf2 28. Re1 Rxe1 29. Qd8+ Bf8 30. Nxe1 Bd5 31. Nf3 Ne4 32. Qb8 b5 33. h4 h5 34. Ne5 Kg7 35. Kg1 Bc5+ 36. Kf1 Ng3+ 37. Ke1 Bb4+ 38. Kd1 Bb3+ 39. Kc1 Ne2+ 40. Kb1 Nc3+ 41. Kc1 Rc2# 0-1`,
  },
];

const PIECE_LETTER_TO_DEF: Record<string, string> = {
  K: 'king',
  Q: 'queen',
  R: 'rook',
  B: 'bishop',
  N: 'knight',
  D: 'queen',
  T: 'rook',
  A: 'bishop',
  C: 'knight',
};

function stripPgnNoiseAndTokenize(body: string): string[] {
  let cleaned = '';
  let parenDepth = 0;
  let inBraceComment = false;
  let inLineComment = false;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inLineComment) {
      if (ch === '\n' || ch === '\r') inLineComment = false;
      continue;
    }
    if (inBraceComment) {
      if (ch === '}') inBraceComment = false;
      continue;
    }
    if (ch === ';') {
      inLineComment = true;
      continue;
    }
    if (ch === '{') {
      inBraceComment = true;
      continue;
    }
    if (ch === '(') {
      parenDepth++;
      continue;
    }
    if (ch === ')') {
      if (parenDepth > 0) parenDepth--;
      continue;
    }
    if (parenDepth === 0) {
      cleaned += ch;
    }
  }

  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const moveTokens: string[] = [];

  for (const raw of rawTokens) {
    // Strip leading move numbers like "1.", "12...", "3..."
    const withoutNum = raw.replace(/^\d+\.+/, '');
    if (!withoutNum) continue;
    // Skip standalone move numbers, NAGs ($1), or game result tokens
    if (/^\d+\.*$/.test(withoutNum)) continue;
    if (/^\$\d+$/.test(withoutNum)) continue;
    if (withoutNum === '1-0' || withoutNum === '0-1' || withoutNum === '1/2-1/2' || withoutNum === '*') {
      continue;
    }
    moveTokens.push(withoutNum);
  }

  return moveTokens;
}

function matchSanTokenToLegalMove(state: GameState, rawToken: string): Move | null {
  const token = rawToken.replace(/[+#!?]+$/g, '').trim();
  if (!token) return null;

  const legal = getAllLegalMoves(state, state.turn);
  const variant = state.variant;

  // Castling
  if (token === 'O-O' || token === '0-0') {
    return legal.find((m) => m.action === 'castle' && m.to[1] > m.from[1]) || null;
  }
  if (token === 'O-O-O' || token === '0-0-0') {
    return legal.find((m) => m.action === 'castle' && m.to[1] < m.from[1]) || null;
  }

  // Exact match fallback for custom variant SANs
  const exactMatch = legal.find((m) => m.notation.replace(/[+#!?]+$/g, '') === token);
  if (exactMatch) return exactMatch;

  // Standard SAN pattern: [PieceLetter][fromFile][fromRank][x][destFile][destRank][=Promo]
  const match = token.match(/^([KQRBNDTAC])?([a-l])?(\d{1,2})?(x)?([a-l]\d{1,2})(?:=([QRBNDTAC]))?$/);
  if (!match) return null;

  const [, pieceChar, fromFile, fromRank, isCaptureMark, destSquare, promoChar] = match;

  const candidates = legal.filter((m) => {
    if (m.action === 'drop') return false;
    const destAlg = coordToAlgebraic(m.to[0], m.to[1], variant.height);
    if (destAlg !== destSquare) return false;

    const moving = state.board[m.from[0]]?.[m.from[1]];
    if (!moving) return false;
    const movingDef = variant.pieces[moving.defId];

    if (!pieceChar) {
      if (moving.defId !== 'pawn') return false;
    } else {
      const expectedDefId = PIECE_LETTER_TO_DEF[pieceChar];
      const matchesCode = movingDef?.code.toUpperCase() === pieceChar;
      const matchesMapped = expectedDefId && moving.defId === expectedDefId;
      if (!matchesCode && !matchesMapped) return false;
    }

    if (fromFile) {
      const mFile = String.fromCharCode(97 + m.from[1]);
      if (mFile !== fromFile) return false;
    }
    if (fromRank) {
      const mRank = String(variant.height - m.from[0]);
      if (mRank !== fromRank) return false;
    }

    if (promoChar) {
      if (!m.promotionDefId) return false;
      const promoDef = variant.pieces[m.promotionDefId];
      const expectedPromo = PIECE_LETTER_TO_DEF[promoChar];
      if (promoDef?.code.toUpperCase() !== promoChar && m.promotionDefId !== expectedPromo) {
        return false;
      }
    } else if (m.promotionDefId) {
      return false;
    }

    return true;
  });

  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  if (isCaptureMark) {
    const cap = candidates.find((m) => m.action === 'capture' || m.action === 'en_passant');
    if (cap) return cap;
  }
  return candidates[0];
}

function replayTokens(variant: VariantDefinition, tokens: string[]): {
  ok: boolean;
  snapshots: GameState[];
  failedToken?: string;
  failedMoveIdx?: number;
} {
  let state = createInitialGameState(variant);
  const snapshots: GameState[] = [state];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const move = matchSanTokenToLegalMove(state, token);
    if (!move) {
      return { ok: false, snapshots, failedToken: token, failedMoveIdx: i + 1 };
    }
    state = applyMove(state, move);
    snapshots.push(state);
  }

  return { ok: true, snapshots };
}

export function parsePgnToSnapshots(pgnText: string, activeVariant: VariantDefinition): PgnParseResult {
  const trimmed = pgnText.trim();
  if (!trimmed) {
    return {
      ok: false,
      headers: {},
      snapshots: [],
      pliesLoaded: 0,
      usedClassicFallback: false,
      error: 'Pega o sube un archivo PGN válido para analizar.',
    };
  }

  const headers: PgnHeaders = {};
  const headerRegex = /^\s*\[([A-Za-z0-9_]+)\s+"([^"]*)"\]\s*$/gm;
  let body = trimmed;
  let m: RegExpExecArray | null;
  while ((m = headerRegex.exec(trimmed)) !== null) {
    headers[m[1]] = m[2];
  }
  body = body.replace(/^\s*\[[A-Za-z0-9_]+\s+"[^"]*"\]\s*$/gm, ' ');

  const tokens = stripPgnNoiseAndTokenize(body);
  if (tokens.length === 0) {
    return {
      ok: false,
      headers,
      snapshots: [],
      pliesLoaded: 0,
      usedClassicFallback: false,
      error: 'No se encontraron jugadas en notación algebraica (SAN) dentro del PGN.',
    };
  }

  // Try active variant first
  const attemptActive = replayTokens(activeVariant, tokens);
  if (attemptActive.ok) {
    return {
      ok: true,
      headers,
      snapshots: attemptActive.snapshots,
      pliesLoaded: tokens.length,
      usedClassicFallback: false,
    };
  }

  // If active variant isn't classic chess and failed, fallback to Ajedrez Clásico
  const classicVariant = buildPresetVariants().find((v) => v.id === 'preset_classic');
  if (classicVariant && activeVariant.id !== 'preset_classic') {
    const attemptClassic = replayTokens(classicVariant, tokens);
    if (attemptClassic.ok) {
      return {
        ok: true,
        headers,
        snapshots: attemptClassic.snapshots,
        pliesLoaded: tokens.length,
        usedClassicFallback: true,
        classicVariant,
        warning: `Se cambió automáticamente a "Ajedrez Clásico (8×8)" para reproducir el PGN completo.`,
      };
    }
  }

  return {
    ok: false,
    headers,
    snapshots: attemptActive.snapshots,
    pliesLoaded: attemptActive.snapshots.length - 1,
    usedClassicFallback: false,
    error: `No se pudo interpretar la jugada #${attemptActive.failedMoveIdx} ("${attemptActive.failedToken}") en este tablero.`,
  };
}
