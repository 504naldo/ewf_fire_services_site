'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, fixture, site } = require('./fixture.cjs');

const services = ['fire-alarm-systems', 'sprinkler-systems', 'backflow-testing',
  'smoke-control-systems', 'emergency-lighting', 'fire-extinguishers'];
let browser;
before(async () => { browser = await launch(); });
after(async () => { await browser?.close(); });

// Measure the outline area that survives the accordion's clipping boundary.
// An outward outline can be computed correctly yet be completely invisible.
function visibleFocus(summary) {
  const style = getComputedStyle(summary);
  const width = parseFloat(style.outlineWidth);
  const offset = parseFloat(style.outlineOffset);
  const box = summary.getBoundingClientRect();
  const details = summary.closest('details');
  const parentStyle = getComputedStyle(details);
  const parent = details.getBoundingClientRect();
  const clip = parentStyle.overflow === 'visible' ?
    { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity } : {
      left: parent.left + parseFloat(parentStyle.borderLeftWidth),
      top: parent.top + parseFloat(parentStyle.borderTopWidth),
      right: parent.right - parseFloat(parentStyle.borderRightWidth),
      bottom: parent.bottom - parseFloat(parentStyle.borderBottomWidth)
    };
  const clippedArea = expansion => Math.max(0,
    Math.min(box.right + expansion, clip.right) - Math.max(box.left - expansion, clip.left)) * Math.max(0,
    Math.min(box.bottom + expansion, clip.bottom) - Math.max(box.top - expansion, clip.top));
  return {
    focused: document.activeElement === summary && summary.matches(':focus-visible'),
    style: style.outlineStyle,
    color: style.outlineColor,
    visibleArea: clippedArea(offset + width) - clippedArea(offset)
  };
}

for (const width of [390, 1440]) {
  test(`FAQ keyboard focus remains visible when closed and expanded at ${width}px`, async t => {
    const { context, page, errors } = await fixture(browser, { width });
    t.after(() => context.close());
    for (const slug of services) {
      await page.goto(site + '/' + slug);
      const summaries = page.locator('.faq-list summary');
      // Enter the first question via actual keyboard traversal.
      await summaries.nth(1).focus();
      await page.keyboard.press('Shift+Tab');
      const first = summaries.first();
      for (const open of [false, true]) {
        assert.equal(await first.evaluate(el => el.parentElement.open), open, slug);
        const focus = await first.evaluate(visibleFocus);
        assert.equal(focus.focused, true, slug);
        assert.notEqual(focus.style, 'none', slug);
        assert.notEqual(focus.color, 'rgba(0, 0, 0, 0)', slug);
        assert.ok(focus.visibleArea > 0, `${slug}: focus outline is entirely clipped`);
        if (!open) await page.keyboard.press('Enter');
      }
    }
    assert.deepEqual(errors, []);
  });
}
