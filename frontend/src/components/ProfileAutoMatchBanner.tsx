import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import type { MappingProfile, ProfileMatchResult } from '../types/domain';

interface ProfileAutoMatchBannerProps {
  matches: ProfileMatchResult[];
  selectedMatch: ProfileMatchResult;
  appliedProfile: MappingProfile | null;
  onSelectMatchId: (id: string) => void;
  onApplyMatch: (match: ProfileMatchResult) => void;
}

export function ProfileAutoMatchBanner({
  matches,
  selectedMatch,
  appliedProfile,
  onSelectMatchId,
  onApplyMatch,
}: ProfileAutoMatchBannerProps) {
  return (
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

        {appliedProfile?.id !== selectedMatch.profile.id && (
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
        )}
      </div>
    </div>
  );
}
