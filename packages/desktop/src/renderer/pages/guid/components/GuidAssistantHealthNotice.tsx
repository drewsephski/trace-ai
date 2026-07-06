import { Button, Tag } from '@arco-design/web-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GuidAssistantHealth } from '../hooks/useGuidAssistantSelection';
import { getAgentDisplayStatusColor, getAgentDisplayStatusLabelKey } from '@/renderer/utils/model/agentTypes';
import styles from '../index.module.css';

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
    <div data-testid='guid-assistant-health-notice' className={styles.assistantHealthNotice}>
      <div className={styles.assistantHealthCopy}>
        <div className={styles.assistantHealthHeader}>
          <div className={styles.assistantHealthTitle}>{t('guid.assistantHealth.title')}</div>
          <Tag color={getAgentDisplayStatusColor(health.displayStatus)} className='shrink-0'>
            {t(getAgentDisplayStatusLabelKey(health.displayStatus))}
          </Tag>
        </div>
        <div className={styles.assistantHealthDescription}>{t('guid.assistantHealth.description')}</div>
        {health.message ? <div className={styles.assistantHealthDetail}>{health.message}</div> : null}
      </div>
      {fallbackAssistantId ? (
        <Button
          size='small'
          type='primary'
          className={styles.assistantHealthAction}
          onClick={() => onSwitchToFallback(fallbackAssistantId)}
          data-testid='guid-assistant-health-switch'
        >
          {t('guid.assistantHealth.switchToFallback', { name: health.fallbackAssistantName ?? '' })}
        </Button>
      ) : (
        <Button
          size='small'
          type='outline'
          className={styles.assistantHealthAction}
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
