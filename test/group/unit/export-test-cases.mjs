/*
 * Xuất danh sách test case (kèm kết quả chạy thật) ra CSV để dán vào Google Sheet "Test Cases".
 *
 * Quy ước tên test:  "<ID>: <mô tả input> -> <expected>"   (vd "U07-BVA-W49: balance=49 -> 200")
 * Test có option { todo: 'DEF-xx: ...' } là test ghi nhận defect: expected là hành vi ĐÚNG mong muốn,
 * hiện tại FAIL -> cột "Kết quả" = DEFECT.
 *
 * Chạy: npm run test:group:unit:cases   -> ghi ra test/group/unit/design/test-cases.csv
 */

import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// Gọi thẳng node (không qua npm/shell) với cùng tham số như script "test:group:unit", reporter TAP
const run = spawnSync(process.execPath, [
  '--import', './test/server/helpers/test-env.mjs', '--import', 'tsx',
  '--test', '--test-force-exit', '--test-reporter=tap', 'test/group/unit/**/*.unit.test.ts'
], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
const lines = run.stdout.split(/\r?\n/)

const TECH = { DT: 'Decision Table', EP: 'Equivalence Partitioning', BVA: 'Boundary Value Analysis', WB: 'Hộp trắng (Branch/Condition)' }
const csv = (s) => `"${String(s).replace(/"/g, '""')}"`
const rows = [['ID', 'Unit', 'Loại', 'Kỹ thuật', 'Mô tả / Input', 'Expected', 'Kết quả', 'Defect'].map(csv).join(',')]

for (const line of lines) {
  // TAP: "    ok 3 - U01-DT-R2: ... # TODO DEF-09..." | "not ok 5 - ..."
  const m = line.match(/^\s*(not ok|ok) \d+ - (U\d{2}-[A-Za-z0-9-]+): (.*?)(?: # TODO (.*))?$/)
  if (!m) continue
  const [, status, id, rest, todo] = m
  const unit = id.slice(0, 3)
  const techKey = id.split('-')[1]
  // expected là phần sau dấu " -> " CUỐI CÙNG (mô tả input có thể chứa "->")
  const cut = rest.lastIndexOf(' -> ')
  const input = cut >= 0 ? rest.slice(0, cut) : rest
  const expected = cut >= 0 ? rest.slice(cut + 4) : ''
  const result = todo ? 'DEFECT' : status === 'ok' ? 'PASS' : 'FAIL'
  const defect = todo ? todo.split(':')[0] : ''
  rows.push([id, unit, techKey === 'WB' ? 'Hộp trắng' : 'Hộp đen', TECH[techKey] ?? techKey, input, expected, result, defect].map(csv).join(','))
}

const out = 'test/group/unit/design/test-cases.csv'
writeFileSync(out, '﻿' + rows.join('\n') + '\n') // BOM để Excel/Sheets đọc đúng tiếng Việt
console.log(`Đã ghi ${rows.length - 1} test case vào ${out}`)
