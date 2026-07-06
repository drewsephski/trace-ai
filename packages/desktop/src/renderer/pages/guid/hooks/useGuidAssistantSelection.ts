/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { assistantRuntimeKey, type Assistant } from '@/common/types/agent/assistantTypes';
import type { AcpModelInfo } from '../types';
import {
  resolveAgentDisplayStatus,
  type AgentDisplayStatus,
  type AgentModeOption,
} from '@/renderer/utils/model/agentTypes';
import {
  buildAgentRuntimeModeState,
  buildAgentRuntimeModelInfo,
  type AgentRuntimeCatalog,
} from '@/renderer/utils/model/agentRuntimeCatalog';
import { useManagedAgentRuntimeCatalog } from '@/renderer/hooks/agent/useManagedAgents';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useCustomAgentsLoader } from './useCustomAgentsLoader';

export { buildAgentRuntimeModeState, buildAgentRuntimeModelInfo, type AgentRuntimeCatalog };

const INTERNAL_AION_RUNTIME_KEY = 'aionrs';
const DEFAULT_GUID_RUNTIME_KEY = 'opencode';
const BUILTIN_CODEX_ACP_BACKEND = 'codex';
const CUSTOM_CODEX_ACP_BACKEND_PREFIX = 'codex';

export type GuidAssistantSelectionResult = {
  selectedAssistantId: string | null;
  setSelectedAssistantId: (assistantId: string) => void;
  defaultAssistantId: string | null;
  selectedAssistant: Assistant | undefined;
  selectedAssistantBackend: string;
  selectedAssistantAvailable: boolean;
  selectedAssistantHealth: GuidAssistantHealth;
  assistants: Assistant[];
  selectedMode: string;
  setSelectedMode: (mode: React.SetStateAction<string>, options?: { persistPreference?: boolean }) => void;
  selectedAcpModel: string | null;
  setSelectedAcpModel: (model: React.SetStateAction<string | null>, options?: { persistPreference?: boolean }) => void;
  currentAcpCachedModelInfo: AcpModelInfo | null;
  currentAgentModeOptions: AgentModeOption[];
};

export type GuidAssistantHealth = {
  displayStatus: AgentDisplayStatus;
  available: boolean;
  message?: string;
  fallbackAssistantId: string | null;
  fallbackAssistantName: string | null;
};

export function resolveInitialAssistantModel(models: string[]): string | null {
  if (models.length > 0) {
    return models[0];
  }

  return null;
}

export function buildAssistantModelInfo(models: string[]): AcpModelInfo | null {
  if (models.length > 0) {
    return {
      current_model_id: models[0],
      current_model_label: models[0],
      available_models: models.map((model) => ({ id: model, label: model })),
    } satisfies AcpModelInfo;
  }

  return null;
}

export function resolveAssistantSelectionKey(
  savedKey: string | undefined,
  assistants: Assistant[]
): string | undefined {
  if (!savedKey) return undefined;

  const assistantId = savedKey.startsWith('custom:') ? savedKey.slice(7) : savedKey;
  const selectedAssistant = assistants.find((assistant) => assistant.id === assistantId);
  if (!selectedAssistant) return undefined;

  const replacementAssistant = findCodexAcpReplacementAssistant(selectedAssistant, assistants);
  if (replacementAssistant) return replacementAssistant.id;

  if (!isGuidAssistantVisible(selectedAssistant)) return undefined;

  if (savedKey.startsWith('custom:')) {
    return assistantId;
  }

  return assistantId;
}

export function isGuidAssistantVisible(assistant: Assistant): boolean {
  return assistantRuntimeKey(assistant) !== INTERNAL_AION_RUNTIME_KEY;
}

function isBrokenBuiltinCodexAcpAssistant(assistant: Assistant): boolean {
  return (
    assistant.agent?.type === 'acp' &&
    assistant.agent.source === 'builtin' &&
    assistant.agent.acp_backend === BUILTIN_CODEX_ACP_BACKEND &&
    assistant.agent_status !== 'online'
  );
}

function isOnlineCustomCodexAcpAssistant(assistant: Assistant): boolean {
  return (
    assistant.enabled !== false &&
    assistant.agent_status === 'online' &&
    assistant.agent?.type === 'acp' &&
    assistant.agent.source === 'custom' &&
    (assistant.agent.acp_backend ?? '').startsWith(CUSTOM_CODEX_ACP_BACKEND_PREFIX)
  );
}

function pickCodexAcpReplacementAssistant(assistants: Assistant[]): Assistant | undefined {
  return assistants.filter(isOnlineCustomCodexAcpAssistant).toSorted((left, right) => {
    const orderDelta = left.sort_order - right.sort_order;
    if (orderDelta !== 0) return orderDelta;
    return left.name.localeCompare(right.name);
  })[0];
}

export function findCodexAcpReplacementAssistant(
  selectedAssistant: Assistant,
  assistants: Assistant[]
): Assistant | undefined {
  if (!isBrokenBuiltinCodexAcpAssistant(selectedAssistant)) return undefined;
  return pickCodexAcpReplacementAssistant(assistants);
}

export function filterGuidAssistantCatalog(assistants: Assistant[]): Assistant[] {
  const replacementAssistant = pickCodexAcpReplacementAssistant(assistants);
  return assistants
    .filter(isGuidAssistantVisible)
    .filter((assistant) => !(replacementAssistant && isBrokenBuiltinCodexAcpAssistant(assistant)));
}

export function pickDefaultAssistantSelectionKey(assistants: Assistant[]): string | null {
  const enabledAssistants = filterGuidAssistantCatalog(assistants).filter((assistant) => assistant.enabled !== false);
  const preferred =
    enabledAssistants.find(
      (assistant) => assistant.source === 'generated' && assistantRuntimeKey(assistant) === DEFAULT_GUID_RUNTIME_KEY
    ) ??
    enabledAssistants.find((assistant) => assistantRuntimeKey(assistant) === DEFAULT_GUID_RUNTIME_KEY) ??
    enabledAssistants.find((assistant) => assistant.source === 'generated') ??
    enabledAssistants[0];
  return preferred?.id ?? null;
}

type UseGuidAssistantSelectionOptions = {
  resetAssistant?: boolean;
  preselectAssistantId?: string;
  locationKey?: string;
};

export const useGuidAssistantSelection = ({
  resetAssistant,
  preselectAssistantId,
  locationKey,
}: UseGuidAssistantSelectionOptions): GuidAssistantSelectionResult => {
  const [selectedAssistantIdState, _setSelectedAssistantId] = useState<string | null>(null);
  const [selectedMode, _setSelectedMode] = useState<string>('default');
  const [selectedAcpModel, _setSelectedAcpModel] = useState<string | null>(null);
  const { assistants } = useCustomAgentsLoader();
  const managedAgentRuntimeCatalog = useManagedAgentRuntimeCatalog();
  const guideAssistants = useMemo(() => filterGuidAssistantCatalog(assistants), [assistants]);

  const setSelectedMode = useCallback(
    (mode: React.SetStateAction<string>, _options?: { persistPreference?: boolean }) => {
      _setSelectedMode((prev) => {
        const nextMode = typeof mode === 'function' ? mode(prev) : mode;
        return nextMode;
      });
    },
    []
  );

  const setSelectedAcpModel = useCallback(
    (modelId: React.SetStateAction<string | null>, _options?: { persistPreference?: boolean }) => {
      _setSelectedAcpModel((prev) => {
        const nextModelId = typeof modelId === 'function' ? modelId(prev) : modelId;
        return nextModelId;
      });
    },
    []
  );

  const setSelectedAssistantId = useCallback(
    (assistantId: string) => {
      const normalizedId = resolveAssistantSelectionKey(assistantId, assistants) ?? assistantId;
      _setSelectedAssistantId(normalizedId);
    },
    [assistants]
  );

  const resetHandledRef = useRef(false);
  const prevLocationKeyRef = useRef(locationKey);
  if (locationKey !== prevLocationKeyRef.current) {
    prevLocationKeyRef.current = locationKey;
    resetHandledRef.current = false;
  }

  useLayoutEffect(() => {
    if (guideAssistants.length === 0) return;
    if (resetHandledRef.current) return;

    if (preselectAssistantId) {
      const resolvedPreselect = resolveAssistantSelectionKey(preselectAssistantId, assistants);
      if (resolvedPreselect) {
        resetHandledRef.current = true;
        _setSelectedAssistantId(resolvedPreselect);
        return;
      }
    }

    if (resetAssistant) {
      resetHandledRef.current = true;
      const fallbackId = pickDefaultAssistantSelectionKey(guideAssistants);
      _setSelectedAssistantId(fallbackId);
    }
  }, [assistants, guideAssistants, preselectAssistantId, resetAssistant]);

  useEffect(() => {
    if (guideAssistants.length === 0) return;
    if (resetAssistant) return;
    if (preselectAssistantId && resolveAssistantSelectionKey(preselectAssistantId, assistants)) return;
    if (!selectedAssistantIdState || !guideAssistants.some((assistant) => assistant.id === selectedAssistantIdState)) {
      _setSelectedAssistantId(pickDefaultAssistantSelectionKey(guideAssistants));
    }
  }, [assistants, guideAssistants, preselectAssistantId, resetAssistant, selectedAssistantIdState]);

  const selectedAssistant = useMemo(
    () =>
      selectedAssistantIdState
        ? guideAssistants.find((assistant) => assistant.id === selectedAssistantIdState)
        : undefined,
    [guideAssistants, selectedAssistantIdState]
  );
  const selectedAssistantId = selectedAssistant?.id ?? null;
  const selectedAssistantBackend = assistantRuntimeKey(selectedAssistant);
  const selectedAssistantModels = selectedAssistant?.models ?? [];
  const selectedManagedAgentRuntimeCatalog = useMemo(
    () =>
      selectedAssistant?.agent_id
        ? managedAgentRuntimeCatalog.find((agent) => agent.id === selectedAssistant.agent_id)
        : undefined,
    [managedAgentRuntimeCatalog, selectedAssistant?.agent_id]
  );
  const selectedAgentRuntimeModelInfo = useMemo(
    () => buildAgentRuntimeModelInfo(selectedManagedAgentRuntimeCatalog),
    [selectedManagedAgentRuntimeCatalog]
  );
  const selectedAgentRuntimeModeState = useMemo(
    () => buildAgentRuntimeModeState(selectedManagedAgentRuntimeCatalog),
    [selectedManagedAgentRuntimeCatalog]
  );
  const currentAgentModeOptions = selectedAgentRuntimeModeState.options;

  const fallbackAvailableAssistant = useMemo(
    () =>
      guideAssistants.find(
        (assistant) =>
          assistant.enabled !== false && assistant.agent_status === 'online' && assistant.id !== selectedAssistantId
      ),
    [guideAssistants, selectedAssistantId]
  );

  const selectedAssistantHealth = useMemo<GuidAssistantHealth>(() => {
    const displayStatus = selectedManagedAgentRuntimeCatalog
      ? resolveAgentDisplayStatus(
          selectedManagedAgentRuntimeCatalog.status,
          selectedManagedAgentRuntimeCatalog.last_check_error_code
        )
      : resolveAgentDisplayStatus(selectedAssistant?.agent_status);

    return {
      displayStatus,
      available: displayStatus === 'online',
      message: selectedManagedAgentRuntimeCatalog?.last_check_error_message || selectedAssistant?.agent_status_message,
      fallbackAssistantId: fallbackAvailableAssistant?.id ?? null,
      fallbackAssistantName: fallbackAvailableAssistant?.name ?? null,
    };
  }, [fallbackAvailableAssistant, selectedAssistant, selectedManagedAgentRuntimeCatalog]);

  const selectedAssistantAvailable = selectedAssistantHealth.available;

  useEffect(() => {
    const runtimeModelId =
      selectedAgentRuntimeModelInfo?.current_model_id || selectedAgentRuntimeModelInfo?.available_models[0]?.id;
    if (runtimeModelId) {
      _setSelectedAcpModel(runtimeModelId);
      return;
    }

    if (selectedAssistantModels.length > 0) {
      _setSelectedAcpModel(resolveInitialAssistantModel(selectedAssistantModels));
      return;
    }

    _setSelectedAcpModel(resolveInitialAssistantModel([]));
  }, [selectedAssistantModels, selectedAgentRuntimeModelInfo]);

  useEffect(() => {
    const fallbackMode =
      selectedAgentRuntimeModeState.currentMode || selectedAgentRuntimeModeState.options[0]?.value || 'default';
    _setSelectedMode(fallbackMode);
  }, [selectedAgentRuntimeModeState]);

  const currentAcpCachedModelInfo = useMemo(() => {
    if (selectedAgentRuntimeModelInfo) {
      return selectedAgentRuntimeModelInfo;
    }

    return buildAssistantModelInfo(selectedAssistantModels);
  }, [selectedAssistantModels, selectedAgentRuntimeModelInfo]);

  const defaultAssistantId = useMemo(() => pickDefaultAssistantSelectionKey(guideAssistants), [guideAssistants]);

  return {
    selectedAssistantId,
    setSelectedAssistantId,
    defaultAssistantId,
    selectedAssistant,
    selectedAssistantBackend,
    selectedAssistantAvailable,
    selectedAssistantHealth,
    assistants: guideAssistants,
    selectedMode,
    setSelectedMode,
    selectedAcpModel,
    setSelectedAcpModel,
    currentAcpCachedModelInfo,
    currentAgentModeOptions,
  };
};
