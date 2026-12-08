# Shop Management – Backend

Two kinds of accounts, stored in separate MongoDB collections:

| Role     | Collection  | Fields                                   | How it is created                         |
|----------|-------------|------------------------------------------|-------------------------------------------|
| Admin    | `admins`    | username, password                       | Once, with the curl command below         |
| Employee | `employees` | username, password, email, phone number  | By the admin only (dashboard or API)      |

## Setup

`.env` needs:

```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/<db>
JWT_SECRET=<at least 32 characters>
ADMIN_SETUP_KEY=<at least 16 characters>
```

```
cp .env.example .env   # then fill in real values
npm install
npm run dev            # auto-restarts on file changes
# or: npm start        # production
```

Health check: `GET /api/health`.

## Create the admin (one time only)

```bash
curl -X POST http://localhost:5000/api/admin/setup \
  -H "Content-Type: application/json" \
  -H "X-Setup-Key: <ADMIN_SETUP_KEY from .env>" \
  -d '{"username":"admin","password":"choose-a-12+-char-password"}'
```

Only one admin can ever exist: a second call answers `409 ADMIN_EXISTS`.
A wrong or missing key answers `403`.

## Endpoints

Admin (`/api/admin`)

| Method | Path                | Auth        | Purpose                               |
|--------|---------------------|-------------|---------------------------------------|
| POST   | `/setup`            | setup key   | Create the single admin               |
| POST   | `/auth/login`       | –           | `{ username, password }`              |
| POST   | `/auth/refresh`     | cookie      | New access token                      |
| POST   | `/auth/logout`      | cookie      | Log out this device                   |
| POST   | `/auth/logout-all`  | admin token | Log out every device                  |
| GET    | `/auth/me`          | admin token | Current admin + welcome message       |
| POST   | `/employees`        | admin token | `{ username, password, email, phone }`|
| GET    | `/employees`        | admin token | List employees                        |
| PATCH  | `/employees/:id`    | admin token | Update any of `{ username, email, phone, password }` (new password logs the employee out everywhere) |
| PATCH  | `/employees/:id/access` | admin token | `{ active: false }` revokes access (logs out everywhere, login refused with `403 ACCESS_REVOKED`); `{ active: true }` restores it |
| DELETE | `/employees/:id`    | admin token | Delete the employee and end their sessions |

Catalogue (`/api/admin`, admin token). Three separate collections:

| Collection      | Fields                                                                 |
|-----------------|------------------------------------------------------------------------|
| `categories`    | name (unique, case-insensitive)                                        |
| `subcategories` | name, category (id) — name unique within its category                  |
| `products`      | name, category (id), subCategory (id), sku (optional unique code: barcode or typed, case-insensitive), price (selling price), discount (max discount %), costPrice ("actual price", admin only), stock; `finalPrice` = lowest allowed price (price − max discount) |

| Method | Path                    | Purpose |
|--------|-------------------------|---------|
| GET    | `/categories`           | All categories with nested sub-categories and product counts |
| POST / PATCH / DELETE | `/categories[/:id]` | `{ name }`. Delete removes its sub-categories; refused (`409 IN_USE`) while products use it |
| POST / PATCH / DELETE | `/subcategories[/:id]` | `{ name, category }`. Delete refused while products use it |
| GET    | `/products?q=&category=&subCategory=` | List / search (includes `costPrice`) |
| GET    | `/products/by-code/:code` | Product with this barcode / code, or 404 (scanner + duplicate check) |
| POST / PATCH / DELETE | `/products[/:id]` | Sub-category must belong to the chosen category. A code already in use → `409 DUPLICATE_CODE` |

Employees get a read-only `GET /api/employee/products` (same search params) and
`GET /api/employee/products/by-code/:code`, which never include `costPrice`: the field is `select: false` in the schema.

Customers & dues (bills on credit). Two collections:

| Collection  | Fields |
|-------------|--------|
| `customers` | name, phone (optional, unique: a returning customer is found by it) |
| `dues`      | customer (id), status `open` / `cleared`, total, paid, entries (bills: items copied at billing time, who billed), payments (amount, note, who), clearedAt |

A customer has at most **one open due** (unique index). A new credit bill is added to it,
or opens a new one. When payments reach the total it becomes `cleared` (history); the next
credit bill opens a new due. Prices come from the database and stock is reduced.
**Dues have no delete route.**

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| GET  | `/api/{admin,employee}/customers/by-phone/:phone` | both | Returning customer + what they owe now |
| POST | `/api/{admin,employee}/dues` | both | `{ customer: { name, phone? }, items: [{ product, qty }], note? }` |
| GET  | `/api/admin/dues?status=open\|cleared` | admin | List + total outstanding |
| GET  | `/api/admin/dues/:id` | admin | Full detail |
| POST | `/api/admin/dues/:id/payments` | admin | `{ amount, note? }`; never more than the balance |
| PATCH | `/api/admin/customers/:id` | admin | `{ name?, phone? }` |

Bills: every sale generates a numbered bill (#1, #2, …).
- `POST /api/{admin|employee}/bills` `{ items: [{product, qty, discount?}], customerName? }`: paid in full.
  Each item's discount (₹) can't exceed that product's max-discount % of the line. Stock is reduced.
  Or send `sellingPrice` (₹ per unit) instead: it replaces the price and discount, and must be
  between the lowest allowed price (price − max discount %) and the price. Dues take the same fields.
  A product can appear only once per bill.
  Custom items (general goods not in the product list, e.g. a ₹5 pen):
  `{ custom: true, name, price, qty, discount? }`. They are billed only: no product is created and
  no stock changes. Their discount can be up to the line total.
- `POST /api/{admin|employee}/dues` also generates a bill with `status: "due"` and the due id;
  when that due is fully paid its bills become `paid` and the due id is removed.
- Admin only: `GET /api/admin/bills?from=&to=&createdBy=&status=`, `GET /api/admin/bills/:id`,
  `PATCH /api/admin/bills/:id` `{ customerName?, items?: [{product, qty, discount?}] }` (quantity changes adjust
  stock; a bill on a pending due can only be renamed).

Restock (admin and employee): `GET /api/{role}/restock` gives products with stock at or below
`LOW_STOCK` (emptiest first) and the latest 30 restocks; `POST /api/{role}/products/:id/restock`
`{ qty, note? }` adds stock that arrived and records who added it. Stock only goes up here.

Vendors (admin only): `GET/POST /api/admin/vendors` (`{ name, phone?, due? }`; the list includes
`totalDue`), `GET/PATCH/DELETE /api/admin/vendors/:id` (PATCH changes name / phone only), and
`POST /api/admin/vendors/:id/transactions` `{ type: "payment" | "due", amount, note? }`. A payment
can't exceed the due; every change is kept in the vendor's history.

Orders (admin and employee): `GET /api/{role}/orders?status=pending|completed` (with counts),
`POST /api/{role}/orders` `{ details, customerName?, customerPhone? }`, `PATCH /api/{role}/orders/:id`
(any of those fields, or `status: "completed" | "pending"`), `DELETE /api/{role}/orders/:id`.

Employee catalogue: `GET /api/employee/categories`, `POST /api/employee/categories`,
`POST /api/employee/subcategories`, `POST /api/employee/products` (no actual price: it is ignored
and the admin fills it in later). Employees cannot edit or delete catalogue items.
Employee dues (same as admin): `GET /api/employee/dues`, `GET /api/employee/dues/:id`,
`POST /api/employee/dues/:id/payments`, `PATCH /api/employee/customers/:id`. No delete.
Employee bills: `GET /api/employee/bills` and `GET /api/employee/bills/:id` return only bills
that employee created; they cannot edit bills.

Dashboard (admin only): `GET /api/admin/dashboard?period=day|month|year&date=YYYY-MM-DD`
returns product / category counts, sales and dues for that period (measured on the shop's
clock, `SHOP_UTC_OFFSET_MINUTES`, default India +330), and products with stock at or below
`LOW_STOCK` (default 5).

Employee (`/api/employee`): `/auth/login`, `/auth/refresh`, `/auth/logout`,
`/auth/logout-all`, `/auth/me`, same shapes as above. There is no sign-up route.
`PATCH /api/employee/me` lets an employee change only their own `{ username, phone }`;
any other field (password, email, ...) is refused with `403 FORBIDDEN_FIELDS`.

Employee notes (`/api/employee/notes`, employee token, own notes only):
`GET /notes` (pinned first, newest first), `POST /notes { text }`,
`PATCH /notes/:id { text?, pinned? }`, `DELETE /notes/:id`. A note is at most 500 words.

## Tokens

- Login returns a 15-minute **access token** (JWT with a `role` claim) in the body;
  send it as `Authorization: Bearer <token>`. An employee token gets `403` on admin routes.
- A **refresh token** is set as an httpOnly cookie scoped to `/api/<role>/auth`,
  so admin and employee sessions never mix.
- **Mobile app**: requests sending the header `X-Client: mobile` get the refresh token
  in the JSON body (`refreshToken`) instead of a cookie, and send it back in the body
  of `/auth/refresh` and `/auth/logout`. The app stores it in the device's secure storage.
- The admin can be logged in on **3 devices** at once (`MAX_ADMIN_SESSIONS`).
  A 4th login logs out the oldest device. Employees: 10 (`MAX_EMPLOYEE_SESSIONS`).

## Capacity, security and operations

- Tested with 15 simultaneous users (1 admin + 14 employees) on a 1000-product catalogue:
  ~190 requests/s with no errors, every endpoint under 180 ms at p95; stock and bill numbers stay
  correct when everyone sells the same items at once.
- Login limits are per IP + username (10 failed tries / 15 min) plus 100 failed tries per IP, so a
  whole shop on one Wi-Fi can sign in together. Account lockout still applies.
- Password hashing: Argon2id with OWASP settings (19 MiB, t=2), at most 4 at a time, so mass
  logins stay within ~100 MB. Older hashes are upgraded on the next login.
- Request bodies up to 100 KB (fits a 200-line bill). Responses are gzip-compressed.
- Phone numbers in look-up URLs are masked in the request log.
- The server starts accepting requests only after the database is ready, and shuts down cleanly
  on SIGINT / SIGTERM.
- Rate limits are kept in memory: run one server process, or give them a shared store
  (e.g. Redis) if you run several.
