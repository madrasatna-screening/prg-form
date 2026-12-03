/* Every date box shows day/month/year (02/12/2026), whatever language the browser is set to.
   The real date box stays underneath: it still keeps the value as yyyy-mm-dd and still opens the calendar.
   Only what you see on top changes. Boxes added later (pop-ups, new rows) are handled too. */
(() => {
  if (window.__dateFmt) return;
  window.__dateFmt = true;

  const css = document.createElement("style");
  css.textContent =
    ".dfw{position:relative;display:flex;min-width:0}" +
    ".dfw>input[type=date]{flex:1 1 auto;width:100%;min-width:0}" +
    /* the day/month/year text sits on top with the box's own background, covering the browser's text
       but not the calendar icon (Firefox colours the icon like the text, so the text can't simply be made invisible) */
    ".dfw>.dft{position:absolute;display:flex;align-items:center;pointer-events:none;box-sizing:border-box;" +
    "direction:ltr;white-space:nowrap;overflow:hidden;font-variant-numeric:tabular-nums}" +
    "#sheet.pdfmode .dfw>.dft{display:none}" +
    "@media print{.dfw>.dft{display:none!important}}";
  document.head.appendChild(css);

  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const show = v => /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v.split("-").reverse().join("/") : "";

  function enhance(el) {
    if (el.dataset.dfw || el.type !== "date") return;
    el.dataset.dfw = "1";
    // keep the box the size it had: full width where it filled its place, its own width otherwise
    const box = el.getBoundingClientRect(), par = el.parentElement.getBoundingClientRect(), csb = getComputedStyle(el);
    const fills = box.width > 0 && box.width >= par.width - parseFloat(getComputedStyle(el.parentElement).paddingLeft) - parseFloat(getComputedStyle(el.parentElement).paddingRight) - 2;
    const wrap = document.createElement("span");
    wrap.className = "dfw";
    if (fills || !box.width) { wrap.style.flex = "1 1 auto"; wrap.style.width = "100%"; }
    else { wrap.style.display = "inline-flex"; wrap.style.flex = csb.flex; wrap.style.width = box.width + "px"; }
    el.parentNode.insertBefore(wrap, el);
    wrap.appendChild(el);
    const txt = document.createElement("span");
    txt.className = "dft";
    wrap.appendChild(txt);

    const place = () => {
      const cs = getComputedStyle(el), rtl = cs.direction === "rtl";
      txt.style.font = cs.font;
      txt.style.color = cs.getPropertyValue("--df-color") || "#111";
      const bl = parseFloat(cs.borderLeftWidth), br = parseFloat(cs.borderRightWidth);
      txt.style.top = cs.borderTopWidth; txt.style.bottom = cs.borderBottomWidth;
      txt.style.background = cs.backgroundColor;
      txt.style.borderRadius = cs.borderRadius;
      // the calendar icon sits on the left in a right-to-left page, on the right otherwise: leave it uncovered
      if (rtl) { txt.style.right = br + "px"; txt.style.left = "30px"; txt.style.paddingRight = cs.paddingRight; txt.style.justifyContent = "flex-end"; }
      else { txt.style.left = bl + "px"; txt.style.right = "30px"; txt.style.paddingLeft = cs.paddingLeft; txt.style.justifyContent = "flex-start"; }
    };
    const upd = () => {
      txt.textContent = show(desc.get.call(el)); txt.style.background = getComputedStyle(el).backgroundColor;
      // a locked box shows its date in grey, like the other locked boxes beside it
      txt.style.color = el.disabled ? "#8a8f96" : (getComputedStyle(el).getPropertyValue("--df-color") || "#111");
    };

    // also catch values set by the page's own code (el.value = "…"), which fire no event
    Object.defineProperty(el, "value", {
      configurable: true,
      get() { return desc.get.call(this); },
      set(v) { desc.set.call(this, v); upd(); }
    });
    new MutationObserver(upd).observe(el, { attributes: true, attributeFilter: ["disabled", "readonly", "class"] });   // greyed-out boxes keep their grey
    el.addEventListener("input", upd);
    el.addEventListener("change", upd);
    // a click anywhere on the box opens the calendar (typing would be hidden under the day/month/year text)
    el.addEventListener("click", () => { try { if (!el.disabled && !el.readOnly && el.showPicker) el.showPicker(); } catch (e) {} });
    place(); upd();
  }

  // a box that is still hidden (page not opened yet, closed tab) is done once it shows, so its size is known
  const ro = new ResizeObserver(es => es.forEach(e => { if (e.contentRect.width > 0) { ro.unobserve(e.target); enhance(e.target); } }));
  const want = el => { if (el.dataset.dfw) return; if (el.getBoundingClientRect().width > 0) enhance(el); else ro.observe(el); };
  const scan = root => {
    if (root.nodeType !== 1) return;
    if (root.matches && root.matches('input[type="date"]')) want(root);
    root.querySelectorAll && root.querySelectorAll('input[type="date"]').forEach(want);
  };
  const start = () => {
    scan(document.body);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
