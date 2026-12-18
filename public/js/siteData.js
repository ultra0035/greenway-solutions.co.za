// Greenway Solutions — Public Website Content & Data Module (Synced with business.md)
// Single source of truth for real approved proof projects, Offer Ladder, FAQs, Blog Posts, and Call Booking slots.

export const SITE_ORIGIN = 'https://greenway-solutions.co.za';

export const PROOF_PROJECTS = [
  {
    slug: 'dynamic-rental',
    name: 'Dynamic Rental',
    category: 'Fleet Management System',
    plateClass: '',
    headlineResult: 'Hours saved weekly',
    resultSub: 'Custom bike rental operations & fleet tracking',
    oneLiner: 'Custom bike rental fleet management system built to replace scattered spreadsheets and save daily operating time.',
    challenge: 'Running a growing rental fleet across spreadsheets and WhatsApp messages burned hours every week tracking bikes, maintenance, riders, and active rentals.',
    whatWeBuilt: [
      'Custom bike rental fleet management system tailored around how Dynamic Rental actually operates.',
      'Clean operational dashboards so daily check-ins, bike status, and rider records live in one place.',
      'Built fast and cleanly so the team saves hours every week instead of fighting manual admin.',
    ],
    beyondStory: 'That core fleet system worked so well that it sparked a bigger business opportunity — leading straight into SongaPay for 500+ drivers.',
    videoDuration: '0:45',
    videoUrl: '', // Paste recorded MP4 URL or YouTube/Vimeo embed URL here when ready
    videoSummary: 'How replacing spreadsheets with a custom fleet dashboard saved hours of weekly rental admin.',
  },
  {
    slug: 'songapay',
    name: 'SongaPay',
    category: 'Fintech & Fleet Store · The "And Beyond" Story',
    plateClass: 'songapay',
    headlineResult: '500+ Drivers',
    resultSub: 'Micro-loans & fleet store grown out of Dynamic Rental',
    oneLiner: 'Micro-loans and fleet store serving 500+ drivers — grown directly out of the Dynamic Rental build.',
    challenge: 'Once Dynamic Rental had fleet operations under control, drivers needed a reliable way to access micro-loans and fleet essentials without manual paperwork bottlenecks.',
    whatWeBuilt: [
      'End-to-end driver micro-loan & fleet store platform supporting 500+ drivers.',
      'Structured accounts, tracking, and internal admin screens designed for real-world scale.',
      'The true "your idea, and beyond" example: taking one working build and expanding it into a full revenue platform.',
    ],
    beyondStory: 'Started from solving one fleet operational headache and evolved into a fintech & fleet store serving over 500 drivers.',
    videoDuration: '1:10',
    videoUrl: '', // Paste recorded MP4 URL or YouTube/Vimeo embed URL here when ready
    videoSummary: 'Growing from a fleet tool into a micro-loan and fleet store supporting 500+ active drivers.',
  },
  {
    slug: 'kotto',
    name: 'KOTTO',
    category: 'Electric Mobility · Brand Website Redesign',
    plateClass: 'kotto',
    headlineResult: 'Full Web Redesign',
    resultSub: 'Modern electric motorcycle brand & conversion upgrade',
    oneLiner: 'Complete electric motorcycle brand website redesign crafted to look sharp, load fast, and turn visitors into enquiries.',
    challenge: 'An ambitious electric motorcycle brand needs a digital storefront that feels as sharp and modern as the machines themselves — especially on mobile.',
    whatWeBuilt: [
      'Clean, fast-loading brand website redesign highlighting KOTTO’s electric motorcycles clearly.',
      'Mobile-first layout with clear enquiry paths and technical SEO foundations baked in from day one.',
      'Built to convert curious riders into real test-ride and purchase conversations.',
    ],
    beyondStory: 'Added clean conversion paths, speed optimization, and SEO groundwork beyond the visual refresh.',
    videoDuration: '0:52',
    videoUrl: '', // Paste recorded MP4 URL or YouTube/Vimeo embed URL here when ready
    videoSummary: 'Redesigning an electric motorcycle brand website for speed, clarity, and real rider enquiries.',
  },
];

export const OFFERS = [
  {
    step: '01',
    id: 'Custom Website Build',
    type: 'Once-Off Build',
    name: 'Websites',
    fee: 'Quoted on request',
    feeSub: 'Custom scope after a free 20-min call',
    isRetainer: false,
    summary: 'Websites that look sharp, load fast on South African mobile networks, and turn visitors into WhatsApp enquiries and bookings.',
    tags: ['React + Supabase', 'Mobile-First', 'WhatsApp & Call Booking', 'SEO Foundations'],
  },
  {
    step: '02',
    id: 'SEO, Tracking & Consultancy Retainer',
    type: 'Monthly Retainer',
    name: 'SEO, Tracking & Consultancy',
    fee: 'From R8,000 / mo',
    feeSub: 'Ongoing rankings, analytics & conversion fixes',
    isRetainer: true,
    summary: 'Get found on Google, track every click and enquiry, and fix what is stopping visitors from converting — every single month.',
    tags: ['Local SA SEO', 'Live Conversion Tracking', 'Monthly Fixes', 'Direct Founder Support'],
  },
  {
    step: '03',
    id: 'Dashboard / Custom System',
    type: 'Project + Support',
    name: 'Dashboards & Systems',
    fee: 'Quoted on request',
    feeSub: 'Scoped upfront · Zero surprise creep',
    isRetainer: false,
    summary: 'POS, online ordering & delivery, fleet management, and internal ops tools built around how your business actually runs.',
    tags: ['POS & Ordering', 'Fleet Management', 'Internal Ops Admin', 'Supabase Backend'],
  },
];

export const FAQS = [
  {
    q: 'How long does a build take?',
    a: 'Most custom websites launch in 1 to 3 weeks once we agree on scope and have your business details. Larger dashboards and custom systems run in clear weekly milestones so you see working software early.',
  },
  {
    q: 'How does pricing work?',
    a: 'Every website and custom system build is scoped around your exact needs, so I quote clearly after a free 20-minute call. Monthly SEO, tracking, and consultancy retainers start from R8,000/mo.',
  },
  {
    q: 'What do I get after launch?',
    a: 'You get a fast, live system with tracking and SEO foundations already wired in, plus a clear handover. If you want ongoing rankings, analytics, and conversion improvements, we can pair your build with a monthly retainer.',
  },
  {
    q: 'Can you fix or improve my existing site?',
    a: 'Yes — send me your current site or Facebook page using the Free Audit form below. I will send back a plain-English one-page audit showing what is working, what is costing you customers, and what to fix first.',
  },
];

export const BLOG_POSTS = [
  {
    slug: 'google-maps-and-website-trust-south-africa',
    title: 'Why South African Customers Check Google Maps & Your Website Before Calling',
    category: 'Local SEO',
    date: '14 Dec 2026',
    readTime: '4 min read',
    image: '/img/mascot-hero.jpg',
    excerpt: 'Reviews on Google Maps get you noticed — but most local buyers click your website link to verify trust before messaging or calling.',
    sections: [
      {
        heading: 'The 5-Second Local Trust Check',
        paragraphs: [
          'When someone searches for a local business in South Africa, they open 2 or 3 Google listings and tap the Website button.',
          'If your site is slow, outdated, or missing completely, buyers quietly move on to a competitor who looks ready to help.',
        ],
      },
      {
        heading: 'Fix Tracking & Mobile Speed First',
        paragraphs: [
          'Every Greenway Solutions build ships with fast mobile rendering, instant WhatsApp + call booking buttons, and analytics tracking so you can see exactly which visitors convert.',
        ],
      },
    ],
  },
  {
    slug: 'your-idea-and-beyond-without-scope-creep',
    title: 'How We Build "Your Idea, And Beyond" Without Surprise Scope Creep',
    category: 'Process',
    date: '10 Dec 2026',
    readTime: '3 min read',
    image: '/img/raah-sketch.jpg',
    excerpt: 'Most clients know what they want on day one, not what they will need in month three. Here is how we plan both upfront.',
    sections: [
      {
        heading: 'Start With Your Exact Idea',
        paragraphs: [
          'Messy notes, voice notes, or rough sketches are completely fine. Step one is capturing what you actually picture — never handing you a watered-down template.',
        ],
      },
      {
        heading: 'Plan "Beyond" Together Upfront',
        paragraphs: [
          'Before a single line of code is written, we agree together on the practical extras that save time later — analytics, SEO structure, and the admin screen you will need in month three — priced transparently into scope.',
        ],
      },
    ],
  },
  {
    slug: 'whatsapp-quote-buttons-convert-local-leads',
    title: 'Why Pairing a 20-Min Call Booking With Direct WhatsApp Wins More SA Clients',
    category: 'Conversion',
    date: '04 Dec 2026',
    readTime: '3 min read',
    image: '/img/raah-wave.jpg',
    excerpt: 'Some buyers want to book a calendar slot; others want to message you on WhatsApp immediately. Give them both cleanly.',
    sections: [
      {
        heading: 'Meet Local Buyers Where They Already Are',
        paragraphs: [
          'South African business owners live on WhatsApp. Making it effortless to either book a quick 20-minute call or send a direct WhatsApp message dramatically lifts enquiry rates.',
        ],
      },
    ],
  },
];

export const CALL_DAYS = ['Tomorrow', 'In 2 Days', 'This Week', 'Next Week'];
export const CALL_TIMES = ['09:00 SAST', '11:00 SAST', '14:00 SAST', '16:00 SAST'];
