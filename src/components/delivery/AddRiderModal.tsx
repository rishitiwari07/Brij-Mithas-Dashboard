"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";

interface AddRiderModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (rider: { name: string; mobile: string; email?: string; vehicleType: string; vehicleNumber?: string }) => void;
}

export default function AddRiderModal({ open, onClose, onAdd }: AddRiderModalProps) {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [vehicleType, setVehicleType] = useState<string>("bike");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = ""; };
    }
  }, [open]);

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Name is required";
    if (!mobile.trim()) errs.mobile = "Mobile number is required";
    else if (!/^[6-9]\d{9}$/.test(mobile.trim())) errs.mobile = "Enter valid 10-digit Indian mobile";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function handleSubmit() {
    if (!validate()) return;
    onAdd({ name: name.trim(), mobile: mobile.trim(), email: email.trim(), vehicleType, vehicleNumber: vehicleNumber.trim() });
    setName(""); setMobile(""); setEmail(""); setVehicleType("bike"); setVehicleNumber(""); setNotes("");
    onClose();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" onClick={onClose} />
      <div className="relative bg-white rounded-[20px] shadow-pop w-full max-w-[470px] max-h-[90vh] flex flex-col animate-in overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-divider">
          <h2 className="text-[16px] font-bold text-text-primary">Add Rider</h2>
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
          <div>
            <label className="block text-[12px] font-semibold text-text-secondary mb-1.5">Notes</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full px-3.5 py-2 text-[13px] bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all resize-none" placeholder="Optional notes" />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-divider flex items-center justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-xl hover:bg-surface-hover transition-colors">Cancel</button>
          <button onClick={handleSubmit} className="px-5 py-2 text-[13px] font-bold text-white bg-brand rounded-xl hover:shadow-lg hover:shadow-primary/25 transition-all">Add Rider</button>
        </div>
      </div>
    </div>
  );
}
