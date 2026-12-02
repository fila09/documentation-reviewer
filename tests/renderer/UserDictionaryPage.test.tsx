// @vitest-environment jsdom
import React from 'react';
import {cleanup, fireEvent, render, screen, within, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {UserDictionaryPage} from '../../src/renderer/src/components/UserDictionaryPage';

let stored: string[];
beforeEach(() => {
  stored = ['шардирование', 'оркестратор', 'датакаталог'];
  window.reviewer = {
    getUserWords: async () => [...stored],
    setUserWords: async (words: string[]) => {stored = [...new Set(words)].sort((a,b) => a.localeCompare(b,'ru')); return [...stored];},
  } as typeof window.reviewer;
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
