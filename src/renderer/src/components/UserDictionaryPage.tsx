import {useEffect, useState} from 'react';
import type {FormEvent} from 'react';
import {UserTerminologyEditor} from './UserTerminologyEditor';

const VALID_WORD = /^[А-Яа-яЁё]+(?:-[А-Яа-яЁё]+)*$/u;

export function UserDictionaryPage() {
  const [words, setWords] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [deleted, setDeleted] = useState<string[]>([]);
  const disabled = busy || !loaded;
  const matches = [...words].sort((a,b) => a.localeCompare(b, 'ru')).filter(word => word.includes(query.trim().toLocaleLowerCase('ru-RU')));

  useEffect(() => {
    let active = true;
    void window.reviewer.getUserWords().then(words => {if (active) {setWords(words); setLoaded(true);}}).catch((cause: unknown) => {if (active) setError(String(cause));});
    return () => {active = false;};
  }, []);

  async function save(next: string[]): Promise<boolean> {
    if (disabled) return false;
    setBusy(true);
    setError('');
    try {
      setWords(await window.reviewer.setUserWords(next));
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addWord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const word = input.trim().toLocaleLowerCase('ru-RU');
    if (!VALID_WORD.test(word) || word.length > 80) {
      setError('Введите одно русское слово (можно через дефис).');
      return;
    }
    if (words.includes(word)) {
      setError('Это слово уже добавлено.');
      return;
    }
    if (await save([...words, word])) setInput('');
  }

  return <section className="reference-page" aria-label="Пользовательский словарь">
    <h2>Пользовательский словарь</h2>
    <p className="reference-muted">Правила и слова-исключения хранятся в настройках приложения, не в проекте.</p>
    <div className="dictionary-columns">
    <section className="dictionary-column" aria-label="Слова-исключения">
    <h3>Слова-исключения</h3>
    <p className="reference-muted">Добавленные слова не будут считаться опечатками при следующей проверке текста. Словоформы добавляются отдельно.</p>
    <form className="reference-controls" onSubmit={addWord}>
      <input aria-label="Новое слово" placeholder="Например, датакаталоге" value={input} onChange={(event) => setInput(event.target.value)} disabled={disabled} />
      <button type="submit" disabled={disabled}>Добавить</button>
    </form>
    {error && <p role="alert" className="error-banner">{error}</p>}
    <div className="reference-controls"><input type="search" aria-label="Поиск слов" placeholder="Поиск по словам" value={query} onChange={event => setQuery(event.target.value)} /></div>
    <p className="reference-muted" role="status">Слов в словаре: {words.length}{query && ` · Найдено: ${matches.length}`}</p>
    {deleted.length > 0 && <p role="status">Удалено слово «{deleted.at(-1)}». <button type="button" disabled={disabled} onClick={async () => {
      const word = deleted.at(-1)!;
      if (await save([...new Set([...words, word])])) setDeleted(items => items.slice(0, -1));
    }}>Отменить удаление</button></p>}
    <ul className="user-dictionary-list" aria-label="Слова пользователя">
      {!loaded && !error && <li className="reference-muted">Загрузка слов…</li>}
      {loaded && matches.length === 0 && <li className="reference-muted">{words.length ? 'Слова не найдены.' : 'Словарь пока пуст.'}</li>}
      {matches.map((word) => <li className="user-dictionary-row" key={word}>
        <span>{word}</span>
        <button type="button" className="dictionary-delete" aria-label={`Удалить слово ${word}`} title={`Удалить слово «${word}»`} disabled={disabled} onClick={async () => {
          if (await save(words.filter(item => item !== word))) setDeleted(items => [...items, word]);
        }}>×</button>
      </li>)}
    </ul>
    </section>
    <UserTerminologyEditor />
    </div>
  </section>;
}
