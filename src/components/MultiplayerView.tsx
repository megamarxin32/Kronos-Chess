import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  Globe,
  Handshake,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Swords,
  Users,
} from 'lucide-react';
import { findRoyalSquare, getLegalMovesForPiece, isKingInCheck } from '../engine/rules';
import type {
  ChatMessage,
  Color,
  Move,
  MultiplayerRoomState,
  RoomSummary,
  VariantDefinition,
} from '../engine/types';
import { soundFx } from '../utils/sound';
import { type BoardThemeId, type PieceStyleId } from '../utils/themes';
import { ChessBoard } from './ChessBoard';
import { ChessPieceSvg } from './ChessPieceSvg';

interface Props {
  playerName: string;
  playerId: string;
  activeVariant: VariantDefinition;
  allVariants: VariantDefinition[];
  communityVariants: VariantDefinition[];
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  pendingCreateVariant: VariantDefinition | null;
  onClearPendingCreate: () => void;
  onLoadVariantToPlay: (v: VariantDefinition) => void;
  onCloneToEditor: (v: VariantDefinition) => void;
  onRefreshCommunity: () => void;
}

export const MultiplayerView: React.FC<Props> = ({
  playerName,
  playerId,
  activeVariant,
  allVariants,
  communityVariants,
  themeId,
  pieceStyle,
  pendingCreateVariant,
  onClearPendingCreate,
  onLoadVariantToPlay,
  onCloneToEditor,
  onRefreshCommunity,
}) => {
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [roomState, setRoomState] = useState<MultiplayerRoomState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create / Join form states
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    pendingCreateVariant?.id || activeVariant.id
  );
  const [roomTitle, setRoomTitle] = useState<string>('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');
  const [preferredColor, setPreferredColor] = useState<'w' | 'b' | 'random'>('random');
  const [joinCode, setJoinCode] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);

  // In-game interaction states
  const [selectedSquare, setSelectedSquare] = useState<[number, number] | null>(null);
  const [pendingPromotions, setPendingPromotions] = useState<Move[] | null>(null);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [communityFilter, setCommunityFilter] = useState<string>('Todas');

  useEffect(() => {
    if (pendingCreateVariant) {
      setSelectedVariantId(pendingCreateVariant.id);
    }
  }, [pendingCreateVariant]);

  // Connect WebSocket
  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setErrorMsg(null);
        ws.send(JSON.stringify({ type: 'room:list' }));
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'room:list') {
            setPublicRooms(data.rooms || []);
          } else if (data.type === 'room:joined' || data.type === 'room:state') {
            setRoomState(data.state);
            setSelectedSquare(null);
            setPendingPromotions(null);
            if (data.type === 'room:state') {
              soundFx.playMove();
            }
          } else if (data.type === 'chat:message') {
            const msg = data.message as ChatMessage;
            setRoomState((prev) => {
              if (!prev) return prev;
              if (prev.chatMessages.some((m) => m.id === msg.id)) return prev;
              return { ...prev, chatMessages: [...prev.chatMessages, msg] };
            });
          } else if (data.type === 'error') {
            setErrorMsg(data.message);
          }
        } catch {
          // Ignore malformed WS frame
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByUser) {
          reconnectTimer = window.setTimeout(connect, 1800);
        }
      };
    };

    connect();
    return () => {
      closedByUser = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomState?.chatMessages.length]);

  const sendWs = (payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    } else {
      setErrorMsg('Reconectando con el servidor en tiempo real...');
    }
  };

  const handleCreateRoom = (overrideVariant?: VariantDefinition) => {
    const v =
      overrideVariant ||
      pendingCreateVariant ||
      allVariants.find((item) => item.id === selectedVariantId) ||
      communityVariants.find((item) => item.id === selectedVariantId) ||
      activeVariant;

    onClearPendingCreate();
    sendWs({
      type: 'room:create',
      variant: v,
      playerName,
      playerId,
      visibility,
      preferredColor,
      title: roomTitle.trim() || `Sala de ${playerName}`,
    });
  };

  const handleJoinRoom = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    sendWs({
      type: 'room:join',
      roomCode: clean,
      playerName,
      playerId,
    });
  };

  const mySeat = useMemo(() => {
    if (!roomState) return 'spectator';
    return roomState.players.find((p) => p.playerId === playerId)?.color || 'spectator';
  }, [roomState, playerId]);

  const legalMovesForSelected = useMemo(() => {
    if (!roomState || !selectedSquare) return [];
    const gs = roomState.gameState;
    if (gs.status !== 'playing' || mySeat === 'spectator' || gs.turn !== mySeat) return [];
    return getLegalMovesForPiece(gs, selectedSquare[0], selectedSquare[1]);
  }, [roomState, selectedSquare, mySeat]);

  const checkedSquare = useMemo(() => {
    if (!roomState) return null;
    const gs = roomState.gameState;
    if (gs.status !== 'playing') return null;
    if (!isKingInCheck(gs, gs.turn)) return null;
    return findRoyalSquare(gs, gs.turn);
  }, [roomState]);

  const handleSquareClick = (r: number, c: number) => {
    if (!roomState) return;
    const gs = roomState.gameState;
    if (gs.status !== 'playing' || mySeat === 'spectator' || gs.turn !== mySeat) return;

    const matching = legalMovesForSelected.filter((m) => m.to[0] === r && m.to[1] === c);
    if (matching.length > 0) {
      if (matching.length > 1 && matching.some((m) => m.promotionDefId)) {
        setPendingPromotions(matching);
      } else {
        sendWs({ type: 'game:move', move: matching[0] });
      }
      return;
    }

    const p = gs.board[r]?.[c];
    if (p && p.color === mySeat) {
      setSelectedSquare(
        selectedSquare?.[0] === r && selectedSquare?.[1] === c ? null : [r, c]
      );
    } else {
      setSelectedSquare(null);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendWs({ type: 'chat:send', text: chatInput });
    setChatInput('');
  };

  const handleCopyCode = () => {
    if (!roomState) return;
    navigator.clipboard?.writeText(roomState.roomCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  // ============================================================================
  // LIVE ROOM VIEW
  // ============================================================================
  if (roomState) {
    const gs = roomState.gameState;
    const whitePlayer = roomState.players.find((p) => p.color === 'w');
    const blackPlayer = roomState.players.find((p) => p.color === 'b');
    const spectators = roomState.players.filter((p) => p.color === 'spectator');
    const flipped = mySeat === 'b';

    return (
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Room Controls & Players */}
          <aside className="order-2 lg:order-1 lg:col-span-3 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold truncate">{roomState.title}</h3>
                <p className="text-xs text-[var(--text-muted)] truncate">{gs.variant.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setRoomState(null)}
                className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] text-xs text-[var(--text-muted)]"
                title="Salir de la sala"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            {/* Invite Code Box */}
            <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-1">
                <span>Código de Invitación</span>
                <span>{roomState.visibility === 'private' ? 'Privada' : 'Pública'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-lg font-bold tracking-wider text-[var(--accent-text)]">
                  {roomState.roomCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1 rounded-md bg-[var(--accent-soft)] hover:opacity-90 text-[var(--accent-text)] px-2.5 py-1 text-xs font-medium"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            </div>

            {/* Connection status */}
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span
                className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-[var(--accent-primary)]'}`}
              />
              <span>{wsConnected ? 'Sincronizado en tiempo real' : 'Reconectando...'}</span>
            </div>

            {/* Players */}
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex items-center justify-between rounded-lg bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-[#F6F1E7] border border-stone-400" />
                  <span className="font-medium">
                    {whitePlayer ? whitePlayer.name : 'Esperando Blancas...'}
                  </span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {whitePlayer ? (whitePlayer.connected ? 'Conectado' : 'Desconectado') : ''}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-[#1E2229] border border-stone-500" />
                  <span className="font-medium">
                    {blackPlayer ? blackPlayer.name : 'Esperando Negras...'}
                  </span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {blackPlayer ? (blackPlayer.connected ? 'Conectado' : 'Desconectado') : ''}
                </span>
              </div>

              {spectators.length > 0 && (
                <div className="text-[11px] text-[var(--text-muted)] px-1">
                  Espectadores: {spectators.map((s) => s.name).join(', ')}
                </div>
              )}
            </div>

            {/* Match Actions */}
            {mySeat !== 'spectator' && (
              <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                {gs.status === 'playing' ? (
                  <>
                    {roomState.drawOfferFrom && roomState.drawOfferFrom !== mySeat ? (
                      <button
                        type="button"
                        onClick={() => sendWs({ type: 'game:accept_draw' })}
                        className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white py-2 text-xs font-semibold"
                      >
                        <Handshake className="w-4 h-4" />
                        Aceptar Tablas
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => sendWs({ type: 'game:offer_draw' })}
                        className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] py-2 text-xs font-medium"
                      >
                        <Handshake className="w-3.5 h-3.5" />
                        Ofrecer Tablas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'game:resign' })}
                      className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 py-2 text-xs font-medium"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Rendirse
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'game:rematch' })}
                    className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white py-2.5 text-xs font-semibold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Solicitar Revancha ({roomState.rematchVotes.length}/2)
                  </button>
                )}
              </div>
            )}
          </aside>

          {/* Synchronized Board (First on Mobile!) */}
          <section className="order-1 lg:order-2 lg:col-span-6 flex flex-col items-center">
            <div className="w-full max-w-[720px] flex flex-wrap items-center justify-between gap-2 mb-3 px-1 text-sm">
              <div className="font-semibold">
                {roomState.status === 'waiting'
                  ? 'Esperando al segundo jugador...'
                  : gs.status === 'playing'
                    ? `Turno de ${gs.turn === 'w' ? 'Blancas' : 'Negras'}${gs.turn === mySeat ? ' (Tu turno)' : ''}`
                    : gs.winReason || 'Partida Finalizada'}
              </div>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                Jugada {gs.moveNumber} · Tu rol: {mySeat === 'w' ? 'Blancas' : mySeat === 'b' ? 'Negras' : 'Espectador'}
              </span>
            </div>

            {errorMsg && (
              <div className="w-full max-w-[720px] mb-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="relative w-full flex justify-center">
              <ChessBoard
                mode="play"
                gameState={gs}
                themeId={themeId}
                pieceStyle={pieceStyle}
                flipped={flipped}
                legalMovesForSelected={legalMovesForSelected}
                selectedSquare={selectedSquare}
                checkedSquare={checkedSquare}
                onSquareClick={handleSquareClick}
              />

              {pendingPromotions && (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 rounded-xl p-3">
                  <div className="max-w-[92vw] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 shadow-2xl">
                    <p className="text-sm font-semibold mb-3 text-center">Elige promoción</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {pendingPromotions.map((m) => {
                        const def = m.promotionDefId ? gs.variant.pieces[m.promotionDefId] : null;
                        if (!def) return null;
                        return (
                          <button
                            key={m.promotionDefId}
                            type="button"
                            onClick={() => sendWs({ type: 'game:move', move: m })}
                            className="flex flex-col items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] p-2.5 w-16"
                          >
                            <div className="w-9 h-9">
                              <ChessPieceSvg glyph={def.glyph} color={gs.turn} styleId={pieceStyle} code={def.code} />
                            </div>
                            <span className="text-[11px] truncate max-w-full">{def.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Integrated Real-Time Chat */}
          <aside className="order-3 lg:col-span-3 flex flex-col h-[360px] lg:h-[520px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <MessageSquare className="w-4 h-4 text-[var(--accent-text)]" />
                Chat de Sala
              </span>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                {roomState.players.length} en línea
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
              {roomState.chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.isSystem
                      ? 'text-[11px] text-[var(--accent-text)] italic py-0.5'
                      : 'rounded-lg bg-[var(--bg-canvas)] px-2.5 py-2'
                  }
                >
                  {!msg.isSystem && (
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-0.5">
                      <span className="font-semibold text-[var(--text-primary)]">{msg.senderName}</span>
                      <span className="font-mono-tabular">
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )}
                  <p className="break-words leading-relaxed">{msg.text}</p>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSendChat} className="p-2.5 border-t border-[var(--border-subtle)] flex gap-1.5">
              <input
                type="text"
                maxLength={400}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Escribe un mensaje..."
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-3 py-2 transition-colors"
                aria-label="Enviar mensaje"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </aside>
        </div>
      </div>
    );
  }

  // ============================================================================
  // LOBBY & COMMUNITY GALLERY VIEW
  // ============================================================================
  const filteredCommunity =
    communityFilter === 'Todas'
      ? communityVariants
      : communityVariants.filter((v) => v.category === communityFilter);

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 space-y-8">
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Top Split: Create Room + Join with Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold">Crear Sala Multijugador</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Genera un código de invitación único para jugar cualquier variante en tiempo real.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-[var(--accent-primary)]'}`} />
              <span>{wsConnected ? 'En línea' : 'Conectando'}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Variante de la Sala</label>
              <select
                value={selectedVariantId}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                {[...allVariants, ...communityVariants.filter((c) => !allVariants.some((a) => a.id === c.id))].map(
                  (v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} ({v.width}×{v.height})
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Nombre de la Sala</label>
              <input
                type="text"
                maxLength={60}
                value={roomTitle}
                onChange={(e) => setRoomTitle(e.target.value)}
                placeholder={`Sala de ${playerName}`}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Visibilidad</label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-canvas)] p-1">
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
                    visibility === 'private' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  Privada (Código)
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
                    visibility === 'public' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Pública
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Tu Bando</label>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--bg-canvas)] p-1">
                {(['w', 'b', 'random'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setPreferredColor(c)}
                    className={`rounded-md py-1.5 text-xs font-medium ${
                      preferredColor === c ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {c === 'w' ? 'Blancas' : c === 'b' ? 'Negras' : 'Azar'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleCreateRoom()}
            className="flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-5 py-2.5 text-xs font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            Crear Sala y Generar Código
          </button>
        </div>

        {/* Join with Invite Code + Public Rooms */}
        <div className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h3 className="font-display text-lg font-semibold">Unirse con Código Privado</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Ej. KRN-742A"
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono-tabular uppercase focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />
              <button
                type="button"
                onClick={() => handleJoinRoom(joinCode)}
                className="rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                Entrar
              </button>
            </div>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3 flex-1">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">Salas Públicas Activas</span>
              <button
                type="button"
                onClick={() => sendWs({ type: 'room:list' })}
                className="text-xs text-[var(--accent-text)] hover:underline flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                Actualizar
              </button>
            </div>

            {publicRooms.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4 text-center">
                No hay salas públicas abiertas ahora mismo. Crea una o únete con código privado.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {publicRooms.map((rm) => (
                  <div
                    key={rm.roomCode}
                    className="flex items-center justify-between rounded-lg bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{rm.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {rm.variantTitle} · {rm.dimensions} · {rm.playerCount}/2
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinRoom(rm.roomCode)}
                      className="rounded-md bg-[var(--accent-soft)] hover:opacity-90 text-[var(--accent-text)] px-2.5 py-1 text-xs font-medium shrink-0"
                    >
                      {rm.playerCount < 2 ? 'Jugar' : 'Ver'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Community Shared Variants Gallery */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-semibold">Galería de Variantes Compartidas</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Explora creaciones de la comunidad, clónalas en tu editor o abre una sala multijugador al instante.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--bg-surface)] p-1">
              {['Todas', 'Clásico', 'Histórico', 'Táctico', 'Fantasía', 'Comunidad'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCommunityFilter(cat)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    communityFilter === cat
                      ? 'bg-[var(--accent-primary)] text-white font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onRefreshCommunity}
              className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)]"
              title="Recargar galería"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCommunity.map((v) => (
            <div
              key={v.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between space-y-3"
            >
              <div>
                <h4 className="font-semibold text-base">{v.title}</h4>
                <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span>{v.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{v.width}×{v.height}</span>
                  <span aria-hidden="true">·</span>
                  <span>Por {v.authorName}</span>
                </div>
                <p className="mt-2 text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                  {v.description}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => onLoadVariantToPlay(v)}
                  className="flex-1 rounded-lg bg-[var(--bg-canvas)] hover:bg-[var(--accent-soft)] py-1.5 text-xs font-medium transition-colors"
                >
                  Probar vs IA
                </button>
                <button
                  type="button"
                  onClick={() => onCloneToEditor(v)}
                  className="flex-1 rounded-lg bg-[var(--bg-canvas)] hover:bg-[var(--accent-soft)] py-1.5 text-xs font-medium transition-colors"
                >
                  Clonar
                </button>
                <button
                  type="button"
                  onClick={() => handleCreateRoom(v)}
                  className="flex items-center justify-center gap-1 rounded-lg bg-[var(--accent-soft)] hover:opacity-90 text-[var(--accent-text)] px-3 py-1.5 text-xs font-semibold transition-colors"
                >
                  <Swords className="w-3.5 h-3.5" />
                  Sala
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
