# U06 · `getDeliveryMethod` (:32) và `getDeliveryMethods` (:11) · `routes/delivery.ts`

Test: [`../delivery.unit.test.ts`](../delivery.unit.test.ts) · Stub: `DeliveryModel.findOne`, `DeliveryModel.findAll`
`security.isDeluxe(req)` **không stub**: truyền JWT thật (customer / deluxe / deluxe giả mạo).

## Hộp trắng: CFG

```mermaid
flowchart TD
  subgraph getDeliveryMethod
    A1(["start"]) --> F1["method = findOne(id)"]
    F1 --> D1{"method != null?"}
    D1 -- T --> P1{"isDeluxe(req)?"}
    P1 -- T --> DP["price = deluxePrice"]
    P1 -- F --> NP["price = price"]
    DP --> OK1["200"]
    NP --> OK1
    D1 -- F --> E1["400"]
  end
  subgraph getDeliveryMethods
    A2(["start"]) --> F2["methods = findAll()"]
    F2 --> D2{"methods?"}
    D2 -- T --> L{"for each method"}
    L -- next --> P2{"isDeluxe(req)?"}
    P2 --> L
    L -- done --> OK2["200"]
    D2 -- F --> E2["400"]
  end
```

- `getDeliveryMethod`: V(G) = 2 + 1 = **3**.
- `getDeliveryMethods`: V(G) = 3 (if, for, ternary) + 1 = **4**.

| Nhánh | Test |
|---|---|
| D1=T/F | U06-DT-R1 / U06-DT-R3 |
| P1=T/F | U06-DT-R2 / U06-DT-R1 |
| D2=T, vòng lặp 0 lần | U06-BVA-N0 |
| vòng lặp 1 lần / nhiều lần | U06-BVA-N1 / N3 |
| P2=T/F | U06-BVA-N3 / N3b |
| D2=F | U06-WB-B1 (stub `null`; DB thật luôn trả mảng → gần như code chết) |

## Hộp đen: Decision Table (`getDeliveryMethod`)

| Rule | R1 | R2 | R3 | R4 |
|---|---|---|---|---|
| C1 phương thức tồn tại | Y | Y | N | N |
| C2 user deluxe | N | Y | N | Y |
| **Kết quả** | 200 giá thường | 200 giá deluxe | 400 | 400 |

## Hộp đen: BVA

| Biến | Giá trị | Expected |
|---|---|---|
| "Mức deluxe" của user | không token → customer → role deluxe nhưng token HMAC sai → deluxe thật | thường, thường, **thường**, deluxe |
| Số phương thức (`getDeliveryMethods`) | 0, 1, 3 | `[]`, 1 phần tử, 3 phần tử |

Ca "deluxe giả mạo" là ca sát biên quan trọng: chỉ đổi `role` trong token mà không có `deluxeToken` đúng thì **không** được giá deluxe.
