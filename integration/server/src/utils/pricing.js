import { Op } from "sequelize";
import { Order } from "../models/index.js";

export async function hasRecentNonCancelledOrders(productId, options = {}) {
  const monthAgo = new Date();
  monthAgo.setMonth(monthAgo.getMonth() - 1);

  const count = await Order.count({
    where: {
      productId,
      status: { [Op.ne]: "cancelled" },
      createdAt: { [Op.gte]: monthAgo },
    },
    ...options,
  });

  return count > 0;
}

export async function getProductPrice(product, options = {}) {
  const hasRecentOrders = await hasRecentNonCancelledOrders(product.id, options);
  const discountPercent = hasRecentOrders ? 0 : 25;
  const basePrice = Number(product.price);
  const finalPrice = Math.round(basePrice * (1 - discountPercent / 100));

  return { discountPercent, finalPrice };
}

export async function serializeProduct(product, options = {}) {
  const productJson = product.toJSON();
  const price = await getProductPrice(product, options);
  return { ...productJson, ...price };
}
