import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileChangeInfo, SnapshotInfo } from '@/common/types/platform/fileSnapshot';
import AgentWorkSummary from '@/renderer/pages/conversation/Workspace/components/AgentWorkSummary';
import { summarizeFileChangeOperations } from '@/renderer/pages/conversation/Workspace/utils/fileChangeSummary';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number; name?: string }) => {
      if (key === 'conversation.workspace.changes.agentSummaryTitle') return `${options?.count ?? 0} files changed`;
      if (key === 'conversation.workspace.changes.createdCount') return `${options?.count ?? 0} created`;
      if (key === 'conversation.workspace.changes.modifiedCount') return `${options?.count ?? 0} modified`;
      if (key === 'conversation.workspace.changes.deletedCount') return `${options?.count ?? 0} deleted`;
      if (key === 'conversation.workspace.changes.review') return 'Review';
      if (key === 'conversation.workspace.changes.stageAll') return 'Stage All Changes';
      if (key === 'conversation.workspace.changes.discard') return 'Discard Changes';
      if (key === 'conversation.workspace.changes.reset') return 'Revert Changes';
      return key;
    },
  }),
}));

vi.mock('@arco-design/web-react', () => ({
  Button: ({
    children,
    icon,
    onClick,
    disabled,
    ...props
  }: {
    children?: React.ReactNode;
    icon?: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    [key: string]: unknown;
  }) => (
    <button type='button' onClick={onClick} disabled={disabled} {...props}>
      {icon}
      {children}
    </button>
  ),
}));

vi.mock('@icon-park/react', () => ({
  Check: () => <span data-testid='check-icon' />,
  Delete: () => <span data-testid='delete-icon' />,
  PreviewOpen: () => <span data-testid='preview-icon' />,
}));

const change = (relativePath: string, operation: FileChangeInfo['operation']): FileChangeInfo => ({
  file_path: `/repo/${relativePath}`,
  relativePath,
  operation,
});

const snapshotInfo = { mode: 'git-repo', branch: 'main' } satisfies SnapshotInfo;

describe('AgentWorkSummary', () => {
  const onOpenChanges = vi.fn();
  const onStageAll = vi.fn();
  const onDiscardFile = vi.fn();
  const onResetFile = vi.fn();

  beforeEach(() => {
    onOpenChanges.mockReset();
    onStageAll.mockReset().mockResolvedValue(undefined);
    onDiscardFile.mockReset().mockResolvedValue(undefined);
    onResetFile.mockReset().mockResolvedValue(undefined);
  });

  it('groups created, modified, and deleted file counts', () => {
    expect(
      summarizeFileChangeOperations([
        change('src/new.ts', 'create'),
        change('src/app.ts', 'modify'),
        change('src/old.ts', 'delete'),
        change('src/other.ts', 'modify'),
      ])
    ).toEqual({
      create: 1,
      modify: 2,
      delete: 1,
    });
  });

  it('renders grouped counts and invokes review, stage, and discard actions', async () => {
    render(
      <AgentWorkSummary
        staged={[change('src/staged.ts', 'modify')]}
        unstaged={[change('src/new.ts', 'create'), change('src/old.ts', 'delete')]}
        snapshotInfo={snapshotInfo}
        onOpenChanges={onOpenChanges}
        onStageAll={onStageAll}
        onDiscardFile={onDiscardFile}
        onResetFile={onResetFile}
      />
    );

    expect(screen.getByTestId('agent-work-summary')).toBeInTheDocument();
    expect(screen.getByText('3 files changed')).toBeInTheDocument();
    expect(screen.getByText('1 created')).toBeInTheDocument();
    expect(screen.getByText('1 modified')).toBeInTheDocument();
    expect(screen.getByText('1 deleted')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('agent-work-summary-review'));
    fireEvent.click(screen.getByTestId('agent-work-summary-stage'));
    fireEvent.click(screen.getByTestId('agent-work-summary-discard'));

    await waitFor(() => {
      expect(onStageAll).toHaveBeenCalledTimes(1);
      expect(onDiscardFile).toHaveBeenCalledTimes(2);
    });
    expect(onOpenChanges).toHaveBeenCalledTimes(1);
    expect(onDiscardFile).toHaveBeenCalledWith('src/new.ts', 'create');
    expect(onDiscardFile).toHaveBeenCalledWith('src/old.ts', 'delete');
    expect(onResetFile).not.toHaveBeenCalled();
  });
});
