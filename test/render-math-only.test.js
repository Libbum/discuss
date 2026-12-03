import { test } from 'node:test';
import assert from 'node:assert/strict';

// The flags are independent: math on, highlighting off.
process.env.MARKDOWN_MATH = 'true';
delete process.env.MARKDOWN_HIGHLIGHT;
const { renderMarkdown } = await import('../src/lib/render.js');

test('renders math with highlighting off', () => {
    assert.match(renderMarkdown('$x$'), /<math/);
});

test('does not highlight or admit spans with only math on', () => {
    const out = renderMarkdown('```js\nconst x = 1;\n```\n\n<span class="hljs-keyword">x</span>');
    assert.doesNotMatch(out, /hljs-|<span/);
});
