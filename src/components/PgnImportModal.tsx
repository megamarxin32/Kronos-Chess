import React, { useState } from 'react';
import { AlertCircle, BookOpen, FileText, Upload, X } from 'lucide-react';
import { parsePgnToSnapshots, type PgnParseResult, SAMPLE_PGN_GAMES } from '../engine/pgn';
import type { VariantDefinition } from '../engine/types';

interface Props {
  activeVariant: VariantDefinition;
  onClose: () => void;
  onImportSuccess: (result: PgnParseResult) => void;
}

export const PgnImportModal: React.FC<Props> = ({
  activeVariant,
  onClose,
  onImportSuccess,
}) => {
  const [pgnText, setPgnText] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 250 * 1024) {
      setErrorMsg('El archivo PGN supera el límite de 250 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPgnText(reader.result);
        setErrorMsg(null);
      }
    };
    reader.onerror = () => {
      setErrorMsg('No se pudo leer el archivo seleccionado.');
    };
    reader.readAsText(file);
  };

  const handleAnalyze = (raw?: string) => {
    const content = raw ?? pgnText;
    const result = parsePgnToSnapshots(content, activeVariant);
    if (!result.ok) {
      setErrorMsg(result.error || 'PGN inválido.');
      return;
    }
    onImportSuccess(result);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-xl rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[var(--accent-text)]" />
            <h3 className="font-display text-xl font-semibold">Importar Partida PGN</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          Pega el texto en formato PGN o carga un archivo <code className="font-mono-tabular">.pgn</code> externo para recorrer jugada a jugada con la barra de evaluación y sugerencias tácticas de la IA.
        </p>

        {/* Sample Classic Games */}
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            Partidas Clásicas de Ejemplo
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SAMPLE_PGN_GAMES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  setPgnText(sample.pgn);
                  setErrorMsg(null);
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] p-2.5 text-left transition-colors"
              >
                <div className="text-xs font-semibold truncate">{sample.title}</div>
                <div className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                  {sample.subtitle}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Upload + Paste */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[var(--text-muted)]">
              Contenido PGN
            </label>
            <label className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Subir archivo .pgn
              <input
                type="file"
                accept=".pgn,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
          <textarea
            rows={8}
            value={pgnText}
            onChange={(e) => {
              setPgnText(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={`[White "Jugador 1"]\n[Black "Jugador 2"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...`}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono-tabular text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
          />
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--accent-soft)] px-4 py-2 text-xs font-medium"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => handleAnalyze()}
            className="rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white px-4 py-2 text-xs font-semibold transition-colors"
          >
            Cargar y Analizar con IA
          </button>
        </div>
      </div>
    </div>
  );
};
