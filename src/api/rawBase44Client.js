import { createClient } from '@base44/sdk';
import { appParams } from '@/lib/app-params';
import { IS_LOCAL } from './backendMode';
import { appClient } from './appClient';

const { appId, token, functionsVersion, appBaseUrl } = appParams;

// Local edition: every SDK call (pages, permissions.js, auditLog.js) goes to the shared local gateway.
const base44SdkClient = IS_LOCAL ? null : createClient({
  appId,
  token,
  functionsVersion,
  serverUrl: '',
  requiresAuth: false,
  appBaseUrl
});

export const rawBase44 = IS_LOCAL ? appClient : base44SdkClient;

// Local edition only: expose the adapter for the fake-data E2E tests (local-edition/tests).
if (IS_LOCAL && typeof window !== 'undefined') window.__MYGSIS_LOCAL__ = appClient;
