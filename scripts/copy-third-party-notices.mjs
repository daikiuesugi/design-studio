import {
  mkdir,
  readFile,
  writeFile,
} from 'node:fs/promises'

import { createHash } from 'node:crypto'
import { join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(
  new URL('../', import.meta.url),
)

const output = join(root, 'dist', 'third-party')

const inventory = JSON.parse(
  await readFile(
    join(
      root,
      'docs/third-party/phase-00.10-npm-license-inventory.json',
    ),
    'utf8',
  ),
)

function sha256(bytes) {
  return createHash('sha256')
    .update(bytes)
    .digest('hex')
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

await mkdir(output, { recursive: true })

const rows = []
const distributedInventory = []

let copiedFiles = 0

for (const item of inventory) {
  const installedDirectory = join(
    root,
    'node_modules',
    item.name,
  )

  const installedPackage = JSON.parse(
    await readFile(
      join(installedDirectory, 'package.json'),
      'utf8',
    ),
  )

  if (
    installedPackage.version !== item.version ||
    installedPackage.license !== item.declaredLicense
  ) {
    throw new Error(
      `ライセンス情報の再確認が必要です: ${item.name}`,
    )
  }

  const safeName = item.name
    .replaceAll('@', '')
    .replaceAll('/', '__')

  const directory =
    `${safeName}-${item.version}`

  const files = []

  for (const file of item.licenseFiles) {
    const filename = basename(file.path)

    const bytes = await readFile(
      join(root, file.path),
    )

    const installedBytes = await readFile(
      join(installedDirectory, filename),
    )

    if (
      sha256(bytes) !== file.sha256 ||
      sha256(installedBytes) !== file.sha256
    ) {
      throw new Error(
        `ライセンス原文の不一致: ${file.path}`,
      )
    }

    const relativePath =
      `licenses/${directory}/${filename}`

    if (
      !/^[A-Za-z0-9_./-]+$/.test(relativePath) ||
      relativePath.split('/').includes('..')
    ) {
      throw new Error(
        `未対応のライセンスパス: ${relativePath}`,
      )
    }

    await mkdir(
      join(output, 'licenses', directory),
      { recursive: true },
    )

    await writeFile(
      join(output, relativePath),
      bytes,
    )

    files.push({
      path: relativePath,
      sha256: file.sha256,
      bytes: bytes.length,
    })

    copiedFiles += 1
  }

  distributedInventory.push({
    name: item.name,
    version: item.version,
    declaredLicense: item.declaredLicense,
    repository: item.repository,
    licenseFiles: files,
  })

  const links = files.map(
    file =>
      `<a href="${escapeHtml(file.path)}">` +
      `${escapeHtml(basename(file.path))}</a>`,
  ).join(' / ')

  rows.push(`
    <tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.version)}</td>
      <td>${escapeHtml(item.declaredLicense)}</td>
      <td>${links}</td>
    </tr>
  `)
}

const notice = await readFile(
  join(root, 'THIRD_PARTY_NOTICES.md'),
  'utf8',
)

await writeFile(
  join(output, 'THIRD_PARTY_NOTICES.md'),
  notice,
)

await writeFile(
  join(output, 'inventory.json'),
  JSON.stringify(distributedInventory, null, 2) + '\n',
)

await writeFile(
  join(output, 'index.html'),
  `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>DESIGN STUDIO - 第三者ライセンス</title>
  <style>
    body {
      background: #111827;
      color: #f1f5f9;
      font-family: sans-serif;
      max-width: 1100px;
      padding: 24px;
      margin: auto;
      line-height: 1.7;
    }
    a { color: #7dd3fc; }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      border: 1px solid #475569;
      padding: 10px;
      text-align: left;
      overflow-wrap: anywhere;
    }
    th { background: #1e293b; }
    pre {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  </style>
</head>
<body>
  <a href="../">DESIGN STUDIOに戻る</a>
  <h1>第三者ライセンス情報</h1>
  <p>技術検証用の暫定通知です。一般公開条件の適合確認は継続中です。</p>
  <table>
    <thead>
      <tr>
        <th>ライブラリ</th>
        <th>バージョン</th>
        <th>ライセンス表記</th>
        <th>原文</th>
      </tr>
    </thead>
    <tbody>${rows.join('')}</tbody>
  </table>
  <p><a href="inventory.json">ライセンス一覧・SHA-256</a></p>
  <h2>第三者ライセンス通知</h2>
  <p><a href="THIRD_PARTY_NOTICES.md">通知文書の原文</a></p>
  <pre>${escapeHtml(notice)}</pre>
</body>
</html>`,
)

console.log('\nThird-party notices generated')
console.log('Packages:', inventory.length)
console.log('License files:', copiedFiles)
console.log('Output: dist/third-party/')
