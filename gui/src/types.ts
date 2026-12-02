// Types for the command catalog and the sidecar's messages.

export type ParamKind = "text" | "bool" | "int" | "list" | "literal";

export interface CmdParam {
  name: string;
  kind: ParamKind;
  choices: (string | number)[] | null;
  default: unknown;
  required: boolean;
  type_src: string;
  doc: string;
}

export interface Command {
  id: string; // e.g. "get.membership"
  family: "get" | "add" | "set" | "remove";
  familyTitle: string;
  familyDesc: string;
  name: string;
  summary: string;
  params: CmdParam[];
  destructive: boolean;
}

export type AuthMethod =
  | "password"
  | "nthash"
  | "kerberos"
  | "certificate"
  | "integrated";

export interface Session {
  host: string;
  domain: string;
  username: string;
  auth: AuthMethod;
  password: string;
  nthash: string;
  kerberosValue: string; // ccache/kirbi/keytab path
  kerberosType: "ccache" | "kirbi" | "keytab";
  certificate: string; // key:cert
  secure: 0 | 1 | 2 | 3; // count of -s
  gc: boolean;
  dcIp: string;
  dns: string;
  timeout: number | null;
  verbose: "QUIET" | "INFO" | "DEBUG" | "TRACE";
}

export type RunState = "idle" | "connecting" | "running" | "done" | "error";

export interface StreamRow {
  type: "row" | "log" | "info" | "warn" | "error" | "result";
  data: unknown;
  level?: string;
  ts?: number;
}

export type BackendMode = "live" | "demo" | "offline";
