import { SiteNav } from '@/components/landing/site-nav';
import { Hero } from '@/components/landing/hero';
import { HowItWorks } from '@/components/landing/how-it-works';
import { GetStarted } from '@/components/landing/get-started';
import { Faq } from '@/components/landing/faq';
import { SiteFooter } from '@/components/landing/site-footer';

export default function LandingPage() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <Hero />
        <HowItWorks />
        <GetStarted />
        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
