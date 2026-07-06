/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Assistant } from '@/common/types/agent/assistantTypes';
import type { TTeam } from '@/common/types/team/teamTypes';

const addAgentMock = vi.fn();
const sendMessageToAgentMock = vi.fn();
const messageWarningMock = vi.fn();
const messageSuccessMock = vi.fn();
const messageErrorMock = vi.fn();

const tMock = (_key: string, options?: Record<string, unknown>) => {
  let value = typeof options?.defaultValue === 'string' ? options.defaultValue : _key;
  for (const [key, replacement] of Object.entries(options ?? {})) {
    value = value.replaceAll(`{{${key}}}`, String(replacement));
  }
  return value;
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: tMock,
    i18n: { language: 'en-US' },
  }),
}));

vi.mock('@renderer/pages/conversation/hooks/useConversationAssistants', () => ({
  useConversationAssistants: () => ({
    presetAssistants: assistants(),
    isLoading: false,
  }),
}));

vi.mock('@/common', () => ({
  ipcBridge: {
    team: {
      addAgent: { invoke: (...args: unknown[]) => addAgentMock(...args) },
      sendMessageToAgent: { invoke: (...args: unknown[]) => sendMessageToAgentMock(...args) },
    },
  },
}));

vi.mock('@/renderer/components/base/AionModal', () => ({
  default: ({ visible, title, footer, children }: Record<string, unknown>) =>
    visible ? (
      <section aria-label={String(title)}>
        <h1>{title as React.ReactNode}</h1>
        <div>{children as React.ReactNode}</div>
        <footer>{footer as React.ReactNode}</footer>
      </section>
    ) : null,
}));

vi.mock('@arco-design/web-react', () => {
  // eslint-disable-next-line unicorn/consistent-function-scoping -- Vitest hoists mock factories before top-level test helpers.
  const Button = ({
    children,
    disabled,
    icon: _icon,
    loading,
    onClick,
    type: _type,
    ...props
  }: {
    children?: React.ReactNode;
    disabled?: boolean;
    icon?: React.ReactNode;
    loading?: boolean;
    onClick?: () => void;
    type?: string;
  }) => (
    <button {...props} type='button' disabled={disabled || loading} onClick={onClick}>
      {children}
    </button>
  );

  return {
    Button,
    Message: {
      success: (...args: unknown[]) => messageSuccessMock(...args),
      warning: (...args: unknown[]) => messageWarningMock(...args),
      error: (...args: unknown[]) => messageErrorMock(...args),
    },
  };
});

import TeamOnboardingModal from '@/renderer/pages/team/components/TeamOnboardingModal';

describe('TeamOnboardingModal', () => {
  beforeEach(() => {
    addAgentMock.mockReset();
    sendMessageToAgentMock.mockReset();
    messageWarningMock.mockReset();
    messageSuccessMock.mockReset();
    messageErrorMock.mockReset();
  });

  it('shows deterministic demo roles instead of a prompt-only flow', () => {
    render(
      <TeamOnboardingModal
        visible
        team={team()}
        onClose={vi.fn()}
        onTeamRunAck={vi.fn()}
        onTeamChanged={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByRole('heading', { name: 'Team setup' })).toBeInTheDocument();
    expect(screen.getByText('Demo team mode')).toBeInTheDocument();
    expect(screen.getByTestId('team-onboarding-role-frontend')).toHaveTextContent('Frontend');
    expect(screen.getByTestId('team-onboarding-role-backend')).toHaveTextContent('Backend');
    expect(screen.getByRole('button', { name: 'Create demo teammates' })).toBeInTheDocument();
    expect(screen.queryByTestId('team-onboarding-tour-prompt')).not.toBeInTheDocument();
  });

  it('creates missing demo teammates and briefs each role', async () => {
    const onClose = vi.fn();
    const onTeamChanged = vi.fn().mockResolvedValue(undefined);
    const onTeamRunAck = vi.fn();

    addAgentMock.mockImplementation(async ({ assistant: assistantInput }) => ({
      slot_id: `slot-${assistantInput.assistant_name.toLowerCase()}`,
      conversation_id: `conv-${assistantInput.assistant_name.toLowerCase()}`,
      role: 'teammate',
      assistant_backend: 'opencode',
      assistant_name: assistantInput.assistant_name,
      status: 'idle',
      assistant_id: assistantInput.assistant_id,
      model: assistantInput.model,
    }));
    sendMessageToAgentMock.mockResolvedValue({
      team_run_id: 'run-1',
      team_id: 'team-1',
      target_slot_id: 'slot-frontend',
      target_role: 'teammate',
      accepted_slot_id: 'slot-frontend',
      accepted_role: 'teammate',
      status: 'accepted',
    });

    render(
      <TeamOnboardingModal
        visible
        team={team()}
        onClose={onClose}
        onTeamRunAck={onTeamRunAck}
        onTeamChanged={onTeamChanged}
      />
    );

    fireEvent.click(screen.getByTestId('team-onboarding-run-tour'));

    await waitFor(() => expect(addAgentMock).toHaveBeenCalledTimes(4));
    expect(addAgentMock).toHaveBeenCalledWith({
      team_id: 'team-1',
      assistant: {
        role: 'teammate',
        assistant_name: 'Frontend',
        assistant_id: 'opencode',
        model: 'opencode/big-pickle',
      },
    });
    await waitFor(() => expect(sendMessageToAgentMock).toHaveBeenCalledTimes(4));
    expect(sendMessageToAgentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        team_id: 'team-1',
        slot_id: 'slot-frontend',
        input: expect.stringContaining('You are the Frontend teammate.'),
      })
    );
    expect(onTeamRunAck).toHaveBeenCalledTimes(4);
    expect(onTeamChanged).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(messageSuccessMock).toHaveBeenCalledWith('Demo teammates created and briefed.');
  });

  it('does not duplicate demo roles that already exist', async () => {
    const onTeamChanged = vi.fn().mockResolvedValue(undefined);

    render(
      <TeamOnboardingModal
        visible
        team={{
          ...team(),
          assistants: [
            ...team().assistants,
            {
              slot_id: 'slot-frontend',
              conversation_id: 'conv-frontend',
              role: 'teammate',
              assistant_backend: 'opencode',
              assistant_name: 'Frontend',
              status: 'idle',
              assistant_id: 'opencode',
              model: 'opencode/big-pickle',
            },
          ],
        }}
        onClose={vi.fn()}
        onTeamRunAck={vi.fn()}
        onTeamChanged={onTeamChanged}
      />
    );

    fireEvent.click(screen.getByTestId('team-onboarding-run-tour'));

    await waitFor(() => expect(addAgentMock).toHaveBeenCalledTimes(3));
    expect(addAgentMock).not.toHaveBeenCalledWith(
      expect.objectContaining({
        assistant: expect.objectContaining({ assistant_name: 'Frontend' }),
      })
    );
  });
});

function team(): TTeam {
  return {
    id: 'team-1',
    user_id: 'system_default_user',
    name: 'Local UX OpenCode Team',
    workspace: '',
    workspace_mode: 'shared',
    leader_assistant_id: 'leader-slot',
    assistants: [
      {
        slot_id: 'leader-slot',
        conversation_id: 'leader-conv',
        role: 'leader',
        assistant_backend: 'opencode',
        assistant_name: 'OpenCode',
        status: 'idle',
        assistant_id: 'opencode',
        model: 'opencode/big-pickle',
      },
    ],
    created_at: 1,
    updated_at: 1,
  };
}

function assistants(): Assistant[] {
  return [
    assistant({
      id: 'opencode',
      name: 'OpenCode',
      source: 'generated',
      preset_agent_type: 'opencode',
      agent: { type: 'acp', source: 'builtin', acp_backend: 'opencode' },
    }),
  ];
}

function assistant(
  overrides: Partial<Assistant> & Pick<Assistant, 'id' | 'name' | 'source' | 'preset_agent_type'>
): Assistant {
  return {
    id: overrides.id,
    source: overrides.source,
    name: overrides.name,
    name_i18n: {},
    description_i18n: {},
    enabled: true,
    sort_order: 0,
    preset_agent_type: overrides.preset_agent_type,
    enabled_skills: [],
    custom_skill_names: [],
    disabled_builtin_skills: [],
    context_i18n: {},
    prompts: [],
    prompts_i18n: {},
    models: [],
    avatar: undefined,
    agent_status: 'online',
    team_selectable: true,
    team_block_reason: undefined,
    deletable: false,
    ...overrides,
  };
}
