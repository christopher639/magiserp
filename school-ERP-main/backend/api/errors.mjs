export function normalizeApiError(error) {
  if (error && typeof error === "object" && Number.isInteger(error.statusCode)) {
    return {
      statusCode: error.statusCode,
      message: error.statusCode >= 500 && error.statusCode !== 501
        ? "The server could not complete the request."
        : error.message || "API request failed",
    };
  }

  if (error && typeof error === "object" && error.code === "23505") {
    return {
      statusCode: 409,
      message: "The account could not be saved because a conflicting record already exists. Check the details or contact the school administrator.",
    };
  }

  if (error && typeof error === "object" && error.statusCode === 409) {
    return {
      statusCode: 409,
      message: error.message,
    };
  }

  if (error && typeof error === "object" && error.code === "P0001") {
    return { statusCode: 400, message: error.message || "The requested operation could not be completed." };
  }

  if (error && typeof error === "object" && typeof error.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)) {
    return {
      statusCode: error.code.startsWith("22") ? 400 : 500,
      message: error.code.startsWith("22") ? "The request contains invalid data." : "The server could not complete the request.",
    };
  }

  return {
    statusCode: 400,
    message: error instanceof Error ? error.message : "API request failed",
  };
}
