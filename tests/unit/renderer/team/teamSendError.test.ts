import { BackendHttpError } from '@/common/adapter/httpBridge';
import { describe, expect, it } from 'vitest';
import { isTeamBackendRouteNotFoundError } from '@/renderer/pages/team/utils/teamSendError';

const backendError = (params: { path: string; status: number; body: unknown }) =>
  new BackendHttpError({
    method: 'POST',
    path: params.path,
    status: params.status,
    body: params.body,
  });

describe('isTeamBackendRouteNotFoundError', () => {
  it('matches team API route misses reported by the backend router', () => {
    const error = backendError({
      path: '/api/teams/team-1/agents/slot-1/messages',
      status: 404,
      body: { error: 'Route not found.' },
    });

    expect(isTeamBackendRouteNotFoundError(error)).toBe(true);
  });

  it('does not hide real team 404 errors with a different backend message', () => {
    const error = backendError({
      path: '/api/teams/team-1',
      status: 404,
      body: { error: 'Team not found' },
    });

    expect(isTeamBackendRouteNotFoundError(error)).toBe(false);
  });

  it('does not match route misses outside the teams API', () => {
    const error = backendError({
      path: '/api/conversations/conversation-1',
      status: 404,
      body: { error: 'Route not found.' },
    });

    expect(isTeamBackendRouteNotFoundError(error)).toBe(false);
  });
});
