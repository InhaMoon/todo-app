// 데이터가 바뀐 사용자의 휴대폰에 위젯 갱신 신호를 보낸다. DB의 notify_push 트리거가 부른다
const env = (k: string) => Deno.env.get(k) ?? ''
const url = env('SUPABASE_URL')
const key = env('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default

/** 이 시간 동안의 변경을 한 번으로 묶는다 */
const GATHER_MS = 1500

async function rpc(name: string, args: Record<string, string>) {
  const r = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!r.ok) throw new Error(`${name} ${r.status} ${await r.text()}`)
  return r.status === 204 ? null : r.json()
}

const b64 = (b: ArrayBuffer | string) =>
  btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

let saved = { token: '', until: 0 }

/** 서비스 계정 키로 서명해 Google 접근 토큰을 받는다. 1시간 동안 다시 쓴다 */
async function googleToken(sa: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000)
  if (saved.until > now + 60) return saved.token
  const claims = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }
  const head = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify(claims))}`
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0))
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
  const k = await crypto.subtle.importKey('pkcs8', der, alg, false, ['sign'])
  const sig = b64(await crypto.subtle.sign(alg.name, k, new TextEncoder().encode(head)))
  const r = await fetch(claims.aud, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${head}.${sig}`,
    }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(`google ${r.status} ${j.error}`)
  saved = { token: j.access_token, until: now + j.expires_in }
  return saved.token
}

Deno.serve(async (req) => {
  try {
    const { id } = await req.json()
    if (typeof id !== 'string') return new Response('bad request', { status: 400 })
    await new Promise((r) => setTimeout(r, GATHER_MS))
    // 진짜 변경이 만든 id가 아니면 빈 목록이 온다
    const tokens = ((await rpc('take_push', { p_id: id })) ?? []) as string[]
    if (!tokens.length) return Response.json({ sent: 0 })
    const sa = JSON.parse(env('FCM_SERVICE_ACCOUNT'))
    const access = await googleToken(sa)
    const done = await Promise.all(
      tokens.map(async (token) => {
        const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: { fid: token, data: { type: 'sync' }, android: { collapse_key: 'sync', ttl: '3600s' } },
          }),
        })
        if (r.ok) return true
        const text = await r.text()
        // 앱을 지웠거나 만료된 기기
        if (text.includes('UNREGISTERED')) await rpc('forget_push', { p_token: token })
        else console.error('fcm', r.status, text)
        return false
      }),
    )
    return Response.json({ sent: done.filter(Boolean).length })
  } catch (e) {
    console.error(e)
    return new Response('error', { status: 500 })
  }
})
