import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { encodeBase64 } from 'jsr:@std/encoding/base64'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function guessMimeType(imageUrl: string, headerType: string | null): string {
  const cleanHeader = headerType?.split(';')[0]?.trim().toLowerCase()
  if (cleanHeader && cleanHeader.startsWith('image/')) return cleanHeader

  const lower = imageUrl.toLowerCase().split('?')[0]
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.gif')) return 'image/gif'
  return 'image/jpeg'
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const rawBody = await req.text()
    const { issue_id } = rawBody ? JSON.parse(rawBody) : {}
    if (!issue_id) {
      return jsonResponse({ error: 'Missing issue_id' }, 400)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey =
      Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const apiKey = Deno.env.get('VISION_API_KEY')
    const model = Deno.env.get('VISION_MODEL') ?? 'gemini-3.8-flash'

    if (!supabaseUrl || !serviceRoleKey || !apiKey) {
      return jsonResponse({ error: 'Missing required function environment variables' }, 500)
    }

    const db = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: issue, error: issueErr } = await db
      .from('issues')
      .select('image_url,category,title,description')
      .eq('id', issue_id)
      .single()

    if (issueErr || !issue) {
      return jsonResponse({ error: issueErr?.message ?? 'Issue not found' }, 400)
    }

    const isSecurity = String(issue.category ?? '').toLowerCase() === 'security'
    const hasImage = Boolean(issue.image_url && String(issue.image_url).trim())
    const hasDescription = Boolean(issue.description && String(issue.description).trim())

    if (!isSecurity && !hasImage) {
      return jsonResponse({ error: 'No image on issue' }, 400)
    }

    if (isSecurity && !hasImage && !hasDescription) {
      return jsonResponse({ error: 'Security report needs a description or image' }, 400)
    }

    const parts: Array<Record<string, unknown>> = []

    const promptText = isSecurity
      ? [
          'You are a calm, practical personal safety assistant helping someone who just submitted a security report.',
          `Title: "${issue.title ?? ''}"`,
          `Description: "${issue.description ?? 'No extra description provided.'}"`,
          hasImage
            ? 'Read the description carefully and inspect the attached photo. Give brief, practical, non-alarmist safety advice directly to the reporter on what to do right now (prioritizing personal safety, keeping a safe distance, avoiding confrontation, and contacting local authorities or security if in danger).'
            : 'Read the description carefully. Give brief, practical, non-alarmist safety advice directly to the reporter on what to do right now (prioritizing personal safety, keeping a safe distance, avoiding confrontation, and contacting local authorities or security if in danger).',
          'Reply ONLY with valid JSON: {"summary":"2-3 sentences of clear safety advice for the reporter","confidence":0.0}',
        ].join('\n')
      : `This photo was reported as a ${issue.category} issue titled "${issue.title}". Description: "${issue.description ?? ''}". Reply ONLY with JSON: {"summary":"one sentence","confidence":0.0}`

    parts.push({ text: promptText })

    if (hasImage) {
      const imgRes = await fetch(issue.image_url)
      if (!imgRes.ok) {
        return jsonResponse({ error: `Failed to fetch image (${imgRes.status})` }, 502)
      }

      const mimeType = guessMimeType(issue.image_url, imgRes.headers.get('content-type'))
      const imgBytes = new Uint8Array(await imgRes.arrayBuffer())
      const b64 = encodeBase64(imgBytes)

      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: b64,
        },
      })
    }

const candidateModels = Array.from(
      new Set([model, 'gemini-3.8-flash', 'gemini-3.5-flash-lite'])
    )
    let visionRes: Response | null = null
    let visionJson: Record<string, any> = {}
    let sawTemporarySpike = false

    for (const candidate of candidateModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        visionRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${candidate}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
            }),
          }
        )

        visionJson = await visionRes.json()
        if (visionRes.ok) break

        const msg = String(visionJson?.error?.message ?? '')
        const isTemporarySpike =
          visionRes.status === 503 ||
          visionRes.status === 429 ||
          /high demand|overloaded|try again later|temporarily/i.test(msg)

        if (isTemporarySpike) sawTemporarySpike = true
        if (!isTemporarySpike) break
        if (attempt === 0) await new Promise((r) => setTimeout(r, 1200))
      }

      if (visionRes?.ok) break
    }

    if (!visionRes || !visionRes.ok) {
      if (isSecurity && sawTemporarySpike) {
        const fallbackAdvice =
          'Prioritize your personal safety: move to a well-lit, populated area and keep a safe distance from the situation. Avoid confrontation, stay alert to your surroundings, and contact local emergency services or neighborhood security if you feel in immediate danger.'
        await db
          .from('issues')
          .update({ ai_summary: fallbackAdvice, ai_confidence: null })
          .eq('id', issue_id)
        return jsonResponse({ summary: fallbackAdvice, confidence: null, fallback: true })
      }

      return jsonResponse(
        { error: visionJson?.error?.message ?? `Vision API error (${visionRes?.status ?? 502})` },
        502
      )
    }

    const rawText = visionJson.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}'
    const cleaned = rawText.replace(/```json|```/g, '').trim()
    const out = JSON.parse(cleaned)

    const summary = typeof out.summary === 'string' ? out.summary : 'No guidance generated.'
    const confidence =
      typeof out.confidence === 'number' ? Math.max(0, Math.min(1, out.confidence)) : null

    const { error: updateErr } = await db
      .from('issues')
      .update({ ai_summary: summary, ai_confidence: confidence })
      .eq('id', issue_id)

    if (updateErr) {
      return jsonResponse({ error: updateErr.message }, 500)
    }

    return jsonResponse({ summary, confidence })
  } catch (err) {
    console.error('analyze-image failed:', err)
    return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500)
  }
})