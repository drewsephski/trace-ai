import { Button, Tag } from '@arco-design/web-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GuidAssistantHealth } from '../hooks/useGuidAssistantSelection';
import { getAgentDisplayStatusColor, getAgentDisplayStatusLabelKey } from '@/renderer/utils/model/agentTypes';

type GuidAssistantHealthNoticeProps = {
  health: GuidAssistantHealth;
  onOpenAgentSettings: () => void;
  onSwitchToFallback: (assistantId: string) => void;
};

const GuidAssistantHealthNotice: React.FC<GuidAssistantHealthNoticeProps> = ({
  health,
  onOpenAgentSettings,
  onSwitchToFallback,
}) => {
  const { t } = useTranslation();

  if (health.available) return null;

  const fallbackAssistantId = health.fallbackAssistantId;

  return (
    <div
      data-testid='guid-assistant-health-notice'
      className='mt-12px flex w-full items-center gap-10px rounded-8px border border-solid border-[color:var(--color-warning-3)] bg-[color:var(--color-warning-1)] px-12px py-10px'
    >
      <Tag color={getAgentDisplayStatusColor(health.displayStatus)} className='shrink-0'>
        {t(getAgentDisplayStatusLabelKey(health.displayStatus))}
      </Tag>
      <div className='min-w-0 flex-1 text-12px leading-18px text-t-secondary'>
        <div className='font-600 text-t-primary'>{t('guid.assistantHealth.title')}</div>
        <div className='truncate'>{health.message || t('guid.assistantHealth.description')}</div>
      </div>
      {fallbackAssistantId ? (
        <Button
          size='small'
          type='outline'
          className='shrink-0'
          onClick={() => onSwitchToFallback(fallbackAssistantId)}
          data-testid='guid-assistant-health-switch'
        >
          {t('guid.assistantHealth.switchToFallback', { name: health.fallbackAssistantName ?? '' })}
        </Button>
      ) : (
        <Button
          size='small'
          type='outline'
          className='shrink-0'
          onClick={onOpenAgentSettings}
          data-testid='guid-assistant-health-settings'
        >
          {t('guid.assistantHealth.openSettings')}
        </Button>
      )}
    </div>
  );
};

export default GuidAssistantHealthNotice;
