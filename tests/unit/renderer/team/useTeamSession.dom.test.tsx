import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ITeamMcpStatusEvent, TTeam } from '@/common/types/team/teamTypes';
import { TEAM_MCP_TEAM_STATUS_KEY } from '@/renderer/pages/team/utils/teamMcpReadiness';

const listeners = vi.hoisted(() => ({
  mcpStatus: [] as Array<(event: ITeamMcpStatusEvent) => void>,
}));

vi.mock('@/common', () => ({
  ipcBridge: (() => {
    const onEvent = <T,>(bucket: Array<(event: T) => void>) => ({
      on: (callback: (event: T) => void) => {
        bucket.push(callback);
        return vi.fn();
      },
    });

    return {
      team: {
        get: { invoke: vi.fn().mockResolvedValue(null) },
        agentStatusChanged: onEvent([]),
        agentSpawned: onEvent([]),
        agentRemoved: onEvent([]),
        agentRenamed: onEvent([]),
        mcpStatus: onEvent(listeners.mcpStatus),
        taskChanged: onEvent([]),
        sessionChanged: onEvent([]),
        addAgent: { invoke: vi.fn() },
        renameAgent: { invoke: vi.fn() },
        removeAgent: { invoke: vi.fn() },
      },
    };
  })(),
}));

import { useTeamSession } from '@/renderer/pages/team/hooks/useTeamSession';

const team: TTeam = {
  id: 'team-1',
  user_id: 'user-1',
  name: 'Team',
  workspace: '',
  workspace_mode: 'shared',
  leader_assistant_id: 'leader',
  assistants: [
    {
      slot_id: 'leader',
      conversation_id: 'conv-1',
      role: 'leader',
      assistant_backend: 'codex',
      assistant_name: 'Leader',
      status: 'idle',
    },
  ],
  created_at: 1,
  updated_at: 1,
};

describe('useTeamSession', () => {
  beforeEach(() => {
    listeners.mcpStatus.length = 0;
  });

  it('retains slot and team-level MCP readiness events', () => {
    const { result } = renderHook(() => useTeamSession(team));

    act(() => {
      listeners.mcpStatus[0]?.({
        team_id: 'team-1',
        slot_id: 'leader',
        phase: 'mcp_tools_ready',
      });
      listeners.mcpStatus[0]?.({
        team_id: 'team-1',
        phase: 'mcp_tools_waiting',
      });
    });

    expect(result.current.mcpStatusMap.get('leader')?.phase).toBe('mcp_tools_ready');
    expect(result.current.mcpStatusMap.get(TEAM_MCP_TEAM_STATUS_KEY)?.phase).toBe('mcp_tools_waiting');
  });

  it('infers MCP readiness for a restored one-leader team', () => {
    const { result } = renderHook(() => useTeamSession(team));

    expect(result.current.mcpStatusMap.get(TEAM_MCP_TEAM_STATUS_KEY)?.phase).toBe('mcp_tools_ready');
    expect(result.current.mcpStatusMap.get('leader')?.phase).toBe('mcp_tools_ready');
  });

  it('infers MCP readiness after teammates are spawned without masking explicit failures', () => {
    const spawnedTeam: TTeam = {
      ...team,
      assistants: [
        ...team.assistants,
        {
          slot_id: 'frontend',
          conversation_id: 'conv-2',
          role: 'teammate',
          assistant_backend: 'codex',
          assistant_name: 'Frontend',
          status: 'idle',
        },
      ],
    };
    const { result } = renderHook(() => useTeamSession(spawnedTeam));

    expect(result.current.mcpStatusMap.get(TEAM_MCP_TEAM_STATUS_KEY)?.phase).toBe('mcp_tools_ready');
    expect(result.current.mcpStatusMap.get('leader')?.phase).toBe('mcp_tools_ready');
    expect(result.current.mcpStatusMap.get('frontend')?.phase).toBe('mcp_tools_ready');

    act(() => {
      listeners.mcpStatus[0]?.({
        team_id: 'team-1',
        slot_id: 'frontend',
        phase: 'session_error',
        error: 'tools unavailable',
      });
    });

    expect(result.current.mcpStatusMap.get('frontend')).toMatchObject({
      phase: 'session_error',
      error: 'tools unavailable',
    });
  });
});
