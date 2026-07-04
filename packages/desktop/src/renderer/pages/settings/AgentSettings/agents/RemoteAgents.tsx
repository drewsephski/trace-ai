/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { ipcBridge } from '@/common';
import type { RemoteAgentConfig, RemoteAgentInput } from '@/common/types/agent/remoteAgentTypes';
import { parseError } from '@/common/utils';
import AionModal from '@/renderer/components/base/AionModal';
import {
  Alert,
  Button,
  Empty,
  Form,
  Input,
  Message,
  Modal,
  Select,
  Switch,
  Tag,
  Typography,
} from '@arco-design/web-react';
import { Delete, Edit, LinkTwo, Refresh } from '@icon-park/react';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';

type RemoteAgentDraft = {
  name: string;
  url: string;
  auth_type: 'none' | 'bearer';
  auth_token: string;
  description: string;
  allow_insecure: boolean;
};

const createEmptyDraft = (): RemoteAgentDraft => ({
  name: '',
  url: '',
  auth_type: 'none',
  auth_token: '',
  description: '',
  allow_insecure: false,
});

const toDraft = (agent: RemoteAgentConfig): RemoteAgentDraft => ({
  name: agent.name,
  url: agent.url,
  auth_type: agent.auth_type === 'bearer' ? 'bearer' : 'none',
  auth_token: agent.auth_token ?? '',
  description: agent.description ?? '',
  allow_insecure: agent.allow_insecure === true,
});

const toInput = (draft: RemoteAgentDraft): RemoteAgentInput => ({
  name: draft.name.trim(),
  protocol: 'openclaw',
  url: draft.url.trim(),
  auth_type: draft.auth_type,
  auth_token: draft.auth_type === 'bearer' ? draft.auth_token.trim() : undefined,
  description: draft.description.trim() || undefined,
  allow_insecure: draft.allow_insecure,
});

const formatLastConnected = (timestamp?: number): string | null => {
  if (!timestamp) return null;
  const value = timestamp > 10_000_000_000 ? timestamp : timestamp * 1000;
  return new Date(value).toLocaleString();
};

export const RemoteAgents: React.FC = () => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<RemoteAgentDraft>(() => createEmptyDraft());
  const [editingAgent, setEditingAgent] = useState<RemoteAgentConfig | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingAgentId, setTestingAgentId] = useState<string | null>(null);

  const {
    data: agents = [],
    isLoading,
    mutate,
  } = useSWR('remote-agents.list', () => ipcBridge.remoteAgent.list.invoke(), {
    revalidateOnFocus: false,
  });

  const openCreate = useCallback(() => {
    setEditingAgent(null);
    setDraft(createEmptyDraft());
    setModalVisible(true);
  }, []);

  const openEdit = useCallback((agent: RemoteAgentConfig) => {
    setEditingAgent(agent);
    setDraft(toDraft(agent));
    setModalVisible(true);
  }, []);

  const closeModal = useCallback(() => {
    if (saving || testing) return;
    setModalVisible(false);
    setEditingAgent(null);
    setDraft(createEmptyDraft());
  }, [saving, testing]);

  const validateDraft = useCallback((): boolean => {
    if (!draft.name.trim()) {
      Message.warning(t('settings.remoteAgent.nameRequired'));
      return false;
    }
    if (!draft.url.trim()) {
      Message.warning(t('settings.remoteAgent.urlRequired'));
      return false;
    }
    if (draft.auth_type === 'bearer' && !draft.auth_token.trim()) {
      Message.warning(t('settings.remoteAgent.tokenRequired'));
      return false;
    }
    return true;
  }, [draft.auth_token, draft.auth_type, draft.name, draft.url, t]);

  const handleSave = useCallback(async () => {
    if (!validateDraft()) return;
    setSaving(true);
    try {
      const input = toInput(draft);
      const savedAgent = editingAgent
        ? await ipcBridge.remoteAgent.update.invoke({ id: editingAgent.id, updates: input }).then(() => editingAgent)
        : await ipcBridge.remoteAgent.create.invoke(input);
      const handshake = await ipcBridge.remoteAgent.handshake.invoke({ id: savedAgent.id });
      if (handshake.status === 'error') {
        Message.error(handshake.error || t('settings.remoteAgent.testFailed', { error: 'Handshake failed' }));
        return;
      }
      if (handshake.status === 'pending_approval') {
        Message.info(t('settings.remoteAgent.pendingApproval'));
      } else {
        Message.success(editingAgent ? t('settings.remoteAgent.updated') : t('settings.remoteAgent.created'));
      }
      await mutate();
      closeModal();
    } catch (error) {
      console.error('save remote agent failed:', error);
      Message.error(parseError(error));
    } finally {
      setSaving(false);
    }
  }, [closeModal, draft, editingAgent, mutate, t, validateDraft]);

  const handleTestDraft = useCallback(async () => {
    if (!validateDraft()) return;
    setTesting(true);
    try {
      const result = await ipcBridge.remoteAgent.testConnection.invoke({
        url: draft.url.trim(),
        auth_type: draft.auth_type,
        auth_token: draft.auth_type === 'bearer' ? draft.auth_token.trim() : undefined,
        allow_insecure: draft.allow_insecure,
      });
      if (result.success) {
        Message.success(t('settings.remoteAgent.testSuccess'));
      } else {
        Message.error(t('settings.remoteAgent.testFailed', { error: result.error || 'Unknown error' }));
      }
    } catch (error) {
      console.error('test remote agent failed:', error);
      Message.error(t('settings.remoteAgent.testError', { error: parseError(error) }));
    } finally {
      setTesting(false);
    }
  }, [draft.allow_insecure, draft.auth_token, draft.auth_type, draft.url, t, validateDraft]);

  const handleTestExisting = useCallback(
    async (agent: RemoteAgentConfig) => {
      setTestingAgentId(agent.id);
      try {
        const result = await ipcBridge.remoteAgent.testConnection.invoke({
          url: agent.url,
          auth_type: agent.auth_type,
          auth_token: agent.auth_token,
          allow_insecure: agent.allow_insecure,
        });
        if (result.success) {
          Message.success(t('settings.remoteAgent.testSuccess'));
        } else {
          Message.error(t('settings.remoteAgent.testFailed', { error: result.error || 'Unknown error' }));
        }
      } catch (error) {
        console.error('test remote agent failed:', error);
        Message.error(t('settings.remoteAgent.testError', { error: parseError(error) }));
      } finally {
        setTestingAgentId(null);
      }
    },
    [t]
  );

  const handleDelete = useCallback(
    (agent: RemoteAgentConfig) => {
      Modal.confirm({
        title: t('settings.remoteAgent.deleteConfirm'),
        content: t('settings.remoteAgent.deleteConfirmContent', { name: agent.name }),
        okButtonProps: { status: 'danger' },
        onOk: async () => {
          await ipcBridge.remoteAgent.delete.invoke({ id: agent.id });
          Message.success(t('settings.remoteAgent.deleted'));
          await mutate();
        },
      });
    },
    [mutate, t]
  );

  const sortedAgents = useMemo(() => {
    return [...agents].toSorted((left, right) => left.name.localeCompare(right.name));
  }, [agents]);

  return (
    <div data-testid='remote-agent-management-page' className='flex flex-col gap-8px px-16px py-16px'>
      <div className='flex items-start justify-between gap-12px'>
        <div className='min-w-0'>
          <h3 className='m-0 text-14px font-600 leading-[1.2] text-t-primary'>
            {t('settings.agentManagement.remoteAgents')}
          </h3>
          <p className='mt-4px mb-0 text-12px text-t-tertiary leading-18px'>
            {t('settings.agentManagement.remoteAgentsDescription')}
          </p>
        </div>
        <Button size='small' type='primary' icon={<LinkTwo theme='outline' />} onClick={openCreate}>
          {t('settings.agentManagement.connectRemoteAgent')}
        </Button>
      </div>

      <div className='flex flex-col gap-8px rounded-12px border border-border-2 bg-2 p-8px md:rounded-16px md:p-10px'>
        {sortedAgents.length === 0 ? (
          <Empty
            className='py-16px'
            description={isLoading ? t('settings.agentManagement.refreshingStatuses') : t('settings.remoteAgent.empty')}
          />
        ) : (
          sortedAgents.map((agent) => (
            <div
              key={agent.id}
              className='flex items-center justify-between gap-12px rounded-10px border border-border-1 bg-1 px-12px py-10px'
            >
              <div className='min-w-0 flex-1'>
                <div className='flex items-center gap-8px min-w-0'>
                  <Typography.Text className='text-13px font-600 text-t-primary truncate'>{agent.name}</Typography.Text>
                  <Tag
                    size='small'
                    color={agent.status === 'connected' ? 'green' : agent.status === 'error' ? 'red' : 'gray'}
                  >
                    {agent.status || 'unknown'}
                  </Tag>
                </div>
                <div className='mt-2px text-12px text-t-tertiary truncate'>{agent.url}</div>
                {agent.description ? (
                  <div className='mt-2px text-12px text-t-secondary truncate'>{agent.description}</div>
                ) : null}
                {formatLastConnected(agent.last_connected_at) ? (
                  <div className='mt-2px text-11px text-t-tertiary'>{formatLastConnected(agent.last_connected_at)}</div>
                ) : null}
              </div>
              <div className='flex items-center gap-6px shrink-0'>
                <Button
                  size='mini'
                  type='secondary'
                  icon={<Refresh theme='outline' />}
                  loading={testingAgentId === agent.id}
                  onClick={() => void handleTestExisting(agent)}
                >
                  {t('settings.remoteAgent.testConnection')}
                </Button>
                <Button size='mini' type='secondary' icon={<Edit theme='outline' />} onClick={() => openEdit(agent)}>
                  {t('common.edit')}
                </Button>
                <Button
                  size='mini'
                  status='danger'
                  type='secondary'
                  icon={<Delete theme='outline' />}
                  onClick={() => handleDelete(agent)}
                >
                  {t('common.delete')}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <AionModal
        visible={modalVisible}
        onCancel={closeModal}
        header={{
          title: editingAgent ? t('settings.remoteAgent.editTitle') : t('settings.remoteAgent.addTitle'),
          showClose: true,
        }}
        footer={null}
        style={{ maxWidth: '92vw', width: 520, borderRadius: 16 }}
        contentStyle={{ background: 'var(--dialog-fill-0)', borderRadius: 16, padding: '20px 24px 16px' }}
      >
        <Form layout='vertical'>
          <Alert type='info' content={t('settings.agentManagement.remoteAgentsDescription')} className='mb-16px' />
          <Form.Item label={t('settings.remoteAgent.name')} required>
            <Input
              value={draft.name}
              placeholder={t('settings.remoteAgent.namePlaceholder')}
              onChange={(name) => setDraft((current) => ({ ...current, name }))}
            />
          </Form.Item>
          <Form.Item label={t('settings.remoteAgent.url')} required>
            <Input
              value={draft.url}
              placeholder='wss://example.local:25808'
              onChange={(url) => setDraft((current) => ({ ...current, url }))}
            />
          </Form.Item>
          <Form.Item label={t('settings.remoteAgent.authType')}>
            <Select
              value={draft.auth_type}
              onChange={(auth_type) => setDraft((current) => ({ ...current, auth_type }))}
              options={[
                { label: t('settings.remoteAgent.authNone'), value: 'none' },
                { label: t('settings.remoteAgent.authBearer'), value: 'bearer' },
              ]}
            />
          </Form.Item>
          {draft.auth_type === 'bearer' ? (
            <Form.Item label={t('settings.remoteAgent.authToken')} required>
              <Input.Password
                value={draft.auth_token}
                placeholder={t('settings.remoteAgent.tokenPlaceholder')}
                onChange={(auth_token) => setDraft((current) => ({ ...current, auth_token }))}
              />
            </Form.Item>
          ) : null}
          <Form.Item label={t('settings.remoteAgent.description')}>
            <Input.TextArea
              value={draft.description}
              placeholder={t('settings.remoteAgent.descriptionPlaceholder')}
              autoSize={{ minRows: 2, maxRows: 4 }}
              onChange={(description) => setDraft((current) => ({ ...current, description }))}
            />
          </Form.Item>
          <Form.Item label={t('settings.remoteAgent.allowInsecure')}>
            <div className='flex items-center justify-between gap-12px'>
              <Typography.Text type='secondary' className='text-12px'>
                {t('settings.remoteAgent.allowInsecureHint')}
              </Typography.Text>
              <Switch
                checked={draft.allow_insecure}
                onChange={(allow_insecure) => setDraft((current) => ({ ...current, allow_insecure }))}
              />
            </div>
          </Form.Item>
          <div className='flex justify-end gap-8px pt-8px'>
            <Button type='secondary' disabled={saving || testing} onClick={closeModal}>
              {t('settings.remoteAgent.cancel')}
            </Button>
            <Button type='secondary' loading={testing} disabled={saving} onClick={() => void handleTestDraft()}>
              {t('settings.remoteAgent.testConnection')}
            </Button>
            <Button type='primary' loading={saving} disabled={testing} onClick={() => void handleSave()}>
              {saving ? t('settings.remoteAgent.handshaking') : t('settings.remoteAgent.save')}
            </Button>
          </div>
        </Form>
      </AionModal>
    </div>
  );
};
