import type { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SHIPROCKET_WALLET_EMPTY } from '../../courier-shiprocket/services/shiprocket-client.service';

/**
 * A parcel a prepaid courier refused for an EMPTY WALLET goes to the
 * alternate courier once it has waited this long (owner, 2026-12-24:
 * alert, and book on Delhivery if not topped up within 30 minutes).
 */
export const WALLET_FALLBACK_SETTING = 'courier.wallet_fallback_minutes';
export const WALLET_FALLBACK_DEFAULT_MINUTES = 30;

/** Minutes, or null when the fallback is turned off (setting ≤ 0). Never throws. */
export async function walletFallbackMinutes(prisma: PrismaService): Promise<number | null> {
  let minutes = WALLET_FALLBACK_DEFAULT_MINUTES;
  try {
    const row = await prisma.client.systemSetting.findUnique({
      where: { key: WALLET_FALLBACK_SETTING },
      select: { valueInt: true },
    });
    if (row?.valueInt !== null && row?.valueInt !== undefined) minutes = row.valueInt;
  } catch {
    // the default stands
  }
  return minutes > 0 ? minutes : null;
}

/** Did the courier refuse because our prepaid wallet with it is empty? */
export function isWalletEmpty(error: string | null | undefined): boolean {
  return (error ?? '').startsWith(SHIPROCKET_WALLET_EMPTY);
}
