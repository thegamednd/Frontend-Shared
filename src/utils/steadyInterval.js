/**
 * setInterval that keeps its pace while the tab is in the background.
 * @param {Function} callback
 * @param {number} ms
 * @returns {Function} stops it
 */
export function steadyInterval(callback, ms) {
    try {
        const worker = new Worker(new URL('../workers/tick.worker.js', import.meta.url));
        worker.onmessage = callback;
        worker.postMessage(ms);
        return () => worker.terminate();
    } catch {
        const timer = setInterval(callback, ms);
        return () => clearInterval(timer);
    }
}
