import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followInternalLinks } from '../internalLinks';

let router;
let stop;
let reloaded;

beforeEach(() => {
    router = {
        resolve: (path) => ({
            // The catch-all route matches what no page does
            matched: [{ path: path.startsWith('/files/') ? '/:pathMatch(.*)*' : path }],
        }),
        push: vi.fn(),
    };
    stop = followInternalLinks(router);
    // Runs last: was the browser left to follow the link itself?
    reloaded = null;
    window.addEventListener('click', onWindow);
});
afterEach(() => {
    stop();
    window.removeEventListener('click', onWindow);
    document.body.innerHTML = '';
});
function onWindow(event) {
    reloaded = !event.defaultPrevented;
    event.preventDefault();
}
function click(html, init = {}) {
    document.body.innerHTML = html;
    document.querySelector('a *, a').dispatchEvent(
        new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            ...init,
        })
    );
}

describe('followInternalLinks', () => {
    it('follows a plain link to the site without a reload', () => {
        click('<a href="/library/elves?x=1#top">Elves</a>');
        expect(router.push).toHaveBeenCalledWith('/library/elves?x=1#top');
        expect(reloaded).toBe(false);
    });

    it.each([
        ['another site', '<a href="https://example.com/a">x</a>'],
        ['a new tab', '<a href="/library" target="_blank">x</a>'],
        ['a download', '<a href="/library" download>x</a>'],
        ['a file that is not a page', '<a href="/files/a.pdf">x</a>'],
        ['an email address', '<a href="mailto:a@example.com">x</a>'],
        ['a heading on this page', '<a href="#top">x</a>'],
        ['a script link', '<a href="javascript:void(0)">x</a>'],
        [
            'a link being edited',
            '<div contenteditable="true"><a href="/library">x</a></div>',
        ],
    ])('leaves %s to the browser', (name, html) => {
        click(html);
        expect(router.push).not.toHaveBeenCalled();
        expect(reloaded).toBe(true);
    });

    it('leaves ctrl+click to the browser', () => {
        click('<a href="/library">x</a>', { ctrlKey: true });
        expect(router.push).not.toHaveBeenCalled();
    });

    it('leaves a link something else has already handled', () => {
        document.body.addEventListener('click', (e) => e.preventDefault(), {
            once: true,
        });
        click('<a href="/library">x</a>');
        expect(router.push).not.toHaveBeenCalled();
    });
});
