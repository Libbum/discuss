import { createRequire } from 'node:module';
import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';

// Math and highlighting are per-domain settings. Their libraries are loaded on first
// use, so a server where no domain turns them on never loads them.
const require = createRequire(import.meta.url);
let katexPlugin;
let hljs;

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

// Returning '' makes markdown-it escape the block as plain code.
function highlight(code, lang) {
    if (!lang || !hljs.getLanguage(lang)) return '';
    try {
        return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } catch {
        return '';
    }
}

function buildRenderer({ math, highlight: highlightCode }) {
    if (highlightCode) hljs ??= require('highlight.js');

    // html: true lets commenters use <abbr>, <kbd> etc. directly.
    // sanitize-html is the strict XSS gate — only the allowlist below passes through.
    const md = new MarkdownIt({
        html: true,
        linkify: true,
        typographer: true,
        highlight: highlightCode ? highlight : undefined,
    });

    const allowedTags = [...ALLOWED_TAGS];
    const allowedAttributes = { ...ALLOWED_ATTRIBUTES };
    const allowedClasses = {};

    if (math) {
        katexPlugin ??= require('@vscode/markdown-it-katex').default;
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
        allowedTags.push(...MATHML_TAGS);
        for (const tag of MATHML_TAGS) allowedAttributes[tag] = MATHML_ATTRIBUTES;
    }

    if (highlightCode) {
        allowedTags.push('span');
        allowedAttributes.span = ['class'];
        allowedAttributes.code = ['class'];
        allowedClasses.span = ['hljs-*'];
        allowedClasses.code = ['language-*'];
    }

    return { md, allowedTags, allowedAttributes, allowedClasses };
}

const renderers = new Map();

function rendererFor(math, highlightCode) {
    const key = `${math}:${highlightCode}`;
    if (!renderers.has(key)) renderers.set(key, buildRenderer({ math, highlight: highlightCode }));
    return renderers.get(key);
}

// A domain row's formatting settings, as options for renderMarkdown.
export function formattingFor(domain) {
    return { math: !!domain?.markdown_math, highlight: !!domain?.markdown_highlight };
}

export function renderMarkdown(raw, { math = false, highlight: highlightCode = false } = {}) {
    const { md, allowedTags, allowedAttributes, allowedClasses } = rendererFor(!!math, !!highlightCode);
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
