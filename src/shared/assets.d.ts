declare module '*?raw' {
  const content: string;
  export default content;
}

declare module 'nspell' {
  interface SpellChecker {
    add(word: string): void;
    correct(word: string): boolean;
    suggest(word: string): string[];
  }
  export default function nspell(dictionary: {aff: string; dic: string}): SpellChecker;
}

declare module '*.css';
