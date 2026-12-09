import { useEffect, useMemo, useState } from "react";
import rawMockData from "./data/mockData.json";
import { loadFromStorage, saveToStorage } from "./services/storage";
import {
  enrichProduct,
  formatPrice,
  getOrderTotal,
} from "./utils/catalogLogic";

const ACTIVE_VARIANT = "variantA";
const STORAGE_KEY = "pr_de_stepmarket_variant_a_v2";
const dataset = rawMockData[ACTIVE_VARIANT];

const initialState = {
  products: dataset.products,
  orders: dataset.orders,
};

function getInitialState() {
  return loadFromStorage(STORAGE_KEY, initialState);
}

function App() {
  const savedState = useState(getInitialState)[0];
  const [products, setProducts] = useState(savedState.products);
  const [orders, setOrders] = useState(savedState.orders);
  const [user, setUser] = useState(null);
  const [screen, setScreen] = useState("catalog");
  const [previousScreen, setPreviousScreen] = useState("catalog");
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [login, setLogin] = useState("");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [sortBy, setSortBy] = useState("");
  const [draftItems, setDraftItems] = useState([]);
  const [targetClientId, setTargetClientId] = useState("");
  const [notice, setNotice] = useState(null);

  const enrichedProducts = useMemo(
    () => products.map((product) => enrichProduct(product, orders)),
    [products, orders],
  );

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = enrichedProducts.filter((product) => {
      const matchesCategory =
        categoryId === "all" || String(product.category_id) === categoryId;
      const matchesSearch =
        !query ||
        `${product.name} ${product.description} ${product.manufacturer_name}`
          .toLowerCase()
          .includes(query);

      return matchesCategory && matchesSearch;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "price_asc") {
        return a.price - b.price;
      }
      if (sortBy === "price_desc") {
        return b.price - a.price;
      }
      return a.id - b.id;
    });
  }, [categoryId, enrichedProducts, search, sortBy]);

  const selectedProduct = enrichedProducts.find(
    (product) => product.id === selectedProductId,
  );
  const clients = dataset.users.filter((item) => item.role_code === "client");
  const canManageOrders = user?.role_code === "manager" || user?.role_code === "admin";
  const targetClient = dataset.users.find(
    (item) => item.id === Number(targetClientId),
  );

  useEffect(() => {
    saveToStorage(STORAGE_KEY, { products, orders });
  }, [orders, products]);

  useEffect(() => {
    const titles = {
      catalog: `${dataset.companyName} — ${dataset.catalogTitle}`,
      detail: `${dataset.companyName} — Карточка товара`,
      login: `${dataset.companyName} — Вход в систему`,
      orders: `${dataset.companyName} — Управление заказами`,
    };
    document.title = titles[screen];
  }, [screen]);

  const navigateTo = (nextScreen) => {
    setPreviousScreen(screen);
    setScreen(nextScreen);
    setNotice(null);
  };

  const goBack = () => {
    setScreen(previousScreen === screen ? "catalog" : previousScreen);
    setNotice(null);
  };

  const showNotice = (type, title, message) => {
    setNotice({ type, title, message });
  };

  const handleLogin = (event) => {
    event.preventDefault();
    const foundUser = dataset.users.find((item) => item.login === login.trim());

    if (!login.trim()) {
      showNotice("error", "Введите логин", "Поле логина не может быть пустым.");
      return;
    }
    if (!foundUser) {
      showNotice("error", "Пользователь не найден", "Проверьте логин и попробуйте ещё раз.");
      return;
    }

    setUser(foundUser);
    setLogin("");
    setTargetClientId(foundUser.role_code === "client" ? String(foundUser.id) : "");
    setScreen("catalog");
    showNotice("success", "Вход выполнен", `${foundUser.full_name}, рады видеть вас снова.`);
  };

  const handleLogout = () => {
    setUser(null);
    setTargetClientId("");
    setDraftItems([]);
    setSearch("");
    setCategoryId("all");
    setSortBy("");
    setScreen("catalog");
    showNotice("info", "Вы вышли из аккаунта", "Каталог по-прежнему доступен в гостевом режиме.");
  };

  const openProduct = (productId) => {
    setSelectedProductId(productId);
    navigateTo("detail");
  };

  const updateStock = (items, direction) => {
    return products.map((product) => ({
      ...product,
      variants: product.variants.map((variant) => {
        const matchingItems = items.filter((item) => item.variant_id === variant.id);
        const amount = matchingItems.reduce((sum, item) => sum + item.quantity, 0);
        return amount
          ? { ...variant, quantity: variant.quantity + amount * direction }
          : variant;
      }),
    }));
  };

  const confirmOrder = () => {
    const owner = targetClient || user;
    if (!owner || draftItems.length === 0) {
      showNotice("error", "Заказ не готов", "Выберите клиента и добавьте хотя бы одну позицию.");
      return;
    }

    const nextId = orders.length ? Math.max(...orders.map((order) => order.id)) + 1 : 1;
    const order = {
      id: nextId,
      user_id: owner.id,
      client_full_name: owner.full_name,
      order_date: new Date().toISOString().slice(0, 10),
      items: draftItems.map((item, index) => ({ ...item, id: Date.now() + index })),
    };

    setProducts((currentProducts) => {
      return currentProducts.map((product) => ({
        ...product,
        variants: product.variants.map((variant) => {
          const item = draftItems.find((draft) => draft.variant_id === variant.id);
          return item
            ? { ...variant, quantity: variant.quantity - item.quantity }
            : variant;
        }),
      }));
    });
    setOrders((currentOrders) => [order, ...currentOrders]);
    setDraftItems([]);
    setTargetClientId(user?.role_code === "client" ? String(user.id) : "");
    setScreen("catalog");
    showNotice("success", "Заказ оформлен", `Заказ №${order.id} сохранён. Остатки обновлены.`);
  };

  const cancelDraft = () => {
    setDraftItems([]);
    setTargetClientId(user?.role_code === "client" ? String(user.id) : "");
    setScreen(previousScreen === "orders" ? "orders" : "catalog");
    showNotice("info", "Оформление отменено", "Черновик заказа очищен, остатки не изменились.");
  };

  const removeOrder = (orderId) => {
    const order = orders.find((item) => item.id === orderId);
    if (!order || !window.confirm(`Удалить заказ №${orderId}? Остатки будут возвращены.`)) {
      return;
    }

    setProducts((currentProducts) => {
      return currentProducts.map((product) => ({
        ...product,
        variants: product.variants.map((variant) => {
          const orderItem = order.items.find((item) => item.variant_id === variant.id);
          return orderItem
            ? { ...variant, quantity: variant.quantity + orderItem.quantity }
            : variant;
        }),
      }));
    });
    setOrders((currentOrders) => currentOrders.filter((item) => item.id !== orderId));
    showNotice("success", "Заказ удалён", `Заказ №${orderId} удалён, остатки возвращены.`);
  };

  const updateOrderDate = (orderId, date) => {
    setOrders((currentOrders) =>
      currentOrders.map((order) =>
        order.id === orderId ? { ...order, order_date: date } : order,
      ),
    );
  };

  const removeOrderItem = (orderId, itemId) => {
    const order = orders.find((item) => item.id === orderId);
    const orderItem = order?.items.find((item) => item.id === itemId);
    if (!order || !orderItem || !window.confirm("Удалить позицию из заказа? Это действие нельзя отменить.")) {
      return;
    }

    setProducts((currentProducts) => {
      return currentProducts.map((product) => ({
        ...product,
        variants: product.variants.map((variant) =>
          variant.id === orderItem.variant_id
            ? { ...variant, quantity: variant.quantity + orderItem.quantity }
            : variant,
        ),
      }));
    });
    setOrders((currentOrders) =>
      currentOrders
        .map((item) =>
          item.id === orderId
            ? { ...item, items: item.items.filter((line) => line.id !== itemId) }
            : item,
        )
        .filter((item) => item.items.length > 0),
    );
    showNotice("success", "Позиция удалена", "Количество возвращено на склад.");
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <button className="brand" type="button" onClick={() => navigateTo("catalog")}>
          <img src="/logo.png" alt="ШагМаркет" />
          <span>
            <strong>{dataset.companyName}</strong>
          </span>
        </button>
        <div className="header-actions">
          {canManageOrders && (
            <button className="text-button" type="button" onClick={() => navigateTo("orders")}>Заказы</button>
          )}
          {user ? (
            <>
              <div className="user-badge">
                <strong>{user.full_name}</strong>
                <span>{user.role_name}</span>
              </div>
              <button className="outline-button" type="button" onClick={handleLogout}>Выйти</button>
            </>
          ) : (
            <button className="dark-button" type="button" onClick={() => navigateTo("login")}>Войти</button>
          )}
        </div>
      </header>

      <main className="page-wrap">
        {notice && (
          <div className={`notice notice-${notice.type}`} role="status">
            <div><strong>{notice.title}</strong><p>{notice.message}</p></div>
            <button type="button" onClick={() => setNotice(null)}>Закрыть</button>
          </div>
        )}

        {screen === "catalog" && (
          <CatalogPage
            user={user}
            products={visibleProducts}
            categories={dataset.categories}
            search={search}
            categoryId={categoryId}
            sortBy={sortBy}
            setSearch={setSearch}
            setCategoryId={setCategoryId}
            setSortBy={setSortBy}
            onSelect={openProduct}
            onLogin={() => navigateTo("login")}
          />
        )}

        {screen === "login" && (
          <LoginPage
            login={login}
            setLogin={setLogin}
            onSubmit={handleLogin}
            onBack={goBack}
            onQuickLogin={(value) => setLogin(value)}
          />
        )}

        {screen === "detail" && selectedProduct && (
          <ProductDetailPage
            product={selectedProduct}
            user={user}
            clients={clients}
            targetClientId={targetClientId}
            setTargetClientId={setTargetClientId}
            draftItems={draftItems}
            setDraftItems={setDraftItems}
            onConfirm={confirmOrder}
            onCancel={cancelDraft}
            onBack={goBack}
            showNotice={showNotice}
          />
        )}

        {screen === "orders" && canManageOrders && (
          <OrdersPage
            user={user}
            orders={orders}
            clients={clients}
            targetClientId={targetClientId}
            setTargetClientId={setTargetClientId}
            onNewOrder={() => {
              if (!targetClientId) {
                showNotice("error", "Выберите клиента", "Новый заказ нужно привязать к клиенту.");
                return;
              }
              navigateTo("detail");
            }}
            onBack={goBack}
            onRemoveOrder={removeOrder}
            onUpdateDate={updateOrderDate}
            onRemoveItem={removeOrderItem}
          />
        )}
      </main>
    </div>
  );
}

function CatalogPage({
  user,
  products,
  categories,
  search,
  categoryId,
  sortBy,
  setSearch,
  setCategoryId,
  setSortBy,
  onSelect,
  onLogin,
}) {
  return (
    <section className="catalog-page">
      <div className="catalog-heading">
        <h1>Каталог обуви</h1>
      </div>

      {user ? (
        <div className="filters-bar">
          <label className="search-field"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск..." /></label>
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="Категория">
            <option value="all">Все категории</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Сортировка">
            <option value="">Цена: по умолчанию</option>
            <option value="price_asc">Цена: по возрастанию</option>
            <option value="price_desc">Цена: по убыванию</option>
          </select>
        </div>
      ) : (
        <div className="guest-strip"><span>Гостевой просмотр</span><p>Войдите, чтобы искать, фильтровать и оформлять заказы.</p><button className="text-button" type="button" onClick={onLogin}>Войти в систему</button></div>
      )}

      <div className="catalog-list">
        {products.map((product) => <ProductCard key={product.id} product={product} onSelect={onSelect} />)}
        {!products.length && <div className="empty-state"><h3>Ничего не найдено</h3><p>Попробуйте изменить запрос или сбросить фильтры.</p></div>}
      </div>
    </section>
  );
}

function ProductCard({ product, onSelect }) {
  const [image, setImage] = useState(product.image || "/picture.png");
  return (
    <article className={`product-card ${product.isLowStock ? "low-stock" : ""}`} onClick={() => onSelect(product.id)}>
      <div className="product-image-wrap">
        <img className="product-thumb" src={image} alt={product.name} onError={() => setImage("/picture.png")} />
      </div>
      <div className="product-info">
        <h3>{product.manufacturer_name} <b>|</b> {product.name}</h3>
        <p className="product-meta">Категория: {product.category_name}</p>
        <p className="stock-line">Количество: <strong>{product.stockLabel}</strong> <small>(всего {product.totalStock})</small></p>
        <p className="product-meta">Состав: {product.composition}</p>
      </div>
      <div className="price-box">
        {product.discountPercent > 0 && <span className="price-old">{formatPrice(product.base_price)} ₽</span>}
        <strong>{formatPrice(product.price)} ₽</strong>
        <span className={product.discountPercent ? "discount" : "regular"}>{product.discountPercent ? "Скидка −25%" : "Без скидки"}</span>
      </div>
    </article>
  );
}

function LoginPage({ login, setLogin, onSubmit, onBack, onQuickLogin }) {
  return (
    <section className="centered-screen">
      <div className="auth-card">
        <button className="back-link" type="button" onClick={onBack}>Назад</button>
        <h1>Авторизация</h1>
        <p>Введите логин из стартовых данных. Пароль для этой практики не нужен.</p>
        <form onSubmit={onSubmit}>
          <label htmlFor="login">Логин</label>
          <input id="login" autoFocus value={login} onChange={(event) => setLogin(event.target.value)} placeholder="например, client1" />
          <button className="dark-button full-width" type="submit">Войти в аккаунт</button>
        </form>
        <div className="login-hints"><span>Тестовые логины</span><div>{["client1", "manager1", "admin1"].map((item) => <button key={item} type="button" onClick={() => onQuickLogin(item)}>{item}</button>)}</div></div>
      </div>
    </section>
  );
}

function ProductDetailPage({
  product,
  user,
  clients,
  targetClientId,
  setTargetClientId,
  draftItems,
  setDraftItems,
  onConfirm,
  onCancel,
  onBack,
  showNotice,
}) {
  const [selectedVariantId, setSelectedVariantId] = useState(() => product.variants.find((variant) => variant.quantity > 0)?.id || product.variants[0]?.id);
  const [quantity, setQuantity] = useState("1");
  const [fieldError, setFieldError] = useState("");
  const selectedVariant = product.variants.find((variant) => variant.id === selectedVariantId);
  const isManager = user?.role_code === "manager" || user?.role_code === "admin";

  useEffect(() => {
    const firstAvailable = product.variants.find((variant) => variant.quantity > 0);
    setSelectedVariantId(firstAvailable?.id || product.variants[0]?.id);
    setQuantity("1");
    setFieldError("");
  }, [product]);

  const addToDraft = () => {
    if (!user) {
      showNotice("error", "Нужен вход", "Авторизуйтесь, чтобы оформлять заказы.");
      return;
    }
    if (!selectedVariant || selectedVariant.quantity === 0) {
      setFieldError("Выберите доступный размер.");
      return;
    }

    const amount = Number(quantity);
    const alreadyAdded = draftItems.find((item) => item.variant_id === selectedVariant.id)?.quantity || 0;
    if (!/^\d+$/.test(quantity) || amount < 1) {
      setFieldError("Введите целое положительное число.");
      return;
    }
    if (amount + alreadyAdded > selectedVariant.quantity) {
      setFieldError(`Доступно не более ${selectedVariant.quantity - alreadyAdded} шт.`);
      return;
    }

    const draftItem = {
      variant_id: selectedVariant.id,
      product_id: product.id,
      product_name: product.name,
      manufacturer_name: product.manufacturer_name,
      size: selectedVariant.size,
      quantity: amount,
      unit_price: product.price,
    };
    setDraftItems((items) => {
      const existing = items.find((item) => item.variant_id === selectedVariant.id);
      if (!existing) {
        return [...items, draftItem];
      }
      return items.map((item) => item.variant_id === selectedVariant.id ? { ...item, quantity: item.quantity + amount } : item);
    });
    setFieldError("");
    setQuantity("1");
    showNotice("success", "Позиция добавлена", `${product.name}, размер ${selectedVariant.size}.`);
  };

  return (
    <section className="detail-page">
      <button className="back-link" type="button" onClick={onBack}>Назад в каталог</button>
      <div className="detail-layout">
        <div className="detail-visual"><img src={product.image || "/picture.png"} alt={product.name} onError={(event) => { event.currentTarget.src = "/picture.png"; }} /></div>
        <div className="detail-copy">
          <h1>{product.manufacturer_name} | {product.name}</h1>
          <p className="detail-brand">Категория: {product.category_name}</p>
          <p className="detail-brand">Состав: {product.composition}</p>
          <p className="detail-description">{product.description}</p>
          <div className="detail-price"><strong>{formatPrice(product.price)} ₽</strong>{product.discountPercent > 0 && <><span>{formatPrice(product.base_price)} ₽</span><em>−25%</em></>}</div>

          {isManager && <label className="client-select">Клиент заказа<select value={targetClientId} onChange={(event) => setTargetClientId(event.target.value)}><option value="">Выберите клиента</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.full_name}</option>)}</select></label>}
          {!user && <div className="login-callout">Чтобы купить товар, войдите через кнопку в правом верхнем углу.</div>}

          <div className="choice-block"><span className="choice-label">Размер</span><div className="size-buttons">{product.variants.map((variant) => <button key={variant.id} type="button" className={variant.id === selectedVariantId ? "active" : ""} disabled={variant.quantity === 0} onClick={() => { setSelectedVariantId(variant.id); setFieldError(""); }}>{variant.size}{variant.quantity === 0 ? " (нет)" : ""}</button>)}</div></div>
          <div className="buy-row"><label>Количество<input inputMode="numeric" value={quantity} onChange={(event) => { const raw = event.target.value; setQuantity(raw); if (raw && !/^\d+$/.test(raw)) setFieldError("Только целое положительное число."); else setFieldError(""); }} /></label><button className="dark-button" type="button" onClick={addToDraft}>Добавить в заказ</button></div>
          {fieldError && <p className="field-error">{fieldError}</p>}
        </div>
      </div>

      <div className="draft-panel">
        <div className="draft-head"><div><h2>Выбранные позиции</h2></div><span>{draftItems.length} поз.</span></div>
        {draftItems.length ? <div className="draft-lines">{draftItems.map((item) => <div className="draft-line" key={item.variant_id}><div><strong>{item.product_name}</strong><span>Размер {item.size} · {item.quantity} шт.</span></div><strong>{formatPrice(item.unit_price * item.quantity)} ₽</strong></div>)}</div> : <p className="muted">Добавьте размер и количество — здесь появится состав заказа.</p>}
        <div className="draft-actions"><button className="outline-button" type="button" onClick={onCancel}>Отменить заказ</button><button className="dark-button" type="button" disabled={!draftItems.length || (isManager && !targetClientId)} onClick={onConfirm}>Оформить заказ</button></div>
      </div>
    </section>
  );
}

function OrdersPage({ user, orders, clients, targetClientId, setTargetClientId, onNewOrder, onBack, onRemoveOrder, onUpdateDate, onRemoveItem }) {
  return (
    <section className="orders-page">
      <button className="back-link" type="button" onClick={onBack}>Назад в каталог</button>
      <div className="orders-heading"><div><h1>Заказы</h1><p>{user.role_name}: {user.role_code === "admin" ? "полный доступ к редактированию" : "просмотр и оформление заказов"}</p></div><div className="new-order"><select value={targetClientId} onChange={(event) => setTargetClientId(event.target.value)} aria-label="Клиент нового заказа"><option value="">Клиент для нового заказа</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.full_name}</option>)}</select><button className="dark-button" type="button" onClick={onNewOrder}>Новый заказ</button></div></div>
      <div className="orders-list">{orders.map((order) => <OrderCard key={order.id} order={order} isAdmin={user.role_code === "admin"} onRemoveOrder={onRemoveOrder} onUpdateDate={onUpdateDate} onRemoveItem={onRemoveItem} />)}{!orders.length && <div className="empty-state"><h3>Заказов пока нет</h3><p>Создайте первый заказ через каталог.</p></div>}</div>
    </section>
  );
}

function OrderCard({ order, isAdmin, onRemoveOrder, onUpdateDate, onRemoveItem }) {
  return (
    <article className="order-card"><div className="order-top"><div><span className="order-number">заказ №{order.id}</span><h2>{order.client_full_name}</h2></div><div className="order-date">{isAdmin ? <input type="date" value={order.order_date} onChange={(event) => onUpdateDate(order.id, event.target.value)} /> : <time>{new Date(`${order.order_date}T12:00:00`).toLocaleDateString("ru-RU")}</time>}<button className="danger-link" type="button" onClick={() => onRemoveOrder(order.id)}>Удалить заказ</button></div></div><div className="order-lines">{order.items.map((item) => <div className="order-line" key={item.id}><div><strong>{item.product_name}</strong><span>{item.manufacturer_name} · размер {item.size} · {item.quantity} шт.</span></div><div className="order-line-end"><strong>{formatPrice(item.unit_price * item.quantity)} ₽</strong>{isAdmin && <button className="danger-link" type="button" onClick={() => onRemoveItem(order.id, item.id)}>Удалить позицию</button>}</div></div>)}</div><div className="order-total"><span>Итого</span><strong>{formatPrice(getOrderTotal(order))} ₽</strong></div></article>
  );
}

export default App;
