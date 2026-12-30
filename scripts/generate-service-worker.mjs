import {
  readdir,
  readFile,
  writeFile,
} from 'node:fs/promises'

import { createHash } from 'node:crypto'

import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(
  new URL('../', import.meta.url),
)

const dist = join(root, 'dist')

async function collect(directory, prefix = '') {
  const results = []

  const entries = await readdir(directory, {
    withFileTypes: true,
  })

  for (const entry of entries) {
    const path = prefix + entry.name

    if (entry.isDirectory()) {
      results.push(
        ...await collect(
          join(directory, entry.name),
          `${path}/`,
        ),
      )
    } else if (
      entry.isFile() &&
      path !== 'service-worker.js'
    ) {
      results.push(path)
    }
  }

  return results
}

function sha256(bytes) {
  return createHash('sha256')
    .update(bytes)
    .digest('hex')
}

const paths = (await collect(dist)).sort()

if (
  !paths.includes('index.html') ||
  paths.filter((path) => path.endsWith('.wasm')).length < 2 ||
  !paths.some((path) => /cadKernel\.worker.*\.js$/.test(path)) ||
  !paths.some((path) => /sketchConstraint\.worker.*\.js$/.test(path))
) {
  throw new Error(
    'オフライン対応に必要なビルド資源が不足しています。',
  )
}

const assets = []

for (const path of paths) {
  if (
    !/^[A-Za-z0-9_./-]+$/.test(path) ||
    path.split('/').includes('..')
  ) {
    throw new Error(`未対応の資源名: ${path}`)
  }

  const bytes = await readFile(join(dist, path))

  assets.push({
    path,
    size: bytes.length,
    sha256: sha256(bytes),
  })
}

const template = await readFile(
  join(root, 'scripts/service-worker.template.js'),
  'utf8',
)

const version = sha256(
  template + JSON.stringify(assets),
).slice(0, 20)

const totalBytes = assets.reduce(
  (total, asset) => total + asset.size,
  0,
)

const marker = '/*__OFFLINE_BUILD__*/ null'

if (!template.includes(marker)) {
  throw new Error('ビルド情報の埋め込み位置がありません。')
}

const serviceWorker = template.replace(
  marker,
  JSON.stringify({
    version,
    assets,
    totalBytes,
  }),
)

await writeFile(
  join(dist, 'service-worker.js'),
  serviceWorker,
)

console.log('\nOffline build generated')
console.log(`Version: ${version}`)
console.log(`Assets: ${assets.length}`)
console.log(`Capacity: ${(totalBytes / 1024 / 1024).toFixed(2)} MiB`)

for (const asset of assets) {
  console.log(`- ${asset.path}`)
}
