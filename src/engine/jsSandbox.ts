import type {
  BlockCondition,
  DirectionGroup,
  MovementBlock,
  PieceDefinition,
  SpecialMoveAction,
} from './types';

export interface CandidateMove {
  toRow: number;
  toCol: number;
  action: SpecialMoveAction;
}

export interface SandboxBoardContext {
  row: number;
  col: number;
  width: number;
  height: number;
  color: 'w' | 'b';
  hasMoved: boolean;
  turnNumber: number;
  // 15 new code variables & helpers
  enemyCount: number;
  allyCount: number;
  capturedCount: number;
  materialDiff: number;
  onBackRank: boolean;
  onCenter: boolean;
  onEdge: boolean;
  tileType: string;
  royalRow: number;
  royalCol: number;
  distance: (r1: number, c1: number, r2: number, c2: number) => number;
  hasShield: (r: number, c: number) => boolean;
  isFrozen: (r: number, c: number) => boolean;
  pieceValue: (r: number, c: number) => number;
  inBounds: (r: number, c: number) => boolean;
  isEmpty: (r: number, c: number) => boolean;
  isEnemy: (r: number, c: number) => boolean;
  isAlly: (r: number, c: number) => boolean;
  isVoid: (r: number, c: number) => boolean;
  isSanctuary: (r: number, c: number) => boolean;
  tileAt: (r: number, c: number) => string;
  pieceAt: (r: number, c: number) => { defId: string; color: 'w' | 'b'; isRoyal: boolean } | null;
  addMoveTo: (r: number, c: number, action?: SpecialMoveAction) => void;
}

export interface CodeVariableDoc {
  name: string;
  snippet: string;
  kind: 'variable' | 'funcion';
  description: string;
}

export const SANDBOX_CODE_VARIABLES: CodeVariableDoc[] = [
  { name: 'ctx.row / ctx.col', snippet: 'ctx.row', kind: 'variable', description: 'Fila y columna actual de la pieza.' },
  { name: 'ctx.enemyCount', snippet: 'ctx.enemyCount', kind: 'variable', description: 'Cantidad de piezas enemigas vivas en el tablero.' },
  { name: 'ctx.allyCount', snippet: 'ctx.allyCount', kind: 'variable', description: 'Cantidad de piezas aliadas vivas en el tablero.' },
  { name: 'ctx.capturedCount', snippet: 'ctx.capturedCount', kind: 'variable', description: 'Número de capturas realizadas por esta pieza.' },
  { name: 'ctx.materialDiff', snippet: 'ctx.materialDiff', kind: 'variable', description: 'Ventaja material propia en centipawns (+ o -).' },
  { name: 'ctx.onBackRank', snippet: 'ctx.onBackRank', kind: 'variable', description: 'Verdadero si la pieza está en la fila de coronación rival.' },
  { name: 'ctx.onCenter', snippet: 'ctx.onCenter', kind: 'variable', description: 'Verdadero si ocupa el cuadrante central del tablero.' },
  { name: 'ctx.onEdge', snippet: 'ctx.onEdge', kind: 'variable', description: 'Verdadero si toca cualquier borde exterior del tablero.' },
  { name: 'ctx.tileType', snippet: 'ctx.tileType', kind: 'variable', description: 'Tipo de casilla bajo la pieza (normal, boost, sanctuary, ice...).' },
  { name: 'ctx.royalRow / royalCol', snippet: 'ctx.royalRow', kind: 'variable', description: 'Coordenadas actuales de tu Rey aliado (-1 si no hay).' },
  { name: 'ctx.turnNumber', snippet: 'ctx.turnNumber', kind: 'variable', description: 'Número de turno actual de la partida.' },
  { name: 'ctx.distance(r1,c1,r2,c2)', snippet: 'ctx.distance(ctx.row, ctx.col, ctx.royalRow, ctx.royalCol)', kind: 'funcion', description: 'Distancia Chebyshev máxima entre dos casillas.' },
  { name: 'ctx.hasShield(r, c)', snippet: 'ctx.hasShield(ctx.row - 1, ctx.col)', kind: 'funcion', description: 'Comprueba si la pieza en (r, c) posee escudo activo.' },
  { name: 'ctx.isFrozen(r, c)', snippet: 'ctx.isFrozen(ctx.row - 1, ctx.col)', kind: 'funcion', description: 'Comprueba si la pieza en (r, c) está congelada.' },
  { name: 'ctx.pieceValue(r, c)', snippet: 'ctx.pieceValue(ctx.row - 1, ctx.col)', kind: 'funcion', description: 'Devuelve el valor base en centipawns de la pieza en (r, c).' },
  { name: 'ctx.addTrample(dr, dc, max)', snippet: 'ctx.addTrample(-1, 0, 4);', kind: 'funcion', description: 'Embestida: salta 1 enemigo y aterriza detrás.' },
];

const DIRECTION_VECTORS: Record<Exclude<DirectionGroup, 'custom'>, [number, number][]> = {
  orthogonal: [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ],
  diagonal: [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ],
  omnidirectional: [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ],
  forward: [[-1, 0]],
  backward: [[1, 0]],
  sideways: [
    [0, -1],
    [0, 1],
  ],
  forward_diagonal: [
    [-1, -1],
    [-1, 1],
  ],
  knight_l: [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ],
  camel_31: [
    [-3, -1],
    [-3, 1],
    [-1, -3],
    [-1, 3],
    [1, -3],
    [1, 3],
    [3, -1],
    [3, 1],
  ],
  zebra_32: [
    [-3, -2],
    [-3, 2],
    [-2, -3],
    [-2, 3],
    [2, -3],
    [2, 3],
    [3, -2],
    [3, 2],
  ],
  giraffe_41: [
    [-4, -1],
    [-4, 1],
    [-1, -4],
    [-1, 4],
    [1, -4],
    [1, 4],
    [4, -1],
    [4, 1],
  ],
};

export function getVectorsForBlock(block: MovementBlock, color: 'w' | 'b'): [number, number][] {
  const dirSign = color === 'w' ? 1 : -1;
  if (block.directions === 'custom') {
    return (block.customVectors || []).map(([dr, dc]) => [dr * dirSign, dc]);
  }
  const base = DIRECTION_VECTORS[block.directions] || [];
  if (
    block.directions === 'forward' ||
    block.directions === 'backward' ||
    block.directions === 'forward_diagonal'
  ) {
    return base.map(([dr, dc]) => [dr * dirSign, dc]);
  }
  return base;
}

export function compileBlocksToJs(piece: Pick<PieceDefinition, 'name' | 'blocks' | 'abilities'>): string {
  const lines: string[] = [
    `// Código sincronizado para ${piece.name || 'Pieza Personalizada'}`,
    `// Variables: ctx.enemyCount, ctx.allyCount, ctx.capturedCount, ctx.materialDiff, ctx.onCenter, ctx.onEdge, ctx.onBackRank, ctx.tileType`,
    `// Acciones: ctx.addStep, ctx.addLeap, ctx.addSlide, ctx.addHop, ctx.addGrasshopper, ctx.addNightrider, ctx.addRanged, ctx.addSwap, ctx.addTrample`,
    `function getMoves(ctx) {`,
  ];

  const activeBlocks = piece.blocks.filter((b) => b.enabled !== false);
  if (activeBlocks.length === 0) {
    lines.push(`  // Añade bloques Scratch o escribe tu propia lógica`);
  }

  for (const b of activeBlocks) {
    const condStr = b.condition !== 'always' ? `'${b.condition}'` : `'always'`;
    const rangeStr = b.maxRange === 0 ? '0' : String(b.maxRange);
    const dirComment = b.label || `${b.kind} · ${b.directions}`;
    lines.push(`  // Bloque: ${dirComment}`);

    if (b.kind === 'after_capture') {
      lines.push(
        `  // [Evento Después de Comer] ${b.afterCaptureEffect || 'gain_shield'} (radio=${b.effectRadius || 1}, dur=${b.effectDuration || 1}, obj=${b.effectTarget || 'enemies'})`
      );
      continue;
    }

    if (b.kind === 'special_ability') {
      lines.push(
        `  // [Habilidad Especial] ${b.specialAbilityEffect || 'shield_armor'} (alcance=${b.maxRange || 2}, cargas=${b.effectDuration || 1})`
      );
      if (b.specialAbilityEffect === 'ranged_shot') {
        const vecs = b.directions === 'diagonal' ? '[[-1,-1],[-1,1],[1,-1],[1,1]]' : '[[-1,0],[1,0],[0,-1],[0,1]]';
        lines.push(`  for (const [dr, dc] of ${vecs}) { ctx.addRanged(dr, dc, ${b.maxRange || 3}); }`);
      } else if (b.specialAbilityEffect === 'swap_ally') {
        lines.push(
          `  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]) { ctx.addSwap(dr, dc, ${b.maxRange || 2}); }`
        );
      } else if (b.specialAbilityEffect === 'trample_enemies') {
        lines.push(`  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) { ctx.addTrample(dr, dc, ${b.maxRange || 4}); }`);
      }
      continue;
    }

    const vectors =
      b.directions === 'custom'
        ? b.customVectors || []
        : DIRECTION_VECTORS[b.directions] || [];

    const isDirectional =
      b.directions === 'forward' ||
      b.directions === 'backward' ||
      b.directions === 'forward_diagonal' ||
      b.directions === 'custom';

    if (b.kind === 'pawn_march') {
      lines.push(`  const f = ctx.color === 'w' ? -1 : 1;`);
      lines.push(`  ctx.addStep(f, 0, 'empty_only');`);
      lines.push(`  if (!ctx.hasMoved && ctx.isEmpty(ctx.row + f, ctx.col)) {`);
      lines.push(`    ctx.addStep(f * 2, 0, 'empty_only');`);
      lines.push(`  }`);
      lines.push(`  ctx.addStep(f, -1, 'capture_only');`);
      lines.push(`  ctx.addStep(f, 1, 'capture_only');`);
      continue;
    }

    if (b.kind === 'berolina') {
      lines.push(`  const f = ctx.color === 'w' ? -1 : 1;`);
      lines.push(`  ctx.addStep(f, -1, 'empty_only');`);
      lines.push(`  ctx.addStep(f, 1, 'empty_only');`);
      lines.push(`  if (!ctx.hasMoved) {`);
      lines.push(`    if (ctx.isEmpty(ctx.row + f, ctx.col - 1)) ctx.addStep(f * 2, -2, 'empty_only');`);
      lines.push(`    if (ctx.isEmpty(ctx.row + f, ctx.col + 1)) ctx.addStep(f * 2, 2, 'empty_only');`);
      lines.push(`  }`);
      lines.push(`  ctx.addStep(f, 0, 'capture_only');`);
      continue;
    }

    if (b.kind === 'edge_slide') {
      lines.push(`  if (ctx.onEdge) {`);
      lines.push(`    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) { ctx.addSlide(dr, dc, ${rangeStr}, ${condStr}); }`);
      lines.push(`  }`);
      continue;
    }

    if (b.kind === 'royal_escort') {
      lines.push(`  if (ctx.royalRow >= 0 && ctx.distance(ctx.row, ctx.col, ctx.royalRow, ctx.royalCol) <= ${Math.max(1, b.maxRange || 2)}) {`);
      lines.push(`    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]) { ctx.addStep(dr, dc, ${condStr}); }`);
      lines.push(`  }`);
      continue;
    }

    if (b.kind === 'conditional_leap') {
      lines.push(`  if (ctx.onCenter || ctx.materialDiff < 0) {`);
      lines.push(`    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) { ctx.addLeap(dr, dc, ${condStr}); }`);
      lines.push(`  }`);
      continue;
    }

    if (b.kind === 'crooked_slide') {
      lines.push(`  const f = ctx.color === 'w' ? -1 : 1;`);
      lines.push(`  const lim = ${b.maxRange <= 0 ? 4 : b.maxRange};`);
      lines.push(`  for (let s = 1; s <= lim; s++) {`);
      lines.push(`    const dc = s % 2 === 1 ? 1 : -1;`);
      lines.push(`    ctx.addStep(f * s, s % 2 === 1 ? 1 : 0, ${condStr});`);
      lines.push(`    ctx.addStep(f * s, -dc, ${condStr});`);
      lines.push(`  }`);
      continue;
    }

    if (isDirectional) {
      lines.push(`  const dir = ctx.color === 'w' ? 1 : -1;`);
    }

    const vecPairs = vectors
      .map(([dr, dc]) => `[${isDirectional ? `(${dr}) * dir` : dr}, ${dc}]`)
      .join(', ');

    lines.push(`  for (const [dr, dc] of [${vecPairs}]) {`);
    if (b.kind === 'slide') {
      lines.push(`    ctx.addSlide(dr, dc, ${rangeStr}, ${condStr});`);
    } else if (b.kind === 'leap') {
      lines.push(`    ctx.addLeap(dr, dc, ${condStr});`);
    } else if (b.kind === 'step') {
      lines.push(`    ctx.addStep(dr, dc, ${condStr});`);
    } else if (b.kind === 'cannon_hop') {
      lines.push(`    ctx.addHop(dr, dc, ${rangeStr});`);
    } else if (b.kind === 'grasshopper' || b.kind === 'diagonal_hop') {
      lines.push(`    ctx.addGrasshopper(dr, dc, ${rangeStr});`);
    } else if (b.kind === 'nightrider') {
      lines.push(`    ctx.addNightrider(dr, dc, ${rangeStr});`);
    } else if (b.kind === 'ranged_strike') {
      lines.push(`    ctx.addRanged(dr, dc, ${rangeStr || 3});`);
    } else if (b.kind === 'swap_ally') {
      lines.push(`    ctx.addSwap(dr, dc, ${rangeStr || 3});`);
    } else if (b.kind === 'trample') {
      lines.push(`    ctx.addTrample(dr, dc, ${rangeStr || 4});`);
    }
    lines.push(`  }`);
  }

  if (piece.abilities.length > 0) {
    lines.push(`  // Habilidades activas: ${piece.abilities.join(', ')}`);
  }

  if (piece.abilities.includes('ranged_shot') && !activeBlocks.some((b) => b.kind === 'ranged_strike')) {
    lines.push(`  // Disparo a distancia ortogonal (hasta 3 casillas sin moverse)`);
    lines.push(`  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {`);
    lines.push(`    ctx.addRanged(dr, dc, 3);`);
    lines.push(`  }`);
  }

  if (piece.abilities.includes('swap_ally') && !activeBlocks.some((b) => b.kind === 'swap_ally')) {
    lines.push(`  // Transposición con aliado cercano (radio 2)`);
    lines.push(`  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]) {`);
    lines.push(`    ctx.addSwap(dr, dc, 2);`);
    lines.push(`  }`);
  }

  lines.push(`}`);
  return lines.join('\n');
}

// ============================================================================
// Deterministic Pure-TS Sandboxed JS Interpreter (Zero eval / Zero DOM)
// ============================================================================

type TokenType =
  | 'num'
  | 'str'
  | 'id'
  | 'kw'
  | 'op'
  | 'punc'
  | 'eof';

interface Token {
  type: TokenType;
  val: string;
}

const KEYWORDS = new Set([
  'function',
  'const',
  'let',
  'var',
  'if',
  'else',
  'for',
  'of',
  'while',
  'return',
  'break',
  'continue',
  'true',
  'false',
  'null',
  'undefined',
]);

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch;
      i++;
      let s = '';
      while (i < n && src[i] !== q) {
        if (src[i] === '\\' && i + 1 < n) {
          i++;
          s += src[i];
        } else {
          s += src[i];
        }
        i++;
      }
      i++;
      tokens.push({ type: 'str', val: s });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let num = '';
      while (i < n && /[0-9.]/.test(src[i])) {
        num += src[i++];
      }
      tokens.push({ type: 'num', val: num });
      continue;
    }
    if (/[a-zA-Z_$]/.test(ch)) {
      let id = '';
      while (i < n && /[a-zA-Z0-9_$]/.test(src[i])) {
        id += src[i++];
      }
      tokens.push({ type: KEYWORDS.has(id) ? 'kw' : 'id', val: id });
      continue;
    }
    const three = src.slice(i, i + 3);
    if (three === '===' || three === '!==') {
      tokens.push({ type: 'op', val: three });
      i += 3;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '=>'].includes(two)) {
      tokens.push({ type: 'op', val: two });
      i += 2;
      continue;
    }
    if ('+-*/%<>=!?:'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i++;
      continue;
    }
    if ('(){}[],.;'.includes(ch)) {
      tokens.push({ type: 'punc', val: ch });
      i++;
      continue;
    }
    throw new Error(`Carácter no reconocido: "${ch}"`);
  }
  tokens.push({ type: 'eof', val: '' });
  return tokens;
}

type Stmt =
  | { type: 'block'; body: Stmt[] }
  | { type: 'var'; names: string[]; isArrayDestruct?: boolean; init: Expr | null }
  | { type: 'fn'; name: string; params: string[]; body: Stmt[] }
  | { type: 'if'; test: Expr; cons: Stmt; alt: Stmt | null }
  | { type: 'for'; init: Stmt | null; test: Expr | null; update: Expr | null; body: Stmt }
  | { type: 'for_of'; names: string[]; isArrayDestruct: boolean; iter: Expr; body: Stmt }
  | { type: 'while'; test: Expr; body: Stmt }
  | { type: 'return'; arg: Expr | null }
  | { type: 'break' }
  | { type: 'continue' }
  | { type: 'expr'; expr: Expr };

type Expr =
  | { type: 'lit'; value: any }
  | { type: 'id'; name: string }
  | { type: 'arr'; elements: Expr[] }
  | { type: 'obj'; props: { key: string; value: Expr }[] }
  | { type: 'member'; obj: Expr; prop: Expr; computed: boolean }
  | { type: 'call'; callee: Expr; args: Expr[] }
  | { type: 'unary'; op: string; arg: Expr }
  | { type: 'update'; op: string; arg: Expr; prefix: boolean }
  | { type: 'binary'; op: string; left: Expr; right: Expr }
  | { type: 'assign'; op: string; left: Expr; right: Expr }
  | { type: 'cond'; test: Expr; cons: Expr; alt: Expr }
  | { type: 'arrow'; params: string[]; body: Stmt[] | Expr };

class Parser {
  private pos = 0;
  private tokens: Token[];
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[this.pos + offset] || { type: 'eof', val: '' };
  }

  private next(): Token {
    return this.tokens[this.pos++] || { type: 'eof', val: '' };
  }

  private match(type: TokenType, val?: string): boolean {
    const t = this.peek();
    if (t.type !== type) return false;
    if (val !== undefined && t.val !== val) return false;
    this.pos++;
    return true;
  }

  private expect(type: TokenType, val?: string): Token {
    const t = this.peek();
    if (t.type !== type || (val !== undefined && t.val !== val)) {
      throw new Error(`Se esperaba "${val || type}" pero se encontró "${t.val || t.type}"`);
    }
    return this.next();
  }

  parseProgram(): Stmt[] {
    const body: Stmt[] = [];
    while (this.peek().type !== 'eof') {
      body.push(this.parseStmt());
    }
    return body;
  }

  private parseStmt(): Stmt {
    const t = this.peek();
    if (t.type === 'punc' && t.val === '{') return this.parseBlock();
    if (t.type === 'kw' && t.val === 'function') return this.parseFn();
    if (t.type === 'kw' && (t.val === 'const' || t.val === 'let' || t.val === 'var')) {
      return this.parseVar();
    }
    if (t.type === 'kw' && t.val === 'if') return this.parseIf();
    if (t.type === 'kw' && t.val === 'for') return this.parseFor();
    if (t.type === 'kw' && t.val === 'while') return this.parseWhile();
    if (t.type === 'kw' && t.val === 'return') {
      this.next();
      let arg: Expr | null = null;
      if (!(this.peek().type === 'punc' && (this.peek().val === ';' || this.peek().val === '}'))) {
        arg = this.parseExpr();
      }
      this.match('punc', ';');
      return { type: 'return', arg };
    }
    if (t.type === 'kw' && t.val === 'break') {
      this.next();
      this.match('punc', ';');
      return { type: 'break' };
    }
    if (t.type === 'kw' && t.val === 'continue') {
      this.next();
      this.match('punc', ';');
      return { type: 'continue' };
    }
    if (t.type === 'punc' && t.val === ';') {
      this.next();
      return { type: 'block', body: [] };
    }
    const expr = this.parseExpr();
    this.match('punc', ';');
    return { type: 'expr', expr };
  }

  private parseBlock(): Stmt {
    this.expect('punc', '{');
    const body: Stmt[] = [];
    while (!(this.peek().type === 'punc' && this.peek().val === '}') && this.peek().type !== 'eof') {
      body.push(this.parseStmt());
    }
    this.expect('punc', '}');
    return { type: 'block', body };
  }

  private parseFn(): Stmt {
    this.expect('kw', 'function');
    const name = this.expect('id').val;
    this.expect('punc', '(');
    const params: string[] = [];
    while (!(this.peek().type === 'punc' && this.peek().val === ')')) {
      params.push(this.expect('id').val);
      if (!this.match('punc', ',')) break;
    }
    this.expect('punc', ')');
    const block = this.parseBlock() as { type: 'block'; body: Stmt[] };
    return { type: 'fn', name, params, body: block.body };
  }

  private parseVar(consumeSemicolon = true): Stmt {
    this.next();
    let isArrayDestruct = false;
    const names: string[] = [];
    if (this.match('punc', '[')) {
      isArrayDestruct = true;
      while (!(this.peek().type === 'punc' && this.peek().val === ']')) {
        names.push(this.expect('id').val);
        if (!this.match('punc', ',')) break;
      }
      this.expect('punc', ']');
    } else {
      names.push(this.expect('id').val);
    }
    let init: Expr | null = null;
    if (this.match('op', '=')) {
      init = this.parseExpr();
    }
    if (consumeSemicolon) this.match('punc', ';');
    return { type: 'var', names, isArrayDestruct, init };
  }

  private parseIf(): Stmt {
    this.expect('kw', 'if');
    this.expect('punc', '(');
    const test = this.parseExpr();
    this.expect('punc', ')');
    const cons = this.parseStmt();
    let alt: Stmt | null = null;
    if (this.match('kw', 'else')) {
      alt = this.parseStmt();
    }
    return { type: 'if', test, cons, alt };
  }

  private parseFor(): Stmt {
    this.expect('kw', 'for');
    this.expect('punc', '(');
    // Check for..of
    const savePos = this.pos;
    if (this.peek().type === 'kw' && (this.peek().val === 'const' || this.peek().val === 'let' || this.peek().val === 'var')) {
      this.next();
      const names: string[] = [];
      let isArrayDestruct = false;
      if (this.match('punc', '[')) {
        isArrayDestruct = true;
        while (!(this.peek().type === 'punc' && this.peek().val === ']')) {
          names.push(this.expect('id').val);
          if (!this.match('punc', ',')) break;
        }
        this.expect('punc', ']');
      } else if (this.peek().type === 'id') {
        names.push(this.next().val);
      }
      if (this.match('kw', 'of')) {
        const iter = this.parseExpr();
        this.expect('punc', ')');
        const body = this.parseStmt();
        return { type: 'for_of', names, isArrayDestruct, iter, body };
      }
      this.pos = savePos;
    }

    let init: Stmt | null = null;
    if (!(this.peek().type === 'punc' && this.peek().val === ';')) {
      if (this.peek().type === 'kw' && (this.peek().val === 'const' || this.peek().val === 'let' || this.peek().val === 'var')) {
        init = this.parseVar(false);
      } else {
        init = { type: 'expr', expr: this.parseExpr() };
      }
    }
    this.expect('punc', ';');
    let test: Expr | null = null;
    if (!(this.peek().type === 'punc' && this.peek().val === ';')) {
      test = this.parseExpr();
    }
    this.expect('punc', ';');
    let update: Expr | null = null;
    if (!(this.peek().type === 'punc' && this.peek().val === ')')) {
      update = this.parseExpr();
    }
    this.expect('punc', ')');
    const body = this.parseStmt();
    return { type: 'for', init, test, update, body };
  }

  private parseWhile(): Stmt {
    this.expect('kw', 'while');
    this.expect('punc', '(');
    const test = this.parseExpr();
    this.expect('punc', ')');
    const body = this.parseStmt();
    return { type: 'while', test, body };
  }

  private parseExpr(): Expr {
    return this.parseAssign();
  }

  private parseAssign(): Expr {
    const left = this.parseCond();
    const t = this.peek();
    if (t.type === 'op' && ['=', '+=', '-=', '*='].includes(t.val)) {
      this.next();
      const right = this.parseAssign();
      return { type: 'assign', op: t.val, left, right };
    }
    return left;
  }

  private parseCond(): Expr {
    const test = this.parseOr();
    if (this.match('op', '?')) {
      const cons = this.parseAssign();
      this.expect('op', ':');
      const alt = this.parseAssign();
      return { type: 'cond', test, cons, alt };
    }
    return test;
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.match('op', '||')) {
      left = { type: 'binary', op: '||', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseEq();
    while (this.match('op', '&&')) {
      left = { type: 'binary', op: '&&', left, right: this.parseEq() };
    }
    return left;
  }

  private parseEq(): Expr {
    let left = this.parseRel();
    while (this.peek().type === 'op' && ['===', '!==', '==', '!='].includes(this.peek().val)) {
      const op = this.next().val;
      left = { type: 'binary', op, left, right: this.parseRel() };
    }
    return left;
  }

  private parseRel(): Expr {
    let left = this.parseAdd();
    while (this.peek().type === 'op' && ['<', '<=', '>', '>='].includes(this.peek().val)) {
      const op = this.next().val;
      left = { type: 'binary', op, left, right: this.parseAdd() };
    }
    return left;
  }

  private parseAdd(): Expr {
    let left = this.parseMul();
    while (this.peek().type === 'op' && (this.peek().val === '+' || this.peek().val === '-')) {
      const op = this.next().val;
      left = { type: 'binary', op, left, right: this.parseMul() };
    }
    return left;
  }

  private parseMul(): Expr {
    let left = this.parseUnary();
    while (this.peek().type === 'op' && ['*', '/', '%'].includes(this.peek().val)) {
      const op = this.next().val;
      left = { type: 'binary', op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): Expr {
    if (this.peek().type === 'op' && ['!', '-', '+'].includes(this.peek().val)) {
      const op = this.next().val;
      return { type: 'unary', op, arg: this.parseUnary() };
    }
    if (this.peek().type === 'op' && (this.peek().val === '++' || this.peek().val === '--')) {
      const op = this.next().val;
      return { type: 'update', op, arg: this.parsePostfix(), prefix: true };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();
    while (true) {
      if (this.match('punc', '.')) {
        const propName = this.expect('id').val;
        expr = { type: 'member', obj: expr, prop: { type: 'lit', value: propName }, computed: false };
      } else if (this.match('punc', '[')) {
        const prop = this.parseExpr();
        this.expect('punc', ']');
        expr = { type: 'member', obj: expr, prop, computed: true };
      } else if (this.match('punc', '(')) {
        const args: Expr[] = [];
        while (!(this.peek().type === 'punc' && this.peek().val === ')')) {
          args.push(this.parseExpr());
          if (!this.match('punc', ',')) break;
        }
        this.expect('punc', ')');
        expr = { type: 'call', callee: expr, args };
      } else if (this.peek().type === 'op' && (this.peek().val === '++' || this.peek().val === '--')) {
        const op = this.next().val;
        expr = { type: 'update', op, arg: expr, prefix: false };
      } else {
        break;
      }
    }
    return expr;
  }

  private parsePrimary(): Expr {
    const t = this.peek();
    if (t.type === 'num') {
      this.next();
      return { type: 'lit', value: Number(t.val) };
    }
    if (t.type === 'str') {
      this.next();
      return { type: 'lit', value: t.val };
    }
    if (t.type === 'kw') {
      if (t.val === 'true') { this.next(); return { type: 'lit', value: true }; }
      if (t.val === 'false') { this.next(); return { type: 'lit', value: false }; }
      if (t.val === 'null') { this.next(); return { type: 'lit', value: null }; }
      if (t.val === 'undefined') { this.next(); return { type: 'lit', value: undefined }; }
    }
    if (t.type === 'id') {
      const id = this.next().val;
      if (this.match('op', '=>')) {
        const body = this.peek().val === '{' ? (this.parseBlock() as { type: 'block'; body: Stmt[] }).body : this.parseAssign();
        return { type: 'arrow', params: [id], body };
      }
      return { type: 'id', name: id };
    }
    if (this.match('punc', '[')) {
      const elements: Expr[] = [];
      while (!(this.peek().type === 'punc' && this.peek().val === ']')) {
        elements.push(this.parseExpr());
        if (!this.match('punc', ',')) break;
      }
      this.expect('punc', ']');
      return { type: 'arr', elements };
    }
    if (this.match('punc', '{')) {
      const props: { key: string; value: Expr }[] = [];
      while (!(this.peek().type === 'punc' && this.peek().val === '}')) {
        const kTok = this.next();
        const key = kTok.val;
        if (this.match('op', ':') || this.match('punc', ':')) {
          props.push({ key, value: this.parseExpr() });
        } else {
          props.push({ key, value: { type: 'id', name: key } });
        }
        if (!this.match('punc', ',')) break;
      }
      this.expect('punc', '}');
      return { type: 'obj', props };
    }
    if (this.match('punc', '(')) {
      // Check arrow fn () => ... or (a, b) => ...
      const save = this.pos;
      const params: string[] = [];
      let isParams = true;
      if (!(this.peek().type === 'punc' && this.peek().val === ')')) {
        while (this.peek().type === 'id') {
          params.push(this.next().val);
          if (!this.match('punc', ',')) break;
        }
      }
      if (this.match('punc', ')') && this.match('op', '=>')) {
        const body = this.peek().val === '{' ? (this.parseBlock() as { type: 'block'; body: Stmt[] }).body : this.parseAssign();
        return { type: 'arrow', params, body };
      }
      isParams = false;
      if (!isParams) this.pos = save;
      const expr = this.parseExpr();
      this.expect('punc', ')');
      return expr;
    }
    throw new Error(`Token inesperado "${t.val || t.type}"`);
  }
}

type Signal =
  | { kind: 'return'; value: any }
  | { kind: 'break' }
  | { kind: 'continue' }
  | null;

interface Env {
  vars: Map<string, any>;
  parent: Env | null;
}

function getVar(env: Env, name: string): any {
  let cur: Env | null = env;
  while (cur) {
    if (cur.vars.has(name)) return cur.vars.get(name);
    cur = cur.parent;
  }
  return undefined;
}

function setVar(env: Env, name: string, val: any): void {
  let cur: Env | null = env;
  while (cur) {
    if (cur.vars.has(name)) {
      cur.vars.set(name, val);
      return;
    }
    cur = cur.parent;
  }
  env.vars.set(name, val);
}

const MAX_STEPS = 3000;

export function validateJsSyntax(jsCode: string): { valid: boolean; error?: string } {
  try {
    const tokens = tokenize(jsCode);
    const parser = new Parser(tokens);
    parser.parseProgram();
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function evaluatePieceJs(
  jsCode: string,
  boardCtx: SandboxBoardContext
): { moves: CandidateMove[]; error?: string } {
  const moves: CandidateMove[] = [];
  const seen = new Set<string>();

  const pushMove = (r: number, c: number, action: SpecialMoveAction) => {
    if (!boardCtx.inBounds(r, c) || boardCtx.isVoid(r, c)) return;
    if (r === boardCtx.row && c === boardCtx.col) return;
    const key = `${r},${c},${action}`;
    if (seen.has(key)) return;
    seen.add(key);
    moves.push({ toRow: r, toCol: c, action });
  };

  const checkCond = (r: number, c: number, cond: BlockCondition = 'always'): boolean => {
    if (!boardCtx.inBounds(r, c) || boardCtx.isVoid(r, c)) return false;
    if (cond === 'empty_only') return boardCtx.isEmpty(r, c);
    if (cond === 'capture_only') return boardCtx.isEnemy(r, c) && !boardCtx.isSanctuary(r, c);
    if (cond === 'first_move_only') return !boardCtx.hasMoved;
    if (cond === 'on_special_tile') return boardCtx.tileAt(boardCtx.row, boardCtx.col) !== 'normal';
    if (cond === 'after_move_3') return boardCtx.turnNumber >= 3;
    if (cond === 'low_material') return boardCtx.materialDiff < 0;
    if (cond === 'enemy_adjacent') {
      for (const [ar, ac] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]) {
        if (boardCtx.isEnemy(boardCtx.row + ar, boardCtx.col + ac)) return true;
      }
      return false;
    }
    return true;
  };

  const apiCtx = {
    row: boardCtx.row,
    col: boardCtx.col,
    width: boardCtx.width,
    height: boardCtx.height,
    color: boardCtx.color,
    hasMoved: boardCtx.hasMoved,
    turnNumber: boardCtx.turnNumber,
    enemyCount: boardCtx.enemyCount,
    allyCount: boardCtx.allyCount,
    capturedCount: boardCtx.capturedCount,
    materialDiff: boardCtx.materialDiff,
    onBackRank: boardCtx.onBackRank,
    onCenter: boardCtx.onCenter,
    onEdge: boardCtx.onEdge,
    tileType: boardCtx.tileType,
    royalRow: boardCtx.royalRow,
    royalCol: boardCtx.royalCol,
    distance: (r1: number, c1: number, r2: number, c2: number) => boardCtx.distance(r1, c1, r2, c2),
    hasShield: (r: number, c: number) => boardCtx.hasShield(r, c),
    isFrozen: (r: number, c: number) => boardCtx.isFrozen(r, c),
    pieceValue: (r: number, c: number) => boardCtx.pieceValue(r, c),
    inBounds: (r: number, c: number) => boardCtx.inBounds(r, c),
    isEmpty: (r: number, c: number) => boardCtx.isEmpty(r, c),
    isEnemy: (r: number, c: number) => boardCtx.isEnemy(r, c),
    isAlly: (r: number, c: number) => boardCtx.isAlly(r, c),
    isVoid: (r: number, c: number) => boardCtx.isVoid(r, c),
    isSanctuary: (r: number, c: number) => boardCtx.isSanctuary(r, c),
    tileAt: (r: number, c: number) => boardCtx.tileAt(r, c),
    pieceAt: (r: number, c: number) => boardCtx.pieceAt(r, c),
    addMoveTo: (r: number, c: number, action: SpecialMoveAction = 'normal') => {
      if (action === 'ranged_shot') {
        if (boardCtx.isEnemy(r, c) && !boardCtx.isSanctuary(r, c)) pushMove(r, c, 'ranged_shot');
      } else if (action === 'swap') {
        if (boardCtx.isAlly(r, c)) pushMove(r, c, 'swap');
      } else if (boardCtx.isEmpty(r, c)) {
        pushMove(r, c, 'normal');
      } else if (boardCtx.isEnemy(r, c) && !boardCtx.isSanctuary(r, c)) {
        pushMove(r, c, 'capture');
      }
    },
    addStep: (dr: number, dc: number, cond: BlockCondition = 'always') => {
      const nr = boardCtx.row + dr;
      const nc = boardCtx.col + dc;
      if (!checkCond(nr, nc, cond)) return;
      if (boardCtx.isEmpty(nr, nc)) pushMove(nr, nc, 'normal');
      else if (boardCtx.isEnemy(nr, nc) && !boardCtx.isSanctuary(nr, nc)) pushMove(nr, nc, 'capture');
    },
    addLeap: (dr: number, dc: number, cond: BlockCondition = 'always') => {
      const nr = boardCtx.row + dr;
      const nc = boardCtx.col + dc;
      if (!checkCond(nr, nc, cond)) return;
      if (boardCtx.isEmpty(nr, nc)) pushMove(nr, nc, 'normal');
      else if (boardCtx.isEnemy(nr, nc) && !boardCtx.isSanctuary(nr, nc)) pushMove(nr, nc, 'capture');
    },
    addSlide: (dr: number, dc: number, maxDist = 0, cond: BlockCondition = 'always') => {
      if (dr === 0 && dc === 0) return;
      if (cond === 'first_move_only' && boardCtx.hasMoved) return;
      if (cond === 'on_special_tile' && boardCtx.tileAt(boardCtx.row, boardCtx.col) === 'normal') return;
      const limit = maxDist <= 0 ? Math.max(boardCtx.width, boardCtx.height) : maxDist;
      for (let step = 1; step <= limit; step++) {
        const nr = boardCtx.row + dr * step;
        const nc = boardCtx.col + dc * step;
        if (!boardCtx.inBounds(nr, nc) || boardCtx.isVoid(nr, nc)) break;
        if (boardCtx.isEmpty(nr, nc)) {
          if (cond !== 'capture_only') pushMove(nr, nc, 'normal');
        } else if (boardCtx.isAlly(nr, nc)) {
          break;
        } else if (boardCtx.isEnemy(nr, nc)) {
          if (cond !== 'empty_only' && !boardCtx.isSanctuary(nr, nc)) {
            pushMove(nr, nc, 'capture');
          }
          break;
        }
      }
    },
    addHop: (dr: number, dc: number, maxDist = 0) => {
      if (dr === 0 && dc === 0) return;
      const limit = maxDist <= 0 ? Math.max(boardCtx.width, boardCtx.height) : maxDist;
      let screenFound = false;
      for (let step = 1; step <= limit; step++) {
        const nr = boardCtx.row + dr * step;
        const nc = boardCtx.col + dc * step;
        if (!boardCtx.inBounds(nr, nc) || boardCtx.isVoid(nr, nc)) break;
        if (!screenFound) {
          if (boardCtx.isEmpty(nr, nc)) {
            pushMove(nr, nc, 'normal');
          } else {
            screenFound = true;
          }
        } else {
          if (!boardCtx.isEmpty(nr, nc)) {
            if (boardCtx.isEnemy(nr, nc) && !boardCtx.isSanctuary(nr, nc)) {
              pushMove(nr, nc, 'capture');
            }
            break;
          }
        }
      }
    },
    addGrasshopper: (dr: number, dc: number, maxDist = 0) => {
      if (dr === 0 && dc === 0) return;
      const limit = maxDist <= 0 ? Math.max(boardCtx.width, boardCtx.height) : maxDist;
      for (let step = 1; step < limit; step++) {
        const nr = boardCtx.row + dr * step;
        const nc = boardCtx.col + dc * step;
        if (!boardCtx.inBounds(nr, nc) || boardCtx.isVoid(nr, nc)) break;
        if (!boardCtx.isEmpty(nr, nc)) {
          const lr = nr + dr;
          const lc = nc + dc;
          if (boardCtx.inBounds(lr, lc) && !boardCtx.isVoid(lr, lc)) {
            if (boardCtx.isEmpty(lr, lc)) pushMove(lr, lc, 'normal');
            else if (boardCtx.isEnemy(lr, lc) && !boardCtx.isSanctuary(lr, lc)) pushMove(lr, lc, 'capture');
          }
          break;
        }
      }
    },
    addNightrider: (dr: number, dc: number, maxDist = 0) => {
      if (dr === 0 && dc === 0) return;
      const limit = maxDist <= 0 ? Math.max(boardCtx.width, boardCtx.height) : maxDist;
      for (let step = 1; step <= limit; step++) {
        const nr = boardCtx.row + dr * step;
        const nc = boardCtx.col + dc * step;
        if (!boardCtx.inBounds(nr, nc) || boardCtx.isVoid(nr, nc)) break;
        if (boardCtx.isEmpty(nr, nc)) {
          pushMove(nr, nc, 'normal');
        } else if (boardCtx.isAlly(nr, nc)) {
          break;
        } else if (boardCtx.isEnemy(nr, nc)) {
          if (!boardCtx.isSanctuary(nr, nc)) pushMove(nr, nc, 'capture');
          break;
        }
      }
    },
    addRanged: (dr: number, dc: number, maxDist = 3) => {
      if (dr === 0 && dc === 0) return;
      const limit = maxDist <= 0 ? 3 : maxDist;
      for (let step = 1; step <= limit; step++) {
        const nr = boardCtx.row + dr * step;
        const nc = boardCtx.col + dc * step;
        if (!boardCtx.inBounds(nr, nc) || boardCtx.isVoid(nr, nc)) break;
        if (boardCtx.isEnemy(nr, nc) && !boardCtx.isSanctuary(nr, nc)) {
          pushMove(nr, nc, 'ranged_shot');
          break;
        }
      }
    },
    addSwap: (dr: number, dc: number, maxDist = 2) => {
      if (dr === 0 && dc === 0) return;
      const limit = maxDist <= 0 ? 2 : maxDist;
      for (let step = 1; step <= limit; step++) {
        const nr = boardCtx.row + dr * step;
        const nc = boardCtx.col + dc * step;
        if (!boardCtx.inBounds(nr, nc) || boardCtx.isVoid(nr, nc)) break;
        if (boardCtx.isAlly(nr, nc)) {
          pushMove(nr, nc, 'swap');
        }
      }
    },
    addTrample: (dr: number, dc: number, maxDist = 4) => {
      if (dr === 0 && dc === 0) return;
      const limit = maxDist <= 0 ? Math.max(boardCtx.width, boardCtx.height) : maxDist;
      let jumpedEnemy = false;
      for (let step = 1; step <= limit; step++) {
        const nr = boardCtx.row + dr * step;
        const nc = boardCtx.col + dc * step;
        if (!boardCtx.inBounds(nr, nc) || boardCtx.isVoid(nr, nc)) break;
        if (boardCtx.isEmpty(nr, nc)) {
          pushMove(nr, nc, 'normal');
        } else if (boardCtx.isAlly(nr, nc)) {
          break;
        } else if (boardCtx.isEnemy(nr, nc)) {
          if (!boardCtx.isSanctuary(nr, nc)) pushMove(nr, nc, 'capture');
          if (!jumpedEnemy) {
            jumpedEnemy = true;
          } else {
            break;
          }
        }
      }
    },
  };

  try {
    const tokens = tokenize(jsCode);
    const stmts = new Parser(tokens).parseProgram();
    let steps = 0;

    const rootEnv: Env = {
      vars: new Map<string, any>([
        ['ctx', apiCtx],
        ['Math', Math],
      ]),
      parent: null,
    };

    const tick = () => {
      steps++;
      if (steps > MAX_STEPS) {
        throw new Error(`Límite de ${MAX_STEPS} operaciones excedido (posible bucle infinito)`);
      }
    };

    const callCallable = (fn: any, args: any[]): any => {
      if (typeof fn === 'function') return fn(...args);
      if (fn && fn.__isSandboxFn) {
        const fnEnv: Env = { vars: new Map(), parent: fn.closure };
        for (let i = 0; i < fn.params.length; i++) {
          fnEnv.vars.set(fn.params[i], args[i]);
        }
        if (Array.isArray(fn.body)) {
          const sig = execBlock(fn.body, fnEnv);
          if (sig?.kind === 'return') return sig.value;
          return undefined;
        }
        return evalExpr(fn.body, fnEnv);
      }
      throw new Error('El valor no es una función ejecutable');
    };

    const evalExpr = (e: Expr, env: Env): any => {
      tick();
      switch (e.type) {
        case 'lit':
          return e.value;
        case 'id':
          return getVar(env, e.name);
        case 'arr':
          return e.elements.map((el) => evalExpr(el, env));
        case 'obj': {
          const obj: Record<string, any> = {};
          for (const p of e.props) obj[p.key] = evalExpr(p.value, env);
          return obj;
        }
        case 'member': {
          const obj = evalExpr(e.obj, env);
          const prop = e.computed ? evalExpr(e.prop, env) : (e.prop as { type: 'lit'; value: any }).value;
          if (obj == null || prop === '__proto__' || prop === 'constructor' || prop === 'prototype') {
            return undefined;
          }
          const val = obj[prop];
          if (typeof val === 'function') return val.bind(obj);
          return val;
        }
        case 'call': {
          if (e.callee.type === 'member') {
            const obj = evalExpr(e.callee.obj, env);
            const prop = e.callee.computed
              ? evalExpr(e.callee.prop, env)
              : (e.callee.prop as { type: 'lit'; value: any }).value;
            if (prop === '__proto__' || prop === 'constructor' || prop === 'prototype') {
              throw new Error('Acceso denegado');
            }
            const args = e.args.map((a) => evalExpr(a, env));
            if (Array.isArray(obj)) {
              if (prop === 'push') return obj.push(...args);
              if (prop === 'includes') return obj.includes(args[0]);
              if (prop === 'map') return obj.map((item, idx) => callCallable(args[0], [item, idx]));
              if (prop === 'filter') return obj.filter((item, idx) => callCallable(args[0], [item, idx]));
              if (prop === 'forEach') { obj.forEach((item, idx) => callCallable(args[0], [item, idx])); return undefined; }
            }
            const fn = obj?.[prop];
            if (typeof fn === 'function') return fn.apply(obj, args);
            return callCallable(fn, args);
          }
          const callee = evalExpr(e.callee, env);
          const args = e.args.map((a) => evalExpr(a, env));
          return callCallable(callee, args);
        }
        case 'unary': {
          const v = evalExpr(e.arg, env);
          if (e.op === '!') return !v;
          if (e.op === '-') return -v;
          if (e.op === '+') return +v;
          return v;
        }
        case 'update': {
          if (e.arg.type !== 'id') throw new Error('Actualización inválida');
          const cur = Number(getVar(env, e.arg.name) ?? 0);
          const next = e.op === '++' ? cur + 1 : cur - 1;
          setVar(env, e.arg.name, next);
          return e.prefix ? next : cur;
        }
        case 'binary': {
          if (e.op === '&&') return evalExpr(e.left, env) && evalExpr(e.right, env);
          if (e.op === '||') return evalExpr(e.left, env) || evalExpr(e.right, env);
          const l = evalExpr(e.left, env);
          const r = evalExpr(e.right, env);
          switch (e.op) {
            case '+': return l + r;
            case '-': return l - r;
            case '*': return l * r;
            case '/': return r === 0 ? 0 : l / r;
            case '%': return r === 0 ? 0 : l % r;
            case '===': return l === r;
            case '!==': return l !== r;
            case '==': return l == r;
            case '!=': return l != r;
            case '<': return l < r;
            case '<=': return l <= r;
            case '>': return l > r;
            case '>=': return l >= r;
            default: return undefined;
          }
        }
        case 'assign': {
          const rval = evalExpr(e.right, env);
          if (e.left.type === 'id') {
            const cur = getVar(env, e.left.name);
            const next =
              e.op === '=' ? rval : e.op === '+=' ? cur + rval : e.op === '-=' ? cur - rval : cur * rval;
            setVar(env, e.left.name, next);
            return next;
          }
          if (e.left.type === 'member') {
            const obj = evalExpr(e.left.obj, env);
            const prop = e.left.computed
              ? evalExpr(e.left.prop, env)
              : (e.left.prop as { type: 'lit'; value: any }).value;
            if (obj && prop !== '__proto__' && prop !== 'constructor' && prop !== 'prototype') {
              obj[prop] = rval;
            }
            return rval;
          }
          throw new Error('Asignación inválida');
        }
        case 'cond':
          return evalExpr(e.test, env) ? evalExpr(e.cons, env) : evalExpr(e.alt, env);
        case 'arrow':
          return { __isSandboxFn: true, params: e.params, body: e.body, closure: env };
      }
    };

    const execStmt = (s: Stmt, env: Env): Signal => {
      tick();
      switch (s.type) {
        case 'block':
          return execBlock(s.body, { vars: new Map(), parent: env });
        case 'var': {
          const val = s.init ? evalExpr(s.init, env) : undefined;
          if (s.isArrayDestruct && Array.isArray(val)) {
            s.names.forEach((n, idx) => env.vars.set(n, val[idx]));
          } else {
            env.vars.set(s.names[0], val);
          }
          return null;
        }
        case 'fn':
          env.vars.set(s.name, { __isSandboxFn: true, params: s.params, body: s.body, closure: env });
          return null;
        case 'if':
          if (evalExpr(s.test, env)) return execStmt(s.cons, env);
          if (s.alt) return execStmt(s.alt, env);
          return null;
        case 'for': {
          const loopEnv: Env = { vars: new Map(), parent: env };
          if (s.init) execStmt(s.init, loopEnv);
          while (!s.test || evalExpr(s.test, loopEnv)) {
            const sig = execStmt(s.body, { vars: new Map(), parent: loopEnv });
            if (sig?.kind === 'return') return sig;
            if (sig?.kind === 'break') break;
            if (s.update) evalExpr(s.update, loopEnv);
          }
          return null;
        }
        case 'for_of': {
          const iterVal = evalExpr(s.iter, env);
          if (!Array.isArray(iterVal)) return null;
          for (const item of iterVal) {
            const iterEnv: Env = { vars: new Map(), parent: env };
            if (s.isArrayDestruct && Array.isArray(item)) {
              s.names.forEach((n, idx) => iterEnv.vars.set(n, item[idx]));
            } else {
              iterEnv.vars.set(s.names[0], item);
            }
            const sig = execStmt(s.body, iterEnv);
            if (sig?.kind === 'return') return sig;
            if (sig?.kind === 'break') break;
          }
          return null;
        }
        case 'while': {
          while (evalExpr(s.test, env)) {
            const sig = execStmt(s.body, { vars: new Map(), parent: env });
            if (sig?.kind === 'return') return sig;
            if (sig?.kind === 'break') break;
          }
          return null;
        }
        case 'return':
          return { kind: 'return', value: s.arg ? evalExpr(s.arg, env) : undefined };
        case 'break':
          return { kind: 'break' };
        case 'continue':
          return { kind: 'continue' };
        case 'expr':
          evalExpr(s.expr, env);
          return null;
      }
    };

    const execBlock = (list: Stmt[], env: Env): Signal => {
      for (const st of list) {
        const sig = execStmt(st, env);
        if (sig) return sig;
      }
      return null;
    };

    execBlock(stmts, rootEnv);
    const getMovesFn = rootEnv.vars.get('getMoves');
    if (getMovesFn) {
      callCallable(getMovesFn, [apiCtx]);
    }
    return { moves };
  } catch (err) {
    return {
      moves,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
