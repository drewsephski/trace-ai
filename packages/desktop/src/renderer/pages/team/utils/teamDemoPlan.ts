import type { TeamAssistant } from '@/common/types/team/teamTypes';
import type { TeamAssistantInput } from '@/common/adapter/team';
import type { TeamAssistantOption } from '../components/assistantSelectUtils';

export type TeamDemoRoleKey = 'frontend' | 'backend' | 'qa' | 'product';

export type TeamDemoRoleDefinition = {
  key: TeamDemoRoleKey;
  defaultName: string;
  defaultBrief: string;
};

export type TeamDemoPlanItem = TeamDemoRoleDefinition & {
  assistant: TeamAssistantOption;
  existingAssistant?: TeamAssistant;
};

export const TEAM_DEMO_ROLES: TeamDemoRoleDefinition[] = [
  {
    key: 'frontend',
    defaultName: 'Frontend',
    defaultBrief: 'Focus on UI components, styling, accessibility, and client-side behavior.',
  },
  {
    key: 'backend',
    defaultName: 'Backend',
    defaultBrief: 'Focus on APIs, persistence, validation, and business logic.',
  },
  {
    key: 'qa',
    defaultName: 'QA',
    defaultBrief: 'Focus on tests, regression risks, and verification steps.',
  },
  {
    key: 'product',
    defaultName: 'Product',
    defaultBrief: 'Focus on requirements, user value, edge cases, and prioritization.',
  },
];

type BuildTeamDemoPlanParams = {
  assistants: TeamAssistantOption[];
  existingTeamAssistants: TeamAssistant[];
  leaderAssistant?: TeamAssistant;
};

const isAssistantSelectable = (assistant: TeamAssistantOption): boolean => assistant.team_capable !== false;

const normalizeRoleName = (name: string): string => name.trim().toLowerCase();

const isLeaderAssistant = (assistant: TeamAssistant): boolean =>
  (assistant.role as string) === 'leader' || (assistant.role as string) === 'lead';

const toLeaderOption = (leaderAssistant: TeamAssistant): TeamAssistantOption => ({
  id: leaderAssistant.assistant_id ?? leaderAssistant.slot_id,
  name: leaderAssistant.assistant_name || leaderAssistant.assistant_backend,
  backend: leaderAssistant.assistant_backend,
  icon: leaderAssistant.icon,
  team_capable: true,
});

export function buildTeamDemoPlan({
  assistants,
  existingTeamAssistants,
  leaderAssistant,
}: BuildTeamDemoPlanParams): TeamDemoPlanItem[] {
  const matchingLeaderOption = leaderAssistant
    ? assistants.find(
        (assistant) =>
          assistant.id === leaderAssistant.assistant_id || assistant.backend === leaderAssistant.assistant_backend
      )
    : undefined;
  const leaderOption = leaderAssistant ? { ...toLeaderOption(leaderAssistant), ...matchingLeaderOption } : undefined;
  const selectableAssistants = assistants.filter(isAssistantSelectable);
  const candidateAssistants = leaderOption
    ? [leaderOption, ...selectableAssistants.filter((assistant) => assistant.id !== leaderOption.id)]
    : selectableAssistants;
  if (candidateAssistants.length === 0) return [];

  const preferredAssistant =
    candidateAssistants.find((assistant) => assistant.id === leaderAssistant?.assistant_id) ??
    candidateAssistants.find((assistant) => assistant.backend === leaderAssistant?.assistant_backend) ??
    candidateAssistants[0];

  return TEAM_DEMO_ROLES.map((role) => ({
    key: role.key,
    defaultName: role.defaultName,
    defaultBrief: role.defaultBrief,
    assistant: preferredAssistant,
    existingAssistant: existingTeamAssistants.find(
      (assistant) =>
        !isLeaderAssistant(assistant) &&
        normalizeRoleName(assistant.assistant_name) === normalizeRoleName(role.defaultName)
    ),
  }));
}

export function toTeamDemoAssistantInput(params: {
  item: TeamDemoPlanItem;
  assistantName: string;
  model: string;
}): TeamAssistantInput {
  return {
    role: 'teammate',
    assistant_name: params.assistantName,
    assistant_id: params.item.assistant.id,
    model: params.model,
  };
}
