/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Avatar, Button, Switch, Tag, Tooltip, Typography } from '@arco-design/web-react';
import { Delete, EditTwo, Robot } from '@icon-park/react';
import { useTranslation } from 'react-i18next';
import type { Assistant } from '@/common/types/agent/assistantTypes';
import { resolveAgentAvatar, useAgentLogos } from '@/renderer/utils/model/agentLogo';
import {
  type ManagedAgent,
  formatManagedAgentDiagnosticMessage,
  getAgentDisplayStatusColor,
  getAgentDisplayStatusLabelKey,
  resolveAgentDisplayStatus,
} from '@/renderer/utils/model/agentTypes';
import { BoundAssistantStack } from './BoundAssistants';

type AgentCardProps =
  | {
      type: 'official';
      agent: ManagedAgent;
      boundAssistants: Assistant[];
      onTestConnection: () => void;
      onConfigure: () => void;
      isTesting?: boolean;
    }
  | {
      type: 'custom';
      agent: ManagedAgent;
      boundAssistants: Assistant[];
      onTestConnection: () => void;
      onConfigure: () => void;
      isTesting?: boolean;
      onEdit: () => void;
      onDelete: () => void;
      onToggle: (enabled: boolean) => void;
    };

/**
 * Single agent row. Clicking anywhere on the row opens the configuration /
 * editor page; inner controls call `stopPropagation` so they don't trigger
 * the row navigation. Official and custom agents share the same row layout;
 * custom agents add an enable switch and a delete action.
 */
const AgentCard: React.FC<AgentCardProps> = (props) => {
  const { t } = useTranslation();
  const logos = useAgentLogos();
  const { agent, boundAssistants, onTestConnection, onConfigure, isTesting } = props;

  const isCustom = props.type === 'custom';
  const isDisabled = isCustom && agent.enabled === false;
  const diagnostics = formatManagedAgentDiagnosticMessage(t, agent);
  const displayStatus = resolveAgentDisplayStatus(agent.status, agent.last_check_error_code);

  const avatar = resolveAgentAvatar(logos, {
    icon: agent.avatar || agent.icon,
    backend: agent.backend || agent.agent_type,
    custom_agent_id: agent.custom_agent_id,
    isExtension: agent.isExtension,
  });

  const stop = (event: React.MouseEvent) => event.stopPropagation();

  return (
    <div
      data-testid={`agent-row-${agent.id}`}
      className='group flex cursor-pointer items-center justify-between gap-12px rounded-12px border border-solid border-transparent bg-base px-14px py-10px transition-all duration-180 hover:border-border-1 hover:bg-fill-1'
      onClick={onConfigure}
    >
      <div className={`flex min-w-0 flex-1 items-center gap-12px ${isDisabled ? 'opacity-50' : ''}`}>
        <Avatar
          size={32}
          shape='square'
          style={{ flexShrink: 0, backgroundColor: avatar.kind === 'image' ? 'transparent' : 'var(--color-fill-2)' }}
        >
          {avatar.kind === 'image' ? (
            <img src={avatar.value} alt={agent.name} className='h-full w-full object-contain' />
          ) : avatar.kind === 'emoji' ? (
            <span className='text-18px leading-none'>{avatar.value}</span>
          ) : (
            <Robot theme='outline' size='18' />
          )}
        </Avatar>
        <div className='min-w-0 flex-1'>
          <div className='flex min-w-0 items-center gap-8px'>
            <Typography.Text className='truncate text-14px font-medium text-t-primary'>{agent.name}</Typography.Text>
            <Tag
              data-testid={`agent-row-status-${agent.id}`}
              size='small'
              color={getAgentDisplayStatusColor(displayStatus)}
              className='flex-shrink-0'
            >
              {t(getAgentDisplayStatusLabelKey(displayStatus))}
            </Tag>
            {diagnostics && (
              <Tooltip content={diagnostics}>
                <Typography.Text className='flex-shrink-0 text-11px text-t-secondary'>ⓘ</Typography.Text>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      <div className='ml-12px flex flex-shrink-0 items-center gap-8px' onClick={stop}>
        <BoundAssistantStack assistants={boundAssistants} />
        <Button
          data-testid={`agent-row-test-${agent.id}`}
          size='small'
          type='outline'
          loading={isTesting}
          onClick={onTestConnection}
          className='!h-30px !rounded-8px !border-border-2 !bg-base !px-10px !text-12px !font-500 !text-t-primary hover:!border-border-1 hover:!bg-fill-1'
        >
          {t('settings.agentManagement.testConnection')}
        </Button>
        {/* Both agent kinds get an explicit Edit button that opens the same
            configuration page the whole row links to (status, path/env
            overrides, bound assistants). */}
        <Button
          data-testid={`agent-row-edit-${agent.id}`}
          size='small'
          type='outline'
          onClick={onConfigure}
          className='!h-30px !rounded-8px !border-border-2 !bg-base !px-10px !text-12px !font-500 !text-t-primary hover:!border-border-1 hover:!bg-fill-1'
        >
          {t('common.edit', { defaultValue: 'Edit' })}
        </Button>
        {props.type === 'custom' ? (
          <>
            {/* Custom agents add the definition editor (command/args/env) plus
                enable/delete — controls that have no meaning for built-ins. */}
            <Switch size='small' checked={agent.enabled !== false} onChange={props.onToggle} />
            <Button
              size='small'
              type='outline'
              icon={<EditTwo theme='outline' size='14' />}
              onClick={props.onEdit}
              className='!h-30px !rounded-8px !border-border-2 !bg-base !text-t-primary hover:!border-border-1 hover:!bg-fill-1'
            />
            <Button
              size='small'
              type='outline'
              status='danger'
              icon={<Delete theme='outline' size='14' />}
              onClick={props.onDelete}
              className='!h-30px !rounded-8px !border-danger-2 !bg-base'
            />
          </>
        ) : null}
      </div>
    </div>
  );
};

export default AgentCard;
