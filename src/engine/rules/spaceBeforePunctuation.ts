import type {ReviewRule} from './index';

const pattern = /\s+[,.!?;:](?=\s|$)/u;



export const spaceBeforePunctuationRule: ReviewRule = {
  id: 'space-before-punctuation',
  run({documents}) {
    return documents.flatMap((document) => {
      const sourceLines = document.file.content.split(/\r?\n/);

      return document.lines.flatMap((lineText, index) => {
        if (!lineText) return [];
        const sourceLine = sourceLines[index] ?? lineText;

        for (const segment of document.proseSegments[index]) {
          if (!pattern.test(segment)) continue;

          return [{
            ruleId: 'space-before-punctuation',
            category: 'style' as const,
            severity: 'warning' as const,
            file: document.file.relativePath,
            line: index + 1,
            title: 'Пробел перед знаком препинания',
            message: 'Перед знаком препинания найден лишний пробел.',
            source: sourceLine.trim(),
            recommendation: 'Удалите пробел перед знаком препинания.',
          }];
        }

        return [];
      });
    });
  },
};
