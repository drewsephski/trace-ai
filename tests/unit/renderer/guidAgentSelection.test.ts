import { describe, expect, it } from 'vitest';

import type { Assistant } from '@/common/types/agent/assistantTypes';
import {
  filterGuidAssistantCatalog,
  isGuidAssistantVisible,
  pickDefaultAssistantSelectionKey,
  resolveAssistantSelectionKey,
} from '@/renderer/pages/guid/hooks/useGuidAssistantSelection';

describe('guid assistant selection helpers', () => {
  const assistants: Assistant[] = [
    assistant({ id: 'builtin-writer', source: 'builtin', runtimeKey: 'claude', sort_order: 20 }),
    assistant({ id: 'bare-aionrs', source: 'generated', runtimeKey: 'aionrs', sort_order: 10 }),
    assistant({ id: 'bare-opencode', source: 'generated', runtimeKey: 'opencode', sort_order: 15 }),
    assistant({ id: 'user-research', source: 'user', runtimeKey: 'gemini', sort_order: 30 }),
  ];

  it('prefers explicit custom assistant keys when the assistant exists', () => {
    expect(resolveAssistantSelectionKey('custom:user-research', assistants)).toBe('user-research');
  });

  it('does not accept legacy backend keys as assistant selection ids', () => {
    expect(resolveAssistantSelectionKey('claude', assistants)).toBeUndefined();
    expect(resolveAssistantSelectionKey('aionrs', assistants)).toBeUndefined();
  });

  it('replaces an unavailable built-in Codex ACP assistant with the online custom Codex ACP adapter', () => {
    const catalog = [
      assistant({
        id: 'bare:codex-cli',
        source: 'generated',
        runtimeKey: 'codex',
        agent_status: 'offline',
        agent: { type: 'acp', source: 'builtin', acp_backend: 'codex' },
      }),
      assistant({
        id: 'bare:custom-codex-acp',
        source: 'generated',
        runtimeKey: 'codex-custom',
        sort_order: 50,
        agent: { type: 'acp', source: 'custom', acp_backend: 'codex-custom' },
      }),
    ];

    expect(resolveAssistantSelectionKey('bare:codex-cli', catalog)).toBe('bare:custom-codex-acp');
    expect(filterGuidAssistantCatalog(catalog).map((item) => item.id)).toEqual(['bare:custom-codex-acp']);
  });

  it('keeps an unavailable built-in Codex ACP assistant when no custom adapter is online', () => {
    const catalog = [
      assistant({
        id: 'bare:codex-cli',
        source: 'generated',
        runtimeKey: 'codex',
        agent_status: 'offline',
        agent: { type: 'acp', source: 'builtin', acp_backend: 'codex' },
      }),
      assistant({
        id: 'bare:custom-codex-acp',
        source: 'generated',
        runtimeKey: 'codex-custom',
        agent_status: 'offline',
        agent: { type: 'acp', source: 'custom', acp_backend: 'codex-custom' },
      }),
    ];

    expect(resolveAssistantSelectionKey('bare:codex-cli', catalog)).toBe('bare:codex-cli');
    expect(filterGuidAssistantCatalog(catalog).map((item) => item.id)).toEqual([
      'bare:codex-cli',
      'bare:custom-codex-acp',
    ]);
  });

  it('hides the internal Aion assistant from the guide provider list', () => {
    expect(assistants.filter(isGuidAssistantVisible).map((item) => item.id)).toEqual([
      'builtin-writer',
      'bare-opencode',
      'user-research',
    ]);
  });

  it('defaults to the generated OpenCode assistant when available', () => {
    expect(pickDefaultAssistantSelectionKey(assistants)).toBe('bare-opencode');
  });

  it('does not fall back to the hidden Aion assistant', () => {
    expect(
      pickDefaultAssistantSelectionKey([assistant({ id: 'bare-aionrs', source: 'generated', runtimeKey: 'aionrs' })])
    ).toBeNull();
  });

  it('returns null when no assistants are available', () => {
    expect(pickDefaultAssistantSelectionKey([])).toBeNull();
  });
});

function assistant(
  overrides: Partial<Assistant> & { id: string; source: Assistant['source']; runtimeKey: string }
): Assistant {
  const agentId = `agent-${overrides.runtimeKey}`;
  const isAionrs = overrides.runtimeKey === 'aionrs';
  return {
    id: overrides.id,
    source: overrides.source,
    name: overrides.id,
    name_i18n: {},
    description_i18n: {},
    enabled: true,
    sort_order: overrides.sort_order ?? 0,
    agent_id: agentId,
    agent: isAionrs
      ? { type: 'aionrs', source: 'internal' }
      : { type: 'acp', source: 'builtin', acp_backend: overrides.runtimeKey },
    enabled_skills: [],
    custom_skill_names: [],
    disabled_builtin_skills: [],
    context_i18n: {},
    prompts: [],
    prompts_i18n: {},
    models: [],
    agent_status: 'online',
    team_selectable: true,
    deletable: overrides.source === 'user',
    ...overrides,
  };
}
