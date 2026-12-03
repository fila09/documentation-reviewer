import type {ProjectFile} from './types';

export interface ParsedLink {
  text: string;
  target: string;
  line: number;
  source: string;
}

export interface ParsedAnchor {
  id: string;
  line: number;
  source: string;
}

export interface ParsedDocument {
  file: ProjectFile;
  links: ParsedLink[];
  anchors: ParsedAnchor[];
  lines: string[];
  proseSegments: string[][];
}

interface MarkdownContainer {
  text: string;
  quoteDepth: number;
  indentation: number;
  listIndent: number | null;
}

function markdownContainer(line: string): MarkdownContainer {
  let text = line.replace(/\t/g, '    ');
  let quoteDepth = 0;
  let indentation = 0;
  let listIndent: number | null = null;
  // Lists and blockquotes can be nested in either order.
  while (true) {
    const quote = text.match(/^( *)(> ?)/);
    if (quote) {
      indentation += quote[1].length;
      quoteDepth++;
      text = text.slice(quote[0].length);
      continue;
    }
    const list = text.match(/^( *)(?:[-+*]|\d+[.)]) +/);
    if (list) {
      listIndent = indentation + list[0].length;
      text = text.slice(list[0].length);
      continue;
    }
    break;
  }
  indentation += text.match(/^ */)![0].length;
  return {text, quoteDepth, indentation, listIndent};
}

function crossesInlineBlockBoundary(fragment: string): boolean {
  const contexts = fragment.split('\n').map(markdownContainer);
  return contexts.slice(1).some(context => {
    const text = context.text.trim();
    return !text || context.listIndent !== null
      || (context.quoteDepth > 0 && context.quoteDepth !== contexts[0].quoteDepth)
      || /^#{1,6}(?:\s|$)/.test(text)
      || /^(?:=+|-+|_{3,}|\*{3,})$/.test(text);
  });
}

// Keep positions stable and keep text on either side of code in separate segments.
function analysisContent(content: string): string {
  let fence: {marker: string; length: number; quoteDepth: number; listIndent: number | null} | null = null;
  let list: {indent: number; quoteDepth: number} | null = null;
  let previousBlank = true;
  let indentedCode = false;
  let tableDepth = 0;
  const blockMasked = content.split(/\r?\n/).map((line) => {
    const context = markdownContainer(line);
    const isBlank = !line.trim();
    const match = context.text.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fence && (context.quoteDepth < fence.quoteDepth ||
      (!isBlank && fence.listIndent !== null && context.indentation < fence.listIndent))) {
      fence = null; // An unclosed fence ends with its list/blockquote container.
      previousBlank = true;
    }
    if (fence) {
      if (match && context.listIndent === null && match[1][0] === fence.marker && match[1].length >= fence.length && !match[2].trim()) fence = null;
      return '\0'.repeat(line.length);
    }
    if (context.listIndent !== null) list = {indent: context.listIndent, quoteDepth: context.quoteDepth};
    else if (!isBlank && list && (context.indentation < list.indent || context.quoteDepth !== list.quoteDepth)) list = null;
    const codeIndent = (list?.indent ?? 0) + 4;
    const canOpenFence = tableDepth > 0 || context.listIndent !== null || context.indentation < codeIndent;
    if (match && canOpenFence && !(match[1][0] === '`' && match[2].includes('`'))) {
      fence = {marker: match[1][0], length: match[1].length, quoteDepth: context.quoteDepth, listIndent: list?.indent ?? null};
      indentedCode = false;
      return '\0'.repeat(line.length);
    }
    if (!tableDepth && context.listIndent === null && context.indentation >= codeIndent && (previousBlank || indentedCode)) {
      indentedCode = true;
      previousBlank = false;
      return '\0'.repeat(line.length);
    }
    if (!isBlank) indentedCode = false;
    if (/^\s*#\|\s*$/.test(context.text)) tableDepth++;
    if (/^\s*\|#\s*$/.test(context.text)) tableDepth = Math.max(0, tableDepth - 1);
    previousBlank = isBlank;
    return line;
  }).join('\n');
  const runs = [...blockMasked.matchAll(/`+/g)];
  const chars = blockMasked.split('');
  for (let i = 0; i < runs.length; i++) {
    const opening = runs[i];
    // Escaped backticks outside a code span are ordinary text.
    let slashes = 0;
    for (let n = opening.index! - 1; n >= 0 && blockMasked[n] === '\\'; n--) slashes++;
    if (slashes % 2) continue;
    let end = i + 1;
    while (end < runs.length && runs[end][0].length !== opening[0].length) end++;
    if (end === runs.length) continue;
    const from = opening.index!;
    const to = runs[end].index! + runs[end][0].length;
    // A code span cannot cross a masked block or a paragraph boundary.
    const lineStart = blockMasked.lastIndexOf('\n', from - 1) + 1;
    if (blockMasked.slice(from, to).includes('\0') || crossesInlineBlockBoundary(blockMasked.slice(lineStart, to))) continue;
    for (let n = from; n < to; n++) if (chars[n] !== '\n') chars[n] = '\0';
    i = end;
  }
  return chars.join('');
}

export function parseMarkdown(file: ProjectFile): ParsedDocument {
  const masked = analysisContent(file.content).split('\n');
  const proseSegments = masked.map(line => line.split(/\0+/));
  const lines = masked.map(line => line.replace(/\0/g, ' '));
  const links: ParsedLink[] = [];
  const anchors: ParsedAnchor[] = [];

  lines.forEach((lineText, index) => {
    const line = index + 1;

    const linkPattern = /(?<!!)\[([^\]]*)\]\(([^)]*)\)/g;
    for (const match of lineText.matchAll(linkPattern)) {
      links.push({
        text: match[1],
        target: match[2].trim(),
        line,
        source: match[0],
      });
    }

    const anchorPattern = /\{#([A-Za-z0-9_-]+)\}/g;
    for (const match of lineText.matchAll(anchorPattern)) {
      anchors.push({
        id: match[1],
        line,
        source: match[0],
      });
    }
  });

  return {file, links, anchors, lines, proseSegments};
}
