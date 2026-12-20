// Shotbook logo mark ("máy ảnh có khoen lịch") — the single source for every icon file (docs/20 §1.9).
// Drawn on the Android adaptive-icon grid (108×108); the art sits inside the r33 safe circle.

/** Art is drawn around (54, 56) and scaled 0.9 into the centre of the 108 grid. */
const PLACE = 'translate(54 54) scale(0.9) translate(-54 -56)';

/**
 * The mark as SVG elements in `fg`, with the cut-outs (ring outlines, lens gap) transparent.
 * `id` keeps mask ids unique when several marks share one document.
 */
export function markElements(fg, id = 'm') {
  return `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="108" height="108">
<rect x="0" y="0" width="108" height="108" fill="#fff"/>
<rect x="30.5" y="34" width="6.5" height="14" rx="3.25" fill="none" stroke="#000" stroke-width="2.5"/>
<rect x="71" y="34" width="6.5" height="14" rx="3.25" fill="none" stroke="#000" stroke-width="2.5"/>
<circle cx="54" cy="60" r="14.5" fill="#000"/>
<circle cx="54" cy="60" r="8.5" fill="none" stroke="#fff" stroke-width="3"/>
<circle cx="49.5" cy="55.5" r="2" fill="#fff"/>
</mask></defs>
<g transform="${PLACE}" mask="url(#${id})" fill="${fg}">
<rect x="24" y="42" width="60" height="37" rx="10"/>
<rect x="43" y="33" width="22" height="14" rx="4"/>
<rect x="30.5" y="34" width="6.5" height="14" rx="3.25"/>
<rect x="71" y="34" width="6.5" height="14" rx="3.25"/>
</g>`;
}

export const INK = '#1F2E26';
export const CREAM = '#F3EFE7';

/** Full 108 grid, transparent background: Android adaptive foreground / monochrome layer. */
export function layerSvg(fg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">${markElements(fg)}</svg>`;
}

/** Visible 72×72 window of the grid on a solid background: iOS icon, apple-touch-icon. */
export function squareSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72"><rect x="18" y="18" width="72" height="72" fill="${INK}"/>${markElements(CREAM)}</svg>`;
}

/** Rounded ink tile on transparent: splash image, favicon. */
export function tileSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72"><rect x="18" y="18" width="72" height="72" rx="16" fill="${INK}"/>${markElements(CREAM)}</svg>`;
}
