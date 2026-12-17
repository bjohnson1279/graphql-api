export const typeDefs = `#graphql
scalar DateTime
scalar Date
scalar UUID
scalar JSON
extend type Query {
 commercialSettings: JSON!
 commercialAccounts(state: String, q: String, limit: Int, offset: Int): JSON!
 commercialAccount(id: UUID!): JSON!
 commercialBillingStatement(id: UUID!): JSON!
 commercialSites(id: UUID!, state: String, limit: Int, offset: Int): JSON!
 commercialSite(id: UUID!, site_id: UUID!): JSON!
 commercialContacts(id: UUID!, site_id: UUID, state: String, review: Boolean, limit: Int, offset: Int): JSON!
 commercialEvents(id: UUID!, limit: Int, offset: Int): JSON!
 commercialOptions(kind: String, customer_id: UUID, q: String, limit: Int, offset: Int): JSON!
}
extend type Mutation { commercialCommand(action: String!, input: JSON!): JSON! }

extend type Query { jobCosts(complete: Boolean, contract_id: UUID, property_id: UUID, from: Date, through: Date, limit: Int, offset: Int): JSON! jobCost(id: UUID!): JSON! profitabilitySettings: JSON! profitabilityContractPnl(id: UUID, from: Date, through: Date): JSON! }
extend type Mutation { profitabilityCommand(action: String!, input: JSON!): JSON! }

extend type Query { recurringExceptions(state: String, reason: String, contract_id: UUID, property_id: UUID, from: Date, through: Date, limit: Int, offset: Int): JSON! recurringException(id: UUID!): JSON! recurringSettings: JSON! recurringReconcileSummary: JSON! }
extend type Mutation { recurringCommand(action: String!, input: JSON!): JSON! }


extend type Query { catalogProducts(job_id: UUID, status: String, limit: Int, offset: Int): JSON! catalogProduct(id: UUID!, job_id: UUID): JSON! catalogDocument(id: UUID!, document_id: UUID!, job_id: UUID): JSON! catalogSettings: JSON! catalogOptions: JSON! catalogServiceReports(job_id: UUID, status: String, limit: Int, offset: Int): JSON! }
extend type Mutation { catalogCommand(action: String!, input: JSON!): JSON! }

extend type Query { devices(property_id: UUID, job_id: UUID, lifecycle: String, limit: Int, offset: Int): JSON! device(id: UUID!, job_id: UUID): JSON! deviceLookup(label: String!, job_id: UUID): JSON! deviceScanQr(qr_code: String!, job_id: UUID): JSON! deviceReadings(id: UUID!, job_id: UUID, limit: Int, offset: Int): JSON! deviceSettings: JSON! deviceOptions: JSON! }
extend type Mutation { deviceCommand(action: String!, input: JSON!): JSON! }

extend type Query { inspections(job_id: UUID, state: String, limit: Int, offset: Int): JSON! inspection(id: UUID!): JSON! inspectionSettings: JSON! inspectionOptions: JSON! inspectionAttachment(id: UUID!, attachment_id: UUID!): JSON! inspectionProposals(id: UUID!): JSON! }
extend type Mutation { inspectionCommand(action: String!, input: JSON!): JSON! }

enum Role { 
  SUPER_ADMIN 
  DISPATCHER 
  TECHNICIAN 
  CUSTOMER 
  DOOR_TO_DOOR_SALES 
  CUSTOMER_SERVICE_REP 
  MANAGER 
}
enum TechnicianStatus { AVAILABLE EN_ROUTE ON_SITE OFF_DUTY }
enum JobStatus { DRAFT SCHEDULED IN_PROGRESS COMPLETED INVOICED CANCELLED }
enum LeadStatus { NOT_HOME NOT_INTERESTED PITCHED SOLD }
enum ContractCadence { ONE_TIME MONTHLY BI_MONTHLY QUARTERLY SEMI_ANNUALLY ANNUALLY }
enum ContactChannel { PHONE EMAIL SMS IN_PERSON }
enum ContactDirection { INBOUND OUTBOUND }

type Tenant { id: UUID! name: String! businessHours: String createdAt: DateTime! }
type User { id: UUID! tenantId: UUID! email: String! role: Role! firstName: String lastName: String }
type Customer { id: UUID! userId: UUID! name: String! user: User properties: [Property] contracts: [ServiceContract] jobs: [Job] contactLogs: [ContactLog] internalNotes: [InternalNote] }
type Property { id: UUID! customerId: UUID! address: String! }
type Technician { id: UUID! userId: UUID! status: TechnicianStatus! user: User currentLocationLat: Float currentLocationLng: Float }

type ServiceContract {
  id: UUID!
  customerId: UUID!
  propertyId: UUID!
  cadence: String!
  startDate: DateTime!
  endDate: DateTime
  autoRenew: Boolean
  recurringAmount: Float
  status: String
}

type Job {
  id: UUID!
  tenantId: UUID!
  customerId: UUID!
  propertyId: UUID!
  technicianId: UUID
  contractId: UUID
  status: String!
  scheduledStart: DateTime
  scheduledEnd: DateTime
  actualArrival: DateTime
  actualDeparture: DateTime
  driveTimeMinutes: Int
  onSiteTimeMinutes: Int
  customer: Customer
  property: Property
  technician: Technician
  contract: ServiceContract
}

type CanvassPin {
  id: UUID!
  salesRepId: UUID!
  territoryId: UUID
  territory: Territory
  isDoNotKnock: Boolean
  lat: Float!
  lng: Float!
  status: String!
  salesRep: User
}

type Territory {
  id: UUID!
  tenantId: UUID!
  name: String!
  description: String
  assignedRepId: UUID
  assignedRep: User
  color: String
  polygonCoordinates: JSON!
  quotaTarget: Float
  isActive: Boolean!
  stats: TerritoryStats
  canvassPins: [CanvassPin!]
  doNotKnockRecords: [DoNotKnockRecord!]
  createdAt: DateTime!
  updatedAt: DateTime!
}

type TerritoryStats {
  totalPins: Int!
  pitched: Int!
  sold: Int!
  notHome: Int!
  notInterested: Int!
  dnkCount: Int!
  conversionRate: Int!
  penetrationRate: Int!
}

type TerritoryAnalytics {
  territoryId: UUID!
  name: String!
  assignedRep: User
  quotaTarget: Float!
  dealsClosed: Int!
  quotaAttainmentPercent: Int!
  totalDoorsKnocked: Int!
  leadsPitched: Int!
  notHomeCount: Int!
  notInterestedCount: Int!
  doNotKnockCount: Int!
  penetrationRate: Float!
}

type DoNotKnockRecord {
  id: UUID!
  tenantId: UUID!
  territoryId: UUID
  territory: Territory
  address: String!
  lat: Float
  lng: Float
  reason: String
  expiresAt: DateTime
  createdAt: DateTime!
}

type Commission {
  id: UUID!
  salesRepId: UUID!
  jobId: UUID
  amount: Float!
  isClawedBack: Boolean
  salesRep: User
}

type ContactLog {
  id: UUID!
  customerId: UUID!
  channel: String!
  direction: String!
  summary: String
  user: User
}

type InternalNote {
  id: UUID!
  author: User
  createdAt: DateTime!
}

type Course {
  id: UUID!
  name: String!
  description: String
}

type Certification {
  id: UUID!
  userId: UUID!
  courseId: UUID!
  course: Course
  completedAt: DateTime
  expiresAt: DateTime
  status: String
}

type ChecklistItem {
  id: UUID!
  taskId: UUID!
  description: String!
  isCompleted: Boolean
}

type Document {
  id: UUID!
  taskId: UUID
  documentType: String!
  filePath: String!
}

type OnboardingTask {
  id: UUID!
  userId: UUID!
  title: String!
  status: String!
  checklist: [ChecklistItem]
  documents: [Document]
}

type LeaderboardEntry {
  name: String!
  count: Int
  revenue: Float
}

type AnalyticsDashboard {
  mrr: Float
  arr: Float
  totalCommissions: Float
  totalRevenue: Float
  activeContractsCount: Int
  techLeaderboard: [LeaderboardEntry]
  salesLeaderboard: [LeaderboardEntry]
}

type Invoice {
  id: UUID!
  jobId: UUID!
  totalAmount: Float!
  status: String!
  job: Job
  createdAt: DateTime!
}

type Quote {
  id: UUID!
  customerId: UUID!
  propertyId: UUID!
  totalAmount: Float!
  status: String!
  customer: Customer
  property: Property
  createdAt: DateTime!
}

type Payment {
  id: UUID!
  invoiceId: UUID
  customerId: UUID!
  amount: Float!
  method: String!
  status: String!
  externalTransactionId: String
}

type FinancialReport {
  mrr: Float
  arr: Float
  totalCommissions: Float
  activeContractsCount: Int
  outstandingInvoices: [Invoice]
}

type DispatchResponse {
  message: String
  technician: Technician
  job: Job
  distance: Float
}

type ServiceAgreement {
  id: UUID!
  tenantId: UUID!
  customerId: UUID!
  propertyId: UUID!
  status: String!
  cadence: String!
  recurringAmount: Float!
  startDate: DateTime!
  pdfUrl: String
  signatureSvg: String
  signedAt: DateTime
  contractId: UUID
  createdAt: DateTime!
}
type AuditLog {
  id: UUID!
  tenantId: UUID!
  actorId: UUID
  actorRole: String
  action: String!
  entityType: String!
  entityId: UUID!
  oldValues: JSON
  newValues: JSON
  ipAddress: String
  createdAt: DateTime!
}

type SurveyResponse {
  id: UUID!
  npsScore: Int
  comments: String
  respondedAt: DateTime!
}

type Survey {
  id: UUID!
  customerId: UUID!
  customer: Customer
  jobId: UUID
  technicianId: UUID
  status: String!
  sentAt: DateTime!
  expiresAt: DateTime
  response: SurveyResponse
}

type NpsDashboard {
  npsScore: Int!
  avgScore: Float!
  total: Int!
  promoters: Int!
  passives: Int!
  detractors: Int!
}

type BookingSlot {
  time: String!
  available: Boolean!
}

type CalendarEvent {
  id: String!
  title: String!
  start: DateTime
  end: DateTime
  status: String!
  color: String!
}

type JobPage { items: [Job!]! hasMore: Boolean! nextCursor: String limit: Int! }
type CalendarPage { items: [CalendarEvent!]! hasMore: Boolean! nextCursor: String limit: Int! }

type Query {
  bookingSlots(date: String!): [BookingSlot!]!
  auditLogs(entityId: UUID): [AuditLog!]!
  jobs(status: JobStatus, limit: Int, cursor: String, from: DateTime, through: DateTime): [Job!]! @deprecated(reason: "Use jobsPage for pagination metadata")
  jobsPage(status: JobStatus, limit: Int, cursor: String, customerId: UUID, technicianId: UUID, activeOnly: Boolean, from: DateTime, through: DateTime): JobPage!
  jobsCalendar(customerId: UUID, limit: Int, cursor: String, from: DateTime, through: DateTime): [CalendarEvent!]! @deprecated(reason: "Use jobsCalendarPage for pagination metadata")
  jobsCalendarPage(customerId: UUID, limit: Int, cursor: String, from: DateTime, through: DateTime): CalendarPage!
  jobSignature(id: UUID!): JSON!
  serviceContracts(customerId: UUID): [ServiceContract!]!
  commissions(salesRepId: UUID): [Commission!]!
  customers: [Customer!]!
  customer(id: UUID!): Customer
  canvassPins: [CanvassPin!]!
  technicians: [Technician!]!
  technicianSchedule(id: UUID!, limit: Int, cursor: String, from: DateTime, through: DateTime): [Job!]!
  staffDirectory: [User!]!
  trainingCourses: [Course!]!
  onboardingTasks(userId: UUID!): [OnboardingTask!]!
  analyticsDashboard: AnalyticsDashboard!
  invoices: [Invoice!]!
  quotes: [Quote!]!
  laborCostAnalytics: [LaborCostAnalytics!]!
  financialReport: FinancialReport!
  serviceAgreement(id: UUID!): ServiceAgreement

  # Marketing
  campaigns: [Campaign!]!
  campaign(id: UUID!): Campaign

  # Inventory & Chemical
  inventoryItems: [InventoryItem!]!
  inventoryItem(id: UUID!): InventoryItem
  purchaseOrders: [PurchaseOrder!]!
  chemicalLogs(jobId: UUID, technicianId: UUID): [ChemicalApplicationLog!]!
  epaReport(startDate: DateTime, endDate: DateTime, chemicalName: String): EpaReport!

  # Sales Territories & DNK
  territories: [Territory!]!
  territory(id: UUID!): Territory
  territoryAnalytics(id: UUID!): TerritoryAnalytics!
  doNotKnockRecords: [DoNotKnockRecord!]!

  # Live Chat & Communications
  chatConversations(status: String, customerId: UUID, assignedCsrId: UUID): [ChatConversation!]!
  chatConversation(id: UUID!): ChatConversation
  cannedResponses: [CannedResponse!]!

  # AI Pest Risk Scoring & Heatmap
  propertyPestRisk(propertyId: UUID!): PestRiskPrediction!
  pestRiskHeatmap: [PestRiskHeatmapPoint!]!
  pestRiskClimate(lat: Float, lng: Float): ClimateData!

  # Surveys & NPS
  surveys: [Survey!]!
  npsDashboard: NpsDashboard!

  # Reporting
  generateReportUrl(type: String!, format: String!): String!
}


type Campaign {
  id: UUID!
  tenantId: UUID!
  name: String!
  status: String!
  budget: Float
  startDate: DateTime
  endDate: DateTime
  createdAt: DateTime!
  updatedAt: DateTime!
}

type AutomatedFollowup {
  id: UUID!
  tenantId: UUID!
  customerId: UUID!
  campaignId: UUID
  sequenceType: String!
  scheduledDate: DateTime!
  sentStatus: String!
  createdAt: DateTime!
  updatedAt: DateTime!
}

type InventoryItem {
  id: UUID!
  tenantId: UUID!
  name: String!
  sku: String!
  quantity: Int!
  minimumThreshold: Int!
  unitCost: Float
  location: String
  createdAt: DateTime!
  updatedAt: DateTime!
}

type PurchaseOrder {
  id: UUID!
  tenantId: UUID!
  itemId: UUID!
  item: InventoryItem
  quantity: Int!
  status: String!
  expectedDeliveryDate: DateTime
  createdAt: DateTime!
  updatedAt: DateTime!
}

type ChemicalApplicationLog {
  id: UUID!
  jobId: UUID!
  technicianId: UUID!
  chemicalName: String!
  epaRegistrationNo: String
  inventoryItemId: UUID
  quantityUsed: Float!
  unit: String!
  targetPests: JSON
  weatherConditions: JSON
  appliedAt: DateTime!
  photoUrl: String
  job: Job
  technician: Technician
  inventoryItem: InventoryItem
}

type EpaUsageSummary {
  chemicalName: String!
  epaRegistrationNo: String
  totalQuantity: Float!
  unit: String!
  applicationCount: Int!
  targetPests: [String!]!
}

type EpaReport {
  totalApplications: Int!
  summary: [EpaUsageSummary!]!
  records: [ChemicalApplicationLog!]!
}

type ChemicalApplicationResponse {
  success: Boolean!
  log: ChemicalApplicationLog!
  inventoryUpdated: Boolean!
  lowStockWarning: Boolean!
  purchaseOrderDrafted: PurchaseOrder
}

type Mutation {
  createBooking(tenantId: UUID!, customerId: UUID!, propertyId: UUID!, date: String!, time: String!, notes: String): Job!
  createJob(tenantId: UUID!, customerId: UUID!, propertyId: UUID!, scheduledStart: DateTime): Job!
  updateJobStatus(id: UUID!, status: JobStatus!): Job!
  clockInJob(id: UUID!): Job!
  clockOutJob(id: UUID!): Job!
  recordJobSignature(id: UUID!, signatureDataUrl: String!, capturedAt: String): JSON!
  createCanvassPin(salesRepId: UUID!, lat: Float!, lng: Float!, status: String!): CanvassPin!
  logContact(customerId: UUID!, channel: String!, direction: String!, summary: String): ContactLog!
  updateTechnicianLocation(id: UUID!, lat: Float!, lng: Float!): Technician!
  assignCertification(userId: UUID!, courseId: UUID!, expiresAt: DateTime): Certification!
  createInvoice(jobId: UUID!, totalAmount: Float!): Invoice!
  markInvoicePaid(id: UUID!): Invoice!
  createQuote(customerId: UUID!, propertyId: UUID!, totalAmount: Float!): Quote!
  acceptQuote(id: UUID!): Quote!
  recordPayment(invoiceId: UUID, customerId: UUID!, amount: Float!, method: String!): Payment!
  triggerErpSync(provider: String!, resourceId: String!, resourceType: String!, payload: JSON): JSON
  optimizeRoute(jobIds: [UUID!]!, startLat: Float, startLng: Float): [Job!]!
  emergencyDispatch(propertyId: UUID!, jobId: UUID!): DispatchResponse!
  generateAgreement(tenantId: UUID!, customerId: UUID!, propertyId: UUID!, cadence: String!, recurringAmount: Float!, startDate: DateTime!): ServiceAgreement!
  signAgreement(id: UUID!, signatureSvg: String!): ServiceAgreement!

  # Marketing
  createCampaign(name: String!, budget: Float, startDate: DateTime, endDate: DateTime): Campaign!
  
  # Inventory & Chemical
  createInventoryItem(name: String!, sku: String!, quantity: Int, minimumThreshold: Int, unitCost: Float, location: String): InventoryItem!
  updateInventoryQuantity(id: UUID!, quantityDelta: Int!): InventoryItem!
  createPurchaseOrder(itemId: UUID!, quantity: Int!, expectedDeliveryDate: DateTime): PurchaseOrder!
  recordChemicalApplication(
    jobId: UUID!
    technicianId: UUID!
    chemicalName: String!
    quantityUsed: Float!
    unit: String!
    epaRegistrationNo: String
    inventoryItemId: UUID
    targetPests: JSON
    weatherConditions: JSON
    photoUrl: String
  ): ChemicalApplicationResponse!

  # Sales Territories & DNK
  createTerritory(
    name: String!
    description: String
    assignedRepId: UUID
    color: String
    polygonCoordinates: JSON!
    quotaTarget: Float
  ): Territory!
  updateTerritory(
    id: UUID!
    name: String
    description: String
    assignedRepId: UUID
    color: String
    polygonCoordinates: JSON
    quotaTarget: Float
    isActive: Boolean
  ): Territory!
  deleteTerritory(id: UUID!): Boolean!
  createDoNotKnock(
    address: String!
    lat: Float
    lng: Float
    reason: String
    territoryId: UUID
    expiresAt: DateTime
  ): DoNotKnockRecord!
  deleteDoNotKnock(id: UUID!): Boolean!

  # Live Chat & Communications
  createChatConversation(customerId: UUID!, subject: String, initialMessage: String, senderType: String, senderName: String): ChatConversation!
  sendChatMessage(conversationId: UUID!, senderType: String, senderId: UUID, senderName: String, messageText: String!): ChatMessage!
  updateChatConversationStatus(id: UUID!, status: String, assignedCsrId: UUID): ChatConversation!
  createCannedResponse(shortcut: String!, title: String!, category: String, content: String!): CannedResponse!

  # AI Pest Risk Scoring
  recalculatePestRisks: RecalculatePestRisksResponse!

  # Surveys & NPS
  createSurvey(tenantId: UUID!, customerId: UUID!, jobId: UUID, technicianId: UUID): Survey!
  submitSurveyResponse(surveyId: UUID!, npsScore: Int!, comments: String): SurveyResponse!
}

type ChatConversation {
  id: UUID!
  tenantId: UUID!
  customerId: UUID!
  assignedCsrId: UUID
  status: String!
  subject: String
  lastMessageAt: DateTime
  createdAt: DateTime!
  updatedAt: DateTime!
  customer: Customer
  assignedCsr: User
  messages: [ChatMessage!]
  unreadCount: Int
}

type ChatMessage {
  id: UUID!
  tenantId: UUID!
  conversationId: UUID!
  senderType: String!
  senderId: UUID
  senderName: String
  messageText: String!
  isRead: Boolean!
  createdAt: DateTime!
}

type CannedResponse {
  id: UUID!
  tenantId: UUID!
  shortcut: String!
  title: String!
  category: String!
  content: String!
  createdAt: DateTime!
}

type PestRiskPredictionFactors {
  daysSinceLastTreatment: Int!
  lastChemicalUsed: String!
  weatherConditionSummary: String!
  propertyVulnerability: String!
  temperature: Float
  humidity: Float
  precipitation: Float
  windSpeed: Float
  climateSource: String
}

type ClimateData {
  latitude: Float!
  longitude: Float!
  temperature: Float!
  temperatureUnit: String!
  relativeHumidity: Float!
  precipitation: Float!
  windSpeed: Float!
  weatherCode: Int!
  conditionSummary: String!
  pestActivityImpact: String!
  source: String!
  cached: Boolean!
}

type PestRiskPrediction {
  propertyId: UUID!
  address: String!
  lat: Float!
  lng: Float!
  overallRiskScore: Int!
  riskLevel: String!
  primaryTargetPest: String!
  resurgenceProbability: Float!
  daysToProjectedResurgence: Int!
  weatherRiskFactor: Float!
  chemicalDecayFactor: Float!
  seasonalVector: String!
  recommendedTreatment: String!
  upsellRecommendation: String
  factors: PestRiskPredictionFactors!
}

type PestRiskHeatmapPoint {
  propertyId: UUID!
  address: String!
  lat: Float!
  lng: Float!
  overallRiskScore: Int!
  riskLevel: String!
  primaryTargetPest: String!
  resurgenceProbability: Float!
  daysToProjectedResurgence: Int!
  recommendedTreatment: String!
  upsellRecommendation: String
}

type RecalculatePestRisksResponse {
  success: Boolean!
  count: Int!
  records: [PestRiskHeatmapPoint!]!
}

type LaborCostAnalytics {
  technician: String!
  totalOnSiteMinutes: Int!
  totalDriveMinutes: Int!
  jobsCount: Int!
}

scalar CallbackJSON

type CallbackCase {
  id: UUID!
  tenant_id: UUID!
  customer_id: UUID!
  property_id: UUID!
  source_job_id: UUID
  contract_id: UUID
  property_address: String
  customer_name: String
  pest_code: String!
  description: String!
  state: String!
  coverage: String!
  coverage_reason: String
  billing_disposition: String
  reported_at: DateTime!
  response_due_at: DateTime!
  resolved_at: DateTime
  resolution_summary: String
  version: Int!
  events: CallbackJSON!
  visits: CallbackJSON!
  attachments: CallbackJSON!
  quote: CallbackJSON
  source_visit: CallbackJSON
}
type CallbackPage { items: [CallbackCase!]! }
extend type Query {
  callbacks(state: String, customer_id: UUID, job_id: UUID, limit: Int, offset: Int): CallbackPage!
  callback(id: UUID!): CallbackCase!
  callbackOptions: CallbackJSON!
  callbackSettings: CallbackJSON!
  warrantyPolicies: CallbackJSON!
  callbackReport(from: DateTime): CallbackJSON!
}
extend type Mutation {
  createCallback(input: CallbackJSON!): CallbackCase!
  updateCallback(action: String!, input: CallbackJSON!): CallbackCase!
  createWarrantyPolicy(input: CallbackJSON!): CallbackJSON!
  assignWarrantyPolicy(input: CallbackJSON!): CallbackJSON!
  setCallbacksEnabled(enabled: Boolean!): CallbackJSON!
}

extend type Query {
  playbookRuns(job_id: UUID, property_id: UUID, state: String): CallbackJSON!
  playbookRun(id: UUID!): CallbackJSON!
  playbookSettings: CallbackJSON!
  playbookOptions: CallbackJSON!
  profitabilityRollup: CallbackJSON!
  commercialAccountSummary(id: UUID!): CallbackJSON!
  catalogComplianceSummary: CallbackJSON!
  inventoryBarcodeLookup(barcode: String!): JSON!
  inventoryScanHistory(job_id: UUID, limit: Int): JSON!
  pricingRules(include_inactive: Boolean): JSON!
  pricingMarginAnalytics: JSON!
  fleetVehicles(status: String): JSON!
  fleetMaintenanceLogs(vehicle_id: UUID): JSON!
  fleetDashboard: JSON!
  triageArticles: JSON!
  triageSessions: JSON!
  voipDialerConfig: JSON!
  voipCalls(customer_id: UUID): JSON!
  offlineMapPacks: JSON!
  offlineRouteBundle(technician_id: UUID, route_date: Date): JSON!
}

extend type Mutation {
  playbookCommand(action: String!, input: CallbackJSON!): CallbackJSON!
  inventoryScanCommand(action: String!, input: JSON!): JSON!
  pricingCommand(action: String!, input: JSON!): JSON!
  fleetCommand(action: String!, input: JSON!): JSON!
  triageCommand(action: String!, input: JSON!): JSON!
  voipCommand(action: String!, input: JSON!): JSON!
  offlineSyncCommand(action: String!, input: JSON!): JSON!
  rescheduleBooking(jobId: UUID!, date: String!, time: String!): JSON!
  cancelBooking(jobId: UUID!): JSON!
}

extend type Query {
  "Feature #27: safety checklist templates (staff may set include_inactive)."
  safetyChecklists(include_inactive: Boolean): CallbackJSON!
  "What a job needs before it can start, for the catalog products the technician will apply."
  safetyRequirements(job_id: UUID!, product_ids: [UUID!]): CallbackJSON!
  "Safety log audit export (staff)."
  safetyLogs(from: String, to: String, job_id: UUID, technician_id: UUID, limit: Int, offset: Int): CallbackJSON!
  "One safety log with its PPE photo."
  safetyLog(id: UUID!): CallbackJSON!
  "Safety compliance dashboard numbers (staff)."
  safetySummary(from: String, to: String): CallbackJSON!
}

extend type Mutation {
  "Create (no id) or update (with id) a safety checklist template. Managers only."
  saveSafetyChecklist(input: CallbackJSON!): CallbackJSON!
  "Record the pre-job safety log: product_ids, responses, ppe_photo_data_url, notes."
  submitSafetyLog(job_id: UUID!, input: CallbackJSON!): CallbackJSON!
}

extend type Query {
  "Feature #24: visits that active recurring contracts will produce but nobody has booked yet. Range of at most 62 days."
  projectedVisits(from: String!, through: String!, customer_id: UUID): CallbackJSON!
  "Feature #24: the tenant's visit reminder switches and last-7-day counts (managers)."
  visitReminderSettings: CallbackJSON!
}

extend type Mutation {
  "Feature #24: switch reminder_48h, reminder_same_day and completed_notice on or off (managers)."
  saveVisitReminderSettings(input: CallbackJSON!): CallbackJSON!
}

`;
