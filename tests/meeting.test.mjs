import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../app/api/summarize/route.ts';
import { MAX_TRANSCRIPT_LENGTH, parseMeetingResult } from '../lib/meeting.ts';

const example =
  'Первую версию выпускаем в пятницу. Аня подготовит макет. Борис проверит форму до четверга.';

function request(text) {
  return new Request('http://localhost/api/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
}

function withMockProvider(t, mock) {
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-only';
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  });
  return t.mock.method(globalThis, 'fetch', mock);
}

function providerResult(value) {
  return Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        content: [{ type: 'output_text', text: JSON.stringify(value) }],
      },
    ],
  });
}

test('empty, whitespace and oversized input never reach the model', async (t) => {
  const fetch = withMockProvider(t, () => assert.fail('Unexpected model call'));
  for (const value of [
    '',
    ' \n\t ',
    null,
    'а'.repeat(MAX_TRANSCRIPT_LENGTH + 1),
  ]) {
    const response = await POST(request(value));
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error);
  }
  const malformed = await POST(
    new Request('http://localhost/api/summarize', {
      method: 'POST',
      body: '{broken',
    }),
  );
  assert.equal(malformed.status, 400);
  assert.equal(fetch.mock.callCount(), 0);
});

test('returns summary, tasks and only values backed by the supplied text', async (t) => {
  const fetch = withMockProvider(t, async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const sent = JSON.parse(options.body);
    assert.equal(sent.input, example);
    assert.equal(sent.store, false);
    assert.equal(sent.text.format.strict, true);
    return providerResult({
      summary: 'Первую версию выпустят в пятницу.',
      tasks: [
        {
          title: 'Подготовить макет',
          owner: 'Аня',
          ownerQuote: 'Аня подготовит макет',
          deadline: 'в пятницу',
          deadlineQuote: 'Аня подготовит макет в пятницу',
        },
        {
          title: 'Проверить форму',
          owner: 'Борис',
          ownerQuote: 'Борис проверит форму',
          deadline: 'до четверга',
          deadlineQuote: 'Борис проверит форму до четверга',
        },
      ],
    });
  });
  const response = await POST(request(example));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    summary: 'Первую версию выпустят в пятницу.',
    tasks: [
      { title: 'Подготовить макет', owner: 'Аня', deadline: null },
      { title: 'Проверить форму', owner: 'Борис', deadline: 'до четверга' },
    ],
  });
  assert.equal(fetch.mock.callCount(), 1);
});

test('accepts a meeting without tasks', async (t) => {
  withMockProvider(t, async () =>
    providerResult({ summary: 'Обсудили статистику.', tasks: [] }),
  );
  const response = await POST(request('Обсудили статистику, новых задач нет.'));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    summary: 'Обсудили статистику.',
    tasks: [],
  });
});

test('reports model errors and allows a second request', async (t) => {
  let calls = 0;
  withMockProvider(t, async () => {
    if (++calls === 1) return new Response(null, { status: 429 });
    return providerResult({ summary: 'Обсудили статистику.', tasks: [] });
  });
  const first = await POST(request(example));
  assert.equal(first.status, 503);
  assert.ok((await first.json()).error);
  assert.equal((await POST(request(example))).status, 200);
});

test('rejects malformed response and hides model diagnostics', async (t) => {
  withMockProvider(t, async () => providerResult({ summary: '', tasks: [] }));
  const response = await POST(request(example));
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    error: 'Не удалось обработать встречу. Повторите запрос.',
  });
  assert.throws(() =>
    parseMeetingResult({ summary: 'А', tasks: [{}] }, example),
  );
});

test('returns a service error when the API key is missing', async (t) => {
  const previous = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  t.after(() => {
    if (previous !== undefined) process.env.OPENAI_API_KEY = previous;
  });
  const fetch = t.mock.method(globalThis, 'fetch', () =>
    assert.fail('Unexpected model call'),
  );
  const response = await POST(request(example));
  assert.equal(response.status, 503);
  assert.equal(fetch.mock.callCount(), 0);
});
