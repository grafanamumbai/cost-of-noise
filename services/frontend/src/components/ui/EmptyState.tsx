import { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-lg border border-dashed border-[#D0C4B6] bg-[#F0E4D2]/35 px-6 py-10 text-center flex flex-col items-center">
      <div className="h-10 w-10 rounded-md bg-white border border-[#D0C4B6] flex items-center justify-center text-[#88A5C3] mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#1A2433]">{title}</h3>
      <p className="text-xs text-[#525E6D] max-w-md mt-1 leading-relaxed">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
