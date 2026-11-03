import { ReactNode } from 'react';

export function PageHeader({
  eyebrow,
  title,
  actions,
}: {
  eyebrow?: string;
  title: string;
  // Giữ prop để các trang cũ không phải thay đổi API, nhưng không
  // hiển thị phần giới thiệu dưới tiêu đề trên Web Admin.
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow ? (
          <p className="text-xs font-black uppercase tracking-[0.2em] text-bronze">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-1 text-3xl font-black text-charcoal">{title}</h2>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
