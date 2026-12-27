import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  LoanStatus,
  type CreateLoanOrderRequest,
  type LoanDocTypeValue,
  type LoanOrder,
} from '../../types/api';
import { loanApi } from '../../api/loanApi';
import { queryKeys } from '../../api/queryKeys';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDebounce } from '../../hooks/useDebounce';
import { resolveTotalPages, usePagination } from '../../hooks/usePagination';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { getErrorMessage, isAbortError } from '../../utils/errors';
import {
  CicScoreBadge,
  FilterDropdown,
  ResultBadge,
  StatusBadge,
  type FilterOption,
} from './BadgesAndSelect';
import { KycUploadSection, type SubmitStep } from './KycUploadSection';
import { KycDocumentViewer } from './KycDocumentViewer';
import { LoanContractPanel } from './LoanContractPanel';
import {
  LOAN_DOC_META,
  LOAN_DOC_ORDER,
  buildLoanDocumentsPayload,
  createEmptyLoanDocSlot,
  createInitialLoanDocSlots,
  hasAllRequiredDocuments,
  revokeAllSlotPreviews,
  uploadFileToR2,
  validateLoanDocumentFile,
  type LoanDocSlotsMap,
} from './loanDocuments';

function formatCurrencyVND(amount?: number): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) {
    return '—';
  }
  return `${amount.toLocaleString('vi-VN')}\u00A0₫`;
}

function splitDateTimeParts(iso?: string): { date: string; time: string } {
  if (!iso) return { date: '—', time: '' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: iso, time: '' };
  return {
    date: d.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
    time: d.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
}

function formatDateTimeInline(iso?: string): string {
  const { date, time } = splitDateTimeParts(iso);
  return time ? `${time} · ${date}` : date;
}

function generateNextRequestId(existingCount: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const seq = String(existingCount + 1).padStart(3, '0');
  return `REQ-${y}${m}${day}-${seq}`;
}

export const LoanOperations: React.FC = () => {
  const { hasPermission } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const canWrite = hasPermission('loan:write');
  const canDelete = hasPermission('loan:delete');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const debouncedSearchQuery = useDebounce(searchQuery, 200);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [resultFilter, setResultFilter] = useState<string>('ALL');
  const {
    pageNumber,
    pageSize,
    setPageNumber,
    setPageSize,
    resetPage,
  } = usePagination({ initialPage: 1, initialPageSize: 20 });

  // Detail Drawer state
  const [selectedLoanId, setSelectedLoanId] = useState<number | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);
  const [isContractOverlayOpen, setIsContractOverlayOpen] =
    useState<boolean>(false);

  // Create Modal state
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [formRequestId, setFormRequestId] = useState<string>('');
  const [formFullName, setFormFullName] = useState<string>('');
  const [formCicScore, setFormCicScore] = useState<string>('720');
  const [formLoanAmount, setFormLoanAmount] = useState<string>('8000000');
  const [formTerm, setFormTerm] = useState<string>('6');
  const [formError, setFormError] = useState<string | null>(null);
  const [docSlots, setDocSlots] = useState<LoanDocSlotsMap>(
    createInitialLoanDocSlots
  );
  const [docSectionError, setDocSectionError] = useState<string | null>(null);
  const [submitStep, setSubmitStep] = useState<SubmitStep>('idle');
  const docSlotsRef = useRef<LoanDocSlotsMap>(docSlots);
  docSlotsRef.current = docSlots;
  const slotAbortRefs = useRef<
    Record<LoanDocTypeValue, AbortController | null>
  >({
    SELFIE: null,
    CCCD_FRONT: null,
    CCCD_BACK: null,
  });
  const slotSeqRefs = useRef<Record<LoanDocTypeValue, number>>({
    SELFIE: 0,
    CCCD_FRONT: 0,
    CCCD_BACK: 0,
  });

  const abortAllSlotUploads = () => {
    for (const docType of LOAN_DOC_ORDER) {
      slotSeqRefs.current[docType] += 1;
      slotAbortRefs.current[docType]?.abort();
      slotAbortRefs.current[docType] = null;
    }
  };

  useEffect(() => {
    return () => {
      abortAllSlotUploads();
      revokeAllSlotPreviews(docSlotsRef.current);
    };
  }, []);

  // Delete confirmation state
  const [loanToDelete, setLoanToDelete] = useState<LoanOrder | null>(null);

  const loansQuery = useQuery({
    queryKey: queryKeys.loans.list(pageNumber, pageSize),
    queryFn: async ({ signal }) => {
      const res = await loanApi.getAll(pageNumber, pageSize, signal);
      return (
        res.data ?? {
          data: [],
          totalRecords: 0,
          pageNumber,
          pageSize,
          totalPages: 1,
        }
      );
    },
    placeholderData: keepPreviousData,
    // Tự động polling khi còn đơn Pending/Processing chờ Hangfire appraisal-job, dừng khi tab ẩn
    refetchInterval: (query) => {
      const list = query.state.data?.data ?? [];
      const hasPending = list.some(
        (l) =>
          l.status === LoanStatus.Pending || l.status === LoanStatus.Processing
      );
      return hasPending ? 15_000 : false;
    },
    refetchIntervalInBackground: false,
  });

  const loans = loansQuery.data?.data ?? [];
  const totalRecords = loansQuery.data?.totalRecords ?? 0;
  const totalPages = resolveTotalPages(
    loansQuery.data?.totalPages,
    totalRecords,
    pageSize
  );
  const loading = loansQuery.isPending || loansQuery.isFetching;
  const loadError = loansQuery.error
    ? getErrorMessage(
        loansQuery.error,
        'Không thể tải danh sách đơn vay từ máy chủ.'
      )
    : null;

  const detailQuery = useQuery({
    queryKey: queryKeys.loans.detail(selectedLoanId ?? -1),
    queryFn: async ({ signal }) => {
      const res = await loanApi.getById(selectedLoanId!, signal);
      if (!res.data) {
        throw new Error(`Không tìm thấy đơn vay #${selectedLoanId}.`);
      }
      return res.data;
    },
    enabled: selectedLoanId !== null,
    // Ngắn hơn nhiều so với TTL 15 phút của viewUrl từ R2 để giảm rủi ro link hết hạn
    staleTime: 60_000,
  });

  const selectedLoanDetail = detailQuery.data ?? null;
  const detailLoading = detailQuery.isPending && selectedLoanId !== null;
  const detailError = detailQuery.error
    ? getErrorMessage(
        detailQuery.error,
        'Lỗi kết nối khi tải chi tiết đơn vay.'
      )
    : null;

  const resetCreateDocuments = () => {
    abortAllSlotUploads();
    revokeAllSlotPreviews(docSlotsRef.current);
    setDocSlots(createInitialLoanDocSlots());
    setDocSectionError(null);
    setSubmitStep('idle');
  };

  const closeCreateModal = () => {
    resetCreateDocuments();
    setFormError(null);
    setIsCreateOpen(false);
  };

  const createLoanMutation = useMutation({
    mutationFn: (dto: CreateLoanOrderRequest) => loanApi.create(dto),
    onSuccess: async (res, dto) => {
      notify(
        'success',
        res.message ??
          `Đã tạo đơn ${dto.requestId} (Pending). Hangfire appraisal-job sẽ thẩm định trong vòng 1 phút.`
      );
      closeCreateModal();
      // Đơn mới tạo được Backend sắp xếp Id DESC nên nằm ở trang 1
      resetPage();
      await queryClient.invalidateQueries({ queryKey: queryKeys.loans.all });
    },
    onError: (err) => {
      setSubmitStep('idle');
      setFormError(getErrorMessage(err, 'Lỗi kết nối POST /api/loan.'));
    },
  });

  const deleteLoanMutation = useMutation({
    mutationFn: (target: LoanOrder) => loanApi.remove(target.id),
    onSuccess: async (_data, target) => {
      notify(
        'success',
        `Đã xóa đơn vay #${target.id} (${target.requestId}).`
      );
      if (selectedLoanId === target.id) {
        setSelectedLoanId(null);
      }
      setLoanToDelete(null);
      if (loans.length <= 1 && pageNumber > 1) {
        setPageNumber((p) => Math.max(1, p - 1));
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.loans.all });
    },
    onError: (err) => {
      notify('error', getErrorMessage(err, 'Không thể xóa đơn vay.'));
    },
  });

  const isCreatingLoan =
    submitStep === 'creating' || createLoanMutation.isPending;
  const isAnyDocUploading = LOAN_DOC_ORDER.some(
    (docType) => docSlots[docType].status === 'uploading'
  );
  const submitting = isCreatingLoan;
  const effectiveSubmitStep: SubmitStep = isCreatingLoan
    ? 'creating'
    : isAnyDocUploading
      ? 'uploading'
      : submitStep;
  const deleting = deleteLoanMutation.isPending;

  const refreshLoans = () => {
    void loansQuery.refetch();
  };

  const hasOverlay =
    isCreateOpen || selectedLoanId !== null || loanToDelete !== null;
  useBodyScrollLock(hasOverlay);
  useEscapeKey(hasOverlay, () => {
    if (isLightboxOpen || isContractOverlayOpen) return;
    if (loanToDelete && !deleting) setLoanToDelete(null);
    else if (isCreateOpen && !submitting) closeCreateModal();
    else if (selectedLoanId !== null) setSelectedLoanId(null);
  });

  const openDetail = (id: number) => {
    setSelectedLoanId(id);
  };

  const openCreateModal = () => {
    resetCreateDocuments();
    setFormRequestId(generateNextRequestId(totalRecords));
    setFormFullName('');
    setFormCicScore('720');
    setFormLoanAmount('8000000');
    setFormTerm('6');
    setFormError(null);
    setIsCreateOpen(true);
  };

  const uploadSingleSlotInBackground = async (
    docType: LoanDocTypeValue,
    file: File,
    contentType: string,
    fileSize: number,
    seq: number
  ): Promise<{ ok: boolean; objectKey?: string }> => {
    const controller = new AbortController();
    slotAbortRefs.current[docType] = controller;

    try {
      // Bước 1: Xin Presigned PUT URL riêng cho ảnh vừa chọn
      const presignRes = await loanApi.presignUploadUrls(
        [{ docType, contentType, fileSize }],
        controller.signal
      );
      if (slotSeqRefs.current[docType] !== seq) return { ok: false };

      const presign = presignRes.data?.find((item) => item.docType === docType);
      if (!presign) {
        throw new Error(
          `Không nhận được uploadUrl cho ${LOAN_DOC_META[docType].label}.`
        );
      }

      // Bước 2: Đẩy nhị phân thẳng lên R2 (KHÔNG gửi Authorization header)
      await uploadFileToR2(presign.uploadUrl, file, {
        contentType,
        signal: controller.signal,
        onProgress: (percent) => {
          if (slotSeqRefs.current[docType] !== seq) return;
          setDocSlots((prev) => ({
            ...prev,
            [docType]: {
              ...prev[docType],
              progress: percent,
            },
          }));
        },
      });
      if (slotSeqRefs.current[docType] !== seq) return { ok: false };

      setDocSlots((prev) => ({
        ...prev,
        [docType]: {
          ...prev[docType],
          status: 'uploaded',
          progress: 100,
          objectKey: presign.objectKey,
          error: null,
        },
      }));
      return { ok: true, objectKey: presign.objectKey };
    } catch (err) {
      if (slotSeqRefs.current[docType] !== seq || isAbortError(err)) {
        return { ok: false };
      }
      setDocSlots((prev) => ({
        ...prev,
        [docType]: {
          ...prev[docType],
          status: 'error',
          progress: 0,
          objectKey: null,
          error: getErrorMessage(
            err,
            `Tải ${LOAN_DOC_META[docType].label} lên Cloudflare R2 thất bại.`
          ),
        },
      }));
      return { ok: false };
    } finally {
      if (slotSeqRefs.current[docType] === seq) {
        slotAbortRefs.current[docType] = null;
      }
    }
  };

  const handleSelectDocFile = (docType: LoanDocTypeValue, file: File) => {
    setDocSectionError(null);
    slotSeqRefs.current[docType] += 1;
    const seq = slotSeqRefs.current[docType];
    slotAbortRefs.current[docType]?.abort();
    slotAbortRefs.current[docType] = null;

    const validationError = validateLoanDocumentFile(file);

    setDocSlots((prev) => {
      const oldPreview = prev[docType].previewUrl;
      if (oldPreview) URL.revokeObjectURL(oldPreview);

      if (validationError) {
        return {
          ...prev,
          [docType]: {
            ...createEmptyLoanDocSlot(),
            status: 'error',
            error: validationError,
          },
        };
      }

      return {
        ...prev,
        [docType]: {
          file,
          previewUrl: URL.createObjectURL(file),
          contentType: file.type.trim().toLowerCase(),
          fileSize: file.size,
          // Tự động đẩy ngầm lên R2 ngay khi chọn ảnh (Eager Upload)
          status: 'uploading',
          progress: 0,
          objectKey: null,
          error: null,
        },
      };
    });

    if (!validationError) {
      void uploadSingleSlotInBackground(
        docType,
        file,
        file.type.trim().toLowerCase(),
        file.size,
        seq
      );
    }
  };

  const handleRemoveDocFile = (docType: LoanDocTypeValue) => {
    slotSeqRefs.current[docType] += 1;
    slotAbortRefs.current[docType]?.abort();
    slotAbortRefs.current[docType] = null;

    setDocSlots((prev) => {
      const oldPreview = prev[docType].previewUrl;
      if (oldPreview) URL.revokeObjectURL(oldPreview);
      return {
        ...prev,
        [docType]: createEmptyLoanDocSlot(),
      };
    });
  };

  const handleRetrySingleDoc = (docType: LoanDocTypeValue) => {
    const slot = docSlotsRef.current[docType];
    if (!slot.file || isCreatingLoan || slot.status === 'uploading') return;
    setDocSectionError(null);
    setFormError(null);

    slotSeqRefs.current[docType] += 1;
    const seq = slotSeqRefs.current[docType];
    slotAbortRefs.current[docType]?.abort();

    setDocSlots((prev) => ({
      ...prev,
      [docType]: {
        ...prev[docType],
        status: 'uploading',
        progress: 0,
        objectKey: null,
        error: null,
      },
    }));

    void uploadSingleSlotInBackground(
      docType,
      slot.file,
      slot.contentType,
      slot.fileSize,
      seq
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setDocSectionError(null);

    const reqId = formRequestId.trim();
    const name = formFullName.trim();
    const cic = Number(formCicScore);
    const amount = Number(formLoanAmount);
    const term = Number(formTerm);

    if (!reqId) {
      setFormError('Vui lòng nhập mã yêu cầu (requestId).');
      return;
    }
    if (!name) {
      setFormError('Vui lòng nhập họ và tên khách hàng (fullName).');
      return;
    }
    if (!Number.isInteger(cic) || cic < 0 || cic > 1000) {
      setFormError('Điểm CIC phải là số nguyên từ 0 đến 1000.');
      return;
    }
    if (Number.isNaN(amount) || amount <= 0) {
      setFormError('Số tiền vay (loanAmount) phải lớn hơn 0 VNĐ.');
      return;
    }
    if (!Number.isInteger(term) || term <= 0) {
      setFormError('Kỳ hạn vay (term) phải là số nguyên dương (tháng).');
      return;
    }
    if (!hasAllRequiredDocuments(docSlots)) {
      setDocSectionError(
        'Vui lòng chọn đủ 3 ảnh bắt buộc: Ảnh cá nhân, CCCD mặt trước và CCCD mặt sau.'
      );
      return;
    }
    if (isAnyDocUploading) {
      setDocSectionError(
        'Một số ảnh vẫn đang tải lên Cloudflare R2. Vui lòng chờ hoàn tất rồi bấm gửi lại.'
      );
      return;
    }

    const failedOrPending = LOAN_DOC_ORDER.filter(
      (docType) =>
        docSlots[docType].status !== 'uploaded' || !docSlots[docType].objectKey
    );

    if (failedOrPending.length > 0) {
      failedOrPending.forEach((docType) => handleRetrySingleDoc(docType));
      setDocSectionError(
        `Có ${failedOrPending.length} ảnh chưa tải xong lên Cloudflare R2 — hệ thống đang thử tải lại.`
      );
      return;
    }

    // Bước 3: Cả 3 ảnh đã nằm sẵn trên R2 → gửi ngay POST /api/loan kèm 3 objectKey
    setSubmitStep('creating');
    const dto: CreateLoanOrderRequest = {
      requestId: reqId,
      fullName: name,
      cicScore: cic,
      loanAmount: amount,
      term,
      documents: buildLoanDocumentsPayload(docSlots),
    };

    createLoanMutation.mutate(dto);
  };

  const handleConfirmDelete = () => {
    if (!loanToDelete) return;
    deleteLoanMutation.mutate(loanToDelete);
  };

  const filteredLoans = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();

    return loans
      .filter((item) => {
        if (statusFilter !== 'ALL' && String(item.status) !== statusFilter) {
          return false;
        }

        if (resultFilter !== 'ALL') {
          const normResult = (item.result ?? '').trim().toUpperCase();

          if (resultFilter === 'NONE') {
            if (normResult !== '' && normResult !== 'INIT') return false;
          } else if (normResult !== resultFilter) {
            return false;
          }
        }

        if (q) {
          const matchReq = item.requestId.toLowerCase().includes(q);
          const matchName = item.fullName.toLowerCase().includes(q);
          const matchId = String(item.id) === q;

          return matchReq || matchName || matchId;
        }

        return true;
      })
      .sort((a: LoanOrder, b: LoanOrder) => {
        return (
          new Date(b.created_on).getTime() -
          new Date(a.created_on).getTime()
        );
      });
  }, [loans, debouncedSearchQuery, statusFilter, resultFilter]);

  const summary = useMemo(() => {
    let approved = 0;
    let rejected = 0;
    let pending = 0;
    let noResult = 0;
    let other = 0;
    for (const l of loans) {
      const r = (l.result ?? '').trim().toUpperCase();
      if (!r || r === 'INIT') noResult++;
      if (r === 'APPROVE') approved++;
      else if (r === 'REJECT') rejected++;
      else if (l.status === LoanStatus.Pending || l.status === LoanStatus.Processing)
        pending++;
      else other++;
    }
    return { total: loans.length, approved, rejected, pending, noResult, other };
  }, [loans]);

  const statusOptions = useMemo<FilterOption[]>(() => {
    const counts = { 0: 0, 1: 0, 2: 0 };
    for (const l of loans) {
      if (l.status in counts) counts[l.status]++;
    }
    return [
      { value: 'ALL', label: 'Tất cả', count: loans.length },
      {
        value: '0',
        label: 'Chờ xử lý',
        codeHint: '0 · Pending',
        badge: <StatusBadge status={0} />,
        count: counts[0],
      },
      {
        value: '1',
        label: 'Đang xử lý',
        codeHint: '1 · Processing',
        badge: <StatusBadge status={1} />,
        count: counts[1],
      },
      {
        value: '2',
        label: 'Hoàn thành',
        codeHint: '2 · Finishing',
        badge: <StatusBadge status={2} />,
        count: counts[2],
      },
    ];
  }, [loans]);

  const resultOptions = useMemo<FilterOption[]>(() => {
    const counts: Record<string, number> = {
      APPROVE: 0,
      REJECT: 0,
      MANUAL: 0,
      CONTRACT_INT_FAIL: 0,
      ERROR: 0,
      NONE: 0,
    };
    for (const l of loans) {
      const r = (l.result ?? '').trim().toUpperCase();
      if (!r || r === 'INIT') counts.NONE++;
      else counts[r] = (counts[r] ?? 0) + 1;
    }
    return [
      { value: 'ALL', label: 'Tất cả', count: loans.length },
      {
        value: 'APPROVE',
        label: 'Phê duyệt',
        codeHint: 'APPROVE',
        badge: <ResultBadge result="APPROVE" />,
        count: counts.APPROVE,
      },
      {
        value: 'REJECT',
        label: 'Từ chối',
        codeHint: 'REJECT',
        badge: <ResultBadge result="REJECT" />,
        count: counts.REJECT,
      },
      {
        value: 'MANUAL',
        label: 'Thẩm định thủ công',
        codeHint: 'MANUAL',
        badge: <ResultBadge result="MANUAL" />,
        count: counts.MANUAL,
      },
      {
        value: 'CONTRACT_INT_FAIL',
        label: 'Lỗi khởi tạo HĐ',
        codeHint: 'CONTRACT_INT_FAIL',
        badge: <ResultBadge result="CONTRACT_INT_FAIL" />,
        count: counts.CONTRACT_INT_FAIL,
      },
      {
        value: 'ERROR',
        label: 'Lỗi xử lý',
        codeHint: 'ERROR',
        badge: <ResultBadge result="ERROR" />,
        count: counts.ERROR,
      },
      {
        value: 'NONE',
        label: 'Chờ thẩm định',
        codeHint: 'Pending / INIT',
        badge: <ResultBadge result={null} />,
        count: counts.NONE,
      },
    ];
  }, [loans]);

  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    statusFilter !== 'ALL' ||
    resultFilter !== 'ALL';

  return (
    <div className="vc-section">
      {/* Header & Primary Action */}
      <div className="vc-page-header">
        <div>
          <h1 className="vc-page-title">Quản lý Đơn vay</h1>
          <p className="vc-page-desc">
            Kết nối trực tiếp <code>/api/loan</code>. Đơn mới tạo có trạng thái{' '}
            <code>Pending (0)</code> và được Hangfire <code>appraisal-job</code>{' '}
            tự động quét thẩm định mỗi phút.
          </p>
        </div>
        <div className="vc-header-actions">
          <button
            type="button"
            className="vc-btn vc-btn-secondary"
            onClick={refreshLoans}
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? 'vc-spin' : ''}
              aria-hidden="true"
            />
            Làm mới
          </button>
          {canWrite && (
            <button
              type="button"
              className="vc-btn vc-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={16} aria-hidden="true" />
              Tạo khoản vay mới
            </button>
          )}
        </div>
      </div>

      {/* Compact Operational Strip */}
      <div className="vc-ops-strip">
        <div
          className="vc-ops-metrics"
          role="group"
          aria-label="Lọc nhanh theo kết quả thẩm định"
        >
          <button
            type="button"
            aria-pressed={resultFilter === 'ALL'}
            className={`vc-metric-pill ${resultFilter === 'ALL' ? 'is-active' : ''}`}
            onClick={() => setResultFilter('ALL')}
          >
            <span>Tổng đơn vay</span>
            <strong className="vc-tabular">{summary.total}</strong>
          </button>
          <button
            type="button"
            aria-pressed={resultFilter === 'APPROVE'}
            className={`vc-metric-pill is-approve ${resultFilter === 'APPROVE' ? 'is-active' : ''}`}
            onClick={() =>
              setResultFilter(resultFilter === 'APPROVE' ? 'ALL' : 'APPROVE')
            }
          >
            <span>Phê duyệt</span>
            <strong className="vc-tabular">{summary.approved}</strong>
          </button>
          <button
            type="button"
            aria-pressed={resultFilter === 'REJECT'}
            className={`vc-metric-pill is-reject ${resultFilter === 'REJECT' ? 'is-active' : ''}`}
            onClick={() =>
              setResultFilter(resultFilter === 'REJECT' ? 'ALL' : 'REJECT')
            }
          >
            <span>Từ chối</span>
            <strong className="vc-tabular">{summary.rejected}</strong>
          </button>
          <button
            type="button"
            aria-pressed={resultFilter === 'NONE'}
            className={`vc-metric-pill ${resultFilter === 'NONE' ? 'is-active' : ''}`}
            onClick={() =>
              setResultFilter(resultFilter === 'NONE' ? 'ALL' : 'NONE')
            }
          >
            <span>Chưa có kết quả</span>
            <strong className="vc-tabular">{summary.noResult}</strong>
          </button>
        </div>

        {summary.pending > 0 && (
          <div className="vc-active-flow-chip">
            <Clock size={15} aria-hidden="true" />
            <span>
              Có <strong className="vc-tabular">{summary.pending}</strong> đơn
              đang chờ Hangfire quét — tự động làm mới mỗi 15 giây.
            </span>
          </div>
        )}
      </div>

      {/* Explicit Network / API Error Recovery Banner */}
      {loadError && (
        <div className="vc-alert vc-alert-danger" role="alert">
          <WifiOff size={18} aria-hidden="true" />
          <div className="vc-alert-content">
            <strong>Không tải được danh sách đơn vay</strong>
            <div>{loadError}</div>
            <div className="vc-alert-actions">
              <button
                type="button"
                className="vc-btn vc-btn-secondary vc-btn-sm"
                onClick={refreshLoans}
              >
                <RefreshCw size={13} />
                Thử tải lại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="vc-panel">
        <div className="vc-toolbar">
          <div className="vc-search-box">
            <Search size={16} className="vc-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="vc-input vc-search-input"
              placeholder="Tìm theo RequestId, Họ tên hoặc ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Tìm kiếm đơn vay theo RequestId, Họ tên hoặc ID"
            />
            {searchQuery && (
              <button
                type="button"
                className="vc-icon-btn vc-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="vc-filter-group">
            <FilterDropdown
              prefixLabel="Trạng thái"
              ariaLabel="Lọc theo trạng thái xử lý (Status)"
              value={statusFilter}
              options={statusOptions}
              onChange={setStatusFilter}
              leadingIcon={<Filter size={14} />}
            />

            <FilterDropdown
              prefixLabel="Kết quả"
              ariaLabel="Lọc theo kết quả thẩm định (Result)"
              value={resultFilter}
              options={resultOptions}
              onChange={setResultFilter}
            />

            {hasActiveFilter && (
              <button
                type="button"
                className="vc-btn vc-btn-ghost"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setResultFilter('ALL');
                }}
              >
                Đặt lại lọc
              </button>
            )}
          </div>
        </div>

        {/* Data Table */}
        <div className="vc-table-wrap">
          <table className="vc-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Request ID</th>
                <th>Khách hàng</th>
                <th className="vc-text-right">Điểm CIC</th>
                <th>Trạng thái</th>
                <th>Kết quả</th>
                <th>Tạo lúc</th>
                <th>Cập nhật</th>
                <th className="vc-text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={`skel-${i}`}>
                    <td colSpan={9}>
                      <div className="vc-skeleton-row" />
                    </td>
                  </tr>
                ))
              ) : filteredLoans.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <div className="vc-empty-state">
                      <p className="vc-empty-title">
                        {loadError
                          ? 'Chưa có dữ liệu hiển thị do lỗi kết nối'
                          : hasActiveFilter
                            ? 'Không có đơn vay nào khớp bộ lọc'
                            : 'Chưa có đơn vay nào trên hệ thống'}
                      </p>
                      <p className="vc-empty-desc">
                        {loadError
                          ? 'Kiểm tra lại dịch vụ Backend DeFintechService hoặc phiên đăng nhập.'
                          : hasActiveFilter
                            ? 'Thử mở rộng điều kiện Trạng thái, Kết quả hoặc xóa từ khóa tìm kiếm.'
                            : canWrite
                              ? 'Bấm "+ Tạo khoản vay mới" để gửi hồ sơ lên POST /api/loan.'
                              : 'Chưa có đơn vay nào được tạo.'}
                      </p>
                      {hasActiveFilter ? (
                        <button
                          type="button"
                          className="vc-btn vc-btn-secondary"
                          onClick={() => {
                            setSearchQuery('');
                            setStatusFilter('ALL');
                            setResultFilter('ALL');
                          }}
                        >
                          Xóa bộ lọc đang chọn
                        </button>
                      ) : !loadError && canWrite ? (
                        <button
                          type="button"
                          className="vc-btn vc-btn-primary"
                          onClick={openCreateModal}
                        >
                          <Plus size={15} />
                          Tạo khoản vay mới
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLoans.map((loan) => {
                  const isSelected = selectedLoanId === loan.id;
                  const created = splitDateTimeParts(loan.created_on);
                  const updated = splitDateTimeParts(loan.updated_on);

                  return (
                    <tr
                      key={loan.id}
                      className={`vc-clickable-row ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => void openDetail(loan.id)}
                    >
                      <td className="vc-mono vc-tabular vc-muted vc-nowrap">
                        #{loan.id}
                      </td>
                      <td className="vc-nowrap">
                        <span className="vc-code-pill">{loan.requestId}</span>
                      </td>
                      <td
                        className="vc-font-medium vc-customer-cell"
                        title={loan.fullName}
                      >
                        {loan.fullName}
                      </td>
                      <td className="vc-text-right vc-tabular vc-nowrap">
                        <CicScoreBadge score={loan.cicScore} />
                      </td>
                      <td className="vc-nowrap">
                        <StatusBadge status={loan.status} />
                      </td>
                      <td className="vc-nowrap">
                        <ResultBadge result={loan.result} />
                      </td>
                      <td className="vc-tabular">
                        <div className="vc-datetime-stack">
                          <span className="vc-datetime-date">
                            {created.date}
                          </span>
                          <span className="vc-datetime-time">
                            {created.time}
                          </span>
                        </div>
                      </td>
                      <td className="vc-tabular">
                        <div className="vc-datetime-stack">
                          <span className="vc-datetime-date">
                            {updated.date}
                          </span>
                          <span className="vc-datetime-time">
                            {updated.time}
                          </span>
                        </div>
                      </td>
                      <td className="vc-text-right vc-nowrap">
                        <div className="vc-row-actions">
                          {canDelete && (
                            <button
                              type="button"
                              className="vc-icon-btn vc-icon-btn-danger"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLoanToDelete(loan);
                              }}
                              title="Xóa đơn vay"
                              aria-label={`Xóa đơn vay ${loan.requestId}`}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="vc-icon-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              void openDetail(loan.id);
                            }}
                            aria-label={`Xem chi tiết đơn vay ${loan.requestId}`}
                          >
                            <ChevronRight size={16} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Server Pagination Footer */}
        <div className="vc-pagination-bar">
          <div className="vc-pagination-meta">
            <span className="vc-text-xs vc-muted vc-tabular">
              Tổng <strong>{totalRecords}</strong> đơn vay · Trang{' '}
              <strong>{pageNumber}</strong> / {totalPages}
            </span>
            {hasActiveFilter && (
              <span className="vc-text-xs vc-muted">
                · Đang lọc trên trang hiện tại ({filteredLoans.length}/{loans.length})
              </span>
            )}
          </div>
          <div className="vc-pagination-controls">
            <select
              className="vc-select vc-input-compact"
              style={{ minWidth: '120px' }}
              aria-label="Số đơn vay mỗi trang"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              <option value={10}>10 / trang</option>
              <option value={20}>20 / trang</option>
              <option value={50}>50 / trang</option>
              <option value={100}>100 / trang</option>
            </select>
            <button
              type="button"
              className="vc-icon-btn"
              disabled={pageNumber <= 1 || loading}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              aria-label="Trang trước"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="vc-icon-btn"
              disabled={pageNumber >= totalPages || loading}
              onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
              aria-label="Trang sau"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Create Loan Modal */}
      {isCreateOpen && canWrite && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-loan-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              closeCreateModal();
            }
          }}
        >
          <div className="vc-modal vc-modal-lg">
            <div className="vc-modal-header">
              <div>
                <h2 id="create-loan-title" className="vc-modal-title">
                  Tạo khoản vay mới
                </h2>
                <p className="vc-modal-subtitle">
                  Tải đủ 3 ảnh định danh lên Cloudflare R2 và gửi{' '}
                  <code>CreateLoanOrderRequest</code> tới{' '}
                  <code>POST /api/loan</code>.
                </p>
              </div>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={closeCreateModal}
                aria-label="Đóng cửa sổ tạo khoản vay"
                disabled={submitting}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateSubmit(e)}>
              <div className="vc-modal-body">
                {formError && (
                  <div className="vc-alert vc-alert-danger" role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="vc-form-grid">
                  <div className="vc-field">
                    <label htmlFor="req-id" className="vc-label">
                      Mã yêu cầu (<code>requestId</code>) *
                    </label>
                    <div className="vc-input-group">
                      <input
                        id="req-id"
                        type="text"
                        maxLength={64}
                        className="vc-input vc-mono"
                        value={formRequestId}
                        onChange={(e) => setFormRequestId(e.target.value)}
                        placeholder="REQ-2026-002"
                        required
                      />
                      <button
                        type="button"
                        className="vc-btn vc-btn-secondary"
                        onClick={() =>
                          setFormRequestId(
                            `REQ-${new Date()
                              .toISOString()
                              .slice(0, 10)
                              .replace(/-/g, '')}-${Math.floor(
                                100 + Math.random() * 900
                              )}`
                          )
                        }
                      >
                        Sinh mã
                      </button>
                    </div>
                  </div>

                  <div className="vc-field">
                    <label htmlFor="full-name" className="vc-label">
                      Họ và tên khách hàng (<code>fullName</code>) *
                    </label>
                    <input
                      id="full-name"
                      type="text"
                      maxLength={120}
                      className="vc-input"
                      value={formFullName}
                      onChange={(e) => setFormFullName(e.target.value)}
                      placeholder="Ví dụ: Trần Thị B"
                      autoFocus
                      required
                    />
                  </div>

                  <div className="vc-field">
                    <label htmlFor="cic-score" className="vc-label">
                      Điểm tín dụng CIC (<code>cicScore</code>) *
                    </label>
                    <input
                      id="cic-score"
                      type="number"
                      min={0}
                      max={1000}
                      className="vc-input vc-tabular"
                      value={formCicScore}
                      onChange={(e) => setFormCicScore(e.target.value)}
                      required
                    />
                  </div>

                  <div className="vc-field">
                    <label htmlFor="loan-amount" className="vc-label">
                      Số tiền vay (<code>loanAmount</code>) *
                    </label>
                    <input
                      id="loan-amount"
                      type="number"
                      min={100000}
                      className="vc-input vc-tabular"
                      value={formLoanAmount}
                      onChange={(e) => setFormLoanAmount(e.target.value)}
                      required
                    />
                    <span className="vc-field-hint vc-tabular">
                      Quy đổi:{' '}
                      <strong>
                        {formatCurrencyVND(Number(formLoanAmount))}
                      </strong>
                    </span>
                  </div>

                  <div className="vc-field vc-field-full">
                    <label htmlFor="loan-term-input" className="vc-label">
                      Kỳ hạn vay (<code>term</code> — số tháng) *
                    </label>
                    <div className="vc-term-pills">
                      {[3, 6, 9, 12, 14, 16, 18, 24].map((m) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={Number(formTerm) === m}
                          className={`vc-term-pill vc-tabular ${Number(formTerm) === m ? 'is-selected' : ''
                            }`}
                          onClick={() => setFormTerm(String(m))}
                        >
                          {m} tháng
                        </button>
                      ))}
                      <input
                        id="loan-term-input"
                        type="number"
                        min={1}
                        max={120}
                        className="vc-input vc-input-compact vc-tabular"
                        style={{ width: '110px' }}
                        value={formTerm}
                        onChange={(e) => setFormTerm(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </div>

                <KycUploadSection
                  slots={docSlots}
                  disabled={isCreatingLoan}
                  submitStep={effectiveSubmitStep}
                  sectionError={docSectionError}
                  onSelectFile={handleSelectDocFile}
                  onRemoveFile={handleRemoveDocFile}
                  onRetryUpload={handleRetrySingleDoc}
                />
              </div>

              <div className="vc-modal-footer">
                <button
                  type="button"
                  className="vc-btn vc-btn-secondary"
                  onClick={closeCreateModal}
                  disabled={isCreatingLoan}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="vc-btn vc-btn-primary"
                  disabled={isCreatingLoan || isAnyDocUploading}
                >
                  {isCreatingLoan ? (
                    <>
                      <Loader2
                        size={15}
                        className="vc-spin"
                        aria-hidden="true"
                      />
                      Đang tạo đơn...
                    </>
                  ) : isAnyDocUploading ? (
                    <>
                      <Loader2
                        size={15}
                        className="vc-spin"
                        aria-hidden="true"
                      />
                      Đang tải ảnh...
                    </>
                  ) : (
                    <>
                      <Plus size={15} aria-hidden="true" />
                      Gửi đơn vay
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Loan Detail Drawer */}
      {selectedLoanId !== null && (
        <div
          className="vc-overlay vc-drawer-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-loan-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedLoanId(null);
            }
          }}
        >
          <aside className="vc-drawer">
            <div className="vc-drawer-header">
              <div>
                <div className="vc-drawer-id-row">
                  <span className="vc-mono vc-muted">#{selectedLoanId}</span>
                  {selectedLoanDetail && (
                    <span className="vc-code-pill">
                      {selectedLoanDetail.requestId}
                    </span>
                  )}
                </div>
                <h2 id="drawer-loan-title" className="vc-drawer-title">
                  {selectedLoanDetail?.fullName ??
                    (detailError ? 'Không tải được đơn vay' : 'Đang tải...')}
                </h2>
              </div>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => {
                  setSelectedLoanId(null);
                }}
                aria-label="Đóng chi tiết đơn vay"
              >
                <X size={18} />
              </button>
            </div>

            <div className="vc-drawer-body">
              {detailLoading ? (
                <div className="vc-drawer-loading">
                  <Loader2 size={22} className="vc-spin" aria-hidden="true" />
                  <span>
                    Đang truy vấn <code>GET /api/loan/{selectedLoanId}</code>...
                  </span>
                </div>
              ) : detailError ? (
                <div className="vc-alert vc-alert-danger" role="alert">
                  <AlertTriangle size={17} aria-hidden="true" />
                  <div className="vc-alert-content">
                    <strong>Lỗi tải chi tiết đơn vay</strong>
                    <div>{detailError}</div>
                    <div className="vc-alert-actions">
                      <button
                        type="button"
                        className="vc-btn vc-btn-secondary vc-btn-sm"
                        onClick={() => void detailQuery.refetch()}
                      >
                        <RefreshCw size={13} />
                        Thử lại
                      </button>
                    </div>
                  </div>
                </div>
              ) : selectedLoanDetail ? (
                <>
                  <div className="vc-detail-status-bar">
                    <StatusBadge status={selectedLoanDetail.status} showCode />
                    <ResultBadge
                      result={selectedLoanDetail.result}
                      showEnumKey
                    />
                  </div>

                  <div className="vc-kv-grid">
                    <div className="vc-kv-item">
                      <span className="vc-kv-label">Điểm tín dụng CIC</span>
                      <strong className="vc-kv-value vc-tabular">
                        {selectedLoanDetail.cicScore} điểm
                      </strong>
                    </div>
                    <div className="vc-kv-item">
                      <span className="vc-kv-label">Số tiền vay</span>
                      <strong className="vc-kv-value vc-tabular">
                        {formatCurrencyVND(selectedLoanDetail.loanAmount)}
                      </strong>
                    </div>
                    <div className="vc-kv-item">
                      <span className="vc-kv-label">Kỳ hạn vay</span>
                      <strong className="vc-kv-value vc-tabular">
                        {selectedLoanDetail.term
                          ? `${selectedLoanDetail.term} tháng`
                          : '—'}
                      </strong>
                    </div>
                    <div className="vc-kv-item">
                      <span className="vc-kv-label">Mã yêu cầu</span>
                      <strong className="vc-kv-value vc-mono">
                        {selectedLoanDetail.requestId}
                      </strong>
                    </div>
                    <div className="vc-kv-item">
                      <span className="vc-kv-label">Thời gian tạo</span>
                      <span className="vc-kv-sub vc-tabular">
                        {formatDateTimeInline(selectedLoanDetail.created_on)}
                      </span>
                    </div>
                    <div className="vc-kv-item">
                      <span className="vc-kv-label">Cập nhật cuối</span>
                      <span className="vc-kv-sub vc-tabular">
                        {formatDateTimeInline(selectedLoanDetail.updated_on)}
                      </span>
                    </div>
                  </div>

                  <KycDocumentViewer
                    documents={selectedLoanDetail.documents}
                    isRefreshing={detailQuery.isFetching}
                    onRefresh={() => void detailQuery.refetch()}
                    onLightboxOpenChange={setIsLightboxOpen}
                  />

                  <LoanContractPanel
                    loanOrderId={selectedLoanDetail.id}
                    loanResult={selectedLoanDetail.result}
                    onOverlayOpenChange={setIsContractOverlayOpen}
                  />

                  {canDelete && (
                    <div className="vc-reset-box">
                      <span className="vc-text-xs vc-muted">
                        Thao tác quản trị đơn vay:
                      </span>
                      <button
                        type="button"
                        className="vc-btn vc-btn-danger vc-btn-sm"
                        onClick={() => setLoanToDelete(selectedLoanDetail)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        Xóa đơn vay #{selectedLoanDetail.id}
                      </button>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </aside>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {loanToDelete && (
        <div
          className="vc-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="del-loan-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setLoanToDelete(null);
            }
          }}
        >
          <div className="vc-modal vc-modal-sm">
            <div className="vc-modal-header">
              <h2 id="del-loan-title" className="vc-modal-title">
                Xác nhận xóa đơn vay
              </h2>
              <button
                type="button"
                className="vc-icon-btn"
                onClick={() => setLoanToDelete(null)}
                disabled={deleting}
                aria-label="Đóng xác nhận xóa đơn vay"
              >
                <X size={18} />
              </button>
            </div>
            <div className="vc-modal-body">
              <p className="vc-body-text">
                Bạn sắp xóa vĩnh viễn đơn vay{' '}
                <code>#{loanToDelete.id}</code> (
                <code>{loanToDelete.requestId}</code>) của khách hàng{' '}
                <strong>{loanToDelete.fullName}</strong> qua{' '}
                <code>DELETE /api/loan/{loanToDelete.id}</code>.
              </p>
            </div>
            <div className="vc-modal-footer">
              <button
                type="button"
                className="vc-btn vc-btn-secondary"
                onClick={() => setLoanToDelete(null)}
                disabled={deleting}
              >
                Giữ lại
              </button>
              <button
                type="button"
                className="vc-btn vc-btn-danger"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
              >
                {deleting ? (
                  <>
                    <Loader2 size={14} className="vc-spin" aria-hidden="true" />
                    Đang xóa...
                  </>
                ) : (
                  <>
                    <Trash2 size={14} aria-hidden="true" />
                    Xóa đơn vay
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
