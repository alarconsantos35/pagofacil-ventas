import pino from "pino";

export const logger = pino({
  redact: {
    paths: [
      "req.headers.authorization",
      "*.authorization",
      "*.token",
      "*.accessToken",
      "*.tcTokenService",
      "*.tcTokenSecret",
      "*.tcCredencial",
      "*.documentId",
      "*.numeroDocumento",
      "*.email",
    ],
    censor: "[REDACTED]",
  },
});
