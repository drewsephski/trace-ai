import type { FileChangeInfo, SnapshotInfo } from '@/common/types/platform/fileSnapshot';
import { Button } from '@arco-design/web-react';
import { Check, Delete, PreviewOpen } from '@icon-park/react';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { summarizeFileChangeOperations } from '../utils/fileChangeSummary';

type AgentWorkSummaryProps = {
  staged: FileChangeInfo[];
  unstaged: FileChangeInfo[];
  snapshotInfo: SnapshotInfo | null;
  onOpenChanges: () => void;
  onStageAll: () => Promise<void>;
  onDiscardFile: (file_path: string, operation: FileChangeInfo['operation']) => Promise<void>;
  onResetFile: (file_path: string, operation: FileChangeInfo['operation']) => Promise<void>;
};

const AgentWorkSummary: React.FC<AgentWorkSummaryProps> = ({
  staged,
  unstaged,
  snapshotInfo,
  onOpenChanges,
  onStageAll,
  onDiscardFile,
  onResetFile,
}) => {
  const { t } = useTranslation();
  const [busyAction, setBusyAction] = useState<'stage' | 'discard' | null>(null);
  const allChanges = useMemo(() => [...unstaged, ...staged], [staged, unstaged]);
  const counts = useMemo(() => summarizeFileChangeOperations(allChanges), [allChanges]);
  const changeCount = allChanges.length;
  const isGitRepo = snapshotInfo?.mode === 'git-repo';

  if (changeCount === 0) return null;

  const handleStageAll = async () => {
    setBusyAction('stage');
    try {
      await onStageAll();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDiscardAll = async () => {
    setBusyAction('discard');
    try {
      await Promise.all(
        unstaged.map((change) =>
          isGitRepo
            ? onDiscardFile(change.relativePath, change.operation)
            : onResetFile(change.relativePath, change.operation)
        )
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      data-testid='agent-work-summary'
      className='flex shrink-0 items-center gap-10px border-b border-solid border-[color:var(--border-base)] bg-fill-1 px-10px py-8px'
    >
      <div className='min-w-0 flex-1'>
        <div className='text-12px font-600 text-t-primary'>
          {t('conversation.workspace.changes.agentSummaryTitle', { count: changeCount })}
        </div>
        <div className='mt-2px flex flex-wrap gap-x-10px gap-y-2px text-11px text-t-secondary'>
          <span>{t('conversation.workspace.changes.createdCount', { count: counts.create })}</span>
          <span>{t('conversation.workspace.changes.modifiedCount', { count: counts.modify })}</span>
          <span>{t('conversation.workspace.changes.deletedCount', { count: counts.delete })}</span>
        </div>
      </div>
      <div className='flex shrink-0 items-center gap-6px'>
        <Button
          size='mini'
          type='outline'
          icon={<PreviewOpen size={13} />}
          onClick={onOpenChanges}
          data-testid='agent-work-summary-review'
        >
          {t('conversation.workspace.changes.review')}
        </Button>
        {isGitRepo ? (
          <Button
            size='mini'
            type='outline'
            icon={<Check size={13} />}
            loading={busyAction === 'stage'}
            disabled={unstaged.length === 0}
            onClick={() => void handleStageAll()}
            data-testid='agent-work-summary-stage'
          >
            {t('conversation.workspace.changes.stageAll')}
          </Button>
        ) : null}
        <Button
          size='mini'
          type='outline'
          status='danger'
          icon={<Delete size={13} />}
          loading={busyAction === 'discard'}
          disabled={unstaged.length === 0}
          onClick={() => void handleDiscardAll()}
          data-testid='agent-work-summary-discard'
        >
          {isGitRepo ? t('conversation.workspace.changes.discard') : t('conversation.workspace.changes.reset')}
        </Button>
      </div>
    </div>
  );
};

export default AgentWorkSummary;
