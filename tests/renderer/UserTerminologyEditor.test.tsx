// @vitest-environment jsdom
import React from 'react';
import {cleanup, fireEvent, render, screen, within, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {TerminologyPage} from '../../src/renderer/src/components/ReferencePages';
import type {UserTermRule} from '../../src/shared/userTerminology';
let stored: UserTermRule[];
beforeEach(() => {
  stored = [];
  window.reviewer = {
    getUserTerminology: async () => structuredClone(stored),
    setUserTerminology: async (rules: UserTermRule[]) => {stored=structuredClone(rules); return structuredClone(stored);},
  } as typeof window.reviewer;
});
afterEach(cleanup);
const fill = (variant: string, replacement: string) => {
  fireEvent.change(screen.getByLabelText('Нежелательный вариант'),{target:{value:variant}});
  fireEvent.change(screen.getByLabelText('Рекомендуемое написание'),{target:{value:replacement}});
};
it('adds an existing-term variant, edits it and deletes only the user addition', async () => {
  render(<TerminologyPage />);
  await waitFor(() => expect(screen.getByRole('button',{name:'Сохранить правило'})).not.toBeDisabled());
  fill('керберезация','керберизация');
  fireEvent.click(screen.getByRole('button',{name:'Сохранить правило'}));
  await screen.findByRole('button',{name:'Редактировать вариант керберезация'});
  expect(stored[0]).toMatchObject({term:'Керберизация',variant:'керберезация',replacement:'керберизация'});
  fireEvent.click(screen.getByRole('button',{name:'Редактировать вариант керберезация'}));
  fill('керберезации','керберизации');
  fireEvent.click(screen.getByRole('button',{name:'Сохранить правило'}));
  fireEvent.click(await screen.findByRole('button',{name:'Удалить вариант керберезации'}));
  await waitFor(() => expect(stored).toEqual([]));
  expect(screen.getByText('кеберизация, кеберизации')).toBeInTheDocument();
});
it('creates a custom term and makes it discoverable through search after reopening', async () => {
  render(<TerminologyPage />);
  await waitFor(() => expect(screen.getByRole('button',{name:'Сохранить правило'})).not.toBeDisabled());
  fireEvent.change(screen.getByLabelText('Термин правила'),{target:{value:'custom'}});
  fireEvent.change(screen.getByLabelText('Название своего термина'),{target:{value:'Платформа данных'}});
  fill('Data WareHouse','Data Warehouse');
  fireEvent.click(screen.getByRole('button',{name:'Сохранить правило'}));
  await screen.findByRole('button',{name:'Редактировать вариант Data WareHouse'});
  cleanup(); render(<TerminologyPage />);
  fireEvent.change(screen.getByLabelText('Поиск терминов'),{target:{value:'Data WareHouse'}});
  const list = screen.getByLabelText('Список терминов');
  expect(await within(list).findByText('Платформа данных')).toBeInTheDocument();
});
it('rejects a built-in variant and retains input when persistence fails', async () => {
  render(<TerminologyPage />);
  await waitFor(() => expect(screen.getByRole('button',{name:'Сохранить правило'})).not.toBeDisabled());
  fill('кеберизация','другое написание');
  fireEvent.click(screen.getByRole('button',{name:'Сохранить правило'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('базовом словаре');
  expect(stored).toEqual([]);
  window.reviewer.setUserTerminology = vi.fn().mockRejectedValue(new Error('Ошибка записи'));
  fill('керберезация','керберизация');
  fireEvent.click(screen.getByRole('button',{name:'Сохранить правило'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Ошибка записи');
  expect(screen.getByLabelText('Нежелательный вариант')).toHaveValue('керберезация');
});
