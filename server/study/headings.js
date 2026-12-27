// The outline of a file from its own headings, when the layout engine found enough of them: a heading of level n sits under the last one above it.
export function headingTree(pages) {
  const heads = pages.flatMap(p => (p.headings || []).map(h => ({ ...h, title: String(h.title).replace(/[#*_`]/g, "").trim().slice(0, 120) }))).filter(h => h.title);
  if (heads.length < 3) return null;
  const root = { children: [] }, stack = [{ level: 0, node: root }];
  for (const h of heads.slice(0, 200)) {
    while (stack.length > 1 && stack.at(-1).level >= h.level) stack.pop();
    const node = { title: h.title, children: [] }; stack.at(-1).node.children.push(node); stack.push({ level: h.level, node });
  }
  return root.children;
}
