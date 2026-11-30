import React, { useMemo, useState } from 'react';
import {
  Check,
  RefreshCw,
  Search,
  Swords,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ActivityStatus, PlayerAccount, PublicPlayerInfo } from '../engine/types';

interface Props {
  account: PlayerAccount;
  publicPlayers: PublicPlayerInfo[];
  lastCheckedAt: number;
  checking: boolean;
  onCheckStatuses: () => void;
  onAddFriend: (friendId: string) => void;
  onRemoveFriend: (friendId: string) => void;
  onChallengeFriend: (friend: PublicPlayerInfo) => void;
}

const STATUS_META: Record<
  ActivityStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  'en linea': {
    label: 'En línea',
    dotClass: 'bg-emerald-400',
    badgeClass: 'text-emerald-400 border-emerald-500/35 bg-emerald-500/10',
  },
  'en partida': {
    label: 'En partida',
    dotClass: 'bg-amber-400',
    badgeClass: 'text-amber-300 border-amber-500/35 bg-amber-500/10',
  },
  offline: {
    label: 'Offline',
    dotClass: 'bg-stone-500',
    badgeClass: 'text-[var(--text-muted)] border-[var(--border-subtle)] bg-[var(--bg-canvas)]',
  },
};

function formatLastSeen(ts: number): string {
  if (!ts) return '';
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (mins < 1) return 'Activo recién';
  if (mins < 60) return `Hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Hace ${hrs} h`;
  return `Hace ${Math.floor(hrs / 24)} d`;
}

export const PlayersFriendsView: React.FC<Props> = ({
  account,
  publicPlayers,
  lastCheckedAt,
  checking,
  onCheckStatuses,
  onAddFriend,
  onRemoveFriend,
  onChallengeFriend,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ActivityStatus>('all');

  const friendSet = useMemo(() => new Set(account.friends), [account.friends]);

  const friendPlayers = useMemo(() => {
    return publicPlayers.filter((p) => friendSet.has(p.accountId));
  }, [publicPlayers, friendSet]);

  const filteredPublicPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publicPlayers.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      const full = `${p.firstName} ${p.lastName}`.toLowerCase();
      return full.includes(q);
    });
  }, [publicPlayers, search, statusFilter]);

  const onlineCount = useMemo(
    () => publicPlayers.filter((p) => p.status !== 'offline').length,
    [publicPlayers]
  );

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Real-Time Activity Check Bar */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[var(--accent-text)]" />
            <h1 className="font-display text-2xl font-semibold">
              Jugadores Públicos y Amigos
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            {publicPlayers.length} jugador(es) registrado(s) · {onlineCount} conectado(s) ahora mismo ·{' '}
            {friendPlayers.length} amigo(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {lastCheckedAt > 0 && (
            <span className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
              Último chequeo:{' '}
              {new Date(lastCheckedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          )}
          <button
            type="button"
            onClick={onCheckStatuses}
            disabled={checking}
            className="flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            Comprobar Estado de Actividad
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Friends List + Live Status Check */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">
              Mis Amigos ({friendPlayers.length})
            </h2>
            <span className="text-[11px] text-[var(--text-muted)]">
              Estado en tiempo real
            </span>
          </div>

          {friendPlayers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6 text-center space-y-2">
              <p className="text-sm font-medium">Aún no has agregado amigos</p>
              <p className="text-xs text-[var(--text-muted)]">
                Busca jugadores en la lista pública de la derecha y pulsa «Agregar» para comprobar su estado en línea, en partida u offline.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {friendPlayers.map((friend) => {
                const st = STATUS_META[friend.status];
                return (
                  <div
                    key={friend.accountId}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full shrink-0 border border-white/20 shadow-sm"
                        style={{ backgroundColor: friend.favoriteColor }}
                        title={`Color favorito: ${friend.favoriteColor}`}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">
                          {friend.firstName} {friend.lastName}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[var(--text-muted)]">
                          <span className="font-mono-tabular uppercase">
                            {friend.favoriteColor}
                          </span>
                          {friend.status === 'offline' && friend.lastSeenAt > 0 && (
                            <>
                              <span>·</span>
                              <span>{formatLastSeen(friend.lastSeenAt)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${st.badgeClass}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />
                        {st.label}
                      </span>

                      <button
                        type="button"
                        onClick={() => onChallengeFriend(friend)}
                        title="Crear sala e invitar a jugar"
                        className="rounded-lg border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] p-1.5 text-xs transition-colors"
                      >
                        <Swords className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveFriend(friend.accountId)}
                        title="Quitar de amigos"
                        className="rounded-lg border border-[var(--border-subtle)] hover:border-rose-500/50 hover:text-rose-400 p-1.5 text-xs transition-colors"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Public Players Directory (Nombre, Apellido, Color Favorito, Estado) */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">
              Lista de Jugadores Públicos
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre o apellido..."
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | ActivityStatus)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
              >
                <option value="all">Todos los estados</option>
                <option value="en linea">En línea</option>
                <option value="en partida">En partida</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-medium">Nombre</th>
                  <th className="py-2 px-3 font-medium">Apellido</th>
                  <th className="py-2 px-3 font-medium">Color favorito</th>
                  <th className="py-2 px-3 font-medium">Estado</th>
                  <th className="py-2 pl-3 text-right font-medium">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredPublicPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[var(--text-muted)]">
                      No hay jugadores que coincidan con el filtro actual.
                    </td>
                  </tr>
                ) : (
                  filteredPublicPlayers.map((player) => {
                    const isSelf = player.accountId === account.accountId;
                    const isFriend = friendSet.has(player.accountId);
                    const st = STATUS_META[player.status];

                    return (
                      <tr key={player.accountId} className="hover:bg-black/5 dark:hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 font-semibold">{player.firstName}</td>
                        <td className="py-2.5 px-3 font-medium">{player.lastName}</td>
                        <td className="py-2.5 px-3">
                          <div className="inline-flex items-center gap-2">
                            <span
                              className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                              style={{ backgroundColor: player.favoriteColor }}
                            />
                            <span className="font-mono-tabular uppercase text-[11px] text-[var(--text-muted)]">
                              {player.favoriteColor}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${st.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                            {st.label}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          {isSelf ? (
                            <span className="text-[11px] font-medium text-[var(--accent-text)]">
                              Tú
                            </span>
                          ) : isFriend ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                              <Check className="w-3 h-3" />
                              Amigo
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAddFriend(player.accountId)}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium transition-colors"
                            >
                              <UserPlus className="w-3 h-3 text-[var(--accent-text)]" />
                              Agregar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
