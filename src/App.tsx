import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  Blocks,
  Bot,
  CheckCircle2,
  Clock,
  Cloud,
  CloudDownload,
  CloudUpload,
  Grid,
  LogIn,
  LogOut,
  Moon,
  Palette,
  Play,
  Sparkles,
  Sun,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import { AccountGate } from './components/AccountGate';
import { BoardEditorView } from './components/BoardEditorView';
import { ChessPieceSvg } from './components/ChessPieceSvg';
import { GitHubBoardsView } from './components/GitHubBoardsView';
import { MultiplayerView } from './components/MultiplayerView';
import { PieceStudioView } from './components/PieceStudioView';
import { PlayArenaView } from './components/PlayArenaView';
import { PlayersFriendsView } from './components/PlayersFriendsView';
import { StudioTooltip } from './components/StudioTooltip';
import { buildPresetVariants } from './engine/presets';
import type {
  GitHubBoardEntry,
  PlayerAccount,
  PublicPlayerInfo,
  VariantDefinition,
} from './engine/types';
import {
  BACKUP_INTERVAL_HOURS,
  BACKUP_INTERVAL_MS,
  type CloudBackupRecord,
  deleteCloudVariant,
  publishPublicVariantToFirestore,
  restoreCloudVariants,
  runCloudBackup,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuth,
} from './firebase';
import {
  applyThemeCssVars,
  BOARD_THEMES,
  type BoardThemeId,
  PIECE_STYLES,
  type PieceStyleId,
  SPECIAL_SKINS,
} from './utils/themes';

type AppPage = 'home' | 'play' | 'studio' | 'multiplayer' | 'github' | 'players';
type StudioTab = 'pieces' | 'board';

const PRESET_VARIANTS = buildPresetVariants();

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface ServerBackupInfo {
  lastBackupAt: number;
  storeDirty: boolean;
  backups: {
    filename: string;
    createdAt: number;
    variantCount: number;
    profileCount: number;
  }[];
}

function formatRelativeTime(ts: number): string {
  if (!ts) return 'Sin respaldos aún';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Hace unos segundos';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return `Hace ${hrs} h ${mins} min`;
}

export default function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [studioTab, setStudioTab] = useState<StudioTab>('pieces');
  const [darkUi, setDarkUi] = useState<boolean>(() => loadLocal('kronos_dark_ui', true));
  const [themeId, setThemeId] = useState<BoardThemeId>(() =>
    loadLocal('kronos_board_theme', 'slate_walnut')
  );
  const [pieceStyle, setPieceStyle] = useState<PieceStyleId>(() =>
    loadLocal('kronos_piece_style', 'staunton')
  );

  // Mandatory Browser Account (Nombre, Apellido, Color favorito)
  const [account, setAccount] = useState<PlayerAccount | null>(() =>
    loadLocal<PlayerAccount | null>('kronos_account', null)
  );
  const [publicPlayers, setPublicPlayers] = useState<PublicPlayerInfo[]>([]);
  const [lastStatusCheckAt, setLastStatusCheckAt] = useState<number>(0);
  const [checkingStatuses, setCheckingStatuses] = useState<boolean>(false);
  const [inArenaMatch, setInArenaMatch] = useState<boolean>(false);
  const presenceWsRef = useRef<WebSocket | null>(null);
  const inArenaMatchRef = useRef<boolean>(false);

  const playerId = account?.accountId || 'guest_pending';
  const playerName = account ? `${account.firstName} ${account.lastName}`.trim() : 'Jugador';

  const [personalVariants, setPersonalVariants] = useState<VariantDefinition[]>(() =>
    loadLocal('kronos_personal_variants', [])
  );
  const [communityVariants, setCommunityVariants] = useState<VariantDefinition[]>([]);
  const [activeVariant, setActiveVariant] = useState<VariantDefinition>(() =>
    JSON.parse(JSON.stringify(PRESET_VARIANTS[0]))
  );
  const [pendingCreateVariant, setPendingCreateVariant] = useState<VariantDefinition | null>(null);

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editFirstName, setEditFirstName] = useState(account?.firstName || '');
  const [editLastName, setEditLastName] = useState(account?.lastName || '');
  const [editFavColor, setEditFavColor] = useState(account?.favoriteColor || '#C88D4E');
  const [profileCodeInput, setProfileCodeInput] = useState(playerId);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Cloud & 2-hour backup state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<number>(() =>
    loadLocal('kronos_last_backup_at', 0)
  );
  const [backupDirty, setBackupDirty] = useState<boolean>(() =>
    loadLocal('kronos_backup_dirty', false)
  );
  const [cloudBackups, setCloudBackups] = useState<CloudBackupRecord[]>([]);
  const [serverBackupInfo, setServerBackupInfo] = useState<ServerBackupInfo>({
    lastBackupAt: 0,
    storeDirty: false,
    backups: [],
  });
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const backupBusyRef = useRef(false);

  // Apply complete theme palette CSS vars whenever themeId or darkUi changes
  useEffect(() => {
    applyThemeCssVars(themeId, darkUi);
    localStorage.setItem('kronos_dark_ui', JSON.stringify(darkUi));
    localStorage.setItem('kronos_board_theme', JSON.stringify(themeId));
  }, [themeId, darkUi]);

  useEffect(() => {
    localStorage.setItem('kronos_piece_style', JSON.stringify(pieceStyle));
  }, [pieceStyle]);

  useEffect(() => {
    if (account) {
      localStorage.setItem('kronos_account', JSON.stringify(account));
      setEditFirstName(account.firstName);
      setEditLastName(account.lastName);
      setEditFavColor(account.favoriteColor);
      setProfileCodeInput(account.accountId);
    } else {
      localStorage.removeItem('kronos_account');
    }
  }, [account]);

  useEffect(() => {
    localStorage.setItem('kronos_personal_variants', JSON.stringify(personalVariants));
  }, [personalVariants]);

  useEffect(() => {
    localStorage.setItem('kronos_last_backup_at', JSON.stringify(lastBackupAt));
  }, [lastBackupAt]);

  useEffect(() => {
    localStorage.setItem('kronos_backup_dirty', JSON.stringify(backupDirty));
  }, [backupDirty]);

  // Keep server synced & hydrate saved account variants on boot when returning with a saved browser account
  useEffect(() => {
    if (!account) return;
    fetch('/api/accounts/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: account.accountId,
        firstName: account.firstName,
        lastName: account.lastName,
        favoriteColor: account.favoriteColor,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.players) {
          setPublicPlayers(data.players);
          setLastStatusCheckAt(Date.now());
        }
        if (data?.account && Array.isArray(data.account.friends)) {
          setAccount((prev) =>
            prev ? { ...prev, friends: data.account.friends } : prev
          );
        }
      })
      .catch(() => {});

    fetch(`/api/profiles/${encodeURIComponent(account.accountId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const serverSaved = data?.profile?.savedVariants;
        if (Array.isArray(serverSaved) && serverSaved.length > 0) {
          setPersonalVariants((prev) => {
            const map = new Map<string, VariantDefinition>();
            for (const v of prev) map.set(v.id, v);
            for (const sv of serverSaved) {
              if (!map.has(sv.id)) map.set(sv.id, sv);
            }
            return Array.from(map.values());
          });
        }
      })
      .catch(() => {});
  }, [account?.accountId]);

  // Global WebSocket Presence Connection (real-time en linea / en partida / offline)
  useEffect(() => {
    if (!account) return;
    let closedByEffect = false;
    let reconnectTimer: number | null = null;

    const connectPresence = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      presenceWsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'presence:register',
            accountId: account.accountId,
            firstName: account.firstName,
            lastName: account.lastName,
            favoriteColor: account.favoriteColor,
            status: inArenaMatchRef.current ? 'en partida' : 'en linea',
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'players:list' || data.type === 'players:update') {
            if (Array.isArray(data.players)) {
              setPublicPlayers(data.players);
              setLastStatusCheckAt(Date.now());
            }
            if (Array.isArray(data.friends)) {
              setAccount((prev) => (prev ? { ...prev, friends: data.friends } : prev));
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (presenceWsRef.current === ws) presenceWsRef.current = null;
        if (!closedByEffect) {
          reconnectTimer = window.setTimeout(connectPresence, 2500);
        }
      };
    };

    connectPresence();
    return () => {
      closedByEffect = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      presenceWsRef.current?.close();
      presenceWsRef.current = null;
    };
  }, [account?.accountId, account?.firstName, account?.lastName, account?.favoriteColor]);

  // Push live 'en partida' / 'en linea' transition
  useEffect(() => {
    inArenaMatchRef.current = inArenaMatch;
    const ws = presenceWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'presence:status',
          status: inArenaMatch ? 'en partida' : 'en linea',
        })
      );
    }
  }, [inArenaMatch]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = subscribeAuth((user) => {
      setFirebaseUser(user);
    });
    return unsub;
  }, []);

  const fetchServerBackups = useCallback(async () => {
    try {
      const res = await fetch('/api/backups');
      if (res.ok) {
        const data = await res.json();
        setServerBackupInfo({
          lastBackupAt: Number(data.lastBackupAt || 0),
          storeDirty: Boolean(data.storeDirty),
          backups: Array.isArray(data.backups) ? data.backups : [],
        });
      }
    } catch {
      // Offline fallback
    }
  }, []);

  const fetchCommunityVariants = useCallback(async () => {
    try {
      const res = await fetch('/api/variants');
      if (res.ok) {
        const data = await res.json();
        setCommunityVariants(data.variants || []);
      }
    } catch {
      // Offline fallback uses presets
    }
  }, []);

  useEffect(() => {
    fetchCommunityVariants();
    fetchServerBackups();
  }, [fetchCommunityVariants, fetchServerBackups]);

  const handleCheckStatuses = useCallback(async () => {
    setCheckingStatuses(true);
    try {
      const ws = presenceWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'presence:check' }));
      }
      const res = await fetch('/api/players');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.players)) {
          setPublicPlayers(data.players);
          setLastStatusCheckAt(Date.now());
        }
      }
    } finally {
      setCheckingStatuses(false);
    }
  }, []);

  const handleAddFriend = useCallback(
    async (friendId: string) => {
      if (!account) return;
      try {
        const res = await fetch('/api/friends/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accountId: account.accountId, friendId }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.friends)) {
            setAccount((prev) => (prev ? { ...prev, friends: data.friends } : prev));
          }
          if (Array.isArray(data.players)) {
            setPublicPlayers(data.players);
          }
        }
      } catch {
        // Ignore network failure
      }
    },
    [account]
  );

  const handleRemoveFriend = useCallback(
    async (friendId: string) => {
      if (!account) return;
      try {
        const res = await fetch('/api/friends/remove', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accountId: account.accountId, friendId }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.friends)) {
            setAccount((prev) => (prev ? { ...prev, friends: data.friends } : prev));
          }
          if (Array.isArray(data.players)) {
            setPublicPlayers(data.players);
          }
        }
      } catch {
        // Ignore network failure
      }
    },
    [account]
  );

  // Execute cloud backup (validates variant titles for Firestore rules compliance)
  const executeCloudBackup = useCallback(
    async (user: FirebaseUser, variantsToSave: VariantDefinition[], isAuto = false) => {
      if (backupBusyRef.current) return;
      backupBusyRef.current = true;
      setBackupBusy(true);
      setBackupMsg(null);
      try {
        const safeVariants = variantsToSave.map((v) => ({
          ...v,
          title:
            v.title && v.title.trim().length >= 2
              ? v.title.trim().slice(0, 80)
              : 'Variante Personalizada',
          authorName: (v.authorName || playerName || 'Jugador').trim().slice(0, 40) || 'Jugador',
        }));
        const record = await runCloudBackup(
          user,
          playerName.trim() || user.displayName || 'Jugador',
          safeVariants
        );
        setLastBackupAt(record.createdAtMs);
        setBackupDirty(false);
        setCloudBackups((prev) => [record, ...prev.filter((b) => b.backupId !== record.backupId)].slice(0, 8));
        setBackupMsg(
          isAuto
            ? `Respaldo programado (cada ${BACKUP_INTERVAL_HOURS} h) completado: ${record.variantCount} variante(s).`
            : `Respaldo en la nube guardado (${record.variantCount} variante(s)).`
        );
      } catch (err) {
        console.error('Error en respaldo de Firestore:', err);
        setBackupMsg('No se pudo completar el respaldo en Firestore.');
      } finally {
        backupBusyRef.current = false;
        setBackupBusy(false);
      }
    },
    [playerName]
  );

  // Load cloud metadata when signed in + 2-hour automatic backup scheduler
  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;

    const loadAndMaybeBackup = async () => {
      try {
        const { backups } = await restoreCloudVariants(firebaseUser);
        if (!cancelled) {
          setCloudBackups(backups);
        }
      } catch {
        // Ignore initial listing error
      }
      if (!cancelled && backupDirty && Date.now() - lastBackupAt >= BACKUP_INTERVAL_MS) {
        await executeCloudBackup(firebaseUser, personalVariants, true);
      }
    };

    loadAndMaybeBackup();

    const timer = window.setInterval(() => {
      if (backupDirty && Date.now() - lastBackupAt >= BACKUP_INTERVAL_MS) {
        executeCloudBackup(firebaseUser, personalVariants, true);
      }
    }, 5 * 60 * 1000); // Revisa cada 5 min si pasaron 2 horas con cambios pendientes

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [firebaseUser, backupDirty, lastBackupAt, personalVariants, executeCloudBackup]);

  const allAvailableVariants = useMemo(() => {
    const map = new Map<string, VariantDefinition>();
    for (const v of personalVariants) map.set(v.id, v);
    for (const v of PRESET_VARIANTS) if (!map.has(v.id)) map.set(v.id, v);
    return Array.from(map.values());
  }, [personalVariants]);

  const handleSavePersonal = (v: VariantDefinition) => {
    const cleanTitle =
      v.title && v.title.trim().length >= 2 ? v.title.trim().slice(0, 80) : 'Variante Sin Título';
    const clean: VariantDefinition = {
      ...JSON.parse(JSON.stringify(v)),
      id: v.id.startsWith('preset_') ? `custom_${Date.now().toString(36)}` : v.id,
      title: cleanTitle,
      authorName: playerName,
      authorId: playerId,
      createdAt: Date.now(),
    };
    setActiveVariant(clean);
    setBackupDirty(true);
    setPersonalVariants((prev) => {
      const exists = prev.some((item) => item.id === clean.id);
      const next = exists ? prev.map((item) => (item.id === clean.id ? clean : item)) : [clean, ...prev];
      // Background sync to hybrid server profile
      fetch(`/api/profiles/${encodeURIComponent(playerId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: playerName, savedVariants: next }),
      })
        .then(() => fetchServerBackups())
        .catch(() => {});
      return next;
    });
  };

  const handleDeletePersonal = async (variantId: string) => {
    setBackupDirty(true);
    setPersonalVariants((prev) => {
      const next = prev.filter((item) => item.id !== variantId);
      fetch(`/api/profiles/${encodeURIComponent(playerId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: playerName, savedVariants: next }),
      }).catch(() => {});
      return next;
    });
    if (firebaseUser) {
      try {
        await deleteCloudVariant(firebaseUser, variantId);
      } catch {
        // Ignore if not yet backed up in cloud
      }
    }
  };

  const handleCollectGitHubBoard = async (entry: GitHubBoardEntry) => {
    const stableId = `gh_acc_${entry.id}`;
    const cloned: VariantDefinition = {
      ...JSON.parse(JSON.stringify(entry.variant)),
      id: stableId,
      authorName: entry.repoFullName,
      authorId: playerId,
      createdAt: Date.now(),
    };
    setBackupDirty(true);
    setPersonalVariants((prev) => {
      if (prev.some((v) => v.id === stableId)) return prev;
      const next = [cloned, ...prev];
      fetch(`/api/profiles/${encodeURIComponent(playerId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: playerName, savedVariants: next }),
      })
        .then(() => fetchServerBackups())
        .catch(() => {});
      return next;
    });
    try {
      await fetch(`/api/github-boards/${encodeURIComponent(entry.id)}/collect`, {
        method: 'POST',
      });
    } catch {
      // ignore non-critical counter increment failure
    }
  };

  const handlePublishCommunity = async (v: VariantDefinition): Promise<boolean> => {
    try {
      const cleanTitle =
        v.title && v.title.trim().length >= 2 ? v.title.trim().slice(0, 80) : 'Variante Comunitaria';
      const payload: VariantDefinition = {
        ...JSON.parse(JSON.stringify(v)),
        id: v.id.startsWith('preset_') ? `pub_${Date.now().toString(36)}` : v.id,
        title: cleanTitle,
        authorName: playerName.trim() || 'Creador Invitado',
        authorId: playerId,
        isPublic: true,
        createdAt: Date.now(),
      };
      const res = await fetch('/api/variants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variant: payload }),
      });
      if (!res.ok) return false;
      if (firebaseUser) {
        try {
          await publishPublicVariantToFirestore(firebaseUser, payload);
        } catch {
          // Server publish already succeeded
        }
      }
      await fetchCommunityVariants();
      await fetchServerBackups();
      return true;
    } catch {
      return false;
    }
  };

  const handleSyncProfile = async () => {
    setProfileMsg(null);
    const cleanId = profileCodeInput.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanId) return;
    try {
      const res = await fetch(`/api/profiles/${encodeURIComponent(cleanId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.profile) {
          if (Array.isArray(data.profile.savedVariants)) {
            setPersonalVariants(data.profile.savedVariants);
          }
          setProfileMsg(
            `Biblioteca "${cleanId}" cargada (${data.profile.savedVariants?.length || 0} variantes).`
          );
          return;
        }
      }
      await fetch(`/api/profiles/${encodeURIComponent(cleanId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: playerName, savedVariants: personalVariants }),
      });
      setBackupDirty(true);
      setProfileMsg(`Biblioteca vinculada y guardada bajo el código "${cleanId}".`);
    } catch {
      setProfileMsg('No se pudo conectar con el servidor de perfiles.');
    }
  };

  const handleUpdateAccountDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    const f = editFirstName.trim();
    const l = editLastName.trim();
    if (!f || !l || !/^#[0-9A-Fa-f]{6}$/.test(editFavColor)) {
      setProfileMsg('Ingresa nombre, apellido y un color válido.');
      return;
    }
    try {
      const res = await fetch('/api/accounts/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: account.accountId,
          firstName: f,
          lastName: l,
          favoriteColor: editFavColor,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.account) setAccount(data.account);
        if (Array.isArray(data.players)) setPublicPlayers(data.players);
        setProfileMsg('Datos de cuenta actualizados.');
      }
    } catch {
      setProfileMsg('No se pudieron guardar los cambios.');
    }
  };

  const handleLogoutAccount = () => {
    presenceWsRef.current?.close();
    presenceWsRef.current = null;
    setShowProfileModal(false);
    setAccount(null);
  };

  const handleGoogleLogin = async () => {
    setBackupMsg(null);
    try {
      await signInWithGoogle();
      setBackupMsg('Cuenta Google conectada. Respaldo cada 2 horas activado.');
    } catch {
      setBackupMsg('Inicio de sesión cancelado o bloqueado por el navegador.');
    }
  };

  const handleGoogleLogout = async () => {
    setBackupMsg(null);
    try {
      await signOutGoogle();
      setCloudBackups([]);
      setBackupMsg('Sesión de respaldo desconectada.');
    } catch {
      setBackupMsg('No se pudo cerrar la sesión.');
    }
  };

  const handleRestoreFromCloud = async () => {
    if (!firebaseUser) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const { variants, backups } = await restoreCloudVariants(firebaseUser);
      setCloudBackups(backups);
      if (variants.length > 0) {
        setPersonalVariants((prev) => {
          const map = new Map<string, VariantDefinition>();
          for (const v of prev) map.set(v.id, v);
          for (const v of variants) map.set(v.id, v);
          return Array.from(map.values());
        });
        setBackupDirty(false);
        setBackupMsg(`Restauradas ${variants.length} variante(s) desde la base de datos.`);
      } else {
        setBackupMsg('No hay variantes guardadas todavía en tu respaldo en la nube.');
      }
    } catch {
      setBackupMsg('Error al consultar tu respaldo en Firestore.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleServerSnapshotNow = async () => {
    setBackupBusy(true);
    try {
      const res = await fetch('/api/backups/now', { method: 'POST' });
      if (res.ok) {
        await fetchServerBackups();
        setBackupMsg('Snapshot local del servidor generado.');
      }
    } catch {
      setBackupMsg('Error al crear snapshot en el servidor.');
    } finally {
      setBackupBusy(false);
    }
  };

  const openVariantInPlay = (v: VariantDefinition) => {
    setActiveVariant(JSON.parse(JSON.stringify(v)));
    setPage('play');
  };

  const openVariantInStudio = (v: VariantDefinition, tab: StudioTab = 'board') => {
    setActiveVariant(JSON.parse(JSON.stringify(v)));
    setStudioTab(tab);
    setPage('studio');
  };

  const hostMultiplayerWithVariant = (v: VariantDefinition) => {
    setPendingCreateVariant(JSON.parse(JSON.stringify(v)));
    setPage('multiplayer');
  };

  const nextBackupInMinutes = useMemo(() => {
    if (!lastBackupAt) return 0;
    const elapsed = Date.now() - lastBackupAt;
    const remaining = Math.max(0, BACKUP_INTERVAL_MS - elapsed);
    return Math.ceil(remaining / 60000);
  }, [lastBackupAt, showProfileModal]);

  if (!account) {
    return (
      <AccountGate
        onLoginSuccess={(acc, initialPlayers) => {
          setAccount(acc);
          setPublicPlayers(initialPlayers);
          setLastStatusCheckAt(Date.now());
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200">
      {/* 3-Zone Top Bar Contract */}
      <header className="md:sticky md:top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => setPage('home')}
            className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0 hover:text-[var(--accent-text)] transition-colors"
          >
            Kronos Chess
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium text-[var(--text-muted)]">
            <button
              type="button"
              onClick={() => setPage('home')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                page === 'home'
                  ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              Inicio
            </button>
            <button
              type="button"
              onClick={() => setPage('play')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                page === 'play'
                  ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              Jugar IA
            </button>
            <button
              type="button"
              onClick={() => setPage('studio')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                page === 'studio'
                  ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              Estudio
            </button>
            <button
              type="button"
              onClick={() => setPage('multiplayer')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                page === 'multiplayer'
                  ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              Multijugador
            </button>
            <button
              type="button"
              onClick={() => setPage('github')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                page === 'github'
                  ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              Tableros GitHub
            </button>
            <button
              type="button"
              onClick={() => {
                handleCheckStatuses();
                setPage('players');
              }}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                page === 'players'
                  ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              Jugadores
            </button>
          </nav>

          {/* Zone 3: 1 primary account & profile button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                fetchServerBackups();
                setShowProfileModal(true);
              }}
              className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              <span
                className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                style={{ backgroundColor: account.favoriteColor }}
              />
              <span className="max-w-[110px] sm:max-w-[140px] truncate">{playerName}</span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  inArenaMatch ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                title={inArenaMatch ? 'En partida' : 'En línea'}
              />
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="flex md:hidden border-t border-[var(--border-subtle)] px-2 py-1.5 gap-1 justify-start sm:justify-around text-xs font-medium overflow-x-auto">
          {(
            [
              ['home', 'Inicio'],
              ['play', 'Jugar IA'],
              ['studio', 'Estudio'],
              ['multiplayer', 'Salas'],
              ['github', 'GitHub'],
              ['players', 'Jugadores'],
            ] as [AppPage, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'players') handleCheckStatuses();
                setPage(id);
              }}
              className={`px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
                page === id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {page === 'home' && (
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 sm:py-8 space-y-8 sm:space-y-10">
            {/* Hero Showcase */}
            <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#15181E] min-h-[340px] sm:min-h-[380px] flex items-center">
              <img
                src="/src/assets/images/kronos_studio_backdrop_1795623852176.jpg"
                alt="Tablero artesanal en pizarra oscura y madera de nogal"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-right opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#111419] via-[#111419]/88 to-transparent" />

              <div className="relative z-10 max-w-2xl p-5 sm:p-12 space-y-4 sm:space-y-5">
                <p className="text-xs font-medium" style={{ color: BOARD_THEMES[themeId].accentHex }}>
                  Estudio Técnico de Ajedrez · Tableros 4×4 a 12×12
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#F3EFEA] leading-[1.12] text-balance">
                  Diseña reglas propias, entrena con IA y compite en línea
                </h1>
                <p className="text-sm sm:text-base text-[#C8C3BA] leading-relaxed max-w-xl">
                  Crea piezas inéditas combinando presets, bloques visuales o código JavaScript, pinta casillas especiales y reta a 15 niveles de inteligencia artificial o a tus amigos con código privado.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setPage('play')}
                    className="flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" />
                    Jugar contra IA
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage('studio')}
                    className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 hover:bg-white/10 text-[#F3EFEA] px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    <Blocks className="w-4 h-4" style={{ color: BOARD_THEMES[themeId].accentHex }} />
                    Abrir Estudio
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage('multiplayer')}
                    className="flex items-center gap-2 rounded-lg border border-white/15 hover:bg-white/5 text-[#C8C3BA] px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    <Swords className="w-4 h-4" />
                    Salas en Línea
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage('github')}
                    className="flex items-center gap-2 rounded-lg border border-white/15 hover:bg-white/5 text-[#C8C3BA] px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    Tableros GitHub
                  </button>
                </div>
              </div>
            </section>

            {/* Visual Theme & Piece Customization Section */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Palette className="w-4 h-4 text-[var(--accent-text)]" />
                  <span>Tema Visual del Estudio y Tableros</span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex items-center gap-2">
                    <span className="text-[var(--text-muted)]">Estilo de Piezas:</span>
                    <select
                      value={pieceStyle}
                      onChange={(e) => setPieceStyle(e.target.value as PieceStyleId)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                    >
                      {PIECE_STYLES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={() => setDarkUi(!darkUi)}
                    className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)] px-3 py-1.5 font-medium transition-colors"
                  >
                    {darkUi ? (
                      <Moon className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    )}
                    {darkUi ? 'Modo Oscuro' : 'Modo Claro'}
                  </button>
                </div>
              </div>

              {/* 5 Special Coordinated Skins (Board + Pieces) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    5 Skins Especiales (Tablero + Piezas coordinadas)
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Transforman tanto el tablero como el diseño de cada pieza
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {SPECIAL_SKINS.map((skin) => {
                    const selected = themeId === skin.themeId && pieceStyle === skin.pieceStyle;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        onClick={() => {
                          setThemeId(skin.themeId);
                          setPieceStyle(skin.pieceStyle);
                        }}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                          selected
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50'
                        }`}
                      >
                        {/* 2x2 Mini Board + Live Piece Preview */}
                        <div
                          className="relative w-10 h-10 rounded-md overflow-hidden shrink-0 grid grid-cols-2 grid-rows-2 border"
                          style={{ borderColor: skin.accentHex }}
                        >
                          <div style={{ backgroundColor: skin.lightSquare }} />
                          <div style={{ backgroundColor: skin.darkSquare }} />
                          <div style={{ backgroundColor: skin.darkSquare }} />
                          <div style={{ backgroundColor: skin.lightSquare }} />
                          <div className="absolute inset-0 flex items-center justify-center p-1">
                            <ChessPieceSvg glyph="knight" color="w" styleId={skin.pieceStyle} />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate text-[var(--text-primary)]">
                            {skin.name}
                          </div>
                          <div className="text-[11px] truncate text-[var(--text-muted)]">
                            {skin.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Classic Board Theme Swatches */}
              <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
                <span className="block text-xs font-medium text-[var(--text-muted)]">
                  Temas Clásicos de Tablero
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {Object.values(BOARD_THEMES)
                    .filter((t) => !t.isSpecialSkin)
                    .map((theme) => {
                      const selected = themeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setThemeId(theme.id)}
                          className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all ${
                            selected
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50'
                          }`}
                        >
                          {/* 2x2 Mini Board Swatch */}
                          <div
                            className="w-9 h-9 rounded-md overflow-hidden shrink-0 grid grid-cols-2 grid-rows-2 border"
                            style={{ borderColor: theme.frameBorder }}
                          >
                            <div style={{ backgroundColor: theme.lightSquare }} />
                            <div style={{ backgroundColor: theme.darkSquare }} />
                            <div style={{ backgroundColor: theme.darkSquare }} />
                            <div style={{ backgroundColor: theme.lightSquare }} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold truncate text-[var(--text-primary)]">
                              {theme.name}
                            </div>
                            <div className="text-[11px] truncate text-[var(--text-muted)]">
                              {theme.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>
            </section>

            {/* Personal Library if any */}
            {personalVariants.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold">Tus Variantes Guardadas</h2>
                  <button
                    type="button"
                    onClick={() => {
                      fetchServerBackups();
                      setShowProfileModal(true);
                    }}
                    className="text-xs text-[var(--accent-text)] hover:underline flex items-center gap-1.5"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    {firebaseUser
                      ? backupDirty
                        ? 'Cambios pendientes de respaldo (cada 2 h)'
                        : `Respaldado (${formatRelativeTime(lastBackupAt)})`
                      : 'Conectar respaldo gratis en la nube'}
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {personalVariants.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-4 flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-base">{v.title}</h3>
                          <button
                            type="button"
                            onClick={() => handleDeletePersonal(v.id)}
                            title="Eliminar variante guardada"
                            className="p-1 text-[var(--text-muted)] hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span>Personal</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {v.width}×{v.height}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{Object.keys(v.pieces).length} piezas</span>
                        </div>
                        <p className="mt-2 text-xs text-[var(--text-muted)] line-clamp-2">
                          {v.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                        <button
                          type="button"
                          onClick={() => openVariantInPlay(v)}
                          className="flex-1 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white py-1.5 text-xs font-semibold transition-colors"
                        >
                          Jugar vs IA
                        </button>
                        <button
                          type="button"
                          onClick={() => openVariantInStudio(v, 'board')}
                          className="flex-1 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] py-1.5 text-xs font-medium transition-colors"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => hostMultiplayerWithVariant(v)}
                          className="rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium transition-colors"
                        >
                          Sala
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Preset Variants Collection */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-2xl font-semibold">
                    Biblioteca de Variantes Preestablecidas
                  </h2>
                  <p className="text-sm text-[var(--text-muted)]">
                    Elige una base clásica, histórica o fantástica para jugar al instante o modificarla en el estudio.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {PRESET_VARIANTS.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <h3 className="font-semibold text-base">{v.title}</h3>
                      <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span>{v.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {v.width}×{v.height}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {v.rules.victoryMode === 'king_of_the_hill'
                            ? 'Colina del Rey'
                            : v.rules.victoryMode === 'three_check'
                              ? 'Tres Jaques'
                              : v.rules.victoryMode === 'regicide'
                                ? 'Regicidio'
                                : 'Jaque Mate'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-[var(--text-muted)] leading-relaxed">
                        {v.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => openVariantInPlay(v)}
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white py-1.5 text-xs font-semibold transition-colors"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        Jugar IA
                      </button>
                      <button
                        type="button"
                        onClick={() => openVariantInStudio(v, 'board')}
                        className="flex-1 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] py-1.5 text-xs font-medium transition-colors"
                      >
                        Personalizar
                      </button>
                      <button
                        type="button"
                        onClick={() => hostMultiplayerWithVariant(v)}
                        className="rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium transition-colors"
                      >
                        Sala
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {page === 'play' && (
          <PlayArenaView
            variant={activeVariant}
            allVariants={allAvailableVariants}
            onSelectVariant={(v) => setActiveVariant(JSON.parse(JSON.stringify(v)))}
            themeId={themeId}
            onChangeTheme={setThemeId}
            pieceStyle={pieceStyle}
            onChangePieceStyle={setPieceStyle}
            darkUi={darkUi}
            onToggleDarkUi={() => setDarkUi((prev) => !prev)}
            onOpenStudio={() => setPage('studio')}
            onHostMultiplayer={hostMultiplayerWithVariant}
            onActivityChange={setInArenaMatch}
          />
        )}

        {page === 'studio' && (
          <div>
            {/* Studio Sub-Navigation Toolbar */}
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] p-1">
                  <StudioTooltip
                    title="Estudio de Piezas"
                    description="Crea o personaliza piezas eligiendo entre 30 iconos, combinando presets, bloques lógicos o código JavaScript, y pruébalas en vivo en el tablero 7×7."
                  >
                    <button
                      type="button"
                      onClick={() => setStudioTab('pieces')}
                      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        studioTab === 'pieces'
                          ? 'bg-[var(--accent-primary)] text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Estudio de Piezas (Presets · Bloques · JS)
                    </button>
                  </StudioTooltip>
                  <StudioTooltip
                    title="Editor de Tablero (4×4 – 12×12)"
                    description="Diseña el tamaño del tablero, coloca piezas personalizadas, pinta casillas especiales (portales, hielo, santuarios), zonas y reglas de victoria."
                  >
                    <button
                      type="button"
                      onClick={() => setStudioTab('board')}
                      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        studioTab === 'board'
                          ? 'bg-[var(--accent-primary)] text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Grid className="w-3.5 h-3.5" />
                      Editor de Tablero (4×4 – 12×12)
                    </button>
                  </StudioTooltip>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">Base:</span>
                  <select
                    value={activeVariant.id}
                    onChange={(e) => {
                      const found = allAvailableVariants.find((v) => v.id === e.target.value);
                      if (found) setActiveVariant(JSON.parse(JSON.stringify(found)));
                    }}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs"
                  >
                    {allAvailableVariants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {studioTab === 'pieces' ? (
              <PieceStudioView
                variant={activeVariant}
                onUpdateVariant={setActiveVariant}
                themeId={themeId}
                pieceStyle={pieceStyle}
                onJumpToBoardEditor={() => setStudioTab('board')}
              />
            ) : (
              <BoardEditorView
                variant={activeVariant}
                onUpdateVariant={setActiveVariant}
                themeId={themeId}
                pieceStyle={pieceStyle}
                onTestAgainstAi={openVariantInPlay}
                onSavePersonal={handleSavePersonal}
                onPublishCommunity={handlePublishCommunity}
                onHostMultiplayer={hostMultiplayerWithVariant}
              />
            )}
          </div>
        )}

        {page === 'multiplayer' && (
          <MultiplayerView
            playerName={playerName}
            playerId={playerId}
            activeVariant={activeVariant}
            allVariants={allAvailableVariants}
            communityVariants={communityVariants}
            themeId={themeId}
            pieceStyle={pieceStyle}
            pendingCreateVariant={pendingCreateVariant}
            onClearPendingCreate={() => setPendingCreateVariant(null)}
            onLoadVariantToPlay={openVariantInPlay}
            onCloneToEditor={(v) => openVariantInStudio(v, 'board')}
            onRefreshCommunity={fetchCommunityVariants}
          />
        )}

        {page === 'github' && (
          <GitHubBoardsView
            account={account}
            personalVariants={personalVariants}
            onCollectToAccount={handleCollectGitHubBoard}
            onPlayVariant={openVariantInPlay}
            onCloneToStudio={(v) => openVariantInStudio(v, 'board')}
            onHostMultiplayer={hostMultiplayerWithVariant}
          />
        )}

        {page === 'players' && (
          <PlayersFriendsView
            account={account}
            publicPlayers={publicPlayers}
            lastCheckedAt={lastStatusCheckAt}
            checking={checkingStatuses}
            onCheckStatuses={handleCheckStatuses}
            onAddFriend={handleAddFriend}
            onRemoveFriend={handleRemoveFriend}
            onChallengeFriend={() => hostMultiplayerWithVariant(activeVariant)}
          />
        )}
      </main>

      {/* Account, Friends & 2-Hour Database Backup Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">Mi Cuenta y Respaldos</h3>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Account fields: Nombre, Apellido, Color favorito */}
              <form
                onSubmit={handleUpdateAccountDetails}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Datos de Cuenta (Lista Pública)</span>
                  <button
                    type="button"
                    onClick={handleLogoutAccount}
                    className="flex items-center gap-1 text-[11px] text-rose-400 hover:underline"
                  >
                    <LogOut className="w-3 h-3" />
                    Cerrar sesión
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[var(--text-muted)] mb-1">Nombre</label>
                    <input
                      type="text"
                      maxLength={30}
                      required
                      value={editFirstName}
                      onChange={(e) => setEditFirstName(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--text-muted)] mb-1">Apellido</label>
                    <input
                      type="text"
                      maxLength={30}
                      required
                      value={editLastName}
                      onChange={(e) => setEditLastName(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>Color favorito:</span>
                    <input
                      type="color"
                      value={editFavColor}
                      onChange={(e) => setEditFavColor(e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono-tabular uppercase text-[11px]">{editFavColor}</span>
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-3.5 py-1.5 text-xs font-semibold"
                  >
                    Guardar cuenta
                  </button>
                </div>
              </form>

              {/* Free Firestore Database + 2-Hour Automatic Backup */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Cloud className="w-4 h-4 text-[var(--accent-text)]" />
                    <span>Respaldo Gratuito en la Nube (Cada 2 horas)</span>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
                    {personalVariants.length} variantes
                  </span>
                </div>

                {!firebaseUser ? (
                  <div className="space-y-2.5">
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      Conecta tu cuenta de Google para respaldar automáticamente todas tus variantes y piezas nuevas en la base de datos gratuita cada {BACKUP_INTERVAL_HOURS} horas.
                    </p>
                    <button
                      type="button"
                      onClick={handleGoogleLogin}
                      className="w-full flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-4 py-2 text-xs font-semibold transition-colors"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Conectar con Google (Gratis)
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs bg-[var(--bg-canvas)] rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          {firebaseUser.displayName || firebaseUser.email}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {firebaseUser.email}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleGoogleLogout}
                        className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400 shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Salir
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Último respaldo: {formatRelativeTime(lastBackupAt)}
                      </span>
                      <span className="font-mono-tabular">
                        {backupDirty
                          ? nextBackupInMinutes > 0
                            ? `Auto en ~${nextBackupInMinutes} min`
                            : 'Auto pendiente'
                          : 'Sin cambios'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={backupBusy}
                        onClick={() => executeCloudBackup(firebaseUser, personalVariants, false)}
                        className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        {backupBusy ? 'Guardando...' : 'Respaldar Ahora'}
                      </button>
                      <button
                        type="button"
                        disabled={backupBusy}
                        onClick={handleRestoreFromCloud}
                        className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] py-2 text-xs font-medium disabled:opacity-50"
                      >
                        <CloudDownload className="w-3.5 h-3.5" />
                        Restaurar
                      </button>
                    </div>

                    {cloudBackups.length > 0 && (
                      <div className="space-y-1 max-h-28 overflow-y-auto pt-1 border-t border-[var(--border-subtle)]">
                        <div className="text-[11px] font-medium text-[var(--text-muted)]">
                          Historial de respaldos en Firestore:
                        </div>
                        {cloudBackups.slice(0, 4).map((b) => (
                          <div
                            key={b.backupId}
                            className="flex items-center justify-between text-[11px] text-[var(--text-muted)]"
                          >
                            <span className="truncate">{b.summary}</span>
                            <span className="font-mono-tabular shrink-0">
                              {new Date(b.createdAtMs).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {backupMsg && (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-500">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{backupMsg}</span>
                  </div>
                )}
              </div>

              {/* Hybrid Local Server Sync + 2-hour server snapshots */}
              <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2.5">
                <label className="block text-xs text-[var(--text-muted)]">
                  Código de Guardado Rápido (sincroniza variantes en el servidor)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={profileCodeInput}
                    onChange={(e) => setProfileCodeInput(e.target.value)}
                    placeholder="ej. mi_estudio_pro"
                    className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={handleSyncProfile}
                    className="rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
                  >
                    Sincronizar
                  </button>
                </div>
                {profileMsg && <p className="text-xs text-emerald-500">{profileMsg}</p>}

                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] pt-1">
                  <span>
                    Snapshot servidor (2 h): {formatRelativeTime(serverBackupInfo.lastBackupAt)} ·{' '}
                    {serverBackupInfo.backups.length} copia(s)
                  </span>
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={handleServerSnapshotNow}
                    className="text-[var(--accent-text)] hover:underline disabled:opacity-50"
                  >
                    Crear snapshot
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-4 py-2 text-xs font-medium"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

