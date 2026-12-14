import type { FastifyInstance } from "fastify";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";

// PagoFacil pide (sección "Required Transaction Status Query Service") que la empresa
// integradora exponga un servicio de autenticacion con token de hasta 24h para poder
// llamar luego a /api/v1/transactions/query.
export async function authRoutes(app: FastifyInstance) {
  app.post(
    "/auth/token",
    {
      schema: {
        body: {
          type: "object",
          required: ["clientSecret"],
          properties: { clientSecret: { type: "string" } },
        },
      },
    },
    async (req, reply) => {
      const { clientSecret } = req.body as { clientSecret: string };
      if (clientSecret !== env.INTERNAL_API_SECRET) {
        return reply.code(401).send({ code: "invalid_credentials", message: "Credenciales invalidas" });
      }
      const token = jwt.sign({ scope: "transactions:query" }, env.INTERNAL_API_SECRET, {
        expiresIn: "24h",
      });
      return { token, tokenType: "bearer", expiresInHours: 24 };
    },
  );
}
