import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import type {
  FieldMappingRule,
  MappingProfile,
  ProfileMatchResult,
  SelectedSourceTable,
  TargetSchema,
} from '../types/domain';
import { validateJsonFile } from '../utils/jsonCompare';
import {
  buildProfilePayload,
  downloadProfileJson,
  parseImportedProfileJson,
} from '../utils/profileIo';
import { ProfileActionsToolbar } from './ProfileActionsToolbar';
import { ProfileAutoMatchBanner } from './ProfileAutoMatchBanner';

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
  const appliedProfileName = appliedProfile?.name ?? '';
  const syncKey = `${appliedProfile?.id ?? ''}::${activeTable.id}`;
  const [profileName, setProfileName] = useState(appliedProfileName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setProfileName(appliedProfileName);
    setError(null);
    setNotice(null);
  }, [appliedProfileName, syncKey]);

  const selectedMatch =
    matches.find((m) => m.profile.id === selectedMatchId) ?? matches[0] ?? null;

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
      const payload = buildProfilePayload(trimmed, schema.id, activeTable, currentRules);
      const created = await apiClient.createProfile(payload);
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
      const payload = buildProfilePayload(trimmed, schema.id, activeTable, currentRules);
      const updated = await apiClient.updateProfile(appliedProfile.id, payload);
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
    const payload = buildProfilePayload(exportName, schema.id, activeTable, currentRules);
    downloadProfileJson(payload);
    setNotice(`Exported "${exportName}" as JSON.`);
  };

  const handleImportFile = async (file: File) => {
    setError(null);
    setNotice(null);
    const fileError = validateJsonFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }
    try {
      const text = await file.text();
      const payload = parseImportedProfileJson(text, file.name, schema.id);
      setSaving(true);
      const created = await apiClient.createProfile(payload);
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
      {selectedMatch && (
        <ProfileAutoMatchBanner
          matches={matches}
          selectedMatch={selectedMatch}
          appliedProfile={appliedProfile}
          onSelectMatchId={onSelectMatchId}
          onApplyMatch={onApplyMatch}
        />
      )}

      <ProfileActionsToolbar
        profileName={profileName}
        saving={saving}
        appliedProfile={appliedProfile}
        onProfileNameChange={setProfileName}
        onSaveNew={handleSaveNew}
        onUpdate={handleUpdate}
        onDelete={handleDelete}
        onExportJson={handleExportJson}
        onImportFile={handleImportFile}
      />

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
