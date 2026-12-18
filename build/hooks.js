/**
 * Site-specific page data for the shared standard generator (website-deploy, `build.hooks` in
 * website.config.js). The generator renders the templates and writes the files; these hooks
 * prepare the data exactly as the former build/build.js did:
 *   - home pages: meta, App Store campaign links, QR, JSON-LD (prepareHome);
 *   - guides and guide hubs from build/guides/[<lang>/]<slug>.json (readGuides, prepareGuide, prepareHub);
 *   - llms.txt (llms) and the App Store entry of site.webmanifest (init).
 */
const fs = require('fs');
const path = require('path');

const {
    URLS,
    SITE_URL,
    DEFAULT_LANGUAGE,
    LANGUAGES,
    APP_ID,
    APP_STORE_URL,
    GUIDE_LOCALES,
    GUIDE_GROUPS,
    appStoreCampaignUrl,
    readGuideFiles,
} = require('./constants');
/** From the generator (`ctx.readImageDimensions`, `ctx.qrSvg`), set in `init`. */
let readImageDimensions = null;
let qrSvg = null;
const PLATFORM_STRINGS = require('./platform-strings.json');

/**
 * Short campaign codes for guides (keeps App Store `ct` under 40 chars).
 * Non-EN guides use their `en_slug`, so every locale of a guide shares the code.
 */
const GUIDE_CAMPAIGN_CODES = {
    'how-to-find-lost-airpods': 'aplost',
    'find-airpods-without-find-my': 'apnofm',
    'find-one-lost-airpod': 'ap1',
    'find-dead-airpods': 'apdead',
    'find-lost-airpods-case': 'apcase',
    'find-lost-bluetooth-headphones': 'phones',
    'find-lost-earbuds': 'earbuds',
    'find-lost-smartwatch': 'watch',
    'find-lost-bluetooth-speaker': 'speaker',
    'bluetooth-scanner-iphone': 'scanner',
};

function guideCampaignCode(guide) {
    const enSlug = guide.en_slug || guide.slug;
    return GUIDE_CAMPAIGN_CODES[enSlug] || enSlug.slice(0, 16);
}

/**
 * Per-page download prompts: campaign URL per button position, QR for desktop,
 * localized QR/Android copy. `base` is e.g. `de-home` or `ru-g-speaker`.
 */
function buildCtaData(base, lang) {
    const strings = PLATFORM_STRINGS[lang] || PLATFORM_STRINGS[DEFAULT_LANGUAGE];
    return {
        sticky_url: appStoreCampaignUrl(`${base}-sticky`),
        qr_svg: qrSvg(appStoreCampaignUrl(`${base}-qr`)),
        qr_title: strings.qr_title,
        qr_text: strings.qr_text,
        android_note: strings.android_note,
    };
}

const ROOT_DIR = path.join(__dirname, '..');
const WEBMANIFEST_PATH = path.join(ROOT_DIR, 'site.webmanifest');

/** Placeholder in `*.json` for App Store product URL; replaced in `applyAppStoreFromConstants`. */
const APP_STORE_PLACEHOLDER = '__APP_STORE_URL__';

const BUILD_TIMESTAMP = Date.now();
const BUILD_DATE_ISO = new Date(BUILD_TIMESTAMP).toISOString().slice(0, 10);
const CURRENT_YEAR = new Date().getFullYear();

const DEFAULT_SITE_NAME = 'Bluetooth Finder';
const DEFAULT_OG_LOGO = `${SITE_URL}img/appstore/icon-512.webp`;

/**
 * `lang` = hreflang for the alternate link template
 * (`{{#each meta.alternate_languages as |lang|}}` + `{{lang.lang}}`, `{{lang.url}}`).
 */
const ALTERNATE_LANGUAGE_LINKS = URLS.map(({ code, hreflang, url }) => ({
    code,
    hreflang,
    lang: hreflang,
    url,
}));

/** Native language names for the footer language switcher. */
const LANGUAGE_NATIVE_NAMES = {
    en: 'English', es: 'Español', de: 'Deutsch', fr: 'Français', it: 'Italiano',
    jp: '日本語', ko: '한국어', nl: 'Nederlands', pl: 'Polski', pt: 'Português',
    ro: 'Română', ru: 'Русский', th: 'ไทย', tr: 'Türkçe', uk: 'Українська',
    vi: 'Tiếng Việt', cn: '简体中文',
};

/** Footer language links (site-relative URLs); `current` marks the page's own locale. */
function footerLanguageLinks(currentCode) {
    return URLS.map(({ code, hreflang }) => ({
        code,
        hreflang,
        name: LANGUAGE_NATIVE_NAMES[code] || code.toUpperCase(),
        url: code === DEFAULT_LANGUAGE ? '/' : `/${code}/`,
        current: code === currentCode,
    }));
}

const HTML_LANG_BY_CODE = {
    cn: 'zh-CN',
    jp: 'ja',
    pt: 'pt-BR',
};

const OG_LOCALE_BY_LANGUAGE = {
    en: 'en_US',
    ru: 'ru_RU',
    es: 'es_ES',
    fr: 'fr_FR',
    de: 'de_DE',
    it: 'it_IT',
    pt: 'pt_BR',
    cn: 'zh_CN',
    jp: 'ja_JP',
    ko: 'ko_KR',
    nl: 'nl_NL',
    pl: 'pl_PL',
    ro: 'ro_RO',
    th: 'th_TH',
    tr: 'tr_TR',
    uk: 'uk_UA',
    vi: 'vi_VN',
};

const CANONICAL_URL_BY_LANGUAGE = new Map(URLS.map(({ code, url }) => [code, url]));

function syncWebManifest() {
    if (!fs.existsSync(WEBMANIFEST_PATH)) {
        return;
    }
    const m = JSON.parse(fs.readFileSync(WEBMANIFEST_PATH, 'utf8'));
    const rel = Array.isArray(m.related_applications) ? m.related_applications[0] : null;
    if (rel) {
        rel.url = APP_STORE_URL;
        rel.id = String(APP_ID);
    }
    fs.writeFileSync(WEBMANIFEST_PATH, `${JSON.stringify(m, null, 2)}\n`, 'utf8');
    console.log(`✅ site.webmanifest → App Store id ${APP_ID}`);
    console.log();
}

function absoluteSiteUrl(maybe) {
    if (maybe == null || maybe === '') {
        return SITE_URL;
    }
    const s = String(maybe);
    if (/^https?:\/\//i.test(s)) {
        return s;
    }
    return `${SITE_URL.replace(/\/?$/, '/')}${s.replace(/^\//, '')}`;
}

function llmsText(defaultLocaleData) {
    const appName = defaultLocaleData.header?.app_name || DEFAULT_SITE_NAME;
    const nFeatures = Array.isArray(defaultLocaleData.features?.items) ? defaultLocaleData.features.items.length : 0;
    const featureLine = nFeatures
        ? `${nFeatures} in-page feature highlights (scan, hot & cold, proximity %, device details, and more)`
        : 'Real-time scan, hot & cold guidance, proximity %, and device information';

    const version = defaultLocaleData.seo?.structured_data?.software_application?.softwareVersion;

    const lines = [
        `# ${appName}`,
        '',
        `> ${stripHtml(defaultLocaleData.meta?.description)}`,
        '',
        '## Main sections',
        `- [Home](${SITE_URL}): Bluetooth device finder app — landing, features, and download`,
        `- [Guides](${SITE_URL}guides/): Step-by-step guides for finding lost AirPods, earbuds, headphones, smartwatches and speakers`,
        `- [FAQ](${SITE_URL}#faq): Questions about the app, accuracy, and supported devices`,
        `- [Localized pages](${SITE_URL}): Hreflang landing pages for supported markets`,
        '',
        '## Guides',
        ...readGuidesData('en').guides.map(
            (g) => `- [${g.breadcrumb}](${SITE_URL}guides/${g.slug}/): ${stripHtml(g.meta_description)}`,
        ),
        '',
        ...GUIDE_LOCALES.filter(({ code }) => code !== DEFAULT_LANGUAGE).flatMap(({ code, path: guidePath }) => {
            const { shared, guides } = readGuidesData(code);
            return [
                `## ${shared.labels.guides} (${code})`,
                `- [${shared.labels.guides}](${SITE_URL}${guidePath}/): ${stripHtml(shared.hub.meta_description)}`,
                ...guides.map(
                    (g) => `- [${g.breadcrumb}](${SITE_URL}${guidePath}/${g.slug}/): ${stripHtml(g.meta_description)}`,
                ),
                '',
            ];
        }),
        '## Key facts',
        `- Product type: iOS app to find lost or nearby Bluetooth devices (e.g. AirPods, smartwatches, headphones)`,
        `- App Store: ${APP_STORE_URL} (id ${APP_ID})`,
        `- ${featureLine}`,
        `- OS: ${defaultLocaleData.app_info?.compatibility || 'Requires iOS 17.1 or later'}`,
        `- App size: ${defaultLocaleData.app_info?.file_size || '—'}`,
        `- Age rating: ${defaultLocaleData.app_info?.age_rating || '—'}`,
        `- Software version: ${version || '—'}`,
        `- Supported page languages: ${LANGUAGES.length}`,
        `- Last build date: ${BUILD_DATE_ISO}`,
        '',
        '## How it works',
        '1. Install from the App Store and allow Bluetooth when prompted.',
        '2. Scan for devices and pick the one you are looking for.',
        '3. Move using hot & cold cues and the proximity percentage until you are next to the device.',
        '',
        '## Language pages',
        ...ALTERNATE_LANGUAGE_LINKS.map(({ hreflang, url }) => `- [${hreflang}](${url})`),
        '',
        '## Contact and policies',
        `- Website: ${SITE_URL}`,
        defaultLocaleData.app_info?.developer ? `- Developer: ${defaultLocaleData.app_info.developer}` : null,
        `- Privacy: ${absoluteSiteUrl(defaultLocaleData.footer?.privacy_url)}`,
        `- Terms: ${absoluteSiteUrl(defaultLocaleData.footer?.terms_url)}`,
    ].filter(Boolean);

    return `${lines.join('\n')}\n`;
}

function readJsonFile(filePath) {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function stripHtml(value) {
    if (typeof value !== 'string') {
        return value;
    }
    return value
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getJsonPath(lang) {
    return path.join(__dirname, `${lang}.json`);
}

/**
 * Per-locale `site_preview.png` under `/{lang}/` if present, else default at site root.
 */
function getPreviewImageRelativePath(lang) {
    const relative = lang === DEFAULT_LANGUAGE ? 'site_preview.png' : `${lang}/site_preview.png`;
    const absolute = path.join(ROOT_DIR, relative);
    return fs.existsSync(absolute) ? relative : 'site_preview.png';
}

function getPreviewImageUrl(lang) {
    return `${SITE_URL}${getPreviewImageRelativePath(lang)}`;
}

function getPreviewImageLocalPath(lang) {
    return path.join(ROOT_DIR, getPreviewImageRelativePath(lang));
}

function getCanonicalUrl(meta, lang) {
    return (
        meta.canonical ||
        meta.alternate_url ||
        meta.altenate_url ||
        CANONICAL_URL_BY_LANGUAGE.get(lang) ||
        SITE_URL
    );
}

function removeAlternateMetaFields(meta) {
    for (const key of Object.keys(meta)) {
        if (key.startsWith('alternate_')) {
            delete meta[key];
        }
    }
}

async function normalizeMeta(data, lang) {
    data.meta = data.meta || {};
    removeAlternateMetaFields(data.meta);

    const canonicalUrl = getCanonicalUrl(data.meta, lang);
    const previewUrl = getPreviewImageUrl(lang);
    const previewLocalPath = getPreviewImageLocalPath(lang);

    data.meta.lang = data.meta.lang || lang;
    data.meta.html_lang = data.meta.html_lang || HTML_LANG_BY_CODE[lang] || data.meta.lang;
    data.meta.version = BUILD_TIMESTAMP;
    data.meta.canonical = canonicalUrl;
    data.meta.alternate_default = SITE_URL;
    data.meta.alternate_languages = ALTERNATE_LANGUAGE_LINKS;
    data.footer_languages = footerLanguageLinks(lang);
    data.meta.og_url = canonicalUrl;
    data.meta.twitter_url = canonicalUrl;
    data.meta.og_image = previewUrl;
    data.meta.twitter_image = previewUrl;
    data.meta.og_logo = data.meta.og_logo || DEFAULT_OG_LOGO;
    data.meta.og_site_name = data.meta.og_site_name || data.header?.app_name || DEFAULT_SITE_NAME;
    data.meta.og_locale = data.meta.og_locale || OG_LOCALE_BY_LANGUAGE[lang] || OG_LOCALE_BY_LANGUAGE.en;
    data.meta.last_updated_iso = BUILD_DATE_ISO;

    const { width, height } = await readImageDimensions(previewLocalPath);
    const w = String(width);
    const h = String(height);
    data.meta.og_image_width = w;
    data.meta.og_image_height = h;
    data.meta.twitter_image_width = w;
    data.meta.twitter_image_height = h;
}

function normalizeFooter(data) {
    if (typeof data.footer?.copyright === 'string') {
        data.footer.copyright = data.footer.copyright.replace(/\{year\}/g, String(CURRENT_YEAR));
    }
}

function ensureSeoShape(data) {
    data.seo = data.seo || {};
    data.seo.structured_data = data.seo.structured_data || {};
}

/**
 * `meta.app_store_id`, `header.download_url`, `final_cta.cta_url` and
 * any `__APP_STORE_URL__` in strings come from constants, not from JSON.
 */
function applyAppStoreFromConstants(data, lang) {
    data.meta = data.meta || {};
    data.meta.app_store_id = String(APP_ID);
    data.header = data.header || {};
    data.header.download_url = appStoreCampaignUrl(`${lang}-home-hero`);
    if (data.final_cta) {
        data.final_cta.cta_url = appStoreCampaignUrl(`${lang}-home-final`);
    }
    data.cta = buildCtaData(`${lang}-home`, lang);
    const inlineUrl = appStoreCampaignUrl(`${lang}-home-text`);

    function visit(node) {
        if (Array.isArray(node)) {
            for (const el of node) {
                visit(el);
            }
            return;
        }
        if (node && typeof node === 'object') {
            for (const k of Object.keys(node)) {
                const v = node[k];
                if (typeof v === 'string' && v.includes(APP_STORE_PLACEHOLDER)) {
                    node[k] = v.split(APP_STORE_PLACEHOLDER).join(inlineUrl);
                } else {
                    visit(v);
                }
            }
        }
    }
    visit(data);
}

/** Visible footer date; derived from build time (no manual edits in JSON). */
function localeTagForIntl(lang) {
    const og = OG_LOCALE_BY_LANGUAGE[lang];
    if (og) {
        return og.replace('_', '-');
    }
    return lang;
}

function setSeoLastUpdatedFromBuild(data, lang) {
    const d = new Date(BUILD_TIMESTAMP);
    try {
        data.seo.last_updated = d.toLocaleDateString(localeTagForIntl(lang), {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    } catch {
        data.seo.last_updated = BUILD_DATE_ISO;
    }
}

function buildOrganizationStructuredData(data) {
    if (data.seo.structured_data.organization) {
        return;
    }
    data.seo.structured_data.organization = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: data.meta?.og_site_name || data.header?.app_name || DEFAULT_SITE_NAME,
        description: stripHtml(data.meta?.description),
        url: data.meta?.canonical || SITE_URL,
        logo: data.meta?.og_logo || DEFAULT_OG_LOGO,
    };
}

function buildSoftwareApplicationStructuredData(data) {
    const app = data.seo.structured_data.software_application;
    if (!app || typeof app !== 'object') {
        return;
    }
    app.url = data.meta?.canonical;
    app.downloadUrl = APP_STORE_URL;
    if (app.offers && typeof app.offers === 'object') {
        app.offers.url = APP_STORE_URL;
    }
    delete app.aggregateRating;
    app.dateModified = BUILD_DATE_ISO;
}

function buildWebsiteStructuredData(data) {
    const fallbackName = data.meta?.og_site_name || data.header?.app_name || DEFAULT_SITE_NAME;

    if (!data.seo.structured_data.website) {
        data.seo.structured_data.website = {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: fallbackName,
            description: stripHtml(data.meta?.description),
            inLanguage: data.meta?.lang,
            url: data.meta?.canonical || SITE_URL,
        };
        return;
    }
    if (typeof data.seo.structured_data.website === 'object') {
        const w = data.seo.structured_data.website;
        w.url = data.meta?.canonical;
        w.name = w.name || fallbackName;
        w.description = w.description || stripHtml(data.meta?.description);
        w.inLanguage = w.inLanguage || data.meta?.lang;
        delete w.potentialAction;
    }
}

function buildHowToStructuredData(data) {
    if (!data.seo.structured_data.howto) {
        data.seo.structured_data.howto = {
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: stripHtml(data.meta?.title),
            description: stripHtml(data.meta?.description),
        };
    }
    if (typeof data.seo.structured_data.howto !== 'object') {
        return;
    }
    if (Array.isArray(data.how_it_works?.steps)) {
        data.seo.structured_data.howto.step = data.how_it_works.steps.map((s) => ({
            '@type': 'HowToStep',
            name: stripHtml(s?.title),
            text: stripHtml(s?.description),
        }));
    } else if (!data.seo.structured_data.howto.step) {
        data.seo.structured_data.howto.step = [];
    }
    if (!Array.isArray(data.seo.structured_data.howto.step)) {
        data.seo.structured_data.howto.step = [];
    }
    const howtoSteps = data.seo.structured_data.howto.step;
    if (Array.isArray(howtoSteps) && howtoSteps[0] && typeof howtoSteps[0] === 'object') {
        howtoSteps[0].url = APP_STORE_URL;
    }
}

function buildFaqStructuredData(data) {
    const items = Array.isArray(data.faq?.items) ? data.faq.items : Array.isArray(data.seo?.faq) ? data.seo.faq : [];

    if (items.length === 0) {
        if (!data.seo.structured_data.faqpage) {
            data.seo.structured_data.faqpage = {
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: [],
            };
        }
        return;
    }

    data.seo.structured_data.faqpage = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map((f) => ({
            '@type': 'Question',
            name: stripHtml(f?.question),
            acceptedAnswer: {
                '@type': 'Answer',
                text: stripHtml(f?.answer),
            },
        })),
    };
}

function buildBreadcrumbStructuredData(data) {
    data.seo.breadcrumb_home = data.seo.breadcrumb_home || data.meta?.title || 'Home';
    data.seo.structured_data.breadcrumb_list = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            {
                '@type': 'ListItem',
                position: 1,
                name: data.seo.breadcrumb_home,
                item: data.meta?.canonical,
            },
        ],
    };
}

async function preparePageData(data, lang) {
    await normalizeMeta(data, lang);
    normalizeFooter(data);
    ensureSeoShape(data);
    applyAppStoreFromConstants(data, lang);
    setSeoLastUpdatedFromBuild(data, lang);
    buildOrganizationStructuredData(data);
    buildSoftwareApplicationStructuredData(data);
    buildWebsiteStructuredData(data);
    buildHowToStructuredData(data);
    buildFaqStructuredData(data);
    buildBreadcrumbStructuredData(data);
    return data;
}

/* ------------------------------------------------------------------ */
/* Guide pages per locale (GUIDE_LOCALES in constants.js):             */
/*   en → /guides/<slug>/  es → /es/guias/<slug>/  de → /de/ratgeber/<slug>/  fr → /fr/guides/<slug>/  it → /it/guide/<slug>/  jp → /jp/guides/<slug>/  ko → /ko/guides/<slug>/  nl → /nl/gidsen/<slug>/  pl → /pl/poradniki/<slug>/  pt → /pt/guias/<slug>/  ro → /ro/ghiduri/<slug>/  ru → /ru/instrukcii/<slug>/  th → /th/guides/<slug>/  tr → /tr/rehberler/<slug>/  uk → /uk/instrukciyi/<slug>/  vi → /vi/huong-dan/<slug>/ */
/* ------------------------------------------------------------------ */

const cachedGuidesData = new Map();

function guideLocale(code) {
    const loc = GUIDE_LOCALES.find((l) => l.code === code);
    if (!loc) {
        throw new Error(`Unknown guide locale "${code}"`);
    }
    return loc;
}

function readGuidesData(code = DEFAULT_LANGUAGE) {
    if (!cachedGuidesData.has(code)) {
        // Labels of the guide pages and the hub: the `guides` block of build/<code>.json; guides: build/guides/[<code>/]<slug>.json.
        const shared = readJsonFile(getJsonPath(code)).guides;
        const data = { shared, guides: readGuideFiles(code) };
        if (typeof shared.footer?.copyright === 'string') {
            shared.footer.copyright = shared.footer.copyright.replace(/\{year\}/g, String(CURRENT_YEAR));
        }
        cachedGuidesData.set(code, data);
    }
    return cachedGuidesData.get(code);
}

function guidesBaseUrl(code) {
    return `${SITE_URL}${guideLocale(code).path}/`;
}

function guideCanonicalUrl(code, slug) {
    return `${guidesBaseUrl(code)}${slug}/`;
}

/** hreflang alternates for a guide (or the hub when `group` is the hub group). */
function guideAlternates(group) {
    const out = [];
    for (const loc of GUIDE_LOCALES) {
        if (group[loc.code]) {
            out.push({ hreflang: loc.hreflang, url: group[loc.code] });
        }
    }
    if (group.en) {
        out.push({ hreflang: 'x-default', url: group.en });
    }
    return out;
}

/** Finds the hreflang group (from constants) that contains `url`. */
function guideGroupFor(url) {
    return GUIDE_GROUPS.find((g) => Object.values(g).includes(url)) || { [DEFAULT_LANGUAGE]: url };
}

function guideLastUpdatedLabel(shared) {
    const d = new Date(BUILD_TIMESTAMP);
    try {
        return d.toLocaleDateString(shared.date_locale || 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch {
        return BUILD_DATE_ISO;
    }
}

function buildGuideMeta({ title, description, keywords, canonical, ogImageAlt, shared, campaign }) {
    return {
        app_store_url_nav: appStoreCampaignUrl(`${campaign}-nav`),
        app_store_url_top: appStoreCampaignUrl(`${campaign}-top`),
        app_store_url_box: appStoreCampaignUrl(`${campaign}-box`),
        title,
        description,
        keywords: keywords || '',
        author: shared.site_name,
        canonical,
        og_image: `${SITE_URL}site_preview.png`,
        og_image_alt: ogImageAlt,
        og_site_name: shared.site_name,
        app_store_id: String(APP_ID),
        app_store_url: APP_STORE_URL,
        version: BUILD_TIMESTAMP,
        last_updated: guideLastUpdatedLabel(shared),
        alternates: guideAlternates(guideGroupFor(canonical)),
    };
}

function guideHomeUrl(shared) {
    return absoluteSiteUrl(shared.home_url || '/');
}

function buildGuideStructuredData(guide, canonical, shared, code) {
    const publisher = {
        '@type': 'Organization',
        name: shared.site_name,
        url: SITE_URL,
        logo: { '@type': 'ImageObject', url: DEFAULT_OG_LOGO },
    };
    return {
        article: {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: stripHtml(guide.h1),
            description: stripHtml(guide.meta_description),
            mainEntityOfPage: canonical,
            url: canonical,
            inLanguage: shared.lang || code,
            dateModified: BUILD_DATE_ISO,
            image: `${SITE_URL}site_preview.png`,
            author: publisher,
            publisher,
        },
        howto: {
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: stripHtml(guide.steps_title),
            description: stripHtml(guide.quick_answer),
            inLanguage: shared.lang || code,
            step: (guide.steps || []).map((s, i) => ({
                '@type': 'HowToStep',
                position: i + 1,
                name: stripHtml(s.title),
                text: stripHtml(s.description),
                ...(i === 0 ? { url: APP_STORE_URL } : {}),
            })),
        },
        faqpage: {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            inLanguage: shared.lang || code,
            mainEntity: (guide.faq || []).map((f) => ({
                '@type': 'Question',
                name: stripHtml(f.question),
                acceptedAnswer: { '@type': 'Answer', text: stripHtml(f.answer) },
            })),
        },
        breadcrumb_list: {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: shared.labels.home, item: guideHomeUrl(shared) },
                { '@type': 'ListItem', position: 2, name: shared.labels.guides, item: guidesBaseUrl(code) },
                { '@type': 'ListItem', position: 3, name: stripHtml(guide.breadcrumb), item: canonical },
            ],
        },
    };
}

function buildGuidesHubStructuredData(guides, shared, code) {
    const canonical = guidesBaseUrl(code);
    return {
        collection_page: {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: stripHtml(shared.hub.meta_title),
            description: stripHtml(shared.hub.meta_description),
            url: canonical,
            inLanguage: shared.lang || code,
            dateModified: BUILD_DATE_ISO,
            hasPart: guides.map((g) => ({
                '@type': 'Article',
                headline: stripHtml(g.h1),
                url: guideCanonicalUrl(code, g.slug),
            })),
        },
        breadcrumb_list: {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: shared.labels.home, item: guideHomeUrl(shared) },
                { '@type': 'ListItem', position: 2, name: shared.labels.guides, item: canonical },
            ],
        },
    };
}

/** Template data of one guide page (`guide` from build/guides/[<code>/]<slug>.json). */
function guidePageData(code, guide) {
    const { shared } = readGuidesData(code);
    const languageCode = LANGUAGES.includes(code) ? code : DEFAULT_LANGUAGE;
    const canonical = guideCanonicalUrl(code, guide.slug);
    return {
        meta: buildGuideMeta({
            title: guide.meta_title,
            description: guide.meta_description,
            keywords: guide.keywords,
            canonical,
            ogImageAlt: guide.h1,
            shared,
            campaign: `${code}-g-${guideCampaignCode(guide)}`,
        }),
        shared,
        guide,
        cta: buildCtaData(`${code}-g-${guideCampaignCode(guide)}`, languageCode),
        footer_languages: footerLanguageLinks(languageCode),
        structured_data: buildGuideStructuredData(guide, canonical, shared, code),
    };
}

/** Template data of the guides hub of a language. */
function hubPageData(code) {
    const { shared, guides } = readGuidesData(code);
    const loc = guideLocale(code);
    const languageCode = LANGUAGES.includes(code) ? code : DEFAULT_LANGUAGE;
    return {
        meta: buildGuideMeta({
            title: shared.hub.meta_title,
            description: shared.hub.meta_description,
            canonical: guidesBaseUrl(code),
            ogImageAlt: shared.hub.h1,
            shared,
            campaign: `${code}-hub`,
        }),
        shared,
        cta: buildCtaData(`${code}-hub`, languageCode),
        footer_languages: footerLanguageLinks(languageCode),
        hub_items: guides.map((g) => ({
            url: `/${loc.path}/${g.slug}/`,
            title: g.breadcrumb,
            teaser: g.meta_description,
        })),
        structured_data: buildGuidesHubStructuredData(guides, shared, code),
    };
}

async function homePageData(lang) {
    return preparePageData(readJsonFile(getJsonPath(lang)), lang);
}

module.exports = {
    init(ctx) {
        readImageDimensions = ctx.readImageDimensions;
        qrSvg = ctx.qrSvg;
        syncWebManifest();
    },
    /**
     * Guides of a language in display order: build/guides/[<code>/]<slug>.json. `related` holds ready links here
     * (not slugs), so it is left out of the generator's copy; prepareGuide uses the guide from the file.
     */
    readGuides(lang) {
        return readGuidesData(lang).guides.map(({ related, ...guide }) => guide);
    },
    /** The home page is prepared from its locale JSON alone (the generator's own data steps are off). */
    prepareHome(data, ctx) {
        return homePageData(ctx.lang);
    },
    prepareGuide(data, ctx) {
        const guide = readGuidesData(ctx.lang).guides.find(({ slug }) => slug === ctx.guide.slug);
        return guidePageData(ctx.lang, guide);
    },
    prepareHub(data, ctx) {
        return hubPageData(ctx.lang);
    },
    /** `build.llms` in website.config.js. */
    async llms() {
        return llmsText(await homePageData(DEFAULT_LANGUAGE));
    },
};
