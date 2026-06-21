# Graze Code - Next.js frontend image
# Build context is the ./frontend folder (see frontend/.dockerignore).

FROM node:20-alpine

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# NEXT_PUBLIC_* values are inlined at BUILD time, so the backend URL the browser
# will call must be provided here. Defaults to the host-mapped backend.
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# IMPORTANT: do NOT set NODE_ENV=production before installing — that skips
# devDependencies (tailwindcss, postcss, typescript) which the build needs.
COPY package.json package-lock.json* ./
RUN npm install

COPY . ./
RUN npm run build

# Production runtime only (after the build has all its dev tooling).
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "run", "start"]
