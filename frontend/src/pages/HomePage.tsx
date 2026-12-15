import { Hero } from '../components/Hero';
import { Categories } from '../components/Categories';
import { FeaturedProducts } from '../components/FeaturedProducts';
import { Benefits } from '../components/Benefits';
import { QuoteSection } from '../components/QuoteSection';
import { usePageSeo } from '../hooks/use-page-seo';

export const HomePage = () => {
  usePageSeo();

  return (
    <main>
      <Hero />
      <Categories />
      <FeaturedProducts />
      <Benefits />
      <QuoteSection />
    </main>
  );
};
