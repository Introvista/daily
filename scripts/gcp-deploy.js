const fs = require('fs')
const { spawnSync } = require('child_process')

const env = {}
for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (!m) continue
  env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '')
}

const siteUrl = env.NEXT_PUBLIC_SITE_URL || 'https://daily.introvista.ai'
const liffId = env.NEXT_PUBLIC_LIFF_ID || ''
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ''
const adsenseClient = env.NEXT_PUBLIC_ADSENSE_CLIENT || ''
const adsenseSlot = env.NEXT_PUBLIC_ADSENSE_SLOT || ''

const subs = `_SITE_URL=${siteUrl},_LIFF_ID=${liffId},_SUPABASE_URL=${supabaseUrl},_SUPABASE_PUBLISHABLE_KEY=${supabaseKey},_ADSENSE_CLIENT=${adsenseClient},_ADSENSE_SLOT=${adsenseSlot}`
const r = spawnSync(
  'gcloud',
  [
    'builds',
    'submit',
    '--project',
    'daily-506100',
    '--config',
    'cloudbuild.yaml',
    `--substitutions=${subs}`,
    '.',
  ],
  { stdio: 'inherit', shell: true },
)

if (r.status !== 0) {
  process.exit(r.status ?? 1)
}

const r2 = spawnSync(
  'gcloud',
  [
    'run',
    'deploy',
    'daily',
    '--project',
    'daily-506100',
    '--image',
    'asia-east1-docker.pkg.dev/daily-506100/daily/web:latest',
    '--region',
    'asia-east1',
    '--platform',
    'managed',
    '--allow-unauthenticated'
  ],
  { stdio: 'inherit', shell: true },
)

process.exit(r2.status ?? 1)