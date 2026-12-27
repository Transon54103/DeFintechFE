// ============================================================================
// Canonical API Types & Contracts — DeFintechService (.NET 8 Web API)
// Compatible with tsconfig "erasableSyntaxOnly": true
// ============================================================================

export interface ApiResponse<T = undefined> {
  statusCode: number;
  success: boolean;
  message?: string | null;
  data?: T | null;
}

export interface PaginationRequest {
  pageNumber?: number;
  pageSize?: number;
}

export interface PaginationResponse<T> {
  data: T[];
  totalRecords: number;
  pageNumber: number;
  pageSize: number;
  totalPages?: number;
}

// ----------------------------------------------------------------------------
// Permissions
// ----------------------------------------------------------------------------

export type PermissionCode =
  | 'loan:read'
  | 'loan:write'
  | 'loan:delete'
  | 'settings:read'
  | 'settings:write'
  | 'users:read'
  | 'users:write'
  | 'roles:read'
  | 'roles:write';

// ----------------------------------------------------------------------------
// 1. Auth (/api/auth)
// ----------------------------------------------------------------------------

export interface LoginRequest {
  username: string;
  password: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export interface LoginResponse extends TokenResponse {
  userId: number;
  username: string;
  fullName: string;
  roles: string[];
  permissions: PermissionCode[];
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface LogoutRequest {
  refreshToken: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// ----------------------------------------------------------------------------
// 2. Users (/api/users)
// ----------------------------------------------------------------------------

export interface UserSummary {
  id: number;
  username: string;
  fullName: string;
  isActive: boolean;
  roles: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UserDetail extends UserSummary {
  permissions: PermissionCode[];
}

export interface CreateUserRequest {
  username: string;
  password: string;
  fullName?: string;
  roleIds?: number[];
}

export interface UpdateUserRequest {
  fullName?: string;
  isActive: boolean;
}

export interface AssignUserRolesRequest {
  roleIds: number[];
}

// ----------------------------------------------------------------------------
// 3. Roles & Permissions (/api/roles)
// ----------------------------------------------------------------------------

export interface PermissionItem {
  id: number;
  code: PermissionCode | string;
  description: string;
}

export interface RoleSummary {
  id: number;
  name: string;
  description: string;
}

export interface RoleDetail extends RoleSummary {
  permissions: PermissionItem[];
}

export interface CreateRoleRequest {
  name: string;
  description?: string;
}

export interface UpdateRoleRequest {
  name: string;
  description?: string;
}

export interface AssignRolePermissionsRequest {
  permissionIds: number[];
}

// ----------------------------------------------------------------------------
// 4. Loans (/api/loan)
// ----------------------------------------------------------------------------

export const LoanStatus = {
  Pending: 0,
  Processing: 1,
  Finishing: 2,
} as const;

export type LoanStatusCode = (typeof LoanStatus)[keyof typeof LoanStatus];

export const LOAN_STATUS_META: Record<
  LoanStatusCode,
  { code: LoanStatusCode; key: string; label: string }
> = {
  0: { code: 0, key: 'Pending', label: 'Chờ xử lý' },
  1: { code: 1, key: 'Processing', label: 'Đang xử lý' },
  2: { code: 2, key: 'Finishing', label: 'Hoàn thành' },
};

export type LoanResultCode =
  | 'APPROVE'
  | 'REJECT'
  | 'MANUAL'
  | 'CONTRACT_INT_FAIL'
  | 'ERROR'
  | 'INIT'
  | string;

export const LoanDocType = {
  Selfie: 'SELFIE',
  CccdFront: 'CCCD_FRONT',
  CccdBack: 'CCCD_BACK',
} as const;

export type LoanDocTypeValue = (typeof LoanDocType)[keyof typeof LoanDocType];

export interface LoanDocumentUploadRequestItem {
  docType: LoanDocTypeValue;
  contentType: string;
  fileSize: number;
}

export interface LoanDocumentPresignItem {
  docType: LoanDocTypeValue;
  objectKey: string;
  uploadUrl: string;
  expiresAt: string;
}

export interface LoanDocumentInput {
  docType: LoanDocTypeValue;
  objectKey: string;
  contentType: string;
  fileSize: number;
}

export interface LoanDocumentView {
  docType: LoanDocTypeValue;
  viewUrl: string;
  contentType: string;
  fileSize: number;
}

export interface LoanOrder {
  id: number;
  requestId: string;
  cicScore: number;
  fullName: string;
  loanAmount?: number;
  term?: number;
  status: LoanStatusCode;
  result: LoanResultCode | null;
  created_on: string;
  updated_on: string;
  /** Chỉ trả về từ GET /api/loan/{id} (link viewUrl hết hạn sau 15 phút) */
  documents?: LoanDocumentView[];
}

export interface CreateLoanOrderRequest {
  requestId: string;
  cicScore: number;
  fullName: string;
  loanAmount: number;
  term: number;
  documents?: LoanDocumentInput[];
}

export const ContractPdfStatus = {
  Pending: 'PENDING',
  Generating: 'GENERATING',
  Ready: 'READY',
  Failed: 'FAILED',
} as const;

export type ContractPdfStatusValue =
  (typeof ContractPdfStatus)[keyof typeof ContractPdfStatus];

export interface LoanContract {
  id: number;
  loanOrderId: number;
  contractCode: string;
  fullName: string;
  loanAmount: number;
  term: number;
  interestRate: number;
  templateVersion: string;
  pdfStatus: ContractPdfStatusValue;
  pdfFileSize: number | null;
  pdfSha256: string | null;
  generatedAt: string | null;
  errorMessage: string | null;
  viewUrl: string | null;
  downloadUrl: string | null;
  urlExpiresAt: string | null;
}

export interface GenerateLoanContractRequest {
  forceRegenerate?: boolean;
}

export interface LoanContractConfig {
  LenderName: string;
  LenderTaxCode: string;
  LenderAddress: string;
  LenderRepresentative: string;
  LenderRepresentativeTitle: string;
  DefaultAnnualInterestRate: number;
  LatePenaltyRatePercent: number;
  TemplateVersion: string;
  ContractCity: string;
}

// ----------------------------------------------------------------------------
// 5. Settings (/api/settings)
// ----------------------------------------------------------------------------

export interface DeCheckSetting {
  id: number;
  settingKey:
    | 'DeCheckFlow'
    | 'DeCheckRuleConfig'
    | 'LoanContractConfig'
    | string;
  settingValue: string;
  description: string;
}

export interface DeCheckRuleItem {
  NodeName: string;
  Rules: Record<string, string>;
}

export interface UpdateSettingRequest {
  settingValue: string;
}

export interface SystemNodeDefinition {
  nodeName: string;
  title: string;
  description: string;
  requiredKeys: Array<{
    key: string;
    parseType: string;
    example: string;
    note: string;
  }>;
}

export type ThemeId = 'light' | 'dark';
