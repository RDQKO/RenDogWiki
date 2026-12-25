const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { makeLoader } = require('./helpers/load-ts.cjs');

test('command copy shows transient, unclipped feedback only for the latest attempt', async () => {
  const { window } = new JSDOM('<div id="root" style="overflow:hidden"></div>');
  const { document } = window;
  Object.assign(global, { window, document, IS_REACT_ACT_ENVIRONMENT: true });
  const { act } = require('react-dom/test-utils');
  const { createElement } = require('react');
  const root = require('react-dom/client').createRoot(document.querySelector('#root'));
  const attempts = [];
  const clipboard = { writeText: text => new Promise((resolve,reject) => attempts.push({ text, resolve, reject })) };
  const timers = new Map();
  window.setTimeout = (fn, ms) => { timers.set(fn, ms); return fn; };
  window.clearTimeout = fn => timers.delete(fn);
  const load = makeLoader({ '@/components/common/ManagedImage': () => null, '@lib/cdn': {} },
    { window, document, navigator: { clipboard } });
  const { CommandText } = load('app/components/wiki-render/GuideExtras.tsx');
  const bubble = () => document.querySelector('.rd-command-bubble');
  try {
    await act(async () => root.render(createElement(CommandText, { text: '명령어 [/충전] 사용하기' })));
    const button = document.querySelector('.rd-chat-command');
    const click = () => act(async () => button.click());
    await click();
    assert.equal(attempts[0].text, '/충전');
    assert.equal(bubble(), null);
    await click();
    await act(async () => attempts[1].resolve());
    const firstBubble = bubble();
    assert.equal(firstBubble.parentElement, document.body);
    assert.equal(firstBubble.textContent, 'copied!');
    assert.equal(document.querySelector('[role="status"]').textContent, '명령어가 복사되었습니다');
    await act(async () => attempts[0].reject());
    assert.equal(bubble(), firstBubble);
    await click();
    await act(async () => attempts[2].resolve());
    assert.notEqual(bubble(), firstBubble);
    assert.equal(timers.size, 1);
    await act(async () => [...timers.keys()][0]());
    assert.equal(bubble(), null);
    await click();
    await act(async () => attempts[3].reject());
    assert.equal(bubble().textContent, '명령어를 직접 복사해 주세요');
    assert.equal(button.textContent, '/충전');
  } finally {
    await act(async () => root.unmount());
    assert.equal(timers.size, 0);
    assert.equal(bubble(), null);
    window.close();
  }
});
