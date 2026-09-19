# FixMyCampus v2 - Backend

This is the backend of FixMyCampus v2.

The project is built with Node.js, Express and MongoDB. The code is kept simple and readable so that each part can be understood and explained easily during a viva or interview.

## Main Features

- User registration and login
- JWT authentication
- Reporter, Staff, Supervisor and Admin roles
- Role based access control
- Issue reporting with image upload
- Automatic issue category and priority detection
- Semantic duplicate issue detection using embeddings
- Human confirmed issue merging
- Staff assignment based on category and workload
- SLA rules and automatic escalation
- Hotspot detection using issue statistics
- Notifications
- Audit logs
- Analytics
- Password change and reset
- Basic validation and security

## Setup

### 1. Install packages

```bash
npm install
```

### 2. Create `.env`

Copy `.env.example` to `.env` and add your MongoDB connection string and JWT secret.

### 3. Create admin

```bash
npm run create-admin
```

Default development admin:

- Email: `admin@fixmycampus.com`
- Password: `admin123`

Change the password after login.

### 4. Start the server

For development:

```bash
npm run dev
```

For normal start:

```bash
npm start
```

The default server runs on port `5000`.

## Important

The category and priority classifier is a simple rule based implementation. Embeddings are generated locally with MiniLM and are used for semantic similarity between issues.

This keeps the project easy to understand while still providing the planned AI and analytics features.
