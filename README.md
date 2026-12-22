<div align="center">

# 💍 Samanvaya

### Design the space. Bring people together.

**[🌐 Live App](https://samanvaya.amplify.app/)** &nbsp;•&nbsp; **[🎥 Demo Video](https://www.youtube.com/watch?v=DXJj2oLBxt8)**

🏆 Submitted to **Winter Hacks 2026** · Event 03 · **[Bharat Builds Tour](https://www.wemakedevs.org/aws)**

</div>

**Samanvaya** is an AI-powered wedding venue designer and intelligent seating planner built to help wedding organisers design event spaces, manage guests and households, track RSVPs, and generate constraint-optimised seating arrangements.

👩‍💻 **Contributors:** Manushri Swaminathan and Jignasa Palakala

---

## 📌 Contents

- [Features](#-features)
- [AWS Architecture & Services](#-aws-architecture--services)
- [Technology Stack](#-technology-stack)
- [Lambda Functions](#-lambda-functions)
- [Dataset Schemas](#-dataset-schemas)
- [Backend API Routes](#-backend-api-routes)
- [Project Structure](#-project-structure)

---

## ✨ Features

- 🏛️ **AI-powered 2D wedding venue generation:** Translate venue dimensions, settings, and capacity into scaled 2D layouts.
- 🎨 **Editable drag-and-drop venue designer:** Visually place, inspect, and configure tables with coordinates, zones, and accessibility metadata.
- 📝 **Guest management and RSVP tracking:** Auto-generated guest IDs, household/family grouping, dietary & special requirements, search/filtering, and inline RSVP updates.
- 🧠 **Intelligent seating optimisation:** Constraint-aware assignment using Google OR-Tools, balancing family cohesion, stage proximity, wheelchair accessibility, draught zones, priority VIPs, and avoid-lists.
- 👨‍👩‍👧 **Family and guest preference management:** Group relatives and friends together while explicitly tracking who should not be seated together (`avoid_guest_ids`).
- 📌 **Manual seating adjustments & locking:** Pin specific guests to tables via `existing_table_id` and adjust assignments manually.
- 🔄 **Last-minute seating updates:** Sync RSVP changes and re-validate or regenerate seating on the fly via serverless Lambda actions.
- 📤 **CSV & Brief exports:** Import/export `guest.csv` and `venue.csv`, plus downloadable celebration briefs and PDF/CSV reports.

---

## 🚀 AWS Architecture & Services

| AWS Service | Role in Samanvaya |
| :--- | :--- |
| 🌍 **AWS Amplify** | Hosts and deploys the React + Vite frontend with environment variable management. |
| 🔐 **Amazon Cognito** | Handles organiser authentication and user sessions. |
| 🚪 **Amazon API Gateway** | Exposes REST endpoints for event management, guest operations, and seating workflows. |
| ⚡ **AWS Lambda** | Runs the FastAPI backend (via Mangum) and dedicated seating microservices (`update_rsvp`, `validate_guests`, `validate_seating`, `generate_seating`). |
| 🔀 **AWS Step Functions** | Orchestrates multi-step seating validation and optimisation workflows. |
| 🪣 **Amazon S3** | Stores uploaded/exported datasets (`guest.csv`, `venue.csv`), venue layouts, and generated briefs/reports. |

---

## 🧰 Technology Stack

| Layer | Technologies |
| :--- | :--- |
| 💻 **Frontend** | React, TypeScript, Vite, Tailwind CSS, Konva.js, React Router, Axios, Lucide Icons |
| 🔧 **Backend API** | Python, FastAPI, Pydantic, Mangum (ASGI-to-Lambda adapter), python-dotenv |
| 🧮 **Optimisation Engine** | Google OR-Tools |
| 🐘 **Database** | Neon PostgreSQL |
| ☁️ **Cloud & Serverless (AWS)** | AWS Amplify, AWS Lambda (Function URLs), AWS Step Functions, Amazon S3, Amazon Cognito, Amazon API Gateway |

---

## 🧩 Lambda Functions

Located in `backend/lambda/`.

| Module | Action | Responsibility |
| :--- | :--- | :--- |
| `lambda_function.py` | *Dispatcher* | Routes incoming requests to the appropriate handler and formats HTTP/JSON responses. |
| `update_rsvp.py` | `update_rsvp` | Updates a guest's RSVP status and syncs state changes. |
| `validate_guests.py` | `validate_guests` | Validates guest records for missing fields, duplicate IDs, and schema compliance. |
| `validate_seating.py` | `validate_seating` | Checks seating assignments against capacity, accessibility, and avoid-guest constraints. |
| `generate_seating.py` | `generate_seating` | Generates an optimised guest-to-table seating plan. |
| `build_lambda.py` | *Packaging* | Bundles the Lambda deployment artifact using `requirements-lambda.txt`. |

---

## 📊 Dataset Schemas

### 👥 `guest.csv`

| Column | Example | Description |
| :--- | :--- | :--- |
| `guest_id` | `G001` | Unique guest identifier (auto-generated in the UI). |
| `name` | `Prakash Garg` | Full guest name. |
| `family_id` | `F01` | Household/family grouping ID. |
| `age_group` | `adult` | `adult`, `senior`, `child`, or `infant`. |
| `wheelchair` | `FALSE` | `TRUE` / `FALSE` flag for wheelchair accessibility. |
| `rsvp_status` | `confirmed` | `confirmed`, `pending`, `tentative`, or `declined`. |
| `preferred_group` | `F01` | Group ID the guest prefers to sit with. |
| `special_requirements` | *(optional)* | Dietary or seating notes (e.g., Jain meal, high chair). |
| `avoid_guest_ids` | `G025` | IDs of guests who must not be seated at the same table. |
| `table_preference` | `near_stage` | Preferred zone/location (`near_stage`, `quiet_zone`, `accessible`, `center`). |
| `priority` | `high` | Seating priority (`high`, `medium`, `low`). |
| `existing_table_id` | `T01` | Optional locked table assignment. |

### 🪑 `venue.csv`

| Column | Example | Description |
| :--- | :--- | :--- |
| `table_id` | `T01` | Unique table identifier. |
| `table_name` | `Table 1` | Display name for the table. |
| `capacity` | `8` | Maximum number of seats at the table. |
| `zone` | `north` | Floor section/zone label. |
| `x_coordinate` | `100` | 2D canvas X position. |
| `y_coordinate` | `150` | 2D canvas Y position. |
| `wheelchair_accessible` | `TRUE` | `TRUE` / `FALSE` flag for wheelchair access. |
| `draught_zone` | `TRUE` | Indicates proximity to AC/doors/draughts. |
| `near_stage` | `TRUE` | Indicates proximity to the main stage. |
| `table_status` | `available` | `available`, `reserved`, `locked`, or `full`. |

---

## 🔌 Backend API Routes

Located in `backend/app/`.

- 🏠 `GET /`: Service status check (`Welcome to Samanvaya API!`)
- 💚 `GET /health`: Health check endpoint
- 🔐 `auth` (`app/routes/auth.py`): Authentication routes
- 🎉 `events` (`app/routes/events.py`): Create, read, update, and delete wedding events
- 👥 `guests` (`app/routes/guests.py`): Retrieve guests (`GET /guests`) and validate guest/venue CSVs (`POST /validate`)
- 💌 `rsvp` (`app/routes/rsvp.py`): RSVP management routes
- 🪑 `seating` (`app/routes/seating.py`): Seating plan and optimisation routes

---

## 📁 Project Structure

```text
samanvaya/
├── frontend/                  # React + Vite + TypeScript + Tailwind CSS application
│   └── src/
│       ├── pages/             # DashboardPage, EventDetailPage, GuestManagementPage
│       ├── services/          # api.ts, events.ts, seatingLambda.ts
│       └── types/             # events.ts, seating.ts
├── backend/                   # Python FastAPI backend & Lambda handlers
│   ├── app/
│   │   ├── routes/            # auth.py, events.py, guests.py, rsvp.py, seating.py
│   │   ├── schemas/           # Pydantic schemas
│   │   ├── services/          # validator, seating_optimizer
│   │   ├── utils/             # Shared helpers
│   │   └── main.py            # FastAPI entrypoint + Mangum handler
│   ├── data/                  # Local CSV datasets
│   └── lambda/                # AWS Lambda deployment & handlers
│       ├── lambda_function.py
│       ├── update_rsvp.py
│       ├── validate_guests.py
│       ├── validate_seating.py
│       ├── generate_seating.py
│       ├── build_lambda.py
│       └── requirements-lambda.txt
├── workers/                   # Seating optimisation worker
├── aws/                       # AWS configuration and Step Functions workflows
├── docs/                      # Database design, API documentation, and architecture
└── sample-data/               # Sample guest.csv and venue.csv datasets
```

---

<div align="center">

Made with 💖 for stress-free wedding planning

</div>
