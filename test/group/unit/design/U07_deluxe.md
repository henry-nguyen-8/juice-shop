# U07 · `upgradeToDeluxe` · `routes/deluxe.ts:16`

Test: [`../deluxe.unit.test.ts`](../deluxe.unit.test.ts)
Stub: `UserModel.findOne`, `WalletModel.findOne` / `decrement`, `CardModel.findOne` · Đồng hồ: cố định **15/12/2026**

Chức năng: nâng customer lên Deluxe, phí **49**, trả bằng ví (`wallet`) hoặc thẻ còn hạn (`card`).

## Hộp trắng: CFG

```mermaid
flowchart TD
  A(["start"]) --> U["user = findOne(id, role=customer)"]
  U --> D1{"user == null?"}
  D1 -- T --> E1["400 Something went wrong. Please try again!"]
  D1 -- F --> D2{"paymentMode === 'wallet'?"}
  D2 -- T --> W["wallet = findOne"]
  W --> D3{"wallet != null && balance < 49"}
  D3 -- T --> E2["400 Insuffienct funds"]
  D3 -- F --> DEC["decrement 49"]
  DEC --> D4
  D2 -- F --> D4{"paymentMode === 'card'?"}
  D4 -- T --> C["card = findOne"]
  C --> D5{"card == null || expYear < now.Y || (expYear == now.Y && expMonth-1 < now.M)"}
  D5 -- T --> E3["400 Invalid Card"]
  D5 -- F --> UPD
  D4 -- F --> UPD["user.update(role=deluxe)"]
  UPD -- ok --> OK["200 + token mới"]
  UPD -- throw --> E4["400 Something went wrong. Please try again!"]
  U -. throw .-> E5["400 Something went wrong: msg"]
```

V(G) = 5 quyết định + 2 try/catch + 1 = **8**.

### C3: điều kiện ghép

**D3** `wallet != null && balance < 49`

| wallet != null | balance < 49 | D3 | Test |
|---|---|---|---|
| T | T | T | U07-DT-R3, BVA-W48 |
| T | F | F | U07-DT-R2, BVA-W49, W50 |
| F | – | F | U07-DT-R8 (→ **DEF-11**) |

**D5** `A || B || (C && D)` với A=`card==null`, B=`expYear<Y`, C=`expYear==Y`, D=`expMonth-1<M`

| A | B | C | D | D5 | Test |
|---|---|---|---|---|---|
| T | – | – | – | T | U07-DT-R5 |
| F | T | – | – | T | U07-DT-R6, BVA-C 12/2025 |
| F | F | T | T | T | BVA-C 11/2026 |
| F | F | T | F | F | BVA-C 12/2026 |
| F | F | F | – | F | U07-DT-R4, BVA-C 1/2027 |

**Lambda freeDeluxe** `verify(jwt) && mode !== 'wallet' && mode !== 'card'`: WB-C1 (TTT), WB-C2 (TF), WB-C3 (TTF), WB-C4 (F).

Các nhánh catch: WB-B1 (catch ngoài), WB-B2 (catch trong).

## Hộp đen: Decision Table

| Rule | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 |
|---|---|---|---|---|---|---|---|---|
| C1 là customer | N | Y | Y | Y | Y | Y | Y | Y |
| C2 paymentMode | – | wallet | wallet | card | card | card | khác | wallet |
| C3 ví ≥ 49 | – | Y | N | – | – | – | – | *không có ví* |
| C4 thẻ tồn tại & còn hạn | – | – | – | Y | N (null) | N (hết hạn) | – | – |
| **Expected** | 400 | 200 | 400 funds | 200 | 400 card | 400 card | **400** | **400** |
| **Thực tế** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ 200 · DEF-10 | ❌ 200 · DEF-11 |

## Hộp đen: BVA

| Biến | Giá trị | Expected |
|---|---|---|
| Số dư ví (phí 49) | 48 / 49 / 50 | 400 / 200 / 200 |
| Hạn thẻ (hôm nay 12/2026) | 12/2025, 11/2026, **12/2026**, 1/2027 | 400, 400, 200, 200 |

> **DEF-10**: `paymentMode` khác `wallet`/`card` được Deluxe miễn phí (lỗ hổng cố ý của Juice Shop, challenge *freeDeluxe*).
> **DEF-11**: user không có ví (`wallet == null`) vẫn đi vào `decrement` và được nâng cấp.
