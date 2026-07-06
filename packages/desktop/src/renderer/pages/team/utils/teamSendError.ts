import { isBackendHttpError } from '@/common/adapter/httpBridge';

const TEAM_ROUTE_NOT_FOUND_PATTERN = /\broute not found\.?$/i;
const TEAM_API_ROUTE_PATH = '/api/teams/';

export function isTeamBackendRouteNotFoundError(error: unknown): boolean {
  if (!isBackendHttpError(error) || error.status !== 404 || !error.message.includes(TEAM_API_ROUTE_PATH)) {
    return false;
  }

  return TEAM_ROUTE_NOT_FOUND_PATTERN.test(error.backendMessage.trim());
}
