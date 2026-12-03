import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';
import { MARKDOWN_MATH, MARKDOWN_HIGHLIGHT } from '../config.js';

// Loaded only when enabled, so installs without them don't pay the startup cost.
// The plugin is CommonJS with `exports.default`, so a dynamic import nests it one level deeper.
const katexPlugin = MARKDOWN_MATH ? (await import('@vscode/markdown-it-katex')).default.default : null;
const hljs = MARKDOWN_HIGHLIGHT ? (await import('highlight.js')).default : null;

// html: true lets commenters use <abbr>, <kbd> etc. directly.
// sanitize-html is the strict XSS gate — only the allowlist below passes through.
const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: true,
    highlight: hljs ? highlight : undefined,
});

if (katexPlugin) {
    // MathML output renders natively in browsers, so embedding pages need no KaTeX CSS
    // or fonts, and the sanitizer only has to admit MathML elements.
    md.use(katexPlugin, {
        output: 'mathml',
        throwOnError: false,
        trust: false,
        // Otherwise every untrusted command (\htmlClass etc.) a commenter types logs a warning.
        strict: 'ignore',
        maxSize: 50,
        maxExpand: 500,
    });
}

// Returning '' makes markdown-it escape the block as plain code.
function highlight(code, lang) {
    if (!lang || !hljs.getLanguage(lang)) return '';
    try {
        return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } catch {
        return '';
    }
}

const ALLOWED_TAGS = [
    'p', 'br',
    'strong', 'em', 's', 'del', 'ins', 'mark', 'kbd', 'abbr', 'cite', 'sup', 'sub',
    'a',
    'ul', 'ol', 'li',
    'code', 'pre',
    'blockquote',
];

const ALLOWED_ATTRIBUTES = {
    'a':    ['href', 'title', 'rel', 'target'],
    'abbr': ['title'],
    '*':    ['lang'],
};

// Presentation MathML as KaTeX emits it. No href, style, or event attributes.
const MATHML_TAGS = [
    'math', 'semantics', 'annotation', 'mrow', 'mi', 'mn', 'mo', 'ms', 'mtext', 'mspace',
    'msup', 'msub', 'msubsup', 'mfrac', 'msqrt', 'mroot', 'mover', 'munder', 'munderover',
    'mtable', 'mtr', 'mtd', 'mstyle', 'mpadded', 'mphantom', 'menclose', 'mmultiscripts',
    'mprescripts', 'none',
];

const MATHML_ATTRIBUTES = [
    'xmlns', 'display', 'mathvariant', 'stretchy', 'fence', 'separator', 'lspace', 'rspace',
    'accent', 'accentunder', 'largeop', 'movablelimits', 'symmetric', 'minsize', 'maxsize',
    'linethickness', 'columnalign', 'rowalign', 'rowspacing', 'columnspacing', 'rowlines',
    'columnlines', 'scriptlevel', 'displaystyle', 'encoding', 'width', 'height', 'depth',
    'voffset', 'notation', 'form',
];

const allowedTags = [...ALLOWED_TAGS];
const allowedAttributes = { ...ALLOWED_ATTRIBUTES };
const allowedClasses = {};

if (MARKDOWN_MATH) {
    allowedTags.push(...MATHML_TAGS);
    for (const tag of MATHML_TAGS) allowedAttributes[tag] = MATHML_ATTRIBUTES;
}

if (MARKDOWN_HIGHLIGHT) {
    allowedTags.push('span');
    allowedAttributes.span = ['class'];
    allowedAttributes.code = ['class'];
    allowedClasses.span = ['hljs-*'];
    allowedClasses.code = ['language-*'];
}

export function renderMarkdown(raw) {
    const html = md.render(raw);
    return sanitizeHtml(html, {
        allowedTags,
        allowedAttributes,
        allowedClasses,
        transformTags: {
            a(tagName, attribs) {
                return {
                    tagName: 'a',
                    attribs: {
                        ...attribs,
                        rel: 'nofollow noopener',
                        target: '_blank',
                    },
                };
            },
        },
    });
}
