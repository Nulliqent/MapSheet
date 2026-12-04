import { useCallback, useMemo } from 'react';
import type { OutputScope, SelectedSourceTable, Step4PreviewSettings } from '../types/domain';
import {
  buildOutputScopeOptions,
  exportNameForScope,
  filterTablesByScope,
  resolveEffectiveScope,
} from '../utils/outputScope';

interface UseOutputScopeOptions {
  scope: OutputScope;
  selectedTables: SelectedSourceTable[];
  schemaName: string;
  applySettingsUpdate: (updater: (prev: Step4PreviewSettings) => Step4PreviewSettings) => void;
}

/** Derives the effective Output Scope and its scoped tables without writing state back. */
export function useOutputScope({
  scope,
  selectedTables,
  schemaName,
  applySettingsUpdate,
}: UseOutputScopeOptions) {
  const effectiveScope = useMemo(
    () => resolveEffectiveScope(scope, selectedTables),
    [scope, selectedTables],
  );
  const scopedTables = useMemo(
    () => filterTablesByScope(selectedTables, effectiveScope),
    [selectedTables, effectiveScope],
  );
  const scopeOptions = useMemo(() => buildOutputScopeOptions(selectedTables), [selectedTables]);
  const exportName = useMemo(
    () => exportNameForScope(effectiveScope, scopedTables, schemaName),
    [effectiveScope, scopedTables, schemaName],
  );
  const handleScopeChange = useCallback(
    (nextScope: OutputScope) => {
      applySettingsUpdate((prev) => ({ ...prev, scope: nextScope, page: 1 }));
    },
    [applySettingsUpdate],
  );

  return { effectiveScope, scopedTables, scopeOptions, exportName, handleScopeChange };
}
