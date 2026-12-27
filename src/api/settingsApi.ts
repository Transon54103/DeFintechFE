import type {
  ApiResponse,
  DeCheckRuleItem,
  DeCheckSetting,
  LoanContractConfig,
  SystemNodeDefinition,
  UpdateSettingRequest,
} from '../types/api';
import { httpClient } from './httpClient';
import {
  isMatrixDictionaryString,
  normalizeMatrixJsonString,
} from '../features/settings/matrixEngine';

export const SYSTEM_NODE_DESCRIPTIONS: Record<string, SystemNodeDefinition> = {
  CheckScoreCIC: {
    nodeName: 'CheckScoreCIC',
    title: 'Kiểm tra Điểm tín dụng CIC',
    description:
      'Nếu loan.cicScore < MinCICScore thì trả về REJECT, ngược lại PASS.',
    requiredKeys: [
      {
        key: 'MinCICScore',
        parseType: 'int.Parse(rules["MinCICScore"])',
        example: '650',
        note: 'Bắt buộc. Chuỗi số nguyên hợp lệ.',
      },
    ],
  },
  CheckDeDup: {
    nodeName: 'CheckDeDup',
    title: 'Kiểm tra Trùng lặp hồ sơ (DeDup)',
    description:
      'Kiểm tra trùng FullName với các đơn đã hoàn tất (Status = 2, khác Request_Id).',
    requiredKeys: [],
  },
  CheckMatrixLoanPackage: {
    nodeName: 'CheckMatrixLoanPackage',
    title: 'Đối chiếu Ma trận Gói vay',
    description:
      'Đối chiếu tổ hợp (CICScore, LoanAmount, Term) với ma trận gói vay.',
    requiredKeys: [
      {
        key: 'LoanPackage',
        parseType:
          'JsonSerializer.Deserialize<Dictionary<string, string>>(rules["LoanPackage"])',
        example: '{"500_600,5000000_20000000":"3,6,12"}',
        note: 'Bắt buộc. Chuỗi JSON của Dictionary<string, string>.',
      },
    ],
  },
};

export function parseDeCheckFlowSetting(settingValue?: string | null): string[] {
  if (!settingValue || !settingValue.trim()) return [];
  const parsed = JSON.parse(settingValue);
  if (!Array.isArray(parsed)) {
    throw new Error('DeCheckFlow phải là mảng string[].');
  }
  return parsed.map((n) => String(n).trim()).filter(Boolean);
}

export function parseDeCheckRuleConfigSetting(
  settingValue?: string | null
): DeCheckRuleItem[] {
  if (!settingValue || !settingValue.trim()) return [];
  const parsed = JSON.parse(settingValue);
  if (!Array.isArray(parsed)) {
    throw new Error('DeCheckRuleConfig phải là mảng rule.');
  }
  return parsed.map((item: Record<string, unknown>) => {
    const nodeName = String(item.NodeName ?? item.nodeName ?? '').trim();
    const rawRules = (item.Rules ?? item.rules ?? {}) as Record<string, unknown>;
    const rules: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawRules)) {
      rules[k] = v === null || v === undefined ? '' : String(v);
    }
    return { NodeName: nodeName, Rules: rules };
  });
}

export function validateDeCheckFlowNodes(
  nodes: string[],
  registeredNodes: string[]
): string | null {
  if (!nodes || nodes.length === 0) {
    return 'DeCheckFlow phải là mảng tên node, không được rỗng.';
  }
  if (registeredNodes.length > 0) {
    const allowedSet = new Set(registeredNodes.map((n) => n.toLowerCase()));
    const unknown = nodes.filter((n) => !allowedSet.has(n.toLowerCase()));
    if (unknown.length > 0) {
      return `Flow chứa node chưa đăng ký trong hệ thống: ${unknown.join(', ')}`;
    }
  }
  return null;
}

export function buildUpdateFlowPayload(nodes: string[]): UpdateSettingRequest {
  return {
    settingValue: JSON.stringify(nodes.map((n) => n.trim()).filter(Boolean)),
  };
}

export function buildUpdateRuleConfigPayload(
  items: DeCheckRuleItem[]
): UpdateSettingRequest {
  const normalized: DeCheckRuleItem[] = items.map((item) => {
    const cleanRules: Record<string, string> = {};
    for (const [k, v] of Object.entries(item.Rules ?? {})) {
      const cleanKey = k.trim();
      if (!cleanKey) continue;
      if (isMatrixDictionaryString(v)) {
        cleanRules[cleanKey] = normalizeMatrixJsonString(v);
      } else {
        cleanRules[cleanKey] = v;
      }
    }
    return {
      NodeName: item.NodeName.trim(),
      Rules: cleanRules,
    };
  });

  return {
    settingValue: JSON.stringify(normalized),
  };
}

export const DEFAULT_LOAN_CONTRACT_CONFIG: LoanContractConfig = {
  LenderName: 'CÔNG TY CỔ PHẦN CÔNG NGHỆ TÀI CHÍNH DE FINTECH',
  LenderTaxCode: '0109999999',
  LenderAddress: 'Tầng 10, Tòa nhà Fintech, Quận Cầu Giấy, Hà Nội',
  LenderRepresentative: 'Nguyễn Văn Đại Diện',
  LenderRepresentativeTitle: 'Giám đốc',
  DefaultAnnualInterestRate: 18.0,
  LatePenaltyRatePercent: 150.0,
  TemplateVersion: 'v1',
  ContractCity: 'Hà Nội',
};

export function parseLoanContractConfigSetting(
  settingValue?: string | null
): { config: LoanContractConfig; exists: boolean } {
  if (!settingValue || !settingValue.trim()) {
    return { config: { ...DEFAULT_LOAN_CONTRACT_CONFIG }, exists: false };
  }
  const parsed = JSON.parse(settingValue) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('LoanContractConfig phải là JSON Object.');
  }

  const pickStr = (pascal: string, camel: string, fallback: string) => {
    const val = parsed[pascal] ?? parsed[camel];
    return typeof val === 'string' ? val : fallback;
  };
  const pickNum = (pascal: string, camel: string, fallback: number) => {
    const val = parsed[pascal] ?? parsed[camel];
    const num = Number(val);
    return val !== undefined && val !== null && val !== '' && !Number.isNaN(num)
      ? num
      : fallback;
  };

  return {
    exists: true,
    config: {
      LenderName: pickStr(
        'LenderName',
        'lenderName',
        DEFAULT_LOAN_CONTRACT_CONFIG.LenderName
      ),
      LenderTaxCode: pickStr('LenderTaxCode', 'lenderTaxCode', ''),
      LenderAddress: pickStr('LenderAddress', 'lenderAddress', ''),
      LenderRepresentative: pickStr(
        'LenderRepresentative',
        'lenderRepresentative',
        ''
      ),
      LenderRepresentativeTitle: pickStr(
        'LenderRepresentativeTitle',
        'lenderRepresentativeTitle',
        ''
      ),
      DefaultAnnualInterestRate: pickNum(
        'DefaultAnnualInterestRate',
        'defaultAnnualInterestRate',
        DEFAULT_LOAN_CONTRACT_CONFIG.DefaultAnnualInterestRate
      ),
      LatePenaltyRatePercent: pickNum(
        'LatePenaltyRatePercent',
        'latePenaltyRatePercent',
        DEFAULT_LOAN_CONTRACT_CONFIG.LatePenaltyRatePercent
      ),
      TemplateVersion: pickStr(
        'TemplateVersion',
        'templateVersion',
        DEFAULT_LOAN_CONTRACT_CONFIG.TemplateVersion
      ),
      ContractCity: pickStr('ContractCity', 'contractCity', ''),
    },
  };
}

export type LoanContractConfigErrors = Partial<
  Record<keyof LoanContractConfig, string>
>;

export function validateLoanContractConfig(
  config: LoanContractConfig
): LoanContractConfigErrors {
  const errors: LoanContractConfigErrors = {};
  if (!config.LenderName.trim()) {
    errors.LenderName = 'Tên pháp nhân bên cho vay không được để trống.';
  }
  if (
    !Number.isFinite(config.DefaultAnnualInterestRate) ||
    config.DefaultAnnualInterestRate < 0 ||
    config.DefaultAnnualInterestRate > 100
  ) {
    errors.DefaultAnnualInterestRate =
      'Lãi suất mặc định phải nằm trong khoảng từ 0 đến 100 (%/năm).';
  }
  if (
    !Number.isFinite(config.LatePenaltyRatePercent) ||
    config.LatePenaltyRatePercent < 0
  ) {
    errors.LatePenaltyRatePercent = 'Tỷ lệ lãi phạt quá hạn không được âm.';
  }
  if (!config.TemplateVersion.trim()) {
    errors.TemplateVersion = 'Mã phiên bản mẫu (TemplateVersion) là bắt buộc.';
  }
  return errors;
}

export function buildUpdateLoanContractConfigPayload(
  config: LoanContractConfig
): UpdateSettingRequest {
  const normalized: LoanContractConfig = {
    LenderName: config.LenderName.trim(),
    LenderTaxCode: config.LenderTaxCode.trim(),
    LenderAddress: config.LenderAddress.trim(),
    LenderRepresentative: config.LenderRepresentative.trim(),
    LenderRepresentativeTitle: config.LenderRepresentativeTitle.trim(),
    DefaultAnnualInterestRate: Number(config.DefaultAnnualInterestRate),
    LatePenaltyRatePercent: Number(config.LatePenaltyRatePercent),
    TemplateVersion: config.TemplateVersion.trim(),
    ContractCity: config.ContractCity.trim(),
  };
  return {
    settingValue: JSON.stringify(normalized),
  };
}

export const settingsApi = {
  getAll(signal?: AbortSignal): Promise<ApiResponse<DeCheckSetting[]>> {
    return httpClient.get<DeCheckSetting[]>('/api/settings', { signal });
  },

  getRegisteredNodes(signal?: AbortSignal): Promise<ApiResponse<string[]>> {
    return httpClient.get<string[]>('/api/settings/nodes', { signal });
  },

  getActiveFlow(signal?: AbortSignal): Promise<ApiResponse<DeCheckSetting>> {
    return httpClient.get<DeCheckSetting>('/api/settings/flow', { signal });
  },

  updateSetting(
    key: 'DeCheckFlow' | 'DeCheckRuleConfig' | 'LoanContractConfig',
    payload: UpdateSettingRequest
  ): Promise<ApiResponse<undefined>> {
    return httpClient.put<undefined>(`/api/settings/${key}`, payload);
  },
};
