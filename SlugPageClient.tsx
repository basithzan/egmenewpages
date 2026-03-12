'use client';

import { useRouter } from 'next/navigation';
import { ThemeProvider } from '@/components/ThemeProvider';
import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import { DynamicPage } from '@/components/DynamicPage';
import { productIdMap, productCategories, slugify } from '@/lib/product-data';

interface SlugPageClientProps {
  slug: string;
  initialPageData?: unknown;
}

export function SlugPageClient({ slug, initialPageData }: SlugPageClientProps) {
  const router = useRouter();

  const handleNavigation = (page: string, productId?: number) => {
    if (page === 'Home') {
      router.push('/');
      return;
    }

    if (page === 'ProductDetail' && productId) {
      const productName = Object.keys(productIdMap).find((key) => productIdMap[key] === productId);
      if (productName) {
        const category = Object.keys(productCategories).find((cat) =>
          productCategories[cat as keyof typeof productCategories].includes(productName)
        );
        if (category) {
          let productSlug = slugify(productName);
          productSlug = productSlug.replace(/-test\d*$/i, '').replace(/-test$/i, '');
          let categorySlug = slugify(category);
          categorySlug = categorySlug.replace(/-test\d*$/i, '').replace(/-test$/i, '');
          router.push(`/products/${categorySlug}/${productSlug}`);
          return;
        }
      }
    }

    if (page === 'Products') {
      router.push('/products');
      return;
    }

    router.push(`/${page.toLowerCase().replace(/\s+/g, '-')}`);
  };

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-white dark:bg-[#0A0A0A] transition-colors duration-300 overflow-x-hidden">
        <Navigation currentPage={slug} onNavigate={handleNavigation} />
        <main className="overflow-x-hidden">
          <DynamicPage slug={slug} initialData={initialPageData} />
        </main>
        <Footer onNavigate={handleNavigation} />
      </div>
    </ThemeProvider>
  );
}
