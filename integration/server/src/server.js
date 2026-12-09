import "dotenv/config";
import express from "express";
import cors from "cors";
import { Op } from "sequelize";
import { sequelize } from "./config/database.js";
import { Category, User, Product, Order } from "./models/index.js";
import { serializeProduct, getProductPrice } from "./utils/pricing.js";

const app = express();
const port = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json());

function sendError(res, error, status = 500) {
  console.error(error);
  return res.status(status).json({
    message: status === 500 ? "Внутренняя ошибка сервера" : error.message,
  });
}

async function getRequestUser(req) {
  const rawUserId = req.header("x-user-id");
  const userId = Number(rawUserId);

  if (!rawUserId || !Number.isInteger(userId)) {
    return null;
  }

  return User.findByPk(userId);
}

function userCanEditOrder(user, order) {
  return user.role === "manager" || user.role === "admin" || order.userId === user.id;
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const login = typeof req.body.login === "string" ? req.body.login.trim() : "";
    const user = await User.findOne({ where: { login } });

    if (!user) {
      return res.status(404).json({ message: "Пользователь не найден" });
    }

    return res.json({
      id: user.id,
      login: user.login,
      fullName: user.fullName,
      role: user.role,
    });
  } catch (error) {
    return sendError(res, error);
  }
});

app.get("/api/categories", async (_req, res) => {
  try {
    const categories = await Category.findAll({ order: [["id", "ASC"]] });
    return res.json(categories);
  } catch (error) {
    return sendError(res, error);
  }
});

app.get("/api/products", async (req, res) => {
  try {
    const where = {};
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const categoryId = Number(req.query.categoryId);

    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { description: { [Op.iLike]: `%${search}%` } },
      ];
    }
    if (Number.isInteger(categoryId) && categoryId > 0) {
      where.categoryId = categoryId;
    }

    const sort = req.query.sort === "price_desc" ? "DESC" : "ASC";
    const products = await Product.findAll({
      where,
      include: [{ model: Category, as: "category", attributes: ["id", "name"] }],
      order: [["price", sort]],
    });
    const result = await Promise.all(products.map((product) => serializeProduct(product)));

    return res.json(result);
  } catch (error) {
    return sendError(res, error);
  }
});

app.get("/api/products/:id", async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [{ model: Category, as: "category", attributes: ["id", "name"] }],
    });

    if (!product) {
      return res.status(404).json({ message: "Товар не найден" });
    }

    return res.json(await serializeProduct(product));
  } catch (error) {
    return sendError(res, error);
  }
});

app.get("/api/orders", async (req, res) => {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return res.status(401).json({ message: "Нужен корректный заголовок x-user-id" });
    }

    const where = user.role === "client" ? { userId: user.id } : {};
    const orders = await Order.findAll({
      where,
      include: [
        { model: Product, as: "product", include: [{ model: Category, as: "category" }] },
        { model: User, as: "user", attributes: ["id", "login", "fullName", "role"] },
      ],
      order: [["createdAt", "DESC"]],
    });

    return res.json(orders);
  } catch (error) {
    return sendError(res, error);
  }
});

app.post("/api/orders", async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const user = await getRequestUser(req);
    if (!user) {
      await transaction.rollback();
      return res.status(401).json({ message: "Нужен корректный заголовок x-user-id" });
    }

    const productId = Number(req.body.productId);
    const quantity = Number(req.body.quantity);
    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1) {
      await transaction.rollback();
      return res.status(400).json({ message: "productId и quantity должны быть корректными числами" });
    }

    const product = await Product.findByPk(productId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!product) {
      await transaction.rollback();
      return res.status(400).json({ message: "Товар не найден" });
    }
    if (product.stock < quantity) {
      await transaction.rollback();
      return res.status(400).json({ message: `Недостаточно товара на складе. Доступно: ${product.stock}` });
    }

    const { finalPrice } = await getProductPrice(product, { transaction });
    const order = await Order.create(
      {
        userId: user.id,
        productId: product.id,
        quantity,
        totalPrice: finalPrice * quantity,
        status: "new",
        createdAt: new Date(),
      },
      { transaction },
    );
    await product.update({ stock: product.stock - quantity }, { transaction });
    await transaction.commit();

    const createdOrder = await Order.findByPk(order.id, {
      include: [
        { model: Product, as: "product" },
        { model: User, as: "user", attributes: ["id", "login", "fullName", "role"] },
      ],
    });
    return res.status(201).json(createdOrder);
  } catch (error) {
    await transaction.rollback();
    return sendError(res, error);
  }
});

app.patch("/api/orders/:id", async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const user = await getRequestUser(req);
    if (!user) {
      await transaction.rollback();
      return res.status(401).json({ message: "Нужен корректный заголовок x-user-id" });
    }

    const status = req.body.status;
    if (!["new", "completed", "cancelled"].includes(status)) {
      await transaction.rollback();
      return res.status(400).json({ message: "Статус должен быть new, completed или cancelled" });
    }

    const order = await Order.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ message: "Заказ не найден" });
    }
    if (!userCanEditOrder(user, order)) {
      await transaction.rollback();
      return res.status(403).json({ message: "Недостаточно прав для изменения этого заказа" });
    }
    if (order.status === "cancelled") {
      await transaction.rollback();
      return res.status(400).json({ message: "Отменённый заказ нельзя изменить повторно" });
    }

    if (status === "cancelled") {
      const product = await Product.findByPk(order.productId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      await product.update({ stock: product.stock + order.quantity }, { transaction });
    }

    await order.update({ status }, { transaction });
    await transaction.commit();
    return res.json(order);
  } catch (error) {
    await transaction.rollback();
    return sendError(res, error);
  }
});

app.delete("/api/orders/:id", async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const user = await getRequestUser(req);
    if (!user) {
      await transaction.rollback();
      return res.status(401).json({ message: "Нужен корректный заголовок x-user-id" });
    }
    if (user.role !== "admin") {
      await transaction.rollback();
      return res.status(403).json({ message: "Удалять заказы может только администратор" });
    }

    const order = await Order.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ message: "Заказ не найден" });
    }

    if (order.status !== "cancelled") {
      const product = await Product.findByPk(order.productId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      await product.update({ stock: product.stock + order.quantity }, { transaction });
    }

    await order.destroy({ transaction });
    await transaction.commit();
    return res.json({ message: "Заказ удалён", id: Number(req.params.id) });
  } catch (error) {
    await transaction.rollback();
    return sendError(res, error);
  }
});

app.use((error, _req, res, _next) => sendError(res, error));

async function start() {
  try {
    await sequelize.authenticate();
    await sequelize.sync();
    app.listen(port, () => {
      console.log(`StepMarket API запущен: http://localhost:${port}`);
    });
  } catch (error) {
    console.error("Не удалось подключиться к PostgreSQL:", error.message);
    process.exitCode = 1;
  }
}

if (process.env.NODE_ENV !== "test") {
  start();
}

export { app, start };
