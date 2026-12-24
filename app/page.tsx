'use client';

import { useRef, useState, type FormEvent } from 'react';
import {
  MAX_TRANSCRIPT_LENGTH,
  validateTranscript,
  type MeetingResult,
} from '../lib/meeting';

const example =
  'Договорились выпустить первую версию в пятницу. Аня подготовит макет. Борис проверит форму до четверга. После выпуска вернёмся к обсуждению аналитики.';

function requestError(payload: unknown): string {
  if (
    typeof payload === 'object' &&
    payload &&
    'error' in payload &&
    typeof payload.error === 'string'
  ) {
    return payload.error;
  }
  return 'Не удалось обработать встречу. Повторите запрос.';
}

export default function MeetingPage() {
  const [transcript, setTranscript] = useState('');
  const [result, setResult] = useState<MeetingResult | null>(null);
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const sending = useRef(false);

  function changeTranscript(text: string) {
    setTranscript(text);
    setResult(null);
    setError('');
    setInvalid(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const validation = validateTranscript(transcript);
    if (validation) {
      setError(validation);
      setInvalid(true);
      textarea.current?.focus();
      return;
    }

    sending.current = true;
    setLoading(true);
    setError('');
    setInvalid(false);
    setResult(null);
    try {
      const response = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: transcript }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) {
        setError(requestError(payload));
        return;
      }
      setResult(payload);
    } catch {
      setError(
        'Не удалось связаться с сервером. Проверьте подключение и повторите запрос.',
      );
    } finally {
      sending.current = false;
      setLoading(false);
    }
  }

  return (
    <>
      <header className="masthead">
        <div className="masthead-inner">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span lang="en">Meeting Brief</span>
        </div>
      </header>
      <main className="workspace">
        <div className="intro">
          <h1>Что решили на встрече?</h1>
          <p>
            Вставьте расшифровку, чтобы выделить главное и собрать задачи
            команды.
          </p>
        </div>
        <div className="panels">
          <form className="panel transcript" onSubmit={handleSubmit}>
            <div className="panel-heading">
              <h2>
                <label htmlFor="transcript">Расшифровка</label>
              </h2>
              <button
                type="button"
                className="example-button"
                disabled={loading}
                onClick={() => {
                  changeTranscript(example);
                  textarea.current?.focus();
                }}
              >
                Вставить пример
              </button>
            </div>
            <textarea
              id="transcript"
              ref={textarea}
              value={transcript}
              readOnly={loading}
              maxLength={MAX_TRANSCRIPT_LENGTH}
              aria-invalid={invalid}
              aria-describedby={
                invalid
                  ? 'transcript-count processing-error'
                  : 'transcript-count'
              }
              placeholder="Например, о чём договорились и кто взял задачи…"
              onChange={(event) => changeTranscript(event.target.value)}
            />
            <div id="transcript-count" className="character-count">
              {transcript.length.toLocaleString('ru-RU')} / 12 000 символов
            </div>
            {error && (
              <p className="error" id="processing-error" role="alert">
                {error}
              </p>
            )}
            <button className="primary" type="submit" disabled={loading}>
              <span>
                {loading
                  ? 'Обрабатываем…'
                  : error && !invalid
                    ? 'Повторить'
                    : 'Составить итоги'}
              </span>
              {loading ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <span aria-hidden="true">→</span>
              )}
            </button>
          </form>
          <section
            className="panel results"
            aria-labelledby="result-heading"
            aria-busy={loading}
          >
            <div className="panel-heading">
              <h2 id="result-heading">Результат</h2>
            </div>
            <div className="result-body" role="status">
              {loading ? (
                <div className="empty">
                  <span className="empty-icon">
                    <span className="spinner" aria-hidden="true" />
                  </span>
                  <p>Выделяем решения и задачи</p>
                </div>
              ) : result ? (
                <>
                  <section className="summary">
                    <h3>Резюме встречи</h3>
                    <p>{result.summary}</p>
                  </section>
                  <section className="tasks">
                    <h3>
                      Задачи{' '}
                      <span className="task-count">{result.tasks.length}</span>
                    </h3>
                    {result.tasks.length ? (
                      <ul className="task-list">
                        {result.tasks.map((task, index) => (
                          <li key={index}>
                            <p>{task.title}</p>
                            {(task.owner || task.deadline) && (
                              <dl className="task-details">
                                {task.owner && (
                                  <div>
                                    <dt>Ответственный</dt>
                                    <dd>{task.owner}</dd>
                                  </div>
                                )}
                                {task.deadline && (
                                  <div>
                                    <dt>Срок</dt>
                                    <dd>{task.deadline}</dd>
                                  </div>
                                )}
                              </dl>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="no-tasks">
                        На встрече не обсуждали задачи.
                      </p>
                    )}
                  </section>
                </>
              ) : (
                <div className="empty">
                  <span className="empty-icon" aria-hidden="true">
                    ≡
                  </span>
                  <p>Здесь появятся итоги</p>
                  <span>
                    Краткое резюме и задачи с ответственными и сроками, если их
                    назвали.
                  </span>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
