/**
 * Links inside articles, reports and the Lorekeeper's answers are plain anchors,
 * which reload the whole site and so end a recording. Send the ones that lead to
 * a page of the site through the router instead.
 * @param {import('vue-router').Router} router
 * @returns {Function} stops it
 */
export function followInternalLinks(router) {
    // The apps' catch-all route matches anything, so it does not make a path a page
    const isPage = (path) => {
        const { matched } = router.resolve(path);
        return matched.length > 0 && !matched.some((route) => route.path.includes(':pathMatch'));
    };

    function onClick(event) {
        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) return;
        const link = event.target.closest?.('a[href]');
        if (!link || (link.target && link.target !== '_self')) return;
        if (link.hasAttribute('download')) return;
        if (link.getAttribute('href').startsWith('#')) return;
        // A link in an open editor is being written, not followed
        if (link.closest('[contenteditable="true"]')) return;
        const url = new URL(link.href, window.location.href);
        if (url.origin !== window.location.origin) return;
        const path = url.pathname + url.search + url.hash;
        if (!isPage(path)) return;
        event.preventDefault();
        router.push(path);
    }

    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
}
