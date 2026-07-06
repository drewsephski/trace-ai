/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import styles from '../index.module.css';
import { assistantRuntimeKey, type Assistant } from '@/common/types/agent/assistantTypes';
import { Down, Robot, Search } from '@icon-park/react';
import { Button, Dropdown, Input } from '@arco-design/web-react';
import React, { useMemo, useState } from 'react';
import { resolveAssistantAvatar } from '@/renderer/utils/model/assistantAvatar';
import { resolveAssistantName } from '@/renderer/utils/model/assistantDisplay';
import { useTranslation } from 'react-i18next';

type AssistantSelectionAreaProps = {
  selectedAssistantId?: string | null;
  assistants: Assistant[];
  localeKey: string;
  onSelectAssistant: (assistantId: string) => void;
};

function isCodexAcpAdapter(assistant: Assistant): boolean {
  return (
    assistant.source === 'generated' &&
    assistant.agent?.type === 'acp' &&
    assistant.agent.source === 'custom' &&
    (assistant.agent.acp_backend ?? '').startsWith('codex')
  );
}

function compareAssistantProviderTabs(left: Assistant, right: Assistant): number {
  const leftRank = isCodexAcpAdapter(left) ? 0 : 1;
  const rightRank = isCodexAcpAdapter(right) ? 0 : 1;
  const rankDelta = leftRank - rightRank;
  if (rankDelta !== 0) return rankDelta;

  const orderDelta = left.sort_order - right.sort_order;
  if (orderDelta !== 0) return orderDelta;

  return left.name.localeCompare(right.name);
}

const AssistantSelectionArea: React.FC<AssistantSelectionAreaProps> = ({
  selectedAssistantId,
  assistants,
  localeKey,
  onSelectAssistant,
}) => {
  const { t } = useTranslation();
  const [moreVisible, setMoreVisible] = useState(false);
  const [search, setSearch] = useState('');
  const selectedId = selectedAssistantId || undefined;
  const enabledAssistants = useMemo(
    () => [...assistants].filter((assistant) => assistant.enabled !== false).sort(compareAssistantProviderTabs),
    [assistants]
  );
  const visibleAssistants = useMemo(() => {
    if (enabledAssistants.length <= 4 || !selectedId) {
      return enabledAssistants.slice(0, 4);
    }

    const selectedIndex = enabledAssistants.findIndex((assistant) => assistant.id === selectedId);
    if (selectedIndex < 0 || selectedIndex < 4) {
      return enabledAssistants.slice(0, 4);
    }

    return [...enabledAssistants.slice(0, 3), enabledAssistants[selectedIndex]];
  }, [enabledAssistants, selectedId]);
  const hasOverflow = enabledAssistants.length > visibleAssistants.length;
  const overflowAssistants = useMemo(() => {
    const visibleIds = new Set(visibleAssistants.map((assistant) => assistant.id));
    return enabledAssistants.filter((assistant) => !visibleIds.has(assistant.id));
  }, [enabledAssistants, visibleAssistants]);
  const filteredOverflowAssistants = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return overflowAssistants;
    return overflowAssistants.filter((assistant) => {
      const label = assistant.name_i18n?.[localeKey] || assistant.name;
      return label.toLowerCase().includes(query);
    });
  }, [localeKey, overflowAssistants, search]);

  if (enabledAssistants.length === 0) return null;

  const renderAssistantPill = (assistant: Assistant, testId: string) => {
    const avatar = resolveAssistantAvatar(assistant.avatar);
    const isSelected = selectedId === assistant.id;
    const label = resolveAssistantName(assistant, localeKey, assistant.name);

    return (
      <Button
        key={assistant.id}
        data-testid={testId}
        data-assistant-id={assistant.id}
        data-assistant-backend={assistantRuntimeKey(assistant)}
        data-assistant-selected={isSelected ? 'true' : 'false'}
        type='text'
        className={`!inline-flex !min-w-0 !h-auto !items-center !gap-6px !rounded-999px !px-12px !py-8px !text-13px transition-all ${
          isSelected
            ? `!border-solid font-600 ${styles.assistantSelectorSelected}`
            : `!border-none text-t-secondary opacity-75 hover:opacity-100 ${styles.assistantSelectorInactive}`
        }`}
        onClick={() => {
          onSelectAssistant(assistant.id);
          setMoreVisible(false);
        }}
      >
        <span className='inline-flex h-20px w-20px items-center justify-center overflow-hidden rounded-999px bg-fill-2'>
          {avatar.kind === 'image' ? (
            <img src={avatar.value} alt='' className='h-full w-full object-contain' />
          ) : avatar.kind === 'emoji' ? (
            <span className={styles.assistantCardEmoji}>{avatar.value}</span>
          ) : (
            <Robot theme='outline' size={14} />
          )}
        </span>
        <span className='max-w-180px truncate whitespace-nowrap'>{label}</span>
      </Button>
    );
  };

  const overflowDroplist = (
    <div
      className='min-w-240px rounded-12px border border-border-2 p-8px shadow-lg'
      style={{ background: 'var(--bg-base, #fff)' }}
    >
      <div className='mb-8px'>
        <Input
          size='small'
          value={search}
          onChange={setSearch}
          prefix={<Search theme='outline' size={14} />}
          placeholder={t('team.create.searchPlaceholder', { defaultValue: 'Search assistants...' })}
        />
      </div>
      <div className='flex max-h-260px flex-col gap-4px overflow-y-auto'>
        {filteredOverflowAssistants.map((assistant) => (
          <div key={assistant.id}>{renderAssistantPill(assistant, `assistant-overflow-${assistant.id}`)}</div>
        ))}
      </div>
    </div>
  );

  return (
    <div className='mt-18px mb-16px w-full'>
      <div className='flex w-full justify-center'>
        <div
          className={`inline-flex max-w-full items-center rounded-999px px-6px py-6px ${styles.assistantSelectorRail}`}
        >
          <div className='flex min-w-0 max-w-full items-center gap-6px'>
            {visibleAssistants.map((assistant) => renderAssistantPill(assistant, `preset-pill-${assistant.id}`))}
            {hasOverflow ? (
              <Dropdown
                trigger='click'
                position='bl'
                droplist={overflowDroplist}
                popupVisible={moreVisible}
                onVisibleChange={setMoreVisible}
              >
                <Button
                  data-testid='assistant-more-btn'
                  type='text'
                  className={`!ml-6px !inline-flex !h-34px !shrink-0 !items-center !gap-4px !rounded-999px !border-none !px-12px !py-8px !text-13px !text-t-secondary opacity-75 transition-opacity hover:opacity-100 ${styles.assistantSelectorInactive}`}
                >
                  <span>{t('common.more', { defaultValue: 'More' })}</span>
                  <Down theme='outline' size={14} />
                </Button>
              </Dropdown>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AssistantSelectionArea;
