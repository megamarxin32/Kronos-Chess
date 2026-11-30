import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Palette, ShieldCheck, UserCheck } from 'lucide-react';
import type { PlayerAccount, PublicPlayerInfo } from '../engine/types';

interface Props {
  onLoginSuccess: (account: PlayerAccount, initialPlayers: PublicPlayerInfo[]) => void;
}

const COLOR_SWATCHES = [
  { name: 'Ámbar Nogal', hex: '#C88D4E' },
  { name: 'Esmeralda', hex: '#10B981' },
  { name: 'Zafiro', hex: '#3B82F6' },
  { name: 'Carmesí', hex: '#E11D48' },
  { name: 'Amatista', hex: '#8B5CF6' },
  { name: 'Turquesa', hex: '#06B6D4' },
  { name: 'Oro Viejo', hex: '#EAB308' },
  { name: 'Coral', hex: '#F97316' },
];

export const AccountGate: React.FC<Props> = ({ onLoginSuccess }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [favoriteColor, setFavoriteColor] = useState('#C88D4E');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    if (!cleanFirst || !cleanLast) {
      setErrorMsg('Ingresa tu nombre y apellido para continuar.');
      return;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(favoriteColor)) {
      setErrorMsg('Selecciona un color favorito válido.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/accounts/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: cleanFirst,
          lastName: cleanLast,
          favoriteColor,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.account) {
        setErrorMsg(data.error || 'No se pudo iniciar sesión en el servidor.');
        return;
      }
      onLoginSuccess(data.account as PlayerAccount, (data.players || []) as PublicPlayerInfo[]);
    } catch {
      setErrorMsg('Error de conexión con el servidor. Inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-center">
            <UserCheck className="w-6 h-6 text-[var(--accent-text)]" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
            Kronos Chess Studio
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            Inicia sesión con tu nombre, apellido y color favorito para entrar al estudio, aparecer en la lista pública y conectar con amigos.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Nombre
              </label>
              <input
                type="text"
                required
                maxLength={30}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Ej. Sofía"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Apellido
              </label>
              <input
                type="text"
                required
                maxLength={30}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Ej. Navarro"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                <Palette className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Color favorito
              </label>
              <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                {favoriteColor.toUpperCase()}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {COLOR_SWATCHES.map((swatch) => {
                const selected = favoriteColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.name}
                    onClick={() => setFavoriteColor(swatch.hex)}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      selected
                        ? 'scale-110 border-white ring-2 ring-[var(--accent-primary)]'
                        : 'border-black/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}

              <label
                title="Elegir otro color"
                className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] cursor-pointer hover:border-[var(--accent-primary)]"
              >
                <input
                  type="color"
                  value={favoriteColor}
                  onChange={(e) => setFavoriteColor(e.target.value)}
                  className="w-4 h-4 rounded-full border-0 bg-transparent p-0 cursor-pointer"
                />
                <span>Otro</span>
              </label>
            </div>
          </div>

          {/* Live Identity Card Preview */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-4 h-4 rounded-full shrink-0 border border-white/20"
                style={{ backgroundColor: favoriteColor }}
              />
              <span className="text-sm font-medium truncate">
                {firstName.trim() || 'Nombre'} {lastName.trim() || 'Apellido'}
              </span>
            </div>
            <span className="text-[11px] text-emerald-400 font-medium shrink-0">
              En línea
            </span>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white py-2.5 text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <span>{submitting ? 'Ingresando...' : 'Entrar al Estudio'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-text)]" />
          <span>Tu cuenta se guarda automáticamente en este navegador.</span>
        </div>
      </div>
    </div>
  );
};
