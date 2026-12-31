/* =====================================================================
   MARKDOWN  —  Athenaeum.md(text, options) -> HTML string
   ---------------------------------------------------------------------
   The small subset the lore needs:
     blank line        new paragraph
     # / ## / ###      headings
     > quote           blockquote; a line "> — Name" becomes its attribution
     - item / 1. item  lists
     ---               horizontal rule
     [circle: Name]    on a line of its own: the place of a magic circle
                       (an empty <figure>, drawn by book-covers.js in a tome)
     [image: Name]     the same for a picture of a tome (book-pages.js)
     **bold**  *italic*  _italic_  `code`  [text](url)
     {text}            shown without the braces and never turned into an
                       automatic link (store.autolink): {Caeraotrom}
     line ending with two spaces or a backslash  ->  line break
   Raw HTML is passed through untouched (the content is written by the
   DM, not by visitors).
   options.book      the marks of a tome's text (scripts/book-pages.js):
                       ==underlined==  ==red: in a colour==  ~~crossed out~~
                       [note: a reader's note]  [note red: …]  [^: a footnote]
                     and what a scholar needs:
                       | a | b |      a table; |---|---| under its first row makes that row the head
                       (1) orvin dal-et             a numbered example: the words, their gloss set
                       shepherd sleep-PFV           under them word by word (capitals become small
                       ‘The shepherd slept.’        capitals), a translation in quotation marks
   options.dropCap   wrap the first letter of the first paragraph in
                     <span class="drop-cap"> for the page to style.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};

    // The marks a reader or the author left in a book. In brackets, the text may hold a [link](url)
    const INSIDE = '((?:[^\\[\\]]|\\[[^\\[\\]]*\\])+)';
    const NOTE = new RegExp(`\\[note(?:\\s+(\\w+))?:\\s*${INSIDE}\\]`, 'gi'), FOOTNOTE = new RegExp(`\\s*\\[\\^\\w*:\\s*${INSIDE}\\]`, 'g');
    const bookMarks = s => s
        .replace(NOTE, (_, tone, text) => `<span class="bk-note" data-tone="${(tone || '').toLowerCase()}">${text}</span>`)
        .replace(FOOTNOTE, '<span class="bk-fn">$1</span>')
        .replace(/==(?:(red|green|blue|violet|pencil):\s*)?([^=\n](?:[^=]|=(?!=))*)==/g, (_, tone, text) => `<u class="bk-under" data-tone="${tone || ''}">${text}</u>`)
        .replace(/~~([^~]+)~~/g, '<s class="bk-struck">$1</s>');

    function inline(s, book) {
        const codes = [];
        s = s.replace(/`([^`]+)`/g, (_, c) => {
            codes.push(c.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
            return `\u0000${codes.length - 1}\u0000`;
        });
        if (book) s = bookMarks(s);
        s = s
            .replace(/\{([^{}\n]+)\}/g, '<span class="nolink">$1</span>')
            .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>')
            .replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>')
            .replace(/( {2,}|\\)\n/g, '<br>\n');
        if (book) s = s.replace(/<em>([^\s<]*[-=][^\s<]*)<\/em>/g, '<em class="bk-form">$1</em>');   // (a form such as -ash or hal-o=sa stays on one line)
        return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
    }

    const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
    function table(rows, write) {
        const head = /^[\s|:-]+$/.test(rows[1] || ''), row = (l, tag) => `<tr>${cells(l).map(c => `<${tag}>${write(c)}</${tag}>`).join('')}</tr>`;
        return `<table class="bk-table">${head ? `<thead>${row(rows[0], 'th')}</thead>` : ''}<tbody>${rows.slice(head ? 2 : 0).map(l => row(l, 'td')).join('')}</tbody></table>`;
    }

    // A numbered example of two lines or more: each word stands over its gloss
    const EXAMPLE = /^\((\d+\w?)\)\s+(\S.*)$/;
    function example(lines, write) {
        const [, n, first] = EXAMPLE.exec(lines[0]), said = lines.slice(1).filter(l => /^\s*[‘'“"]/.test(l)), rows = [first, ...lines.slice(1).filter(l => !said.includes(l))].map(l => l.trim().split(/\s+/));
        const text = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), small = s => text(s).replace(/(?<![A-Za-z])(?:[123](?:SG|PL|DU)?|[A-Z]{1,5})(?![a-z])/g, a => `<small>${a.toLowerCase()}</small>`);
        const words = Array.from({ length: Math.max(...rows.map(r => r.length)) }, (_, i) => `<span>${rows.map((r, k) => (k ? `<span>${small(r[i] || '')}</span>` : `<i>${text(r[i] || '')}</i>`)).join('')}</span>`).join(' ');
        return `<div class="bk-example"><b>(${n})</b><div><div class="bk-example__words">${words}</div>${said.map(l => `<div>${write(l.trim())}</div>`).join('')}</div></div>`;
    }

    const PLACE = /^\s*\[(circle|image):\s*([^\]\n]+?)\s*\]\s*$/i;

    function md(text, options = {}) {
        if (!text) return '';
        const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
        const out = [], write = s => inline(s, options.book);
        let i = 0;

        const isBlank = l => /^\s*$/.test(l);
        const isList = l => /^\s*([-*]|\d+\.)\s+/.test(l);
        const startsBlock = l => /^(#{1,3}\s|>|---\s*$)/.test(l) || isList(l) || PLACE.test(l);

        while (i < lines.length) {
            const line = lines[i];
            if (isBlank(line)) { i++; continue; }

            let m;
            if ((m = line.match(/^(#{1,3})\s+(.*)$/))) {
                const level = m[1].length + 1; // # -> h2: the page owns h1
                out.push(`<h${level}>${write(m[2])}</h${level}>`);
                i++; continue;
            }
            if ((m = PLACE.exec(line))) {
                const kind = m[1].toLowerCase(), name = m[2].replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
                out.push(`<figure class="book-${kind}" data-${kind}="${name}"></figure>`);
                i++; continue;
            }
            if (/^---\s*$/.test(line)) { out.push('<hr>'); i++; continue; }

            if (line.startsWith('>')) {
                const body = [], cite = [];
                while (i < lines.length && lines[i].startsWith('>')) {
                    const l = lines[i].replace(/^>\s?/, '');
                    if (/^[—–-]\s/.test(l)) cite.push(l.replace(/^[—–-]\s/, ''));
                    else body.push(l);
                    i++;
                }
                out.push(`<blockquote><p>${write(body.join('\n').trim())}</p>` +
                    (cite.length ? `<cite>${write(cite.join(' '))}</cite>` : '') + '</blockquote>');
                continue;
            }

            if (isList(line)) {
                const ordered = /^\s*\d+\./.test(line);
                const items = [];
                while (i < lines.length && isList(lines[i])) {
                    items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
                    i++;
                }
                const tag = ordered ? 'ol' : 'ul';
                out.push(`<${tag}>${items.map(it => `<li>${write(it)}</li>`).join('')}</${tag}>`);
                continue;
            }

            if (options.book && line.startsWith('|')) {
                const rows = [];
                while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
                out.push(table(rows, write));
                continue;
            }

            const para = [];
            while (i < lines.length && !isBlank(lines[i]) && !(para.length && startsBlock(lines[i]))) {
                para.push(lines[i]); i++;
            }
            out.push(options.book && para.length > 1 && EXAMPLE.test(para[0]) ? example(para, write) : `<p>${write(para.join('\n'))}</p>`);
        }

        let html = out.join('\n');
        if (options.dropCap) {
            html = html.replace(/<p>((?:<[^>]+>)*)([A-Za-zÀ-ÿ])/, '<p class="has-drop-cap">$1<span class="drop-cap">$2</span>');
        }
        return html;
    }

    /* Plain text (for cards, previews, search): Markdown markers removed. */
    function plain(text) {
        if (!text) return '';
        return String(text)
            .replace(/<[^>]+>/g, '')
            .replace(/^\s*\[(?:circle|image):[^\]\n]*\]\s*$/gim, '')
            .replace(NOTE, '')
            .replace(FOOTNOTE, '')
            .replace(/==(?:(?:red|green|blue|violet|pencil):\s*)?([^=\n]+)==/g, '$1')
            .replace(/~~[^~]+~~\s*/g, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/^\|.*$/gm, '')
            .replace(/[*_`>#]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    ATH.md = md;
    ATH.mdPlain = plain;
})(typeof window !== 'undefined' ? window : globalThis);
