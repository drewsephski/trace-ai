/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { ipcBridge } from '@/common';
import { mutate } from 'swr';
import useSWR from 'swr';

export type AvailableSkill = Awaited<ReturnType<typeof ipcBridge.fs.listAvailableSkills.invoke>>[number];

export const AVAILABLE_SKILLS_SWR_KEY = 'skills.available';

export const useAvailableSkills = (enabled = true) => {
  return useSWR(enabled ? AVAILABLE_SKILLS_SWR_KEY : null, () => ipcBridge.fs.listAvailableSkills.invoke(), {
    revalidateOnFocus: false,
  });
};

export const invalidateAvailableSkills = async (): Promise<void> => {
  await Promise.all([mutate(AVAILABLE_SKILLS_SWR_KEY), mutate('skills-index')]);
};
