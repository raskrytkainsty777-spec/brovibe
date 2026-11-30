import { api, sessionClient, sessionKey, usageQuery } from "@client/api";
import type { Customer } from "@client/api";
import { Brand } from "@client/components/brand";
import { CopyButton } from "@client/components/copy-button";
import { AccountBalance } from "@client/features/balance";
import { Connect } from "@client/features/connect";
import { Keys } from "@client/features/keys";
import { Models } from "@client/features/models";
import { Overview } from "@client/features/overview";
import { Requests } from "@client/features/requests";
import { useQuery } from "@tanstack/react-query";
import {
  Boxes,
  Cable,
  ChartNoAxesCombined,
  History,
  KeyRound,
  LogOut,
  Menu,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Status } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { usd } from "@/lib/format";
import { useAction } from "@/lib/use-action";

const sections = {
  overview: {
    label: "Обзор",
    title: "Обзор",
    Icon: ChartNoAxesCombined,
  },
  balance: {
    label: "Баланс",
    title: "Баланс",
    Icon: Wallet,
  },
  requests: {
    label: "История запросов",
    title: "История запросов",
    Icon: History,
  },
  keys: { label: "API-ключи", title: "API-ключи", Icon: KeyRound },
  models: {
    label: "Модели и тарифы",
    title: "Модели и тарифы",
    Icon: Boxes,
  },
  connect: {
    label: "Подключение",
    title: "Подключение к API",
    Icon: Cable,
  },
};

const currentSection = () => {
  const hash = window.location.hash.slice(1);
  return Object.hasOwn(sections, hash)
    ? (hash as keyof typeof sections)
    : "overview";
};

const Balance = () => {
  const query = useQuery(usageQuery);
  return (
    <a className="balance" href="#balance" title="Открыть баланс и списания">
      <span className="sr-only">Баланс в долларах США</span>
      {query.data ? (
        <strong>{usd(query.data.balanceUsd)}</strong>
      ) : (
        <span>{query.isPending ? "Загрузка…" : "Недоступен"}</span>
      )}
    </a>
  );
};

export const Workspace = ({ user }: { user: Customer }) => {
  const [section, setSection] = useState(currentSection);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { title } = sections[section];
  const [connectionKey, setConnectionKey] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const lastSection = useRef(section);
  const drawer = useRef<HTMLDialogElement>(null);
  const action = useAction();
  useEffect(() => {
    const forgetKey = () => setConnectionKey("");
    const navigate = () => {
      const next = currentSection();
      if (next !== "connect") {
        forgetKey();
      }
      setSection(next);
    };
    window.addEventListener("hashchange", navigate);
    window.addEventListener("pagehide", forgetKey);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("pagehide", forgetKey);
    };
  }, []);
  useEffect(() => {
    document.title = `${title} · BroVibe`;
    if (section !== lastSection.current) {
      heading.current?.focus();
      lastSection.current = section;
    }
  }, [section, title]);
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 50rem)");
    const resize = () => {
      if (!mobile.matches) {
        drawer.current?.close();
      }
    };
    mobile.addEventListener("change", resize);
    return () => mobile.removeEventListener("change", resize);
  }, []);
  const logout = () => {
    void action.run(async () => {
      await api("/session", { method: "DELETE" });
      await sessionClient.cancelQueries({ queryKey: sessionKey });
      sessionClient.setQueryData(sessionKey, null);
    });
  };
  const connectWithKey = (secret: string) => {
    setConnectionKey(secret);
    window.location.hash = "connect";
  };
  const views = {
    overview: <Overview />,
    balance: <AccountBalance />,
    requests: <Requests />,
    keys: <Keys onConnect={connectWithKey} />,
    models: <Models />,
    connect: (
      <Connect secret={connectionKey} onSecretChange={setConnectionKey} />
    ),
  };
  const navigation = (
    <nav aria-label="Разделы кабинета" className="side-nav">
      {[
        { group: "Кабинет", ids: ["overview", "requests", "balance"] as const },
        { group: "Разработка", ids: ["keys", "models", "connect"] as const },
      ].map(({ group, ids }) => (
        <div className="nav-group" key={group}>
          <span className="nav-group-title">{group}</span>
          {ids.map((id) => {
            const { label, Icon } = sections[id];
            return (
              <a
                aria-current={section === id ? "page" : undefined}
                href={`#${id}`}
                key={id}
                onClick={() => drawer.current?.close()}
              >
                <Icon aria-hidden="true" />
                {label}
              </a>
            );
          })}
        </div>
      ))}
    </nav>
  );
  const base = `${window.location.origin}/v1`;
  const sideFooter = (
    <footer className="side-footer">
      <div className="side-endpoint">
        <span>Адрес API</span>
        <div>
          <code title={base}>{window.location.host}/v1</code>
          <CopyButton
            iconOnly
            label="Скопировать базовый адрес API"
            value={base}
          />
        </div>
      </div>
      <p className="profile-email">{user.email}</p>
    </footer>
  );
  const homeLink = (
    <a
      href="#overview"
      aria-label="BroVibe — обзор"
      onClick={() => drawer.current?.close()}
    >
      <Brand />
    </a>
  );
  return (
    <div className="workspace">
      <a
        className="skip-link"
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          heading.current?.focus();
        }}
      >
        К содержимому
      </a>
      <aside className="side-desktop">
        <div className="side-identity">{homeLink}</div>
        {navigation}
        {sideFooter}
      </aside>
      <dialog
        aria-label="Меню кабинета"
        className="side-drawer"
        id="navigation-drawer"
        onClose={() => setDrawerOpen(false)}
        ref={drawer}
      >
        <div className="drawer-interior">
          <header>
            {homeLink}
            <Button
              aria-label="Закрыть меню"
              onClick={() => drawer.current?.close()}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <X aria-hidden="true" />
            </Button>
          </header>
          {navigation}
          {sideFooter}
        </div>
      </dialog>
      <main className="page" id="content">
        <header className="page-heading">
          <div className="mobile-mast">
            <Button
              aria-controls="navigation-drawer"
              aria-expanded={drawerOpen}
              aria-haspopup="dialog"
              aria-label="Открыть меню"
              className="menu-toggle"
              onClick={() => {
                drawer.current?.showModal();
                setDrawerOpen(true);
              }}
              size="icon"
              type="button"
              variant="outline"
            >
              <Menu aria-hidden="true" />
            </Button>
            <Brand />
          </div>
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          <div className="account-tools">
            <Balance />
            <Button
              aria-label="Выйти из кабинета"
              title="Выйти из кабинета"
              disabled={action.busy}
              onClick={logout}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <LogOut aria-hidden="true" />
            </Button>
          </div>
        </header>
        <div className="page-body">
          <Status error={action.error} />
          {views[section]}
        </div>
      </main>
    </div>
  );
};
