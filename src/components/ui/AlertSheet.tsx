"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Mail, MessageCircle, Phone, Send, X } from "lucide-react";
import { TestResult } from "@/types/domain";

export interface AlertSheetProps {
  isOpen: boolean;
  onClose: () => void;
  associateName?: string;
  criticalTest: TestResult;
  whatsappUrl?: string;
  smsUrl?: string;
  shareValues?: boolean;
}

export function AlertSheet({
  isOpen,
  onClose,
  associateName = "Associate",
  criticalTest,
  whatsappUrl,
  smsUrl,
  shareValues = false,
}: AlertSheetProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const exactMessage = shareValues
    ? `URGENT: Critical lab result from my recent report: ${criticalTest.name} is ${criticalTest.value} ${criticalTest.unit} (critical alert). Recommended action: Please consult a doctor immediately.`
    : `URGENT: A test in my recent lab report (${criticalTest.name}) has returned in the critical alert range. Recommended action: Please consult a doctor immediately.`;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(exactMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="alert-sheet-title"
      className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-2xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-paper rounded-panel border border-line p-6 sm:p-7 space-y-5 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-control bg-garnet text-cream flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="alert-sheet-title" className="font-sans font-semibold text-[20px] tracking-[-0.01em] text-ink">
                Alert {associateName}
              </h2>
              <p className="text-xs text-ink-muted">Preview and send urgent notification</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-control text-ink-muted hover:text-ink hover:bg-cream transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message preview */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-ink-muted block">
            Exact message being shared
          </span>
          <div className="p-4 rounded-control bg-cream border border-line font-sans text-[15px] text-ink leading-relaxed">
            &ldquo;{exactMessage}&rdquo;
          </div>
          <p className="text-xs text-ink-muted">
            {shareValues
              ? "Numeric values are included per your privacy settings."
              : "Numeric values are hidden per your privacy settings."}
          </p>
        </div>

        {/* Channel Actions */}
        <div className="space-y-2.5 pt-2">
          <span className="text-xs font-semibold text-ink-muted block">
            Choose notification channel
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 px-4 rounded-control bg-teal text-cream text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity focus-visible:outline-teal"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send WhatsApp</span>
              </a>
            )}

            {smsUrl && (
              <a
                href={smsUrl}
                className="py-3 px-4 rounded-control bg-paper text-ink border border-line text-sm font-semibold flex items-center justify-center gap-2 hover:bg-cream transition-colors focus-visible:outline-teal"
              >
                <Phone className="w-4 h-4 text-ink-muted" />
                <span>Send SMS</span>
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={copyToClipboard}
            className="w-full py-2.5 px-4 rounded-control bg-cream hover:bg-line/40 text-ink text-xs font-semibold border border-line transition-colors flex items-center justify-center gap-1.5"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-teal" />
                <span>Copied to clipboard</span>
              </>
            ) : (
              <span>Copy message text</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
