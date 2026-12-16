import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  FileSpreadsheet,
  GitBranch,
  Loader2,
  Lock,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { DeCheckRuleItem } from '../types/api';
import {
  buildUpdateRuleConfigPayload,
  parseDeCheckFlowSetting,
  parseDeCheckRuleConfigSetting,
  settingsApi,
} from '../api/settingsApi';
import { ApiError } from '../api/httpClient';
import { useAuth } from '../context/AuthContext';
import type { MatrixTargetBinding } from '../services/matrixEngine';
import { DeCheckFlowEditor } from './DeCheckFlowEditor';
import { DeCheckRuleEditor } from './DeCheckRuleEditor';
import { LoanPackageGenerator } from './LoanPackageGenerator';

type DeConfigTab = 'flow' | 'rules' | 'generator';
const DE_TABS_ORDER: DeConfigTab[] = ['flow', 'rules', 'generator'];

interface DeSettingsPageProps {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const DeSettingsPage: React.FC<DeSettingsPageProps> = ({ onNotify }) => {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('settings:write');

  const [deTab, setDeTab] = useState<DeConfigTab>('flow');
  const tabRefs = useRef<Record<DeConfigTab, HTMLButtonElement | null>>({
    flow: null,
    rules: null,
    generator: null,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [flow, setFlow] = useState<string[]>([]);
  const [registeredNodes, setRegisteredNodes] = useState<string[]>([]);
  const [ruleConfig, setRuleConfig] = useState<DeCheckRuleItem[]>([]);

  const [selectedRuleNode, setSelectedRuleNode] =
    useState<string>('CheckScoreCIC');
  const [matrixTargetBinding, setMatrixTargetBinding] = useState<
    MatrixTargetBinding | undefined
  >(undefined);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [settingsRes, nodesRes] = await Promise.all([
        settingsApi.getAll(),
        settingsApi.getRegisteredNodes(),
      ]);

      const settingsList = settingsRes.data ?? [];
      const flowItem = settingsList.find((s) => s.settingKey === 'DeCheckFlow');
      const rulesItem = settingsList.find(
        (s) => s.settingKey === 'DeCheckRuleConfig'
      );

      const parsedFlow = parseDeCheckFlowSetting(flowItem?.settingValue);
      const parsedRules = parseDeCheckRuleConfigSetting(rulesItem?.settingValue);
      const nodes = nodesRes.data ?? [];

      setFlow(parsedFlow);
      setRuleConfig(parsedRules);
      setRegisteredNodes(nodes);

      if (parsedFlow.length > 0) {
        setSelectedRuleNode(parsedFlow[0]);
      } else if (nodes.length > 0) {
        setSelectedRuleNode(nodes[0]);
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? `Không thể tải cấu hình DE Check: ${err.message}`
            : 'Lỗi kết nối /api/settings.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleJumpToNodeRules = (nodeName: string) => {
    setSelectedRuleNode(nodeName);
    setDeTab('rules');
  };

  const handleOpenMatrixBuilderFromRule = (binding: MatrixTargetBinding) => {
    setMatrixTargetBinding(binding);
    setDeTab('generator');
  };

  const handleApplyMatrixToNodeRule = async (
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

    try {
      const payload = buildUpdateRuleConfigPayload(nextRules);
      const res = await settingsApi.updateSetting('DeCheckRuleConfig', payload);
      setRuleConfig(nextRules);
      setSelectedRuleNode(targetNode);
      setDeTab('rules');
      onNotify(
        'success',
        res.message ??
          `Đã gán cấu hình Matrix vào ${targetNode}.${targetKey} và lưu thành công.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Không thể lưu cấu hình Matrix.'
      );
    }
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
      setDeTab(nextTab);
      tabRefs.current[nextTab]?.focus();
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
            onClick={() => void loadSettings()}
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
            onClick={() => setDeTab('flow')}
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
            onClick={() => setDeTab('rules')}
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
            onClick={() => setDeTab('generator')}
            onKeyDown={(e) => handleTabKeyDown(e, 'generator')}
          >
            <FileSpreadsheet size={15} aria-hidden="true" />
            <span>Thiết kế Matrix JSON</span>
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
            onFlowSaved={setFlow}
            onEditNodeRules={handleJumpToNodeRules}
            onNotify={onNotify}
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
            onRulesSaved={setRuleConfig}
            onOpenMatrixBuilder={handleOpenMatrixBuilderFromRule}
            onNotify={onNotify}
          />
        </section>
      ) : (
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
            onApplyToNodeRule={(node, key, cleanJson) =>
              void handleApplyMatrixToNodeRule(node, key, cleanJson)
            }
            onNotify={onNotify}
          />
        </section>
      )}
    </div>
  );
};
