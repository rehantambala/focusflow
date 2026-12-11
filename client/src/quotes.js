// The quote of the day. The list is short on purpose: every entry was checked against a source, and `checked` says which.
// Wording that could not be checked is not here. Add an entry only after its wording and source have been read.
export const QUOTES = [
  { text: "The first principle is that you must not fool yourself—and you are the easiest person to fool.", author: "Richard Feynman", source: "Caltech commencement address, 1974", checked: "Caltech's published text of the address" },
  { text: "If I have seen further, it is by standing on the shoulders of giants.", author: "Isaac Newton", source: "Letter to Robert Hooke, 5 February 1675/6; spelling modernised", checked: "Historical Society of Pennsylvania description of the letter; Wikiquote" },
  { text: "I have no special talents. I am only passionately curious.", author: "Albert Einstein", source: "Letter to Carl Seelig, 11 March 1952; translated", checked: "Einstein Archives 39-013 as cited by Wikiquote and Mental Floss; the German wording is a translation, so English versions vary" },
  { text: "What we hope ever to do with ease, we may learn first to do with diligence.", author: "Samuel Johnson", source: "Life of Milton", checked: "samueljohnson.com index of his works; some printings read “must” for “may”" },
  { text: "The highest education is that which does not merely give us information but makes our life in harmony with all existence.", author: "Rabindranath Tagore", source: "", checked: "wording agrees across infed.org and several quotation sites; the work it comes from was not confirmed, so none is named" },
];
// Days since 1 January 1970 in the reader's own calendar, so the quote changes at their midnight.
export const dayNumber = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
export const quoteFor = (d = new Date(), list = QUOTES) => list[((dayNumber(d) % list.length) + list.length) % list.length];
