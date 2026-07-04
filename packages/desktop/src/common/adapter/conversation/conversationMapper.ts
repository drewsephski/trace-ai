/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import type { TChatConversation, TProviderWithModel } from '../../config/storage';
import { toApiModelOptional } from './apiModelMapper';

export type CloneConversationBodyInput = {
  conversation: TChatConversation;
};

export type UpdateConversationBodyInput = {
  updates: Partial<TChatConversation>;
  merge_extra?: boolean;
};

export type SendMessageBodyInput = {
  input: string;
  files?: string[];
  loading_id?: string;
  inject_skills?: string[];
};

export type ConfirmMessageBodyInput = {
  confirm_key: string;
  msg_id: string;
};

export type ConfirmationConfirmBodyInput = {
  msg_id: string;
  data: unknown;
  always_allow?: boolean;
};

export type ConversationTurnCompletedEvent = {
  session_id: string;
  turn_id: string;
  status: 'pending' | 'running' | 'finished';
  state:
    | 'ai_generating'
    | 'ai_waiting_input'
    | 'ai_waiting_confirmation'
    | 'initializing'
    | 'stopped'
    | 'error'
    | 'unknown';
  detail: string;
  can_send_message: boolean;
  runtime: {
    state: 'idle' | 'starting' | 'running' | 'cancelling' | 'waiting_confirmation';
    can_send_message: boolean;
    has_task: boolean;
    task_status?: 'pending' | 'running' | 'finished';
    is_processing: boolean;
    pending_confirmations: number;
    turn_id: string | null;
  };
  workspace: string;
  model: {
    platform: string;
    name: string;
    use_model: string;
  };
  last_message: {
    id?: string;
    type?: string;
    content: unknown;
    status?: string | null;
    created_at: number;
  };
};

export function buildCloneConversationBody(p: CloneConversationBodyInput): { conversation: Record<string, unknown> } {
  const isAionrs = p.conversation.type === 'aionrs';
  const { model: rawModel, ...rest } = p.conversation as TChatConversation & {
    model?: TProviderWithModel;
  };
  const clonedConversation: Record<string, unknown> = { ...rest };

  if (isAionrs) {
    const model = toApiModelOptional(rawModel);
    if (model) clonedConversation.model = model;
  }

  return {
    conversation: clonedConversation,
  };
}

export function buildUpdateConversationBody(p: UpdateConversationBodyInput): Record<string, unknown> {
  const updates = p.updates as Record<string, unknown>;
  const { model: rawModel, ...rest } = updates;
  const model = toApiModelOptional(rawModel as TProviderWithModel | undefined);
  return {
    ...rest,
    ...(model ? { model } : {}),
    merge_extra: p.merge_extra,
  };
}

export function buildSendMessageBody(p: SendMessageBodyInput): Record<string, unknown> {
  return {
    content: p.input,
    files: p.files,
    loading_id: p.loading_id,
    inject_skills: p.inject_skills,
  };
}

export function buildConfirmMessageBody(p: ConfirmMessageBodyInput): Record<string, unknown> {
  return {
    msg_id: p.msg_id,
    data: p.confirm_key,
  };
}

export function buildConfirmationConfirmBody(p: ConfirmationConfirmBodyInput): Record<string, unknown> {
  return {
    msg_id: p.msg_id,
    data: p.data,
    always_allow: p.always_allow ?? false,
  };
}

export function normalizeTurnCompletedEvent(raw: unknown): ConversationTurnCompletedEvent {
  const r = (raw ?? {}) as Record<string, unknown>;
  const rawLast = (r.last_message ?? r.lastMessage) as Record<string, unknown> | undefined;
  const last_message: ConversationTurnCompletedEvent['last_message'] = rawLast
    ? {
        id: rawLast.id as string | undefined,
        type: rawLast.type as string | undefined,
        content: rawLast.content ?? null,
        status: rawLast.status as string | null | undefined,
        created_at: (rawLast.created_at ?? rawLast.createdAt ?? Date.now()) as number,
      }
    : {
        content: null,
        created_at: Date.now(),
      };
  const rawRuntime = (r.runtime ?? {}) as Record<string, unknown>;
  const runtime: ConversationTurnCompletedEvent['runtime'] = {
    state: (rawRuntime.state ?? 'idle') as ConversationTurnCompletedEvent['runtime']['state'],
    can_send_message: (rawRuntime.can_send_message ?? rawRuntime.canSendMessage ?? true) as boolean,
    has_task: (rawRuntime.has_task ?? rawRuntime.hasTask ?? false) as boolean,
    task_status: (rawRuntime.task_status ??
      rawRuntime.taskStatus) as ConversationTurnCompletedEvent['runtime']['task_status'],
    is_processing: (rawRuntime.is_processing ?? rawRuntime.isProcessing ?? false) as boolean,
    pending_confirmations: (rawRuntime.pending_confirmations ?? rawRuntime.pendingConfirmations ?? 0) as number,
    turn_id: (rawRuntime.turn_id ?? rawRuntime.turnId ?? null) as string | null,
  };
  const rawModel = (r.model ?? {}) as Record<string, unknown>;
  const model: ConversationTurnCompletedEvent['model'] = {
    platform: (rawModel.platform ?? '') as string,
    name: (rawModel.name ?? '') as string,
    use_model: (rawModel.use_model ?? rawModel.useModel ?? '') as string,
  };
  return {
    session_id: (r.session_id ?? r.sessionId ?? r.conversation_id ?? '') as string,
    turn_id: (r.turn_id ?? r.turnId ?? runtime.turn_id ?? '') as string,
    status: (r.status ?? 'finished') as ConversationTurnCompletedEvent['status'],
    state: (r.state ??
      (r.status === 'finished' ? 'ai_waiting_input' : 'unknown')) as ConversationTurnCompletedEvent['state'],
    detail: (r.detail ?? '') as string,
    can_send_message: (r.can_send_message ?? r.canSendMessage ?? r.status === 'finished') as boolean,
    runtime,
    workspace: (r.workspace ?? '') as string,
    model,
    last_message,
  };
}
