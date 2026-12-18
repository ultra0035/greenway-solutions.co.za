// Greenway Solutions — Public Agency Website Router, Views & Live CRM Lead Capture
// Routes: "/" (Home), "/project-brief" (5-Step Client Brief), "/contact" (Request a Quote)
// Zero mention of internal backend tooling; every form saves directly to /api/inquiries -> Supabase CRM.

import {
  SERVICES,
  PACKAGES,
  WORK_SHOWCASE,
  PROCESS_STEPS,
  FAQS,
  BRIEF_STEPS,
  QUOTE_SITUATIONS,
  BRIEF_PAGE_OPTIONS,
} from './siteData.js';

const THEME_KEY = 'greenway_site_theme_v1';

const appState = {
  route: 'home', // 'home' | 'project-brief' | 'contact'
  theme: localStorage.getItem(THEME_KEY) || 'light',
  mobileMenuOpen: false,
  contactInfo: {
    companyName: 'Greenway Solutions',
    tagline: 'Bringing ideas to life',
    phone: '+27 67 000 0000',
    whatsapp: '+27 67 000 0000',
    email: 'info@greenwaysolutions.co.za',
    city: 'South Africa',
    configured: false,
  },
  // Quote Form (/contact)
  quoteForm: {
    name: '',
    company: '',
    email: '',
    phone: '',
    situation: '',
    packageInterest: '',
    goals: '',
    submitting: false,
    error: '',
    submitted: null,
  },
  // 5-Step Project Brief (/project-brief)
  briefStep: 1,
  briefForm: {
    name: '',
    company: '',
    email: '',
    phone: '',
    industry: '',
    location: '',
    website: '',
    businessSummary: '',
    targetAudience: '',
    packageInterest: 'Business Growth Site',
    websiteGoal: '',
    pagesNeeded: ['Home Page', 'Services / Offerings', 'Contact & WhatsApp Quote'],
    brandStyle: '',
    hasLogo: 'Yes, we have a logo',
    inspirationUrls: '',
    timeline: 'Within 2–4 weeks',
    extraNotes: '',
    submitting: false,
    error: '',
    submitted: null,
  },
};

function esc(val) {
  return String(val ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function waDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) return `27${digits.slice(1)}`;
  return digits;
}

function showToast(msg) {
  const root = document.getElementById('site-toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'site-toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function parsePathToRoute(pathname) {
  const clean = String(pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/project-brief' || clean === '/brief') return 'project-brief';
  if (clean === '/contact' || clean === '/quote') return 'contact';
  return 'home';
}

function navigate(path, { preselectPackage = '', scrollToId = '' } = {}) {
  const targetRoute = parsePathToRoute(path);
  appState.route = targetRoute;
  appState.mobileMenuOpen = false;

  if (preselectPackage) {
    appState.quoteForm.packageInterest = preselectPackage;
    if (QUOTE_SITUATIONS.includes(preselectPackage)) {
      appState.quoteForm.situation = preselectPackage;
    }
    appState.quoteForm.submitted = null;
    appState.briefForm.packageInterest = preselectPackage;
    appState.briefForm.submitted = null;
  }

  const nextUrl = targetRoute === 'project-brief' ? '/project-brief' : targetRoute === 'contact' ? '/contact' : '/';
  if (window.location.pathname !== nextUrl) {
    window.history.pushState({ route: targetRoute }, '', nextUrl);
  }

  updateDocumentTitle(targetRoute);
  render();

  if (scrollToId) {
    setTimeout(() => {
      document.getElementById(scrollToId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function updateDocumentTitle(route) {
  if (route === 'project-brief') {
    document.title = 'Client Project Brief — Greenway Solutions';
  } else if (route === 'contact') {
    document.title = 'Request a Quote — Greenway Solutions';
  } else {
    document.title = 'Greenway Solutions — Websites Built for Growing South African Businesses';
  }
}

function toggleTheme() {
  appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, appState.theme);
  document.documentElement.setAttribute('data-site-theme', appState.theme);
  render();
}

async function loadPublicConfig() {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) return;
    const cfg = await res.json();
    if (cfg?.publicContact) {
      appState.contactInfo = { ...appState.contactInfo, ...cfg.publicContact };
      render();
    }
  } catch {
    // Keep clean defaults
  }
}

// Inline crisp SVG icons
function svgIcon(name) {
  const attrs = 'width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  switch (name) {
    case 'moon':
      return `<svg ${attrs}><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
    case 'sun':
      return `<svg ${attrs}><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>`;
    case 'brief':
      return `<svg ${attrs}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`;
    case 'mail':
      return `<svg ${attrs}><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`;
    case 'phone':
      return `<svg ${attrs}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;
    case 'chat':
      return `<svg ${attrs}><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`;
    case 'clock':
      return `<svg ${attrs}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
    case 'pin':
      return `<svg ${attrs}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`;
    case 'send':
      return `<svg ${attrs}><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
    case 'menu':
      return `<svg ${attrs}><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`;
    default:
      return '';
  }
}

/* ---------- Header & Footer ---------- */
function renderNavbar() {
  const { route, theme, mobileMenuOpen } = appState;
  return `
    <header class="site-nav">
      <div class="container site-nav-inner">
        <a href="/" class="site-brand" data-nav-path="/">
          <img src="/img/logo-mark.png" alt="Greenway Solutions logo" />
          <div>
            <div class="site-brand-name">Greenway Solutions</div>
            <div class="site-brand-tag">Bringing ideas to life</div>
          </div>
        </a>

        <nav class="site-nav-links" aria-label="Main navigation">
          <button class="site-nav-link" data-section-jump="services">Services</button>
          <button class="site-nav-link" data-section-jump="packages">Packages</button>
          <button class="site-nav-link" data-section-jump="work">Work</button>
          <button class="site-nav-link" data-section-jump="about">About</button>
          <button class="site-nav-link" data-section-jump="faq">FAQ</button>
        </nav>

        <div class="site-nav-actions">
          <button class="theme-icon-btn" id="site-theme-toggle" aria-label="Toggle light or dark theme" title="Switch theme">
            ${theme === 'dark' ? svgIcon('sun') : svgIcon('moon')}
          </button>
          <a href="/project-brief" class="s-btn s-btn-hide-sm ${route === 'project-brief' ? 's-btn-accent' : ''}" data-nav-path="/project-brief">
            ${svgIcon('brief')} Project Brief
          </a>
          <a href="/contact" class="s-btn s-btn-primary s-btn-hide-sm" data-nav-path="/contact">
            ${svgIcon('mail')} Request a Quote
          </a>
          <button class="nav-hamburger" id="site-menu-toggle" aria-label="Toggle menu">
            ${svgIcon('menu')}
          </button>
        </div>
      </div>

      <div class="mobile-menu-panel ${mobileMenuOpen ? 'open' : ''}">
        <div class="mobile-menu-list">
          <button data-section-jump="services">Services</button>
          <button data-section-jump="packages">Packages</button>
          <button data-section-jump="work">Work</button>
          <button data-section-jump="about">About</button>
          <button data-section-jump="faq">FAQ</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <a href="/project-brief" class="s-btn ${route === 'project-brief' ? 's-btn-accent' : ''}" data-nav-path="/project-brief">Project Brief</a>
          <a href="/contact" class="s-btn s-btn-primary" data-nav-path="/contact">Request a Quote</a>
        </div>
      </div>
    </header>
  `;
}

function renderFooter() {
  const c = appState.contactInfo;
  const waNum = waDigits(c.whatsapp || c.phone);
  return `
    <footer class="site-footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <a href="/" class="site-brand" data-nav-path="/" style="margin-bottom:14px">
              <img src="/img/logo-mark.png" alt="Greenway Solutions" />
              <div>
                <div class="site-brand-name">Greenway Solutions</div>
                <div class="site-brand-tag">Bringing ideas to life</div>
              </div>
            </a>
            <p style="font-size:14px;color:var(--s-ink-secondary);max-width:300px;margin:0">
              Websites, booking flows, and digital foundations crafted for growing businesses across South Africa.
            </p>
          </div>

          <div class="footer-col">
            <h4>Explore</h4>
            <div class="footer-links">
              <button data-section-jump="services">Services</button>
              <button data-section-jump="packages">Website Packages</button>
              <button data-section-jump="work">Selected Work</button>
              <button data-section-jump="about">About Our Team</button>
            </div>
          </div>

          <div class="footer-col">
            <h4>Start a Project</h4>
            <div class="footer-links">
              <a href="/contact" data-nav-path="/contact">Request a Quote</a>
              <a href="/project-brief" data-nav-path="/project-brief">Client Project Brief</a>
              <button data-section-jump="faq">Frequently Asked Questions</button>
            </div>
          </div>

          <div class="footer-col">
            <h4>Direct Contact</h4>
            <div class="footer-links">
              ${waNum ? `<a href="https://wa.me/${waNum}?text=${encodeURIComponent('Hi Greenway Solutions, I would like to discuss a website for my business.')}" target="_blank" rel="noopener">WhatsApp Our Team ↗</a>` : ''}
              <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>
              <span style="font-size:13.5px;color:var(--s-ink-muted)">${esc(c.city)}</span>
            </div>
          </div>
        </div>

        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} Greenway Solutions. All rights reserved.</span>
          <a href="/admin" class="team-login-link">Team Login</a>
        </div>
      </div>
    </footer>
  `;
}

/* ---------- Home Page ("/") ---------- */
function renderHome() {
  return `
    <!-- Full-Bleed Editorial Hero with Founder & Team Photo -->
    <section class="hero-banner">
      <img class="hero-bg-img" src="/img/hero-team.jpg" alt="Greenway Solutions founder and web design team collaborating in South Africa" />
      <div class="hero-scrim" aria-hidden="true"></div>
      <div class="container hero-inner">
        <div class="hero-copy">
          <div class="eyebrow light">South African Web Design Team</div>
          <h1 class="hero-title">Websites built to win South African customers.</h1>
          <p class="hero-sub">
            Greenway Solutions designs and builds fast, mobile-first websites and WhatsApp quote systems that turn local searches into paying clients — bringing ideas to life.
          </p>
          <div class="hero-ctas">
            <a href="/contact" class="s-btn s-btn-primary s-btn-lg" data-nav-path="/contact">
              ${svgIcon('mail')} Request a Quote
            </a>
            <a href="/project-brief" class="s-btn s-btn-ghost-light s-btn-lg" data-nav-path="/project-brief">
              ${svgIcon('brief')} Start Project Brief
            </a>
          </div>
          <div class="hero-proof-bar">
            <span class="hero-proof-item"><span class="hero-proof-dot"></span>Direct Founder &amp; Team</span>
            <span class="hero-proof-item"><span class="hero-proof-dot"></span>Mobile-First &amp; Fast</span>
            <span class="hero-proof-item"><span class="hero-proof-dot"></span>WhatsApp &amp; Google Ready</span>
            <span class="hero-proof-item"><span class="hero-proof-dot"></span>Serving All of South Africa</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Services Section -->
    <section class="site-section" id="services">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">What We Build</div>
            <h2 class="section-title">Practical web design built for enquiries, not vanity.</h2>
            <p class="section-lead">
              Whether you are launching your first proper business website or upgrading an outdated page, every layout is built to make contacting you effortless.
            </p>
          </div>
        </div>

        <div class="grid-3">
          ${SERVICES.map((s) => `
            <article class="service-card">
              <div class="service-num">${esc(s.num)}</div>
              <h3>${esc(s.title)}</h3>
              <p>${esc(s.description)}</p>
              <div class="service-tags">
                ${s.tags.map((t) => `<span class="s-tag">${esc(t)}</span>`).join('')}
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- Scope Packages Section (Quote-Driven, Zero Fixed Prices) -->
    <section class="site-section alt" id="packages">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Website Packages</div>
            <h2 class="section-title">Clear scope tiers, quoted around your goals.</h2>
            <p class="section-lead">
              Choose the scope that fits your stage of growth. We provide a tailored ZAR quotation after a brief review — once-off build or ongoing care options available.
            </p>
          </div>
          <a href="/project-brief" class="s-btn" data-nav-path="/project-brief">Not sure? Fill the 5-min Brief →</a>
        </div>

        <div class="grid-3">
          ${PACKAGES.map((pkg) => `
            <article class="pkg-card ${pkg.featured ? 'featured' : ''}">
              <span class="pkg-badge">${esc(pkg.badge)}</span>
              <div>
                <h3>${esc(pkg.name)}</h3>
                <p class="pkg-ideal" style="margin-top:8px">${esc(pkg.idealFor)}</p>
              </div>
              <ul class="pkg-list">
                ${pkg.deliverables.map((item) => `
                  <li>
                    <span class="pkg-check">✓</span>
                    <span>${esc(item)}</span>
                  </li>
                `).join('')}
              </ul>
              <div class="pkg-foot">
                <button class="s-btn ${pkg.featured ? 's-btn-accent' : 's-btn-primary'} s-btn-lg" data-quote-pkg="${esc(pkg.id)}" style="width:100%">
                  Request a Quote →
                </button>
                <div class="pkg-note">Tailored ZAR quote · Fast turnaround</div>
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- Work Showcase Section -->
    <section class="site-section" id="work">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Selected Work &amp; Concepts</div>
            <h2 class="section-title">Designed for real South African industries.</h2>
            <p class="section-lead">
              From 24/7 emergency trades to booking-led studios and local retail brands — clean interfaces that look trustworthy on every screen.
            </p>
          </div>
          <a href="/contact" class="s-btn" data-nav-path="/contact">Build Yours Next →</a>
        </div>

        <div class="grid-3">
          ${WORK_SHOWCASE.map((w) => `
            <article class="work-card">
              <div class="work-thumb-wrap">
                <img src="${esc(w.image)}" alt="${esc(w.title)} website showcase" loading="lazy" />
              </div>
              <div class="work-body">
                <div class="work-meta">
                  <span>${esc(w.category)}</span>
                  <span>${esc(w.location)}</span>
                </div>
                <h3>${esc(w.title)}</h3>
                <p>${esc(w.summary)}</p>
                <div class="work-outcome">
                  <span>${esc(w.outcome)}</span>
                  <button class="s-btn" style="padding:5px 11px;font-size:12px" data-quote-pkg="${esc(w.packageFit)}">Similar Site →</button>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- 4-Step Build Process -->
    <section class="site-section alt">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">How We Work</div>
            <h2 class="section-title">From brief to live website in 4 clear steps.</h2>
            <p class="section-lead">
              No confusing agency jargon or disappearing acts. You see progress at every stage and communicate directly with the people building your site.
            </p>
          </div>
        </div>

        <div class="grid-4">
          ${PROCESS_STEPS.map((st) => `
            <div class="process-card">
              <div class="process-step-num">${esc(st.step)}</div>
              <h3>${esc(st.title)}</h3>
              <p>${esc(st.text)}</p>
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- About Founder & Team Split -->
    <section class="site-section" id="about">
      <div class="container about-grid">
        <div class="about-photo-frame">
          <img src="/img/hero-team.jpg" alt="Greenway Solutions team working together" loading="lazy" />
        </div>
        <div>
          <div class="eyebrow">About Greenway Solutions</div>
          <h2 class="section-title">A real South African team bringing ideas to life.</h2>
          <p class="section-lead" style="margin-bottom:16px">
            Great local businesses lose enquiries every day simply because their website is slow, confusing, or missing altogether. We started Greenway Solutions to fix that with honest craftsmanship and direct communication.
          </p>
          <p style="font-size:15px;color:var(--s-ink-secondary);margin:0">
            When you work with us, you speak directly with our founder and build team on WhatsApp or email — from initial brief right through to launch day and beyond.
          </p>

          <div class="about-stats">
            <div>
              <div class="about-stat-val">1–3 Wks</div>
              <div class="about-stat-label">Typical launch time</div>
            </div>
            <div>
              <div class="about-stat-val">100%</div>
              <div class="about-stat-label">Mobile-first builds</div>
            </div>
            <div>
              <div class="about-stat-val">Nationwide</div>
              <div class="about-stat-label">South Africa support</div>
            </div>
          </div>

          <div style="display:flex;gap:12px;flex-wrap:wrap">
            <a href="/contact" class="s-btn s-btn-primary s-btn-lg" data-nav-path="/contact">Talk to Our Team</a>
            <a href="/project-brief" class="s-btn s-btn-lg" data-nav-path="/project-brief">Start Project Brief</a>
          </div>
        </div>
      </div>
    </section>

    <!-- FAQ Section -->
    <section class="site-section alt" id="faq">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Questions Answered</div>
            <h2 class="section-title">Practical answers before we start.</h2>
          </div>
        </div>

        <div class="faq-list">
          ${FAQS.map((f, idx) => `
            <details class="faq-item" ${idx === 0 ? 'open' : ''}>
              <summary>${esc(f.q)}</summary>
              <div class="faq-answer">${esc(f.a)}</div>
            </details>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- Closing CTA Band -->
    <section class="site-section">
      <div class="container">
        <div class="cta-band">
          <div>
            <div class="eyebrow light">Ready to Launch?</div>
            <h2>Give your business a website that actually brings in clients.</h2>
            <p>Send a quick quote request or share your full vision through our guided Project Brief — we typically reply within one business day.</p>
          </div>
          <div style="display:flex;gap:12px;flex-wrap:wrap">
            <a href="/contact" class="s-btn s-btn-accent s-btn-lg" data-nav-path="/contact">${svgIcon('mail')} Request a Quote</a>
            <a href="/project-brief" class="s-btn s-btn-ghost-light s-btn-lg" data-nav-path="/project-brief">${svgIcon('brief')} Project Brief</a>
          </div>
        </div>
      </div>
    </section>
  `;
}

/* ---------- Client Project Brief Page ("/project-brief") ---------- */
function renderProjectBrief() {
  const stepNum = appState.briefStep;
  const stepMeta = BRIEF_STEPS.find((s) => s.num === stepNum) || BRIEF_STEPS[0];
  const f = appState.briefForm;
  const c = appState.contactInfo;
  const waNum = waDigits(c.whatsapp || c.phone);

  const isStepDone = (num) => {
    if (num === 1) return Boolean(f.name.trim() && f.company.trim() && f.email.trim());
    if (num === 2) return Boolean(f.industry.trim() || f.businessSummary.trim());
    if (num === 3) return Boolean(f.websiteGoal.trim() || f.pagesNeeded.length);
    if (num === 4) return Boolean(f.brandStyle.trim() || f.hasLogo);
    if (num === 5) return Boolean(f.timeline);
    return false;
  };

  let stepBody = '';
  if (f.submitted) {
    const waText = `Hi Greenway Solutions! I just submitted our Project Brief for ${f.company || f.name} (${f.packageInterest || 'Website'}). Looking forward to chatting!`;
    stepBody = `
      <div class="success-panel">
        <div class="success-icon">✓</div>
        <h2 style="font-family:var(--font-display);margin:0;font-size:26px">Project Brief Received!</h2>
        <p style="color:var(--s-ink-secondary);max-width:480px;margin:0">
          Thank you, <strong>${esc(f.name)}</strong>. Our team has received the project brief for <strong>${esc(f.company || f.name)}</strong> and will get back to you within one business day with clear next steps and a tailored quote.
        </p>
        <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:8px">
          ${waNum ? `<a class="s-btn s-btn-primary s-btn-lg" href="https://wa.me/${waNum}?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener">${svgIcon('chat')} Also Say Hi on WhatsApp ↗</a>` : ''}
          <a href="/" class="s-btn s-btn-lg" data-nav-path="/">Back to Home</a>
        </div>
      </div>
    `;
  } else if (stepNum === 1) {
    stepBody = `
      <div class="s-form-grid">
        <div class="s-field">
          <label for="bf-name">Contact name *</label>
          <input class="s-input" id="bf-name" data-bf="name" value="${esc(f.name)}" placeholder="e.g. Lerato Maseko" required />
        </div>
        <div class="s-field">
          <label for="bf-company">Business name *</label>
          <input class="s-input" id="bf-company" data-bf="company" value="${esc(f.company)}" placeholder="e.g. Sandton Plumbing Works" required />
        </div>
        <div class="s-field">
          <label for="bf-email">Email address *</label>
          <input class="s-input" id="bf-email" type="email" data-bf="email" value="${esc(f.email)}" placeholder="name@company.co.za" required />
        </div>
        <div class="s-field">
          <label for="bf-phone">Phone / WhatsApp number</label>
          <input class="s-input mono" id="bf-phone" data-bf="phone" value="${esc(f.phone)}" placeholder="e.g. 082 123 4567" />
        </div>
      </div>
    `;
  } else if (stepNum === 2) {
    stepBody = `
      <div class="s-form-grid">
        <div class="s-field">
          <label for="bf-industry">Industry / Niche</label>
          <input class="s-input" id="bf-industry" data-bf="industry" value="${esc(f.industry)}" placeholder="e.g. Plumbing, Laundromat, Salon, Retail" />
        </div>
        <div class="s-field">
          <label for="bf-location">City / Service Area</label>
          <input class="s-input" id="bf-location" data-bf="location" value="${esc(f.location)}" placeholder="e.g. Sandton, Cape Town, Nationwide" />
        </div>
        <div class="s-field span-2">
          <label for="bf-website">Current website (if you have one)</label>
          <input class="s-input" id="bf-website" data-bf="website" value="${esc(f.website)}" placeholder="https://... (leave blank if this is a brand new site)" />
        </div>
        <div class="s-field span-2">
          <label for="bf-summary">What does your business do &amp; who are your main customers?</label>
          <textarea class="s-textarea" id="bf-summary" data-bf="businessSummary" placeholder="Tell us about your core services, what makes clients choose you, and the areas you serve...">${esc(f.businessSummary)}</textarea>
        </div>
      </div>
    `;
  } else if (stepNum === 3) {
    stepBody = `
      <div class="s-form-grid">
        <div class="s-field span-2">
          <label for="bf-package">Which package scope feels closest?</label>
          <select class="s-select" id="bf-package" data-bf="packageInterest">
            ${PACKAGES.map((p) => `<option value="${esc(p.id)}" ${f.packageInterest === p.id ? 'selected' : ''}>${esc(p.name)} — ${esc(p.badge)}</option>`).join('')}
            <option value="Not sure yet" ${f.packageInterest === 'Not sure yet' ? 'selected' : ''}>Not sure yet — recommend the best fit</option>
          </select>
        </div>
        <div class="s-field span-2">
          <label>Pages &amp; features you would like</label>
          <div class="chip-grid">
            ${BRIEF_PAGE_OPTIONS.map((pg) => {
              const active = f.pagesNeeded.includes(pg);
              return `<button type="button" class="select-chip ${active ? 'active' : ''}" data-bf-page="${esc(pg)}">${active ? '✓ ' : ''}${esc(pg)}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="s-field span-2">
          <label for="bf-goal">What is the #1 action visitors should take on your website?</label>
          <textarea class="s-textarea" id="bf-goal" data-bf="websiteGoal" placeholder="e.g. Message us on WhatsApp for a fast quote, book an appointment online, or call our emergency team...">${esc(f.websiteGoal)}</textarea>
        </div>
      </div>
    `;
  } else if (stepNum === 4) {
    stepBody = `
      <div class="s-form-grid">
        <div class="s-field span-2">
          <label for="bf-logo">Do you already have a logo &amp; brand colours?</label>
          <select class="s-select" id="bf-logo" data-bf="hasLogo">
            ${['Yes, we have a logo', 'We have a logo but want a fresher look', 'No logo yet — need guidance'].map((opt) => `<option ${f.hasLogo === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
          </select>
        </div>
        <div class="s-field span-2">
          <label for="bf-style">Visual feel you prefer (optional)</label>
          <input class="s-input" id="bf-style" data-bf="brandStyle" value="${esc(f.brandStyle)}" placeholder="e.g. Clean & modern, warm & welcoming, bold & corporate..." />
        </div>
        <div class="s-field span-2">
          <label for="bf-inspo">Any websites you admire? (optional)</label>
          <textarea class="s-textarea" id="bf-inspo" data-bf="inspirationUrls" style="min-height:95px" placeholder="Paste 1–3 website links you like and briefly mention why...">${esc(f.inspirationUrls)}</textarea>
        </div>
      </div>
    `;
  } else {
    stepBody = `
      <div class="s-form-grid">
        <div class="s-field span-2">
          <label for="bf-timeline">When would you ideally like to launch?</label>
          <select class="s-select" id="bf-timeline" data-bf="timeline">
            ${['As soon as possible (1–2 weeks)', 'Within 2–4 weeks', 'Within 1–2 months', 'Flexible / planning ahead'].map((t) => `<option ${f.timeline === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
        </div>
        <div class="s-field span-2">
          <label for="bf-notes">Anything else we should know? (optional)</label>
          <textarea class="s-textarea" id="bf-notes" data-bf="extraNotes" placeholder="Domain status, photos you have, special integrations, or questions for our team...">${esc(f.extraNotes)}</textarea>
        </div>
      </div>
    `;
  }

  return `
    <section class="subpage-hero">
      <img class="hero-bg-img" src="/img/hero-team.jpg" alt="Greenway Solutions team" />
      <div class="hero-scrim" aria-hidden="true"></div>
      <div class="subpage-hero-inner">
        <div class="eyebrow light" style="justify-content:center">Client Project Brief</div>
        <h1>Give us the foundations for your website.</h1>
        <p>Tell us about your business, your customers, the content and the visual direction. It is fine to leave optional details open for discussion.</p>
        <div class="subpage-duration">${svgIcon('clock')} Usually takes 5–10 minutes</div>
      </div>
    </section>

    <div class="container brief-shell">
      <div class="brief-grid">
        <aside class="brief-sidebar">
          <div class="brief-side-label">In This Brief</div>
          <div class="brief-steps-list">
            ${BRIEF_STEPS.map((st) => {
              const done = st.num < stepNum && isStepDone(st.num);
              return `
                <button type="button" class="brief-step-btn ${st.num === stepNum ? 'active' : ''} ${done ? 'done' : ''}" data-brief-step="${st.num}">
                  <span class="brief-step-circle">${done ? '✓' : st.num}</span>
                  <span>${esc(st.label)}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="brief-side-note">
            Do not include passwords or sensitive banking information. We will follow up directly to confirm scope and quote.
          </div>
        </aside>

        <div class="brief-card">
          ${!f.submitted ? `
            <div class="brief-card-head">
              <div class="brief-head-badge">${stepMeta.num}</div>
              <div>
                <div class="brief-step-kicker">${esc(stepMeta.kicker)}</div>
                <h2>${esc(stepMeta.title)}</h2>
              </div>
            </div>
            ${f.error ? `<div class="form-alert">${esc(f.error)}</div>` : ''}
          ` : ''}

          <form id="project-brief-form">
            ${stepBody}

            ${!f.submitted ? `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:28px;padding-top:20px;border-top:1px solid var(--s-border);flex-wrap:wrap">
                <div>
                  ${stepNum > 1 ? `<button type="button" class="s-btn" id="brief-prev-btn">← Back</button>` : `<span style="font-size:12.5px;color:var(--s-ink-muted)">Step ${stepNum} of 5</span>`}
                </div>
                <div>
                  ${stepNum < 5
                    ? `<button type="button" class="s-btn s-btn-primary s-btn-lg" id="brief-next-btn">Continue to ${esc(BRIEF_STEPS[stepNum].label)} →</button>`
                    : `<button type="submit" class="s-btn s-btn-primary s-btn-lg" id="brief-submit-btn" ${f.submitting ? 'disabled' : ''}>${svgIcon('send')} ${f.submitting ? 'Submitting Brief...' : 'Submit Project Brief'}</button>`}
                </div>
              </div>
            ` : ''}
          </form>
        </div>
      </div>
    </div>
  `;
}

/* ---------- Request a Quote / Contact Page ("/contact") ---------- */
function renderContact() {
  const f = appState.quoteForm;
  const c = appState.contactInfo;
  const waNum = waDigits(c.whatsapp || c.phone);
  const waHref = `https://wa.me/${waNum}?text=${encodeURIComponent('Hi Greenway Solutions, I would like to discuss a website for my business.')}`;
  const telHref = `tel:${String(c.phone || '').replace(/[^\d+]/g, '')}`;
  const goalsLen = (f.goals || '').length;

  return `
    <section class="subpage-hero" style="min-height:250px;padding:54px 20px 88px">
      <img class="hero-bg-img" src="/img/hero-team.jpg" alt="Greenway Solutions team" />
      <div class="hero-scrim" aria-hidden="true"></div>
      <div class="subpage-hero-inner">
        <div class="eyebrow light" style="justify-content:center">Request a Quote</div>
        <h1>Let’s talk about your website.</h1>
        <p>Share a few practical details below and our team will come back with clear advice and a tailored ZAR quotation.</p>
      </div>
    </section>

    <div class="container contact-shell">
      <div class="contact-grid">
        <!-- Left White Quote Form Card -->
        <div class="contact-form-card">
          ${f.submitted ? `
            <div class="success-panel">
              <div class="success-icon">✓</div>
              <h2 style="font-family:var(--font-display);margin:0;font-size:26px">Quote Request Sent!</h2>
              <p style="color:var(--s-ink-secondary);max-width:460px;margin:0">
                Thanks <strong>${esc(f.name)}</strong> — we received your request${f.company ? ` for <strong>${esc(f.company)}</strong>` : ''}. Our team will respond within one business day.
              </p>
              <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:8px">
                ${waNum ? `<a class="s-btn s-btn-primary s-btn-lg" href="https://wa.me/${waNum}?text=${encodeURIComponent(`Hi Greenway Solutions! I just requested a quote for ${f.company || f.name} (${f.situation || 'Website'}).`)}" target="_blank" rel="noopener">${svgIcon('chat')} Message Us on WhatsApp ↗</a>` : ''}
                <button class="s-btn s-btn-lg" id="quote-send-another">Send Another Enquiry</button>
              </div>
            </div>
          ` : `
            <div class="eyebrow">Tell Us About Your Business</div>
            <h2 style="font-family:var(--font-display);font-size:28px;font-weight:800;letter-spacing:-0.025em;margin:0 0 6px">Start with a few practical details.</h2>
            <p style="font-size:13.5px;color:var(--s-ink-muted);margin:0 0 24px">Fields marked * are required.</p>

            ${f.error ? `<div class="form-alert">${esc(f.error)}</div>` : ''}

            <form id="quote-request-form" class="s-form-grid">
              <div class="s-field">
                <label for="qf-name">Your name *</label>
                <input class="s-input" id="qf-name" data-qf="name" value="${esc(f.name)}" placeholder="e.g. Thabo Mokoena" required />
              </div>
              <div class="s-field">
                <label for="qf-company">Business name</label>
                <input class="s-input" id="qf-company" data-qf="company" value="${esc(f.company)}" placeholder="e.g. Kasi Roast Coffee" />
              </div>
              <div class="s-field">
                <label for="qf-email">Email address *</label>
                <input class="s-input" id="qf-email" type="email" data-qf="email" value="${esc(f.email)}" placeholder="name@business.co.za" required />
              </div>
              <div class="s-field">
                <label for="qf-phone">Phone / WhatsApp number</label>
                <input class="s-input mono" id="qf-phone" data-qf="phone" value="${esc(f.phone)}" placeholder="e.g. 082 213 7232" />
              </div>

              <div class="s-field span-2">
                <label for="qf-situation">What best describes your situation? *</label>
                <select class="s-select" id="qf-situation" data-qf="situation" required>
                  <option value="" ${!f.situation ? 'selected' : ''}>Choose an option</option>
                  ${QUOTE_SITUATIONS.map((opt) => `<option value="${esc(opt)}" ${f.situation === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
                </select>
              </div>

              <div class="s-field span-2">
                <label for="qf-goals">What should the website help your business do? *</label>
                <textarea class="s-textarea" id="qf-goals" data-qf="goals" maxlength="2000" required placeholder="Mention your services, customers, and existing website if you have one.">${esc(f.goals)}</textarea>
                <div class="s-helper-row">
                  <span>Do not include passwords or sensitive information.</span>
                  <span class="mono" id="qf-char-count">${goalsLen} / 2,000</span>
                </div>
              </div>

              <div class="s-field span-2" style="margin-top:6px">
                <div>
                  <button type="submit" class="s-btn s-btn-primary s-btn-lg" id="qf-submit-btn" ${f.submitting ? 'disabled' : ''}>
                    ${svgIcon('send')} ${f.submitting ? 'Sending Request...' : 'Request my quote'}
                  </button>
                </div>
                <span style="font-size:12.5px;color:var(--s-ink-muted);margin-top:6px">
                  Prefer a guided step-by-step form? <a href="/project-brief" data-nav-path="/project-brief" style="color:var(--s-brand);font-weight:600">Complete our Project Brief →</a>
                </span>
              </div>
            </form>
          `}
        </div>

        <!-- Right Deep Slate Direct Contact Panel -->
        <aside class="contact-direct-card">
          <div class="eyebrow light">Prefer Another Way?</div>
          <h2>Speak to our team directly.</h2>
          <p class="contact-direct-sub">Website enquiries are welcome from businesses across South Africa.</p>

          <div class="direct-channel-list">
            <a class="direct-tile" href="${esc(waHref)}" target="_blank" rel="noopener">
              <div class="direct-tile-icon">${svgIcon('chat')}</div>
              <div>
                <div class="direct-tile-label">WhatsApp</div>
                <div class="direct-tile-val">Start a conversation</div>
              </div>
              <span class="direct-tile-arrow">↗</span>
            </a>

            <a class="direct-tile" href="${esc(telHref)}">
              <div class="direct-tile-icon">${svgIcon('phone')}</div>
              <div>
                <div class="direct-tile-label">Telephone</div>
                <div class="direct-tile-val mono">${esc(c.phone)}</div>
              </div>
              <span class="direct-tile-arrow">↗</span>
            </a>

            <a class="direct-tile" href="mailto:${esc(c.email)}">
              <div class="direct-tile-icon">${svgIcon('mail')}</div>
              <div>
                <div class="direct-tile-label">Email</div>
                <div class="direct-tile-val" style="word-break:break-word">${esc(c.email)}</div>
              </div>
              <span class="direct-tile-arrow">↗</span>
            </a>

            <div class="direct-meta-box">
              <div class="direct-meta-title">${svgIcon('clock')} Expected response time</div>
              <div class="direct-meta-text">Usually within one business day, Monday to Friday.</div>
            </div>

            <div class="direct-meta-box">
              <div class="direct-meta-title">${svgIcon('pin')} Service area</div>
              <div class="direct-meta-text"><strong>${esc(c.city)}</strong> — managed remotely with clear communication throughout.</div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  `;
}

/* ---------- Form Submission Helpers ---------- */
async function submitInquiry(payload) {
  const res = await fetch('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not send your request right now. Please try WhatsApp or email directly.');
  }
  return data;
}

/* ---------- Render & Bind ---------- */
function render() {
  document.documentElement.setAttribute('data-site-theme', appState.theme);
  const root = document.getElementById('site-app');
  if (!root) return;

  const mainHtml =
    appState.route === 'project-brief'
      ? renderProjectBrief()
      : appState.route === 'contact'
        ? renderContact()
        : renderHome();

  root.innerHTML = `
    ${renderNavbar()}
    <main>${mainHtml}</main>
    ${renderFooter()}
  `;

  bindEvents(root);
}

function bindEvents(root) {
  root.querySelector('#site-theme-toggle')?.addEventListener('click', toggleTheme);
  root.querySelector('#site-menu-toggle')?.addEventListener('click', () => {
    appState.mobileMenuOpen = !appState.mobileMenuOpen;
    render();
  });

  root.querySelectorAll('[data-nav-path]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(el.getAttribute('data-nav-path'));
    });
  });

  root.querySelectorAll('[data-section-jump]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      navigate('/', { scrollToId: el.getAttribute('data-section-jump') });
    });
  });

  root.querySelectorAll('[data-quote-pkg]').forEach((el) => {
    el.addEventListener('click', () => {
      navigate('/contact', { preselectPackage: el.getAttribute('data-quote-pkg') });
    });
  });

  // Contact / Quote form bindings
  root.querySelectorAll('[data-qf]').forEach((el) => {
    const key = el.getAttribute('data-qf');
    el.addEventListener('input', (e) => {
      appState.quoteForm[key] = e.target.value;
      if (key === 'goals') {
        const counter = root.querySelector('#qf-char-count');
        if (counter) counter.textContent = `${e.target.value.length} / 2,000`;
      }
    });
    el.addEventListener('change', (e) => {
      appState.quoteForm[key] = e.target.value;
    });
  });

  root.querySelector('#quote-send-another')?.addEventListener('click', () => {
    appState.quoteForm = {
      name: '', company: '', email: '', phone: '', situation: '', packageInterest: '', goals: '',
      submitting: false, error: '', submitted: null,
    };
    render();
  });

  root.querySelector('#quote-request-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = appState.quoteForm;
    if (!f.name.trim() || !f.email.trim() || !f.situation || !f.goals.trim()) {
      f.error = 'Please fill in all required fields marked with *.';
      render();
      return;
    }
    f.submitting = true;
    f.error = '';
    render();
    try {
      const result = await submitInquiry({
        type: 'quote',
        name: f.name,
        company: f.company,
        email: f.email,
        phone: f.phone,
        situation: f.situation,
        packageInterest: f.packageInterest || f.situation,
        goals: f.goals,
      });
      f.submitted = result;
      showToast('Quote request sent — we will reply within 1 business day!');
    } catch (err) {
      f.error = err.message;
    } finally {
      f.submitting = false;
      render();
    }
  });

  // Project Brief 5-step bindings
  root.querySelectorAll('[data-brief-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (appState.briefForm.submitted) return;
      appState.briefForm.error = '';
      appState.briefStep = Number(btn.getAttribute('data-brief-step')) || 1;
      render();
    });
  });

  root.querySelectorAll('[data-bf]').forEach((el) => {
    const key = el.getAttribute('data-bf');
    el.addEventListener('input', (e) => { appState.briefForm[key] = e.target.value; });
    el.addEventListener('change', (e) => { appState.briefForm[key] = e.target.value; });
  });

  root.querySelectorAll('[data-bf-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pageName = btn.getAttribute('data-bf-page');
      const cur = appState.briefForm.pagesNeeded;
      appState.briefForm.pagesNeeded = cur.includes(pageName)
        ? cur.filter((x) => x !== pageName)
        : [...cur, pageName];
      render();
    });
  });

  root.querySelector('#brief-prev-btn')?.addEventListener('click', () => {
    appState.briefForm.error = '';
    appState.briefStep = Math.max(1, appState.briefStep - 1);
    render();
  });

  root.querySelector('#brief-next-btn')?.addEventListener('click', () => {
    const f = appState.briefForm;
    if (appState.briefStep === 1 && (!f.name.trim() || !f.company.trim() || !f.email.trim())) {
      f.error = 'Please enter your contact name, business name, and email address before continuing.';
      render();
      return;
    }
    f.error = '';
    appState.briefStep = Math.min(5, appState.briefStep + 1);
    render();
    window.scrollTo({ top: 180, behavior: 'smooth' });
  });

  root.querySelector('#project-brief-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = appState.briefForm;
    if (!f.name.trim() || !f.company.trim() || !f.email.trim()) {
      f.error = 'Please complete Step 1 (Contact name, Business name & Email) before submitting.';
      appState.briefStep = 1;
      render();
      return;
    }
    f.submitting = true;
    f.error = '';
    render();
    try {
      const result = await submitInquiry({
        type: 'project_brief',
        name: f.name,
        company: f.company,
        email: f.email,
        phone: f.phone,
        industry: f.industry || 'Website Inquiry',
        location: f.location,
        website: f.website,
        businessSummary: f.businessSummary,
        targetAudience: f.targetAudience,
        packageInterest: f.packageInterest,
        websiteGoal: f.websiteGoal,
        pagesNeeded: f.pagesNeeded,
        brandStyle: f.brandStyle,
        hasLogo: f.hasLogo,
        inspirationUrls: f.inspirationUrls,
        timeline: f.timeline,
        extraNotes: f.extraNotes,
      });
      f.submitted = result;
      showToast('Project Brief submitted — our team will review and reply shortly!');
    } catch (err) {
      f.error = err.message;
    } finally {
      f.submitting = false;
      render();
    }
  });
}

// Boot
appState.route = parsePathToRoute(window.location.pathname);
updateDocumentTitle(appState.route);
window.addEventListener('popstate', () => {
  appState.route = parsePathToRoute(window.location.pathname);
  updateDocumentTitle(appState.route);
  render();
});

render();
loadPublicConfig();
