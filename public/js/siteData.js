// Greenway Solutions — Public Website Content & Configuration
// Swap hero photo anytime by replacing /public/img/hero-team.jpg.
// Swap portfolio projects anytime by editing WORK_SHOWCASE below.

export const SERVICES = [
  {
    num: '01',
    title: 'Custom Business Websites',
    description:
      'Clean, fast-loading websites designed around how South African customers search on mobile and Google — built to earn trust in the first 5 seconds.',
    tags: ['Mobile-First', 'SEO Ready', 'Custom Design'],
  },
  {
    num: '02',
    title: 'WhatsApp, Quote & Booking Flows',
    description:
      'Turn website visitors into real conversations. We wire instant WhatsApp buttons, structured quote forms, and appointment booking straight into your daily workflow.',
    tags: ['WhatsApp Integration', 'Quote Capture', 'Online Booking'],
  },
  {
    num: '03',
    title: 'Website Redesigns & Ongoing Care',
    description:
      'Outgrew a slow DIY builder or outdated site? We modernize your layout, speed up page loads, connect Google Business Profile, and stay on hand for ongoing updates.',
    tags: ['Speed Upgrade', 'Hosting & SSL', 'Ongoing Support'],
  },
];

// Quote-driven scope tiers — ZERO fixed prices displayed on the public site.
export const PACKAGES = [
  {
    id: 'Starter Website',
    badge: 'Launch Fast',
    name: 'Starter Website',
    idealFor: 'Ideal for local trades, studios, and growing service businesses getting online properly.',
    featured: false,
    deliverables: [
      'Clean 1 to 3-page responsive website tailored to your brand',
      'Instant Click-to-WhatsApp & quote request enquiry form',
      'Google Maps & local South Africa SEO foundations',
      'Fast mobile performance & SSL security setup',
      'Handover walkthrough with our team',
    ],
  },
  {
    id: 'Business Growth Site',
    badge: 'Most Popular',
    name: 'Business Growth Site',
    idealFor: 'Built for established South African businesses ready to capture consistent enquiries and bookings.',
    featured: true,
    deliverables: [
      'Multi-page custom website (Home, Services, Work, About, Quote/Brief)',
      'Structured Project Brief or Quote intake tailored to your niche',
      'Google Business & local search optimization across your service areas',
      'Custom photography direction, copy refinement & social links',
      'Optional monthly care plan for updates, backups & speed monitoring',
    ],
  },
  {
    id: 'Custom Web System',
    badge: 'Tailored Build',
    name: 'Custom Web System',
    idealFor: 'For online stores, booking portals, or bespoke digital tools designed around your operations.',
    featured: false,
    deliverables: [
      'Bespoke UX/UI design and custom web application architecture',
      'Online booking calendars, product catalogues, or client portals',
      'Automated enquiry routing & database integrations',
      'Dedicated staging previews before going live',
      'Flexible staged milestones or ongoing partner support',
    ],
  },
];

export const WORK_SHOWCASE = [
  {
    title: 'Rivonia Plumbing Co.',
    category: 'Trades & Emergency Services',
    location: 'Sandton, Johannesburg',
    image: '/img/work-trades.jpg',
    summary:
      'High-trust 24/7 emergency callout website built around rapid mobile WhatsApp quotes and clear suburb service coverage.',
    outcome: 'Instant WhatsApp Callout Flow',
    packageFit: 'Business Growth Site',
  },
  {
    title: 'Paws & Suds Fourways',
    category: 'Boutique Studio & Booking',
    location: 'Fourways, Gauteng',
    image: '/img/work-studio.jpg',
    summary:
      'Warm editorial studio website with curated service menus and frictionless appointment scheduling for busy pet owners.',
    outcome: 'Online Appointment Scheduling',
    packageFit: 'Business Growth Site',
  },
  {
    title: 'Kasi Roast Co.',
    category: 'Local Retail & E-Commerce',
    location: 'Johannesburg, South Africa',
    image: '/img/work-retail.jpg',
    summary:
      'Story-led specialty coffee storefront highlighting signature roasts, direct ZAR ordering, and wholesale enquiries.',
    outcome: 'Direct Storefront & Wholesale Flow',
    packageFit: 'Custom Web System',
  },
];

export const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Brief & Discovery',
    text: 'Send a quick quote request or complete our 5-minute Project Brief. We review your business, customers, and goals before quoting clearly.',
  },
  {
    step: '02',
    title: 'Design & Preview',
    text: 'We design a clean, mobile-first layout around your brand and real business strengths — you review a live preview and request refinements.',
  },
  {
    step: '03',
    title: 'Build & Lead Setup',
    text: 'We build your responsive website, connect your domain, SSL, WhatsApp buttons, enquiry forms, and local Google SEO basics.',
  },
  {
    step: '04',
    title: 'Launch & Support',
    text: 'Your new site goes live cleanly. Whether you prefer a once-off handover or ongoing monthly updates, you always deal directly with our team.',
  },
];

export const FAQS = [
  {
    q: 'How do quotes and pricing work?',
    a: 'Every business has different pages and goals, so we quote transparently in South African Rand (ZAR) after seeing your brief or having a short chat. No hidden surprises — we offer both once-off builds and ongoing care options.',
  },
  {
    q: 'How long does it take to launch a website?',
    a: 'Most Starter and Business Growth websites launch within 1 to 3 weeks once we have your business details, logo, and photos. Larger custom systems follow clear weekly milestones.',
  },
  {
    q: 'Can you help if I do not have a domain, logo, or photos yet?',
    a: 'Yes. We guide you through registering your .co.za domain, setting up business email, refining your copy, and sourcing clean imagery so nothing holds your launch back.',
  },
  {
    q: 'Will my website work properly on mobile phones and WhatsApp?',
    a: '100%. Most South African customers browse on their phones first, so we design mobile-first and wire direct Click-to-WhatsApp, Call, and Quote actions right where customers expect them.',
  },
  {
    q: 'Do you work with businesses outside Johannesburg?',
    a: 'Yes — we build and support websites remotely for businesses across all of South Africa (Johannesburg, Pretoria, Cape Town, Durban, and nationwide) with clear WhatsApp, email, and video check-ins.',
  },
];

export const BRIEF_STEPS = [
  { num: 1, key: 'contact', label: 'Contact', kicker: 'YOUR DETAILS', title: 'Who should we speak to?' },
  { num: 2, key: 'business', label: 'Business', kicker: 'ABOUT YOUR COMPANY', title: 'Tell us about the business.' },
  { num: 3, key: 'website', label: 'Website', kicker: 'SCOPE & PAGES', title: 'What should the website do?' },
  { num: 4, key: 'brand', label: 'Brand', kicker: 'VISUAL DIRECTION', title: 'Look, feel & inspiration.' },
  { num: 5, key: 'delivery', label: 'Delivery', kicker: 'TIMELINE & LAUNCH', title: 'Timing & final notes.' },
];

export const QUOTE_SITUATIONS = [
  'I need a brand new website',
  'I want to redesign my existing website',
  'Starter Website',
  'Business Growth Site',
  'Custom Web System',
  'Ongoing website updates & support',
];

export const BRIEF_PAGE_OPTIONS = [
  'Home Page',
  'Services / Offerings',
  'Pricing / Packages',
  'Gallery / Past Work',
  'About Our Team',
  'Contact & WhatsApp Quote',
  'Online Booking Form',
  'Online Store / Catalogue',
  'FAQ Section',
];
