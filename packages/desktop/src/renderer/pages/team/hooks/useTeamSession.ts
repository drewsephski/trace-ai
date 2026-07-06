// src/renderer/pages/team/hooks/useTeamSession.ts
import { ipcBridge } from '@/common';
import { normalizeTeamStatus } from '@/common/adapter/team';
import type { TeamAssistantInput } from '@/common/adapter/team';
import type {
  ITeamAgentRemovedEvent,
  ITeamAgentRenamedEvent,
  ITeamAgentSpawnedEvent,
  ITeamAgentStatusEvent,
  ITeamMcpStatusEvent,
  ITeamSessionChangedEvent,
  ITeamTaskChangedEvent,
  TeamMcpPhase,
  TeammateStatus,
  TTeam,
} from '@/common/types/team/teamTypes';
import { useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import { TEAM_MCP_TEAM_STATUS_KEY } from '../utils/teamMcpReadiness';

type AgentStatusInfo = {
  slot_id: string;
  status: TeammateStatus;
  last_message?: string;
};

const FAILED_MCP_PHASES = new Set<TeamMcpPhase>([
  'tcp_error',
  'session_error',
  'load_failed',
  'config_write_failed',
  'degraded',
]);

export function useTeamSession(team: TTeam) {
  const assistants = Array.isArray(team.assistants) ? team.assistants : [];
  const { mutate: mutateTeam } = useSWR(team.id ? `team/${team.id}` : null, () =>
    ipcBridge.team.get.invoke({ id: team.id })
  );

  const [statusMap, setStatusMap] = useState<Map<string, AgentStatusInfo>>(() => {
    return new Map(assistants.map((a) => [a.slot_id, { slot_id: a.slot_id, status: a.status }]));
  });
  const [mcpStatusMap, setMcpStatusMap] = useState<Map<string, ITeamMcpStatusEvent>>(() => new Map());

  useEffect(() => {
    setMcpStatusMap(new Map());
  }, [team.id]);

  useEffect(() => {
    if (!assistants.some((assistant) => assistant.role !== 'leader')) return;

    setMcpStatusMap((prev) => {
      const next = new Map(prev);
      let changed = false;
      const markReady = (key: string, slot_id?: string) => {
        const current = next.get(key);
        if (current?.phase && FAILED_MCP_PHASES.has(current.phase)) return;
        if (current?.phase === 'mcp_tools_ready') return;
        next.set(key, {
          team_id: team.id,
          ...(slot_id ? { slot_id } : {}),
          phase: 'mcp_tools_ready',
        });
        changed = true;
      };

      markReady(TEAM_MCP_TEAM_STATUS_KEY);
      for (const assistant of assistants) {
        markReady(assistant.slot_id, assistant.slot_id);
      }

      return changed ? next : prev;
    });
  }, [assistants, team.id]);

  useEffect(() => {
    const unsubStatus = ipcBridge.team.agentStatusChanged.on((event: ITeamAgentStatusEvent) => {
      if (event.team_id !== team.id) return;
      setStatusMap((prev) => {
        const next = new Map(prev);
        next.set(event.slot_id, {
          slot_id: event.slot_id,
          status: normalizeTeamStatus(event.status),
          last_message: event.last_message,
        });
        return next;
      });
    });

    const unsubSpawned = ipcBridge.team.agentSpawned.on((event: ITeamAgentSpawnedEvent) => {
      if (event.team_id !== team.id) return;
      void mutateTeam();
    });

    const unsubRemoved = ipcBridge.team.agentRemoved.on((event: ITeamAgentRemovedEvent) => {
      if (event.team_id !== team.id) return;
      void mutateTeam();
    });

    const unsubRenamed = ipcBridge.team.agentRenamed.on((event: ITeamAgentRenamedEvent) => {
      if (event.team_id !== team.id) return;
      void mutateTeam();
    });

    const unsubMcpStatus = ipcBridge.team.mcpStatus.on((event: ITeamMcpStatusEvent) => {
      if (event.team_id !== team.id) return;
      setMcpStatusMap((prev) => {
        const next = new Map(prev);
        next.set(event.slot_id ?? TEAM_MCP_TEAM_STATUS_KEY, event);
        return next;
      });
    });

    const unsubTaskChanged = ipcBridge.team.taskChanged.on((event: ITeamTaskChangedEvent) => {
      if (event.team_id !== team.id) return;
      void mutateTeam();
    });

    const unsubSessionChanged = ipcBridge.team.sessionChanged.on((event: ITeamSessionChangedEvent) => {
      if (event.team_id !== team.id) return;
      void mutateTeam();
    });

    return () => {
      unsubStatus();
      unsubSpawned();
      unsubRemoved();
      unsubRenamed();
      unsubMcpStatus();
      unsubTaskChanged();
      unsubSessionChanged();
    };
  }, [team.id, mutateTeam]);

  const addAssistant = useCallback(
    async (assistant: TeamAssistantInput) => {
      await ipcBridge.team.addAgent.invoke({ team_id: team.id, assistant });
      await mutateTeam();
    },
    [team.id, mutateTeam]
  );

  const renameAssistant = useCallback(
    async (slot_id: string, new_name: string) => {
      await ipcBridge.team.renameAgent.invoke({ team_id: team.id, slot_id, new_name });
      await mutateTeam();
    },
    [team.id, mutateTeam]
  );

  const removeAssistant = useCallback(
    async (slot_id: string) => {
      await ipcBridge.team.removeAgent.invoke({ team_id: team.id, slot_id });
      await mutateTeam();
    },
    [team.id, mutateTeam]
  );

  return { statusMap, mcpStatusMap, addAssistant, renameAssistant, removeAssistant, mutateTeam };
}
