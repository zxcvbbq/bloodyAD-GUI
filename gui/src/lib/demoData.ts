// Synthetic directory data for demo mode.
// Labelled as synthetic in the UI. Fictional identities, from the guide's examples.

export const DEMO_DOMAIN = "corp.example";
export const DEMO_DC = "dc01.corp.example";
export const DEMO_USER = "audit-reader";

const sid = (rid: number) => `S-1-5-21-884422110-2214874361-3628184198-${rid}`;

export const groups = [
  { name: "Domain Users", rid: 513 },
  { name: "Helpdesk-L1", rid: 1105 },
  { name: "App-Deploy", rid: 1106 },
  { name: "Service Accounts", rid: 1150 },
  { name: "Domain Admins", rid: 512 },
];

export const objects: Record<string, [string, unknown][]> = {
  "casey.helpdesk": [
    ["sAMAccountName", "casey.helpdesk"],
    ["displayName", "Casey Reyes"],
    ["objectSid", sid(1622)],
    ["distinguishedName", "CN=Casey Reyes,OU=Staff,DC=corp,DC=example"],
    ["userPrincipalName", "casey.helpdesk@corp.example"],
    ["memberOf", ["CN=Helpdesk-L1,OU=Groups,DC=corp,DC=example"]],
  ],
  "app-deploy": [
    ["sAMAccountName", "App-Deploy"],
    ["objectSid", sid(1106)],
    ["groupType", "Global Security"],
    ["distinguishedName", "CN=App-Deploy,OU=Groups,DC=corp,DC=example"],
  ],
  "build01$": [
    ["sAMAccountName", "build01$"],
    ["dNSHostName", "build01.corp.example"],
    ["objectSid", sid(2410)],
    ["servicePrincipalName", ["HOST/build01", "HOST/build01.corp.example"]],
    ["distinguishedName", "CN=build01,OU=Servers,DC=corp,DC=example"],
    ["msDS-AllowedToActOnBehalfOfOtherIdentity", "ACE: ci-agent$ -> FULL_CONTROL"],
  ],
  "gmsa-build$": [
    ["sAMAccountName", "gmsa-build$"],
    ["objectSid", sid(2601)],
    ["msDS-GroupMSAMembership", "ACE: App-Deploy -> GENERIC_ALL"],
    ["distinguishedName", "CN=gmsa-build,OU=Service Accounts,DC=corp,DC=example"],
  ],
};

export const searchRows = [
  { distinguishedName: "CN=App-Deploy,OU=Groups,DC=corp,DC=example", sAMAccountName: "App-Deploy", objectSid: sid(1106), groupType: "Global" },
  { distinguishedName: "CN=Helpdesk-L1,OU=Groups,DC=corp,DC=example", sAMAccountName: "Helpdesk-L1", objectSid: sid(1105), groupType: "Global" },
  { distinguishedName: "CN=Service Accounts,OU=Groups,DC=corp,DC=example", sAMAccountName: "Service Accounts", objectSid: sid(1150), groupType: "Global" },
  { distinguishedName: "CN=build01,OU=Servers,DC=corp,DC=example", sAMAccountName: "build01$", objectSid: sid(2410), groupType: "(computer)" },
  { distinguishedName: "CN=gmsa-build,OU=Service Accounts,DC=corp,DC=example", sAMAccountName: "gmsa-build$", objectSid: sid(2601), groupType: "(gMSA)" },
];

export const childrenRows = [
  { distinguishedName: "OU=Groups,DC=corp,DC=example" },
  { distinguishedName: "OU=Staff,DC=corp,DC=example" },
  { distinguishedName: "OU=Servers,DC=corp,DC=example" },
  { distinguishedName: "OU=Service Accounts,DC=corp,DC=example" },
  { distinguishedName: "OU=Managed,DC=corp,DC=example" },
];

export const aclRows = {
  "App-Deploy": [
    { trustee: "Helpdesk-L1", right: "WRITE_PROP", scope: "member", type: "Allow", inherited: false },
    { trustee: "Domain Admins", right: "GENERIC_ALL", scope: "—", type: "Allow", inherited: true },
    { trustee: "App-Deploy", right: "WRITE_PROP", scope: "description", type: "Allow", inherited: true },
  ],
  "Managed": [
    { trustee: "Helpdesk-Tier1", right: "CONTROL_ACCESS", scope: "Reset Password (user)", type: "Allow", inherited: true },
    { trustee: "Domain Admins", right: "GENERIC_ALL", scope: "—", type: "Allow", inherited: true },
  ],
  "build01$": [
    { trustee: "ci-agent$", right: "GENERIC_ALL", scope: "msDS-AllowedToActOnBehalfOfOtherIdentity", type: "Allow", inherited: false },
  ],
};

export const writableRows = [
  { distinguishedName: "CN=App-Deploy,OU=Groups,DC=corp,DC=example", permission: ["WRITE"], dn: "App-Deploy" },
  { distinguishedName: "CN=build01,OU=Servers,DC=corp,DC=example", permission: ["WRITE", "DACL"], dn: "build01$" },
  { distinguishedName: "CN=gmsa-build,OU=Service Accounts,DC=corp,DC=example", permission: ["WRITE"], dn: "gmsa-build$" },
];

export const trustRows = [
  { domain: "corp.example", direction: "—", partner: "", note: "root" },
  { domain: "dev.corp.example", direction: "A->B", partner: "corp.example", note: "one-way outbound" },
  { domain: "legacy.lan", direction: "B-<>A", partner: "corp.example", note: "bidirectional" },
];

export const dnsRows = [
  { name: "@", type: "SOA", data: "dc01.corp.example. hostmaster.corp.example.", ttl: 3600 },
  { name: "dc01", type: "A", data: "10.10.20.5", ttl: 600 },
  { name: "build01", type: "A", data: "10.10.20.41", ttl: 600 },
  { name: "_ldap._tcp", type: "SRV", data: "dc01.corp.example:389", ttl: 600 },
  { name: "_kerberos._tcp", type: "SRV", data: "dc01.corp.example:88", ttl: 600 },
  { name: "intranet", type: "CNAME", data: "web01.corp.example", ttl: 300 },
];

export const memberships = groups.map((g) => ({ group: g.name, sid: sid(g.rid) }));
