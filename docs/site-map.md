# Карта окон

> Файл собран из реестра окон packages/rules/src/screens — руками не править. Пересобрать: pnpm --filter @rasrochka/site-map generate.

Все окна трёх приложений, их место в меню и куда из какого окна можно перейти. Собрано из кода — карта всегда совпадает с приложениями.

## Приложение покупателя

**Вкладки внизу:**

1. Главная — кому: всем
2. Рассрочки — кому: всем
3. Товары — кому: всем
4. Профиль — кому: всем

### Окна

- **Главная** `/` — куда ведёт: Рассрочка, Подтверждение договора, Запрос истории, Вы поручитель, Вход, Правила и обработка данных, Подтвердите, что это вы, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
  - Блоки сверху вниз: Сводка сверху (Главный платёж: ближайший или «К оплате сейчас», Просрочка по каждому магазину, Договор ждёт подтверждения, Магазин просит историю, Поручитель: приглашение и просрочка) → Платежи
  - **Запрос истории** `/lookup/$id` — куда ведёт: Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
- **Рассрочки** `/installments` — куда ведёт: Рассрочка, Подтверждение договора, Товар, Магазин, Заявки, Вход, Правила и обработка данных, Подтвердите, что это вы, Рассрочка, Подтверждение договора, Вы поручитель, Я поручитель
  - **Рассрочка** `/contract/$id` — куда ведёт: Подтверждение договора, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
    - **Подтверждение договора** `/contract/$id/confirm` — куда ведёт: Главная, Рассрочка, Рассрочки, Вы поручитель, Я поручитель
    - **График платежей** `/contract/$id/schedule` _(сюда не ведёт ни одно окно)_ — куда ведёт: Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
  - **Заявки** `/requests` — куда ведёт: Товар, Магазин, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
- **Товары** `/catalog` — куда ведёт: Товар, Вход, Правила и обработка данных, Подтвердите, что это вы, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
  - **Товар** `/product/$id` — куда ведёт: Магазин, Заявка на товар, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
    - **Магазин** `/store/$id` — куда ведёт: Товар, Заявка в магазин, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
      - **Заявка в магазин** `/apply-store/$id` — куда ведёт: Рассрочки, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
    - **Заявка на товар** `/apply/$id` — куда ведёт: Рассрочки, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
- **Профиль** `/profile` — куда ведёт: Мой QR, Избранное, Кто смотрел мою историю, Я поручитель, Удаление аккаунта, Вход, Правила и обработка данных, Подтвердите, что это вы, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
  - **Избранное** `/favorites` — куда ведёт: Товар, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
  - **Кто смотрел мою историю** `/history` — куда ведёт: Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
  - **Я поручитель** `/guarantees` — куда ведёт: Вы поручитель, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель
    - **Вы поручитель** `/guarantee/$id` — куда ведёт: Рассрочка, Подтверждение договора, Рассрочки, Я поручитель
  - **Мой QR** `/qr` — куда ведёт: Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
  - **Удаление аккаунта** `/account/delete` — куда ведёт: Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
- **Вход** `/login` _(без входа)_ — куда ведёт: Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
- **Правила и обработка данных** `/legal` — куда ведёт: Главная, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
- **Подтвердите, что это вы** `/identity` — куда ведёт: Главная, Вход, Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель
- **Витрина компонентов** `/dev/ui` _(только демо)_ — куда ведёт: Рассрочка, Подтверждение договора, Рассрочки, Вы поручитель, Я поручитель

### Переходы

```mermaid
flowchart LR
  n_home["Главная"]
  n_installments["Рассрочки"]
  n_catalog["Товары"]
  n_profile["Профиль"]
  n_contract["Рассрочка"]
  n_contract_confirm["Подтверждение договора"]
  n_contract_schedule["График платежей"]
  n_product["Товар"]
  n_store["Магазин"]
  n_apply["Заявка на товар"]
  n_apply_store["Заявка в магазин"]
  n_requests["Заявки"]
  n_favorites["Избранное"]
  n_lookup["Запрос истории"]
  n_history_log["Кто смотрел мою историю"]
  n_guarantees["Я поручитель"]
  n_guarantee["Вы поручитель"]
  n_qr["Мой QR"]
  n_account_delete["Удаление аккаунта"]
  n_login["Вход"]
  n_legal["Правила и обработка данных"]
  n_identity["Подтвердите, что это вы"]
  n_dev_ui["Витрина компонентов"]
  n_home --> n_contract
  n_home --> n_contract_confirm
  n_home --> n_lookup
  n_home --> n_guarantee
  n_home --> n_login
  n_home --> n_legal
  n_home --> n_identity
  n_home --> n_contract
  n_home --> n_contract_confirm
  n_home --> n_installments
  n_home --> n_guarantee
  n_home --> n_guarantees
  n_installments --> n_contract
  n_installments --> n_contract_confirm
  n_installments --> n_product
  n_installments --> n_store
  n_installments --> n_requests
  n_installments --> n_login
  n_installments --> n_legal
  n_installments --> n_identity
  n_installments --> n_contract
  n_installments --> n_contract_confirm
  n_installments --> n_guarantee
  n_installments --> n_guarantees
  n_catalog --> n_product
  n_catalog --> n_login
  n_catalog --> n_legal
  n_catalog --> n_identity
  n_catalog --> n_contract
  n_catalog --> n_contract_confirm
  n_catalog --> n_installments
  n_catalog --> n_guarantee
  n_catalog --> n_guarantees
  n_profile --> n_qr
  n_profile --> n_favorites
  n_profile --> n_history_log
  n_profile --> n_guarantees
  n_profile --> n_account_delete
  n_profile --> n_login
  n_profile --> n_legal
  n_profile --> n_identity
  n_profile --> n_contract
  n_profile --> n_contract_confirm
  n_profile --> n_installments
  n_profile --> n_guarantee
  n_profile --> n_guarantees
  n_contract --> n_contract_confirm
  n_contract --> n_contract_confirm
  n_contract --> n_installments
  n_contract --> n_guarantee
  n_contract --> n_guarantees
  n_contract_confirm --> n_home
  n_contract_confirm --> n_contract
  n_contract_confirm --> n_installments
  n_contract_confirm --> n_guarantee
  n_contract_confirm --> n_guarantees
  n_contract_schedule --> n_contract
  n_contract_schedule --> n_contract_confirm
  n_contract_schedule --> n_installments
  n_contract_schedule --> n_guarantee
  n_contract_schedule --> n_guarantees
  n_product --> n_store
  n_product --> n_apply
  n_product --> n_contract
  n_product --> n_contract_confirm
  n_product --> n_installments
  n_product --> n_guarantee
  n_product --> n_guarantees
  n_store --> n_product
  n_store --> n_apply_store
  n_store --> n_contract
  n_store --> n_contract_confirm
  n_store --> n_installments
  n_store --> n_guarantee
  n_store --> n_guarantees
  n_apply --> n_installments
  n_apply --> n_contract
  n_apply --> n_contract_confirm
  n_apply --> n_installments
  n_apply --> n_guarantee
  n_apply --> n_guarantees
  n_apply_store --> n_installments
  n_apply_store --> n_contract
  n_apply_store --> n_contract_confirm
  n_apply_store --> n_installments
  n_apply_store --> n_guarantee
  n_apply_store --> n_guarantees
  n_requests --> n_product
  n_requests --> n_store
  n_requests --> n_contract
  n_requests --> n_contract_confirm
  n_requests --> n_installments
  n_requests --> n_guarantee
  n_requests --> n_guarantees
  n_favorites --> n_product
  n_favorites --> n_contract
  n_favorites --> n_contract_confirm
  n_favorites --> n_installments
  n_favorites --> n_guarantee
  n_favorites --> n_guarantees
  n_lookup --> n_contract
  n_lookup --> n_contract_confirm
  n_lookup --> n_installments
  n_lookup --> n_guarantee
  n_lookup --> n_guarantees
  n_history_log --> n_contract
  n_history_log --> n_contract_confirm
  n_history_log --> n_installments
  n_history_log --> n_guarantee
  n_history_log --> n_guarantees
  n_guarantees --> n_guarantee
  n_guarantees --> n_contract
  n_guarantees --> n_contract_confirm
  n_guarantees --> n_installments
  n_guarantees --> n_guarantee
  n_guarantee --> n_contract
  n_guarantee --> n_contract_confirm
  n_guarantee --> n_installments
  n_guarantee --> n_guarantees
  n_qr --> n_contract
  n_qr --> n_contract_confirm
  n_qr --> n_installments
  n_qr --> n_guarantee
  n_qr --> n_guarantees
  n_account_delete --> n_contract
  n_account_delete --> n_contract_confirm
  n_account_delete --> n_installments
  n_account_delete --> n_guarantee
  n_account_delete --> n_guarantees
  n_login --> n_contract
  n_login --> n_contract_confirm
  n_login --> n_installments
  n_login --> n_guarantee
  n_login --> n_guarantees
  n_legal --> n_home
  n_legal --> n_contract
  n_legal --> n_contract_confirm
  n_legal --> n_installments
  n_legal --> n_guarantee
  n_legal --> n_guarantees
  n_identity --> n_home
  n_identity --> n_login
  n_identity --> n_contract
  n_identity --> n_contract_confirm
  n_identity --> n_installments
  n_identity --> n_guarantee
  n_identity --> n_guarantees
  n_dev_ui --> n_contract
  n_dev_ui --> n_contract_confirm
  n_dev_ui --> n_installments
  n_dev_ui --> n_guarantee
  n_dev_ui --> n_guarantees
```

## Приложение магазина

**Вкладки внизу:**

1. Сегодня — кому: владельцу, продавцу, кассиру и наблюдателю
2. Найти — кому: владельцу, продавцу, кассиру и наблюдателю
3. Касса — кому: владельцу, продавцу, кассиру и наблюдателю
4. Ещё — кому: всем

### Окна

- **Сегодня** `/` — куда ведёт: Принять платёж, Договор, Вход, Выбор магазина, Заявка
  - Блоки сверху вниз: Принято сегодня и сколько ждём → Сегодня никого → С кого начинать → Ждём сегодня
  - **Заявка** `/request/$id` — куда ведёт: Вход, Выбор магазина, Сегодня
  - **Принять платёж** `/accept/$id` _(поверх)_ — куда ведёт: Вход, Выбор магазина, Заявка, Сегодня
- **Найти** `/find` — куда ведёт: Принять платёж, Договор, Вход, Выбор магазина, Заявка, Сегодня
  - **Договор** `/contract/$id` — куда ведёт: Принять платёж, Вход, Выбор магазина, Заявка, Сегодня
- **Касса** `/cash` — куда ведёт: Вход, Выбор магазина, Заявка, Сегодня
- **Ещё** `/more` — куда ведёт: Витрина компонентов, Вход, Выбор магазина, Заявка, Сегодня
- **Выбор магазина** `/store` — куда ведёт: Сегодня, Вход, Заявка
- **Вход** `/login` _(без входа)_ — куда ведёт: Заявка, Сегодня
- **Витрина компонентов** `/dev/ui` _(только демо)_ — куда ведёт: Заявка, Сегодня

### Переходы

```mermaid
flowchart LR
  n_today["Сегодня"]
  n_find["Найти"]
  n_cash["Касса"]
  n_more["Ещё"]
  n_contract["Договор"]
  n_request["Заявка"]
  n_accept["Принять платёж"]
  n_store["Выбор магазина"]
  n_login["Вход"]
  n_dev_ui["Витрина компонентов"]
  n_today --> n_accept
  n_today --> n_contract
  n_today --> n_login
  n_today --> n_store
  n_today --> n_request
  n_find --> n_accept
  n_find --> n_contract
  n_find --> n_login
  n_find --> n_store
  n_find --> n_request
  n_find --> n_today
  n_cash --> n_login
  n_cash --> n_store
  n_cash --> n_request
  n_cash --> n_today
  n_more --> n_dev_ui
  n_more --> n_login
  n_more --> n_store
  n_more --> n_request
  n_more --> n_today
  n_contract --> n_accept
  n_contract --> n_login
  n_contract --> n_store
  n_contract --> n_request
  n_contract --> n_today
  n_request --> n_login
  n_request --> n_store
  n_request --> n_today
  n_accept --> n_login
  n_accept --> n_store
  n_accept --> n_request
  n_accept --> n_today
  n_store --> n_today
  n_store --> n_login
  n_store --> n_request
  n_login --> n_request
  n_login --> n_today
  n_dev_ui --> n_request
  n_dev_ui --> n_today
```

## Веб-кабинет и админка

**Меню кабинета:**

*Главное:*

1. Сегодня — кому: владельцу, продавцу, кассиру и наблюдателю
2. Заявки — кому: владельцу, продавцу, кассиру и наблюдателю
3. Покупатели — кому: владельцу, продавцу, кассиру и наблюдателю
4. Все покупатели (вкладка внутри «Покупатели») — кому: владельцу, продавцу, кассиру и наблюдателю
5. Товары — кому: владельцу, продавцу, кассиру и наблюдателю

*Деньги:*

6. Касса — кому: владельцу, продавцу, кассиру и наблюдателю
7. Калькулятор — кому: владельцу, продавцу, кассиру и наблюдателю
8. Отчёты — кому: владельцу, продавцу и наблюдателю

*Настройки:*

9. Варианты рассрочки — кому: владельцу
10. Сотрудники — кому: владельцу

**Меню админки:**

1. Обзор — кому: админам платформы
2. Магазины — кому: админам платформы
3. Проверка витрины — кому: админам платформы
4. Люди — кому: админам платформы
5. Журнал уведомлений — кому: админам платформы
6. Аудит — кому: админам платформы

### Окна

- **Сегодня** `/today` — куда ведёт: Карточка договора, Карточка покупателя, Покупатели, Отчёты, Новый договор, Новый товар, Сотрудники, Варианты рассрочки
  - Блоки сверху вниз: Первые шаги нового магазина → Сводка дня (Пришло сегодня из графика, Плитка «Ждём сегодня»: сумма и люди, Плитка «Просрочено»: сумма и люди) → Сегодня никто не должен платить → Проверьте → Покупатель не подтвердил → Стопки карточек (Стопка «Ждём сегодня», Стопка «Просрочено») → Уже заплатили
  - **Придёт по графику** `/today/forecast` — куда ведёт: Сегодня, Карточка договора
- **Заявки** `/requests` — куда ведёт: Новый договор
- **Покупатели** `/contracts` — куда ведёт: Карточка договора, Новый договор, Все покупатели
  - **Новый договор** `/contracts/new` — куда ведёт: Карточка договора, Карточка покупателя, Новый покупатель
  - **Карточка договора** `/contracts/$contractId` — куда ведёт: Покупатели, Карточка покупателя, Изменение договора, Новый договор
    - **Изменение договора** `/contracts/$contractId/change/$screen` — куда ведёт: Карточка договора, Покупатели, Карточка покупателя, Новый договор
- **Все покупатели** `/clients` — куда ведёт: Карточка покупателя, Новый покупатель, Перенос из тетради, Покупатели
  - **Перенос из тетради** `/clients/import` — куда ведёт: Все покупатели, Покупатели
  - **Новый покупатель** `/clients/new` — куда ведёт: Карточка покупателя, Все покупатели, Новый договор
  - **Карточка покупателя** `/clients/$personId` — куда ведёт: Все покупатели, Карточка договора, Новый договор
- **Товары** `/products` — куда ведёт: Товар, Новый товар, Загрузка из Excel, Итог загрузки, Фото товаров, Варианты рассрочки
  - **Новый товар** `/products/new` — куда ведёт: Товары, Калькулятор, Варианты рассрочки
  - **Загрузка из Excel** `/products/import` — куда ведёт: Товары, Итог загрузки, Фото товаров
    - **Итог загрузки** `/products/import/$importId` — куда ведёт: Товары, Загрузка из Excel, Фото товаров
  - **Фото товаров** `/products/photos` — куда ведёт: Товары
  - **Товар** `/products/$productId` — куда ведёт: Товары, Калькулятор, Варианты рассрочки
- **Касса** `/cash` — куда ведёт: Карточка договора
- **Калькулятор** `/calculator` — куда ведёт: Новый договор, Варианты рассрочки
- **Отчёты** `/reports` — куда ведёт: Придёт по графику
- **Варианты рассрочки** `/tariffs` — куда ведёт: Вариант рассрочки, Новый вариант рассрочки
  - **Новый вариант рассрочки** `/tariffs/new` — куда ведёт: Варианты рассрочки
  - **Вариант рассрочки** `/tariffs/$tariffId` — куда ведёт: Варианты рассрочки
- **Сотрудники** `/staff` — куда ведёт: нет переходов
- **Обзор** `/admin` — куда ведёт: Магазины, Аудит, Магазин (админка)
- **Магазины** `/admin/orgs` — куда ведёт: Магазин (админка)
  - **Магазин (админка)** `/admin/orgs/$orgId` — куда ведёт: Магазины, Аудит
- **Проверка витрины** `/admin/moderation` — куда ведёт: нет переходов
- **Люди** `/admin/people` — куда ведёт: Человек (админка), Магазин (админка)
  - **Человек (админка)** `/admin/people/$personId` — куда ведёт: Люди, Магазин (админка)
- **Журнал уведомлений** `/admin/notifications` — куда ведёт: Магазин (админка)
- **Аудит** `/admin/audit` — куда ведёт: Магазин (админка)
- **Начало (переход в первый доступный раздел)** `/` — куда ведёт: Сегодня, Обзор, Регистрация магазина
- **Вход** `/login` _(без входа)_ — куда ведёт: Начало (переход в первый доступный раздел)
- **Регистрация магазина** `/register` — куда ведёт: Начало (переход в первый доступный раздел), Вход
- **Снять телефоном** `/photo` _(без входа)_ — куда ведёт: нет переходов
- **Проверка справки «Долга нет»** `/proverka` _(без входа)_ — куда ведёт: нет переходов
- **Вход в демо по ссылке** `/demo/$who` _(без входа, только демо)_ — куда ведёт: Начало (переход в первый доступный раздел), Вход, Регистрация магазина
- **Витрина компонентов** `/dev/ui` _(только демо)_ — куда ведёт: нет переходов

### Переходы

> Переходы веба сверены с кодом, как у приложений. Боковое меню и окно «Нет доступа» (с регистрацией магазина) есть на каждом окне кабинета и в переходах не повторяются.

```mermaid
flowchart LR
  n_home["Начало (переход в первый доступный раздел)"]
  n_today["Сегодня"]
  n_calculator["Калькулятор"]
  n_contracts["Покупатели"]
  n_clients["Все покупатели"]
  n_cash["Касса"]
  n_requests["Заявки"]
  n_products["Товары"]
  n_tariffs["Варианты рассрочки"]
  n_staff["Сотрудники"]
  n_reports["Отчёты"]
  n_admin_overview["Обзор"]
  n_admin_orgs["Магазины"]
  n_admin_moderation["Проверка витрины"]
  n_admin_people["Люди"]
  n_admin_notifications["Журнал уведомлений"]
  n_admin_audit["Аудит"]
  n_today_forecast["Придёт по графику"]
  n_tariff_new["Новый вариант рассрочки"]
  n_tariff["Вариант рассрочки"]
  n_product_new["Новый товар"]
  n_product_import["Загрузка из Excel"]
  n_product_import_done["Итог загрузки"]
  n_product_photos["Фото товаров"]
  n_product["Товар"]
  n_client_import["Перенос из тетради"]
  n_client_new["Новый покупатель"]
  n_client["Карточка покупателя"]
  n_contract_new["Новый договор"]
  n_contract["Карточка договора"]
  n_contract_operation["Изменение договора"]
  n_admin_org["Магазин (админка)"]
  n_admin_person["Человек (админка)"]
  n_login["Вход"]
  n_register["Регистрация магазина"]
  n_photo["Снять телефоном"]
  n_payoff_check["Проверка справки «Долга нет»"]
  n_demo_login["Вход в демо по ссылке"]
  n_dev_ui["Витрина компонентов"]
  n_home --> n_today
  n_home --> n_admin_overview
  n_home --> n_register
  n_today --> n_contract
  n_today --> n_client
  n_today --> n_contracts
  n_today --> n_reports
  n_today --> n_contract_new
  n_today --> n_product_new
  n_today --> n_staff
  n_today --> n_tariffs
  n_calculator --> n_contract_new
  n_calculator --> n_tariffs
  n_contracts --> n_contract
  n_contracts --> n_contract_new
  n_contracts --> n_clients
  n_clients --> n_client
  n_clients --> n_client_new
  n_clients --> n_client_import
  n_clients --> n_contracts
  n_cash --> n_contract
  n_requests --> n_contract_new
  n_products --> n_product
  n_products --> n_product_new
  n_products --> n_product_import
  n_products --> n_product_import_done
  n_products --> n_product_photos
  n_products --> n_tariffs
  n_tariffs --> n_tariff
  n_tariffs --> n_tariff_new
  n_reports --> n_today_forecast
  n_admin_overview --> n_admin_orgs
  n_admin_overview --> n_admin_audit
  n_admin_overview --> n_admin_org
  n_admin_orgs --> n_admin_org
  n_admin_people --> n_admin_person
  n_admin_people --> n_admin_org
  n_admin_notifications --> n_admin_org
  n_admin_audit --> n_admin_org
  n_today_forecast --> n_today
  n_today_forecast --> n_contract
  n_tariff_new --> n_tariffs
  n_tariff --> n_tariffs
  n_product_new --> n_products
  n_product_new --> n_calculator
  n_product_new --> n_tariffs
  n_product_import --> n_products
  n_product_import --> n_product_import_done
  n_product_import --> n_product_photos
  n_product_import_done --> n_products
  n_product_import_done --> n_product_import
  n_product_import_done --> n_product_photos
  n_product_photos --> n_products
  n_product --> n_products
  n_product --> n_calculator
  n_product --> n_tariffs
  n_client_import --> n_clients
  n_client_import --> n_contracts
  n_client_new --> n_client
  n_client_new --> n_clients
  n_client_new --> n_contract_new
  n_client --> n_clients
  n_client --> n_contract
  n_client --> n_contract_new
  n_contract_new --> n_contract
  n_contract_new --> n_client
  n_contract_new --> n_client_new
  n_contract --> n_contracts
  n_contract --> n_client
  n_contract --> n_contract_operation
  n_contract --> n_contract_new
  n_contract_operation --> n_contract
  n_contract_operation --> n_contracts
  n_contract_operation --> n_client
  n_contract_operation --> n_contract_new
  n_admin_org --> n_admin_orgs
  n_admin_org --> n_admin_audit
  n_admin_person --> n_admin_people
  n_admin_person --> n_admin_org
  n_login --> n_home
  n_register --> n_home
  n_register --> n_login
  n_demo_login --> n_home
  n_demo_login --> n_login
  n_demo_login --> n_register
```
