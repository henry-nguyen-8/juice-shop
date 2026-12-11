# U03 · `addWalletBalance` · `routes/wallet.ts:21`

Test: [`../wallet.unit.test.ts`](../wallet.unit.test.ts) · Stub: `CardModel.findOne`, `WalletModel.increment`

Chức năng: nạp `balance` vào ví của `UserId`, thanh toán bằng thẻ `paymentId` (thẻ phải thuộc chính user).

## Hộp trắng: CFG

```mermaid
flowchart TD
  A(["start"]) --> D1{"cardId truthy?"}
  D1 -- T --> F["card = CardModel.findOne(id, UserId)"]
  D1 -- F --> NUL["card = null"]
  F --> D2{"card != null?"}
  NUL --> D2
  D2 -- F --> R402["402 Payment not accepted."]
  D2 -- T --> TRY["WalletModel.increment"]
  TRY -- ok --> R200["200 {data: balance}"]
  TRY -- throw --> R404["404 error"]
```

V(G) = 3 quyết định (`cardId ?`, `card != null`, `try/catch`) + 1 = **4**.

| Đường | Test |
|---|---|
| D1=F → 402 | U03-EP-02, U03-BVA-P0 |
| D1=T, D2=F → 402 | U03-EP-03 |
| D1=T, D2=T, increment ok → 200 | U03-EP-01 |
| D1=T, D2=T, increment throw → 404 | U03-WB-B1 |

## Hộp đen: Equivalence Partitioning

| Biến | Lớp hợp lệ | Lớp không hợp lệ |
|---|---|---|
| `paymentId` | P2: thẻ của chính user | P1: thiếu / falsy · P3: thẻ không tồn tại hoặc của người khác |
| `balance` | B1: > 0 | B2: = 0 · B3: < 0 |

| TC | Lớp | Expected | Thực tế |
|---|---|---|---|
| U03-EP-01 | P2, B1 | 200, cộng tiền | ✅ |
| U03-EP-02 | P1 | 402 | ✅ |
| U03-EP-03 | P3 | 402 | ✅ |
| U03-EP-04 | P2, B3 | từ chối | ❌ **DEF-09** (vẫn 200) |

## Hộp đen: BVA

| Biến | Giá trị | Expected | Thực tế |
|---|---|---|---|
| `paymentId` | 0 / 1 | 402 / 200 | ✅ |
| `balance` | -1 / 0 / 1 | từ chối / từ chối / 200 | ❌ / ❌ / ✅ → **DEF-09** |

> **DEF-09**: `addWalletBalance` không kiểm tra `balance > 0`. Gửi số âm sẽ *trừ* tiền ví (increment âm) mà vẫn báo thành công.
