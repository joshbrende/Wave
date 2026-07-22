'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServerApiClient } from './auth';

export type ActionState = {
  error?: string;
  success?: string;
};

function revalidateAdminPaths() {
  revalidatePath('/dashboard');
  revalidatePath('/commission');
  revalidatePath('/charts');
  revalidatePath('/claims');
  revalidatePath('/partners');
}

export async function createCampaignAction(
  _prev: ActionState | undefined,
  formData: FormData,
): Promise<ActionState> {
  const trackId = String(formData.get('trackId') ?? '').trim();
  const votingClosesAt = String(formData.get('votingClosesAt') ?? '').trim();
  const shortlist = [0, 1, 2, 3, 4]
    .map((index) => {
      const displayName = String(formData.get(`shortlist${index}`) ?? '').trim();
      if (!displayName) return null;
      return {
        displayName,
        sortOrder: index,
        preCommitted: formData.get(`preCommitted${index}`) === 'on',
      };
    })
    .filter((entry): entry is { displayName: string; sortOrder: number; preCommitted: boolean } =>
      Boolean(entry),
    );

  if (!trackId) {
    return { error: 'Track ID is required.' };
  }

  if (shortlist.length < 3 || shortlist.length > 5) {
    return { error: 'Provide 3 to 5 shortlist artist names.' };
  }

  let campaignId: string;

  try {
    const api = await createServerApiClient();
    const campaign = await api<{ id: string }>('/v1/admin/commission/campaigns', {
      method: 'POST',
      body: JSON.stringify({
        trackId,
        shortlist,
        ...(votingClosesAt ? { votingClosesAt: new Date(votingClosesAt).toISOString() } : {}),
      }),
    });
    campaignId = campaign.id;
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to create campaign.',
    };
  }

  revalidateAdminPaths();
  redirect(`/commission/${campaignId}`);
}

export async function closeCampaignAction(campaignId: string): Promise<ActionState> {
  try {
    const api = await createServerApiClient();
    await api(`/v1/admin/commission/campaigns/${campaignId}/close`, { method: 'POST' });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to close campaign.',
    };
  }

  revalidatePath(`/commission/${campaignId}`);
  revalidateAdminPaths();
  return { success: 'Voting closed and winner confirmed.' };
}

export async function declineWinnerAction(campaignId: string): Promise<ActionState> {
  try {
    const api = await createServerApiClient();
    await api(`/v1/admin/commission/campaigns/${campaignId}/decline`, { method: 'POST' });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to decline winner.',
    };
  }

  revalidatePath(`/commission/${campaignId}`);
  revalidateAdminPaths();
  return { success: 'Winner declined; next offer applied or campaign voided.' };
}

export async function startProductionAction(campaignId: string): Promise<ActionState> {
  try {
    const api = await createServerApiClient();
    await api(`/v1/admin/commission/campaigns/${campaignId}/start-production`, {
      method: 'POST',
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to start production.',
    };
  }

  revalidatePath(`/commission/${campaignId}`);
  revalidateAdminPaths();
  return { success: 'Campaign marked in production.' };
}

export async function voidCampaignAction(campaignId: string): Promise<ActionState> {
  try {
    const api = await createServerApiClient();
    await api(`/v1/admin/commission/campaigns/${campaignId}/void`, { method: 'POST' });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to void campaign.',
    };
  }

  revalidatePath(`/commission/${campaignId}`);
  revalidateAdminPaths();
  return { success: 'Campaign voided; pending boosts cancelled / refunds recorded.' };
}

export async function inviteShortlistAction(
  campaignId: string,
  entryId: string,
): Promise<ActionState> {
  try {
    const api = await createServerApiClient();
    await api(
      `/v1/admin/commission/campaigns/${campaignId}/shortlist/${entryId}/invite`,
      { method: 'POST' },
    );
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to mark invited.',
    };
  }

  revalidatePath(`/commission/${campaignId}`);
  return { success: 'Marked as invited (outreach logged in admin).' };
}

export async function togglePreCommitAction(
  campaignId: string,
  entryId: string,
  preCommitted: boolean,
): Promise<ActionState> {
  try {
    const api = await createServerApiClient();
    await api(
      `/v1/admin/commission/campaigns/${campaignId}/shortlist/${entryId}/pre-commit`,
      {
        method: 'POST',
        body: JSON.stringify({ preCommitted }),
      },
    );
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to update pre-commit.',
    };
  }

  revalidatePath(`/commission/${campaignId}`);
  return {
    success: preCommitted ? 'Pre-commit marked.' : 'Pre-commit cleared.',
  };
}

export async function releaseCampaignAction(
  campaignId: string,
  _prev: ActionState | undefined,
  formData: FormData,
): Promise<ActionState> {
  const releaseTitle = String(formData.get('releaseTitle') ?? '').trim();
  const objectKey = String(formData.get('objectKey') ?? '').trim();

  if (!releaseTitle) {
    return { error: 'Release title is required.' };
  }

  try {
    const api = await createServerApiClient();
    await api(`/v1/admin/commission/campaigns/${campaignId}/release`, {
      method: 'POST',
      body: JSON.stringify({
        releaseTitle,
        ...(objectKey ? { objectKey } : {}),
      }),
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to release campaign.',
    };
  }

  revalidatePath(`/commission/${campaignId}`);
  revalidateAdminPaths();
  return { success: 'Commission released and winner revealed publicly.' };
}

export async function recomputeChartAction(
  _prev: ActionState | undefined,
  formData: FormData,
): Promise<ActionState> {
  const slug = String(formData.get('slug') ?? '').trim();

  if (!slug) {
    return { error: 'Chart slug is required.' };
  }

  try {
    const api = await createServerApiClient();
    const result = await api<{ snapshotId?: string; frozen?: boolean }>(
      `/v1/admin/charts/${encodeURIComponent(slug)}/recompute`,
      { method: 'POST' },
    );
    if (result.frozen) {
      return { success: `Chart "${slug}" is frozen — unfreeze before recomputing.` };
    }
    return {
      success: `Chart "${slug}" recomputed${result.snapshotId ? ` (snapshot ${result.snapshotId})` : ''}.`,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to recompute chart.',
    };
  }
}

export async function freezeChartAction(
  _prev: ActionState | undefined,
  formData: FormData,
): Promise<ActionState> {
  const slug = String(formData.get('slug') ?? '').trim();

  if (!slug) {
    return { error: 'Chart slug is required.' };
  }

  try {
    const api = await createServerApiClient();
    await api(`/v1/admin/charts/${encodeURIComponent(slug)}/freeze`, { method: 'POST' });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to freeze chart.',
    };
  }

  revalidatePath('/charts');
  revalidatePath('/dashboard');
  return { success: `Chart "${slug}" frozen.` };
}
