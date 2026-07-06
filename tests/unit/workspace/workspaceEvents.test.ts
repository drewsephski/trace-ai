import { describe, expect, it } from 'vitest';
import { isNonFileSystemWorkspaceTool } from '@/renderer/pages/conversation/Workspace/hooks/useWorkspaceEvents';

describe('isNonFileSystemWorkspaceTool', () => {
  it('identifies Trace team MCP tools as non-file-system operations', () => {
    expect(isNonFileSystemWorkspaceTool('aionui-team/team_task_create')).toBe(true);
    expect(isNonFileSystemWorkspaceTool('mcp__aionui-team-team_send_message')).toBe(true);
    expect(isNonFileSystemWorkspaceTool('trace-team/team_members')).toBe(true);
    expect(isNonFileSystemWorkspaceTool('mcp__trace-team-team_task_list')).toBe(true);
    expect(isNonFileSystemWorkspaceTool('team_send_message')).toBe(true);
  });

  it('does not classify regular filesystem tools as team MCP operations', () => {
    expect(isNonFileSystemWorkspaceTool('read')).toBe(false);
    expect(isNonFileSystemWorkspaceTool('edit')).toBe(false);
    expect(isNonFileSystemWorkspaceTool('mcp__filesystem-read_file')).toBe(false);
  });
});
