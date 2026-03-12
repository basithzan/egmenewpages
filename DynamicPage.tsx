'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { pagesAPI } from '@/lib/api';
import { Page, PageSection } from '@/lib/types';
import { Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { ImageWithFallback } from '@/components/figma/ImageWithFallback';
import { NotFound } from './NotFound';
import { isCmsSectionEnabled, parseCmsContent } from '@/lib/cms';

interface DynamicPageProps {
  initialData?: any;
  slug: string;
}

export function DynamicPage({ slug, initialData }: DynamicPageProps) {
  const { data: pageData, isLoading, error } = useQuery({
    queryKey: ['page', slug],
    queryFn: async () => {
      try {
        // First try to fetch by slug
        const response = await pagesAPI.getBySlug(slug);
        // Handle different response structures
        let page = response?.data?.data || response?.data || response;
        console.log('Page API response for slug:', slug, page);
        
        if (page) {
          // If page doesn't have sections, try to fetch them separately
          if (page.id && (!page.sections || page.sections.length === 0)) {
            try {
              const sectionsResponse = await pagesAPI.getSections(page.id);
              const sections = sectionsResponse?.data || [];
              page = { ...page, sections };
              console.log('Loaded sections separately:', sections.length);
            } catch (sectionsErr) {
              console.warn('Could not load sections:', sectionsErr);
            }
          }
          return page;
        }
        throw new Error('Page not found');
      } catch (err: any) {
        console.warn('Error fetching page by slug, trying fallback:', slug, err);
        
        // Fallback: Search in pages list
        try {
          const pagesList = await pagesAPI.list();
          const pages = pagesList?.data?.data || pagesList?.data || [];
          const foundPage = Array.isArray(pages) 
            ? pages.find((p: any) => p.slug === slug || p.slug?.toLowerCase() === slug?.toLowerCase())
            : null;
          
          if (foundPage) {
            console.log('Found page in list fallback:', foundPage);
            // Try to load sections for the found page
            if (foundPage.id) {
              try {
                const sectionsResponse = await pagesAPI.getSections(foundPage.id);
                const sections = sectionsResponse?.data || [];
                foundPage.sections = sections;
                console.log('Loaded sections for fallback page:', sections.length);
              } catch (sectionsErr) {
                console.warn('Could not load sections for fallback page:', sectionsErr);
              }
            }
            return foundPage;
          }
        } catch (fallbackErr) {
          console.error('Fallback search also failed:', fallbackErr);
        }
        
        // Log the error details for debugging
        if (err?.response) {
          console.error('API Error Response:', err.response.status, err.response.data);
        }
        throw err;
      }
    },
    retry: false,
    initialData: initialData || undefined,
  });

  // Extract page from response (handle nested structure)
  const page = pageData?.data || pageData;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#EE8523]" />
      </div>
    );
  }

  if (error) {
    console.error('Page fetch error:', error);
    // Show error details in development
    if (process.env.NODE_ENV === 'development') {
      return (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="text-center max-w-2xl">
            <h1 className="text-2xl font-bold mb-4">Error Loading Page</h1>
            <p className="text-gray-600 mb-2">Slug: {slug}</p>
            <p className="text-red-600 mb-4">
              {error instanceof Error ? error.message : 'Unknown error'}
            </p>
            {(error as any)?.response && (
              <div className="text-sm text-gray-500">
                <p>Status: {(error as any).response.status}</p>
                <p>Message: {(error as any).response.data?.message || 'No error message'}</p>
              </div>
            )}
          </div>
        </div>
      );
    }
    return <NotFound />;
  }

  if (!page) {
    console.warn('Page not found for slug:', slug);
    if (process.env.NODE_ENV === 'development') {
      return (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-4">Page Not Found</h1>
            <p className="text-gray-600">Slug: {slug}</p>
            <p className="text-sm text-gray-500 mt-2">Check that the page exists and is published in the CMS.</p>
          </div>
        </div>
      );
    }
    return <NotFound />;
  }

  // Check if page is published - only show published pages on frontend
  if (page.status && page.status !== 'published') {
    console.warn('Page exists but is not published:', slug, 'Status:', page.status);
    if (process.env.NODE_ENV === 'development') {
      return (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-4">Page Not Published</h1>
            <p className="text-gray-600">Slug: {slug}</p>
            <p className="text-sm text-gray-500 mt-2">Current Status: {page.status}</p>
            <p className="text-sm text-gray-500">Please publish the page in the CMS to view it.</p>
          </div>
        </div>
      );
    }
    return <NotFound />;
  }

  return <PageRenderer page={page} />;
}

interface PageRendererProps {
  page: Page;
}

function PageRenderer({ page }: PageRendererProps) {
  console.log('PageRenderer - page data:', {
    title: page.title,
    slug: page.slug,
    sectionsCount: page.sections?.length || 0,
    hasContent: !!page.content,
    sections: page.sections,
  });

  // Get enabled sections
  const enabledSections = page.sections && page.sections.length > 0
    ? page.sections
        .filter((s) => isCmsSectionEnabled(s))
        .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
    : [];

  console.log('Enabled sections:', enabledSections.length, 'out of', page.sections?.length || 0);

  // Parse content
  const pageContent = page.content 
    ? (typeof page.content === 'string' 
        ? page.content 
        : page.content?.html || page.content?.text || '')
    : '';

  return (
    <div className="min-h-screen bg-white dark:bg-[#0A0A0A] pt-24">
      {/* Render sections in order */}
      {enabledSections.length > 0 ? (
        <div>
          {enabledSections.map((section, index) => (
            <SectionRenderer key={section.id || index} section={section} />
          ))}
        </div>
      ) : pageContent ? (
        // Fallback to main content if no sections but content exists
        <div className="max-w-4xl mx-auto px-4 py-16">
          <h1 className="text-4xl font-bold mb-6">{page.title}</h1>
          <div
            className="prose prose-lg max-w-none"
            dangerouslySetInnerHTML={{ __html: pageContent }}
          />
        </div>
      ) : (
        // No sections and no content - show message
        <div className="max-w-4xl mx-auto px-4 py-16">
          <h1 className="text-4xl font-bold mb-6">{page.title}</h1>
          <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-6">
            <p className="text-yellow-800 dark:text-yellow-200 mb-2">
              <strong>No content available</strong>
            </p>
            <p className="text-sm text-yellow-700 dark:text-yellow-300">
              This page doesn't have any sections or content yet. Please add content sections in the CMS.
            </p>
            {process.env.NODE_ENV === 'development' && (
              <div className="mt-4 text-xs text-yellow-600 dark:text-yellow-400">
                <p>Debug info:</p>
                <ul className="list-disc list-inside mt-1">
                  <li>Sections: {page.sections?.length || 0}</li>
                  <li>Enabled sections: {enabledSections.length}</li>
                  <li>Has content: {pageContent ? 'Yes' : 'No'}</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface SectionRendererProps {
  section: PageSection;
}

function SectionRenderer({ section }: SectionRendererProps) {
  const { type, content: rawContent } = section;

  // Parse content using CMS helper (handles JSON strings)
  const content = parseCmsContent(rawContent);

  const TitleTag = (content?.titleTag && ['h1','h2','h3','h4','h5','h6'].includes(content.titleTag)) ? content.titleTag : 'h2';

  switch (type) {
    case 'hero':
      return <HeroSectionRenderer content={content} />;

    case 'content':
      return (
        <section className="py-12 md:py-16 px-4 bg-white dark:bg-[#0A0A0A]">
          <div className="max-w-6xl mx-auto">
            {content?.title && (
              <TitleTag className="text-3xl md:text-4xl font-bold mb-8 text-[#0A0A0A] dark:text-white">
                {content.title}
              </TitleTag>
            )}
            {content?.html && (
              <div
                className="prose prose-lg prose-headings:font-semibold prose-headings:text-[#0A0A0A] dark:prose-headings:text-white prose-p:text-gray-700 dark:prose-p:text-gray-300 prose-p:leading-relaxed prose-p:mb-6 prose-h2:text-2xl prose-h2:font-semibold prose-h2:mt-10 prose-h2:mb-4 prose-h2:text-[#0A0A0A] dark:prose-h2:text-white prose-h3:text-xl prose-h3:font-semibold prose-h3:mt-8 prose-h3:mb-3 prose-h3:text-[#0A0A0A] dark:prose-h3:text-white prose-ul:list-disc prose-ul:pl-6 prose-ul:my-4 prose-ul:text-gray-700 dark:prose-ul:text-gray-300 prose-ol:list-decimal prose-ol:pl-6 prose-ol:my-4 prose-ol:text-gray-700 dark:prose-ol:text-gray-300 prose-li:mb-2 prose-strong:text-[#0A0A0A] dark:prose-strong:text-white prose-strong:font-semibold prose-a:text-[#EE8523] prose-a:no-underline hover:prose-a:underline prose-blockquote:border-l-4 prose-blockquote:border-[#EE8523] prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-gray-600 dark:prose-blockquote:text-gray-400 max-w-none"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
          </div>
        </section>
      );

    case 'features':
      return (
        <section className="py-16 px-4 bg-gray-50 dark:bg-gray-900">
          <div className="max-w-6xl mx-auto">
            {content?.title && (
              <TitleTag className="text-3xl font-bold text-center mb-12">
                {content.title}
              </TitleTag>
            )}
            {content?.features && Array.isArray(content.features) && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {content.features.map((feature: any, index: number) => (
                  <div
                    key={index}
                    className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md"
                  >
                    {feature.icon && (
                      <div className="text-4xl mb-4">{feature.icon}</div>
                    )}
                    {feature.title && (
                      <h3 className="text-xl font-semibold mb-2">
                        {feature.title}
                      </h3>
                    )}
                    {feature.description && (
                      <p className="text-gray-600 dark:text-gray-300">
                        {feature.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );

    case 'cta':
      return (
        <section className="py-16 px-4 bg-[#EE8523]">
          <div className="max-w-4xl mx-auto text-left text-white">
            {content?.ctaTitle && (
              <TitleTag className="text-3xl md:text-4xl font-bold mb-4">
                {content.ctaTitle}
              </TitleTag>
            )}
            {content?.html && (
              <div
                className="prose prose-invert max-w-none mb-8"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
            {content?.buttonText && content?.buttonLink && (
              <a
                href={content.buttonLink}
                className="inline-block bg-white text-[#EE8523] px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition"
              >
                {content.buttonText}
              </a>
            )}
          </div>
        </section>
      );

    case 'testimonials':
      return (
        <section className="py-16 px-4">
          <div className="max-w-6xl mx-auto">
            {content?.title && (
              <TitleTag className="text-3xl font-bold text-center mb-12">
                {content.title}
              </TitleTag>
            )}
            {content?.testimonials &&
              Array.isArray(content.testimonials) && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {content.testimonials.map(
                    (testimonial: any, index: number) => (
                      <div
                        key={index}
                        className="bg-gray-50 dark:bg-gray-800 p-6 rounded-lg"
                      >
                        {testimonial.quote && (
                          <p className="text-gray-700 dark:text-gray-300 mb-4 italic">
                            "{testimonial.quote}"
                          </p>
                        )}
                        {testimonial.author && (
                          <p className="font-semibold">{testimonial.author}</p>
                        )}
                        {testimonial.role && (
                          <p className="text-sm text-gray-600 dark:text-gray-400">
                            {testimonial.role}
                          </p>
                        )}
                      </div>
                    )
                  )}
                </div>
              )}
          </div>
        </section>
      );

    case 'gallery':
      return (
        <section className="py-16 px-4">
          <div className="max-w-6xl mx-auto">
            {content?.title && (
              <TitleTag className="text-3xl font-bold text-center mb-12">
                {content.title}
              </TitleTag>
            )}
            {content?.images && Array.isArray(content.images) && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {content.images.map((image: any, index: number) => (
                  <div key={index} className="relative overflow-hidden rounded-lg h-64">
                    <ImageWithFallback
                      src={image.url || image}
                      alt={image.alt || `Gallery image ${index + 1}`}
                      fill
                      className="object-cover hover:scale-105 transition-transform duration-300"
                      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );

    case 'fleet-range':
      return (
        <section className="py-16 px-4 bg-gray-50 dark:bg-gray-900">
          <div className="max-w-6xl mx-auto">
            {content?.subtitle && (
              <span className="inline-block px-4 py-2 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 text-xs mb-4">
                {content.subtitle}
              </span>
            )}
            {content?.title && (
              <TitleTag className="text-4xl md:text-5xl font-bold mb-8">
                {content.title}
              </TitleTag>
            )}
            {content?.html && (
              <div
                className="prose prose-lg max-w-none mb-8"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
            {content?.categories && Array.isArray(content.categories) && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mt-8">
                {content.categories.map((category: any, index: number) => (
                  <div
                    key={index}
                    className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md"
                  >
                    {category.name && (
                      <h3 className="text-xl font-semibold mb-2">
                        {category.name}
                      </h3>
                    )}
                    {category.description && (
                      <p className="text-gray-600 dark:text-gray-300">
                        {category.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );

    case 'sustainable-mobility':
      return (
        <section className="py-16 px-4">
          <div className="max-w-6xl mx-auto text-left">
            {content?.title && (
              <TitleTag className="text-4xl md:text-5xl font-bold mb-8">
                {content.title}
              </TitleTag>
            )}
            {content?.html && (
              <div
                className="prose prose-lg max-w-none mb-8"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
            {content?.features && Array.isArray(content.features) && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-12">
                {content.features.map((feature: any, index: number) => (
                  <div
                    key={index}
                    className="bg-gray-50 dark:bg-gray-800 p-6 rounded-lg"
                  >
                    {feature.title && (
                      <h3 className="text-xl font-semibold mb-2">
                        {feature.title}
                      </h3>
                    )}
                    {feature.description && (
                      <p className="text-gray-600 dark:text-gray-300">
                        {feature.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );

    case 'innovation-excellence':
      return (
        <section className="py-16 px-4 bg-[#EE8523] text-white">
          <div className="max-w-6xl mx-auto text-left">
            {content?.title && (
              <TitleTag className="text-4xl md:text-5xl font-bold mb-8">
                {content.title}
              </TitleTag>
            )}
            {content?.html && (
              <div
                className="prose prose-lg prose-invert max-w-none mb-8"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
            {content?.values && Array.isArray(content.values) && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-12">
                {content.values.map((value: any, index: number) => (
                  <div key={index} className="text-left">
                    {value.title && (
                      <h3 className="text-2xl font-semibold mb-2">
                        {value.title}
                      </h3>
                    )}
                    {value.description && (
                      <p className="text-white/80">{value.description}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );

    case 'clients':
      return (
        <section className="py-16 px-4">
          <div className="max-w-6xl mx-auto text-left">
            {content?.subtitle && (
              <span className="inline-block px-4 py-2 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 text-xs mb-4">
                {content.subtitle}
              </span>
            )}
            {content?.title && (
              <TitleTag className="text-4xl md:text-5xl font-bold mb-8">
                {content.title}
              </TitleTag>
            )}
            {content?.html && (
              <div
                className="prose prose-lg max-w-none mb-8"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
            {content?.clients && Array.isArray(content.clients) && (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 mt-12">
                {content.clients.map((client: any, index: number) => (
                  <div
                    key={index}
                    className="bg-gray-50 dark:bg-gray-800 p-6 rounded-lg text-center"
                  >
                    {client.name && (
                      <h3 className="text-xl font-semibold mb-2">
                        {client.name}
                      </h3>
                    )}
                    {client.type && (
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        {client.type}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );

    case 'latest-stories':
      return (
        <section className="py-16 px-4 bg-white dark:bg-[#0A0A0A]">
          <div className="max-w-6xl mx-auto">
            <div className="flex justify-between items-end mb-8">
              {content?.title && (
                <TitleTag className="text-4xl md:text-5xl font-bold">
                  {content.title}
                </TitleTag>
              )}
              {content?.buttonText && content?.buttonLink && (
                <a
                  href={content.buttonLink}
                  className="text-lg flex items-center gap-2 hover:gap-4 transition-all"
                >
                  {content.buttonText}
                  <span>→</span>
                </a>
              )}
            </div>
            {content?.html && (
              <div
                className="prose prose-lg max-w-none mb-8"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
          </div>
        </section>
      );

    case 'lets-connect':
      return (
        <section className="py-16 px-4 bg-gray-50 dark:bg-gray-900">
          <div className="max-w-4xl mx-auto text-left">
            {content?.title && (
              <TitleTag className="text-4xl md:text-5xl font-bold mb-4">
                {content.title}
              </TitleTag>
            )}
            {content?.html && (
              <div
                className="prose prose-lg max-w-none mb-8"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
            {content?.formTitle && (
              <div className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-md">
                <h3 className="text-2xl font-semibold mb-6">
                  {content.formTitle}
                </h3>
                <p className="text-gray-600 dark:text-gray-400 mb-4">
                  Contact form will be rendered here
                </p>
              </div>
            )}
          </div>
        </section>
      );

    case 'adventure-forever':
      return (
        <section className="py-16 px-4 bg-[#0A0A0A] text-white">
          <div className="max-w-6xl mx-auto text-left">
            {content?.title && (
              <TitleTag className="text-4xl md:text-6xl font-bold mb-8">
                {content.title}
              </TitleTag>
            )}
            {content?.html && (
              <div
                className="prose prose-lg prose-invert max-w-none mb-8"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
            {content?.buttonText && content?.buttonLink && (
              <a
                href={content.buttonLink}
                className="inline-block bg-[#EE8523] text-white px-8 py-3 rounded-lg font-semibold hover:bg-[#EE8523]/90 transition"
              >
                {content.buttonText}
              </a>
            )}
          </div>
        </section>
      );

    default:
      return (
        <section className="py-8 px-4">
          <div className="max-w-6xl mx-auto">
            {content?.html && (
              <div
                className="prose prose-lg max-w-none"
                dangerouslySetInnerHTML={{ __html: content.html }}
              />
            )}
          </div>
        </section>
      );
  }
}

function HeroSectionRenderer({ content }: { content: any }) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const ref = useRef<HTMLElement>(null);

  // Get slides from content, or use legacy backgroundImage
  const slides = content?.slides && Array.isArray(content.slides) && content.slides.length > 0
    ? content.slides.filter((slide: any) => slide?.image)
    : content?.backgroundImage
      ? [{ image: content.backgroundImage, title: content.title, subtitle: content.subtitle }]
      : [];

  // Auto-play slider if there are multiple slides
  useEffect(() => {
    if (slides.length <= 1) return;

    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 5000); // Change slide every 5 seconds

    return () => clearInterval(timer);
  }, [slides.length]);

  const handlePrevSlide = () => {
    if (slides.length <= 1) return;
    setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNextSlide = () => {
    if (slides.length <= 1) return;
    setCurrentSlide((prev) => (prev + 1) % slides.length);
  };

  // If no slides, render fallback
  if (slides.length === 0) {
    return (
      <section
        className="relative min-h-[600px] flex items-center justify-center bg-cover bg-center"
        style={{
          backgroundColor: '#EE8523',
        }}
      >
        <div className="absolute inset-0 bg-black/40" />
        <div className="relative z-10 max-w-4xl mx-auto px-4 text-center text-white">
          <h1 className="text-5xl md:text-6xl font-bold mb-4">
            {content?.title || 'Welcome'}
          </h1>
          {content?.subtitle && (
            <p className="text-xl md:text-2xl mb-8">{content.subtitle}</p>
          )}
          {content?.html && (
            <div
              className="prose prose-invert max-w-none mb-8"
              dangerouslySetInnerHTML={{ __html: content.html }}
            />
          )}
          {content?.buttonText && content?.buttonLink && (
            <a
              href={content.buttonLink}
              className="inline-block bg-white text-[#EE8523] px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition"
            >
              {content.buttonText}
            </a>
          )}
        </div>
      </section>
    );
  }

  const currentSlideData = slides[currentSlide] || slides[0];

  return (
    <section
      ref={ref}
      className="relative h-screen flex items-center justify-center overflow-hidden bg-[#0A0A0A]"
    >
      {/* Background Image Slider */}
      <div className="absolute inset-0">
        {slides.map((slide: any, index: number) => (
          <motion.div
            key={index}
            className="absolute inset-0"
            initial={false}
            animate={{
              opacity: currentSlide === index ? 1 : 0,
              scale: currentSlide === index ? 1 : 1.1,
            }}
            transition={{ duration: 1, ease: 'easeInOut' }}
          >
            <ImageWithFallback
              src={slide.image}
              alt={slide.title || `Hero slide ${index + 1}`}
              fill
              priority={index === 0}
              loading={index === 0 ? 'eager' : 'lazy'}
              quality={85}
              sizes="100vw"
              className="object-cover"
            />
          </motion.div>
        ))}
        <div className="absolute inset-0 bg-[#0A0A0A]/35" />
      </div>

      {/* Slider Navigation Buttons */}
      {slides.length > 1 && (
        <>
          <div className="absolute left-8 top-1/2 -translate-y-1/2 z-20 hidden md:block">
            <motion.button
              onClick={handlePrevSlide}
              className="w-14 h-14 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center hover:bg-white/20 transition-all group"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
            >
              <ChevronLeft className="w-6 h-6 text-white group-hover:text-[#EE8523] transition-colors" />
            </motion.button>
          </div>

          <div className="absolute right-8 top-1/2 -translate-y-1/2 z-20 hidden md:block">
            <motion.button
              onClick={handleNextSlide}
              className="w-14 h-14 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center hover:bg-white/20 transition-all group"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
            >
              <ChevronRight className="w-6 h-6 text-white group-hover:text-[#EE8523] transition-colors" />
            </motion.button>
          </div>

          {/* Slide Indicators */}
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 flex gap-2">
            {slides.map((_: any, index: number) => (
              <button
                key={index}
                onClick={() => setCurrentSlide(index)}
                className={`h-1 transition-all duration-300 ${currentSlide === index ? 'w-12 bg-[#EE8523]' : 'w-8 bg-white/50'
                  }`}
                aria-label={`Go to slide ${index + 1}`}
              />
            ))}
          </div>
        </>
      )}

      {/* Hero Content */}
      <div className="relative z-10 max-w-4xl mx-auto px-4 text-center text-white">
        {currentSlideData.title && (
          <motion.h1
            key={`title-${currentSlide}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-5xl md:text-6xl font-bold mb-4"
          >
            {currentSlideData.title}
          </motion.h1>
        )}
        {currentSlideData.subtitle && (
          <motion.p
            key={`subtitle-${currentSlide}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-xl md:text-2xl mb-8"
          >
            {currentSlideData.subtitle}
          </motion.p>
        )}
        {content?.html && (
          <motion.div
            key={`html-${currentSlide}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="prose prose-invert max-w-none mb-8"
            dangerouslySetInnerHTML={{ __html: content.html }}
          />
        )}
        {content?.buttonText && content?.buttonLink && (
          <motion.a
            key={`button-${currentSlide}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            href={content.buttonLink}
            className="inline-block bg-white text-[#EE8523] px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition"
          >
            {content.buttonText}
          </motion.a>
        )}
      </div>
    </section>
  );
}


