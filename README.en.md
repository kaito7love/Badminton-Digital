<div align="center">

# 🏸 Badminton Digital Management

**Management system for a chain of badminton venues: court booking, front-desk operations, retail, reporting and competitions.**

[![CI](https://github.com/kaito7love/Badminton-Digital/actions/workflows/ci.yml/badge.svg)](https://github.com/kaito7love/Badminton-Digital/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)

[**Live demo**](https://badminton-digital-demo.onrender.com) ·
[Overview](#overview) ·
[Technical highlights](#technical-highlights) ·
[Demo accounts](#demo-accounts) ·
[Tiếng Việt](README.md)

</div>

> This page is the English summary. The full documentation (architecture, setup, API, testing, deployment) is in the
> [Vietnamese README](README.md); the app's UI, the docs and the reports it links to are in Vietnamese.

## Overview

A multi-branch badminton venue. Customers book courts and shop online. Staff run the front desk: they open courts, add rentals mid-game, check out, sell at the counter and keep stock. Managers read revenue reports. **Competitions** (tournaments, social play sessions, live scoring, player ratings and rankings) run as a separate service with its own database.

> **Try it:** <https://badminton-digital-demo.onrender.com>, sign in with a [demo account](#demo-accounts).
> The demo runs on Render's free plan, so **the first visit can take 30–60 seconds** while the server wakes up. Data resets every night at 03:00 (UTC+7).

<p align="center">
  <img src="docs/readme/dat-san.gif" width="960" alt="A signed-out visitor picks the 18:00 slot on the booking page, signs in halfway, comes back with the choice kept, confirms and sees the booking on the My bookings page">
</p>
<p align="center"><sub>Booking: pick a slot while signed out → sign in halfway → the choice is kept → confirm → the booking shows on "My bookings".</sub></p>

### Screenshots

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/readme/dat-san.jpg" alt="Booking page on a laptop: 4 courts by hour for one day, taken slots hatched, peak hours outlined in yellow"><br><sub><b>Booking</b>: courts × hours for one day, peak-hour pricing.</sub></td>
    <td width="50%" valign="top"><img src="docs/readme/so-do.jpg" alt="Branch floor plan: 4 courts, lounge, cashier, showroom, parking"><br><sub><b>Floor plan</b>: tap a court to see its schedule.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/readme/quay-san.jpg" alt="Staff court screen: two courts in play with running timers, rentals and a Close court and check out button"><br><sub><b>Front desk</b>: courts in play, rentals, close and check out.</sub></td>
    <td valign="top"><img src="docs/readme/bao-cao.jpg" alt="Admin revenue report: total revenue, court occupancy, rental revenue and a 7-period chart"><br><sub><b>Reports</b>: revenue per branch, Excel/PDF export.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/readme/thi-dau.jpg" alt="Public page of a live social session: 3 courts playing with live scores; players without a public profile shown as Member plus a code"><br><sub><b>Competitions</b>: live scores, no sign-in needed; players without a public profile stay anonymous.</sub></td>
    <td align="center" valign="top"><img src="docs/readme/dien-thoai.jpg" width="260" alt="Booking page on a phone: one court at a time, the 18:00 slot selected, a 90,000 VND summary bar and the tab bar"><br><sub><b>Phone</b>: one court at a time, summary bar at the bottom.</sub></td>
  </tr>
</table>

<sub>Captured from the seeded demo data. The bookings and the two courts in play were added through the API with the demo staff account. Re-capture with one command: [`e2e/README.md`](e2e/README.md#ảnh-readme).</sub>

## Technical highlights

The linked reports are in Vietnamese.

| Area | What was done | Evidence |
|---|---|---|
| **Security** | A systematic security test pass, then every finding fixed: one session per device, rotating refresh tokens with a grace window, password change revokes every session, per-account lockout against password guessing, CSP and security headers | [Security test results](docs/05-extra/02-remediation/33-ket-qua-kiem-thu-bao-mat.md) · [summary](docs/05-extra/02-remediation/38-tong-hop-ket-qua-kiem-thu-bao-mat.md) · [per-device sessions](docs/05-extra/02-remediation/52-ket-qua-phien-da-thiet-bi-b2.md) · [hardening](docs/05-extra/02-remediation/68-ket-qua-siet-bao-mat.md) |
| **Service split** | The competition service owns its database; the backend gateway re-signs a short-lived ES256 token per request with scopes capped by role; customer changes go out through an HMAC-signed outbox written in the same transaction, so no event is lost while the other side is down | [Integration plan](docs/05-extra/02-remediation/23-ke-hoach-tich-hop-cong-noi-va-su-kien.md) · [service architecture](services/competition-service/docs/01-kien-truc.md) |
| **Money** | Court fees computed by interval overlap with peak hours, correct when a game moves to another court; voiding an invoice keeps the history; the bank webhook fails closed without configuration; VNPay sandbox marks an order paid only through a signed IPN | [Money flows](docs/05-extra/02-remediation/14-ke-hoach-luong-tien.md) · [VNPay, backup, logging](docs/05-extra/02-remediation/58-ket-qua-giai-doan-c.md) |
| **Branch time and midnight** | Every "today" and "has this slot passed" is answered in the branch timezone, never the server clock; tests run at the real time of day, night included, and probe 23:59, 00:30, play past midnight (revenue lands on the next day) and windows that cross midnight | [Branch timezone](docs/05-extra/02-remediation/02-ke-hoach-branch-timezone.md) · [E5](docs/05-extra/02-remediation/71-ket-qua-e5-test-dat-san-gio-khuya.md) · [E6](docs/05-extra/02-remediation/71-ket-qua-e6-hoi-lich-trong.md) |
| **Testing** | Unit tests; a security layer running the real app on MySQL (IDOR, cross-branch access, sessions); Playwright E2E for 6 main flows on laptop and phone; UI tests pinned to real API responses; k6 load tests | [E2E](docs/05-extra/02-remediation/70-ket-qua-p2-e2e.md) · [CI + coverage](docs/05-extra/02-remediation/70-ket-qua-p3-ci-bao-mat-coverage.md) · [k6](docs/05-extra/02-remediation/46-ket-qua-k6-trang-dat-san.md) · [Testing section](README.md#kiểm-thử) |
| **Deployment and operations** | One container running two processes on Render, Aiven MySQL over TLS, nightly data reset; JSON logs carrying a `requestId`; Sentry only when configured, with personal data scrubbed; backup and restore with a manifest | [Deployment guide](docs/DeploymentGuide.md) · [VNPay, backup, logging](docs/05-extra/02-remediation/58-ket-qua-giai-doan-c.md) |

**Stack:** React 18, Vite, TailwindCSS · Node.js 22, Express, Sequelize, MySQL 8 · JWT (HS256 for users, ES256 between services), SSE · Jest, Vitest, Playwright, Newman, k6 · Docker, nginx, GitHub Actions, Render, Aiven.

## Demo accounts

The same accounts are printed on the demo's sign-in page.

| Role | Sign in with | Password |
|---|---|---|
| Branch manager, District 3 | `manager.q3@badminton.com` | `Manager@123` |
| Branch manager, District 7 | `manager.q7@badminton.com` | `Manager@123` |
| Staff, main branch | `employee@badminton.com` | `Employee@123` |
| Staff, District 3 | `employee.q3@badminton.com` | `Employee@123` |
| Staff, District 7 | `employee.q7@badminton.com` | `Employee@123` |
| Customer | `0903333333` | `Customer@123` |
| Admin (whole chain) | `admin@badminton.com` | not public on the demo |

- Demo accounts **cannot change their password**, so one visitor cannot lock out the next.
- The demo customer **has no player rating on purpose**: registering for a tournament leads to the self-assessment flow.
- The admin password on the demo is secret, so nobody can delete staff or change prices for the next visitor. Running locally, the seed creates the admin with `Admin@123`.

Setup, architecture, API docs, testing and deployment: see the [Vietnamese README](README.md).
