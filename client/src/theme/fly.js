// A wrong answer leaves the page and enters the book in the bar. Decorative: the words beside the question say the same. With motion reduced nothing is drawn.
import { isStill } from "../lib/nav.js"; import { EASE } from "./motion.js";
export function fly(words, from) {
  const book = document.getElementById("book"); if (isStill() || !book || !from?.animate) return;
  const a = from.getBoundingClientRect(), z = book.getBoundingClientRect(), el = Object.assign(document.createElement("div"), { className: "fly", textContent: words }); el.setAttribute("aria-hidden", "true");
  el.style.left = `${Math.max(0, a.x)}px`; el.style.top = `${Math.max(70, Math.min(innerHeight - 90, a.y))}px`; document.body.append(el);
  const w = el.getBoundingClientRect(), dx = z.x + z.width / 2 - w.x - w.width / 2, dy = z.y + z.height / 2 - w.y - w.height / 2, gone = () => el.remove();
  el.animate([{ transform: "none", opacity: 0 }, { transform: "translate(0,-14px) rotate(-3deg)", opacity: 1, offset: .22 }, { transform: `translate(${dx * .55}px,${dy * .55 - 60}px) rotate(7deg) scale(.62)`, opacity: 1, offset: .65 }, { transform: `translate(${dx}px,${dy}px) scale(.06)`, opacity: 1 }], { duration: 1150, easing: "cubic-bezier(.45,0,.3,1)" })
    .finished.then(() => { gone(); book.animate([{ transform: "none" }, { transform: "scale(1.14)" }, { transform: "none" }], { duration: 280, easing: EASE.out }); }, gone);
}
