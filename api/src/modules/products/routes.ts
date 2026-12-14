import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";

export async function productsRoutes(app: FastifyInstance) {
  app.get("/products", async () => {
    const products = await prisma.product.findMany({ where: { active: true } });
    return products.map((p) => ({ ...p, price: Number(p.price) }));
  });
}
