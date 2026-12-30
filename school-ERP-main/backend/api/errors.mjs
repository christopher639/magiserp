export function normalizeApiError(error) {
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

  return {
    statusCode: 400,
    message: error instanceof Error ? error.message : "API request failed",
  };
}
