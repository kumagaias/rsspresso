FROM public.ecr.aws/lambda/nodejs:22 AS builder

WORKDIR ${LAMBDA_TASK_ROOT}
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm run build:scheduler && npm run build:login-trigger && npm prune --omit=dev && npm cache clean --force

FROM public.ecr.aws/lambda/nodejs:22
WORKDIR ${LAMBDA_TASK_ROOT}
# The application ships its own SDK dependencies. npm and the runtime's
# bundled SDK are build-time conveniences and are not needed by either handler.
RUN dnf upgrade --releasever=latest -y && dnf clean all \
    && rm -rf /var/lang/lib/node_modules/npm /var/runtime/node_modules/@aws-sdk \
    && rm -f /var/lang/bin/npm /var/lang/bin/npx
COPY --from=builder ${LAMBDA_TASK_ROOT}/dist ./dist
COPY --from=builder ${LAMBDA_TASK_ROOT}/node_modules ./node_modules
COPY data ./data

CMD ["dist/index.handler"]
