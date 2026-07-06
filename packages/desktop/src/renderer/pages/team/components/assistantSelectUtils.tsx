import React from 'react';
import { Robot } from '@icon-park/react';
import { resolveAgentLogo, useAgentLogos } from '@renderer/utils/model/agentLogo';
import { resolveAssistantAvatar } from '@renderer/utils/model/assistantAvatar';
import { resolveAssistantName } from '@renderer/utils/model/assistantDisplay';
import { assistantRuntimeKey, type Assistant, type AssistantAgentSource } from '@/common/types/agent/assistantTypes';

const INTERNAL_AION_RUNTIME_KEY = 'aionrs';
const NON_ACP_TEAM_BACKENDS = new Set(['aionrs', 'openclaw-gateway', 'nanobot', 'remote']);

/** Team leader selector entry derived from the unified assistant catalog. */
export type TeamAssistantOption = {
  id: string;
  name: string;
  /** Execution backend (claude, gemini, qwen, …). */
  backend?: string;
  /** Runtime source tier from the assistant catalog. */
  agent_source?: AssistantAgentSource;
  /** User-controlled ordering from the assistant catalog. */
  sort_order?: number;
  /** Avatar token — a backend-resolved URL or an emoji. */
  icon?: string;
  /** Whether this assistant can currently be used in team mode. */
  team_capable?: boolean;
  /** Why this assistant cannot currently be used in team mode. */
  team_block_reason?: string;
};

export function assistantToOption(assistant: Assistant, localeKey = 'en-US'): TeamAssistantOption {
  return {
    id: assistant.id,
    name: resolveAssistantName(assistant, localeKey, assistant.name),
    backend: assistantRuntimeKey(assistant),
    agent_source: assistant.agent?.source,
    sort_order: assistant.sort_order,
    icon: assistant.avatar,
    team_capable: assistant.team_selectable,
    team_block_reason: assistant.team_block_reason,
  };
}

export function assistantKey(assistant: TeamAssistantOption): string {
  return assistant.id;
}

export function assistantFromId(
  assistantId: string,
  allAssistants: TeamAssistantOption[]
): TeamAssistantOption | undefined {
  return allAssistants.find((assistant) => assistantKey(assistant) === assistantId);
}

export function isInternalAionTeamAssistant(assistant: Pick<TeamAssistantOption, 'backend' | 'agent_source'>): boolean {
  return assistant.backend === INTERNAL_AION_RUNTIME_KEY || assistant.agent_source === 'internal';
}

export function isAcpTeamAssistant(assistant: Pick<TeamAssistantOption, 'backend'>): boolean {
  if (!assistant.backend) return false;
  return !NON_ACP_TEAM_BACKENDS.has(assistant.backend);
}

export function isCustomAcpTeamAssistant(assistant: Pick<TeamAssistantOption, 'backend' | 'agent_source'>): boolean {
  return isAcpTeamAssistant(assistant) && assistant.agent_source === 'custom';
}

export function isCodexCliTeamAssistant(assistant: Pick<TeamAssistantOption, 'backend'>): boolean {
  return assistant.backend === 'codex';
}

function teamCreateSortRank(assistant: TeamAssistantOption): number {
  if (isCustomAcpTeamAssistant(assistant) && assistant.team_capable !== false) return 0;
  if (isAcpTeamAssistant(assistant) && assistant.team_capable !== false) return 1;
  if (isCustomAcpTeamAssistant(assistant)) return 2;
  if (isAcpTeamAssistant(assistant)) return 3;
  if (assistant.team_capable !== false) return 4;
  return 5;
}

export function sortTeamCreateAssistants(assistants: TeamAssistantOption[]): TeamAssistantOption[] {
  return assistants.toSorted((a, b) => {
    const rankDelta = teamCreateSortRank(a) - teamCreateSortRank(b);
    if (rankDelta !== 0) return rankDelta;

    const orderDelta = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (orderDelta !== 0) return orderDelta;

    return a.name.localeCompare(b.name);
  });
}

/** Filter assistants to only those supported in team setup surfaces. */
export function filterTeamSupportedAssistants(assistants: TeamAssistantOption[]): TeamAssistantOption[] {
  return assistants.filter((assistant) => !isInternalAionTeamAssistant(assistant));
}

export const AssistantOptionLabel: React.FC<{ assistant: TeamAssistantOption }> = ({ assistant }) => {
  const logos = useAgentLogos();
  const logo = resolveAgentLogo(logos, { backend: assistant.backend });
  const avatar = resolveAssistantAvatar(assistant.icon);
  return (
    <div className='flex items-center gap-8px'>
      {avatar.kind === 'image' ? (
        <img src={avatar.value} alt={assistant.name} style={{ width: 16, height: 16, objectFit: 'contain' }} />
      ) : avatar.kind === 'emoji' ? (
        <span style={{ fontSize: 14, lineHeight: '16px' }}>{avatar.value}</span>
      ) : logo ? (
        <img src={logo} alt={assistant.name} style={{ width: 16, height: 16, objectFit: 'contain' }} />
      ) : (
        <Robot size='16' />
      )}
      <span>{assistant.name}</span>
    </div>
  );
};
