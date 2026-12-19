export function normalizeMatrixJsonString(rawInput: string): string {
  let trimmed = rawInput.trim();
  if (!trimmed) return '';

  if (
    trimmed.startsWith('"') &&
    trimmed.endsWith('"') &&
    trimmed.length >= 2
  ) {
    try {
      const unwrapped = JSON.parse(trimmed);
      if (typeof unwrapped === 'string') {
        trimmed = unwrapped.trim();
      }
    } catch {
      // ignore and try direct unescape below
    }
  }

  if (trimmed.includes('\\"')) {
    const candidate = trimmed.replace(/\\"/g, '"');
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return JSON.stringify(parsed);
      }
    } catch {
      // fall through
    }
  }

  const parsed = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Matrix phải là một JSON Object (Dictionary<string, string>).');
  }
  return JSON.stringify(parsed);
}

export type ConditionColumnMode = 'range' | 'single';

export interface MatrixConditionColumn {
  id: string;
  mode: ConditionColumnMode;
  /** Nhãn gợi nhớ chỉ hiển thị ở giao diện cục bộ (không ảnh hưởng chuỗi JSON gửi API) */
  label?: string;
}

export interface MatrixCell {
  from: string;
  to: string;
  value: string;
}

export interface PureMatrixRow {
  id: string;
  cells: Record<string, MatrixCell>;
  /** Danh sách các option trả về (1 option -> "A1", nhiều option -> "3,6,12") */
  options: string[];
}

export interface MatrixTargetBinding {
  nodeName: string;
  ruleKey: string;
  seedJson?: string;
}

/**
 * Kiểm tra xem một chuỗi Rule Value có phải là JSON Object Dictionary<string, string> hay không.
 */
export function isMatrixDictionaryString(rawVal: string): boolean {
  const trimmed = rawVal.trim();
  if (!trimmed) return false;
  if (!trimmed.startsWith('{') && !trimmed.startsWith('"{')) return false;
  try {
    const clean = normalizeMatrixJsonString(trimmed);
    const parsed = JSON.parse(clean);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return false;
    }
    return Object.values(parsed).every(
      (v) => typeof v === 'string' || typeof v === 'number'
    );
  } catch {
    return false;
  }
}

/**
 * Kiểm tra và chuẩn hóa chuỗi JSON Dictionary<string, string> tổng quát.
 */
export function parseGenericMatrixDictionary(rawVal: string): {
  valid: boolean;
  normalizedJson: string;
  entries: Array<{ key: string; keyParts: string[]; value: string }>;
  errors: string[];
} {
  const errors: string[] = [];
  const entries: Array<{ key: string; keyParts: string[]; value: string }> = [];

  if (!rawVal.trim()) {
    return {
      valid: false,
      normalizedJson: '',
      entries: [],
      errors: ['Giá trị Matrix JSON không được để trống.'],
    };
  }

  let normalizedJson = '';
  let parsed: Record<string, unknown>;
  try {
    normalizedJson = normalizeMatrixJsonString(rawVal);
    parsed = JSON.parse(normalizedJson) as Record<string, unknown>;
  } catch {
    return {
      valid: false,
      normalizedJson: '',
      entries: [],
      errors: [
        'Chuỗi Matrix JSON không đúng cú pháp Dictionary<string, string>.',
      ],
    };
  }

  const rawEntries = Object.entries(parsed);
  if (rawEntries.length === 0) {
    errors.push('Matrix JSON cần ít nhất 1 dòng cấu hình.');
  }

  const normalizedObj: Record<string, string> = {};
  for (const [k, v] of rawEntries) {
    const cleanKey = k.trim();
    if (!cleanKey) {
      errors.push('Phát hiện Key rỗng trong Matrix JSON.');
      continue;
    }
    if (v === null || v === undefined || typeof v === 'object') {
      errors.push(`Giá trị của Key "${cleanKey}" không hợp lệ.`);
      continue;
    }
    const strVal = String(v).trim();
    if (!strVal) {
      errors.push(`Giá trị của Key "${cleanKey}" đang để trống.`);
    }
    normalizedObj[cleanKey] = strVal;
    entries.push({
      key: cleanKey,
      keyParts: cleanKey.split(',').map((p) => p.trim()),
      value: strVal,
    });
  }

  return {
    valid: errors.length === 0,
    normalizedJson: JSON.stringify(normalizedObj),
    entries,
    errors,
  };
}

function normalizeOptions(options: string[]): string[] {
  const unique = Array.from(
    new Set(options.map((o) => o.trim()).filter(Boolean))
  );
  // Nếu tất cả các option đều là số thuần thì tự sắp xếp tăng dần cho gọn; nếu có chữ (A1, B1...) giữ nguyên thứ tự nhập
  const allNumeric =
    unique.length > 1 && unique.every((o) => /^-?\d+(?:\.\d+)?$/.test(o));
  if (allNumeric) {
    return [...unique].sort((a, b) => Number(a) - Number(b));
  }
  return unique;
}

/**
 * Sinh chuỗi JSON chuẩn & chuỗi JSON escaped từ các cột điều kiện và danh sách dòng (không phụ thuộc tên/đơn vị nghiệp vụ).
 */
export function buildPureMatrixJson(
  columns: MatrixConditionColumn[],
  rows: PureMatrixRow[]
): {
  cleanJson: string;
  escapedJson: string;
  duplicateKeys: string[];
  rowErrors: Record<string, string[]>;
  rowKeys: Record<string, string>;
  isValid: boolean;
} {
  const rowErrors: Record<string, string[]> = {};
  const rowKeys: Record<string, string> = {};
  const seenKeys = new Map<string, number>();
  const duplicateKeys: string[] = [];
  const matrix: Record<string, string> = {};

  if (columns.length === 0) {
    return {
      cleanJson: '{}',
      escapedJson: '{}',
      duplicateKeys: [],
      rowErrors: {},
      rowKeys: {},
      isValid: false,
    };
  }

  rows.forEach((row) => {
    const errs: string[] = [];
    const parts: string[] = [];

    columns.forEach((col, cIdx) => {
      const cell = row.cells[col.id] ?? { from: '', to: '', value: '' };
      const label = `Điều kiện ${cIdx + 1}`;

      if (col.mode === 'range') {
        const f = cell.from.trim();
        const t = cell.to.trim();
        if (!f || !t) {
          errs.push(`${label}: nhập đủ 2 ô Từ và Đến.`);
        } else if (f.includes(',') || t.includes(',')) {
          errs.push(`${label}: không chứa dấu phẩy ",".`);
        } else {
          const fNum = Number(f);
          const tNum = Number(t);
          if (!Number.isNaN(fNum) && !Number.isNaN(tNum) && fNum > tNum) {
            errs.push(`${label}: giá trị Từ (${f}) lớn hơn Đến (${t}).`);
          }
          parts.push(`${f}_${t}`);
        }
      } else {
        const v = cell.value.trim();
        if (!v) {
          errs.push(`${label}: chưa nhập giá trị.`);
        } else if (v.includes(',')) {
          errs.push(`${label}: không chứa dấu phẩy "," trong một cột điều kiện.`);
        } else {
          parts.push(v);
        }
      }
    });

    const cleanOpts = normalizeOptions(row.options);
    if (cleanOpts.length === 0) {
      errs.push('Cột Giá trị (Options): thêm ít nhất 1 option.');
    }

    if (parts.length === columns.length) {
      const key = parts.join(',');
      rowKeys[row.id] = key;

      if (errs.length === 0) {
        const prev = seenKeys.get(key) ?? 0;
        seenKeys.set(key, prev + 1);
        if (prev === 1) {
          duplicateKeys.push(key);
        }
        matrix[key] = cleanOpts.join(',');
      }
    }

    if (errs.length > 0) {
      rowErrors[row.id] = errs;
    }
  });

  const isValid =
    columns.length > 0 &&
    rows.length > 0 &&
    Object.keys(rowErrors).length === 0 &&
    duplicateKeys.length === 0;

  const cleanJson = JSON.stringify(matrix);
  const escapedJson = cleanJson.replace(/"/g, '\\"');

  return {
    cleanJson,
    escapedJson,
    duplicateKeys,
    rowErrors,
    rowKeys,
    isValid,
  };
}

/**
 * Tách bất kỳ chuỗi JSON Dictionary<string, string> nào thành danh sách Cột (tự biết cột nào là Từ_Đến, cột nào là Giá trị đơn) và Dòng.
 */
export function parseJsonToPureMatrix(rawInput: string): {
  columns: MatrixConditionColumn[];
  rows: PureMatrixRow[];
  errors: string[];
} {
  const parsed = parseGenericMatrixDictionary(rawInput);
  if (!parsed.valid && parsed.entries.length === 0) {
    return { columns: [], rows: [], errors: parsed.errors };
  }

  const colCount = parsed.entries.reduce(
    (max, item) => Math.max(max, item.keyParts.length),
    1
  );

  const columns: MatrixConditionColumn[] = Array.from(
    { length: colCount },
    (_, idx) => {
      const samples = parsed.entries
        .map((e) => e.keyParts[idx] ?? '')
        .filter(Boolean);

      const isRange =
        samples.length > 0 &&
        samples.every((s) => {
          const segs = s.split('_');
          return segs.length === 2 && segs[0].trim() !== '' && segs[1].trim() !== '';
        });

      return {
        id: `col-${Date.now()}-${idx}`,
        mode: isRange ? 'range' : 'single',
      };
    }
  );

  const rows: PureMatrixRow[] = parsed.entries.map((entry, rIdx) => {
    const cells: Record<string, MatrixCell> = {};
    columns.forEach((col, cIdx) => {
      const part = entry.keyParts[cIdx] ?? '';
      if (col.mode === 'range') {
        const [from = '', to = ''] = part.split('_');
        cells[col.id] = { from: from.trim(), to: to.trim(), value: part.trim() };
      } else {
        cells[col.id] = { from: '', to: '', value: part.trim() };
      }
    });

    const options = entry.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      id: `row-${Date.now()}-${rIdx}`,
      cells,
      options,
    };
  });

  return { columns, rows, errors: parsed.errors };
}
