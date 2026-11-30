import fs from 'fs';
import http from 'http';
import path from 'path';
import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { WebSocket, WebSocketServer } from 'ws';
import { buildPresetVariants } from './src/engine/presets';
import { applyMove, createInitialGameState, getAllLegalMoves } from './src/engine/rules';
import type {
  ActivityStatus,
  ChatMessage,
  Color,
  Move,
  MultiplayerRoomState,
  PlayerAccount,
  PublicPlayerInfo,
  RoomPlayer,
  RoomSummary,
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
        profiles: parsed.profiles || {},
        players: parsed.players || {},
      };
    }
  } catch (err) {
    console.error('Error loading store:', err);
  }
  // Seed with featured presets as initial community showcase
  const seeded = buildPresetVariants().slice(0, 6);
  return { communityVariants: seeded, profiles: {}, players: {} };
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
