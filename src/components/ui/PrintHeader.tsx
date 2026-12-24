import { useMillStore } from '@/store/useMillStore';
import { formatDateDisplay } from '@/lib/format';
import { BrandLogo } from './BrandLogo';

export function PrintHeader({ documentTitle, refCode }: { documentTitle: string; refCode?: string }) {
  const profile = useMillStore((s) => s.businessProfile);
  const dateFmt = useMillStore((s) => s.operatingSettings.dateFormat);

  return (
    <div className="print-only mb-6 pb-4 border-b-2 border-paddy-800">
      <div className="flex items-start justify-between gap-4">
        <div>
          <BrandLogo />
          <p className="text-xs text-gray-600 mt-2">
            {profile.address}, {profile.city}, {profile.state} – {profile.pincode}
          </p>
          <p className="text-xs text-gray-600">
            {profile.phone} · {profile.email} · {profile.gstNumber}
          </p>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold text-gray-900">{documentTitle}</div>
          {refCode && <div className="text-sm font-mono text-gray-700 mt-0.5">{refCode}</div>}
          <div className="text-xs text-gray-500 mt-1">
            Printed: {formatDateDisplay(new Date().toISOString(), dateFmt)}
          </div>
          <div className="text-[10px] text-amber-700 font-semibold mt-1 uppercase">
            Commercial Demo Document — Not a Legal Invoice
          </div>
        </div>
      </div>
    </div>
  );
}
