import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import type {
  FieldMappingRule,
  MappingProfile,
  ProfileMatchResult,
  SelectedSourceTable,
  TargetField,
  TargetSchema,
  TransformPreviewResponse,
} from '../types/domain';
import {
  computeColumnDrift,
  createDefaultRule,
  isRuleMapped,
} from '../utils/mappingHelpers';

interface UseMapFieldsStateOptions {
  schema: TargetSchema | null;
  selectedTables: SelectedSourceTable[];
  tableMappings: Record<string, FieldMappingRule[]>;
  onTableMappingsChange: (next: Record<string, FieldMappingRule[]>) => void;
}

export function useMapFieldsState({
  schema,
  selectedTables,
  tableMappings,
  onTableMappingsChange,
}: UseMapFieldsStateOptions) {
  const [activeTableId, setActiveTableId] = useState<string | null>(selectedTables[0]?.id ?? null);
  const [viewMode, setViewMode] = useState<'table' | 'json-tree'>('table');
  const [preview, setPreview] = useState<TransformPreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [profileMatches, setProfileMatches] = useState<ProfileMatchResult[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [appliedProfilesByTable, setAppliedProfilesByTable] = useState<
    Record<string, MappingProfile | null>
  >({});
  const [matchRefreshKey, setMatchRefreshKey] = useState(0);

  useEffect(() => {
    if (selectedTables.length === 0) {
      setActiveTableId(null);
      return;
    }
    if (!activeTableId || !selectedTables.some((t) => t.id === activeTableId)) {
      setActiveTableId(selectedTables[0].id);
    }
  }, [selectedTables, activeTableId]);

  const activeTable = useMemo(
    () => selectedTables.find((t) => t.id === activeTableId) ?? selectedTables[0] ?? null,
    [selectedTables, activeTableId],
  );

  const activeRulesByPath = useMemo(() => {
    const map = new Map<string, FieldMappingRule>();
    if (!activeTable) return map;
    for (const rule of tableMappings[activeTable.id] ?? []) {
      map.set(rule.target_path, rule);
    }
    return map;
  }, [activeTable, tableMappings]);

  const getRuleForField = (field: TargetField): FieldMappingRule =>
    activeRulesByPath.get(field.path) ?? createDefaultRule(field.path);

  const updateRule = (targetPath: string, updater: (prev: FieldMappingRule) => FieldMappingRule) => {
    if (!activeTable) return;
    const currentList = tableMappings[activeTable.id] ?? [];
    const existing = currentList.find((r) => r.target_path === targetPath) ?? createDefaultRule(targetPath);
    const updated = updater(existing);
    const nextList = currentList.some((r) => r.target_path === targetPath)
      ? currentList.map((r) => (r.target_path === targetPath ? updated : r))
      : [...currentList, updated];
    onTableMappingsChange({ ...tableMappings, [activeTable.id]: nextList });
  };

  const mappedColumnsSet = useMemo(() => {
    const set = new Set<string>();
    for (const rule of activeRulesByPath.values()) {
      if (rule.use_constant) continue;
      for (const col of rule.source_columns) {
        if (col) set.add(col);
      }
    }
    return set;
  }, [activeRulesByPath]);

  const schemaId = schema?.id ?? null;
  const activeHeaders = activeTable?.headers ?? null;

  useEffect(() => {
    if (!schemaId || !activeHeaders || activeHeaders.length === 0) {
      setProfileMatches([]);
      setSelectedMatchId(null);
      return;
    }
    let active = true;
    apiClient
      .matchProfiles(schemaId, activeHeaders)
      .then((results) => {
        if (!active) return;
        setProfileMatches(results);
        setSelectedMatchId((prev) =>
          prev && results.some((r) => r.profile.id === prev)
            ? prev
            : results[0]?.profile.id ?? null,
        );
      })
      .catch(() => {
        if (!active) return;
        setProfileMatches([]);
        setSelectedMatchId(null);
      });
    return () => {
      active = false;
    };
  }, [schemaId, activeHeaders, matchRefreshKey]);

  const appliedProfile = activeTable ? appliedProfilesByTable[activeTable.id] ?? null : null;

  const { newColumnsSet, missingColumnsList } = useMemo(
    () => computeColumnDrift(activeTable, appliedProfile, profileMatches, selectedMatchId),
    [activeTable, appliedProfile, profileMatches, selectedMatchId],
  );

  const applyProfileToActiveTable = (profile: MappingProfile) => {
    if (!activeTable || !schema) return;
    const rulesByPath = new Map(profile.mappings.map((m) => [m.target_path, m]));
    const nextRules = schema.fields.map((field) => {
      const matched = rulesByPath.get(field.path);
      return matched
        ? { ...matched, source_columns: [...matched.source_columns] }
        : createDefaultRule(field.path);
    });
    onTableMappingsChange({ ...tableMappings, [activeTable.id]: nextRules });
    setAppliedProfilesByTable((prev) => ({ ...prev, [activeTable.id]: profile }));
  };

  useEffect(() => {
    if (!schema || !activeTable) {
      setPreview(null);
      return;
    }
    let active = true;
    setLoadingPreview(true);
    setPreviewError(null);
    const rulesList = schema.fields.map((field) => {
      const rule = activeRulesByPath.get(field.path) ?? createDefaultRule(field.path);
      return { ...rule, source_columns: rule.source_columns.filter((c) => c !== '') };
    });
    apiClient
      .previewTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: [
          {
            upload_id: activeTable.upload_id,
            sheet: activeTable.sheet,
            header_row: activeTable.header_row,
            mappings: rulesList,
            merge_rules: activeTable.merge_rules,
            ignore_rules: activeTable.ignore_rules,
          },
        ],
        page: 1,
        page_size: 1,
      })
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setPreviewError(err instanceof Error ? err.message : 'Failed to compute live preview.');
        }
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [schema, activeTable, activeRulesByPath]);

  const handleProfileSaved = (profile: MappingProfile) => {
    if (!activeTable) return;
    setAppliedProfilesByTable((prev) => ({ ...prev, [activeTable.id]: profile }));
    setMatchRefreshKey((k) => k + 1);
  };

  const handleProfileImported = (profile: MappingProfile) => {
    applyProfileToActiveTable(profile);
    setMatchRefreshKey((k) => k + 1);
  };

  const handleProfileDeleted = (deletedId: string) => {
    setAppliedProfilesByTable((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        if (next[key]?.id === deletedId) next[key] = null;
      }
      return next;
    });
    setMatchRefreshKey((k) => k + 1);
  };

  const mappedFieldCount = schema
    ? schema.fields.filter((f) => isRuleMapped(getRuleForField(f))).length
    : 0;

  return {
    activeTable,
    setActiveTableId,
    viewMode,
    setViewMode,
    preview,
    previewError,
    loadingPreview,
    profileMatches,
    selectedMatchId,
    setSelectedMatchId,
    appliedProfile,
    mappedColumnsSet,
    newColumnsSet,
    missingColumnsList,
    mappedFieldCount,
    getRuleForField,
    updateRule,
    applyProfileToActiveTable,
    handleProfileSaved,
    handleProfileImported,
    handleProfileDeleted,
  };
}
