// The arithmetic of a paper's clock, with no browser in it.
export const WARN_AT = 300, MARGIN = 5000; // seconds left at the one warning; how far, in milliseconds, the device's two clocks may differ before the server is asked again
export const leftAt = (base, mono) => (base.left === null ? null : Math.max(0, Math.ceil(base.left - (mono - base.mono) / 1000)));
