import { api, sessionClient, sessionKey, usageQuery } from "@client/api";
import type { Customer } from "@client/api";
import { Brand } from "@client/components/brand";
import { Icon } from "@client/components/icon";
import { OtherPage, Settings } from "@client/features/account";
import { AccountBalance } from "@client/features/balance";
import { Connect } from "@client/features/connect";
import { Docs } from "@client/features/docs";
import { Keys } from "@client/features/keys";
import { Models } from "@client/features/models";
import { Overview } from "@client/features/overview";
import { Requests } from "@client/features/requests";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { Status } from "@/components/feedback";
import { usd } from "@/lib/format";
import { useAction } from "@/lib/use-action";

import { initialTheme, saveTheme } from "./theme";

const titles = {
  overview: "Обзор",
  usage: "Использование",
  billing: "Оплата",
  studio: "Нейростудия",
  helper: "Помощник",
  connect: "Подключение",
  keys: "API-ключи",
  models: "Модели и цены",
  docs: "API-документация",
  org: "Организация и документы",
  team: "Команда",
  referral: "Реферальная программа",
  settings: "Настройки",
  support: "Поддержка",
};
type Section = keyof typeof titles;

const groups = [
  {
    title: "Основное",
    sections: ["overview", "usage", "billing", "studio", "helper"],
  },
  { title: "Разработка", sections: ["connect", "keys", "models", "docs"] },
  {
    title: "Аккаунт и помощь",
    sections: ["org", "team", "referral", "settings", "support"],
  },
] as const;

const currentSection = (): Section => {
  const [hash] = window.location.hash.slice(1).split("?");
  if (hash === "balance") {
    return "billing";
  }
  if (hash === "requests") {
    return "usage";
  }
  return Object.hasOwn(titles, hash) ? (hash as Section) : "overview";
};

const Balance = () => {
  const query = useQuery(usageQuery);
  const balance = usd(query.data?.balanceUsd ?? null);
  return (
    <span className="balance-pill">
      <span className="lbl muted">Баланс</span>
      <b title={balance}>{balance}</b>
    </span>
  );
};

export const Workspace = ({ user }: { user: Customer }) => {
  const [section, setSection] = useState(currentSection);
  const [theme, setTheme] = useState(initialTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const [connectionKey, setConnectionKey] = useState("");
  const [createKey, setCreateKey] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastSection = useRef(section);
  const menu = useRef<HTMLDialogElement>(null);
  const action = useAction();
  const title = titles[section];

  useEffect(() => {
    const forgetKey = () => setConnectionKey("");
    const navigate = () => {
      const next = currentSection();
      if (next !== "connect") {
        forgetKey();
      }
      if (next !== "keys") {
        setCreateKey(false);
      }
      menu.current?.close();
      setSection(next);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", navigate);
    window.addEventListener("pagehide", forgetKey);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("pagehide", forgetKey);
    };
  }, []);

  useEffect(() => {
    document.title = `${title} — BroVibe`;
    if (section !== lastSection.current) {
      heading.current?.focus({ preventScroll: true });
      lastSection.current = section;
    }
  }, [section, title]);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 900px)");
    const resize = () => {
      if (!mobile.matches) {
        menu.current?.close();
      }
    };
    mobile.addEventListener("change", resize);
    return () => mobile.removeEventListener("change", resize);
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    saveTheme(next);
    setTheme(next);
  };

  const logout = () => {
    void action.run(async () => {
      await api("/session", { method: "DELETE" });
      await sessionClient.cancelQueries({ queryKey: sessionKey });
      sessionClient.setQueryData(sessionKey, null);
    });
  };

  const openCreateKey = () => {
    setCreateKey(true);
    window.location.hash = "keys";
  };

  const connectWithKey = (secret: string) => {
    setConnectionKey(secret);
    window.location.hash = "connect";
  };

  const views = {
    overview: <Overview email={user.email} onCreateKey={openCreateKey} />,
    usage: <Requests />,
    billing: <AccountBalance />,
    connect: (
      <Connect onSecretChange={setConnectionKey} secret={connectionKey} />
    ),
    keys: <Keys createInitially={createKey} onConnect={connectWithKey} />,
    models: <Models />,
    docs: <Docs />,
    settings: <Settings onToggleTheme={toggleTheme} theme={theme} />,
  };

  const [username] = user.email.split("@");

  const sidebar = (mobile = false) => (
    <>
      <div className="side-heading">
        <a
          className="logo"
          href="#overview"
          onClick={() => menu.current?.close()}
        >
          <Brand />
        </a>
        {mobile && (
          <button
            aria-label="Закрыть меню"
            className="icon-btn burger close-menu"
            onClick={() => menu.current?.close()}
            type="button"
          >
            <Icon name="x" strokeWidth={2} />
          </button>
        )}
      </div>

      <nav aria-label="Разделы кабинета" className="nav">
        {groups.map((group) => (
          <div key={group.title}>
            <div className="nav__group-title">{group.title}</div>
            {group.sections.map((id) => (
              <a
                aria-current={section === id ? "page" : undefined}
                href={`#${id}`}
                key={id}
                onClick={() => menu.current?.close()}
                rel={id === "docs" ? "noopener" : undefined}
                target={id === "docs" ? "_blank" : undefined}
              >
                <Icon name={id} />
                <span>{titles[id]}</span>
                {id === "docs" && (
                  <span className="ext">
                    <Icon name="ext" size={13} strokeWidth={2} />
                  </span>
                )}
              </a>
            ))}
          </div>
        ))}
      </nav>

      <div className="profile">
        <span aria-hidden="true" className="avatar">
          {username.slice(0, 2).toLocaleUpperCase("ru")}
        </span>
        <div className="profile__text">
          <div className="profile-name">{username}</div>
          <div title={user.email}>{user.email}</div>
        </div>
        <button
          aria-label="Выйти"
          className="icon-btn"
          disabled={action.busy}
          onClick={logout}
          title="Выйти"
          type="button"
        >
          <Icon name="logout" />
        </button>
      </div>
      {action.error && <Status error={action.error} />}
    </>
  );

  return (
    <div className="app">
      <a
        className="skip-link"
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          document.querySelector<HTMLElement>("#content")?.focus();
        }}
      >
        К содержимому
      </a>
      <aside aria-label="Меню кабинета" className="side">
        {sidebar()}
      </aside>
      <dialog
        aria-label="Меню кабинета"
        className="side"
        closedby="any"
        id="side"
        onClose={() => setMenuOpen(false)}
        ref={menu}
      >
        {sidebar(true)}
      </dialog>

      <div className="main">
        <header className="topbar">
          <button
            aria-controls="side"
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            aria-label="Открыть меню"
            className="icon-btn burger"
            onClick={() => {
              menu.current?.showModal();
              setMenuOpen(true);
            }}
            type="button"
          >
            <Icon name="menu" strokeWidth={2} />
          </button>
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          <div className="topbar__links">
            <span className="telegram-link" title="Telegram-канал не настроен">
              Telegram-канал
            </span>
            <a href="#support">Поддержка</a>
            <button
              aria-label="Уведомления"
              className="icon-btn"
              popoverTarget="notifications"
              type="button"
            >
              <Icon name="bell" size={19} />
            </button>
            <div className="notifications" id="notifications" popover="auto">
              Нет уведомлений
            </div>
            <button
              aria-label={theme === "light" ? "Тёмная тема" : "Светлая тема"}
              className="icon-btn"
              onClick={toggleTheme}
              type="button"
            >
              <Icon name={theme === "light" ? "moon" : "sun"} size={19} />
            </button>
          </div>
          <Balance />
          <a className="btn btn--primary top-up" href="#billing">
            + Пополнить
          </a>
        </header>
        <main className="content" id="content" tabIndex={-1}>
          <section aria-label={title} className="page is-active">
            {Object.hasOwn(views, section) ? (
              views[section as keyof typeof views]
            ) : (
              <OtherPage title={title} />
            )}
          </section>
        </main>
      </div>
    </div>
  );
};
