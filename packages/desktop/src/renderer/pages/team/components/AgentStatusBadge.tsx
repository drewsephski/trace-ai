import React from 'react';
import type { TeammateStatus } from '@/common/types/team/teamTypes';
import styles from '../TeamPage.module.css';

type Props = {
  status: TeammateStatus;
  testId?: string;
};

const STATUS_CONFIG: Record<TeammateStatus, { className: string }> = {
  pending: { className: styles.agentStatusIdle },
  idle: { className: styles.agentStatusIdle },
  active: { className: styles.agentStatusActive },
  completed: { className: styles.agentStatusIdle },
  failed: { className: styles.agentStatusFailed },
};

const FALLBACK_CLASS_NAME = styles.agentStatusIdle;

const AgentStatusBadge: React.FC<Props> = ({ status, testId }) => {
  const statusClassName = STATUS_CONFIG[status]?.className ?? FALLBACK_CLASS_NAME;
  return (
    <span
      data-testid={testId}
      className={`${styles.agentStatus} ${statusClassName} ${status === 'active' ? 'animate-pulse' : ''}`}
      aria-label={status}
    />
  );
};

export default AgentStatusBadge;
