// PlanIT by Harsh Khatri (@Harsh02709)
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

const assets = readdirSync('dist/assets')
  .filter((file) => !/^(live|firebase|firestore|auth|Dashboard)-/.test(file))
  .filter((file) => /\.(js|css|woff2)$/.test(file))
  .map((file) => 'assets/' + file)
const shell = [
  'index.html',
  'app.webmanifest',
  'app-192.png',
  'app-512.png',
  'mark.svg',
  'ridges.webp',
  'ridges-night.webp',
  'Plan-IT-Blank.csv',
  'Plan-IT-Sample.csv',
  ...assets,
]
const version = createHash('sha256')
for (const file of shell) version.update(file).update(readFileSync('dist/' + file))
const worker = readFileSync('scripts/offline-worker.js', 'utf8')
writeFileSync(
  'dist/sw.js',
  'const shell = ' +
    JSON.stringify(shell) +
    '\nconst version = "' +
    version.digest('hex').slice(0, 16) +
    '"\n' +
    worker,
)
