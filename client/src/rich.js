// Text written by the model, or taken from a learner's notes, as Markdown with formulas. No HTML of its own gets through: it is
// sanitised before KaTeX adds its markup, and links and pictures are reduced to their words.
import { createElement as h } from "react";
import Markdown from "react-markdown"; import remarkMath from "remark-math"; import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"; import "katex/contrib/mhchem";

const schema = { ...defaultSchema, attributes: { ...defaultSchema.attributes, code: [["className", /^language-./, "math-inline", "math-display"]] } };
const BLOCKS = ["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "pre", "hr", "table"];
// Models often write \( … \) and \[ … \]; Markdown would swallow the backslashes, so they become dollar signs first.
export const dollars = v => String(v ?? "")
  .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m}$$`).replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`)
  .replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => `\n$$\n${m.trim()}\n$$\n`);

export default function Rich({ text, inline }) {
  return h(Markdown, { remarkPlugins: [remarkMath], rehypePlugins: [[rehypeSanitize, schema], rehypeKatex],
    disallowedElements: inline ? ["img", "a", ...BLOCKS] : ["img", "a"], unwrapDisallowed: true }, dollars(text));
}
