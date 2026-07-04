/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TChatConversation, TProviderWithModel } from '@/common/config/storage';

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

const MODEL = {
  id: 'provider-1',
  platform: 'openai',
  name: 'OpenAI',
  base_url: 'https://example.test',
  api_key: 'redacted',
  use_model: 'gpt-5',
} satisfies TProviderWithModel;

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseBody(call: FetchCall): unknown {
  return call.body === undefined || call.body === null ? undefined : JSON.parse(String(call.body));
}

async function importConversationBridge() {
  return (await import('@/common/adapter/ipcBridge')).conversation;
}

describe('Conversations bridge contract', () => {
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
    it('creates conversations through the backend create route and body contract', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(jsonResponse({ id: 'conversation-1', type: 'aionrs' }));
      vi.stubGlobal('fetch', fetchSpy);

      const conversation = await importConversationBridge();
      await conversation.create.invoke({
        type: 'aionrs',
        id: 'conversation-1',
        name: 'New chat',
        model: MODEL,
        extra: { workspace: '/tmp/ws' },
      });

      const call = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('http://127.0.0.1:38080/api/conversations');
      expect(call[1].method).toBe('POST');
      expect(parseBody({ body: call[1].body, method: call[1].method, url: call[0] })).toEqual({
        type: 'aionrs',
        id: 'conversation-1',
        name: 'New chat',
        model: { provider_id: 'provider-1', model: 'gpt-5' },
        extra: { workspace: '/tmp/ws' },
      });
    });

    it('clones aionrs conversations with backend model mapping', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(jsonResponse({ id: 'clone-1', type: 'aionrs' }));
      vi.stubGlobal('fetch', fetchSpy);

      const conversation = await importConversationBridge();
      await conversation.createWithConversation.invoke({
        conversation: {
          id: 'source-1',
          type: 'aionrs',
          name: 'Source',
          model: MODEL,
          extra: { workspace: '/tmp/ws' },
        } as TChatConversation,
      });

      const call = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('http://127.0.0.1:38080/api/conversations/clone');
      expect(call[1].method).toBe('POST');
      expect(parseBody({ body: call[1].body, method: call[1].method, url: call[0] })).toEqual({
        conversation: {
          id: 'source-1',
          type: 'aionrs',
          name: 'Source',
          model: { provider_id: 'provider-1', model: 'gpt-5' },
          extra: { workspace: '/tmp/ws' },
        },
      });
    });

    it('keeps conversation lookup 404s silent while still rejecting', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: false, error: 'missing', code: 'NOT_FOUND' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      vi.stubGlobal('fetch', fetchSpy);
      const errorSpy = vi.spyOn(console, 'error');

      const conversation = await importConversationBridge();
      await expect(conversation.get.invoke({ id: 'missing conversation' })).rejects.toMatchObject({ status: 404 });

      expect(fetchSpy.mock.calls[0][0]).toBe('http://127.0.0.1:38080/api/conversations/missing conversation');
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('updates conversations with backend model conversion and merge_extra', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(jsonResponse(true));
      vi.stubGlobal('fetch', fetchSpy);

      const conversation = await importConversationBridge();
      await conversation.update.invoke({
        id: 'conversation-1',
        updates: {
          name: 'Renamed',
          model: MODEL,
          extra: { workspace: '/tmp/next' },
        },
        merge_extra: true,
      });

      const call = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('http://127.0.0.1:38080/api/conversations/conversation-1');
      expect(call[1].method).toBe('PATCH');
      expect(parseBody({ body: call[1].body, method: call[1].method, url: call[0] })).toEqual({
        name: 'Renamed',
        extra: { workspace: '/tmp/next' },
        model: { provider_id: 'provider-1', model: 'gpt-5' },
        merge_extra: true,
      });
    });

    it('sends messages with the stable backend body fields', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(
        jsonResponse({
          msg_id: 'msg-1',
          turn_id: 'turn-1',
          runtime: { state: 'running' },
        })
      );
      vi.stubGlobal('fetch', fetchSpy);

      const conversation = await importConversationBridge();
      await conversation.sendMessage.invoke({
        conversation_id: 'conversation-1',
        input: 'Ship it',
        files: ['/tmp/a.txt'],
        loading_id: 'loading-1',
        inject_skills: ['skill-1'],
      });

      const call = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('http://127.0.0.1:38080/api/conversations/conversation-1/messages');
      expect(call[1].method).toBe('POST');
      expect(parseBody({ body: call[1].body, method: call[1].method, url: call[0] })).toEqual({
        content: 'Ship it',
        files: ['/tmp/a.txt'],
        loading_id: 'loading-1',
        inject_skills: ['skill-1'],
      });
    });

    it('confirms tool calls with encoded call_id and backend body contract', async () => {
      const fetchSpy = vi.fn().mockResolvedValue(jsonResponse(undefined));
      vi.stubGlobal('fetch', fetchSpy);

      const conversation = await importConversationBridge();
      await conversation.confirmation.confirm.invoke({
        conversation_id: 'conversation-1',
        msg_id: 'msg-1',
        call_id: 'tool call/1',
        data: { approved: true },
        always_allow: true,
      });

      const call = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe(
        'http://127.0.0.1:38080/api/conversations/conversation-1/confirmations/tool%20call%2F1/confirm'
      );
      expect(call[1].method).toBe('POST');
      expect(parseBody({ body: call[1].body, method: call[1].method, url: call[0] })).toEqual({
        msg_id: 'msg-1',
        data: { approved: true },
        always_allow: true,
      });
    });

    it('keeps ACP and OpenClaw conversation aliases pinned to the shared conversation stream APIs', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

      const bridgeModule = await import('@/common/adapter/ipcBridge');

      expect(bridgeModule.acpConversation.sendMessage).toBe(bridgeModule.conversation.sendMessage);
      expect(bridgeModule.acpConversation.responseStream).toBe(bridgeModule.conversation.responseStream);
      expect(bridgeModule.openclawConversation.sendMessage).toBe(bridgeModule.conversation.sendMessage);
      expect(bridgeModule.openclawConversation.responseStream).toBe(bridgeModule.conversation.responseStream);
    });
  });

  describe('WebSocket event names', () => {
    beforeEach(() => {
      vi.stubGlobal('window', { __backendPort: 38080 });
      vi.stubGlobal('WebSocket', ContractWebSocket);
    });

    it.each([
      ['responseStream', 'message.stream', { conversation_id: 'conversation-1', msg_id: 'msg-1', type: 'text' }],
      ['userCreated', 'message.userCreated', { conversation_id: 'conversation-1', msg_id: 'msg-1' }],
      ['artifactStream', 'conversation.artifact', { conversation_id: 'conversation-1', id: 'artifact-1' }],
      ['listChanged', 'conversation.listChanged', { conversation_id: 'conversation-1', action: 'updated' }],
    ] as const)('delivers %s from backend event %s', async (bridgeEvent, backendEvent, payload) => {
      const conversation = await importConversationBridge();
      const callback = vi.fn();
      conversation[bridgeEvent].on(callback);

      const socket = ContractWebSocket.instances[0];
      expect(socket.url).toBe('ws://127.0.0.1:38080/ws');

      socket.dispatchPayload(backendEvent, payload);

      expect(callback).toHaveBeenCalledWith(payload);
    });

    it.each([
      ['add', 'confirmation.add'],
      ['update', 'confirmation.update'],
      ['remove', 'confirmation.remove'],
    ] as const)('delivers confirmation.%s from backend event %s', async (bridgeEvent, backendEvent) => {
      const conversation = await importConversationBridge();
      const callback = vi.fn();
      conversation.confirmation[bridgeEvent].on(callback);

      ContractWebSocket.instances[0].dispatchPayload(backendEvent, { conversation_id: 'conversation-1', id: 'call-1' });

      expect(callback).toHaveBeenCalledWith({ conversation_id: 'conversation-1', id: 'call-1' });
    });

    it('normalizes turn.completed snake_case backend fields', async () => {
      const conversation = await importConversationBridge();
      const callback = vi.fn();
      conversation.turnCompleted.on(callback);

      ContractWebSocket.instances[0].dispatchPayload('turn.completed', {
        session_id: 'conversation-1',
        turn_id: 'turn-1',
        status: 'finished',
        runtime: {
          can_send_message: true,
          has_task: false,
          is_processing: false,
          pending_confirmations: 0,
          turn_id: 'turn-1',
        },
        model: { use_model: 'gpt-5' },
        last_message: { content: 'Done', created_at: 123 },
      });

      expect(callback).toHaveBeenCalledWith(
        expect.objectContaining({
          session_id: 'conversation-1',
          turn_id: 'turn-1',
          runtime: expect.objectContaining({ pending_confirmations: 0, turn_id: 'turn-1' }),
          model: expect.objectContaining({ use_model: 'gpt-5' }),
          last_message: expect.objectContaining({ created_at: 123 }),
        })
      );
    });

    it('normalizes turn.completed camelCase backend fields', async () => {
      const conversation = await importConversationBridge();
      const callback = vi.fn();
      conversation.turnCompleted.on(callback);

      ContractWebSocket.instances[0].dispatchPayload('turn.completed', {
        sessionId: 'conversation-2',
        turnId: 'turn-2',
        status: 'finished',
        canSendMessage: true,
        runtime: {
          canSendMessage: false,
          hasTask: true,
          taskStatus: 'running',
          isProcessing: true,
          pendingConfirmations: 2,
          turnId: 'turn-runtime',
        },
        model: { useModel: 'claude-sonnet' },
        lastMessage: { content: 'Done', createdAt: 456 },
      });

      expect(callback).toHaveBeenCalledWith(
        expect.objectContaining({
          session_id: 'conversation-2',
          turn_id: 'turn-2',
          can_send_message: true,
          runtime: expect.objectContaining({
            can_send_message: false,
            has_task: true,
            pending_confirmations: 2,
            turn_id: 'turn-runtime',
          }),
          model: expect.objectContaining({ use_model: 'claude-sonnet' }),
          last_message: expect.objectContaining({ created_at: 456 }),
        })
      );
    });
  });
});
