# ШагМаркет — практическая работа №2
## Запуск

1. Создайте базу PostgreSQL, например `de_store`.
2. Проверьте значения в `.env` по данным своего PostgreSQL.
3. Выполните команды:

```bash
cd server
npm install
npm run seed
npm run dev
```

Сервер будет доступен на `http://localhost:3001`.

`npm run seed` пересоздаёт таблицы и заново загружает стартовые данные из `data/mockData.json`, поэтому повторный запуск не создаёт дубликаты.

## Логины и роли

| id | login | role |
| ---: | --- | --- |
| 1 | `client1` | `client` |
| 2 | `client2` | `client` |
| 3 | `manager1` | `manager` |
| 4 | `admin1` | `admin` |

## Эндпоинты

### Авторизация и каталог

- `POST /api/auth/login` — тело `{ "login": "client1" }`.
- `GET /api/categories`.
- `GET /api/products` — параметры `search`, `categoryId`, `sort=price_asc` или `sort=price_desc`.
- `GET /api/products/:id`.
- `GET /api/health`.

### Заказы

Для всех запросов заказов добавляйте заголовок `x-user-id` со значением `1`, `2`, `3` или `4`.

- `GET /api/orders` — клиент видит свои заказы, менеджер и администратор — все.
- `POST /api/orders` — тело `{ "productId": 1, "quantity": 1 }`.
- `PATCH /api/orders/:id` — тело `{ "status": "cancelled" }`, также доступны `new` и `completed`.
- `DELETE /api/orders/:id` — только для администратора.

При создании заказа сервер проверяет остаток, применяет скидку 25%, уменьшает `stock` и сохраняет итоговую стоимость. При отмене остаток возвращается. Повторная отмена возвращает ошибку 400.
