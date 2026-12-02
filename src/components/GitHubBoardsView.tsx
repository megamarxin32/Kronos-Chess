import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Play,
  RefreshCw,
  Search,
  Sliders,
  Star,
  Swords,
} from 'lucide-react';
import type {
  GitHubBoardEntry,
  GitHubRepoFileEntry,
  GitHubRepoSearchResult,
  PlayerAccount,
  VariantDefinition,
} from '../engine/types';

interface Props {
  account: PlayerAccount;
  personalVariants: VariantDefinition[];
  onCollectToAccount: (entry: GitHubBoardEntry) => Promise<void>;
  onPlayVariant: (v: VariantDefinition) => void;
  onCloneToStudio: (v: VariantDefinition) => void;
  onHostMultiplayer: (v: VariantDefinition) => void;
}

export const GitHubBoardsView: React.FC<Props> = ({
  account,
  personalVariants,
  onCollectToAccount,
  onPlayVariant,
  onCloneToStudio,
  onHostMultiplayer,
}) => {
  const [boards, setBoards] = useState<GitHubBoardEntry[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(true);
  const [catalogFilter, setCatalogFilter] = useState('');

  // Direct Importer State
  const [sourceInput, setSourceInput] = useState('');
  const [autoSaveToAccount, setAutoSaveToAccount] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [showSchemaHint, setShowSchemaHint] = useState(false);

  // GitHub Search & File Explorer State
  const [repoQuery, setRepoQuery] = useState('chess variant json');
  const [searchingRepos, setSearchingRepos] = useState(false);
  const [repoResults, setRepoResults] = useState<GitHubRepoSearchResult[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [expandedRepo, setExpandedRepo] = useState<string | null>(null);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [repoFiles, setRepoFiles] = useState<Record<string, GitHubRepoFileEntry[]>>({});
  const [filesError, setFilesError] = useState<string | null>(null);

  const loadOnlineBoards = async () => {
    setLoadingBoards(true);
    try {
      const res = await fetch('/api/github-boards');
      if (res.ok) {
        const data = await res.json();
        setBoards(Array.isArray(data.boards) ? data.boards : []);
      }
    } catch {
      // ignore transient network error
    } finally {
      setLoadingBoards(false);
    }
  };

  useEffect(() => {
    loadOnlineBoards();
  }, []);

  const savedSourceKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const v of personalVariants) {
      keys.add(v.id);
      if (v.title) keys.add(v.title.toLowerCase());
    }
    return keys;
  }, [personalVariants]);

  const isBoardInAccount = (entry: GitHubBoardEntry) =>
    savedSourceKeys.has(entry.variant.id) ||
    savedSourceKeys.has(`gh_acc_${entry.id}`) ||
    savedSourceKeys.has(entry.variant.title.toLowerCase());

  const handleImportFromSource = async (overrideSource?: string) => {
    const target = (overrideSource ?? sourceInput).trim();
    if (!target) {
      setImportError('Introduce una URL de GitHub, Gist o usuario/repositorio.');
      return;
    }

    setImporting(true);
    setImportError(null);
    setImportSuccess(null);

    try {
      const res = await fetch('/api/github-boards/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: target,
          accountId: account.accountId,
          accountName: `${account.firstName} ${account.lastName}`.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || 'No se pudo descargar el tablero desde GitHub.');
        return;
      }

      if (Array.isArray(data.boards)) {
        setBoards(data.boards);
      } else if (data.entry) {
        setBoards((prev) => [data.entry, ...prev.filter((b) => b.id !== data.entry.id)]);
      }

      if (autoSaveToAccount && data.entry) {
        await onCollectToAccount(data.entry);
      }

      setImportSuccess(
        autoSaveToAccount
          ? `Tablero "${data.entry?.variant?.title}" descargado de GitHub, publicado en la lista online y colocado en tu cuenta.`
          : `Tablero "${data.entry?.variant?.title}" descargado de GitHub y añadido a la lista online.`
      );
      if (!overrideSource) setSourceInput('');
    } catch {
      setImportError('Error de conexión al intentar descargar desde GitHub.');
    } finally {
      setImporting(false);
    }
  };

  const handleSearchRepos = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSearchingRepos(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/github-boards/search?q=${encodeURIComponent(repoQuery.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || 'No se pudo consultar GitHub.');
        return;
      }
      setRepoResults(Array.isArray(data.repos) ? data.repos : []);
    } catch {
      setSearchError('Error de red al buscar repositorios en GitHub.');
    } finally {
      setSearchingRepos(false);
    }
  };

  const handleInspectRepoFiles = async (repoFullName: string) => {
    if (expandedRepo === repoFullName) {
      setExpandedRepo(null);
      return;
    }
    setExpandedRepo(repoFullName);
    setFilesError(null);
    if (repoFiles[repoFullName]) return;

    setLoadingFiles(true);
    try {
      const res = await fetch(`/api/github-boards/files?repo=${encodeURIComponent(repoFullName)}`);
      const data = await res.json();
      if (!res.ok) {
        setFilesError(data.error || 'No se pudieron leer los archivos del repositorio.');
        return;
      }
      setRepoFiles((prev) => ({
        ...prev,
        [repoFullName]: Array.isArray(data.files) ? data.files : [],
      }));
    } catch {
      setFilesError('Error leyendo árbol de archivos en GitHub.');
    } finally {
      setLoadingFiles(false);
    }
  };

  const filteredBoards = useMemo(() => {
    const q = catalogFilter.trim().toLowerCase();
    if (!q) return boards;
    return boards.filter(
      (b) =>
        b.variant.title.toLowerCase().includes(q) ||
        b.repoFullName.toLowerCase().includes(q) ||
        b.filePath.toLowerCase().includes(q) ||
        b.downloadedByName.toLowerCase().includes(q)
    );
  }, [boards, catalogFilter]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-5 sm:py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--accent-text)]">
            <FolderGit2 className="w-4 h-4" />
            Repositorio Online de Tableros en GitHub
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-balance">
            Tableros Descargados desde GitHub
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-2xl">
            Descarga tableros en formato <span className="font-mono-tabular">.kronos.json</span> o JSON con FEN desde repositorios públicos y Gists de GitHub, compártelos en la lista online y guárdalos en tu cuenta.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOnlineBoards}
          disabled={loadingBoards}
          className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingBoards ? 'animate-spin' : ''}`} />
          Actualizar Lista
        </button>
      </div>

      {/* Importer + GitHub Repo Search */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Direct URL / Repo / Gist Importer */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Download className="w-4 h-4 text-[var(--accent-text)]" />
              Descargar desde GitHub
            </h3>
            <button
              type="button"
              onClick={() => setShowSchemaHint((s) => !s)}
              className="text-[11px] text-[var(--accent-text)] hover:underline flex items-center gap-1"
            >
              <Code2 className="w-3.5 h-3.5" />
              {showSchemaHint ? 'Ocultar formato' : 'Ver formato JSON'}
            </button>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs text-[var(--text-muted)]">
              Enlace de GitHub, Raw, Gist o <span className="font-mono-tabular">usuario/repositorio</span>
            </label>
            <input
              type="text"
              value={sourceInput}
              onChange={(e) => setSourceInput(e.target.value)}
              placeholder="Ej: usuario/repo o https://github.com/.../tablero.kronos.json"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular"
            />
            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={autoSaveToAccount}
                onChange={(e) => setAutoSaveToAccount(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              Colocar automáticamente en mi cuenta ({account.firstName} {account.lastName})
            </label>
            <button
              type="button"
              disabled={importing}
              onClick={() => handleImportFromSource()}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white px-4 py-2.5 text-xs font-semibold transition-colors"
            >
              <Download className="w-4 h-4" />
              {importing ? 'Descargando de GitHub...' : 'Descargar Tablero y Publicar en Lista'}
            </button>
          </div>

          {importError && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-300">
              {importError}
            </div>
          )}
          {importSuccess && (
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{importSuccess}</span>
            </div>
          )}

          {showSchemaHint && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2 text-[11px] text-[var(--text-muted)]">
              <p className="font-medium text-[var(--text-primary)]">
                Formatos aceptados desde GitHub:
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Archivo exportado desde el Editor (<span className="font-mono-tabular">.kronos.json</span>).</li>
                <li>Cualquier JSON con <span className="font-mono-tabular">{"{ \"title\": \"...\", \"fen\": \"...\" }"}</span> de 4×4 a 12×12.</li>
                <li>Cualquier Gist o repositorio con archivos <span className="font-mono-tabular">.json</span> compatibles.</li>
              </ul>
            </div>
          )}
        </section>

        {/* Right: Real-time GitHub Repository Explorer */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-sky-400" />
              Explorar Repositorios en GitHub
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              API oficial de GitHub
            </span>
          </div>

          <form onSubmit={handleSearchRepos} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={repoQuery}
                onChange={(e) => setRepoQuery(e.target.value)}
                placeholder="Buscar repos en GitHub (ej: kronos chess, fairy chess json)..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={searchingRepos}
              className="rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] hover:border-[var(--accent-primary)] text-[var(--accent-text)] px-4 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {searchingRepos ? 'Buscando...' : 'Buscar en GitHub'}
            </button>
          </form>

          {searchError && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-xs text-rose-300">
              {searchError}
            </div>
          )}

          {repoResults.length > 0 ? (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {repoResults.map((repo) => {
                const isExpanded = expandedRepo === repo.fullName;
                const files = repoFiles[repo.fullName] || [];
                return (
                  <div
                    key={repo.fullName}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold font-mono-tabular break-all">
                            {repo.fullName}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-400">
                            <Star className="w-3 h-3 fill-amber-400" />
                            {repo.stars}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5">
                          {repo.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={repo.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] p-1.5 text-[var(--text-muted)]"
                          title="Abrir en GitHub"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleInspectRepoFiles(repo.fullName)}
                          className="rounded-md border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-medium"
                        >
                          {isExpanded ? 'Ocultar JSONs' : 'Ver Archivos JSON'}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[var(--border-subtle)] pt-2 space-y-1.5">
                        {loadingFiles && !repoFiles[repo.fullName] ? (
                          <p className="text-[11px] text-[var(--text-muted)]">Buscando archivos .json...</p>
                        ) : filesError ? (
                          <p className="text-[11px] text-rose-300">{filesError}</p>
                        ) : files.length === 0 ? (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            No hay archivos .json compatibles en este repositorio.
                          </p>
                        ) : (
                          files.map((f) => (
                            <div
                              key={f.path}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="font-mono-tabular truncate max-w-[260px]" title={f.path}>
                                {f.path}
                              </span>
                              <button
                                type="button"
                                disabled={importing}
                                onClick={() => handleImportFromSource(f.downloadUrl)}
                                className="flex items-center gap-1 rounded bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-2.5 py-1 text-[11px] font-semibold"
                              >
                                <Download className="w-3 h-3" />
                                Descargar Tablero
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">
              Pulsa <span className="font-semibold text-[var(--text-primary)]">Buscar en GitHub</span> para explorar repositorios públicos en vivo e inspeccionar sus archivos de tablero.
            </div>
          )}
        </section>
      </div>

      {/* Shared Online List of GitHub-Downloaded Boards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-semibold">
              Lista Online de Tableros ({filteredBoards.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Todos los tableros descargados desde GitHub por jugadores de la plataforma, listos para añadir a tu cuenta o jugar.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={catalogFilter}
              onChange={(e) => setCatalogFilter(e.target.value)}
              placeholder="Filtrar por nombre o repo..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        {loadingBoards ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            Cargando catálogo online de GitHub...
          </div>
        ) : filteredBoards.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
            <p className="text-sm font-medium">Aún no hay tableros descargados de GitHub en la lista online.</p>
            <p className="text-xs text-[var(--text-muted)]">
              Usa el importador de arriba con cualquier enlace <span className="font-mono-tabular">.json</span> o <span className="font-mono-tabular">.kronos.json</span> de GitHub para agregar el primero.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredBoards.map((entry) => {
              const savedInAccount = isBoardInAccount(entry);
              const pieceCount = Object.keys(entry.variant.pieces || {}).length;
              return (
                <article
                  key={entry.id}
                  className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-semibold text-base leading-snug break-words">
                        {entry.variant.title}
                      </h4>
                      <span className="shrink-0 font-mono-tabular text-[11px] rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-muted)]">
                        {entry.variant.width}×{entry.variant.height}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                      {entry.variant.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-[var(--text-muted)]">
                      <a
                        href={entry.htmlUrl || entry.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono-tabular text-sky-400 hover:underline truncate max-w-[200px]"
                        title={`${entry.repoFullName}/${entry.filePath}`}
                      >
                        <FolderGit2 className="w-3 h-3 shrink-0" />
                        {entry.repoFullName}
                      </a>
                      <span>{pieceCount} piezas</span>
                      <span>Por {entry.downloadedByName}</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      disabled={savedInAccount}
                      onClick={() => onCollectToAccount(entry)}
                      className={`w-full flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        savedInAccount
                          ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 cursor-default'
                          : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white'
                      }`}
                    >
                      {savedInAccount ? (
                        <>
                          <BookmarkCheck className="w-3.5 h-3.5" />
                          En tu Cuenta ({account.firstName})
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          Colocar en mi Cuenta ({entry.accountSavesCount || 0})
                        </>
                      )}
                    </button>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPlayVariant(entry.variant)}
                        className="flex items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] py-1.5 text-[11px] font-medium"
                      >
                        <Play className="w-3 h-3" />
                        Jugar IA
                      </button>
                      <button
                        type="button"
                        onClick={() => onCloneToStudio(entry.variant)}
                        className="flex items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] py-1.5 text-[11px] font-medium"
                      >
                        <Sliders className="w-3 h-3" />
                        Estudio
                      </button>
                      <button
                        type="button"
                        onClick={() => onHostMultiplayer(entry.variant)}
                        className="flex items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] py-1.5 text-[11px] font-medium"
                      >
                        <Swords className="w-3 h-3" />
                        Sala
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
