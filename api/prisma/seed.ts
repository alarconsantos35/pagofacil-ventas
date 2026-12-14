import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.product.createMany({
    data: [
      { sku: "DEMO-001", name: "Producto Demo 1", price: "10.00" },
      { sku: "DEMO-002", name: "Producto Demo 2", price: "25.50" },
      { sku: "DEMO-003", name: "Producto Demo 3", price: "0.10" },
    ],
    skipDuplicates: true,
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
