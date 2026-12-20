// Saved settings and lesson progress. Some browser settings block storage outright; the game then plays on and forgets them.
let s = null; try { s = window.localStorage; } catch { /* blocked */ }
export const store = s || {};
