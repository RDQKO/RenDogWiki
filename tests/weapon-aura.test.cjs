const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');
const { WeaponAura } = makeLoader()('app/components/wiki-render/weapon/WeaponAura.tsx');

test('base and transcendent weapon grades have distinct motifs and can share a page', () => {
  const themes = ['epic', 'unique', 'legend', 'divine', 'superior'].flatMap(grade => [
    grade === 'legend' ? 'legendary' : grade, `transcend-${grade}`,
  ]);
  const page = JSDOM.fragment(renderToStaticMarkup(createElement('div', null,
    ...themes.concat(themes).map(theme => createElement(WeaponAura, { theme })),
  )));
  const ids = [...page.querySelectorAll('[id]')].map(node => node.id);
  assert.equal(new Set(ids).size, ids.length, 'repeated cards must not duplicate SVG IDs');

  const motifs = page.querySelectorAll('.weapon-card__motif');
  assert.equal(motifs.length, themes.length * 2);
  const seen = new Map();
  themes.forEach((theme, i) => {
    // Ignore palette and instance identifiers when comparing the actual geometry.
    const shapes = [...motifs[i].querySelectorAll('path,circle,ellipse,rect,line,polygon,polyline,use')];
    assert.ok(shapes.length, `missing motif for ${theme}`);
    const geometry = shapes.map(shape => shape.outerHTML).join('')
      .replace(/ (?:id|class|style|fill|stroke|opacity)="[^"]*"/g, '');
    assert.ok(!seen.has(geometry), `${theme} repeats the motif of ${seen.get(geometry)}`);
    seen.set(geometry, theme);
  });
});
