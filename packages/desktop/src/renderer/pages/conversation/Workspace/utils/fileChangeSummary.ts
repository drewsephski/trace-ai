import type { FileChangeInfo } from '@/common/types/platform/fileSnapshot';

export type FileChangeOperationCounts = Record<FileChangeInfo['operation'], number>;

export const EMPTY_FILE_CHANGE_OPERATION_COUNTS: FileChangeOperationCounts = {
  create: 0,
  modify: 0,
  delete: 0,
};

export const summarizeFileChangeOperations = (changes: FileChangeInfo[]): FileChangeOperationCounts => {
  const counts = { ...EMPTY_FILE_CHANGE_OPERATION_COUNTS };
  for (const change of changes) {
    counts[change.operation] += 1;
  }
  return counts;
};
