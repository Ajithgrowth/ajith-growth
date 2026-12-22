import { ArrowRight } from 'lucide-react';
import { SEO } from '../components/SEO';
import { Link } from '../utils/router';
import { staticPagesSeo } from '../data/seoData';
import { CTASection } from '../components/CTASection';

const CONSTRUCTION_GUIDES = [
  {
    title: 'Google Ads for Residential Construction: Lowering Cost Per Qualified Lead',
    href: '/insights/google-ads-residential-construction-cost-per-lead',
  },
  {
    title: 'High-Ticket Remodeling & Custom Builder Landing Page Architecture',
    href: '/insights/high-ticket-remodeling-landing-page-architecture',
  },
  {
    title: 'Local SEO Framework for Custom Home Builders',
    href: '/insights/local-seo-framework-custom-home-builders',
  },
  {
    title: 'Google Business Profile Ranking Signals for Contractors',
    href: '/insights/google-business-profile-ranking-signals-contractors',
  },
  {
    title: 'GEO & AI Search Optimization for Residential Builders',
    href: '/insights/generative-engine-optimization-ai-search-builders',
  },
  {
    title: 'Offline CRM Conversion Tracking for Custom Home Builders',
    href: '/insights/conversion-tracking-custom-builders-offline-crm',
  },
];

export function ConstructionIndustryPage() {
  const seo = staticPagesSeo['/industries/construction'];
  const businesses = ['Turnkey Builders — Companies offering end-to-end residential construction solutions.', 'Villa Construction Companies — Builders serving homeowners planning premium, customized villa projects.', 'Luxury Home Builders — Businesses serving customers who value design, quality, transparency and execution.', 'Premium Residential Construction — Companies competing through quality, trust and value rather than simply the lowest price.'];
  const challenges = ['Reaching genuine homeowners', 'Improving Google visibility', 'Reducing low-intent enquiries', 'Improving lead quality', 'Converting search traffic into enquiries', 'Understanding which Google activities are actually working'];
  return (
    <main id="main-content">
      <SEO title={seo.title} description={seo.description} canonicalUrl={seo.canonicalUrl} ogImage={seo.ogImage} industryServices="construction" breadcrumbs={seo.breadcrumbs} />
      <section className="bg-[#0D1B2A] text-white py-20 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl">
            <nav className="text-xs text-slate-400 mb-6"><Link href="/">Home</Link> / Industries / Construction</nav>
            <span className="text-xs font-semibold tracking-wider text-sky-400">PRIMARY FOCUS</span>
            <h1 className="mt-3 text-4xl sm:text-5xl font-heading font-bold">Residential Construction Growth</h1>
            <p className="mt-6 text-lg text-slate-300">Helping residential construction companies build stronger Google visibility and attract homeowners who are genuinely planning their next project.</p>
          </div>
        </div>
      </section>
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12">
            <div>
              <h2 className="text-3xl font-heading font-semibold text-[#0D1B2A]">Businesses We Work With</h2>
              <div className="mt-6 space-y-4">{businesses.map((item) => <p key={item} className="rounded-xl border border-[#DCE5EE] bg-[#F8FAFC] p-5 text-sm text-[#64748B]">{item}</p>)}</div>
            </div>
            <div>
              <h2 className="text-3xl font-heading font-semibold text-[#0D1B2A]">Typical Challenges We Help Address</h2>
              <div className="mt-6 grid sm:grid-cols-2 gap-4">{challenges.map((item) => <p key={item} className="rounded-xl border border-[#DCE5EE] bg-[#F8FAFC] p-5 text-sm text-[#64748B]">{item}</p>)}</div>
              <div className="mt-8 flex flex-wrap items-center gap-6">
                <Link href="/services" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-800">Explore Our Services <ArrowRight className="w-4 h-4" /></Link>
                <Link href="/about" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-800">About Ajith Growth <ArrowRight className="w-4 h-4" /></Link>
                <Link href="/contact?industry=construction" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-800">Discuss Your Growth System <ArrowRight className="w-4 h-4" /></Link>
              </div>
            </div>
          </div>

          <div className="mt-16 pt-12 border-t border-[#DCE5EE]">
            <h2 className="text-2xl font-heading font-semibold text-[#0D1B2A]">Construction Google Growth Guides</h2>
            <p className="mt-2 text-sm text-[#64748B]">Practical playbooks covering Google Ads, Local SEO, Google Business Profile, landing pages, conversion tracking and AI search for residential builders.</p>
            <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {CONSTRUCTION_GUIDES.map((guide) => (
                <Link key={guide.href} href={guide.href} className="rounded-xl border border-[#DCE5EE] bg-[#F8FAFC] p-5 text-sm font-medium text-[#0D1B2A] hover:border-sky-700 hover:text-sky-800 transition-colors flex items-start justify-between gap-3">
                  <span>{guide.title}</span>
                  <ArrowRight className="w-4 h-4 shrink-0 mt-0.5 text-sky-800" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
      <CTASection title="Let's Build a Better Growth System" description="If you're looking to attract better-quality enquiries through Google, let's start with a conversation about your business, your goals and where your current growth system can improve." supportingLine="No generic packages. No one-size-fits-all approach. Just a growth strategy built around your business." />
    </main>
  );
}
