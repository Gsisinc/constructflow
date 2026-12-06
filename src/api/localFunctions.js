// MYGSIS local edition: the backend functions MYGSIS invokes, implemented on top of the shared gateway's
// entity routes (the gateway has no /functions/{name} route yet; see local-edition/NOTES.md "gateway gaps").
// Data-handling functions are real. Integrations (email, payments/accounting, DocuSign, Zapier, Dropbox,
// Google Drive, MS Project, webhooks) return { status: 'not_configured' } and never contact the internet.
// Bid scrapers stay disabled. No number is invented: generated drafts carry MISSING notes, not prices.
const NC = 'Not configured in local edition';

const nc = (label, extra = {}) => ({ status: 'not_configured', success: false, message: `${label}: ${NC}`, ...extra });

class FunctionError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
    this.data = { error: message };
    this.response = { status, data: { error: message } };
  }
}

export const INTEGRATION_STUBS = {
  createDocuSignEnvelope: 'DocuSign', getDocuSignEnvelopeStatus: 'DocuSign', integrateDocuSign: 'DocuSign',
  createWebhook: 'Webhooks', deleteWebhook: 'Webhooks', testWebhook: 'Webhooks',
  fetchAccountingExpenses: 'Accounting sync', fetchAccountingInvoices: 'Accounting sync', fetchAccountingPayments: 'Accounting sync',
  fetchJobCosting: 'Accounting sync', scheduleAccountingSync: 'Accounting sync', syncPurchaseOrderToAccounting: 'Accounting sync',
  storeAccountingCredentials: 'Accounting credentials (keyring)',
  setupEmailForwarding: 'Email forwarding', integrateMicrosoftProject: 'Microsoft Project',
  syncDropbox: 'Dropbox', syncGoogleDrive: 'Google Drive', registerApiProvider: 'API providers',
  runScheduledBidScrape: 'Bid scrapers (disabled by default)', scrapeCaCounties: 'Bid scrapers (disabled by default)',
  scrapeBidSites: 'Bid scrapers (disabled by default)', scrapeCaliforniaBids: 'Bid scrapers (disabled by default)', scrapeLAUSDBids: 'Bid scrapers (disabled by default)',
  generateTemplateFile: 'Word/Excel template export', generate1000Templates: 'Template generator',
  processPlanDocument: 'AI plan reading (vision is off in local edition)', analyzeBlueprintVision: 'AI blueprint vision (off in local edition)',
  analyzeBidDocuments: 'AI bid document reading (vision is off in local edition)', analyzeDrawingBlueprint: 'AI drawing vision (off in local edition)',
  analyzeSpecificationDocument: 'AI spec reading (vision is off in local edition)',
};

const projectIdOf = (p = {}) => p.projectId || p.project_id || p.id;

export const DATA_FUNCTIONS = {
  async createTask(p, c) { return c.entities.Task.create(p.data || p); },
  async createIssue(p, c) { return c.entities.Issue.create(p.data || p); },
  async getProjectData(p, c) {
    const id = projectIdOf(p);
    if (!id) throw new FunctionError('projectId is required');
    return c.entities.Project.get(id);
  },
  async getProjectTasks(p, c) { return c.entities.Task.filter({ project_id: projectIdOf(p) }); },
  async getProjectExpenses(p, c) { return c.entities.Expense.filter({ project_id: projectIdOf(p) }); },
  async getPaymentSchedule(p, c) { return c.entities.SalesInvoice.filter({ project_id: projectIdOf(p) }, 'due_date'); },
  async getExpenseSchedule(p, c) { return c.entities.Expense.filter({ project_id: projectIdOf(p) }, 'date'); },
  async getHistoricalProjectData(p, c) {
    const f = p.filters || {};
    const q = { status: 'completed' };
    if (f.type) q.type = f.type;
    return c.entities.Project.filter(q, '-updated_date', 100);
  },
  async getHistoricalRisks(p, c) { return c.entities.Issue.list('-created_date', 200); },
  async storeExpense(p, c) { return c.entities.Expense.create({ ...(p.data || {}), external_id: p.externalId, provider: p.provider }); },
  async storeInvoice(p, c) { return c.entities.SalesInvoice.create({ ...(p.data || {}), external_id: p.externalId, provider: p.provider }); },
  async storePayment(p, c) { return c.entities.Transaction.create({ ...(p.data || {}), transaction_type: 'payment', external_id: p.externalId, provider: p.provider }); },
  async storeJobCosting(p, c) { return c.entities.JobCosting.create(p.data || {}); },
  async logEmailAction(p, c) { return c.entities.IntegrationLog.create({ kind: 'email_action', ...(p.action || {}) }); },
  async logAccountingSyncActivity(p, c) { return c.entities.IntegrationLog.create({ kind: 'accounting_sync', ...(p.activity || {}) }); },
  async submitSignupRequest(p, c) {
    await c.entities.PendingUser.create({ ...p, status: 'pending' });
    return { success: true };
  },
  async setupOrganization(p, c) {
    const user = await c.auth.me();
    if (!user) throw new FunctionError('Unauthorized', 401);
    if (p.action === 'search_organizations') {
      const q = String(p.query || '').toLowerCase();
      const all = await c.entities.Organization.list('name', 200);
      return { organizations: all.filter((o) => !q || String(o.name || '').toLowerCase().includes(q)) };
    }
    if (p.action === 'create') {
      if (!String(p.org_name || '').trim()) throw new FunctionError('Organization name is required');
      const org = await c.entities.Organization.create({ name: String(p.org_name).trim(), owner_email: user.email });
      await c.entities.ProjectTeam.create({ project_id: org.id, user_email: user.email, user_name: user.full_name, role_name: 'Organization Owner', status: 'active' });
      await c.auth.updateMe({ organization_id: org.id });
      return { success: true, org_id: org.id };
    }
    if (p.action === 'join') {
      const orgs = p.invite_code ? await c.entities.Organization.filter({ invite_code: p.invite_code }) : [];
      if (!orgs.length) throw new FunctionError('Invalid invite code');
      await c.entities.ProjectTeam.create({ project_id: orgs[0].id, user_email: user.email, user_name: user.full_name, role_name: 'Team Member', status: 'active' });
      await c.auth.updateMe({ organization_id: orgs[0].id });
      return { success: true, org_id: orgs[0].id };
    }
    throw new FunctionError('Invalid action');
  },
  async generateBidEstimate(p, c) {
    const bidId = p.bidId || p.bid_id;
    if (!bidId) throw new FunctionError('bidId is required');
    const bid = await c.entities.BidOpportunity.get(bidId);
    return c.entities.BidEstimate.create({
      bid_opportunity_id: bid.id,
      organization_id: p.organizationId || p.organization_id || bid.organization_id || null,
      title: `DRAFT estimate - ${bid.title || bid.project_name || bid.id}`,
      status: 'draft',
      line_items: [],
      notes: 'DRAFT, for Ops/PM/Sales/Procurement review, not a bid number. MISSING: quantities and prices (local edition does not invent numbers).',
    });
  },
  async analyzeEmailContent(p, c) {
    const schema = { type: 'object', properties: { category: { type: 'string' }, priority: { type: 'string' }, summary: { type: 'string' }, action_items: { type: 'array', items: { type: 'string' } } } };
    return c.integrations.Core.InvokeLLM({ prompt: `Classify this email.\nFrom: ${p.sender}\nSubject: ${p.subject}\n\n${p.body}`, response_json_schema: schema });
  },
  async invokeExternalLLM(p, c) {
    const prompt = [p.systemPrompt, p.userMessage || p.prompt].filter(Boolean).join('\n\n');
    const content = await c.integrations.Core.InvokeLLM({ prompt });
    return { success: true, content, response: content, provider: 'ollama-local' };
  },
  async getIntegrationStatus() { return { status: 'not_configured', message: NC, zapier: { connected: false, connectedApps: 0 } }; },
  async getEmailIntegrationStatus() { return { status: 'not_configured', connected: false, message: NC }; },
  async getAccountingSyncStatus() { return { status: 'not_configured', connected: false, message: NC }; },
  async getZapierConfig() { return { status: 'not_configured', connected: false, message: NC }; },
  async listApiProviders() { return []; },
  async listWebhooks() { return []; },
};

export async function invokeLocalFunction(name, payload, client) {
  const fn = DATA_FUNCTIONS[name];
  if (fn) return fn(payload || {}, client);
  if (INTEGRATION_STUBS[name]) return nc(INTEGRATION_STUBS[name]);
  return nc(`Function "${name}"`);
}
