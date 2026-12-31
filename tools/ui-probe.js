// Measures one rendered page. Runs inside the page, so any browser tool can use it:
// pass this file's text to an "evaluate" tool, or paste `(<file text>)()` in the console.
// `defects` are faults to fix. `inventory` is what the page uses; ui-check.mjs compares it across pages.
() => {
  const MAX_SAMPLES = 6;
  const defects = {};
  const add = (kind, el, detail) => {
    const d = (defects[kind] ??= { count: 0, samples: [] });
    d.count++;
    if (d.samples.length < MAX_SAMPLES) d.samples.push(`${el ? where(el) + ' ' : ''}${detail}`);
  };
  const where = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join('');
    const text = (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    return `<${el.tagName.toLowerCase()}${id}${cls}>${text ? ` "${text}"` : ''}`;
  };

  // The canvas turns any CSS colour syntax (oklch, color-mix, named) into RGBA bytes.
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
    .getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  const rgba = (css) => {
    if (!cache.has(css)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      cache.set(css, [r, g, b, a / 255]);
    }
    return cache.get(css);
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const luminance = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  // null means an image, gradient or opacity sits behind the text, so the ratio cannot be computed.
  const backdrop = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundImage !== 'none' || Number(s.opacity) < 1) return null;
      const c = rgba(s.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
    }
    return layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255, 1]);
  };

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  };
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const scrollsX = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      if (/auto|scroll|hidden|clip/.test(getComputedStyle(n).overflowX)) return true;
    }
    return false;
  };

  const inventory = { fontSizes: {}, fontFamilies: {}, fontWeights: {}, textColors: {}, surfaceColors: {}, radii: {}, shadows: {}, controls: {} };
  const tally = (group, key) => { inventory[group][key] = (inventory[group][key] || 0) + 1; };

  const vw = document.documentElement.clientWidth;
  const phone = vw <= 480;
  const minTarget = phone ? 44 : 24;
  const all = [...document.body.querySelectorAll('*')]
    .filter((el) => !el.closest('svg, script, style, noscript, template') && visible(el));
  let contrastUnknown = 0;

  for (const el of all) {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();

    if (r.right > vw + 1 && s.position !== 'fixed' && !scrollsX(el)) add('horizontal-overflow', el, `ends ${Math.round(r.right - vw)}px past the viewport`);

    if (ownText(el)) {
      const size = parseFloat(s.fontSize);
      tally('fontSizes', `${+size.toFixed(1)}px`);
      tally('fontFamilies', s.fontFamily.split(',')[0].replace(/["']/g, '').trim());
      tally('fontWeights', s.fontWeight);
      const bg = backdrop(el);
      if (!bg) contrastUnknown++;
      else {
        const fg = over(rgba(s.color), bg);
        tally('textColors', hex(fg));
        const need = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
        const ratio = contrast(fg, bg);
        if (ratio < need && !el.closest(':disabled, [aria-disabled="true"]')) add('low-contrast', el, `${ratio.toFixed(2)}:1, needs ${need}:1 (${hex(fg)} on ${hex(bg)})`);
      }
      if (size < 12) add('tiny-text', el, `${size}px`);
      if (/hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) add('clipped-text', el, s.textOverflow === 'ellipsis' ? 'is truncated; confirm the full text is reachable' : 'is cut off');
      if (/lorem ipsum/i.test(el.textContent)) add('placeholder-copy', el, 'lorem ipsum');
    }

    const surface = rgba(s.backgroundColor);
    if (surface[3] === 1) tally('surfaceColors', hex(surface));
    if (s.boxShadow !== 'none') tally('shadows', s.boxShadow);
    const radius = parseFloat(s.borderTopLeftRadius);
    if (radius > 0) tally('radii', s.borderTopLeftRadius.includes('%') || radius >= r.height / 2 ? 'full' : `${+radius.toFixed(1)}px`);

    // Side margins are skipped: `margin: auto` resolves to arbitrary pixel values.
    for (const p of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap', 'marginTop', 'marginBottom']) {
      const v = Math.abs(parseFloat(s[p])) || 0;
      if (v > 2 && Math.abs(v / 4 - Math.round(v / 4)) > 0.02) add('off-scale-spacing', el, `${p} ${+v.toFixed(2)}px is not on the 4px scale`);
    }

    const isControl = el.matches('button, [role="button"], input:not([type="hidden"]), select, textarea, a[href]');
    if (isControl) {
      const inlineLink = el.tagName === 'A' && s.display === 'inline';
      const box = el.closest('label')?.getBoundingClientRect() ?? r;
      if (!inlineLink && (box.width < minTarget - 0.5 || box.height < minTarget - 0.5)) add('small-target', el, `${Math.round(box.width)}x${Math.round(box.height)}, needs ${minTarget}x${minTarget}`);
      const named = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.title || el.innerText?.trim() || el.labels?.length || el.querySelector('img[alt]:not([alt=""]), svg title') || (/submit|button|reset/.test(el.type) && el.value);
      if (!named) add('unnamed-control', el, 'has no accessible name');
      const kind = el.matches('button, [role="button"]') || (el.tagName === 'A' && surface[3] === 1) ? 'button'
        : el.matches('input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="color"]), select') ? 'field' : null;
      if (kind) {
        const fill = surface[3] === 0 ? 'no fill' : hex(surface);
        tally('controls', `${kind} | ${fill} | radius ${s.borderTopLeftRadius}, text ${s.fontSize}/${s.fontWeight}, height ${Math.round(r.height)}px`);
      }
    }

    // Edges 1 to 3px apart look like a mistake. A larger offset looks intended.
    const kids = [...el.children].filter((k) => visible(k) && /block|flex|grid/.test(getComputedStyle(k).display) && getComputedStyle(k).position === 'static');
    for (let i = 1; i < kids.length; i++) {
      const a = kids[i - 1].getBoundingClientRect();
      const b = kids[i].getBoundingClientRect();
      const gap = b.top >= a.bottom - 1 ? Math.abs(a.left - b.left) : b.left >= a.right - 1 ? Math.abs(a.top - b.top) : 0;
      if (gap > 0.9 && gap <= 3) add('near-miss-alignment', kids[i], `is ${gap.toFixed(1)}px off its neighbour`);
    }
  }

  for (const img of document.images) {
    if (img.complete && img.currentSrc && img.naturalWidth === 0) add('broken-image', img, img.currentSrc.slice(-60));
    if (!img.hasAttribute('alt')) add('missing-alt', img, (img.currentSrc || '').slice(-60));
  }
  const heads = all.filter((e) => /^H[1-6]$/.test(e.tagName));
  heads.forEach((h, i) => {
    const level = Number(h.tagName[1]);
    const before = i ? Number(heads[i - 1].tagName[1]) : 0;
    if (i && level > before + 1) add('heading-skip', h, `h${before} is followed by h${level}`);
  });

  return { url: location.href, width: vw, elements: all.length, contrastUnknown, defects, inventory };
}
