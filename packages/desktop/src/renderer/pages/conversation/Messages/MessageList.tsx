/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import type { IConversationArtifact } from '@/common/adapter/ipcBridge';
import type { IMessageAcpToolCall, IMessageToolCall, IMessageToolGroup, TMessage } from '@/common/chat/chatLib';
import { useConversationContextSafe } from '@/renderer/hooks/context/ConversationContext';
import { useConversationRuntimeView } from '@/renderer/pages/conversation/runtime/useConversationRuntimeView';
import { iconColors } from '@/renderer/styles/colors';
import { CHAT_MESSAGE_JUMP_EVENT, type ChatMessageJumpDetail } from '@/renderer/utils/chat/chatMinimapEvents';
import { Image } from '@arco-design/web-react';
import { Brain, CheckOne, Code, Down, EditTwo, Shield, Terminal } from '@icon-park/react';
import MessageAcpPermission from '@renderer/pages/conversation/Messages/acp/MessageAcpPermission';
import MessagePermission from './components/MessagePermission';
import MessageAcpToolCall from '@renderer/pages/conversation/Messages/acp/MessageAcpToolCall';
import classNames from 'classnames';
import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso';
import { uuid } from '@renderer/utils/common';
import './messages.css';
import HOC from '@renderer/utils/ui/HOC';
import type { FileChangeInfo } from './MessageFileChanges';
import MessageFileChanges, { parseDiff } from './MessageFileChanges';
import { useConversationArtifacts } from './artifacts';
import {
  useLoadAnchorMessageWindow,
  useLoadPreviousMessagePage,
  useMessageList,
  useMessageListLoading,
  useMessagePaginationState,
} from './hooks';
import MessageAgentStatus from './components/MessageAgentStatus';
import MessagePlan from './components/MessagePlan';
import MessageTips from './components/MessageTips';
import MessageToolCall from './components/MessageToolCall';
import MessageToolGroup from './components/MessageToolGroup';
import MessageToolGroupSummary from './components/MessageToolGroupSummary';
import MessageCronTrigger from './components/MessageCronTrigger';
import MessageSkillSuggest from './components/MessageSkillSuggest';
import MessageText from './components/MessageText';
import MessageThinking from './components/MessageThinking';
import type { WriteFileResult } from './types';
import { useAutoScroll } from './useAutoScroll';
import { useAutoPreviewOfficeFiles } from '@/renderer/hooks/file/useAutoPreviewOfficeFiles';
import SelectionReplyButton from './components/SelectionReplyButton';

type IMessageVO =
  | TMessage
  | { type: 'file_summary'; id: string; diffs: FileChangeInfo[]; sourceMessageIds: string[]; created_at: number }
  | {
      type: 'tool_summary';
      id: string;
      messages: Array<IMessageToolGroup | IMessageAcpToolCall | IMessageToolCall>;
      sourceMessageIds: string[];
      created_at: number;
    };
type IArtifactVO = { type: 'artifact'; id: string; artifact: IConversationArtifact; created_at: number };
type IProcessedItem = IMessageVO | IArtifactVO;
type TimelineMeta = {
  label: string;
  tone: 'thinking' | 'command' | 'edit' | 'test' | 'permission' | 'followUp' | 'artifact';
  icon: React.ReactNode;
  time: string;
};

type ConversationLocationState = {
  targetMessageId?: string;
  fromConversationSearch?: boolean;
};

const getProcessedItemSourceMessageIds = (item: IProcessedItem): string[] => {
  if ('type' in item && item.type === 'artifact') {
    return [item.id];
  }
  if ('type' in item && item.type === 'tool_summary') {
    return item.sourceMessageIds;
  }
  if ('type' in item && item.type === 'file_summary') {
    return item.sourceMessageIds;
  }
  return 'id' in item ? [item.id] : [];
};

const matchesTargetMessage = (item: IProcessedItem, targetMessageId?: string): boolean => {
  if (!targetMessageId) {
    return false;
  }
  return getProcessedItemSourceMessageIds(item).includes(targetMessageId);
};

const getProcessedItemAnchorId = (item: IProcessedItem): string => {
  const sourceIds = getProcessedItemSourceMessageIds(item);
  return sourceIds[0] || ('id' in item ? item.id : uuid());
};

const getProcessedItemCreatedAt = (item: IProcessedItem): number => {
  if ('type' in item && ['file_summary', 'tool_summary', 'artifact'].includes(item.type)) {
    return item.created_at;
  }
  return item.created_at ?? 0;
};

const formatTimelineTime = (createdAt: number): string => {
  if (!createdAt) return '--:--';
  const timestamp = createdAt < 1_000_000_000_000 ? createdAt * 1000 : createdAt;
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '--:--';
  }
};

const highlightStyle: React.CSSProperties = {
  backgroundColor: 'var(--color-aou-1)',
  boxShadow: '0 0 0 1px var(--color-aou-6-brand) inset',
  borderRadius: '12px',
};

const getUnhandledMessageType = (_message: never): string => 'unknown';

// Image preview context
export const ImagePreviewContext = createContext<{ inPreviewGroup: boolean }>({ inPreviewGroup: false });

const MESSAGE_ROW_WIDTH_CLASS = 'w-[calc(100%-24px)] md:w-[calc(100%-48px)] xl:w-[calc(100%-64px)] max-w-none mx-auto';
const isJsdomTestEnvironment = typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom');

const MessageListSkeleton: React.FC = () => {
  const rows = [
    { align: 'left', bubbleWidth: '100%', lines: [72, 58, 64] },
    { align: 'right', bubbleWidth: '82%', lines: [54, 48] },
    { align: 'left', bubbleWidth: '100%', lines: [68, 76, 44] },
    { align: 'left', bubbleWidth: '100%', lines: [46, 52] },
    { align: 'right', bubbleWidth: '78%', lines: [60, 42, 36] },
    { align: 'left', bubbleWidth: '100%', lines: [74, 62] },
    { align: 'right', bubbleWidth: '84%', lines: [52, 66] },
    { align: 'left', bubbleWidth: '100%', lines: [64, 56, 40] },
    { align: 'right', bubbleWidth: '80%', lines: [58, 46] },
  ] as const;

  return (
    <div
      className='flex-1 h-full overflow-y-auto pb-10px box-border'
      data-testid='message-list-skeleton'
      style={{ minHeight: '100%' }}
    >
      <div className='min-h-full flex flex-col justify-between py-10px box-border'>
        {rows.map((row, index) => (
          <div
            key={index}
            className={classNames(`${MESSAGE_ROW_WIDTH_CLASS} min-w-0 flex items-start message-item px-8px m-t-10px`, {
              'justify-start': row.align === 'left',
              'justify-end': row.align === 'right',
            })}
          >
            <div
              className='flex-none min-w-0 rd-16px p-14px'
              style={{
                width: row.bubbleWidth,
                maxWidth: '100%',
                background: 'var(--color-fill-1)',
                border: '1px solid var(--color-border-2)',
              }}
            >
              <div className='flex flex-col gap-10px'>
                {row.lines.map((width, lineIndex) => (
                  <div
                    key={lineIndex}
                    className='h-12px rd-999px'
                    style={{
                      width: `${width}%`,
                      background:
                        'linear-gradient(90deg, var(--color-fill-2) 0%, var(--color-fill-3) 50%, var(--color-fill-2) 100%)',
                      backgroundSize: '200% 100%',
                      animation: 'message-list-skeleton-shimmer 1.4s ease-in-out infinite',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
      <style>{`
        @keyframes message-list-skeleton-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>
  );
};

const MessageItem: React.FC<{
  message: TMessage;
  highlighted?: boolean;
  showCopyRow?: boolean;
  suppressAutoScroll?: boolean;
}> = React.memo(
  HOC((props) => {
    const {
      message,
      highlighted,
      suppressAutoScroll = false,
    } = props as {
      message: TMessage;
      highlighted?: boolean;
      showCopyRow?: boolean;
      suppressAutoScroll?: boolean;
    };
    return (
      <div
        id={`message-${message.id}`}
        data-testid={`message-${message.type}-${message.position}`}
        data-message-type={message.type}
        data-message-position={message.position}
        className={classNames(
          `${MESSAGE_ROW_WIDTH_CLASS} min-w-0 flex items-start message-item [&>div]:max-w-full px-8px m-t-10px`,
          message.type,
          {
            'justify-center': message.position === 'center',
            'justify-end': message.position === 'right',
            'justify-start': message.position === 'left',
          }
        )}
        style={highlighted ? highlightStyle : undefined}
      >
        {props.children}
      </div>
    );
  })(
    ({
      message,
      showCopyRow,
      suppressAutoScroll = false,
    }: {
      message: TMessage;
      highlighted?: boolean;
      showCopyRow?: boolean;
      suppressAutoScroll?: boolean;
    }) => {
      const { t } = useTranslation();
      switch (message.type) {
        case 'text':
          return <MessageText message={message} showCopyRow={showCopyRow}></MessageText>;
        case 'tips':
          return <MessageTips message={message}></MessageTips>;
        case 'tool_call':
          return <MessageToolCall message={message}></MessageToolCall>;
        case 'tool_group':
          return <MessageToolGroup message={message}></MessageToolGroup>;
        case 'agent_status':
          return <MessageAgentStatus message={message}></MessageAgentStatus>;
        case 'permission':
          return <MessagePermission message={message}></MessagePermission>;
        case 'acp_permission':
          return <MessageAcpPermission message={message}></MessageAcpPermission>;
        case 'acp_tool_call':
          return <MessageAcpToolCall message={message}></MessageAcpToolCall>;
        case 'plan':
          return <MessagePlan message={message}></MessagePlan>;
        case 'thinking':
          return <MessageThinking message={message} suppressAutoScroll={suppressAutoScroll}></MessageThinking>;
        case 'available_commands':
          return null;
        default:
          return <div>{t('messages.unknownMessageType', { type: getUnhandledMessageType(message) })}</div>;
      }
    }
  ),
  (prev, next) =>
    prev.message.id === next.message.id &&
    prev.message.content === next.message.content &&
    prev.message.position === next.message.position &&
    prev.message.type === next.message.type &&
    prev.highlighted === next.highlighted &&
    prev.suppressAutoScroll === next.suppressAutoScroll &&
    prev.showCopyRow === next.showCopyRow
);

const MessageList: React.FC<{
  className?: string;
  emptySlot?: React.ReactNode;
  suppressStreamFollowOutput?: boolean;
}> = ({ emptySlot, suppressStreamFollowOutput = false }) => {
  const list = useMessageList();
  const isMessageListLoading = useMessageListLoading();
  const pagination = useMessagePaginationState();
  const artifacts = useConversationArtifacts();
  const conversationContext = useConversationContextSafe();
  const loadPreviousMessagePage = useLoadPreviousMessagePage(conversationContext?.conversation_id);
  const loadAnchorMessageWindow = useLoadAnchorMessageWindow(conversationContext?.conversation_id);
  useAutoPreviewOfficeFiles(conversationContext);
  // While the agent is still streaming, the in-progress turn's last text keeps
  // moving down, so we defer its copy/timestamp row until the turn finishes to
  // avoid the row flashing in and the layout reflowing mid-stream.
  const { isProcessing } = useConversationRuntimeView(conversationContext?.conversation_id ?? '');
  const { t } = useTranslation();
  const location = useLocation();
  const locationState = (location.state || {}) as ConversationLocationState;
  const targetMessageId = locationState.targetMessageId;
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | undefined>();
  const handledTargetKeyRef = useRef<string>('');
  const loadingTargetKeyRef = useRef<string>('');
  const scrollerElementRef = useRef<HTMLDivElement | null>(null);
  const contentElementRef = useRef<HTMLDivElement | null>(null);
  const virtuosoRef = useRef<VirtuosoHandle | null>(null);

  const getTimelineMeta = useCallback(
    (item: IProcessedItem): TimelineMeta => {
      const createdAt = getProcessedItemCreatedAt(item);
      if ('type' in item && item.type === 'file_summary') {
        return {
          label: t('messages.timeline.edit'),
          tone: 'edit',
          icon: <EditTwo theme='outline' size='14' />,
          time: formatTimelineTime(createdAt),
        };
      }
      if ('type' in item && item.type === 'tool_summary') {
        return {
          label: t('messages.timeline.command'),
          tone: 'command',
          icon: <Terminal theme='outline' size='14' />,
          time: formatTimelineTime(createdAt),
        };
      }
      if ('type' in item && item.type === 'artifact') {
        return {
          label: t('messages.timeline.artifact'),
          tone: 'artifact',
          icon: <Code theme='outline' size='14' />,
          time: formatTimelineTime(createdAt),
        };
      }

      const message = item as TMessage;
      if (message.type === 'thinking') {
        return {
          label: t('messages.timeline.thinking'),
          tone: 'thinking',
          icon: <Brain theme='outline' size='14' />,
          time: formatTimelineTime(createdAt),
        };
      }
      if (message.type === 'permission' || message.type === 'acp_permission') {
        return {
          label: t('messages.timeline.permission'),
          tone: 'permission',
          icon: <Shield theme='outline' size='14' />,
          time: formatTimelineTime(createdAt),
        };
      }
      if (message.type === 'agent_status' || message.type === 'tips') {
        return {
          label: t('messages.timeline.testResult'),
          tone: 'test',
          icon: <CheckOne theme='outline' size='14' />,
          time: formatTimelineTime(createdAt),
        };
      }
      return {
        label: t('messages.timeline.followUp'),
        tone: 'followUp',
        icon: <Code theme='outline' size='14' />,
        time: formatTimelineTime(createdAt),
      };
    },
    [t]
  );

  const renderTimelineFrame = useCallback(
    (item: IProcessedItem, content: React.ReactNode) => {
      const meta = getTimelineMeta(item);
      return (
        <div className={`message-timeline-row message-timeline-row--${meta.tone}`}>
          <div className='message-timeline-rail'>
            <span className='message-timeline-time'>{meta.time}</span>
            <span className='message-timeline-marker'>{meta.icon}</span>
          </div>
          <div className='message-timeline-body'>
            <div className='message-timeline-label'>{meta.label}</div>
            {content}
          </div>
        </div>
      );
    },
    [getTimelineMeta]
  );

  // Pre-process message list to group tool outputs into summary cards
  const processedList = useMemo(() => {
    const result: Array<IMessageVO> = [];
    let diffsChanges: FileChangeInfo[] = [];
    let diffsSourceMessageIds: string[] = [];
    let toolList: Array<IMessageToolGroup | IMessageAcpToolCall | IMessageToolCall> = [];
    let toolSourceMessageIds: string[] = [];

    const pushFileDffChanges = (changes: FileChangeInfo, sourceMessageId: string, created_at: number) => {
      if (!diffsChanges.length) {
        diffsSourceMessageIds = [];
        result.push({
          type: 'file_summary',
          id: `summary-${sourceMessageId}`,
          diffs: diffsChanges,
          sourceMessageIds: diffsSourceMessageIds,
          created_at,
        });
      }
      diffsChanges.push(changes);
      diffsSourceMessageIds.push(sourceMessageId);
      toolList = [];
      toolSourceMessageIds = [];
    };
    const pushToolList = (message: IMessageToolGroup | IMessageAcpToolCall | IMessageToolCall) => {
      if (!toolList.length) {
        toolSourceMessageIds = [];
        result.push({
          type: 'tool_summary',
          id: `tool-summary-${message.id}`,
          messages: toolList,
          sourceMessageIds: toolSourceMessageIds,
          created_at: message.created_at ?? 0,
        });
      }
      toolList.push(message);
      toolSourceMessageIds.push(message.id);
      diffsChanges = [];
      diffsSourceMessageIds = [];
    };

    for (let i = 0, len = list.length; i < len; i++) {
      const message = list[i];
      // Skip hidden and available_commands messages
      if (message.hidden) continue;
      if (message.type === 'available_commands') continue;
      if (message.type === 'tool_group') {
        if (message.content.length === 1) {
          const writeFileResults = message.content
            .filter(
              (item) =>
                item.name === 'WriteFile' &&
                item.result_display &&
                typeof item.result_display === 'object' &&
                'file_diff' in item.result_display
            )
            .map((item) => item.result_display as WriteFileResult);
          if (writeFileResults.length && writeFileResults[0].file_diff) {
            pushFileDffChanges(
              parseDiff(writeFileResults[0].file_diff, writeFileResults[0].file_name),
              message.id,
              message.created_at ?? 0
            );
            continue;
          }
        }
        pushToolList(message);
        continue;
      }
      if (message.type === 'acp_tool_call') {
        pushToolList(message);
        continue;
      }
      if (message.type === 'tool_call') {
        pushToolList(message);
        continue;
      }
      toolList = [];
      toolSourceMessageIds = [];
      diffsChanges = [];
      diffsSourceMessageIds = [];
      result.push(message);
    }
    const visibleArtifacts = artifacts
      .filter((artifact) => {
        if (artifact.kind === 'cron_trigger') return artifact.status === 'active';
        if (artifact.kind === 'skill_suggest') return artifact.status === 'pending';
        return false;
      })
      .map<IArtifactVO>((artifact) => ({
        type: 'artifact',
        id: artifact.id,
        artifact,
        created_at: artifact.created_at,
      }));

    return [...result, ...visibleArtifacts].toSorted(
      (a, b) => getProcessedItemCreatedAt(a) - getProcessedItemCreatedAt(b)
    );
  }, [artifacts, list]);

  // An AI reply can be split into several messages (thinking / multiple text /
  // tool blocks). The hover copy + timestamp row should appear once per turn,
  // after the turn's last text — not under every intermediate text block.
  // Collect the id of the last AI text in each turn; a turn runs until the next
  // user (right) message. Tool/file/artifact items don't end a turn and, per the
  // fallback strategy, the row stays on the turn's last text even when followed
  // by tool blocks. While the conversation is still streaming, the final turn's
  // row is withheld (it would otherwise appear then shift down as more text
  // streams in); earlier, already-finished turns always keep their row.
  const aiCopyRowTextIds = useMemo(() => {
    const ids = new Set<string>();
    let pendingTextId: string | undefined;
    let lastTurnTextId: string | undefined;
    const flush = () => {
      if (pendingTextId) ids.add(pendingTextId);
      pendingTextId = undefined;
    };
    for (const item of processedList) {
      if (
        'type' in item &&
        (item.type === 'file_summary' || item.type === 'tool_summary' || item.type === 'artifact')
      ) {
        continue;
      }
      const message = item as TMessage;
      if (message.position === 'right') {
        flush();
        continue;
      }
      if (message.type === 'text') {
        pendingTextId = message.id;
      }
    }
    lastTurnTextId = pendingTextId;
    flush();
    // The final turn is the one that may still be streaming; hide its row until done.
    if (isProcessing && lastTurnTextId) ids.delete(lastTurnTextId);
    return ids;
  }, [processedList, isProcessing]);

  // Use auto-scroll hook
  const {
    handleScrollerRef,
    handleContentRef,
    handleScroll,
    handleWheel,
    handlePointerDown,
    showScrollButton,
    scrollToBottom,
    scrollElementIntoView,
    hideScrollButton,
    isUserScrolled,
  } = useAutoScroll({
    messages: list,
    itemCount: processedList.length,
    suppressAutoFollowOutput: suppressStreamFollowOutput,
  });

  const setScrollerRef = useCallback(
    (element: HTMLDivElement | null) => {
      scrollerElementRef.current = element;
      handleScrollerRef(element);
    },
    [handleScrollerRef]
  );

  const setContentRef = useCallback(
    (element: HTMLDivElement | null) => {
      contentElementRef.current = element;
      handleContentRef(element);
    },
    [handleContentRef]
  );

  const handleMessageListScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => handleScroll(event),
    [handleScroll]
  );

  const handlePlainMessageListScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      handleScroll(event);
      const scroller = event.currentTarget;
      if (!pagination.hasMoreBefore || pagination.isLoadingBefore || scroller.scrollTop > 160) {
        return;
      }

      const previousHeight = contentElementRef.current?.scrollHeight ?? 0;
      void loadPreviousMessagePage().then((loaded) => {
        if (!loaded) return;
        requestAnimationFrame(() => {
          const nextHeight = contentElementRef.current?.scrollHeight ?? previousHeight;
          scroller.scrollTop += nextHeight - previousHeight;
        });
      });
    },
    [handleScroll, loadPreviousMessagePage, pagination.hasMoreBefore, pagination.isLoadingBefore]
  );

  const handleStartReached = useCallback(() => {
    if (!pagination.hasMoreBefore || pagination.isLoadingBefore) {
      return;
    }
    void loadPreviousMessagePage();
  }, [loadPreviousMessagePage, pagination.hasMoreBefore, pagination.isLoadingBefore]);

  useEffect(() => {
    if (!targetMessageId || processedList.length === 0) {
      return;
    }

    const targetKey = `${location.key}:${targetMessageId}`;
    if (handledTargetKeyRef.current === targetKey) {
      return;
    }

    const targetIndex = processedList.findIndex((item) => matchesTargetMessage(item, targetMessageId));
    if (targetIndex === -1) {
      if (loadingTargetKeyRef.current !== targetKey) {
        loadingTargetKeyRef.current = targetKey;
        void loadAnchorMessageWindow(targetMessageId).then((loaded) => {
          if (!loaded) {
            loadingTargetKeyRef.current = '';
          }
        });
      }
      return;
    }

    handledTargetKeyRef.current = targetKey;
    loadingTargetKeyRef.current = '';
    setHighlightedMessageId(targetMessageId);
    hideScrollButton();

    requestAnimationFrame(() => {
      virtuosoRef.current?.scrollToIndex({
        index: targetIndex,
        align: 'center',
        behavior: 'smooth',
      });
    });

    const timer = window.setTimeout(() => {
      setHighlightedMessageId((current) => (current === targetMessageId ? undefined : current));
    }, 2400);

    return () => window.clearTimeout(timer);
  }, [hideScrollButton, loadAnchorMessageWindow, location.key, processedList, scrollElementIntoView, targetMessageId]);

  useEffect(() => {
    const handleMessageJump = (event: Event) => {
      const detail = (event as CustomEvent<ChatMessageJumpDetail>).detail;
      if (!detail || !detail.conversation_id) return;
      if (!conversationContext?.conversation_id || detail.conversation_id !== conversationContext.conversation_id)
        return;

      const targetIndex = processedList.findIndex((item) => {
        if (
          (item as { type?: string }).type === 'file_summary' ||
          (item as { type?: string }).type === 'tool_summary' ||
          (item as { type?: string }).type === 'artifact'
        ) {
          return false;
        }
        const message = item as TMessage;
        if (detail.messageId && message.id === detail.messageId) return true;
        if (detail.msgId && message.msg_id === detail.msgId) return true;
        return false;
      });
      if (targetIndex < 0) {
        const anchorMessageId = detail.messageId;
        if (!anchorMessageId) return;
        void loadAnchorMessageWindow(anchorMessageId).then((loaded) => {
          if (!loaded) return;
          setHighlightedMessageId(anchorMessageId);
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const nextTargetIndex = processedList.findIndex((item) => matchesTargetMessage(item, anchorMessageId));
              if (nextTargetIndex >= 0) {
                virtuosoRef.current?.scrollToIndex({
                  index: nextTargetIndex,
                  align: detail.align === 'center' ? 'center' : 'start',
                  behavior: detail.behavior || 'smooth',
                });
                return;
              }
              const targetElement = document.getElementById(`message-${anchorMessageId}`);
              scrollElementIntoView(targetElement, {
                block: detail.align || 'start',
                behavior: detail.behavior || 'smooth',
              });
            });
          });
        });
        return;
      }

      hideScrollButton();
      requestAnimationFrame(() => {
        virtuosoRef.current?.scrollToIndex({
          index: targetIndex,
          align: detail.align === 'center' ? 'center' : 'start',
          behavior: detail.behavior || 'smooth',
        });
      });
    };

    window.addEventListener(CHAT_MESSAGE_JUMP_EVENT, handleMessageJump);
    return () => {
      window.removeEventListener(CHAT_MESSAGE_JUMP_EVENT, handleMessageJump);
    };
  }, [
    conversationContext?.conversation_id,
    hideScrollButton,
    loadAnchorMessageWindow,
    processedList,
    scrollElementIntoView,
  ]);

  const VirtuosoList = useMemo(() => {
    const List = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>((props, ref) => {
      const setListRef = (node: HTMLDivElement | null) => {
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
        setContentRef(node);
      };
      return (
        <div
          {...props}
          ref={setListRef}
          data-testid='message-list-content'
          className={classNames('message-list-content', props.className)}
          style={{ ...props.style, overflowAnchor: 'none' }}
        />
      );
    });
    List.displayName = 'MessageVirtuosoList';
    return List;
  }, [setContentRef]);

  // Click scroll button
  const handleScrollButtonClick = () => {
    hideScrollButton();
    scrollToBottom('smooth');
  };

  const renderItem = (_index: number, item: (typeof processedList)[0]) => {
    const highlighted = matchesTargetMessage(item, highlightedMessageId);
    if ('type' in item && item.type === 'artifact') {
      return (
        <>
          {renderTimelineFrame(
            item,
            <div
              key={item.id}
              id={`message-${getProcessedItemAnchorId(item)}`}
              data-conversation-artifact-kind={item.artifact.kind}
              data-testid={`conversation-artifact-${item.artifact.kind}`}
              className={`${MESSAGE_ROW_WIDTH_CLASS} min-w-0 message-item px-8px m-t-10px`}
              style={highlighted ? highlightStyle : undefined}
            >
              {item.artifact.kind === 'cron_trigger' ? (
                <MessageCronTrigger artifact={item.artifact} />
              ) : (
                <MessageSkillSuggest artifact={item.artifact} />
              )}
            </div>
          )}
        </>
      );
    }
    if ('type' in item && ['file_summary', 'tool_summary'].includes(item.type)) {
      return (
        <>
          {renderTimelineFrame(
            item,
            <div
              key={item.id}
              id={`message-${getProcessedItemAnchorId(item)}`}
              className={`${MESSAGE_ROW_WIDTH_CLASS} min-w-0 message-item px-8px m-t-10px ${item.type}`}
              style={highlighted ? highlightStyle : undefined}
            >
              {item.type === 'file_summary' && <MessageFileChanges diffsChanges={item.diffs} />}
              {item.type === 'tool_summary' && (
                <MessageToolGroupSummary messages={item.messages}></MessageToolGroupSummary>
              )}
            </div>
          )}
        </>
      );
    }
    const message = item as TMessage;
    // User messages keep their own copy row; AI text only shows it at the turn end.
    const showCopyRow = message.position !== 'left' || message.type !== 'text' || aiCopyRowTextIds.has(message.id);
    const messageNode = (
      <MessageItem
        message={message}
        key={message.id}
        highlighted={highlighted}
        showCopyRow={showCopyRow}
        suppressAutoScroll={suppressStreamFollowOutput}
      ></MessageItem>
    );
    return message.position === 'right' ? messageNode : renderTimelineFrame(item, messageNode);
  };

  if (processedList.length === 0 && isMessageListLoading) {
    return <MessageListSkeleton />;
  }

  if (processedList.length === 0 && emptySlot) {
    return <div className='relative flex-1 h-full flex items-center justify-center'>{emptySlot}</div>;
  }

  return (
    <div className='relative flex-1 h-full'>
      {/* Use PreviewGroup to wrap all messages for cross-message image preview */}
      <Image.PreviewGroup actionsLayout={['zoomIn', 'zoomOut', 'originalSize', 'rotateLeft', 'rotateRight']}>
        <ImagePreviewContext.Provider value={{ inPreviewGroup: true }}>
          {isJsdomTestEnvironment ? (
            <div
              ref={setScrollerRef}
              data-testid='message-list-scroller'
              className='message-list-scroller flex-1 h-full overflow-y-auto pb-10px box-border -mx-20px px-20px'
              style={{ overflowAnchor: 'none' }}
              onPointerDown={handlePointerDown}
              onScroll={handlePlainMessageListScroll}
              onWheel={handleWheel}
            >
              <div
                ref={setContentRef}
                data-testid='message-list-content'
                className='message-list-content'
                style={{ overflowAnchor: 'none' }}
              >
                <div className='h-10px' />
                {processedList.map((item, index) => (
                  <React.Fragment key={getProcessedItemAnchorId(item) || index}>
                    {renderItem(index, item)}
                  </React.Fragment>
                ))}
                <div className='h-20px' />
              </div>
            </div>
          ) : (
            <Virtuoso
              ref={virtuosoRef}
              data-testid='message-list-scroller'
              data={processedList}
              // Break out of the parent's 20px horizontal padding so the scrollbar hugs the
              // window edge, while re-applying that padding inside to keep message content inset.
              className='message-list-scroller flex-1 h-full overflow-y-auto pb-10px box-border -mx-20px px-20px'
              style={{ overflowAnchor: 'none' }}
              scrollerRef={(element) => setScrollerRef(element as HTMLDivElement | null)}
              components={{
                Header: () => <div className='h-10px' />,
                Footer: () => <div className='h-20px' />,
                List: VirtuosoList,
              }}
              computeItemKey={(index, item) => getProcessedItemAnchorId(item) || index}
              increaseViewportBy={{ top: 800, bottom: 1200 }}
              atBottomThreshold={96}
              followOutput={isProcessing && !suppressStreamFollowOutput && !isUserScrolled() ? 'smooth' : false}
              startReached={handleStartReached}
              itemContent={renderItem}
              onPointerDown={handlePointerDown}
              onScroll={handleMessageListScroll}
              onWheel={handleWheel}
            />
          )}
        </ImagePreviewContext.Provider>
      </Image.PreviewGroup>

      {showScrollButton && (
        <>
          {/* Gradient mask */}
          <div className='message-list-bottom-fade absolute bottom-0 left-0 right-0 h-100px pointer-events-none' />
          {/* Scroll button */}
          <div className='absolute bottom-20px left-50% transform -translate-x-50% z-100'>
            <div
              className='scroll-to-bottom-btn flex items-center justify-center w-36px h-36px rd-full cursor-pointer'
              onClick={handleScrollButtonClick}
              title={t('messages.scrollToBottom')}
              style={{ lineHeight: 0 }}
            >
              <Down theme='filled' size='18' fill={iconColors.secondary} style={{ display: 'block' }} />
            </div>
          </div>
        </>
      )}

      <SelectionReplyButton messages={list} />
    </div>
  );
};

export default MessageList;
