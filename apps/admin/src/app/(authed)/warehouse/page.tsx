import type { ReactElement } from 'react';
import Link from 'next/link';
import { PageHeader } from '@skydrop/ui/app/page-header';
import {
  ChevronRight,
  Layers,
  RotateCcw,
  Inbox,
  Grid3x3,
  Ship,
  Printer,
  ScanLine,
  Hand,
  Truck,
} from 'lucide-react';
import './_components/benches.css';
import { InfoButton } from '@/components/easy/info-button';
import '@/components/easy/easy.css';
import { getT } from '@/i18n/server';
import { CatchUpTile } from './_components/catch-up-tile';

/**
 * Warehouse hub — links to the four station workspaces.
 * Each station has its own page with its own pull-next / action UX.
 */
export default async function WarehouseHubPage(): Promise<ReactElement> {
  const { t } = await getT();
  return (
    <div className="wh-page ez-touch">
      <PageHeader
        title={
          <span className="ez-titled">
            {t('warehousePage.warehouse')}
            <InfoButton
              title={t('warehousePage.warehouse')}
              text={t('warehousePage.consignmentReceivePrintPickPack')}
            />
          </span>
        }
      />
      <div className="wh-hub">
        <Tile
          href="/warehouse/bins"
          icon={<Grid3x3 size={20} />}
          title={t('warehousePage.bins')}
          subtitle={t('warehousePage.layOutAislesRacksAnd')}
        />
        <Tile
          href="/warehouse/consignments"
          icon={<Ship size={20} />}
          title={t('warehousePage.consignments')}
          subtitle={t('warehousePage.theJourneyWhereEachOne')}
        />
        <Tile
          href="/warehouse/receive"
          icon={<Inbox size={20} />}
          title={t('warehousePage.receive')}
          subtitle={t('warehousePage.whereCountingHappensClaimRecord')}
        />
        <Tile
          href="/warehouse/printing"
          icon={<Printer size={20} />}
          title={t('warehousePage.printing')}
          subtitle={t('warehousePage.shippingLabelsThenThePicking')}
        />
        <Tile
          href="/warehouse/pack"
          icon={<Layers size={20} />}
          title={t('warehousePage.pack')}
          subtitle={t('warehousePage.pullNextPickedShipmentPack')}
        />
        <Tile
          href="/warehouse/handover"
          icon={<ScanLine size={20} />}
          title={t('warehousePage.handover')}
          subtitle={t('warehousePage.scanEachParcelAsIt')}
        />
        {/* Pickups: each Shiprocket parcel's live status, Rebook, the
            courier wallet, and the van requests (owner, 2026-12-06:
            "where is the Shiprocket pickup status?"). */}
        <Tile
          href="/warehouse/pickups"
          icon={<Truck size={20} />}
          title={t('warehousePage.pickups')}
          subtitle={t('warehousePage.pickupsSubtitle')}
        />
        {/* Who has a parcel, a box or a picking sheet right now. On the
            hub because the question is asked with no parcel in mind —
            "can I take one?" — by somebody standing between benches. */}
        <Tile
          href="/warehouse/holds"
          icon={<Hand size={20} />}
          title={t('holds.title')}
          subtitle={t('holds.navSubtitle')}
        />
        <Tile
          href="/warehouse/rto"
          icon={<RotateCcw size={20} />}
          title={t('ezWh.returns')}
          subtitle={t('warehousePage.receiveReturnsInspectItemsFinalize')}
        />
        {/* Super admin: orders the courier is ahead of (owner, 2026-12-27). */}
        <CatchUpTile />
      </div>
    </div>
  );
}

function Tile({
  href,
  icon,
  title,
  subtitle,
}: {
  readonly href: string;
  readonly icon: ReactElement;
  readonly title: string;
  readonly subtitle: string;
}): ReactElement {
  return (
    <Link href={href} className="wh-tile">
      <span className="wh-tile__chip" aria-hidden>
        {icon}
      </span>
      <span className="wh-tile__text">
        <span className="wh-tile__title">{title}</span>
        <span className="wh-tile__sub">{subtitle}</span>
      </span>
      <ChevronRight size={16} className="wh-tile__arrow" aria-hidden />
    </Link>
  );
}
