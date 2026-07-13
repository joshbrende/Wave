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
  const shortlistNames = [0, 1, 2, 3, 4]
    .map((index) => String(formData.get(`shortlist${index}`) ?? '').trim())
    .filter(Boolean);

  if (!trackId) {
    return { error: 'Track ID is required.' };
  }

  if (shortlistNames.length < 3 || shortlistNames.length > 5) {
    return { error: 'Provide 3 to 5 shortlist artist names.' };
  }

  let campaignId: string;

  try {
    const api = await createServerApiClient();
    const campaign = await api<{ id: string }>('/v1/admin/commission/campaigns', {
      method: 'POST',
      body: JSON.stringify({
        trackId,
        shortlist: shortlistNames.map((displayName, sortOrder) => ({
          displayName,
          sortOrder,
        })),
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
