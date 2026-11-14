// Мок сгенерированного клиента @rasrochka/api-client для тестов экранов:
// функции SDK отдают то же, что настоящий Hey API при throwOnError: false —
// { data, error, response }. Подключение в тесте:
//   vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));
import { vi } from "vitest";

export const configureApiClient = vi.fn();
export * from "../../../../packages/api-client/src/errors";
// Поток событий — настоящий: без потока кабинет просто опрашивает (fetch в тестах свой).
export { parseFrames, startLiveStream } from "../../../../packages/api-client/src/live-stream";
// Логика сессии — настоящая (не мок): её и проверяют экраны входа и выхода.
export { createSessionController, signsOut } from "../../../../packages/api-client/src/session";
export const startOtp = vi.fn();
export const verifyOtp = vi.fn();
export const refreshSession = vi.fn();
export const logout = vi.fn();
export const switchOrg = vi.fn();
export const registerOrg = vi.fn();
export const getMe = vi.fn();
export const adminPeopleSearch = vi.fn();
export const adminGetPerson = vi.fn();
export const adminModerationQueue = vi.fn();
export const adminModerateProduct = vi.fn();
export const adminModerateLogo = vi.fn();
export const adminSetOrgShowcase = vi.fn();
// Журнал отправок, SMS по магазинам и праздники (E1.7, D-134).
export const adminNotifications = vi.fn();
export const adminSmsUsage = vi.fn();
export const adminHolidays = vi.fn();
export const adminAddHoliday = vi.fn();
export const adminRemoveHoliday = vi.fn();
export const getOrgReminderSms = vi.fn();
export const setOrgReminderSms = vi.fn();
// Онлайн-оплата магазина (D-135).
export const getOrgOnlinePay = vi.fn();
export const setOrgOnlinePay = vi.fn();
export const disableOrgOnlinePay = vi.fn();
export const setContractDelinquency = vi.fn();
export const getContractReminder = vi.fn();
export const logContractReminder = vi.fn();
export const getMeQueryKey = () => [{ _id: "getMe", baseUrl: "http://localhost" }];
export const listTariffs = vi.fn();
export const getTariff = vi.fn();
export const createTariff = vi.fn();
export const updateTariff = vi.fn();
export const listTariffsQueryKey = () => [{ _id: "listTariffs", baseUrl: "http://localhost" }];
export const getTariffQueryKey = (options: { path: { id: string } }) => [
  { _id: "getTariff", baseUrl: "http://localhost", path: options.path },
];
export const listProducts = vi.fn();
export const listOrgProductRequests = vi.fn();
export const getOrgProductRequestsSummary = vi.fn();
export const setOrgProductRequestStatus = vi.fn();
export const listProductCategories = vi.fn();
export const listProductCategoriesQueryKey = () => [
  { _id: "listProductCategories", baseUrl: "http://localhost" },
];
export const getProduct = vi.fn();
export const createProduct = vi.fn();
export const updateProduct = vi.fn();
export const archiveProduct = vi.fn();
export const restoreProduct = vi.fn();
export const bulkProducts = vi.fn();
export const addProductPhoto = vi.fn();
export const listClientDocuments = vi.fn();
export const addClientDocument = vi.fn();
export const viewClientDocument = vi.fn();
export const deleteClientDocument = vi.fn();
export const deleteProductPhoto = vi.fn();
export const orderProductPhotos = vi.fn();
export const getProductQueryKey = (options: { path: { id: string } }) => [
  { _id: "getProduct", baseUrl: "http://localhost", path: options.path },
];
export const productsTemplate = vi.fn();
export const exportProducts = vi.fn();
export const exportCashMonth = vi.fn();
export const issuePayoffCertificate = vi.fn();
export const checkPayoffCertificate = vi.fn();
export const lookupProducts = vi.fn();
export const listImports = vi.fn();
export const uploadImport = vi.fn();
export const getImport = vi.fn();
export const mapImport = vi.fn();
export const applyImport = vi.fn();
export const undoImport = vi.fn();
export const importErrorsFile = vi.fn();
export const getImportQueryKey = (options: { path: { id: string } }) => [
  { _id: "getImport", baseUrl: "http://localhost", path: options.path },
];
export const listImportsQueryKey = () => [{ _id: "listImports", baseUrl: "http://localhost" }];
// Перенос из тетради (E2.5).
export const checkClientImport = vi.fn();
export const runClientImport = vi.fn();
export const clientImportTemplate = vi.fn();
export const listClientImports = vi.fn();
export const listClientImportsQueryKey = () => [
  { _id: "listClientImports", baseUrl: "http://localhost" },
];
export const createPhotoLink = vi.fn();
export const revokePhotoLink = vi.fn();
export const photoLinkInfo = vi.fn();
export const photoLinkUpload = vi.fn();
export const listTariffProducts = vi.fn();
export const setTariffProducts = vi.fn();
export const verifySecondStep = vi.fn();
export const secondStepDemoCode = vi.fn();
export const demoLogin = vi.fn();
export const adminOverview = vi.fn();
export const adminListOrgs = vi.fn();
export const adminGetOrg = vi.fn();
export const adminGetOrgQueryKey = (options: { path: { id: string } }) => [
  { _id: "adminGetOrg", baseUrl: "http://localhost", path: options.path },
];
export const adminReviewOrg = vi.fn();
export const adminAudit = vi.fn();
export const lookupPerson = vi.fn();
export const listClients = vi.fn();
export const getClient = vi.fn();
export const getClientQueryKey = (options: { path: { personId: string } }) => [
  { _id: "getClient", baseUrl: "http://localhost", path: options.path },
];
export const createClient = vi.fn();
export const linkClient = vi.fn();
export const scanClientQr = vi.fn();
export const revealClientPassport = vi.fn();
export const updateClientNote = vi.fn();
export const setClientWhatsapp = vi.fn();
export const setOrgWhatsapp = vi.fn();
export const setOrgCity = vi.fn();
export const getOrgShowcase = vi.fn();
export const getOrgShowcaseQueryKey = () => [
  { _id: "getOrgShowcase", baseUrl: "http://localhost" },
];
export const setOrgLogo = vi.fn();
export const deleteOrgLogo = vi.fn();
export const getOrgContacts = vi.fn();
export const getOrgContactsQueryKey = () => [
  { _id: "getOrgContacts", baseUrl: "http://localhost" },
];
// Договоры (E1.4).
export const listContracts = vi.fn();
export const getContract = vi.fn();
export const createContractDraft = vi.fn();
export const updateContractDraft = vi.fn();
export const setContractGuarantor = vi.fn();
export const removeContractGuarantor = vi.fn();
export const markContractGoodsInspected = vi.fn();
export const startContractSigning = vi.fn();
export const startContractConfirm = vi.fn();
export const verifyContractConfirm = vi.fn();
export const signContractOnPaper = vi.fn();
export const activateContract = vi.fn();
export const cancelContract = vi.fn();
export const getContractDocumentLink = vi.fn();
// Операции над договором (E1.9).
export const previewContractOperation = vi.fn();
export const earlyPayoffContract = vi.fn();
export const forgiveContractDebt = vi.fn();
export const returnContractGoods = vi.fn();
export const getContractQueryKey = (options: { path: { id: string } }) => [
  { _id: "getContract", baseUrl: "http://localhost", path: options.path },
];
// Платежи и касса (E1.5).
export const getToday = vi.fn();
export const getCollections = vi.fn();
export const getCashDay = vi.fn();
export const listContractPayments = vi.fn();
export const acceptPayment = vi.fn();
export const reversePayment = vi.fn();
export const listOrgMembers = vi.fn();
// «Сотрудники» (E1.8). Приглашений по умолчанию нет — экраны открываются как раньше.
export const listMyInvites = vi.fn(() =>
  Promise.resolve({
    data: { items: [] },
    error: undefined,
    response: new Response("{}", { status: 200 }),
  }),
);
export const acceptInvite = vi.fn();
export const declineInvite = vi.fn();
export const listStaff = vi.fn();
export const inviteStaff = vi.fn();
export const revokeStaffInvite = vi.fn();
export const setStaffRole = vi.fn();
export const disableStaff = vi.fn();
// История с согласия (E2.1, D-119): по умолчанию паспорт не вводили — блок в карточке
// клиента молчит, не мешая остальным сценариям карточки.
const NO_HISTORY = {
  status: "none",
  requestId: null,
  expiresAt: null,
  approvedAt: null,
  hasApp: false,
  passportEntered: false,
  canAsk: false,
  leftToday: 30,
};
const ok = (data: unknown) =>
  Promise.resolve({ data, error: undefined, response: new Response(JSON.stringify(data)) });
export const getClientHistoryState = vi.fn(() => ok(NO_HISTORY));
export const getClientHistorySummary = vi.fn();
export const requestClientHistory = vi.fn();
export const getClientHistoryStateQueryKey = (options: { path: { personId: string } }) => [
  { _id: "getClientHistoryState", baseUrl: "http://localhost", path: options.path },
];
export const getClientHistorySummaryQueryKey = (options: { path: { personId: string } }) => [
  { _id: "getClientHistorySummary", baseUrl: "http://localhost", path: options.path },
];
