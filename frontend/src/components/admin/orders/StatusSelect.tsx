import React from 'react';
import type { AdminOrder } from '../../../services/adminOrderApi';
import { orderStatusLabel } from '../../../utils/orderStatus';

interface StatusSelectProps {
  order: AdminOrder;
  disabled?: boolean;
  onChange: (status: string) => void;
}

/**
 * Offers only the transitions the backend allows for this order's current status.
 */
export const StatusSelect: React.FC<StatusSelectProps> = ({ order, disabled, onChange }) => {
  const options = order.allowedNextStatuses || [];
  if (order.returnAwaitingApproval) {
    return <span className="text-[11px] text-amber-900 font-semibold">Decide the return first</span>;
  }
  if (options.length === 0) {
    return <span className="text-[11px] text-[#8a8a8a]">No further steps</span>;
  }
  return (
    <select
      aria-label={`Update status for ${order.orderNumber}`}
      value=""
      disabled={disabled}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      className="bg-white border border-[#d5d5d5] rounded-full px-3 py-1.5 text-[11px] font-semibold text-black focus:outline-none focus:ring-2 focus:ring-black cursor-pointer disabled:opacity-50 disabled:cursor-wait"
    >
      <option value="" disabled>
        {disabled ? 'Updating…' : 'Move to…'}
      </option>
      {options.map((status) => (
        <option key={status} value={status}>
          {orderStatusLabel(status)}
        </option>
      ))}
    </select>
  );
};
