// server-only: uses RESEND_API_KEY; never import from client components.
import { Resend } from "resend";
import { EmailAlertInput, EmailProvider, ProviderResult } from "./types";

export class ResendEmailProvider implements EmailProvider {
  private getClient(): Resend | null {
    const key = process.env.RESEND_API_KEY?.trim();
    if (!key) return null;
    return new Resend(key);
  }

  async sendCriticalAlert(input: EmailAlertInput): Promise<ProviderResult<{ id: string }>> {
    const client = this.getClient();
    const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";

    if (!client) {
      console.log("[DEMO/DEV EMAIL ALERT] Close Associate notification simulated (RESEND_API_KEY unset):", {
        to: input.to,
        associateName: input.associateName,
        criticalTest: input.criticalTestName,
        shareValues: input.shareValues,
      });

      return {
        ok: false,
        code: "KEY_NOT_SET",
        message: "Resend API key is not configured; simulated alert logged to console",
      };
    }

    const { to, associateName, criticalTestName, reportDate, value, unit, shareValues } = input;

    const emailSubject = `URGENT: Critical Lab Alert for ${input.patientName || "your associate"}`;

    const valueSection = shareValues && value && unit
      ? `<p style="font-size: 16px; margin: 12px 0;"><strong>Observed Result:</strong> <span style="color: #dc2626; font-size: 18px; font-weight: bold;">${value} ${unit}</span> (Marked as Critical)</p>`
      : `<p style="font-size: 14px; color: #64748b; margin: 12px 0;"><em>Numeric lab values are omitted based on the patient's privacy preferences.</em></p>`;

    const htmlContent = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <div style="background-color: #fee2e2; border: 1px solid #f87171; color: #991b1b; padding: 12px 16px; border-radius: 8px; font-weight: bold; font-size: 16px;">
          ⚠️ Critical Medical Alert
        </div>
        <p style="margin-top: 16px; font-size: 16px; color: #1e293b;">Hello ${associateName},</p>
        <p style="font-size: 15px; color: #334155; line-height: 1.6;">
          You are listed as a Close Associate on HearMyReport. A newly analyzed lab report from <strong>${reportDate}</strong> contains a critical alert for:
        </p>
        <div style="background-color: #f8fafc; border-left: 4px solid #dc2626; padding: 12px 16px; margin: 16px 0;">
          <p style="margin: 0; font-size: 16px; font-weight: bold; color: #0f172a;">${criticalTestName}</p>
          ${valueSection}
        </div>
        <p style="font-size: 15px; color: #334155; line-height: 1.6;">
          <strong>Recommended Action:</strong> Please get in touch with the patient or their consulting doctor promptly to ensure this result is clinically reviewed.
        </p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        ${
          input.unsubscribeUrl
            ? `<p style="font-size: 13px; color: #64748b; margin-bottom: 12px;">Don't want to receive these alerts? <a href="${input.unsubscribeUrl}" style="color: #dc2626; text-decoration: underline; font-weight: bold;">1-Click Unsubscribe</a></p>`
            : ""
        }
        <p style="font-size: 12px; color: #64748b;">
          HearMyReport is an automated explainer application and does not provide medical diagnoses or prescriptions. In case of acute physical distress or medical emergency, please call 112 immediately.
        </p>
      </div>
    `;

    try {
      const data = await client.emails.send({
        from: fromEmail,
        to,
        subject: emailSubject,
        html: htmlContent,
      });

      if (data.error) {
        return {
          ok: false,
          code: "API_ERROR",
          message: data.error.message || "Resend API returned an error",
        };
      }

      return {
        ok: true,
        data: { id: data.data?.id || "sent" },
      };
    } catch (err: any) {
      return {
        ok: false,
        code: "API_ERROR",
        message: err.message || "Failed to send email alert via Resend",
      };
    }
  }
}
