import {useEffect, useState, type FormEvent} from 'react';
import {terminology} from '../../../shared/terminology';
import {validateUserTerminology, type UserTermRule} from '../../../shared/userTerminology';

interface Props {
  rules: UserTermRule[];
  onChange(rules: UserTermRule[]): void;
  selectedTerm: string;
  loaded: boolean;
  loadError: string;
}

export function UserTerminologyEditor({rules, onChange, selectedTerm, loaded, loadError}: Props) {
  const [term, setTerm] = useState(selectedTerm);
  const [customTerm, setCustomTerm] = useState('');
  const [variant, setVariant] = useState('');
  const [replacement, setReplacement] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const disabled = !loaded || busy;

  useEffect(() => {
    if (!editing) {
      const base = terminology.find(item => item.term === selectedTerm);
      setTerm(base ? base.term : 'custom');
      setCustomTerm(base ? '' : selectedTerm);
    }
  }, [selectedTerm, editing]);

  function reset() {setEditing(null); setVariant(''); setReplacement('');}

  async function persist(next: UserTermRule[]): Promise<boolean> {
    if (disabled) return false;
    setError(''); setBusy(true); setNotice('');
    try {
      const validated = validateUserTerminology(next);
      onChange(await window.reviewer.setUserTerminology(validated));
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {setBusy(false);}
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    const rule: UserTermRule = {id: editing ?? crypto.randomUUID(), term: term === 'custom' ? customTerm : term, variant, replacement};
    const next = editing ? rules.map(item => item.id === editing ? rule : item) : [...rules, rule];
    if (await persist(next)) {reset(); setNotice('Правило сохранено. Оно применяется при следующей проверке текста.');}
  }

  return <section className="user-terminology" aria-label="Пользовательские правила терминологии">
    <h3>Пользовательские правила</h3>
    <p className="reference-muted">Добавьте вариант к базовому термину или создайте собственный. Дополнения хранятся отдельно в настройках приложения и сохраняются при обновлении. Базовые правила доступны только для чтения.</p>
    {(error || loadError) && <p role="alert" className="error-banner">{error || loadError}</p>}
    {notice && <p role="status">{notice}</p>}
    <form className="term-rule-form" onSubmit={submit}>
      <label>Термин правила<select aria-label="Термин правила" disabled={disabled} value={term} onChange={event => setTerm(event.target.value)}>
        {terminology.map(item => <option key={item.term} value={item.term}>{item.term}</option>)}
        <option value="custom">Свой термин</option>
      </select></label>
      {term === 'custom' && <label>Название своего термина<input aria-label="Название своего термина" maxLength={160} disabled={disabled} value={customTerm} onChange={event => setCustomTerm(event.target.value)} /></label>}
      <label>Нежелательный вариант<input aria-label="Нежелательный вариант" placeholder="Например, керберезация" maxLength={160} disabled={disabled} value={variant} onChange={event => setVariant(event.target.value)} /></label>
      <label>Рекомендуемое написание<input aria-label="Рекомендуемое написание" placeholder="Например, керберизация" maxLength={160} disabled={disabled} value={replacement} onChange={event => setReplacement(event.target.value)} /></label>
      <div className="term-rule-actions"><button type="submit" disabled={disabled}>Сохранить правило</button>
        {editing && <button type="button" disabled={disabled} onClick={reset}>Отменить редактирование</button>}</div>
    </form>
    <p className="reference-muted">Точные слова и фразы, без учета регистра. Если исправляется только регистр, учитывается точное написание. Словоформы добавляйте отдельно.</p>
    <ul className="user-term-rules" aria-label="Сохраненные пользовательские правила">
      {loaded && rules.length === 0 && <li className="reference-muted">Пользовательских правил пока нет.</li>}
      {[...rules].sort((a,b) => a.term.localeCompare(b.term,'ru') || a.variant.localeCompare(b.variant,'ru')).map(rule => <li key={rule.id}>
        <div><strong>{rule.term}</strong><p><span>{rule.variant}</span> → <span>{rule.replacement}</span></p></div>
        <div className="term-rule-actions">
          <button type="button" disabled={disabled} aria-label={`Редактировать вариант ${rule.variant}`} onClick={() => {
            setEditing(rule.id); setError(''); setNotice(''); setVariant(rule.variant); setReplacement(rule.replacement);
            const base = terminology.some(item => item.term === rule.term);
            setTerm(base ? rule.term : 'custom'); setCustomTerm(base ? '' : rule.term);
          }}>Изменить</button>
          <button type="button" disabled={disabled} aria-label={`Удалить вариант ${rule.variant}`} onClick={async () => {
            if (await persist(rules.filter(item => item.id !== rule.id))) {
              if (editing === rule.id) reset();
              setNotice(`Удален вариант «${rule.variant}».`);
            }
          }}>Удалить</button>
        </div>
      </li>)}
    </ul>
  </section>;
}
