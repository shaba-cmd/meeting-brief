import { validateTranscript } from '../../../lib/meeting.ts';
import { summarizeMeeting, SummarizeError } from '../../../lib/summarize.ts';

export const runtime = 'nodejs';
export const maxDuration = 35;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { error: 'Не удалось прочитать запрос.' },
      { status: 400 },
    );
  }

  const text = (payload as { text?: unknown } | null)?.text;
  const error = validateTranscript(text);
  if (error) return Response.json({ error }, { status: 400 });

  try {
    const result = await summarizeMeeting((text as string).trim());
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof SummarizeError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && error.name === 'TimeoutError') {
      return Response.json(
        { error: 'Обработка заняла слишком много времени. Повторите запрос.' },
        { status: 504 },
      );
    }
    return Response.json(
      { error: 'Не удалось обработать встречу. Повторите запрос.' },
      { status: 502 },
    );
  }
}
