import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import type {
  ColumnGarbageRule,
  MergeFillRules,
  ProfileMatchResult,
  SelectedSourceTable,
} from '../types/domain';
import { createDefaultIgnoreRules, ruleEquals, sanitizeMergeOverrides } from '../utils/tableCleanup';

export interface ProfileRulesNotice {
  profileName: string;
  ruleCount: number;
}

function mergeColumnRules(
  existingRules: ColumnGarbageRule[],
  incomingRules: ColumnGarbageRule[],
): ColumnGarbageRule[] {
  const merged = [...existingRules];
  for (const rule of incomingRules) {
    if (!merged.some((r) => ruleEquals(r, rule))) {
      merged.push(rule);
    }
  }
  return merged;
}

interface UseStep2ProfileAutoMatchOptions {
  selectedSchemaId?: string | null;
  focusedTableId: string | null;
  isFocusedTableSelected: boolean;
  previewHeaders: string[] | null;
  updateFocusedTable: (updater: (table: SelectedSourceTable) => SelectedSourceTable) => void;
  onMergeRulesChange: (nextRules: MergeFillRules) => void;
}

export function useStep2ProfileAutoMatch({
  selectedSchemaId,
  focusedTableId,
  isFocusedTableSelected,
  previewHeaders,
  updateFocusedTable,
  onMergeRulesChange,
}: UseStep2ProfileAutoMatchOptions) {
  const [matchedProfile, setMatchedProfile] = useState<ProfileMatchResult | null>(null);
  const [profileRulesNotice, setProfileRulesNotice] = useState<ProfileRulesNotice | null>(null);
  const appliedProfileTablesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setMatchedProfile(null);
    setProfileRulesNotice(null);
  }, [focusedTableId]);

  useEffect(() => {
    if (
      !selectedSchemaId ||
      !focusedTableId ||
      !previewHeaders ||
      previewHeaders.length === 0 ||
      typeof apiClient.matchProfiles !== 'function'
    ) {
      setMatchedProfile(null);
      return;
    }
    let active = true;
    apiClient
      .matchProfiles(selectedSchemaId, previewHeaders)
      .then((matches) => {
        if (!active) return;
        const best = matches[0] ?? null;
        setMatchedProfile(best);
        if (!best || !isFocusedTableSelected) return;

        const key = `${focusedTableId}::${best.profile.id}`;
        if (appliedProfileTablesRef.current.has(key)) return;

        const savedIgnoreRules = best.profile.column_ignore_rules ?? [];
        if (savedIgnoreRules.length === 0) return;

        appliedProfileTablesRef.current.add(key);
        updateFocusedTable((t) => {
          const existing = t.ignore_rules ?? createDefaultIgnoreRules();
          return {
            ...t,
            ignore_rules: {
              ...existing,
              column_rules: mergeColumnRules(existing.column_rules, savedIgnoreRules),
            },
          };
        });
        setProfileRulesNotice({
          profileName: best.profile.name,
          ruleCount: savedIgnoreRules.length,
        });
      })
      .catch(() => {
        // Non-blocking: profile auto-match is optional in Step 2
      });
    return () => {
      active = false;
    };
  }, [selectedSchemaId, focusedTableId, isFocusedTableSelected, previewHeaders, updateFocusedTable]);

  const handleConfirmSuggestedMerges = useCallback(() => {
    const suggested = matchedProfile?.profile.merge_rules;
    if (!suggested) return;
    onMergeRulesChange({
      default_vertical:
        suggested.default_vertical === 'unconfirmed' ? 'fill' : suggested.default_vertical,
      default_horizontal:
        suggested.default_horizontal === 'unconfirmed' ? 'ignore_row' : suggested.default_horizontal,
      column_overrides: sanitizeMergeOverrides(suggested.column_overrides),
      region_overrides: sanitizeMergeOverrides(suggested.region_overrides),
    });
  }, [matchedProfile, onMergeRulesChange]);

  return {
    matchedProfile,
    profileRulesNotice,
    setProfileRulesNotice,
    handleConfirmSuggestedMerges,
  };
}
