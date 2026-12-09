import { useCallback, useEffect, useState } from "react";
import { api } from "./services/api";
import { clearUser, loadUser, saveUser } from "./services/storage";
import { formatPrice } from "./utils/catalogLogic";

const COMPANY_NAME = "ШагМаркет";

function App() {
  const [user, setUser] = useState(loadUser);
  const [screen, setScreen] = useState("catalog");
  const [previousScreen, setPreviousScreen] = useState("catalog");
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [orders, setOrders] = useState([]);
  const [login, setLogin] = useState("");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [sortBy, setSortBy] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [loginError, setLoginError] = useState("");
  const [notice, setNotice] = useState(null);

  const refreshProducts = useCallback(async () => {
    setCatalogLoading(true);
    try {
      setProducts(await api.getProducts({ search, categoryId, sort: sortBy }));
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setCatalogLoading(false);
    }
  }, [categoryId, search, sortBy]);

  const refreshOrders = useCallback(async () => {
    if (!user) return;
    setOrdersLoading(true);
    try {
      setOrders(await api.getOrders(user.id));
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setOrdersLoading(false);
    }
  }, [user]);

  useEffect(() => {
    api.getCategories().then(setCategories).catch((requestError) => setError(requestError.message));
  }, []);

  useEffect(() => { refreshProducts(); }, [refreshProducts]);
  useEffect(() => { if (screen === "orders") refreshOrders(); }, [refreshOrders, screen]);
  useEffect(() => { document.title = `${COMPANY_NAME} — ${screen === "catalog" ? "Каталог обуви" : screen === "orders" ? "Заказы" : screen === "login" ? "Вход" : "Товар"}`; }, [screen]);

  const navigateTo = (nextScreen) => {
    setPreviousScreen(screen);
    setScreen(nextScreen);
    setError("");
    setNotice(null);
  };

  const goBack = () => {
    setScreen(previousScreen === screen ? "catalog" : previousScreen);
    setError("");
  };

  const showNotice = (type, title, message) => setNotice({ type, title, message });

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoginError("");
    if (!login.trim()) { setLoginError("Введите логин."); return; }
    setActionLoading(true);
    try {
      const loggedInUser = await api.login(login.trim());
      saveUser(loggedInUser);
      setUser(loggedInUser);
      setLogin("");
      setScreen("catalog");
      showNotice("success", "Вход выполнен", `${loggedInUser.fullName}, рады видеть вас снова.`);
    } catch (requestError) {
      setLoginError(requestError.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleLogout = () => {
    clearUser();
    setUser(null);
    setOrders([]);
    setSearch("");
    setCategoryId("all");
    setSortBy("");
    setScreen("catalog");
    showNotice("info", "Вы вышли из аккаунта", "Каталог доступен в гостевом режиме.");
  };

  const openProduct = async (productId) => {
    setSelectedProductId(productId);
    setSelectedProduct(null);
    setScreen("detail");
    setDetailLoading(true);
    setError("");
    try { setSelectedProduct(await api.getProduct(productId)); }
    catch (requestError) { setError(requestError.message); }
    finally { setDetailLoading(false); }
  };

  const updateOrder = async (orderId, status) => {
    setActionLoading(true);
    try {
      await api.updateOrder(user.id, orderId, { status });
      await refreshOrders();
      await refreshProducts();
      showNotice("success", "Статус обновлён", `Заказ №${orderId}: ${statusLabel(status)}.`);
    } catch (requestError) { setError(requestError.message); }
    finally { setActionLoading(false); }
  };

  const deleteOrder = async (orderId) => {
    if (!window.confirm(`Удалить заказ №${orderId}?`)) return;
    setActionLoading(true);
    try {
      await api.deleteOrder(user.id, orderId);
      await refreshOrders();
      await refreshProducts();
      showNotice("success", "Заказ удалён", `Заказ №${orderId} удалён.`);
    } catch (requestError) { setError(requestError.message); }
    finally { setActionLoading(false); }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <button className="brand" type="button" onClick={() => navigateTo("catalog")}><img src="/logo.png" alt="ШагМаркет" /><span><strong>{COMPANY_NAME}</strong><small>каталог обуви</small></span></button>
        <div className="header-actions">
          {user && <button className="text-button" type="button" onClick={() => navigateTo("orders")}>Заказы</button>}
          {user ? <><div className="user-badge"><strong>{user.fullName}</strong><span>{roleLabel(user.role)}</span></div><button className="outline-button" type="button" onClick={handleLogout}>Выйти</button></> : <button className="dark-button" type="button" onClick={() => navigateTo("login")}>Войти</button>}
        </div>
      </header>
      <main className="page-wrap">
        {notice && <div className={`notice notice-${notice.type}`} role="status"><div><strong>{notice.title}</strong><p>{notice.message}</p></div><button type="button" onClick={() => setNotice(null)}>Закрыть</button></div>}
        {error && <div className="notice notice-error" role="alert"><div><strong>Ошибка запроса</strong><p>{error}</p></div><button type="button" onClick={() => setError("")}>Закрыть</button></div>}
        {screen === "catalog" && <CatalogPage user={user} products={products} categories={categories} loading={catalogLoading} search={search} categoryId={categoryId} sortBy={sortBy} setSearch={setSearch} setCategoryId={setCategoryId} setSortBy={setSortBy} onSelect={openProduct} onLogin={() => navigateTo("login")} />}
        {screen === "login" && <LoginPage login={login} setLogin={setLogin} loginError={loginError} loading={actionLoading} onSubmit={handleLogin} onBack={goBack} />}
        {screen === "detail" && <ProductDetailPage product={selectedProduct} loading={detailLoading} user={user} actionLoading={actionLoading} onOrder={async (quantity) => {
          setActionLoading(true);
          try {
            await api.createOrder(user.id, { productId: selectedProductId, quantity });
            showNotice("success", "Заказ оформлен", "Остаток товара обновлён на сервере.");
            await refreshProducts();
            setSelectedProduct(await api.getProduct(selectedProductId));
          } catch (requestError) { setError(requestError.message); }
          finally { setActionLoading(false); }
        }} onBack={goBack} onLogin={() => navigateTo("login")} />}
        {screen === "orders" && user && <OrdersPage user={user} orders={orders} loading={ordersLoading} actionLoading={actionLoading} onBack={goBack} onUpdate={updateOrder} onDelete={deleteOrder} />}
      </main>
    </div>
  );
}

function CatalogPage({ user, products, categories, loading, search, categoryId, sortBy, setSearch, setCategoryId, setSortBy, onSelect, onLogin }) {
  return <section className="catalog-page"><div className="catalog-heading"><h1>Каталог обуви</h1><p className="section-note">Товары и цены загружаются из REST API.</p></div>
    {user ? <div className="filters-bar"><label className="search-field"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск по названию и описанию" /></label><select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="Категория"><option value="all">Все категории</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select><select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Сортировка"><option value="">Цена: по умолчанию</option><option value="price_asc">Цена: по возрастанию</option><option value="price_desc">Цена: по убыванию</option></select></div> : <div className="guest-strip"><span>Гостевой просмотр</span><p>Войдите, чтобы искать, фильтровать и оформлять заказы.</p><button className="text-button" type="button" onClick={onLogin}>Войти в систему</button></div>}
    {loading ? <div className="loading-state">Загрузка товаров...</div> : <div className="catalog-list">{products.map((product) => <ProductCard key={product.id} product={product} onSelect={onSelect} />)}{!products.length && <div className="empty-state"><h3>Ничего не найдено</h3><p>Попробуйте изменить запрос или сбросить фильтры.</p></div>}</div>}
  </section>;
}

function ProductCard({ product, onSelect }) {
  const [image, setImage] = useState(product.image || "/picture.png");
  const stock = Number(product.stock);
  return <article className={`product-card ${stock <= 3 ? "low-stock" : ""}`} onClick={() => onSelect(product.id)}><div className="product-image-wrap"><img className="product-thumb" src={image} alt={product.name} onError={() => setImage("/picture.png")} /></div><div className="product-info"><h3>{product.manufacturerName} <b>|</b> {product.name}</h3><p className="product-meta">Категория: {product.category?.name || "—"}</p><p className="stock-line">Количество: <strong>{stock > 5 ? "много" : "мало"}</strong> <small>(всего {stock})</small></p><p className="product-meta">Состав: {product.composition || product.description}</p></div><div className="price-box">{product.discountPercent > 0 && <span className="price-old">{formatPrice(product.price)} ₽</span>}<strong>{formatPrice(product.finalPrice)} ₽</strong><span className={product.discountPercent ? "discount" : "regular"}>{product.discountPercent ? "Скидка −25%" : "Без скидки"}</span></div></article>;
}

function LoginPage({ login, setLogin, loginError, loading, onSubmit, onBack }) {
  return <section className="centered-screen"><div className="auth-card"><button className="back-link" type="button" onClick={onBack}>Назад</button><h1>Авторизация</h1><p>Введите логин из стартовых данных. Пароль для этой практики не нужен.</p><form onSubmit={onSubmit}><label htmlFor="login">Логин</label><input id="login" autoFocus value={login} onChange={(event) => setLogin(event.target.value)} placeholder="например, client1" />{loginError && <p className="field-error" role="alert">{loginError}</p>}<button className="dark-button full-width" type="submit" disabled={loading}>{loading ? "Вход..." : "Войти в аккаунт"}</button></form><div className="login-hints"><span>Тестовые логины</span><div><span>client1</span><span>manager1</span><span>admin1</span></div></div></div></section>;
}

function ProductDetailPage({ product, loading, user, actionLoading, onOrder, onBack, onLogin }) {
  const [quantity, setQuantity] = useState("1");
  const [fieldError, setFieldError] = useState("");
  useEffect(() => { setQuantity("1"); setFieldError(""); }, [product]);
  if (loading) return <section className="detail-page"><button className="back-link" type="button" onClick={onBack}>Назад в каталог</button><div className="loading-state">Загрузка товара...</div></section>;
  if (!product) return <section className="detail-page"><button className="back-link" type="button" onClick={onBack}>Назад в каталог</button><div className="empty-state"><h3>Товар не найден</h3></div></section>;
  const stock = Number(product.stock);
  const submit = () => {
    if (!user) { onLogin(); return; }
    const amount = Number(quantity);
    if (!/^\d+$/.test(quantity) || !Number.isInteger(amount) || amount < 1) { setFieldError("Введите целое число от 1."); return; }
    if (amount > stock) { setFieldError(`На складе доступно только ${stock} шт.`); return; }
    setFieldError("");
    onOrder(amount);
  };
  return <section className="detail-page"><button className="back-link" type="button" onClick={onBack}>Назад в каталог</button><div className="detail-layout"><div className="detail-visual"><img src={product.image || "/picture.png"} alt={product.name} onError={(event) => { event.currentTarget.src = "/picture.png"; }} /></div><div className="detail-copy"><h1>{product.manufacturerName} | {product.name}</h1><p className="detail-brand">Категория: {product.category?.name || "—"}</p><p className="detail-brand">Состав: {product.composition || "—"}</p><p className="detail-description">{product.description}</p><div className="detail-price"><strong>{formatPrice(product.finalPrice)} ₽</strong>{product.discountPercent > 0 && <><span>{formatPrice(product.price)} ₽</span><em>−25%</em></>}</div>{!user && <div className="login-callout">Для оформления заказа войдите в систему.</div>}<div className="buy-row"><label>Количество<input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label><button className="dark-button" type="button" disabled={!user || actionLoading || stock < 1} onClick={submit}>{actionLoading ? "Оформление..." : "Оформить заказ"}</button></div>{fieldError && <p className="field-error">{fieldError}</p>}<p className="stock-detail">На складе: {stock} шт.</p></div></div></section>;
}

function OrdersPage({ user, orders, loading, actionLoading, onBack, onUpdate, onDelete }) {
  return <section className="orders-page"><button className="back-link" type="button" onClick={onBack}>Назад в каталог</button><div className="orders-heading"><div><h1>Заказы</h1><p>{roleLabel(user.role)}: {user.role === "client" ? "видны только ваши заказы" : "видны все заказы"}</p></div></div>{loading ? <div className="loading-state">Загрузка заказов...</div> : <div className="orders-list">{orders.map((order) => <OrderCard key={order.id} order={order} user={user} actionLoading={actionLoading} onUpdate={onUpdate} onDelete={onDelete} />)}{!orders.length && <div className="empty-state"><h3>Заказов пока нет</h3><p>Создайте первый заказ через каталог.</p></div>}</div>}</section>;
}

function OrderCard({ order, user, actionLoading, onUpdate, onDelete }) {
  const canComplete = user.role === "manager" || user.role === "admin";
  return <article className="order-card"><div className="order-top"><div><span className="order-number">заказ №{order.id}</span><h2>{order.user?.fullName || "Клиент"}</h2></div><div className="order-date"><time>{new Date(order.createdAt).toLocaleDateString("ru-RU")}</time><span className={`status status-${order.status}`}>{statusLabel(order.status)}</span></div></div><div className="order-line"><div><strong>{order.product?.name || "Товар"}</strong><span>{order.quantity} шт. · {formatPrice(order.totalPrice)} ₽</span></div></div><div className="order-actions"><span>Итого: <strong>{formatPrice(order.totalPrice)} ₽</strong></span><div>{order.status !== "cancelled" && <button className="outline-button" type="button" disabled={actionLoading} onClick={() => onUpdate(order.id, "cancelled")}>Отменить</button>}{canComplete && order.status === "new" && <button className="dark-button" type="button" disabled={actionLoading} onClick={() => onUpdate(order.id, "completed")}>Завершить</button>}{user.role === "admin" && <button className="danger-link" type="button" disabled={actionLoading} onClick={() => onDelete(order.id)}>Удалить</button>}</div></div></article>;
}

function roleLabel(role) { return { client: "Клиент", manager: "Менеджер", admin: "Администратор" }[role] || role; }
function statusLabel(status) { return { new: "Новый", completed: "Завершён", cancelled: "Отменён" }[status] || status; }

export default App;
