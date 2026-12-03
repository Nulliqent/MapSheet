import { useRef } from 'react';
import { Download, RefreshCw, Save, Trash2, Upload } from 'lucide-react';
import type { MappingProfile } from '../types/domain';

interface ProfileActionsToolbarProps {
  profileName: string;
  saving: boolean;
  appliedProfile: MappingProfile | null;
  onProfileNameChange: (name: string) => void;
  onSaveNew: () => void;
  onUpdate: () => void;
  onDelete: () => void;
  onExportJson: () => void;
  onImportFile: (file: File) => void;
}

export function ProfileActionsToolbar({
  profileName,
  saving,
  appliedProfile,
  onProfileNameChange,
  onSaveNew,
  onUpdate,
  onDelete,
  onExportJson,
  onImportFile,
}: ProfileActionsToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      onImportFile(file);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="text"
          aria-label="Mapping Profile name"
          value={profileName}
          onChange={(e) => onProfileNameChange(e.target.value)}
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
          onClick={onSaveNew}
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
              onClick={onUpdate}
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
              onClick={onDelete}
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
          onClick={onExportJson}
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
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
    </div>
  );
}
