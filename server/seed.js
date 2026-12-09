import "dotenv/config";
import fs from "node:fs";
import { sequelize } from "./src/config/database.js";
import { Category, User, Product, Order } from "./src/models/index.js";

const data = JSON.parse(
  fs.readFileSync(new URL("./data/mockData.json", import.meta.url), "utf8"),
);

function getStock(product) {
  return product.variants.reduce((sum, variant) => sum + variant.quantity, 0);
}

async function seed() {
  await sequelize.authenticate();
  await sequelize.sync({ force: true });

  await Category.bulkCreate(data.categories);
  await User.bulkCreate(data.users);

  await Product.bulkCreate(
    data.products.map((product) => ({
      id: product.id,
      name: product.name,
      description: product.description,
      price: product.price,
      stock: getStock(product),
      image: product.image,
      manufacturerName: product.manufacturerName,
      composition: product.composition,
      categoryId: product.categoryId,
      variants: product.variants,
    })),
  );

  const orders = data.orders.flatMap((sourceOrder) =>
    sourceOrder.items.map((item) => ({
      userId: sourceOrder.userId,
      productId: item.productId,
      quantity: item.quantity,
      totalPrice: item.unitPrice * item.quantity,
      status: "completed",
      createdAt: new Date(`${sourceOrder.orderDate}T12:00:00`),
    })),
  );
  await Order.bulkCreate(orders);

  console.log(
    `Seed завершён: ${data.categories.length} категорий, ${data.users.length} пользователей, ${data.products.length} товаров, ${orders.length} заказов.`,
  );
}

seed()
  .catch((error) => {
    console.error("Ошибка seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelize.close();
  });
