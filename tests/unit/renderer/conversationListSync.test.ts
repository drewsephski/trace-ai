/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import type { TChatConversation } from '@/common/config/storage';
import {
  isVisibleConversation,
  mergeConversations,
} from '@/renderer/pages/conversation/GroupedHistory/hooks/useConversationListSync';
import { describe, expect, it } from 'vitest';

const conversation = (id: string, extra?: TChatConversation['extra']): TChatConversation =>
  ({
    id,
    name: id,
    created_at: Date.now(),
    updated_at: Date.now(),
    extra,
  }) as TChatConversation;

describe('conversation list pagination helpers', () => {
  it('filters hidden health-check and team conversations from history', () => {
    expect(isVisibleConversation(conversation('normal'))).toBe(true);
    expect(isVisibleConversation(conversation('health', { is_health_check: true }))).toBe(false);
    expect(isVisibleConversation(conversation('team-snake', { team_id: 'team-1' }))).toBe(false);
    expect(isVisibleConversation(conversation('team-camel', { teamId: 'team-1' }))).toBe(false);
  });

  it('appends cursor pages without duplicating existing conversations', () => {
    const first = conversation('first');
    const second = conversation('second');
    const third = conversation('third');

    expect(mergeConversations([first, second], [second, third], 'append')).toEqual([first, second, third]);
  });

  it('replaces the list when refreshing the first page', () => {
    const first = conversation('first');
    const second = conversation('second');

    expect(mergeConversations([first], [second], 'replace')).toEqual([second]);
  });
});
