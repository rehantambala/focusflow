// The mind map of one upload: its title, the topics, then their sub-topics. It is one nested list, so a screen reader hears the same map that is
// drawn; style.css draws the branches beside it on a wide screen, and indents the list on a narrow one.
import { createElement as h } from "react";

const Branch = ({ nodes, label, name }) => h("ul", { role: "list", ...(name && { "aria-label": name }) }, nodes.map((n, i) => h("li", { key: i },
  h("div", { className: "map-n" }, label(n)), n.children?.length > 0 && h(Branch, { nodes: n.children, label }))));
export default function Tree({ nodes, title, name, label = n => n.title }) {
  return h("div", { className: "map" }, h("p", { className: "map-t" }, title), h(Branch, { nodes, label, name }));
}
