import { useRef, useState } from "react";

export const useAction = () => {
  const [error, setError] = useState<Error | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const run = async (action: () => Promise<void>, success = "Сохранено") => {
    // Close the gap before React renders the disabled state.
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch (error_) {
      setError(
        error_ instanceof Error ? error_ : new Error("Запрос не выполнен")
      );
    }
    inFlight.current = false;
    setBusy(false);
  };

  return { error, message, busy, run };
};
