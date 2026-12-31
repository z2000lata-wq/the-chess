# the-chess — Этап 1

## Структура
    backend/   db/{schema,roles}.sql
               src/{server,infra,auth,ws}.js  routes/api.js  game/{service,matchmaker,glicko2}.js
    frontend/  src/{main,Game,Board,Profile}.jsx  api.js  style.css

## Решения
- `pg` + SQL вместо Drizzle: меньше слоёв, схема видна целиком, все запросы параметризованы.
- `/api` идёт через rewrite Vercel на Render: refresh-cookie остаётся first-party (SameSite=Strict). WebSocket подключается к Render напрямую.
- BullMQ пока не подключён: задач нет, а простаивающий воркер тратит лимит команд Upstash. Есть заглушка `enqueueAnalysis`.
- Correspondence: 3 дня на ход, без рейтинга (в ТЗ рейтинг только для четырёх контролей).
- Один инстанс бэкенда: таймеры и список ожидающих в памяти.

## 1. Neon
1. neon.tech → New Project (регион EU, Frankfurt).
2. SQL Editor: выполнить `backend/db/schema.sql`, затем `backend/db/roles.sql` (сначала замените пароль).
3. Connect → скопировать строку подключения и подставить в неё `app_user` и его пароль. Это `DATABASE_URL`.

## 2. Upstash
1. console.upstash.com → Create Database → Redis, регион EU.
2. Нужна TCP-строка `rediss://default:PASSWORD@HOST:6379` (это `REDIS_URL`). REST URL и токен не подходят для ioredis и BullMQ.

## 3. Локальный запуск (Node 20+)
    cd backend && cp .env.example .env    # заполнить
    openssl rand -hex 32                  # дважды: два разных JWT-секрета
    npm install && npm run dev
    cd ../frontend && cp .env.example .env && npm install && npm run dev
Для проверки матчмейкинга откройте два разных браузера с двумя аккаунтами.

## 4. GitHub и Render
1. Залейте репозиторий на GitHub вместе с `package-lock.json`, без `.env`.
2. Render → New → Web Service → репозиторий. Root Directory `backend`, Build `npm install`, Start `npm start`, Instance Free, регион Frankfurt, Health Check `/health`.
3. Environment: все переменные из `backend/.env.example`, `NODE_ENV=production`; `PORT` не задавать.

## 5. Vercel
1. В `frontend/vercel.json` впишите адрес сервиса Render, закоммитьте.
2. Add New Project → репозиторий, Root Directory `frontend`, preset Vite.
3. Env: `VITE_WS_URL=wss://YOUR-SERVICE.onrender.com/ws`.
4. Полученный адрес Vercel впишите в `FRONTEND_ORIGIN` на Render (без `/` в конце).

Cloudflare Pages тоже подойдёт, но для `/api` понадобится Pages Function-прокси.

## Админ
Зарегистрируйтесь, затем в SQL Editor: `update users set role='admin' where email='you@example.com';`

## Ограничения бесплатного хостинга
Render Free засыпает без трафика: первый запрос идёт долго, таймеры восстанавливаются после пробуждения. Время простоя сервера засчитывается игроку, чей ход.

## План
- **Этап 2, доводка MVP:** тесты (Glicko-2, ходы, гонки), живые часы, реконнект WS, выбор фигуры превращения, ничья по соглашению, открытые вызовы для correspondence, ECO и винрейт по дебютам, календарный heatmap, настройки профиля, админ-экран, миграции, ограничение частоты регистрации по IP, проверка X-Forwarded-For.
- **Этап 3, разбор:** BullMQ, воркер Stockfish (отдельно от Render Free), move_analysis и game_analysis.
- **Этап 4, античит:** сигналы, strikes, затухание 30/180 дней, пороги 5/10/15/30, тикеты с подтверждением админом.
- **Этап 5:** индекс прогресса, задачи и тренировки по своим ошибкам.
