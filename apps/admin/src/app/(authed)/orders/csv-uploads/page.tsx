import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { OrderUploadsIndex } from './_components/order-uploads-index';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('orderUploads.pageTitle') };
}

export default function OrderUploadsPage(): ReactElement {
  return <OrderUploadsIndex />;
}
