# MU-SmartPath

MU-SmartPath is a university student service platform designed for
Mzumbe University, initially targeting a pilot at the Main Campus.

## Architecture

The project uses a Modular Monolithic Architecture.

- Frontend: React, TypeScript, Vite and Tailwind CSS.
- Backend: Python, Django and Django REST Framework.
- Database: MariaDB.
- API: REST API under `/api/v1/`.

## Project Structure

```text
MU-SmartPath/
├── backend/
├── frontend/
├── database/
├── documentation/
├── tests/
├── README.md
└── .gitignore
```

## Main Modules

- Authentication and user management
- Academic structure and student registration
- Class Representative (CR) management
- Requests and communication
- Appointments and queue management
- Timetable and notifications
- GPS-geofenced attendance
- Course-based digital library
- Discussion forum
- Office hours
- Regulations and university events
- Student study planner
- Announcements and administration analytics

## Communication Workflow

Formal student requests follow the designated workflow:

Student → Class Representative → Lecturer/Officer → Class Representative → Student.

## Local Development

Refer to the backend and frontend directories for their respective
setup instructions and environment configuration examples.

Do not commit real environment files, passwords, tokens, private keys,
local databases or other sensitive credentials.

## Project Status

Development is proceeding in implementation batches. See the
implementation reports in this repository for the current progress.

## Disclaimer

This is a development project intended for a Mzumbe University pilot
context. This repository does not imply official university approval
or integration with university systems.
