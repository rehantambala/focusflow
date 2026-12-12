// The outline of one upload as a tree. <details> and <summary> open and close from the keyboard without any code of ours.
import { createElement as h } from "react";

export default function Tree({ nodes, label = n => n.title, depth = 0 }) {
  return h("ul", { className: "tree" }, nodes.map((n, i) => h("li", { key: i },
    n.children?.length ? h("details", { open: depth === 0 }, h("summary", null, label(n)), h(Tree, { nodes: n.children, label, depth: depth + 1 })) : h("span", { className: "leaf" }, label(n)))));
}
