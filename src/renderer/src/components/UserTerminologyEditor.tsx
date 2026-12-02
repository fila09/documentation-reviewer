import {useEffect, useState, type FormEvent} from 'react';
import {validateUserTerminology, type UserTermRule} from '../../../shared/userTerminology';

export function UserTerminologyEditor() {
  const [rules, setRules] = useState<UserTermRule[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [variant, setVariant] = useState('');
  const [replacement, setReplacement] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const disabled = !loaded || busy;

  useEffect(() => {
    let active = true;
    void window.reviewer.getUserTerminology().then(value => {
      if (active) {setRules(value); setLoaded(true);}
    }).catch(cause => {if (active) setError(cause instanceof Error ? cause.message : String(cause));});
    return () => {active = false;};
  }, []);

  function reset() {setEditing(null); setVariant(''); setReplacement('');}

  async function persist(next: UserTermRule[]): Promise<boolean> {
    if (disabled) return false;
    setError(''); setBusy(true); setNotice('');
    try {
      setRules(await window.reviewer.setUserTerminology(validateUserTerminology(next)));
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {setBusy(false);}
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    const previous = rules.find(rule => rule.id === editing);
    // Keep the existing storage contract and legacy metadata; no term selection in the UI.
    const rule: UserTermRule = {id: previous?.id ?? crypto.randomUUID(), term: previous?.term ?? replacement.trim(), variant, replacement};
    const next = editing ? rules.map(item => item.id === editing ? rule : item) : [...rules, rule];
    if (await persist(next)) {reset(); setNotice('Правило сохранено. Оно применяется при следующей проверке текста.');}
  }

  return <section className="dictionary-column user-terminology" aria-label="Нежелательные термины">
    <h3>Нежелательные термины</h3>
    <p className="reference-muted">Укажите ошибочное или нежелательное написание и его замену. Правила применяются при следующей проверке текста.</p>
    {error && <p role="alert" className="error-banner">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <form className="term-rule-form" onSubmit={submit}>
      <label>Нежелательный вариант<input aria-label="Нежелательный вариант" placeholder="Например, керберезация" maxLength={160} disabled={disabled} value={variant} onChange={event => setVariant(event.target.value)} /></label>
      <label>Рекомендуемое написание<input aria-label="Рекомендуемое написание" placeholder="Например, керберизация" maxLength={160} disabled={disabled} value={replacement} onChange={event => setReplacement(event.target.value)} /></label>
      <div className="term-rule-actions"><button type="submit" disabled={disabled}>{editing ? 'Сохранить правило' : 'Добавить правило'}</button>
        {editing && <button type="button" disabled={disabled} onClick={() => {reset(); setError(''); setNotice('');}}>Отменить редактирование</button>}</div>
    </form>
    <p className="reference-muted">Точные слова и фразы, без учета регистра. Если исправляется только регистр, учитывается точное написание. Словоформы добавляйте отдельно.</p>
    <p className="reference-muted" role="status">Правил: {rules.length}</p>
    <ul className="user-term-rules" aria-label="Сохраненные пользовательские правила">
      {!loaded && !error && <li className="reference-muted">Загрузка правил…</li>}
      {loaded && rules.length === 0 && <li className="reference-muted">Пользовательских правил пока нет.</li>}
      {[...rules].sort((a,b) => a.variant.localeCompare(b.variant,'ru')).map(rule => <li key={rule.id}>
        <p><strong>{rule.variant}</strong> → <span>{rule.replacement}</span></p>
        <div className="term-rule-actions">
          <button type="button" disabled={disabled} aria-label={`Редактировать вариант ${rule.variant}`} onClick={() => {
            setEditing(rule.id); setError(''); setNotice(''); setVariant(rule.variant); setReplacement(rule.replacement);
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
