# U01 – U02 · `routes/basketItems.ts`

Test: [`../basketItems.unit.test.ts`](../basketItems.unit.test.ts)

| Unit | Hàm | Dòng | Vai trò |
|---|---|---|---|
| U01 | `quantityCheckBeforeBasketItemAddition` + `quantityCheck` | 58, 87 | Middleware trước khi **thêm** sản phẩm vào giỏ |
| U02 | `quantityCheckBeforeBasketItemUpdate` | 65 | Middleware trước khi **sửa** số lượng trong giỏ |

`quantityCheck` không được export, nên nó được test **qua** U01 (U01 chỉ chuyển `ProductId`, `quantity` từ body vào `quantityCheck`).

**Stub:** `QuantityModel.findOne` (tồn kho + giới hạn), `BasketItemModel.findOne` (item trong giỏ).
**Không stub:** `security.isDeluxe` — đưa JWT thật vào header (`helpers.deluxeToken()` / `customerToken()`).

---

## U01 – quantityCheck

### Hộp trắng: CFG

```mermaid
flowchart TD
  A([start]) --> B["product = QuantityModel.findOne"]
  B --> D1{"product == null?"}
  D1 -- T --> E1["throw 'No such product found!' → next(error)"]
  D1 -- F --> D2{"!limit  ||  limit && limit >= qty  ||  isDeluxe(req)"}
  D2 -- T --> D3{"product.quantity >= qty?"}
  D3 -- T --> N["next()"]
  D3 -- F --> S["400 out of stock"]
  D2 -- F --> L["400 limit"]
```

- Số quyết định (decision) = 3 → **V(G) = 3 + 1 = 4** đường độc lập.
- Nếu tách điều kiện ghép thành các điều kiện đơn: `product==null`, `!limit`, `limit`, `limit>=qty`, `isDeluxe`, `quantity>=qty` → 6 điều kiện → V(G) mở rộng = 7.

| Đường | Mô tả | Test |
|---|---|---|
| P1 | D1=T | U01-DT-R1 |
| P2 | D1=F, D2=T, D3=T | U01-DT-R2 |
| P3 | D1=F, D2=T, D3=F | U01-DT-R3 |
| P4 | D1=F, D2=F | U01-DT-R6 |

**C3 – điều kiện ghép D2** (A=`!limit`, B=`limit && limit>=qty`, D=`isDeluxe`):

| A | B | D | D2 | Test |
|---|---|---|---|---|
| T | – | – | T | U01-DT-R2 (`null`), U01-WB-C1 (`0`) |
| F | T | – | T | U01-DT-R4 |
| F | F | T | T | U01-DT-R7 |
| F | F | F | F | U01-DT-R6 (customer), U01-WB-C2 (không token) |

Thêm: U01-WB-C3 phủ nhánh `.catch()` của wrapper (DB lỗi), U01-WB-C4 kiểm tra tham số truy vấn.

### Hộp đen: Decision Table

| Điều kiện / Rule | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 |
|---|---|---|---|---|---|---|---|---|
| C1 Sản phẩm tồn tại | N | Y | Y | Y | Y | Y | Y | Y |
| C2 Có `limitPerUser` | – | N | N | Y | Y | Y | Y | Y |
| C3 qty ≤ limit | – | – | – | Y | Y | N | N | N |
| C4 User deluxe | – | – | – | – | – | N | Y | Y |
| C5 qty ≤ tồn kho | – | Y | N | Y | N | – | Y | N |
| **Kết quả** | next(Error) | next() | 400 stock | next() | 400 stock | 400 limit | next() | 400 stock |

### Hộp đen: BVA

| Biến | Biên | Giá trị test | Expected |
|---|---|---|---|
| quantity vs `limitPerUser = 5` | 5 | 4, 5, 6 | next, next, 400 limit |
| quantity vs tồn kho = 10 | 10 | 9, 10, 11 | next, next, 400 stock |
| quantity (biên dưới) | 1 | 1, 0, -1 | next (unit **không** chặn ≤0, xem ghi chú) |
| tồn kho | 0 | stock=0, qty=1 | 400 stock |

> Ghi chú: quantity ≤ 0 không bị unit này chặn. Đây là quan sát, không ghi defect vì việc kiểm tra kiểu/khoảng của quantity thuộc model `BasketItem`.

---

## U02 – quantityCheckBeforeBasketItemUpdate

### Hộp trắng: CFG

```mermaid
flowchart TD
  A([start]) --> B["item = BasketItemModel.findOne"]
  B --> C["solveIf basketManipulate: user && BasketId && user.bid != BasketId"]
  C --> D1{"req.body.quantity?"}
  D1 -- F --> N["next()"]
  D1 -- T --> D2{"item == null?"}
  D2 -- T --> E["throw → catch → next(error)"]
  D2 -- F --> Q["quantityCheck(item.ProductId, quantity)"]
  B -. reject .-> X["catch → next(error)"]
```

V(G) = 2 quyết định + 1 = **3** (chưa kể `try/catch` và lambda challenge).

| Đường / điều kiện | Test |
|---|---|
| D1=F | U02-DT-R1, U02-BVA-Q0 |
| D1=T, D2=T | U02-DT-R2 |
| D1=T, D2=F (→ quantityCheck) | U02-DT-R3..R5 |
| catch (findOne reject) | U02-WB-B1 |
| `.catch` của quantityCheck | U02-WB-B2 |
| Lambda challenge: user=T, BasketId=T, bid≠BasketId=T | U02-WB-C1 |
| … bid≠BasketId=F | U02-WB-C2 |
| … BasketId=F | U02-WB-C3 |
| … user=F | U02-WB-C4 |

### Hộp đen: Decision Table

| Điều kiện / Rule | R1 | R2 | R3 | R4 | R5 |
|---|---|---|---|---|---|
| C1 Có `quantity` | N | Y | Y | Y | Y |
| C2 Item tồn tại | – | N | Y | Y | Y |
| C3 Kết quả quantityCheck | – | – | hợp lệ | vượt limit | hết hàng |
| **Kết quả** | next() | next(Error) | next() | 400 limit | 400 stock |

### Hộp đen: BVA

| Biến | Giá trị | Expected |
|---|---|---|
| quantity vs limit 5 | 4, 5, 6 | next, next, 400 |
| quantity biên dưới | 0, 1 | 0 → **bỏ qua kiểm tra** (falsy) · 1 → có kiểm tra |
