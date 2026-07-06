import { describe, expect, it } from 'vitest';
import type { TeamAssistant } from '@/common/types/team/teamTypes';
import type { TeamAssistantOption } from '@/renderer/pages/team/components/assistantSelectUtils';
import { buildTeamDemoPlan, toTeamDemoAssistantInput } from '@/renderer/pages/team/utils/teamDemoPlan';

const leader: TeamAssistant = {
  slot_id: 'leader-slot',
  conversation_id: 'leader-conv',
  role: 'leader',
  assistant_backend: 'opencode',
  assistant_name: 'OpenCode',
  status: 'idle',
  assistant_id: 'opencode',
  model: 'opencode/big-pickle',
};

describe('teamDemoPlan', () => {
  it('prefers the current leader runtime for demo roles', () => {
    const plan = buildTeamDemoPlan({
      assistants: [
        option({ id: 'gemini', name: 'Gemini', backend: 'gemini' }),
        option({ id: 'opencode', name: 'OpenCode', backend: 'opencode' }),
      ],
      existingTeamAssistants: [leader],
      leaderAssistant: leader,
    });

    expect(plan).toHaveLength(4);
    expect(plan.every((item) => item.assistant.id === 'opencode')).toBe(true);
  });

  it('marks existing demo roles so callers can skip duplicates', () => {
    const plan = buildTeamDemoPlan({
      assistants: [option({ id: 'opencode', name: 'OpenCode', backend: 'opencode' })],
      existingTeamAssistants: [
        leader,
        {
          ...leader,
          slot_id: 'frontend-slot',
          role: 'teammate',
          assistant_name: 'Frontend',
        },
      ],
      leaderAssistant: leader,
    });

    expect(plan.find((item) => item.key === 'frontend')?.existingAssistant?.slot_id).toBe('frontend-slot');
    expect(plan.find((item) => item.key === 'backend')?.existingAssistant).toBeUndefined();
  });

  it('skips assistants that are not selectable for team mode', () => {
    const plan = buildTeamDemoPlan({
      assistants: [
        option({ id: 'broken', name: 'Broken', backend: 'broken', team_capable: false }),
        option({ id: 'opencode', name: 'OpenCode', backend: 'opencode' }),
      ],
      existingTeamAssistants: [leader],
      leaderAssistant: leader,
    });

    expect(plan.every((item) => item.assistant.id === 'opencode')).toBe(true);
  });

  it('keeps using the current leader when catalog status is temporarily blocked', () => {
    const liveLeader = {
      ...leader,
      role: 'lead',
      assistant_id: 'bare:53861a53',
    } as TeamAssistant;

    const plan = buildTeamDemoPlan({
      assistants: [
        option({ id: 'bare:cc126dd5', name: 'Gemini CLI', backend: 'gemini' }),
        option({
          id: 'bare:53861a53',
          name: 'OpenCode',
          backend: 'opencode',
          team_capable: false,
          team_block_reason: 'Initialize handshake timed out after 30s',
        }),
      ],
      existingTeamAssistants: [liveLeader],
      leaderAssistant: liveLeader,
    });

    expect(plan.every((item) => item.assistant.id === 'bare:53861a53')).toBe(true);
    expect(plan.every((item) => item.assistant.name === 'OpenCode')).toBe(true);
  });

  it('maps a planned role to a teammate payload', () => {
    const [item] = buildTeamDemoPlan({
      assistants: [option({ id: 'opencode', name: 'OpenCode', backend: 'opencode' })],
      existingTeamAssistants: [leader],
      leaderAssistant: leader,
    });

    expect(toTeamDemoAssistantInput({ item, assistantName: 'Frontend', model: 'opencode/big-pickle' })).toEqual({
      role: 'teammate',
      assistant_name: 'Frontend',
      assistant_id: 'opencode',
      model: 'opencode/big-pickle',
    });
  });
});

function option(
  overrides: Partial<TeamAssistantOption> & Pick<TeamAssistantOption, 'id' | 'name'>
): TeamAssistantOption {
  return {
    id: overrides.id,
    name: overrides.name,
    backend: overrides.backend,
    team_capable: true,
    ...overrides,
  };
}
