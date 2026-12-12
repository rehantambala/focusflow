// Google's button takes its width in pixels only, at most 400, and cannot be stretched with CSS without breaking its drawing.
// So the width of the box it sits in is measured and passed in, and the button is drawn again when that width or the theme changes.
export const buttonWidth = boxWidth => Math.min(400, Math.floor(boxWidth));
export function keepButtonDrawn(box, gsi, { Resize = window.ResizeObserver, Mutation = window.MutationObserver, root = document.documentElement } = {}) {
  let drawn = "";
  const draw = () => {
    const width = buttonWidth(box.clientWidth), key = `${width} ${root.dataset.theme || ""}`;
    if (width <= 0 || key === drawn) return; // nothing to draw into yet, or nothing has changed
    drawn = key; box.replaceChildren();
    gsi.renderButton(box, { theme: "outline", size: "large", text: "continue_with", width });
  };
  const size = new Resize(draw), theme = new Mutation(draw);
  size.observe(box); theme.observe(root, { attributes: true, attributeFilter: ["data-theme"] }); draw();
  return () => { size.disconnect(); theme.disconnect(); };
}
