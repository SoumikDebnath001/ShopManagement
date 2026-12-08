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
npm install
npm start
```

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

Employee (`/api/employee`): `/auth/login`, `/auth/refresh`, `/auth/logout`,
`/auth/logout-all`, `/auth/me`, same shapes as above. There is no sign-up route.

## Tokens

- Login returns a 15-minute **access token** (JWT with a `role` claim) in the body;
  send it as `Authorization: Bearer <token>`. An employee token gets `403` on admin routes.
- A **refresh token** is set as an httpOnly cookie scoped to `/api/<role>/auth`,
  so admin and employee sessions never mix.
- The admin can be logged in on **3 devices** at once (`MAX_ADMIN_SESSIONS`).
  A 4th login logs out the oldest device. Employees: 10 (`MAX_EMPLOYEE_SESSIONS`).
