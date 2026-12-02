import type {ReviewRule} from './index';

const repeatedWordPattern = /(^|[^\p{L}\p{N}_-])([\p{L}\p{N}_-]+)(\s+)\2(?=$|[^\p{L}\p{N}_-])/iu;
export const repeatedWordRule: ReviewRule = {
  id: 'repeated-word',
  run({documents}) {
    return documents.flatMap((document) => {
      const sourceLines = document.file.content.split(/\r?\n/);

      return document.lines.flatMap((lineText, index) => {
        // Fenced code is masked by the parser. Do not inspect its original source line.
        if (!lineText) return [];

        const sourceLine = sourceLines[index] ?? lineText;

        for (const segment of document.proseSegments[index]) {
          const match = segment.match(repeatedWordPattern);
          if (!match) continue;

          return [{
            ruleId: 'repeated-word',
            category: 'style' as const,
            severity: 'error' as const,
            file: document.file.relativePath,
            line: index + 1,
            title: 'Повтор слова',
            message: `Слово «${match[2]}» повторяется подряд.`,
            source: sourceLine.trim(),
            recommendation: 'Удалите повторяющееся слово, если повтор не является намеренным.',
          }];
        }

        return [];
      });
    });
  },
};
