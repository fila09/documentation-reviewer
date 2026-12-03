import {terminology, termVariants} from './terminology';

/** One exact unwanted spelling (word or phrase) and its recommended replacement. */
export interface UserTermRule {
  id: string;
  term: string;
  variant: string;
  replacement: string;
}

const normalize = (value: string) => value.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('ru-RU');
const baseVariants = new Set(termVariants.map(item => normalize(item.value)));
const baseCaseVariants = new Set<string>();
for (const term of terminology) {
  const preferred = new Set(term.preferred.split(',').map(normalize));
  for (const variant of (term.variants ?? '').split(',').map(value => value.trim()).filter(Boolean)) {
    if (preferred.has(normalize(variant))) baseCaseVariants.add(variant);
    else baseVariants.add(normalize(variant));
  }
}
const conflictsWithBase = (value: string) => baseVariants.has(normalize(value)) || baseCaseVariants.has(value);

export function validateUserTerminology(value: unknown): UserTermRule[] {
  if (!Array.isArray(value) || value.length > 2000) throw new Error('Допустимо не более 2000 пользовательских правил.');
  const ids = new Set<string>();
  const variants = new Set<string>();
  const rules = value.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Некорректное терминологическое правило.');
    const data = item as Record<string, unknown>;
    for (const field of ['id', 'term', 'variant', 'replacement']) {
      const fieldValue = data[field];
      if (typeof fieldValue !== 'string' || !fieldValue.trim() || fieldValue.length > 160 || /[\p{Cc}\p{Cf}]/u.test(fieldValue)) {
        throw new Error('Заполните все поля правила (до 160 символов, без управляющих символов).');
      }
    }
    const rule: UserTermRule = {id: (data.id as string).trim(), term: (data.term as string).trim(),
      variant: (data.variant as string).trim().replace(/\s+/gu, ' '), replacement: (data.replacement as string).trim().replace(/\s+/gu, ' ')};
    if (!/[\p{L}\p{N}]/u.test(rule.variant) || !/[\p{L}\p{N}]/u.test(rule.replacement)) throw new Error('Вариант и рекомендация должны содержать буквы или цифры.');
    const variant = normalize(rule.variant);
    if (ids.has(rule.id)) throw new Error('Идентификаторы правил должны быть уникальны.');
    if (conflictsWithBase(rule.variant)) throw new Error('Этот вариант уже задан в базовом словаре. Базовые правила нельзя изменять.');
    if (variants.has(variant)) throw new Error('Этот нежелательный вариант уже есть в пользовательских правилах.');
    if (rule.variant === rule.replacement) throw new Error('Нежелательный вариант и рекомендация должны различаться.');
    ids.add(rule.id); variants.add(variant);
    return rule;
  });
  for (const rule of rules) {
    if ((normalize(rule.replacement) !== normalize(rule.variant) && variants.has(normalize(rule.replacement))) || conflictsWithBase(rule.replacement)) {
      throw new Error('Рекомендуемое написание не должно быть нежелательным вариантом другого правила.');
    }
  }
  return rules;
}
