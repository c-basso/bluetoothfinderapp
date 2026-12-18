const fs = require('fs');
const path = require('path');

const SITE_URL = "https://bluetoothfinderapp.com/";
const DEFAULT_LANGUAGE = 'en';

/**
 * App Store: https://apps.apple.com/us/app/bluetooth-finder/id6756609274
 * (short id-URL is locale-agnostic and still valid.)
 */
const APP_ID = '6756609274';
const APP_STORE_URL = `https://apps.apple.com/app/id${APP_ID}`;

/**
 * App Store Connect campaign links: every visible "Download" button gets its own `ct` (campaign), so
 * App Analytics → Acquisition → Campaigns shows page views and installs per page and per button. `pt` is the
 * provider token. The generator fills `{lang}`; templates fill `{page_key}` (home, hub, a guide's `ct`) and the
 * place of the button: `{{header.download_url|fill:place=hero|attr}}` → `ct=de-home-hero`, `ct=de-g-aplost-nav`.
 * Apple limits `ct` to 40 characters. Structured data, llms.txt and the web manifest keep the clean APP_STORE_URL.
 */
const APP_STORE_PROVIDER_TOKEN = '118672082';
const APP_STORE_CAMPAIGN_URL = `https://apps.apple.com/app/apple-store/id${APP_ID}?pt=${APP_STORE_PROVIDER_TOKEN}&ct={lang}-{page_key}-{place}&mt=8`;

/** A campaign link with a fixed `ct` (QR codes: `de-qr`; links inside locale texts: `de-home-text`). */
function appStoreCampaignUrl(campaign) {
    const ct = String(campaign).toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40);
    return `https://apps.apple.com/app/apple-store/id${APP_ID}?pt=${APP_STORE_PROVIDER_TOKEN}&ct=${ct}&mt=8`;
}

/** Values every page gets in `meta`. */
const SHARED_SITE_META = { app_store_id: APP_ID };
const FOOTER_PRIVACY_URL = '/privacy.html';
const FOOTER_TERMS_URL = '/terms.html';
/** The date pages stated before automatic page dates (build/content-dates.json) took over. */
const SITE_CONTENT_UPDATED_ISO = '2026-12-18';

const LANGUAGES = [
    DEFAULT_LANGUAGE,
    'es',
    'de',
    'fr',
    'it',
    'jp',
    'ko',
    'nl',
    'pl',
    'pt',
    'ro',
    'ru',
    'th',
    'tr',
    'uk',
    'vi',
];

/** BCP 47 hreflang values (URL path stays short: jp, cn, …). */
const HREFLANG_BY_CODE = {
    jp: 'ja',
    cn: 'zh-CN'
};

const URLS = LANGUAGES.map((code) => ({
    code,
    hreflang: HREFLANG_BY_CODE[code] || code,
    url: code === DEFAULT_LANGUAGE ? SITE_URL : `${SITE_URL}${code}/`
}));

const ADDITIONAL_URLS = [
    `${SITE_URL}llms.txt`,
    `${SITE_URL}llms-full.txt`
];

/**
 * Guide locales: each has its own URL path. Guide content: build/guides/<slug>.json (en) and
 * build/guides/<code>/<slug>.json (the file name is the slug of the page); the labels of the guide pages
 * and the hub are in the `guides` block of build/<code>.json.
 * EN guides live at /guides/<slug>/, ES at /es/guias/<slug>/, DE at /de/ratgeber/<slug>/, FR at /fr/guides/<slug>/, IT at /it/guide/<slug>/, JP at /jp/guides/<slug>/, KO at /ko/guides/<slug>/, NL at /nl/gidsen/<slug>/, PL at /pl/poradniki/<slug>/, PT (pt-BR) at /pt/guias/<slug>/, RO at /ro/ghiduri/<slug>/, RU at /ru/instrukcii/<slug>/, TH at /th/guides/<slug>/, TR at /tr/rehberler/<slug>/, UK at /uk/instrukciyi/<slug>/, VI at /vi/huong-dan/<slug>/.
 * Every non-EN guide carries `en_slug` so the versions can be linked with hreflang.
 */
const GUIDE_LOCALES = [
    { code: 'en', hreflang: 'en', path: 'guides' },
    { code: 'es', hreflang: 'es', path: 'es/guias' },
    { code: 'de', hreflang: 'de', path: 'de/ratgeber' },
    { code: 'fr', hreflang: 'fr', path: 'fr/guides' },
    { code: 'it', hreflang: 'it', path: 'it/guide' },
    { code: 'jp', hreflang: 'ja', path: 'jp/guides' },
    { code: 'ko', hreflang: 'ko', path: 'ko/guides' },
    { code: 'nl', hreflang: 'nl', path: 'nl/gidsen' },
    { code: 'pl', hreflang: 'pl', path: 'pl/poradniki' },
    { code: 'pt', hreflang: 'pt', path: 'pt/guias' },
    { code: 'ro', hreflang: 'ro', path: 'ro/ghiduri' },
    { code: 'ru', hreflang: 'ru', path: 'ru/instrukcii' },
    { code: 'th', hreflang: 'th', path: 'th/guides' },
    { code: 'tr', hreflang: 'tr', path: 'tr/rehberler' },
    { code: 'uk', hreflang: 'uk', path: 'uk/instrukciyi' },
    { code: 'vi', hreflang: 'vi', path: 'vi/huong-dan' },
];

const GUIDES_DIR = path.join(__dirname, 'guides');
const guideFilesCache = new Map();

/** Guides of a language from its folder, in display order (`priority` in the guide JSON); `slug` = file name. */
function readGuideFiles(code = DEFAULT_LANGUAGE) {
    if (!guideFilesCache.has(code)) {
        const dir = code === DEFAULT_LANGUAGE ? GUIDES_DIR : path.join(GUIDES_DIR, code);
        const guides = fs.readdirSync(dir)
            .filter((file) => file.endsWith('.json'))
            .map((file) => ({ slug: file.slice(0, -'.json'.length), ...JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) }))
            .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100) || a.slug.localeCompare(b.slug));
        guideFilesCache.set(code, guides);
    }
    return guideFilesCache.get(code);
}

function getGuideSlugs(code = DEFAULT_LANGUAGE) {
    return readGuideFiles(code).map(({ slug }) => slug);
}

/** English guide slugs (kept for backwards compatibility). */
const GUIDE_SLUGS = getGuideSlugs(DEFAULT_LANGUAGE);

/**
 * Hreflang groups for guide pages: one entry per EN guide (plus the hubs),
 * each listing the URL of every locale version. Used by sitemap.js.
 */
const GUIDE_GROUPS = (() => {
    const en = readGuideFiles(DEFAULT_LANGUAGE);
    const hubs = {};
    for (const loc of GUIDE_LOCALES) {
        hubs[loc.code] = `${SITE_URL}${loc.path}/`;
    }
    // en_slug → { localeCode: localizedSlug } for every non-EN locale.
    const bySlug = {};
    for (const loc of GUIDE_LOCALES.filter((l) => l.code !== 'en')) {
        for (const g of readGuideFiles(loc.code)) {
            if (g.en_slug) {
                (bySlug[g.en_slug] = bySlug[g.en_slug] || {})[loc.code] = g.slug;
            }
        }
    }
    const groups = [hubs];
    for (const g of en) {
        const group = { en: `${SITE_URL}guides/${g.slug}/` };
        for (const loc of GUIDE_LOCALES.filter((l) => l.code !== 'en')) {
            const slug = bySlug[g.slug]?.[loc.code];
            if (slug) {
                group[loc.code] = `${SITE_URL}${loc.path}/${slug}/`;
            }
        }
        groups.push(group);
    }
    return groups;
})();

/*
 * Guide API of the shared generator and the default sitemap / validator page list (website-deploy):
 * every guide language, its hub, each guide's URL, output file and hreflang alternates.
 */
const ROOT_DIR = path.join(__dirname, '..');
const GUIDE_LANGUAGES = GUIDE_LOCALES.map(({ code }) => code);

function guideLocale(code) {
    const loc = GUIDE_LOCALES.find((l) => l.code === code);
    if (!loc) {
        throw new Error(`Unknown guide locale "${code}"`);
    }
    return loc;
}

function guideHubUrl(code = DEFAULT_LANGUAGE) {
    return `${SITE_URL}${guideLocale(code).path}/`;
}

function guideUrlForSlug(slug, code = DEFAULT_LANGUAGE) {
    return `${guideHubUrl(code)}${slug}/`;
}

function guideHubOutputPath(code = DEFAULT_LANGUAGE) {
    return path.join(ROOT_DIR, guideLocale(code).path, 'index.html');
}

function guideOutputPathFor(slug, code = DEFAULT_LANGUAGE) {
    return path.join(ROOT_DIR, guideLocale(code).path, slug, 'index.html');
}

const GUIDES_HUB_URL = guideHubUrl(DEFAULT_LANGUAGE);

/** [{ lang, hreflang, url }] of a hreflang group, in GUIDE_LOCALES order. */
function groupAlternates(group) {
    return GUIDE_LOCALES.filter(({ code }) => group[code]).map(({ code, hreflang }) => ({ lang: code, hreflang, url: group[code] }));
}

function getGuideHubAlternates() {
    return groupAlternates(GUIDE_GROUPS[0]);
}

function getGuideAlternates(slug, code = DEFAULT_LANGUAGE) {
    const url = guideUrlForSlug(slug, code);
    return groupAlternates(GUIDE_GROUPS.find((group) => Object.values(group).includes(url)) || { [code]: url });
}

/** Guide hubs, one per guide language: [{ lang, url, outputPath }]. */
const GUIDE_HUBS = GUIDE_LANGUAGES.map((code) => ({ lang: code, url: guideHubUrl(code), outputPath: guideHubOutputPath(code) }));

/** Every guide page of every language, grouped by the English guide: [{ slug, lang, url, outputPath }]. */
const GUIDE_URLS = GUIDE_GROUPS.slice(1).flatMap((group) =>
    groupAlternates(group).map(({ lang, url }) => {
        const slug = url.slice(guideHubUrl(lang).length, -1);
        return { slug, lang, url, outputPath: guideOutputPathFor(slug, lang) };
    })
);

// Expected JSON-LD types that should be present on each generated page.
// Keep this list in sync with `build/template.html` structured data scripts.
// Note: MobileApplication is a subtype of SoftwareApplication and is acceptable
const EXPECTED_JSON_LD_TYPES = [
    'MobileApplication', // or 'SoftwareApplication' - MobileApplication is more specific
    'Organization',
    'WebSite',
    'WebPage',
    'HowTo',
    'FAQPage',
    'BreadcrumbList'
];

// JSON-LD types of a guide page and of a guides hub (build/guide-template.html, build/guides-hub-template.html).
const EXPECTED_GUIDE_JSON_LD_TYPES = ['Article', 'HowTo', 'FAQPage', 'WebPage', 'BreadcrumbList'];
const EXPECTED_GUIDES_HUB_JSON_LD_TYPES = ['CollectionPage', 'ItemList', 'BreadcrumbList'];

const INDEX_NOW_KEY = 'ss4jhZbfts8Rc6oerEe3DdIo';

module.exports = {
    SITE_URL,
    URLS,
    DEFAULT_LANGUAGE,
    LANGUAGES,
    EXPECTED_JSON_LD_TYPES,
    INDEX_NOW_KEY,
    ADDITIONAL_URLS,
    GUIDE_SLUGS,
    GUIDES_DIR,
    readGuideFiles,
    getGuideSlugs,
    EXPECTED_GUIDE_JSON_LD_TYPES,
    EXPECTED_GUIDES_HUB_JSON_LD_TYPES,
    GUIDE_URLS,
    GUIDE_LOCALES,
    GUIDE_GROUPS,
    GUIDE_LANGUAGES,
    GUIDE_HUBS,
    GUIDES_HUB_URL,
    guideHubUrl,
    guideUrlForSlug,
    guideHubOutputPath,
    guideOutputPathFor,
    getGuideAlternates,
    getGuideHubAlternates,
    APP_ID,
    APP_STORE_URL,
    APP_STORE_PROVIDER_TOKEN,
    APP_STORE_CAMPAIGN_URL,
    appStoreCampaignUrl,
    SHARED_SITE_META,
    FOOTER_PRIVACY_URL,
    FOOTER_TERMS_URL,
    SITE_CONTENT_UPDATED_ISO,
};