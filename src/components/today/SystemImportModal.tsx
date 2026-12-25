import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { validateHabitsCatalogJson } from '../../data/habitsCatalog';
import type { Habit, SystemMeta } from '../../types';
import { Modal } from '../ui/Modal';

interface SystemImportModalProps {
  open: boolean;
  onImport: (habits: Habit[], meta?: SystemMeta) => void;
  onClose: () => void;
}

const SCHEMA_EXAMPLE = `{
  "name": "My High-Productivity System",
  "description": "Core daily protocols",
  "habits": [
    {
      "id": "S01",
      "pillar": "Focus & Mind",
      "tier": 3,
      "name": "Deep Work Protocol",
      "actionSpec": "Complete one uninterrupted execution block.",
      "timeNeeded": "25 min",
      "timeWindow": "morning",
      "steps": [
        { "title": "Setup", "instruction": "Clear desk and mute phone.", "durationSeconds": 60 },
        { "title": "Execute", "instruction": "Work solely on one target.", "durationSeconds": 1440 }
      ]
    }
  ]
}`;

export function SystemImportModal({ open, onImport, onClose }: SystemImportModalProps) {
  const [rawJson, setRawJson] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawJson(reader.result);
      }
    };
    reader.onerror = () => setError('Could not read file.');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmit = () => {
    setError(null);
    const res = validateHabitsCatalogJson(rawJson);
    if (!res.valid || !res.habits) {
      setError(res.error ?? 'Invalid System JSON.');
      return;
    }
    onImport(res.habits, res.systemMeta);
    setRawJson('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId="system-import-modal-title"
      title="Import System JSON"
      subtitle="Upload or paste your habit System file. Supports optional step-by-step timed instructions."
      maxWidthClass="sm:max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[40px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Choose .json file
          </button>
          <button
            type="button"
            onClick={() => {
              setRawJson(SCHEMA_EXAMPLE);
              setError(null);
            }}
            className="min-h-[40px] px-3 rounded-xl text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            Insert format example
          </button>
        </div>

        <textarea
          aria-label="System habit JSON payload"
          value={rawJson}
          onChange={(e) => {
            setRawJson(e.target.value);
            if (error) setError(null);
          }}
          rows={9}
          placeholder='Paste a Habit[] JSON array or { "name": "...", "habits": [...] } object'
          className="calm-input num w-full rounded-xl p-3 text-[12px] leading-relaxed resize-y"
        />

        {error && (
          <p role="alert" className="text-[12px] text-[var(--terracotta)] font-medium">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!rawJson.trim()}
            className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[12.5px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            Load System
          </button>
        </div>
      </div>
    </Modal>
  );
}
