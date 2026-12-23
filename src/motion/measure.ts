// Positions that ignore transforms. Everything on the page is moved by transforms while it scrolls, so
// getBoundingClientRect would measure the choreography instead of the layout.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** layout box of `el` relative to `root` (null: the document) */
export function layoutBox(el: HTMLElement, root: HTMLElement | null = null): Box {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}
