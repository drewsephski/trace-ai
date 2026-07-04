/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TeamAssistantInput } from '@/common/adapter/team';
import type { ITeamMcpStatusEvent } from '@/common/types/team/teamTypes';

type FetchCall = {
  body?: BodyInit | null;
  method?: string;
  url: string;
};

type MessageListener = (event: MessageEvent<string>) => void;

class ContractWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static instances: ContractWebSocket[] = [];

  readonly CONNECTING = ContractWebSocket.CONNECTING;
  readonly OPEN = ContractWebSocket.OPEN;
  readonly url: string;
  readyState = ContractWebSocket.CONNECTING;

  private readonly messageListeners = new Set<MessageListener>();

  constructor(url: string) {
    this.url = url;
    ContractWebSocket.instances.push(this);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    if (type !== 'message') return;
    if (typeof listener === 'function') {
      this.messageListeners.add(listener as MessageListener);
    }
  }

  close(): void {
    this.readyState = ContractWebSocket.CONNECTING;
  }

  dispatchPayload(eventName: string, payload: unknown): void {
    const event = { data: JSON.stringify({ name: eventName, data: payload }) } as MessageEvent<string>;
    for (const listener of this.messageListeners) {
      listener(event);
    }
  }
}

const TEAM_ASSISTANT: TeamAssistantInput = {
  role: 'leader',
  assistant_name: 'Lead',
  assistant_id: 'assistant-lead',
  model: 'gpt-5',
};

function jsonResponse(data: unknown): Response {
  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseBody(call: FetchCall): unknown {
  return call.body === undefined || call.body === null ? undefined : JSON.parse(String(call.body));
}

async function importTeamBridge() {
  return (await import('@/common/adapter/ipcBridge')).team;
}

describe('Teams bridge contract', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    (globalThis as { __backendPort?: number }).__backendPort = 38080;
  });

  afterEach(() => {
    delete (globalThis as { __backendPort?: number }).__backendPort;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    ContractWebSocket.instances = [];
  });

  describe('REST route and payload envelope', () => {
    it('creates teams through the backend-delegated assistant payload contract', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(
        jsonResponse({
          id: 'team-1',
          user_id: 'user-1',
          name: 'Research',
          workspace: '/tmp/work',
          workspace_mode: 'shared',
          leader_assistant_id: 'slot-lead',
          assistants: [],
          created_at: 1,
          updated_at: 2,
        })
      );
      vi.stubGlobal('fetch', fetchSpy);

      const team = await importTeamBridge();
      await team.create.invoke({
        user_id: 'user-1',
        name: 'Research',
        workspace: '/tmp/work',
        workspace_mode: 'shared',
        assistants: [TEAM_ASSISTANT],
      });

      const call = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('http://127.0.0.1:38080/api/teams');
      expect(call[1].method).toBe('POST');
      expect(parseBody({ body: call[1].body, method: call[1].method, url: call[0] })).toEqual({
        name: 'Research',
        workspace: '/tmp/work',
        assistants: [
          {
            name: 'Lead',
            role: 'lead',
            model: 'gpt-5',
            assistant_id: 'assistant-lead',
          },
        ],
      });
    });

    it('keeps high-value team operation routes and bodies stable', async () => {
      const fetchSpy = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse({})));
      vi.stubGlobal('fetch', fetchSpy);

      const team = await importTeamBridge();
      await team.list.invoke({ user_id: 'user with space' });
      await team.addAgent.invoke({ team_id: 'team-1', assistant: { ...TEAM_ASSISTANT, role: 'teammate' } });
      await team.renameAgent.invoke({ team_id: 'team-1', slot_id: 'slot-2', new_name: 'Writer' });
      await team.setSessionMode.invoke({ team_id: 'team-1', session_mode: 'plan' });
      await team.sendMessage.invoke({ team_id: 'team-1', input: 'Ship it', files: ['/tmp/a.txt'] });
      await team.cancelRun.invoke({
        team_id: 'team-1',
        team_run_id: 'run-1',
        target_slot_id: 'slot-1',
        reason: 'user',
      });

      const calls = fetchSpy.mock.calls.map(([url, init]) => ({
        body: parseBody({ body: init?.body, method: init?.method, url: String(url) }),
        method: init?.method,
        url,
      }));

      expect(calls).toEqual([
        {
          body: undefined,
          method: 'GET',
          url: 'http://127.0.0.1:38080/api/teams?user_id=user%20with%20space',
        },
        {
          body: {
            assistant: {
              name: 'Lead',
              role: 'teammate',
              model: 'gpt-5',
              assistant_id: 'assistant-lead',
            },
          },
          method: 'POST',
          url: 'http://127.0.0.1:38080/api/teams/team-1/agents',
        },
        {
          body: { name: 'Writer' },
          method: 'PATCH',
          url: 'http://127.0.0.1:38080/api/teams/team-1/agents/slot-2/name',
        },
        {
          body: { mode: 'plan' },
          method: 'POST',
          url: 'http://127.0.0.1:38080/api/teams/team-1/session-mode',
        },
        {
          body: { content: 'Ship it', files: ['/tmp/a.txt'] },
          method: 'POST',
          url: 'http://127.0.0.1:38080/api/teams/team-1/messages',
        },
        {
          body: { target_slot_id: 'slot-1', reason: 'user' },
          method: 'POST',
          url: 'http://127.0.0.1:38080/api/teams/team-1/runs/run-1/cancel',
        },
      ]);
    });

    it('rejects team assistant payloads without assistant identity before hitting the backend', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(jsonResponse({}));
      vi.stubGlobal('fetch', fetchSpy);

      const team = await importTeamBridge();
      await expect(
        team.addAgent.invoke({
          team_id: 'team-1',
          assistant: {
            role: 'teammate',
            assistant_name: 'Legacy Worker',
            model: 'default',
          },
        })
      ).rejects.toThrow('assistant_id is required');
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('WebSocket event names', () => {
    beforeEach(() => {
      vi.stubGlobal('window', { __backendPort: 38080 });
      vi.stubGlobal('WebSocket', ContractWebSocket);
    });

    it.each([
      ['agentStatusChanged', 'team.agentStatusChanged'],
      ['agentSpawned', 'team.agentSpawned'],
      ['agentRemoved', 'team.agentRemoved'],
      ['agentRenamed', 'team.agentRenamed'],
      ['listChanged', 'team.listChanged'],
      ['created', 'team.created'],
      ['removed', 'team.removed'],
      ['renamed', 'team.renamed'],
      ['teammateMessage', 'team.teammateMessage'],
      ['mcpStatus', 'team.mcpStatus'],
      ['taskChanged', 'team.taskChanged'],
      ['sessionChanged', 'team.sessionChanged'],
      ['runAccepted', 'team.runAccepted'],
      ['runStarted', 'team.runStarted'],
      ['runUpdated', 'team.runUpdated'],
      ['runCompleted', 'team.runCompleted'],
      ['runCancelled', 'team.runCancelled'],
      ['runFailed', 'team.runFailed'],
      ['childTurnStarted', 'team.childTurnStarted'],
      ['childTurnCompleted', 'team.childTurnCompleted'],
      ['childTurnCancelled', 'team.childTurnCancelled'],
    ] as const)('delivers %s from backend event %s', async (bridgeEvent, backendEvent) => {
      const team = await importTeamBridge();
      const callback = vi.fn();
      team[bridgeEvent].on(callback);

      const socket = ContractWebSocket.instances[0];
      expect(socket.url).toBe('ws://127.0.0.1:38080/ws');

      socket.dispatchPayload(backendEvent, { team_id: 'team-1' });

      expect(callback).toHaveBeenCalledWith({ team_id: 'team-1' });
    });

    it('surfaces MCP tool-readiness phases without falling back to generic session status', async () => {
      const team = await importTeamBridge();
      const callback = vi.fn<(event: ITeamMcpStatusEvent) => void>();
      team.mcpStatus.on(callback);

      ContractWebSocket.instances[0].dispatchPayload('team.mcpStatus', {
        team_id: 'team-1',
        slot_id: 'slot-lead',
        phase: 'mcp_tools_ready',
        server_count: 1,
        port: 45678,
      });

      expect(callback).toHaveBeenCalledWith({
        team_id: 'team-1',
        slot_id: 'slot-lead',
        phase: 'mcp_tools_ready',
        server_count: 1,
        port: 45678,
      });
    });
  });
});
