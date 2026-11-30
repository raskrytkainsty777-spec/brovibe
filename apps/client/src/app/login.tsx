import { api, sessionClient, sessionKey } from "@client/api";
import type { Customer } from "@client/api";
import { Brand } from "@client/components/brand";
import { Icon } from "@client/components/icon";
import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";

import { Status } from "@/components/feedback";
import { Field, formData } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

import "./login.css";

const LoginForm = ({
  signup,
  switchMode,
}: {
  signup: boolean;
  switchMode: () => void;
}) => {
  const action = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const fields = formData(event);
    void action.run(async () => {
      const user = await api<Customer>(signup ? "/signup" : "/session", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      await sessionClient.cancelQueries({ queryKey: sessionKey });
      sessionClient.setQueryData(sessionKey, user);
    });
  };
  return (
    <>
      <form className="access-form" onSubmit={submit}>
        <Field
          autoComplete="username"
          label="Электронная почта"
          maxLength={254}
          name="email"
          placeholder="you@example.com"
          required
          type="email"
        />
        <Field
          autoComplete={signup ? "new-password" : "current-password"}
          label="Пароль"
          maxLength={128}
          minLength={signup ? 12 : 1}
          name="password"
          aria-describedby={signup ? "access-password-hint" : undefined}
          required
          type="password"
        />
        {signup && (
          <small className="access-field-note" id="access-password-hint">
            Минимум 12 символов
          </small>
        )}
        {signup && (
          <Field
            autoComplete="off"
            label="Код приглашения"
            maxLength={256}
            name="inviteCode"
            required
            type="password"
          />
        )}
        <Status error={action.error} />
        <Button disabled={action.busy} size="lg" type="submit">
          {signup ? "Создать аккаунт" : "Войти"}
          <Icon name="arrow" />
        </Button>
      </form>
      <div className="access-alternate">
        <span>{signup ? "Уже зарегистрированы?" : "Есть приглашение?"}</span>
        <button
          className="access-switch"
          disabled={action.busy}
          onClick={switchMode}
          type="button"
        >
          {signup ? "Войти" : "Создать аккаунт"}
        </button>
      </div>
    </>
  );
};

export const Login = () => {
  const [signup, setSignup] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousMode = useRef(signup);
  useEffect(() => {
    document.title = `${signup ? "Регистрация" : "Вход"} · BroVibe`;
    if (previousMode.current !== signup) {
      heading.current?.focus();
      previousMode.current = signup;
    }
  }, [signup]);
  return (
    <main className="access-page">
      <header className="access-header">
        <div className="logo">
          <Brand />
        </div>
        <span className="access-product">Клиентский кабинет</span>
      </header>
      <div className="access-body">
        <section className="access-card">
          <h1 ref={heading} tabIndex={-1}>
            {signup ? "Регистрация" : "Вход в кабинет"}
          </h1>
          {signup && (
            <p className="access-hint">
              Для регистрации понадобится код приглашения.
            </p>
          )}
          <LoginForm
            key={String(signup)}
            signup={signup}
            switchMode={() => setSignup(!signup)}
          />
        </section>
      </div>
    </main>
  );
};
