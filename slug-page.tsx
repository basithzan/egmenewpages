import { notFound } from 'next/navigation';
import { getPageBySlug } from '@/lib/server-api';
import { SlugPageClient } from '@/components/SlugPageClient';

type Props = { params: Promise<{ slug: string }> };

export default async function SlugPage({ params }: Props) {
  const { slug } = await params;
  const page = await getPageBySlug(slug);
  if (!page || (page.status && page.status !== 'published')) {
    notFound();
  }
  return <SlugPageClient slug={slug} initialPageData={page} />;
}
