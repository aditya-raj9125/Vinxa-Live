import { SiteNav } from '@/components/landing/site-nav';
import { Hero } from '@/components/landing/hero';
import { HowItWorks } from '@/components/landing/how-it-works';
import { PrivacySection } from '@/components/landing/privacy-section';
import { Features } from '@/components/landing/features';
import { Faq } from '@/components/landing/faq';
import { SiteFooter } from '@/components/landing/site-footer';

export default function LandingPage() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <Hero />
        <HowItWorks />
        <PrivacySection />
        <Features />
        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
