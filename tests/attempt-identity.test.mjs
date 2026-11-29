import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../api/attempts.mjs';

test('managed student cannot overwrite or claim an attempt carrying another learner identity', async () => {
  const originalFetch = globalThis.fetch;
  const keys = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'TOKEN_SIGNING_SECRET'];
  const originalEnv = keys.map(key => process.env[key]);
  process.env.SUPABASE_URL = 'https://identity-test.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  process.env.TOKEN_SIGNING_SECRET = 'test-signing-secret';

  const happyUser = {
    id: 'happy-uuid-1',
    email: 'happydeltoid@students.kognocore.local',
    created_at: '2026-10-28T00:00:00Z',
    app_metadata: {
      managed_student: true,
      username: 'happydeltoid',
      full_name: 'happydeltoid',
      is_active: true,
      course_ids: ['course_enarm2026']
    }
  };

  let writes = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/auth/v1/user')) {
      return Response.json(happyUser);
    }
    if (url.pathname.includes('/rest/v1/quizzes')) {
      return Response.json({ payload: { id: 'quiz_1', course_id: 'course_enarm2026', questions: [] } });
    }
    if (url.pathname.includes('/rest/v1/quiz_attempts')) {
      if ((init.method || 'GET').toUpperCase() === 'GET') {
        return new Response(null, { status: 204 });
      }
      writes++;
      return Response.json([{ id: 'att_own' }]);
    }
    return Response.json({});
  };

  const makeReq = (attempt) => new Request('https://app.test/api/attempts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake-student-jwt' },
    body: JSON.stringify({ attempt })
  });

  try {
    // 1) Attempt with another student's learner_id must be rejected (403)
    const foreignLearnerRes = await POST(makeReq({
      id: 'att_foreign_1',
      quiz_id: 'quiz_1',
      learner_id: 'other-browser-uuid',
      user_email: 'learner+other-browser-uuid@kognocore.local',
      score: 5,
      total_questions: 10
    }));
    assert.equal(foreignLearnerRes.status, 403);
    assert.equal(writes, 0);

    // 2) Attempt with another student's user_email must be rejected (403)
    const foreignEmailRes = await POST(makeReq({
      id: 'att_foreign_2',
      quiz_id: 'quiz_1',
      learner_id: 'user_happy-uuid-1',
      user_email: 'otherstudent@students.kognocore.local',
      score: 5,
      total_questions: 10
    }));
    assert.equal(foreignEmailRes.status, 403);
    assert.equal(writes, 0);

    // 3) Student's own attempt succeeds (200)
    const ownRes = await POST(makeReq({
      id: 'att_own',
      quiz_id: 'quiz_1',
      learner_id: 'user_happy-uuid-1',
      user_email: 'happydeltoid@students.kognocore.local',
      score: 8,
      total_questions: 10
    }));
    assert.equal(ownRes.status, 200);
    assert.equal(writes, 1);
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, index) => {
      if (originalEnv[index] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[index];
    });
  }
});
