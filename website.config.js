/**
 * website-deploy configuration (see website-deploy/README.md): pages, sitemap, validators, previews,
 * IndexNow, Google Indexing API, Search Console. Everything is derived from build/constants.js;
 * templates, partials, locale JSON (build/<lang>.json) and guides (build/guides/[<lang>/]<slug>.json) live in build/.
 */
const site = require('./build/constants');

module.exports = {
    build: {
        site,
        siteName: 'Bluetooth Finder',
        styleCss: 'site.css',
        ogLogo: `${site.SITE_URL}img/appstore/icon-512.webp`,
        // Every locale JSON is complete: a missing key means "not on this page", not "use English".
        localeFallback: false,
        // og:image of each language is its own site_preview.png (two sizes on this site).
        previewDimensionsFromFile: true,
        // /pt/ is Brazilian Portuguese.
        ogLocaleByLanguage: { pt: 'pt_BR' },
        // The footer of a guide or hub links to the same page in the other languages.
        guideLanguageLinks: true,
        // llms.txt is a short index; llms-full.txt has the guide texts, the guides of every language and the Q&A.
        llmsFull: true,
        // First-screen rules of site.css, inlined in <head> (partials/head.html); site.css itself loads without blocking.
        // List everything visible before the first scroll: the home hero and the top of guide and hub pages.
        criticalCss: {
            selectors: [
                ':root', '*', 'html', 'body', 'h1', 'h2', '.container',
                '.hero', '.hero-content', '.logo-wrapper', '.logo', '.subtitle', '.hero-meta', '.cta-button',
                '.qr-card', '.android-note', '.sticky-cta',
                '.guide-nav', '.guide-nav-brand', '.guide-nav-cta', '.guide-article', '.guide-breadcrumbs', '.guide-header',
                '.guide-updated', '.guide-answer', '.tldr-box', '.tldr-label', '.tldr-text', '.guide-inline-cta', '.guide-section', '.guide-section a',
                '.guide-hub', '.guide-hub-grid', '.guides-grid', '.guide-card', '.guide-card-link'
            ]
        },
        // `__APP_STORE_URL__` inside locale texts: a link with its own campaign.
        appStorePlaceholderUrl: (lang) => site.appStoreCampaignUrl(`${lang}-home-text`),
        // site.webmanifest is kept as written (its name is longer than siteName; the App Store entry is already there).
        webManifest: false
    },
    // `npm run qr` (run once): the "scan with your iPhone" code of each language → build/partials/qr.<lang>.html, `{{> qr}}` in templates.
    qr: { url: (lang) => site.appStoreCampaignUrl(`${lang}-qr`) }
};
