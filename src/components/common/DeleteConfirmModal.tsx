import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, ShieldAlert, Trash2, X } from 'lucide-react';
import { useLocale } from '../../app/providers/LocaleProvider';

export interface DeleteConfirmModalProps {
  isOpen: boolean;
  titleEn: string;
  titleAr: string;
  itemLabel: string;
  itemReference?: string;
  consequenceEn: string;
  consequenceAr: string;
  confirmLabelEn?: string;
  confirmLabelAr?: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function DeleteConfirmModal({
  isOpen,
  titleEn,
  titleAr,
  itemLabel,
  itemReference,
  consequenceEn,
  consequenceAr,
  confirmLabelEn = 'Confirm Delete',
  confirmLabelAr = 'تأكيد الحذف',
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  const { localize } = useLocale();
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setErrorMessage(null);
      setIsDeleting(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen) return null;

  const handleConfirmClick = async () => {
    setErrorMessage(null);
    setIsDeleting(true);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : localize(
              'Unable to complete deletion. Please verify Super Admin permissions.',
              'تعذر إتمام عملية الحذف. يرجى التحقق من صلاحيات مدير النظام الأعلى.'
            )
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-confirm-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-xl border border-status-critical/40 bg-card shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border bg-status-critical/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-status-critical/15 text-status-critical">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="delete-confirm-modal-title"
                className="text-sm font-semibold text-foreground"
              >
                {localize(titleEn, titleAr)}
              </h2>
              <p className="mt-0.5 text-[11px] font-medium text-status-critical">
                {localize(
                  'Super Admin Action · Recorded in Audit Log',
                  'إجراء مدير النظام الأعلى · يُسجل في سجل التدقيق'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            aria-label={localize('Close confirmation dialog', 'إغلاق نافذة التأكيد')}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="rounded-lg border border-border bg-muted/30 p-3.5">
            <p className="text-[11px] text-muted-foreground">
              {localize('Record selected for permanent removal:', 'السجل المحدد للحذف النهائي:')}
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">{itemLabel}</p>
            {itemReference && (
              <p className="mt-0.5 font-mono text-[11px] text-primary" dir="ltr">
                {itemReference}
              </p>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-status-warning/40 bg-status-warning/10 p-3 text-foreground">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-status-warning"
              aria-hidden="true"
            />
            <div className="space-y-1 leading-relaxed">
              <p>{localize(consequenceEn, consequenceAr)}</p>
              <p className="text-[11px] text-muted-foreground">
                {localize(
                  'This operation cannot be undone and will be logged with your Super Admin identity.',
                  'لا يمكن التراجع عن هذا الإجراء وسيتم توثيقه بهوية مدير النظام الأعلى.'
                )}
              </p>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-critical/40 bg-status-critical/10 p-3 text-status-critical"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              disabled={isDeleting}
              onClick={onClose}
              className="rounded-md border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              {localize('Cancel', 'إلغاء')}
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => void handleConfirmClick()}
              data-testid="confirm-delete-btn"
              className="inline-flex items-center gap-1.5 rounded-md bg-status-critical px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isDeleting
                  ? localize('Deleting...', 'جاري الحذف...')
                  : localize(confirmLabelEn, confirmLabelAr)}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
