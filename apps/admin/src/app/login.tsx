import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Layers3, Terminal } from "lucide-react";
import { useEffect } from "react";
import type { FormEvent } from "react";

import { api } from "@/api";
import { Status } from "@/components/feedback";
import { Field, formData } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAction } from "@/lib/use-action";

import { Brand, ThemeToggle } from "./appearance";
import type { Appearance } from "./appearance";
import { sessionKey } from "./session";
import type { Operator } from "./session";

export const Login = ({ theme, toggle }: Appearance) => {
  const client = useQueryClient();
  const action = useAction();
  useEffect(() => {
    document.title = "Вход · BroVibe";
  }, []);
  const login = (event: FormEvent<HTMLFormElement>) => {
    const data = formData(event);
    void action.run(async () => {
      const user = await api<Operator>("/session", "POST", {
        username: data.get("username"),
        password: data.get("password"),
      });
      client.setQueryData(sessionKey, user);
    });
  };
  return (
    <main className="login-layout">
      <div className="login-art">
        <Brand />
        <div className="login-diagram" aria-hidden="true">
          <span className="diagram-node">
            <Terminal />
          </span>
          <span className="diagram-path" />
          <img
            alt=""
            className="diagram-node-core"
            src="/admin/assets/brovibe.svg"
          />
          <span className="diagram-path" />
          <span className="diagram-node">
            <Layers3 />
          </span>
        </div>
      </div>
      <div className="login-main">
        <div className="login-tools">
          <ThemeToggle theme={theme} toggle={toggle} />
        </div>
        <Card className="login-card">
          <header>
            <h1 tabIndex={-1}>Вход в панель</h1>
          </header>
          <form className="form-stack" onSubmit={login}>
            <Field
              label="Имя пользователя"
              name="username"
              autoComplete="username"
              required
            />
            <Field
              label="Пароль"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
            <Button type="submit" size="lg" disabled={action.busy}>
              {action.busy ? "Вход…" : "Войти"}{" "}
              <ArrowRight aria-hidden="true" />
            </Button>
          </form>
          <Status error={action.error} />
        </Card>
      </div>
    </main>
  );
};
