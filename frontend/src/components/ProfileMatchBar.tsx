import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type {
  ColumnGarbageRule,
  FieldMappingRule,
  MappingProfile,
  MergeFillRules,
  ProfileMatchResult,
  SelectedSourceTable,
  TargetSchema,
} from '../types/domain';

interface ProfileMatchBarProps {
  schema: TargetSchema;
  activeTable: SelectedSourceTable;
  currentRules: FieldMappingRule[];
  matches: ProfileMatchResult[];
  selectedMatchId: string | null;
  appliedProfile: MappingProfile | null;
  onSelectMatchId: (id: string) => void;
  onApplyMatch: (match: ProfileMatchResult) => void;
  onProfileSaved: (profile: MappingProfile) => void;
  onProfileImported: (profile: MappingProfile) => void;
  onProfileDeleted: (profileId: string) => void;
}

export function ProfileMatchBar({
  schema,
  activeTable,
  currentRules,
  matches,
  selectedMatchId,
  appliedProfile,
  onSelectMatchId,
  onApplyMatch,
  onProfileSaved,
  onProfileImported,
  onProfileDeleted,
}: ProfileMatchBarProps) {
  const [profileName, setProfileName] = useState(appliedProfile?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setProfileName(appliedProfile?.name ?? '');
    setError(null);
    setNotice(null);
  }, [appliedProfile?.id, appliedProfile?.name, activeTable.id]);

  const selectedMatch =
    matches.find((m) => m.profile.id === selectedMatchId) ?? matches[0] ?? null;

  const normalizedRules = (): FieldMappingRule[] =>
    currentRules.map((r) => ({
      ...r,
      source_columns: r.source_columns.filter((c) => c !== ''),
    }));

  const handleSaveNew = async () => {
    setError(null);
    setNotice(null);
    const trimmed = profileName.trim();
    if (!trimmed) {
      setError('Enter a Mapping Profile name before saving.');
      return;
    }
    setSaving(true);
    try {
      const created = await apiClient.createProfile({
        name: trimmed,
        schema_id: schema.id,
        source_headers: activeTable.headers,
        mappings: normalizedRules(),
        column_ignore_rules: activeTable.ignore_rules?.column_rules ?? [],
        merge_rules: activeTable.merge_rules ?? null,
      });
      onProfileSaved(created);
      setNotice(`Saved "${created.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Mapping Profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!appliedProfile) return;
    setError(null);
    setNotice(null);
    const trimmed = profileName.trim() || appliedProfile.name;
    setSaving(true);
    try {
      const updated = await apiClient.updateProfile(appliedProfile.id, {
        name: trimmed,
        schema_id: schema.id,
        source_headers: activeTable.headers,
        mappings: normalizedRules(),
        column_ignore_rules: activeTable.ignore_rules?.column_rules ?? [],
        merge_rules: activeTable.merge_rules ?? null,
      });
      onProfileSaved(updated);
      setNotice(`Updated "${updated.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Mapping Profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!appliedProfile) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await apiClient.deleteProfile(appliedProfile.id);
      onProfileDeleted(appliedProfile.id);
      setProfileName('');
      setNotice(`Deleted "${appliedProfile.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete Mapping Profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    setError(null);
    const exportName = profileName.trim() || appliedProfile?.name || `${activeTable.sheet}-profile`;
    const payload = {
      name: exportName,
      schema_id: schema.id,
      source_headers: activeTable.headers,
      mappings: normalizedRules(),
      column_ignore_rules: activeTable.ignore_rules?.column_rules ?? [],
      merge_rules: activeTable.merge_rules ?? null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${exportName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.profile.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(`Exported "${exportName}" as JSON.`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<{
        name: string;
        schema_id: string;
        source_headers: string[];
        mappings: FieldMappingRule[];
        column_ignore_rules: ColumnGarbageRule[];
        merge_rules: MergeFillRules | null;
      }>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.name !== 'string' ||
        !Array.isArray(parsed.source_headers) ||
        !Array.isArray(parsed.mappings)
      ) {
        setError('Invalid Mapping Profile JSON: expected name, source_headers, and mappings.');
        return;
      }

      setSaving(true);
      const created = await apiClient.createProfile({
        name: parsed.name.trim() || file.name.replace(/\.json$/i, ''),
        schema_id: schema.id,
        source_headers: parsed.source_headers.map(String),
        mappings: parsed.mappings,
        column_ignore_rules: Array.isArray(parsed.column_ignore_rules)
          ? parsed.column_ignore_rules
          : [],
        merge_rules:
          parsed.merge_rules && typeof parsed.merge_rules === 'object'
            ? parsed.merge_rules
            : null,
      });
      onProfileImported(created);
      setNotice(`Imported and applied "${created.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import Mapping Profile JSON.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="border-b px-4 py-2.5 space-y-2 shrink-0"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      {/* Green Auto-Match Banner */}
      {selectedMatch && (
        <div
          data-testid="profile-match-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2"
          style={{
            backgroundColor: 'var(--ms-success-soft)',
            borderColor: 'var(--ms-success)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center gap-1.5 text-xs font-semibold"
              style={{ color: 'var(--ms-success)' }}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Auto-matched: {selectedMatch.profile.name} —{' '}
                <span className="ms-mono">{selectedMatch.overlap_percent}% header overlap</span>
              </span>
            </span>

            {appliedProfile?.id === selectedMatch.profile.id && (
              <span
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--ms-success)',
                  color: 'var(--ms-on-status)',
                }}
              >
                <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                Applied
              </span>
            )}

            {selectedMatch.new_columns.length > 0 && (
              <span
                data-testid="match-new-columns-pill"
                title={`New columns: ${selectedMatch.new_columns.join(', ')}`}
                className="ms-mono inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--ms-warning-soft)',
                  borderColor: 'var(--ms-warning)',
                  color: 'var(--ms-warning)',
                }}
              >
                {selectedMatch.new_columns.length} new:{' '}
                {selectedMatch.new_columns.slice(0, 3).join(', ')}
                {selectedMatch.new_columns.length > 3 ? '…' : ''}
              </span>
            )}

            {selectedMatch.missing_columns.length > 0 && (
              <span
                data-testid="match-missing-columns-pill"
                title={`Missing columns: ${selectedMatch.missing_columns.join(', ')}`}
                className="ms-mono inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--ms-danger-soft)',
                  borderColor: 'var(--ms-danger)',
                  color: 'var(--ms-danger)',
                }}
              >
                <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                {selectedMatch.missing_columns.length} missing:{' '}
                {selectedMatch.missing_columns.slice(0, 3).join(', ')}
                {selectedMatch.missing_columns.length > 3 ? '…' : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {matches.length > 1 && (
              <select
                aria-label="Select matching Mapping Profile"
                value={selectedMatch.profile.id}
                onChange={(e) => onSelectMatchId(e.target.value)}
                className="h-7 rounded border px-2 text-xs"
                style={{
                  backgroundColor: 'var(--ms-surface)',
                  borderColor: 'var(--ms-border-strong)',
                  color: 'var(--ms-fg)',
                }}
              >
                {matches.map((m) => (
                  <option key={m.profile.id} value={m.profile.id}>
                    {m.profile.name} ({m.overlap_percent}%)
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => onApplyMatch(selectedMatch)}
              className="h-7 rounded px-2.5 text-xs font-semibold transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: 'var(--ms-success)',
                color: 'var(--ms-on-status)',
              }}
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {/* Save / Update / Export / Import Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            aria-label="Mapping Profile name"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            placeholder="Mapping Profile name..."
            className="h-7 w-52 rounded border px-2 text-xs"
            style={{
              backgroundColor: 'var(--ms-ground)',
              borderColor: 'var(--ms-border-strong)',
              color: 'var(--ms-fg)',
            }}
          />

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveNew}
            className="inline-flex h-7 items-center gap-1 rounded border px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--ms-primary)',
              borderColor: 'var(--ms-primary)',
              color: 'var(--ms-primary-fg)',
            }}
          >
            <Save className="h-3 w-3" aria-hidden="true" />
            <span>Save Profile</span>
          </button>

          {appliedProfile && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleUpdate}
                className="inline-flex h-7 items-center gap-1 rounded border px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--ms-surface-subtle)',
                  borderColor: 'var(--ms-border-strong)',
                  color: 'var(--ms-fg)',
                }}
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Update Profile</span>
              </button>

              <button
                type="button"
                disabled={saving}
                aria-label="Delete applied Mapping Profile"
                onClick={handleDelete}
                className="inline-flex h-7 w-7 items-center justify-center rounded border transition-colors duration-150 cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'transparent',
                  borderColor: 'var(--ms-border)',
                  color: 'var(--ms-danger)',
                }}
                title="Delete applied Mapping Profile"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex h-7 items-center gap-1 rounded border px-2 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: 'transparent',
              borderColor: 'var(--ms-border)',
              color: 'var(--ms-fg)',
            }}
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-7 items-center gap-1 rounded border px-2 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: 'transparent',
              borderColor: 'var(--ms-border)',
              color: 'var(--ms-fg)',
            }}
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            <span>Import JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            aria-label="Import Mapping Profile JSON"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="text-[11px]" style={{ color: 'var(--ms-danger)' }}>
          {error}
        </p>
      )}
      {notice && !error && (
        <p className="text-[11px]" style={{ color: 'var(--ms-success)' }}>
          {notice}
        </p>
      )}
    </div>
  );
}
