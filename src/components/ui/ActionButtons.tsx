import React from 'react';
import { Eye, Pencil, Trash2 } from 'lucide-react';

interface ActionButtonsProps {
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  viewTitle?: string;
  editTitle?: string;
  deleteTitle?: string;
  extra?: React.ReactNode;
}

export function ActionButtons({
  onView,
  onEdit,
  onDelete,
  viewTitle = 'Lihat Data',
  editTitle = 'Edit Data',
  deleteTitle = 'Hapus Data',
  extra,
}: ActionButtonsProps) {
  return (
    <div className="inline-flex items-center justify-end gap-1">
      {extra}
      {onView && (
        <button
          type="button"
          onClick={onView}
          title={viewTitle}
          aria-label={viewTitle}
          className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0A2647] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white transition-colors"
        >
          <Eye className="h-4 w-4" />
        </button>
      )}
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          title={editTitle}
          aria-label={editTitle}
          className="inline-flex items-center justify-center rounded-md p-1.5 text-[#0D47A1] hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-slate-800 transition-colors"
        >
          <Pencil className="h-4 w-4" />
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          title={deleteTitle}
          aria-label={deleteTitle}
          className="inline-flex items-center justify-center rounded-md p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50 transition-colors"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
