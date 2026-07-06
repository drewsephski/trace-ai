import { describe, expect, it } from 'vitest';
import type { ITeamMcpStatusEvent } from '@/common/types/team/teamTypes';
import {
  TEAM_MCP_TEAM_STATUS_KEY,
  classifyTeamMcpRecovery,
  getTeamSlotMcpReadiness,
  normalizeTeamMcpReadiness,
} from '@/renderer/pages/team/utils/teamMcpReadiness';

const event = (phase: ITeamMcpStatusEvent['phase'], slot_id: string | null = 'leader'): ITeamMcpStatusEvent => ({
  team_id: 'team-1',
  ...(slot_id ? { slot_id } : {}),
  phase,
});

describe('teamMcpReadiness', () => {
  it('marks mcp_tools_ready as callable', () => {
    expect(normalizeTeamMcpReadiness(event('mcp_tools_ready'))).toEqual({
      state: 'ready',
      phase: 'mcp_tools_ready',
      error: undefined,
      ready: true,
    });
  });

  it('treats waiting and error phases as not callable', () => {
    expect(normalizeTeamMcpReadiness(event('mcp_tools_waiting'))).toMatchObject({
      state: 'waiting',
      ready: false,
    });
    expect(normalizeTeamMcpReadiness({ ...event('session_error'), error: 'load failed' })).toMatchObject({
      state: 'failed',
      error: 'load failed',
      ready: false,
    });
  });

  it('falls back to team-level readiness when a slot has no specific event', () => {
    const statuses = new Map<string, ITeamMcpStatusEvent>([[TEAM_MCP_TEAM_STATUS_KEY, event('mcp_tools_ready', null)]]);

    expect(getTeamSlotMcpReadiness(statuses, 'leader')).toMatchObject({
      state: 'ready',
      ready: true,
    });
  });

  it('classifies authentication failures for recovery copy', () => {
    expect(classifyTeamMcpRecovery('failed to warm up rebuilt agent: Authentication required')).toBe('auth');
    expect(classifyTeamMcpRecovery('failed to attach rebuilt agent')).toBe('unavailable');
  });
});
