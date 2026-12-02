/* ============================================================================
   TUMULT — PILOT ART (browser only)
   Art belongs to a clade pair, not to a hero. A pilot is human plus two clades;
   a painting shows one pair, head clade first. A hero is shown with the painting
   of their own pair when one exists, else the nearest stand-in (one that shares
   their clades, the head clade first), else their clades' marks on a disc.
   Tumult and Cosmic Shore share this art: as either game paints a new pair it
   slots in here, and every pair is meant to be supported in the end
   (Garrett, 2026-11-13). The paintings are inlined from assets/ (assets/README.md).
   ========================================================================== */
(function (T) {
  const U = (T.UI = T.UI || {});

  // The paintings and the fit are data (src/data/pilot-art.js), so the server names the same one.
  U.PILOT_ART = T.PILOT_ART;
  /** The callsign a painting's pilot flies: their own field, else the key it was made for. */
  U.callsignOf = (a) => (a ? a.callsign || a.key : '');
  U.ART_BY = {};
  U.PILOT_ART.forEach((a) => (U.ART_BY[a.key] = a));

  const art = (k) => (T.ART && T.ART[k]) || null;
  const cladesOf = (h) => (h.species || []).filter((s) => s !== 'human');
  U.artFit = T.artFit;
  U.artForPair = T.artForPair;
  /**
   * The painting a hero is shown with. Within a squad no two heroes share a face: heroes take theirs in
   * squad order, and a hero not yet in the squad (one being drafted) takes what the squad has left.
   */
  U.pilotOf = function (h) {
    if (!h) return null;
    const squad = (U.run && U.run.heroes) || [];
    const taken = new Set();
    for (const s of squad) {
      if (!s) continue; // a seat still drafting
      const a = U.artForPair(cladesOf(s), taken);
      if (s === h || s.id === h.id) return a;
      if (a) taken.add(a.key);
    }
    return U.artForPair(cladesOf(h), taken);
  };
  /** True when the painting is of exactly this hero's pair, false for a stand-in. */
  U.isExact = (a, h) => !!a && cladesOf(h).every((c) => a.clades.includes(c));
  U.portraitSrc = (a) => (a ? art('pilot/' + a.key) : null);
  U.sceneSrc = (a) => (a ? art('scene/' + a.key) : null);
  /** A round portrait; with no painting, the hero's clade marks on a disc. */
  U.portrait = function (h, cls) {
    const a = U.pilotOf(h);
    const src = U.portraitSrc(a);
    if (src) {
      const tip = U.isExact(a, h) ? '' : ` data-tip="Stand-in portrait: ${a.name}, ${a.clades.join(' and ')}"`;
      return `<span class="pfp ${cls || ''}"${tip}><img src="${src}" alt="" draggable="false"></span>`;
    }
    const marks = cladesOf(h)
      .map((s) => (T.SPECIES[s] ? U.icClade(s) : ''))
      .join('');
    return `<span class="pfp ${cls || ''} none">${marks || '?'}</span>`;
  };
})(typeof window !== 'undefined' ? (window.T = window.T || {}) : (global.T = global.T || {}));
