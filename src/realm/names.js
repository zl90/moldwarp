// Names that players choose: letters, digits and a few signs, and nothing that a page could mistake for its own code.
export const cleanName = (s, max = 28) => (typeof s === 'string' ? s : '').replace(/[^\p{L}\p{N} '’.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
