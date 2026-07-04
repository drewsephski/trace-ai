/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  buildCloneConversationBody,
  buildConfirmationConfirmBody,
  buildConfirmMessageBody,
  buildSendMessageBody,
  buildUpdateConversationBody,
  normalizeTurnCompletedEvent,
} from '@/common/adapter/conversation';
import type { TChatConversation, TProviderWithModel } from '@/common/config/storage';

const model = {
  id: 'provider-1',
  platform: 'openai',
  name: 'OpenAI',
  base_url: 'https://example.test',
  api_key: 'redacted',
  use_model: 'gpt-5',
} satisfies TProviderWithModel;

describe('conversationMapper', () => {
  describe('buildCloneConversationBody', () => {
    it('converts aionrs clone models to the backend shape', () => {
      const body = buildCloneConversationBody({
        conversation: {
          id: 'conversation-1',
          type: 'aionrs',
          name: 'Source',
          model,
          extra: { workspace: '/tmp/ws' },
        } as TChatConversation,
      });

      expect(body.conversation).toMatchObject({
        id: 'conversation-1',
        type: 'aionrs',
        model: { provider_id: 'provider-1', model: 'gpt-5' },
      });
    });

    it('strips non-aionrs clone models instead of forwarding frontend-only fields', () => {
      const body = buildCloneConversationBody({
        conversation: {
          id: 'conversation-2',
          type: 'acp',
          name: 'Source',
          model,
          extra: { workspace: '/tmp/ws' },
        } as TChatConversation,
      });

      expect(body.conversation).not.toHaveProperty('model');
    });
  });

  describe('buildUpdateConversationBody', () => {
    it('converts model updates and preserves merge_extra', () => {
      const body = buildUpdateConversationBody({
        updates: {
          name: 'Renamed',
          model,
        },
        merge_extra: true,
      });

      expect(body).toEqual({
        name: 'Renamed',
        model: { provider_id: 'provider-1', model: 'gpt-5' },
        merge_extra: true,
      });
    });

    it('omits incomplete model updates', () => {
      const body = buildUpdateConversationBody({
        updates: {
          model: { ...model, id: '' },
        },
      });

      expect(body).not.toHaveProperty('model');
    });
  });

  it('maps send-message input to the backend message body', () => {
    expect(
      buildSendMessageBody({
        input: 'Hello',
        files: ['/tmp/a.txt'],
        loading_id: 'loading-1',
        inject_skills: ['skill-1'],
      })
    ).toEqual({
      content: 'Hello',
      files: ['/tmp/a.txt'],
      loading_id: 'loading-1',
      inject_skills: ['skill-1'],
    });
  });

  it('maps both confirmation body variants without sharing caller-only fields', () => {
    expect(buildConfirmMessageBody({ msg_id: 'msg-1', confirm_key: 'yes' })).toEqual({
      msg_id: 'msg-1',
      data: 'yes',
    });
    expect(buildConfirmationConfirmBody({ msg_id: 'msg-2', data: { ok: true } })).toEqual({
      msg_id: 'msg-2',
      data: { ok: true },
      always_allow: false,
    });
  });

  describe('normalizeTurnCompletedEvent', () => {
    it('normalizes snake_case backend fields', () => {
      expect(
        normalizeTurnCompletedEvent({
          session_id: 'conversation-1',
          turn_id: 'turn-1',
          status: 'finished',
          state: 'ai_waiting_input',
          detail: 'done',
          can_send_message: true,
          runtime: {
            state: 'idle',
            can_send_message: true,
            has_task: false,
            task_status: 'finished',
            is_processing: false,
            pending_confirmations: 0,
            turn_id: 'turn-1',
          },
          workspace: '/tmp/ws',
          model: { platform: 'openai', name: 'GPT', use_model: 'gpt-5' },
          last_message: { id: 'msg-1', content: 'Done', status: 'finish', created_at: 123 },
        })
      ).toMatchObject({
        session_id: 'conversation-1',
        turn_id: 'turn-1',
        runtime: { pending_confirmations: 0, turn_id: 'turn-1' },
        model: { use_model: 'gpt-5' },
        last_message: { id: 'msg-1', created_at: 123 },
      });
    });

    it('normalizes camelCase backend fields and defaults missing optional sections', () => {
      const event = normalizeTurnCompletedEvent({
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

      expect(event).toMatchObject({
        session_id: 'conversation-2',
        turn_id: 'turn-2',
        state: 'ai_waiting_input',
        can_send_message: true,
        runtime: {
          can_send_message: false,
          has_task: true,
          task_status: 'running',
          is_processing: true,
          pending_confirmations: 2,
          turn_id: 'turn-runtime',
        },
        model: { use_model: 'claude-sonnet' },
        last_message: { content: 'Done', created_at: 456 },
      });
    });
  });
});
