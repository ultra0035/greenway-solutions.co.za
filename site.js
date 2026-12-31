// Greenway Solutions — Production Public Website SPA
// Pages: "/" (Landing + Free Audit + Book 20-Min Call), "/case-studies" (& /:slug), "/testimonials" (Video Reel), "/blog" (& /:slug), "/contact"
// Live CRM integration: POST /api/inquiries (Free 1-Page Audit -> tagged "audit", Book 20-Min Call -> CRM + Meetings Calendar)
// Dynamic per-route SEO (<title>, meta description, canonical, Open Graph, JSON-LD). Zero mention of internal backend tooling.

import {
  SITE_ORIGIN,
  PROOF_PROJECTS,
  OFFERS,
  FAQS,
  BLOG_POSTS,
  CALL_DAYS,
  CALL_TIMES,
} from './siteData.js';

const THEME_KEY = 'greenway_site_theme_v1';

const appState = {
  route: 'home', // 'home' | 'case-studies' | 'case-study-detail' | 'testimonials' | 'blog' | 'blog-detail' | 'contact'
  slug: '',
  theme: localStorage.getItem(THEME_KEY) || 'light',
  mobileMenuOpen: false,
  blogFilter: 'All',
  activeVideoSlug: null,
  contactInfo: {
    companyName: 'Greenway Solutions',
    tagline: 'Your idea, and beyond',
    phone: '+27 67 000 0000',
    whatsapp: '+27 67 000 0000',
    email: 'aaron@greenwaysolutions.co.za',
    city: 'South Africa',
    configured: false,
  },
  auditForm: {
    name: '',
    business: '',
    link: '',
    whatsapp: '',
    submitting: false,
    submitted: false,
    error: '',
  },
  callForm: {
    day: 'Tomorrow',
    time: '11:00 SAST',
    name: '',
    business: '',
    whatsapp: '',
    need: '',
    submitting: false,
    submitted: false,
    error: '',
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

function waLink(text) {
  const digits = String(appState.contactInfo.whatsapp || appState.contactInfo.phone || '').replace(/\D/g, '');
  const num = digits.startsWith('0') && digits.length === 10 ? `27${digits.slice(1)}` : digits;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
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

function svgIcon(name) {
  const a = 'width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const map = {
    moon: `<svg ${a}><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
    sun: `<svg ${a}><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>`,
    cal: `<svg ${a}><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    chat: `<svg ${a}><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    mail: `<svg ${a}><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`,
    pin: `<svg ${a}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
    send: `<svg ${a}><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
    menu: `<svg ${a}><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`,
    play: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  };
  return map[name] || '';
}

function parseLocation(pathname) {
  const clean = String(pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/contact' || clean === '/quote' || clean === '/project-brief' || clean === '/brief') {
    return { route: 'contact', slug: '' };
  }
  if (clean === '/testimonials') return { route: 'testimonials', slug: '' };
  if (clean === '/case-studies' || clean === '/work') return { route: 'case-studies', slug: '' };
  if (clean.startsWith('/case-studies/')) {
    const slug = clean.slice('/case-studies/'.length);
    if (PROOF_PROJECTS.some((p) => p.slug === slug)) return { route: 'case-study-detail', slug };
    return { route: 'case-studies', slug: '' };
  }
  if (clean === '/blog') return { route: 'blog', slug: '' };
  if (clean.startsWith('/blog/')) {
    const slug = clean.slice('/blog/'.length);
    if (BLOG_POSTS.some((b) => b.slug === slug)) return { route: 'blog-detail', slug };
    return { route: 'blog', slug: '' };
  }
  return { route: 'home', slug: '' };
}

function routeToPath(route, slug = '') {
  switch (route) {
    case 'contact': return '/contact';
    case 'testimonials': return '/testimonials';
    case 'case-studies': return '/case-studies';
    case 'case-study-detail': return `/case-studies/${slug}`;
    case 'blog': return '/blog';
    case 'blog-detail': return `/blog/${slug}`;
    default: return '/';
  }
}

/* ---------- Dynamic Per-Route SEO (Title, Description, Canonical, OG, Twitter, JSON-LD) ---------- */
function setMetaTag(selector, attr, value) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

function updateSeoMeta() {
  const { route, slug } = appState;
  const path = routeToPath(route, slug);
  const canonicalUrl = `${SITE_ORIGIN}${path}`;

  let title = 'Greenway Solutions — Websites, SEO & Dashboards for South African Businesses';
  let description = 'Websites, SEO, and custom dashboards built by Aaron Tatenda Mutsvanga for South African businesses. Tell me your idea — I build it exactly, and then some.';
  let ogImage = `${SITE_ORIGIN}/img/mascot-hero.jpg`;
  let jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: 'Greenway Solutions',
    founder: { '@type': 'Person', name: 'Aaron Tatenda Mutsvanga' },
    description,
    url: canonicalUrl,
    logo: `${SITE_ORIGIN}/img/logo-mark.png`,
    image: ogImage,
    areaServed: { '@type': 'Country', name: 'South Africa' },
    serviceType: ['Web Design', 'Local SEO & Conversion Tracking', 'Custom Dashboards', 'Fleet & POS Systems'],
  };

  if (route === 'case-studies') {
    title = 'Case Studies — Dynamic Rental, SongaPay & KOTTO | Greenway Solutions';
    description = 'Real operational builds by Greenway Solutions: Dynamic Rental fleet management, SongaPay for 500+ drivers, and KOTTO electric motorcycle website redesign.';
  } else if (route === 'case-study-detail') {
    const p = PROOF_PROJECTS.find((x) => x.slug === slug) || PROOF_PROJECTS[0];
    title = `${p.name} Case Study — ${p.headlineResult} | Greenway Solutions`;
    description = p.oneLiner;
  } else if (route === 'testimonials') {
    title = 'Client Video Testimonials | Greenway Solutions South Africa';
    description = 'Watch short, unscripted client video stories from Dynamic Rental, SongaPay, and KOTTO.';
  } else if (route === 'blog') {
    title = 'Blog & Local SEO Guides | Greenway Solutions South Africa';
    description = 'Practical web, SEO, and custom software playbooks from Aaron Tatenda Mutsvanga for growing South African businesses.';
  } else if (route === 'blog-detail') {
    const post = BLOG_POSTS.find((b) => b.slug === slug) || BLOG_POSTS[0];
    title = `${post.title} | Greenway Solutions Blog`;
    description = post.excerpt;
    ogImage = `${SITE_ORIGIN}${post.image}`;
    jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: post.title,
      description: post.excerpt,
      image: ogImage,
      author: { '@type': 'Person', name: 'Aaron Tatenda Mutsvanga' },
      publisher: { '@type': 'Organization', name: 'Greenway Solutions', logo: `${SITE_ORIGIN}/img/logo-mark.png` },
      mainEntityOfPage: canonicalUrl,
    };
  } else if (route === 'contact') {
    title = 'Book a Free 20-Min Call or Contact Aaron | Greenway Solutions';
    description = 'Book a free 20-minute call or message Aaron directly on WhatsApp to scope your website, SEO retainer, or custom business dashboard.';
  }

  document.title = title;
  setMetaTag('meta[name="description"]', 'content', description);
  setMetaTag('link[rel="canonical"]', 'href', canonicalUrl);
  setMetaTag('meta[property="og:title"]', 'content', title);
  setMetaTag('meta[property="og:description"]', 'content', description);
  setMetaTag('meta[property="og:url"]', 'content', canonicalUrl);
  setMetaTag('meta[property="og:image"]', 'content', ogImage);
  setMetaTag('meta[name="twitter:title"]', 'content', title);
  setMetaTag('meta[name="twitter:description"]', 'content', description);
  setMetaTag('meta[name="twitter:image"]', 'content', ogImage);

  const ldScript = document.getElementById('site-jsonld');
  if (ldScript) {
    ldScript.textContent = JSON.stringify(jsonLd);
  }
}

function navigate(path, { prefillNeed = '', scrollToId = '' } = {}) {
  const parsed = parseLocation(path);
  appState.route = parsed.route;
  appState.slug = parsed.slug;
  appState.mobileMenuOpen = false;
  appState.activeVideoSlug = null;

  if (prefillNeed) {
    appState.callForm.need = prefillNeed;
    appState.callForm.submitted = false;
    appState.callForm.error = '';
  }

  const nextUrl = routeToPath(parsed.route, parsed.slug);
  if (window.location.pathname !== nextUrl) {
    window.history.pushState({}, '', nextUrl);
  }

  render();

  if (scrollToId) {
    setTimeout(() => {
      document.getElementById(scrollToId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

/* ---------- Shared Shell Components ---------- */
function renderNavbar() {
  const { route, theme, mobileMenuOpen } = appState;
  const isCase = route === 'case-studies' || route === 'case-study-detail';
  const isBlog = route === 'blog' || route === 'blog-detail';

  return `
    <header class="site-nav">
      <div class="container site-nav-inner">
        <a href="/" class="site-brand" data-nav-path="/">
          <img src="/img/logo-mark.png" alt="Greenway Solutions logo" />
          <div>
            <div class="site-brand-name">Greenway Solutions</div>
            <div class="site-brand-tag">Your idea, and beyond</div>
          </div>
        </a>
        <nav class="site-nav-links" aria-label="Main navigation">
          <a href="/" class="site-nav-link ${route === 'home' ? 'active' : ''}" data-nav-path="/">Home</a>
          <a href="/case-studies" class="site-nav-link ${isCase ? 'active' : ''}" data-nav-path="/case-studies">Case Studies</a>
          <a href="/testimonials" class="site-nav-link ${route === 'testimonials' ? 'active' : ''}" data-nav-path="/testimonials">Video Testimonials</a>
          <a href="/blog" class="site-nav-link ${isBlog ? 'active' : ''}" data-nav-path="/blog">Blog</a>
          <a href="/contact" class="site-nav-link ${route === 'contact' ? 'active' : ''}" data-nav-path="/contact">Contact</a>
        </nav>
        <div class="site-nav-actions">
          <button class="theme-icon-btn" id="site-theme-toggle" aria-label="Toggle light or dark theme">${theme === 'dark' ? svgIcon('sun') : svgIcon('moon')}</button>
          <button type="button" class="s-btn s-btn-hide-sm" data-section-jump="audit">Free Audit</button>
          <button type="button" class="s-btn s-btn-primary s-btn-hide-sm" data-section-jump="book-call">${svgIcon('cal')} Book a 20-Min Call</button>
          <button type="button" class="nav-hamburger" id="site-menu-toggle" aria-label="Open menu">${svgIcon('menu')}</button>
        </div>
      </div>
      <div class="mobile-menu-panel ${mobileMenuOpen ? 'open' : ''}">
        <div class="mobile-menu-list">
          <a href="/" data-nav-path="/">Home</a>
          <a href="/case-studies" data-nav-path="/case-studies">Case Studies</a>
          <a href="/testimonials" data-nav-path="/testimonials">Video Testimonials</a>
          <a href="/blog" data-nav-path="/blog">Blog</a>
          <a href="/contact" data-nav-path="/contact">Contact</a>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <button type="button" class="s-btn" data-section-jump="audit">Free Audit</button>
          <button type="button" class="s-btn s-btn-primary" data-section-jump="book-call">Book 20-Min Call</button>
        </div>
      </div>
    </header>
  `;
}

function renderFooter() {
  const c = appState.contactInfo;
  return `
    <footer class="site-footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <a href="/" class="site-brand" data-nav-path="/" style="margin-bottom:14px">
              <img src="/img/logo-mark.png" alt="Greenway Solutions" />
              <div>
                <div class="site-brand-name">Greenway Solutions</div>
                <div class="site-brand-tag">Your idea, and beyond</div>
              </div>
            </a>
            <p style="font-size:14px;color:var(--s-ink-secondary);max-width:300px;margin:0">
              Built by Aaron Tatenda Mutsvanga — websites, SEO, and custom systems for local businesses in South Africa.
            </p>
          </div>
          <div class="footer-col">
            <h4>Pages</h4>
            <div class="footer-links">
              <a href="/" data-nav-path="/">Home</a>
              <a href="/case-studies" data-nav-path="/case-studies">Case Studies</a>
              <a href="/testimonials" data-nav-path="/testimonials">Video Testimonials</a>
              <a href="/blog" data-nav-path="/blog">Blog</a>
            </div>
          </div>
          <div class="footer-col">
            <h4>Start Here</h4>
            <div class="footer-links">
              <button type="button" data-section-jump="book-call">Book a Free 20-Min Call</button>
              <button type="button" data-section-jump="audit">Free One-Page Audit</button>
              <a href="/contact" data-nav-path="/contact">Contact Page</a>
            </div>
          </div>
          <div class="footer-col">
            <h4>Direct</h4>
            <div class="footer-links">
              <a href="${esc(waLink('Hi Aaron, I saw Greenway Solutions and would love to chat about a project.'))}" target="_blank" rel="noopener">WhatsApp Aaron ↗</a>
              <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>
              <span style="font-size:13.5px;color:var(--s-ink-muted)">${esc(c.city)}</span>
            </div>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} Greenway Solutions · South Africa.</span>
          <a href="/admin" class="team-login-link">Team Portal</a>
        </div>
      </div>
    </footer>
  `;
}

/* ---------- Reusable Sections ---------- */
function renderVideoCards() {
  return `
    <div class="video-grid">
      ${PROOF_PROJECTS.map((p) => `
        <button type="button" class="video-card" data-open-video="${esc(p.slug)}" aria-label="Play ${esc(p.name)} video testimonial">
          <div class="video-poster ${esc(p.plateClass)}">
            <div class="video-top-row">
              <span class="video-tag">Client Video</span>
              <span class="video-duration">${esc(p.videoDuration)}</span>
            </div>
            <div class="video-play-center">
              <span class="video-play-btn">${svgIcon('play')}</span>
            </div>
            <div class="video-bottom-caption">${esc(p.headlineResult)}</div>
          </div>
          <div class="video-meta-body">
            <h3>${esc(p.name)}</h3>
            <p>${esc(p.videoSummary)}</p>
          </div>
        </button>
      `).join('')}
    </div>
  `;
}

function renderVideoPlayerStage(p) {
  const url = String(p.videoUrl || '').trim();
  if (url) {
    const isEmbed = /youtube\.com\/embed|youtu\.be|player\.vimeo\.com|vimeo\.com/i.test(url);
    if (isEmbed) {
      return `<iframe src="${esc(url)}" title="${esc(p.name)} client video testimonial" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
    }
    return `<video src="${esc(url)}" controls autoplay playsinline></video>`;
  }
  return `
    <img src="/img/raah-wave.jpg" alt="Raah ready for client video" style="width:130px;border-radius:16px;background:#ffffff;padding:6px" />
    <div style="font-family:var(--font-display);font-size:20px;font-weight:800">${esc(p.name)} Video Slot Ready</div>
    <p style="margin:0;max-width:460px;font-size:14px;color:rgba(240,247,244,0.82)">
      ${esc(p.videoSummary)} Drop your recorded MP4 or YouTube/Vimeo link into <code>PROOF_PROJECTS</code> in <code>siteData.js</code> and it plays right here automatically.
    </p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px">
      <a href="/case-studies/${esc(p.slug)}" class="s-btn s-btn-primary" data-nav-path="/case-studies/${esc(p.slug)}">Read ${esc(p.name)} Case Study →</a>
      <button type="button" class="s-btn s-btn-ghost-light" data-prefill-need="Similar to ${esc(p.name)}">Book a 20-Min Call</button>
    </div>
  `;
}

function renderVideoModal() {
  if (!appState.activeVideoSlug) return '';
  const p = PROOF_PROJECTS.find((x) => x.slug === appState.activeVideoSlug);
  if (!p) return '';
  return `
    <div class="video-modal-backdrop" id="video-modal-backdrop">
      <div class="video-modal-box" role="dialog" aria-modal="true" aria-label="${esc(p.name)} Video Testimonial">
        <div class="video-modal-head">
          <div>
            <div style="font-family:var(--font-display);font-weight:800;font-size:17px">${esc(p.name)} — Client Video Testimonial</div>
            <div style="font-size:12.5px;color:var(--s-ink-muted)">${esc(p.category)} · ${esc(p.headlineResult)}</div>
          </div>
          <button type="button" class="s-btn" id="video-modal-close" style="padding:6px 12px">Close ✕</button>
        </div>
        <div class="video-stage">
          ${renderVideoPlayerStage(p)}
        </div>
      </div>
    </div>
  `;
}

function renderOfferLadder() {
  return `
    <div class="offer-ladder">
      ${OFFERS.map((o) => `
        <div class="offer-row ${o.isRetainer ? 'offer-row-retainer' : ''}">
          <div class="offer-step-col">
            <div class="offer-step-num">${esc(o.step)}</div>
          </div>
          <div class="offer-main-col">
            <h3>
              <span>${esc(o.name)}</span>
              <span class="offer-type-pill">${esc(o.type)}</span>
            </h3>
            <p class="offer-desc">${esc(o.summary)}</p>
            <div class="offer-chips">
              ${o.tags.map((t) => `<span class="s-tag">${esc(t)}</span>`).join('')}
            </div>
          </div>
          <div class="offer-action-col">
            <div class="offer-fee">${esc(o.fee)}</div>
            <div class="offer-fee-sub">${esc(o.feeSub)}</div>
            <button type="button" class="s-btn ${o.isRetainer ? 's-btn-primary' : ''}" data-prefill-need="${esc(o.id)}" style="margin-top:4px">
              Tell me what you need →
            </button>
          </div>
        </div>
      `).join('')}
      <div class="offer-ladder-foot">
        <span>Not sure which step fits first? Start with a free 20-minute call or send your link for a free 1-page audit.</span>
        <button type="button" class="s-btn" data-section-jump="audit" style="padding:7px 14px;font-size:13px">Get Free 1-Page Audit →</button>
      </div>
    </div>
  `;
}

function renderBookCallBlock() {
  const cf = appState.callForm;
  return `
    <div class="book-cta-card" id="book-call">
      <div class="mascot-figure">
        <img src="/img/raah-calendar.jpg" alt="Raah holding a desk calendar inviting you to book a free 20-minute call" style="max-width:380px" />
      </div>
      <div>
        <div class="eyebrow">Got an idea? Let’s talk.</div>
        <h2 class="section-title" style="font-size:clamp(26px,3vw,36px);margin-bottom:8px">Book a free 20-minute call.</h2>
        <p style="margin:0 0 20px;color:var(--s-ink-secondary);font-size:15px">
          Tell me what you want to build — messy is fine. We will map out your exact idea (and what will make it work harder), then I’ll send a clear ZAR quote.
        </p>

        ${cf.submitted ? `
          <div class="success-panel" style="background:var(--s-surface-subtle);border-radius:14px;border:1px solid var(--s-border)">
            <div class="success-icon">✓</div>
            <h3 style="font-family:var(--font-display);margin:0;font-size:22px">Call Request Sent!</h3>
            <p style="margin:0;font-size:14px;color:var(--s-ink-secondary);max-width:380px">
              Thanks <strong>${esc(cf.name)}</strong> — I’ll confirm your <strong>${esc(cf.day)} · ${esc(cf.time)}</strong> slot on WhatsApp shortly.
            </p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
              <a class="s-btn s-btn-primary" href="${esc(waLink(`Hi Aaron! I just booked a 20-min call (${cf.day} ${cf.time}) for ${cf.business || cf.name}. ${cf.need ? 'Need: ' + cf.need : ''}`))}" target="_blank" rel="noopener">${svgIcon('chat')} Ping Aaron on WhatsApp ↗</a>
              <button type="button" class="s-btn" id="call-reset-btn">Change Slot</button>
            </div>
          </div>
        ` : `
          <form id="book-call-form" class="s-form-grid" style="gap:14px">
            ${cf.error ? `<div class="form-alert span-2" style="margin:0">${esc(cf.error)}</div>` : ''}
            <div class="s-field span-2">
              <label>Preferred day</label>
              <div class="slot-grid">
                ${CALL_DAYS.map((d) => `<button type="button" class="select-chip ${cf.day === d ? 'active' : ''}" data-call-day="${esc(d)}">${esc(d)}</button>`).join('')}
              </div>
            </div>
            <div class="s-field span-2">
              <label>Preferred time (SAST)</label>
              <div class="slot-grid">
                ${CALL_TIMES.map((t) => `<button type="button" class="select-chip ${cf.time === t ? 'active' : ''}" data-call-time="${esc(t)}">${esc(t)}</button>`).join('')}
              </div>
            </div>
            <div class="s-field">
              <label for="cf-name">Your name *</label>
              <input class="s-input" id="cf-name" data-cf="name" value="${esc(cf.name)}" placeholder="Your name" required />
            </div>
            <div class="s-field">
              <label for="cf-wa">WhatsApp number *</label>
              <input class="s-input mono" id="cf-wa" data-cf="whatsapp" value="${esc(cf.whatsapp)}" placeholder="e.g. 082 000 0000" required />
            </div>
            <div class="s-field">
              <label for="cf-biz">Business name</label>
              <input class="s-input" id="cf-biz" data-cf="business" value="${esc(cf.business)}" placeholder="Your business (optional)" />
            </div>
            <div class="s-field">
              <label for="cf-need">What are you looking to build?</label>
              <input class="s-input" id="cf-need" data-cf="need" value="${esc(cf.need)}" placeholder="Website, SEO retainer, Dashboard..." />
            </div>
            <div class="s-field span-2" style="display:flex;flex-direction:row;flex-wrap:wrap;gap:10px;margin-top:4px">
              <button type="submit" class="s-btn s-btn-primary s-btn-lg" ${cf.submitting ? 'disabled' : ''}>
                ${svgIcon('cal')} ${cf.submitting ? 'Booking...' : 'Book My Free 20-Min Call'}
              </button>
              <a href="${esc(waLink('Hi Aaron, I have an idea I would like to discuss with Greenway Solutions.'))}" target="_blank" rel="noopener" class="s-btn s-btn-lg">${svgIcon('chat')} WhatsApp Me Instead ↗</a>
            </div>
          </form>
        `}
      </div>
    </div>
  `;
}

/* ---------- Page Renderers ---------- */
function renderHome() {
  const af = appState.auditForm;
  return `
    <!-- 1. Pure-White Mascot Hero (Raah at Desk & Bookshelf) -->
    <section class="hero-banner">
      <div class="container hero-inner">
        <div class="hero-split">
          <div class="hero-copy">
            <div class="eyebrow">Greenway Solutions · South Africa</div>
            <h1 class="hero-title">Websites, SEO and dashboards that bring you customers and run your day.</h1>
            <p class="hero-sub">
              Tell me your idea. I’ll build it exactly as you picture it, and then some.
            </p>
            <div class="hero-ctas">
              <button type="button" class="s-btn s-btn-primary s-btn-lg" data-section-jump="book-call">${svgIcon('cal')} Book a free 20-min call</button>
              <a href="${esc(waLink('Hi Aaron, I want to chat about a website, SEO, or custom system for my business.'))}" target="_blank" rel="noopener" class="s-btn s-btn-lg">${svgIcon('chat')} WhatsApp me</a>
            </div>
            <div class="hero-proof-bar">
              <span class="hero-proof-item"><span class="hero-proof-dot"></span>Custom Websites</span>
              <span class="hero-proof-item"><span class="hero-proof-dot"></span>SEO &amp; Tracking</span>
              <span class="hero-proof-item"><span class="hero-proof-dot"></span>POS, Fleet &amp; Ops Systems</span>
            </div>
          </div>

          <div class="hero-mascot-stage">
            <img class="hero-mascot-img" src="/img/mascot-hero.jpg" alt="Raah, the Greenway Solutions mascot, working on a laptop in front of a wooden bookshelf on a pure white studio background" />
          </div>
        </div>
      </div>
    </section>

    <!-- 2. Proof Strip (Real Approved Projects ONLY: Dynamic Rental, SongaPay, KOTTO) -->
    <section class="site-section alt" id="proof">
      <div class="container">
        <div class="section-head" style="margin-bottom:34px">
          <div>
            <div class="eyebrow">Real Work</div>
            <h2 class="section-title">Systems &amp; websites built for real operations.</h2>
            <p class="section-lead">From fleet management and driver fintech to electric mobility — real builds, zero fluff.</p>
          </div>
          <a href="/case-studies" class="s-btn" data-nav-path="/case-studies">View Case Studies →</a>
        </div>

        <div class="grid-3">
          ${PROOF_PROJECTS.map((p) => `
            <article class="proof-project-card">
              <div class="proof-visual-plate ${esc(p.plateClass)}">
                <div class="proof-plate-kicker">${esc(p.category)}</div>
                <div>
                  <div class="proof-plate-stat">${esc(p.headlineResult)}</div>
                  <div class="proof-plate-sub">${esc(p.resultSub)}</div>
                </div>
              </div>
              <div class="proof-card-body">
                <h3>${esc(p.name)}</h3>
                <p>${esc(p.oneLiner)}</p>
                <div style="padding-top:10px;border-top:1px solid var(--s-border);display:flex;align-items:center;justify-content:space-between">
                  <a href="/case-studies/${esc(p.slug)}" style="color:var(--s-brand);font-weight:700;font-size:13.5px;text-decoration:none" data-nav-path="/case-studies/${esc(p.slug)}">Read project story →</a>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- 3. What I Build — Blended Pure-White Editorial Offer Ladder -->
    <section class="site-section" id="offers">
      <div class="container">
        <div class="section-head" style="margin-bottom:32px">
          <div>
            <div class="eyebrow">What I Build</div>
            <h2 class="section-title">Start with what you need today. Scale as you grow.</h2>
            <p class="section-lead">Three clear ways we work together — built clean on pure white, fast on mobile, and scoped honestly upfront.</p>
          </div>
        </div>
        ${renderOfferLadder()}
      </div>
    </section>

    <!-- 4. Your Idea, And Beyond (Raah Sketching) -->
    <section class="site-section alt">
      <div class="container mascot-split">
        <div class="mascot-figure">
          <img src="/img/raah-sketch.jpg" alt="Raah sketching a website wireframe on a wooden easel" />
        </div>
        <div>
          <div class="eyebrow">Your Idea, And Beyond</div>
          <h2 class="section-title">I build your exact idea, then take it further than you thought to ask for.</h2>
          <div class="step-stack">
            <div class="step-row">
              <div class="process-step-num">01</div>
              <div>
                <h3>You tell me the idea.</h3>
                <p>Messy is fine. Voice notes, rough sketches, or a quick 20-minute chat — we get the real picture straight.</p>
              </div>
            </div>
            <div class="step-row">
              <div class="process-step-num">02</div>
              <div>
                <h3>I build it exactly.</h3>
                <p>No watered-down template or missing features. You get the exact website or system you pictured.</p>
              </div>
            </div>
            <div class="step-row">
              <div class="process-step-num">03</div>
              <div>
                <h3>I add what you didn’t know to ask for.</h3>
                <p>Tracking, speed, SEO foundations, and the admin screen you’ll need in month three.</p>
              </div>
            </div>
          </div>
          <div class="guardrail-note">
            <strong>Zero silent scope creep:</strong> Everything “beyond” is decided together during planning, written clearly into scope, and priced upfront.
          </div>
        </div>
      </div>
    </section>

    <!-- 5. Video Testimonials Strip (Dynamic Rental, SongaPay, KOTTO) -->
    <section class="site-section" id="video-testimonials">
      <div class="container">
        <div class="section-head" style="margin-bottom:34px">
          <div>
            <div class="eyebrow">Video Testimonials</div>
            <h2 class="section-title">Hear it directly from the founders we’ve built for.</h2>
            <p class="section-lead">Short, unscripted client video clips from Dynamic Rental, SongaPay, and KOTTO — click any card to watch.</p>
          </div>
          <a href="/testimonials" class="s-btn" data-nav-path="/testimonials">All Video Testimonials →</a>
        </div>
        ${renderVideoCards()}
      </div>
    </section>

    <!-- 6. Free One-Page Audit (Lead Magnet + Raah Waving) -->
    <section class="site-section alt" id="audit">
      <div class="container">
        <div class="signup-mascot-card">
          <div class="mascot-mini-wrap">
            <img class="mascot-mini-img" src="/img/raah-wave.jpg" alt="Raah waving hello while holding a phone with an envelope icon" />
            <div>
              <div class="eyebrow">Free One-Page Audit</div>
              <h2 class="section-title" style="font-size:clamp(24px,2.7vw,32px);margin-bottom:8px">Send me your Facebook page or website.</h2>
              <p style="margin:0;color:var(--s-ink-secondary);font-size:14.5px">
                I’ll send back a free one-page audit: what’s working, what’s costing you customers, and what to fix first.
              </p>
              <ul class="audit-deliverables">
                <li><span class="pkg-check">✓</span><span><strong>What’s working:</strong> your current strengths &amp; trust signals</span></li>
                <li><span class="pkg-check">✓</span><span><strong>What’s leaking leads:</strong> mobile speed, clarity &amp; enquiry gaps</span></li>
                <li><span class="pkg-check">✓</span><span><strong>Top 3 fixes first:</strong> ranked by fastest impact on enquiries</span></li>
              </ul>
            </div>
          </div>

          <div>
            ${af.submitted ? `
              <div class="success-panel" style="background:var(--s-surface-subtle);border-radius:14px;border:1px solid var(--s-border)">
                <div class="success-icon">✓</div>
                <h3 style="font-family:var(--font-display);margin:0;font-size:22px">Audit Request Received!</h3>
                <p style="margin:0;font-size:14px;color:var(--s-ink-secondary);max-width:380px">
                  Thanks <strong>${esc(af.name)}</strong> — I’ll review <strong>${esc(af.business)}</strong> and send your one-page audit straight to your WhatsApp (<strong>${esc(af.whatsapp)}</strong>).
                </p>
                <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
                  <a class="s-btn s-btn-primary" href="${esc(waLink(`Hi Aaron! I just requested a free one-page audit for ${af.business} (${af.link}).`))}" target="_blank" rel="noopener">${svgIcon('chat')} Message Aaron on WhatsApp ↗</a>
                  <button type="button" class="s-btn" id="audit-reset-btn">Audit another page</button>
                </div>
              </div>
            ` : `
              <form id="free-audit-form" style="display:flex;flex-direction:column;gap:15px">
                ${af.error ? `<div class="form-alert" style="margin:0">${esc(af.error)}</div>` : ''}
                <div class="s-field">
                  <label for="au-name">Your name *</label>
                  <input class="s-input" id="au-name" data-au="name" value="${esc(af.name)}" placeholder="Your name" required />
                </div>
                <div class="s-field">
                  <label for="au-biz">Business name *</label>
                  <input class="s-input" id="au-biz" data-au="business" value="${esc(af.business)}" placeholder="Your business name" required />
                </div>
                <div class="s-field">
                  <label for="au-link">Facebook page or website link *</label>
                  <input class="s-input" id="au-link" data-au="link" value="${esc(af.link)}" placeholder="https://facebook.com/... or yoursite.co.za" required />
                </div>
                <div class="s-field">
                  <label for="au-wa">WhatsApp number *</label>
                  <input class="s-input mono" id="au-wa" data-au="whatsapp" value="${esc(af.whatsapp)}" placeholder="e.g. 082 000 0000" required />
                </div>
                <button type="submit" class="s-btn s-btn-primary s-btn-lg" style="width:100%" ${af.submitting ? 'disabled' : ''}>
                  ${svgIcon('send')} ${af.submitting ? 'Sending...' : 'Send Me My Free 1-Page Audit'}
                </button>
                <span style="font-size:12px;color:var(--s-ink-muted)">No sales pitch spam — straight to your WhatsApp from Aaron.</span>
              </form>
            `}
          </div>
        </div>
      </div>
    </section>

    <!-- 7. About Aaron -->
    <section class="site-section">
      <div class="container">
        <div class="about-founder-card">
          <div>
            <div class="eyebrow">About Greenway Solutions</div>
            <h2 class="section-title" style="font-size:clamp(26px,3vw,36px)">Solo founder, hands-on, answers on WhatsApp fast.</h2>
            <p style="font-size:15.5px;color:var(--s-ink-secondary);margin:0 0 14px">
              I’m <strong>Aaron Tatenda Mutsvanga</strong>. When you build with Greenway Solutions, there are no account managers or hand-offs — you have one person to talk to from messy idea right through to launch and ongoing growth.
            </p>
            <p style="font-size:14.5px;color:var(--s-ink-muted);margin:0">
              I run lean with smart automation and our studio mascot <strong>Raah</strong> helping keep every project fast, organized, and on time for South African businesses.
            </p>
            <div class="founder-pill-row">
              <span class="s-tag">One point of contact</span>
              <span class="s-tag">Fast WhatsApp replies</span>
              <span class="s-tag">Local South Africa focus</span>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="proof-stat-card">
              <div class="proof-stat-val">Direct</div>
              <div class="proof-stat-label">Talk straight to Aaron from brief to launch</div>
            </div>
            <div class="proof-stat-card">
              <div class="proof-stat-val">500+ Drivers</div>
              <div class="proof-stat-label">Proven on live operations (Dynamic Rental → SongaPay)</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 8. FAQ + Final Book a 20-Min Call CTA (Raah with Calendar) -->
    <section class="site-section alt" id="faq">
      <div class="container">
        <div class="section-head" style="margin-bottom:28px">
          <div>
            <div class="eyebrow">FAQ</div>
            <h2 class="section-title">Straight answers before we talk.</h2>
          </div>
        </div>
        <div class="faq-list" style="margin-bottom:64px">
          ${FAQS.map((f, i) => `
            <details class="faq-item" ${i === 0 ? 'open' : ''}>
              <summary>${esc(f.q)}</summary>
              <div class="faq-answer">${esc(f.a)}</div>
            </details>
          `).join('')}
        </div>

        ${renderBookCallBlock()}
      </div>
    </section>
  `;
}

function renderCaseStudiesPage() {
  return `
    <section class="subpage-hero" style="min-height:240px;padding:52px 20px 72px">
      <div class="subpage-hero-inner">
        <div class="eyebrow light" style="justify-content:center">Case Studies</div>
        <h1>Real builds for real operations.</h1>
        <p>Fleet management, driver fintech for 500+ drivers, and electric mobility — zero invented companies.</p>
      </div>
    </section>
    <section class="site-section">
      <div class="container">
        <div class="grid-3" style="margin-bottom:56px">
          ${PROOF_PROJECTS.map((p) => `
            <article class="proof-project-card">
              <div class="proof-visual-plate ${esc(p.plateClass)}">
                <div class="proof-plate-kicker">${esc(p.category)}</div>
                <div>
                  <div class="proof-plate-stat">${esc(p.headlineResult)}</div>
                  <div class="proof-plate-sub">${esc(p.resultSub)}</div>
                </div>
              </div>
              <div class="proof-card-body">
                <h3>${esc(p.name)}</h3>
                <p>${esc(p.oneLiner)}</p>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
                  <a href="/case-studies/${esc(p.slug)}" class="s-btn s-btn-primary" style="flex:1" data-nav-path="/case-studies/${esc(p.slug)}">Read Story →</a>
                  <button type="button" class="s-btn" data-open-video="${esc(p.slug)}">▶ Video</button>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
        ${renderBookCallBlock()}
      </div>
    </section>
  `;
}

function renderCaseStudyDetail() {
  const p = PROOF_PROJECTS.find((x) => x.slug === appState.slug) || PROOF_PROJECTS[0];
  return `
    <div class="container case-detail-shell">
      <div style="margin-bottom:22px"><a href="/case-studies" class="s-btn" data-nav-path="/case-studies">← Back to Case Studies</a></div>
      <div class="eyebrow">${esc(p.category)}</div>
      <h1 class="section-title" style="font-size:clamp(32px,4.5vw,48px)">${esc(p.name)}</h1>
      <p class="section-lead" style="max-width:720px;margin-bottom:28px">${esc(p.oneLiner)}</p>

      <div class="proof-visual-plate ${esc(p.plateClass)}" style="border-radius:18px;padding:40px 36px;margin-bottom:36px;min-height:200px">
        <div class="proof-plate-kicker">Verified Project Highlight</div>
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:20px;flex-wrap:wrap">
          <div>
            <div class="proof-plate-stat" style="font-size:36px">${esc(p.headlineResult)}</div>
            <div class="proof-plate-sub" style="font-size:15px;margin-top:4px">${esc(p.resultSub)}</div>
          </div>
          <button type="button" class="s-btn s-btn-ghost-light" data-open-video="${esc(p.slug)}">▶ Watch Client Video (${esc(p.videoDuration)})</button>
        </div>
      </div>

      <div class="case-prose" style="margin-bottom:56px">
        <div><h2>The Challenge</h2><p>${esc(p.challenge)}</p></div>
        <div><h2>What We Built</h2><ul>${p.whatWeBuilt.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>
        <div><h2>The “And Beyond” Story</h2><p>${esc(p.beyondStory)}</p></div>
      </div>

      ${renderBookCallBlock()}
    </div>
  `;
}

function renderTestimonialsPage() {
  return `
    <section class="subpage-hero" style="min-height:240px;padding:52px 20px 72px">
      <div class="subpage-hero-inner">
        <div class="eyebrow light" style="justify-content:center">Video Testimonials</div>
        <h1>Real client stories, in their own words.</h1>
        <p>Short unscripted videos from Dynamic Rental, SongaPay, and KOTTO — click any card to play.</p>
      </div>
    </section>
    <section class="site-section">
      <div class="container">
        <div style="margin-bottom:56px">
          ${renderVideoCards()}
        </div>
        ${renderBookCallBlock()}
      </div>
    </section>
  `;
}

function renderBlogPage() {
  const cats = ['All', ...new Set(BLOG_POSTS.map((b) => b.category))];
  const filtered = appState.blogFilter === 'All' ? BLOG_POSTS : BLOG_POSTS.filter((b) => b.category === appState.blogFilter);
  return `
    <section class="subpage-hero" style="min-height:240px;padding:52px 20px 72px">
      <div class="subpage-hero-inner">
        <div class="eyebrow light" style="justify-content:center">Blog &amp; SEO Guides</div>
        <h1>Practical web, SEO &amp; systems notes from Aaron.</h1>
        <p>Straightforward playbooks for South African business owners who want websites and tools that actually pay for themselves.</p>
      </div>
    </section>
    <section class="site-section">
      <div class="container">
        <div class="filter-bar">
          ${cats.map((c) => `<button type="button" class="filter-pill ${appState.blogFilter === c ? 'active' : ''}" data-blog-filter="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>
        <div class="grid-3">
          ${filtered.map((post) => `
            <article class="blog-card">
              <a href="/blog/${esc(post.slug)}" class="blog-thumb" style="background:#ffffff" data-nav-path="/blog/${esc(post.slug)}">
                <img src="${esc(post.image)}" alt="${esc(post.title)}" style="object-fit:contain;padding:12px" />
              </a>
              <div class="blog-body">
                <div class="blog-meta"><span class="blog-cat">${esc(post.category)}</span><span>·</span><span>${esc(post.readTime)}</span></div>
                <h3><a href="/blog/${esc(post.slug)}" style="text-decoration:none" data-nav-path="/blog/${esc(post.slug)}">${esc(post.title)}</a></h3>
                <p>${esc(post.excerpt)}</p>
                <div style="padding-top:8px"><a href="/blog/${esc(post.slug)}" class="s-btn" style="padding:6px 12px;font-size:12.5px" data-nav-path="/blog/${esc(post.slug)}">Read Article →</a></div>
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}

function renderBlogDetail() {
  const post = BLOG_POSTS.find((b) => b.slug === appState.slug) || BLOG_POSTS[0];
  return `
    <div class="container">
      <article class="article-wrap">
        <div style="margin-bottom:20px"><a href="/blog" class="s-btn" data-nav-path="/blog">← Back to Blog</a></div>
        <div class="blog-meta" style="margin-bottom:10px"><span class="blog-cat">${esc(post.category)}</span><span>·</span><span>${esc(post.date)}</span><span>·</span><span>${esc(post.readTime)}</span></div>
        <h1 class="section-title" style="font-size:clamp(28px,4vw,42px)">${esc(post.title)}</h1>
        <p class="section-lead" style="margin-bottom:24px">${esc(post.excerpt)}</p>
        <div class="mascot-figure" style="margin-bottom:30px;border:1px solid var(--s-border);padding:16px">
          <img src="${esc(post.image)}" alt="${esc(post.title)}" style="max-width:400px" />
        </div>
        <div class="article-body">
          ${post.sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}`).join('')}
        </div>
        <div style="margin-top:44px">${renderBookCallBlock()}</div>
      </article>
    </div>
  `;
}

function renderContact() {
  const c = appState.contactInfo;
  return `
    <section class="subpage-hero" style="min-height:220px;padding:48px 20px 80px">
      <div class="subpage-hero-inner">
        <div class="eyebrow light" style="justify-content:center">Contact Aaron</div>
        <h1>Got an idea? Let’s talk.</h1>
        <p>Book a free 20-minute call below or message me directly on WhatsApp — fast replies, one person from idea to launch.</p>
      </div>
    </section>
    <div class="container contact-shell">
      ${renderBookCallBlock()}
      <div class="grid-3" style="margin-top:28px">
        <a class="direct-tile" style="background:var(--s-slate)" href="${esc(waLink('Hi Aaron, I would like to discuss a project with Greenway Solutions.'))}" target="_blank" rel="noopener">
          <div class="direct-tile-icon">${svgIcon('chat')}</div>
          <div><div class="direct-tile-label">WhatsApp</div><div class="direct-tile-val">Message Aaron directly</div></div>
          <span class="direct-tile-arrow">↗</span>
        </a>
        <a class="direct-tile" style="background:var(--s-slate)" href="mailto:${esc(c.email)}">
          <div class="direct-tile-icon">${svgIcon('mail')}</div>
          <div><div class="direct-tile-label">Email</div><div class="direct-tile-val">${esc(c.email)}</div></div>
          <span class="direct-tile-arrow">↗</span>
        </a>
        <div class="direct-tile" style="background:var(--s-slate)">
          <div class="direct-tile-icon">${svgIcon('pin')}</div>
          <div><div class="direct-tile-label">Service Area</div><div class="direct-tile-val">${esc(c.city)}</div></div>
        </div>
      </div>
    </div>
  `;
}

/* ---------- Live API Submission Handlers ---------- */
async function submitAuditForm() {
  const af = appState.auditForm;
  if (!af.name.trim() || !af.business.trim() || !af.link.trim() || !af.whatsapp.trim()) {
    af.error = 'Please fill in your name, business name, link, and WhatsApp number.';
    render();
    return;
  }
  af.submitting = true;
  af.error = '';
  render();

  try {
    const res = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'audit',
        name: af.name.trim(),
        company: af.business.trim(),
        website: af.link.trim(),
        phone: af.whatsapp.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Could not submit your audit request. Please try again.');
    }
    af.submitting = false;
    af.submitted = true;
    showToast('Audit request saved — Aaron will send your 1-page audit on WhatsApp!');
    render();
  } catch (err) {
    af.submitting = false;
    af.error = err?.message || 'Submission failed. Please try again or WhatsApp Aaron directly.';
    render();
  }
}

async function submitBookCallForm() {
  const cf = appState.callForm;
  if (!cf.name.trim() || !cf.whatsapp.trim()) {
    cf.error = 'Please enter your name and WhatsApp number so Aaron can confirm your call.';
    render();
    return;
  }
  cf.submitting = true;
  cf.error = '';
  render();

  try {
    const res = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'booking',
        name: cf.name.trim(),
        company: cf.business.trim() || cf.name.trim(),
        phone: cf.whatsapp.trim(),
        preferredDay: cf.day,
        preferredTime: cf.time,
        packageInterest: cf.need.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Could not book your call. Please try again.');
    }
    cf.submitting = false;
    cf.submitted = true;
    showToast('20-min call requested — Aaron will confirm on WhatsApp!');
    render();
  } catch (err) {
    cf.submitting = false;
    cf.error = err?.message || 'Booking failed. Please try again or WhatsApp Aaron directly.';
    render();
  }
}

/* ---------- Render & Event Binding ---------- */
function render() {
  document.documentElement.setAttribute('data-site-theme', appState.theme);
  updateSeoMeta();

  const root = document.getElementById('site-app');
  if (!root) return;

  let main = renderHome();
  if (appState.route === 'case-studies') main = renderCaseStudiesPage();
  else if (appState.route === 'case-study-detail') main = renderCaseStudyDetail();
  else if (appState.route === 'testimonials') main = renderTestimonialsPage();
  else if (appState.route === 'blog') main = renderBlogPage();
  else if (appState.route === 'blog-detail') main = renderBlogDetail();
  else if (appState.route === 'contact') main = renderContact();

  root.innerHTML = `${renderNavbar()}<main>${main}</main>${renderFooter()}${renderVideoModal()}`;

  // Theme & Mobile Menu
  root.querySelector('#site-theme-toggle')?.addEventListener('click', () => {
    appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, appState.theme); } catch {}
    render();
  });
  root.querySelector('#site-menu-toggle')?.addEventListener('click', () => {
    appState.mobileMenuOpen = !appState.mobileMenuOpen;
    render();
  });

  // Navigation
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
  root.querySelectorAll('[data-prefill-need]').forEach((el) => {
    el.addEventListener('click', () => {
      navigate('/', { prefillNeed: el.getAttribute('data-prefill-need'), scrollToId: 'book-call' });
    });
  });
  root.querySelectorAll('[data-blog-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      appState.blogFilter = el.getAttribute('data-blog-filter') || 'All';
      render();
    });
  });

  // Video Modal Controls
  root.querySelectorAll('[data-open-video]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.activeVideoSlug = btn.getAttribute('data-open-video');
      render();
    });
  });
  root.querySelector('#video-modal-close')?.addEventListener('click', () => {
    appState.activeVideoSlug = null;
    render();
  });
  root.querySelector('#video-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'video-modal-backdrop') {
      appState.activeVideoSlug = null;
      render();
    }
  });

  // Free 1-Page Audit Form
  root.querySelectorAll('[data-au]').forEach((el) => {
    el.addEventListener('input', (e) => {
      appState.auditForm[el.getAttribute('data-au')] = e.target.value;
    });
  });
  root.querySelector('#audit-reset-btn')?.addEventListener('click', () => {
    appState.auditForm = { name: '', business: '', link: '', whatsapp: '', submitting: false, submitted: false, error: '' };
    render();
  });
  root.querySelector('#free-audit-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    submitAuditForm();
  });

  // Book 20-Min Call Form
  root.querySelectorAll('[data-call-day]').forEach((b) => {
    b.addEventListener('click', () => {
      appState.callForm.day = b.getAttribute('data-call-day');
      render();
    });
  });
  root.querySelectorAll('[data-call-time]').forEach((b) => {
    b.addEventListener('click', () => {
      appState.callForm.time = b.getAttribute('data-call-time');
      render();
    });
  });
  root.querySelectorAll('[data-cf]').forEach((el) => {
    el.addEventListener('input', (e) => {
      appState.callForm[el.getAttribute('data-cf')] = e.target.value;
    });
  });
  root.querySelector('#call-reset-btn')?.addEventListener('click', () => {
    appState.callForm.submitted = false;
    appState.callForm.error = '';
    render();
  });
  root.querySelector('#book-call-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    submitBookCallForm();
  });
}

/* ---------- Boot ---------- */
async function hydratePublicConfig() {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) return;
    const cfg = await res.json();
    if (cfg?.publicContact) {
      appState.contactInfo = { ...appState.contactInfo, ...cfg.publicContact };
      render();
    }
  } catch {
    // Non-fatal fallback
  }
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && appState.activeVideoSlug) {
    appState.activeVideoSlug = null;
    render();
  }
});

window.addEventListener('popstate', () => {
  const next = parseLocation(window.location.pathname);
  appState.route = next.route;
  appState.slug = next.slug;
  appState.activeVideoSlug = null;
  render();
});

const initial = parseLocation(window.location.pathname);
appState.route = initial.route;
appState.slug = initial.slug;
render();
hydratePublicConfig();
