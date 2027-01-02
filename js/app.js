

(function migrateDatasetDefaults() {
  try {
    if (!localStorage.getItem("dataset_defaults_v2")) {
      localStorage.removeItem("dataset_version");
      localStorage.setItem("dataset_defaults_v2", "1");
    }
  } catch (e) { /* storage disabled: per-book defaults still apply */ }
})();
/**
 * HADEETH.ID — Dynamic App Logic v20260807_8
 * Real-time Supabase RPC search integration, dynamic CDN book/hadith loading, and interactive UI.
 * Bilingual EN/ID language switcher with persistent localStorage state.
 */

// Auto-migrate legacy 'primary' dataset ID
if (typeof localStorage !== 'undefined') {
    if (localStorage.getItem('dataset_version') === 'primary') {
        localStorage.setItem('dataset_version', 'fawazahmed');
    }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}


// ============================================================
// GRADING PROVENANCE
// Every label is reproduced from a named dataset. Missing data stays missing:
// never render a computed score or a silent 'Sahih' default.
// ============================================================
const GRADE_SOURCE_SHORT = {
  lidwa: 'Lidwa / Irsyad',
  fawaz: 'Fawaz Ahmed (sunnah.com)',
  atif_hf: 'Atif HF (sunnah.com)',
  ahmedbaset: 'AhmedBaset (Darussalam)',
  usm: 'USM (daftar Munkar)'
};

function gradeSourceGroups(gradings) {
  const groups = new Map();
  (Array.isArray(gradings) ? gradings : []).forEach(g => {
    if (!g || !g.grade) return;
    const label = g.src_label || GRADE_SOURCE_SHORT[g.src] || g.src || 'dataset';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(g);
  });
  return groups;
}

function gradeSourcesHtml(gradings) {
  const groups = gradeSourceGroups(gradings);
  if (!groups.size) return '';
  let bodies = '';
  groups.forEach((items, label) => {
    const seen = new Set();
    let values = '';
    items.forEach(g => {
      const by = String(g.by || '').trim();
      const key = by + '\u0000' + String(g.grade);
      if (seen.has(key)) return;
      seen.add(key);
      values += '<li class="leading-snug">' +
        (by ? '<span class="font-semibold">' + escapeHtml(by) + '</span> \u2014 ' : '') +
        escapeHtml(g.grade) + '</li>';
    });
    if (!values) return;
    bodies += '<div class="rounded-lg border border-outline-variant/20 dark:border-[#334155] p-3 bg-surface-container-low/40 dark:bg-[#0f172a]">' +
      '<div class="text-[11px] font-bold text-secondary dark:text-[#10b981] mb-1 break-words">' + escapeHtml(label) + '</div>' +
      '<ul class="list-disc list-inside text-xs text-on-surface-variant dark:text-gray-300 space-y-0.5">' + values + '</ul>' +
      '</div>';
  });
  if (!bodies) return '';
  const n = groups.size;
  return '<div class="rounded-xl border border-outline-variant/30 dark:border-[#334155] bg-surface dark:bg-[#1e293b] p-4 flex flex-col gap-3">' +
    '<div class="flex items-center justify-between gap-3 border-b border-outline-variant/20 dark:border-[#334155] pb-2">' +
      '<h4 class="font-bold text-xs text-primary dark:text-white">' +
        '<span data-lang-en>Grading sources</span><span data-lang-id style="display:none">Sumber penilaian</span>' +
      '</h4>' +
      '<span class="text-[10px] font-semibold text-outline dark:text-gray-400">' +
        '<span data-lang-en>' + n + ' sources</span><span data-lang-id style="display:none">' + n + ' sumber</span>' +
      '</span>' +
    '</div>' +
    '<div class="grid grid-cols-1 md:grid-cols-2 gap-2">' + bodies + '</div>' +
    '<p class="text-[10px] text-outline dark:text-gray-400 leading-snug">' +
      '<span data-lang-en>Labels are quoted from the named datasets; this site issues no independent ruling.</span>' +
      '<span data-lang-id style="display:none">Label dikutip dari dataset yang disebut; situs ini tidak menetapkan hukum sendiri.</span>' +
    '</p>' +
  '</div>';
}

function renderGradeSources(host, gradings) {
  if (!host) return;
  const html = gradeSourcesHtml(gradings);
  if (!html) {
    host.innerHTML = '';
    host.style.display = 'none';
    return;
  }
  host.innerHTML = html;
  host.style.display = 'block';
  if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
}

// ============================================================
// LANGUAGE SYSTEM
// ============================================================
const UI_I18N = {
  en: {
    nav_books: "Books",
    nav_topics: "Topics",
    nav_scholars: "Scholars",
    nav_admin: "Admin",
    hero_title: "Discover Authentic Sources",
    hero_subtitle: "Search through thousands of authenticated Ahadith from the major collections, with detailed chains of narration and scholarly grading.",
    search_placeholder: "Scholarly Search (e.g., 'Intention', 'Sahih Bukhari 1')",
    search_scope_all: "All Books",
    search_mode_semantic: "Semantic",
    search_mode_keyword: "Keyword (Meilisearch)",
    search_btn: "Search",
    continue_reading: "CONTINUE READING",
    kutub_tisah_title: "Kutubut Tis'ah",
    view_all_collections: "View All Collections →",
    hadith_of_day_title: "Hadith of the Day",
    read_hadith: "Read Hadith →",
    inspect_chain: "Inspect Chain →",
    digital_library: "Digital Library",
    major_collections_title: "Major Hadith Collections",
    major_collections_sub: "Browse the nine canonical collections (Kutubut Tis'ah) of Hadith literature.",
    filter_kitab_placeholder: "Filter Kitab by title or topic...",
    loading_kitab: "Loading Kitab index...",
    search_within_chapter: "Search within chapter or type keyword...",
    scope_label: "Scope:",
    scope_this_chapter: "This Chapter",
    scope_global: "Global (All Books)",
    translation_label: "Translation:",
    trans_id: "Bahasa Indonesia",
    trans_en: "English",
    show_per_page: "Show per page:",
    prev: "Previous",
    next: "Next",
    scholarly_commentary: "Scholarly Commentary (Sharh)",
    chain_of_narrators: "Chain of Narration (Sanad)",
    full_sanad_graph: "View Full Interactive Sanad Graph →",
    role_sahabi: "Sahabi (Companion)",
    footer_text: "© 2026 hadeeth.id - Digital Hadith Manuscript Preservation · v2.0.3-beta"
  },
  id: {
    nav_books: "Kitab",
    nav_topics: "Topik",
    nav_scholars: "Perawi & Ulama",
    nav_admin: "Admin",
    hero_title: "Telusuri Sumber-sumber Shahih",
    hero_subtitle: "Cari ribuan hadits shahih dari kitab-kitab utama, lengkap dengan silsilah sanad dan derajat keabsahan ulama.",
    search_placeholder: "Cari Hadits (contoh: 'Niat', 'Shahih Bukhari 1')",
    search_scope_all: "Semua Kitab",
    search_mode_semantic: "Semantik",
    search_mode_keyword: "Kata Kunci (Meilisearch)",
    search_btn: "Cari",
    continue_reading: "LANJUTKAN MEMBACA",
    kutub_tisah_title: "Kutubut Tis'ah (9 Kitab Utama)",
    view_all_collections: "Lihat Semua Kitab →",
    hadith_of_day_title: "Hadits Hari Ini",
    read_hadith: "Baca Hadits →",
    inspect_chain: "Lihat Sanad →",
    digital_library: "Perpustakaan Digital",
    major_collections_title: "Koleksi Kitab Hadits Utama",
    major_collections_sub: "Jelajahi sembilan kitab utama (Kutubut Tis'ah) dalam literatur hadits.",
    filter_kitab_placeholder: "Filter Kitab berdasarkan judul atau topik...",
    loading_kitab: "Memuat indeks Kitab...",
    search_within_chapter: "Cari dalam bab ini atau ketik kata kunci...",
    scope_label: "Cakupan:",
    scope_this_chapter: "Kitab Ini",
    scope_global: "Global (Semua Kitab)",
    translation_label: "Terjemahan:",
    trans_id: "Bahasa Indonesia",
    trans_en: "Bahasa Inggris",
    show_per_page: "Tampilkan:",
    prev: "Sebelumnya",
    next: "Selanjutnya",
    scholarly_commentary: "Syarah Hadits",
    chain_of_narrators: "Rantai Perawi (Sanad)",
    full_sanad_graph: "Lihat Grafik Interaktif Sanad Lengkap →",
    role_sahabi: "Sahabat",
    footer_text: "© 2026 hadeeth.id - Pelestarian Manuskrip Hadits Digital · v2.0.3-beta"
  }
};

const LangSystem = {
  SUPPORTED: ['en', 'id'],
  get() { return localStorage.getItem('hadeeth_lang') || 'id'; },
  isIdMode() {
    return this.get() === 'id';
  },
  set(lang) {
    if (!this.SUPPORTED.includes(lang)) return;
    localStorage.setItem('hadeeth_lang', lang);
    this.apply(lang);
    window.dispatchEvent(new CustomEvent('hadeeth_lang_change', { detail: { lang } }));
  },
  translateUI(lang) {
    const targetLang = (lang === 'id') ? 'id' : 'en';
    const dict = UI_I18N[targetLang] || UI_I18N.en;

    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      if (dict[key]) {
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
          if (el.hasAttribute('placeholder')) el.placeholder = dict[key];
        } else {
          el.innerText = dict[key];
        }
      }
    });
  },
  apply(lang) {
    const current = this.SUPPORTED.includes(lang) ? lang : 'id';
    document.documentElement.setAttribute('data-lang', current);
    // The static `lang` attribute in each page was set by hand and disagrees
    // between pages (index.html said "en", books.html "id"). Keep it truthful
    // for screen readers, spellcheck and font selection.
    document.documentElement.setAttribute('lang', current);
    // Show/hide translation containers
    document.querySelectorAll('[data-lang-en]').forEach(el => {
      el.style.display = (current === 'en') ? '' : 'none';
    });
    document.querySelectorAll('[data-lang-id]').forEach(el => {
      el.style.display = (current === 'id') ? '' : 'none';
    });
    // Translate static UI elements
    this.translateUI(current);
    // Update active button state
    document.querySelectorAll('[data-lang-btn]').forEach(btn => {
      btn.classList.toggle('lang-btn-active', btn.dataset.langBtn === current);
    });
  },
  init() {
    const saved = this.get();
    this.apply(saved);
    document.querySelectorAll('[data-lang-btn]').forEach(btn => {
      btn.addEventListener('click', () => this.set(btn.dataset.langBtn));
    });
  }
};

window.LangSystem = LangSystem;

// ============================================================
// BOOK DATASET CONFIGURATIONS
// Maps each book to its available datasets with honest source labels.
// All datasets are served as linked systems (gaps filled with noted sources).
// ============================================================
const BOOK_DATASETS = {
  // 9 Books (Kutubut Tis'ah)
  bukhari: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'fawazahmed', label: 'International Numbering', labelId: 'Penomoran Internasional' }
  ],
  muslim: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'fawazahmed', label: 'International Numbering', labelId: 'Penomoran Internasional' }
  ],
  nasai: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'fawazahmed', label: 'International Numbering', labelId: 'Penomoran Internasional' }
  ],
  abudawud: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'fawazahmed', label: 'International Numbering', labelId: 'Penomoran Internasional' }
  ],
  tirmidhi: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'fawazahmed', label: 'International Numbering', labelId: 'Penomoran Internasional' }
  ],
  ibnmajah: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'fawazahmed', label: 'International Numbering', labelId: 'Penomoran Internasional' }
  ],
  malik: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'fawazahmed', label: 'International Numbering', labelId: 'Penomoran Internasional' }
  ],
  ahmad: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition', labelId: 'Edisi AhmedBaset' }
  ],
  darimi: [
    { id: 'native_lidwa', label: 'Lidwa Numbering (Main)', labelId: 'Penomoran Lidwa (Utama)' },
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition', labelId: 'Edisi AhmedBaset' }
  ],

  // 8 Books (AhmedBaset as Main)
  riyad: [
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition (Main)', labelId: 'Edisi AhmedBaset (Utama)' }
  ],
  shamail: [
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition (Main)', labelId: 'Edisi AhmedBaset (Utama)' }
  ],
  bulugh: [
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition (Main)', labelId: 'Edisi AhmedBaset (Utama)' }
  ],
  adab: [
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition (Main)', labelId: 'Edisi AhmedBaset (Utama)' }
  ],
  mishkat: [
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition (Main)', labelId: 'Edisi AhmedBaset (Utama)' }
  ],
  nawawi: [
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition (Main)', labelId: 'Edisi AhmedBaset (Utama)' },
    { id: 'fawazahmed', label: 'Fawaz Edition', labelId: 'Edisi Fawaz' }
  ],
  qudsi: [
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition (Main)', labelId: 'Edisi AhmedBaset (Utama)' },
    { id: 'fawazahmed', label: 'Fawaz Edition', labelId: 'Edisi Fawaz' }
  ],
  dehlawi: [
    { id: 'native_ahmedbaset', label: 'AhmedBaset Edition (Main)', labelId: 'Edisi AhmedBaset (Utama)' },
    { id: 'fawazahmed', label: 'Fawaz Edition', labelId: 'Edisi Fawaz' }
  ],

  // IrsyadulIbad
  syafii: [
    { id: 'native_irsyad', label: 'IrsyadulIbad (Main)', labelId: 'IrsyadulIbad (Utama)' }
  ],
  riyad_arab: [
    { id: 'native_irsyad', label: 'IrsyadulIbad (850 Hadith)', labelId: 'IrsyadulIbad (850 Hadits)' }
  ],

  // MJNA
  ibnukhuzaimah: [
    { id: 'native_mjna', label: 'MJNA Edition (Main)', labelId: 'Edisi MJNA (Utama)' }
  ],
  ibnuhibban: [
    { id: 'native_mjna', label: 'MJNA Edition (Main)', labelId: 'Edisi MJNA (Utama)' }
  ],
  mustadrak: [
    { id: 'native_mjna', label: 'MJNA Edition (Main)', labelId: 'Edisi MJNA (Utama)' }
  ],
  daruquthni: [
    { id: 'native_mjna', label: 'MJNA Edition (Main)', labelId: 'Edisi MJNA (Utama)' }
  ]
};

function resolveDataset(bookId, requested) {
  const cfg = (typeof BOOK_DATASETS !== 'undefined' && BOOK_DATASETS[bookId]) || [];
  if (requested && cfg.some(d => d.id === requested)) return requested;
  return cfg.length ? cfg[0].id : 'fawazahmed';
}

/**
 * Switch to a different dataset version and reload the page.
 * Strips the `dataset` URL param so localStorage controls the active dataset
 * (prevents the URL-baked param from overriding the user's explicit choice).
 * @param {string} datasetId - 'primary' | 'native_ahmedbaset' | 'native_lidwa'
 */
/**
 * Switch dataset AND keep the reader on the same hadith.
 *
 * `dataset` also selects a numbering (lidwa vs fawaz), and the two number the
 * same collection differently — Bukhari lidwa 8 is fawaz 9. Reloading with the
 * same number therefore showed a DIFFERENT narration. So translate the number
 * first; when the hadith has no counterpart in the target numbering, go to the
 * book's chapter list instead of landing on the wrong hadith.
 */
window.__switchDataset = async function(datasetId) {
  const params = new URLSearchParams(location.search);
  const bookId = (params.get('book') || '').toLowerCase();
  const hadithId = params.get('id');

  const from = (function() {
    const cur = localStorage.getItem('dataset_version') || '';
    if (cur === 'native_lidwa') return 'lidwa';
    return 'fawaz';
  })();
  const to = datasetId === 'native_lidwa' ? 'lidwa' : 'fawaz';

  const bookUrl = bookId ? `kitab.html?book=${encodeURIComponent(bookId)}` : 'books.html';

  if (bookId && hadithId && from !== to) {
    let translated = null;
    try {
      translated = await window.HadeethAPI.translateNumber(bookId, hadithId, from, to);
    } catch (err) {
      console.warn('numbering translation failed', err);
    }
    if (!translated) {
      localStorage.setItem('dataset_version', datasetId);
      alert(window.LangSystem && window.LangSystem.isIdMode()
        ? 'Hadis ini tidak punya nomor padanan di penomoran lain. Silakan pilih dari daftar bab kitab.'
        : 'This hadith has no matching number in the other numbering. Please pick it from the book\'s chapters.');
      location.href = bookUrl;
      return;
    }
    localStorage.setItem('dataset_version', datasetId);
    const next = new URL(location.href);
    next.searchParams.set('id', translated);
    next.searchParams.set('dataset', datasetId);
    location.href = next.toString();
    return;
  }

  localStorage.setItem('dataset_version', datasetId);
  const url = new URL(location.href);
  url.searchParams.delete('dataset');
  location.href = url.toString();
};

/**
 * Render the dataset source banner inside a given container element.
 * Shows which dataset is active as a highlighted pill, others as switch buttons.
 * Notes data sources and any gap-filling transparently.
 * @param {string} bookId - The book identifier
 * @param {string} containerId - ID of the DOM element to render into
 * @param {string} [forceDataset] - Override localStorage (used on hadith-list page via URL param)
 */
function renderDatasetBanner(bookId, containerId, forceDataset) {
  const el = document.getElementById(containerId);
  if (!el) return;

  const dsConfig = BOOK_DATASETS[bookId];
  if (!dsConfig || dsConfig.length <= 1) {
    // No switcher needed for books with only one dataset. Books outside the
    // Lidwa build have no second numbering at all, so offering one would be a
    // dead control.
    el.style.display = 'none';
    return;
  }

  const currentDs = resolveDataset(bookId, forceDataset || localStorage.getItem('dataset_version'));
  const isId = window.LangSystem && window.LangSystem.isIdMode();

  // Validate: if the selected dataset doesn't exist for this book, fall back to primary
  const activeDs = dsConfig.find(d => d.id === currentDs) || dsConfig[0];
  
  
  

  const activeNote = activeDs.note;
  const pillsHtml = dsConfig.map(ds => {
    
    if (ds.id === activeDs.id) {
      return `<span class="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-secondary dark:bg-[#10b981] text-white dark:text-black select-none">
        <span class="material-symbols-outlined text-[13px]" style="font-size:13px">check_circle</span><span data-lang-en>${escapeHtml(ds.label)}</span><span data-lang-id style="display:none">${escapeHtml(ds.labelId)}</span>
      </span>`;
    }
    return `<button
        onclick="window.__switchDataset('${ds.id}')"
        class="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border border-outline-variant/40 dark:border-[#334155] text-on-surface-variant dark:text-gray-400 hover:border-secondary dark:hover:border-[#10b981] hover:text-secondary dark:hover:text-[#10b981] bg-surface-container-low dark:bg-[#0f172a] transition-all cursor-pointer">
        <span class="material-symbols-outlined text-[13px]" style="font-size:13px">swap_horiz</span><span data-lang-en>${escapeHtml(ds.label)}</span><span data-lang-id style="display:none">${escapeHtml(ds.labelId)}</span>
      </button>`;
  }).join('');

  el.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-start gap-3 bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl px-4 py-3 shadow-sm">
      <div class="flex items-center gap-1.5 shrink-0 pt-0.5">
        <span class="material-symbols-outlined text-secondary dark:text-[#10b981]" style="font-size:16px">database</span>
        <span class="text-[11px] font-bold text-on-surface-variant dark:text-gray-400 uppercase tracking-wide whitespace-nowrap">${isId ? 'Sumber Data:' : 'Dataset:'}</span>
      </div>
      <div class="flex flex-col gap-2 flex-1 min-w-0">
        <div class="flex flex-wrap gap-2 items-center">
          ${pillsHtml}
        </div>
        <div class="text-[11px] text-outline dark:text-gray-500 leading-snug">
          <span class="font-semibold text-on-surface-variant dark:text-gray-400"><span data-lang-en>${escapeHtml(activeDs.sources)}</span><span data-lang-id style="display:none">${escapeHtml(activeDs.sourcesId)}</span></span>
          ${activeNote ? `<span class="block mt-0.5 text-secondary/80 dark:text-[#10b981]/70">⚠️ <span data-lang-en>${escapeHtml(activeDs.note)}</span><span data-lang-id style="display:none">${escapeHtml(activeDs.noteId)}</span></span>` : ''}
        </div>
      </div>
    </div>
  `;
}

window.setupReadMore = function() {
  const containers = document.querySelectorAll('.hadith-text-container:not(.read-more-initialized)');
  containers.forEach(container => {
    container.classList.add('read-more-initialized');
    const inner = container.querySelector('.hadith-text-inner');
    const overlay = container.querySelector('.read-more-overlay');
    const btn = container.querySelector('.read-more-btn');
    if (!inner || !overlay || !btn) return;

    // Wait a brief moment for styles to apply if just inserted
    setTimeout(() => {
      // Assuming 10 lines is roughly 350-400px depending on language/text size. Let's use 380px.
      if (inner.scrollHeight > 400) {
        overlay.classList.remove('hidden');
        btn.classList.remove('hidden');

        btn.addEventListener('click', () => {
          if (inner.style.maxHeight === '380px') {
            inner.style.maxHeight = inner.scrollHeight + 'px';
            overlay.classList.add('hidden');
            const isId = window.LangSystem && window.LangSystem.isIdMode();
            btn.innerHTML = `<span data-lang-en style="${isId?'display:none':''}">Show less</span><span data-lang-id style="${isId?'':'display:none'}">Sembunyikan</span> <span class="material-symbols-outlined text-[14px]">expand_less</span>`;
          } else {
            inner.style.maxHeight = '380px';
            overlay.classList.remove('hidden');
            const isId = window.LangSystem && window.LangSystem.isIdMode();
            btn.innerHTML = `<span data-lang-en style="${isId?'display:none':''}">Read more</span><span data-lang-id style="${isId?'':'display:none'}">Selengkapnya</span> <span class="material-symbols-outlined text-[14px]">expand_more</span>`;
            
            // Scroll back into view if it was scrolled past
            const rect = container.getBoundingClientRect();
            if (rect.top < 0) {
              window.scrollBy({ top: rect.top - 80, behavior: 'smooth' });
            }
          }
        });
      } else {
        inner.style.maxHeight = 'none';
      }
    }, 50);
  });
};

document.addEventListener('DOMContentLoaded', () => {

  // Init language system first
  LangSystem.init();

  // --- Mobile Menu Toggle ---
  const menuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  if (menuBtn && mobileMenu) {
    menuBtn.addEventListener('click', () => {
      mobileMenu.classList.toggle('open');
      const icon = menuBtn.querySelector('[data-menu-icon]');
      if (icon) icon.textContent = mobileMenu.classList.contains('open') ? 'close' : 'menu';
    });
  }

  // --- Mark Active Nav Link ---
  const currentPage = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('[data-nav-page]').forEach(link => {
    if (link.dataset.navPage === currentPage) {
      link.classList.add('nav-link-active');
    }
  });

  // --- Dataset Version Switcher (legacy select, kept for back-compat) ---
  const versionSelect = document.getElementById('dataset-version');
  if (versionSelect) {
    const currentVersion = localStorage.getItem('dataset_version') || 'fawazahmed';
    versionSelect.value = currentVersion;
    versionSelect.addEventListener('change', (e) => {
      localStorage.setItem('dataset_version', e.target.value);
      location.reload();
    });
  }

  // --- Initialize Books Rendering ---
  const tisahGrid = document.getElementById('tisah-grid');
  const tisahGridBooks = document.getElementById('tisah-grid-books');
  const sittahGrid = document.getElementById('sittah-grid');
  const secondaryGrid = document.getElementById('secondary-grid');

  if (tisahGrid || tisahGridBooks || sittahGrid || secondaryGrid) {
    window.HadeethAPI.getBooks().then(books => {
      if (tisahGrid) renderBookCards(books.slice(0, 9), tisahGrid);
      if (sittahGrid) renderBookCards(books.slice(0, 6), sittahGrid);
      if (tisahGridBooks) renderBookCards(books.slice(6, 9), tisahGridBooks);
      if (secondaryGrid) renderBookCards(books.slice(9), secondaryGrid);
    }).catch(e => console.warn("Failed to load books", e));
  }

  function renderBookCards(books, container) {
    container.innerHTML = books.map(book => {
      let dataType = 'other';
      if (['bukhari', 'muslim', 'tirmidhi', 'ibnukhuzaimah', 'ibnuhibban'].includes(book.id)) dataType = 'jami';
      else if (['abudawud', 'nasai', 'ibnmajah', 'darimi', 'daruquthni'].includes(book.id)) dataType = 'sunan';
      else if (['ahmad', 'syafii'].includes(book.id)) dataType = 'musnad';
      else if (book.id === 'malik') dataType = 'mushannaf';
      else if (book.id === 'tabarani') dataType = 'mujam';
      else if (book.id === 'mustadrak') dataType = 'mustadrak';
      else if (['nawawi', 'qudsi', 'shah', 'adab', 'bulugh', 'mishkat', 'riyad', 'riyad_arab', 'shamail'].includes(book.id)) dataType = 'jawami';
      
      const typeLabels = {
        'jami': "Jami'",
        'sunan': "Sunan",
        'musnad': "Musnad",
        'mushannaf': "Mushannaf",
        'jawami': "Jawami'",
        'mujam': "Mu'jam",
        'mustadrak': "Mustadrak",
        'other': "Kitab"
      };
      const badgeText = typeLabels[dataType] || "Kitab";

      const bgImage = "https://lh3.googleusercontent.com/aida-public/AB6AXuBzqnq_A--Wp1V13r_f7R92bOejF-hct-hQfLCt4I-ftXrUjutMDxGksjJBngltuV29M_PS6AvdazjuLJlDmOd7Nc0ym-BdVhIEfg1h3CN3e8NDd2QVp_B8_BNT7AxfGGUpKlbIo9jptiJBClLqpzNbUikCMt5UMZV8IDKrIv4aNVNiQZzmN3Udc92x21MwHEjAngKlR9CIPHct5ipG9Yv4oAGsvvTUSVRu9IgTeTZEreNg2ilBcz2ztw";
      
      return `
        <a href="kitab.html?book=${book.id}" data-type="${dataType}" class="book-card bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl overflow-hidden hover:shadow-md transition-all flex flex-col cursor-pointer group card-lift">
          <div class="h-32 w-full bg-cover bg-center border-b border-outline-variant/20 dark:border-[#334155] relative"
               style="background-image:url('${bgImage}')">
            <div class="absolute top-2 left-2 bg-blue-700 text-white px-2 py-0.5 rounded font-label-sm text-[10px] uppercase tracking-wider font-bold">${badgeText}</div>
          </div>
          <div class="p-4 flex flex-col gap-1 flex-grow">
            <div class="flex justify-between items-start">
              <h3 class="font-body-md text-body-md font-bold text-primary dark:text-white group-hover:text-secondary dark:group-hover:text-[#10b981] transition-colors">${book.title_en}</h3>
              <span class="font-arabic-body text-lg text-secondary dark:text-[#10b981]" dir="rtl">${book.title_ar}</span>
            </div>
            <p class="text-label-sm font-label-sm text-on-surface-variant dark:text-gray-400">${book.author_en}</p>
            <div class="mt-3 flex items-center justify-between text-label-sm font-label-sm text-outline dark:text-gray-500 border-t border-outline-variant/10 dark:border-[#334155] pt-2 mt-auto">
              <span data-lang-en>${book.total_hadiths.toLocaleString()} Ahadith</span>
              <span data-lang-id style="display:none">${book.total_hadiths.toLocaleString()} Hadits</span>
              <span class="text-secondary dark:text-[#10b981] group-hover:underline cursor-pointer">Explore →</span>
            </div>
          </div>
        </a>
      `;
    }).join('');
    if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
  }

  // --- Copy & Social Media Share Hadith Handler ---
  document.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('[data-copy-hadith], [data-copy-share-btn], .btn-copy-share');
    if (!copyBtn) return;

    e.preventDefault();
    e.stopPropagation();

    const isIdMode = (window.LangSystem && window.LangSystem.isIdMode());
    let targetUrl = copyBtn.dataset.shareUrl || window.location.href;

    const getCleanText = (elem) => {
      if (!elem) return '';
      let text = elem.innerText || elem.textContent || '';
      elem.querySelectorAll('[data-ignore-copy]').forEach(el => {
        const ignoreText = el.innerText || el.textContent || '';
        if (ignoreText) {
            text = text.replace(ignoreText, '');
        }
      });
      return text.trim();
    };

    const cardBox = copyBtn.closest('.bg-surface, .hadith-card, article') || document.body;
    
    // Title
    let title = copyBtn.dataset.hadithTitle;
    if (!title) {
        // Fallback for hadith.html
        const bcBook = document.querySelector('[data-breadcrumb-book]');
        const bcId = document.querySelector('[data-breadcrumb-current-en]');
        if (bcBook && bcId) {
            title = `${bcBook.innerText.trim()} - ${bcId.innerText.trim()}`;
        } else {
            title = getCleanText(document.querySelector('[data-hadith-title]')) || getCleanText(cardBox.querySelector('h3, span.bg-primary')) || 'hadeeth.id';
        }
    }
    
    // Arabic
    let ar = copyBtn.dataset.copyHadithAr;
    if (!ar) {
        const arElem = document.querySelector('[data-arabic-text]') || cardBox.querySelector('p[dir="rtl"]');
        ar = getCleanText(arElem);
    }
    
    // Indonesian
    let idBody = copyBtn.dataset.copyHadithTextId;
    if (!idBody) {
        const idElem = document.querySelector('[data-indonesian-text]') || cardBox.querySelector('p.text-sm:not([dir="rtl"])');
        idBody = getCleanText(idElem);
    }
    
    // English
    let enBody = copyBtn.dataset.copyHadithTextEn;
    if (!enBody) {
        const enElem = document.querySelector('[data-english-text]') || cardBox.querySelector('p.text-sm:not([dir="rtl"])');
        enBody = getCleanText(enElem);
        if (!enBody) enBody = idBody;
    }
    
    const body = isIdMode ? (idBody || enBody) : (enBody || idBody);

    // Simplified template based on user feedback
    const shareText = `${title}\n\n${ar ? ar + '\n\n' : ''}${body}\n\n${targetUrl}`;

    const copyToClipboard = async (text) => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (err) {
        console.warn('Clipboard API failed', err);
      }
      
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        textarea.style.top = '-9999px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const res = document.execCommand('copy');
        document.body.removeChild(textarea);
        return res;
      } catch (err) {
        console.warn('execCommand failed', err);
        return false;
      }
    };

    let shared = false;
    if (navigator.share && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
      try {
        await navigator.share({
          text: shareText,
        });
        shared = true;
      } catch (err) {
        console.log('Share cancelled or failed', err);
        return;
      }
    }

    if (!shared) {
      const success = await copyToClipboard(shareText);
      if (success) {
        const originalHtml = copyBtn.innerHTML;
        copyBtn.innerHTML = `<span class="material-symbols-outlined text-[14px]">check</span> ${isIdMode ? 'Tersalin!' : 'Copied!'}`;
        setTimeout(() => copyBtn.innerHTML = originalHtml, 2200);
      } else {
        alert(isIdMode ? "Gagal menyalin teks. Browser anda tidak mendukung." : "Failed to copy. Browser not supported.");
      }
    }
  });

  // --- Real-time Search Handler ---
  initSearch();

  if (document.getElementById('last-read-card')) {
    loadHomeLastRead();
  }
  if (document.getElementById('hotd-container')) {
    loadHOTD();
  }

  if (document.getElementById('hadith-detail-container')) {
    loadHadithDetail();
  }
  if (document.getElementById('chapters-list-container')) {
    loadChaptersList();
  }
  if (document.getElementById('hadith-cards-container')) {
    loadHadithList();
  }
  if (document.getElementById('topic-hadith-cards-container')) {
    loadTopicHadiths();
  }
  if (document.getElementById('profile-header-name-en')) {
    loadProfileDetail();
  }
  if (document.getElementById('sanad-nodes-container')) {
    loadSanadChain().catch(err => console.warn('Sanad chain load failed:', err));
  }

});

/**
 * Load Last Read Hadith from localStorage on Home Page
 */
function loadHomeLastRead() {
  const lastRead = LastReadTracker.get();
  const card = document.getElementById('last-read-card');
  const bookElem = document.getElementById('last-read-book');
  const titleElem = document.getElementById('last-read-title');
  const section = document.getElementById('last-read-section');

  if (!lastRead) {
    // Hide the widget if no history yet
    if (section) section.style.display = 'none';
    return;
  }

  if (section) section.style.display = '';
  if (card) card.href = `hadith.html?book=${lastRead.bookId}&id=${lastRead.hadithId}`;
  if (bookElem) bookElem.innerText = lastRead.bookName;
  if (titleElem) titleElem.innerText = lastRead.hadithTitle || `${lastRead.bookName} Hadith #${lastRead.hadithId}`;
}

/**
 * Resolve the shared Hadith of the Day.
 *
 * Order matters: a Supabase override (or its deterministic sahih pick) wins;
 * then the one-line CDN pin the mobile app already reads; then the legacy
 * per-browser key; then Bukhari 1. The old implementation only read
 * localStorage, so an admin change never left the operator's browser.
 */
function wibDateString() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function hotdFetch(bookId, hadithId) {
  return Promise.race([
    window.HadeethAPI.getHadith(bookId, hadithId, 'lidwa').catch(() => null),
    new Promise((_, reject) => setTimeout(() => reject(new Error('HOTD timeout')), 12000))
  ]).catch(() => null);
}

/**
 * Deterministic sahih rotation, identical in spirit to the mobile client.
 * Books with a mixed grade summary are excluded. The day number is WIB and the
 * stride is fixed, so every device lands on the same narration and it rolls
 * at midnight without a cron or a copied corpus in Supabase.
 */
async function pickAutoHotd(skipAuto) {
  if (skipAuto) return null;
  try {
    const books = await window.HadeethAPI.getBooks();
    const pool = (books || []).filter((b) => {
      const g = String(b.grade_summary || '');
      return g.includes('صحيح') && !g.includes('Varies') && Number(b.total_hadiths) > 0;
    });
    if (!pool.length) return null;
    const wib = new Date(Date.now() + 7 * 3600 * 1000);
    const day = Math.floor(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()) / 86400000);
    const book = pool[day % pool.length];
    const start = ((day * 2654435761) % Number(book.total_hadiths)) + 1;
    for (let step = 0; step < 8; step++) {
      const h = await hotdFetch(book.id, String(start + step));
      if (!h) break;
      const grade = String(h.grade || '');
      const rowHasWeakGrade = /dha|mauquf|maqtu|syadz|munkar|maudhu/i.test(grade);
      const rowIsSahih = /shahih|sahih|صحيح/i.test(grade) && !rowHasWeakGrade;
      // Collections selected here are graded sahih end to end. Rows from the
      // non-core books have no per-hadith grade at all; accepting them is
      // correct, whereas accepting a weak grade from a core book is not.
      if (rowIsSahih || (!grade && !rowHasWeakGrade)) {
        return { bookId: book.id, hadithId: String(h.hadith_number || h.id) };
      }
    }
  } catch (e) {
    console.warn('HOTD auto rotation failed:', e);
  }
  return null;
}

/**
 * Order: Supabase manual pin -> deterministic sahih rotation -> legacy CDN pin
 * -> per-browser key -> Bukhari 1. Supabase holds only account state and pins;
 * never a copy of the hadith corpus.
 */
async function resolveHotd() {
  let skipAuto = false;
  if (window.supabaseClient) {
    try {
      const { data: rows, error } = await window.supabaseClient.rpc('get_hotd_override', { p_day: wibDateString() });
      const row = !error && Array.isArray(rows) ? rows[0] : null;
      if (row && row.book_id && row.hadith_number) {
        return { bookId: row.book_id, hadithId: String(row.hadith_number) };
      }
    } catch (e) {}
    try {
      const { data: settings } = await window.supabaseClient
        .from('hotd_settings').select('auto_rotate').eq('singleton', true).maybeSingle();
      if (settings && settings.auto_rotate === false) skipAuto = true;
    } catch (e) {}
  }
  const auto = await pickAutoHotd(skipAuto);
  if (auto) return auto;

  try {
    const res = await fetch('https://cdn.hadeeth.id/hotd.ndjson?nc=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const row = (await res.text()).trim().split('\n').map((line) => {
        try { return JSON.parse(line); } catch (e) { return null; }
      }).find((r) => r && r.book && (r.id || r.hadith));
      if (row) return { bookId: row.book, hadithId: String(row.id ?? row.hadith) };
    }
  } catch (e) {}
  try {
    const legacy = JSON.parse(localStorage.getItem('hadeeth_hotd') || 'null');
    if (legacy && legacy.bookId && legacy.hadithId) {
      return { bookId: legacy.bookId, hadithId: legacy.hadithId };
    }
  } catch (e) {}
  return { bookId: 'bukhari', hadithId: '1' };
}

async function loadHOTD() {
  const container = document.getElementById('hotd-container');
  if (!container) return;

  const { bookId, hadithId } = await resolveHotd();

  const bookNames = {
    bukhari: 'Sahih al-Bukhari', muslim: 'Sahih Muslim',
    abudawud: 'Sunan Abi Dawud', tirmidhi: "Jami' at-Tirmidhi",
    nasai: "Sunan an-Nasa'i", ibnmajah: 'Sunan Ibn Majah',
    malik: 'Muwatta Malik', darimi: 'Sunan ad-Darimi',
    ahmad: 'Musnad Ahmad', nawawi: 'Forty Hadith of an-Nawawi',
    qudsi: '40 Hadith Qudsi', shah: 'Forty Hadith of Shah Waliullah',
    adab: 'Al-Adab Al-Mufrad', bulugh: 'Bulugh al-Maram',
    mishkat: 'Mishkat al-Masabih', riyad: 'Riyad as-Salihin',
    shamail: 'Shamail al-Muhammadiyah', tabarani: 'Al-Mujam al-Kabir',
    syafii: "Musnad al-Shafi'i", riyad_arab: 'Riyad as-Salihin (Arabic)',
    ibnukhuzaimah: 'Shahih Ibn Khuzaimah', ibnuhibban: 'Shahih Ibn Hibban',
    mustadrak: 'Al-Mustadrak ala as-Sahihayn', daruquthni: 'Sunan ad-Daruquthni',
    muntaqa: 'Muntaqa al-Akhbar', maani: "Ma'ani al-Athar",
    masabih: 'Masabih al-Sunna', umdat: 'Umdat al-Ahkam'
  };
  const bookName = bookNames[bookId] || bookId;

  const hotdBookLabel = document.getElementById('hotd-book-label');
  const hotdArabic = document.getElementById('hotd-arabic');
  const hotdEnglish = document.getElementById('hotd-english');
  const hotdRawi = document.getElementById('hotd-rawi');
  const hotdLink = document.getElementById('hotd-read-link');

  try {
    // Fetch with timeout to avoid indefinite skeleton on local dev
    let h = await hotdFetch(bookId, hadithId);
    // A stale admin config in localStorage can point at a number this dataset
    // no longer has; retry once with the built-in default before giving up.
    if (!h && (bookId !== 'bukhari' || hadithId !== '1')) {
      h = await hotdFetch('bukhari', '1');
    }
    if (!h) {
      // Show friendly fallback message instead of skeleton
      const hotdBookLabel = document.getElementById('hotd-book-label');
      if (hotdBookLabel) hotdBookLabel.textContent = bookName;
      const hotdArabic = document.getElementById('hotd-arabic');
      if (hotdArabic) {
        hotdArabic.textContent = 'Hadis hari ini belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.';
        hotdArabic.classList.remove('animate-pulse', 'text-transparent', 'bg-surface-container-high');
      }
      return;
    }
    
    if (hotdBookLabel) hotdBookLabel.textContent = `${bookName} ${h.hadith_number || h.id}`;
    if (hotdLink) hotdLink.href = `hadith.html?book=${bookId}&id=${h.hadith_number || h.id}`;
    
    if (hotdArabic) {
      hotdArabic.textContent = h.text_ar_plain || h.text_ar || '—';
      hotdArabic.classList.remove('animate-pulse', 'text-transparent', 'bg-surface-container-high');
    }
    
    const textEn = h.text_en || '';
    if (hotdEnglish) {
      hotdEnglish.textContent = textEn ? `"${textEn.substring(0, 220)}${textEn.length > 220 ? '...' : ''}"` : '—';
      hotdEnglish.classList.remove('animate-pulse', 'text-transparent', 'bg-surface-container-high');
    }
    
    const rawis = h.rawis || [];
    let rawiStr = '';
    if (rawis.length > 0) {
      const sahabi = rawis.find(r => r.rank === 1 || (r.tags && r.tags.includes('Sahabi')));
      if (sahabi) rawiStr = sahabi.name_en || sahabi.name_ar;
    }
    if (!rawiStr) rawiStr = "The Prophet's Companion";
    
    if (hotdRawi) {
      hotdRawi.textContent = `Narrated by ${rawiStr}.`;
      hotdRawi.classList.remove('animate-pulse', 'text-transparent', 'bg-surface-container-high');
    }
    
  } catch (e) {
    console.warn('HOTD load failed:', e);
  }
}

/**
 * Initialize Interactive Live Search
 */
function initSearch() {
  const searchInput = document.getElementById('search-input');
  const searchBtn = document.getElementById('search-btn');
  const resultsContainer = document.getElementById('search-results-container');

  if (!searchInput) return;

  // Create results container if missing
  let resultsDiv = resultsContainer;
  if (!resultsDiv) {
    resultsDiv = document.createElement('div');
    resultsDiv.id = 'search-results-container';
    resultsDiv.className = 'w-full max-w-2xl mt-6 hidden flex flex-col gap-4 text-left';
    const parent = searchInput.closest('section') || searchInput.parentElement;
    parent.appendChild(resultsDiv);
  }

  const performSearch = async () => {
    const query = searchInput.value.trim();
    if (!query) {
      resultsDiv.classList.add('hidden');
      return;
    }

    const bookFilter = document.getElementById('search-kitab-filter')?.value || 'all';
    const preferred = document.querySelector('input[name="search_type"]:checked')?.value || 'keyword';
    const preferredLabel = (preferred === 'keyword' || preferred === 'exact') ? 'Keyword' : 'Semantic';

    resultsDiv.classList.remove('hidden');
    resultsDiv.innerHTML = `
      <div class="p-8 text-center bg-surface dark:bg-[#1e293b] rounded-xl border border-outline-variant/20 dark:border-[#334155]">
        <span class="material-symbols-outlined animate-spin text-secondary dark:text-[#10b981] text-3xl">progress_activity</span>
        <p class="mt-2 text-sm font-semibold text-primary dark:text-white">Searching authentic sources...</p>
        <p class="text-xs text-outline dark:text-gray-400 mt-1">Query: "${escapeHtml(query)}" • Filter: ${escapeHtml(bookFilter)} • ${preferredLabel} first</p>
      </div>
    `;

    resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    if (window.HadeethAPI) {
      // Narrator cards sit above the hadith list, so they are fetched
      // alongside the search rather than after it: a query naming a narrator
      // ("Abu Hurairah") should lead with the person, not only with hadiths.
      const [results, narrators] = await Promise.all([
        window.HadeethAPI.search(query, bookFilter, 20, preferred),
        window.HadeethAPI.matchRawis(query, 3).catch(() => []),
      ]);
      renderSearchResults(results, query, resultsDiv, narrators);
    }
  };

  // Trigger on Enter key in input
  searchInput.addEventListener('keyup', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      performSearch();
    }
  });

  // Trigger on search button click
  if (searchBtn) {
    searchBtn.addEventListener('click', (e) => {
      e.preventDefault();
      performSearch();
    });
  }
}

/**
 * Escape a string, then turn the search engine's own <em> markers into
 * <mark>. Meilisearch returns highlighted fragments as HTML, so the only safe
 * order is: escape everything, then re-introduce the two tags we allow.
 */
function highlightHtml(fragment) {
  return escapeHtml(String(fragment || ''))
    .replace(/&lt;em&gt;/g, '<mark class="bg-sunan-emerald/25 text-inherit rounded px-0.5">')
    .replace(/&lt;\/em&gt;/g, '</mark>');
}

/** Visible text with any highlight markup removed, for length checks. */
function plainText(fragment) {
  return String(fragment || '').replace(/<\/?em>/g, '');
}

/**
 * Render Search Results Cards
 */
function renderSearchResults(results, query, container, narrators = []) {
  const meta = (results && results.searchMeta) || null;
  // Narrator cards render above hadith results, and also on their own when the
  // query names a narrator but matches no matn.
  const narratorHtml = (narrators || []).map(n => `
    <a href="profile-detail.html?id=rawi_${encodeURIComponent(n.id)}" class="block bg-surface dark:bg-[#1e293b] border border-secondary/30 dark:border-[#10b981]/30 rounded-xl p-4 hover:border-secondary/70 dark:hover:border-[#10b981]/70 transition-all shadow-sm">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <span class="material-symbols-outlined text-secondary dark:text-[#10b981]">person</span>
          <div class="min-w-0">
            <p class="text-sm font-bold text-primary dark:text-white truncate">${escapeHtml(n.name_en)}</p>
            <p class="text-[11px] text-outline dark:text-gray-400 truncate">
              ${escapeHtml([n.grade, n.death_ah && `${n.death_ah}`, n.counts].filter(v => v && v !== '-').join(' · '))}
            </p>
          </div>
        </div>
        <span class="text-xs text-secondary dark:text-[#10b981] font-semibold whitespace-nowrap">Narrator &rarr;</span>
      </div>
    </a>
  `).join('');

  if (!results || results.length === 0) {
    const tried = meta && meta.attempts && meta.attempts.length
      ? meta.attempts.map(t => `${t.tier}${t.ok ? ' ✓' : ' ✗'}`).join(' → ')
      : '';
    // Keyword mode found nothing. Offer the semantic engine as an explicit
    // choice instead of running it silently behind the reader's back.
    const offerSemantic = meta && meta.method === 'keyword' && !meta.fellBack;
    container.innerHTML = `
      ${narratorHtml ? `<div class="flex flex-col gap-2">${narratorHtml}</div>` : ''}
      <div class="p-8 text-center bg-surface dark:bg-[#1e293b] rounded-xl border border-outline-variant/20 dark:border-[#334155]">
        <span class="material-symbols-outlined text-outline dark:text-gray-500 text-4xl">search_off</span>
        <h3 class="mt-2 font-bold text-primary dark:text-white">No results found for "${escapeHtml(query)}"</h3>
        <p class="text-xs text-outline dark:text-gray-400 mt-1">Try searching by keyword like 'niat', 'intention', 'revelation', or Hadith number like '1'</p>
        ${offerSemantic ? `
          <p class="text-xs text-outline dark:text-gray-400 mt-3">Tidak ada hasil kata kunci — coba mode Semantik.</p>
          <button type="button" id="search-try-semantic" class="mt-2 bg-primary dark:bg-[#10b981] text-on-primary dark:text-black px-4 py-1.5 rounded-full font-label-sm text-label-sm hover:opacity-90 transition-opacity">Cari dengan Semantik</button>
        ` : ''}
        ${tried ? `<p class="text-[11px] text-outline/80 dark:text-gray-500 mt-2">Methods tried: ${escapeHtml(tried)}</p>` : ''}
      </div>
    `;
    const trySem = document.getElementById('search-try-semantic');
    if (trySem) {
      trySem.addEventListener('click', () => {
        const semRadio = document.querySelector('input[name="search_type"][value="semantic"]');
        if (semRadio) semRadio.checked = true;
        document.getElementById('search-btn')?.click();
      });
    }
    return;
  }

  // Which engine actually answered. Never label results with a method that did not run.
  const badge = (() => {
    if (!meta) return { text: 'Method not reported', cls: 'bg-outline/10 text-outline' };
    const base = 'text-xs font-semibold px-2 py-0.5 rounded';
    const generic = meta.method === 'semantic' ? 'Semantic'
                  : meta.method === 'basic'    ? 'Basic keyword'
                  : 'Keyword';
    const tone = meta.method === 'semantic' ? ' bg-sunan-emerald/10 text-sunan-emerald dark:text-[#10b981]'
               : meta.method === 'basic'    ? ' bg-amber-500/10 text-amber-600 dark:text-amber-400'
               : ' bg-blue-500/10 text-blue-600 dark:text-blue-400';
    return { text: generic + (meta.fellBack ? ' (fallback)' : ''), cls: base + tone };
  })();
  const engineNote = meta
    ? `${meta.label} via ${meta.engine}`
      + (meta.fellBack ? ' — selected method unavailable' : '')
      + (meta.degradedFrom ? ' — semantic index has no embedder configured yet' : '')
    : '';

  // Report the engine's own total, not the page length: a 20-row page out of
  // 363 matches must not say "Found 20".
  const pageSize = results.length;
  const total = meta && Number.isFinite(meta.totalHits) ? meta.totalHits : pageSize;
  const countLabel = total > pageSize
    ? `Found ${pageSize} of ${total} matches`
    : `Found ${pageSize} match${pageSize === 1 ? '' : 'es'}`;

  let html = `
    <div class="flex items-center justify-between px-2 mb-1 gap-3">
      <span class="text-xs font-bold uppercase tracking-wider text-secondary dark:text-[#10b981]">${countLabel}</span>
      <span class="${badge.cls}" title="${escapeHtml(engineNote)}">${escapeHtml(badge.text)}</span>
    </div>
    ${meta ? `<p class="px-2 mb-2 text-[11px] text-outline dark:text-gray-500">${escapeHtml(engineNote)}</p>` : ''}
    ${narratorHtml ? `<div class="flex flex-col gap-2 mb-1">${narratorHtml}</div>` : ''}
    <div class="flex flex-col gap-4">
  `;

  results.forEach(res => {
    const arabicText = res.arabic_text || '';
    const englishText = res.primary_translation || res.english_text || '';
    const bookName = res.book_name || (res.book_slug === 'nawawi' ? 'Forty Nawawi' : 'Sahih al-Bukhari');
    const hadithNum = res.hadith_number || res.id;
    const gradeEn = res.grade_en || res.grade || 'Not recorded';
    const gradeId = res.grade_id || 'Tidak tercatat';

    // Highlighted fragments come from the engine; fall back to the plain text
    // when the field did not match (Meilisearch only marks matched attributes).
    const arFrag = (res.formatted && res.formatted.arabic) || arabicText;
    const trFrag = (res.formatted && (res.formatted.indonesian || res.formatted.english)) || englishText;
    const arPlain = plainText(arFrag);
    const trPlain = plainText(trFrag);

    html += `
      <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl p-5 hover:border-secondary/50 dark:hover:border-[#10b981]/50 transition-all shadow-sm flex flex-col gap-3">
        <div class="flex items-center justify-between border-b border-outline-variant/10 dark:border-[#334155] pb-2">
          <div class="flex items-center gap-2">
            <span class="bg-primary dark:bg-[#10b981] text-white dark:text-black text-xs font-bold px-2 py-0.5 rounded">${escapeHtml(bookName)} #${hadithNum}</span>
            <span class="bg-sunan-emerald/10 text-sunan-emerald dark:text-[#10b981] text-xs font-semibold px-2 py-0.5 rounded">
              <span data-lang-en>${escapeHtml(gradeEn)}</span>
              <span data-lang-id style="display:none">${escapeHtml(gradeId)}</span>
            </span>
          </div>
          <a href="hadith.html?book=${res.book_slug || 'bukhari'}&id=${hadithNum}" class="text-xs text-secondary dark:text-[#10b981] font-semibold hover:underline flex items-center gap-1">
            View Detail &rarr;
          </a>
        </div>
        ${arPlain ? `<p class="font-arabic-body text-lg text-primary dark:text-white text-right leading-relaxed" dir="rtl">${highlightHtml(arFrag)}${arPlain.length > 300 ? '...' : ''}</p>` : ''}
        <p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed">${highlightHtml(trFrag)}${trPlain.length > 250 ? '...' : ''}</p>
      </div>
    `;
  });

  html += `</div>`;
  container.innerHTML = html;
}



/**
 * TafseerLinker — Automatically hyperlinking Qur'anic references to tafseer.id
 */
const TafseerLinker = {
  surahMap: {
    "fatihah": 1, "al-fatihah": 1, "baqarah": 2, "al-baqarah": 2, "ali imran": 3, "ali 'imran": 3, "ali `imran": 3, "lmraan": 3,
    "nisa": 4, "an-nisa": 4, "nisaa": 4, "an-nisaa": 4, "maidah": 5, "al-maidah": 5, "ma'idah": 5, "maa'idah": 5,
    "anam": 6, "al-anam": 6, "an'am": 6, "an'aam": 6, "araf": 7, "al-araf": 7, "a'raf": 7,
    "anfal": 8, "al-anfal": 8, "anfaal": 8, "nafaal": 8, "tawbah": 9, "at-tawbah": 9, "taubah": 9,
    "yunus": 10, "hud": 11, "huud": 11, "yusuf": 12, "rad": 13, "ar-rad": 13, "ra'd": 13, "ibrahim": 14,
    "hijr": 15, "al-hijr": 15, "15": 15, "nahl": 16, "an-nahl": 16, "isra": 17, "al-isra": 17, "israa": 17,
    "kahf": 18, "al-kahf": 18, "kahfi": 18, "maryam": 19, "taha": 20, "thaahaa": 20,
    "anbiya": 21, "al-anbiya": 21, "anbiyaa": 21, "hajj": 22, "al-hajj": 22, "mukminuun": 23,
    "nur": 24, "an-nur": 24, "nuur": 24, "furqan": 25, "al-furqan": 25,
    "syu'ara": 26, "syu'araa": 26, "naml": 27, "an-naml": 27, "qasas": 28, "qashash": 28, "ankabut": 29, "ankabuut": 29,
    "rum": 30, "ar-rum": 30, "ruum": 30, "luqman": 31, "luqmaan": 31, "sajdah": 32, "as-sajdah": 32, "sajadah": 32,
    "ahzab": 33, "al-ahzab": 33, "ahzaab": 33, "saba": 34, "fatir": 35, "yasin": 36, "yaasiin": 36,
    "saffat": 37, "shaffaat": 37, "shaaffaat": 37, "sad": 38, "shaad": 38, "zumar": 39, "az-zumar": 39,
    "ghafir": 40, "fussilat": 41, "fushilat": 41, "shura": 42, "syura": 42, "zukhruf": 43, "dukhan": 44, "dukhaan": 44,
    "jathiyah": 45, "ahqaf": 46, "muhammad": 47, "fath": 48, "al-fath": 48, "hujurat": 49, "al-hujurat": 49,
    "qaf": 50, "qaaf": 50, "dhariyat": 51, "tur": 52, "najm": 53, "an-najm": 53, "qamar": 54, "rahman": 55, "ar-rahman": 55,
    "waqiah": 56, "hadid": 57, "mujadilah": 58, "hasyr": 59, "al-hasyr": 59, "mumtahanah": 60,
    "saff": 61, "jumuah": 62, "munafiqun": 63, "munaafiquun": 63, "taghabun": 64, "talaq": 65, "thalaq": 65,
    "tahrim": 66, "at-tahrim": 66, "tahriim": 66, "mulk": 67, "qalam": 68, "haqqah": 69, "maarij": 70, "nuh": 71,
    "jinn": 72, "jin": 72, "72": 72, "muzzammil": 73, "muddaththir": 74, "mudatstsir": 74, "qiyamah": 75, "insan": 76,
    "mursalat": 77, "naba": 78, "naziat": 79, "abasa": 80, "takwir": 81, "infitar": 82, "mutaffifin": 83, "insyiqaaq": 84,
    "buruj": 85, "tariq": 86, "ala": 87, "ghashiyah": 88, "fajr": 89, "balad": 90, "shams": 91, "lail": 92, "a1-laii": 92,
    "duha": 93, "sharh": 94, "tin": 95, "alaq": 96, "qadr": 97, "bayyinah": 98, "zalzalah": 99, "adiyat": 100,
    "qariah": 101, "takathur": 102, "takaatsur": 102, "asr": 103, "humazah": 104, "fil": 105, "quraish": 106,
    "maun": 107, "kawthar": 108, "kafirun": 109, "nasr": 110, "masad": 111, "ikhlas": 112, "ikhlash": 112,
    "falaq": 113, "nas": 114
  },
  parse(text) {
    if (!text) return '';
    let out = text;
    
    const renderLink = (s, a, originalMatch) => {
        return `<a href="https://tafseer.id/#sura/${s}/verse/${a}" target="_blank" rel="noopener" class="text-secondary dark:text-[#10b981] underline font-semibold hover:opacity-80">${originalMatch}</a>`;
    };

    // 1. [Qur'an 75:16]
    out = out.replace(/\[Qur['’]an\s+(\d+):(\d+)(?:-\d+)?\]/gi, (match, s, a) => {
      return renderLink(s, a, match);
    });

    // 2. (QS. Al Baqarah: 159-160) or Surah 2:159
    out = out.replace(/(?:QS\.?|Qs\.?|qs\.?|Surah|Surat)\s+([A-Za-z\-'`\s]+|\d+)[:\s]+(\d+)(?:-\d+)?[a-z]?/gi, (match, surah, ayah) => {
      let sNum = parseInt(surah);
      if (isNaN(sNum)) {
        let norm = surah.toLowerCase().trim().replace(/^al-/, "").replace(/^al /, "").replace(/^as-/, "").replace(/^as /, "");
        // Direct map lookup
        sNum = this.surahMap[norm];
        
        // If not found, try to find a key that is a substring
        if (!sNum) {
            for (const key in this.surahMap) {
                if (norm.indexOf(key) !== -1 || key.indexOf(norm) !== -1) {
                    sNum = this.surahMap[key];
                    break;
                }
            }
        }
        if (!sNum) sNum = 2; // fallback
      }
      return renderLink(sNum, ayah, match);
    });
    
    // 3. (V. 3:144) or (V.3:144)
    out = out.replace(/\(\s*V\.\s*(\d+)\s*:\s*(\d+)(?:\s*-\s*\d+)?\s*\)/gi, (match, s, a) => {
        return renderLink(s, a, match);
    });
    
    // 4. (75.16) or (75.16-17) 
    // We only want to link if it's enclosed in parentheses or quotes, and looks like a sura.verse format.
    out = out.replace(/\(\s*(\d+)\s*\.\s*(\d+)(?:\s*-\s*\d+)?\s*\)/gi, (match, s, a) => {
        let sNum = parseInt(s);
        let aNum = parseInt(a);
        if (sNum >= 1 && sNum <= 114 && aNum >= 1 && aNum <= 286) {
            return renderLink(sNum, aNum, match);
        }
        return match;
    });

    // Process Scholar/Narrator Links
    // Exclude strings that already look like HTML (to avoid messing up the Qur'an links)
    const tempTokens = [];
    out = out.replace(/<a[\s\S]*?<\/a>/g, (m) => {
        tempTokens.push(m);
        return `__HTML_TOKEN_${tempTokens.length - 1}__`;
    });
    
    out = out.replace(/\[(.*?)\]/g, (match, name) => {
      // Numeric brackets are footnotes/edition markers, not scholar names:
      // "[1]" must never become profile-detail.html?name=1.
      if (!/[A-Za-z\u0600-\u06FF]/.test(name)) return match;
      // A citation phrase is not a person. "[Diriwayatkan oleh al-Bukhari dan
      // Muslim]" and "[رواه البخاري]" are takhrij wording: linking them sends the
      // reader to a scholar profile that does not exist.
      const CITATION = /(?:diriwayatkan|riwayat|hadits|hadith|diwayatkan|رواه|أخرجه|اخرجه|أصل|الحديث|\bHR\.?\b)/i;
      if (CITATION.test(name)) return match;
      let targetName = name;
      let displayName = name;
      
      if (name.includes('|')) {
        const parts = name.split('|');
        targetName = parts[0].trim();
        displayName = parts[1].trim();
      }
      
      let cleanName = targetName.replace(/[\[\]'"]/g, '').trim();
      cleanName = cleanName.replace(/\s*radliallahu\s+'?anh[ua]m?a?/gi, '').trim();
      
      const urlParams = new URLSearchParams({ name: cleanName });
      return `[<a href="profile-detail.html?${urlParams.toString()}" class="font-semibold text-primary-600 dark:text-primary-400 hover:underline" title="View Scholar Profile">${displayName}</a>]`;
    });
    
    out = out.replace(/__HTML_TOKEN_(\d+)__/g, (m, idx) => tempTokens[parseInt(idx)]);
    
    return out;
  }
};

/**
 * LastReadTracker — Persist and retrieve last read Hadith
 */
const LastReadTracker = {
  save(bookId, hadithId, bookName, hadithTitle) {
    const data = { bookId, hadithId, bookName, hadithTitle, timestamp: Date.now() };
    localStorage.setItem('hadeeth_last_read', JSON.stringify(data));
    if (window.HadeethUserSync) {
      window.HadeethUserSync.trackProgress(bookId, hadithId, bookName, hadithTitle);
    }
  },
  get() {
    try {
      const raw = localStorage.getItem('hadeeth_last_read');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
};
window.LastReadTracker = LastReadTracker;

/**
 * Load Hadith Detail View Dynamic from URL params
 */
async function loadHadithDetail() {
  const params = new URLSearchParams(window.location.search);
  const bookId = params.get('book') || 'bukhari';
  const hadithId = params.get('id') || '1';

  const container = document.getElementById('hadith-detail-container');
  if (!container) return;

  if (!window._hadithDetailLangListenerAttached) {
    window._hadithDetailLangListenerAttached = true;
    window.addEventListener('hadeeth_lang_change', () => {
      if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
    });
  }

  // Active dataset mapping — the URL wins so Lidwa-numbered cards keep their numbering.
  const detailDatasetParam = new URLSearchParams(location.search).get('dataset');
  if (detailDatasetParam) localStorage.setItem('dataset_version', detailDatasetParam);
  // No stored choice means the book's main dataset (Lidwa for the nine core
  // books, per BOOK_DATASETS[bookId][0]); see resolveDataset.
  let activeDataset = resolveDataset(bookId, detailDatasetParam || localStorage.getItem('dataset_version'));
  let dsPrefix = 'fawaz';
  let activeDsLabel = 'International Numbering';
  let activeDsLabelId = 'Penomoran Internasional';

  if (activeDataset === 'native_lidwa') {
    dsPrefix = 'lidwa';
    activeDsLabel = 'Lidwa Numbering';
    activeDsLabelId = 'Penomoran Lidwa';
  } else if (activeDataset === 'native_ahmedbaset') {
    dsPrefix = 'ab';
    activeDsLabel = 'AhmedBaset Edition';
    activeDsLabelId = 'Edisi AhmedBaset';
  }

  // Fetch from unified reciprocal API
  const data = await window.HadeethAPI.getHadith(bookId, hadithId, dsPrefix);

  // Borrow missing metadata only from members of the v6 Arabic matan cluster.
  // Each member is addressed by its own book and number; number-only joins are
  // forbidden. The lookup is byte-ranged, so this costs a few hundred bytes.
  if (data) {
    try {
      // Two feeds, one target list: the matan cluster (text-verified) and the
      // v6 Update package (origin-tagged). Dedupe before fetching.
      const memberPairs = await window.HadeethAPI.getMatanMembers(bookId, hadithId);
      const updatePairs = await window.HadeethAPI.getUpdateLinks(bookId, hadithId)
        .catch(() => []);
      const seen = new Set();
      const members = [];
      for (const pair of memberPairs) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const k = `${pair[0]}|${pair[1]}`;
        if (seen.has(k)) continue;
        seen.add(k);
        members.push(pair);
      }
      for (const target of updatePairs) {
        const k = `${target.book}|${target.n}`;
        if (seen.has(k)) continue;
        seen.add(k);
        members.push([target.book, target.n]);
      }
      for (const member of members) {
        const memberBook = member[0];
        const memberNumber = member[1];
        if (!memberBook || memberNumber === undefined) continue;
        if (memberBook === bookId && String(memberNumber) === String(hadithId)) continue;
        // fawaz_* is the same collection in another edition, never a metadata source.
        if (String(memberBook).startsWith('fawaz_')) continue;
        if ((!Array.isArray(data.rawis) || !data.rawis.length) && !data._mapRawisTried) {
          data._mapRawisTried = true;
          const candidate = await window.HadeethAPI.getHadith(memberBook, memberNumber, 'lidwa');
          if (candidate && candidate.rawis && candidate.rawis.length) data.rawis = candidate.rawis;
        }
        if ((!data.grade && !(data.gradings && data.gradings.length)) && !data._mapGradeTried) {
          data._mapGradeTried = true;
          const candidate = await window.HadeethAPI.getHadith(memberBook, memberNumber, 'lidwa');
          if (candidate && (candidate.grade || (candidate.gradings && candidate.gradings.length))) {
            data.grade = candidate.grade || candidate.gradings[0].grade;
            data.gradings = candidate.gradings || [];
          }
        }
        if ((data.rawis && data.rawis.length) && (data.grade || (data.gradings && data.gradings.length))) break;
      }
    } catch (e) {
      console.warn('v6 matan-map metadata fallback unavailable:', e);
    }
  }

  if (!data) {
    // A missing hadith is a normal outcome, not a crash: name the book, say what
    // numbers it actually ships, and give the reader a way back.
    const range = (window.HadeethAPI.getHadithRange
      ? await window.HadeethAPI.getHadithRange(bookId, dsPrefix).catch(() => null)
      : null);
    const bookLabel = bookId === 'nawawi' ? 'Forty Nawawi' : bookId.toUpperCase();
    const asked = escapeHtml(String(hadithId));
    const rangeEn = range ? `This book ships hadith ${range.min.toLocaleString('en-US')}–${range.max.toLocaleString('en-US')}.` : '';
    const rangeId = range ? `Kitab ini memuat hadis ${range.min.toLocaleString('id-ID')}–${range.max.toLocaleString('id-ID')}.` : '';
    container.innerHTML = `
      <div class="p-8 text-center bg-surface dark:bg-[#1e293b] rounded-xl border border-outline-variant/20 dark:border-[#334155]">
        <span class="material-symbols-outlined text-outline dark:text-gray-500 text-4xl">search_off</span>
        <h3 class="mt-2 font-bold text-primary dark:text-white">
          <span data-lang-en>Hadith #${asked} not found in ${escapeHtml(bookLabel)}</span>
          <span data-lang-id style="display:none">Hadis #${asked} tidak ditemukan di ${escapeHtml(bookLabel)}</span>
        </h3>
        <p class="text-sm text-outline dark:text-gray-400 mt-2" data-lang-en>${escapeHtml(rangeEn)} Check the number, or browse the book's chapters.</p>
        <p class="text-sm text-outline dark:text-gray-400 mt-2" data-lang-id style="display:none">${escapeHtml(rangeId)} Periksa nomornya, atau telusuri bab kitab ini.</p>
        <p class="text-[11px] text-outline/70 dark:text-gray-500 mt-2">${escapeHtml(activeDsLabel)}</p>
        <div class="mt-4 flex items-center justify-center gap-3">
          <a href="kitab.html?book=${encodeURIComponent(bookId)}" class="px-4 py-2 rounded-lg bg-primary dark:bg-[#10b981] text-white dark:text-black text-sm font-semibold">
            <span data-lang-en>Browse chapters</span><span data-lang-id style="display:none">Telusuri bab</span>
          </a>
          <a href="hadith-list.html?book=${encodeURIComponent(bookId)}" class="px-4 py-2 rounded-lg border border-outline-variant/30 dark:border-[#334155] text-sm font-semibold text-primary dark:text-white">
            <span data-lang-en>List hadiths</span><span data-lang-id style="display:none">Daftar hadis</span>
          </a>
        </div>
      </div>`;
    if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
    return;
  }

  renderGradeSources(document.querySelector('[data-grade-sources]'), data.gradings || []);

  // Extract variables
  const bookName = (bookId === 'nawawi' ? 'Forty Nawawi' : bookId.toUpperCase());
  const lidwaNum = Array.isArray(data.lidwa_id) ? data.lidwa_id[0] : data.lidwa_id;
  let primaryNum = window.HadeethAPI.hadithNumberOf(data, dsPrefix);
  let altNum = null;
  let altLabelEn = 'Lidwa';
  let altLabelId = 'Lidwa';
  if (dsPrefix === 'lidwa') {
    if (lidwaNum !== undefined && lidwaNum !== null && lidwaNum !== '') {
      primaryNum = lidwaNum;
      if (data.hadith_number !== undefined && String(data.hadith_number) !== String(lidwaNum)) {
        altNum = data.hadith_number;
        altLabelEn = 'International';
        altLabelId = 'Internasional';
      }
    }
  } else if (lidwaNum !== undefined && lidwaNum !== null && lidwaNum !== '' && String(lidwaNum) !== String(primaryNum)) {
    altNum = lidwaNum;
  }
  let displayNum = String(primaryNum);
  let displayNumId = altNum ? `${primaryNum} (${altLabelId}: ${altNum})` : String(primaryNum);
  displayNum = altNum ? `${primaryNum} (${altLabelEn}: ${altNum})` : String(primaryNum);
  const titleTextEn = `Hadith #${primaryNum}`;
  const titleTextId = `Hadits #${primaryNum}`;
  
  document.title = `${bookName} Hadith #${primaryNum} - HADEETH.ID`;
  
  if (window.LastReadTracker) window.LastReadTracker.save(bookId, primaryNum, bookName, `${bookName} Hadith #${primaryNum}`);

  // Update Breadcrumbs & Meta
  const bcBook = document.querySelector('[data-breadcrumb-book]');
  if (bcBook) { bcBook.innerText = bookName; bcBook.href = `kitab.html?book=${bookId}`; }
  
  const bcCurrentEn = document.querySelector('[data-breadcrumb-current-en]');
  const bcCurrentId = document.querySelector('[data-breadcrumb-current-id]');
  if (bcCurrentEn) bcCurrentEn.innerText = titleTextEn + ` (${activeDsLabel})`;
  if (bcCurrentId) bcCurrentId.innerText = `Hadits #${displayNumId}` + ` (${activeDsLabelId})`;

  const chapterMetaEn = document.querySelector('[data-hadith-chapter-en]');
  const chapterMetaId = document.querySelector('[data-hadith-chapter-id]');

  let chId = data.chapter_id;

  let chTitleId = "";

  let chTitleEn = "";

  try {

      const chapters = await window.HadeethAPI.getChapters(bookId, activeDataset);

      if (chapters && chapters.length > 0) {

          const hNum = parseInt(primaryNum, 10);

          const foundCh = chapters.find(c => hNum >= parseInt(c.hadith_start) && hNum <= parseInt(c.hadith_end));

          if (foundCh) {

              chId = foundCh.chapter_number || foundCh.id || chId;

              chTitleId = foundCh.title_id || "";

              chTitleEn = foundCh.title_en || "";

              

              // Clean up titles (e.g. "bukhari_c1" -> 1 if id is used)

              if (typeof chId === "string" && chId.includes("_c")) {

                  chId = chId.split("_c")[1];

              }

          }

      }

  } catch(e) {}

  

  if (chId === undefined || chId === null || chId === "") chId = "?";

  

  if (chapterMetaEn) {

      chapterMetaEn.innerText = chTitleEn ? `Chapter ${chId}: ${chTitleEn}` : `Chapter ${chId}`;

  }

  if (chapterMetaId) {

      chapterMetaId.innerText = chTitleId ? `Bab ${chId}: ${chTitleId}` : `Bab ${chId}`;

  }

  // Next / Prev buttons
  const prevBtn = document.getElementById('prev-hadith-btn');
  const nextBtn = document.getElementById('next-hadith-btn');
  const isnadBtn = document.getElementById('view-isnad-btn');
  const nav = await window.HadeethAPI.getHadithNeighbours(bookId, hadithId, dsPrefix);
  if (prevBtn) {
    if (nav && nav.prev !== null && nav.prev !== undefined) {
      prevBtn.href = `hadith.html?book=${bookId}&id=${nav.prev}&dataset=${activeDataset}`;
      prevBtn.classList.remove('opacity-50', 'pointer-events-none');
    } else {
      prevBtn.href = '#';
      prevBtn.classList.add('opacity-50', 'pointer-events-none');
    }
  }
  if (nextBtn) {
    if (nav && nav.next !== null && nav.next !== undefined) {
      nextBtn.href = `hadith.html?book=${bookId}&id=${nav.next}&dataset=${activeDataset}`;
      nextBtn.classList.remove('opacity-50', 'pointer-events-none');
    } else {
      nextBtn.href = '#';
      nextBtn.classList.add('opacity-50', 'pointer-events-none');
    }
  }
  if (isnadBtn) {
    if (data.rawis && data.rawis.length > 0) {
      isnadBtn.href = `sanad.html?book=${bookId}&id=${hadithId}&dataset=${activeDataset}`;
      isnadBtn.style.display = 'flex';
    } else {
      isnadBtn.style.display = 'none';
    }
  }

  // Populate Text
  const arabicElem = document.querySelector('[data-arabic-text]');
  const englishElem = document.querySelector('[data-english-text]');
  const indonesianElem = document.querySelector('[data-indonesian-text]');
  
  if (arabicElem) arabicElem.innerText = data.text_ar || 'Not Available';

  // Populate Grade
  const gradeElem = document.querySelector('[data-hadith-grade]');
  if (gradeElem) {
      if (data.grade) {
          gradeElem.innerText = data.grade;
          gradeElem.style.display = 'inline-block';
      } else {
          gradeElem.style.display = 'none';
      }
  }
  
  // Restore dynamic translation options
  const baseUrl = window.HadeethAPI.dataUrl;
  const [linkGraphData, fawazEditionsData] = await Promise.all([
    window.HadeethAPI.getLinks(bookId).catch(() => null),
    window.HadeethAPI.getFawazEditions().catch(() => null)
  ]);

  let linkGraph = linkGraphData || {};
  let fawazEditions = fawazEditionsData || {};

  const fawazId = activeDataset === 'fawazahmed' ? hadithId : (Object.keys(linkGraph.fawaz_to_lidwa || {}).find(k => linkGraph.fawaz_to_lidwa[k] == hadithId) || hadithId);
  const lidwaId = activeDataset === 'native_lidwa' ? hadithId : (data.lidwa_id || (linkGraph.fawaz_to_lidwa ? (linkGraph.fawaz_to_lidwa[fawazId] || null) : null));
  const abId = activeDataset === 'native_ahmedbaset' ? hadithId : (data.ab_id || (linkGraph.fawaz_to_ab ? linkGraph.fawaz_to_ab[fawazId] : (linkGraph[fawazId] ? linkGraph[fawazId].ahmedbaset_id : null)));

  const translationOptions = [];

  // The catalogue lists the editions R2 actually carries; anything else in the
  // metadata would be an option that cannot resolve.
  let editionCatalog = null;
  try { editionCatalog = await window.HadeethAPI.getEditionCatalog(); } catch (e) { editionCatalog = null; }
  const hasEdition = (name) => {
      if (!Array.isArray(editionCatalog) || !editionCatalog.length) return false;
      const dash = name.indexOf('-');
      if (dash < 0) return false;
      const lang = name.slice(0, dash), book = name.slice(dash + 1);
      return editionCatalog.some(e => e.lang === lang && e.book === book);
  };

  // Even if we are on Lidwa or Ahmedbaset, we want to allow users to switch languages!
  if (fawazEditions[bookId]) {
      const editions = fawazEditions[bookId].collection || [];
      editions.forEach(ed => {
          if (!hasEdition(ed.name)) return; // not shipped: do not offer an option that dead-ends
          if (ed.name.startsWith('ara-')) return; 
          const core9 = ['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai', 'ibnmajah', 'malik', 'ahmad', 'darimi'];
          if (core9.includes(bookId) && ed.name.startsWith('ind-')) return; // We use Lidwa for ID for 9 core books
          const langCode = ed.language.toUpperCase();
          const author = ed.author !== 'Unknown' ? ed.author : 'Fawazahmed0';
          translationOptions.push({
              id: `fawaz-${ed.name}`,
              label: `${langCode} - ${author}`,
              lang: ed.language,
              source: 'fawaz',
              hid: fawazId,
              file: `${baseUrl}/editions/${ed.name}.ndjson`
          });
      });
  }
  
  // STOP cross-book translation borrowing (Itho decision 2026-12-31).
  // Matan similarity does NOT make two narrations the same hadith, so a
  // cross-book "related hadith" translation is never offered as this row's
  // translation panel option. It is shown only inside its own related entry
  // (loadMatanLinksCard) under its own book+number identity. Legitimate
  // classes for panel options: native text, same-book dataset twins
  // (Lidwa/Fawaz numbering of this book), and explicit-source links.
  const coreEditionBooks = ['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai', 'ibnmajah', 'malik'];

  // Inject Lidwa translation — only for books where Lidwa data is known to exist
  const lidwaBooks = ['bukhari', 'muslim', 'tirmidhi', 'abudawud', 'nasai', 'ibnmajah', 'malik', 'ahmad', 'darimi', 'riyad', 'nawawi', 'syafii'];
  const hasLidwaSource = lidwaBooks.includes(bookId);
  const hasLidwaIdText = !!(data && data.translations && data.translations.id && data.translations.id.find(x => x.source === 'lidwa'));
  const hasLidwaEnText = !!(data && data.translations && data.translations.en && data.translations.en.find(x => x.source === 'lidwa'));
  // Also check direct text_id on native_lidwa dataset
  const hasLidwaId2 = !!(activeDataset === 'native_lidwa' && data && data.text_id);
  const hasLidwaEn2 = !!(activeDataset === 'native_lidwa' && data && data.text_en);
  // Also check text_id directly available from NDJSON (even without a fawaz→lidwa link mapping)
  const hasNdjsonId = !!(data && data.text_id);

  if ((lidwaId || activeDataset === 'native_lidwa' || hasNdjsonId) && hasLidwaSource) {
      if (hasLidwaIdText || hasLidwaId2 || lidwaId || hasNdjsonId) {
          translationOptions.push({
              id: 'lidwa-id',
              label: `ID - Lidwa`,
              lang: 'Indonesian',
              source: 'lidwa_id',
              hid: lidwaId || hadithId,
              file: `${baseUrl}/sources/lidwa/${bookId}.ndjson`
          });
      }
      if (hasLidwaEnText || hasLidwaEn2) {
          translationOptions.push({
              id: 'lidwa-en',
              label: `EN - Lidwa`,
              lang: 'English',
              source: 'lidwa_en',
              hid: lidwaId || hadithId,
              file: `${baseUrl}/sources/lidwa/${bookId}.ndjson`
          });
      }
  }

  // Inject AhmedBaset translation — only for the 9 core books that AB covers
  const abBookMap = { 
      ahmad: 'the_9_books/ahmed',
      bukhari: 'the_9_books/bukhari',
      muslim: 'the_9_books/muslim',
      abudawud: 'the_9_books/abudawud',
      tirmidhi: 'the_9_books/tirmidhi',
      nasai: 'the_9_books/nasai',
      ibnmajah: 'the_9_books/ibnmajah',
      malik: 'the_9_books/malik',
      darimi: 'the_9_books/darimi',
      nawawi: 'forties/nawawi40',
      qudsi: 'forties/qudsi40',
      dehlawi: 'forties/shahwaliullah40',
      riyad: 'other_books/riyad_assalihin',
      shamail: 'other_books/shamail_muhammadiyah',
      bulugh: 'other_books/bulugh_almaram',
      adab: 'other_books/aladab_almufrad',
      mishkat: 'other_books/mishkat_almasabih'
    };
  const abBook = abBookMap[bookId] || bookId;
  const abCoreBooks = ['bukhari', 'muslim', 'tirmidhi', 'abudawud', 'nasai', 'ibnmajah', 'malik', 'ahmad', 'darimi'];
  const hasAbText = !!(data && data.translations && data.translations.en && data.translations.en.find(x => x.source === 'ab' || x.source === 'ahmedbaset'));
  const hasAbDirect = !!(data && data.text_en && activeDataset === 'native_ahmedbaset');
  if (abCoreBooks.includes(bookId) && (hasAbText || hasAbDirect || abId || activeDataset === 'native_ahmedbaset')) {
      translationOptions.push({
          id: 'ab-en',
          label: `EN - AhmedBaset`,
          lang: 'English',
          source: 'ab',
          hid: abId || fawazId || hadithId,
          file: `${baseUrl}/sources/ahmedbaset/by_book/${abBook}.json`
      });
  }

  // Inject MJNA.or.id translation — only for MJNA books
  const mjnaBooksList = ['ibnukhuzaimah', 'ibnuhibban', 'mustadrak', 'daruquthni'];
  const isMjnaBook = mjnaBooksList.includes(bookId);
  const hasMjnaIdText = !!(data && data.translations && data.translations.id && data.translations.id.find(x => x.source === 'mjna'));
  const hasMjnaArText = !!(data && data.translations && data.translations.ar && data.translations.ar.find(x => x.source === 'mjna'));

  if (isMjnaBook && hasMjnaIdText) {
      translationOptions.push({
          id: 'mjna-id',
          label: 'ID - MJNA.or.id',
          lang: 'Indonesian',
          source: 'mjna_id',
          hid: hadithId,
          file: null  // served directly from data.translations
      });
  }
  if (isMjnaBook && hasMjnaArText) {
      // Arabic from MJNA is already shown as main text, but expose via dropdown too
      // (only show if user might want to compare / copy)
  }

  async function fetchTranslationText(opt) {
      // First try to use the consolidated API translations if available
      if (data && data.translations) {
          // MJNA.or.id source
          if (opt.source === 'mjna_id' && data.translations.id) {
              const t = data.translations.id.find(x => x.source === 'mjna');
              if (t) return t.text;
          }
          if (opt.source === 'lidwa_id' && data.translations.id) {
              const t = data.translations.id.find(x => x.source === 'lidwa');
              if (t) return t.text;
          }
          if (opt.source === 'lidwa_en' && data.translations.en) {
              const t = data.translations.en.find(x => x.source === 'lidwa');
              if (t) return t.text;
          }
          if (opt.source === 'ab' && data.translations.en) {
              const t = data.translations.en.find(x => x.source === 'ab' || x.source === 'ahmedbaset');
              if (t) return t.text;
          }
      }
      
      // Also fallback to properties if injected directly
      if (opt.source === 'lidwa_id' && data.text_id) return data.text_id;
      if (opt.source === 'lidwa_en' && data.text_en_lidwa) return data.text_en_lidwa;
      if (opt.source === 'ab' && data.text_en) return data.text_en;

        if (opt.source === 'fawaz' && data && data.translations) {
            const langCode = opt.file.split('/').pop().split('-')[0];
            const isoMap = {'eng': 'en', 'urd': 'ur', 'fra': 'fr', 'ben': 'bn', 'ind': 'id', 'tam': 'ta', 'rus': 'ru', 'tur': 'tr'};
            const lCode = isoMap[langCode] || langCode;
            if (data.translations[lCode]) {
                const ts = data.translations[lCode].filter(x => x.source === 'fawazahmed' || x.source === 'fawaz');
                if (ts.length > 0) return ts.map(x => x.text).join('<br><br>---<br><br>');
            }
        }
      
      // Fallback: Fetch the file directly
      try {
          let text = '';
          if (opt.source === 'fawaz') {
              const langCode = opt.file.split('/').pop().split('-')[0]; // extract fra, ind, etc from fra-bukhari.json
              const bookCode = opt.file.split('-')[1].split('.')[0];
              const direct = await window.HadeethAPI.getEditionText(langCode, bookCode, opt.hid).catch(()=>null);
              if (direct) {
                  text = direct;
              } else {
                  const edition = await window.HadeethAPI.getEdition(langCode, bookCode).catch(()=>null);
                  if (edition) {
                      const found = edition.hadiths.find(h => (h.hadithnumber ?? h.id) == opt.hid);
                      if (found) text = found.text;
                  }
              }
          } else if (opt.source.startsWith('lidwa')) {
              const bookCode = opt.file.split('/').pop().split('.')[0];
              const lidwaData = await window.HadeethAPI.getHadith(bookCode, opt.hid, 'lidwa');
              if (lidwaData) {
                  if (opt.source === 'lidwa_id') text = lidwaData.text_id;
                  if (opt.source === 'lidwa_en') text = lidwaData.text_en;
              }
          } else {
              const resp = await fetch(opt.file);
              if (!resp.ok) return null;
              const json_data = await resp.json();
              if (opt.source === 'ab') {
                  const found = (Array.isArray(json_data) ? json_data : (json_data.hadiths || [])).find(h => h.idInBook == opt.hid);
                  if (found && found.english) text = (found.english.narrator ? found.english.narrator + ' ' : '') + found.english.text;
              }
          }

          return text;
      } catch(e) {
          console.warn('Failed to fetch', opt, e);
      }
      return null;
  }

  // Populate Dropdowns
  const langSelects = container.querySelectorAll('[data-lang-select]');
  langSelects.forEach((selectElem, idx) => {
      selectElem.style.display = 'block'; // Ensure it's unhidden
      selectElem.innerHTML = '';
      // Each dropdown shows only its own language. Both used to be filled
      // with the whole option list, so the English select carried Indonesian
      // translators and vice versa, and every translator appeared twice.
      const want = idx === 0 ? 'English' : 'Indonesian';
      const own = translationOptions.filter(opt => opt.lang === want);
      const siteIsId0 = window.LangSystem ? window.LangSystem.isIdMode() : true;
      const emptyText = idx === 0
        ? (siteIsId0 ? 'English tidak tersedia untuk hadis ini' : 'No English translation for this hadith')
        : (siteIsId0 ? 'Terjemahan Indonesia tidak tersedia' : 'No Indonesian translation for this hadith');
      if (!own.length) {
        // Never borrow the other language's option into this panel: a panel
        // with no native text says so honestly instead of repeating the
        // neighbour's dropdown (Ahmad #8953 showed ID-Lidwa twice).
        selectElem.innerHTML = '';
        const opt = document.createElement('option');
        opt.value = '';
        opt.innerText = emptyText;
        opt.className = "bg-white dark:bg-[#1e293b] text-gray-900 dark:text-white";
        selectElem.appendChild(opt);
        selectElem.disabled = true;
        const spanTitle = selectElem.parentElement.querySelector('span');
        if (spanTitle) spanTitle.innerText = idx === 0 ? 'English Translation' : 'Bahasa Indonesia';
        const box = container.querySelector(idx === 0 ? '[data-english-text]' : '[data-indonesian-text]');
        if (box) box.innerHTML = `<span class="text-xs text-outline dark:text-gray-500 italic">${emptyText}</span>`;
        return;
      }
      selectElem.style.display = 'block'; // Ensure it's unhidden
      selectElem.disabled = false;
      selectElem.innerHTML = '';
      own.forEach(opt => {
          const option = document.createElement('option');
          option.value = opt.id;
          option.innerText = opt.label;
          option.className = "bg-white dark:bg-[#1e293b] text-gray-900 dark:text-white";
          selectElem.appendChild(option);
      });
      // Set defaults: each dropdown defaults to its own language, never to
      // whatever sorts first (BEN was the alphabetical winner and showed an
      // unrelated hadith to Indonesian visitors). Fall back to the site
      // language (ID) when the panel language has no native option.
      const siteIsId = window.LangSystem ? window.LangSystem.isIdMode() : true;
      if (idx === 0) {
         const defaultEn = own.find(o => o.source === 'fawaz' || o.source === 'ab') || own[0];
         if (defaultEn) selectElem.value = defaultEn.id;
      } else {
         const defaultId = translationOptions.find(o => o.id === 'mjna-id') || translationOptions.find(o => o.id === 'lidwa-id') || own[0] || translationOptions[0];
         if (defaultId) selectElem.value = defaultId.id;
      }
      
      // Update the header span dynamically
      const spanTitle = selectElem.parentElement.querySelector('span');
      if (spanTitle && selectElem.selectedIndex >= 0) {
          const opt = selectElem.options[selectElem.selectedIndex];
          if (opt) {
              const langName = opt.text.split(' - ')[0];
              spanTitle.innerText = langName + " TRANSLATION";
          }
      }
  });

  async function updateTranslationBox(selectElem, targetBox) {
      const val = selectElem.value;
      const opt = translationOptions.find(o => o.id === val);
      if (!opt) return;
      
      targetBox.innerHTML = '<span class="text-xs text-secondary animate-pulse">Loading translation...</span>';
      
      const txt = await fetchTranslationText(opt);
        if (txt) {
            let output = typeof TafseerLinker !== 'undefined' ? TafseerLinker.parse(txt) : txt;
            
            // Flag mismatch risks
            let isMismatchRisk = false;
            // Cross-dataset links are always a risk
            if (activeDataset === 'native_lidwa' && opt.source !== 'lidwa_id' && opt.source !== 'lidwa_en') isMismatchRisk = true;
            if (activeDataset === 'fawazahmed') {
                if (opt.source === 'ab') isMismatchRisk = true;
                if (!data.text_id && (opt.source === 'lidwa_id' || opt.source === 'lidwa_en')) isMismatchRisk = true;
            }
            if (activeDataset === 'native_ahmedbaset' && opt.source !== 'ab') isMismatchRisk = true;
            // Fawazahmed English translations are known to be padded/desynced for Muslim/Bukhari
            if (activeDataset === 'fawazahmed' && data.text_id && opt.source === 'fawaz') isMismatchRisk = true;
            else if (opt.source !== 'lidwa_id' && opt.source !== 'lidwa_en' && opt.source !== 'ab' && opt.source !== 'ara-' + bookId && opt.source !== 'fawaz') isMismatchRisk = true;
            
            if (isMismatchRisk) {
                const warnHtml = `<div data-ignore-copy="true" class="mb-4 text-xs flex flex-col sm:flex-row sm:items-center gap-2 bg-yellow-500/10 text-yellow-700 dark:text-yellow-500 p-2.5 rounded border border-yellow-500/30">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-[16px]">warning</span>
                        <span><b>Alignment Notice:</b> Translation dynamically linked from <b>${opt.label}</b> (ID #${opt.hid}).</span>
                    </div>
                    
                </div>`;
                output = warnHtml + output;
            } else if (opt.source !== 'fawaz' && activeDataset === 'fawazahmed' && !data.text_id) {
                output = `<div data-ignore-copy="true" class="mb-2 text-xs text-blue-500 font-semibold">[Linked via Arabic matching -> ${opt.source.toUpperCase()} #${opt.hid}]</div>` + output;
            }
            
            targetBox.innerHTML = output;
      } else {
          targetBox.innerHTML = `<span class="text-xs text-outline dark:text-gray-400 italic">Translation not available in ${opt.label}.</span>`;
      }
  }

  // Initial load for both boxes
  if (englishElem && langSelects[0]) {
      updateTranslationBox(langSelects[0], englishElem);
  } else if (englishElem) {
      if (data.text_en) englishElem.innerHTML = data.text_en;
  }
  
  if (indonesianElem && langSelects[1]) {
      updateTranslationBox(langSelects[1], indonesianElem);
  } else if (indonesianElem) {
      if (data.text_id) indonesianElem.innerHTML = data.text_id;
      else if (data.translations && data.translations.id) {
          const mjnaT = data.translations.id.find(x => x.source === 'mjna');
          if (mjnaT) indonesianElem.innerHTML = mjnaT.text;
      }
  }

  // Probe each option and remove from dropdown if translation is not available
  (async () => {
    for (const selectElem of Array.from(langSelects)) {
      if (selectElem.disabled) continue; // empty panel: nothing to probe
      const toRemove = [];
      for (const opt of translationOptions) {
        const optElem = selectElem.querySelector(`option[value="${opt.id}"]`);
        if (!optElem) continue;
        // Quick pre-check: if we already know the text is in data, keep it
        const knownAvailable = (opt.source === 'mjna_id' && hasMjnaIdText)
          || (opt.source === 'lidwa_id' && (hasLidwaIdText || hasLidwaId2))
          || (opt.source === 'lidwa_en' && (hasLidwaEnText || hasLidwaEn2))
          || (opt.source === 'ab' && (hasAbText || hasAbDirect))
          || (opt.source === 'fawaz');
        if (knownAvailable) continue;
        // Otherwise probe by fetching
        try {
          const txt = await fetchTranslationText(opt);
          if (!txt) toRemove.push(opt.id);
        } catch(e) {
          toRemove.push(opt.id);
        }
      }
      toRemove.forEach(id => {
        const optElem = selectElem.querySelector(`option[value="${id}"]`);
        if (optElem) optElem.remove();
      });
      // If selected option was removed, reset to first available
      if (!selectElem.value && selectElem.options.length > 0) {
        selectElem.value = selectElem.options[0].value;
        const targetP = translationTargetFor(selectElem);
        if (targetP) updateTranslationBox(selectElem, targetP);
      }
    }
  })();

  /**
   * The element that holds a translation card's text.
   *
   * This used to be `cardBox.querySelector('p')`, but the card renders its text
   * into a `div[data-english-text]` / `div[data-indonesian-text]` and contains
   * no `<p>` at all — so the lookup returned null and every language change
   * silently did nothing (the dropdown moved, the text never changed).
   */
  function translationTargetFor(selectElem) {
    const cardBox = selectElem.closest('.p-5');
    if (!cardBox) return null;
    const textBox = cardBox.querySelector('[data-english-text], [data-indonesian-text]');
    if (textBox) return textBox;
    // Fallback: the last block-level child that is not the header row.
    const header = selectElem.closest('div');
    const children = [...cardBox.children].filter(el => el !== header);
    return children.length ? children[children.length - 1] : null;
  }

  // Listeners
  langSelects.forEach(selectElem => {
    selectElem.addEventListener('change', () => {
      const targetP = translationTargetFor(selectElem);
      
      // Update title dynamically on change
      const spanTitle = selectElem.parentElement.querySelector('span');
      if (spanTitle && selectElem.selectedIndex >= 0) {
          const opt = selectElem.options[selectElem.selectedIndex];
          if (opt) {
              const langName = opt.text.split(' - ')[0];
              spanTitle.innerText = langName + " TRANSLATION";
          }
      }
      
      if (targetP) {
          updateTranslationBox(selectElem, targetP);
      }
      if (window.switchSyarahLang) {
          // Sync syarah lang loosely
          const val = selectElem.value.toLowerCase();
          window.switchSyarahLang(val.includes('id') || val.includes('ind') ? 'id' : 'en');
      }
    });
  });

  // Fix panels layout
  const engPanel = document.querySelector('[data-english-text]')?.closest('.flex.flex-col');
  const idPanel = document.querySelector('[data-indonesian-text]')?.closest('.flex.flex-col');
  if (engPanel) engPanel.style.display = 'flex';
  if (idPanel) idPanel.style.display = 'flex';

  const panelsContainer = document.querySelector('.grid.grid-cols-1.md\\:grid-cols-2') || document.querySelector('.grid.grid-cols-1.gap-6');
  if (panelsContainer) {
    panelsContainer.className = "grid grid-cols-1 md:grid-cols-2 gap-6";
  }

  // Sanad Link
  const sanadLinkBtn = document.querySelector('[data-sanad-link]');
  if (sanadLinkBtn) {
    sanadLinkBtn.href = `sanad.html?book=${bookId}&id=${hadithId}`;
  }
  
  // Sanad Preview Text (Strictly from Lidwa Bracket Data)
  const sanadPreviewEn = document.querySelector('[data-sanad-preview-en]');
  const sanadPreviewId = document.querySelector('[data-sanad-preview-id]');
  const rawiEn = document.querySelector('[data-hadith-rawi-en]');
  const rawiId = document.querySelector('[data-hadith-rawi-id]');
  
  if (sanadPreviewEn || sanadPreviewId) {
      let previewStrEn = `Inspect Chain for ${bookName} #${hadithId} → Prophet ﷺ`;
      let previewStrId = `Periksa Silsilah untuk ${bookName} #${hadithId} → Rasulullah ﷺ`;
      let narratorEn = "Unknown";
      let narratorId = "Tidak diketahui";
      
      // If primary dataset lacks sanad, try to borrow from Lidwa if mapping exists
      if ((!data.rawis || data.rawis.length === 0) && data.lidwa_id) {
          try {
              const l_id = Array.isArray(data.lidwa_id) ? data.lidwa_id[0] : data.lidwa_id;
              const lidwaH = await window.HadeethAPI.getHadith(bookId, l_id, 'lidwa');
              if (lidwaH && lidwaH.rawis && lidwaH.rawis.length > 0) {
                  data.rawis = lidwaH.rawis;
              }
          } catch(e) {}
      }

      if (data.rawis && data.rawis.length > 0) {
          // Lidwa rawis array is ordered from Highest (Sahabi) to Lowest (Mukharrij).
          // We display from Lowest to Highest -> Prophet.
          const reversedRawis = [...data.rawis].reverse();
          
          const namesEn = reversedRawis.map(r => r.name_en || r.name || r.ar || r.id);
          const namesId = reversedRawis.map(r => r.name_id || r.name || r.ar || r.id);
          
          previewStrEn = namesEn.join(' → ') + ' → Prophet ﷺ';
          previewStrId = namesId.join(' → ') + ' → Rasulullah ﷺ';
          
          // The narrator closest to the Prophet (Sahabi) is the first element in Lidwa's rawis array
          narratorEn = data.rawis[0].name_en || data.rawis[0].name || data.rawis[0].ar || "Unknown Transmitter";
          narratorId = data.rawis[0].name_id || data.rawis[0].name || data.rawis[0].ar || "Perawi Tidak Diketahui";
      }
      
      if (sanadPreviewEn) sanadPreviewEn.innerText = previewStrEn;
      if (sanadPreviewId) sanadPreviewId.innerText = previewStrId;
      if (rawiEn) rawiEn.innerText = `Narrator: ${narratorEn}`;
      if (rawiId) rawiId.innerText = `Perawi: ${narratorId}`;
  }
  
  const banners = document.querySelectorAll('#dataset-banner');
  banners.forEach(b => b.style.display = 'none');

  // Load Syarah
  if (typeof loadHadithSyarah === 'function') {
      loadHadithSyarah(bookId, hadithId);
  }

  // Linked editions (links/update_v8): cross-book matn links with an honest
  // confidence label. Loaded after the page body so a slow link read never
  // delays the hadith itself.
  loadMatanLinksCard(bookId, hadithId).catch(err => console.warn('Matan links load failed:', err));

  // Explicit-source takhrij (links/takhrij_v1): the citations the source text
  // itself states. Rendered above the similarity card so a stated citation is
  // never confused with a measured match.
  loadTakhrijCard(bookId, hadithId).catch(err => console.warn('Takhrij load failed:', err));

  if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
}

/**
 * Render the explicit-source takhrij card for one hadith.
 *
 * These entries are citations the source text states outright ("rawahu
 * al-Bukhari wa Muslim", "diriwayatkan oleh al-Bukhari dan Muslim") — not a
 * measured matn score. So the copy never says "match": it says the book is
 * named in the text, and the target is opened under its OWN book and number.
 *
 * The borrowed translation panel is not fed from here: a cross-book narration
 * is a separate hadith, and Itho's 2026-12-31 decision stopped cross-book
 * borrowing. A row with no English shows the source's own honest note.
 */
async function loadTakhrijCard(bookId, hadithNumber) {
  const card = document.getElementById('takhrij-card');
  const select = document.getElementById('takhrij-select');
  const note = document.getElementById('takhrij-note');
  const body = document.getElementById('takhrij-text');
  if (!card || !select || !note || !body || !window.HadeethAPI) return;

  let links = [];
  try {
    links = await window.HadeethAPI.getTakhrijLinks(bookId, hadithNumber);
  } catch (e) {
    links = [];
  }
  if (!Array.isArray(links) || links.length === 0) {
    card.style.display = 'none';
    return;
  }

  const isId = window.LangSystem && window.LangSystem.isIdMode();
  const bookNames = { bukhari: 'Sahih al-Bukhari', muslim: 'Sahih Muslim',
    abudawud: 'Sunan Abu Dawood', tirmidhi: "Jami' al-Tirmidhi",
    nasai: "Sunan an-Nasa'i", ibnmajah: 'Sunan Ibn Majah', malik: 'Muwatta Malik',
    ahmad: 'Musnad Ahmad', darimi: 'Sunan ad-Darimi', nawawi: 'Forty Nawawi',
    riyad: 'Riyad as-Salihin', mishkat: 'Mishkat al-Masabih', masabih: 'Masabih as-Sunnah',
    tabarani: 'al-Tabarani', ibnuhibban: 'Sahih Ibn Hibban',
    ibnukhuzaimah: 'Sahih Ibn Khuzaimah', mustadrak: 'al-Mustadrak',
    daruquthni: 'Sunan ad-Daruquthni', maani: "Ma'ani al-Athar",
    muntaqa: 'Muntaqa al-Akhbar', syafii: "Musnad ash-Shafi'i",
    shah: 'Shah Waliullah', bulugh: 'Bulugh al-Maram', adab: 'al-Adab al-Mufrad',
    shamail: 'Shamail at-Tirmidhi', qudsi: 'Hadith Qudsi', umdat: 'Umdat al-Ahkam' };
  const bookLabel = (b) => bookNames[String(b).replace(/^fawaz_/, '')] || String(b).toUpperCase();

  // Strongest evidence first: the c4 the artifact carries.
  links.sort((a, b) => (b.c4 || 0) - (a.c4 || 0));

  const numLabel = (l) => `#${l.number}`;
  select.innerHTML = links
    .map((l, i) => `<option value="${i}">${escapeHtml(`${bookLabel(l.book)} ${numLabel(l)}${l.citedNumber ? ` (cited ${escapeHtml(l.citedNumber)})` : ''}`)}</option>`)
    .join('');
  card.style.display = 'flex';
  note.innerHTML = isId
    ? 'Kitab ini disebut langsung di teks hadits (rawahu / diriwayatkan oleh). Tautan membuka kitab dan nomornya sendiri; kemiripan matan bukan dasarnya.'
    : 'The book is named in the hadith text itself (rawahu / narrated by). The link opens that book under its own number; matn similarity is not the basis.';

  const show = async (i) => {
    const link = links[i];
    if (!link) return;
    body.innerText = isId ? 'Memuat…' : 'Loading…';
    let text = null;
    let textNote = '';
    try {
      // Resolve under the entry's own book + number in the Lidwa space (the
      // numbering the artifact's target_id was verified against).
      const row = await window.HadeethAPI.getHadith(link.book, link.number, 'lidwa');
      text = row ? (row.text_ar || '') : null;
      if (row && row.text_id) textNote = row.text_id;
    } catch (e) {
      text = null;
    }
    const url = `hadith.html?book=${encodeURIComponent(link.book)}&id=${encodeURIComponent(link.number)}`;
    const openLabel = isId ? 'Buka halaman hadis ini' : 'Open this hadith page';

    // English panel: only when the artifact says a verified English target
    // exists. Otherwise print the source's own note — never a guess.
    let enBlock = '';
    if (link.englishAvailable && link.englishTargetId) {
      enBlock = `<div style="direction:ltr;text-align:left;margin-top:.75rem" class="text-xs text-outline dark:text-gray-400">
        <span class="block mb-1 font-semibold">${isId ? 'Terjemahan Inggris' : 'English translation'}: ${escapeHtml(bookLabel(link.book))} #${escapeHtml(link.englishTargetId)} (Fawaz ed.)</span>
        <a href="hadith.html?book=${encodeURIComponent(link.book)}&id=${encodeURIComponent(link.englishTargetId)}" class="text-secondary dark:text-[#10b981] underline font-semibold">${isId ? 'Buka edisi Inggris' : 'Open the English edition'}</a>
      </div>`;
    } else if (link.englishNote) {
      enBlock = `<div style="direction:ltr;text-align:left;margin-top:.5rem" class="text-[11px] text-amber-600 dark:text-amber-400">${escapeHtml(link.englishNote)}</div>`;
    } else if (!link.englishAvailable) {
      enBlock = `<div style="direction:ltr;text-align:left;margin-top:.5rem" class="text-[11px] text-amber-600 dark:text-amber-400">${isId ? 'Terjemahan Inggris tidak tersedia untuk sumber ini.' : 'No English translation is available for this source.'}</div>`;
    }

    const idBlock = textNote
      ? `<div style="direction:ltr;text-align:left;margin-top:.75rem" class="text-xs text-on-surface-variant dark:text-gray-300 leading-relaxed">${escapeHtml(textNote)}</div>`
      : '';

    body.dir = 'rtl';
    body.style.textAlign = 'right';
    body.innerHTML = (text && text.trim().length
      ? escapeHtml(text)
      : (isId ? 'Teks Arab tidak tersedia untuk tautan ini.' : 'Arabic text unavailable for this link.'))
      + `<div style="direction:ltr;text-align:left;margin-top:.75rem"><a href="${url}" class="text-secondary dark:text-[#10b981] underline font-semibold">${openLabel} (${escapeHtml(bookLabel(link.book))} ${escapeHtml(numLabel(link))})</a></div>`
      + idBlock + enBlock;
  };

  select.onchange = () => show(Number(select.value));
  show(0);
}

/**
 * Render the cross-book linked-editions card for one hadith.
 *
 * Every target is shown with its measured confidence (confirmed / probable /
 * review) and score. The label says "match", never "verified": the score
 * compares Arabic matn text, it is not a scholar's ruling that two hadiths are
 * the same narration. The Arabic text of the target is fetched by its OWN book
 * and number, never by joining on the same number in another book.
 */
async function loadMatanLinksCard(bookId, hadithNumber) {
  const card = document.getElementById('matan-links-card');
  const select = document.getElementById('matan-link-select');
  const note = document.getElementById('matan-links-note');
  const body = document.getElementById('matan-link-text');
  if (!card || !select || !note || !body || !window.HadeethAPI) return;

  const links = await window.HadeethAPI.getMatanLinks(bookId, hadithNumber);
  if (!Array.isArray(links) || links.length === 0) {
    card.style.display = 'none';
    return;
  }

  const isId = window.LangSystem && window.LangSystem.isIdMode();
  const bookLabel = (b) => {
    const names = { bukhari: 'Sahih al-Bukhari', muslim: 'Sahih Muslim', abudawud: 'Sunan Abu Dawood',
      tirmidhi: "Jami' al-Tirmidhi", nasai: "Sunan an-Nasa'i", ibnmajah: 'Sunan Ibn Majah',
      malik: 'Muwatta Malik', ahmad: 'Musnad Ahmad', darimi: 'Sunan ad-Darimi',
      nawawi: 'Forty Nawawi', riyad: 'Riyad as-Salihin', mishkat: 'Mishkat al-Masabih',
      masabih: 'Masabih as-Sunnah', tabarani: 'al-Tabarani', ibnuhibban: 'Sahih Ibn Hibban',
      ibnukhuzaimah: 'Sahih Ibn Khuzaimah', mustadrak: 'al-Mustadrak', daruquthni: 'Sunan ad-Daruquthni',
      maani: "Ma'ani al-Athar", muntaqa: 'Muntaqa al-Akhbar', syafii: "Musnad ash-Shafi'i",
      shah: 'Shah Waliullah', bulugh: 'Bulugh al-Maram', adab: 'al-Adab al-Mufrad',
      shamail: 'Shamail at-Tirmidhi', qudsi: 'Hadith Qudsi', umdat: 'Umdat al-Ahkam' };
    const base = String(b).replace(/^fawaz_/, '');
    const name = names[base] || base.toUpperCase();
    return String(b).startsWith('fawaz_') ? `${name} (Fawaz ed.)` : name;
  };
  // confidence is a measured matn score, not a verdict. Say exactly that.
  // Label follows the measured score, so "100%" can never read "needs review"
  // and a weak edge can never read "high match".
  const confLabel = (c, score) => {
    const s = Number(score) || 0;
    if (s >= 0.8) return isId ? 'matan sangat mirip' : 'very similar matn';
    if (s >= 0.3) return isId ? 'matan mirip' : 'similar matn';
    if (s > 0) return isId ? 'kemiripan rendah' : 'low similarity';
    if (c === 'confirmed') return isId ? 'cocok tinggi' : 'high match';
    if (c === 'probable') return isId ? 'cocok sedang' : 'medium match';
    if (c === 'review') return isId ? 'perlu ditinjau' : 'needs review';
    return isId ? 'belum dinilai' : 'unscored';
  };
  const optionLabel = (l) => {
    const pct = l.score > 0 ? ` ${Math.round(l.score * 100)}%` : '';
    return `${bookLabel(l.book)} #${l.number} · ${confLabel(l.confidence, l.score)}${pct}`;
  };

  // Merge native/Fawaz twins: a cluster often names the same parallel twice,
  // once under Lidwa numbering and once under Fawaz numbering (fawaz_<book>).
  // Keep one entry per (base book, narration) carrying both numbers, and drop
  // fawaz_-prefixed members whose lidwa twin exists (they resolve dead).
  const merged = [];
  const twinIndex = new Map();
  for (const l of links) {
    const raw = String(l.book || '');
    const base = raw.replace(/^fawaz_/, '');
    const isFawaz = raw.startsWith('fawaz_') || l.origin === 'fawaz';
    const key = `${base}|${l.number}`;
    const twinKey = `${base}|${l.score}`;
    let target = twinIndex.get(twinKey);
    if (!target) {
      target = { book: base, rawBook: raw, number: l.number, origin: l.origin, confidence: l.confidence, score: l.score, fawazNumber: '', lidwaNumber: '' };
      twinIndex.set(twinKey, target);
      merged.push(target);
    }
    if (isFawaz) target.fawazNumber = String(l.number);
    else target.lidwaNumber = String(l.number);
    if (l.origin && l.origin !== 'rematch') target.origin = l.origin;
  }
  // Entries that exist only as fawaz_ twins and never resolved are dead ends.
  const links2 = merged.filter(l => l.lidwaNumber || l.fawazNumber);

  // Best link first so the default selection is the strongest evidence.
  links2.sort((a, b) => (b.score || 0) - (a.score || 0));
  const numLabel = (l) => {
    if (l.lidwaNumber && l.fawazNumber && l.lidwaNumber !== l.fawazNumber) {
      return `#${l.lidwaNumber} (Fawaz ed. #${l.fawazNumber})`;
    }
    return `#${l.lidwaNumber || l.fawazNumber}`;
  };
  select.innerHTML = links2
    .map((l, i) => `<option value="${i}">${escapeHtml(`${bookLabel(l.book)} ${numLabel(l)} · ${confLabel(l.confidence, l.score)}${l.score > 0 ? ` ${Math.round(l.score * 100)}%` : ''}`)}</option>`)
    .join('');
  card.style.display = 'flex';
  note.innerHTML = isId
    ? 'Hadis lain di kitab berbeda yang matn Arab-nya mirip secara terukur. Kemiripan matan bukan berarti hadisnya sama — hanya penunjuk takhrij. Setiap entri tampil dengan kitab dan nomornya sendiri; terjemahannya dibaca di halaman hadis itu.'
    : 'Other narrations in different books whose Arabic matn is measurably similar. A similar matn does not mean the same hadith — it is a takhrij pointer. Each entry keeps its own book and number; read its translation on its own page.';

  const show = async (i) => {
    const link = links2[i];
    if (!link) return;
    body.innerText = isId ? 'Memuat…' : 'Loading…';
    let text = null;
    try {
      // Resolve under the entry's own base book + number. Prefer the Lidwa
      // number (the corpus the page's links were scored against); a fawaz-only
      // entry resolves as fawaz. `rematch` origin lost its dataset tag on
      // export; its source side is the Lidwa corpus.
      if (link.lidwaNumber) {
        const row = await window.HadeethAPI.getHadith(link.book, link.lidwaNumber, 'lidwa');
        text = row ? (row.text_ar || '') : null;
      } else if (link.fawazNumber) {
        const row = await window.HadeethAPI.getHadith(link.book, link.fawazNumber, 'fawaz');
        text = row ? (row.text_ar || '') : null;
      }
    } catch (e) {
      text = null;
    }
    const linkNumber = link.lidwaNumber || link.fawazNumber;
    const linkUrl = `hadith.html?book=${encodeURIComponent(link.book)}&id=${encodeURIComponent(linkNumber)}`;
    const openLabel = isId ? 'Buka halaman hadis ini' : 'Open this hadith page';
    body.dir = 'rtl';
    body.style.textAlign = 'right';
    body.innerHTML = (text && text.trim().length
      ? escapeHtml(text)
      : (isId ? 'Teks Arab tidak tersedia untuk tautan ini.' : 'Arabic text unavailable for this link.'))
      + `<div style="direction:ltr;text-align:left;margin-top:.75rem"><a href="${linkUrl}" class="text-secondary dark:text-[#10b981] underline font-semibold">${openLabel} (${escapeHtml(bookLabel(link.book))} ${escapeHtml(numLabel(link))})</a></div>`;
  };

  select.onchange = () => show(Number(select.value) || 0);
  await show(0);
}



/**
 * Load Hadith List Page Dynamic with Full Filtering, Pagination & Language Switcher
 */
async function loadHadithList() {
  const container = document.getElementById('hadith-cards-container');
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const bookId = params.get('book') || 'bukhari';
  const chapterId = params.get('chapter') || '1';
  // Dataset from URL takes precedence on first arrival (set by chapter links),
  // then localStorage. Sync localStorage so the banner reflects the URL param.
  const datasetParam = params.get('dataset');
  if (datasetParam) localStorage.setItem('dataset_version', datasetParam);
  let activeDataset = resolveDataset(bookId, datasetParam || localStorage.getItem('dataset_version'));

  const bookNames = {
    bukhari: 'Sahih al-Bukhari',
    nawawi: 'Forty Nawawi',
    muslim: 'Sahih Muslim',
    abudawud: 'Sunan Abu Dawood',
    tirmidhi: "Jami' al-Tirmidhi",
    nasai: "Sunan an-Nasa'i",
    ibnmajah: 'Sunan Ibn Majah',
    malik: 'Muwatta Malik',
    ahmad: 'Musnad Ahmad',
    darimi: 'Sunan ad-Darimi'
  };
  const bookName = bookNames[bookId.toLowerCase()] || bookId.toUpperCase();

  // Elements
  const bcBook = document.querySelector('[data-list-breadcrumb-book]');
  const bcCurrent = document.querySelector('[data-list-breadcrumb-current]');
  const bookBadge = document.querySelector('[data-list-book-badge]');
  const chMeta = document.querySelector('[data-list-chapter-meta]');
  const countMeta = document.querySelector('[data-list-count-meta]');
  const chTitleEn = document.querySelector('[data-list-chapter-title-en]');
  const chTitleId = document.querySelector('[data-list-chapter-title-id]');
  const chTitleAr = document.querySelector('[data-list-chapter-title-ar]');

  const searchInput = document.getElementById('chapter-search-input');
  const scopeSelect = document.getElementById('search-scope-select');
  const langSelect = document.getElementById('default-lang-select');
  
  // Sync the dropdown with the global language setting ONCE on page load
  if (langSelect && !langSelect.hasAttribute('data-synced-initially')) {
    langSelect.value = LangSystem.get() === 'id' ? 'id' : 'en';
    langSelect.setAttribute('data-synced-initially', 'true');
  }

  const pageSizeSelect = document.getElementById('page-size-select');
  const prevBtn = document.getElementById('prev-page-btn');
  const nextBtn = document.getElementById('next-page-btn');
  const pageIndicator = document.getElementById('page-indicator');

  // Indonesian Chapter Titles Master Mapping Dictionary
  const indonesianChapterTitles = {
    'bukhari_1': 'Permulaan Wahyu',
    'bukhari_2': 'Iman',
    'bukhari_3': 'Ilmu',
    'bukhari_4': 'Wudhu',
    'bukhari_5': 'Mandi',
    'bukhari_6': 'Haid',
    'bukhari_7': 'Tayammum',
    'bukhari_8': 'Shalat',
    'bukhari_9': 'Waktu-Waktu Shalat',
    'bukhari_10': 'Adzan',
    'bukhari_11': 'Shalat Jum\'at',
    'bukhari_12': 'Shalat Khauf',
    'bukhari_13': 'Dua Hari Raya (Idul Fitri & Idul Adha)',
    'bukhari_14': 'Shalat Witir',
    'bukhari_15': 'Istisqa\' (Memohon Hujan)',
    'bukhari_16': 'Gerhana (Kusuf)',
    'bukhari_17': 'Sujud Al-Qur\'an',
    'bukhari_18': 'Qashar Shalat',
    'bukhari_19': 'Tahajjud (Shalat Malam)',
    'bukhari_20': 'Keutamaan Shalat di Makkah & Madinah',
    'bukhari_21': 'Tindakan Saat Shalat',
    'bukhari_22': 'Sujud Sahwi',
    'bukhari_23': 'Jenazah',
    'bukhari_24': 'Zakat',
    'bukhari_25': 'Haji',
    'bukhari_26': 'Umrah',
    'bukhari_27': 'Orang Terhalang Haji',
    'bukhari_28': 'Denda Berburu Saat Ihram',
    'bukhari_29': 'Keutamaan Kota Madinah',
    'bukhari_30': 'Puasa (Shaum)',
    'bukhari_31': 'Shalat Tarawih',
    'bukhari_32': 'Lailatul Qadr',
    'bukhari_33': 'I\'tikaf',
    'bukhari_34': 'Jual Beli (Buyu\')',
    'bukhari_35': 'Jual Beli Salam',
    'bukhari_36': 'Sewa Menyewa (Ijarah)',
    'bukhari_37': 'Hutang Piutang (Hawalah)',
    'bukhari_38': 'Wakalah (Perwakilan)',
    'bukhari_39': 'Bercocok Tanam',
    'bukhari_40': 'Penyiraman & Pengairan',
    'bukhari_41': 'Pinjam Meminjam',
    'bukhari_42': 'Persengketaan',
    'bukhari_43': 'Barang Temuan',
    'bukhari_44': 'Kedzaliman & Perampasan',
    'bukhari_45': 'Syirkah (Kemitraan)',
    'bukhari_46': 'Gadai (Rahn)',
    'bukhari_47': 'Pembebasan Budak',
    'bukhari_48': 'Hibah & Keutamaannya',
    'bukhari_49': 'Persaksian (Syahadat)',
    'bukhari_50': 'Perdamaian (Sulh)',
    'bukhari_51': 'Syarat-Syarat',
    'bukhari_52': 'Wasiat (Washaya)',
    'bukhari_53': 'Jihad & Ekspedisi',
    'bukhari_54': 'Permulaan Penciptaan',
    'bukhari_55': 'Kisah Para Nabi',
    'bukhari_56': 'Keutamaan Para Sahabat (Manaqib)',
    'bukhari_57': 'Peperangan (Maghazi)',
    'bukhari_58': 'Tafsir Al-Qur\'an',
    'bukhari_59': 'Keutamaan Al-Qur\'an',
    'bukhari_60': 'Pernikahan (Nikah)',
    'bukhari_61': 'Perceraian (Thalaq)',
    'bukhari_62': 'Nafkah',
    'bukhari_63': 'Makanan (Ath\'imah)',
    'bukhari_64': 'Aqiqah',
    'bukhari_65': 'Sembelihan & Berburu',
    'bukhari_66': 'Kurban (Udhiyah)',
    'bukhari_67': 'Minuman (Asyribah)',
    'bukhari_68': 'Orang Sakit',
    'bukhari_69': 'Pengobatan (Tibb)',
    'bukhari_70': 'Pakaian (Libas)',
    'bukhari_71': 'Adab (Etika Sopan Santun)',
    'bukhari_72': 'Meminta Izin (Isti\'zan)',
    'bukhari_73': 'Doa & Dzikir',
    'bukhari_74': 'Kelembutan Hati (Riqaq)',
    'bukhari_75': 'Takdir (Qadar)',
    'bukhari_76': 'Sumpah & Nadzar',
    'bukhari_77': 'Tebusan Sumpah',
    'bukhari_78': 'Hukum Waris (Faradh)',
    'bukhari_79': 'Hukuman Pidana Islam (Hudud)',
    'bukhari_80': 'Denda Jiwa (Diyat)',
    'bukhari_81': 'Meminta Taubat Orang Murtad',
    'bukhari_82': 'Pemaksaan (Ikrah)',
    'bukhari_83': 'Trik Hukum (Hiyal)',
    'bukhari_84': 'Tafsir Mimpi',
    'bukhari_85': 'Fitnah Akhir Zaman',
    'bukhari_86': 'Hukum & Keputusan (Ahkam)',
    'bukhari_87': 'Harapan (Tamanni)',
    'bukhari_88': 'Khabar Ahad',
    'bukhari_89': 'Berpegang Teguh pada Al-Qur\'an & Sunnah',
    'bukhari_90': 'Tauhid & Keagungan Allah'
  };

  // Fetch Chapter Metadata if available
  let chapterTitleNameEn = chapterId === '0' ? 'Introduction' : `Chapter ${chapterId}`;
  let chapterTitleNameId = chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`;
  let chapterTitleNameAr = `باب رقم ${chapterId}`;
  let startHadithNum = null;
  let endHadithNum = null;
  let chapterHadithCount = null;

  try {
    const chapters = await window.HadeethAPI.getChapters(bookId, activeDataset);
    if (chapters && chapters.length > 0) {
      const targetNum = parseInt(chapterId);
      const chInfo = chapters.find(c => c.chapter_number === targetNum)
        || chapters[targetNum - 1]
        || chapters[0];
      if (chInfo) {
        chapterTitleNameEn = chInfo.title_en || chInfo.name_en || chInfo.title || `Chapter ${chapterId}`;
        const bookChKey = `${bookId.toLowerCase()}_${chapterId}`;
        const rawId = indonesianChapterTitles[bookChKey] || chInfo.title_id || chInfo.name_id;
        if (rawId) {
          chapterTitleNameId = rawId;
        } else if (chapterTitleNameEn.includes('(')) {
          chapterTitleNameId = chapterTitleNameEn.replace(/.*?\((.*?)\)/, '$1');
        } else {
          chapterTitleNameId = chapterTitleNameEn;
        }
        chapterTitleNameAr = chInfo.title_ar || chInfo.name_ar || chInfo.arabic || `باب رقم ${chapterId}`;
        startHadithNum = chInfo.hadith_start != null ? chInfo.hadith_start : (chInfo.first_hadith != null ? parseInt(chInfo.first_hadith) : null);
        endHadithNum = chInfo.hadith_end != null ? chInfo.hadith_end : (chInfo.last_hadith != null ? parseInt(chInfo.last_hadith) : null);
        chapterHadithCount = chInfo.hadith_count || (endHadithNum && startHadithNum ? (endHadithNum - startHadithNum + 1) : null);
      }
    }
  } catch (err) {
    console.warn('Chapter meta load error:', err);
  }

  // Override title_id if in dictionary
  const bookChKey = `${bookId.toLowerCase()}_${chapterId}`;
  if (indonesianChapterTitles[bookChKey]) {
    chapterTitleNameId = indonesianChapterTitles[bookChKey];
  }

  const isIdLang = (window.LangSystem && window.LangSystem.isIdMode());
  const activeChTitle = isIdLang ? chapterTitleNameId : chapterTitleNameEn;
  const activeChMeta = isIdLang ? (chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`) : (chapterId === '0' ? 'Introduction' : `Chapter ${chapterId}`);

  const bcCurrentEn = document.querySelector('[data-list-breadcrumb-current-en]');
  const bcCurrentId = document.querySelector('[data-list-breadcrumb-current-id]');
  const chMetaEn = document.querySelector('[data-list-chapter-meta-en]');
  const chMetaId = document.querySelector('[data-list-chapter-meta-id]');
  const countMetaEn = document.querySelector('[data-list-count-meta-en]');
  const countMetaId = document.querySelector('[data-list-count-meta-id]');

  if (bcBook) {
    bcBook.innerText = bookName;
    bcBook.href = `kitab.html?book=${bookId}`;
  }
  if (bcCurrentEn) bcCurrentEn.innerText = chapterTitleNameEn;
  if (bcCurrentId) bcCurrentId.innerText = chapterTitleNameId;
  if (bcCurrent && !bcCurrentEn) bcCurrent.innerText = activeChTitle;

  if (bookBadge) bookBadge.innerText = bookName;
  if (chMetaEn) chMetaEn.innerText = chapterId === '0' ? 'Introduction' : `Chapter ${chapterId}`;
  if (chMetaId) chMetaId.innerText = chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`;
  if (chMeta && !chMetaEn) chMeta.innerText = activeChMeta;

  if (chTitleEn) chTitleEn.innerText = chapterTitleNameEn;
  if (chTitleId) chTitleId.innerText = chapterTitleNameId;
  if (chTitleAr) chTitleAr.innerText = chapterTitleNameAr;
  LangSystem.apply(LangSystem.get());

  if (!window._hadithListLangListenerAttached) {
    window._hadithListLangListenerAttached = true;
    window.addEventListener('hadeeth_lang_change', () => {
      const langSel = document.getElementById('default-lang-select');
      if (langSel) {
        langSel.value = LangSystem.get() === 'id' ? 'id' : 'en';
      }
      loadHadithList();
    });
  }

  // Render dataset banner on hadith-list page
  renderDatasetBanner(bookId, 'dataset-banner-list', datasetParam);

  // Local state
  let allHadiths = [];
  let filteredHadiths = [];
  let currentPage = 1;
  let pageSize = parseInt(pageSizeSelect ? pageSizeSelect.value : '10') || 10;
  let currentLang = langSelect ? langSelect.value : 'id';
  let searchScope = scopeSelect ? scopeSelect.value : 'chapter';

  // ================================================================
  // BRANCH B — AhmedBaset native hadith loading
  // ================================================================
  if (activeDataset === 'native_ahmedbaset') {
    const abBookMap = { 
      ahmad: 'the_9_books/ahmed',
      bukhari: 'the_9_books/bukhari',
      muslim: 'the_9_books/muslim',
      abudawud: 'the_9_books/abudawud',
      tirmidhi: 'the_9_books/tirmidhi',
      nasai: 'the_9_books/nasai',
      ibnmajah: 'the_9_books/ibnmajah',
      malik: 'the_9_books/malik',
      darimi: 'the_9_books/darimi',
      nawawi: 'forties/nawawi40',
      qudsi: 'forties/qudsi40',
      dehlawi: 'forties/shahwaliullah40',
      riyad: 'other_books/riyad_assalihin',
      shamail: 'other_books/shamail_muhammadiyah',
      bulugh: 'other_books/bulugh_almaram',
      adab: 'other_books/aladab_almufrad',
      mishkat: 'other_books/mishkat_almasabih'
    };
    const abBook = abBookMap[bookId] || bookId;
    try {
      // A book whose whole text sits in one chapter (Forty Nawawi, Qudsi,
      // Bulugh chapter 0) has no by_chapter file — the CDN answers 404 and the
      // list rendered "0 of 0". Fall back to the whole-book object and filter
      // by chapterId, which is what the by_chapter files are cut from.
      let abChapter = null;
      const chapResp = await fetch(`${window.HadeethAPI.dataUrl}/sources/ahmedbaset/by_chapter/${abBook}/${chapterId}.json`);
      if (chapResp.ok) {
        abChapter = await chapResp.json();
      } else {
        const bookResp = await fetch(`${window.HadeethAPI.dataUrl}/sources/ahmedbaset/by_book/${abBook}.json`);
        if (bookResp.ok) {
          const whole = await bookResp.json();
          const all = whole.hadiths || [];
          const chId = parseInt(chapterId);
          const rows = chId === 0 ? all : all.filter(h => parseInt(h.chapterId) === chId);
          const ch = (whole.chapters || []).find(c => parseInt(c.id) === chId) || (whole.chapters || [])[0] || {};
          abChapter = { chapter: ch, hadiths: rows, metadata: whole.metadata };
        }
      }
      if (abChapter) {
        const chapTitleEn = abChapter.chapter?.english || `Chapter ${chapterId}`;
        const chapTitleAr = abChapter.chapter?.arabic || '';
        if (chTitleEn) chTitleEn.innerText = chapTitleEn;
        if (chTitleId) chTitleId.innerText = chapTitleEn; // no ID in AhmedBaset
        if (chTitleAr) chTitleAr.innerText = chapTitleAr;
        const bcCurEn = document.querySelector('[data-list-breadcrumb-current-en]');
        const bcCurId = document.querySelector('[data-list-breadcrumb-current-id]');
        if (bcCurEn) bcCurEn.innerText = chapTitleEn;
        if (bcCurId) bcCurId.innerText = chapTitleEn;
        const chMetaEn = document.querySelector('[data-list-chapter-meta-en]');
        const chMetaId = document.querySelector('[data-list-chapter-meta-id]');
        if (chMetaEn) chMetaEn.innerText = `AhmedBaset Kitab ${chapterId}`;
        if (chMetaId) chMetaId.innerText = `AhmedBaset Kitab ${chapterId}`;

        // Fetch Link Matrix to map AhmedBaset ID -> Lidwa HNum
        let abToLidwaMap = {};
        let lidwaIdMap = {};
        try {
          const baseUrl = window.HadeethAPI.dataUrl;
          
          const [linkGraphData, lidwaData] = await Promise.all([
            window.HadeethAPI.getLinks(bookId).catch(() => null),
            window.HadeethAPI.fetchNdjsonFull('sources/lidwa', bookId).catch(() => null)
          ]);

          if (linkGraphData) {
            const linkData = linkGraphData;
            const fawazToLidwa = linkData.fawaz_to_lidwa || {};
            const abToFawaz = linkData.ab_to_fawaz || {};
            for (const [abId, fawazId] of Object.entries(abToFawaz)) {
              if (fawazToLidwa[fawazId] !== undefined) {
                  abToLidwaMap[abId] = String(fawazToLidwa[fawazId]);
              }
            }
          }

          if (lidwaData) {
            (Array.isArray(lidwaData) ? lidwaData : (lidwaData.hadiths || [])).forEach(h => {
              const num = h.hadith_number ?? h.hadithnumber ?? h.id;
              if (num !== undefined && h.text_id) lidwaIdMap[String(num)] = h.text_id;
            });
          }
        } catch (e) {
          console.warn('Linking engine error for AhmedBaset:', e);
        }

        allHadiths = (abChapter.hadiths || []).map(h => {
          const abIdGlobal = String(h.idInBook || h.id);
          const lidwaNum = abToLidwaMap[abIdGlobal];
          const matchedIdText = lidwaNum ? (lidwaIdMap[lidwaNum] || '') : '';
          
          return {
            hadith_number: lidwaNum ? String(lidwaNum) : (h.idInBook || h.id),
            hadith_id_global: h.id,
            text_ar: h.arabic || '',
            text_en: h.english ? (h.english.narrator ? `${h.english.narrator} ${h.english.text}` : h.english.text || '') : '',
            text_id: matchedIdText,
            grade: 'Sahih',
            book_id: bookId,
            _source: 'ahmedbaset',
            _noId: !matchedIdText
          };
        });

        const countEl = document.querySelector('[data-list-count-meta-en]');
        const countIdEl = document.querySelector('[data-list-count-meta-id]');
        const countFallback = document.querySelector('[data-list-count-meta]');
        const total = allHadiths.length;
        if (countEl) countEl.innerText = `${total} Hadiths in ${bookName} (AhmedBaset Kitab ${chapterId})`;
        if (countIdEl) countIdEl.innerText = `${total} Hadits dalam ${bookName} (AhmedBaset Kitab ${chapterId})`;
        if (countFallback && !countEl) countFallback.innerText = `${total} Hadiths — AhmedBaset Kitab ${chapterId}`;
      }
    } catch(e) {
      console.warn('AhmedBaset chapter hadith load error:', e);
    }

  // ================================================================
  // BRANCH C — Native source hadith loading (Lidwa / MJNA.or.id)
  // ================================================================
    } else if (activeDataset === 'native_lidwa' || activeDataset === 'native_mjna' || activeDataset === 'native_irsyad') {
    try {
      const chapters = await window.HadeethAPI.getChapters(bookId, activeDataset);
      const targetNum = parseInt(chapterId);
      const chInfo = chapters.find(c => String(c.chapter_number) === String(targetNum)) || chapters[targetNum - 1];
      if (chInfo) {
        const chEn = chInfo.title_en || chInfo.name_en || `Chapter ${chapterId}`;
        const chId = chInfo.title_id || chInfo.name_id || `Kitab ${chapterId}`;
        if (chTitleEn) chTitleEn.innerText = chEn;
        if (chTitleId) chTitleId.innerText = chId;
        if (chTitleAr) chTitleAr.innerText = chInfo.title_ar || chInfo.name_ar || '';
        const bcE = document.querySelector('[data-list-breadcrumb-current-en]');
        const bcI = document.querySelector('[data-list-breadcrumb-current-id]');
        if (bcE) bcE.innerText = chEn;
        if (bcI) bcI.innerText = chId;
      }

      const rows = await window.HadeethAPI.getChapterHadiths(bookId, chapterId, activeDataset);
      allHadiths = rows.map(r => ({
        hadith_number: r.hadithnumber,
        text_ar: r.data.text_ar,
        text_en: r.data.text_en,
        text_id: r.data.text_id,
        grade: r.data.grade || '',
        book_id: bookId,
        _source: 'lidwa'
      }));

      const chMetaEn2 = document.querySelector('[data-list-chapter-meta-en]');
      const chMetaId2 = document.querySelector('[data-list-chapter-meta-id]');
      if (chMetaEn2) chMetaEn2.innerText = `Lidwa Kitab ${chapterId}`;
      if (chMetaId2) chMetaId2.innerText = `Lidwa Kitab ${chapterId}`;

      const firstH = allHadiths[0];
      const lastH = allHadiths[allHadiths.length - 1];
      const rangeStr = firstH && lastH ? `${firstH.hadith_number} – ${lastH.hadith_number}` : '';
      const countEl2 = document.querySelector('[data-list-count-meta-en]');
      const countIdEl2 = document.querySelector('[data-list-count-meta-id]');
      const countFallback2 = document.querySelector('[data-list-count-meta]');
      if (countEl2) countEl2.innerText = `Lidwa Hadith ${rangeStr} • ${allHadiths.length} Hadiths in ${bookName} Kitab ${chapterId}`;
      if (countIdEl2) countIdEl2.innerText = `Lidwa Hadits ${rangeStr} • ${allHadiths.length} Hadits dalam ${bookName} Kitab ${chapterId}`;
      if (countFallback2 && !countEl2) countFallback2.innerText = `${allHadiths.length} Hadits — Lidwa Kitab ${chapterId}`;
    } catch (e) {
      console.warn('Lidwa hadith load error:', e);
    }

  // ================================================================
  // ================================================================
  // BRANCH A — Primary (fawazahmed0 CDN)
  // AR + EN: fawazahmed0 CDN editions
  // ID: Lidwa/Irsyad source data (fawazahmed0 has no ind edition —
  //     ind-*.json files are stripped skeletons kept only as API stubs)
  // ================================================================
  } else {
    const engEd = await window.HadeethAPI.getEdition('eng', bookId);
    const araEd = await window.HadeethAPI.getEdition('ara', bookId);
    let lidwaIdMap = {};
    let abEngMap = {};
    let linkGraph = {};
    try {
      const baseUrl = window.HadeethAPI.dataUrl;
      
      const abBookMap = { 
      ahmad: 'the_9_books/ahmed',
      bukhari: 'the_9_books/bukhari',
      muslim: 'the_9_books/muslim',
      abudawud: 'the_9_books/abudawud',
      tirmidhi: 'the_9_books/tirmidhi',
      nasai: 'the_9_books/nasai',
      ibnmajah: 'the_9_books/ibnmajah',
      malik: 'the_9_books/malik',
      darimi: 'the_9_books/darimi',
      nawawi: 'forties/nawawi40',
      qudsi: 'forties/qudsi40',
      dehlawi: 'forties/shahwaliullah40',
      riyad: 'other_books/riyad_assalihin',
      shamail: 'other_books/shamail_muhammadiyah',
      bulugh: 'other_books/bulugh_almaram',
      adab: 'other_books/aladab_almufrad',
      mishkat: 'other_books/mishkat_almasabih'
    };
      const abBook = abBookMap[bookId] || bookId;

      // Only books with an AhmedBaset mapping have a by_book file; asking for
      // an unmapped book (muntaqa, etc.) is a guaranteed 404.
      const [lidwaData, linkGraphData, abData] = await Promise.all([
          window.HadeethAPI.fetchNdjsonFull('sources/lidwa', bookId).catch(() => null),
          window.HadeethAPI.getLinks(bookId).catch(() => null),
          abBookMap[bookId]
            ? fetch(`${window.HadeethAPI.dataUrl}/sources/ahmedbaset/by_book/${abBook}.json`).catch(() => null)
            : Promise.resolve(null)
      ]);

      if (linkGraphData) linkGraph = linkGraphData;

      if (lidwaData) {
        // Build map: hadith_number  text_id
        (Array.isArray(lidwaData) ? lidwaData : (lidwaData.hadiths || [])).forEach(h => {
          const num = h.hadith_number ?? h.hadithnumber ?? h.id;
          if (num !== undefined && h.text_id) lidwaIdMap[String(num)] = h.text_id;
        });
      }

      if (abData) {
        (abData.hadiths || []).forEach(h => {
          if (h.english && h.english.text) {
             const txt = h.english.narrator ? `${h.english.narrator} ${h.english.text}` : h.english.text;
             abEngMap[String(h.idInBook)] = txt;
          }
        });
      }
    } catch (e) {
      console.warn('Fallback sources or links not available for', bookId, e);
    }

    const mainEd = (engEd && engEd.hadiths) ? engEd : araEd;
    if (mainEd && mainEd.hadiths) {
      const araMap = {};
      const engMap = {};
      if (araEd && araEd.hadiths) araEd.hadiths.forEach(h => araMap[h.hadithnumber ?? h.id] = h.text);
      if (engEd && engEd.hadiths) engEd.hadiths.forEach(h => engMap[h.hadithnumber ?? h.id] = h.text);

      let sourceHadiths = mainEd.hadiths;
      if (startHadithNum != null && endHadithNum != null) {
        sourceHadiths = sourceHadiths.filter(h => {
          const num = parseInt(h.hadithnumber ?? h.id);
          return num >= startHadithNum && num <= endHadithNum;
        });
      }

      allHadiths = sourceHadiths.map(h => {
        const num = String(h.hadithnumber ?? h.id);
        
        let targetLidwaId = null;
        if (linkGraph && linkGraph.fawaz_to_lidwa && linkGraph.fawaz_to_lidwa[num]) {
            targetLidwaId = linkGraph.fawaz_to_lidwa[num];
        }

        let targetAbId = null;
        if (linkGraph && ((linkGraph.fawaz_to_ab && linkGraph.fawaz_to_ab[num]) || (linkGraph[num] && linkGraph[num].ahmedbaset_id))) {
            targetAbId = linkGraph.fawaz_to_ab ? linkGraph.fawaz_to_ab[num] : (linkGraph[num] ? linkGraph[num].ahmedbaset_id : null);
        }

        let idText = lidwaIdMap[targetLidwaId] || '';
        let idLinkText = '';
        if (idText && targetLidwaId !== num) {
            idLinkText = `[Linked from Lidwa #${targetLidwaId}]`;
        }

        let finalEnText = engMap[num] !== undefined ? engMap[num] : '';
        let enLinkText = '';
        if (!finalEnText && abEngMap[targetAbId]) {
            finalEnText = abEngMap[targetAbId];
            enLinkText = `[Linked from AhmedBaset #${targetAbId}]`;
        }

        return {
          hadith_number: num,
          text_en: finalEnText,
          text_ar: araMap[num] !== undefined ? araMap[num] : '',
          // Indonesian linked dynamically from Lidwa/Irsyad via graph
          text_id: idText,
          id_link_text: idLinkText,
          en_link_text: enLinkText,
          grade: 'Sahih',
          book_id: bookId,
          _source: 'primary'  // marks this for the blue attribution note in renderList
        };
      });
    }

    if (!allHadiths.length) {
      const rows = await window.HadeethAPI.getChapterHadiths(bookId, chapterId, activeDataset);
      allHadiths = rows.map(r => ({
        hadith_number: r.hadithnumber,
        text_ar: r.data.text_ar,
        text_en: r.data.text_en,
        text_id: r.data.text_id,
        grade: r.data.grade || 'Sahih',
        book_id: bookId,
        _source: 'primary'
      }));
    }
  } // end primary branch

  filteredHadiths = [...allHadiths];
  if (activeDataset === 'fawazahmed') {
    if (startHadithNum != null && endHadithNum != null) {
      const count = chapterHadithCount || (endHadithNum - startHadithNum + 1);
      const enText = `Hadith ${startHadithNum} – ${endHadithNum} • ${count} Hadiths in ${bookName} Chapter ${chapterId}`;
      const idText = `Hadits ${startHadithNum} – ${endHadithNum} • ${count} Hadits dalam ${bookName} ${chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`}`;
      if (countMetaEn) countMetaEn.innerText = enText;
      if (countMetaId) countMetaId.innerText = idText;
      if (countMeta && !countMetaEn) countMeta.innerText = isIdLang ? idText : enText;
    } else {
      const enText = `Total ${allHadiths.length} Hadiths in ${bookName} Chapter ${chapterId}`;
      const idText = `Total ${allHadiths.length} Hadits dalam ${bookName} ${chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`}`;
      if (countMetaEn) countMetaEn.innerText = enText;
      if (countMetaId) countMetaId.innerText = idText;
      if (countMeta && !countMetaEn) countMeta.innerText = isIdLang ? idText : enText;
    }
  }

  // Render Function
  function renderList() {
    if (!filteredHadiths || filteredHadiths.length === 0) {
      container.innerHTML = `
        <div class="p-8 text-center bg-surface dark:bg-[#1e293b] rounded-xl border border-outline-variant/20 dark:border-[#334155]">
          <span class="material-symbols-outlined text-outline dark:text-gray-500 text-4xl">search_off</span>
          <h3 class="mt-2 font-bold text-primary dark:text-white">${isIdLang ? 'Hadits Tidak Ditemukan' : 'No Hadiths found'}</h3>
          <p class="text-xs text-outline dark:text-gray-400 mt-1">${isIdLang ? 'Coba bersihkan kata kunci pencarian atau ubah lingkup pencarian.' : 'Try clearing your search query or changing search scope.'}</p>
        </div>
      `;
      if (pageIndicator) pageIndicator.innerText = `0 of 0`;
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
      return;
    }

    const totalPages = Math.ceil(filteredHadiths.length / pageSize);
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIdx = (currentPage - 1) * pageSize;
    const endIdx = Math.min(startIdx + pageSize, filteredHadiths.length);
    const pageItems = filteredHadiths.slice(startIdx, endIdx);

    let html = '';
    pageItems.forEach((item, idx) => {
      const num = window.HadeethAPI.hadithNumberOf(item, window.HadeethAPI.datasetPrefix(activeDataset));
      let displayNum = item.hadith_number !== undefined ? item.hadith_number : (item.id || num); if (item.lidwa_id && Array.isArray(item.lidwa_id) && item.lidwa_id.length > 0) { displayNum += ' (Lidwa: ' + item.lidwa_id.join(', ') + ')'; } else if (item.lidwa_id) { displayNum += ' (Lidwa: ' + item.lidwa_id + ')'; }
      const enText = item.text_en || '';
      const arText = item.text_ar || '';
      const hasId = !!item.text_id;
      
      const enLinkText = item.en_link_text || '';
      let idLinkText = item.id_link_text || '';
      let idText = item.text_id || enText;
      
      if (typeof idText === 'string' && idText.startsWith('[IDLINKED:')) {
          const m = idText.match(/^\[IDLINKED:([^\]]+)\](.*)$/s);
          if (m) {
              idLinkText = `[Linked from Lidwa #${m[1]}]`;
              idText = m[2];
          }
      }
      if (typeof enText === 'string' && enText.startsWith('[Linked from AhmedBaset')) {
          const m = enText.match(/^\[Linked from AhmedBaset #([^\]]+)\](.*)$/s);
          if (m) {
              // already handled or just scrub it
          }
      }

      const gradeEn = item.grade_en || item.grade || 'Not recorded';
      const gradeId = item.grade_id || 'Tidak tercatat';

      const isnadLink = `sanad.html?book=${bookId}&id=${num}&dataset=${activeDataset}`;
      const detailLink = `hadith.html?book=${bookId}&id=${num}&dataset=${activeDataset}`;

      let displayText = '';
      const isAhmedBaset = item._source === 'ahmedbaset';
      const isLidwa = item._source === 'lidwa';
      const isPrimary = !isAhmedBaset && !isLidwa;

      // Indonesian source transparency notes
      // Both primary (fawazahmed0) and AhmedBaset source Indonesian from Lidwa/Irsyad.
      // fawazahmed0 has NO ind edition — our local ind-*.json files are built from Lidwa data.

      // Primary/fawazahmed: subtle blue attribution (ID exists but comes from Lidwa)
      const mjnaBooksList = ['ibnukhuzaimah', 'ibnuhibban', 'mustadrak', 'daruquthni'];
      const sourceNameStr = mjnaBooksList.includes(bookId) ? 'Teks terjemahan Indonesia ini asli (native) dari dataset MJNA.or.id.' : 'Teks terjemahan Indonesia ini diintegrasikan dari <strong>Lidwa / Irsyad</strong> (dicocokkan berdasarkan tabel relasi/mapping metadata).';
      
      const primaryIdSourceNote = `<div class="mt-2 px-3 py-2 rounded-lg border border-blue-500/20 bg-blue-500/5 text-[11px] text-blue-600 dark:text-blue-400 leading-snug">
        <strong class="font-semibold">Info Sumber:</strong> ${sourceNameStr}
      </div>`;

      // AhmedBaset: amber warning (may not align to AhmedBaset narration variant)
      const abIdSourceNote = hasId
        ? `<div class="mt-2 px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/5 text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
        <strong class="font-semibold">Note — Indonesian translation source:</strong> AhmedBaset does not include Indonesian translations.
        The text below is sourced from <strong>Lidwa / Irsyad</strong>, matched using the relational metadata map.
      </div>`
        : `<div class="mt-2 px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/5 text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
        <strong class="font-semibold">Note:</strong> AhmedBaset has no Indonesian translation, and no Lidwa match was found for this hadith number.
      </div>`;

      // Grade-by explanation helper
      const gradeByHtml = (gradedBy) => gradedBy
        ? `<p class="text-[11px] text-outline dark:text-gray-500 mt-1">Graded Sahih by: <em>${escapeHtml(gradedBy)}</em> <span class="opacity-60">(grading per Lidwa/Irsyad)</span></p>`
        : '';

      const idUnavailableNote = '<em class="text-outline dark:text-gray-500">(Terjemahan tidak tersedia untuk variasi sanad ini)</em>';

      const enUnavailableNote = '<em class="text-outline dark:text-gray-500">(English translation not available in this dataset)</em>';

      if (currentLang === 'id') {
        const content = hasId ? (idLinkText ? `<span class='block mb-2 text-xs text-blue-500 font-semibold'>${escapeHtml(idLinkText)}</span>` : '') + (typeof TafseerLinker !== 'undefined' ? TafseerLinker.parse(escapeHtml(idText)) : escapeHtml(idText)) : idUnavailableNote;
        displayText = `<p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed font-body-md"><strong class="text-xs text-secondary dark:text-[#10b981] block mb-1">Terjemahan Indonesia:</strong>${content}</p>`;
        if (isPrimary) displayText += primaryIdSourceNote;
        if (isAhmedBaset) displayText += abIdSourceNote;
        if (isLidwa) displayText += gradeByHtml(item.grade_by);
      } else if (currentLang === 'en') {
        const enContent = enText ? (enLinkText ? `<span class='block mb-2 text-xs text-amber-500 font-semibold'>${escapeHtml(enLinkText)}</span>` : '') + (typeof TafseerLinker !== 'undefined' ? TafseerLinker.parse(escapeHtml(enText)) : escapeHtml(enText)) : enUnavailableNote;
        displayText = `<p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed font-body-md"><strong class="text-xs text-sunan-emerald dark:text-[#10b981] block mb-1">English Translation:</strong>${enContent}</p>`;
        if (isPrimary) displayText += `<p class="text-[11px] text-blue-500/70 dark:text-blue-400/70 mt-1 italic">Switch to <strong>Dual Language</strong> or <strong>Bahasa Indonesia</strong> to view Indonesian — sourced from Lidwa/Irsyad (fawazahmed0 has no ind edition)</p>`;
        if (isAhmedBaset) displayText += `<p class="text-[11px] text-amber-600/80 dark:text-amber-400/70 mt-1 italic">Source: AhmedBaset · Switch to <strong>Dual Language</strong> or <strong>Bahasa Indonesia</strong> to see the Lidwa-sourced Indonesian translation (matched by number — not from AhmedBaset)</p>`;
        if (isLidwa) displayText += gradeByHtml(item.grade_by);
      } else {
        const idContent = hasId ? (idLinkText ? `<span class='block mb-2 text-xs text-blue-500 font-semibold'>${escapeHtml(idLinkText)}</span>` : '') + (typeof TafseerLinker !== 'undefined' ? TafseerLinker.parse(escapeHtml(idText)) : escapeHtml(idText)) : idUnavailableNote;
        const idHtml = `<p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed font-body-md"><strong class="text-xs text-secondary dark:text-[#10b981] block mb-1">Terjemahan Indonesia:</strong>${idContent}</p>`;
        const enContent = enText ? (enLinkText ? `<span class='block mb-2 text-xs text-amber-500 font-semibold'>${escapeHtml(enLinkText)}</span>` : '') + (typeof TafseerLinker !== 'undefined' ? TafseerLinker.parse(escapeHtml(enText)) : escapeHtml(enText)) : enUnavailableNote;
        const enHtml = `<p class="text-xs text-outline dark:text-gray-400 leading-relaxed font-body-md"><strong class="text-xs text-sunan-emerald dark:text-[#10b981] block mb-1">English Translation:</strong>${enContent}</p>`;
        const gradeNote = isLidwa ? gradeByHtml(item.grade_by) : '';
        const sourceNote = isPrimary ? primaryIdSourceNote : (isAhmedBaset ? abIdSourceNote : '');
        displayText = `
          <div class="flex flex-col gap-3 pt-2 border-t border-outline-variant/10 dark:border-[#334155]">
            ${idHtml}${enHtml}${sourceNote}${gradeNote}
          </div>
        `;
      }

      html += `
        <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/30 dark:border-[#334155] rounded-xl p-6 flex flex-col gap-4 shadow-sm hover:border-secondary/40 dark:hover:border-[#10b981]/40 transition-all">
          <div class="flex justify-between items-center border-b border-outline-variant/20 dark:border-[#334155] pb-3">
            <div class="flex items-center gap-2">
              <span class="bg-primary dark:bg-[#10b981] text-white dark:text-black text-xs font-bold px-2.5 py-0.5 rounded uppercase">${escapeHtml(bookName)} #${num}</span>
              <span class="bg-sunan-emerald/10 text-sunan-emerald dark:text-[#10b981] text-xs font-semibold px-2.5 py-0.5 rounded">
                <span data-lang-en>${escapeHtml(gradeEn)}</span>
                <span data-lang-id style="display:none">${escapeHtml(gradeId)}</span>
              </span>
            </div>
            <button data-copy-hadith data-copy-share-btn data-hadith-title="${escapeHtml(bookName)} #${num}" data-copy-hadith-ar="${escapeHtml(arText)}" data-copy-hadith-text-id="${escapeHtml(idText)}" data-copy-hadith-text-en="${escapeHtml(enText)}" data-share-url="${window.location.origin + window.location.pathname.replace('hadith-list.html', '')}${detailLink}" class="btn-copy-share text-xs font-semibold px-2.5 py-1 rounded border border-outline-variant/40 dark:border-[#334155] text-primary dark:text-white hover:bg-surface-container-low dark:hover:bg-[#334155] transition-all flex items-center gap-1.5 cursor-pointer">
              <span class="material-symbols-outlined text-[14px]">share</span>
              <span data-lang-en>Copy / Share</span><span data-lang-id>Salin / Bagikan</span>
            </button>
          </div>

          <div class="hadith-text-container relative">
            <div class="hadith-text-inner transition-all duration-300 overflow-hidden" style="max-height: 380px;">
              ${arText ? `<p class="font-arabic-body text-2xl text-primary dark:text-white text-right leading-loose" dir="rtl">${escapeHtml(arText)}</p>` : ''}
              ${displayText}
            </div>
            <div class="read-more-overlay absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-surface dark:from-[#1e293b] to-transparent pointer-events-none hidden"></div>
            <button class="read-more-btn hidden text-secondary dark:text-[#10b981] font-semibold text-xs mt-2 hover:underline flex items-center gap-1 cursor-pointer">
              <span data-lang-en>Read more</span><span data-lang-id>Selengkapnya</span> <span class="material-symbols-outlined text-[14px]">expand_more</span>
            </button>
          </div>

          <div class="flex justify-between items-center pt-3 border-t border-outline-variant/10 dark:border-[#334155] text-xs">
            <a href="${isnadLink}" class="text-secondary dark:text-[#10b981] font-semibold hover:underline flex items-center gap-1">
              <span class="material-symbols-outlined text-sm">account_tree</span>
              <span data-lang-en>Inspect Sanad Chain</span><span data-lang-id>Telusuri Sanad</span>
            </a>
            <div class="flex items-center gap-2">
              <a href="${detailLink}" class="text-outline dark:text-gray-400 hover:text-primary dark:hover:text-white transition-colors">
                <span data-lang-en>Full Hadith & Commentary &rarr;</span><span data-lang-id>Hadits Selengkapnya & Pensyarahan &rarr;</span>
              </a>
            </div>
          </div>
        </div>
      `;
    });

    let transparencyFooter = '';
    const validBooksWithNote = ['bukhari', 'muslim', 'syafii', 'ibnukhuzaimah', 'ibnuhibban', 'mustadrak', 'daruquthni'];
    
    if (validBooksWithNote.includes(bookId)) {
      const bookNames = {
        'bukhari': 'Sahih al-Bukhari (7,589 hadiths)',
        'muslim': 'Sahih Muslim (7,563 hadiths)',
        'syafii': 'Musnad Syafi\'i (1,800 hadiths)',
        'ibnukhuzaimah': 'Shahih Ibnu Khuzaimah (1808)',
        'ibnuhibban': 'Shahih Ibnu Hibban (2769)',
        'mustadrak': 'Mustadrak Al-Hakim (673)',
        'daruquthni': 'Sunan Daruquthni (236)'
      };
      const bookNamesId = {
        'bukhari': 'Shahih Bukhari (7.589 hadits)',
        'muslim': 'Shahih Muslim (7.563 hadits)',
        'syafii': 'Musnad Syafi\'i (1.800 hadits)',
        'ibnukhuzaimah': 'Shahih Ibnu Khuzaimah (1808)',
        'ibnuhibban': 'Shahih Ibnu Hibban (2769)',
        'mustadrak': 'Mustadrak Al-Hakim (673)',
        'daruquthni': 'Sunan Daruquthni (236)'
      };
      
      transparencyFooter = `
        <div class="mt-8 p-4 bg-surface-variant/30 dark:bg-[#1e293b]/50 border border-outline-variant/40 dark:border-[#334155] rounded-xl text-xs text-outline dark:text-gray-400 text-center">
          <strong class="text-primary dark:text-white block mb-1"><span class="material-symbols-outlined text-sm inline-block align-middle mr-1">verified_user</span>Data Validity Note / Catatan Validitas Data:</strong>
          <span data-lang-en>The Arabic text and numbering for ${bookNames[bookId]} follow the global standard. The Indonesian translations are sourced from the verified Lidwa (Irsyadulibad) dataset and mapped using universal indexing. Hadiths without a direct Indonesian translation in the Lidwa dataset are marked as unavailable.</span><span data-lang-id class="hidden">Penomoran dan teks Arab untuk ${bookNamesId[bookId]} mengikuti standar global. Terjemahan bahasa Indonesia bersumber dari dataset Lidwa (Irsyadulibad) yang terverifikasi dan dipetakan menggunakan indeks universal. Hadits yang tidak memiliki terjemahan langsung dalam dataset Lidwa ditandai sebagai tidak tersedia.</span>
        </div>
      `;
    } else if (bookId === 'darimi') {
      transparencyFooter = `
        <div class="mt-8 p-4 bg-surface-variant/30 dark:bg-[#1e293b]/50 border border-outline-variant/40 dark:border-[#334155] rounded-xl text-xs text-outline dark:text-gray-400 text-center">
          <strong class="text-primary dark:text-white block mb-1"><span class="material-symbols-outlined text-sm inline-block align-middle mr-1">verified_user</span>Data Validity Note / Catatan Validitas Data:</strong>
          <span data-lang-en>Darimi numbering is based on standard structural groupings. Hadiths without a direct Indonesian translation are marked as unavailable.</span><span data-lang-id class="hidden">Penomoran Sunan Ad-Darimi didasarkan pada pengelompokan struktural standar. Hadits yang tidak memiliki terjemahan bahasa Indonesia secara langsung ditandai sebagai tidak tersedia.</span>
        </div>
      `;
    }
    html += transparencyFooter;

    container.innerHTML = html;
    LangSystem.apply(LangSystem.get());
    if (window.setupReadMore) window.setupReadMore();

    // Update Pagination UI
    const isId = (window.LangSystem && window.LangSystem.isIdMode());
    if (pageIndicator) {
      pageIndicator.innerText = isId
        ? `Menampilkan ${startIdx + 1}–${endIdx} dari ${filteredHadiths.length} Hadits (Hal ${currentPage} dari ${totalPages})`
        : `Showing ${startIdx + 1}–${endIdx} of ${filteredHadiths.length} Ahadith (Page ${currentPage} of ${totalPages})`;
    }
    if (prevBtn) prevBtn.disabled = (currentPage <= 1);
    if (nextBtn) nextBtn.disabled = (currentPage >= totalPages);

    const jumpInput = document.getElementById('jump-page-input');
    if (jumpInput) {
      jumpInput.min = 1;
      jumpInput.max = totalPages;
      jumpInput.value = currentPage;
      jumpInput.placeholder = currentPage;
    }
  }

  // Filter/Search Logic
  async function performFilter() {
    const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
    searchScope = scopeSelect ? scopeSelect.value : 'chapter';

    if (!q) {
      filteredHadiths = [...allHadiths];
    } else if (searchScope === 'global') {
      if (window.HadeethAPI) {
        const results = await window.HadeethAPI.search(q, 50);
        filteredHadiths = results.map(r => ({
          hadith_number: r.hadith_number || r.id,
          text_en: r.primary_translation || r.english_text || '',
          text_ar: r.arabic_text || '',
          text_id: r.indonesian_text || '',
          grade: r.grade || 'Sahih',
          book_id: r.book_slug || 'bukhari'
        }));
      }
    } else {
      // Chapter filter
      filteredHadiths = allHadiths.filter(h => {
        const numStr = String(h.hadith_number || '');
        const ar = (h.text_ar || '').toLowerCase();
        const en = (h.text_en || '').toLowerCase();
        const id = (h.text_id || '').toLowerCase();
        return numStr === q || ar.includes(q) || en.includes(q) || id.includes(q);
      });
    }

    currentPage = 1;
    renderList();
  }

  // Event Listeners
  var chapterSearchBtn = document.getElementById('chapter-search-btn');
  if (chapterSearchBtn) {
      chapterSearchBtn.addEventListener('click', performFilter);
  }
  if (searchInput) {
    searchInput.addEventListener('keyup', (e) => {
      if (e.key === 'Enter') performFilter();
    });
  }
  if (scopeSelect) scopeSelect.addEventListener('change', performFilter);

  if (langSelect) {
    langSelect.addEventListener('change', () => {
      currentLang = langSelect.value;
      renderList();
    });
  }

  if (pageSizeSelect) {
    pageSizeSelect.addEventListener('change', () => {
      pageSize = parseInt(pageSizeSelect.value) || 10;
      currentPage = 1;
      renderList();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage--;
        renderList();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const totalPages = Math.ceil(filteredHadiths.length / pageSize);
      if (currentPage < totalPages) {
        currentPage++;
        renderList();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  const jumpInput = document.getElementById('jump-page-input');
  const jumpBtn = document.getElementById('jump-page-btn');

  function handleJump() {
    if (!jumpInput) return;
    const target = parseInt(jumpInput.value);
    const totalPages = Math.ceil(filteredHadiths.length / pageSize) || 1;
    if (target && target >= 1 && target <= totalPages) {
      currentPage = target;
      renderList();
      window.scrollTo({ top: 300, behavior: 'smooth' });
    } else if (target > totalPages) {
      currentPage = totalPages;
      renderList();
      window.scrollTo({ top: 300, behavior: 'smooth' });
    }
  }

  if (jumpBtn) jumpBtn.addEventListener('click', handleJump);
  if (jumpInput) {
    jumpInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleJump();
    });
  }

  renderList();
}

/**
 * Load Chapters List dynamically for Kitab view across all 9 canonical books
 * Branches based on active dataset: primary | native_ahmedbaset | native_lidwa
 */
async function loadChaptersList() {
  const container = document.getElementById('chapters-list-container');
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const bookId = (params.get('book') || 'bukhari').toLowerCase();

  const bookMasterDict = {
    riyad: {
      name: 'Riyadhus Shalihin',
      ar: 'رياض الصالحين',
      author: 'Imam an-Nawawi',
      authorId: 'rawi_bukhari',
      type: 'Jawami',
      badgeClass: 'bg-teal-600 text-white',
      desc: 'The Gardens of the Righteous, a popular and highly authenticated collection of hadiths by Imam an-Nawawi.',
      desc_id: 'Taman Orang-Orang Shalih, koleksi hadits populer dan sangat otentik karya Imam an-Nawawi.',
      kitabCount: '📚 19 Kitab',
      hadithCount: '📖 1.896 Hadits',
      authenticity: '⭐️ Shahih/Hasan',
      datasetInfo: {
        native_ahmedbaset: { kitab: '📚 19 Kitab', hadith: '📖 1.896 Hadits', numbering: 'Penomoran: AhmedBaset (1-1896)' }
      }
    },
    shamail: {
      name: "Shama'il Muhammadiyah",
      ar: 'الشمائل المحمدية',
      author: 'Imam al-Tirmidhi',
      authorId: 'rawi_al_tirmidhi',
      type: 'Shamail',
      badgeClass: 'bg-blue-600 text-white',
      desc: 'A collection of hadiths detailing the moral and physical characteristics of the Prophet Muhammad.',
      desc_id: 'Koleksi hadits yang merinci ciri-ciri fisik dan moral Nabi Muhammad.',
      kitabCount: '📚 56 Kitab',
      hadithCount: '📖 415 Hadits',
      authenticity: '⭐️ Shamail',
      datasetInfo: {
        native_ahmedbaset: { kitab: '📚 56 Kitab', hadith: '📖 415 Hadits', numbering: 'Penomoran: AhmedBaset (1-415)' }
      }
    },
    bulugh: {
      name: 'Bulugh al-Maram',
      ar: 'بلوغ المرام',
      author: 'Ibn Hajar al-Asqalani',
      authorId: 'rawi_bukhari',
      type: 'Ahkam',
      badgeClass: 'bg-indigo-600 text-white',
      desc: 'A comprehensive collection of hadiths pertaining to Islamic jurisprudence (Ahkam).',
      desc_id: 'Koleksi komprehensif hadits-hadits yang berkaitan dengan fikih Islam (Ahkam).',
      kitabCount: '📚 16 Kitab',
      hadithCount: '📖 1.568 Hadits',
      authenticity: '⭐️ Ahkam',
      datasetInfo: {
        native_ahmedbaset: { kitab: '📚 16 Kitab', hadith: '📖 1.568 Hadits', numbering: 'Penomoran: AhmedBaset (1-1568)' }
      }
    },
    adab: {
      name: 'Al-Adab Al-Mufrad',
      ar: 'الأدب المفرد',
      author: 'Imam al-Bukhari',
      authorId: 'rawi_bukhari',
      type: 'Adab',
      badgeClass: 'bg-rose-600 text-white',
      desc: 'A topical book of hadiths collected by Imam al-Bukhari focusing on Islamic morals and manners.',
      desc_id: 'Buku topikal hadits yang dikumpulkan oleh Imam al-Bukhari dengan fokus pada moral dan adab Islam.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 1.322 Hadits',
      authenticity: '⭐️ Adab',
      datasetInfo: {
        native_ahmedbaset: { kitab: '📚 1 Kitab', hadith: '📖 1.322 Hadits', numbering: 'Penomoran: AhmedBaset (1-1322)' }
      }
    },
    mishkat: {
      name: 'Mishkat al-Masabih',
      ar: 'مشكاة المصابيح',
      author: 'Al-Tabrizi',
      authorId: 'rawi_bukhari',
      type: 'Jawami',
      badgeClass: 'bg-teal-700 text-white',
      desc: 'An expanded version of Al-Baghawi\'s Masabih al-Sunnah by Al-Tabrizi.',
      desc_id: 'Versi perluasan dari Masabih al-Sunnah karya Al-Baghawi oleh Al-Tabrizi.',
      kitabCount: '📚 29 Kitab',
      hadithCount: '📖 6.294 Hadits',
      authenticity: '⭐️ Jawami',
      datasetInfo: {
        native_ahmedbaset: { kitab: '📚 29 Kitab', hadith: '📖 6.294 Hadits', numbering: 'Penomoran: AhmedBaset (1-6294)' }
      }
    },
    qudsi: {
      name: '40 Hadith Qudsi',
      ar: 'الأحاديث القدسية',
      author: 'Multiple',
      authorId: 'rawi_bukhari',
      type: 'Qudsi',
      badgeClass: 'bg-amber-600 text-white',
      desc: 'A collection of 40 Hadith Qudsi (sacred narrations where the Prophet relays the words of Allah).',
      desc_id: 'Koleksi 40 Hadits Qudsi (riwayat suci di mana Nabi menyampaikan firman Allah).',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 40 Hadits',
      authenticity: '⭐️ Qudsi',
      datasetInfo: {
        native_ahmedbaset: { kitab: '📚 1 Kitab', hadith: '📖 40 Hadits', numbering: 'Penomoran: AhmedBaset (1-40)' }
      }
    },
    dehlawi: {
      name: 'Shah Waliullah 40 Hadith',
      ar: 'أربعون حديثا لولي الله الدهلوي',
      author: 'Shah Waliullah Dehlawi',
      authorId: 'rawi_bukhari',
      type: 'Arbaeen',
      badgeClass: 'bg-amber-700 text-white',
      desc: 'A collection of 40 comprehensive hadiths compiled by Shah Waliullah Dehlawi.',
      desc_id: 'Koleksi 40 hadits komprehensif yang disusun oleh Shah Waliullah Dehlawi.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 40 Hadits',
      authenticity: '⭐️ Arbaeen',
      datasetInfo: {
        native_ahmedbaset: { kitab: '📚 1 Kitab', hadith: '📖 40 Hadits', numbering: 'Penomoran: AhmedBaset (1-40)' }
      }
    },
    tabarani: {
      name: 'Al-Mujam al-Kabir',
      ar: 'المعجم الكبير',
      author: 'Imam At-Tabarani',
      authorId: 'rawi_bukhari', // fallback
      type: 'Mujam',
      badgeClass: 'bg-blue-600 text-white',
      desc: 'One of the largest hadith collections compiled by Imam At-Tabarani.',
      desc_id: 'Salah satu koleksi hadits terbesar yang disusun oleh Imam At-Tabarani.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 21.850 Hadits',
      authenticity: '⭐️ Mujam',
      datasetInfo: {
        native_fawaz: { kitab: '📚 1 Kitab', hadith: '📖 21.850 Hadits', numbering: 'Penomoran: Fawaz' }
      }
    },
    syafii: {
      name: "Musnad Syafi'i",
      ar: 'مسند الشافعي',
      author: "Imam al-Shafi'i",
      authorId: 'rawi_bukhari',
      type: 'Musnad',
      badgeClass: 'bg-purple-600 text-white',
      desc: "An essential compilation of hadiths transmitted through the great jurist Imam al-Shafi'i.",
      desc_id: "Kompilasi hadits penting yang diriwayatkan melalui ahli fiqih besar Imam Syafi'i.",
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 1.800 Hadits',
      authenticity: '⭐️ Musnad',
      datasetInfo: {
        native_lidwa: { kitab: '📚 1 Kitab', hadith: '📖 1.800 Hadits (Lidwa)', numbering: 'Penomoran: IrsyadulIbad (1–1800)' }
      }
    },
    riyad_arab: {
      name: "Riyadhus Shalihin (Arab)",
      ar: 'رياض الصالحين (عربي)',
      author: 'Imam an-Nawawi',
      authorId: 'rawi_bukhari',
      type: 'Jawami',
      badgeClass: 'bg-teal-600 text-white',
      desc: 'An Arabic-only collection from Riyad as-Salihin.',
      desc_id: 'Koleksi berbahasa Arab dari Riyadhus Shalihin.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 850 Hadits',
      authenticity: '⭐️ Shahih/Hasan',
      datasetInfo: {
        native_lidwa: { kitab: '📚 1 Kitab', hadith: '📖 850 Hadits (Lidwa)', numbering: 'Penomoran: IrsyadulIbad (1–850)' }
      }
    },
    bukhari: {
      name: 'Sahih al-Bukhari',
      ar: 'صحيح البخاري',
      author: 'Imam al-Bukhari',
      authorId: 'rawi_bukhari',
      type: "Jami'",
      badgeClass: 'bg-blue-700 text-white',
      desc: 'Recognized across Islamic scholarship as the supreme Jami collection of Hadith, compiled with unmatched authentication criteria.',
      desc_id: "Diakui oleh seluruh ulama Islam sebagai koleksi Jami' tertinggi dari Hadits, disusun dengan kriteria otentikasi yang tak tertandingi.",
      kitabCount: '📚 97 Kitab',
      hadithCount: '📖 7.563 Hadits',
      authenticity: ' ⭐️ 100% Sahih',
      datasetInfo: {
        primary:           { kitab: '📚 97 Kitab', hadith: '📖 7.563 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–7563)' },
        native_lidwa:      { kitab: '📚 77 Kitab', hadith: '📖 7.008 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–7008)' }
      }
    },
    muslim: {
      name: 'Sahih Muslim',
      ar: 'صحيح مسلم',
      author: 'Imam Muslim ibn al-Hajjaj',
      authorId: 'rawi_muslim',
      type: "Jami'",
      badgeClass: 'bg-blue-700 text-white',
      desc: 'Masterpiece Jami collection renowned for strict thematic organization and comprehensive parallel chains of narration (turuq).',
      desc_id: "Koleksi Jami' terbaik yang terkenal dengan organisasi tematik yang ketat dan rantai periwayatan paralel (turuq) yang komprehensif.",
      kitabCount: '📚 57 Kitab',
      hadithCount: '📖 7.563 Hadits',
      authenticity: ' ⭐️ 100% Sahih',
      datasetInfo: {
        primary:           { kitab: '📚 57 Kitab', hadith: '📖 7.563 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–7563)' },
        native_lidwa:      { kitab: '📚 —', hadith: '📖 5.362 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa (1–5362) · tidak ada pembagian kitab dari sumber Lidwa' }
      }
    },
    tirmidhi: {
      name: "Jami' al-Tirmidhi",
      ar: 'جامع الترمذي',
      author: "Imam Abu 'Isa al-Tirmidhi",
      authorId: 'rawi_al_tirmidhi',
      type: "Jami'",
      badgeClass: 'bg-blue-700 text-white',
      desc: 'Famous Jami collection featuring explicit grading of narrations (Sahih, Hasan, Gharib) and legal opinions of early jurists.',
      desc_id: "Koleksi Jami' yang terkenal dengan penilaian hadits secara eksplisit (Sahih, Hasan, Gharib) dan pendapat hukum ulama awal.",
      kitabCount: '📚 49 Kitab',
      hadithCount: '📖 3.956 Hadits',
      authenticity: " ⭐️ Jami' Tergrading",
      datasetInfo: {
        primary:           { kitab: '📚 49 Kitab', hadith: '📖 3.956 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–3956)' },
        native_lidwa:      { kitab: '📚 49 Kitab', hadith: '📖 3.956 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–3956)' }
      }
    },
    abudawud: {
      name: 'Sunan Abu Dawood',
      ar: 'سنن أبي داود',
      author: 'Imam Abu Dawood al-Sijistani',
      authorId: 'rawi_abu_dawud',
      type: 'Sunan',
      badgeClass: 'bg-indigo-600 text-white',
      desc: 'Primarily focuses on legal rulings (Ahkam) used as foundational evidence by jurists across Sunni Fiqh schools.',
      desc_id: 'Terutama berfokus pada hukum fiqih (Ahkam) yang digunakan sebagai dalil pokok oleh para ulama Fiqih Sunni.',
      kitabCount: '📚 43 Kitab',
      hadithCount: '📖 5.274 Hadits',
      authenticity: '⭐️ Korpus Sunan',
      datasetInfo: {
        primary:           { kitab: '📚 43 Kitab', hadith: '📖 5.274 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–5274)' },
        native_lidwa:      { kitab: '📚 43 Kitab', hadith: '📖 5.274 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–5274)' }
      }
    },
    nasai: {
      name: "Sunan an-Nasa'i",
      ar: 'سنن النسائي',
      author: "Imam Ahmad an-Nasa'i",
      authorId: 'rawi_al_nasai',
      type: 'Sunan',
      badgeClass: 'bg-indigo-600 text-white',
      desc: 'Possesses the strictest authentication criteria among the Sunan books, second only to the Sahihain.',
      desc_id: 'Memiliki kriteria otentikasi paling ketat di antara kitab Sunan, hanya di bawah dua kitab Shahih.',
      kitabCount: '📚 52 Kitab',
      hadithCount: '📖 5.758 Hadits',
      authenticity: ' Otentisitas Tinggi',
      datasetInfo: {
        primary:           { kitab: '📚 52 Kitab', hadith: '📖 5.758 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–5758)' },
        native_lidwa:      { kitab: '📚 51 Kitab', hadith: '📖 5.662 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–5662)' }
      }
    },
    ibnmajah: {
      name: 'Sunan Ibn Majah',
      ar: 'سنن ابن ماجه',
      author: 'Imam Ibn Majah al-Qazwini',
      authorId: 'rawi_ibn_majah',
      type: 'Sunan',
      badgeClass: 'bg-indigo-600 text-white',
      desc: "Renowned for systematic arrangement and unique narrations (zawa'id) expanding Islamic jurisprudence.",
      desc_id: "Terkenal dengan susunan sistematis dan periwayatan unik (zawa'id) yang memperluas khazanah fiqih Islam.",
      kitabCount: '📚 37 Kitab',
      hadithCount: '📖 4.341 Hadits',
      authenticity: '⭐️ Korpus Sunan',
      datasetInfo: {
        primary:           { kitab: '📚 37 Kitab', hadith: '📖 4.341 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–4341)' },
        native_lidwa:      { kitab: '📚 37 Kitab', hadith: '📖 4.341 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–4341)' }
      }
    },
    malik: {
      name: 'Muwatta Malik',
      ar: 'موطأ مالك',
      author: 'Imam Malik ibn Anas',
      authorId: 'rawi_malik',
      type: 'Mushannaf',
      badgeClass: 'bg-amber-600 text-white',
      desc: 'The earliest surviving legal Mushannaf text of Islam, combining prophetic Hadiths with judicial rulings of Madinah.',
      desc_id: 'Teks Mushannaf fiqih tertua yang masih ada dalam Islam, menggabungkan Hadits Nabi dengan keputusan hukum ulama Madinah.',
      kitabCount: '📚 56 Kitab',
      hadithCount: '📖 1.720 Hadits',
      authenticity: ' Imam Hijaz',
      datasetInfo: {
        primary:           { kitab: '📚 56 Kitab', hadith: '📖 1.858 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–1858)' },
        native_lidwa:      { kitab: '📚 56 Kitab', hadith: '📖 1.594 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–1594) · beberapa hadits dikelompokkan' }
      }
    },
    ahmad: {
      name: 'Musnad Ahmad',
      ar: 'مسند أحمد بن حنبل',
      author: 'Imam Ahmad ibn Hanbal',
      authorId: 'rawi_ahmad',
      type: 'Musnad',
      badgeClass: 'bg-purple-700 text-white',
      desc: 'The massive encyclopedic Musnad arranged companion by companion (Sahabi), containing over 27,000 narrations.',
      desc_id: 'Musnad ensiklopedis yang sangat besar, disusun berdasarkan sahabat per sahabat (Sahabi), berisi lebih dari 27.000 riwayat.',
      kitabCount: '📚 Sistem Musnad',
      hadithCount: '📖 27.647 Hadits',
      authenticity: ' Korpus Ensiklopedis',
      datasetInfo: {
        primary:           { kitab: '📚 7 Bagian Musnad', hadith: '📖 27.647 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–27647)' },
        native_lidwa:      { kitab: '📚 Susunan Musnad', hadith: '📖 26.363 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–26363) · susunan musnad' }
      }
    },
    darimi: {
      name: 'Sunan ad-Darimi',
      ar: 'سنن الدارمي',
      author: 'Imam Abdullah bin Abdul Rahman ad-Darimi',
      authorId: 'rawi_darimi',
      type: 'Sunan',
      badgeClass: 'bg-indigo-600 text-white',
      desc: 'Highly respected Hadith collection with rigorous standards, frequently considered alongside the Kutub al-Sittah.',
      desc_id: 'Koleksi Hadits yang sangat dihormati dengan standar ketat, sering dianggap setara dengan Kutub al-Sittah.',
      kitabCount: '📚 24 Kitab',
      hadithCount: '📖 3.367 Hadits',
      authenticity: '⭐️ Korpus Sunan',
      datasetInfo: {
        primary:           { kitab: '📚 24 Kitab', hadith: '📖 3.367 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–3367)' },
        native_lidwa:      { kitab: '📚 24 Kitab', hadith: '📖 3.367 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–3367)' }
      }
    },
    nawawi: {
      name: 'Forty Nawawi',
      ar: 'الأربعون النووية',
      author: 'Imam Yahya ibn Sharaf al-Nawawi',
      authorId: 'rawi_nawawi',
      type: "Jawami' al-Kalim",
      badgeClass: 'bg-emerald-700 text-white',
      desc: "Essential collection of 42 foundational narrations encapsulating Jawami' al-Kalim (concise comprehensive prophetic guidance).",
      desc_id: "Koleksi esensial 42 riwayat fondasi yang mencakup Jawami' al-Kalim (bimbingan Nabi yang ringkas dan menyeluruh).",
      kitabCount: '📚 1 Jilid',
      hadithCount: '📖 42 Hadits',
      authenticity: " Jawami' al-Kalim",
      datasetInfo: {
        primary:      { kitab: '📚 1 Jilid', hadith: '📖 42 Hadits (Darussalam)', numbering: 'Penomoran: Darussalam (1–42)' },
        native_lidwa: { kitab: '📚 1 Jilid', hadith: '📖 42 Hadits (Lidwa)', numbering: 'Penomoran: Lidwa / Irsyad (1–42)' }
      }
    },
    tabarani_kabir: {
      name: "Al-Mu'jam al-Kabir",
      ar: 'المعجم الكبير للطبراني',
      author: 'Imam Al-Tabarani',
      authorId: 'rawi_tabarani',
      type: "Mu'jam",
      badgeClass: 'bg-blue-700 text-white',
      desc: "Monumental Mu'jam collection arranged according to the names of Companion narrators in alphabetical order.",
      desc_id: "Koleksi Mu'jam monumental yang disusun berdasarkan nama perawi Sahabat secara alfabetis.",
      kitabCount: '📚 25 Jilid',
      hadithCount: '📖 20.000+ Hadits',
      authenticity: ' Kerangka',
      datasetInfo: { fawazahmed: { kitab: '📚 25 Jilid', hadith: '📖 20.000+ Hadits', numbering: 'Dataset dalam pengembangan' } }
    },
    ibn_abi_shaybah: {
      name: 'Musannaf Ibn Abi Shaybah',
      ar: 'مصنف ابن أبي شيبة',
      author: 'Imam Ibn Abi Shaybah',
      authorId: 'rawi_ibn_abi_shaybah',
      type: 'Mushannaf',
      badgeClass: 'bg-amber-600 text-white',
      desc: "Encyclopedic Mushannaf collection preserving Marfu', Mauquf, and Maqtu' traditions ordered by Fiqh topics.",
      desc_id: "Koleksi Mushannaf ensiklopedis yang melestarikan tradisi Marfu', Mauquf, dan Maqtu' berdasarkan topik Fiqih.",
      kitabCount: '📚 37 Kitab',
      hadithCount: '📖 37.000+ Hadits',
      authenticity: ' Kerangka',
      datasetInfo: { fawazahmed: { kitab: '📚 37 Kitab', hadith: '📖 37.000+ Hadits', numbering: 'Dataset dalam pengembangan' } }
    },
    ibnukhuzaimah: {
      name: 'Shahih Ibnu Khuzaimah',
      ar: 'صحيح ابن خزيمة',
      author: 'Imam Ibnu Khuzaimah',
      authorId: 'rawi_bukhari', // fallback
      type: "Shahih",
      badgeClass: 'bg-emerald-600 text-white',
      desc: 'One of the highly regarded authentic hadith collections by Imam Ibnu Khuzaimah.',
      desc_id: 'Salah satu kitab hadits shahih yang sangat dihargai karya Imam Ibnu Khuzaimah.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 1.808 Hadits',
      authenticity: '⭐️ Shahih',
      datasetInfo: { native_mjna: { kitab: '📚 1 Kitab', hadith: '📖 1.808 Hadits (MJNA)', numbering: 'Penomoran: MJNA (1–1808)' } }
    },
    ibnuhibban: {
      name: 'Shahih Ibnu Hibban',
      ar: 'صحيح ابن حبان',
      author: 'Imam Ibnu Hibban',
      authorId: 'rawi_bukhari', // fallback
      type: "Shahih",
      badgeClass: 'bg-emerald-600 text-white',
      desc: "An authentic collection organized by a unique method (Taqasim wa al-Anwa').",
      desc_id: "Koleksi shahih yang disusun dengan metode unik (Taqasim wa al-Anwa').",
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 2.769 Hadits',
      authenticity: '⭐️ Shahih',
      datasetInfo: { native_mjna: { kitab: '📚 1 Kitab', hadith: '📖 2.769 Hadits (MJNA)', numbering: 'Penomoran: MJNA (1–2769)' } }
    },
    mustadrak: {
      name: 'Mustadrak Al-Hakim',
      ar: 'المستدرك على الصحيحين',
      author: 'Imam Al-Hakim al-Nishapuri',
      authorId: 'rawi_bukhari', // fallback
      type: "Mustadrak",
      badgeClass: 'bg-amber-600 text-white',
      desc: 'A supplementary collection aiming to compile authentic hadiths missing from Bukhari and Muslim.',
      desc_id: 'Koleksi pelengkap yang bertujuan mengumpulkan hadits shahih yang tidak ada dalam Bukhari dan Muslim.',
      kitabCount: '📚 45 Kitab',
      hadithCount: '📖 673 Hadits',
      authenticity: '⭐️ Mustadrak',
      datasetInfo: { native_mjna: { kitab: '📚 45 Kitab', hadith: '📖 673 Hadits (MJNA)', numbering: 'Penomoran: MJNA (1–673)' } }
    },
    daruquthni: {
      name: 'Sunan Daruquthni',
      ar: 'سنن الدارقطني',
      author: 'Imam Ad-Daruquthni',
      authorId: 'rawi_bukhari', // fallback
      type: "Sunan",
      badgeClass: 'bg-indigo-600 text-white',
      desc: 'A collection focusing on legal hadiths and detailing hidden defects (ilal) in chains.',
      desc_id: 'Koleksi yang berfokus pada hadits fiqih dan merinci cacat tersembunyi (ilal) dalam sanad.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 236 Hadits',
      authenticity: '⭐️ Sunan',
      datasetInfo: { native_mjna: { kitab: '📚 1 Kitab', hadith: '📖 236 Hadits (MJNA)', numbering: 'Penomoran: MJNA (1–239)' } }
    },
    muntaqa: {
      name: 'Muntaqa al-Akhbar',
      ar: 'منتقى الأخبار',
      author: 'Imam Majd al-Din Ibn Taymiyya',
      authorId: '',
      type: 'Musnad',
      badgeClass: 'bg-teal-700 text-white',
      desc: 'A collection of legal hadiths compiled by Imam Majd al-Din Ibn Taymiyya.',
      desc_id: 'Koleksi hadits hukum yang disusun oleh Imam Majd ad-Din Ibnu Taimiyyah.',
      kitabCount: '📚 1.109 Kitab',
      hadithCount: '📖 3.944 Hadits',
      authenticity: '⭐️ Musnad',
      datasetInfo: { native_turath: { kitab: '📚 1.109 Kitab', hadith: '📖 3.944 Hadits', numbering: 'Penomoran: Turath (1–3944)' } }
    },
    maani: {
      name: "Ma'ani al-Athar",
      ar: 'معاني الآثار',
      author: "Imam Abu Ja'far al-Tahawi",
      authorId: '',
      type: 'Sunan',
      badgeClass: 'bg-indigo-600 text-white',
      desc: 'A comparative collection of legal traditions by Imam al-Tahawi.',
      desc_id: 'Koleksi hadits hukum komparatif karya Imam ath-Thahawi.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 7.013 Hadits',
      authenticity: '⭐️ Sunan',
      datasetInfo: { native_turath: { kitab: '📚 1 Kitab', hadith: '📖 7.013 Hadits', numbering: 'Penomoran: Turath (1–7013)' } }
    },
    masabih: {
      name: 'Masabih al-Sunna',
      ar: 'مصابيح السنة',
      author: 'Imam Abu Muhammad al-Baghawi',
      authorId: '',
      type: 'Sunan',
      badgeClass: 'bg-amber-600 text-white',
      desc: 'The original collection later expanded into Mishkat al-Masabih.',
      desc_id: 'Koleksi asal yang kemudian diperluas menjadi Misykah al-Mashabih.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 4.929 Hadits',
      authenticity: '⭐️ Sunan',
      datasetInfo: { native_turath: { kitab: '📚 1 Kitab', hadith: '📖 4.929 Hadits', numbering: 'Penomoran: Turath (1–4929)' } }
    },
    umdat: {
      name: 'Umdat al-Ahkam',
      ar: 'عمدة الأحكام',
      author: "Imam Ibn Daqiq al-'Id",
      authorId: '',
      type: "Jawami'",
      badgeClass: 'bg-teal-600 text-white',
      desc: 'A concise selection of legal hadiths agreed upon by Bukhari and Muslim.',
      desc_id: 'Pilihan ringkas hadits hukum yang disepakati Bukhari dan Muslim.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 414 Hadits',
      authenticity: '⭐️ Jawami',
      datasetInfo: { native_turath: { kitab: '📚 1 Kitab', hadith: '📖 414 Hadits', numbering: 'Penomoran: Turath (1–414)' } }
    },
    shah: {
      name: "Shah Waliullah's Arba'in",
      ar: 'أربعون الشاه ولي الله',
      author: 'Shah Waliullah Dehlawi',
      authorId: '',
      type: "Arba'un",
      badgeClass: 'bg-emerald-700 text-white',
      desc: 'Forty selected hadiths by Shah Waliullah Dehlawi.',
      desc_id: 'Empat puluh hadits pilihan Shah Waliullah ad-Dahlawi.',
      kitabCount: '📚 1 Kitab',
      hadithCount: '📖 40 Hadits',
      authenticity: '⭐️ Arbaun',
      datasetInfo: { native_turath: { kitab: '📚 1 Kitab', hadith: '📖 40 Hadits', numbering: 'Penomoran: Turath (1–40)' } }
    }
  };
    const meta = bookMasterDict[bookId] || {
    name: bookId.toUpperCase(),
    ar: bookId,
    author: 'Author Sheikh',
    authorId: 'rawi_bukhari',
    type: 'Hadith Book',
    badgeClass: 'bg-primary text-white',
    desc: 'Authentic Hadith collection preserved in canonical digital manuscripts.',
    kitabCount: '📚 Index',
    hadithCount: '📖 Canonical Corpus',
    authenticity: ' Verified'
  };

  // Update DOM Elements
  document.title = `${meta.name} - HADEETH.ID`;
  const bcBook = document.querySelector('[data-breadcrumb-book]');
  const badgeElem = document.querySelector('[data-book-badge]');
  const authorLink = document.querySelector('[data-author-profile-link]');
  const titleElem = document.querySelector('[data-book-title]');
  const descElem = document.querySelector('[data-book-desc]');
  const kitabCountElem = document.querySelector('[data-book-kitab-count]');
  const hadithCountElem = document.querySelector('[data-book-hadith-count]');
  const authElem = document.querySelector('[data-book-authenticity]');
  const arTitleElem = document.querySelector('[data-book-arabic-title]');

  if (bcBook) bcBook.innerText = meta.name;
  if (badgeElem) {
    badgeElem.innerText = meta.type;
    badgeElem.className = `${meta.badgeClass} px-2.5 py-0.5 rounded text-xs font-bold uppercase tracking-wider`;
  }
  if (authorLink) {
    authorLink.href = `profile-detail.html?id=${meta.authorId}`;
    authorLink.innerText = `By ${meta.author} →`;
  }
  if (titleElem) titleElem.innerText = meta.name;

  // Bilingual description
  const descEnElem = document.querySelector('[data-book-desc-en]');
  const descIdElem = document.querySelector('[data-book-desc-id]');
  if (descEnElem) descEnElem.innerText = meta.desc;
  if (descIdElem) descIdElem.innerText = meta.desc_id || meta.desc;
  // Legacy fallback (if old [data-book-desc] still present)
  if (descElem) descElem.innerText = meta.desc;

  if (authElem) authElem.innerText = meta.authenticity;
  if (arTitleElem) arTitleElem.innerText = meta.ar;

  // Render dataset banner BEFORE chapter listing
  renderDatasetBanner(bookId, 'dataset-banner');

  const activeDataset = resolveDataset(bookId, localStorage.getItem('dataset_version'));

  // Validate dataset availability for this book
  const dsConfig = BOOK_DATASETS[bookId] || [];
  const validDs = dsConfig.find(d => d.id === activeDataset);
  const resolvedDataset = validDs ? activeDataset : (dsConfig.length > 0 ? dsConfig[0].id : 'fawazahmed');

  // Apply dataset-specific counts to info card
  const dsInfo = (meta.datasetInfo || {})[resolvedDataset] || (meta.datasetInfo || {}).fawazahmed || {};
  if (kitabCountElem) kitabCountElem.innerText = dsInfo.kitab || meta.kitabCount;
  if (hadithCountElem) hadithCountElem.innerText = dsInfo.hadith || meta.hadithCount;
  // The literals above drift from the data; prefer the count the registry actually ships.
  if (hadithCountElem && window.HadeethAPI) {
    window.HadeethAPI.getBooks().then(list => {
      const b = (list || []).find(x => x.id === bookId);
      const n = b && (b.total_hadiths || b.hadiths_count);
      if (n) hadithCountElem.innerText = `📖 ${Number(n).toLocaleString('id-ID')} Hadits`;
    }).catch(() => {});
  }
  const datasetInfoElem = document.querySelector('[data-book-dataset-info]');
  if (datasetInfoElem && dsInfo.numbering) {
    datasetInfoElem.innerText = dsInfo.numbering;
    datasetInfoElem.style.display = '';
  }

  // ================================================================
  // BRANCH A — Primary (Darussalam / fawazahmed0)
  // Reads from data/chapters/<book>.json (pre-indexed)
  // ================================================================
  if (resolvedDataset === 'fawazahmed') {
    let chapters = await window.HadeethAPI.getChapters(bookId, resolvedDataset);

    // Default Chapter Skeletons for Books without pre-generated JSON files
    if (!chapters || chapters.length === 0) {
      if (bookId === 'muslim') {
        chapters = [
          { chapter_number: 1, name_en: 'Belief (Kitab al-Iman)', name_ar: 'كتاب الإيمان', hadith_range: 'Hadith 1 – 222' },
          { chapter_number: 2, name_en: 'Purification (Kitab al-Taharah)', name_ar: 'كتاب الطهارة', hadith_range: 'Hadith 223 – 376' },
          { chapter_number: 3, name_en: 'Menstruation (Kitab al-Hayd)', name_ar: 'كتاب الحيض', hadith_range: 'Hadith 377 – 511' },
          { chapter_number: 4, name_en: 'Prayer (Kitab al-Salah)', name_ar: 'كتاب الصلاة', hadith_range: 'Hadith 512 – 1160' },
          { chapter_number: 5, name_en: 'Zakat (Kitab al-Zakat)', name_ar: 'كتاب الزكاة', hadith_range: 'Hadith 1161 – 1438' },
          { chapter_number: 6, name_en: 'Fasting (Kitab al-Siyam)', name_ar: 'كتاب الصيام', hadith_range: 'Hadith 1439 – 1660' },
          { chapter_number: 7, name_en: 'Pilgrimage (Kitab al-Hajj)', name_ar: 'كتاب الحج', hadith_range: 'Hadith 1661 – 1912' },
          { chapter_number: 8, name_en: 'Marriage (Kitab al-Nikah)', name_ar: 'كتاب النكاح', hadith_range: 'Hadith 1913 – 2120' }
        ];
      } else if (bookId === 'abudawud') {
        chapters = [
          { chapter_number: 1, name_en: 'Purification (Kitab al-Taharah)', name_ar: 'كتاب الطهارة', hadith_range: 'Hadith 1 – 390' },
          { chapter_number: 2, name_en: 'Prayer (Kitab al-Salah)', name_ar: 'كتاب الصلاة', hadith_range: 'Hadith 391 – 1555' },
          { chapter_number: 3, name_en: 'Zakat (Kitab al-Zakat)', name_ar: 'كتاب الزكاة', hadith_range: 'Hadith 1556 – 1700' },
          { chapter_number: 4, name_en: 'Commercial Transactions (Kitab al-Buyu)', name_ar: 'كتاب البيوع', hadith_range: 'Hadith 3326 – 3415' }
        ];
      } else if (bookId === 'tirmidhi') {
        chapters = [
          { chapter_number: 1, name_en: 'Purification (Kitab al-Taharah)', name_ar: 'كتاب الطهارة', hadith_range: 'Hadith 1 – 148' },
          { chapter_number: 2, name_en: 'Prayer (Kitab al-Salah)', name_ar: 'كتاب الصلاة', hadith_range: 'Hadith 149 – 451' },
          { chapter_number: 3, name_en: 'Zakat (Kitab al-Zakat)', name_ar: 'كتاب الزكاة', hadith_range: 'Hadith 617 – 681' }
        ];
      } else if (bookId === 'nasai') {
        chapters = [
          { chapter_number: 1, name_en: 'Purification (Kitab al-Taharah)', name_ar: 'كتاب الطهارة', hadith_range: 'Hadith 1 – 324' },
          { chapter_number: 2, name_en: 'Water (Kitab al-Miyaah)', name_ar: 'كتاب المياه', hadith_range: 'Hadith 325 – 347' },
          { chapter_number: 3, name_en: 'Prayer (Kitab al-Salah)', name_ar: 'كتاب الصلاة', hadith_range: 'Hadith 494 – 1432' }
        ];
      } else if (bookId === 'ibnmajah') {
        chapters = [
          { chapter_number: 1, name_en: 'Sunnah & Creed (Kitab al-Muqaddimah)', name_ar: 'المقدمة', hadith_range: 'Hadith 1 – 266' },
          { chapter_number: 2, name_en: 'Purification (Kitab al-Taharah)', name_ar: 'كتاب الطهارة', hadith_range: 'Hadith 267 – 666' }
        ];
      } else if (bookId === 'malik') {
        chapters = [
          { chapter_number: 1, name_en: 'Prayer Times (Kitab Wuqut al-Salah)', name_ar: 'وقوت الصلاة', hadith_range: 'Hadith 1 – 31' },
          { chapter_number: 2, name_en: 'Purity (Kitab al-Taharah)', name_ar: 'كتاب الطهارة', hadith_range: 'Hadith 32 – 146' }
        ];
      } else if (bookId === 'darimi') {
        chapters = [
          { chapter_number: 1, name_en: 'Muqaddimah (Introduction)', name_ar: 'المقدمة', hadith_range: 'Hadith 1 – 649' },
          { chapter_number: 2, name_en: 'Purification (Taharah)', name_ar: 'كتاب الطهارة', hadith_range: 'Hadith 650 – 1159' },
          { chapter_number: 3, name_en: 'Prayer (Salah)', name_ar: 'كتاب الصلاة', hadith_range: 'Hadith 1160 – 1578' },
          { chapter_number: 4, name_en: 'Charity (Zakat)', name_ar: 'كتاب الزكاة', hadith_range: 'Hadith 1579 – 1637' },
          { chapter_number: 5, name_en: 'Fasting (Sawm)', name_ar: 'كتاب الصوم', hadith_range: 'Hadith 1638 – 1735' },
          { chapter_number: 6, name_en: 'Pilgrimage (Manasik)', name_ar: 'كتاب المناسك', hadith_range: 'Hadith 1736 – 1888' },
          { chapter_number: 7, name_en: 'Sacrifices (Adahi)', name_ar: 'كتاب الأضاحي', hadith_range: 'Hadith 1889 – 1943' },
          { chapter_number: 8, name_en: 'Hunting (Sayd)', name_ar: 'كتاب الصيد', hadith_range: 'Hadith 1944 – 1959' },
          { chapter_number: 9, name_en: "Food (At'imah)", name_ar: 'كتاب الأطعمة', hadith_range: 'Hadith 1960 – 2022' },
          { chapter_number: 10, name_en: 'Drinks (Ashribah)', name_ar: 'كتاب الأشربة', hadith_range: 'Hadith 2023 – 2071' },
          { chapter_number: 11, name_en: "Dreams (Ru'ya)", name_ar: 'كتاب الرؤيا', hadith_range: 'Hadith 2072 – 2098' },
          { chapter_number: 12, name_en: 'Marriage (Nikah)', name_ar: 'كتاب النكاح', hadith_range: 'Hadith 2099 – 2190' },
          { chapter_number: 13, name_en: 'Divorce (Talaq)', name_ar: 'كتاب الطلاق', hadith_range: 'Hadith 2191 – 2222' },
          { chapter_number: 14, name_en: 'Punishments (Hudud)', name_ar: 'كتاب الحدود', hadith_range: 'Hadith 2223 – 2255' },
          { chapter_number: 15, name_en: 'Vows and Oaths (Nudhur)', name_ar: 'كتاب النذور والأيمان', hadith_range: 'Hadith 2256 – 2273' },
          { chapter_number: 16, name_en: 'Blood Money (Diyat)', name_ar: 'كتاب الديات', hadith_range: 'Hadith 2274 – 2311' },
          { chapter_number: 17, name_en: 'Jihad', name_ar: 'كتاب الجهاد', hadith_range: 'Hadith 2312 – 2359' },
          { chapter_number: 18, name_en: 'Expeditions (Siyar)', name_ar: 'كتاب السير', hadith_range: 'Hadith 2360 – 2450' },
          { chapter_number: 19, name_en: "Trade (Buyu')", name_ar: 'كتاب البيوع', hadith_range: 'Hadith 2451 – 2547' },
          { chapter_number: 20, name_en: "Permission (Isti'dhan)", name_ar: 'كتاب الاستئذان', hadith_range: 'Hadith 2548 – 2622' },
          { chapter_number: 21, name_en: 'Heart-Melting Traditions (Riqaq)', name_ar: 'كتاب الرقاق', hadith_range: 'Hadith 2623 – 2759' },
          { chapter_number: 22, name_en: "Inheritance (Fara'id)", name_ar: 'كتاب الفرائض', hadith_range: 'Hadith 2760 – 3084' },
          { chapter_number: 23, name_en: 'Wills (Wasiyyah)', name_ar: 'كتاب الوصايا', hadith_range: 'Hadith 3085 – 3210' },
          { chapter_number: 24, name_en: "Virtues of Qur'an (Fada'il al-Qur'an)", name_ar: 'كتاب فضائل القرآن', hadith_range: 'Hadith 3211 – 3367' }
        ];
      } else if (bookId === 'ahmad') {
        chapters = [
          { chapter_number: 1, name_en: 'Musnad of 10 Promised Companions', name_ar: 'مسند العشرة المبشرين بالجنة', hadith_range: 'Hadith 1 – 1380' },
          { chapter_number: 2, name_en: 'Musnad of Ahl al-Bayt', name_ar: 'مسند أهل البيت', hadith_range: 'Hadith 1381 – 3500' }
        ];
      } else {
        chapters = [
          { chapter_number: 1, name_en: `${meta.name} - Chapter 1`, name_ar: 'الفصل الأول', hadith_range: 'Chapter Index' }
        ];
      }
    }

    let html = '';
    chapters.forEach((ch, idx) => {
      const chNum = ch.chapter_number !== undefined && ch.chapter_number !== null && ch.chapter_number !== '' ? ch.chapter_number : (idx + 1);
      const titleEn = ch.title_en || ch.name_en || ch.title || ch.title_ar || `Chapter ${chNum}`;
      const titleId = ch.title_id || ch.name_id || ch.title_ar || titleEn;
      const titleAr = ch.title_ar || ch.name_ar || (ch.arabic || ch.title_ar) || '';
      const hadithRange = ch.hadith_range
        || (ch.hadith_start != null ? `Hadith ${ch.hadith_start} – ${ch.hadith_end}` : `Chapter ${chNum}`);
      const hadithCount = ch.hadith_count != null ? ch.hadith_count
        : (ch.hadith_end && ch.hadith_start ? (ch.hadith_end - ch.hadith_start + 1) : '');
      const displayNum = ch.display_number || chNum;
      const rowCountNote = (ch.row_count && hadithCount && Number(ch.row_count) !== Number(hadithCount)) ? ` (${ch.row_count} riwayat)` : '';

      html += `
        <a href="hadith-list.html?book=${bookId}&chapter=${chNum}" class="group bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] hover:border-secondary dark:hover:border-[#10b981] rounded-xl p-5 transition-all flex justify-between items-center card-lift">
          <div class="flex gap-4 items-center">
            <div class="w-10 h-10 rounded-full bg-secondary/10 dark:bg-[#10b981]/10 text-secondary dark:text-[#10b981] font-bold text-sm flex items-center justify-center flex-shrink-0">${displayNum === 0 || displayNum === '0' ? 'M' : displayNum}</div>
            <div class="flex flex-col gap-0.5">
              <span class="text-xs text-outline dark:text-gray-400 font-semibold">${escapeHtml(hadithRange)}${hadithCount ? ` &bull; ${hadithCount} hadiths` : ''}${rowCountNote}</span>
              <h3 class="font-bold text-base text-primary dark:text-white group-hover:text-secondary dark:group-hover:text-[#10b981]" data-lang-en>${escapeHtml(titleEn)}</h3>
              <h3 class="font-bold text-base text-primary dark:text-white group-hover:text-secondary dark:group-hover:text-[#10b981]" data-lang-id style="display:none">${escapeHtml(titleId)}</h3>
              ${titleAr && titleAr !== titleId ? `<span class="text-xs text-on-surface-variant dark:text-gray-400 font-arabic-body" dir="rtl">${escapeHtml(titleAr)}</span>` : ''}
            </div>
          </div>
          <span class="material-symbols-outlined text-outline dark:text-gray-400 group-hover:text-primary dark:group-hover:text-white">arrow_forward</span>
        </a>
      `;
    });
    container.innerHTML = html;
    LangSystem.apply(LangSystem.get());
    if (window.setupReadMore) window.setupReadMore();

  // ================================================================
  // BRANCH B — AhmedBaset (native Arabic + EN, no ID)
  // Reads from data/sources/ahmedbaset/by_book/the_9_books/<book>.json
  // ================================================================
  } else if (resolvedDataset === 'native_ahmedbaset') {
    const abBookMap = { 
      ahmad: 'the_9_books/ahmed',
      bukhari: 'the_9_books/bukhari',
      muslim: 'the_9_books/muslim',
      abudawud: 'the_9_books/abudawud',
      tirmidhi: 'the_9_books/tirmidhi',
      nasai: 'the_9_books/nasai',
      ibnmajah: 'the_9_books/ibnmajah',
      malik: 'the_9_books/malik',
      darimi: 'the_9_books/darimi',
      nawawi: 'forties/nawawi40',
      qudsi: 'forties/qudsi40',
      dehlawi: 'forties/shahwaliullah40',
      riyad: 'other_books/riyad_assalihin',
      shamail: 'other_books/shamail_muhammadiyah',
      bulugh: 'other_books/bulugh_almaram',
      adab: 'other_books/aladab_almufrad',
      mishkat: 'other_books/mishkat_almasabih'
    };
    const abBook = abBookMap[bookId] || bookId;
    let abData = null;
    try {
      const resp = await fetch(`${window.HadeethAPI.dataUrl}/sources/ahmedbaset/by_book/${abBook}.json`);
      if (resp.ok) abData = await resp.json();
    } catch(e) { console.warn('AhmedBaset fetch error:', e); }

    if (!abData || !abData.chapters) {
      container.innerHTML = `<div class="col-span-2 py-12 text-center text-outline dark:text-gray-400">
        <span class="material-symbols-outlined text-4xl block mb-2">info</span>
        <p>AhmedBaset chapter data not available for <strong>${bookId}</strong>.</p>
      </div>`;
    } else {
      // Build hadith count per chapter from hadiths array
      const chCounts = {};
      (abData.hadiths || []).forEach(h => {
        chCounts[h.chapterId] = (chCounts[h.chapterId] || 0) + 1;
      });

      let html = '';
      abData.chapters.forEach((ch, idx) => {
        const chNum = ch.id;
        const titleEn = (ch.english || ch.title_en) || `Chapter ${chNum}`;
        const titleAr = (ch.arabic || ch.title_ar) || '';
        const count = chCounts[chNum] || 0;

        html += `
          <a href="hadith-list.html?book=${bookId}&chapter=${chNum}&dataset=native_ahmedbaset" class="group bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] hover:border-secondary dark:hover:border-[#10b981] rounded-xl p-5 transition-all flex justify-between items-center card-lift">
            <div class="flex gap-4 items-center">
              <div class="w-10 h-10 rounded-full bg-secondary/10 dark:bg-[#10b981]/10 text-secondary dark:text-[#10b981] font-bold text-sm flex items-center justify-center flex-shrink-0">${chNum}</div>
              <div class="flex flex-col gap-0.5">
                <span class="text-xs text-outline dark:text-gray-400 font-semibold">AhmedBaset Kitab ${chNum}${count ? ` &bull; ${count} hadiths` : ''}</span>
                <h3 class="font-bold text-base text-primary dark:text-white group-hover:text-secondary dark:group-hover:text-[#10b981]">${escapeHtml(titleEn)}</h3>
                ${titleAr && titleAr !== titleEn ? `<span class="text-xs text-on-surface-variant dark:text-gray-400 font-arabic-body" dir="rtl">${escapeHtml(titleAr)}</span>` : ''}
              </div>
            </div>
            <span class="material-symbols-outlined text-outline dark:text-gray-400 group-hover:text-primary dark:group-hover:text-white">arrow_forward</span>
          </a>
        `;
      });
      container.innerHTML = html;
    }
    LangSystem.apply(LangSystem.get());

  // ================================================================
  // BRANCH C — Native source loading (Lidwa for 9 books, MJNA.or.id for additional books)
  // Reads from data/lidwa-chapters/<book>.json (pre-built index)
  // ================================================================
  } else if (resolvedDataset === 'native_lidwa' || resolvedDataset === 'native_mjna' || resolvedDataset === 'native_irsyad') {
    let lidwaIndex = null;
    try {
      lidwaIndex = await window.HadeethAPI.getLidwaChapters(bookId);
    } catch(e) { console.warn('Chapter index fetch error:', e); }

    if (!lidwaIndex || !lidwaIndex.chapters || lidwaIndex.chapters.length === 0) {
      container.innerHTML = `<div class="col-span-2 py-12 text-center text-outline dark:text-gray-400">
        <span class="material-symbols-outlined text-4xl block mb-2">info</span>
        <p>Chapter data not available for <strong>${bookId}</strong>.</p>
      </div>`;
    } else {
      const enSource = lidwaIndex.title_en_source || 'AhmedBaset';
      const idSource = lidwaIndex.title_id_source || 'Lidwa / Irsyad';
      const showEnNote = !enSource.toLowerCase().includes('lidwa');

      let html = '';
      lidwaIndex.chapters.forEach((ch, idx) => {
        const chNum = ch.chapter_number !== undefined ? ch.chapter_number : (idx + 1);
        const titleId = ch.title_id || ch.title_ar || `Kitab ${chNum}`;
        const titleEn = ch.title_en || titleId;
        const titleAr = ch.title_ar || '';
        const hadithRange = ch.hadith_start != null
          ? `Hadits ${ch.hadith_start} – ${ch.hadith_end}`
          : `Kitab ${chNum}`;
        const hadithCount = ch.hadith_count || ch.count || (ch.hadith_end && ch.hadith_start ? ch.hadith_end - ch.hadith_start + 1 : '');

        html += `
          <a href="hadith-list.html?book=${bookId}&chapter=${chNum}&dataset=native_lidwa" class="group bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] hover:border-secondary dark:hover:border-[#10b981] rounded-xl p-5 transition-all flex justify-between items-center card-lift">
            <div class="flex gap-4 items-center">
              <div class="w-10 h-10 rounded-full bg-secondary/10 dark:bg-[#10b981]/10 text-secondary dark:text-[#10b981] font-bold text-sm flex items-center justify-center flex-shrink-0">${chNum === 0 || chNum === '0' ? 'M' : chNum}</div>
              <div class="flex flex-col gap-0.5">
                <span class="text-xs text-outline dark:text-gray-400 font-semibold">${idSource} ${hadithRange}${hadithCount ? ` &bull; ${hadithCount} hadits` : ''}</span>
                <h3 class="font-bold text-base text-primary dark:text-white group-hover:text-secondary dark:group-hover:text-[#10b981]" data-lang-en>${escapeHtml(titleEn)}</h3>
                <h3 class="font-bold text-base text-primary dark:text-white group-hover:text-secondary dark:group-hover:text-[#10b981]" data-lang-id style="display:none">${escapeHtml(titleId)}</h3>
                ${titleAr && titleAr !== titleId ? `<span class="text-xs text-on-surface-variant dark:text-gray-400 font-arabic-body" dir="rtl">${escapeHtml(titleAr)}</span>` : ''}
                ${showEnNote ? `<span class="text-[10px] text-outline/60 dark:text-gray-600 italic">EN/AR title from ${escapeHtml(enSource)}</span>` : ''}
              </div>
            </div>
            <span class="material-symbols-outlined text-outline dark:text-gray-400 group-hover:text-primary dark:group-hover:text-white">arrow_forward</span>
          </a>
        `;
      });
      container.innerHTML = html;
    }
    LangSystem.apply(LangSystem.get());
  }


  // Chapter count is a derived fact: count the cards just rendered instead of
  // trusting the hand-maintained literal, which drifts from the shipped sidecars
  // (mishkat claimed 29 Kitab while listing 25).
  if (kitabCountElem) {
    const rendered = container.querySelectorAll('a[href*="hadith-list.html"]').length;
    if (rendered) kitabCountElem.innerText = `📚 ${rendered} Kitab`;
  }

  // Chapter filter input listener — live search
  const filterInput = document.getElementById('chapter-filter-input');
  if (filterInput) {
    filterInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      container.querySelectorAll('a').forEach(card => {
        const matches = !q || card.innerText.toLowerCase().includes(q);
        card.style.display = matches ? '' : 'none';
      });
      // Show "no results" if all hidden
      let noResults = container.querySelector('.no-results-msg');
      const visible = container.querySelectorAll('a:not([style*="none"])').length;
      if (!visible && q) {
        if (!noResults) {
          noResults = document.createElement('div');
          noResults.className = 'no-results-msg col-span-2 py-6 text-center text-outline dark:text-gray-400 text-sm';
          container.appendChild(noResults);
        }
        noResults.textContent = `No kitab matching "${q}"`;
      } else if (noResults) {
        noResults.remove();
      }
    });
  }
}

/**
 * Load list of Hadith cards dynamically for Hadith List view
 */
async function loadHadithCardsList() {
  const container = document.getElementById('hadith-cards-container');
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const bookId = params.get('book') || 'bukhari';
  const chapterId = params.get('chapter') || '1';

  const bookNames = {
    bukhari: 'Sahih al-Bukhari',
    nawawi: 'Forty Nawawi',
    muslim: 'Sahih Muslim',
    abudawud: 'Sunan Abu Dawood',
    tirmidhi: "Jami' al-Tirmidhi",
    nasai: "Sunan an-Nasa'i",
    ibnmajah: 'Sunan Ibn Majah',
    malik: 'Muwatta Malik',
    ahmad: 'Musnad Ahmad'
  };
  const bookName = bookNames[bookId.toLowerCase()] || bookId.toUpperCase();

  const isIdLang = (window.LangSystem && window.LangSystem.isIdMode());

  // Update Breadcrumbs & Chapter Titles
  const listBcBook = document.querySelector('[data-list-breadcrumb-book]');
  const listBcCurrent = document.querySelector('[data-list-breadcrumb-current]');
  const chapterMeta = document.querySelector('[data-list-chapter-meta]');
  const chapterTitleEn = document.querySelector('[data-list-chapter-title-en]');
  const chapterTitleId = document.querySelector('[data-list-chapter-title-id]');
  const chapterTitleAr = document.querySelector('[data-list-chapter-title-ar]');
  const countMeta = document.querySelector('[data-list-count-meta]');

  if (listBcBook) {
    listBcBook.innerText = bookName;
    listBcBook.href = `kitab.html?book=${bookId}`;
  }

  let enTitle = `Chapter ${chapterId}`;
  let idTitle = chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`;
  let arTitle = '';

  let startNum = '';
  let endNum = '';
  // Fetch chapter title info
  const chapters = await window.HadeethAPI.getChapters(bookId, resolveDataset(bookId, localStorage.getItem('dataset_version')));
  if (chapters && chapters.length >= parseInt(chapterId)) {
    const chInfo = chapters[parseInt(chapterId) - 1];
    enTitle = chInfo.title_en || chInfo.name_en || enTitle;
    idTitle = chInfo.title_id || chInfo.name_id || enTitle;
    arTitle = chInfo.title_ar || chInfo.name_ar || '';

    startNum = chInfo.hadith_start || '';
    endNum = chInfo.hadith_end || '';
    const hCount = chInfo.hadith_count || (endNum && startNum ? (endNum - startNum + 1) : '');

    if (countMeta) {
      countMeta.innerText = isIdLang
        ? `Hadits ${startNum} - ${endNum} • ${hCount} Hadits dalam ${bookName} ${chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`}`
        : `Hadith ${startNum} - ${endNum} • ${hCount} Hadiths in ${bookName} Chapter ${chapterId}`;
    }
  }

  if (listBcCurrent) listBcCurrent.innerText = isIdLang ? idTitle : enTitle;
  if (chapterMeta) chapterMeta.innerText = isIdLang ? (chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`) : (chapterId === '0' ? 'Introduction' : `Chapter ${chapterId}`);
  if (chapterTitleEn) chapterTitleEn.innerText = enTitle;
  if (chapterTitleId) chapterTitleId.innerText = idTitle;
  if (chapterTitleAr) chapterTitleAr.innerText = arTitle;

  container.innerHTML = `
    <div class="p-8 text-center bg-surface dark:bg-[#1e293b] rounded-xl border border-outline-variant/20 dark:border-[#334155]">
      <span class="material-symbols-outlined animate-spin text-secondary dark:text-[#10b981] text-3xl">progress_activity</span>
      <p class="mt-2 text-sm text-outline dark:text-gray-400">${isIdLang ? `Memuat daftar hadits untuk ${escapeHtml(bookName)} ${chapterId === '0' ? 'Muqaddimah' : `Kitab ${chapterId}`}...` : `Loading authentic Hadith list for ${escapeHtml(bookName)} ${chapterId === '0' ? 'Introduction' : `Chapter ${chapterId}`}...`}</p>
    </div>
  `;

  const langSelectVal = document.getElementById('default-lang-select')?.value || (isIdLang ? 'id' : 'en');

  // Fetch English + Arabic from fawazahmed0 CDN; Indonesian from source data (Lidwa / IrsyadulIbad / MJNA.or.id)
  const baseUrl = window.HadeethAPI.dataUrl;

  const [engEdition, araEdition, linkGraphData] = await Promise.all([
    window.HadeethAPI.getEdition('eng', bookId).catch(() => null),
    window.HadeethAPI.getEdition('ara', bookId).catch(() => null),
    window.HadeethAPI.getLinks(bookId).catch(() => null)
  ]);

  let linkGraph = linkGraphData || {};

  // Load Indonesian from native source data (Lidwa / IrsyadulIbad / MJNA.or.id / etc.)
  let indMap = {};
  try {
    const lData = await window.HadeethAPI.fetchNdjsonFull('sources/lidwa', bookId).catch(() => null);
    if (lData) {
      const lidwaById = {};
      (Array.isArray(lData) ? lData : (lData.hadiths || [])).forEach(h => {
        const num = h.hadith_number ?? h.hadithnumber ?? h.id;
        if (num !== undefined && h.text_id) lidwaById[String(num)] = h.text_id;
      });

      // Populate indMap (FawazID -> LidwaText) using cross_ref_graph
      if (engEdition && engEdition.hadiths) {
          engEdition.hadiths.forEach(h => {
              const fawazId = String(h.hadithnumber ?? h.id);
              let targetLidwaId = fawazId;
              if (linkGraph && linkGraph.fawaz_to_lidwa && linkGraph.fawaz_to_lidwa[fawazId]) {
                  targetLidwaId = linkGraph.fawaz_to_lidwa[fawazId];
              }
              if (lidwaById[targetLidwaId]) {
                    let textId = lidwaById[targetLidwaId];
                    if (targetLidwaId !== fawazId) {
                        textId = `[IDLINKED:${targetLidwaId}]` + textId;
                    }
                    indMap[fawazId] = textId;
                }
          });
      }
    }
  } catch (e) {
    console.warn('Lidwa ID not available for detail page', bookId, e);
  }

  if (!engEdition || !engEdition.hadiths) {
    container.innerHTML = `
      <div class="p-8 text-center bg-surface dark:bg-[#1e293b] rounded-xl border border-outline-variant/20 dark:border-[#334155]">
        <p class="text-sm text-outline dark:text-gray-400">${isIdLang ? `Tidak ada hadits ditemukan untuk ${escapeHtml(bookId)}.` : `No Hadiths found for ${escapeHtml(bookId)}.`}</p>
      </div>
    `;
    return;
  }

  // Map Arabic hadith texts by hadithnumber
  const arabicMap = {};
  if (araEdition && araEdition.hadiths) {
    araEdition.hadiths.forEach(h => {
      arabicMap[h.hadithnumber] = h.text;
    });
  }

  const baseHadiths = engEdition.hadiths;
  
  // Actually filter by chapter ranges!
  let listHadiths = baseHadiths;
  // Use chapter range if we successfully extracted it from getChapters
  if (typeof startNum !== 'undefined' && startNum !== '' && endNum !== '') {
    listHadiths = baseHadiths.filter(h => h.hadithnumber >= parseInt(startNum) && h.hadithnumber <= parseInt(endNum));
  } else {
    // Fallback to first 100 if we couldn't parse chapter ranges
    listHadiths = baseHadiths.slice(0, 100);
  }

  let html = '';
  listHadiths.forEach(h => {
    const num = h.hadithnumber;
    const engText = h.text || '';
    const araText = arabicMap[num] || '';
    const indText = indMap[String(num)] || '';

    let transHtml = '';
    if (langSelectVal === 'both') {
      transHtml = `
        <div class="flex flex-col gap-3 border-t border-outline-variant/10 dark:border-[#334155] pt-3">
          ${indText ? `
            <div>
              <span class="text-[11px] uppercase font-bold text-sunan-emerald dark:text-[#10b981] block mb-1">Terjemahan Indonesia:</span>
              <p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed font-sans">${escapeHtml(indText)}</p>
            </div>
          ` : ''}
          ${engText ? `
            <div>
              <span class="text-[11px] uppercase font-bold text-secondary dark:text-gray-400 block mb-1">English Translation:</span>
              <p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed font-sans">${escapeHtml(engText)}</p>
            </div>
          ` : ''}
        </div>
      `;
    } else if (langSelectVal === 'id') {
      const textToUse = indText || engText;
      transHtml = `<p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed font-sans">${escapeHtml(textToUse)}</p>`;
    } else {
      const textToUse = engText || indText;
      transHtml = `<p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed font-sans">${escapeHtml(textToUse)}</p>`;
    }

    html += `
      <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl p-6 flex flex-col gap-4 shadow-sm hadith-accent border-l-primary dark:border-l-[#10b981]">
        <div class="flex justify-between items-center border-b border-outline-variant/10 dark:border-[#334155] pb-3">
          <div class="flex items-center gap-2">
            <span class="bg-primary dark:bg-[#10b981] text-white dark:text-black text-xs font-bold px-2.5 py-0.5 rounded">${isIdLang ? `Hadits #${displayNum}` : `Hadith #${displayNum}`}</span>
            <span class="bg-sunan-emerald/10 text-sunan-emerald dark:text-[#10b981] text-xs font-semibold px-2 py-0.5 rounded">${isIdLang ? 'Shahih' : 'Sahih'}</span>
          </div>
          <button type="button" data-copy-share-btn data-book="${bookId}" data-id="${num}" data-hadith-title="${escapeHtml(bookName)} #${num}" class="border border-outline-variant/30 dark:border-[#334155] hover:border-secondary dark:hover:border-[#10b981] text-xs font-semibold text-primary dark:text-white px-3 py-1 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer">
            <span class="material-symbols-outlined text-sm">share</span>
            <span>${isIdLang ? 'Salin / Bagikan' : 'Copy / Share'}</span>
          </button>
        </div>
        <div class="hadith-text-container relative">
          <div class="hadith-text-inner transition-all duration-300 overflow-hidden" style="max-height: 380px;">
            ${araText ? `<p class="font-arabic-body text-xl text-primary dark:text-white text-right leading-loose" dir="rtl">${escapeHtml(araText)}</p>` : ''}
            ${transHtml}
          </div>
          <div class="read-more-overlay absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-surface dark:from-[#1e293b] to-transparent pointer-events-none hidden"></div>
          <button class="read-more-btn hidden text-secondary dark:text-[#10b981] font-semibold text-xs mt-2 hover:underline flex items-center gap-1 cursor-pointer">
            <span data-lang-en>Read more</span><span data-lang-id>Selengkapnya</span> <span class="material-symbols-outlined text-[14px]">expand_more</span>
          </button>
        </div>
        <div class="flex justify-between items-center pt-3 border-t border-outline-variant/10 dark:border-[#334155]">
          <a href="hadith.html?book=${bookId}&id=${num}" class="text-xs font-bold text-primary dark:text-[#10b981] hover:underline flex items-center gap-1">
            ${isIdLang ? 'Hadits Selengkapnya & Pensyarahan &rarr;' : 'Full Hadith & Commentary &rarr;'}
          </a>
          <a href="sanad.html?book=${bookId}&id=${num}" class="text-xs font-semibold text-secondary dark:text-gray-400 hover:underline flex items-center gap-1">
            <span class="material-symbols-outlined text-[16px]">account_tree</span> ${isIdLang ? 'Telusuri Sanad' : 'Inspect Sanad Chain'}
          </a>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
  LangSystem.apply(LangSystem.get());
  if (window.setupReadMore) window.setupReadMore();

  const langSelect = document.getElementById('default-lang-select');
  if (langSelect && !langSelect._langSelectBound) {
    langSelect._langSelectBound = true;
    langSelect.addEventListener('change', () => {
      loadHadithCardsList();
    });
  }

  if (!window._hadithCardsLangListenerAttached) {
    window._hadithCardsLangListenerAttached = true;
    window.addEventListener('hadeeth_lang_change', () => {
      loadHadithCardsList();
    });
  }
}

/**
 * Load Sanad Transmission Chain dynamically
 */
/**
 * Helper to transliterate Arabic narrator names into clean Latin script
 */
function transliterateArabicName(ar) {
  if (!ar) return 'Scholar / Transmitter';

  const clean = ar.replace(/[\u064B-\u0652]/g, '').trim();

  const dict = {
    'عبد الله': 'Abdullah', 'عبد الرحمن': 'Abdurrahman', 'عبد العزيز': 'Abdul Aziz',
    'عبد المجيد': 'Abdul Majid', 'عبد الملك': 'Abdul Malik', 'عبد الرزاق': 'Abdul Razzaq',
    'أبو': 'Abu', 'أبي': 'Abu', 'أبا': 'Abu', 'أم': 'Umm', 'ابن': 'ibn', 'بن': 'bin', 'بنت': 'bint',
    'صالح': 'Salih', 'دينار': 'Dinar', 'بلال': 'Bilal', 'سليمان': 'Sulaiman',
    'العقدي': 'al-Aqadi', 'عامر': 'Amir', 'محمد': 'Muhammad', 'أحمد': 'Ahmad',
    'علي': 'Ali', 'حسين': 'Husayn', 'حسن': 'Hasan', 'عثمان': 'Uthman',
    'سعيد': 'Sa\'id', 'مسلم': 'Muslim', 'إبراهيم': 'Ibrahim', 'يحيى': 'Yahya',
    'شعيب': 'Shu\'ayb', 'مالك': 'Malik', 'حميد': 'Humayd', 'ثابت': 'Thabit',
    'قتادة': 'Qatadah', 'أيوب': 'Ayyub', 'نافع': 'Nafi\'', 'مسدد': 'Musaddad',
    'يزيد': 'Yazid', 'عبيد الله': 'Ubaydullah', 'هشام': 'Hisham', 'موسى': 'Musa',
    'جبير': 'Jubair', 'عوانة': 'Awanah', 'إسماعيل': 'Ismail', 'عباس': 'Abbas',
    'عائشة': 'Aisha', 'عطاء': 'Ata\'', 'مجاهد': 'Mujahid', 'الزهري': 'al-Zuhri'
  };

  const words = clean.split(/\s+/);
  const translated = words.map(w => dict[w] || w);
  return translated.join(' ');
}

async function loadSanadChain() {
  const container = document.getElementById('sanad-nodes-container');
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const bookId = params.get('book') || 'bukhari';
  const hadithNum = params.get('id') || '1';

  const bookNames = {
    bukhari: 'Sahih al-Bukhari',
    nawawi: 'Forty Nawawi',
    muslim: 'Sahih Muslim',
    abudawud: 'Sunan Abu Dawood',
    tirmidhi: "Jami' al-Tirmidhi",
    nasai: "Sunan an-Nasa'i",
    ibnmajah: 'Sunan Ibn Majah',
    malik: 'Muwatta Malik',
    ahmad: 'Musnad Ahmad',
    darimi: 'Sunan ad-Darimi'
  };
  const bookName = bookNames[bookId.toLowerCase()] || bookId.toUpperCase();
  const isIdLang = (window.LangSystem && window.LangSystem.isIdMode());

  const hadithUrl = `hadith.html?book=${encodeURIComponent(bookId)}&id=${encodeURIComponent(hadithNum)}`;
  const backBtn = document.getElementById('back-to-hadith-btn');
  if (backBtn) backBtn.href = hadithUrl;
  const titleLink = document.getElementById('sanad-title-link');
  if (titleLink) titleLink.href = hadithUrl;

  const titleEn = document.querySelector('#sanad-title [data-lang-en]');
  const titleId = document.querySelector('#sanad-title [data-lang-id]');
  const subEn = document.querySelector('#sanad-subtitle [data-lang-en]');
  const subId = document.querySelector('#sanad-subtitle [data-lang-id]');

  if (titleEn) titleEn.innerText = `Sanad: ${bookName} ${hadithNum}`;
  if (titleId) titleId.innerText = `Sanad: ${bookName} Hadits #${hadithNum}`;
  if (subEn) subEn.innerText = `Chain of narrators (الإسناد) for ${bookName} Hadith #${hadithNum} tracing back to the Messenger of Allah ﷺ.`;
  if (subId) subId.innerText = `Silsilah perawi (الإسناد) untuk ${bookName} Hadits #${hadithNum} yang bersambung sampai ke Rasulullah ﷺ.`;

  const urlDatasetParam = new URLSearchParams(location.search).get('dataset');
  const activeDataset = resolveDataset(bookId, urlDatasetParam || localStorage.getItem('dataset_version'));
  let dsPrefix = 'fawaz';
  if (activeDataset === 'native_lidwa') dsPrefix = 'lidwa';
  else if (activeDataset === 'native_ahmedbaset') dsPrefix = 'ab';

  let narrators = [];
  let data = null;
  try {
    const rawisDict = await window.HadeethAPI.getActiveRawis();
    data = await window.HadeethAPI.getHadith(bookId, hadithNum, dsPrefix);

    if (data) {
      if ((!data.rawis || data.rawis.length === 0) && data.lidwa_id) {
        try {
            const l_id = Array.isArray(data.lidwa_id) ? data.lidwa_id[0] : data.lidwa_id;
            const lidwaH = await window.HadeethAPI.getHadith(bookId, l_id, 'lidwa');
            if (lidwaH && lidwaH.rawis && lidwaH.rawis.length > 0) {
                data.rawis = lidwaH.rawis;
            }
        } catch(e) {}
      }

      let gradeEn = data.grade_en || data.grade || '';
      let gradeId = data.grade_id || '';
      let elevation = data.elevation || '';

      if ((!gradeEn && !gradeId) || !elevation) {
        if (data.related && data.related.length > 0) {
          for (const relStr of data.related) {
            const parts = relStr.split(':');
            if (parts.length === 2) {
              try {
                const relData = await window.HadeethAPI.getHadith(parts[0], parts[1], dsPrefix);
                if (relData) {
                  if ((!gradeEn && !gradeId) && (relData.grade_en || relData.grade_id || relData.grade)) {
                    data.grade_en = relData.grade_en || relData.grade || '';
                    data.grade_id = relData.grade_id || '';
                    data._hasGradeFallback = true;
                  }
                  if (!elevation && relData.elevation) {
                    data.elevation = relData.elevation;
                    data._hasElevationFallback = true;
                  }
                }
              } catch(e) {}
              gradeEn = data.grade_en || data.grade || '';
              gradeId = data.grade_id || '';
              elevation = data.elevation || '';
              if ((gradeEn || gradeId) && elevation) break;
            }
          }
        }
      }
    }

    renderGradeSources(document.getElementById('sanad-grade-sources'), data && data.gradings);

    // Final Node: Collector & Author metadata
    const authorNamesEn = {
      bukhari: 'Imam al-Bukhari', muslim: 'Imam Muslim', abudawud: 'Imam Abu Dawood',
      tirmidhi: 'Imam at-Tirmidhi', nasai: 'Imam an-Nasa\'i', ibnmajah: 'Imam Ibn Majah',
      malik: 'Imam Malik bin Anas', ahmad: 'Imam Ahmad bin Hanbal', darimi: 'Imam Abdullah bin Abdul Rahman ad-Darimi',
      muntaqa: 'Imam Majd al-Din Ibn Taymiyya', maani: 'Imam Abu Ja\'far al-Tahawi', masabih: 'Imam Abu Muhammad al-Baghawi',
      umdat: 'Imam Ibn Daqiq al-\'Id', shah: 'Shah Waliullah Dehlawi', nawawi: 'Imam an-Nawawi',
      riyad: 'Imam an-Nawawi', riyad_arab: 'Imam an-Nawawi', shamail: 'Imam at-Tirmidhi', bulugh: 'Ibn Hajar al-Asqalani',
      adab: 'Imam al-Bukhari', mishkat: 'Al-Tabrizi', qudsi: 'Multiple', dehlawi: 'Shah Waliullah Dehlawi',
      tabarani: 'Imam at-Tabarani', tabarani_kabir: 'Imam at-Tabarani', syafii: 'Imam as-Syafi\'i',
      ibn_abi_shaybah: 'Imam Ibn Abi Shaybah', ibnukhuzaimah: 'Imam Ibn Khuzaimah', ibnuhibban: 'Imam Ibn Hibban',
      mustadrak: 'Imam al-Hakim al-Nishapuri', daruquthni: 'Imam ad-Daruquthni'
    };
    const authorNamesId = {
      bukhari: 'Imam al-Bukhari', muslim: 'Imam Muslim', abudawud: 'Imam Abu Daud',
      tirmidhi: 'Imam at-Tirmidzi', nasai: 'Imam an-Nasa\'i', ibnmajah: 'Imam Ibn Majah',
      malik: 'Imam Malik bin Anas', ahmad: 'Imam Ahmad bin Hanbal', darimi: 'Imam Abdullah bin Abdul Rahman ad-Darimi',
      muntaqa: 'Imam Majd ad-Din Ibnu Taimiyyah', maani: 'Imam Abu Ja\'far ath-Thahawi', masabih: 'Imam Abu Muhammad al-Baghawi',
      umdat: 'Imam Ibnu Daqiq al-\'Id', shah: 'Shah Waliullah ad-Dahlawi', nawawi: 'Imam an-Nawawi',
      riyad: 'Imam an-Nawawi', riyad_arab: 'Imam an-Nawawi', shamail: 'Imam at-Tirmidzi', bulugh: 'Ibnu Hajar al-Asqalani',
      adab: 'Imam al-Bukhari', mishkat: 'Al-Tabrizi', qudsi: 'Beragam', dehlawi: 'Shah Waliullah ad-Dahlawi',
      tabarani: 'Imam ath-Thabarani', tabarani_kabir: 'Imam ath-Thabarani', syafii: 'Imam asy-Syafi\'i',
      ibn_abi_shaybah: 'Imam Ibnu Abi Syaibah', ibnukhuzaimah: 'Imam Ibnu Khuzaimah', ibnuhibban: 'Imam Ibnu Hibban',
      mustadrak: 'Imam al-Hakim an-Naisaburi', daruquthni: 'Imam ad-Daruquthni'
    };
    const authorNameEn = authorNamesEn[bookId.toLowerCase()] || 'Unknown Author';
    const authorNameId = authorNamesId[bookId.toLowerCase()] || 'Penulis tidak diketahui';
    const authorIdMap = { 'bukhari': 'rawi_al_bukhari', 'muslim': 'rawi_muslim_ibn_hajjaj', 'abudawud': 'rawi_abu_dawud', 'tirmidhi': 'rawi_al_tirmidhi', 'nasai': 'rawi_al_nasai', 'ibnmajah': 'rawi_ibn_majah', 'malik': 'rawi_malik_bin_anas', 'ahmad': 'rawi_ahmad', 'darimi': 'rawi_darimi' };
    const authorProfileUrl = authorIdMap[bookId] ? `profile-detail.html?id=${authorIdMap[bookId]}` : '';

    if (data && data.rawis && data.rawis.length > 0) {
      let paths = data.paths || [];
      if (paths.length === 0) {
        // Fallback for single path
        paths = [data.rawis];
      }
      
      const tabsContainer = document.getElementById('sanad-tabs-container');
      if (paths.length > 1) {
        tabsContainer.classList.remove('hidden');
        let tabsHtml = '';
        paths.forEach((path, idx) => {
          // Identify the unique top narrator (usually the sheikh or the one who branches)
          // Since the path is Companion -> Sheikh, the last element is the Sheikh
          const lastRawi = path[path.length - 1];
          const rawiName = typeof lastRawi === 'object' ? (lastRawi.name_id || lastRawi.name_en || lastRawi.id) : lastRawi;
          const isActive = idx === 0 ? 'bg-primary text-white dark:bg-[#10b981] dark:text-black' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container dark:bg-[#1e293b] dark:text-gray-300 dark:hover:bg-[#334155]';
          
          tabsHtml += `
            <button class="sanad-tab-btn px-4 py-2 rounded-lg font-bold text-sm whitespace-nowrap transition-colors border border-outline-variant/30 dark:border-[#334155] ${isActive}" data-path-idx="${idx}">
              <span data-lang-en>Branch ${idx + 1} (${rawiName})</span>
              <span data-lang-id style="display:none">Jalur ${idx + 1} (${rawiName})</span>
            </button>
          `;
        });
        tabsContainer.innerHTML = tabsHtml;
        
        // Attach event listeners
        setTimeout(() => {
          const btns = tabsContainer.querySelectorAll('.sanad-tab-btn');
          btns.forEach(btn => {
            btn.addEventListener('click', (e) => {
              // Update active tab style
              btns.forEach(b => {
                b.className = b.className.replace(/bg-primary text-white dark:bg-\[\#10b981\] dark:text-black/g, 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container dark:bg-[#1e293b] dark:text-gray-300 dark:hover:bg-[#334155]');
              });
              const clicked = e.currentTarget;
              clicked.className = clicked.className.replace(/bg-surface-container-low text-on-surface-variant hover:bg-surface-container dark:bg-\[\#1e293b\] dark:text-gray-300 dark:hover:bg-\[\#334155\]/g, 'bg-primary text-white dark:bg-[#10b981] dark:text-black');
              
              const idx = parseInt(clicked.getAttribute('data-path-idx'));
              renderSanadPath(paths[idx], rawisDict, data, bookId, authorProfileUrl, authorNameEn, authorNameId);
            });
          });
        }, 50);
      } else {
        tabsContainer.classList.add('hidden');
      }

      // Initial render of Path 0
      renderSanadPath(paths[0], rawisDict, data, bookId, authorProfileUrl, authorNameEn, authorNameId);

    } else {
      // Empty fallback
      renderSanadPath([], rawisDict, data, bookId, authorProfileUrl, authorNameEn, authorNameId);
    }
  } catch (err) {
    console.warn('Failed to load sanad chain:', err);
  }
}

function renderSanadPath(rawiList, rawisDict, data, bookId, authorProfileUrl, authorNameEn, authorNameId) {
  let narrators = [];
  
  // Filter out consecutive duplicates within the path
  let filteredRawiList = [];
  for (const item of rawiList) {
    const id = typeof item === 'object' ? item.id : item;
    if (filteredRawiList.length === 0) {
      filteredRawiList.push(item);
    } else {
      const lastItem = filteredRawiList[filteredRawiList.length - 1];
      const lastId = typeof lastItem === 'object' ? lastItem.id : lastItem;
      if (lastId !== id) filteredRawiList.push(item);
    }
  }
  
  narrators = filteredRawiList.map((rawItem, idx) => {
    const isObj = typeof rawItem === 'object' && rawItem !== null;
    let rId = isObj ? rawItem.id : rawItem;
    if (typeof rId === 'number' || (typeof rId === 'string' && /^\d+$/.test(rId))) {
        rId = 'lidwa_' + rId;
    }
    
    const rawiData = rawisDict[rId] || {};
    const isFirst = idx === 0 || (rawiData.grade && rawiData.grade.toLowerCase().includes('sahab'));
    
    let enName = (isObj ? rawItem.name_en : null) || rawiData.en || 'Transmitter ' + rId;
    let idName = (isObj ? rawItem.name_id : null) || rawiData.id || 'Perawi ' + rId;
    let arName = (isObj ? rawItem.ar : null) || rawiData.ar || idName;
    
    return {
      rawi_id: rId,
      name: enName + (isFirst && !enName.includes('رضي الله عنه') ? ' (رضي الله عنه)' : ''),
      name_id: idName,
      roleEn: rawiData.role || (isFirst ? 'SAHABI (COMPANION) • GRADE: THIQAH' : 'TRANSMITTER (RAWI) • GRADE: ' + (rawiData.grade || 'THIQAH')),
      roleId: rawiData.roleId || (isFirst ? 'SAHABAT NABI • DERAJAT: TSIQAH' : 'PERAWI (RAWI) • DERAJAT: ' + (rawiData.grade || 'TSIQAH')),
      ar: arName,
      kunyah: rawiData.kunyah || (isFirst ? 'Abu Abdillah' : '-'),
      residence: rawiData.residence || (isFirst ? 'Madinah' : '-'),
      death_ah: rawiData.death_ah || (isFirst ? 'Early Era' : '-'),
      counts: rawiData.counts || '-',
      remarks: rawiData.grade ? 'Grade: ' + rawiData.grade : ''
    };
  });

  if (narrators.length === 0) {
    const countTextEmpty = document.getElementById('sanad-count-text');
    if (countTextEmpty) {
      countTextEmpty.innerHTML = '<span data-lang-en>0 Narrators</span><span data-lang-id style="display:none">0 Perawi</span>';
    }
    const emptyContainer = document.getElementById('sanad-nodes-container');
    if (emptyContainer) {
      emptyContainer.innerHTML = `
        <div class="sanad-node relative z-10 bg-surface dark:bg-[#1e293b] border border-outline-variant/30 dark:border-[#334155] rounded-xl p-6 shadow-sm flex items-start gap-3">
          <span class="material-symbols-outlined text-secondary dark:text-[#10b981]">info</span>
          <div>
            <h3 class="font-bold text-base text-primary dark:text-white">
              <span data-lang-en>Chain of narration not available</span>
              <span data-lang-id style="display:none">Rantai sanad belum tersedia</span>
            </h3>
            <p class="text-sm text-on-surface-variant dark:text-gray-300 mt-1">
              <span data-lang-en>The digital source for this collection does not include narrator metadata. The Arabic matn is still complete.</span>
              <span data-lang-id style="display:none">Sumber digital kitab ini tidak menyertakan metadata perawi. Teks matan Arab tetap lengkap.</span>
            </p>
          </div>
        </div>`;
    }
    if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
    return;
  }

  const countText = document.getElementById('sanad-count-text');
  if (countText) {
    countText.innerHTML = `
      <span data-lang-en>${narrators.length} Narrators</span>
      <span data-lang-id style="display:none">${narrators.length} Perawi</span>
    `;
  }

  let html = `
    <div class="sanad-line"></div>

    <!-- Source: Prophet Muhammad -->
    <div class="sanad-node relative z-10 bg-gradient-to-r from-sunan-emerald to-emerald-800 text-white rounded-xl p-5 shadow-sm border border-emerald-600">
      <div class="absolute -left-11 top-6 w-6 h-6 rounded-full bg-sunan-emerald border-2 border-white dark:border-ink-black flex items-center justify-center text-white text-[10px]">ﷺ</div>
      <div class="flex justify-between items-center">
        <div>
          <span class="text-[10px] uppercase font-bold tracking-widest text-emerald-200">
            <span data-lang-en>SOURCE OF REVELATION</span>
            <span data-lang-id style="display:none">SUMBER WAHYU</span>
          </span>
          <h3 class="font-bold text-lg">
            <span data-lang-en>The Prophet Muhammad ﷺ</span>
            <span data-lang-id style="display:none">Nabi Muhammad ﷺ</span>
          </h3>
        </div>
        <span class="font-arabic-body text-xl" dir="rtl">محمد رسول الله ﷺ</span>
      </div>
    </div>
  `;

  const filteredNarrators = narrators.filter(nr => nr.rawi_id !== "1" && !nr.name.toLowerCase().includes('prophet muhammad'));

  filteredNarrators.forEach((nr, idx) => {
    let rawiSlug = nr.rawi_id;
    if (!rawiSlug && nr.name) {
      const cleanName = nr.name.replace(/\(.*?\)/g, '').replace(/[^a-zA-Z0-9\s]/g, '').trim().toLowerCase().replace(/\s+/g, '_');
      rawiSlug = `rawi_${cleanName}`;
    }
    const profileUrl = `profile-detail.html?id=${encodeURIComponent(rawiSlug || 'rawi_abu_hurairah')}`;

    const roleEn = nr.roleEn;
    const roleId = nr.roleId;
    
    const rawNameEn = nr.name || 'Transmitter';
    const pureLatinName = rawNameEn.replace(/[\u0600-\u06FF]/g, '').replace(/\s*\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
    
    const nameEn = pureLatinName;
    const nameId = typeof getIndonesianRawiName === 'function' ? getIndonesianRawiName(pureLatinName, nr.rawi_id, nr.ar) : pureLatinName;
    const displayArName = typeof getArabicScriptForRawi === 'function' ? getArabicScriptForRawi(nr.ar || rawNameEn) : (nr.ar || '');
    
    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    html += `
      <div class="sanad-node relative z-10 bg-surface dark:bg-[#1e293b] border border-outline-variant/30 dark:border-[#334155] rounded-xl p-5 shadow-sm hover:border-sunan-emerald/50 transition-colors flex flex-col gap-3">
        <div class="absolute -left-11 top-6 w-6 h-6 rounded-full bg-secondary text-white border-2 border-white dark:border-ink-black flex items-center justify-center text-[10px]">${idx + 1}</div>
        
        <div class="flex justify-between items-start border-b border-outline-variant/20 dark:border-[#334155] pb-3">
          <div>
            <span class="text-[10px] uppercase font-bold text-sunan-emerald dark:text-[#10b981]">
              <span data-lang-en>${escapeHtml(roleEn)}</span>
              <span data-lang-id style="display:none">${escapeHtml(roleId)}</span>
            </span>
            <a href="${profileUrl}" class="font-bold text-base text-primary dark:text-white hover:text-sunan-emerald dark:hover:text-[#10b981] hover:underline flex items-center gap-1 mt-0.5">
              <span data-lang-en>${escapeHtml(nameEn)}</span>
              <span data-lang-id style="display:none">${escapeHtml(nameId)}</span>
              <span class="material-symbols-outlined text-xs">open_in_new</span>
            </a>
          </div>
          <span class="font-arabic-body text-lg text-secondary dark:text-[#10b981]" dir="rtl">${escapeHtml(displayArName)}</span>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div>
            <span class="text-outline dark:text-gray-400 block text-[10px] uppercase font-bold">KUNYAH:</span>
            <span class="font-semibold text-primary dark:text-white">${escapeHtml(nr.kunyah)}</span>
          </div>
          <div>
            <span class="text-outline dark:text-gray-400 block text-[10px] uppercase font-bold">
              <span data-lang-en>SETTLED IN:</span>
              <span data-lang-id style="display:none">DOMISILI:</span>
            </span>
            <span class="font-semibold text-primary dark:text-white">${escapeHtml(nr.residence)}</span>
          </div>
          <div>
            <span class="text-outline dark:text-gray-400 block text-[10px] uppercase font-bold">
              <span data-lang-en>WAFAT (DIED):</span>
              <span data-lang-id style="display:none">WAFAT:</span>
            </span>
            <span class="font-semibold text-primary dark:text-white">${escapeHtml(nr.death_ah)}</span>
          </div>
          <div>
            <span class="text-outline dark:text-gray-400 block text-[10px] uppercase font-bold">
              <span data-lang-en>TOTAL HADITHS:</span>
              <span data-lang-id style="display:none">TOTAL HADITS:</span>
            </span>
            <span class="font-semibold text-sunan-emerald dark:text-[#10b981]">${escapeHtml(nr.counts)}</span>
          </div>
        </div>

        ${nr.remarks ? `
          <div class="mt-2 pt-2 border-t border-outline-variant/10 dark:border-[#334155] text-xs text-on-surface-variant dark:text-gray-300 italic">
            <span class="font-bold text-secondary dark:text-[#10b981] not-italic text-[10px] uppercase block mb-0.5">
              <span data-lang-en>SCHOLAR REMARKS (JARH WA TA'DIL):</span>
              <span data-lang-id style="display:none">CATATAN ULAMA (JARH WA TA'DIL):</span>
            </span>
            "${escapeHtml(nr.remarks)}"
          </div>
        ` : ''}
      </div>
    `;
  });

  html += `
    <div class="sanad-node relative z-10 bg-primary text-white dark:bg-[#0f172a] border border-primary dark:border-[#334155] rounded-xl p-5 shadow-sm">
      <div class="absolute -left-11 top-6 w-6 h-6 rounded-full bg-primary border-2 border-white dark:border-ink-black flex items-center justify-center text-[10px]">📚</div>
      <div class="flex justify-between items-center">
        <div>
          <span class="text-[10px] uppercase font-bold tracking-widest text-[#10b981]">
            <span data-lang-en>COLLECTOR & AUTHOR</span>
            <span data-lang-id style="display:none">KOLEKTOR & PENULIS</span>
          </span>
          ${authorProfileUrl ? `<a href="${authorProfileUrl}" class="font-bold text-lg hover:underline flex items-center gap-1 text-white">` : '<span class="font-bold text-lg flex items-center gap-1 text-white">'}
            <span data-lang-en>${escapeHtml(authorNameEn)}</span>
            <span data-lang-id style="display:none">${escapeHtml(authorNameId)}</span>
            ${authorProfileUrl ? '<span class="material-symbols-outlined text-xs">open_in_new</span>' : ''}
          ${authorProfileUrl ? '</a>' : '</span>'}
          <p class="text-xs text-gray-300">
            <span data-lang-en>Recorded in this site's hadith corpus</span>
            <span data-lang-id style="display:none">Tercatat dalam korpus hadits situs ini</span>
          </p>
        </div>
      </div>
    </div>
  `;
  const container = document.getElementById('sanad-nodes-container');
  if (container) container.innerHTML = html;
  
  const statusEl = document.getElementById('sanad-status-text');
  const elevatedEl = document.getElementById('sanad-elevated-text');
  
  if (statusEl) {
    if (data && data.status) {
        statusEl.innerHTML = `<span data-lang-en>${escapeHtml(data.status)}</span><span data-lang-id style="display:none">${escapeHtml(data.status)}</span>`;
    } else {
        statusEl.innerHTML = `<span data-lang-en>N/A (Not in dataset)</span><span data-lang-id style="display:none">N/A (Tidak tercatat)</span>`;
    }
}
  
  if (data) {
    let gradeEn = data.grade_en || data.grade || '';
    let gradeId = data.grade_id || '';
    let elevation = data.elevation || '-';

    const gradeEl = document.getElementById('sanad-grade-text');

    if (elevatedEl) {
      let extEn = data._hasElevationFallback ? ' <em class="text-[10px] font-normal opacity-75">(from linked hadith)</em>' : '';
      let extId = data._hasElevationFallback ? ' <em class="text-[10px] font-normal opacity-75">(dari hadits terkait)</em>' : '';
      elevatedEl.innerHTML = `<span data-lang-en>${escapeHtml(elevation)}${extEn}</span><span data-lang-id style="display:none">${escapeHtml(elevation)}${extId}</span>`;
    }

    if (gradeEl) {
      let extEn = data._hasGradeFallback ? ' <em class="text-[10px] font-normal opacity-75">(from linked hadith)</em>' : '';
      let extId = data._hasGradeFallback ? ' <em class="text-[10px] font-normal opacity-75">(dari hadits terkait)</em>' : '';
      const enText = gradeEn || gradeId || 'Not recorded in source';
      const idText = gradeId || gradeEn || 'Tidak tercatat di sumber';
      
      gradeEl.innerHTML = `<span data-lang-en>${escapeHtml(enText)}${extEn}</span><span data-lang-id style="display:none">${escapeHtml(idText)}${extId}</span>`;
    }
  }
  
  if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
}



function normalizeRawiNameKey(str) {
  return (str || '')
    .toLowerCase()
    .replace(/['`’\u2019]/g, '')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Helper to get clean Indonesian Latin name for Rawi/Scholar
 */
function getIndonesianRawiName(name, rawiId, arName) {
  if (!name && !arName) return 'Perawi Hadits';
  const clean = (name || '').trim();
  const lower = clean.toLowerCase();

  // Match on exact ids or the whole normalised name only. A substring test such
  // as lower.includes('abu hurairah') also fires on "Al Muthawwis (dari Abu
  // Hurairah)", renaming hundreds of unrelated narrators after one famous man.
  if (rawiId === 'rawi_aisha_bint_abi_bakr' || rawiId === 'rawi_aisha' || lower === 'aisha' || lower === "'aisha bint abi bakr") {
    return 'Aisyah binti Abu Bakar ash-Shiddiq';
  }
  if (rawiId === 'rawi_abdurrahman_bin_al_qasim') {
    return 'Abdurrahman bin al-Qasim bin Muhammad';
  }
  if (rawiId === 'rawi_abdullah_bin_yusuf') {
    return 'Abdullah bin Yusuf at-Tinnisi';
  }
  if (rawiId === 'rawi_malik_bin_anas' || lower === 'malik bin anas' || lower === 'imam malik') {
    return 'Imam Malik bin Anas';
  }
  if (rawiId === 'rawi_umar_ibn_al_khattab' || lower === 'umar' || lower === 'umar bin al-khattab') {
    return 'Umar bin al-Khaththab';
  }
  if (rawiId === 'rawi_abu_hurairah' || lower === 'abu hurairah') {
    return 'Abu Hurairah radliallahu \'anhu';
  }
  if (lower === 'abdullah bin az-zubair al-humaidi') {
    return 'Abdullah bin az-Zubair al-Humaidi';
  }
  if (rawiId === 'rawi_sufyan_al_thawri') {
    return 'Sufyan ats-Tsauri';
  }
  if (lower === 'sufyan bin uyaynah' || lower === "sufyan bin 'uyaynah") {
    return 'Sufyan bin Uyainah';
  }
  if (rawiId === 'rawi_yahya_bin_said') {
    return 'Yahya bin Sa\'id al-Anshari';
  }
  if (rawiId === 'rawi_muhammad_bin_ibrahim') {
    return 'Muhammad bin Ibrahim at-Taimi';
  }
  if (rawiId === 'rawi_alqama') {
    return 'Alqamah bin Waqqash al-Laitsi';
  }

  return clean
    .replace(/^'/, '')
    .replace(/\s+'/, ' ')
    .replace(/bint\s+/gi, 'binti ')
    .replace(/bin\s+al-khattab/gi, 'bin al-Khaththab')
    .replace(/al-ansari/gi, 'al-Anshari')
    .replace(/al-laythi/gi, 'al-Laitsi')
    .replace(/al-humaydi/gi, 'al-Humaidi')
    .replace(/\(رضي الله عنه\)/gi, '')
    .replace(/\(رضي الله عنه\)/gi, '')
    .trim();
}

/**
 * Helper to get true Arabic script name for Rawi/Scholar
 */
function getArabicScriptForRawi(latinOrAr) {
  if (!latinOrAr) return '';

  let rawStr = typeof latinOrAr === 'string' ? latinOrAr : (latinOrAr.ar || latinOrAr.name_ar || latinOrAr.name || '');

  // 1. If raw text contains Arabic script, return the Arabic parts.
  if (/[\u0600-\u06FF]/.test(rawStr)) {
    const arabicParts = rawStr.match(/[\u0600-\u06FF\s]+/g);
    if (arabicParts) {
        return arabicParts.join(' ').trim();
    }
  }

  // If it reached here, there are no Arabic characters in the string.
  return '';
}

/**
 * Helper to sanitize HTML strings
 */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ── Multi-Source & Multi-Language Syarah Engine ──
window.activeSyarahData = null;
window.activeSyarahSource = 'enc';
window.activeSyarahLang = 'id';

function hasSyarahText(c, lang) {
  return !!(c && (c[`explanation_${lang}`] || c[`syarah_${lang}`]));
}

function hasAnySyarahText(c) {
  return ['id', 'en', 'ar'].some(l => hasSyarahText(c, l));
}

window.switchSyarahLang = function(langCode) {
  const current = (window.activeSyarahData || [])[window.activeSyarahIndex || 0];
  if (current && !hasSyarahText(current, langCode)) return;
  window.activeSyarahLang = langCode;
  renderSyarahUI();
};

function renderSyarahUI() {
  const btnEnc = document.getElementById('syarah-tab-enc');
  const btnFath = document.getElementById('syarah-tab-fath');
  const btnNawawi = document.getElementById('syarah-tab-nawawi');
  const langSelect = document.getElementById('syarah-lang-select');
  const expText = document.getElementById('syarah-explanation-text');
  const benefitsList = document.getElementById('syarah-benefits-list');

  if (!expText) return;

  const activeClass = "px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer bg-primary dark:bg-[#10b981] text-white dark:text-black shadow-sm";
  const inactiveClass = "px-3.5 py-1.5 rounded-lg text-xs font-medium text-outline dark:text-gray-400 hover:text-primary dark:hover:text-white transition-all cursor-pointer";
  const unavailableClass = "px-3.5 py-1.5 rounded-lg text-xs font-medium text-outline/50 dark:text-gray-600 line-through cursor-not-allowed";

  const lang = window.activeSyarahLang || ((window.LangSystem && window.LangSystem.isIdMode()) ? 'id' : 'en');

  const dataArray = window.activeSyarahData || [];
  for (const opt of (langSelect ? langSelect.options : [])) {
    opt.disabled = true;
    opt.title = (lang === 'id') ? 'Tidak tersedia untuk hadits ini' : 'Unavailable for this hadith';
  }
  const tabsEmpty = document.getElementById('syarah-source-tabs');
  if (dataArray.length === 0) {
    if (tabsEmpty) tabsEmpty.innerHTML = '';
    if (expText) expText.innerHTML = (lang === 'id')
      ? '<span class="text-outline dark:text-gray-400 italic">Syarah tidak tersedia untuk hadits ini.</span>'
      : '<span class="text-outline dark:text-gray-400 italic">Commentary is not available for this hadith.</span>';
    if (benefitsList) benefitsList.parentElement.style.display = 'none';
    return;
  }

  // Ensure active index
  let activeIndex = window.activeSyarahIndex || 0;
  if (activeIndex >= dataArray.length) activeIndex = 0;

  if (!hasAnySyarahText(dataArray[activeIndex])) {
    const firstAvailable = dataArray.findIndex(hasAnySyarahText);
    if (firstAvailable >= 0) {
      window.activeSyarahIndex = firstAvailable;
      return renderSyarahUI();
    }
  }

  const data = dataArray[activeIndex];
  // A row without a label is an unlabelled source, never the book's primary
  // sharh. Naming one here used to turn unlabelled Dorar rows into "Fath al-Bari".
  const srcNameEn = data.source_name_en || data.source_name_ar || 'Commentary';
  const srcNameId = data.source_name_id || srcNameEn;

  // Dynamically generate tabs
  const tabsContainer = document.getElementById('syarah-source-tabs');
  if (tabsContainer) {
    let tabsHtml = '';
    dataArray.forEach((c, idx) => {
      const cNameEn = c.source_name_en || 'Commentary ' + (idx + 1);
      const cNameId = c.source_name_id || cNameEn;
      const cName = lang === 'id' ? cNameId : cNameEn;
      
      const isActive = idx === activeIndex;
      const available = hasAnySyarahText(c);
      const cls = !available ? unavailableClass : (isActive ? activeClass : inactiveClass);
      const suffix = available ? '' : (lang === 'id' ? ' (tidak tersedia)' : ' (unavailable)');
      const click = available ? `onclick="window.switchSyarahSource(${idx})"` : '';
      const title = available ? '' : (lang === 'id' ? 'Tidak tersedia' : 'Unavailable');

      tabsHtml += `<button ${click} ${available ? '' : 'disabled title="' + title + '"'} class="${cls}">${escapeHtml(cName)}${suffix}</button>`;
    });
    tabsContainer.innerHTML = tabsHtml;
  }

  let textExp = '';
  let benefits = [];
  let availableLang = lang;

  if (data[`explanation_${lang}`] || data[`syarah_${lang}`]) {
    textExp = data[`explanation_${lang}`] || data[`syarah_${lang}`];
    benefits = data[`benefits_${lang}`] || [];
  } else if (lang === 'id' && (data['explanation_en'] || data['syarah_en'])) {
    textExp = data['explanation_en'] || data['syarah_en'];
    benefits = data['benefits_en'] || [];
    availableLang = 'en';
  } else if (data['syarah_ar']) {
    textExp = data['syarah_ar'];
    availableLang = 'ar';
  } else if (data['explanation_en'] || data['syarah_en']) {
    textExp = data['explanation_en'] || data['syarah_en'];
    benefits = data['benefits_en'] || [];
    availableLang = 'en';
  }

  if (hasSyarahText(data, lang)) {
    availableLang = lang;
    textExp = data[`explanation_${lang}`] || data[`syarah_${lang}`] || textExp;
    benefits = data[`benefits_${lang}`] || benefits;
  }
  let unavailableNotice = '';
  if (langSelect) {
    for (const opt of langSelect.options) {
      const available = hasSyarahText(data, opt.value);
      opt.disabled = !available;
      const label = opt.value === 'id' ? 'Bahasa Indonesia'
        : (opt.value === 'en' ? 'English' : 'العربية');
      const flag = opt.value === 'id' ? '🇮🇩' : (opt.value === 'en' ? '🇬🇧' : '🇸🇦');
      opt.text = `${flag} ${label}` + (available ? '' : (lang === 'id' ? ' — tidak tersedia' : ' — unavailable'));
    }
    if (!hasSyarahText(data, lang)) {
      const fallback = ['id', 'en', 'ar'].find(l => hasSyarahText(data, l));
      if (fallback) {
        window.activeSyarahLang = fallback;
        langSelect.value = fallback;
        const from = lang === 'id' ? 'Bahasa Indonesia' : (lang === 'en' ? 'English' : 'العربية');
        const to = fallback === 'id' ? 'Bahasa Indonesia' : (fallback === 'en' ? 'English' : 'العربية');
        unavailableNotice = (lang === 'id')
          ? `Syarah ${from} tidak tersedia untuk sumber ini. Menampilkan ${to}.`
          : `Commentary in ${from} is not available for this source. Showing ${to}.`;
      }
    }
  }
  if (langSelect && langSelect.value !== availableLang && !unavailableNotice) {
    langSelect.value = availableLang;
  }

  if (!textExp) {
    textExp = lang === 'id' ? '<span class="text-outline dark:text-gray-400 italic">Syarah (Penjelasan Hadits) belum tersedia untuk hadits ini dalam bahasa ini.</span>' : '<span class="text-outline dark:text-gray-400 italic">Syarah (Commentary) is not yet available for this Hadith in this language.</span>';
  }

  if (unavailableNotice) {
    textExp = `<div data-ignore-copy="true" class="mb-3 text-xs flex items-center gap-2 bg-yellow-500/10 text-yellow-700 dark:text-yellow-500 p-2.5 rounded border border-yellow-500/30"><span class="material-symbols-outlined text-[16px]">info</span><span>${escapeHtml(unavailableNotice)}</span></div>` + textExp;
  }
  // A sharh passage without its volume and page is not a citation. The Muse
  // editions carry both; print them under the text.
  let citationHtml = '';
  if (data.origin === 'muse') {
    const title = data.source_title_full || data.source_name_en || '';
    const bits = [];
    if (title) bits.push(title);
    if (data.syarah_vol) bits.push((lang === 'id' ? 'jil. ' : 'vol. ') + data.syarah_vol);
    if (data.syarah_page) bits.push((lang === 'id' ? 'hlm. ' : 'p. ') + data.syarah_page);
    const label = escapeHtml(bits.filter(Boolean).join(' · '));
    const link = data.syarah_url
      ? ` · <a href="${escapeHtml(String(data.syarah_url))}" target="_blank" rel="noopener" class="underline">turath.io</a>`
      : '';
    if (label) {
      citationHtml = `<div data-ignore-copy="true" class="mt-3 text-xs text-outline dark:text-gray-400">${label}${link}</div>`;
    }
    // The matched row holds the first page of the passage. syarah_pages_index
    // gives the whole span; the remaining pages are one Range read from
    // syarah/<edition>/syarah_passages.ndjson.
    if (data.syarah_edition) citationHtml += syarahFullBlock(data, lang);
  }
  if (expText) expText.innerHTML = textExp + citationHtml;

  if (benefitsList) {
    if (benefits && benefits.length > 0) {
      benefitsList.parentElement.style.display = 'flex';
      benefitsList.innerHTML = benefits.map(b => `<li>${escapeHtml(String(b).replace(/^\d+[\-\.]\s*/, ''))}</li>`).join('');
    } else {
      benefitsList.parentElement.style.display = 'none';
    }
  }

  if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
}

window.switchSyarahSource = function(idx) {
  const next = (window.activeSyarahData || [])[parseInt(idx) || 0];
  if (!next || !hasAnySyarahText(next)) return;
  window.activeSyarahIndex = parseInt(idx) || 0;
  renderSyarahUI();
};

/** Cache key for one expanded commentary span. */
function syarahFullKey(data) {
  return `${data.syarah_edition}:${data.syarah_pages_index}`;
}

/**
 * Expander for a commentary that runs past its first page. Returns the cached
 * pages when they have been read, otherwise the control that reads them.
 */
function syarahFullBlock(data, lang) {
  if (!data || !data.syarah_edition) return '';
  const m = String(data.syarah_pages_index || '').match(/^(\d+)\s*-\s*(\d+)$/);
  if (!m) return '';
  const remaining = parseInt(m[2], 10) - parseInt(m[1], 10);
  if (remaining < 1) return '';
  const key = syarahFullKey(data);
  const cache = window._syarahFullPages || {};
  if (cache[key]) return cache[key];
  const busy = window._syarahFullBusy === key;
  const label = busy
    ? (lang === 'id' ? 'Memuat halaman berikutnya…' : 'Loading the next pages…')
    : (lang === 'id'
      ? (remaining === 1 ? 'Baca halaman berikutnya' : `Baca ${remaining} halaman berikutnya`)
      : (remaining === 1 ? 'Read the next page' : `Read the next ${remaining} pages`));
  return `<div data-ignore-copy="true" class="mt-2"><button type="button"${busy ? ' disabled' : ''} onclick="window.expandSyarahPages()" class="text-xs font-semibold text-primary dark:text-[#10b981] underline disabled:opacity-50">${escapeHtml(label)}</button></div>`;
}

window.expandSyarahPages = async function () {
  const data = (window.activeSyarahData || [])[window.activeSyarahIndex || 0];
  if (!data || !data.syarah_edition) return;
  const key = syarahFullKey(data);
  window._syarahFullPages = window._syarahFullPages || {};
  if (window._syarahFullPages[key]) return;
  const m = String(data.syarah_pages_index || '').match(/^(\d+)\s*-\s*(\d+)$/);
  if (!m) return;
  window._syarahFullBusy = key;
  renderSyarahUI();
  const from = parseInt(m[1], 10) + 1;
  const to = parseInt(m[2], 10);
  let pages = [];
  try {
    pages = await window.HadeethAPI.getSyarahPages(data.syarah_edition, from, to);
  } catch (e) { pages = []; }
  window._syarahFullBusy = null;
  const lang = window.activeSyarahLang || 'en';
  if (!pages.length) {
    window._syarahFullPages[key] = `<div data-ignore-copy="true" class="mt-2 text-xs italic text-outline dark:text-gray-400">${escapeHtml(lang === 'id' ? 'Halaman berikutnya tidak dapat dimuat.' : 'The next pages could not be loaded.')}</div>`;
  } else {
    const body = pages.map(p => {
      const bits = [];
      if (p.vol_label) bits.push((lang === 'id' ? 'jil. ' : 'vol. ') + p.vol_label);
      if (p.page_printed) bits.push((lang === 'id' ? 'hlm. ' : 'p. ') + p.page_printed);
      const head = bits.length
        ? `<div data-ignore-copy="true" class="mb-1 text-[11px] text-outline dark:text-gray-500">${escapeHtml(bits.join(' · '))}</div>`
        : '';
      return `<div class="mt-3">${head}<div dir="rtl" class="whitespace-pre-line text-right leading-relaxed">${escapeHtml(String(p.text_ar || ''))}</div></div>`;
    }).join('');
    window._syarahFullPages[key] = `<div class="mt-4 border-t border-outline/20 pt-3 dark:border-gray-700/60">${body}</div>`;
  }
  renderSyarahUI();
};

async function loadHadithSyarah(bookId, hadithNum) {
  const hadithId = `${bookId}_${hadithNum}`;
  let commentariesArray = [];

  // Default Syarah language to current active site language (id or en)
  const currentSiteLang = (window.LangSystem && window.LangSystem.get()) ? window.LangSystem.get() : ((window.LangSystem && window.LangSystem.isIdMode()) ? 'id' : 'en');
  window.activeSyarahLang = currentSiteLang;

  try {
    let resolvedHadithId = hadithNum;
    try {
       resolvedHadithId = await window.HadeethAPI.getPrimaryAnchorId(bookId, hadithNum);
    } catch (e) {}

    commentariesArray = await window.HadeethAPI.getCommentaries(bookId, resolvedHadithId);
  } catch (e) {}

  if (!commentariesArray || commentariesArray.length === 0) {
    if (typeof process !== 'undefined' && process.versions && process.versions.node) {
      try {
        const fs = require('fs');
        const path = require('path');
        const fp = path.resolve(process.cwd(), 'data', 'commentaries', `${bookId}_${hadithNum}.json`);
        if (fs.existsSync(fp)) {
          commentariesArray.push(JSON.parse(fs.readFileSync(fp, 'utf8')));
        }
      } catch (e) {}
    }
  }

  window.activeSyarahData = commentariesArray;
  renderSyarahUI();

  // Listen for global site language changes and sync Syarah default language
  if (!window._syarahLangListenerAttached) {
    window._syarahLangListenerAttached = true;
    window.addEventListener('hadeeth_lang_change', (e) => {
      const newLang = (e && e.detail) ? e.detail : (window.LangSystem ? window.LangSystem.get() : 'id');
      window.activeSyarahLang = newLang;
      renderSyarahUI();
    });
  }
}



async function loadProfileDetail() {
  const params = new URLSearchParams(window.location.search);
  const rawiIdRaw = params.get('id') || params.get('name') || 'rawi_abu_hurairah';
  
  let rawiId = rawiIdRaw;
  if (rawiId.startsWith('rawi_')) {
     const p = rawiId.split('_')[1];
     if (!isNaN(parseInt(p))) rawiId = p;
  }
  if (!isNaN(parseInt(rawiIdRaw))) rawiId = rawiIdRaw;

  const rawisDict = await window.HadeethAPI.getActiveRawis();
  const rawiData = rawisDict[rawiId] || await window.HadeethAPI.getRawiProfile(rawiId);

  const nameEnEl = document.getElementById('profile-header-name-en');
  const nameIdEl = document.getElementById('profile-header-name-id');
  const gradeEl = document.getElementById('profile-header-grade');

  if (nameEnEl && rawiData) nameEnEl.innerText = rawiData.en || rawiData.name_en || 'Transmitter';
  if (nameIdEl && rawiData) nameIdEl.innerText = rawiData.id || rawiData.name_ar || rawiData.name_en || 'Perawi';
  if (gradeEl && rawiData) gradeEl.innerText = rawiData.grade || 'Unknown';
}


async function loadTopicHadiths() {
  const container = document.getElementById('topic-hadith-cards-container');
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const bookId = params.get('book') || 'bukhari';
  const topicId = params.get('topic') || '1';

  const bookNames = {
    bukhari: 'Sahih al-Bukhari',
    nawawi: 'Forty Nawawi',
    muslim: 'Sahih Muslim',
    abudawud: 'Sunan Abu Dawood',
    tirmidhi: "Jami' al-Tirmidhi",
    nasai: "Sunan an-Nasa'i",
    ibnmajah: 'Sunan Ibn Majah',
    malik: 'Muwatta Malik',
    ahmad: 'Musnad Ahmad',
    darimi: 'Sunan ad-Darimi'
  };
  const bookName = bookNames[bookId.toLowerCase()] || bookId.toUpperCase();

  const pageSizeSelect = document.getElementById('page-size-select');
  const prevBtn = document.getElementById('prev-page-btn');
  const nextBtn = document.getElementById('next-page-btn');
  const pageIndicator = document.getElementById('page-indicator');
  const langSelect = document.getElementById('default-lang-select');
  
  if (langSelect && !langSelect.hasAttribute('data-synced-initially')) {
    langSelect.value = LangSystem.get() === 'id' ? 'id' : 'en';
    langSelect.setAttribute('data-synced-initially', 'true');
  }

  // Load Topic Metadata
  let topicNameEn = '';
  let topicNameId = '';
  try {
      const topics = await window.HadeethAPI.getTopics();
      const topic = topics.find(t => t.id == topicId);
      if (topic) {
          topicNameEn = topic.name_en;
          topicNameId = topic.name_id;
      }
  } catch (e) {}

  document.querySelector('[data-list-breadcrumb-book]').innerText = bookName;
  document.querySelector('[data-list-breadcrumb-book]').href = `topics-in-kitab.html?topic=${topicId}`;
  
  const bcEn = document.querySelector('[data-list-breadcrumb-current-en]');
  const bcId = document.querySelector('[data-list-breadcrumb-current-id]');
  if (bcEn) bcEn.innerText = topicNameEn;
  if (bcId) bcId.innerText = topicNameId;

  document.querySelector('[data-list-book-badge]').innerText = bookName;
  const chMetaEn = document.querySelector('[data-list-chapter-meta-en]');
  const chMetaId = document.querySelector('[data-list-chapter-meta-id]');
  if (chMetaEn) chMetaEn.innerText = `Topic: ${topicNameEn}`;
  if (chMetaId) chMetaId.innerText = `Topik: ${topicNameId}`;

  const countMetaEn = document.querySelector('[data-list-count-meta-en]');
  const countMetaId = document.querySelector('[data-list-count-meta-id]');
  
  document.querySelector('[data-list-chapter-title-en]').innerText = topicNameEn;
  document.querySelector('[data-list-chapter-title-id]').innerText = topicNameId;
  document.querySelector('[data-list-chapter-title-ar]').innerText = '';


  let allHadithIds = [];
  let filteredHadithIds = [];
  let searchResultItems = null;
  let currentPage = 1;
  let pageSize = parseInt(pageSizeSelect ? pageSizeSelect.value : '10') || 10;
  let currentLang = langSelect ? langSelect.value : 'id';

  try {
    if (window.HadeethAPI && typeof window.HadeethAPI.getTopicHadithIds === 'function') {
      allHadithIds = await window.HadeethAPI.getTopicHadithIds(topicId, bookId);
    } else {
      const idxData = await window.HadeethAPI.getTopicIndex();
      allHadithIds = (idxData.topics && idxData.topics[String(topicId)] && idxData.topics[String(topicId)].books && idxData.topics[String(topicId)].books[bookId.toLowerCase()]) || [];
    }
    filteredHadithIds = [...allHadithIds];
  } catch (e) {
    console.error('Failed to load topic data:', e);
    container.innerHTML = '<div class="p-6 text-red-500">Error loading topic data. Please refresh.</div>';
    return;
  }

  if (countMetaEn) countMetaEn.innerText = filteredHadithIds.length + ' Hadiths found in ' + bookName + ' for topic ' + topicNameEn;
  if (countMetaId) countMetaId.innerText = filteredHadithIds.length + ' Hadits ditemukan dalam ' + bookName + ' untuk topik ' + topicNameId;

  function buildTopicCard(item) {
    const num = window.HadeethAPI.hadithNumberOf(item, (typeof activeDataset !== 'undefined') ? window.HadeethAPI.datasetPrefix(activeDataset) : 'fawaz');
    let arText = item.text_ar || '';
    if (!arText && item.translations && item.translations.ar && item.translations.ar.length > 0) arText = item.translations.ar[0].text;
    let enText = item.text_en || '';
    if (!enText && item.translations && item.translations.en && item.translations.en.length > 0) enText = item.translations.en[0].text;
    let idTextRaw = item.text_id || '';
    let idLinkText = item.id_link_text || '';
    let enLinkText = item.en_link_text || '';
    let idText = idTextRaw;
    if (typeof idText === 'string' && idText.startsWith('[IDLINKED:')) {
        const m = idText.match(/^\[IDLINKED:([^\]]+)\](.*)$/s);
        if (m) {
            idLinkText = `[Linked from Lidwa #${m[1]}]`;
            idText = m[2];
        }
    }
    if (!idText && item.translations && item.translations.id && item.translations.id.length > 0) idText = item.translations.id[0].text;

    let gradeEn = item.grade || item.grade_en || '';
    if (!gradeEn && item.gradings && item.gradings.length > 0) gradeEn = item.gradings[0].grade;
    const gradeId = item.grade_id || gradeEn;
    const detailLink = 'hadith.html?book=' + bookId + '&id=' + num;

    const idUnavailable = '<em class="text-outline dark:text-gray-500">Terjemahan Indonesia tidak tersedia.</em>';
    const enUnavailable = '<em class="text-outline dark:text-gray-500">English translation unavailable.</em>';

    let displayText = '';
    if (currentLang === 'id') {
      displayText = '<div class="flex flex-col gap-2 pt-2 border-t border-outline-variant/10 dark:border-[#334155]">'
        + '<p class=\"text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed\"><strong class=\"text-xs text-secondary dark:text-[#10b981] block mb-1\">Terjemahan Indonesia:</strong>' + (idLinkText ? `<span class='block mb-2 text-xs text-blue-500 font-semibold'>${escapeHtml(idLinkText)}</span>` : '') + (idText ? (typeof TafseerLinker !== 'undefined' ? TafseerLinker.parse(escapeHtml(idText)) : escapeHtml(idText)) : idUnavailable) + '</p>'
        + '</div>';
    } else if (currentLang === 'en') {
      displayText = '<div class="flex flex-col gap-2 pt-2 border-t border-outline-variant/10 dark:border-[#334155]">'
        + '<p class="text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed"><strong class="text-xs text-sunan-emerald dark:text-[#10b981] block mb-1">English Translation:</strong>' + (enLinkText ? `<span class='block mb-2 text-xs text-amber-500 font-semibold'>${escapeHtml(enLinkText)}</span>` : '') + (enText || enUnavailable) + '</p>'
        + '</div>';
    } else {
      displayText = '<div class="flex flex-col gap-2 pt-2 border-t border-outline-variant/10 dark:border-[#334155]">'
        + '<p class=\"text-sm text-on-surface-variant dark:text-gray-300 leading-relaxed\"><strong class=\"text-xs text-secondary dark:text-[#10b981] block mb-1\">Terjemahan Indonesia:</strong>' + (idLinkText ? `<span class='block mb-2 text-xs text-blue-500 font-semibold'>${escapeHtml(idLinkText)}</span>` : '') + (idText ? (typeof TafseerLinker !== 'undefined' ? TafseerLinker.parse(escapeHtml(idText)) : escapeHtml(idText)) : idUnavailable) + '</p>'
        + '<p class=\"text-xs text-outline dark:text-gray-400 leading-relaxed\"><strong class=\"text-xs text-sunan-emerald dark:text-[#10b981] block mb-1\">English Translation:</strong>' + (enLinkText ? `<span class='block mb-2 text-xs text-amber-500 font-semibold'>${escapeHtml(enLinkText)}</span>` : '') + (enText ? (typeof TafseerLinker !== 'undefined' ? TafseerLinker.parse(escapeHtml(enText)) : escapeHtml(enText)) : enUnavailable) + '</p>'
        + '</div>';
    }

    return '<div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/30 dark:border-[#334155] rounded-xl p-6 flex flex-col gap-4 shadow-sm hover:border-secondary/40 transition-all">'
      + '<div class="flex justify-between items-center border-b border-outline-variant/20 dark:border-[#334155] pb-3">'
      + '<div class="flex items-center gap-2">'
      + '<span class="bg-primary dark:bg-[#10b981] text-white dark:text-black text-xs font-bold px-2.5 py-0.5 rounded uppercase">' + escapeHtml(bookName) + ' #' + num + '</span>'
      + '<span class="bg-sunan-emerald/10 text-sunan-emerald dark:text-[#10b981] text-xs font-semibold px-2.5 py-0.5 rounded"><span data-lang-en>' + escapeHtml(gradeEn) + '</span><span data-lang-id style="display:none">' + escapeHtml(gradeId) + '</span></span>'
      + '</div>'
      + '<button data-copy-hadith data-copy-share-btn data-hadith-title="' + escapeHtml(bookName) + ' #' + num + '" data-copy-hadith-ar="' + escapeHtml(arText) + '" data-copy-hadith-text-id="' + escapeHtml(idText) + '" data-copy-hadith-text-en="' + escapeHtml(enText) + '" class="btn-copy-share text-xs font-semibold px-2.5 py-1 rounded border border-outline-variant/40 dark:border-[#334155] text-primary dark:text-white hover:bg-surface-container-low dark:hover:bg-[#334155] transition-all flex items-center gap-1.5 cursor-pointer"><span class="material-symbols-outlined text-[14px]">share</span><span data-lang-en>Copy / Share</span><span data-lang-id>Salin / Bagikan</span></button>'
      + '</div>'
      + '<div class="hadith-text-container relative">'
      + '<div class="hadith-text-inner transition-all duration-300 overflow-hidden" style="max-height: 380px;">'
      + (arText ? '<p class="font-arabic-body text-2xl text-primary dark:text-white text-right leading-loose" dir="rtl">' + escapeHtml(arText) + '</p>' : '')
      + displayText
      + '</div>'
      + '<div class="read-more-overlay absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-surface dark:from-[#1e293b] to-transparent pointer-events-none hidden"></div>'
      + '<button class="read-more-btn hidden text-secondary dark:text-[#10b981] font-semibold text-xs mt-2 hover:underline flex items-center gap-1 cursor-pointer"><span data-lang-en>Read more</span><span data-lang-id>Selengkapnya</span> <span class="material-symbols-outlined text-[14px]">expand_more</span></button>'
      + '</div>'
      + '<div class="flex justify-between items-center pt-3 border-t border-outline-variant/10 dark:border-[#334155] text-xs">'
      + '<a href="sanad.html?book=' + bookId + '&id=' + num + '" class="text-secondary dark:text-[#10b981] font-semibold hover:underline flex items-center gap-1"><span class="material-symbols-outlined text-sm">account_tree</span><span data-lang-en>Inspect Sanad Chain</span><span data-lang-id>Telusuri Sanad</span></a>'
      + '<a href="' + detailLink + '" class="text-outline dark:text-gray-400 hover:text-primary dark:hover:text-white transition-colors"><span data-lang-en>Full Hadith &amp; Commentary &rarr;</span><span data-lang-id>Hadits Selengkapnya &amp; Pensyarahan &rarr;</span></a>'
      + '</div></div>';
  }

  async function enrichTopicEnglish(items) {
    if (!Array.isArray(items) || items.length === 0 || !window.HadeethAPI) return;
    const need = items.filter(x => !x.text_en && !(x.translations && x.translations.en && x.translations.en.length));
    if (need.length === 0) return;
    // ahmad and darimi have no eng-<book> edition in the R2 catalogue.
    if (bookId === 'ahmad' || bookId === 'darimi') return;

    const baseUrl = window.HadeethAPI.dataUrl;
    const cacheKey = '__topicLinkGraph_' + bookId;
    if (window[cacheKey] === undefined) {
      window[cacheKey] = null;
      try {
        const graph = await window.HadeethAPI.getLinks(bookId);
        if (graph) window[cacheKey] = graph;
      } catch (e) { window[cacheKey] = null; }
    }
    const graph = window[cacheKey];
    if (!graph || !graph.fawaz_to_lidwa) return;

    const lidwaToFawaz = {};
    Object.keys(graph.fawaz_to_lidwa).forEach(f => {
      const lidwa = String(graph.fawaz_to_lidwa[f]);
      if (!(lidwa in lidwaToFawaz)) lidwaToFawaz[lidwa] = f;
    });

    const enCache = window.__topicEnCache || (window.__topicEnCache = new Map());
    await Promise.all(need.map(async item => {
      const lidwaNum = String(window.HadeethAPI.hadithNumberOf(item, 'lidwa'));
      const fawazNum = lidwaToFawaz[lidwaNum];
      if (!fawazNum) return;
      const key = bookId + ':' + fawazNum;
      let txt = enCache.get(key);
      if (txt === undefined) {
        try { txt = await window.HadeethAPI.getEditionText('eng', bookId, fawazNum); }
        catch (e) { txt = null; }
        enCache.set(key, txt || '');
      }
      if (txt) {
        item.text_en = txt;
        item.en_link_text = '[Terjemahan EN: Fawazahmed #' + fawazNum + ']';
      }
    }));
  }

  async function updateTopicPaginationUI() {
    let totalItems = searchResultItems !== null ? searchResultItems.length : filteredHadithIds.length;
    const totalPages = Math.ceil(totalItems / pageSize) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    const startIdx = (currentPage - 1) * pageSize;
    const endIdx = Math.min(startIdx + pageSize, totalItems);

    let pageData = [];
    if (searchResultItems !== null) {
      pageData = searchResultItems.slice(startIdx, endIdx);
    } else {
      const pageIds = filteredHadithIds.slice(startIdx, endIdx);
      if (pageIds.length > 0) {
        container.innerHTML = '<div class="flex items-center justify-center py-12 text-outline"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mr-3"></div><span>Loading hadiths from NDJSON...</span></div>';
        pageData = await window.HadeethAPI.getHadithsBatch(bookId, pageIds, 'lidwa');
        await enrichTopicEnglish(pageData);
      }
    }

    let html = '';
    if (pageData.length === 0) {
      html = '<div class="bg-surface dark:bg-[#1e293b] p-8 text-center rounded-xl border border-outline-variant/30 text-on-surface-variant dark:text-gray-400"><span class="material-symbols-outlined text-4xl mb-3 opacity-50 block">search_off</span>No ahadith found for this topic.</div>';
    } else {
      pageData.forEach(item => { html += buildTopicCard(item); });
    }

    container.innerHTML = html;
    if (window.LangSystem) window.LangSystem.apply(window.LangSystem.get());
    if (window.setupReadMore) window.setupReadMore();

    if (pageIndicator) {
      const isId = (window.LangSystem && window.LangSystem.isIdMode());
      pageIndicator.innerText = isId
        ? 'Menampilkan ' + (startIdx + (totalItems > 0 ? 1 : 0)) + '-' + endIdx + ' dari ' + totalItems + ' Hadits (Hal ' + currentPage + ' dari ' + totalPages + ')'
        : 'Showing ' + (startIdx + (totalItems > 0 ? 1 : 0)) + '-' + endIdx + ' of ' + totalItems + ' Ahadith (Page ' + currentPage + ' of ' + totalPages + ')';
    }
    if (prevBtn) prevBtn.disabled = (currentPage <= 1);
    if (nextBtn) nextBtn.disabled = (currentPage >= totalPages);
    const jumpInput = document.getElementById('jump-page-input');
    if (jumpInput) { jumpInput.min = 1; jumpInput.max = totalPages; jumpInput.value = currentPage; jumpInput.placeholder = currentPage; }
  }

  // Sync with Translation dropdown
  if (langSelect) {
    langSelect.addEventListener('change', function(e) {
      currentLang = e.target.value;
      currentPage = 1;
      updateTopicPaginationUI();
    });
  }

  // Sync with global EN/ID header toggle
  if (!window._topicHadithLangListenerAttached) {
    window._topicHadithLangListenerAttached = true;
    window.addEventListener('hadeeth_lang_change', function() {
      var sel = document.getElementById('default-lang-select');
      if (sel) {
        var newLang = (window.LangSystem && window.LangSystem.get() === 'id') ? 'id' : 'en';
        sel.value = newLang;
        currentLang = newLang;
        currentPage = 1;
        updateTopicPaginationUI();
      }
    });
  }

  if (pageSizeSelect) {
    pageSizeSelect.addEventListener('change', function(e) { pageSize = parseInt(e.target.value) || 10; currentPage = 1; updateTopicPaginationUI(); });
  }
  if (prevBtn) {
    prevBtn.addEventListener('click', function() { if (currentPage > 1) { currentPage--; updateTopicPaginationUI(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', function() { var tot = Math.ceil((searchResultItems !== null ? searchResultItems.length : filteredHadithIds.length) / pageSize) || 1; if (currentPage < tot) { currentPage++; updateTopicPaginationUI(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  }
  var jumpBtn = document.getElementById('jump-page-btn');
  if (jumpBtn) {
    jumpBtn.addEventListener('click', function() {
      var val = parseInt(document.getElementById('jump-page-input') && document.getElementById('jump-page-input').value);
      var tot = Math.ceil((searchResultItems !== null ? searchResultItems.length : filteredHadithIds.length) / pageSize) || 1;
      if (val >= 1 && val <= tot) { currentPage = val; updateTopicPaginationUI(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    });
  }

    var searchInput = document.getElementById('topic-search-input');
  var searchBtn = document.getElementById('topic-search-btn');
  
  async function executeTopicSearch() {
    const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
    if (!q) {
      searchResultItems = null;
      filteredHadithIds = [...allHadithIds];
    } else {
      const num = parseInt(q);
      if (!isNaN(num) && String(num) === q) {
        searchResultItems = null;
        filteredHadithIds = allHadithIds.filter(id => String(id) === q || String(id).includes(q));
      } else {
        container.innerHTML = '<div class="flex items-center justify-center py-12 text-outline"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mr-3"></div><span>Searching topic ahadith...</span></div>';
        const rawResults = await window.HadeethAPI.search(q, bookId, 50);
        const topicSet = new Set(allHadithIds.map(id => String(id)));
        searchResultItems = rawResults.filter(r => {
          const rId = String(r.id || r.hadith_number || '');
          return topicSet.has(rId);
        });
      }
    }
    currentPage = 1;
    await updateTopicPaginationUI();
  }

  if (searchBtn) {
      searchBtn.addEventListener('click', executeTopicSearch);
  }
  if (searchInput) {
      searchInput.addEventListener('keypress', function(e) {
          if (e.key === 'Enter') executeTopicSearch();
      });
  }

  updateTopicPaginationUI();
}

window.inspectAlignment = async function(bookId, source, hid) {
    Swal.fire({
        title: 'Verifying Alignment...',
        text: 'Fetching the native Arabic text attached to this translation...',
        allowOutsideClick: false,
        didOpen: () => { Swal.showLoading(); }
    });
    
    try {
        let nativeArabic = "";
        let sourceName = "";
        
        if (source === 'lidwa_id' || source === 'lidwa' || source === 'lidwa_en') {
            sourceName = "Lidwa Native Dataset";
            const lidwaData = await window.HadeethAPI.getHadith(bookId, hid, 'lidwa');
            if (lidwaData) {
                nativeArabic = lidwaData.text_ar || lidwaData.text_id || "No Arabic text found in Lidwa source.";
            }
        } else if (source === 'ab') {
            sourceName = "AhmedBaset Dataset";
            const abData = await window.HadeethAPI.getHadith(bookId, hid, 'ab');
            if (abData) {
                nativeArabic = abData.text_ar || abData.text_en || "No text found.";
            }
        } else {
            sourceName = "Fawazahmed Base Dataset";
            const ara = await window.HadeethAPI.getEdition('ara', bookId);
            if (ara && ara.hadiths) {
                const h = ara.hadiths.find(x => String(x.hadithnumber || x.id) === String(hid));
                if (h) nativeArabic = h.text;
            }
        }
        
        if (!nativeArabic) {
            Swal.fire('Not Found', `Could not load the native Arabic text for ID #${hid} from ${sourceName}.`, 'error');
            return;
        }
        
        Swal.fire({
            title: 'Translation Source Alignment',
            html: `
                <div class="text-left text-sm mb-4 text-gray-700 dark:text-gray-300">
                    This translation was pulled from <b>${sourceName} (ID: ${hid})</b>.<br/><br/>
                    Because translations are often padded or numbered differently (e.g. skipping the Muqaddimah), they can sometimes desync from the main Arabic text.<br/><br/>
                    <b>Compare the original Arabic text below with the main page:</b>
                </div>
                <div class="p-4 bg-gray-100 dark:bg-gray-800 rounded border border-gray-300 dark:border-gray-700 max-h-64 overflow-y-auto">
                    <p class="font-arabic text-2xl leading-loose text-right" dir="rtl">${nativeArabic}</p>
                </div>
            `,
            width: '700px',
            confirmButtonText: 'Close'
        });
    } catch(e) {
        Swal.fire('Error', 'Failed to fetch native text.', 'error');
    }
};

// ── Narrator corrections (id-keyed) ─────────────────────────────────────────
// js/rawi_overrides.js is generated by scripts/build_rawi_overrides.py from the
// live roster. Every entry is keyed on the exact record id: no name matching,
// because a substring rule is what renamed hundreds of unrelated men earlier in
// this layer's history.
window.applyRawiOverrides = function (list) {
  var ov = window.RAWI_OVERRIDES;
  if (!ov || !Array.isArray(list)) return list || [];
  var hidden = {};
  Object.keys(ov.hide || {}).forEach(function (k) { hidden[k] = true; });
  Object.keys(ov.merge || {}).forEach(function (k) { hidden[k] = true; });
  var out = [];
  list.forEach(function (r) {
    if (!r) return;
    var keys = [String(r.id || '')];
    if (keys[0].indexOf('rawi_') === 0) keys.push(keys[0].slice(5));
    else if (keys[0]) keys.push('rawi_' + keys[0]);
    if (keys.some(function (k) { return hidden[k]; })) return;
    keys.forEach(function (k) {
      if (ov.ar && ov.ar[k]) r.name_ar = ov.ar[k][0];
      // A placeholder has no person behind it, so it gets no Arabic — its own
      // `ar` field holds the Indonesian label, which must not be shown as if
      // it were the Arabic name. Clear it instead.
      if (ov.transparent && ov.transparent[k]) r.name_ar = '';
      // name: a Lidwa placeholder label ("Nama tidak diketahui") or a curated
      // display name. Set both fields the card reads so the label shows in
      // either language mode.
      if (ov.name && ov.name[k]) { r.name_en = ov.name[k]; r.name_id = ov.name[k]; }
      // cleanup: punctuation only. Apply it to a field only when that field is
      // the same name as the cleaned value once spacing/punctuation is
      // ignored — so a genuine rename can never land here, and the Indonesian
      // field is left alone when it differs from the Latin one.
      if (ov.cleanup && ov.cleanup[k]) {
        var norm = function (s) { return String(s || '').replace(/[\s(;]/g, ''); };
        var want = norm(ov.cleanup[k]);
        ['name_en', 'name_id'].forEach(function (f) {
          if (typeof r[f] === 'string' && norm(r[f]) === want && r[f] !== ov.cleanup[k]) {
            r[f] = ov.cleanup[k];
          }
        });
      }
    });
    // A folded record hands its link count to the keeper, so the card's total
    // stays true. The keeper keeps its own name — never a synthesised one.
    keys.forEach(function (k) {
      var m = ov.merge && ov.merge[k];
      if (m && m.into) {
        var keep = list.find(function (x) {
          return x && String(x.id || '').replace(/^rawi_/, '') === String(m.into).replace(/^rawi_/, '');
        });
        if (keep) {
          if (!keep.merged_from) keep.merged_from = [];
          keep.merged_from.push({ id: r.id, count: m.links || 0, confidence: m.confidence });
        }
      }
    });
    out.push(r);
  });
  return out;
};
