export const MAX_TRANSCRIPT_LENGTH = 12_000;
export const INPUT_ERROR = 'Введите текст встречи.';
export const SIZE_ERROR =
  'Текст встречи должен быть не длиннее 12 000 символов.';

export type MeetingTask = {
  title: string;
  owner: string | null;
  deadline: string | null;
};

export type MeetingResult = {
  summary: string;
  tasks: MeetingTask[];
};

export function validateTranscript(text: unknown): string | null {
  if (typeof text !== 'string' || !text.trim()) return INPUT_ERROR;
  if (text.length > MAX_TRANSCRIPT_LENGTH) return SIZE_ERROR;
  return null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && Boolean(value.trim());
}

function comparable(text: string): string {
  return text.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('ru');
}

function supportedValue(
  value: unknown,
  quote: unknown,
  transcript: string,
): string | null {
  if (!nonEmpty(value) || !nonEmpty(quote)) return null;
  const support = comparable(quote);
  return transcript.includes(support) && support.includes(comparable(value))
    ? value.trim()
    : null;
}

export function parseMeetingResult(
  value: unknown,
  transcript: string,
): MeetingResult {
  if (
    !isObject(value) ||
    !nonEmpty(value.summary) ||
    !Array.isArray(value.tasks)
  ) {
    throw new Error('Unexpected meeting result');
  }

  const source = comparable(transcript);
  const tasks = value.tasks.map((task: unknown): MeetingTask => {
    if (!isObject(task) || !nonEmpty(task.title))
      throw new Error('Unexpected meeting task');
    return {
      title: task.title.trim(),
      owner: supportedValue(task.owner, task.ownerQuote, source),
      deadline: supportedValue(task.deadline, task.deadlineQuote, source),
    };
  });

  return { summary: value.summary.trim(), tasks };
}
