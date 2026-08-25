/* ═══════════════════════════════════════════════════════
   NEWS — Frontend Application
   Fetches /api/news, renders hero + article grid, 
   handles search, category filter, and modal.
   ═══════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ── State ──────────────────────────────────────────────
  let allArticles   = [];
  let filtered      = [];
  let rendered      = 0;
  const PAGE_SIZE   = 18;
  let currentCat    = 'all';
  let currentSearch = '';
  let isListView    = false;

  // ── Category detection ─────────────────────────────────
  const CATEGORY_MAP = [
    { key: 'national',      label: 'National',      emoji: '🇮🇳' },
    { key: 'international', label: 'International', emoji: '🌍' },
    { key: 'cities',        label: 'Cities',        emoji: '🏙️' },
    { key: 'sport',         label: 'Sports',        emoji: '🏏' },
    { key: 'entertainment', label: 'Entertainment', emoji: '🎬' },
    { key: 'opinion',       label: 'Opinion',       emoji: '💬' },
    { key: 'sci-tech',      label: 'Science',       emoji: '🔬' },
    { key: 'education',     label: 'Education',     emoji: '📚' },
    { key: 'food',          label: 'Food',          emoji: '🍛' },
    { key: 'business',      label: 'Business',      emoji: '💼' },
    { key: 'books',         label: 'Books',         emoji: '📖' },
    { key: 'life-and-style',label: 'Lifestyle',     emoji: '🏡' },
    { key: 'podcast',       label: 'Podcast',       emoji: '🎙️' },
    { key: 'videos',        label: 'Videos',        emoji: '🎥' },
  ];

  function detectCategory(url) {
    if (!url) return { key: 'general', label: 'News', emoji: '📰' };
    const u = url.toLowerCase();
    for (const cat of CATEGORY_MAP) {
      if (u.includes('/' + cat.key + '/') || u.includes('/' + cat.key + '-')) {
        return cat;
      }
    }
    return { key: 'general', label: 'News', emoji: '📰' };
  }

  function optimizeImageUrl(url) {
    if (!url) return '';
    // Upgrade The Hindu / THGIM low-res thumbnail CDN URLs to crisp high-res images (FREE_960)
    return url.replace(/\/alternates\/(SQUARE_\d+|FREE_\d+|LANDSCAPE_\d+)\//i, '/alternates/FREE_960/');
  }

  function enrichArticle(art) {
    const cat = detectCategory(art.articleUrl);
    const image = optimizeImageUrl(art.image);
    return { ...art, image, _cat: cat };
  }

  // ── DOM refs ───────────────────────────────────────────
  const heroGrid      = document.getElementById('hero-grid');
  const articlesGrid  = document.getElementById('articles-grid');
  const articleCount  = document.getElementById('article-count');
  const sectionTitle  = document.getElementById('section-title');
  const noResults     = document.getElementById('no-results');
  const loadMoreBtn   = document.getElementById('load-more-btn');
  const searchInput   = document.getElementById('search-input');
  const searchToggle  = document.getElementById('search-toggle');
  const tickerInner   = document.getElementById('ticker-inner');
  const catButtons    = document.querySelectorAll('.cat-btn');
  const viewGrid      = document.getElementById('view-grid');
  const viewList      = document.getElementById('view-list');
  const navbar        = document.getElementById('navbar');
  const footerYear    = document.getElementById('footer-year');
  const modalOverlay  = document.getElementById('modal-overlay');
  const modalClose    = document.getElementById('modal-close');
  const modalImgWrap  = document.getElementById('modal-img-wrap');
  const modalCategory = document.getElementById('modal-category');
  const modalTitle    = document.getElementById('modal-title');
  const modalAuthor   = document.getElementById('modal-author');
  const modalCta      = document.getElementById('modal-cta');

  // ── Footer year ────────────────────────────────────────
  if (footerYear) footerYear.textContent = new Date().getFullYear();

  // ── Scroll navbar shadow ───────────────────────────────
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 20);
  }, { passive: true });

  // ── Search toggle ──────────────────────────────────────
  searchToggle.addEventListener('click', () => {
    searchInput.classList.toggle('open');
    if (searchInput.classList.contains('open')) {
      searchInput.focus();
    } else {
      searchInput.value = '';
      currentSearch = '';
      applyFilters();
    }
  });

  searchInput.addEventListener('input', () => {
    currentSearch = searchInput.value.trim().toLowerCase();
    rendered = 0;
    applyFilters();
  });

  // Close search on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modalOverlay.classList.contains('hidden')) closeModal();
      else if (searchInput.classList.contains('open')) {
        searchInput.classList.remove('open');
        searchInput.value = '';
        currentSearch = '';
        applyFilters();
      }
    }
  });

  // ── Category filter ────────────────────────────────────
  catButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      catButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentCat = btn.dataset.cat;
      rendered = 0;
      applyFilters();
      window.scrollTo({ top: document.getElementById('section-header').offsetTop - 120, behavior: 'smooth' });
    });
  });

  // ── View toggle ────────────────────────────────────────
  viewGrid.addEventListener('click', () => {
    isListView = false;
    viewGrid.classList.add('active');
    viewList.classList.remove('active');
    articlesGrid.classList.remove('list-view');
  });
  viewList.addEventListener('click', () => {
    isListView = true;
    viewList.classList.add('active');
    viewGrid.classList.remove('active');
    articlesGrid.classList.add('list-view');
  });

  // ── Load More ──────────────────────────────────────────
  loadMoreBtn.addEventListener('click', () => {
    renderArticles(false);
  });

  // ── Modal ──────────────────────────────────────────────
  function openModal(art) {
    const cat = art._cat;
    modalImgWrap.innerHTML = art.image
      ? `<img src="${art.image}" alt="${escHtml(art.title)}" loading="lazy" onerror="this.outerHTML='<div class=\\'modal-no-img\\'>${cat.emoji}</div>'" />`
      : `<div class="modal-no-img">${cat.emoji}</div>`;
    modalCategory.textContent = cat.label;
    modalTitle.textContent    = art.title;
    modalAuthor.textContent   = art.author ? `By ${art.author}` : '';
    modalCta.href             = art.articleUrl;
    modalOverlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    modalOverlay.classList.add('hidden');
    document.body.style.overflow = '';
  }

  modalClose.addEventListener('click', closeModal);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  // ── Escape HTML ────────────────────────────────────────
  function escHtml(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // ── Ticker ─────────────────────────────────────────────
  function buildTicker(articles) {
    const headlines = articles
      .filter((a) => a.title)
      .slice(0, 20)
      .map((a) => `  •  ${a.title}`)
      .join('');
    tickerInner.textContent = headlines;
    // Animation duration logic; padding removed as CSS handles movement
    const duration = Math.max(20, headlines.length * 0.15);
    tickerInner.style.animationDuration = `${duration}s`;
  }

  // ── Hero Section ───────────────────────────────────────
  function buildHero(articles) {
    const featured = articles.filter((a) => a.image).slice(0, 3);
    if (featured.length === 0) {
      heroGrid.innerHTML = '';
      return;
    }
    heroGrid.innerHTML = '';

    featured.forEach((art, i) => {
      const cat = art._cat;
      const div = document.createElement('div');
      // hero-card is position:relative with defined height from CSS grid rows
      div.className = `hero-card ${i === 0 ? 'hero-main' : 'hero-side'}`;
      div.setAttribute('role', 'button');
      div.setAttribute('tabindex', '0');
      div.setAttribute('aria-label', art.title);

      div.innerHTML = `
        ${art.image
          ? `<img class="hero-card-img" src="${escHtml(art.image)}" alt="${escHtml(art.title)}" loading="${i === 0 ? 'eager' : 'lazy'}" onerror="this.outerHTML='<div class=\\'hero-no-img\\'>${cat.emoji}</div>'" />`
          : `<div class="hero-no-img">${cat.emoji}</div>`
        }
        <div class="hero-card-overlay"></div>
        <div class="hero-card-body">
          <span class="hero-card-cat">${cat.label}</span>
          <h3 class="hero-card-title">${escHtml(art.title)}</h3>
          ${art.author ? `<p class="hero-card-author">By ${escHtml(art.author)}</p>` : ''}
        </div>
      `;


      div.addEventListener('click', () => openModal(art));
      div.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') openModal(art); });
      heroGrid.appendChild(div);
    });
  }

  // ── Filter ─────────────────────────────────────────────
  function applyFilters() {
    filtered = allArticles.filter((art) => {
      const matchCat = currentCat === 'all' || art._cat.key === currentCat;
      const matchSearch = !currentSearch
        || art.title.toLowerCase().includes(currentSearch)
        || (art.author && art.author.toLowerCase().includes(currentSearch));
      return matchCat && matchSearch;
    });

    // Update section title
    if (currentSearch) {
      sectionTitle.textContent = `Results for "${currentSearch}"`;
    } else if (currentCat !== 'all') {
      const catDef = CATEGORY_MAP.find((c) => c.key === currentCat);
      sectionTitle.textContent = catDef ? `${catDef.emoji} ${catDef.label}` : 'Stories';
    } else {
      sectionTitle.textContent = 'Latest Stories';
    }

    articlesGrid.innerHTML = '';
    rendered = 0;
    renderArticles(true);
  }

  // ── Render batch ───────────────────────────────────────
  function renderArticles(fresh) {
    if (fresh) articlesGrid.innerHTML = '';

    const batch = filtered.slice(rendered, rendered + PAGE_SIZE);
    batch.forEach((art) => {
      articlesGrid.appendChild(createCard(art));
    });
    rendered += batch.length;

    // Count
    articleCount.textContent = `${filtered.length} article${filtered.length !== 1 ? 's' : ''}`;

    // No results
    noResults.classList.toggle('hidden', filtered.length > 0);

    // Load more
    if (rendered < filtered.length) {
      loadMoreBtn.classList.remove('hidden');
    } else {
      loadMoreBtn.classList.add('hidden');
    }
  }

  // ── Create card ────────────────────────────────────────
  function createCard(art) {
    const cat = art._cat;
    const card = document.createElement('article');
    card.className = 'article-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', art.title);

    card.innerHTML = `
      <div class="card-img-wrap">
        ${art.image
          ? `<img class="card-img" src="${escHtml(art.image)}" alt="${escHtml(art.title)}" loading="lazy" onerror="this.style.display='none';this.parentNode.querySelector('.card-no-img').style.display='flex'" />
             <div class="card-no-img" style="display:none">${cat.emoji}</div>`
          : `<div class="card-no-img">${cat.emoji}</div>`
        }
      </div>
      <div class="card-body">
        <span class="card-cat">${cat.label}</span>
        <h3 class="card-title">${escHtml(art.title)}</h3>
        <div class="card-footer">
          <span class="card-author">${art.author ? escHtml(art.author) : 'Staff Reporter'}</span>
          <span class="card-read-btn">
            Read
            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
          </span>
        </div>
      </div>
    `;

    card.addEventListener('click', () => openModal(art));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') openModal(art);
    });

    return card;
  }

  // ── Fetch & Boot ───────────────────────────────────────
  async function init() {
    try {
      const res = await fetch('/api/news');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      allArticles = data.articles.map(enrichArticle);
      filtered    = [...allArticles];

      buildTicker(allArticles);
      buildHero(allArticles);
      renderArticles(true);
    } catch (err) {
      console.error('[NEWS] Failed to load articles:', err);
      articlesGrid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:80px 20px;color:var(--text-muted);">
          <div style="font-size:3rem;margin-bottom:16px;">📡</div>
          <h3 style="margin-bottom:8px;color:var(--text)">Could not load articles</h3>
          <p>Please check your connection and refresh the page.</p>
        </div>
      `;
    }
  }

  init();

})();
