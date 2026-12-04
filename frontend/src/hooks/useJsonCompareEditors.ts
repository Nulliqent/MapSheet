import { useCallback, useMemo, useState } from 'react';
import type { CompareResult, CompareTarget } from '../types/jsonCompare';
import {
  formatJsonText,
  MAX_JSON_FILE_BYTES,
  minifyJsonText,
  sortJsonKeysText,
  toErrorMessage,
  validateJsonFile,
} from '../utils/jsonCompare';

export interface EditorPaneState {
  text: string;
  filename: string | null;
  actionError: string | null;
}

interface DualEditorState {
  baseline: EditorPaneState;
  comparison: EditorPaneState;
}

const EMPTY_PANE: EditorPaneState = {
  text: '',
  filename: null,
  actionError: null,
};

function readFileWithReader(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file.'));
    reader.readAsText(file);
  });
}

function serializeSortedForEditor(
  payload: unknown,
  targetLabel: string,
): { text: string; error: null } | { text: null; error: string } {
  try {
    const text = JSON.stringify(payload, null, 2);
    if (text === undefined) {
      return { text: null, error: `Unable to serialize sorted ${targetLabel} JSON.` };
    }
    if (text.length > MAX_JSON_FILE_BYTES) {
      return {
        text: null,
        error: `Sorted ${targetLabel} JSON exceeds the 20 MB editor size limit. Download the sorted file instead.`,
      };
    }
    return { text, error: null };
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      return {
        text: null,
        error: `Sorted ${targetLabel} JSON exceeds browser serialization limits. Download the sorted file instead.`,
      };
    }
    return {
      text: null,
      error: toErrorMessage(err, `Unable to apply sorted ${targetLabel} JSON to editor.`),
    };
  }
}

export function useJsonCompareEditors() {
  const [panes, setPanes] = useState<DualEditorState>({
    baseline: EMPTY_PANE,
    comparison: EMPTY_PANE,
  });

  const setPane = useCallback((target: CompareTarget, patch: Partial<EditorPaneState>) => {
    setPanes((prev) => ({
      ...prev,
      [target]: { ...prev[target], ...patch },
    }));
  }, []);

  const updateText = useCallback(
    (target: CompareTarget, text: string) => {
      setPane(target, { text, actionError: null });
    },
    [setPane],
  );

  const loadPayloadForTarget = useCallback(
    (target: CompareTarget, text: string, filename: string | null = null) => {
      setPane(target, { text, filename, actionError: null });
    },
    [setPane],
  );

  const clearTarget = useCallback(
    (target: CompareTarget) => {
      setPane(target, EMPTY_PANE);
    },
    [setPane],
  );

  const transformTarget = useCallback(
    (target: CompareTarget, fn: (raw: string) => string): boolean => {
      try {
        const next = fn(panes[target].text);
        setPane(target, { text: next, actionError: null });
        return true;
      } catch (err: unknown) {
        setPane(target, {
          actionError: toErrorMessage(err, 'Unable to transform JSON payload.'),
        });
        return false;
      }
    },
    [panes, setPane],
  );

  const formatTarget = useCallback(
    (target: CompareTarget) => transformTarget(target, formatJsonText),
    [transformTarget],
  );

  const minifyTarget = useCallback(
    (target: CompareTarget) => transformTarget(target, minifyJsonText),
    [transformTarget],
  );

  const sortKeysTarget = useCallback(
    (target: CompareTarget) => transformTarget(target, sortJsonKeysText),
    [transformTarget],
  );

  const applySortedToEditors = useCallback((compareResult: CompareResult | null): boolean => {
    if (!compareResult || compareResult.depthExceeded) return false;
    const nextBaseline = serializeSortedForEditor(compareResult.sortedBaseline, 'Baseline');
    const nextComparison = serializeSortedForEditor(compareResult.sortedComparison, 'Comparison');
    if (nextBaseline.text === null || nextComparison.text === null) {
      setPanes((prev) => ({
        baseline: { ...prev.baseline, actionError: nextBaseline.error },
        comparison: { ...prev.comparison, actionError: nextComparison.error },
      }));
      return false;
    }
    setPanes((prev) => ({
      baseline: { ...prev.baseline, text: nextBaseline.text, actionError: null },
      comparison: { ...prev.comparison, text: nextComparison.text, actionError: null },
    }));
    return true;
  }, []);

  const loadFileForTarget = useCallback(
    async (target: CompareTarget, file: File): Promise<boolean> => {
      const validationError = validateJsonFile(file);
      if (validationError) {
        setPane(target, { actionError: validationError });
        return false;
      }
      try {
        const content = await readFileWithReader(file);
        setPane(target, { text: content, filename: file.name, actionError: null });
        return true;
      } catch (err: unknown) {
        setPane(target, { actionError: toErrorMessage(err, 'Unable to read JSON file.') });
        return false;
      }
    },
    [setPane],
  );

  const swapTargets = useCallback(() => {
    setPanes((prev) => ({
      baseline: prev.comparison,
      comparison: prev.baseline,
    }));
  }, []);

  return useMemo(
    () => ({
      baseline: panes.baseline,
      comparison: panes.comparison,
      updateText,
      loadPayloadForTarget,
      clearTarget,
      formatTarget,
      minifyTarget,
      sortKeysTarget,
      applySortedToEditors,
      loadFileForTarget,
      swapTargets,
    }),
    [
      panes.baseline,
      panes.comparison,
      updateText,
      loadPayloadForTarget,
      clearTarget,
      formatTarget,
      minifyTarget,
      sortKeysTarget,
      applySortedToEditors,
      loadFileForTarget,
      swapTargets,
    ],
  );
}
