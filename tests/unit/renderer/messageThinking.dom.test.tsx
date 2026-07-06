/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IMessageText, IMessageThinking } from '@/common/chat/chatLib';
import MessageThinking from '@/renderer/pages/conversation/Messages/components/MessageThinking';
import MessageText from '@/renderer/pages/conversation/Messages/components/MessageText';

const copyTextMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? _key,
  }),
}));

vi.mock('@/renderer/utils/ui/clipboard', () => ({
  copyText: copyTextMock,
}));

vi.mock('@/renderer/hooks/context/ConversationContext', () => ({
  useConversationContextSafe: () => ({ workspace: '/tmp/workspace' }),
}));

vi.mock('@/renderer/hooks/context/LayoutContext', () => ({
  useLayoutContext: () => ({ isMobile: false }),
}));

vi.mock('@/renderer/pages/conversation/Preview/hooks/useLocalFilePreview', () => ({
  useLocalFilePreview: () => vi.fn(),
}));

vi.mock('@/renderer/utils/model/agentLogo', () => ({
  resolveAgentLogo: () => null,
  useAgentLogos: () => ({}),
}));

vi.mock('@renderer/components/Markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@renderer/components/media/FilePreview', () => ({
  __esModule: true,
  default: ({ path }: { path: string }) => <div data-testid='file-preview'>{path}</div>,
}));

vi.mock('@renderer/components/media/HorizontalFileList', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

function createThinkingMessage(createdAt: number): IMessageThinking {
  return {
    id: 'thinking-1',
    type: 'thinking',
    msg_id: 'msg-1',
    conversation_id: 'conversation-1',
    position: 'left',
    created_at: createdAt,
    content: {
      content: 'analyzing',
      status: 'thinking',
    },
  };
}

function createTextMessage(content: string): IMessageText {
  return {
    id: 'text-1',
    type: 'text',
    msg_id: 'msg-text-1',
    conversation_id: 'conversation-1',
    position: 'left',
    created_at: Date.now(),
    content: {
      content,
    },
  };
}

describe('MessageThinking', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    copyTextMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('preserves elapsed time when the component remounts for an active thinking message', () => {
    vi.setSystemTime(new Date('2026-05-26T09:00:10.000Z'));
    const createdAt = Date.now() - 5_000;

    const { unmount } = render(<MessageThinking message={createThinkingMessage(createdAt)} />);

    expect(screen.getByText('Thinking... · 5s')).toBeInTheDocument();

    unmount();

    vi.setSystemTime(new Date('2026-05-26T09:00:12.000Z'));
    render(<MessageThinking message={createThinkingMessage(createdAt)} />);

    expect(screen.getByText('Thinking... · 7s')).toBeInTheDocument();
  });

  it('keeps thinking content mounted while marking it hidden during collapse', () => {
    vi.setSystemTime(new Date('2026-05-26T09:00:10.000Z'));
    const createdAt = Date.now() - 5_000;

    render(<MessageThinking message={createThinkingMessage(createdAt)} />);

    const bodyShell = screen.getByText('analyzing').closest('[aria-hidden]');
    expect(bodyShell).toHaveAttribute('aria-hidden', 'false');

    fireEvent.click(screen.getByText('Thinking... · 5s'));

    expect(screen.getByText('analyzing')).toBeInTheDocument();
    expect(bodyShell).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows a copied checkmark on AI message copy, then resets', async () => {
    render(<MessageText message={createTextMessage('Answer text')} />);

    const copyButton = screen.getByTestId('message-copy-button');

    await act(async () => {
      fireEvent.click(copyButton);
      await Promise.resolve();
    });

    expect(copyTextMock).toHaveBeenCalledWith('Answer text');
    expect(copyButton).toHaveAttribute('data-copied', 'true');
    expect(screen.getByTestId('message-copy-check')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1600);
    });

    expect(copyButton).toHaveAttribute('data-copied', 'false');
  });
});
