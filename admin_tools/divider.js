/* The bar between the visuals and the settings, in the folio editor and in the book editor: drag it, or use
   the arrow keys; a double click puts it back. Both editors keep the same width, on this computer.

   ATH.divider(box) -> the bar, to put in box (the grid). Sets --side on it: the width of the settings, in px.
   Look: divider.css. */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const KEY = 'athenaeum.studio.side', LEAST = 300, VISUALS = 340;   // the least width of each side

ATH.divider = function (box) {
    const bar = document.createElement('div');
    bar.className = 'divider'; bar.tabIndex = 0; bar.title = 'Drag to resize; double-click to reset';
    bar.setAttribute('role', 'separator'); bar.setAttribute('aria-orientation', 'vertical'); bar.setAttribute('aria-label', 'Width of the settings');
    const keep = w => { try { if (w) localStorage.setItem(KEY, w); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } };
    const kept = () => { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } };
    const width = () => box.getBoundingClientRect().right - bar.getBoundingClientRect().right;
    const set = w => {
        w = w && Math.round(Math.max(LEAST, Math.min(box.clientWidth - VISUALS, w)));
        if (w) box.style.setProperty('--side', `${w}px`); else box.style.removeProperty('--side');
        return w;
    };
    let grab = null;   // how far from the bar's edge it was taken
    bar.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); grab = bar.getBoundingClientRect().right - e.clientX; bar.setPointerCapture(e.pointerId); bar.classList.add('on'); });
    bar.addEventListener('pointermove', e => { if (grab !== null) set(box.getBoundingClientRect().right - e.clientX - grab); });
    const drop = () => { if (grab === null) return; grab = null; bar.classList.remove('on'); keep(Math.round(width())); };
    bar.addEventListener('pointerup', drop); bar.addEventListener('pointercancel', drop);
    bar.addEventListener('dblclick', () => { set(0); keep(0); });
    bar.addEventListener('keydown', e => {
        const way = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (!way) return;
        e.preventDefault(); e.stopPropagation(); keep(set(width() + way * 24));
    });
    new ResizeObserver(() => { if (grab === null && kept()) set(kept()); }).observe(box);   // (a smaller window takes from the settings, and gives it back)
    return bar;
};
})(window.Athenaeum);
