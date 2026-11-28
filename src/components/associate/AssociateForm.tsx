"use client";

import React from "react";
import { Check, ShieldCheck } from "lucide-react";

export interface AssociateFormProps {
  optIn: boolean;
  setOptIn: (val: boolean) => void;
  name: string;
  setName: (val: string) => void;
  email: string;
  setEmail: (val: string) => void;
  phone: string;
  setPhone: (val: string) => void;
  shareValues: boolean;
  setShareValues: (val: boolean) => void;
  consent: boolean;
  setConsent: (val: boolean) => void;
  verifiedAt?: string | null;
  unsubscribedAt?: string | null;
  showVerificationStatus?: boolean;
}

export function AssociateForm({
  optIn,
  setOptIn,
  name,
  setName,
  email,
  setEmail,
  phone,
  setPhone,
  shareValues,
  setShareValues,
  consent,
  setConsent,
  verifiedAt,
  unsubscribedAt,
  showVerificationStatus = false,
}: AssociateFormProps) {
  return (
    <div className="bg-paper rounded-panel border border-line p-6 space-y-5">
      {/* Toggle row */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <label
            htmlFor="associate-toggle"
            className="text-base font-bold text-ink cursor-pointer block"
          >
            Add someone to notify (optional)
          </label>
          <p className="text-sm text-ink-muted">
            Designate a family member or caregiver to receive urgent alerts if a lab result is marked critical.
          </p>
        </div>

        <button
          type="button"
          id="associate-toggle"
          role="switch"
          aria-checked={optIn}
          onClick={() => {
            const next = !optIn;
            setOptIn(next);
            if (!next) {
              setConsent(false);
            }
          }}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus-visible:outline-teal ${
            optIn ? "bg-teal" : "bg-line"
          }`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-cream shadow-xs transition duration-200 ease-in-out ${
              optIn ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {optIn && (
        <div className="space-y-4 pt-3 border-t border-line">
          {showVerificationStatus && email && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-ink-muted">Contact status:</span>
              {unsubscribedAt ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-xs font-medium bg-rose-tint text-rose border border-rose">
                  Unsubscribed
                </span>
              ) : verifiedAt ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-xs font-medium bg-teal-tint text-teal border border-teal">
                  <Check className="w-3.5 h-3.5" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-xs font-medium bg-cream text-ink border border-line">
                  Verification pending
                </span>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">
              Associate name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Priya Sharma"
              className="w-full px-3.5 py-2.5 rounded-control border border-line bg-cream text-ink text-base focus-visible:outline-teal placeholder:text-ink-muted/50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">
                Email address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="associate@example.com"
                className="w-full px-3.5 py-2.5 rounded-control border border-line bg-cream text-ink text-base focus-visible:outline-teal placeholder:text-ink-muted/50"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">
                Mobile phone (India)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full px-3.5 py-2.5 rounded-control border border-line bg-cream text-ink text-base focus-visible:outline-teal placeholder:text-ink-muted/50"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-ink">
                Include exact numeric test values in alerts
              </p>
              <p className="text-xs text-ink-muted mt-0.5">
                If off, alerts say an urgent result was found without sharing numbers.
              </p>
            </div>
            <input
              type="checkbox"
              id="share-values"
              checked={shareValues}
              onChange={(e) => setShareValues(e.target.checked)}
              className="w-5 h-5 rounded-control text-teal border-line focus-visible:outline-teal cursor-pointer accent-teal"
            />
          </div>

          {/* Mandatory authorization checkbox */}
          <div className="p-3.5 rounded-control bg-cream border border-line flex items-start gap-3">
            <input
              type="checkbox"
              id="associate-consent"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="w-5 h-5 mt-0.5 rounded-control text-teal border-line focus-visible:outline-teal cursor-pointer accent-teal shrink-0"
            />
            <label
              htmlFor="associate-consent"
              className="text-sm text-ink cursor-pointer leading-snug"
            >
              I have this person&apos;s permission to share this, and I authorize HearMyReport to message them if a test is marked critical.
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
