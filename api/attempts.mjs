import { applyQuestionCorrections } from '../src/lib/question-review.js'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin, requireDataActor } from './_auth.mjs'
import { canAccessCourse } from './_students.mjs'
import { approveAnswer } from './_answer-review.mjs'
import { readPagination, paginationMetadata } from './_pagination.mjs'

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key)
}

export async function GET(req) {
  try {
    const authorization = await requireDataActor(req)
    if (authorization.response) return authorization.response

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return new Response(JSON.stringify({ error: 'Server auth not configured' }), { status: 503 })
    }

    const url = new URL(req.url)
    const pagination = readPagination(url.searchParams)
    if (!pagination) return Response.json({ error: 'Paginación inválida.' }, { status: 400 })
    const learnerId = authorization.actor.learnerId || url.searchParams.get('learner_id')
    const userEmail = authorization.actor.student?.email || url.searchParams.get('user_email')
    if (authorization.actor.kind === 'student' && !authorization.actor.student && (learnerId?.startsWith('user_') || userEmail?.endsWith('@students.kognocore.local'))) return Response.json({ error: 'Acceso denegado.' }, { status: 403 })

    if (authorization.actor.kind === 'student' && !learnerId && !userEmail) {
      return new Response(JSON.stringify({ error: 'learner_id o user_email requerido' }), { status: 400 })
    }

    let query = supabase
      .from('quiz_attempts')
      .select('id, payload, created_date, updated_date')
      .order('created_date', { ascending: false })
      .order('id', { ascending: false })
      .range(pagination.offset, pagination.offset + pagination.batch)

    if (learnerId) query = query.eq('payload->>learner_id', learnerId)
    else if (userEmail) query = query.eq('payload->>user_email', userEmail)
    if (authorization.actor.kind === 'admin' && userEmail) query = query.eq('payload->>user_email', userEmail)

    const { data, error } = await query
    if (error) {
      return new Response(JSON.stringify({ error: 'No se pudo listar intentos' }), { status: 500 })
    }

    // Published question corrections are applied on read so every client sees the regraded attempt.
    const page = (data || []).slice(0, pagination.batch)
    const ids = [...new Set(page.map(row => row.payload?.quiz_id).filter(Boolean))]
    const corrections = new Map()
    for (let offset = 0; offset < ids.length; offset += 100) {
      const result = await supabase.from('quizzes').select('id, payload').in('id', ids.slice(offset, offset + 100))
      if (result.error) return new Response(JSON.stringify({ error: 'No se pudo listar intentos' }), { status: 500 })
      for (const quiz of result.data || []) corrections.set(quiz.id, quiz.payload)
    }
    const attempts = page.map((row) => ({
      id: row.id,
      created_date: row.created_date || row.payload?.created_date,
      updated_date: row.updated_date || row.payload?.updated_date,
      ...applyQuestionCorrections(row.payload || {}, corrections.get(row.payload?.quiz_id))
    }))

    return new Response(JSON.stringify({ attempts, ...paginationMetadata((data || []).length, pagination) }), { status: 200 })
  } catch (_err) {
    return new Response(JSON.stringify({ error: 'Bad request' }), { status: 400 })
  }
}

export async function POST(req) {
  try {
    const authorization = await requireDataActor(req)
    if (authorization.response) return authorization.response

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return new Response(JSON.stringify({ error: 'Server auth not configured' }), { status: 503 })
    }

    const body = await req.json()
    const attempt = body?.attempt
    if (!attempt || !attempt.id) {
      return new Response(JSON.stringify({ error: 'Intento inválido' }), { status: 400 })
    }

    const effectiveLearnerId = authorization.actor.learnerId || attempt.learner_id || (authorization.actor.user?.id ? `user_${authorization.actor.user.id}` : null)
    if (authorization.actor.kind === 'student' && !authorization.actor.student && (String(effectiveLearnerId).startsWith('user_') || attempt.user_email?.endsWith('@students.kognocore.local'))) return Response.json({ error: 'Acceso denegado.' }, { status: 403 })
    if (authorization.actor.student) {
      const payloadLearner = attempt.learner_id ? String(attempt.learner_id).trim() : ''
      const payloadEmail = attempt.user_email ? String(attempt.user_email).trim().toLowerCase() : ''
      const actorEmail = String(authorization.actor.student.email || '').trim().toLowerCase()
      if (
        (payloadLearner && payloadLearner !== String(authorization.actor.learnerId)) ||
        (payloadEmail && actorEmail && payloadEmail !== actorEmail)
      ) {
        return Response.json({ error: 'Este intento pertenece a otro estudiante.' }, { status: 403 })
      }
      const { data: quiz, error } = await supabase.from('quizzes').select('payload').eq('id', attempt.quiz_id).maybeSingle()
      if (error) return Response.json({ error: 'No se pudo validar el cuestionario.' }, { status: 500 })
      const courseId = quiz?.payload?.course_id
      if (!quiz || !canAccessCourse(authorization.actor, courseId)) return Response.json({ error: 'No tienes acceso a este cuestionario.' }, { status: 403 })
      attempt.course_id = courseId
      attempt.user_email = authorization.actor.student.email
      attempt.username = authorization.actor.student.username
    }
    if (authorization.actor.kind === 'student' && !effectiveLearnerId) {
      return new Response(JSON.stringify({ error: 'learner_id requerido' }), { status: 400 })
    }

    let safeAttempt = authorization.actor.kind === 'student'
      ? {
          ...attempt,
          learner_id: String(effectiveLearnerId),
          user_email: attempt.user_email || (authorization.actor.user?.email ? authorization.actor.user.email : `learner+${effectiveLearnerId}@kognocore.local`),
          course_id: authorization.actor.courseId || attempt.course_id
        }
      : attempt

    const { data: existing, error: existingError } = await supabase
      .from('quiz_attempts')
      .select('payload, updated_date')
      .eq('id', attempt.id)
      .maybeSingle()

    if (existingError) {
      return new Response(JSON.stringify({ error: 'No se pudo validar el intento' }), { status: 500 })
    }
    if (existing?.payload?.admin_reviews?.length) {
      return Response.json({ error: 'Este intento tiene una revisión administrativa. Actualiza los datos antes de continuar.' }, { status: 409 })
    }
    if (authorization.actor.kind === 'student' && (attempt.admin_reviews?.length || attempt.admin_reviewed_answers?.length
      || [...(attempt.answer_log || []), ...(attempt.wrong_questions || [])].some(answer => answer.admin_review))) {
      return Response.json({ error: 'Solo el administrador puede validar respuestas.' }, { status: 403 })
    }
    if (
      authorization.actor.kind === 'student' &&
      existing?.payload?.learner_id &&
      String(existing.payload.learner_id) !== String(safeAttempt.learner_id)
    ) {
      return new Response(JSON.stringify({ error: 'No puedes modificar este intento' }), { status: 403 })
    }

    const { data: gradingQuiz, error: gradingError } = await supabase.from('quizzes').select('payload').eq('id', attempt.quiz_id).maybeSingle()
    if (gradingError) return new Response(JSON.stringify({ error: 'No se pudo validar el intento' }), { status: 500 })
    safeAttempt = applyQuestionCorrections(safeAttempt, gradingQuiz?.payload)
    const now = new Date().toISOString()
    const row = {
      id: attempt.id,
      payload: safeAttempt,
      created_date: safeAttempt.created_date || now,
      updated_date: safeAttempt.updated_date || now
    }

    let write = existing ? supabase.from('quiz_attempts').update(row).eq('id', attempt.id) : supabase.from('quiz_attempts').insert(row)
    if (existing) write = existing.updated_date == null ? write.is('updated_date', null) : write.eq('updated_date', existing.updated_date)
    const { data: saved, error } = await write.select('id')
    if (error) {
      return new Response(JSON.stringify({ error: 'No se pudo guardar intento' }), { status: 500 })
    }
    if (!saved?.length) return Response.json({ error: 'El intento cambió. Actualiza los datos.' }, { status: 409 })

    return new Response(JSON.stringify({ ok: true, attempt: safeAttempt }), { status: 200 })
  } catch (_err) {
    return new Response(JSON.stringify({ error: 'Bad request' }), { status: 400 })
  }
}

export async function PATCH(req) {
  try {
    const authorization = await requireAdmin(req)
    if (authorization.response) return authorization.response

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return new Response(JSON.stringify({ error: 'Server auth not configured' }), { status: 503 })
    }

    const body = await req.json()
    const id = body?.id
    const data = body?.data || {}
    if (!id) {
      return new Response(JSON.stringify({ error: 'id requerido' }), { status: 400 })
    }

    const { data: current, error: getErr } = await supabase
      .from('quiz_attempts')
      .select('id, payload, updated_date')
      .eq('id', id)
      .maybeSingle()

    if (getErr) {
      return new Response(JSON.stringify({ error: 'No se pudo leer intento' }), { status: 500 })
    }
    if (!current) {
      return new Response(JSON.stringify({ error: 'Intento no encontrado' }), { status: 404 })
    }

    let merged = {
      ...(current.payload || {}),
      ...data,
      id,
      updated_date: new Date().toISOString()
    }
    if (body.action === 'approve-answer') {
      try {
        merged = { ...approveAnswer(current.payload || {}, body.review || {}, authorization.user), id }
      } catch (error) {
        return Response.json({ error: error.message }, { status: 409 })
      }
    }

    let write = supabase.from('quiz_attempts').update({
      payload: merged,
      updated_date: merged.updated_date
    }).eq('id', id)
    write = current.updated_date == null ? write.is('updated_date', null) : write.eq('updated_date', current.updated_date)
    const { data: saved, error } = await write.select('id')

    if (error) {
      return new Response(JSON.stringify({ error: 'No se pudo actualizar intento' }), { status: 500 })
    }
    if (!saved?.length) return Response.json({ error: 'El intento cambió durante la revisión. Actualiza e inténtalo de nuevo.' }, { status: 409 })

    return new Response(JSON.stringify({ ok: true, attempt: merged }), { status: 200 })
  } catch (_err) {
    return new Response(JSON.stringify({ error: 'Bad request' }), { status: 400 })
  }
}

export async function DELETE(req) {
  try {
    const authorization = await requireAdmin(req)
    if (authorization.response) return authorization.response

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return new Response(JSON.stringify({ error: 'Server auth not configured' }), { status: 503 })
    }

    const url = new URL(req.url)
    const id = url.searchParams.get('id')
    if (!id) {
      return new Response(JSON.stringify({ error: 'id requerido' }), { status: 400 })
    }

    const { error } = await supabase.from('quiz_attempts').delete().eq('id', id)
    if (error) {
      return new Response(JSON.stringify({ error: 'No se pudo eliminar intento' }), { status: 500 })
    }

    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  } catch (_err) {
    return new Response(JSON.stringify({ error: 'Bad request' }), { status: 400 })
  }
}
