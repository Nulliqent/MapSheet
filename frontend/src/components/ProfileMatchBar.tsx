import { useCallback, useEffect, useState } from 'react';
import type {
  FieldMappingRule,
  MappingProfile,
  ProfileMatchResult,
  SelectedSourceTable,
  TargetSchema,
} from '../types/domain';
import { useProfileMatchActions } from '../hooks/useProfileMatchActions';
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
  const clearProfileName = useCallback(() => setProfileName(''), []);
  const actions = useProfileMatchActions({
    schemaId: schema.id,
    activeTable,
    currentRules,
    appliedProfile,
    profileName,
    onProfileNameCleared: clearProfileName,
    onProfileSaved,
    onProfileImported,
    onProfileDeleted,
  });
  const { clearMessages, saving, error, notice } = actions;

  useEffect(() => {
    setProfileName(appliedProfileName);
    clearMessages();
  }, [appliedProfileName, syncKey, clearMessages]);

  const selectedMatch =
    matches.find((m) => m.profile.id === selectedMatchId) ?? matches[0] ?? null;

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
        onSaveNew={actions.saveNew}
        onUpdate={actions.update}
        onDelete={actions.remove}
        onExportJson={actions.exportJson}
        onImportFile={actions.importFile}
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
