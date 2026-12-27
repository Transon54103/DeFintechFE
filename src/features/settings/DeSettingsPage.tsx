import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Loader2,
  Lock,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { DeCheckRuleItem, LoanContractConfig } from '../../types/api';
import {
  DEFAULT_LOAN_CONTRACT_CONFIG,
  buildUpdateRuleConfigPayload,
  parseDeCheckFlowSetting,
  parseDeCheckRuleConfigSetting,
  parseLoanContractConfigSetting,
  settingsApi,
} from '../../api/settingsApi';
import { queryKeys } from '../../api/queryKeys';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { getErrorMessage } from '../../utils/errors';
import type { MatrixTargetBinding } from './matrixEngine';
import { DeCheckFlowEditor } from './DeCheckFlowEditor';
import { DeCheckRuleEditor } from './DeCheckRuleEditor';
import { LoanPackageGenerator } from './LoanPackageGenerator';
import { LoanContractConfigEditor } from './LoanContractConfigEditor';

type DeConfigTab = 'flow' | 'rules' | 'generator' | 'contract';
const DE_TABS_ORDER: DeConfigTab[] = ['flow', 'rules', 'generator', 'contract'];

export const DeSettingsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const canWrite = hasPermission('settings:write');

  const [deTab, setDeTab] = useState<DeConfigTab>('flow');
  const [editorDirty, setEditorDirty] = useState<boolean>(false);
  const tabRefs = useRef<Record<DeConfigTab, HTMLButtonElement | null>>({
    flow: null,
    rules: null,
    generator: null,
    contract: null,
  });

  const { confirmDiscard } = useUnsavedChanges(
    editorDirty && canWrite,
    'Bạn có thay đổi cấu hình DE Check chưa lưu. Chuyển tab sẽ bỏ qua bản nháp hiện tại — bạn có chắc muốn tiếp tục?'
  );

  const [selectedRuleNode, setSelectedRuleNode] =
    useState<string>('CheckScoreCIC');
  const [matrixTargetBinding, setMatrixTargetBinding] = useState<
    MatrixTargetBinding | undefined
  >(undefined);

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.bundle(),
    queryFn: async ({ signal }) => {
      const [settingsRes, nodesRes] = await Promise.all([
        settingsApi.getAll(signal),
        settingsApi.getRegisteredNodes(signal),
      ]);
      const settingsList = settingsRes.data ?? [];
      const flowItem = settingsList.find((s) => s.settingKey === 'DeCheckFlow');
      const rulesItem = settingsList.find(
        (s) => s.settingKey === 'DeCheckRuleConfig'
      );
      const contractItem = settingsList.find(
        (s) => s.settingKey === 'LoanContractConfig'
      );
      const parsedContract = parseLoanContractConfigSetting(
        contractItem?.settingValue
      );
      return {
        flow: parseDeCheckFlowSetting(flowItem?.settingValue),
        ruleConfig: parseDeCheckRuleConfigSetting(rulesItem?.settingValue),
        registeredNodes: nodesRes.data ?? [],
        contractConfig: parsedContract.config,
        contractConfigExists: parsedContract.exists,
      };
    },
  });

  const flow = settingsQuery.data?.flow ?? [];
  const ruleConfig = settingsQuery.data?.ruleConfig ?? [];
  const registeredNodes = settingsQuery.data?.registeredNodes ?? [];
  const contractConfig =
    settingsQuery.data?.contractConfig ?? DEFAULT_LOAN_CONTRACT_CONFIG;
  const contractConfigExists =
    settingsQuery.data?.contractConfigExists ?? false;
  const loading = settingsQuery.isPending || settingsQuery.isFetching;
  const loadError = settingsQuery.error
    ? getErrorMessage(settingsQuery.error, 'Lỗi kết nối /api/settings.')
    : null;

  useEffect(() => {
    if (!settingsQuery.data) return;
    if (settingsQuery.data.flow.length > 0) {
      setSelectedRuleNode((prev) =>
        settingsQuery.data.flow.includes(prev)
          ? prev
          : settingsQuery.data.flow[0]
      );
    } else if (settingsQuery.data.registeredNodes.length > 0) {
      setSelectedRuleNode((prev) =>
        settingsQuery.data.registeredNodes.includes(prev)
          ? prev
          : settingsQuery.data.registeredNodes[0]
      );
    }
  }, [settingsQuery.data]);

  const applyMatrixMutation = useMutation({
    mutationFn: async (params: {
      targetNode: string;
      targetKey: string;
      nextRules: DeCheckRuleItem[];
    }) => {
      const payload = buildUpdateRuleConfigPayload(params.nextRules);
      return settingsApi.updateSetting('DeCheckRuleConfig', payload);
    },
    onSuccess: async (res, params) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      setSelectedRuleNode(params.targetNode);
      setDeTab('rules');
      notify(
        'success',
        res.message ??
          `Đã gán cấu hình Matrix vào ${params.targetNode}.${params.targetKey} và lưu thành công.`
      );
    },
    onError: (err) => {
      notify('error', getErrorMessage(err, 'Không thể lưu cấu hình Matrix.'));
    },
  });

  const switchTab = (nextTab: DeConfigTab): boolean => {
    if (nextTab === deTab) return true;
    if (!confirmDiscard()) return false;
    setEditorDirty(false);
    setDeTab(nextTab);
    return true;
  };

  const handleJumpToNodeRules = (nodeName: string) => {
    if (!confirmDiscard()) return;
    setEditorDirty(false);
    setSelectedRuleNode(nodeName);
    setDeTab('rules');
  };

  const handleOpenMatrixBuilderFromRule = (binding: MatrixTargetBinding) => {
    if (!confirmDiscard()) return;
    setEditorDirty(false);
    setMatrixTargetBinding(binding);
    setDeTab('generator');
  };

  const handleApplyMatrixToNodeRule = (
    targetNode: string,
    targetKey: string,
    cleanJson: string
  ) => {
    if (!canWrite) return;
    const exists = ruleConfig.some((r) => r.NodeName === targetNode);
    const nextRules: DeCheckRuleItem[] = exists
      ? ruleConfig.map((r) =>
          r.NodeName === targetNode
            ? {
                NodeName: targetNode,
                Rules: { ...r.Rules, [targetKey]: cleanJson },
              }
            : r
        )
      : [
          ...ruleConfig,
          { NodeName: targetNode, Rules: { [targetKey]: cleanJson } },
        ];

    applyMatrixMutation.mutate({ targetNode, targetKey, nextRules });
  };

  const handleFlowSaved = (nextFlow: string[]) => {
    setEditorDirty(false);
    queryClient.setQueryData(queryKeys.settings.bundle(), (prev) => {
      if (!prev || typeof prev !== 'object') return prev;
      return {
        ...(prev as NonNullable<typeof settingsQuery.data>),
        flow: nextFlow,
      };
    });
    void queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
  };

  const handleRulesSaved = (nextRules: DeCheckRuleItem[]) => {
    setEditorDirty(false);
    queryClient.setQueryData(queryKeys.settings.bundle(), (prev) => {
      if (!prev || typeof prev !== 'object') return prev;
      return {
        ...(prev as NonNullable<typeof settingsQuery.data>),
        ruleConfig: nextRules,
      };
    });
    void queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
  };

  const handleContractConfigSaved = (nextConfig: LoanContractConfig) => {
    setEditorDirty(false);
    queryClient.setQueryData(queryKeys.settings.bundle(), (prev) => {
      if (!prev || typeof prev !== 'object') return prev;
      return {
        ...(prev as NonNullable<typeof settingsQuery.data>),
        contractConfig: nextConfig,
        contractConfigExists: true,
      };
    });
    void queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    current: DeConfigTab
  ) => {
    const idx = DE_TABS_ORDER.indexOf(current);
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % DE_TABS_ORDER.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + DE_TABS_ORDER.length) % DE_TABS_ORDER.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = DE_TABS_ORDER.length - 1;

    if (nextIdx !== -1) {
      e.preventDefault();
      const nextTab = DE_TABS_ORDER[nextIdx];
      if (switchTab(nextTab)) {
        tabRefs.current[nextTab]?.focus();
      }
    }
  };

  return (
    <div className="vc-section">
      <div className="vc-page-header">
        <div>
          <h1 className="vc-page-title">Cấu hình Thẩm định DE Check</h1>
          <p className="vc-page-desc">
            Quản trị bảng <code>DeCheckSetting</code> qua{' '}
            <code>/api/settings</code>. Mọi thay đổi tự động ghi lịch sử{' '}
            <code>DeCheckSettingHistory</code> và xóa cache để áp dụng ngay.
          </p>
        </div>

        <div className="vc-header-actions">
          {!canWrite && (
            <span className="vc-badge vc-badge-warning">
              <Lock size={12} aria-hidden="true" />
              Chế độ chỉ xem (thiếu settings:write)
            </span>
          )}
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={() => void settingsQuery.refetch()}
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? 'vc-spin' : ''}
              aria-hidden="true"
            />
            Tải lại cấu hình
          </button>
        </div>
      </div>

      {loadError && (
        <div className="vc-alert vc-alert-danger" role="alert">
          <AlertTriangle size={17} aria-hidden="true" />
          <div className="vc-alert-content">
            <strong>Không tải được cấu hình DE Check</strong>
            <div>{loadError}</div>
          </div>
        </div>
      )}

      <div className="vc-subnav-bar vc-panel" style={{ overflow: 'hidden' }}>
        <div
          className="vc-subnav-inner"
          role="tablist"
          aria-label="Các bước cấu hình DE Check"
        >
          <button
            ref={(el) => {
              tabRefs.current.flow = el;
            }}
            id="de-tab-flow"
            type="button"
            role="tab"
            tabIndex={deTab === 'flow' ? 0 : -1}
            aria-selected={deTab === 'flow'}
            aria-controls="de-tabpanel-flow"
            className={`vc-subtab ${deTab === 'flow' ? 'is-active' : ''}`}
            onClick={() => switchTab('flow')}
            onKeyDown={(e) => handleTabKeyDown(e, 'flow')}
          >
            <GitBranch size={15} aria-hidden="true" />
            <span>Flow Phê duyệt (DeCheckFlow)</span>
          </button>

          <button
            ref={(el) => {
              tabRefs.current.rules = el;
            }}
            id="de-tab-rules"
            type="button"
            role="tab"
            tabIndex={deTab === 'rules' ? 0 : -1}
            aria-selected={deTab === 'rules'}
            aria-controls="de-tabpanel-rules"
            className={`vc-subtab ${deTab === 'rules' ? 'is-active' : ''}`}
            onClick={() => switchTab('rules')}
            onKeyDown={(e) => handleTabKeyDown(e, 'rules')}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Chỉ số từng Node (DeCheckRuleConfig)</span>
          </button>

          <button
            ref={(el) => {
              tabRefs.current.generator = el;
            }}
            id="de-tab-generator"
            type="button"
            role="tab"
            tabIndex={deTab === 'generator' ? 0 : -1}
            aria-selected={deTab === 'generator'}
            aria-controls="de-tabpanel-generator"
            className={`vc-subtab ${deTab === 'generator' ? 'is-active' : ''}`}
            onClick={() => switchTab('generator')}
            onKeyDown={(e) => handleTabKeyDown(e, 'generator')}
          >
            <FileSpreadsheet size={15} aria-hidden="true" />
            <span>Thiết kế Matrix JSON</span>
          </button>

          <button
            ref={(el) => {
              tabRefs.current.contract = el;
            }}
            id="de-tab-contract"
            type="button"
            role="tab"
            tabIndex={deTab === 'contract' ? 0 : -1}
            aria-selected={deTab === 'contract'}
            aria-controls="de-tabpanel-contract"
            className={`vc-subtab ${deTab === 'contract' ? 'is-active' : ''}`}
            onClick={() => switchTab('contract')}
            onKeyDown={(e) => handleTabKeyDown(e, 'contract')}
          >
            <FileText size={15} aria-hidden="true" />
            <span>Mẫu Hợp đồng PDF</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="vc-panel vc-drawer-loading">
          <Loader2 size={22} className="vc-spin" aria-hidden="true" />
          <span>Đang tải cấu hình từ GET /api/settings...</span>
        </div>
      ) : deTab === 'flow' ? (
        <section
          id="de-tabpanel-flow"
          role="tabpanel"
          aria-labelledby="de-tab-flow"
        >
          <DeCheckFlowEditor
            flow={flow}
            registeredNodes={registeredNodes}
            ruleConfig={ruleConfig}
            canWrite={canWrite}
            onFlowSaved={handleFlowSaved}
            onEditNodeRules={handleJumpToNodeRules}
            onDirtyChange={setEditorDirty}
            onNotify={notify}
          />
        </section>
      ) : deTab === 'rules' ? (
        <section
          id="de-tabpanel-rules"
          role="tabpanel"
          aria-labelledby="de-tab-rules"
        >
          <DeCheckRuleEditor
            flow={flow}
            registeredNodes={registeredNodes}
            ruleConfig={ruleConfig}
            selectedNodeName={selectedRuleNode}
            canWrite={canWrite}
            onSelectNodeName={setSelectedRuleNode}
            onRulesSaved={handleRulesSaved}
            onOpenMatrixBuilder={handleOpenMatrixBuilderFromRule}
            onDirtyChange={setEditorDirty}
            onNotify={notify}
          />
        </section>
      ) : deTab === 'generator' ? (
        <section
          id="de-tabpanel-generator"
          role="tabpanel"
          aria-labelledby="de-tab-generator"
        >
          <LoanPackageGenerator
            flow={flow}
            ruleConfig={ruleConfig}
            canWrite={canWrite}
            targetBinding={matrixTargetBinding}
            onApplyToNodeRule={handleApplyMatrixToNodeRule}
            onNotify={notify}
          />
        </section>
      ) : (
        <section
          id="de-tabpanel-contract"
          role="tabpanel"
          aria-labelledby="de-tab-contract"
        >
          <LoanContractConfigEditor
            initialConfig={contractConfig}
            configExists={contractConfigExists}
            canWrite={canWrite}
            onConfigSaved={handleContractConfigSaved}
            onDirtyChange={setEditorDirty}
            onNotify={notify}
          />
        </section>
      )}
    </div>
  );
};
