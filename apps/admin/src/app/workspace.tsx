import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Boxes,
  CircleAlert,
  CircleCheck,
  KeyRound,
  List,
  LogOut,
  RadioTower,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { api, ApiError, upstreamKeysQuery } from "@/api";
import { Status } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Journal } from "@/features/journal";
import { ClientKeys, UpstreamKeys } from "@/features/keys";
import { Models } from "@/features/models";
import { useAction } from "@/lib/use-action";

import { Brand, ThemeToggle } from "./appearance";
import type { Appearance } from "./appearance";
import { sessionKey } from "./session";
import type { Operator } from "./session";

const sections = {
  journal: {
    title: "Журнал запросов",
    nav: "Журнал",
    description: "История генераций, стоимость и сверка.",
    Icon: List,
    View: Journal,
  },
  models: {
    title: "Модели и тарифы",
    nav: "Модели и тарифы",
    description: "Публикация моделей и версии их тарифов.",
    Icon: Boxes,
    View: Models,
  },
  clients: {
    title: "Клиентские ключи",
    nav: "Клиентские ключи",
    description: "Доступ клиентов к API BroVibe.",
    Icon: KeyRound,
    View: ClientKeys,
  },
  upstream: {
    title: "Закупочные ключи",
    nav: "Закупочные ключи",
    description: "Подключения к поставщику моделей.",
    Icon: RadioTower,
    View: UpstreamKeys,
  },
};

type SectionId = keyof typeof sections;
const navigation = [
  { title: "Мониторинг", items: ["journal"] },
  { title: "Настройка", items: ["models", "clients", "upstream"] },
] satisfies { title: string; items: SectionId[] }[];

const currentSection = () => {
  const hash = window.location.hash.slice(1);
  return Object.hasOwn(sections, hash) ? (hash as SectionId) : "journal";
};

const UpstreamStatus = () => {
  const upstream = useQuery(upstreamKeysQuery);
  const active = upstream.data?.find((key) => key.state === "active");
  let label = "Шлюз отключён";
  let Icon = CircleAlert;
  if (upstream.isPending) {
    label = "Загружаем статус…";
    Icon = RadioTower;
  } else if (upstream.isError) {
    label = "Статус недоступен";
  } else if (active?.testResult === "ok") {
    label = "Ключ активен";
    Icon = CircleCheck;
  } else if (active?.testResult === "checking") {
    label = "Проверяем активный ключ…";
    Icon = RadioTower;
  } else if (active) {
    label = "Сбой проверки ключа";
  }
  return (
    <a
      className="gateway-status"
      href="#upstream"
      data-status={Icon === CircleCheck ? "active" : "inactive"}
    >
      <Icon aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
};

export const Workspace = ({
  user,
  theme,
  toggle,
}: Appearance & { user: Operator }) => {
  const [section, setSection] = useState(currentSection);
  const { title, description, View } = sections[section];
  const header = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLElement>(null);
  const previousSection = useRef(section);
  const client = useQueryClient();
  const action = useAction();

  useEffect(() => {
    const navigate = () => {
      if (window.location.hash !== "#admin-content") {
        setSection(currentSection());
      }
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  useEffect(() => {
    document.title = `${title} · BroVibe`;
    if (previousSection.current !== section) {
      previousSection.current = section;
      header.current?.focus();
    }
  }, [section, title]);

  const logout = () => {
    void action.run(async () => {
      try {
        await api("/session", "DELETE");
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) {
          throw error;
        }
      }
      client.setQueryData(sessionKey, null);
      await client.cancelQueries({
        predicate: ({ queryKey }) => queryKey[0] !== "session",
      });
      client.removeQueries({
        predicate: ({ queryKey }) => queryKey[0] !== "session",
      });
    });
  };

  return (
    <div className="workspace">
      <a
        className="skip-link"
        href="#admin-content"
        onClick={(event) => {
          event.preventDefault();
          content.current?.focus();
        }}
      >
        К содержимому
      </a>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Разделы панели">
          {navigation.map(({ title: group, items }) => (
            <div className="nav-group" key={group}>
              <p>{group}</p>
              {items.map((key) => {
                const { nav, Icon } = sections[key];
                return (
                  <a
                    aria-current={section === key ? "page" : undefined}
                    href={`#${key}`}
                    key={key}
                  >
                    <Icon aria-hidden="true" />
                    <span>{nav}</span>
                  </a>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="profile">
          <div className="profile-info">
            <span className="profile-icon">
              <ShieldCheck aria-hidden="true" />
            </span>
            <span>
              <strong>{user.username}</strong>
              <small>Оператор</small>
            </span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Выйти"
            title="Выйти"
            onClick={logout}
            disabled={action.busy}
          >
            <LogOut aria-hidden="true" />
          </Button>
          <Status error={action.error} />
        </div>
      </aside>
      <main
        className="dashboard"
        id="admin-content"
        ref={content}
        tabIndex={-1}
      >
        <header className="page-header">
          <div className="page-heading">
            <h1 ref={header} tabIndex={-1}>
              {title}
            </h1>
            <p>{description}</p>
          </div>
          <div className="page-tools">
            <UpstreamStatus />
            <ThemeToggle theme={theme} toggle={toggle} />
          </div>
        </header>
        <div className="detail-stack">
          <View />
        </div>
      </main>
    </div>
  );
};
