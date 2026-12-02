import { useMemo, useState } from "react";
import { Plus, Trash2, Info } from "lucide-react";
import type { Command, CmdParam } from "../types";

export type Values = Record<string, unknown>;

export function initialValues(cmd: Command): Values {
  const v: Values = {};
  for (const p of cmd.params) {
    if (p.kind === "bool") v[p.name] = Boolean(p.default ?? false);
    else if (p.kind === "list") v[p.name] = Array.isArray(p.default) ? [...(p.default as unknown[])] : [];
    else if (p.kind === "int")
      v[p.name] = typeof p.default === "number" ? p.default : p.default ?? "";
    else v[p.name] = p.default ?? (p.kind === "literal" && p.choices ? p.choices[0] : "");
  }
  return v;
}

export function buildPayload(cmd: Command, values: Values): Values {
  const out: Values = {};
  for (const p of cmd.params) {
    const val = values[p.name];
    if (p.kind === "bool") {
      if (val) out[p.name] = true;
      continue;
    }
    if (p.kind === "list") {
      const arr = (Array.isArray(val) ? val : []).filter(
        (x) => String(x ?? "").trim() !== ""
      );
      if (arr.length) out[p.name] = arr;
      continue;
    }
    if (val === "" || val === null || val === undefined) continue;
    out[p.name] = p.kind === "int" ? Number(val) : val;
  }
  return out;
}

export function validate(cmd: Command, values: Values): string[] {
  const errs: string[] = [];
  for (const p of cmd.params) {
    if (!p.required) continue;
    const val = values[p.name];
    if (val === "" || val === null || val === undefined) {
      errs.push(`${pretty(p.name)} is required`);
    }
  }
  return errs;
}

function pretty(name: string) {
  return name.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function CommandForm({
  cmd,
  values,
  onChange,
  disabled,
}: {
  cmd: Command;
  values: Values;
  onChange: (v: Values) => void;
  disabled: boolean;
}) {
  const set = (name: string, val: unknown) => onChange({ ...values, [name]: val });

  return (
    <div className="form-sheet">
      {cmd.params.map((p, i) => (
        <ParamField
          key={p.name}
          p={p}
          value={values[p.name]}
          set={(v) => set(p.name, v)}
          disabled={disabled}
          wide={i === cmd.params.length - 1 && cmd.params.length % 2 === 1 && p.kind !== "bool"}
        />
      ))}
    </div>
  );
}

function ParamField({
  p,
  value,
  set,
  disabled,
  wide,
}: {
  p: CmdParam;
  value: unknown;
  set: (v: unknown) => void;
  disabled: boolean;
  wide?: boolean;
}) {
  if (p.kind === "bool") {
    return (
      <div className="param toggle-param">
        <label className="switch">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => set(e.target.checked)}
            disabled={disabled}
          />
          <span className="param-name">{pretty(p.name)}</span>
        </label>
        {p.doc && <p className="param-doc">{p.doc}</p>}
      </div>
    );
  }
  return (
    <label className={`param ${wide ? "param-wide" : ""}`}>
      <span className="param-name">
        {pretty(p.name)}
        {p.required && <span className="req"> *</span>}
        <span className="param-type mono">{p.type_src}</span>
      </span>
      {p.kind === "literal" ? (
        <select
          className="input mono"
          value={String(value ?? "")}
          onChange={(e) => set(e.target.value)}
          disabled={disabled}
        >
          {p.choices?.map((c) => (
            <option key={String(c)} value={String(c)}>
              {String(c)}
            </option>
          ))}
        </select>
      ) : p.kind === "int" ? (
        <input
          className="input mono"
          type="number"
          value={String(value ?? "")}
          onChange={(e) => set(e.target.value)}
          disabled={disabled}
        />
      ) : p.kind === "list" ? (
        <ListField
          value={Array.isArray(value) ? (value as unknown[]) : []}
          set={set}
          disabled={disabled}
          placeholder={p.name === "f" ? "e.g. DONT_REQ_PREAUTH" : "value"}
        />
      ) : (
        <input
          className="input mono"
          value={String(value ?? "")}
          onChange={(e) => set(e.target.value)}
          disabled={disabled}
          placeholder={placeholderFor(p.name)}
          spellCheck={false}
          autoComplete="off"
        />
      )}
      {p.doc && <p className="param-doc">{p.doc}</p>}
    </label>
  );
}

function ListField({
  value,
  set,
  disabled,
  placeholder,
}: {
  value: unknown[];
  set: (v: unknown[]) => void;
  disabled: boolean;
  placeholder: string;
}) {
  const rows = value.length ? value : [""];
  const update = (i: number, v: string) => {
    const next = [...rows];
    next[i] = v;
    set(next);
  };
  return (
    <div className="list-field">
      {rows.map((v, i) => (
        <div className="list-row" key={i}>
          <input
            className="input mono"
            value={String(v ?? "")}
            onChange={(e) => update(i, e.target.value)}
            disabled={disabled}
            placeholder={placeholder}
            spellCheck={false}
          />
          <button
            className="icon-btn"
            aria-label="Remove value"
            disabled={disabled || rows.length === 1}
            onClick={() => set(rows.filter((_, j) => j !== i))}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <button
        className="btn ghost sm"
        disabled={disabled}
        onClick={() => set([...rows, ""])}
      >
        <Plus size={13} /> Add value
      </button>
    </div>
  );
}

function placeholderFor(name: string): string {
  const map: Record<string, string> = {
    target: "sAMAccountName, DN or SID",
    group: "group name, DN or SID",
    member: "member to add",
    trustee: "trustee (user/group)",
    owner: "new owner",
    base: "DOMAIN or a DN",
    filter: "(objectClass=*)",
    attr: "attr1,attr2",
    zone: "corp.example",
    name: "record name",
    data: "record data",
    dmsa: "dMSA name",
    ou: "OU=…,DC=…",
    hostname: "hostname",
    newpass: "new password",
    oldpass: "old password (optional)",
    key: "key id (hex)",
    path: "output path",
  };
  return map[name] ?? "";
}

export function useValidation(cmd: Command, values: Values) {
  return useMemo(() => validate(cmd, values), [cmd, values]);
}
