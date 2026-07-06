/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

export {
  buildCreateConversationBody,
  fromApiConversation,
  fromApiPaginatedConversations,
  fromApiModel,
  toApiModel,
  toApiModelOptional,
} from './apiModelMapper';
export type { ApiProviderWithModel, CreateConversationBodyInput } from './apiModelMapper';
export {
  buildCloneConversationBody,
  buildConfirmationConfirmBody,
  buildConfirmMessageBody,
  buildSendMessageBody,
  buildUpdateConversationBody,
  normalizeTurnCompletedEvent,
} from './conversationMapper';
export type {
  CloneConversationBodyInput,
  ConfirmationConfirmBodyInput,
  ConfirmMessageBodyInput,
  ConversationTurnCompletedEvent,
  SendMessageBodyInput,
  UpdateConversationBodyInput,
} from './conversationMapper';
export { conversation } from './conversationBridge';
export type {
  ConversationSideQuestionResult,
  IConfirmMessageParams,
  IConversationArtifact,
  IConversationArtifactBase,
  IConversationArtifactKind,
  IConversationArtifactStatus,
  IConversationListChangedEvent,
  IConversationTurnCompletedEvent,
  ICreateConversationParams,
  ICronTriggerArtifact,
  IResetConversationParams,
  IResponseMessage,
  ISendMessageParams,
  ISendMessageResult,
  ISkillSuggestArtifact,
} from './types';
