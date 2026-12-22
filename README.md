# 🍱 Swiggy Scheduled Meals

### Plan once. Confirm daily.

An AI-powered scheduled food ordering experience designed for India's college students, hostel residents, PG communities and busy professionals.

---

## 📸 Product Showcase

### 1. Dashboard — Your meals, organized

See upcoming meals, scheduled orders, confirmation status and weekly progress in one place.

![Swiggy Scheduled Meals Dashboard](docs/screenshots/dashboard.png)

### 2. Create Your Meal Schedule

Choose weekdays, lunch or dinner, preferred delivery time, Fixed Food or AI Food, and payment preference.

![Create Meal Schedule](docs/screenshots/create-schedule.png)

### 3. Monthly Meal Calendar

Visualize your planned meals, active schedules and upcoming confirmations through a monthly calendar.

![Monthly Meal Calendar](docs/screenshots/monthly-calendar.png)

### 4. Smart Notifications & Confirmations

Receive meal reminders and retain control through Confirm and Skip actions.

![Meal Confirmation Notifications](docs/screenshots/notifications.png)

---

## 💡 The Problem

For students living in hostels and PGs, deciding what to eat every day becomes repetitive.

- Mess food can become monotonous.
- Students have limited food budgets.
- Ordering the same meals repeatedly takes time.
- Remembering to order every day is inconvenient.

What if users could plan their meals once and let an intelligent system handle preparation and reminders?

## 🚀 Our Solution

**Swiggy Scheduled Meals** introduces proactive meal planning into the food ordering experience.

Users can:
- Create recurring meal schedules.
- Select specific weekdays and meal times.
- Choose Fixed Food or AI Pick.
- Set personalized food budgets.
- Receive scheduled notifications.
- Confirm or skip every meal.

The system prepares the cart automatically, but users retain control over every order.

## ✨ Core Features

### 📅 Smart Meal Scheduling
- Recurring weekday schedules.
- Lunch and dinner planning.
- Custom delivery times and time zones.
- Schedule editing and management.
- Weekly and monthly calendar views.

### 🤖 AI-Powered Meal Recommendations
- Personalized meal suggestions.
- Budget-aware recommendations.
- Veg and Non-Veg preferences.
- Cuisine preferences.
- Food variety controls.
- Disliked food exclusions.
- Deterministic fallback when AI is unavailable.

### 💰 Flexible Budget Management
- Customizable daily food budget.
- Budget presets.
- Item price, delivery fee and platform fee calculation.
- Total payable validation.

### 🍛 Two Food Selection Modes

**Fixed Food:** Repeat a selected meal on scheduled days.

**AI Pick:** Let AI recommend meals based on budget and preferences.

### ⚙️ Automation Engine
- Automatic occurrence generation.
- Scheduled cart preparation.
- Notification scheduling.
- Confirmation deadline management.
- Automatic expiry of unanswered requests.
- Retry and recovery mechanisms.
- Duplicate execution protection.

### 🔔 Smart Notifications
- In-app notification centre.
- Browser Web Push.
- Pending confirmation alerts.
- Upcoming meal reminders.
- Confirm and Skip actions.

### 📊 Dashboard & Order History
- Weekly overview.
- Monthly calendar.
- Active meal plans.
- Upcoming meals.
- Confirmation status.
- Order history.

## 🔄 How It Works

```mermaid
flowchart TD
    A[Create Meal Schedule] --> B[Select Weekdays and Time]
    B --> C{Food Selection Mode}
    C -->|Fixed Food| D[Choose Meal]
    C -->|AI Pick| E[AI Recommendation]
    D --> F[Generate Occurrence]
    E --> F
    F --> G[Automation Prepares Cart]
    G --> H[Send Notification]
    H --> I{User Response}
    I -->|Confirm| J[Simulated Order Execution]
    I -->|Skip| K[Mark as Skipped]
    I -->|No Response| L[Automatic Expiry]
    J --> M[Update Order History]
    K --> M
    L --> M
```

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js, Vite |
| Backend | Node.js, Express.js |
| Database Integration | Supabase PostgreSQL |
| AI | Google Gemini |
| Automation | Node.js Worker |
| Notifications | Web Push API, VAPID |
| Hosting Plan | Vercel + Render |

## 🧪 Testing & Verification

Latest reported development verification:

- Backend tests: **85/85 passed**
- Frontend production build: **Passed**
- Automated Playwright E2E suite: **Passed**
- Worker restart and idempotency: **Passed**
- Confirm, Skip and expiry safety: **Passed**

## 🎯 Target Audience

**Primary:** College students, hostel residents and PG residents.

**Secondary:** Working professionals and people who prefer structured meal planning.

## 📈 Potential Business Value

- Increased recurring order frequency.
- Improved customer retention.
- Personalized food recommendations.
- Better demand predictability for restaurants.
- Reduced daily ordering friction.

These are product hypotheses to validate through user research and pilots.

## 🔮 Future Scope

- Native Swiggy ordering integration.
- Real checkout and payment integration.
- Restaurant availability synchronization.
- Group meal scheduling.
- Advanced AI personalization.
- Production-grade multi-user infrastructure.

## ⚠️ Prototype Scope & Competition Compliance

This is a private competition prototype built for **Swiggy Food for Thought 2.0**. Restaurant discovery and cart handoff run through the Swiggy Food MCP JSON-RPC adapter in deterministic sandbox mode (with optional live `SWIGGY_MCP_URL` transport), and order execution is simulated — no real payments are charged. Keep private and do not publish or showcase publicly without prior Swiggy approval.

## 🚀 Getting Started

### Prerequisites
- Node.js
- npm
- Git

### Project directory setup

```bash
cd Swiggy-AutoPilot--main
```

### Backend

```bash
cd backend
npm install
npm start
```

### Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

### Run backend tests

```bash
cd backend
DEMO_MODE=true GEMINI_API_KEY="" npm test
```

### Build frontend

```bash
cd frontend
npm run build
```

For environment configuration and deployment instructions, see [DEPLOYMENT.md](DEPLOYMENT.md).

## 🏆 Hackathon Project

**Swiggy Food for Thought 2.0**

Our idea: Make food ordering proactive through AI-powered meal selection, recurring schedules and user-controlled automation.

---

<p align="center">
  <b>Plan once. Confirm daily.</b>
  <br/>
  Making everyday food ordering smarter.
</p>