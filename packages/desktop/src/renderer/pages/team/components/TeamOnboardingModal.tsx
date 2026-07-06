import { ipcBridge } from '@/common';
import { resolveLocaleKey } from '@/common/utils';
import type { ITeamRunAck, TeamAssistant, TTeam } from '@/common/types/team/teamTypes';
import AionModal from '@/renderer/components/base/AionModal';
import { Button, Message } from '@arco-design/web-react';
import { CheckOne, Play, Robot } from '@icon-park/react';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useConversationAssistants } from '@renderer/pages/conversation/hooks/useConversationAssistants';
import { assistantToOption, filterTeamSupportedAssistants, type TeamAssistantOption } from './assistantSelectUtils';
import { resolveDefaultTeamAgentModel } from './teamCreateModelResolver';
import { buildTeamDemoPlan, toTeamDemoAssistantInput, type TeamDemoPlanItem } from '../utils/teamDemoPlan';

type Props = {
  visible: boolean;
  team: TTeam;
  onClose: () => void;
  onTeamRunAck: (ack: ITeamRunAck) => void;
  onTeamChanged: () => Promise<unknown>;
};

type DemoStage = 'idle' | 'creating' | 'briefing';

const getLeaderAssistant = (team: TTeam): TeamAssistant | undefined =>
  team.assistants.find((assistant) => (assistant.role as string) === 'leader' || (assistant.role as string) === 'lead');

const resolveDemoModel = async (item: TeamDemoPlanItem, leaderAssistant?: TeamAssistant): Promise<string> => {
  if (item.assistant.id === leaderAssistant?.assistant_id && leaderAssistant.model) {
    return leaderAssistant.model;
  }

  return resolveDefaultTeamAgentModel({
    assistant_id: item.assistant.id,
    assistant_backend: item.assistant.backend,
  });
};

const TeamOnboardingModal: React.FC<Props> = ({ visible, team, onClose, onTeamRunAck, onTeamChanged }) => {
  const { t, i18n } = useTranslation();
  const localeKey = resolveLocaleKey(i18n?.language ?? 'en-US');
  const { presetAssistants } = useConversationAssistants();
  const [runningDemo, setRunningDemo] = useState(false);
  const [stage, setStage] = useState<DemoStage>('idle');

  const allAssistants = useMemo<TeamAssistantOption[]>(
    () => filterTeamSupportedAssistants(presetAssistants.map((assistant) => assistantToOption(assistant, localeKey))),
    [localeKey, presetAssistants]
  );
  const leaderAssistant = useMemo(() => getLeaderAssistant(team), [team]);
  const demoPlan = useMemo(
    () =>
      buildTeamDemoPlan({
        assistants: allAssistants,
        existingTeamAssistants: team.assistants,
        leaderAssistant,
      }),
    [allAssistants, leaderAssistant, team.assistants]
  );
  const missingRoles = demoPlan.filter((item) => !item.existingAssistant);
  const canRunDemo = missingRoles.length > 0 && demoPlan.length > 0;

  const roleName = useCallback(
    (item: TeamDemoPlanItem) =>
      t(`team.onboarding.roles.${item.key}.name`, {
        defaultValue: item.defaultName,
      }),
    [t]
  );

  const roleBrief = useCallback(
    (item: TeamDemoPlanItem) =>
      t(`team.onboarding.roles.${item.key}.brief`, {
        defaultValue: item.defaultBrief,
      }),
    [t]
  );

  const handleRunDemo = useCallback(async () => {
    if (demoPlan.length === 0) {
      Message.warning(
        t('team.onboarding.run.noConnectedAssistants', {
          defaultValue: 'Connect a team-capable assistant before creating demo teammates.',
        })
      );
      return;
    }

    if (missingRoles.length === 0) {
      Message.success(
        t('team.onboarding.run.alreadyReady', {
          defaultValue: 'This team already has the demo roles.',
        })
      );
      return;
    }

    setRunningDemo(true);
    try {
      setStage('creating');
      const created = await Promise.all(
        missingRoles.map(async (item) => {
          const model = await resolveDemoModel(item, leaderAssistant);
          const assistant = await ipcBridge.team.addAgent.invoke({
            team_id: team.id,
            assistant: toTeamDemoAssistantInput({
              item,
              assistantName: roleName(item),
              model,
            }),
          });
          return { item, assistant };
        })
      );

      setStage('briefing');
      const acknowledgements = await Promise.all(
        created.map(async ({ item, assistant }) =>
          ipcBridge.team.sendMessageToAgent.invoke({
            team_id: team.id,
            slot_id: assistant.slot_id,
            files: [],
            input: t('team.onboarding.run.roleBriefPrompt', {
              role: roleName(item),
              brief: roleBrief(item),
              defaultValue: 'You are the {{role}} teammate. {{brief}} Reply with one sentence confirming your role.',
            }),
          })
        )
      );
      for (const ack of acknowledgements) {
        onTeamRunAck(ack);
      }

      await onTeamChanged();
      Message.success(
        t('team.onboarding.run.completed', {
          count: created.length,
          defaultValue: 'Demo teammates created and briefed.',
        })
      );
      onClose();
    } catch (error) {
      console.error('Failed to create demo teammates:', error);
      void onTeamChanged();
      Message.error(t('team.onboarding.run.failed', { defaultValue: 'Failed to create demo teammates' }));
    } finally {
      setRunningDemo(false);
      setStage('idle');
    }
  }, [
    demoPlan.length,
    leaderAssistant,
    missingRoles,
    onClose,
    onTeamChanged,
    onTeamRunAck,
    roleBrief,
    roleName,
    t,
    team.id,
  ]);

  const modalFooter = (
    <div className='mt-12px flex items-center justify-between gap-12px'>
      <div className='min-w-0 text-12px text-t-tertiary'>
        {runningDemo
          ? stage === 'briefing'
            ? t('team.onboarding.run.briefingProgress', { defaultValue: 'Briefing teammates...' })
            : t('team.onboarding.run.creatingProgress', { defaultValue: 'Creating teammates...' })
          : canRunDemo
            ? t('team.onboarding.run.readySummary', {
                count: missingRoles.length,
                defaultValue: '{{count}} demo role(s) will be added.',
              })
            : t('team.onboarding.run.noRolesSummary', {
                defaultValue: 'No demo roles need to be added.',
              })}
      </div>
      <div className='flex shrink-0 items-center gap-8px'>
        <Button onClick={onClose} disabled={runningDemo}>
          {t('common.cancel', { defaultValue: 'Cancel' })}
        </Button>
        <Button
          type='primary'
          icon={<Play size='14' className='mr-6px' />}
          loading={runningDemo}
          onClick={() => void handleRunDemo()}
          data-testid='team-onboarding-run-tour'
        >
          {t('team.onboarding.run.action', { defaultValue: 'Create demo teammates' })}
        </Button>
      </div>
    </div>
  );

  return (
    <AionModal
      visible={visible}
      onCancel={onClose}
      style={{ width: 680 }}
      autoFocus={false}
      unmountOnExit
      title={t('team.onboarding.title', { defaultValue: 'Team setup' })}
      footer={modalFooter}
    >
      <div className='flex flex-col gap-14px'>
        <div>
          <div className='text-16px font-600 text-t-primary'>
            {t('team.onboarding.run.title', { defaultValue: 'Demo team mode' })}
          </div>
          <div className='mt-4px text-12px leading-18px text-t-secondary'>
            {t('team.onboarding.run.description', {
              defaultValue:
                'Create role-based teammates directly, then send each one a short brief so the team flow is visible.',
            })}
          </div>
        </div>
        <div className='grid grid-cols-1 gap-8px sm:grid-cols-2'>
          {demoPlan.map((item) => {
            const exists = Boolean(item.existingAssistant);
            return (
              <div
                key={item.key}
                className='rounded-8px border border-border-2 bg-fill-1 px-12px py-10px text-12px leading-18px'
                data-testid={`team-onboarding-role-${item.key}`}
              >
                <div className='flex items-center gap-8px font-600 text-t-primary'>
                  {exists ? <CheckOne size='16' /> : <Robot size='16' />}
                  <span>{roleName(item)}</span>
                </div>
                <div className='mt-4px text-t-secondary'>{roleBrief(item)}</div>
                <div className='mt-6px text-11px text-t-tertiary'>
                  {exists
                    ? t('team.onboarding.run.roleExists', { defaultValue: 'Already in this team' })
                    : t('team.onboarding.run.roleWillUse', {
                        assistant: item.assistant.name,
                        defaultValue: 'Will use {{assistant}}',
                      })}
                </div>
              </div>
            );
          })}
        </div>
        <div className='rounded-8px border border-border-2 bg-fill-1 px-12px py-10px text-12px leading-18px text-t-secondary'>
          <div className='flex items-center gap-8px font-600 text-t-primary'>
            <Robot size='16' />
            <span>{t('team.onboarding.run.currentTeamLabel', { defaultValue: 'Deterministic team setup' })}</span>
          </div>
          <div className='mt-4px'>
            {t('team.onboarding.run.defaultNote', {
              defaultValue:
                'Only connected, team-capable assistants are used. Existing demo roles are skipped instead of duplicated.',
            })}
          </div>
        </div>
      </div>
    </AionModal>
  );
};

export default TeamOnboardingModal;
