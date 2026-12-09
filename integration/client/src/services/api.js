const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Запрос завершился с кодом ${response.status}`);
  return data;
}

export const api = {
  login: (login) => request("/auth/login", { method: "POST", body: JSON.stringify({ login }) }),
  getCategories: () => request("/categories"),
  getProducts: ({ search = "", categoryId = "all", sort = "" } = {}) => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (categoryId !== "all") params.set("categoryId", categoryId);
    if (sort) params.set("sort", sort);
    const query = params.toString();
    return request(`/products${query ? `?${query}` : ""}`);
  },
  getProduct: (id) => request(`/products/${id}`),
  getOrders: (userId) => request("/orders", { headers: { "x-user-id": String(userId) } }),
  createOrder: (userId, payload) => request("/orders", { method: "POST", headers: { "x-user-id": String(userId) }, body: JSON.stringify(payload) }),
  updateOrder: (userId, id, payload) => request(`/orders/${id}`, { method: "PATCH", headers: { "x-user-id": String(userId) }, body: JSON.stringify(payload) }),
  deleteOrder: (userId, id) => request(`/orders/${id}`, { method: "DELETE", headers: { "x-user-id": String(userId) } }),
};
