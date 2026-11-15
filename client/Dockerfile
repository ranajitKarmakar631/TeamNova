# ---- Stage 1: Build static bundle ----
FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_API_BASE_URL=/api/v1
ARG VITE_ENABLE_CHAT=false
ARG VITE_ENABLE_GOOGLE_OAUTH=false
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_ENABLE_CHAT=$VITE_ENABLE_CHAT \
    VITE_ENABLE_GOOGLE_OAUTH=$VITE_ENABLE_GOOGLE_OAUTH

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- Stage 2: Serve with hardened Nginx ----
FROM nginx:1.27-alpine AS runner
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

