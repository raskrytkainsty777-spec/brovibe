import { Icon } from "@client/components/icon";

export const OtherPage = ({ title }: { title: string }) => (
  <div className="empty">
    <b>{title}</b>
    <span className="muted" style={{ fontSize: 14, maxWidth: 460 }}>
      Раздел в разработке.
    </span>
    <a className="btn btn--outline" href="#overview">
      На главную кабинета
    </a>
  </div>
);

export const Settings = ({
  theme,
  onToggleTheme,
}: {
  theme: "light" | "dark";
  onToggleTheme: () => void;
}) => (
  <div className="empty">
    <b>Настройки</b>
    <span className="muted" style={{ fontSize: 14, maxWidth: 460 }}>
      Тема оформления кабинета
    </span>
    <button className="btn btn--outline" onClick={onToggleTheme} type="button">
      <Icon name={theme === "dark" ? "sun" : "moon"} />
      {theme === "dark" ? "Светлая тема" : "Тёмная тема"}
    </button>
    <a className="btn btn--outline" href="#overview">
      На главную кабинета
    </a>
  </div>
);
