import { describe, expect, it } from 'vitest';
import {
  buildUpdateFlowPayload,
  buildUpdateRuleConfigPayload,
  parseDeCheckFlowSetting,
  parseDeCheckRuleConfigSetting,
  validateDeCheckFlowNodes,
} from '../src/api/settingsApi';

describe('Task 7: settingsApi PascalCase & 2-Layer JSON Serializers', () => {
  it('serializes DeCheckRuleConfig with exact PascalCase NodeName and Rules', () => {
    const payload = buildUpdateRuleConfigPayload([
      {
        NodeName: 'CheckScoreCIC',
        Rules: { MinCICScore: '650' },
      },
      {
        NodeName: 'CheckMatrixLoanPackage',
        Rules: {
          LoanPackage: '{"500_600,5000000_5000000":"9"}',
        },
      },
    ]);

    expect(payload.settingValue).toContain('"NodeName":"CheckScoreCIC"');
    expect(payload.settingValue).toContain('"Rules":{"MinCICScore":"650"}');
    expect(payload.settingValue).not.toContain('"nodeName"');
    expect(payload.settingValue).not.toContain('"rules"');

    // Verify 2-layer parse roundtrip
    const layer1 = JSON.parse(payload.settingValue) as Array<{
      NodeName: string;
      Rules: Record<string, string>;
    }>;
    expect(layer1[1].NodeName).toBe('CheckMatrixLoanPackage');
    const layer2 = JSON.parse(layer1[1].Rules.LoanPackage) as Record<
      string,
      string
    >;
    expect(layer2['500_600,5000000_5000000']).toBe('9');
  });

  it('prevents double-escape when Matrix rule value is passed in escaped form', () => {
    const escapedInput = '{\\"22_45,A1\\":\\"PKG_GOLD\\"}';
    const payload = buildUpdateRuleConfigPayload([
      {
        NodeName: 'CustomNode',
        Rules: { AgeMatrix: escapedInput },
      },
    ]);

    const layer1 = JSON.parse(payload.settingValue) as Array<{
      NodeName: string;
      Rules: Record<string, string>;
    }>;
    const layer2 = JSON.parse(layer1[0].Rules.AgeMatrix) as Record<
      string,
      string
    >;
    expect(layer2['22_45,A1']).toBe('PKG_GOLD');
  });

  it('validates DeCheckFlow: rejects empty array and unregistered DI nodes', () => {
    const registered = ['CheckScoreCIC', 'CheckDeDup', 'CheckMatrixLoanPackage'];

    expect(validateDeCheckFlowNodes([], registered)).toMatch(/không được rỗng/i);
    expect(
      validateDeCheckFlowNodes(['CheckScoreCIC', 'UnknownNode'], registered)
    ).toMatch(/UnknownNode/);
    expect(
      validateDeCheckFlowNodes(['checkscorecic', 'CheckDeDup'], registered)
    ).toBeNull();
  });

  it('parses DeCheckFlow and DeCheckRuleConfig from GetSettings response strings', () => {
    const flow = parseDeCheckFlowSetting(
      '["CheckScoreCIC", "CheckMatrixLoanPackage"]'
    );
    expect(flow).toEqual(['CheckScoreCIC', 'CheckMatrixLoanPackage']);

    const flowPayload = buildUpdateFlowPayload(flow);
    expect(flowPayload.settingValue).toBe(
      '["CheckScoreCIC","CheckMatrixLoanPackage"]'
    );

    const rules = parseDeCheckRuleConfigSetting(
      '[{"NodeName":"CheckScoreCIC","Rules":{"MinCICScore":"650"}}]'
    );
    expect(rules).toEqual([
      { NodeName: 'CheckScoreCIC', Rules: { MinCICScore: '650' } },
    ]);
  });
});
