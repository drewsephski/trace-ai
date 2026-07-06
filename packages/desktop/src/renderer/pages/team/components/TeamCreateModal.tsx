import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Form, Input, Message, Tooltip } from '@arco-design/web-react';
import type { RefInputType } from '@arco-design/web-react/es/Input/interface';
import { Close, Search } from '@icon-park/react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ipcBridge } from '@/common';
import { resolveLocaleKey } from '@/common/utils';
import type { TTeam } from '@/common/types/team/teamTypes';
import type { TeamAssistantInput } from '@/common/adapter/team';
import { useAuth } from '@renderer/hooks/context/AuthContext';
import { useConversationAssistants } from '@renderer/pages/conversation/hooks/useConversationAssistants';
import AionModal from '@renderer/components/base/AionModal';
import { WorkspaceFolderSelect } from '@renderer/components/workspace';
import { getConversationCreateErrorMessage } from '@renderer/pages/conversation/utils/conversationCreateError';
import {
  assistantKey,
  assistantFromId,
  filterTeamSupportedAssistants,
  AssistantOptionLabel,
  assistantToOption,
  isAcpTeamAssistant,
  isCodexCliTeamAssistant,
  sortTeamCreateAssistants,
} from './assistantSelectUtils';
import type { TeamAssistantOption } from './assistantSelectUtils';
import { resolveDefaultTeamAgentModel } from './teamCreateModelResolver';
import {
  chooseTeamOnboardingAssistantId,
  getTeamOnboardingBrowserStorage,
  readTeamOnboardingDefaultAssistantId,
} from '../utils/teamOnboardingPreference';

// [E2E SYNC] 修改此组件的 DOM 结构（class、标题、关闭按钮等）时，
// 必须同步更新 tests/e2e/cases/teams/team-create.e2e.ts 和 team-whitelist.e2e.ts 中的 selector，
// 并立即向上汇报改动情况。
const FormItem = Form.Item;

type Props = {
  visible: boolean;
  onClose: () => void;
  onCreated: (team: TTeam) => void;
};

const AssistantRadioRow: React.FC<{
  assistant: TeamAssistantOption;
  isSelected: boolean;
  onClick: () => void;
  onOpenAgentSettings: () => void;
}> = ({ assistant, isSelected, onClick, onOpenAgentSettings }) => {
  const { t } = useTranslation();
  const disabled = assistant.team_capable === false;
  const isAcpAdapter = isAcpTeamAssistant(assistant);
  const isCodexCli = isCodexCliTeamAssistant(assistant);
  // `team_block_reason` is a backend-authored English string; surface a
  // localized message instead of rendering it raw in a non-English UI.
  const blockReason = disabled
    ? isCodexCli
      ? t('team.create.codexCliUnavailable', {
          defaultValue:
            'Codex CLI is installed, but its ACP session did not initialize. Use a working Codex ACP adapter or repair it in Agents.',
        })
      : isAcpAdapter
        ? t('team.create.acpAdapterUnavailable', {
            defaultValue: 'This ACP adapter is installed but is not team-ready. Open Agents to repair it.',
          })
        : t('team.create.assistantUnavailable', {
            defaultValue: 'Connect or repair this assistant before using it in a team.',
          })
    : null;
  const row = (
    <div
      className={`flex items-center gap-12px rounded-8px px-12px py-9px transition-colors ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      } ${isSelected ? 'bg-aou-1' : disabled ? '' : 'hover:bg-fill-2'}`}
      style={isSelected ? { boxShadow: 'inset 0 0 0 1px var(--aou-6)' } : undefined}
      onClick={() => {
        if (!disabled) onClick();
      }}
      data-testid={`team-create-agent-option-${assistantKey(assistant)}`}
    >
      <div
        className='h-16px w-16px flex-shrink-0 rounded-full transition-all'
        style={{
          boxSizing: 'border-box',
          border: isSelected ? '5px solid var(--aou-6)' : '1.5px solid var(--color-border-3)',
        }}
      />
      <div className='min-w-0 flex-1 overflow-hidden'>
        <AssistantOptionLabel assistant={assistant} />
        {isAcpAdapter ? (
          <div className='mt-4px flex min-w-0 flex-wrap items-center gap-6px text-11px leading-16px'>
            <span className='rounded-4px bg-fill-3 px-6px py-1px text-t-secondary'>
              {t('team.create.acpAdapterBadge', { defaultValue: 'ACP adapter' })}
            </span>
            {disabled ? (
              <span className='rounded-4px bg-danger-1 px-6px py-1px text-danger-6'>
                {t('team.create.needsRepairBadge', { defaultValue: 'Needs repair' })}
              </span>
            ) : null}
          </div>
        ) : null}
        {blockReason ? (
          <div className='mt-4px flex items-center gap-8px text-11px text-t-tertiary'>
            <span className='min-w-0 flex-1 truncate'>{blockReason}</span>
            <Button
              size='mini'
              type='text'
              className='shrink-0 !px-4px !text-11px'
              onClick={(event) => {
                event.stopPropagation();
                onOpenAgentSettings();
              }}
            >
              {t('team.create.openAgentSettings', { defaultValue: 'Open Agents' })}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (blockReason) {
    return <Tooltip content={blockReason}>{row}</Tooltip>;
  }

  return row;
};

const TeamCreateModal: React.FC<Props> = ({ visible, onClose, onCreated }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const localeKey = resolveLocaleKey(i18n?.language ?? 'en-US');
  const { user } = useAuth();
  const { presetAssistants } = useConversationAssistants();
  const [name, setName] = useState('');
  const [leaderAssistantId, setLeaderAssistantId] = useState<string | undefined>(undefined);
  const [workspace, setWorkspace] = useState('');
  const [loading, setLoading] = useState(false);
  const [createProgress, setCreateProgress] = useState<'idle' | 'workspace' | 'leader' | 'tools'>('idle');
  const [search, setSearch] = useState('');
  const nameInputRef = useRef<RefInputType | null>(null);

  const allAssistants = useMemo(
    () =>
      sortTeamCreateAssistants(
        filterTeamSupportedAssistants(presetAssistants.map((assistant) => assistantToOption(assistant, localeKey)))
      ),
    [presetAssistants, localeKey]
  );

  useEffect(() => {
    if (!visible || leaderAssistantId || allAssistants.length === 0) return;
    const preferredAssistantId = readTeamOnboardingDefaultAssistantId(getTeamOnboardingBrowserStorage());
    const assistantId = chooseTeamOnboardingAssistantId(allAssistants, preferredAssistantId);
    if (assistantId) {
      setLeaderAssistantId(assistantId);
    }
  }, [allAssistants, leaderAssistantId, visible]);

  const filteredAssistants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return allAssistants;
    }
    return allAssistants.filter((assistant) => assistant.name.toLowerCase().includes(q));
  }, [allAssistants, search]);

  const hasSearchResults = filteredAssistants.length > 0;

  useEffect(() => {
    if (visible) {
      setTimeout(() => nameInputRef.current?.focus(), 50);
    }
  }, [visible]);

  const handleClose = () => {
    setName('');
    setLeaderAssistantId(undefined);
    setWorkspace('');
    setSearch('');
    onClose();
  };

  const handleSelectLeader = (assistantId: string) => {
    setLeaderAssistantId(assistantId);
  };

  const handleOpenAgentSettings = () => {
    handleClose();
    void navigate('/settings/agent');
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      Message.warning(t('team.create.nameRequired', { defaultValue: 'Please enter a team name' }));
      nameInputRef.current?.focus();
      return;
    }
    if (!leaderAssistantId) {
      Message.warning(t('team.create.leaderRequired', { defaultValue: 'Please select a team leader' }));
      return;
    }
    const leaderAssistant = assistantFromId(leaderAssistantId, allAssistants);
    if (!leaderAssistant || leaderAssistant.team_capable === false) {
      Message.warning(
        t('team.create.leaderUnavailable', {
          defaultValue: 'Choose a connected team-capable leader before creating the team.',
        })
      );
      return;
    }
    const user_id = user?.id ?? 'system_default_user';
    setLoading(true);
    setCreateProgress('workspace');
    try {
      const assistants: TeamAssistantInput[] = [];

      setCreateProgress('leader');
      const resolvedModel = await resolveDefaultTeamAgentModel({
        assistant_id: leaderAssistant?.id,
        assistant_backend: leaderAssistant?.backend,
      });
      assistants.push({
        role: 'leader',
        assistant_name: leaderAssistant?.name || 'Leader',
        assistant_id: leaderAssistant?.id,
        model: resolvedModel,
      });

      setCreateProgress('tools');
      const team = await ipcBridge.team.create.invoke({
        user_id,
        name,
        workspace,
        workspace_mode: 'shared',
        assistants,
      });

      // The platform bridge swallows provider errors and returns a sentinel object
      const result = team as unknown as { __bridgeError?: boolean; message?: string };
      if (result.__bridgeError) {
        Message.error(getConversationCreateErrorMessage(result.message ?? t('team.create.error'), t));
        return;
      }

      onCreated(team);
      handleClose();
    } catch (error) {
      Message.error(getConversationCreateErrorMessage(error, t));
    } finally {
      setLoading(false);
      setCreateProgress('idle');
    }
  };
  return (
    <AionModal
      visible={visible}
      onCancel={handleClose}
      className='team-create-modal'
      style={{ width: 580 }}
      wrapStyle={{ zIndex: 10000 }}
      maskStyle={{ zIndex: 9999 }}
      autoFocus={false}
      unmountOnExit={false}
      contentStyle={{
        background: 'var(--dialog-fill-0)',
        padding: 0,
        overflow: 'hidden',
      }}
      header={{
        render: () => (
          <div className='team-create-modal__header flex items-center justify-between border-b border-border-2 bg-dialog-fill-0 px-24px py-18px'>
            <h3 className='m-0 text-16px font-600 text-t-primary'>
              {t('team.create.title', { defaultValue: 'Create Team' })}
            </h3>
            <Button
              type='text'
              icon={<Close size='18' fill='currentColor' className='text-t-secondary' />}
              onClick={handleClose}
              className='!h-28px !w-28px !min-w-28px !p-0 !rd-8px hover:!bg-fill-2'
            />
          </div>
        ),
      }}
      footer={
        <div className='team-create-modal__footer flex justify-end gap-10px border-t border-border-2 bg-dialog-fill-0 px-24px py-16px'>
          <Button onClick={handleClose} className='min-w-80px' style={{ borderRadius: 8 }}>
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </Button>
          <Button
            type='primary'
            onClick={handleCreate}
            loading={loading}
            disabled={!name.trim() || !leaderAssistantId}
            className='min-w-80px'
            style={{ borderRadius: 8 }}
          >
            {t('team.create.confirm', { defaultValue: 'Create Team' })}
          </Button>
        </div>
      }
    >
      <div
        className='team-create-modal__body px-24px py-20px'
        style={{ maxHeight: 'min(58vh, 460px)', overflowY: 'auto' }}
      >
        <Form layout='vertical'>
          <div className='mb-16px rounded-10px border border-border-2 bg-fill-1 px-14px py-12px'>
            <div className='text-13px font-600 text-t-primary'>
              {t('team.create.compositionTitle', {
                defaultValue: 'Start with a leader, add teammates as the work grows',
              })}
            </div>
            <div className='mt-4px text-12px leading-18px text-t-secondary'>
              {t('team.create.compositionDescription', {
                defaultValue:
                  'The leader receives your task, coordinates role agents, and keeps the shared team workspace together.',
              })}
            </div>
            {loading ? (
              <div className='mt-8px text-12px text-t-tertiary' data-testid='team-create-progress'>
                {createProgress === 'leader'
                  ? t('team.create.progress.leader', { defaultValue: 'Preparing leader runtime...' })
                  : createProgress === 'tools'
                    ? t('team.create.progress.tools', { defaultValue: 'Starting team tools...' })
                    : t('team.create.progress.workspace', { defaultValue: 'Creating team workspace...' })}
              </div>
            ) : null}
          </div>
          {/* Team name */}
          <FormItem
            label={
              <span className='text-12px font-500 text-t-secondary'>
                {t('team.create.namePlaceholder', { defaultValue: 'Team name' })}
                <span className='ml-4px text-danger-6'>*</span>
              </span>
            }
          >
            <Input
              ref={nameInputRef}
              placeholder={t('team.create.namePlaceholder', { defaultValue: 'Team name' })}
              value={name}
              onChange={setName}
              data-testid='team-create-name-input'
            />
          </FormItem>

          {/* Team Leader */}
          <FormItem
            label={
              <div className='flex flex-col gap-2px'>
                <span className='text-12px font-500 text-t-secondary'>
                  {t('team.create.step.dispatch', { defaultValue: 'Team Leader' })}
                  <span className='ml-4px text-danger-6'>*</span>
                </span>
                <span className='text-11px font-normal leading-16px text-t-tertiary'>
                  {t('team.create.leaderDesc', {
                    defaultValue:
                      'Choose an ACP adapter when available. The leader receives your task and coordinates teammates.',
                  })}
                </span>
              </div>
            }
          >
            {allAssistants.length === 0 ? (
              <div className='flex items-center justify-center rounded-10px border border-dashed border-border-2 bg-fill-1 py-20px text-12px text-t-tertiary'>
                {t('team.create.noSupportedAgents', { defaultValue: 'No supported assistants available' })}
              </div>
            ) : (
              <div className='relative flex flex-col gap-8px'>
                <Input
                  size='small'
                  className='team-create-modal__search'
                  prefix={<Search size='14' fill='currentColor' className='flex-shrink-0 text-t-tertiary' />}
                  placeholder={t('team.create.searchPlaceholder', { defaultValue: 'Search assistants...' })}
                  value={search}
                  onChange={setSearch}
                  data-testid='team-create-leader-search'
                />

                {/* 列表 —— 根据 agent 数量自适应，最大 320px */}
                <div className='team-create-modal__assistant-list max-h-320px overflow-y-auto rounded-12px border border-border-2 bg-fill-1 p-6px'>
                  {!hasSearchResults ? (
                    <div className='flex items-center justify-center py-20px text-12px text-t-tertiary'>
                      {t('team.create.noSearchResults', { defaultValue: 'No results found' })}
                    </div>
                  ) : (
                    filteredAssistants.map((assistant) => {
                      const assistantId = assistantKey(assistant);
                      return (
                        <AssistantRadioRow
                          key={assistantId}
                          assistant={assistant}
                          isSelected={leaderAssistantId === assistantId}
                          onClick={() => handleSelectLeader(assistantId)}
                          onOpenAgentSettings={handleOpenAgentSettings}
                        />
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </FormItem>

          {/* Project / Workspace */}
          <FormItem
            label={
              <span className='text-12px font-500 text-t-secondary'>
                {t('team.create.step.workspace', { defaultValue: 'Project' })}
                <span className='ml-4px text-11px font-normal text-t-tertiary'>
                  {t('common.optional', { defaultValue: '(optional)' })}
                </span>
              </span>
            }
          >
            <WorkspaceFolderSelect
              value={workspace}
              onChange={setWorkspace}
              placeholder={t('team.create.selectFolder', { defaultValue: 'Select folder' })}
              recentLabel={t('team.create.recentLabel', { defaultValue: 'Recent' })}
              chooseDifferentLabel={t('team.create.chooseDifferentFolder', {
                defaultValue: 'Choose a different folder',
              })}
              triggerTestId='team-create-workspace-trigger'
              menuTestId='team-create-workspace-menu'
            />
          </FormItem>
        </Form>
      </div>
    </AionModal>
  );
};

export default TeamCreateModal;
