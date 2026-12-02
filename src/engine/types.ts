export type Color = 'w' | 'b';

export type PieceGlyph =
  | 'king'
  | 'queen'
  | 'rook'
  | 'bishop'
  | 'knight'
  | 'pawn'
  | 'archbishop'
  | 'chancellor'
  | 'cannon'
  | 'camel'
  | 'dragon'
  | 'wizard'
  | 'assassin'
  | 'sentinel'
  | 'valkyrie'
  | 'golem'
  | 'phoenix'
  | 'chronos'
  | 'paladin'
  | 'sniper'
  | 'titan'
  | 'pegasus'
  | 'hydra'
  | 'necromancer'
  | 'samurai'
  | 'sphinx'
  | 'jester'
  | 'monolith'
  | 'spider'
  | 'griffin';

export type BlockKind =
  | 'slide'
  | 'leap'
  | 'step'
  | 'pawn_march'
  | 'cannon_hop'
  | 'grasshopper'
  | 'nightrider'
  | 'berolina'
  | 'ranged_strike'
  | 'swap_ally'
  | 'trample'
  | 'crooked_slide'
  | 'edge_slide'
  | 'diagonal_hop'
  | 'royal_escort'
  | 'conditional_leap'
  | 'after_capture'
  | 'special_ability';

export type BlockCondition =
  | 'always'
  | 'empty_only'
  | 'capture_only'
  | 'first_move_only'
  | 'on_special_tile'
  | 'after_move_3'
  | 'low_material'
  | 'enemy_adjacent';

export type AfterCaptureEffectId =
  | 'explode_area'
  | 'convert_captured'
  | 'gain_shield'
  | 'extra_turn'
  | 'freeze_neighbors'
  | 'seismic_push'
  | 'morph_captured'
  | 'heal_allies'
  | 'lay_trap'
  | 'summon_ally'
  | 'retreat_origin'
  | 'scorch_void'
  | 'ricochet_leap'
  | 'stockpile_reserve'
  | 'strip_shields'
  | 'sanctify_square';

export type SpecialAbilityBlockId =
  | 'phase_allies'
  | 'shield_armor'
  | 'ranged_shot'
  | 'swap_ally'
  | 'summon_pawn'
  | 'bodyguard_aura'
  | 'terrain_adapt'
  | 'phase_walls'
  | 'haste_allies'
  | 'thorns_retaliate'
  | 'anchor_immune'
  | 'sanctuary_warp'
  | 'trample_enemies'
  | 'phoenix_rebirth'
  | 'shadow_cloak'
  | 'twin_boost';

export type EffectTargetFilter = 'all' | 'enemies' | 'allies' | 'non_royal' | 'captured';

export type DirectionGroup =
  | 'orthogonal'
  | 'diagonal'
  | 'omnidirectional'
  | 'forward'
  | 'backward'
  | 'sideways'
  | 'forward_diagonal'
  | 'knight_l'
  | 'camel_31'
  | 'zebra_32'
  | 'giraffe_41'
  | 'custom';

export interface MovementBlock {
  id: string;
  kind: BlockKind;
  directions: DirectionGroup;
  customVectors?: [number, number][];
  maxRange: number; // 0 = unlimited up to board edge
  condition: BlockCondition;
  canJumpAllies?: boolean;
  label?: string;
  enabled?: boolean;
  // Customization fields for Scratch "Después de Comer" & "Habilidad Especial" blocks
  afterCaptureEffect?: AfterCaptureEffectId;
  specialAbilityEffect?: SpecialAbilityBlockId;
  effectRadius?: number; // 1..3
  effectDuration?: number; // 1..4 turns or charges
  effectTarget?: EffectTargetFilter;
  effectSpawnDefId?: string; // piece defId for summon/morph/convert
  effectTileType?: SpecialTileType; // tile placed by trap/sanctify/lay_trap
  valueLimit?: number; // max cp for convert/morph
}

export type AbilityId =
  | 'atomic_explode'
  | 'freeze_target'
  | 'freeze_aura'
  | 'shield_armor'
  | 'push_back'
  | 'swap_ally'
  | 'ranged_shot'
  | 'phase_allies'
  | 'convert_enemy'
  | 'double_step_on_capture'
  | 'summon_pawn';

export interface PieceAbility {
  id: AbilityId;
  name: string;
  description: string;
  power?: number;
}

export interface PieceDefinition {
  id: string;
  name: string;
  code: string; // 1-2 char algebraic code e.g. K, Q, A, W
  glyph: PieceGlyph;
  isRoyal: boolean;
  baseValue: number; // Centipawns e.g. 100, 300, 500, 900
  description: string;
  presetIds: string[];
  blocks: MovementBlock[];
  abilities: AbilityId[];
  jsCode: string;
  useCustomJs: boolean;
  canPromoteTo: boolean;
}

export type SpecialTileType =
  | 'normal'
  | 'void'
  | 'portal'
  | 'ice'
  | 'boost'
  | 'trap'
  | 'sanctuary'
  | 'hill'
  | 'heal';

export interface SpecialTile {
  type: SpecialTileType;
  pairId?: string;
}

export interface PieceInstance {
  id: string;
  defId: string;
  color: Color;
  hasMoved: boolean;
  frozenTurns: number;
  shield: number;
  captureCount?: number;
  rebirthUsed?: boolean;
  extraTurnUsed?: boolean;
}

export type VictoryMode =
  | 'checkmate'
  | 'king_of_the_hill'
  | 'elimination'
  | 'regicide'
  | 'three_check';

export interface VariantRules {
  victoryMode: VictoryMode;
  allowCastling: boolean;
  allowEnPassant: boolean;
  allowDrops: boolean;
  maxTurns: number;
  checksToWin: number;
}

export interface BoardPiecePlacement {
  defId: string;
  color: Color;
}

export interface VariantDefinition {
  id: string;
  title: string;
  description: string;
  category: 'Clásico' | 'Histórico' | 'Táctico' | 'Fantasía' | 'Comunidad';
  authorName: string;
  authorId: string;
  isPublic: boolean;
  createdAt: number;
  width: number; // 4 to 12
  height: number; // 4 to 12
  pieces: Record<string, PieceDefinition>;
  initialBoard: (BoardPiecePlacement | null)[][];
  specialTiles: (SpecialTile | null)[][];
  startZones: {
    w: [number, number][];
    b: [number, number][];
  };
  promotionZones: {
    w: [number, number][];
    b: [number, number][];
    promotePool: string[];
  };
  rules: VariantRules;
}

export type SpecialMoveAction =
  | 'normal'
  | 'capture'
  | 'castle'
  | 'en_passant'
  | 'drop'
  | 'ranged_shot'
  | 'swap'
  | 'portal';

export interface Move {
  from: [number, number];
  to: [number, number];
  promotionDefId?: string;
  dropDefId?: string;
  action: SpecialMoveAction;
  portalExit?: [number, number];
  notation: string;
  capturedDefId?: string;
}

export interface HistoryEntry {
  move: Move;
  color: Color;
  note?: string;
}

export type GameStatus =
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'draw'
  | 'victory_hill'
  | 'victory_elimination'
  | 'victory_regicide'
  | 'victory_checks';

export interface GameState {
  variant: VariantDefinition;
  board: (PieceInstance | null)[][];
  turn: Color;
  moveNumber: number;
  halfMoveClock: number;
  checksCount: { w: number; b: number };
  reserves: { w: string[]; b: string[] };
  enPassantTarget: [number, number] | null;
  lastMove: Move | null;
  history: HistoryEntry[];
  status: GameStatus;
  winner: Color | null;
  winReason: string | null;
  extraTurnColor?: Color | null;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderId: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface RoomPlayer {
  playerId: string;
  name: string;
  color: Color | 'spectator';
  connected: boolean;
}

export interface RoomSummary {
  roomCode: string;
  title: string;
  variantTitle: string;
  dimensions: string;
  visibility: 'public' | 'private';
  playerCount: number;
  status: 'waiting' | 'playing' | 'finished';
  hostName: string;
}

export interface MultiplayerRoomState {
  roomCode: string;
  title: string;
  visibility: 'public' | 'private';
  hostId: string;
  players: RoomPlayer[];
  gameState: GameState;
  status: 'waiting' | 'playing' | 'finished';
  drawOfferFrom: Color | null;
  rematchVotes: Color[];
  chatMessages: ChatMessage[];
  createdAt: number;
}

export type ActivityStatus = 'en linea' | 'en partida' | 'offline';

export interface PlayerAccount {
  accountId: string;
  firstName: string;
  lastName: string;
  favoriteColor: string;
  friends: string[];
  createdAt: number;
}

export interface PublicPlayerInfo {
  accountId: string;
  firstName: string;
  lastName: string;
  favoriteColor: string;
  status: ActivityStatus;
  lastSeenAt: number;
}

export interface EvalResult {
  whiteCp: number;
  mateIn?: number;
  whiteWinPct: number;
  label: string;
}

export interface GitHubBoardEntry {
  id: string;
  variant: VariantDefinition;
  repoFullName: string;
  filePath: string;
  sourceUrl: string;
  htmlUrl?: string;
  downloadedById: string;
  downloadedByName: string;
  downloadedAt: number;
  accountSavesCount: number;
}

export interface GitHubRepoSearchResult {
  fullName: string;
  description: string;
  htmlUrl: string;
  defaultBranch: string;
  stars: number;
  updatedAt: string;
}

export interface GitHubRepoFileEntry {
  name: string;
  path: string;
  downloadUrl: string;
  htmlUrl: string;
  size: number;
}


