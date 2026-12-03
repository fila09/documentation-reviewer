// @vitest-environment jsdom
import React from 'react';
import {cleanup, fireEvent, render, screen, within, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {UserDictionaryPage} from '../../src/renderer/src/components/UserDictionaryPage';
import type {UserTermRule} from '../../src/shared/userTerminology';

let stored: string[];
let rules: UserTermRule[];
beforeEach(() => {
  stored = ['шардирование', 'оркестратор', 'датакаталог'];
  rules = [{id:'legacy', term:'Старое название', variant:'керберезация', replacement:'керберизация'}];
  window.reviewer = {
    getUserTerminology: async () => structuredClone(rules),
    setUserTerminology: async next => {rules = structuredClone(next); return structuredClone(rules);},
    getUserWords: async () => [...stored],
    setUserWords: async (words: string[]) => {stored = [...new Set(words)].sort((a,b) => a.localeCompare(b,'ru')); return [...stored];},
  } as typeof window.reviewer;
});

it('shows two sections with exactly two rule fields and preserves legacy metadata through CRUD and reopening', async () => {
  const view = render(<UserDictionaryPage />);
  const left = screen.getByRole('region', {name:'Слова-исключения'});
  const right = screen.getByRole('region', {name:'Нежелательные термины'});
  expect(left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(right).getAllByRole('textbox')).toHaveLength(2);
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', {name:'Редактировать вариант керберезация'}));
  fireEvent.change(screen.getByLabelText('Рекомендуемое написание'), {target:{value:'аутентификация Kerberos'}});
  fireEvent.click(screen.getByRole('button', {name:'Сохранить правило'}));
  await waitFor(() => expect(rules[0]).toEqual({id:'legacy', term:'Старое название', variant:'керберезация', replacement:'аутентификация Kerberos'}));
  await waitFor(() => expect(screen.getByLabelText('Нежелательный вариант')).toHaveValue(''));
  expect(within(right).getByText('Правило сохранено.')).toBeInTheDocument();
  expect(within(right).queryByText(/Оно применяется/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Нежелательный вариант'), {target:{value:'Data WareHouse'}});
  fireEvent.change(screen.getByLabelText('Рекомендуемое написание'), {target:{value:'Data Warehouse'}});
  fireEvent.click(screen.getByRole('button', {name:'Добавить правило'}));
  await screen.findByRole('button', {name:'Редактировать вариант Data WareHouse'});
  expect(rules).toHaveLength(2);
  expect(rules[1].term).toBe('Data Warehouse');
  expect(stored).toEqual(['шардирование', 'оркестратор', 'датакаталог']);
  view.unmount(); render(<UserDictionaryPage />);
  fireEvent.click(await screen.findByRole('button', {name:'Удалить вариант Data WareHouse'}));
  await waitFor(() => expect(rules).toHaveLength(1));
  expect(rules[0].id).toBe('legacy');
});

it('keeps unsaved rule input on failure and validates duplicates and base conflicts', async () => {
  render(<UserDictionaryPage />);
  await screen.findByRole('button', {name:'Редактировать вариант керберезация'});
  const fill = (variant: string) => {
    fireEvent.change(screen.getByLabelText('Нежелательный вариант'), {target:{value:variant}});
    fireEvent.change(screen.getByLabelText('Рекомендуемое написание'), {target:{value:'керберизация'}});
    fireEvent.click(screen.getByRole('button', {name:'Добавить правило'}));
  };
  fill('КЕРБЕРЕЗАЦИЯ');
  expect(await screen.findByRole('alert')).toHaveTextContent('уже есть');
  fill('кеберизация');
  expect(await screen.findByRole('alert')).toHaveTextContent('базовом словаре');
  window.reviewer.setUserTerminology = vi.fn().mockRejectedValue(new Error('Ошибка записи'));
  fill('керберезации');
  expect(await screen.findByRole('alert')).toHaveTextContent('Ошибка записи');
  expect(screen.getByLabelText('Нежелательный вариант')).toHaveValue('керберезации');
  expect(rules).toHaveLength(1);
});

it('blocks failed rule loading while allowing words to load and change independently', async () => {
  window.reviewer.getUserTerminology = vi.fn().mockRejectedValue(new Error('Не удалось прочитать правила'));
  window.reviewer.setUserTerminology = vi.fn();
  render(<UserDictionaryPage />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось прочитать правила');
  expect(screen.getByLabelText('Нежелательный вариант')).toBeDisabled();
  fireEvent.click(await screen.findByRole('button', {name:'Удалить слово оркестратор'}));
  await waitFor(() => expect(stored).not.toContain('оркестратор'));
  expect(window.reviewer.setUserTerminology).not.toHaveBeenCalled();
});

it('cancels editing without saving and resets the form after deleting the edited rule', async () => {
  render(<UserDictionaryPage />);
  fireEvent.click(await screen.findByRole('button', {name:'Редактировать вариант керберезация'}));
  fireEvent.change(screen.getByLabelText('Рекомендуемое написание'), {target:{value:'другое'}});
  fireEvent.click(screen.getByRole('button', {name:'Отменить редактирование'}));
  expect(rules[0].replacement).toBe('керберизация');
  expect(screen.getByLabelText('Нежелательный вариант')).toHaveValue('');
  fireEvent.click(screen.getByRole('button', {name:'Редактировать вариант керберезация'}));
  fireEvent.click(screen.getByRole('button', {name:'Удалить вариант керберезация'}));
  await waitFor(() => expect(rules).toEqual([]));
  expect(screen.getByLabelText('Нежелательный вариант')).toHaveValue('');
  expect(screen.getByRole('button', {name:'Добавить правило'})).toBeEnabled();
});

it('does not overwrite unread words and still loads rules', async () => {
  window.reviewer.getUserWords = vi.fn().mockRejectedValue(new Error('Ошибка чтения слов'));
  window.reviewer.setUserWords = vi.fn();
  render(<UserDictionaryPage />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Ошибка чтения слов');
  expect(screen.getByLabelText('Новое слово')).toBeDisabled();
  expect(await screen.findByRole('button', {name:'Редактировать вариант керберезация'})).toBeEnabled();
  expect(window.reviewer.setUserWords).not.toHaveBeenCalled();
});
afterEach(cleanup);

it('filters and sorts words without losing hidden words when adding via the form', async () => {
  render(<UserDictionaryPage />);
  await screen.findByText('шардирование');
  const list = screen.getByRole('list', {name: 'Слова пользователя'});
  expect(within(list).getAllByRole('listitem').map(item => item.textContent?.replace('×',''))).toEqual(['датакаталог','оркестратор','шардирование']);
  fireEvent.change(screen.getByLabelText('Поиск слов'), {target:{value:'ОРК'}});
  expect(screen.queryByText('шардирование')).not.toBeInTheDocument();
  expect(within(list).getAllByRole('listitem')).toHaveLength(1);
  fireEvent.change(screen.getByLabelText('Новое слово'), {target:{value:'  Керберизация  '}});
  fireEvent.submit(screen.getByRole('button', {name:'Добавить'}).closest('form')!);
  await waitFor(() => expect(stored).toContain('керберизация'));
  expect(stored).toContain('шардирование');
});

it('restores a deleted word without reverting intervening additions', async () => {
  render(<UserDictionaryPage />);
  fireEvent.click(await screen.findByRole('button', {name:'Удалить слово оркестратор'}));
  await screen.findByRole('button', {name:'Отменить удаление'});
  fireEvent.change(screen.getByLabelText('Новое слово'), {target:{value:'керберизация'}});
  fireEvent.submit(screen.getByRole('button', {name:'Добавить'}).closest('form')!);
  await waitFor(() => expect(screen.getByLabelText('Новое слово')).toHaveValue(''));
  fireEvent.click(screen.getByRole('button', {name:'Отменить удаление'}));
  await screen.findByText('оркестратор');
  expect(stored).toContain('керберизация');
});

it('keeps input on save failure and blocks edits until initial load succeeds', async () => {
  window.reviewer.setUserWords = vi.fn().mockRejectedValue(new Error('Нет доступа'));
  render(<UserDictionaryPage />);
  expect(screen.getByLabelText('Новое слово')).toBeDisabled();
  await screen.findByText('шардирование');
  fireEvent.change(screen.getByLabelText('Новое слово'), {target:{value:'керберизация'}});
  fireEvent.submit(screen.getByRole('button', {name:'Добавить'}).closest('form')!);
  expect(await screen.findByRole('alert')).toHaveTextContent('Нет доступа');
  expect(screen.getByLabelText('Новое слово')).toHaveValue('керберизация');
  expect(stored).toHaveLength(3);
});
