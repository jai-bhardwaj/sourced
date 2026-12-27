"use client";

/**
 * Astryx behind the app's own markup. These take the props the app already passes to <button> and
 * <input>, and render Astryx's Button and TextInput. Astryx's styles sit in CSS layers, so the classes
 * in globals.css and inline styles decide the look, and the components bring the behaviour:
 * tooltips, focus rings, touch targets, busy and disabled states.
 */
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { type ButtonHTMLAttributes, isValidElement, type InputHTMLAttributes, type ReactNode, type Ref, useState } from "react";

/** The words inside a button, for its accessible name. */
function wordsIn(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(wordsIn).filter(Boolean).join(" ");
  if (isValidElement<{ children?: ReactNode; "aria-hidden"?: boolean | "true" | "false" }>(node)) {
    return node.props["aria-hidden"] ? "" : wordsIn(node.props.children);
  }
  return "";
}

type BtnProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value"> & { ref?: Ref<HTMLButtonElement> };

export function Btn({ "aria-label": name, title, disabled, className, children, ...rest }: BtnProps) {
  return (
    <Button
      {...rest}
      variant="ghost"
      label={name ?? wordsIn(children).replace(/\s+/g, " ").trim()}
      tooltip={title}
      isDisabled={disabled}
      className={`ax ${className ?? ""}`}
    >
      {children ?? ""}
    </Button>
  );
}

type InputTraits = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "id" | "name" | "autoComplete" | "enterKeyHint" | "inputMode" | "placeholder" | "maxLength" | "minLength" | "aria-describedby" | "aria-invalid" | "onChange" | "autoFocus" | "className"
>;

/** A labelled sign-in field. It keeps its own text, because the form reads its fields when it is sent. */
export function AuthInput({
  label,
  type,
  defaultValue = "",
  name,
  className,
  autoFocus,
  onChange,
  "aria-invalid": invalid,
  ...rest
}: InputTraits & { label: string; type: "email" | "password" | "text"; defaultValue?: string; ref?: Ref<HTMLInputElement> }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <TextInput
      {...rest}
      label={label}
      type={type}
      htmlName={name}
      value={value}
      onChange={(next, e) => {
        setValue(next);
        onChange?.(e);
      }}
      hasAutoFocus={autoFocus}
      autoCapitalize="none"
      hasAutoCorrect={false}
      hasSpellCheck={false}
      width="100%"
      containerClassName="axfield"
      controlClassName={className}
      status={invalid ? { type: "error" } : undefined}
    />
  );
}
