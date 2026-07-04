/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

export { team } from './teamBridge';
export type { IAddTeamAssistantParams, ICreateTeamParams, TeamAssistantInput } from './teamMapper';
export {
  fromBackendAssistant,
  fromBackendTeam,
  fromBackendTeamList,
  fromBackendTeamOptional,
  normalizeTeamStatus,
  toBackendAssistant,
} from './teamMapper';
