import { Button } from "@/components/ui/button";

export const Status = ({
  message,
  error,
}: {
  message?: string;
  error?: Error | string | null;
}) => (
  <>
    <output className="form-status">{message}</output>
    {error && (
      <p className="error" role="alert">
        {typeof error === "string" ? error : error.message}
      </p>
    )}
  </>
);

export const QueryState = ({
  query,
}: {
  query: {
    isPending: boolean;
    error: Error | null;
    refetch: () => Promise<unknown>;
  };
}) => {
  if (query.isPending) {
    return <output className="empty">Загрузка…</output>;
  }
  if (query.error) {
    return (
      <div className="query-error">
        <p className="error" role="alert">
          {query.error.message}
        </p>
        <Button
          variant="outline"
          onClick={() => {
            void query.refetch();
          }}
        >
          Повторить
        </Button>
      </div>
    );
  }
  return null;
};
