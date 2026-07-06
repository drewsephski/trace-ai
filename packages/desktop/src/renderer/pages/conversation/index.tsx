import { ipcBridge } from '@/common';
import { Message, Spin } from '@arco-design/web-react';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import useSWR from 'swr';
import ChatConversation from './components/ChatConversation';
import { usePreviewContext } from '@/renderer/pages/conversation/Preview';
import { useAutoTitle } from '@/renderer/hooks/chat/useAutoTitle';
import { getConversationOrNull } from '@/renderer/pages/conversation/utils/conversationCache';

const ChatConversationIndex: React.FC = () => {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { closePreview } = usePreviewContext();
  const { syncTitleFromHistory } = useAutoTitle();
  const previousConversationIdRef = useRef<string | undefined>(undefined);
  const notFoundHandledIdRef = useRef<string | undefined>(undefined);
  const suppressNotFoundTimeoutRef = useRef<number | null>(null);
  const loadErrorHandledIdRef = useRef<string | undefined>(undefined);
  const defaultConversationTitle = t('conversation.welcome.newConversation');
  const location = useLocation();

  useEffect(() => {
    if (!id) return;

    // 切换会话时自动关闭预览面板，避免跨会话残留
    // Close preview on every conversation change, including initial mount
    // (component may remount via React Router, resetting the ref to undefined)
    if (previousConversationIdRef.current !== id) {
      closePreview();
    }

    previousConversationIdRef.current = id;
  }, [id, closePreview]);

  const { data, error, isLoading, isValidating, mutate } = useSWR(id ? `conversation/${id}` : null, () => {
    return getConversationOrNull(id!);
  });

  useEffect(() => {
    if (!id) return;

    return ipcBridge.conversation.listChanged.on((event) => {
      if (event.conversation_id !== id || (event.action !== 'updated' && event.action !== 'created')) {
        return;
      }

      void mutate();
    });
  }, [id, mutate]);

  useEffect(() => {
    if (!data || data.name !== defaultConversationTitle) {
      return;
    }

    void syncTitleFromHistory(data.id);
  }, [data, defaultConversationTitle, syncTitleFromHistory]);

  // 会话不存在（例如从历史栈回到已删除会话）时，提示并替换路由到首页，
  // 避免渲染空骨架。每个 id 只触发一次。
  // Conversation does not exist (e.g. navigating back to a deleted one via
  // browser history): show a toast and replace the route with home, so we
  // don't render an empty skeleton. Fire at most once per id.
  useEffect(() => {
    if (suppressNotFoundTimeoutRef.current) {
      clearTimeout(suppressNotFoundTimeoutRef.current);
      suppressNotFoundTimeoutRef.current = null;
    }

    if (!id || isLoading || isValidating || data || error || notFoundHandledIdRef.current === id) {
      return;
    }

    suppressNotFoundTimeoutRef.current = window.setTimeout(async () => {
      if (
        !id ||
        location.pathname !== '/conversation/' + id ||
        isLoading ||
        isValidating ||
        data ||
        error ||
        notFoundHandledIdRef.current === id
      ) {
        return;
      }

      try {
        const revalidatedConversation = await mutate();
        if (revalidatedConversation) {
          return;
        }

        notFoundHandledIdRef.current = id;
        Message.warning(t('conversation.notFound'));
        navigate('/', { replace: true });
      } catch (error) {
        console.error('[conversation] Failed to revalidate missing conversation:', error);
      }
    }, 500);

    return () => {
      if (!suppressNotFoundTimeoutRef.current) {
        return;
      }
      clearTimeout(suppressNotFoundTimeoutRef.current);
      suppressNotFoundTimeoutRef.current = null;
    };
  }, [error, id, isLoading, isValidating, data, mutate, navigate, t, location.pathname]);

  useEffect(() => {
    if (!id || isLoading || !error || loadErrorHandledIdRef.current === id) return;
    loadErrorHandledIdRef.current = id;
    console.error('[conversation] Failed to load conversation route:', error);
    Message.error(t('common.unknownError'));
    navigate('/', { replace: true });
  }, [id, isLoading, error, navigate, t]);

  if (isLoading) return <Spin loading></Spin>;
  return <ChatConversation conversation={data ?? undefined}></ChatConversation>;
};

export default ChatConversationIndex;
