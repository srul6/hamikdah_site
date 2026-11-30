import { useEffect } from 'react';
import { SITE_URL } from '../config';

const SITE_NAME = 'חנות המקדש';

/**
 * Per-page title, canonical and (optionally) robots noindex for static pages.
 * index.html ships a homepage canonical; this updates that same tag in place
 * (no duplicate canonicals) and restores the previous values on unmount.
 */
export default function PageSeo({ title, path, noindex = false }) {
    useEffect(() => {
        if (typeof document === 'undefined') return undefined;

        const previousTitle = document.title;
        if (title) document.title = `${title} | ${SITE_NAME}`;

        let canonical = document.head.querySelector('link[rel="canonical"]');
        const previousCanonical = canonical ? canonical.getAttribute('href') : null;
        if (path) {
            if (!canonical) {
                canonical = document.createElement('link');
                canonical.setAttribute('rel', 'canonical');
                document.head.appendChild(canonical);
            }
            canonical.setAttribute('href', `${SITE_URL}${path}`);
        }

        let robots = null;
        if (noindex) {
            robots = document.createElement('meta');
            robots.setAttribute('name', 'robots');
            robots.setAttribute('content', 'noindex, follow');
            robots.setAttribute('data-page-seo', '');
            document.head.appendChild(robots);
        }

        return () => {
            document.title = previousTitle;
            if (canonical && path) {
                if (previousCanonical) canonical.setAttribute('href', previousCanonical);
                else canonical.remove();
            }
            if (robots) robots.remove();
        };
    }, [title, path, noindex]);

    return null;
}
