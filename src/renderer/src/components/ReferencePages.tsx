import {UserTerminologyEditor} from './UserTerminologyEditor';
import type {UserTermRule} from '../../../shared/userTerminology';
import type {TermEntry} from '../../../shared/terminology';
import {useEffect, useMemo, useState} from 'react';
import {reviewRules, terminology} from '../data/terminology';

export function TerminologyPage() {
  const [userRules, setUserRules] = useState<UserTermRule[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let active = true;
    void window.reviewer.getUserTerminology().then(rules => {if (active) {setUserRules(rules); setLoaded(true);}})
      .catch(cause => {if (active) setLoadError(String(cause));});
    return () => {active = false;};
  }, []);
  const entries = useMemo(() => {
    const result: TermEntry[] = [...terminology];
    for (const rule of userRules) {
      if (!result.some(item => item.term === rule.term)) result.push({term:rule.term, kind:'Рекомендуемый', category:'Пользовательский', definition:'Собственное терминологическое правило.', preferred:rule.replacement});
    }
    return result;
  }, [userRules]);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [selected, setSelected] = useState(terminology[0].term);
  const matches = useMemo(() => entries.filter((item) =>
    (kind === 'all' || item.kind === kind)
    && [item.term, item.definition, item.variants ?? '', item.category, ...userRules.filter(rule => rule.term === item.term).flatMap(rule => [rule.variant,rule.replacement])].join(' ').toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru').trim()),
  ), [query, kind, entries, userRules]);
  const current = matches.find((item) => item.term === selected) ?? matches[0];

  return <section className="reference-page" aria-label="Словарь терминов">
    <h2>Словарь терминов</h2>
    <p className="reference-muted">Справочник принятых написаний. Ошибочные и нежелательные варианты используются при проверке текста.</p>
    <div className="reference-controls">
      <input aria-label="Поиск терминов" placeholder="Поиск термина, определения или варианта написания" value={query} onChange={(event) => setQuery(event.target.value)} />
      <select aria-label="Тип термина" value={kind} onChange={(event) => setKind(event.target.value)}>
        <option value="all">Все термины</option>
        <option value="Допустимый">Допустимые</option>
        <option value="Рекомендуемый">Рекомендуемые</option>
      </select>
    </div>
    <div className="reference-columns">
      <div className="reference-list" aria-label="Список терминов">
        {matches.length === 0 && <p className="reference-muted">Термины не найдены.</p>}
        {matches.map((item) => <button key={item.term} type="button" className={current?.term === item.term ? 'reference-term active' : 'reference-term'} onClick={() => setSelected(item.term)}>
          <strong>{item.term}</strong><span>{item.category} · {item.kind}</span>
        </button>)}
      </div>
      <article className="reference-detail">
        {current ? <>
          <h3>{current.term}</h3>
          <p className="reference-muted">{current.category} · {current.kind}</p>
          <p>{current.definition}</p>
          <h4>Рекомендуемое написание</h4><p>{current.preferred}</p>
          {current.variants && <><h4>Нежелательные или ошибочные варианты</h4><p>{current.variants}</p></>}
          {userRules.some(rule => rule.term === current.term) && <><h4>Пользовательские дополнения</h4><ul>{userRules.filter(rule => rule.term === current.term).map(rule => <li key={rule.id}>{rule.variant} → {rule.replacement}</li>)}</ul></>}
          {current.note && <p className="reference-note">{current.note}</p>}
        </> : <p className="reference-muted">Выберите термин из списка.</p>}
      </article>
    </div>
    <UserTerminologyEditor rules={userRules} onChange={setUserRules} selectedTerm={current?.term ?? terminology[0].term} loaded={loaded} loadError={loadError} />
  </section>;
}

export function RulesPage() {
  return <section className="reference-page" aria-label="Правила проверки">
    <h2>Правила проверки</h2>
    <p className="reference-muted">Краткий справочник по направлениям проверки. Точный перечень активных правил зависит от версии приложения.</p>
    <div className="reference-rules">{reviewRules.map((rule) => <article key={rule.title} className="reference-rule"><h3>{rule.title}</h3><p>{rule.description}</p></article>)}</div>
  </section>;
}
