/*
 * Tính coverage cho TỪNG UNIT (U01..U12) từ coverage/group-unit/coverage-final.json do nyc sinh ra.
 *
 * Vì sao cần: nyc báo số liệu theo FILE, nhưng một file route có nhiều hàm mà nhóm không test
 * (vd basketItems.ts còn có addBasketItem). Script này chỉ đếm statement / branch / function
 * nằm trong phạm vi dòng của hàm được chọn làm unit.
 *
 * Phân loại nhánh chưa phủ:
 *  - ARTIFACT : nhánh giả do tsx/esbuild chèn helper vào code đã biên dịch rồi source-map gán nhầm
 *               về dòng khai báo hàm. Nhận diện: mọi "vế" của nhánh có cùng vị trí (code thật
 *               không bao giờ như vậy). Bị loại khỏi mẫu số ở cột "Branch (thực)".
 *  - INFEASIBLE: nhánh có thật trong source nhưng không thể chạy tới (đã phân tích trong design/).
 *
 * Chạy: npm run test:group:unit:coverage   (script này tự chạy ở cuối)
 */

import { readFileSync, writeFileSync } from 'node:fs'

const UNITS = [
  { id: 'U01', name: 'quantityCheckBeforeBasketItemAddition + quantityCheck', file: 'basketItems.ts', ranges: [[58, 63], [87, 103]] },
  { id: 'U02', name: 'quantityCheckBeforeBasketItemUpdate', file: 'basketItems.ts', ranges: [[65, 85]] },
  { id: 'U03', name: 'addWalletBalance', file: 'wallet.ts', ranges: [[21, 36]] },
  { id: 'U04', name: 'applyCoupon', file: 'coupon.ts', ranges: [[10, 34]] },
  { id: 'U05', name: 'getPaymentMethodById', file: 'payment.ts', ranges: [[39, 66]] },
  { id: 'U06', name: 'getDeliveryMethod(s)', file: 'delivery.ts', ranges: [[11, 48]] },
  { id: 'U07', name: 'upgradeToDeluxe', file: 'deluxe.ts', ranges: [[16, 58]] },
  { id: 'U08', name: 'changePassword', file: 'changePassword.ts', ranges: [[12, 61]] },
  { id: 'U09', name: 'resetPassword (+ verifySecurityAnswerChallenges)', file: 'resetPassword.ts', ranges: [[16, 86]] },
  { id: 'U10', name: 'setup (2FA)', file: '2fa.ts', ranges: [[97, 137]] },
  { id: 'U11', name: 'verifyCaptcha', file: 'captcha.ts', ranges: [[35, 46]] },
  { id: 'U12', name: 'profileImageFileUpload', file: 'profileImageFileUpload.ts', ranges: [[14, 58]] }
]

// Nhánh không thể chạy tới, đã giải thích trong test/group/unit/design/*.md
const INFEASIBLE = [
  { file: 'payment.ts', line: 60, why: '`&& displayableCard`: object literal luôn truthy' },
  { file: 'profileImageFileUpload.ts', line: 29, why: '`uploadedFileType === null`: fromBuffer không bao giờ trả null' },
  { file: 'profileImageFileUpload.ts', line: 31, why: 'ternary `: \'.\'`: uploadedFileType luôn truthy ở đây' }
]

const data = JSON.parse(readFileSync('coverage/group-unit/coverage-final.json', 'utf8'))
const inRanges = (line, ranges) => ranges.some(([a, b]) => line >= a && line <= b)
const sameLoc = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const pct = (hit, total) => total === 0 ? '100.00' : (100 * hit / total).toFixed(2)

const rows = []
const notes = []
for (const unit of UNITS) {
  const key = Object.keys(data).find(p => p.replace(/\\/g, '/').endsWith('routes/' + unit.file))
  const cov = data[key]

  const stmts = Object.entries(cov.statementMap).filter(([, s]) => inRanges(s.start.line, unit.ranges))
  const stmtHit = stmts.filter(([id]) => cov.s[id] > 0).length

  const fns = Object.entries(cov.fnMap).filter(([, f]) => inRanges(f.decl.start.line, unit.ranges))
  const fnHit = fns.filter(([id]) => cov.f[id] > 0).length

  let brTotal = 0; let brHit = 0; let realTotal = 0; let realHit = 0; let artifacts = 0
  for (const [id, br] of Object.entries(cov.branchMap)) {
    if (!inRanges(br.loc.start.line, unit.ranges)) continue
    const counts = cov.b[id]
    const isArtifact = br.locations.length > 1 && br.locations.every(l => sameLoc(l, br.locations[0])) && br.type === 'binary-expr'
    brTotal += counts.length
    brHit += counts.filter(c => c > 0).length
    if (isArtifact) { artifacts += counts.filter(c => c === 0).length; realTotal += counts.filter(c => c > 0).length; realHit += counts.filter(c => c > 0).length; continue }
    realTotal += counts.length
    realHit += counts.filter(c => c > 0).length
    counts.forEach((c, i) => {
      if (c > 0) return
      const line = br.locations[i]?.start.line ?? br.loc.start.line
      const inf = INFEASIBLE.find(x => x.file === unit.file && x.line === line)
      notes.push(`| ${unit.id} | ${unit.file}:${line} | ${br.type} vế ${i + 1} | ${inf ? 'INFEASIBLE: ' + inf.why : '**CHƯA PHỦ**'} |`)
    })
  }
  rows.push(`| ${unit.id} | ${unit.name} | ${pct(stmtHit, stmts.length)}% (${stmtHit}/${stmts.length}) | ${pct(brHit, brTotal)}% (${brHit}/${brTotal}) | ${pct(realHit, realTotal)}% (${realHit}/${realTotal}) | ${artifacts} | ${pct(fnHit, fns.length)}% (${fnHit}/${fns.length}) |`)
}

const md = [
  '# Coverage theo unit (nhóm)',
  '',
  `Sinh tự động bởi \`test/group/unit/coverage-by-unit.mjs\` lúc ${new Date().toISOString()}`,
  '',
  '| Unit | Hàm | Statement (C1) | Branch nyc thô | Branch thực (C2, bỏ artifact) | Artifact | Function |',
  '|---|---|---|---|---|---|---|',
  ...rows,
  '',
  '## Nhánh thật còn chưa phủ',
  '',
  '| Unit | Vị trí | Nhánh | Lý do |',
  '|---|---|---|---|',
  ...(notes.length ? notes : ['| – | – | – | Không còn nhánh nào |']),
  ''
].join('\n')

writeFileSync('coverage/group-unit/by-unit.md', md)
console.log('\n' + md)
