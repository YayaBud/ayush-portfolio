// The opening waits for the two canvases it is made of. Each says when it has drawn once (or that it never will).

const missing = new Set(['ground', 'eye']);
let open: () => void = () => {};
export const firstFrame = new Promise<void>((r) => (open = r));
export const drawn = (who: 'ground' | 'eye') => {
  missing.delete(who);
  if (!missing.size) open();
};
