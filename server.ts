import fs from 'fs';
import http from 'http';
import path from 'path';
import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { WebSocket, WebSocketServer } from 'ws';
import { buildPresetVariants, createStandardPieceCatalog } from './src/engine/presets';
import { applyMove, createInitialGameState, getAllLegalMoves } from './src/engine/rules';
import type {
  ActivityStatus,
  ChatMessage,
  Color,
  GitHubBoardEntry,
  GitHubRepoFileEntry,
  GitHubRepoSearchResult,
  Move,
  MultiplayerRoomState,
  PlayerAccount,
  PublicPlayerInfo,
  RoomPlayer,
  RoomSummary,
  SpecialTile,
  VariantDefinition,
} from './src/engine/types';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const SERVER_BACKUP_INTERVAL_MS = 2 * 60 * 60 * 1000; // Cada 2 horas

interface SavedProfile {
  profileId: string;
  nickname: string;
  savedVariants: VariantDefinition[];
  updatedAt: number;
}

interface StoredPlayer extends PlayerAccount {
  lastSeenAt: number;
}

interface PersistedStore {
  communityVariants: VariantDefinition[];
  githubBoards: GitHubBoardEntry[];
  profiles: Record<string, SavedProfile>;
  players: Record<string, StoredPlayer>;
}

interface ServerBackupMeta {
  filename: string;
  createdAt: number;
  variantCount: number;
  profileCount: number;
}

function loadStore(): PersistedStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedStore;
      return {
        communityVariants: Array.isArray(parsed.communityVariants) ? parsed.communityVariants : [],
        githubBoards: Array.isArray(parsed.githubBoards) ? parsed.githubBoards : [],
        profiles: parsed.profiles || {},
        players: parsed.players || {},
      };
    }
  } catch (err) {
    console.error('Error loading store:', err);
  }
  // Seed with featured presets as initial community showcase
  const seeded = buildPresetVariants().slice(0, 6);
  return { communityVariants: seeded, githubBoards: [], profiles: {}, players: {} };
}

function saveStore(store: PersistedStore) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving store:', err);
  }
}

const store = loadStore();
let storeDirty = false;
let lastServerBackupAt = 0;

function listServerBackups(): ServerBackupMeta[] {
  try {
    if (!fs.existsSync(BACKUPS_DIR)) return [];
    const files = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.startsWith('snapshot_') && f.endsWith('.json'))
      .sort()
      .reverse()
      .slice(0, 12);

    return files.map((filename) => {
      const match = filename.match(/snapshot_(\d+)\.json/);
      const ts = match ? Number(match[1]) : 0;
      let variantCount = 0;
      let profileCount = 0;
      try {
        const raw = fs.readFileSync(path.join(BACKUPS_DIR, filename), 'utf-8');
        const parsed = JSON.parse(raw) as PersistedStore;
        variantCount = Array.isArray(parsed.communityVariants) ? parsed.communityVariants.length : 0;
        profileCount = parsed.profiles ? Object.keys(parsed.profiles).length : 0;
      } catch {
        // Ignore corrupt backup metadata read
      }
      return { filename, createdAt: ts, variantCount, profileCount };
    });
  } catch {
    return [];
  }
}

function runServerBackup(force = false): ServerBackupMeta | null {
  if (!force && !storeDirty) return null;
  try {
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
    const ts = Date.now();
    const filename = `snapshot_${ts}.json`;
    fs.writeFileSync(path.join(BACKUPS_DIR, filename), JSON.stringify(store, null, 2), 'utf-8');
    storeDirty = false;
    lastServerBackupAt = ts;

    // Keep only last 12 snapshots
    const allFiles = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.startsWith('snapshot_') && f.endsWith('.json'))
      .sort();
    while (allFiles.length > 12) {
      const oldest = allFiles.shift();
      if (oldest) {
        fs.unlinkSync(path.join(BACKUPS_DIR, oldest));
      }
    }

    return {
      filename,
      createdAt: ts,
      variantCount: store.communityVariants.length,
      profileCount: Object.keys(store.profiles).length,
    };
  } catch (err) {
    console.error('Error creating backup snapshot:', err);
    return null;
  }
}

const existingBackups = listServerBackups();
if (existingBackups.length > 0) {
  lastServerBackupAt = existingBackups[0].createdAt;
}

// Active authoritative multiplayer rooms
interface ServerRoom {
  state: MultiplayerRoomState;
  sockets: Map<WebSocket, { playerId: string; name: string }>;
  lastActivity: number;
}

const rooms = new Map<string, ServerRoom>();
const presenceSockets = new Map<string, Map<WebSocket, ActivityStatus>>();

function isValidHexColor(color: unknown): color is string {
  return typeof color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(color.trim());
}

function isValidAccountId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{3,64}$/.test(id.trim());
}

function computePlayerStatus(accountId: string): ActivityStatus {
  for (const room of rooms.values()) {
    if (room.state.status === 'playing') {
      const inRoom = room.state.players.some(
        (p) => p.playerId === accountId && p.connected && p.color !== 'spectator'
      );
      if (inRoom) return 'en partida';
    }
  }
  const sockMap = presenceSockets.get(accountId);
  if (!sockMap || sockMap.size === 0) return 'offline';
  for (const st of sockMap.values()) {
    if (st === 'en partida') return 'en partida';
  }
  return 'en linea';
}

function getPublicPlayersList(): PublicPlayerInfo[] {
  const list: PublicPlayerInfo[] = Object.values(store.players).map((p) => ({
    accountId: p.accountId,
    firstName: p.firstName,
    lastName: p.lastName,
    favoriteColor: p.favoriteColor,
    status: computePlayerStatus(p.accountId),
    lastSeenAt: p.lastSeenAt || p.createdAt,
  }));
  const rank: Record<ActivityStatus, number> = {
    'en partida': 0,
    'en linea': 1,
    offline: 2,
  };
  return list.sort((a, b) => {
    const rDiff = rank[a.status] - rank[b.status];
    if (rDiff !== 0) return rDiff;
    return b.lastSeenAt - a.lastSeenAt;
  });
}

function broadcastPublicPlayers() {
  const payload = JSON.stringify({ type: 'players:update', players: getPublicPlayersList() });
  for (const sockMap of presenceSockets.values()) {
    for (const ws of sockMap.keys()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'KRN-';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateInviteCode() : code;
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function validateVariantPayload(v: unknown): v is VariantDefinition {
  if (!v || typeof v !== 'object') return false;
  const obj = v as VariantDefinition;
  if (typeof obj.title !== 'string' || obj.title.trim().length < 2 || obj.title.length > 80) return false;
  if (typeof obj.width !== 'number' || obj.width < 4 || obj.width > 12) return false;
  if (typeof obj.height !== 'number' || obj.height < 4 || obj.height > 12) return false;
  if (!obj.pieces || typeof obj.pieces !== 'object') return false;
  if (!Array.isArray(obj.initialBoard) || obj.initialBoard.length !== obj.height) return false;
  return true;
}

const ALLOWED_GITHUB_HOSTS = new Set([
  'github.com',
  'raw.githubusercontent.com',
  'api.github.com',
  'gist.github.com',
  'gist.githubusercontent.com',
]);

function assertSafeGitHubUrl(urlStr: string): URL {
  const parsed = new URL(urlStr);
  if (parsed.protocol !== 'https:' || !ALLOWED_GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error('URL no permitida: solo se aceptan dominios oficiales de GitHub por HTTPS.');
  }
  return parsed;
}

async function fetchGitHubText(urlStr: string): Promise<string> {
  const url = assertSafeGitHubUrl(urlStr);
  const res = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'Kronos-Chess-Studio/1.0',
      Accept: 'application/vnd.github+json, application/json, text/plain',
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`GitHub respondió con estado ${res.status}.`);
  }
  const text = await res.text();
  if (text.length > 1_500_000) {
    throw new Error('El archivo en GitHub supera el límite de 1.5 MB.');
  }
  return text;
}

async function fetchGitHubJson<T>(urlStr: string): Promise<T> {
  const text = await fetchGitHubText(urlStr);
  return JSON.parse(text) as T;
}

const IGNORED_GITHUB_JSON_NAMES = new Set([
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'jsconfig.json',
  '.eslintrc.json',
  '.prettierrc.json',
  'composer.json',
  'manifest.json',
]);

function parseFenPlacementToBoard(fenStr: string): {
  width: number;
  height: number;
  board: VariantDefinition['initialBoard'];
} | null {
  const placement = fenStr.trim().split(/\s+/)[0];
  if (!placement || !placement.includes('/')) return null;
  const ranks = placement.split('/');
  if (ranks.length < 4 || ranks.length > 12) return null;

  const charMap: Record<string, string> = {
    k: 'king',
    q: 'queen',
    r: 'rook',
    b: 'bishop',
    n: 'knight',
    p: 'pawn',
    a: 'archbishop',
    c: 'chancellor',
    g: 'golem',
    d: 'dragon',
    w: 'wizard',
  };

  const parsedRows: VariantDefinition['initialBoard'] = [];
  let maxCols = 0;

  for (const rank of ranks) {
    const row: VariantDefinition['initialBoard'][number] = [];
    let numBuf = '';
    for (const ch of rank) {
      if (/\d/.test(ch)) {
        numBuf += ch;
      } else {
        if (numBuf) {
          const emptyCount = Math.min(12, Number(numBuf));
          for (let i = 0; i < emptyCount; i++) row.push(null);
          numBuf = '';
        }
        const lower = ch.toLowerCase();
        const defId = charMap[lower];
        if (!defId) return null;
        const color: Color = ch === ch.toUpperCase() ? 'w' : 'b';
        row.push({ defId, color });
      }
    }
    if (numBuf) {
      const emptyCount = Math.min(12, Number(numBuf));
      for (let i = 0; i < emptyCount; i++) row.push(null);
    }
    if (row.length < 4 || row.length > 12) return null;
    maxCols = Math.max(maxCols, row.length);
    parsedRows.push(row);
  }

  const normalized = parsedRows.map((row) =>
    Array.from({ length: maxCols }, (_, c) => row[c] || null)
  );
  return { width: maxCols, height: normalized.length, board: normalized };
}

function normalizeGitHubVariantPayload(
  rawObj: unknown,
  fallbackTitle: string
): VariantDefinition | null {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) return null;
  const obj = rawObj as Record<string, unknown>;
  const standardPieces = createStandardPieceCatalog();

  const rawTitle =
    typeof obj.title === 'string' && obj.title.trim().length >= 2
      ? obj.title
      : typeof obj.name === 'string' && obj.name.trim().length >= 2
        ? obj.name
        : fallbackTitle;
  const title = sanitizeText(rawTitle, 80) || 'Tablero de GitHub';

  const rawPieces =
    obj.pieces && typeof obj.pieces === 'object' && !Array.isArray(obj.pieces)
      ? (obj.pieces as VariantDefinition['pieces'])
      : {};
  const mergedPieces: VariantDefinition['pieces'] = { ...standardPieces, ...rawPieces };

  let width = typeof obj.width === 'number' ? Math.max(4, Math.min(12, Math.round(obj.width))) : 8;
  let height = typeof obj.height === 'number' ? Math.max(4, Math.min(12, Math.round(obj.height))) : 8;
  let initialBoard: VariantDefinition['initialBoard'] | null = null;

  if (Array.isArray(obj.initialBoard) && obj.initialBoard.length >= 4 && obj.initialBoard.length <= 12) {
    const rawBoardRows: unknown[] = obj.initialBoard;
    height = rawBoardRows.length;
    const firstRow = rawBoardRows[0];
    if (Array.isArray(firstRow) && firstRow.length >= 4 && firstRow.length <= 12) {
      width = firstRow.length;
    }
    initialBoard = Array.from({ length: height }, (_, r) => {
      const srcRow = Array.isArray(rawBoardRows[r]) ? (rawBoardRows[r] as unknown[]) : [];
      return Array.from({ length: width }, (_, c) => {
        const cell = srcRow[c] as { defId?: unknown; color?: unknown } | null | undefined;
        if (!cell || typeof cell !== 'object') return null;
        const defId = typeof cell.defId === 'string' && mergedPieces[cell.defId] ? cell.defId : null;
        const color: Color = cell.color === 'b' ? 'b' : 'w';
        return defId ? { defId, color } : null;
      });
    });
  } else if (typeof obj.fen === 'string') {
    const fenParsed = parseFenPlacementToBoard(obj.fen);
    if (fenParsed) {
      width = fenParsed.width;
      height = fenParsed.height;
      initialBoard = fenParsed.board;
    }
  }

  if (!initialBoard) return null;

  const rawSpecialTiles = Array.isArray(obj.specialTiles) ? obj.specialTiles : [];
  const specialTiles: (SpecialTile | null)[][] = Array.from({ length: height }, (_, r) => {
    const srcRow = Array.isArray(rawSpecialTiles[r]) ? (rawSpecialTiles[r] as unknown[]) : [];
    return Array.from({ length: width }, (_, c) => {
      const tile = srcRow[c] as SpecialTile | null | undefined;
      return tile && typeof tile === 'object' && typeof tile.type === 'string' ? tile : null;
    });
  });

  const defaultWStart: [number, number][] = [];
  const defaultBStart: [number, number][] = [];
  for (let c = 0; c < width; c++) {
    defaultWStart.push([height - 1, c]);
    if (height >= 6) defaultWStart.push([height - 2, c]);
    defaultBStart.push([0, c]);
    if (height >= 6) defaultBStart.push([1, c]);
  }

  const rawStart = (obj.startZones && typeof obj.startZones === 'object'
    ? obj.startZones
    : {}) as Partial<VariantDefinition['startZones']>;
  const rawPromo = (obj.promotionZones && typeof obj.promotionZones === 'object'
    ? obj.promotionZones
    : {}) as Partial<VariantDefinition['promotionZones']>;

  const filterCoords = (coords: unknown): [number, number][] => {
    if (!Array.isArray(coords)) return [];
    return coords
      .filter(
        (pair): pair is [number, number] =>
          Array.isArray(pair) &&
          typeof pair[0] === 'number' &&
          typeof pair[1] === 'number' &&
          pair[0] >= 0 &&
          pair[0] < height &&
          pair[1] >= 0 &&
          pair[1] < width
      )
      .map(([r, c]) => [r, c]);
  };

  const defaultWPromo = Array.from({ length: width }, (_, c): [number, number] => [0, c]);
  const defaultBPromo = Array.from({ length: width }, (_, c): [number, number] => [height - 1, c]);

  const rawRules = (obj.rules && typeof obj.rules === 'object'
    ? obj.rules
    : {}) as Partial<VariantDefinition['rules']>;

  const normalized: VariantDefinition = {
    id: `gh_${uuidv4().slice(0, 8)}`,
    title,
    description:
      sanitizeText(
        typeof obj.description === 'string' ? obj.description : 'Tablero importado desde GitHub.',
        300
      ) || 'Tablero importado desde GitHub.',
    category:
      obj.category === 'Clásico' ||
      obj.category === 'Histórico' ||
      obj.category === 'Táctico' ||
      obj.category === 'Fantasía' ||
      obj.category === 'Comunidad'
        ? obj.category
        : 'Comunidad',
    authorName: sanitizeText(typeof obj.authorName === 'string' ? obj.authorName : 'GitHub', 40),
    authorId: sanitizeText(typeof obj.authorId === 'string' ? obj.authorId : 'github', 64),
    width,
    height,
    pieces: mergedPieces,
    initialBoard,
    specialTiles,
    startZones: {
      w: Array.isArray(rawStart.w) ? filterCoords(rawStart.w) : defaultWStart,
      b: Array.isArray(rawStart.b) ? filterCoords(rawStart.b) : defaultBStart,
    },
    promotionZones: {
      w: Array.isArray(rawPromo.w) ? filterCoords(rawPromo.w) : defaultWPromo,
      b: Array.isArray(rawPromo.b) ? filterCoords(rawPromo.b) : defaultBPromo,
      promotePool:
        Array.isArray(rawPromo.promotePool) && rawPromo.promotePool.length > 0
          ? rawPromo.promotePool.filter((id): id is string => typeof id === 'string' && Boolean(mergedPieces[id]))
          : ['queen', 'rook', 'bishop', 'knight'].filter((id) => Boolean(mergedPieces[id])),
    },
    rules: {
      victoryMode:
        rawRules.victoryMode === 'king_of_the_hill' ||
        rawRules.victoryMode === 'three_check' ||
        rawRules.victoryMode === 'regicide' ||
        rawRules.victoryMode === 'elimination'
          ? rawRules.victoryMode
          : 'checkmate',
      allowCastling: typeof rawRules.allowCastling === 'boolean' ? rawRules.allowCastling : true,
      allowEnPassant: typeof rawRules.allowEnPassant === 'boolean' ? rawRules.allowEnPassant : true,
      allowDrops: typeof rawRules.allowDrops === 'boolean' ? rawRules.allowDrops : false,
      maxTurns: typeof rawRules.maxTurns === 'number' ? rawRules.maxTurns : 200,
      checksToWin: typeof rawRules.checksToWin === 'number' ? rawRules.checksToWin : 3,
    },
    isPublic: true,
    createdAt: Date.now(),
  };

  return validateVariantPayload(normalized) ? normalized : null;
}

async function listRepoJsonFiles(repoFullName: string): Promise<{
  defaultBranch: string;
  files: GitHubRepoFileEntry[];
}> {
  const repoMeta = await fetchGitHubJson<{ default_branch?: string }>(
    `https://api.github.com/repos/${repoFullName}`
  );
  const defaultBranch = repoMeta.default_branch || 'main';
  const treeData = await fetchGitHubJson<{
    tree?: Array<{ path?: string; type?: string; size?: number }>;
  }>(`https://api.github.com/repos/${repoFullName}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`);

  const files: GitHubRepoFileEntry[] = (treeData.tree || [])
    .filter((item) => {
      if (item.type !== 'blob' || !item.path) return false;
      const lower = item.path.toLowerCase();
      if (!lower.endsWith('.json')) return false;
      if (lower.includes('node_modules/') || lower.includes('.github/')) return false;
      const base = lower.split('/').pop() || '';
      if (IGNORED_GITHUB_JSON_NAMES.has(base)) return false;
      return (item.size || 0) <= 1_000_000;
    })
    .sort((a, b) => {
      const aKronos = (a.path || '').toLowerCase().includes('.kronos.json') ? 0 : 1;
      const bKronos = (b.path || '').toLowerCase().includes('.kronos.json') ? 0 : 1;
      return aKronos - bKronos;
    })
    .slice(0, 40)
    .map((item) => {
      const p = item.path!;
      const name = p.split('/').pop() || p;
      return {
        name,
        path: p,
        downloadUrl: `https://raw.githubusercontent.com/${repoFullName}/${defaultBranch}/${p}`,
        htmlUrl: `https://github.com/${repoFullName}/blob/${defaultBranch}/${p}`,
        size: item.size || 0,
      };
    });

  return { defaultBranch, files };
}

function broadcastRoom(room: ServerRoom, payload: unknown) {
  const msg = JSON.stringify(payload);
  for (const ws of room.sockets.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function addSystemChat(room: ServerRoom, text: string) {
  const msg: ChatMessage = {
    id: uuidv4(),
    senderId: 'system',
    senderName: 'Sala',
    text,
    timestamp: Date.now(),
    isSystem: true,
  };
  room.state.chatMessages.push(msg);
  if (room.state.chatMessages.length > 100) room.state.chatMessages.shift();
  broadcastRoom(room, { type: 'chat:message', message: msg });
}

function listPublicRooms(): RoomSummary[] {
  const out: RoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.state.visibility === 'public') {
      const host = room.state.players.find((p) => p.playerId === room.state.hostId);
      out.push({
        roomCode: room.state.roomCode,
        title: room.state.title,
        variantTitle: room.state.gameState.variant.title,
        dimensions: `${room.state.gameState.variant.width}×${room.state.gameState.variant.height}`,
        visibility: room.state.visibility,
        playerCount: room.state.players.filter((p) => p.color !== 'spectator').length,
        status: room.state.status,
        hostName: host?.name || 'Anfitrión',
      });
    }
  }
  return out.sort((a, b) => (a.status === 'waiting' ? -1 : 1) - (b.status === 'waiting' ? -1 : 1));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Community Variants REST API
  app.get('/api/variants', (_req, res) => {
    res.json({ variants: store.communityVariants });
  });

  app.post('/api/variants', (req, res) => {
    const { variant } = req.body || {};
    if (!validateVariantPayload(variant)) {
      res.status(400).json({ error: 'Datos de variante inválidos (dimensiones 4-12 y título requeridos).' });
      return;
    }
    const cleanVariant: VariantDefinition = {
      ...variant,
      id: variant.id || `var_${uuidv4().slice(0, 8)}`,
      title: sanitizeText(variant.title, 80),
      description: sanitizeText(variant.description || '', 300),
      authorName: sanitizeText(variant.authorName || 'Creador Invitado', 40),
      isPublic: true,
      createdAt: variant.createdAt || Date.now(),
    };
    const existingIdx = store.communityVariants.findIndex((item) => item.id === cleanVariant.id);
    if (existingIdx >= 0) {
      store.communityVariants[existingIdx] = cleanVariant;
    } else {
      store.communityVariants.unshift(cleanVariant);
    }
    if (store.communityVariants.length > 80) {
      store.communityVariants = store.communityVariants.slice(0, 80);
    }
    saveStore(store);
    storeDirty = true;
    res.json({ variant: cleanVariant });
  });

  // Hybrid Guest/Optional Profile Sync API
  app.get('/api/profiles/:profileId', (req, res) => {
    const pid = sanitizeText(req.params.profileId, 64);
    if (!pid || !/^[a-zA-Z0-9_-]+$/.test(pid)) {
      res.status(400).json({ error: 'Identificador de perfil inválido.' });
      return;
    }
    const profile = store.profiles[pid] || null;
    res.json({ profile });
  });

  app.put('/api/profiles/:profileId', (req, res) => {
    const pid = sanitizeText(req.params.profileId, 64);
    if (!pid || !/^[a-zA-Z0-9_-]+$/.test(pid)) {
      res.status(400).json({ error: 'Identificador de perfil inválido.' });
      return;
    }
    const { nickname, savedVariants } = req.body || {};
    const validVariants = Array.isArray(savedVariants)
      ? savedVariants.filter(validateVariantPayload).slice(0, 40)
      : [];
    const profile: SavedProfile = {
      profileId: pid,
      nickname: sanitizeText(nickname || 'Jugador', 32),
      savedVariants: validVariants,
      updatedAt: Date.now(),
    };
    store.profiles[pid] = profile;
    saveStore(store);
    storeDirty = true;
    res.json({ profile });
  });

  // 2-Hour Scheduled Server Snapshot Backups
  app.get('/api/backups', (_req, res) => {
    res.json({
      intervalHours: 2,
      lastBackupAt: lastServerBackupAt,
      storeDirty,
      backups: listServerBackups(),
    });
  });

  app.post('/api/backups/now', (_req, res) => {
    const snapshot = runServerBackup(true);
    res.json({
      snapshot,
      lastBackupAt: lastServerBackupAt,
      backups: listServerBackups(),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: listPublicRooms() });
  });

  // Accounts, Public Players Directory & Friends REST API
  app.post('/api/accounts/login', (req, res) => {
    const firstName = sanitizeText(req.body?.firstName, 30);
    const lastName = sanitizeText(req.body?.lastName, 30);
    const rawColor = typeof req.body?.favoriteColor === 'string' ? req.body.favoriteColor.trim() : '';
    const requestedId = sanitizeText(req.body?.accountId, 64);

    if (firstName.length < 1 || lastName.length < 1) {
      res.status(400).json({ error: 'Nombre y apellido son obligatorios.' });
      return;
    }
    if (!isValidHexColor(rawColor)) {
      res.status(400).json({ error: 'Selecciona un color favorito válido.' });
      return;
    }

    const now = Date.now();
    let existing: StoredPlayer | undefined =
      isValidAccountId(requestedId) ? store.players[requestedId] : undefined;

    if (!existing && !requestedId) {
      const fNorm = firstName.toLowerCase();
      const lNorm = lastName.toLowerCase();
      const cNorm = rawColor.toLowerCase();
      existing = Object.values(store.players).find(
        (p) =>
          p.firstName.toLowerCase() === fNorm &&
          p.lastName.toLowerCase() === lNorm &&
          p.favoriteColor.toLowerCase() === cNorm
      );
    }

    if (existing) {
      existing.firstName = firstName;
      existing.lastName = lastName;
      existing.favoriteColor = rawColor;
      existing.lastSeenAt = now;
      store.players[existing.accountId] = existing;
    } else {
      const accountId = isValidAccountId(requestedId) ? requestedId : `acc_${uuidv4().slice(0, 8)}`;
      existing = {
        accountId,
        firstName,
        lastName,
        favoriteColor: rawColor,
        friends: [],
        createdAt: now,
        lastSeenAt: now,
      };
      store.players[accountId] = existing;
    }

    saveStore(store);
    storeDirty = true;
    broadcastPublicPlayers();

    const account: PlayerAccount = {
      accountId: existing.accountId,
      firstName: existing.firstName,
      lastName: existing.lastName,
      favoriteColor: existing.favoriteColor,
      friends: existing.friends,
      createdAt: existing.createdAt,
    };

    res.json({ account, players: getPublicPlayersList() });
  });

  app.get('/api/players', (_req, res) => {
    res.json({ players: getPublicPlayersList() });
  });

  app.get('/api/players/:accountId/friends', (req, res) => {
    const accountId = sanitizeText(req.params.accountId, 64);
    if (!isValidAccountId(accountId)) {
      res.status(400).json({ error: 'Identificador de cuenta inválido.' });
      return;
    }
    const player = store.players[accountId];
    if (!player) {
      res.json({ friends: [], friendPlayers: [] });
      return;
    }
    const allPublic = getPublicPlayersList();
    const friendSet = new Set(player.friends || []);
    res.json({
      friends: player.friends || [],
      friendPlayers: allPublic.filter((p) => friendSet.has(p.accountId)),
    });
  });

  app.post('/api/friends/add', (req, res) => {
    const accountId = sanitizeText(req.body?.accountId, 64);
    const friendId = sanitizeText(req.body?.friendId, 64);
    if (!isValidAccountId(accountId) || !isValidAccountId(friendId) || accountId === friendId) {
      res.status(400).json({ error: 'Identificadores de amistad inválidos.' });
      return;
    }
    const player = store.players[accountId];
    const target = store.players[friendId];
    if (!player || !target) {
      res.status(404).json({ error: 'Jugador no encontrado.' });
      return;
    }
    if (!player.friends.includes(friendId)) {
      player.friends.push(friendId);
      saveStore(store);
      storeDirty = true;
    }
    res.json({ friends: player.friends, players: getPublicPlayersList() });
  });

  app.post('/api/friends/remove', (req, res) => {
    const accountId = sanitizeText(req.body?.accountId, 64);
    const friendId = sanitizeText(req.body?.friendId, 64);
    if (!isValidAccountId(accountId) || !isValidAccountId(friendId)) {
      res.status(400).json({ error: 'Identificadores de amistad inválidos.' });
      return;
    }
    const player = store.players[accountId];
    if (!player) {
      res.status(404).json({ error: 'Cuenta no encontrada.' });
      return;
    }
    player.friends = player.friends.filter((id) => id !== friendId);
    saveStore(store);
    storeDirty = true;
    res.json({ friends: player.friends, players: getPublicPlayersList() });
  });

  // GitHub Online Boards Catalog, Live Repo Search & Importer
  app.get('/api/github-boards', (_req, res) => {
    res.json({ boards: store.githubBoards });
  });

  app.get('/api/github-boards/search', async (req, res) => {
    try {
      const qRaw = sanitizeText(req.query.q, 80);
      const query = qRaw || 'chess variant kronos json';
      const data = await fetchGitHubJson<{
        items?: Array<{
          full_name: string;
          description: string | null;
          html_url: string;
          default_branch: string;
          stargazers_count: number;
          updated_at: string;
        }>;
      }>(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=14`
      );
      const repos: GitHubRepoSearchResult[] = (data.items || []).map((item) => ({
        fullName: item.full_name,
        description: item.description || 'Repositorio de GitHub',
        htmlUrl: item.html_url,
        defaultBranch: item.default_branch || 'main',
        stars: item.stargazers_count || 0,
        updatedAt: item.updated_at || '',
      }));
      res.json({ repos });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error consultando GitHub.';
      res.status(502).json({ error: `No se pudo buscar en GitHub: ${message}` });
    }
  });

  app.get('/api/github-boards/files', async (req, res) => {
    const repo = sanitizeText(req.query.repo, 120);
    if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) {
      res.status(400).json({ error: 'Formato de repositorio inválido (usa usuario/repositorio).' });
      return;
    }
    try {
      const result = await listRepoJsonFiles(repo);
      res.json({ repoFullName: repo, ...result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error listando archivos.';
      res.status(502).json({ error: `No se pudieron listar archivos del repo: ${message}` });
    }
  });

  app.post('/api/github-boards/import', async (req, res) => {
    const rawSource = sanitizeText(req.body?.source, 400);
    const downloadedById = sanitizeText(req.body?.accountId, 64) || 'guest';
    const downloadedByName = sanitizeText(req.body?.accountName, 60) || 'Jugador';

    if (!rawSource) {
      res.status(400).json({ error: 'Ingresa una URL de GitHub, Gist o usuario/repositorio.' });
      return;
    }

    try {
      let targetRawUrl = '';
      let repoFullName = '';
      let filePath = '';
      let htmlUrl = '';

      const shortRepoMatch = rawSource.match(/^([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)$/);
      if (shortRepoMatch) {
        repoFullName = shortRepoMatch[1];
        const { files } = await listRepoJsonFiles(repoFullName);
        if (files.length === 0) {
          res.status(404).json({
            error: `El repositorio ${repoFullName} no contiene archivos .json de tableros.`,
          });
          return;
        }
        let chosen: { file: GitHubRepoFileEntry; variant: VariantDefinition } | null = null;
        for (const f of files.slice(0, 6)) {
          try {
            const candidateRaw = await fetchGitHubJson<unknown>(f.downloadUrl);
            const normalized = normalizeGitHubVariantPayload(
              candidateRaw,
              f.name.replace(/\.kronos\.json$|\.json$/i, '')
            );
            if (normalized) {
              chosen = { file: f, variant: normalized };
              break;
            }
          } catch {
            // Try next JSON candidate
          }
        }
        if (!chosen) {
          res.status(422).json({
            error: `Se encontraron archivos JSON en ${repoFullName}, pero ninguno tiene formato válido de tablero (.kronos.json o FEN/initialBoard).`,
          });
          return;
        }
        const entry: GitHubBoardEntry = {
          id: `ghb_${uuidv4().slice(0, 8)}`,
          variant: chosen.variant,
          repoFullName,
          filePath: chosen.file.path,
          sourceUrl: chosen.file.downloadUrl,
          htmlUrl: chosen.file.htmlUrl,
          downloadedById,
          downloadedByName,
          downloadedAt: Date.now(),
          accountSavesCount: 0,
        };
        const idx = store.githubBoards.findIndex((b) => b.sourceUrl === entry.sourceUrl);
        if (idx >= 0) {
          entry.accountSavesCount = store.githubBoards[idx].accountSavesCount;
          store.githubBoards[idx] = entry;
        } else {
          store.githubBoards.unshift(entry);
        }
        if (store.githubBoards.length > 120) {
          store.githubBoards = store.githubBoards.slice(0, 120);
        }
        saveStore(store);
        storeDirty = true;
        res.json({ entry, boards: store.githubBoards });
        return;
      }

      const parsedUrl = assertSafeGitHubUrl(rawSource);
      const host = parsedUrl.hostname.toLowerCase();
      const parts = parsedUrl.pathname.split('/').filter(Boolean);

      if (host === 'github.com') {
        if (parts.length >= 2 && parts[2] === 'blob' && parts.length >= 5) {
          const owner = parts[0];
          const repo = parts[1];
          const branch = parts[3];
          const restPath = parts.slice(4).join('/');
          repoFullName = `${owner}/${repo}`;
          filePath = restPath;
          targetRawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${restPath}`;
          htmlUrl = parsedUrl.toString();
        } else if (parts.length === 2) {
          // Plain GitHub repo URL https://github.com/owner/repo
          repoFullName = `${parts[0]}/${parts[1].replace(/\.git$/, '')}`;
          const { files } = await listRepoJsonFiles(repoFullName);
          if (files.length === 0) {
            res.status(404).json({
              error: `El repositorio ${repoFullName} no contiene archivos .json de tableros.`,
            });
            return;
          }
          let chosen: { file: GitHubRepoFileEntry; variant: VariantDefinition } | null = null;
          for (const f of files.slice(0, 6)) {
            try {
              const candidateRaw = await fetchGitHubJson<unknown>(f.downloadUrl);
              const normalized = normalizeGitHubVariantPayload(
                candidateRaw,
                f.name.replace(/\.kronos\.json$|\.json$/i, '')
              );
              if (normalized) {
                chosen = { file: f, variant: normalized };
                break;
              }
            } catch {
              // continue
            }
          }
          if (!chosen) {
            res.status(422).json({
              error: `Ningún archivo JSON de ${repoFullName} tiene formato compatible de tablero.`,
            });
            return;
          }
          const entry: GitHubBoardEntry = {
            id: `ghb_${uuidv4().slice(0, 8)}`,
            variant: chosen.variant,
            repoFullName,
            filePath: chosen.file.path,
            sourceUrl: chosen.file.downloadUrl,
            htmlUrl: chosen.file.htmlUrl,
            downloadedById,
            downloadedByName,
            downloadedAt: Date.now(),
            accountSavesCount: 0,
          };
          const idx = store.githubBoards.findIndex((b) => b.sourceUrl === entry.sourceUrl);
          if (idx >= 0) {
            entry.accountSavesCount = store.githubBoards[idx].accountSavesCount;
            store.githubBoards[idx] = entry;
          } else {
            store.githubBoards.unshift(entry);
          }
          saveStore(store);
          storeDirty = true;
          res.json({ entry, boards: store.githubBoards });
          return;
        } else {
          res.status(400).json({
            error: 'Usa un enlace a un archivo .json de GitHub (blob), raw.githubusercontent.com, Gist o usuario/repositorio.',
          });
          return;
        }
      } else if (host === 'raw.githubusercontent.com') {
        if (parts.length < 4) {
          res.status(400).json({ error: 'URL de raw.githubusercontent.com incompleta.' });
          return;
        }
        repoFullName = `${parts[0]}/${parts[1]}`;
        filePath = parts.slice(3).join('/');
        targetRawUrl = parsedUrl.toString();
        htmlUrl = `https://github.com/${parts[0]}/${parts[1]}/blob/${parts[2]}/${filePath}`;
      } else if (host === 'gist.github.com') {
        const gistId = parts[parts.length - 1];
        if (!gistId || !/^[a-fA-F0-9]+$/.test(gistId)) {
          res.status(400).json({ error: 'URL de Gist inválida.' });
          return;
        }
        const gistData = await fetchGitHubJson<{
          owner?: { login?: string };
          html_url?: string;
          files?: Record<string, { filename?: string; raw_url?: string; content?: string }>;
        }>(`https://api.github.com/gists/${gistId}`);
        const filesList = Object.values(gistData.files || {});
        const jsonFile = filesList.find((f) => f.filename?.toLowerCase().endsWith('.json')) || filesList[0];
        if (!jsonFile || !jsonFile.raw_url) {
          res.status(404).json({ error: 'No se encontró archivo JSON en ese Gist.' });
          return;
        }
        repoFullName = `${gistData.owner?.login || 'gist'}/${gistId.slice(0, 8)}`;
        filePath = jsonFile.filename || 'gist.json';
        targetRawUrl = jsonFile.raw_url;
        htmlUrl = gistData.html_url || parsedUrl.toString();
      } else {
        repoFullName = `gist/${parts[0] || 'github'}`;
        filePath = parts[parts.length - 1] || 'tablero.json';
        targetRawUrl = parsedUrl.toString();
        htmlUrl = parsedUrl.toString();
      }

      const payload = await fetchGitHubJson<unknown>(targetRawUrl);
      const fallbackTitle = (filePath.split('/').pop() || 'Tablero GitHub').replace(/\.kronos\.json$|\.json$/i, '');
      const variant = normalizeGitHubVariantPayload(payload, fallbackTitle);
      if (!variant) {
        res.status(422).json({
          error: 'El archivo descargado no contiene un tablero válido (requiere .kronos.json o initialBoard/fen válido entre 4×4 y 12×12).',
        });
        return;
      }

      const entry: GitHubBoardEntry = {
        id: `ghb_${uuidv4().slice(0, 8)}`,
        variant,
        repoFullName,
        filePath,
        sourceUrl: targetRawUrl,
        htmlUrl,
        downloadedById,
        downloadedByName,
        downloadedAt: Date.now(),
        accountSavesCount: 0,
      };
      const existingIdx = store.githubBoards.findIndex((b) => b.sourceUrl === entry.sourceUrl);
      if (existingIdx >= 0) {
        entry.accountSavesCount = store.githubBoards[existingIdx].accountSavesCount;
        store.githubBoards[existingIdx] = entry;
      } else {
        store.githubBoards.unshift(entry);
      }
      if (store.githubBoards.length > 120) {
        store.githubBoards = store.githubBoards.slice(0, 120);
      }
      saveStore(store);
      storeDirty = true;
      res.json({ entry, boards: store.githubBoards });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error descargando desde GitHub.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/github-boards/:boardId/collect', (req, res) => {
    const boardId = sanitizeText(req.params.boardId, 64);
    const entry = store.githubBoards.find((b) => b.id === boardId);
    if (!entry) {
      res.status(404).json({ error: 'Tablero de GitHub no encontrado.' });
      return;
    }
    entry.accountSavesCount = (entry.accountSavesCount || 0) + 1;
    saveStore(store);
    storeDirty = true;
    res.json({ entry });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let currentRoomCode: string | null = null;
    let currentPlayerId: string | null = null;
    let presenceAccountId: string | null = null;

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(raw.toString());
        const type = data?.type;

        if (type === 'presence:register') {
          const accountId = sanitizeText(data.accountId, 64);
          const firstName = sanitizeText(data.firstName, 30);
          const lastName = sanitizeText(data.lastName, 30);
          const favoriteColor = isValidHexColor(data.favoriteColor) ? data.favoriteColor.trim() : '#C88D4E';
          const status: ActivityStatus = data.status === 'en partida' ? 'en partida' : 'en linea';

          if (!isValidAccountId(accountId) || !firstName || !lastName) return;

          if (presenceAccountId && presenceAccountId !== accountId) {
            presenceSockets.get(presenceAccountId)?.delete(ws);
          }
          presenceAccountId = accountId;

          let sockMap = presenceSockets.get(accountId);
          if (!sockMap) {
            sockMap = new Map<WebSocket, ActivityStatus>();
            presenceSockets.set(accountId, sockMap);
          }
          sockMap.set(ws, status);

          const existing = store.players[accountId];
          if (existing) {
            existing.firstName = firstName;
            existing.lastName = lastName;
            existing.favoriteColor = favoriteColor;
            existing.lastSeenAt = Date.now();
          } else {
            store.players[accountId] = {
              accountId,
              firstName,
              lastName,
              favoriteColor,
              friends: [],
              createdAt: Date.now(),
              lastSeenAt: Date.now(),
            };
          }
          saveStore(store);

          ws.send(
            JSON.stringify({
              type: 'players:list',
              players: getPublicPlayersList(),
              friends: store.players[accountId].friends || [],
            })
          );
          broadcastPublicPlayers();
          return;
        }

        if (type === 'presence:status') {
          if (!presenceAccountId) return;
          const status: ActivityStatus = data.status === 'en partida' ? 'en partida' : 'en linea';
          const sockMap = presenceSockets.get(presenceAccountId);
          if (sockMap) {
            sockMap.set(ws, status);
            broadcastPublicPlayers();
          }
          return;
        }

        if (type === 'presence:check') {
          ws.send(
            JSON.stringify({
              type: 'players:list',
              players: getPublicPlayersList(),
              friends: presenceAccountId ? store.players[presenceAccountId]?.friends || [] : undefined,
            })
          );
          return;
        }

        if (type === 'friends:invite') {
          if (!presenceAccountId) return;
          const toAccountId = sanitizeText(data.toAccountId, 64);
          const roomCode = sanitizeText(data.roomCode, 16).toUpperCase();
          const variantTitle = sanitizeText(data.variantTitle, 80);
          if (!isValidAccountId(toAccountId) || !roomCode) return;

          const sender = store.players[presenceAccountId];
          const fromName = sender ? `${sender.firstName} ${sender.lastName}` : 'Jugador';
          const targetSockets = presenceSockets.get(toAccountId);
          if (targetSockets) {
            const msg = JSON.stringify({
              type: 'friends:invite',
              fromAccountId: presenceAccountId,
              fromName,
              roomCode,
              variantTitle,
            });
            for (const targetWs of targetSockets.keys()) {
              if (targetWs.readyState === WebSocket.OPEN) {
                targetWs.send(msg);
              }
            }
          }
          return;
        }

        if (type === 'room:list') {
          ws.send(JSON.stringify({ type: 'room:list', rooms: listPublicRooms() }));
          return;
        }

        if (type === 'room:create') {
          const { variant, playerName, playerId, visibility, preferredColor, title } = data;
          if (!validateVariantPayload(variant)) {
            ws.send(JSON.stringify({ type: 'error', message: 'Variante inválida para crear sala.' }));
            return;
          }
          const pid = sanitizeText(playerId, 64) || uuidv4();
          const name = sanitizeText(playerName, 32) || 'Anfitrión';
          const code = generateInviteCode();
          const assignedColor: Color =
            preferredColor === 'b' ? 'b' : preferredColor === 'w' ? 'w' : Math.random() < 0.5 ? 'w' : 'b';

          const roomState: MultiplayerRoomState = {
            roomCode: code,
            title: sanitizeText(title, 60) || `Sala de ${name}`,
            visibility: visibility === 'public' ? 'public' : 'private',
            hostId: pid,
            players: [{ playerId: pid, name, color: assignedColor, connected: true }],
            gameState: createInitialGameState(variant),
            status: 'waiting',
            drawOfferFrom: null,
            rematchVotes: [],
            chatMessages: [],
            createdAt: Date.now(),
          };

          const room: ServerRoom = {
            state: roomState,
            sockets: new Map([[ws, { playerId: pid, name }]]),
            lastActivity: Date.now(),
          };
          rooms.set(code, room);
          currentRoomCode = code;
          currentPlayerId = pid;

          addSystemChat(room, `${name} creó la sala (${variant.title}). Código: ${code}`);
          ws.send(JSON.stringify({ type: 'room:joined', roomCode: code, playerId: pid, state: room.state }));
          return;
        }

        if (type === 'room:join') {
          const code = sanitizeText(data.roomCode, 16).toUpperCase();
          const pid = sanitizeText(data.playerId, 64) || uuidv4();
          const name = sanitizeText(data.playerName, 32) || 'Invitado';

          const room = rooms.get(code);
          if (!room) {
            ws.send(JSON.stringify({ type: 'error', message: `No se encontró ninguna sala con código ${code}.` }));
            return;
          }

          room.lastActivity = Date.now();
          currentRoomCode = code;
          currentPlayerId = pid;
          room.sockets.set(ws, { playerId: pid, name });

          // Idempotent reconnect or seat assignment
          let existing = room.state.players.find((p) => p.playerId === pid);
          if (existing) {
            existing.connected = true;
            existing.name = name;
          } else {
            const hasWhite = room.state.players.some((p) => p.color === 'w');
            const hasBlack = room.state.players.some((p) => p.color === 'b');
            const seat: RoomPlayer['color'] = !hasWhite ? 'w' : !hasBlack ? 'b' : 'spectator';
            existing = { playerId: pid, name, color: seat, connected: true };
            room.state.players.push(existing);

            if (seat !== 'spectator' && room.state.status === 'waiting') {
              const wReady = room.state.players.some((p) => p.color === 'w');
              const bReady = room.state.players.some((p) => p.color === 'b');
              if (wReady && bReady) {
                room.state.status = 'playing';
              }
            }
            addSystemChat(
              room,
              seat === 'spectator'
                ? `${name} se unió como espectador.`
                : `${name} se unió jugando con ${seat === 'w' ? 'Blancas' : 'Negras'}.`
            );
          }

          ws.send(JSON.stringify({ type: 'room:joined', roomCode: code, playerId: pid, state: room.state }));
          broadcastRoom(room, { type: 'room:state', state: room.state });
          broadcastPublicPlayers();
          return;
        }

        if (!currentRoomCode || !currentPlayerId) return;
        const room = rooms.get(currentRoomCode);
        if (!room) return;
        room.lastActivity = Date.now();

        if (type === 'chat:send') {
          const text = sanitizeText(data.text, 400);
          if (!text) return;
          const player = room.state.players.find((p) => p.playerId === currentPlayerId);
          const msg: ChatMessage = {
            id: uuidv4(),
            senderId: currentPlayerId,
            senderName: player?.name || 'Jugador',
            text,
            timestamp: Date.now(),
          };
          room.state.chatMessages.push(msg);
          if (room.state.chatMessages.length > 120) room.state.chatMessages.shift();
          broadcastRoom(room, { type: 'chat:message', message: msg });
          return;
        }

        if (type === 'game:move') {
          const player = room.state.players.find((p) => p.playerId === currentPlayerId);
          if (!player || player.color === 'spectator') {
            ws.send(JSON.stringify({ type: 'error', message: 'Solo los jugadores activos pueden mover piezas.' }));
            return;
          }
          if (room.state.gameState.status !== 'playing') return;
          if (room.state.gameState.turn !== player.color) {
            ws.send(JSON.stringify({ type: 'error', message: 'No es tu turno.' }));
            return;
          }

          const moveReq = data.move as Move;
          if (!moveReq || !Array.isArray(moveReq.from) || !Array.isArray(moveReq.to)) return;

          const legalMoves = getAllLegalMoves(room.state.gameState, player.color);
          const matched = legalMoves.find(
            (m) =>
              m.from[0] === moveReq.from[0] &&
              m.from[1] === moveReq.from[1] &&
              m.to[0] === moveReq.to[0] &&
              m.to[1] === moveReq.to[1] &&
              (m.promotionDefId || '') === (moveReq.promotionDefId || '') &&
              (m.dropDefId || '') === (moveReq.dropDefId || '')
          );

          if (!matched) {
            ws.send(JSON.stringify({ type: 'error', message: 'Movimiento ilegal rechazado por el servidor.' }));
            ws.send(JSON.stringify({ type: 'room:state', state: room.state }));
            return;
          }

          room.state.gameState = applyMove(room.state.gameState, matched);
          room.state.drawOfferFrom = null;
          if (room.state.gameState.status !== 'playing') {
            room.state.status = 'finished';
            addSystemChat(
              room,
              room.state.gameState.winner
                ? `Partida finalizada: ganan ${room.state.gameState.winner === 'w' ? 'Blancas' : 'Negras'} (${room.state.gameState.winReason}).`
                : `Partida finalizada en tablas (${room.state.gameState.winReason}).`
            );
            broadcastPublicPlayers();
          }

          broadcastRoom(room, { type: 'room:state', state: room.state });
          return;
        }

        if (type === 'game:resign') {
          const player = room.state.players.find((p) => p.playerId === currentPlayerId);
          if (!player || player.color === 'spectator' || room.state.gameState.status !== 'playing') return;
          const winner: Color = player.color === 'w' ? 'b' : 'w';
          room.state.gameState.status = 'checkmate';
          room.state.gameState.winner = winner;
          room.state.gameState.winReason = `${player.name} se rindió`;
          room.state.status = 'finished';
          addSystemChat(room, `${player.name} se ha rendido. Ganan ${winner === 'w' ? 'Blancas' : 'Negras'}.`);
          broadcastRoom(room, { type: 'room:state', state: room.state });
          broadcastPublicPlayers();
          return;
        }

        if (type === 'game:offer_draw') {
          const player = room.state.players.find((p) => p.playerId === currentPlayerId);
          if (!player || player.color === 'spectator' || room.state.gameState.status !== 'playing') return;
          room.state.drawOfferFrom = player.color;
          addSystemChat(room, `${player.name} ofrece tablas.`);
          broadcastRoom(room, { type: 'room:state', state: room.state });
          return;
        }

        if (type === 'game:accept_draw') {
          const player = room.state.players.find((p) => p.playerId === currentPlayerId);
          if (!player || player.color === 'spectator' || !room.state.drawOfferFrom) return;
          if (room.state.drawOfferFrom === player.color) return;
          room.state.gameState.status = 'draw';
          room.state.gameState.winner = null;
          room.state.gameState.winReason = 'Tablas por mutuo acuerdo';
          room.state.status = 'finished';
          room.state.drawOfferFrom = null;
          addSystemChat(room, 'Partida finalizada en tablas por mutuo acuerdo.');
          broadcastRoom(room, { type: 'room:state', state: room.state });
          broadcastPublicPlayers();
          return;
        }

        if (type === 'game:rematch') {
          const player = room.state.players.find((p) => p.playerId === currentPlayerId);
          if (!player || player.color === 'spectator') return;
          if (!room.state.rematchVotes.includes(player.color)) {
            room.state.rematchVotes.push(player.color);
          }
          if (room.state.rematchVotes.includes('w') && room.state.rematchVotes.includes('b')) {
            // Swap colors on rematch
            for (const p of room.state.players) {
              if (p.color === 'w') p.color = 'b';
              else if (p.color === 'b') p.color = 'w';
            }
            room.state.gameState = createInitialGameState(room.state.gameState.variant);
            room.state.status = 'playing';
            room.state.rematchVotes = [];
            room.state.drawOfferFrom = null;
            addSystemChat(room, '¡Revancha iniciada con colores invertidos!');
            broadcastPublicPlayers();
          } else {
            addSystemChat(room, `${player.name} solicita revancha.`);
          }
          broadcastRoom(room, { type: 'room:state', state: room.state });
        }
      } catch (err) {
        console.error('WS message error:', err);
      }
    });

    ws.on('close', () => {
      let shouldBroadcastPlayers = false;

      if (presenceAccountId) {
        const sockMap = presenceSockets.get(presenceAccountId);
        if (sockMap) {
          sockMap.delete(ws);
          if (sockMap.size === 0) {
            presenceSockets.delete(presenceAccountId);
            if (store.players[presenceAccountId]) {
              store.players[presenceAccountId].lastSeenAt = Date.now();
              saveStore(store);
            }
          }
          shouldBroadcastPlayers = true;
        }
      }

      if (currentRoomCode) {
        const room = rooms.get(currentRoomCode);
        if (room) {
          room.sockets.delete(ws);
          if (currentPlayerId) {
            const p = room.state.players.find((pl) => pl.playerId === currentPlayerId);
            if (p) {
              p.connected = false;
              broadcastRoom(room, { type: 'room:state', state: room.state });
              shouldBroadcastPlayers = true;
            }
          }
        }
      }

      if (shouldBroadcastPlayers) {
        broadcastPublicPlayers();
      }
    });
  });

  // Periodic cleanup of stale empty rooms (>30 min)
  setInterval(() => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const [code, room] of rooms.entries()) {
      if (room.sockets.size === 0 && room.lastActivity < cutoff) {
        rooms.delete(code);
      }
    }
  }, 5 * 60 * 1000);

  // Automatic 2-hour snapshot backup for community & guest changes
  setInterval(() => {
    runServerBackup(false);
  }, SERVER_BACKUP_INTERVAL_MS);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Kronos Chess Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
