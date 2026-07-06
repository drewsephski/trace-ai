import type { ITeamMcpStatusEvent, TeamMcpPhase } from '@/common/types/team/teamTypes';

export type TeamMcpReadinessState = 'ready' | 'waiting' | 'failed' | 'unknown';

export type TeamMcpReadiness = {
  state: TeamMcpReadinessState;
  phase?: TeamMcpPhase;
  error?: string;
  ready: boolean;
};

export const TEAM_MCP_TEAM_STATUS_KEY = '__team__';

const FAILED_PHASES = new Set<TeamMcpPhase>([
  'tcp_error',
  'session_error',
  'load_failed',
  'config_write_failed',
  'degraded',
]);

const WAITING_PHASES = new Set<TeamMcpPhase>(['tcp_ready', 'session_injecting', 'session_ready', 'mcp_tools_waiting']);

export const normalizeTeamMcpReadiness = (event?: ITeamMcpStatusEvent): TeamMcpReadiness => {
  if (!event) {
    return { state: 'unknown', ready: false };
  }

  if (event.phase === 'mcp_tools_ready') {
    return { state: 'ready', phase: event.phase, error: event.error, ready: true };
  }

  if (FAILED_PHASES.has(event.phase)) {
    return { state: 'failed', phase: event.phase, error: event.error, ready: false };
  }

  if (WAITING_PHASES.has(event.phase)) {
    return { state: 'waiting', phase: event.phase, error: event.error, ready: false };
  }

  return { state: 'unknown', phase: event.phase, error: event.error, ready: false };
};

export const getTeamSlotMcpReadiness = (
  mcpStatusMap: Map<string, ITeamMcpStatusEvent>,
  slotId?: string
): TeamMcpReadiness => {
  const slotEvent = slotId ? mcpStatusMap.get(slotId) : undefined;
  return normalizeTeamMcpReadiness(slotEvent ?? mcpStatusMap.get(TEAM_MCP_TEAM_STATUS_KEY));
};

export type TeamMcpRecoveryKind = 'auth' | 'unavailable';

export function classifyTeamMcpRecovery(error?: string): TeamMcpRecoveryKind {
  if (error && /authentication required/i.test(error)) {
    return 'auth';
  }

  return 'unavailable';
}
