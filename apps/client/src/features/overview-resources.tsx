import { Icon } from "@client/components/icon";

const questions = [
  { href: "#billing", title: "Как пополнить баланс?" },
  { href: "#keys", title: "Где взять API-ключ?" },
  { href: "#usage", title: "Как проверить списание?" },
  { href: "#support", title: "Инструмент пишет ошибку 401" },
];

export const OverviewResources = ({ email }: { email?: string }) => (
  <>
    <div className="grid--auto-320 grid">
      <section className="card overview-list">
        <h3>Ваш аккаунт</h3>
        <div className="list-row">
          <span className="check is-done">
            <Icon name="check" size={12} strokeWidth={3} />
          </span>
          <span className="grow">{email ?? "Электронная почта"}</span>
        </div>
        <div className="list-row">
          <span className="check">
            <Icon name="clock" size={12} />
          </span>
          <span className="grow">Telegram</span>
          <a href="#settings">Настройки</a>
        </div>
        <div className="list-row">
          <span className="check">
            <Icon name="keys" size={12} />
          </span>
          <span className="grow">API-ключи</span>
          <a href="#keys">Управлять</a>
        </div>
        <div className="list-row">
          <span className="check">
            <Icon name="shield" size={12} />
          </span>
          <span className="grow">Двухфакторная защита</span>
          <a href="#settings">Настройки</a>
        </div>
      </section>
      <section className="card overview-list">
        <h3>Частые вопросы</h3>
        {questions.map(({ href, title }) => (
          <a className="list-row" href={href} key={href}>
            <span className="grow">{title}</span>
            <span aria-hidden="true" className="muted">
              →
            </span>
          </a>
        ))}
      </section>
    </div>
    <section className="overview-news">
      <h3>Новости</h3>
      <div className="news">
        <article>
          <div className="meta">
            <span className="badge">Каталог</span>
          </div>
          <b>Доступные модели</b>
          <a href="#models">Посмотреть модели и цены</a>
        </article>
        <article>
          <div className="meta">
            <span className="badge badge--accent">API</span>
          </div>
          <b>Адрес API для запросов</b>
          <a href="#docs">Открыть документацию</a>
        </article>
        <article>
          <div className="meta">
            <span className="badge">Статистика</span>
          </div>
          <b>Выгрузка расходов в CSV</b>
          <a href="#usage">Открыть статистику</a>
        </article>
      </div>
    </section>
  </>
);
