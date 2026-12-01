import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState, type InputHTMLAttributes, type ReactNode } from "react";

import { InputField } from "../components/ui/Field";

interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
}

export function PasswordField({ label = "Password", ...rest }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <InputField
      label={label}
      type={visible ? "text" : "password"}
      leading={<LockKeyhole className="size-4" aria-hidden />}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      }
      {...rest}
    />
  );
}
