"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import type { Rider } from "./types";

interface EditRiderModalProps {
  rider: Rider | null;
  onClose: () => void;
  onSave: (rider: { name: string; mobile: string; email?: string; vehicleType: string; vehicleNumber?: string }) => void;
}

export default function EditRiderModal({ rider, onClose, onSave }: EditRiderModalProps) {
  // Initialised from props; the parent keys this modal by rider id, so every
  // open mounts a fresh instance with the rider's current values.
  const [name, setName] = useState(rider?.name ?? "");
  const [mobile, setMobile] = useState(rider?.mobile ?? "");
  const [email, setEmail] = useState(rider?.email ?? "");
  const [vehicleType, setVehicleType] = useState<string>(rider?.vehicle_type ?? "bike");
  const [vehicleNumber, setVehicleNumber] = useState(rider?.vehicle_number ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (rider) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [rider]);

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Name is required";
    if (!mobile.trim()) errs.mobile = "Mobile number is required";
    else if (!/^[6-9]\d{9}$/.test(mobile.trim())) errs.mobile = "Enter valid 10-digit Indian mobile";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function handleSubmit() {
    if (!validate() || !rider) return;
    onSave({ name: name.trim(), mobile: mobile.trim(), email: email.trim(), vehicleType, vehicleNumber: vehicleNumber.trim() });
  }

  if (!rider) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" onClick={onClose} />
      <div className="relative bg-white rounded-[20px] shadow-pop w-full max-w-[470px] max-h-[90vh] flex flex-col animate-in overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-divider">
          <h2 className="text-[16px] font-bold text-text-primary">Edit Rider</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-surface-hover transition-colors">
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div>
            <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Full Name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" placeholder="Enter rider name" />
            {errors.name && <p className="text-[11px] text-primary mt-1">{errors.name}</p>}
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Mobile Number *</label>
            <input value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" placeholder="10-digit mobile number" />
            {errors.mobile && <p className="text-[11px] text-primary mt-1">{errors.mobile}</p>}
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" placeholder="Email address" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Vehicle Type</label>
              <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all">
                <option value="bike">Bike</option>
                <option value="scooter">Scooter</option>
                <option value="cycle">Cycle</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Vehicle Number</label>
              <input value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} className="w-full h-[40px] px-3.5 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all" placeholder="e.g. HR-26-AB-1234" />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-divider flex items-center justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:bg-surface-hover transition-colors">Cancel</button>
          <button onClick={handleSubmit} className="px-5 py-2 text-[13px] font-bold text-white bg-brand rounded-xl hover:shadow-lg hover:shadow-primary/25 transition-all">Save Changes</button>
        </div>
      </div>
    </div>
  );
}
