export function hasOrdersInPreviousMonth(productId, orders, today = new Date()) {
  const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);

  return orders.some((order) => {
    const orderDate = new Date(`${order.order_date}T12:00:00`);
    const isPreviousMonth =
      orderDate.getFullYear() === previousMonth.getFullYear() &&
      orderDate.getMonth() === previousMonth.getMonth();

    return (
      isPreviousMonth &&
      order.items.some((item) => item.product_id === productId)
    );
  });
}

export function enrichProduct(product, orders) {
  const totalStock = product.variants.reduce(
    (sum, variant) => sum + variant.quantity,
    0,
  );
  const hasPreviousOrders = hasOrdersInPreviousMonth(product.id, orders);
  const discountPercent = hasPreviousOrders ? 0 : 25;
  const price = Math.round(product.base_price * (1 - discountPercent / 100));

  return {
    ...product,
    totalStock,
    stockLabel: totalStock > 5 ? "много" : "мало",
    isLowStock: totalStock <= 3,
    discountPercent,
    price,
  };
}

export function formatPrice(value) {
  return new Intl.NumberFormat("ru-RU").format(value);
}

export function getOrderTotal(order) {
  return order.items.reduce(
    (sum, item) => sum + item.unit_price * item.quantity,
    0,
  );
}
