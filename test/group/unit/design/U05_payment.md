# U05 · `getPaymentMethodById` · `routes/payment.ts:39`

Test: [`../payment.unit.test.ts`](../payment.unit.test.ts) · Stub: `CardModel.findOne`

Chức năng: trả về 1 thẻ đã lưu của user, **che** số thẻ thành `************` + 4 số cuối.

## Hộp trắng: CFG

```mermaid
flowchart TD
  A(["start"]) --> F["card = findOne(id, UserId)"]
  F --> D1{"card != null?"}
  D1 -- T --> M["copy fields + mask cardNum"]
  D1 -- F --> D2
  M --> D2{"card != null && displayableCard"}
  D2 -- T --> OK["200 success"]
  D2 -- F --> ERR["400 Malicious activity detected"]
```

V(G) = 2 + 1 = **3**.

| Điều kiện | Test |
|---|---|
| D1=T, D2=T | U05-EP-01 |
| D1=F, D2=F (vế trái F) | U05-EP-02 |
| vế phải `displayableCard` = F | **Infeasible**: `displayableCard` là object literal, luôn truthy |

> **nyc báo 100% branch nhưng C3 thật chỉ đạt 3/4.** Istanbul (lõi của nyc) đếm một vế của `&&` là "đã phủ" khi vế đó **được tính**, chứ không yêu cầu nó nhận cả `true` lẫn `false`. Vế `displayableCard` được tính mỗi khi `card != null`, nhưng luôn cho `true`, nên tổ hợp (`card != null` = T, `displayableCard` = F) là infeasible. Đây là **code thừa** (điều kiện dư), ghi nhận như một quan sát chất lượng code. Kết luận rút ra là: công cụ đo được C2, còn C3 cần phân tích bằng tay như bảng trên.

## Hộp đen: Equivalence Partitioning

| Lớp | TC | Expected |
|---|---|---|
| E1 thẻ tồn tại & thuộc user | U05-EP-01 | 200, số thẻ bị che, query ràng buộc cả `id` và `UserId` |
| E2 không tồn tại / của người khác | U05-EP-02 | 400 |

## Hộp đen: BVA (độ dài số thẻ, biên = 4 số cuối)

| Độ dài | Input | Expected |
|---|---|---|
| 16 (chuẩn) | `1234567890123456` | `************3456` |
| 5 | `12345` | `************2345` |
| 4 | `1234` | `************1234` |
| 3 | `123` | `************123` (`substring(-1)` = cả chuỗi) |
| kiểu number | `1000000000000001` | `************0001` |
