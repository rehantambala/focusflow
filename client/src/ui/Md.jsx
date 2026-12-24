import { Component, Suspense, lazy } from "react";

const Rich = lazy(() => import("../lib/rich-view.js"));
const MARKED = /[$*_`#\\|>]|^\s*(?:[-+]|\d+[.)])\s/m; // without any of these there is nothing to set, and nothing is downloaded

// If the renderer cannot be fetched or fails on some text, the text is still shown.
class Plain extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.text : this.props.children; }
}
export default function Md({ children, inline }) {
  const text = String(children ?? "");
  if (!MARKED.test(text)) return text;
  return <Plain text={text}><Suspense fallback={text}><Rich text={text} inline={inline} /></Suspense></Plain>;
}
