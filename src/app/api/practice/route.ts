import { NextRequest, NextResponse } from 'next/server';
import { getSessionIdFromRequest, setSessionCookie, withDistributedRunLock } from '@/lib/session';
import { getStateStore } from '@/lib/state-store';
import { revealPracticeSolution, submitPracticeStep, type PracticeAnswer } from '@/lib/practice-engine';
import { toPublicRunState } from '@/lib/tutor-engine';

/** Validate untrusted input before it is passed to the practice engine. */
function isPracticeAnswer(value: unknown): value is PracticeAnswer {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const answer = value as Record<string, unknown>;
  const isBoundedInteger = (field: unknown): field is number =>
    typeof field === 'number' && Number.isInteger(field) && field >= -1 && field <= 1000;
  return isBoundedInteger(answer.low) && isBoundedInteger(answer.high) &&
    isBoundedInteger(answer.mid) && isBoundedInteger(answer.value) &&
    (answer.choice === 'left' || answer.choice === 'right' ||
      answer.choice === 'found' || answer.choice === 'absent');
}

export async function POST(req: NextRequest) {
  let raw: unknown;
  try { raw = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return NextResponse.json({error:'Invalid step.'}, {status:400});
  const body = raw as Record<string, unknown>;
  const reveal = body.action === 'show_solution';
  const answer = isPracticeAnswer(body.answer) ? body.answer : undefined;
  const step = reveal ? { action: 'show_solution' as const }
    : answer ? { action: 'submit' as const, answer } : null;
  if (typeof body.expectedRunId !== 'string' || !Number.isInteger(body.expectedTurn) || !Number.isInteger(body.stepIndex) ||
      (body.action !== 'show_solution' && body.action !== 'submit') || !step) {
    return NextResponse.json({error:'Complete every step field.'}, {status:400});
  }
  try {
    const store = getStateStore();
    const runId = getSessionIdFromRequest(req);
    if (!runId || runId !== body.expectedRunId) return NextResponse.json({error:'Exercise changed. Reload to continue.'},{status:409});
    const locked = await withDistributedRunLock(store, runId, async () => {
      const current = await store.get(runId);
      if (!current || current.mode !== 'practice' || !current.practice || current.status !== 'active') {
        return NextResponse.json({error:'This practice run has ended or expired. Start a new run.'},{status:409});
      }
      if (current.turnCount !== body.expectedTurn || current.practice.stepIndex !== body.stepIndex) {
        return NextResponse.json({error:'This step changed. Reload to continue.', state:toPublicRunState(current)},{status:409});
      }
      const next = step.action === 'show_solution'
        ? revealPracticeSolution(current)
        : submitPracticeStep(current, step.answer);
      const committed = await store.commitTurn(runId, current.turnCount, next);
      if (!committed.ok) return NextResponse.json({error:'Run changed or expired. Start a new run.'},{status:409});
      const res = NextResponse.json(toPublicRunState(next), {headers:{'Cache-Control':'no-store'}});
      setSessionCookie(res, runId);
      return res;
    });
    return locked.locked ? locked.value : NextResponse.json({error:'Another step is being processed.'},{status:409});
  } catch {
    return NextResponse.json({error:'Practice service unavailable. Please try again.'},{status:503});
  }
}
