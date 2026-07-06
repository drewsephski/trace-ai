/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Assistant } from '@/common/types/agent/assistantTypes';

type AssistantNameSource = Pick<Assistant, 'id' | 'name' | 'name_i18n'> & Partial<Pick<Assistant, 'source' | 'agent'>>;

function isGeneratedCodexAcpAdapter(assistant: AssistantNameSource): boolean {
  return (
    assistant.source === 'generated' &&
    assistant.agent?.type === 'acp' &&
    assistant.agent.source === 'custom' &&
    (assistant.agent.acp_backend ?? '').startsWith('codex')
  );
}

export function resolveAssistantName(
  assistant: AssistantNameSource | null | undefined,
  localeKey: string,
  fallback = 'Assistant'
): string {
  if (!assistant) {
    return fallback;
  }

  if (isGeneratedCodexAcpAdapter(assistant)) {
    return 'Codex';
  }

  const localizedName = assistant.name_i18n?.[localeKey] || assistant.name_i18n?.['en-US'];
  return localizedName?.trim() || assistant.name?.trim() || assistant.id || fallback;
}
