#!/usr/bin/env bash
set -e

echo "=== Installing backend dependencies ==="
cd backend
npm install
echo ""

echo "=== Generating Prisma client ==="
npx prisma generate
echo ""

echo "=== Running database migration ==="
npx prisma migrate dev --name init
echo ""

echo "=== Installing frontend dependencies ==="
cd ../frontend
npm install
echo ""

echo "=== Setup complete ==="
echo ""
echo "To start the app:"
echo "  Terminal 1:  cd backend  && npm run start:dev"
echo "  Terminal 2:  cd frontend && npm run dev"
echo ""
echo "Then open http://localhost:5173"
