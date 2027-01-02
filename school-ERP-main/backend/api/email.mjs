const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function sendResendEmail(message, configuration = {}, fetchImpl = fetch) {
  const apiKey = configuration.apiKey ?? process.env.RESEND_API_KEY;
  const from = configuration.from ?? process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    const error = new Error("Email delivery is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL on the backend.");
    error.statusCode = 503;
    throw error;
  }
  if (!EMAIL_PATTERN.test(String(message.to || ""))) {
    const error = new Error("A valid recipient email address is required.");
    error.statusCode = 400;
    throw error;
  }
  if (!message.subject || /[\r\n]/.test(message.subject)) {
    const error = new Error("A valid email subject is required.");
    error.statusCode = 400;
    throw error;
  }
  if (!message.html || message.html.length > 500_000) {
    const error = new Error("Email content is empty or exceeds the size limit.");
    error.statusCode = 400;
    throw error;
  }

  let response;
  try {
    response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...message, from }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    const error = new Error("The email provider could not be reached.");
    error.statusCode = 502;
    throw error;
  }
  if (!response.ok) {
    const error = new Error("The email provider rejected the delivery request.");
    error.statusCode = 502;
    throw error;
  }
  const result = await response.json();
  return { id: result.id };
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}
