import { azureApi } from "@/integrations/azure/client";

/**
 * Send an admin notification SMS for a system event.
 * This is fire-and-forget - errors are logged but don't block the caller.
 */
export async function sendAdminNotificationSms(
  eventType: "new_application" | "new_learner" | "new_teacher" | "fee_payment",
  message: string
) {
  try {
    await azureApi.functions.invoke("send-admin-notification-sms", {
      body: { event_type: eventType, message },
    });
  } catch (error) {
    console.log("Admin notification SMS failed (non-blocking):", error);
  }
}
