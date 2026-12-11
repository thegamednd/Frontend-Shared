// Counts time for steadyInterval. Browsers slow the timers of a page nobody is
// looking at to as little as one a minute, but leave a worker's alone.
self.onmessage = ({ data: ms }) => setInterval(() => self.postMessage(null), ms);
