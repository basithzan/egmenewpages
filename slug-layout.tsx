import { getPageBySlug } from '@/lib/server-api';
import { generateMetadata as generateSEOMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getPageBySlug(slug) as { meta_title?: string; meta_description?: string; title?: string } | null;
  const path = `/${slug}`;

  return generateSEOMetadata({
    title: page?.meta_title || page?.title || slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, ' '),
    description: page?.meta_description || undefined,
    url: path,
  });
}

export default function SlugLayout({ children }: Props) {
  return <>{children}</>;
}
