import { useCallback, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import type {
  FieldMappingRule,
  MappingProfile,
  SelectedSourceTable,
  TargetSchema,
} from '../types/domain';
import { validateJsonFile } from '../utils/jsonCompare';
import {
  buildProfilePayload,
  downloadProfileJson,
  parseImportedProfileJson,
} from '../utils/profileIo';

interface UseProfileMatchActionsArgs {
  schema: TargetSchema;
  activeTable: SelectedSourceTable;
  currentRules: FieldMappingRule[];
  appliedProfile: MappingProfile | null;
  profileName: string;
  onProfileNameCleared: () => void;
  onProfileSaved: (profile: MappingProfile) => void;
  onProfileImported: (profile: MappingProfile) => void;
  onProfileDeleted: (profileId: string) => void;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function useProfileMatchActions({
  schema,
  activeTable,
  currentRules,
  appliedProfile,
  profileName,
  onProfileNameCleared,
  onProfileSaved,
  onProfileImported,
  onProfileDeleted,
}: UseProfileMatchActionsArgs) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const clearMessages = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  const runSaving = useCallback(
    async (action: () => Promise<void>, fallback: string) => {
      clearMessages();
      setSaving(true);
      try {
        await action();
      } catch (err) {
        setError(errorMessage(err, fallback));
      } finally {
        setSaving(false);
      }
    },
    [clearMessages],
  );

  const saveNew = useCallback(async () => {
    const trimmed = profileName.trim();
    if (!trimmed) {
      clearMessages();
      setError('Enter a Mapping Profile name before saving.');
      return;
    }
    await runSaving(async () => {
      const payload = buildProfilePayload(trimmed, schema.id, activeTable, currentRules);
      const created = await apiClient.createProfile(payload);
      onProfileSaved(created);
      setNotice(`Saved "${created.name}".`);
    }, 'Failed to save Mapping Profile.');
  }, [profileName, clearMessages, runSaving, schema.id, activeTable, currentRules, onProfileSaved]);

  const update = useCallback(async () => {
    if (!appliedProfile) return;
    const trimmed = profileName.trim() || appliedProfile.name;
    await runSaving(async () => {
      const payload = buildProfilePayload(trimmed, schema.id, activeTable, currentRules);
      const updated = await apiClient.updateProfile(appliedProfile.id, payload);
      onProfileSaved(updated);
      setNotice(`Updated "${updated.name}".`);
    }, 'Failed to update Mapping Profile.');
  }, [appliedProfile, profileName, runSaving, schema.id, activeTable, currentRules, onProfileSaved]);

  const remove = useCallback(async () => {
    if (!appliedProfile) return;
    await runSaving(async () => {
      await apiClient.deleteProfile(appliedProfile.id);
      onProfileDeleted(appliedProfile.id);
      onProfileNameCleared();
      setNotice(`Deleted "${appliedProfile.name}".`);
    }, 'Failed to delete Mapping Profile.');
  }, [appliedProfile, runSaving, onProfileDeleted, onProfileNameCleared]);

  const exportJson = useCallback(() => {
    setError(null);
    const exportName = profileName.trim() || appliedProfile?.name || `${activeTable.sheet}-profile`;
    downloadProfileJson(buildProfilePayload(exportName, schema.id, activeTable, currentRules));
    setNotice(`Exported "${exportName}" as JSON.`);
  }, [profileName, appliedProfile, activeTable, schema.id, currentRules]);

  const importFile = useCallback(
    async (file: File) => {
      clearMessages();
      const fileError = validateJsonFile(file);
      if (fileError) {
        setError(fileError);
        return;
      }
      await runSaving(async () => {
        const text = await file.text();
        const payload = parseImportedProfileJson(text, file.name, schema.id);
        const created = await apiClient.createProfile(payload);
        onProfileImported(created);
        setNotice(`Imported and applied "${created.name}".`);
      }, 'Failed to import Mapping Profile JSON.');
    },
    [clearMessages, runSaving, schema.id, onProfileImported],
  );

  return useMemo(
    () => ({ saving, error, notice, clearMessages, saveNew, update, remove, exportJson, importFile }),
    [saving, error, notice, clearMessages, saveNew, update, remove, exportJson, importFile],
  );
}
