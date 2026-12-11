// supabase/functions/analyze-issue/index.ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const payload = await req.json()
  const record = payload.record
  if (!record?.id) return new Response('No record', { status: 400 })

  const apiKey = Deno.env.get('GEMINI_API_KEY')!
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  const parts: Record<string, unknown>[] = [
    {
      text:
        record.category === 'security'
          ? `Analyze this security report titled "${record.title}" (${record.description || 'no description'}). Provide 2 concise, calm personal safety steps for nearby residents and rate severity confidence from 0.0 to 1.0 in JSON: {"summary": "...", "confidence": 0.9}`
          : `Analyze this civic infrastructure report titled "${record.title}" (${record.description || 'no description'}). Identify the hazard, suggest immediate safety precautions, and rate confidence from 0.0 to 1.0 in JSON: {"summary": "...", "confidence": 0.9}`,
    },
  ]

  // Attach uploaded image if present
  if (record.image_url) {
    const imgRes = await fetch(record.image_url)
    if (imgRes.ok) {
      const buf = new Uint8Array(await imgRes.arrayBuffer())
      let binary = ''
      for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i])
      parts.push({
        inline_data: {
          mime_type: imgRes.headers.get('content-type') || 'image/jpeg',
          data: btoa(binary),
        },
      })
    }
  }

  const callGemini = async (model: string) =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    )

  let res = await callGemini('gemini-3.8-flash')
  if (!res.ok) res = await callGemini('gemini-3.5-flash-lite')

  let summary =
    'Keep a safe distance from the reported area and await municipal or security response.'
  let confidence = 0.75

  if (res.ok) {
    const json = await res.json()
    const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text
    if (raw) {
      const parsed = JSON.parse(raw)
      summary = parsed.summary || summary
      confidence = typeof parsed.confidence === 'number' ? parsed.confidence : confidence
    }
  }

  await supabase
    .from('issues')
    .update({ ai_summary: summary, ai_confidence: confidence })
    .eq('id', record.id)

  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
  })
})