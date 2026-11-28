// ===== STATE & STORAGE =====
const STORAGE_KEY = 'manhwa_pro_v1';

const defaultState = {
  settings: {
    apiKey: '',
    model: 'openrouter/free',
    visionModel: 'google/gemma-4-31b:free',
    blacklist: 'نهاية مفتوحة، أعمال ملغاة، حريم مبالغ فيه'
  },
  library: {},
  top10: [],
  chatHistory: []
};

let state = loadState();
let currentType = 'MANHWA';
let currentLibTab = 'reading';
let currentExplorePage = 1;
let selectedCategories = []; // Array of { id, label, genre?, tag?, isAdult? }
let finderImageBase64 = null;
const liveChapterCache = new Map();
const synopsisCache = new Map();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaultState);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(defaultState),
      ...parsed,
      settings: { ...defaultState.settings, ...(parsed.settings || {}) }
    };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

// ===== SIDEBAR CATEGORIES DATA =====
const SIDEBAR_GENRES = [
  { id: 'g-Action', label: '⚔️ أكشن', genre: 'Action' },
  { id: 'g-Romance', label: '💕 رومانسي', genre: 'Romance' },
  { id: 'g-Fantasy', label: '🧙‍♂️ فانتازيا', genre: 'Fantasy' },
  { id: 'g-Adventure', label: '🗺️ مغامرات', genre: 'Adventure' },
  { id: 'g-Comedy', label: '😂 كوميديا', genre: 'Comedy' },
  { id: 'g-Drama', label: '🎭 دراما', genre: 'Drama' },
  { id: 'g-Psychological', label: '🧠 نفسي', genre: 'Psychological' },
  { id: 'g-Mystery', label: '🔍 غموض', genre: 'Mystery' },
  { id: 'g-Horror', label: '👻 رعب', genre: 'Horror' },
  { id: 'g-Thriller', label: '⚡ إثارة', genre: 'Thriller' },
  { id: 'g-Sports', label: '⚽ رياضي', genre: 'Sports' },
  { id: 'g-SciFi', label: '🚀 خيال علمي', genre: 'Sci-Fi' },
  { id: 'g-Supernatural', label: '👁️ خارق للطبيعة', genre: 'Supernatural' },
  { id: 'g-SliceOfLife', label: '☕ شريحة من الحياة', genre: 'Slice of Life' }
];

const SIDEBAR_TAGS = [
  { id: 't-Time', label: '⏪ عودة بالزمن', tag: 'Time Manipulation' },
  { id: 't-Isekai', label: '📖 انتقال لعالم / رواية', tag: 'Isekai' },
  { id: 't-Reincarnation', label: '🔄 تناسخ', tag: 'Reincarnation' },
  { id: 't-Villainess', label: '👑 شريرة / رواية نبلاء', tag: 'Villainess' },
  { id: 't-MartialArts', label: '🥋 موريم وفنون قتالية', tag: 'Martial Arts' },
  { id: 't-Cultivation', label: '☯️ زراعة طاقة', tag: 'Cultivation' },
  { id: 't-Dungeon', label: '🗼 زنزانات وأبراج', tag: 'Dungeon' },
  { id: 't-Games', label: '🎮 نظام وألعاب', tag: 'Video Games' },
  { id: 't-Revenge', label: '🩸 انتقام', tag: 'Revenge' },
  { id: 't-School', label: '🎓 أكاديمية ومدرسي', tag: 'School' },
  { id: 't-Politics', label: '🏰 سياسة وممالك', tag: 'Politics' },
  { id: 't-Harem', label: '💘 حريم', tag: 'Harem' }
];

const SIDEBAR_ADULT = [
  { id: 'a-Ecchi', label: '🔥 إيتشي (Ecchi)', genre: 'Ecchi', isAdult: false },
  { id: 'a-All18', label: '🔞 إيروتيك / +18 (الكل)', isAdult: true },
  { id: 'a-Romance18', label: '💋 رومانسي +18', genre: 'Romance', isAdult: true },
  { id: 'a-Drama18', label: '🌶️ دراما +18', genre: 'Drama', isAdult: true },
  { id: 'a-Hentai', label: '🔞 صريح (Hentai)', genre: 'Hentai', isAdult: true }
];

// ===== MICRO-TROPES PRESETS =====
const MICRO_TROPES = [
  { label: '📖 دخل رواية (مكان البطل)', q: 'مانهوا بطلها دخل إلى رواية وأخذ مكان البطل الأصلي أو استغل معرفته بالأحداث' },
  { label: '💍 دخل رواية (زوج/خطيب البطلة)', q: 'مانهوا بطلها انتقل داخل رواية في جسد زوج البطلة أو خطيبها المنبوذ ويغير مصيره' },
  { label: '🎭 شخصية جانبية (Extra)', q: 'مانهوا بطلها دخل رواية أو لعبة في جسد شخصية جانبية إضافية (Extra) ويصبح الأقوى بذكائه' },
  { label: '😈 جسد الشرير / الزعيم', q: 'مانهوا بطلها استيقظ في جسد الشرير أو الزعيم الأخير ويحاول النجاة أو التفوق على البطل' },
  { label: '✍️ رواية كتبها بنفسه', q: 'مانهوا بطلها انتقل داخل رواية أو عالم قام بكتابته بنفسه' },
  { label: '⏪ عودة بالزمن (Regression)', q: 'مانهوا عودة بالزمن وانتقام وتصحيح أخطاء الماضي ببطل ذكي' },
  { label: '⚔️ موريم وطوائف شياطين', q: 'مانهوا موريم وفنون قتالية وطوائف شياطين قوية وطويلة' },
  { label: '🏰 بناء مملكة وإدارة', q: 'مانهوا بناء مملكة أو إدارة أراضي وتجارة وسياسة وذكاء' },
  { label: '🗼 أبراج وزنزانات ونظام', q: 'مانهوا أبراج وبوابات وزنزانات مع نظام مستويات (System) وتطور مستمر' },
  { label: '🧠 بطل عبقري ومخطط', q: 'مانهوا أو مانغا بطلها عبقري ومخطط (Mastermind) يعتمد على الدهاء والتلاعب' },
  { label: '🎓 أكاديمية قتالية/سحرية', q: 'مانهوا أكاديمية قتالية أو سحرية فيها منافسات وتصنيفات وامتحانات' }
];

// ===== ANILIST GRAPHQL API =====
async function anilistQuery(query, variables = {}) {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ query, variables })
  });
  const json = await res.json();
  if (json.errors) throw new Error(json.errors[0]?.message || 'AniList Error');
  return json.data;
}

const MEDIA_FIELDS = `
  id
  title { romaji english native }
  coverImage { large medium }
  type
  countryOfOrigin
  status
  chapters
  episodes
  averageScore
  popularity
  genres
  isAdult
  description(asHtml: false)
  nextAiringEpisode { episode timeUntilAiring }
  recommendations(perPage: 4, sort: RATING_DESC) {
    nodes {
      mediaRecommendation {
        id
        title { romaji english }
        coverImage { medium large }
        type
        countryOfOrigin
        status
        chapters
        episodes
        averageScore
        description(asHtml: false)
      }
    }
  }
`;

async function fetchMediaDescriptionById(id) {
  try {
    const data = await anilistQuery(`query ($id: Int) { Media(id: $id) { description(asHtml: false) } }`, { id: Number(id) });
    return data?.Media?.description || '';
  } catch {
    return '';
  }
}

// ===== AUTO ARABIC SYNOPSIS TRANSLATOR =====
function cleanDescription(raw) {
  return String(raw || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function translateToArabicAuto(text) {
  const cleaned = cleanDescription(text);
  if (!cleaned) return '';
  // If already mostly Arabic, return as-is
  if (/[\u0600-\u06FF]{15,}/.test(cleaned)) return cleaned;

  const trimmed = cleaned.slice(0, 1400);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ar&dt=t&q=${encodeURIComponent(trimmed)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Translate failed');
  const data = await res.json();
  return (data?.[0] || []).map(part => part?.[0] || '').join('').trim();
}

async function loadArabicSynopsis(rawMedia) {
  const box = document.getElementById('det-synopsis');
  if (!box) return;
  const mediaId = String(rawMedia.id);

  if (synopsisCache.has(mediaId)) {
    box.textContent = synopsisCache.get(mediaId);
    return;
  }

  let desc = rawMedia.description || '';
  if (!desc && rawMedia.id) {
    desc = await fetchMediaDescriptionById(rawMedia.id);
    if (desc) rawMedia.description = desc;
  }

  const currentBox = document.getElementById('det-synopsis');
  if (!currentBox || currentBox.dataset.mediaId !== mediaId) return;

  if (!desc) {
    currentBox.textContent = 'لا تتوفر نبذة لهذا العمل حالياً.';
    return;
  }

  try {
    const ar = await translateToArabicAuto(desc);
    const finalTxt = ar || cleanDescription(desc);
    synopsisCache.set(mediaId, finalTxt);
    const latestBox = document.getElementById('det-synopsis');
    if (latestBox && latestBox.dataset.mediaId === mediaId) {
      latestBox.textContent = finalTxt;
    }
  } catch {
    const latestBox = document.getElementById('det-synopsis');
    if (latestBox && latestBox.dataset.mediaId === mediaId) {
      latestBox.textContent = cleanDescription(desc);
    }
  }
}

// ===== MULTI-CATEGORY ACTIVE BANNER =====
function renderActiveCategoryBanner() {
  const grid = document.getElementById('explore-grid');
  let bar = document.getElementById('active-cat-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'active-cat-bar';
    bar.className = 'hidden mb-3 bg-slate-900 border border-emerald-500/40 rounded-2xl p-2.5 space-y-2 text-xs';
    grid.insertAdjacentElement('beforebegin', bar);
  }

  if (!selectedCategories.length) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }

  bar.classList.remove('hidden');
  bar.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <span class="text-slate-400 font-bold text-[11px]">التصنيفات المدمجة (${selectedCategories.length}):</span>
      <button id="clear-all-cats-btn" class="bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 px-2.5 py-1 rounded-lg font-bold text-[11px] transition">✕ مسح الكل</button>
    </div>
    <div class="flex flex-wrap gap-1.5">
      ${selectedCategories.map(c => `
        <button data-remove-id="${esc(c.id)}" class="remove-cat-chip flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-extrabold border ${c.isAdult ? 'bg-rose-500/20 border-rose-500/40 text-rose-300' : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'}">
          <span>${esc(c.label)}</span>
          <span class="opacity-75">✕</span>
        </button>
      `).join('')}
    </div>
  `;

  document.getElementById('clear-all-cats-btn').onclick = () => {
    selectedCategories = [];
    syncSidebarChipsUI();
    renderActiveCategoryBanner();
    fetchExploreList(1);
  };

  bar.querySelectorAll('.remove-cat-chip').forEach(btn => {
    btn.onclick = () => {
      selectedCategories = selectedCategories.filter(c => c.id !== btn.dataset.removeId);
      syncSidebarChipsUI();
      renderActiveCategoryBanner();
      fetchExploreList(1);
    };
  });
}

function renderExplorePagination(pageInfo) {
  const grid = document.getElementById('explore-grid');
  let nav = document.getElementById('explore-pagination');
  if (!nav) {
    nav = document.createElement('div');
    nav.id = 'explore-pagination';
    nav.className = 'flex items-center justify-center gap-3 pt-4 pb-2';
    grid.insertAdjacentElement('afterend', nav);
  }

  if (!pageInfo || (pageInfo.currentPage <= 1 && !pageInfo.hasNextPage)) {
    nav.innerHTML = '';
    nav.classList.add('hidden');
    return;
  }

  nav.classList.remove('hidden');
  const cur = pageInfo.currentPage;
  const hasPrev = cur > 1;
  const hasNext = Boolean(pageInfo.hasNextPage);

  nav.innerHTML = `
    <button id="pg-prev" ${!hasPrev ? 'disabled' : ''} class="px-4 py-2 rounded-xl text-xs font-bold border ${hasPrev ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white' : 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'}">◀ السابق</button>
    <span class="bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-xl text-xs font-extrabold text-emerald-400">صفحة ${cur}</span>
    <button id="pg-next" ${!hasNext ? 'disabled' : ''} class="px-4 py-2 rounded-xl text-xs font-bold border ${hasNext ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-400 text-slate-950' : 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'}">التالي ▶</button>
  `;

  if (hasPrev) {
    document.getElementById('pg-prev').onclick = () => {
      fetchExploreList(cur - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }
  if (hasNext) {
    document.getElementById('pg-next').onclick = () => {
      fetchExploreList(cur + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }
}

async function fetchExploreList(page = 1) {
  currentExplorePage = page;
  renderActiveCategoryBanner();

  const grid = document.getElementById('explore-grid');
  const loader = document.getElementById('explore-loader');
  const nav = document.getElementById('explore-pagination');
  if (nav) nav.classList.add('hidden');
  grid.innerHTML = '';
  loader.classList.remove('hidden');

  const search = document.getElementById('explore-search').value.trim();
  const sort = document.getElementById('explore-sort').value;
  const status = document.getElementById('explore-status').value;
  const minCh = parseInt(document.getElementById('explore-min-ch').value, 10) || 0;

  const genres = [...new Set(selectedCategories.map(c => c.genre).filter(Boolean))];
  const tags = [...new Set(selectedCategories.map(c => c.tag).filter(Boolean))];
  const isAdult = selectedCategories.some(c => c.isAdult);

  const vars = {
    page: currentExplorePage,
    perPage: 24,
    sort: [search ? 'SEARCH_MATCH' : sort],
    type: currentType === 'ANIME' ? 'ANIME' : 'MANGA',
    isAdult
  };
  if (currentType === 'MANHWA') vars.country = 'KR';
  if (currentType === 'MANHUA') vars.country = 'CN';
  if (currentType === 'MANGA') vars.country = 'JP';
  if (search) vars.search = search;
  if (status) vars.status = status;
  if (minCh > 0 && currentType !== 'ANIME') vars.minCh = minCh;
  if (genres.length) vars.genres = genres;
  if (tags.length) vars.tags = tags;

  const query = `
    query ($page: Int, $perPage: Int, $sort: [MediaSort], $type: MediaType, $country: CountryCode, $search: String, $status: MediaStatus, $minCh: Int, $genres: [String], $tags: [String], $isAdult: Boolean) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(type: $type, countryOfOrigin: $country, search: $search, status: $status, chapters_greater: $minCh, genre_in: $genres, tag_in: $tags, isAdult: $isAdult, sort: $sort) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `;

  try {
    const data = await anilistQuery(query, vars);
    const list = data?.Page?.media || [];
    const pageInfo = data?.Page?.pageInfo;
    loader.classList.add('hidden');
    if (!list.length) {
      grid.innerHTML = '<div class="col-span-full text-center text-slate-400 py-8 text-sm">لا توجد نتائج تجمع كل هذه التصنيفات معاً، جرب تقليل التصنيفات.</div>';
      renderExplorePagination(null);
      return;
    }
    renderExploreCards(list, grid);
    renderExplorePagination(pageInfo);
  } catch (e) {
    loader.classList.add('hidden');
    grid.innerHTML = `<div class="col-span-full text-center text-rose-400 py-6 text-xs">تعذر الاتصال بـ AniList: ${esc(e.message)}</div>`;
    renderExplorePagination(null);
  }
}

async function searchSingleTitleOnAniList(titleName) {
  const query = `
    query ($search: String) {
      Media(search: $search) {
        ${MEDIA_FIELDS}
      }
    }
  `;
  try {
    const data = await anilistQuery(query, { search: titleName });
    return data?.Media || null;
  } catch {
    return null;
  }
}

function getDisplayTitle(m) {
  return m?.title?.english || m?.title?.romaji || m?.title?.native || m?.title || 'بدون عنوان';
}

function statusBadge(status) {
  if (status === 'FINISHED') return '<span class="bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded text-[10px]">مكتمل</span>';
  if (status === 'RELEASING') return '<span class="bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded text-[10px]">مستمر</span>';
  if (status === 'HIATUS') return '<span class="bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded text-[10px]">متوقف مؤقتاً</span>';
  if (status === 'CANCELLED') return '<span class="bg-rose-500/20 text-rose-300 px-1.5 py-0.5 rounded text-[10px]">ملغى</span>';
  return '';
}

function renderExploreCards(list, container) {
  container.innerHTML = '';
  list.forEach(m => {
    const inLib = state.library[m.id];
    const total = m.type === 'ANIME' ? m.episodes : m.chapters;
    const unit = m.type === 'ANIME' ? 'حلقة' : 'فصل';
    const card = document.createElement('div');
    card.className = 'bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col cursor-pointer hover:border-emerald-500/60 transition';
    card.innerHTML = `
      <div class="relative">
        <img src="${esc(m.coverImage?.large || m.coverImage?.medium)}" class="w-full card-cover bg-slate-800" loading="lazy" />
        ${m.averageScore ? `<span class="absolute top-2 right-2 bg-black/75 text-amber-400 font-bold text-[11px] px-2 py-0.5 rounded-lg">★ ${m.averageScore}%</span>` : ''}
        ${m.isAdult ? `<span class="absolute bottom-2 right-2 bg-rose-600/90 text-white font-extrabold text-[10px] px-1.5 py-0.5 rounded-md">+18</span>` : ''}
        ${inLib ? `<span class="absolute top-2 left-2 bg-emerald-500 text-slate-950 font-extrabold text-[10px] px-2 py-0.5 rounded-lg">بمكتبتي</span>` : ''}
      </div>
      <div class="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
        <h3 class="font-bold text-xs line-clamp-2 leading-snug text-white">${esc(getDisplayTitle(m))}</h3>
        <div class="flex items-center justify-between text-[10px] text-slate-400">
          ${statusBadge(m.status)}
          <span>${total ? `${total} ${unit}` : 'مستمر'}</span>
        </div>
      </div>
    `;
    card.onclick = () => openDetailModal(m);
    container.appendChild(card);
  });
}

// ===== SIDEBAR DRAWER (☰) WITH MULTI-FILTER =====
function syncSidebarChipsUI() {
  const drawer = document.getElementById('sidebar-drawer');
  if (!drawer) return;

  const selectedIds = new Set(selectedCategories.map(c => c.id));
  drawer.querySelectorAll('.sb-cat-chip').forEach(btn => {
    const active = selectedIds.has(btn.dataset.catId);
    const kind = btn.dataset.kind;
    if (active) {
      if (kind === 'adult') {
        btn.className = 'sb-cat-chip bg-rose-500 text-slate-950 border border-rose-400 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition';
      } else if (kind === 'tag') {
        btn.className = 'sb-cat-chip bg-cyan-400 text-slate-950 border border-cyan-300 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition';
      } else {
        btn.className = 'sb-cat-chip bg-emerald-400 text-slate-950 border border-emerald-300 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition';
      }
    } else {
      if (kind === 'adult') {
        btn.className = 'sb-cat-chip bg-slate-900/90 hover:bg-rose-500/20 border border-rose-500/30 text-rose-200 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition';
      } else {
        btn.className = 'sb-cat-chip bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition';
      }
    }
  });

  const applyBtn = document.getElementById('sb-apply-cats');
  if (applyBtn) {
    applyBtn.textContent = selectedCategories.length
      ? `✅ تطبيق التصنيفات (${selectedCategories.length})`
      : '✅ عرض كل الأعمال (بدون تصنيف)';
  }
}

function initSidebarMenu() {
  const settingsBtn = document.getElementById('btn-settings');
  if (!settingsBtn || document.getElementById('btn-sidebar-menu')) return;

  const menuBtn = document.createElement('button');
  menuBtn.id = 'btn-sidebar-menu';
  menuBtn.title = 'القائمة والتصنيفات';
  menuBtn.className = 'w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-400 flex items-center justify-center text-xl font-bold transition shrink-0';
  menuBtn.innerHTML = '☰';
  settingsBtn.parentElement.appendChild(menuBtn);

  const drawerWrap = document.createElement('div');
  drawerWrap.id = 'sidebar-drawer';
  drawerWrap.className = 'fixed inset-0 z-50 hidden';
  drawerWrap.innerHTML = `
    <div id="sidebar-backdrop" class="absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity opacity-0"></div>
    <aside id="sidebar-panel" class="absolute top-0 right-0 h-full w-80 max-w-[85vw] bg-slate-950 border-l border-slate-800 shadow-2xl flex flex-col transform translate-x-full transition-transform duration-300">
      <div class="p-4 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-xl bg-emerald-500 text-slate-950 font-black flex items-center justify-center text-sm">M</div>
          <div>
            <div class="font-extrabold text-sm text-white">القائمة والتصنيفات</div>
            <div class="text-[10px] text-slate-400">اختر تصنيفاً أو ادمج أكثر من تصنيف</div>
          </div>
        </div>
        <button id="close-sidebar" class="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white text-xl flex items-center justify-center">&times;</button>
      </div>

      <div class="flex-1 overflow-y-auto overscroll-contain p-4 space-y-5 pb-6">
        <!-- Quick Navigation -->
        <div class="space-y-2">
          <div class="text-[11px] font-bold text-slate-400 px-1">الأقسام الرئيسية</div>
          <div class="grid grid-cols-2 gap-2">
            <button data-nav="explore" class="sb-nav-btn bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-right">🔥 استكشاف</button>
            <button data-nav="library" class="sb-nav-btn bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-right">📚 مكتبتي</button>
            <button data-nav="finder" class="sb-nav-btn bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-right">🔍 كاشف الصور</button>
            <button data-nav="top10" class="sb-nav-btn bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-right">🏆 التوب 10</button>
            <button data-nav="advisor" class="sb-nav-btn bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-right">🤖 المستشار</button>
            <button id="sb-open-settings" class="bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-right">⚙️ الإعدادات</button>
          </div>
        </div>

        <!-- Genres -->
        <div class="space-y-2">
          <div class="text-[11px] font-bold text-emerald-400 px-1">🏷️ التصنيفات الأساسية (اضغط للدمج)</div>
          <div id="sb-genres-wrap" class="flex flex-wrap gap-1.5"></div>
        </div>

        <!-- Manhwa Themes / Tags -->
        <div class="space-y-2">
          <div class="text-[11px] font-bold text-cyan-400 px-1">⚔️ ثيمات المانهوا والروايات</div>
          <div id="sb-tags-wrap" class="flex flex-wrap gap-1.5"></div>
        </div>

        <!-- Adult / 18+ / Erotic -->
        <div class="space-y-2 bg-rose-950/20 border border-rose-500/25 rounded-2xl p-3">
          <div class="text-[11px] font-extrabold text-rose-400">🔞 تصنيفات البالغين (18+ / Erotic)</div>
          <div id="sb-adult-wrap" class="flex flex-wrap gap-1.5"></div>
        </div>
      </div>

      <!-- Sticky Footer Actions -->
      <div class="p-3 border-t border-slate-800 bg-slate-950/95 flex gap-2 shrink-0">
        <button id="sb-apply-cats" class="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold py-2.5 rounded-xl text-xs transition">
          ✅ عرض كل الأعمال (بدون تصنيف)
        </button>
        <button id="sb-reset-cat" class="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 px-3 py-2.5 rounded-xl text-xs font-bold transition">
          مسح
        </button>
      </div>
    </aside>
  `;
  document.body.appendChild(drawerWrap);

  const backdrop = document.getElementById('sidebar-backdrop');
  const panel = document.getElementById('sidebar-panel');

  const openSidebar = () => {
    syncSidebarChipsUI();
    drawerWrap.classList.remove('hidden');
    requestAnimationFrame(() => {
      backdrop.classList.remove('opacity-0');
      panel.classList.remove('translate-x-full');
    });
  };

  const closeSidebar = () => {
    backdrop.classList.add('opacity-0');
    panel.classList.add('translate-x-full');
    setTimeout(() => drawerWrap.classList.add('hidden'), 280);
  };

  menuBtn.onclick = openSidebar;
  backdrop.onclick = closeSidebar;
  document.getElementById('close-sidebar').onclick = closeSidebar;

  const toggleCategory = (cat) => {
    const exists = selectedCategories.some(c => c.id === cat.id);
    if (exists) {
      selectedCategories = selectedCategories.filter(c => c.id !== cat.id);
    } else {
      selectedCategories.push(cat);
    }
    syncSidebarChipsUI();
  };

  const addChip = (wrap, item, kind) => {
    const b = document.createElement('button');
    b.dataset.catId = item.id;
    b.dataset.kind = kind;
    b.textContent = item.label;
    b.onclick = () => toggleCategory(item);
    wrap.appendChild(b);
  };

  const gWrap = document.getElementById('sb-genres-wrap');
  SIDEBAR_GENRES.forEach(item => addChip(gWrap, item, 'genre'));

  const tWrap = document.getElementById('sb-tags-wrap');
  SIDEBAR_TAGS.forEach(item => addChip(tWrap, item, 'tag'));

  const aWrap = document.getElementById('sb-adult-wrap');
  SIDEBAR_ADULT.forEach(item => addChip(aWrap, item, 'adult'));

  syncSidebarChipsUI();

  document.getElementById('sb-apply-cats').onclick = () => {
    const exploreNav = document.querySelector('.nav-btn[data-tab="explore"]');
    if (exploreNav) exploreNav.click();
    closeSidebar();
    fetchExploreList(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  document.getElementById('sb-reset-cat').onclick = () => {
    selectedCategories = [];
    syncSidebarChipsUI();
  };

  drawerWrap.querySelectorAll('.sb-nav-btn').forEach(btn => {
    btn.onclick = () => {
      const target = document.querySelector(`.nav-btn[data-tab="${btn.dataset.nav}"]`);
      if (target) target.click();
      closeSidebar();
    };
  });

  document.getElementById('sb-open-settings').onclick = () => {
    closeSidebar();
    openSettingsModal();
  };
}

// ===== DIRECT AI HELPER (OPENROUTER & GEMINI) =====
async function callAI(messages, systemPrompt = '', useVision = false) {
  const apiKey = (state?.settings?.apiKey || '').trim();
  if (!apiKey) {
    openSettingsModal();
    throw new Error('يرجى إدخال مفتاح API من الإعدادات أولاً.');
  }

  const rawModel = (useVision ? state?.settings?.visionModel : state?.settings?.model) || 'openrouter/free';

  if (!apiKey.startsWith('sk-or-')) {
    let geminiModel = rawModel.trim().replace(/^models\//i, '').replace(/\s+/g, '-').toLowerCase();
    if (geminiModel.includes('/')) geminiModel = 'gemini-2.5-flash';

    const contents = (Array.isArray(messages) ? messages : []).map((m) => {
      const parts = [];
      if (typeof m.content === 'string') {
        parts.push({ text: m.content });
      } else if (Array.isArray(m.content)) {
        for (const item of m.content) {
          if (item.type === 'text' && item.text) parts.push({ text: item.text });
          else if (item.type === 'image_url' && item.image_url?.url) {
            const match = item.image_url.url.match(/^data:(.*?);base64,(.*)$/);
            if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
          }
        }
      }
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });

    const payload = { contents };
    if (systemPrompt) payload.systemInstruction = { parts: [{ text: systemPrompt }] };

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`[${geminiModel}] ${data?.error?.message || 'خطأ من Gemini'}`);
    return data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || 'لم يصل رد.';
  }

  const finalMessages = [];
  if (systemPrompt) finalMessages.push({ role: 'system', content: systemPrompt });
  if (Array.isArray(messages)) finalMessages.push(...messages);

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ model: rawModel.trim() || 'openrouter/free', messages: finalMessages })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'خطأ من OpenRouter');
  return data?.choices?.[0]?.message?.content || 'لم يصل رد.';
}

// ===== LIVE CHAPTER COUNT (MANGAUPDATES VIA VERCEL PROXY) =====
async function fetchLiveChapterCount(title, expectedId) {
  const el = document.getElementById('det-ch-count');
  if (!el) return;

  if (liveChapterCache.has(title)) {
    el.innerHTML = liveChapterCache.get(title);
    return;
  }

  el.textContent = 'جاري جلب آخر فصل...';
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'chapters', title })
    });
    const data = await res.json();

    const currentEl = document.getElementById('det-ch-count');
    if (!currentEl || currentEl.dataset.mediaId !== String(expectedId)) return;

    if (data?.chapters > 0) {
      const html = data.completed
        ? `<span class="text-emerald-400 font-bold">✅ مكتمل (${data.chapters} فصل)</span>`
        : `<span class="text-emerald-400 font-bold">📖 ${data.chapters} فصل (محدّث)</span>`;
      liveChapterCache.set(title, html);
      currentEl.innerHTML = html;
    } else {
      currentEl.textContent = 'مستمر';
    }
  } catch {
    const currentEl = document.getElementById('det-ch-count');
    if (currentEl && currentEl.dataset.mediaId === String(expectedId)) {
      currentEl.textContent = 'مستمر';
    }
  }
}

function buildLibraryContext() {
  const libArr = Object.values(state.library);
  const top10Names = state.top10
    .map((id, i) => state.library[id] ? `${i + 1}. ${state.library[id].title}` : null)
    .filter(Boolean).join('\n');

  const libSummary = libArr.map(x => {
    const r = x.ratings || {};
    const avg = [r.story, r.art, r.chars, r.ending].filter(Boolean);
    const rateTxt = avg.length ? ` | تقييم مفصل(قصة:${r.story || '-'}, رسم:${r.art || '-'}, شخصيات:${r.chars || '-'}, نهاية:${r.ending || '-'})` : '';
    return `- ${x.title} [${x.libStatus}] (وصلت: ${x.progress}/${x.total || '?'})${rateTxt}`;
  }).join('\n');

  return `أنت مستشار خبير في المانهوا الكورية والمانها الصينية والمانغا والأنمي داخل تطبيق Manhwa-Pro. أجب بالعربية بوضوح ودقة وبدون حرق للأحداث.
قائمة التوب 10 الخاصة بالمستخدم (ذوقه الأساسي):
${top10Names || 'لم يضف أعمالاً للتوب 10 بعد'}

مكتبة المستخدم الحالية (تجنب ترشيح أعمال موجودة فيها عند طلب عمل جديد):
${libSummary || 'المكتبة فارغة حالياً'}

قائمة الاستبعاد (Blacklist - لا ترشح أعمالاً تحتوي على):
${state.settings.blacklist || 'لا يوجد'}`;
}

// ===== MICRO-TROPES HYBRID AI SEARCH =====
async function runMicroTropeSearch(promptText) {
  const statusEl = document.getElementById('trope-status');
  const grid = document.getElementById('explore-grid');
  renderExplorePagination(null);
  statusEl.classList.remove('hidden');
  statusEl.textContent = '🤖 جاري البحث بالذكاء الاصطناعي وسحب الأغلفة من AniList...';

  const existingTitles = Object.values(state.library).map(x => x.title).join(', ');
  const sys = `You are a Manhwa/Manga/Anime discovery engine. Return ONLY a valid JSON array of 8 exact English or Romaji titles matching the user's micro-trope request. Exclude these already-read titles: [${existingTitles}]. Respect this blacklist: [${state.settings.blacklist}]. Output ONLY the JSON array like ["Title 1", "Title 2"], nothing else.`;

  try {
    const reply = await callAI([{ role: 'user', content: promptText }], sys);
    const match = reply.match(/\[[\s\S]*\]/);
    if (!match) throw new Error('لم يرجع النموذج قائمة صالحة، جرب مرة أخرى.');
    const titles = JSON.parse(match[0]);

    statusEl.textContent = `📥 تم العثور على ${titles.length} ترشيحات، جاري جلب الأغلفة الرسمية...`;
    const mediaList = (await Promise.all(titles.slice(0, 8).map(searchSingleTitleOnAniList))).filter(Boolean);

    if (!mediaList.length) {
      statusEl.textContent = 'لم يتم العثور على أغلفة مطابقة، جرب صياغة أخرى.';
      return;
    }
    statusEl.textContent = `✅ تم عرض ${mediaList.length} أعمال مطابقة للتصنيف الدقيق:`;
    renderExploreCards(mediaList, grid);
  } catch (e) {
    statusEl.textContent = `⚠️ ${e.message}`;
  }
}

// ===== DETAIL MODAL & PER-TITLE AI TOOLS =====
function openDetailModal(rawMedia) {
  const modal = document.getElementById('detail-modal');
  const body = document.getElementById('detail-body');
  const libItem = state.library[rawMedia.id];
  const title = getDisplayTitle(rawMedia);
  const cover = rawMedia.coverImage?.large || rawMedia.coverImage?.medium || rawMedia.cover;
  const isAnime = rawMedia.type === 'ANIME';
  const total = isAnime ? rawMedia.episodes : (rawMedia.chapters || rawMedia.total);
  const unit = isAnime ? 'حلقة' : 'فصل';
  const progress = libItem?.progress || 0;
  const isTop10 = state.top10.includes(rawMedia.id);

  let airingHtml = '';
  if (rawMedia.nextAiringEpisode) {
    const sec = rawMedia.nextAiringEpisode.timeUntilAiring;
    const days = Math.floor(sec / 86400);
    const hrs = Math.floor((sec % 86400) / 3600);
    airingHtml = `<div class="bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs px-3 py-2 rounded-xl">⏱️ الحلقة ${rawMedia.nextAiringEpisode.episode} تنزل بعد: <b>${days} يوم و ${hrs} ساعة</b></div>`;
  }

  const r = libItem?.ratings || { story: 0, art: 0, chars: 0, ending: 0 };

  body.innerHTML = `
    <div class="flex justify-between items-start gap-3">
      <div class="flex gap-3">
        <img src="${esc(cover)}" class="w-24 h-36 object-cover rounded-2xl border border-slate-700 shrink-0" />
        <div class="space-y-1.5">
          <h3 id="detail-title" class="font-extrabold text-base text-white leading-snug">${esc(title)}</h3>
          <div class="flex flex-wrap gap-1.5 items-center text-xs">
            ${statusBadge(rawMedia.status)}
            ${rawMedia.averageScore ? `<span class="text-amber-400 font-bold">★ ${rawMedia.averageScore}%</span>` : ''}
            <span id="det-ch-count" data-media-id="${esc(rawMedia.id)}" class="text-slate-400">${total ? `${total} ${unit}` : 'مستمر'}</span>
          </div>
          <div class="flex flex-wrap gap-1">${(rawMedia.genres || []).slice(0, 4).map(g => `<span class="bg-slate-800 text-slate-300 text-[10px] px-2 py-0.5 rounded-full">${esc(g)}</span>`).join('')}</div>
        </div>
      </div>
      <button id="close-detail" class="text-slate-400 hover:text-white text-2xl leading-none">&times;</button>
    </div>

    ${airingHtml}

    <!-- Auto-Translated Arabic Synopsis -->
    <div class="bg-slate-950/90 border border-slate-800 rounded-2xl p-3 space-y-1.5">
      <div class="text-[11px] font-extrabold text-emerald-400">📖 نبذة القصة</div>
      <p id="det-synopsis" data-media-id="${esc(rawMedia.id)}" class="text-xs text-slate-300 leading-relaxed whitespace-pre-line">جاري تجهيز نبذة القصة بالعربية...</p>
    </div>

    <!-- Library Controls -->
    <div class="bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-3">
      <div class="flex gap-2">
        <select id="det-status" class="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold">
          <option value="">-- اختر حالة المتابعة --</option>
          <option value="reading" ${libItem?.libStatus === 'reading' ? 'selected' : ''}>📖 أتابعه حالياً</option>
          <option value="binge" ${libItem?.libStatus === 'binge' ? 'selected' : ''}>⏳ تجميع فصول (Binge)</option>
          <option value="plan" ${libItem?.libStatus === 'plan' ? 'selected' : ''}>📌 قائمة الانتظار</option>
          <option value="completed" ${libItem?.libStatus === 'completed' ? 'selected' : ''}>✅ مكتمل</option>
        </select>
        <button id="det-top10" class="px-3 py-2 rounded-xl text-xs font-bold border ${isTop10 ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-900 text-amber-400 border-slate-700'}">🏆 ${isTop10 ? 'بالتوب 10' : '+ توب 10'}</button>
      </div>

      <div class="flex items-center justify-between gap-2">
        <span class="text-xs text-slate-400">وصلت عند ${unit}:</span>
        <div class="flex items-center gap-2">
          <button id="det-minus" class="w-8 h-8 rounded-lg bg-slate-800 font-bold">-</button>
          <input id="det-prog" type="number" value="${progress}" min="0" class="w-16 text-center bg-slate-900 border border-slate-700 rounded-lg py-1 text-sm font-bold" />
          <button id="det-plus" class="w-8 h-8 rounded-lg bg-emerald-500 text-slate-950 font-extrabold">+1</button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <input id="det-url" type="url" value="${esc(libItem?.url || '')}" placeholder="🔗 رابط القراءة المباشر (اختياري)" class="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-2 text-xs" />
        <input id="det-binge" type="number" value="${libItem?.bingeTarget || ''}" placeholder="⏳ هدف التجميع (مثلاً فصل 200)" class="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-2 text-xs" />
      </div>

      <!-- 4-Axis Radar Rating -->
      <div>
        <div class="text-[11px] text-slate-400 mb-1.5">تقييمك المفصل (من 10) — يفهم منه الـ AI ذوقك:</div>
        <div class="grid grid-cols-4 gap-1.5 text-center">
          <label class="bg-slate-900 rounded-xl p-1.5 text-[10px]">القصة<input id="r-story" type="number" min="0" max="10" value="${r.story || ''}" class="w-full text-center bg-transparent text-emerald-400 font-bold text-sm focus:outline-none" placeholder="-" /></label>
          <label class="bg-slate-900 rounded-xl p-1.5 text-[10px]">الرسم<input id="r-art" type="number" min="0" max="10" value="${r.art || ''}" class="w-full text-center bg-transparent text-cyan-400 font-bold text-sm focus:outline-none" placeholder="-" /></label>
          <label class="bg-slate-900 rounded-xl p-1.5 text-[10px]">الشخصيات<input id="r-chars" type="number" min="0" max="10" value="${r.chars || ''}" class="w-full text-center bg-transparent text-amber-400 font-bold text-sm focus:outline-none" placeholder="-" /></label>
          <label class="bg-slate-900 rounded-xl p-1.5 text-[10px]">النهاية<input id="r-ending" type="number" min="0" max="10" value="${r.ending || ''}" class="w-full text-center bg-transparent text-rose-400 font-bold text-sm focus:outline-none" placeholder="-" /></label>
        </div>
      </div>

      <textarea id="det-notes" rows="2" placeholder="📝 ملاحظاتك (مثلاً: توقفت عند بداية آرك الحرب...)" class="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs">${esc(libItem?.notes || '')}</textarea>

      <div class="flex gap-2">
        <button id="det-save" class="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold py-2 rounded-xl text-xs">💾 حفظ في مكتبتي</button>
        ${libItem ? `<button id="det-del" class="bg-rose-500/20 text-rose-400 border border-rose-500/30 px-3 py-2 rounded-xl text-xs font-bold">حذف</button>` : ''}
      </div>
    </div>

    <!-- AI Smart Tools for this Title -->
    <div class="space-y-2">
      <div class="text-xs font-extrabold text-cyan-400">🤖 أدوات الذكاء الاصطناعي لهذا العمل:</div>
      <div class="flex flex-wrap gap-1.5">
        <button data-tool="ending" class="ai-tool-btn bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 rounded-xl text-[11px]">🏁 فاحص النهاية (بدون حرق)</button>
        <button data-tool="recap" class="ai-tool-btn bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 rounded-xl text-[11px]">🧠 وين وصلت؟ (ملخص لفصلي)</button>
        <button data-tool="hook" class="ai-tool-btn bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 rounded-xl text-[11px]">🔥 متى يحمى العمل؟</button>
        <button data-tool="novel" class="ai-tool-btn bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 rounded-xl text-[11px]">📖 فصل الرواية المطابق</button>
        <button data-tool="similar" class="ai-tool-btn bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 rounded-xl text-[11px]">✨ أعمال مشابهة</button>
      </div>
      <div id="det-ai-box" class="hidden bg-slate-950 border border-cyan-500/30 rounded-2xl p-3 text-xs leading-relaxed whitespace-pre-wrap text-slate-200"></div>
    </div>

    ${rawMedia.recommendations?.nodes?.length ? `
      <div class="space-y-2">
        <div class="text-xs font-bold text-slate-400">ترشيحات مشابهة من AniList:</div>
        <div class="flex gap-2 overflow-x-auto no-scrollbar">
          ${rawMedia.recommendations.nodes.map(n => n.mediaRecommendation).filter(Boolean).map(rec => `
            <div class="rec-mini w-20 shrink-0 cursor-pointer" data-rec-id="${rec.id}">
              <img src="${esc(rec.coverImage?.medium)}" class="w-20 h-28 object-cover rounded-xl border border-slate-800" />
              <div class="text-[10px] line-clamp-2 mt-1 text-slate-300">${esc(getDisplayTitle(rec))}</div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');

  // Auto-load Arabic Synopsis immediately
  loadArabicSynopsis(rawMedia);

  if (!isAnime && !total) {
    fetchLiveChapterCount(title, rawMedia.id);
  }

  document.getElementById('close-detail').onclick = () => { modal.classList.add('hidden'); modal.classList.remove('flex'); };
  document.getElementById('det-plus').onclick = () => { document.getElementById('det-prog').value = (parseInt(document.getElementById('det-prog').value, 10) || 0) + 1; };
  document.getElementById('det-minus').onclick = () => { document.getElementById('det-prog').value = Math.max(0, (parseInt(document.getElementById('det-prog').value, 10) || 0) - 1); };

  const saveCurrent = () => {
    const libStatus = document.getElementById('det-status').value || 'reading';
    state.library[rawMedia.id] = {
      id: rawMedia.id,
      title,
      cover,
      type: rawMedia.type,
      country: rawMedia.countryOfOrigin || rawMedia.country,
      status: rawMedia.status,
      total: total || null,
      averageScore: rawMedia.averageScore || null,
      genres: rawMedia.genres || [],
      description: rawMedia.description || libItem?.description || '',
      progress: parseInt(document.getElementById('det-prog').value, 10) || 0,
      libStatus,
      url: document.getElementById('det-url').value.trim(),
      bingeTarget: parseInt(document.getElementById('det-binge').value, 10) || null,
      notes: document.getElementById('det-notes').value.trim(),
      ratings: {
        story: parseInt(document.getElementById('r-story').value, 10) || 0,
        art: parseInt(document.getElementById('r-art').value, 10) || 0,
        chars: parseInt(document.getElementById('r-chars').value, 10) || 0,
        ending: parseInt(document.getElementById('r-ending').value, 10) || 0
      }
    };
    saveState();
    renderLibrary();
    renderTop10();
  };

  document.getElementById('det-save').onclick = () => {
    saveCurrent();
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  };

  if (libItem) {
    document.getElementById('det-del').onclick = () => {
      delete state.library[rawMedia.id];
      state.top10 = state.top10.filter(x => x !== rawMedia.id);
      saveState();
      renderLibrary();
      renderTop10();
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    };
  }

  document.getElementById('det-top10').onclick = () => {
    if (!state.library[rawMedia.id]) saveCurrent();
    if (state.top10.includes(rawMedia.id)) {
      state.top10 = state.top10.filter(x => x !== rawMedia.id);
    } else {
      if (state.top10.length >= 10) return alert('قائمة التوب 10 ممتلئة (10 أعمال). احذف عملاً منها أولاً.');
      state.top10.push(rawMedia.id);
    }
    saveState();
    renderTop10();
    openDetailModal(rawMedia);
  };

  body.querySelectorAll('.ai-tool-btn').forEach(btn => {
    btn.onclick = async () => {
      const box = document.getElementById('det-ai-box');
      const curCh = parseInt(document.getElementById('det-prog').value, 10) || 0;
      box.classList.remove('hidden');
      box.textContent = '🤖 جاري التحليل...';
      const prompts = {
        ending: `بالنسبة لعمل "${title}": هل نهايته مكتملة ومخطط لها ومرضية، أم نهايته مفتوحة/مستعجلة/ملغاة (Axed) أو متوقف (Hiatus)؟ أجب بصراحة وبدون أي حرق لأحداث النهاية.`,
        recap: `أعطني ملخصاً سريعاً ومركزاً لأحداث عمل "${title}" لحد ${unit} رقم ${curCh || 10} فقط، واذكر أهم الشخصيات والآرك الحالي، وممنوع تماماً حرق أي شيء بعد ${unit} ${curCh || 10}.`,
        hook: `في عمل "${title}": متى تبدأ القصة بالانطلاق الحقيقي وتصير حماسية (Hook Meter)؟ هل بدايته بطيئة أم قوية من أول الفصول؟`,
        novel: `إذا كنت وصلت إلى فصل ${curCh || 50} في مانهوا "${title}"، ما هو رقم الفصل المطابق له تقريباً في رواية الويب (Web Novel) إن وجدت؟`,
        similar: `رشّح لي 4 أعمال تشبه "${title}" واشرح باختصار وجه الشبه لكل عمل (تجنب ما هو موجود في مكتبتي).`
      };
      try {
        const reply = await callAI([{ role: 'user', content: prompts[btn.dataset.tool] }], buildLibraryContext());
        box.textContent = reply;
      } catch (e) {
        box.textContent = `⚠️ ${e.message}`;
      }
    };
  });

  body.querySelectorAll('.rec-mini').forEach(el => {
    el.onclick = () => {
      const rec = rawMedia.recommendations.nodes.map(n => n.mediaRecommendation).find(r => r && String(r.id) === el.dataset.recId);
      if (rec) openDetailModal(rec);
    };
  });
}

// ===== RENDER LIBRARY =====
function renderLibrary() {
  const container = document.getElementById('library-list');
  const items = Object.values(state.library).filter(x => x.libStatus === currentLibTab);
  if (!items.length) {
    container.innerHTML = '<div class="text-center text-slate-500 py-10 text-sm">لا توجد أعمال في هذا القسم بعد. أضف أعمالك من تبويب الاستكشاف!</div>';
    return;
  }

  container.innerHTML = '';
  items.forEach(item => {
    const unit = item.type === 'ANIME' ? 'حلقة' : 'فصل';
    const bingeReady = item.bingeTarget && item.total && item.total >= item.bingeTarget;
    const row = document.createElement('div');
    row.className = 'bg-slate-900 border border-slate-800 rounded-2xl p-3 flex gap-3 items-center';
    row.innerHTML = `
      <img src="${esc(item.cover)}" class="w-16 h-24 object-cover rounded-xl shrink-0 cursor-pointer lib-open" />
      <div class="flex-1 min-w-0 space-y-1.5">
        <h3 class="font-bold text-sm truncate cursor-pointer lib-open">${esc(item.title)}</h3>
        <div class="flex items-center gap-2 text-xs text-slate-400">
          <span>${unit}: <b class="text-emerald-400">${item.progress}</b> / ${item.total || '?'}</span>
          ${item.bingeTarget ? `<span class="text-[10px] px-1.5 py-0.5 rounded ${bingeReady ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">هدف التجميع: ${item.bingeTarget}</span>` : ''}
        </div>
        ${item.notes ? `<div class="text-[11px] text-slate-400 line-clamp-1">📝 ${esc(item.notes)}</div>` : ''}
        <div class="flex items-center gap-2 pt-1">
          <button class="lib-plus bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold px-3 py-1 rounded-lg text-xs">+1 ${unit}</button>
          ${item.url ? `<a href="${esc(item.url)}" target="_blank" class="bg-slate-800 border border-slate-700 text-cyan-400 px-2.5 py-1 rounded-lg text-xs font-bold">اقرأ الآن ↗</a>` : ''}
        </div>
      </div>
    `;
    row.querySelectorAll('.lib-open').forEach(el => el.onclick = () => openDetailModal(item));
    row.querySelector('.lib-plus').onclick = () => {
      item.progress = (item.progress || 0) + 1;
      saveState();
      renderLibrary();
      renderTop10();
    };
    container.appendChild(row);
  });
}

// ===== MANHWA FINDER (VISION + PLOT) =====
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

document.getElementById('finder-file').onchange = async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  finderImageBase64 = await compressImage(file);
  document.getElementById('finder-preview').src = finderImageBase64;
  document.getElementById('finder-preview-wrap').classList.remove('hidden');
};

document.getElementById('finder-go').onclick = async () => {
  const plot = document.getElementById('finder-plot').value.trim();
  if (!finderImageBase64 && !plot) return alert('ارفع لقطة شاشة أو اكتب وصف القصة أولاً.');

  const out = document.getElementById('finder-output');
  const txt = document.getElementById('finder-text');
  const cards = document.getElementById('finder-cards');
  out.classList.remove('hidden');
  txt.textContent = '🔍 جاري فحص الصورة والوصف والبحث عن الاسم الحقيقي...';
  cards.innerHTML = '';

  const content = [];
  content.push({
    type: 'text',
    text: `تعرّف على اسم المانهوا / المانها / الأنمي من هذه الصورة أو الوصف. أجب بالعربية بذكر الاسم الأكثر احتمالاً والأسماء البديلة ونبذة قصيرة للتأكد.
وفي آخر سطر من ردك بالضبط، ضع مصفوفة JSON بأسماء أقرب 3 إلى 4 أعمال محتملة بالإنكليزية هكذا:
TITLES_JSON: ["Title 1", "Title 2"]
الوصف من المستخدم: ${plot || 'لا يوجد وصف، اعتمد على الصورة.'}`
  });
  if (finderImageBase64) {
    content.push({ type: 'image_url', image_url: { url: finderImageBase64 } });
  }

  try {
    const reply = await callAI([{ role: 'user', content }], 'أنت خبير في كشف أسماء المانهوا والمانها الصينية والأنمي من لقطات الشاشة وملخصات اليوتيوب.', Boolean(finderImageBase64));
    const jsonMatch = reply.match(/TITLES_JSON:\s*(\[[\s\S]*?\])/);
    txt.textContent = reply.replace(/TITLES_JSON:\s*\[[\s\S]*?\]/, '').trim();

    if (jsonMatch) {
      const titles = JSON.parse(jsonMatch[1]);
      const mediaList = (await Promise.all(titles.slice(0, 4).map(searchSingleTitleOnAniList))).filter(Boolean);
      if (mediaList.length) renderExploreCards(mediaList, cards);
    }
  } catch (e) {
    txt.textContent = `⚠️ ${e.message}`;
  }
};

// ===== TOP 10, STATS, SORTER & ROULETTE =====
function renderTop10() {
  const all = Object.values(state.library);
  const totalCh = all.filter(x => x.type !== 'ANIME').reduce((s, x) => s + (x.progress || 0), 0);
  const totalEp = all.filter(x => x.type === 'ANIME').reduce((s, x) => s + (x.progress || 0), 0);

  document.getElementById('stats-grid').innerHTML = `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
      <div class="text-xl font-extrabold text-emerald-400">${all.length}</div>
      <div class="text-[11px] text-slate-400">عمل بمكتبتك</div>
    </div>
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
      <div class="text-xl font-extrabold text-cyan-400">${totalCh}</div>
      <div class="text-[11px] text-slate-400">فصل مقروء</div>
    </div>
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
      <div class="text-xl font-extrabold text-amber-400">${totalEp}</div>
      <div class="text-[11px] text-slate-400">حلقة مشاهدة</div>
    </div>
  `;

  const listEl = document.getElementById('top10-list');
  const validTop = state.top10.map(id => state.library[id]).filter(Boolean);
  if (!validTop.length) {
    listEl.innerHTML = '<div class="text-center text-slate-500 py-8 text-xs">لم تضف أعمالاً للتوب 10 بعد. افتح أي عمل واضغط زر 🏆 توب 10.</div>';
    return;
  }

  listEl.innerHTML = '';
  validTop.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'bg-slate-900 border border-slate-800 rounded-2xl p-2.5 flex items-center gap-3';
    row.innerHTML = `
      <div class="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 font-extrabold flex items-center justify-center text-sm shrink-0">#${idx + 1}</div>
      <img src="${esc(item.cover)}" class="w-10 h-14 object-cover rounded-lg shrink-0" />
      <div class="flex-1 min-w-0 font-bold text-xs truncate">${esc(item.title)}</div>
      <div class="flex gap-1">
        <button class="up-btn w-7 h-7 bg-slate-800 rounded-lg text-xs">▲</button>
        <button class="dn-btn w-7 h-7 bg-slate-800 rounded-lg text-xs">▼</button>
      </div>
    `;
    row.querySelector('.up-btn').onclick = () => {
      if (idx === 0) return;
      [state.top10[idx - 1], state.top10[idx]] = [state.top10[idx], state.top10[idx - 1]];
      saveState(); renderTop10();
    };
    row.querySelector('.dn-btn').onclick = () => {
      if (idx === state.top10.length - 1) return;
      [state.top10[idx + 1], state.top10[idx]] = [state.top10[idx], state.top10[idx + 1]];
      saveState(); renderTop10();
    };
    listEl.appendChild(row);
  });
}

document.getElementById('btn-sorter').onclick = () => {
  const pool = Object.values(state.library);
  if (pool.length < 3) return alert('أضف على الأقل 3 أعمال لمكتبتك لتشغيل بطولة الترتيب!');
  const scores = Object.fromEntries(pool.map(x => [x.id, 0]));
  const pairs = [];
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) pairs.push([pool[i], pool[j]]);
  }
  pairs.sort(() => Math.random() - 0.5);
  const limitedPairs = pairs.slice(0, Math.min(pairs.length, 15));
  let idx = 0;

  const modal = document.getElementById('popup-modal');
  const body = document.getElementById('popup-body');
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  function renderMatch() {
    if (idx >= limitedPairs.length) {
      const ranked = [...pool].sort((a, b) => scores[b.id] - scores[a.id]).slice(0, 10);
      state.top10 = ranked.map(x => x.id);
      saveState();
      renderTop10();
      body.innerHTML = `
        <h3 class="font-extrabold text-center text-emerald-400">🏆 تم تحديث التوب 10 بناءً على اختياراتك!</h3>
        <button id="close-pop" class="w-full bg-emerald-500 text-slate-950 font-bold py-2.5 rounded-xl text-sm">تم</button>
      `;
      document.getElementById('close-pop').onclick = () => { modal.classList.add('hidden'); modal.classList.remove('flex'); };
      return;
    }
    const [a, b] = limitedPairs[idx];
    body.innerHTML = `
      <div class="flex justify-between items-center">
        <h3 class="font-extrabold text-sm">⚔️ أيهما أعظم؟ (${idx + 1}/${limitedPairs.length})</h3>
        <button id="close-pop" class="text-slate-400 text-xl">&times;</button>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <button id="pick-a" class="bg-slate-950 border border-slate-800 hover:border-emerald-500 rounded-2xl p-2 text-center space-y-2">
          <img src="${esc(a.cover)}" class="w-full h-40 object-cover rounded-xl" />
          <div class="text-xs font-bold line-clamp-2">${esc(a.title)}</div>
        </button>
        <button id="pick-b" class="bg-slate-950 border border-slate-800 hover:border-emerald-500 rounded-2xl p-2 text-center space-y-2">
          <img src="${esc(b.cover)}" class="w-full h-40 object-cover rounded-xl" />
          <div class="text-xs font-bold line-clamp-2">${esc(b.title)}</div>
        </button>
      </div>
    `;
    document.getElementById('close-pop').onclick = () => { modal.classList.add('hidden'); modal.classList.remove('flex'); };
    document.getElementById('pick-a').onclick = () => { scores[a.id]++; idx++; renderMatch(); };
    document.getElementById('pick-b').onclick = () => { scores[b.id]++; idx++; renderMatch(); };
  }
  renderMatch();
};

document.getElementById('btn-roulette').onclick = () => {
  const plan = Object.values(state.library).filter(x => x.libStatus === 'plan');
  const pool = plan.length ? plan : Object.values(state.library);
  const modal = document.getElementById('popup-modal');
  const body = document.getElementById('popup-body');
  if (!pool.length) return alert('أضف أعمالاً لقائمة الانتظار أولاً حتى تختار لك الروليت!');
  const pick = pool[Math.floor(Math.random() * pool.length)];

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  body.innerHTML = `
    <div class="flex justify-between items-center">
      <h3 class="font-extrabold text-base">🎲 روليت الاختيار الليلة</h3>
      <button id="close-pop" class="text-slate-400 text-xl">&times;</button>
    </div>
    <div class="text-center space-y-3">
      <img src="${esc(pick.cover)}" class="w-36 h-52 object-cover rounded-2xl mx-auto border border-emerald-500/40 shadow-lg" />
      <h4 class="font-extrabold text-base text-white">${esc(pick.title)}</h4>
      <div class="flex gap-2">
        <button id="pop-open" class="flex-1 bg-emerald-500 text-slate-950 font-extrabold py-2.5 rounded-xl text-xs">ابدأه الآن</button>
        <button id="pop-again" class="bg-slate-800 border border-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold">🎲 لفّ مرة ثانية</button>
      </div>
    </div>
  `;
  document.getElementById('close-pop').onclick = () => { modal.classList.add('hidden'); modal.classList.remove('flex'); };
  document.getElementById('pop-again').onclick = () => document.getElementById('btn-roulette').click();
  document.getElementById('pop-open').onclick = () => {
    modal.classList.add('hidden'); modal.classList.remove('flex');
    openDetailModal(pick);
  };
};

// ===== AI CHAT ADVISOR =====
async function sendChatMessage(text) {
  const box = document.getElementById('ai-chat-box');
  const msg = text.trim();
  if (!msg) return;

  box.innerHTML += `<div class="bg-emerald-500/20 border border-emerald-500/30 rounded-2xl p-3 text-emerald-100 mr-8">${esc(msg)}</div>`;
  const loadId = 'ai-load-' + Date.now();
  box.innerHTML += `<div id="${loadId}" class="bg-slate-800/80 rounded-2xl p-3 text-slate-400 ml-8">جاري التفكير...</div>`;
  box.scrollTop = box.scrollHeight;

  state.chatHistory.push({ role: 'user', content: msg });
  const recent = state.chatHistory.slice(-8);

  try {
    const reply = await callAI(recent, buildLibraryContext());
    state.chatHistory.push({ role: 'assistant', content: reply });
    saveState();
    const el = document.getElementById(loadId);
    el.className = 'bg-slate-800/80 rounded-2xl p-3 text-slate-100 ml-8 whitespace-pre-wrap leading-relaxed';
    el.textContent = reply;
  } catch (e) {
    const el = document.getElementById(loadId);
    el.className = 'bg-rose-500/20 rounded-2xl p-3 text-rose-300 ml-8';
    el.textContent = `⚠️ ${e.message}`;
  }
  box.scrollTop = box.scrollHeight;
}

document.getElementById('ai-send').onclick = () => {
  const inp = document.getElementById('ai-input');
  const val = inp.value;
  inp.value = '';
  sendChatMessage(val);
};
document.getElementById('ai-input').onkeydown = e => { if (e.key === 'Enter') document.getElementById('ai-send').click(); };
document.querySelectorAll('.ai-quick').forEach(btn => {
  btn.onclick = () => sendChatMessage(btn.dataset.q);
});

// ===== SETTINGS & BACKUP =====
function openSettingsModal() {
  document.getElementById('set-apikey').value = state.settings.apiKey || '';
  document.getElementById('set-model').value = state.settings.model || 'openrouter/free';
  document.getElementById('set-vision').value = state.settings.visionModel || 'google/gemma-4-31b:free';
  document.getElementById('set-blacklist').value = state.settings.blacklist || '';
  document.getElementById('settings-modal').classList.remove('hidden');
  document.getElementById('settings-modal').classList.add('flex');
}

document.getElementById('btn-settings').onclick = openSettingsModal;
document.getElementById('close-settings').onclick = () => {
  document.getElementById('settings-modal').classList.add('hidden');
  document.getElementById('settings-modal').classList.remove('flex');
};
document.getElementById('save-settings').onclick = () => {
  state.settings.apiKey = document.getElementById('set-apikey').value.trim();
  state.settings.model = document.getElementById('set-model').value.trim() || 'openrouter/free';
  state.settings.visionModel = document.getElementById('set-vision').value.trim() || 'google/gemma-4-31b:free';
  state.settings.blacklist = document.getElementById('set-blacklist').value.trim();
  saveState();
  document.getElementById('settings-modal').classList.add('hidden');
  document.getElementById('settings-modal').classList.remove('flex');
};

document.getElementById('btn-export').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `manhwa-pro-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
};

document.getElementById('input-import').onchange = e => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const imported = JSON.parse(ev.target.result);
      if (imported.library) {
        state = { ...state, ...imported, settings: { ...state.settings, ...(imported.settings || {}) } };
        saveState();
        renderLibrary();
        renderTop10();
        alert('✅ تم استيراد مكتبتك بنجاح!');
      }
    } catch {
      alert('ملف النسخة الاحتياطية غير صالح.');
    }
  };
  reader.readAsText(file);
};

// ===== NAVIGATION & INIT =====
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.nav-btn').forEach(b => { b.classList.remove('text-emerald-400'); b.classList.add('text-slate-400'); });
    btn.classList.add('text-emerald-400'); btn.classList.remove('text-slate-400');
    document.querySelectorAll('.tab-section').forEach(s => s.classList.add('hidden'));
    document.getElementById(`tab-${btn.dataset.tab}`).classList.remove('hidden');
    if (btn.dataset.tab === 'library') renderLibrary();
    if (btn.dataset.tab === 'top10') renderTop10();
  };
});

document.querySelectorAll('.type-pill').forEach(pill => {
  pill.onclick = () => {
    document.querySelectorAll('.type-pill').forEach(p => { p.className = 'type-pill px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-800 text-slate-300 whitespace-nowrap'; });
    pill.className = 'type-pill active px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-500 text-slate-950 whitespace-nowrap';
    currentType = pill.dataset.type;
    fetchExploreList(1);
  };
});

document.querySelectorAll('.lib-pill').forEach(pill => {
  pill.onclick = () => {
    document.querySelectorAll('.lib-pill').forEach(p => { p.className = 'lib-pill px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-800 text-slate-300 whitespace-nowrap'; });
    pill.className = 'lib-pill active px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-500 text-slate-950 whitespace-nowrap';
    currentLibTab = pill.dataset.lib;
    renderLibrary();
  };
});

document.getElementById('explore-search-btn').onclick = () => fetchExploreList(1);
document.getElementById('explore-search').onkeydown = e => { if (e.key === 'Enter') fetchExploreList(1); };
document.getElementById('explore-sort').onchange = () => fetchExploreList(1);
document.getElementById('explore-status').onchange = () => fetchExploreList(1);
document.getElementById('explore-min-ch').onchange = () => fetchExploreList(1);

// Render Micro-Trope Chips
const chipsWrap = document.getElementById('trope-chips');
MICRO_TROPES.forEach(t => {
  const b = document.createElement('button');
  b.className = 'bg-slate-950 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-500 text-slate-200 px-2.5 py-1 rounded-full text-[11px] transition';
  b.textContent = t.label;
  b.onclick = () => runMicroTropeSearch(t.q);
  chipsWrap.appendChild(b);
});

document.getElementById('trope-go-btn').onclick = () => {
  const q = document.getElementById('trope-custom').value.trim();
  if (q) runMicroTropeSearch(q);
};

// ===== IOS MODAL SCROLL FIX =====
(function fixMobileModal() {
  const style = document.createElement('style');
  style.textContent = `
    body.modal-open {
      overflow: hidden !important;
      position: fixed !important;
      width: 100% !important;
    }
    #detail-modal {
      position: fixed !important;
      inset: 0 !important;
      height: 100dvh !important;
      align-items: flex-start !important;
      overflow-y: auto !important;
      overscroll-behavior: contain !important;
      -webkit-overflow-scrolling: touch !important;
      padding: 24px 12px 80px !important;
    }
    #detail-modal > div {
      max-height: none !important;
      overflow: visible !important;
      margin: 0 auto !important;
    }
  `;
  document.head.appendChild(style);

  const modal = document.getElementById('detail-modal');
  if (!modal) return;

  let scrollY = 0;
  const syncBodyLock = () => {
    const isOpen = !modal.classList.contains('hidden');
    if (isOpen && !document.body.classList.contains('modal-open')) {
      scrollY = window.scrollY;
      document.body.style.top = `-${scrollY}px`;
      document.body.classList.add('modal-open');
      modal.scrollTop = 0;
    } else if (!isOpen && document.body.classList.contains('modal-open')) {
      document.body.classList.remove('modal-open');
      document.body.style.top = '';
      window.scrollTo(0, scrollY);
    }
  };

  new MutationObserver(syncBodyLock).observe(modal, { attributes: true, attributeFilter: ['class'] });
})();

// Initial Load
initSidebarMenu();
fetchExploreList(1);
renderLibrary();
renderTop10();
