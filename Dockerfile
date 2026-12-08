FROM node:22-alpine AS build
WORKDIR /app
ARG NPM_REGISTRY=https://registry.npmmirror.com
ENV COREPACK_NPM_REGISTRY=${NPM_REGISTRY}
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages ./packages
RUN corepack enable && corepack prepare pnpm@11.5.2 --activate
COPY . .
COPY deploy/build.env .env
RUN --mount=type=cache,target=/pnpm/store pnpm install --frozen-lockfile --registry="${NPM_REGISTRY}" --store-dir=/pnpm/store --fetch-timeout=300000
RUN pnpm build

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
