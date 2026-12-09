export function formatPrice(value) {
  return new Intl.NumberFormat("ru-RU").format(Number(value) || 0);
}
